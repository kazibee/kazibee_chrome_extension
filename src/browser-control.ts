import { KEY_CODES, type PressKey } from './protocol';
import { VisualCaptureService } from './visual-capture';
import { focusElement, locateElement, observePage, scrollPage, submitForm, type PageObservation } from './page-scripts';

const MAX_ELEMENTS = 300;
const MAX_TEXT = 6000;
const NAVIGATION_TIMEOUT_MS = 20_000;
const SETTLE_MS = 300;

export class ControlError extends Error {
  constructor(readonly code: string, message = code) { super(message); }
}

/** Drives Chrome tabs: DOM observation through injected scripts, trusted input through the debugger protocol. */
export class BrowserControl {
  private readonly attached = new Set<number>();
  private readonly visualCapture = new VisualCaptureService((tabId, method, params) => this.send(tabId, method, params));
  private lastTabId: number | null = null;

  constructor() {
    chrome.debugger.onDetach.addListener(source => { if (source.tabId !== undefined) this.attached.delete(source.tabId); });
    chrome.tabs.onRemoved.addListener(tabId => { this.attached.delete(tabId); if (this.lastTabId === tabId) this.lastTabId = null; });
  }

  async handle(method: string, params: Record<string, unknown>): Promise<unknown> {
    switch (method) {
      case 'tabs': return this.tabs();
      case 'visual_capture': {
        const tabId = await this.resolveTab(params);
        await this.attach(tabId);
        await this.settle();
        return this.visualCapture.capture(tabId);
      }
      case 'visual_click': {
        const tabId = await this.resolveTab(params);
        await this.visualCapture.click(tabId, this.string(params, 'observationId'), Number(params.x), Number(params.y));
        return { tabId, dispatched: true, requiresObservation: true };
      }
      case 'navigate': return this.navigate(this.string(params, 'url'), this.optionalTab(params));
      case 'observe': return this.observe(await this.resolveTab(params));
      case 'click': return this.click(await this.resolveTab(params), this.integer(params, 'id'));
      case 'hover': return this.hover(await this.resolveTab(params), this.integer(params, 'id'));
      case 'type': return this.type(await this.resolveTab(params), this.integer(params, 'id'), this.string(params, 'text'), params.clear === true);
      case 'press': return this.press(await this.resolveTab(params), this.key(params));
      case 'scroll': return this.scroll(await this.resolveTab(params), typeof params.deltaY === 'number' ? params.deltaY : 600, Number.isSafeInteger(params.id) ? params.id as number : null);
      case 'back': return this.back(await this.resolveTab(params));
      case 'close': return this.close(this.integer(params, 'tabId'));
      case 'screenshot': return this.screenshot(await this.resolveTab(params));
      default: throw new ControlError('UNKNOWN_METHOD', 'Unknown method ' + method);
    }
  }

  async detachAll(): Promise<void> {
    for (const tabId of [...this.attached]) await chrome.debugger.detach({ tabId }).catch(() => {});
    this.attached.clear();
  }

  private async tabs() {
    const tabs = await chrome.tabs.query({});
    return { tabs: tabs.filter(tab => tab.id !== undefined).map(tab => ({ id: tab.id as number, url: tab.url ?? '', title: tab.title ?? '', active: tab.active })) };
  }

