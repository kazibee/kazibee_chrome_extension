/**
 * Visible-assets lab.
 *   node labs/visible-assets/run.mjs                 # adversarial fixture, asserts expectations
 *   node labs/visible-assets/run.mjs <url> [<url>…]  # real pages: prints visible list vs everything the page loaded
 *
 * Mirrors what the extension can do: the page function is injected as a self-contained function
 * (chrome.scripting.executeScript in the extension), bytes come from the CDP Page domain
 * (chrome.debugger.sendCommand in the extension) so they are the tab's own cached, logged-in copy.
 */
import http from 'node:http';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { chromium } from '@playwright/test';
import { listVisibleAssets } from './list-visible-assets.mjs';

function png(width, height, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = buf => { let c = 0xffffffff; for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => [r, g, b]).flat())]);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const IMAGES = {
  'hero-bg.png': png(800, 200, [30, 90, 200]),
  'product.png': png(300, 200, [200, 60, 60]),
  'photo-1x.png': png(160, 120, [60, 160, 60]),
  'photo-2x.png': png(320, 240, [60, 200, 60]),
  'hidden-display.png': png(100, 100, [1, 1, 1]),
  'hidden-visibility.png': png(100, 100, [2, 2, 2]),
  'hidden-opacity.png': png(100, 100, [3, 3, 3]),
  'below-fold.png': png(200, 200, [4, 4, 4]),
  'lazy-below.png': png(200, 200, [5, 5, 5]),
  'pixel.png': png(1, 1, [6, 6, 6]),
  'covered.png': png(200, 150, [7, 7, 7]),
  'shielded.png': png(200, 150, [180, 120, 20]),
  'scroller-clipped.png': png(150, 100, [8, 8, 8]),
  'carousel-offscreen.png': png(300, 150, [9, 9, 9]),
  'repeated.png': png(64, 64, [120, 20, 160]),
  'private.png': png(240, 160, [20, 160, 160]),
  'cross-origin.png': png(180, 120, [160, 20, 100]),
};

const EXPECT_VISIBLE = ['hero-bg.png', 'product.png', 'photo-2x.png', 'shielded.png', 'repeated.png', 'private.png', 'cross-origin.png'];
const EXPECT_HIDDEN = ['hidden-display.png', 'hidden-visibility.png', 'hidden-opacity.png', 'below-fold.png', 'lazy-below.png', 'pixel.png', 'covered.png', 'scroller-clipped.png', 'carousel-offscreen.png', 'photo-1x.png'];

