import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';

const bundled = await build({ entryPoints: ['src/browser-control.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { BrowserControl } = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'));

const FIXTURE = `<!doctype html><title>Hover</title><style>
  .menu .sub { display: none; }
  .menu:hover .sub { display: block; }
  #tip { display: none; }
</style><body>
  <nav class="menu"><a href="#products" id="products">Products</a><div class="sub"><a href="#laptops">Laptops</a></div></nav>
  <button id="info" onmouseenter="document.getElementById('tip').style.display='block'" onclick="document.title='clicked'">Info</button>
  <div id="tip" role="tooltip"><a href="#details">Tooltip details</a></div>
</body>`;

/** chrome.* backed by a real Chromium page: executeScript → page.evaluate, debugger → CDP session. */
function realChrome(page, cdp) {
  return {
    tabs: {
      onRemoved: { addListener() {} }, onUpdated: { addListener() {}, removeListener() {} },
      get: async id => ({ id, status: 'complete' }),
    },
    debugger: { onDetach: { addListener() {} }, attach: async () => {}, sendCommand: async (_target, method, params) => cdp.send(method, params) },
    scripting: { executeScript: async ({ func, args = [] }) => [{ result: await page.evaluate(`(${func.toString()})(...${JSON.stringify(args)})`), documentId: 'doc' }] },
  };
}

test('hover opens CSS :hover menus and mouseenter tooltips without clicking', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(FIXTURE);
    const cdp = await page.context().newCDPSession(page);
    globalThis.chrome = realChrome(page, cdp);
    const control = new BrowserControl();
    const texts = obs => obs.elements.map(e => e.text);

    const before = await control.handle('observe', { tabId: 1 });
    assert.ok(!texts(before).includes('Laptops'), 'submenu hidden before hover');
    const productsId = before.elements.find(e => e.text === 'Products').id;

    const menu = await control.handle('hover', { tabId: 1, id: productsId });
    assert.equal(menu.hovered, productsId);
    assert.ok(texts(menu).includes('Laptops'), 'CSS :hover submenu appears in the observation');

    const infoId = menu.elements.find(e => e.text === 'Info').id;
    const tip = await control.handle('hover', { tabId: 1, id: infoId });
    assert.ok(texts(tip).includes('Tooltip details'), 'mouseenter tooltip appears');
    assert.ok(!texts(tip).includes('Laptops'), 'moving the pointer away closes the previous hover menu');
    assert.equal(await page.title(), 'Hover', 'hover never clicks');
  } finally {
    await browser.close();
    delete globalThis.chrome;
  }
});
