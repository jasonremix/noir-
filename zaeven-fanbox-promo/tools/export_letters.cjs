// Exports FANBOX as cut-out letters with the website's own ransom styles (site.css), one transparent
// PNG per letter, so the film's title is made of the same scraps and faces as "ON TOUR" on the poster.
// Run from the repo root: node zaeven-fanbox-promo/tools/export_letters.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const SITE = path.join(__dirname, '..', '..', 'zaeven-website', 'public');
const OUT = path.join(__dirname, '..', 'assets', 'letters');
// scrap + face per letter (classes of the site); pink stays reserved for the sale
const LETTERS = [['F', 1], ['A', 3], ['N', 4], ['B', 2], ['O', 1], ['X', 6]];
const TYPES = { '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
(async () => {
  const srv = http.createServer((q, r) => {
    const p = path.join(SITE, decodeURIComponent(q.url.split('?')[0]));
    if (q.url === '/x.html') { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/assets/css/site.css"><style>html,body{background:none!important}html::before,body::before,body::after{display:none!important}body{margin:0;padding:60px;font-size:300px}.ransom{gap:120px}.ransom__l{transform:none!important}</style><body><span class="ransom">' + LETTERS.map(([c, k]) => `<span class="ransom__l ransom__l--${k}">${c}</span>`).join('') + '</span>'); return; }
    if (!p.startsWith(SITE) || !fs.existsSync(p)) { r.statusCode = 404; r.end(); return; }
    r.setHeader('content-type', TYPES[path.extname(p)] || 'application/octet-stream'); r.end(fs.readFileSync(p));
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 2900, height: 520 } });
  await p.goto(`http://127.0.0.1:${srv.address().port}/x.html`, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  const boxes = await p.evaluate(() => [...document.querySelectorAll('.ransom__l')].map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }));
  for (const [i, r] of boxes.entries()) {
    const pad = 22;
    await p.screenshot({ path: path.join(OUT, `${i + 1}${LETTERS[i][0]}.png`), omitBackground: true, clip: { x: r.x - pad, y: r.y - pad, width: r.w + 2 * pad, height: r.h + 2 * pad } });
  }
  await b.close(); srv.close();
  console.log(boxes.map((r) => `${Math.round(r.w)}x${Math.round(r.h)}`).join(' '));
})();