  private async navigate(url: string, tabId: number | null) {
    if (!/^https?:\/\//.test(url)) throw new ControlError('INVALID_URL', 'Only http(s) URLs can be opened');
    const tab = tabId === null ? await chrome.tabs.create({ url, active: false }) : await chrome.tabs.update(tabId, { url });
    if (tab?.id === undefined) throw new ControlError('NO_TAB');
    this.lastTabId = tab.id;
    await this.awaitLoad(tab.id);
    return this.observe(tab.id);
  }

  private async observe(tabId: number): Promise<PageObservation & { tabId: number }> {
    await this.settle();
    const [result] = await chrome.scripting.executeScript({ target: { tabId }, func: observePage, args: [MAX_ELEMENTS, MAX_TEXT] });
    const page = result?.result as PageObservation | undefined;
    if (!page) throw new ControlError('PAGE_UNAVAILABLE', 'The page did not return an observation (chrome:// pages and the Web Store cannot be scripted)');
    return { tabId, ...page };
  }

  private async click(tabId: number, id: number) {
    const point = await this.locate(tabId, id);
    await this.attach(tabId);
    const before = await this.pageIdentity(tabId);
    const base = { x: point.x, y: point.y, button: 'left', clickCount: 1 } as const;
    await this.send(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y });
    await this.send(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', ...base });
    await this.send(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', ...base });
    await this.awaitLoad(tabId, 1500).catch(() => {});
    // A submit control whose synthetic click did not submit: submit its form the way the click would have (live 2026-09-20: Wikipedia's Search button, DuckDuckGo's Enter).
    const submitted = point.submits && !(await this.changedSince(tabId, before)) ? await this.submitFormOf(tabId, id) : false;
    return { ...(await this.observe(tabId)), navigated: await this.changedSince(tabId, before), submitted };
  }

  /** Moves the pointer onto the element without pressing, so :hover styles, mouseover/mouseenter menus and tooltips open; the observation shows what appeared. */
  private async hover(tabId: number, id: number) {
    const point = await this.locate(tabId, id);
    await this.attach(tabId);
    await this.send(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y });
    return { ...(await this.observe(tabId)), hovered: id };
  }

  private async type(tabId: number, id: number, text: string, clear: boolean) {
    await this.locate(tabId, id);
    const [focused] = await chrome.scripting.executeScript({ target: { tabId }, func: focusElement, args: [id, clear] });
    if (focused?.result !== true) throw new ControlError('STALE_ELEMENT', 'Element ' + id + ' is no longer on the page; observe again');
    await this.attach(tabId);
    await this.send(tabId, 'Input.insertText', { text });
    return this.observe(tabId);
  }

  private async press(tabId: number, key: PressKey) {
    const spec = KEY_CODES[key];
    await this.attach(tabId);
    const before = await this.pageIdentity(tabId);
    const common = { key, code: spec.code, windowsVirtualKeyCode: spec.keyCode, nativeVirtualKeyCode: spec.keyCode };
    await this.send(tabId, 'Input.dispatchKeyEvent', { type: spec.text ? 'keyDown' : 'rawKeyDown', ...common, ...(spec.text ? { text: spec.text, unmodifiedText: spec.text } : {}) });
    await this.send(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', ...common });
    await this.awaitLoad(tabId, 1500).catch(() => {});
    // Enter in a form field that did not submit: submit the focused element's form, as the key would have.
    const submitted = key === 'Enter' && !(await this.changedSince(tabId, before)) ? await this.submitFormOf(tabId, null) : false;
    return { ...(await this.observe(tabId)), navigated: await this.changedSince(tabId, before), submitted };
  }

  /** URL + document identity, so a navigation (or a same-document URL change) after an input is detectable. */
  private async pageIdentity(tabId: number): Promise<{ url: string; documentId: string | null }> {
    const [result] = await chrome.scripting.executeScript({ target: { tabId }, func: () => location.href }).catch(() => [undefined]);
    return { url: typeof result?.result === 'string' ? result.result : '', documentId: result?.documentId ?? null };
  }

  private async changedSince(tabId: number, before: { url: string; documentId: string | null }): Promise<boolean> {
    const now = await this.pageIdentity(tabId);
    return now.url !== before.url || now.documentId !== before.documentId;
  }

  /** `form.requestSubmit()` in the page for the element (or the focused element); true when a form was submitted. */
  private async submitFormOf(tabId: number, id: number | null): Promise<boolean> {
    const [result] = await chrome.scripting.executeScript({ target: { tabId }, func: submitForm, args: [id] }).catch(() => [undefined]);
    if (result?.result !== true) return false;
    await this.awaitLoad(tabId, 5000).catch(() => {});
    return true;
  }

  private async scroll(tabId: number, deltaY: number, id: number | null) {
    await chrome.scripting.executeScript({ target: { tabId }, func: scrollPage, args: [deltaY, id] });
    return this.observe(tabId);
  }

  private async back(tabId: number) {
    await chrome.tabs.goBack(tabId);
    await this.awaitLoad(tabId).catch(() => {});
    return this.observe(tabId);
  }

  /** Closes one tab named explicitly by id (never the implicit last/active tab) and returns the tabs still open. */
  private async close(tabId: number) {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (tab?.id === undefined) throw new ControlError('NO_TAB', 'Tab ' + tabId + ' is not open; call tabs for current ids');
    if (this.attached.has(tabId)) { await chrome.debugger.detach({ tabId }).catch(() => {}); this.attached.delete(tabId); }
    await chrome.tabs.remove(tabId);
    if (this.lastTabId === tabId) this.lastTabId = null;
    return { closed: tabId, ...(await this.tabs()) };
  }

  private async screenshot(tabId: number) {
    await this.attach(tabId);
    const result = await this.send(tabId, 'Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false }) as { data: string };
    return { tabId, dataUrl: 'data:image/png;base64,' + result.data };
  }

  private async locate(tabId: number, id: number) {
    const [located] = await chrome.scripting.executeScript({ target: { tabId }, func: locateElement, args: [id] });
    const point = located?.result as { x: number; y: number; editable: boolean; submits: boolean } | null | undefined;
    if (!point) throw new ControlError('STALE_ELEMENT', 'Element ' + id + ' is no longer on the page; observe again');
    await this.settle();
    return point;
  }

  private async attach(tabId: number) {
    if (this.attached.has(tabId)) return;
    await chrome.debugger.attach({ tabId }, '1.3');
    this.attached.add(tabId);
  }

  private send(tabId: number, method: string, params: Record<string, unknown>) {
    return chrome.debugger.sendCommand({ tabId }, method, params);
  }

  private async resolveTab(params: Record<string, unknown>): Promise<number> {
    const explicit = this.optionalTab(params);
    if (explicit !== null) { this.lastTabId = explicit; return explicit; }
    if (this.lastTabId !== null) { const tab = await chrome.tabs.get(this.lastTabId).catch(() => null); if (tab?.id !== undefined) return tab.id; }
    const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (active?.id === undefined) throw new ControlError('NO_TAB', 'No open tab; call navigate with a url first');
    this.lastTabId = active.id;
    return active.id;
  }

  private optionalTab(params: Record<string, unknown>): number | null {
    return Number.isSafeInteger(params.tabId) ? params.tabId as number : null;
  }

  private string(params: Record<string, unknown>, name: string): string {
    if (typeof params[name] !== 'string') throw new ControlError('INVALID_INPUT', name + ' must be a string');
    return params[name] as string;
  }

  private integer(params: Record<string, unknown>, name: string): number {
    if (!Number.isSafeInteger(params[name])) throw new ControlError('INVALID_INPUT', name + ' must be an integer');
    return params[name] as number;
  }

  private key(params: Record<string, unknown>): PressKey {
    const key = params.key;
    if (typeof key !== 'string' || !(key in KEY_CODES)) throw new ControlError('INVALID_INPUT', 'key must be one of ' + Object.keys(KEY_CODES).join(', '));
    return key as PressKey;
  }

  private awaitLoad(tabId: number, timeoutMs = NAVIGATION_TIMEOUT_MS): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true; chrome.tabs.onUpdated.removeListener(listener); clearTimeout(timer);
        if (error) reject(error); else resolve();
      };
      const listener = (updatedTabId: number, change: { status?: string }) => { if (updatedTabId === tabId && change.status === 'complete') finish(); };
      const timer = setTimeout(() => finish(new ControlError('TIMEOUT', 'Page did not finish loading')), timeoutMs);
      chrome.tabs.onUpdated.addListener(listener);
      void chrome.tabs.get(tabId).then(tab => { if (tab.status === 'complete') setTimeout(() => finish(), SETTLE_MS); }, () => finish(new ControlError('NO_TAB')));
    });
  }

  private settle() { return new Promise<void>(resolve => setTimeout(resolve, SETTLE_MS)); }
}
