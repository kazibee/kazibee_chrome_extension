/**
 * Functions injected into pages with chrome.scripting.executeScript. They must be
 * self-contained (no closures over module scope) because they are serialized.
 */
export type ObservedElement = {
  id: number; tag: string; role: string | null; text: string; label: string | null; value: string | null;
  placeholder: string | null; isEmpty: boolean | null; placeholderVisible: boolean | null;
  valueSource: 'dom' | null; valueRedacted: boolean;
  href: string | null; editable: boolean; bounds: [number, number, number, number];
  /** `<input type>` (null for other tags) so a checkbox is never mistaken for a text field. */
  type: string | null;
  /** Deterministic control state read from the DOM: `checked`/`unchecked`, `selected`, `expanded`/`collapsed`, plus `disabled`; null when none applies. */
  state: string | null;
  /** True when another element (a modal, cookie banner, sticky header…) covers every sampled point, so a click would land on the cover instead. */
  occluded: boolean;
};
export type PageOverlay = { tag: string; role: string | null; label: string | null; text: string; covers: number };
export type PageObservation = {
  url: string; title: string; viewport: { width: number; height: number; scrollX: number; scrollY: number; pageHeight: number };
  elements: ObservedElement[]; text: string;
  /** The layer covering the most occluded controls (typically a modal or pop-up), or null when nothing is covered. */
  overlay: PageOverlay | null;
};

