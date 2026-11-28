import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';

// observePage is serialized into the page by chrome.scripting.executeScript, so it is
// exercised here the same way: as source text evaluated inside a real Chromium document.
const bundled = await build({ entryPoints: ['src/page-scripts.ts'], bundle: true, write: false, format: 'esm', platform: 'browser' });
const { observePage } = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'));

const FIXTURE = `<!doctype html><title>Fixture</title><body>
  <input id="q" type="text" aria-label="Search" value="">
  <input id="remember" type="checkbox" checked aria-label="Remember me">
  <input id="opt" type="radio" name="r" aria-label="Option A">
  <div id="dark" role="switch" aria-checked="false" tabindex="0">Dark mode</div>
  <button id="save" disabled>Save</button>
  <button id="menu" aria-expanded="true" aria-pressed="true">Menu</button>
  <div role="tab" aria-selected="true" tabindex="0">Tab one</div>
  <select id="sel" aria-label="Size"><option>S</option><option selected>M</option></select>
  <details open><summary id="more">More</summary>hidden</details>
  <a href="/x">Plain link</a>
</body>`;

test('observePage reports the input type and a deterministic DOM state for every control', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(FIXTURE);
    const observed = await page.evaluate(`(${observePage.toString()})(300, 6000)`);
    const byLabel = Object.fromEntries(observed.elements.map(e => [e.label ?? e.text, e]));

    assert.equal(observed.title, 'Fixture');
    assert.deepEqual(pick(byLabel['Search']), { tag: 'input', type: 'text', state: null, editable: true, value: '' });
    assert.deepEqual(pick(byLabel['Remember me']), { tag: 'input', type: 'checkbox', state: 'checked', editable: false, value: 'on' });
    assert.deepEqual(pick(byLabel['Option A']), { tag: 'input', type: 'radio', state: 'unchecked', editable: false, value: 'on' });
    assert.deepEqual(pick(byLabel['Dark mode']), { tag: 'div', type: null, state: 'unchecked', editable: false, value: null });
    assert.deepEqual(pick(byLabel['Save']), { tag: 'button', type: null, state: 'disabled', editable: false, value: null });
    assert.deepEqual(pick(byLabel['Menu']), { tag: 'button', type: null, state: 'expanded pressed', editable: false, value: null });
    assert.deepEqual(pick(byLabel['Tab one']), { tag: 'div', type: null, state: 'selected', editable: false, value: null });
    assert.deepEqual(pick(byLabel['Size']), { tag: 'select', type: null, state: null, editable: false, value: 'M' });
    assert.deepEqual(pick(byLabel['More']), { tag: 'summary', type: null, state: 'expanded', editable: false, value: null });
    assert.deepEqual(pick(byLabel['Plain link']), { tag: 'a', type: null, state: null, editable: false, value: null });
    // Native controls that were never toggled carry no state noise.
    assert.equal(observed.elements.filter(e => e.state !== null).length, 7);
  } finally {
    await browser.close();
  }
});

// Shaped like Amazon's "Visiting from Canada?" chooser: a textless fixed backdrop plus a
// separate, roleless fixed panel, with the page's links underneath both.
const MODAL_FIXTURE = `<!doctype html><title>Modal</title><body style="margin:0">
  <a href="/deal" style="display:block;width:200px;height:40px">Toy deal</a>
  <div id="backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.5)"></div>
  <div style="position:fixed;top:100px;left:100px;width:300px;height:150px;background:#fff">
    Choose your Amazon website
    <a href="/stay" style="display:block">Stay on Amazon.com</a>
  </div>
</body>`;

test('observePage marks controls a pop-up covers and names the pop-up', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(MODAL_FIXTURE);
    const observed = await page.evaluate(`(${observePage.toString()})(300, 6000)`);
    const byText = Object.fromEntries(observed.elements.map(e => [e.text, e]));
    assert.equal(byText['Toy deal'].occluded, true);
    assert.equal(byText['Stay on Amazon.com'].occluded, false);
    assert.equal(observed.overlay.covers, 1);
    assert.match(observed.overlay.text, /Choose your Amazon website/);

    await page.evaluate(() => document.querySelectorAll('div').forEach(div => div.remove()));
    const cleared = await page.evaluate(`(${observePage.toString()})(300, 6000)`);
    assert.equal(cleared.elements[0].occluded, false);
    assert.equal(cleared.overlay, null);
  } finally {
    await browser.close();
  }
});

async function observeFixture(html) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(html);
    return await page.evaluate(`(${observePage.toString()})(300, 6000)`);
  } finally {
    await browser.close();
  }
}

test('a modal appended after the output cap still reports its dismiss control', async () => {
  const links = Array.from({ length: 320 }, (_, i) => `<a href="/p${i}" style="display:inline-block;width:20px;height:20px">${i}</a>`).join('');
  const observed = await observeFixture(`<!doctype html><body style="margin:0">${links}
    <div style="position:fixed;inset:0;background:rgba(0,0,0,.5)"></div>
    <div style="position:fixed;top:100px;left:100px;width:300px;height:150px;background:#fff">Sign up
      <button aria-label="Close">x</button></div></body>`);
  assert.equal(observed.elements.length, 300);
  const close = observed.elements.find(e => e.label === 'Close');
  assert.ok(close, 'dismiss button kept within the cap');
  assert.equal(close.occluded, false);
  assert.match(observed.overlay.text, /Sign up/);
});

