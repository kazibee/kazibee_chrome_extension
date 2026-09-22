import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const bundled = await build({ entryPoints: ['src/visual-capture.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { VisualCaptureService, pngDimensions } = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'));
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ioAAAAASUVORK5CYII=';
function fixture(change = {}, events = []) {
  let snapshots = 0;
  const viewport = { width: 1, height: 1, dpr: 1, scrollX: 0, scrollY: 0, scale: 1, offsetX: 0, offsetY: 0 };
  const browser = { url: 'https://example.test', title: '', viewport, elements: [], text: '' };
  globalThis.chrome = { scripting: { executeScript: async ({ target, func }) => {
    assert.equal(target.tabId, 17);
    if (func.name === 'observePage') return [{ documentId: 'doc', frameId: 0, result: browser }];
    snapshots++;
    return [{ documentId: snapshots > 1 ? change.documentId ?? 'doc' : 'doc', frameId: 0,
      result: { url: browser.url, timeOrigin: 1, viewport: snapshots > 1 ? { ...viewport, ...change.viewport } : viewport } }];
  } } };
  return new VisualCaptureService(async (tabId, method, params) => {
    assert.equal(tabId, 17);
    if (method === 'Input.dispatchMouseEvent') { events.push(params); return {}; }
    assert.equal(method, 'Page.captureScreenshot');
    assert.equal(params.captureBeyondViewport, false);
    return { data: png };
  });
}
test('captures pixels without any semantic DOM controls', async () => {
  const result = await fixture().capture(17);
  assert.equal(result.browser.elements.length, 0);
  assert.equal(result.pngBase64, png); assert.equal(result.width, 1);
  assert.equal(result.documentId, 'doc'); assert.equal(result.atomic, false);
  assert.match(result.sha256, /^[a-f0-9]{64}$/);
});
test('rejects document change during capture', async () => {
  await assert.rejects(fixture({ documentId: 'new-doc' }).capture(17), /STALE_CAPTURE/);
});
test('rejects viewport change during capture', async () => {
  await assert.rejects(fixture({ viewport: { scrollY: 10 } }).capture(17), /STALE_CAPTURE/);
});
test('rejects overlapping capture on the same tab', async () => {
  const service = fixture();
  const first = service.capture(17);
  await assert.rejects(service.capture(17), /BUSY/);
  await first;
  await service.capture(17);
});
test('clicks a pixel point without DOM and consumes the observation once', async () => {
  const events = [];
  const service = fixture({}, events);
  const capture = await service.capture(17);
  await service.click(17, capture.observationId, 0.5, 0.5);
  assert.deepEqual(events.map(event => event.type), ['mousePressed', 'mouseReleased']);
  await assert.rejects(service.click(17, capture.observationId, 0.5, 0.5), /STALE_OBSERVATION/);
  assert.equal(events.length, 2);
});
test('rejects an out-of-viewport coordinate without input', async () => {
  const events = [];
  const service = fixture({}, events);
  const capture = await service.capture(17);
  await assert.rejects(service.click(17, capture.observationId, 5, 5), /INVALID_POINT/);
  assert.equal(events.length, 0);
});
test('rejects malformed, truncated and oversized PNGs', () => {
  assert.throws(() => pngDimensions(new Uint8Array(50)), /INVALID_PNG/);
  assert.throws(() => pngDimensions(Buffer.from(png, 'base64').subarray(0, 40)), /INVALID_PNG/);
  assert.throws(() => pngDimensions(new Uint8Array(8 * 1024 * 1024 + 1)), /INVALID_PNG/);
});