export function observePage(maxElements: number, maxText: number): PageObservation {
  type Registry = { map: Map<number, Element>; next: number };
  const w = window as unknown as { __kazibee?: Registry };
  const registry: Registry = { map: new Map(), next: 1 };
  w.__kazibee = registry;
  const selector = 'a[href],button,input,select,textarea,summary,[role=button],[role=link],[role=textbox],[role=combobox],[role=searchbox],[role=menuitem],[role=tab],[role=checkbox],[role=radio],[role=option],[contenteditable=""],[contenteditable=true],[onclick],[tabindex]';
  const clean = (value: string | null | undefined): string => (value ?? '').replace(/\s+/g, ' ').trim();
  const visible = (element: Element, rect: DOMRect): boolean => {
    if (rect.width < 1 || rect.height < 1) return false;
    if (rect.bottom < 0 || rect.right < 0 || rect.top > innerHeight || rect.left > innerWidth) return false;
    const style = getComputedStyle(element);
    return style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0';
  };
  const labelOf = (element: Element): string | null => {
    const html = element as HTMLElement;
    const explicit = element.getAttribute('aria-label') || element.getAttribute('placeholder') || element.getAttribute('title') || element.getAttribute('alt') || element.getAttribute('name');
    if (explicit) return clean(explicit);
    const labelledBy = element.getAttribute('aria-labelledby');
    if (labelledBy) return clean(labelledBy.split(/\s+/).map(id => document.getElementById(id)?.textContent ?? '').join(' ')) || null;
    if ('labels' in html) { const labels = (html as HTMLInputElement).labels; if (labels && labels.length) return clean(labels[0].textContent); }
    return null;
  };
  const isEditable = (element: Element): boolean => {
    if (element instanceof HTMLTextAreaElement) return !element.disabled && !element.readOnly;
    if (element instanceof HTMLInputElement) return !element.disabled && !element.readOnly && !['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'image', 'hidden'].includes(element.type);
    return (element as HTMLElement).isContentEditable || ['textbox', 'searchbox', 'combobox'].includes(element.getAttribute('role') ?? '');
  };
  const valueOf = (element: Element): string | null => {
    if (element instanceof HTMLInputElement) return element.type === 'password' ? null : element.value;
    if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) return element.value;
    return null;
  };
  const stateOf = (element: Element): string | null => {
    const parts: string[] = [];
    const role = element.getAttribute('role');
    const checked = element instanceof HTMLInputElement && (element.type === 'checkbox' || element.type === 'radio')
      ? (element.indeterminate ? 'mixed' : element.checked ? 'checked' : 'unchecked')
      : ['checkbox', 'radio', 'switch', 'menuitemcheckbox', 'menuitemradio'].includes(role ?? '') && element.hasAttribute('aria-checked')
        ? (element.getAttribute('aria-checked') === 'true' ? 'checked' : element.getAttribute('aria-checked') === 'mixed' ? 'mixed' : 'unchecked')
        : null;
    if (checked) parts.push(checked);
    if (element instanceof HTMLOptionElement) parts.push(element.selected ? 'selected' : 'unselected');
    else if (element.hasAttribute('aria-selected')) parts.push(element.getAttribute('aria-selected') === 'true' ? 'selected' : 'unselected');
    if (element.hasAttribute('aria-expanded')) parts.push(element.getAttribute('aria-expanded') === 'true' ? 'expanded' : 'collapsed');
    else if (element instanceof HTMLElement && element.parentElement instanceof HTMLDetailsElement && element.tagName === 'SUMMARY') parts.push(element.parentElement.open ? 'expanded' : 'collapsed');
    if (element.hasAttribute('aria-pressed')) parts.push(element.getAttribute('aria-pressed') === 'true' ? 'pressed' : 'unpressed');
    const disabled = ('disabled' in element && (element as { disabled?: boolean }).disabled === true) || element.getAttribute('aria-disabled') === 'true';
    if (disabled) parts.push('disabled');
    return parts.length ? parts.join(' ') : null;
  };
  /** Composed parent: crosses shadow-root boundaries so a shadow-hosted hit still belongs to its host. */
  const parentOf = (node: Node): Node | null => node.parentNode instanceof ShadowRoot ? node.parentNode.host : node.parentNode;
  const isWithin = (node: Node | null, ancestor: Node): boolean => {
    for (let current = node; current; current = parentOf(current)) if (current === ancestor) return true;
    return false;
  };
  const deepHit = (x: number, y: number): Element | null => {
    let hit = document.elementFromPoint(x, y);
    while (hit?.shadowRoot) { const inner = hit.shadowRoot.elementFromPoint(x, y); if (!inner || inner === hit) break; hit = inner; }
    return hit;
  };
  const DIALOG = 'dialog,[role=dialog],[role=alertdialog],[aria-modal=true]';
  /** The layer a cover hit belongs to: the nearest dialog, else the outermost fixed/sticky ancestor, else the hit itself. Both walks cross shadow roots, matching deepHit. */
  const coverRoot = (hit: Element): Element => {
    for (let current: Node | null = hit; current; current = parentOf(current)) {
      if (current instanceof Element && current.matches(DIALOG)) return current;
    }
    let root = hit;
    for (let current: Node | null = hit; current && current instanceof Element && current !== document.body; current = parentOf(current)) {
      const position = getComputedStyle(current).position;
      if (position === 'fixed' || position === 'sticky') root = current;
    }
    return root;
  };
  /** Sample-weighted votes per cover layer, and how many controls each layer is the dominant cover of. */
  const coverVotes = new Map<Element, number>();
  const coverCounts = new Map<Element, number>();
  /** Dialog or fixed layers that hold reachable controls; names a pop-up whose backdrop is a separate, anonymous element. */
  const layers = new Map<Element, number>();
  const bump = (map: Map<Element, number>, key: Element, by = 1) => map.set(key, (map.get(key) ?? 0) + by);
  /**
   * Samples the visible part of the box. Reachable (null) when any sample hits the control, its subtree,
   * or an ancestor (pointer-events:none controls); otherwise the cover layer of every sample, so a widget
   * over only the center never outweighs the layer covering the rest.
   */
  const coverLayers = (element: Element, rect: DOMRect): Map<Element, number> | null => {
    const left = Math.max(rect.left, 0), right = Math.min(rect.right, innerWidth - 1);
    const top = Math.max(rect.top, 0), bottom = Math.min(rect.bottom, innerHeight - 1);
    if (right <= left || bottom <= top) return null;
    const xs = [(left + right) / 2, left + (right - left) * 0.25, left + (right - left) * 0.75];
    const ys = [(top + bottom) / 2, top + (bottom - top) * 0.25, top + (bottom - top) * 0.75];
    const sampled = new Map<Element, number>();
    for (const [x, y] of [[xs[0], ys[0]], [xs[1], ys[1]], [xs[2], ys[1]], [xs[1], ys[2]], [xs[2], ys[2]]]) {
      const hit = deepHit(x, y);
      if (!hit || isWithin(hit, element) || isWithin(element, hit)) return null;
      bump(sampled, coverRoot(hit));
    }
    return sampled;
  };
  // Scan past the output cap (bounded) so a modal appended after hundreds of covered controls is still found.
  const candidates: { element: Element; rect: DOMRect; occluded: boolean }[] = [];
  for (const element of document.querySelectorAll(selector)) {
    if (candidates.length >= maxElements * 4) break;
    const rect = element.getBoundingClientRect();
    if (!visible(element, rect)) continue;
    const sampled = coverLayers(element, rect);
    if (sampled) {
      for (const [root, votes] of sampled) bump(coverVotes, root, votes);
      bump(coverCounts, [...sampled.entries()].sort((a, b) => b[1] - a[1])[0][0]);
    } else { const layer = coverRoot(element); if (layer !== element) bump(layers, layer); }
    candidates.push({ element, rect, occluded: sampled !== null });
  }
  // Over the cap, reachable controls (the overlay's dismiss button) take slots from covered background ones.
  let kept = candidates;
  if (candidates.length > maxElements) {
    const reachable = candidates.filter(candidate => !candidate.occluded).slice(0, maxElements);
    const covered = candidates.filter(candidate => candidate.occluded).slice(0, maxElements - reachable.length);
    const keep = new Set([...reachable, ...covered]);
    kept = candidates.filter(candidate => keep.has(candidate));
  }
  const elements: ObservedElement[] = [];
  for (const { element, rect, occluded } of kept) {
    const id = registry.next++;
    registry.map.set(id, element);
    elements.push({
      id, tag: element.tagName.toLowerCase(), role: element.getAttribute('role'),
      text: clean(element.textContent).slice(0, 120), label: labelOf(element), value: valueOf(element),
      placeholder: element.getAttribute('placeholder')?.slice(0, 4096) ?? null,
      isEmpty: valueOf(element) === null ? null : valueOf(element) === '',
      placeholderVisible: element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element.matches(':placeholder-shown') : null,
      valueSource: valueOf(element) === null ? null : 'dom',
      valueRedacted: element instanceof HTMLInputElement && element.type === 'password',
      href: element instanceof HTMLAnchorElement ? element.href.slice(0, 300) : null, editable: isEditable(element),
      bounds: [Math.round(rect.left), Math.round(rect.top), Math.round(rect.width), Math.round(rect.height)],
      type: element instanceof HTMLInputElement ? element.type : null,
      state: stateOf(element),
      occluded,
    });
  }
  let overlay: PageOverlay | null = null;
  if (coverCounts.size) {
    // Rank by controls blocked (the `covers` contract); sample votes only break ties.
    const [[top]] = [...coverCounts.entries()].sort((a, b) => b[1] - a[1] || (coverVotes.get(b[0]) ?? 0) - (coverVotes.get(a[0]) ?? 0));
    const isDialog = (layer: Element) => layer.matches(DIALOG);
    /** Viewport-clipped bounds: a panel wider than a narrow window is still judged by what is on screen. */
    const clip = (layer: Element) => {
      const r = layer.getBoundingClientRect();
      const left = Math.max(r.left, 0), top = Math.max(r.top, 0), right = Math.min(r.right, innerWidth), bottom = Math.min(r.bottom, innerHeight);
      return { left, top, right, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
    };
    const box = clip(top);
    // Evidence of a backdrop: anonymous (no dialog role, label, or text) and spanning at least half the viewport.
    const backdrop = !isDialog(top) && !labelOf(top) && !clean((top as HTMLElement).innerText)
      && box.width * box.height >= innerWidth * innerHeight / 2;
    // Evidence the reachable layer is that backdrop's pop-up: it lies inside the backdrop yet stays reachable, so it is drawn above it.
    const inside = (layer: Element) => {
      const r = clip(layer);
      return r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom && r.width * r.height < box.width * box.height;
    };
    const front = backdrop ? [...layers.entries()].filter(([layer]) => inside(layer))
      .sort((a, b) => Number(isDialog(b[0])) - Number(isDialog(a[0])) || b[1] - a[1])[0]?.[0] : undefined;
    const named = front ?? top;
    overlay = { tag: named.tagName.toLowerCase(), role: named.getAttribute('role'), label: labelOf(named),
      text: clean((named as HTMLElement).innerText).slice(0, 300), covers: coverCounts.get(top) ?? 0 };
  }
  return {
    url: location.href, title: document.title,
    viewport: { width: innerWidth, height: innerHeight, scrollX: Math.round(scrollX), scrollY: Math.round(scrollY), pageHeight: document.documentElement.scrollHeight },
    elements, text: clean(document.body?.innerText).slice(0, maxText), overlay,
  };
}

/** Scrolls the registered element into view and returns its viewport center, or null when the id is unknown. `submits` marks a form's submit control. */
export function locateElement(id: number): { x: number; y: number; editable: boolean; submits: boolean } | null {
  const w = window as unknown as { __kazibee?: { map: Map<number, Element> } };
  const element = w.__kazibee?.map.get(id);
  if (!element || !element.isConnected) return null;
  element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' as ScrollBehavior });
  const rect = element.getBoundingClientRect();
  const html = element as HTMLElement;
  const editable = html.isContentEditable || element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;
  const inForm = element.closest('form') !== null;
  const submits = inForm && ((element instanceof HTMLButtonElement && element.type !== 'button' && element.type !== 'reset') || (element instanceof HTMLInputElement && ['submit', 'image'].includes(element.type)));
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, editable, submits };
}

