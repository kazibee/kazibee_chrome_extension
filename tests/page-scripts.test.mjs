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

function pick(element) {
  assert.ok(element, 'element present in the observation');
  const { tag, type, state, editable, value } = element;
  return { tag, type, state, editable, value };
}