test('a widget over only the center does not outvote the layer covering the rest', async () => {
  const observed = await observeFixture(`<!doctype html><body style="margin:0">
    <a href="/row" style="display:block;width:800px;height:100px">Wide row</a>
    <div role="dialog" aria-label="Cookie consent" style="position:fixed;inset:0;background:rgba(0,0,0,.3)"></div>
    <div style="position:fixed;left:350px;top:40px;width:100px;height:20px;background:#fff">Chat</div></body>`);
  assert.equal(observed.elements.find(e => e.text === 'Wide row').occluded, true);
  assert.equal(observed.overlay.label, 'Cookie consent');
});

test('a labelled icon-only dialog is not renamed after an unrelated sticky layer', async () => {
  const observed = await observeFixture(`<!doctype html><body style="margin:0">
    <nav style="position:sticky;top:0;z-index:10;background:#eee"><a href="/a">Home</a> <a href="/b">Deals</a></nav>
    <a href="/deal" style="display:block;width:200px;height:40px;margin-top:100px">Toy deal</a>
    <div role="dialog" aria-label="Newsletter" style="position:fixed;top:60px;left:0;right:0;bottom:0;background:rgba(0,0,0,.4)">
      <button aria-label="Dismiss" style="width:20px;height:20px"></button></div></body>`);
  assert.equal(observed.elements.find(e => e.text === 'Toy deal').occluded, true);
  assert.equal(observed.overlay.role, 'dialog');
  assert.equal(observed.overlay.label, 'Newsletter');
});

test('the overlay is the layer blocking the most controls, not the most samples', async () => {
  // Rows: side panel takes the 25% samples (2), backdrop the other 3 → backdrop dominates 3 rows.
  // Two small links sit fully under the side panel (5 samples each) → side panel wins 16–9 on samples only.
  const rows = [0, 1, 2].map(i => `<a href="/r${i}" style="position:absolute;left:0;top:${i * 100}px;width:800px;height:80px">Row ${i}</a>`).join('');
  const observed = await observeFixture(`<!doctype html><body style="margin:0">${rows}
    <a href="/s0" style="position:absolute;left:10px;top:400px;width:100px;height:20px">Small 0</a>
    <a href="/s1" style="position:absolute;left:10px;top:450px;width:100px;height:20px">Small 1</a>
    <div role="dialog" aria-label="Main" style="position:fixed;inset:0;background:rgba(0,0,0,.3)"></div>
    <div aria-label="Side" style="position:fixed;left:0;top:0;width:300px;height:600px;background:#fff"></div></body>`);
  assert.equal(observed.elements.filter(e => e.occluded).length, 5);
  assert.equal(observed.overlay.label, 'Main');
  assert.equal(observed.overlay.covers, 3);
});

test('a textless floating widget is not renamed after an unrelated sticky nav', async () => {
  const observed = await observeFixture(`<!doctype html><body style="margin:0">
    <nav style="position:sticky;top:0;background:#eee"><a href="/a">Home</a></nav>
    <a href="/deal" style="display:block;width:60px;height:40px;margin-top:200px">Deal</a>
    <div id="fab" style="position:fixed;left:0;top:180px;width:100px;height:100px;background:#09f"></div></body>`);
  assert.equal(observed.elements.find(e => e.text === 'Deal').occluded, true);
  assert.equal(observed.elements.find(e => e.text === 'Home').occluded, false);
  assert.equal(observed.overlay.tag, 'div');
  assert.equal(observed.overlay.role, null);
  assert.equal(observed.overlay.covers, 1);
});

test('hits inside shadow DOM count for the enclosing dialog', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><body style="margin:0">
      <a href="/deal" style="display:block;width:100px;height:40px">Deal</a>
      <div role="dialog" aria-label="Promo" style="position:absolute;left:0;top:0;width:300px;height:200px">
        <x-card></x-card></div></body>`);
    await page.evaluate(() => {
      const host = document.querySelector('x-card');
      host.attachShadow({ mode: 'open' }).innerHTML = '<div style="position:absolute;left:0;top:0;width:300px;height:200px;background:#fff"></div>';
    });
    const observed = await page.evaluate(`(${observePage.toString()})(300, 6000)`);
    assert.equal(observed.elements.find(e => e.text === 'Deal').occluded, true);
    assert.equal(observed.overlay.role, 'dialog');
    assert.equal(observed.overlay.label, 'Promo');
  } finally {
    await browser.close();
  }
});

test('a pop-up panel wider than the viewport is still named over its backdrop', async () => {
  const observed = await observeFixture(`<!doctype html><body style="margin:0">
    <a href="/deal" style="display:block;width:200px;height:40px">Toy deal</a>
    <div style="position:fixed;inset:0;background:rgba(0,0,0,.5)"></div>
    <div style="position:fixed;top:100px;left:100px;width:3000px;height:150px;background:#fff">
      Choose your Amazon website <a href="/stay" style="display:block">Stay on Amazon.com</a></div></body>`);
  assert.equal(observed.elements.find(e => e.text === 'Toy deal').occluded, true);
  assert.match(observed.overlay.text, /Choose your Amazon website/);
});

function pick(element) {
  assert.ok(element, 'element present in the observation');
  const { tag, type, state, editable, value } = element;
  return { tag, type, state, editable, value };
}