/** Focuses the element and optionally clears its current value with native setters so frameworks see the change. */
export function focusElement(id: number, clear: boolean): boolean {
  const w = window as unknown as { __kazibee?: { map: Map<number, Element> } };
  const element = w.__kazibee?.map.get(id) as HTMLElement | undefined;
  if (!element || !element.isConnected) return false;
  element.focus();
  if (!clear) return true;
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    const proto = element instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(element, '');
    element.dispatchEvent(new Event('input', { bubbles: true }));
  } else if (element.isContentEditable) {
    element.textContent = '';
  }
  return true;
}

/**
 * Submits the form that owns the registered element (or the focused element when id is null) the way
 * a user's Enter/submit-click would, honouring the form's submit handlers. Returns false when there is
 * no form to submit. Fallback for synthetic key/mouse events that a page did not turn into a submit.
 */
export function submitForm(id: number | null): boolean {
  const w = window as unknown as { __kazibee?: { map: Map<number, Element> } };
  const element = (id === null ? document.activeElement : w.__kazibee?.map.get(id)) as HTMLElement | null | undefined;
  if (!element || !element.isConnected) return false;
  const form = element.closest('form');
  if (!form) return false;
  const submitter = element instanceof HTMLButtonElement || (element instanceof HTMLInputElement && ['submit', 'image'].includes(element.type)) ? element : undefined;
  form.requestSubmit(submitter);
  return true;
}

export function scrollPage(deltaY: number, id: number | null): { scrollY: number } {
  const w = window as unknown as { __kazibee?: { map: Map<number, Element> } };
  const element = id === null ? null : w.__kazibee?.map.get(id);
  if (element) element.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
  else scrollBy({ top: deltaY, behavior: 'instant' as ScrollBehavior });
  return { scrollY: Math.round(scrollY) };
}
