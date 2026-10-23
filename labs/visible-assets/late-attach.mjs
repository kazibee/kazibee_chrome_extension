/** Late-attach check: the extension attaches chrome.debugger to a tab that finished loading long ago. Does Page.getResourceContent still return image bytes? */
import { chromium } from '@playwright/test';
import { listVisibleAssets } from './list-visible-assets.mjs';
const urls = process.argv.slice(2);
const b = await chromium.launch();
for (const url of urls) {
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(url, { waitUntil: 'load' }); await p.waitForTimeout(1500);
  const listing = await p.evaluate(`(${listVisibleAssets.toString()})({})`);
  const cdp = await p.context().newCDPSession(p); // attach AFTER load, like the extension
  await cdp.send('Page.enable');
  const { frameTree } = await cdp.send('Page.getResourceTree');
  let ok = 0, fail = 0; const errors = [];
  for (const a of listing.assets.filter(a => a.url)) {
    try { const r = await cdp.send('Page.getResourceContent', { frameId: frameTree.frame.id, url: a.url }); if (r.content.length) ok++; else fail++; }
    catch (e) { fail++; errors.push(e.message.slice(0, 100)); }
  }
  console.log(`${url}: late attach → ${ok} ok / ${fail} failed of ${ok + fail} listed URLs`, errors.slice(0, 2));
  await p.close();
}
await b.close();
