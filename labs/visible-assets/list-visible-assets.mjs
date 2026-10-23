/**
 * Lab page function: lists the image assets a person can actually SEE in the viewport.
 * Self-contained (no module-scope closures) so it can be injected with chrome.scripting.executeScript
 * exactly like src/page-scripts.ts functions.
 *
 * Candidates: <img>/<picture> (currentSrc), CSS background-image url(...), inline <svg>, <canvas>.
 * Visibility: checkVisibility (display/visibility/opacity chain) → clipped-to-viewport rect ≥ minSide →
 * 3×3 sample grid through document.elementsFromPoint; a sample counts when nothing OPAQUE is painted
 * above the candidate at that point (transparent click-shield overlays do not hide an image).
 * Ancestor overflow clipping falls out of the hit test: a clipped-away point never hits the candidate.
 */
export function listVisibleAssets(options) {
  const { minSide = 16, maxScan = 8000, includeInline = true } = options ?? {};
  const started = performance.now();
  const vw = innerWidth, vh = innerHeight;
  const urlOf = value => { const m = /url\((['"]?)(.*?)\1\)/.exec(value ?? ''); return m ? new URL(m[2], location.href).href : null; };
  const perf = new Map(performance.getEntriesByType('resource').map(e => [e.name, e]));
  const isOpaquePainter = el => {
    if (el instanceof HTMLImageElement || el instanceof HTMLVideoElement || el instanceof HTMLCanvasElement || el instanceof SVGSVGElement) return true;
    const s = getComputedStyle(el);
    if (s.backgroundImage && s.backgroundImage !== 'none') return true;
    const m = /rgba?\(([^)]+)\)/.exec(s.backgroundColor);
    if (!m) return false;
    const parts = m[1].split(/[ ,/]+/).filter(Boolean);
    const alpha = parts.length > 3 ? Number(parts[3]) : 1;
    return alpha > 0.1 && Number(s.opacity) > 0.1;
  };
  const visibleFraction = (el, clip) => {
    let seen = 0, total = 0;
    for (const fx of [0.2, 0.5, 0.8]) for (const fy of [0.2, 0.5, 0.8]) {
      total++;
      const x = clip.left + clip.width * fx, y = clip.top + clip.height * fy;
      const stack = document.elementsFromPoint(x, y);
      const index = stack.findIndex(hit => hit === el || el.contains(hit));
      if (index === -1) continue;
      // Everything above the candidate must be see-through, and must not be its own descendant painter.
      if (stack.slice(0, index).some(above => !el.contains(above) && isOpaquePainter(above))) continue;
      seen++;
    }
    return seen / total;
  };
  const assets = [];
  const dropped = { hidden: 0, offscreen: 0, tiny: 0, occluded: 0, notLoaded: 0, duplicate: 0 };
  const consider = (el, kind, url, natural) => {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) { dropped.hidden++; return; }
    const r = el.getBoundingClientRect();
    const left = Math.max(0, r.left), top = Math.max(0, r.top), right = Math.min(vw, r.right), bottom = Math.min(vh, r.bottom);
    if (right <= left || bottom <= top) { dropped.offscreen++; return; }
    if (r.width < minSide || r.height < minSide || right - left < minSide || bottom - top < minSide) { dropped.tiny++; return; }
    const fraction = visibleFraction(el, { left, top, width: right - left, height: bottom - top });
    if (fraction === 0) { dropped.occluded++; return; }
    const entry = url ? perf.get(url) : undefined;
    assets.push({
      kind, url: url && url.length > 300 ? url.slice(0, 300) + '…' : url,
      alt: el.getAttribute('alt') ?? el.getAttribute('aria-label') ?? el.getAttribute('title') ?? null,
      rendered: [Math.round(r.width), Math.round(r.height)], natural,
      bounds: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      visibleFraction: Math.round(fraction * 100) / 100,
      // encodedBodySize is 0 for cross-origin resources without Timing-Allow-Origin: report unknown, never guess.
      bytes: entry && entry.encodedBodySize > 0 ? entry.encodedBodySize : null,
      _el: el,
    });
  };
  let scanned = 0;
  for (const el of document.querySelectorAll('*')) {
    if (++scanned > maxScan) break;
    if (el instanceof HTMLImageElement) {
      if (!el.complete || el.naturalWidth === 0) { dropped.notLoaded++; continue; }
      consider(el, 'img', el.currentSrc || el.src, [el.naturalWidth, el.naturalHeight]);
      continue;
    }
    if (includeInline && el instanceof SVGSVGElement && !(el.parentElement?.closest('svg'))) { consider(el, 'svg', null, null); continue; }
    if (includeInline && el instanceof HTMLCanvasElement) { consider(el, 'canvas', null, [el.width, el.height]); continue; }
    const bg = getComputedStyle(el).backgroundImage;
    if (bg && bg !== 'none') { const url = urlOf(bg); if (url) consider(el, 'background', url, null); }
  }
  // Same URL shown several times: keep the largest instance so the model sees one entry per asset.
  const byUrl = new Map();
  const unique = [];
  for (const a of assets) {
    if (!a.url) { unique.push(a); continue; }
    const prev = byUrl.get(a.url);
    if (!prev) { byUrl.set(a.url, a); unique.push(a); continue; }
    dropped.duplicate++;
    if (a.rendered[0] * a.rendered[1] > prev.rendered[0] * prev.rendered[1]) { unique[unique.indexOf(prev)] = a; byUrl.set(a.url, a); }
  }
  const registry = new Map();
  window.__kazibeeAssets = registry;
  const out = unique.map((a, i) => { const { _el, ...rest } = a; registry.set(i + 1, _el); return { id: i + 1, ...rest }; });
  return { url: location.href, scanned, truncated: scanned > maxScan, elapsedMs: Math.round(performance.now() - started), dropped, assets: out };
}