function fixture(otherOrigin) {
  return `<!doctype html><html><head><title>Visible assets fixture</title><style>
  body { margin: 0; font-family: sans-serif; width: 1200px; }
  .hero { height: 200px; background: url(/img/hero-bg.png) center/cover; color: white; }
  .row { display: flex; gap: 12px; padding: 12px; position: relative; }
  .cover { position: absolute; left: 0; top: 0; width: 200px; height: 150px; background: #fff; }
  .shield { position: absolute; left: 0; top: 0; width: 200px; height: 150px; background: transparent; }
  .scroller { width: 150px; height: 100px; overflow: hidden; }
  .scroller-inner { margin-top: 110px; }
  .carousel { width: 300px; overflow: hidden; }
  .track { display: flex; transform: translateX(0); }
  </style></head><body>
  <div class="hero"><h1>Hero with CSS background</h1></div>
  <div class="row">
    <img src="/img/product.png" alt="Product shot" width="300" height="200">
    <img src="/img/photo-1x.png" srcset="/img/photo-1x.png 1x, /img/photo-2x.png 2x" alt="Responsive photo" width="160" height="120">
    <img src="/img/hidden-display.png" style="display:none" alt="display none">
    <span style="visibility:hidden"><img src="/img/hidden-visibility.png" alt="visibility hidden"></span>
    <img src="/img/hidden-opacity.png" style="opacity:0" alt="opacity 0">
    <img src="/img/pixel.png" width="1" height="1" alt="">
    <svg width="24" height="24" aria-label="menu icon"><rect width="24" height="24" fill="#333"/></svg>
    <canvas id="chart" width="120" height="80"></canvas>
  </div>
  <div class="row">
    <div style="position:relative;width:200px;height:150px"><img src="/img/covered.png" alt="covered by opaque div" width="200" height="150"><div class="cover"></div></div>
    <div style="position:relative;width:200px;height:150px"><img src="/img/shielded.png" alt="under transparent click shield" width="200" height="150"><div class="shield"></div></div>
    <div class="scroller"><div class="scroller-inner"><img src="/img/scroller-clipped.png" alt="clipped by scroller" width="150" height="100"></div></div>
    <div class="carousel"><div class="track"><div style="min-width:300px;height:150px;background:#eee">Slide 1 (text)</div><img src="/img/carousel-offscreen.png" alt="slide 2" width="300" height="150" style="min-width:300px"></div></div>
  </div>
  <div class="row">
    <img src="/img/repeated.png" alt="avatar" width="64" height="64">
    <img src="/img/repeated.png" alt="avatar" width="32" height="32">
    <img src="/img/private.png" alt="Logged-in only image" width="240" height="160">
    <img src="${otherOrigin}/img/cross-origin.png" alt="CDN image" width="180" height="120">
  </div>
  <div style="height:2000px"></div>
  <img src="/img/below-fold.png" alt="below the fold" width="200" height="200">
  <img src="/img/lazy-below.png" loading="lazy" alt="lazy below" width="200" height="200">
  <script>const c = document.getElementById('chart').getContext('2d'); c.fillStyle = '#e80'; c.fillRect(0, 0, 120, 80);</script>
  </body></html>`;
}

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/') {
      const port = server.address().port;
      res.writeHead(200, { 'content-type': 'text/html', 'set-cookie': 'session=lab-user; Path=/; SameSite=Lax' });
      return res.end(fixture(`http://localhost:${port}`));
    }
    const name = url.pathname.replace('/img/', '');
    if (name === 'private.png' && !/session=lab-user/.test(req.headers.cookie ?? '')) { res.writeHead(403); return res.end('login required'); }
    const body = IMAGES[name];
    if (!body) { res.writeHead(404); return res.end(); }
    // Cache headers like a real CDN; no Timing-Allow-Origin, so cross-origin sizes are hidden from the page.
    res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'max-age=3600' });
    res.end(body);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/** Everything the page loaded as an image, from the CDP resource tree — what an unfiltered listing would show. */
async function allImageResources(cdp) {
  const { frameTree } = await cdp.send('Page.getResourceTree');
  const out = [];
  const walk = node => { for (const r of node.resources) if (r.type === 'Image') out.push({ url: r.url, frameId: node.frame.id, mimeType: r.mimeType, contentSize: r.contentSize }); (node.childFrames ?? []).forEach(walk); };
  walk(frameTree);
  return { mainFrameId: frameTree.frame.id, images: out };
}

/** The tab's own copy of the bytes (cache, cookies already applied): Page.getResourceContent. */
async function readBytes(cdp, frameId, url) {
  try {
    const { content, base64Encoded } = await cdp.send('Page.getResourceContent', { frameId, url });
    return { ok: true, buffer: Buffer.from(content, base64Encoded ? 'base64' : 'utf8') };
  } catch (error) { return { ok: false, error: String(error.message ?? error).slice(0, 160) }; }
}

async function inspect(page, cdp) {
  const listing = await page.evaluate(`(${listVisibleAssets.toString()})({})`);
  const resources = await allImageResources(cdp);
  for (const asset of listing.assets) {
    if (!asset.url || asset.url.startsWith('data:')) continue;
    const frameId = resources.images.find(r => r.url === asset.url)?.frameId ?? resources.mainFrameId;
    const bytes = await readBytes(cdp, frameId, asset.url);
    asset.cdpBytes = bytes.ok ? bytes.buffer.length : null;
    asset.cdpError = bytes.ok ? undefined : bytes.error;
    asset.sha = bytes.ok ? crypto.createHash('sha256').update(bytes.buffer).digest('hex').slice(0, 12) : undefined;
  }
  return { listing, resources };
}

