import { observePage, type PageObservation } from './page-scripts';

export type VisualViewport = {
  width: number; height: number; dpr: number; scrollX: number; scrollY: number;
  scale: number; offsetX: number; offsetY: number;
};
export type VisualCapture = {
  observationId: string; tabId: number; documentId: string; frameId: number;
  capturedAt: number; atomic: false; coordinateSpace: 'viewport-css-pixels';
  pngBase64: string; width: number; height: number; sha256: string;
  viewport: VisualViewport; browser: PageObservation;
};
type Snapshot = { documentId: string; frameId: number; url: string; timeOrigin: number; viewport: VisualViewport };
type Send = (tabId: number, method: string, params: Record<string, unknown>) => Promise<unknown>;
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_PIXELS = 16_777_216;

export function captureMetadata() {
  const visual = window.visualViewport;
  return {
    url: location.href, timeOrigin: performance.timeOrigin,
    viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio,
      scrollX, scrollY, scale: visual?.scale ?? 1,
      offsetX: visual?.offsetLeft ?? 0, offsetY: visual?.offsetTop ?? 0 },
  };
}

export function pngDimensions(bytes: Uint8Array): { width: number; height: number } {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 45 || bytes.length > MAX_BYTES || signature.some((value, i) => bytes[i] !== value)) {
    throw new Error('INVALID_PNG');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452) throw new Error('INVALID_PNG');
  const width = view.getUint32(16), height = view.getUint32(20);
  if (!width || !height || width * height > MAX_PIXELS) throw new Error('IMAGE_TOO_LARGE');
  validateChunks(view, bytes.length);
  return { width, height };
}

function validateChunks(view: DataView, byteLength: number): void {
  let offset = 8, data = false;
  while (offset + 12 <= byteLength) {
    const length = view.getUint32(offset), kind = view.getUint32(offset + 4);
    if (length > byteLength - offset - 12) throw new Error('INVALID_PNG');
    if (kind === 0x49444154) data = true;
    offset += length + 12;
    if (kind === 0x49454e44) {
      if (!data || length !== 0 || offset !== byteLength) throw new Error('INVALID_PNG');
      return;
    }
  }
  throw new Error('INVALID_PNG');
}

/** Pixels are primary; DOM is supplemental. Checks detect drift, not atomicity. */
export class VisualCaptureService {
  private readonly busy = new Set<number>();
  private readonly latest = new Map<number, Pick<VisualCapture, 'observationId' | 'documentId' | 'sha256' | 'viewport'>>();
  constructor(private readonly send: Send) {}

  async capture(tabId: number): Promise<VisualCapture> {
    if (this.busy.has(tabId)) throw new Error('BUSY');
    this.busy.add(tabId);
    try {
      const captured = await this.run(tabId);
      if (this.latest.size >= 32) this.latest.clear();
      this.latest.set(tabId, { observationId: captured.observationId, documentId: captured.documentId, sha256: captured.sha256, viewport: captured.viewport });
      return captured;
    }
    finally { this.busy.delete(tabId); }
  }

  async click(tabId: number, observationId: string, x: number, y: number): Promise<void> {
    if (this.busy.has(tabId)) throw new Error('BUSY');
    const retained = this.latest.get(tabId);
    if (!retained || retained.observationId !== observationId) throw new Error('STALE_OBSERVATION');
    const inside = Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 &&
      x < retained.viewport.width && y < retained.viewport.height;
    if (!inside) throw new Error('INVALID_POINT');
    this.busy.add(tabId);
    this.latest.delete(tabId);
    try {
      const fresh = await this.run(tabId);
      const unchanged = fresh.documentId === retained.documentId && fresh.sha256 === retained.sha256 &&
        JSON.stringify(fresh.viewport) === JSON.stringify(retained.viewport);
      if (!unchanged) throw new Error('STALE_OBSERVATION');
      const point = { x, y, button: 'left', clickCount: 1 };
      await this.send(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', ...point });
      await this.send(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', ...point });
    } finally { this.busy.delete(tabId); }
  }

  private async snapshot(tabId: number): Promise<Snapshot> {
    const [result] = await chrome.scripting.executeScript({ target: { tabId }, func: captureMetadata });
    if (!result?.documentId || !result.result) throw new Error('PAGE_UNAVAILABLE');
    const metadata = result.result;
    const v = metadata.viewport;
    if (v.width <= 0 || v.height <= 0 || !Number.isFinite(v.dpr) || v.dpr <= 0 ||
        v.scale !== 1 || v.offsetX !== 0 || v.offsetY !== 0) throw new Error('UNSUPPORTED_VIEWPORT');
    return { ...metadata, documentId: result.documentId, frameId: result.frameId };
  }

  private async run(tabId: number): Promise<VisualCapture> {
    const before = await this.snapshot(tabId);
    const [evidence] = await chrome.scripting.executeScript({
      target: { tabId }, func: observePage, args: [300, 6000],
    });
    if (evidence?.documentId !== before.documentId || !evidence.result) throw new Error('STALE_CAPTURE');
    const browser = evidence.result as PageObservation;
    if (JSON.stringify(browser).length > 180_000) throw new Error('EVIDENCE_TOO_LARGE');
    const capturedAt = Date.now();
    const screenshot = await this.send(tabId, 'Page.captureScreenshot', {
      format: 'png', fromSurface: true, captureBeyondViewport: false,
    }) as { data?: unknown };
    if (typeof screenshot?.data !== 'string' || screenshot.data.length > Math.ceil(MAX_BYTES / 3) * 4) {
      throw new Error('IMAGE_TOO_LARGE');
    }
    const pngBase64 = screenshot.data;
    const bytes = Uint8Array.from(atob(pngBase64), c => c.charCodeAt(0));
    const dimensions = pngDimensions(bytes);
    const after = await this.snapshot(tabId);
    if (JSON.stringify(before) !== JSON.stringify(after) || browser.url !== before.url) throw new Error('STALE_CAPTURE');
    const v = before.viewport;
    if (Math.abs(dimensions.width - v.width * v.dpr) > 1 ||
        Math.abs(dimensions.height - v.height * v.dpr) > 1) throw new Error('UNSUPPORTED_VIEWPORT: image=' + dimensions.width + 'x' + dimensions.height + ' viewport=' + v.width + 'x' + v.height + ' dpr=' + v.dpr);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return { observationId: crypto.randomUUID(), tabId, documentId: before.documentId,
      frameId: before.frameId, capturedAt, atomic: false, coordinateSpace: 'viewport-css-pixels',
      pngBase64, ...dimensions, sha256: Array.from(digest, b => b.toString(16).padStart(2, '0')).join(''),
      viewport: v, browser };
  }
}
