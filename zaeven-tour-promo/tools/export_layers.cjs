// Exports the website hero's pieces as transparent PNG layers (2x) plus their positions,
// so the film animates the site's own art. Needs the site on http://localhost:8899
// (zaeven-website: PORT=8899 node tools/dev-server.mjs).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', 'assets', 'layers');
const TARGETS = [
  ['presents', '.presents'], ['logo', '.hero__logo'],
  ['crown', '.doodle--crown'], ['star', '.doodle--star'],
  ...[1, 2, 3, 4, 5, 6].map((i) => [`ransom${i}`, `.ransom__l--${i}`]),
  ...['purple-a', 'lav', 'purple-b', 'mask', 'rose', 'sweater', 'portrait', 'selfie', 'crownnote', 'tape-a', 'tape-b'].map((p) => [`piece-${p}`, `.piece--${p}`]),
  ['band', '.brush-band', '.brush-word'], ['brushword', '.brush-word'],
  ['tourline', '.tour-line'], ['tape', '.tape-label'],
];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 2200 }, deviceScaleFactor: 2 });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto('http://localhost:8899/', { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.addStyleTag({ content: 'html,body{background:transparent!important} html::before,html::after,body::before,body::after{display:none!important} body *{visibility:hidden!important; animation:none!important; transition:none!important}' });
  const style = await p.addStyleTag({ content: '/* target */' });
  const meta = {};
  const base = await p.evaluate(() => { const r = document.querySelector('.hero__inner').getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, w: r.width, h: r.height }; });
  for (const [name, sel, hideSel] of TARGETS) {
    await style.evaluate((el, [sel, hideSel]) => { el.textContent = `${sel}, ${sel} *{visibility:visible!important}` + (hideSel ? `${hideSel}, ${hideSel} *{visibility:hidden!important}` : ''); }, [sel, hideSel]);
    const r = await p.evaluate((sel) => { const el = document.querySelector(sel); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, sy: scrollY }; }, sel);
    const pad = 24;
    const clip = { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + 2 * pad, height: r.h + 2 * pad };
    await p.screenshot({ path: path.join(OUT, `${name}.png`), clip, omitBackground: true });
    meta[name] = { x: +(clip.x - base.x).toFixed(1), y: +(clip.y + r.sy - base.y).toFixed(1), w: +clip.width.toFixed(1), h: +clip.height.toFixed(1) };
  }
  fs.writeFileSync(path.join(OUT, 'layers.json'), JSON.stringify({ base: { w: base.w, h: base.h }, scale: 2, layers: meta }, null, 1));
  console.log(JSON.stringify(meta));
  await b.close();
})();
