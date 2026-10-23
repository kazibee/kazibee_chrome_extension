import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const bundled = await build({ entryPoints: ['src/browser-control.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { BrowserControl } = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'));

function fakeChrome(open) {
  const calls = [];
  globalThis.chrome = {
    tabs: {
      onRemoved: { addListener() {} },
      onUpdated: { addListener() {}, removeListener() {} },
      get: async id => { if (!open.has(id)) throw new Error('No tab with id: ' + id); return { id, status: 'complete' }; },
      query: async () => [...open].map(id => ({ id, url: 'https://t' + id + '.test/', title: 'T' + id, active: false })),
      remove: async id => { calls.push(['remove', id]); open.delete(id); },
    },
    debugger: {
      onDetach: { addListener() {} },
      attach: async ({ tabId }) => { calls.push(['attach', tabId]); },
      detach: async ({ tabId }) => { calls.push(['detach', tabId]); },
      sendCommand: async () => ({ data: 'png' }),
    },
    scripting: { executeScript: async () => [{ result: { elements: [] } }] },
  };
  return calls;
}

test('close removes the named tab, detaches the debugger first, and returns the remaining tabs', async () => {
  const open = new Set([3, 4]);
  const calls = fakeChrome(open);
  const control = new BrowserControl();
  await control.handle('screenshot', { tabId: 4 });
  const result = await control.handle('close', { tabId: 4 });
  assert.deepEqual(calls, [['attach', 4], ['detach', 4], ['remove', 4]]);
  assert.equal(result.closed, 4);
  assert.deepEqual(result.tabs.map(tab => tab.id), [3]);
  delete globalThis.chrome;
});

test('close requires an explicit open tab id', async () => {
  const calls = fakeChrome(new Set([3]));
  const control = new BrowserControl();
  await assert.rejects(control.handle('close', {}), error => error.code === 'INVALID_INPUT');
  await assert.rejects(control.handle('close', { tabId: 9 }), error => error.code === 'NO_TAB');
  assert.deepEqual(calls, []);
  delete globalThis.chrome;
});
