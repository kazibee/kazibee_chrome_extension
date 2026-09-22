// Local-only design build/render. No package changes, network, server, or Chrome extension API.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const ui = dirname(fileURLToPath(import.meta.url));
const root = resolve(ui, '../..');
const desktop = process.env.KAZIBEE_DESKTOP ?? resolve(root, '../../desktops/demo-assistant');
const desktopRequire = createRequire(join(desktop, 'package.json'));
const localRequire = createRequire(join(root, 'package.json'));
const postcss = desktopRequire('postcss');
const tailwind = desktopRequire('tailwindcss');
const theme = desktopRequire('./tailwind.config.cjs').theme;
const fragment = await readFile(join(ui, 'states.html'), 'utf8');
assert(!/<(?:html|head|body|style)\b|\sstyle=/i.test(fragment), 'Component must remain wrapper-free and Tailwind-only');
assert(!/chrome\.|https?:\/\//.test(fragment), 'No runtime calls or remote assets');
const ids = [...fragment.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
assert.equal(ids.length, new Set(ids).size, 'Duplicate IDs');
const css = await postcss([tailwind({
  content: [{ raw: fragment + '<body class="bg-surface-base">', extension: 'html' }],
  theme, plugins: [],
})]).process('@tailwind base;\n@tailwind components;\n@tailwind utilities;', { from: undefined });
const tokens = await readFile(join(desktop, 'ui/styles/tokens.css'), 'utf8');
await writeFile(join(ui, 'preview.css'), tokens + '\n' + css.css);
for (const mode of ['light', 'dark']) {
  await writeFile(join(ui, 'preview-' + mode + '.html'),
    '<!doctype html>\n<html lang="en" data-theme="' + mode + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kazibee — design review (' + mode + ')</title><link rel="stylesheet" href="preview.css"></head><body class="bg-surface-base"><main>' +
    fragment + '</main><script src="preview.js"></script></body></html>\n');
}
console.log('Built local light/dark previews from desktop semantic tokens and Tailwind.');
if (process.argv.includes('--build-only')) process.exit(0);

const { chromium } = localRequire('playwright');
const browser = await chromium.launch({ headless: true });
const results = [];
try {
  await mkdir(join(ui, 'screenshots'), { recursive: true });
  for (const mode of ['light', 'dark']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/^https?:/, route => route.abort());
    await page.goto(pathToFileURL(join(ui, 'preview-' + mode + '.html')).href);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('article').count(), 13);
    for (const width of [1440, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal overflow');
      await page.screenshot({ path: join(ui, 'screenshots', mode + '-' + width + '.png'), fullPage: true });
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    await page.keyboard.press('Tab');
    assert(await page.locator('a').first().evaluate(el => el === document.activeElement), 'First Tab reaches theme link');
    assert.equal(await page.locator('a').first().evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
    await page.screenshot({ path: join(ui, 'screenshots', mode + '-focus.png') });
    const disconnect = page.locator('#open button').first();
    await disconnect.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('demo-feedback').textContent.includes('Disconnect'));
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.getElementById('demo-feedback').textContent.includes('Disconnect'));
    assert.equal(await page.locator('#open button[disabled]').isEnabled(), false);
    await page.locator('#failed').screenshot({ path: join(ui, 'screenshots', mode + '-cleanup.png') });
    await page.locator('#narrow').screenshot({ path: join(ui, 'screenshots', mode + '-long-title.png') });
    assert.deepEqual(errors, []);
    results.push({ theme: mode, checks: ['13 states', '1440/320 no horizontal overflow', 'keyboard focus', 'Enter/Space feedback', 'disabled action', 'no page errors'] });
    await page.close();
  }
  await writeFile(join(ui, 'verification.json'), JSON.stringify({ results, visualInspection: 'REQUIRED — automated rendering is not visual approval' }, null, 2) + '\n');
  console.log(JSON.stringify(results));
} finally {
  await browser.close();
}