async function runFixture(browser) {
  const server = await startServer();
  const base = `http://127.0.0.1:${server.address().port}`;
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.enable');
  await page.goto(base + '/', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  const { listing, resources } = await inspect(page, cdp);
  server.close();

  const names = listing.assets.map(a => a.url?.split('/img/')[1] ?? `<${a.kind}>`);
  const checks = [];
  for (const n of EXPECT_VISIBLE) checks.push([`listed: ${n}`, names.includes(n)]);
  for (const n of EXPECT_HIDDEN) checks.push([`not listed: ${n}`, !names.includes(n)]);
  checks.push(['inline svg listed (≥16px)', listing.assets.some(a => a.kind === 'svg')]);
  checks.push(['canvas listed', listing.assets.some(a => a.kind === 'canvas')]);
  checks.push(['repeated.png listed once, largest instance', listing.assets.filter(a => a.url?.endsWith('repeated.png')).length === 1 && listing.assets.find(a => a.url?.endsWith('repeated.png')).rendered[0] === 64]);
  for (const a of listing.assets.filter(a => a.url)) {
    const n = a.url.split('/img/')[1];
    const expected = IMAGES[n];
    checks.push([`bytes via CDP match server file: ${n}`, a.cdpBytes === expected?.length && a.sha === crypto.createHash('sha256').update(expected).digest('hex').slice(0, 12)]);
  }
  const cross = listing.assets.find(a => a.url?.endsWith('cross-origin.png'));
  checks.push(['cross-origin: page-side size unknown (null), CDP size known', cross?.bytes === null && cross?.cdpBytes === IMAGES['cross-origin.png'].length]);

  console.log('\n== Fixture: visible listing ==');
  console.table(listing.assets.map(a => ({ id: a.id, kind: a.kind, asset: a.url?.split('/img/')[1] ?? a.alt, rendered: a.rendered.join('×'), natural: a.natural?.join('×') ?? '', vis: a.visibleFraction, pageBytes: a.bytes, cdpBytes: a.cdpBytes ?? a.cdpError ?? '' })));
  console.log('dropped:', listing.dropped, `scan ${listing.scanned} els in ${listing.elapsedMs} ms`);
  console.log(`unfiltered CDP resource tree: ${resources.images.length} images →`, resources.images.map(r => r.url.split('/img/')[1]).join(', '));
  console.log('\n== Checks ==');
  let failed = 0;
  for (const [name, ok] of checks) { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); }
  console.log(`\n${checks.length - failed}/${checks.length} passed`);
  await page.close();
  return failed;
}

async function runRealPage(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.enable');
  try { await page.goto(url, { waitUntil: 'load', timeout: 30_000 }); } catch (error) { console.log(`\n== ${url}: load failed: ${error.message.split('\n')[0]}`); await page.close(); return; }
  await page.waitForTimeout(1500);
  const { listing, resources } = await inspect(page, cdp);
  console.log(`\n== ${url} ==`);
  console.log(`page loaded ${resources.images.length} image resources; visible listing has ${listing.assets.length} (${listing.assets.filter(a => a.url).length} with a URL)`);
  console.log('dropped:', listing.dropped, `scan ${listing.scanned} els in ${listing.elapsedMs} ms${listing.truncated ? ' (TRUNCATED)' : ''}`);
  console.table(listing.assets.slice(0, 25).map(a => ({ id: a.id, kind: a.kind, alt: (a.alt ?? '').slice(0, 30), url: (a.url ?? '').slice(0, 70), rendered: a.rendered.join('×'), natural: a.natural?.join('×') ?? '', vis: a.visibleFraction, pageBytes: a.bytes, cdpBytes: a.cdpBytes ?? a.cdpError ?? '' })));
  await page.screenshot({ path: new URL(`./out-${new URL(url).hostname}.png`, import.meta.url).pathname });
  await page.close();
}

const browser = await chromium.launch();
let failed = 0;
try {
  const urls = process.argv.slice(2);
  if (urls.length === 0) failed = await runFixture(browser);
  else for (const url of urls) await runRealPage(browser, url);
} finally { await browser.close(); }
process.exit(failed ? 1 : 0);
