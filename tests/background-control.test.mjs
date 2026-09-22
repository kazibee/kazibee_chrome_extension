import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const bundled = await build({ entryPoints: ['src/browser-control.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { BrowserControl } = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'));
test('navigation and screenshots never activate a tab', async () => {
  const mutations = [];
  const commands = [];
  globalThis.chrome = {
    tabs: {
      onRemoved: { addListener() {} },
      onUpdated: { addListener() {}, removeListener() {} },
      create: async options => { mutations.push(options); return { id: 17 }; },
      update: async (id, options) => { assert.equal(id, 17); mutations.push(options); return { id }; },
      get: async () => ({ id: 17, status: 'complete' }),
    },
    debugger: {
      onDetach: { addListener() {} }, attach: async () => {},
      sendCommand: async (target, method, params) => { commands.push({ target, method, params }); return { data: 'png' }; },
    },
    scripting: { executeScript: async () => [{ result: { elements: [] } }] },
  };
  const control = new BrowserControl();
  await control.handle('navigate', { url: 'https://example.test' });
  await control.handle('navigate', { url: 'https://example.test/next', tabId: 17 });
  assert.deepEqual(mutations, [{ url: 'https://example.test', active: false }, { url: 'https://example.test/next' }]);
  const screenshot = await control.handle('screenshot', { tabId: 17 });
  assert.equal(screenshot.dataUrl, 'data:image/png;base64,png');
  assert.equal(mutations.length, 2);
  assert.equal(commands.at(-1).method, 'Page.captureScreenshot');
  assert.deepEqual(commands[0].target, { tabId: 17 });
});
