// Rendert public/assets/img/og.jpg (1200x630), das Bild der Link-Vorschau, aus dem Plakat der Startseite.
// Es bleibt über Monate stehen: keine Preise, keine Aktionen, keine Fristen hineinschreiben.
// Vorher den Dev-Server starten: npm run dev  (Port 8888 oder PORT=...)
// Dann: node tools/make-og.cjs [http://localhost:8888] [Zieldatei]
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.argv[2] || 'http://localhost:8888';
const OUT = process.argv[3] || path.join(__dirname, '..', 'public', 'assets', 'img', 'og.jpg');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await p.goto(BASE + '/', { waitUntil: 'networkidle' });
  await p.evaluate(() => {
    document.documentElement.classList.remove('is-xmas'); // das Bild bleibt länger stehen als der Weihnachts-Look
    const css = (el, text) => { el.style.cssText = text; return el; };
    const og = css(document.createElement('div'), 'position:fixed;inset:0;z-index:99999;overflow:hidden;background:var(--paper) url(/assets/img/paper.jpg);');
    og.innerHTML = '<img src="/assets/img/purple-tall.webp" alt="" style="position:absolute;right:-150px;top:-40px;height:720px;width:auto;transform:rotate(3deg);filter:var(--shadow-cutout)">';

    // links das Plakat, so groß wie es in die Höhe passt
    const poster = css(document.querySelector('.poster').cloneNode(true), 'position:absolute;left:44px;top:20px;width:620px;max-width:none;margin:0;transform-origin:0 0;');
    og.append(poster);

    const right = css(document.createElement('div'), 'position:absolute;left:640px;top:0;width:430px;height:630px;display:flex;flex-direction:column;justify-content:center;gap:20px;color:var(--ink);');
    right.innerHTML = `
      <div style="background:var(--paper-light);padding:28px 30px 26px;border:3px solid var(--ink);box-shadow:8px 8px 0 var(--purple);transform:rotate(-1.5deg)">
        <p style="margin:0;font:700 66px/.98 var(--f-cond);text-transform:uppercase">Tickets jetzt</p>
        <p style="margin:6px 0 0;font:700 39px/1 var(--f-cond);letter-spacing:.05em;text-transform:uppercase;color:var(--purple)">im Vorverkauf</p>
      </div>
      <div style="background:var(--ink);color:var(--paper-light);padding:20px 26px;transform:rotate(1deg)">
        <p style="margin:0;font:700 32px/1.05 var(--f-cond);letter-spacing:.05em;text-transform:uppercase">13 Städte</p>
        <p style="margin:5px 0 0;font:600 26px/1.1 var(--f-cond);letter-spacing:.03em">06.08. – 23.10.2027</p>
      </div>`;
    og.append(right);
    document.body.append(og);
    document.documentElement.style.overflow = 'hidden';
    poster.style.transform = `scale(${Math.min(1, 590 / poster.offsetHeight)})`;
  });
  await p.waitForTimeout(500);
  await p.screenshot({ path: OUT, type: 'jpeg', quality: 78 });
  await b.close();
  console.log('geschrieben:', OUT);
})();
