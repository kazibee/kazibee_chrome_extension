import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';

const bundled = await build({ entryPoints: ['src/page-scripts.ts'], bundle: true, write: false, format: 'esm', platform: 'browser' });
const { observePage, locateElement, submitForm } = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'));

const FIXTURE = `<!doctype html><title>Form</title><body>
  <form id="f" onsubmit="event.preventDefault(); document.title = 'submitted:' + (event.submitter ? event.submitter.id : 'none') + ':' + this.q.value">
    <input name="q" aria-label="Query" value="">
    <button id="go" type="submit">Go</button>
    <button id="nope" type="button">Not submit</button>
  </form>
  <a id="link" href="#x">Link</a>
</body>`;

test('locateElement marks form submit controls; submitForm submits the owning form through its handlers', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(FIXTURE);
    const obs = await page.evaluate(`(${observePage.toString()})(300, 6000)`);
    const id = label => obs.elements.find(e => (e.label ?? e.text) === label).id;
    const submits = await page.evaluate(`[${id('Query')}, ${id('Go')}, ${id('Not submit')}, ${id('Link')}].map(i => (${locateElement.toString()})(i).submits)`);
    assert.deepEqual(submits, [false, true, false, false]);

    await page.fill('[name=q]', 'duck');
    // Enter path: the focused field's form, no submitter.
    await page.focus('[name=q]');
    assert.equal(await page.evaluate(`(${submitForm.toString()})(null)`), true);
    assert.equal(await page.title(), 'submitted:none:duck');
    // Click path: the submit button is the submitter.
    assert.equal(await page.evaluate(`(${submitForm.toString()})(${id('Go')})`), true);
    assert.equal(await page.title(), 'submitted:go:duck');
    // Nothing to submit for an element outside a form.
    assert.equal(await page.evaluate(`(${submitForm.toString()})(${id('Link')})`), false);
  } finally {
    await browser.close();
  }
});
