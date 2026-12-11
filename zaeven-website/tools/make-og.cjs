// Rendert public/assets/img/og.jpg (1200x630) aus den Bausteinen der Startseite.
// Vorher den Dev-Server starten: npm run dev  (Port 8888 oder PORT=...)
// Dann: node tools/make-og.cjs [http://localhost:8888]
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.argv[2] || 'http://localhost:8888';
const OUT = path.join(__dirname, '..', 'public', 'assets', 'img', 'og.jpg');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await p.goto(BASE + '/', { waitUntil: 'networkidle' });
  await p.evaluate(() => {
    const inner = document.querySelector('.hero__inner').cloneNode(true);
    inner.querySelector('.presale').remove();
    inner.style.cssText = 'width:1060px;max-width:none;margin:0;position:absolute;left:0;top:0;transform-origin:0 0;';
    const og = document.createElement('div');
    og.id = 'og';
    og.style.cssText = 'position:fixed;inset:0;width:1200px;height:630px;z-index:99999;overflow:hidden;background:var(--paper) url(/assets/img/paper.jpg);';
    const left = document.createElement('div');
    left.style.cssText = 'position:absolute;left:52px;top:22px;width:520px;height:586px;';
    left.appendChild(inner);
    og.appendChild(left);
    const strip = document.createElement('img');
    strip.src = '/assets/img/purple-tall.webp';
    strip.style.cssText = 'position:absolute;right:-150px;top:-40px;height:720px;width:auto;transform:rotate(3deg);filter:var(--shadow-cutout);';
    og.appendChild(strip);
    const right = document.createElement('div');
    right.style.cssText = 'position:absolute;left:630px;top:0;width:430px;height:630px;display:flex;flex-direction:column;justify-content:center;gap:18px;color:var(--ink);';
    right.innerHTML = `
      <div style="background:var(--paper-light);padding:26px 28px 24px;box-shadow:6px 6px 0 var(--purple);transform:rotate(-1.5deg)">
        <p style="margin:0 0 6px;font:700 22px/1 var(--f-cond);letter-spacing:.14em;text-transform:uppercase;color:var(--purple)">Vorverkauf ab</p>
        <p style="margin:0;font:700 64px/0.95 var(--f-cond);letter-spacing:.01em">11.12.2026</p>
        <p style="margin:6px 0 0;font:600 28px/1 var(--f-cond);letter-spacing:.06em;text-transform:uppercase">Freitag · 18 Uhr</p>
      </div>
      <div style="background:var(--ink);color:var(--paper-light);padding:18px 24px;transform:rotate(1deg)">
        <p style="margin:0;font:700 30px/1.05 var(--f-cond);letter-spacing:.06em;text-transform:uppercase">12 Städte</p>
        <p style="margin:4px 0 0;font:500 22px/1.1 var(--f-cond);letter-spacing:.04em">06.08. – 22.10.2027</p>
      </div>`;
    og.appendChild(right);
    document.body.appendChild(og);
    document.documentElement.style.overflow = 'hidden';
    const h = inner.getBoundingClientRect().height;
    const s = Math.min(520 / 1060, 586 / h);
    inner.style.transform = `scale(${s})`;
    window.__s = { h, s };
  });
  await p.waitForTimeout(800);

  await p.screenshot({ path: OUT, type: 'jpeg', quality: 86, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  await b.close();
  console.log('geschrieben:', OUT);
})();
