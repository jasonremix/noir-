// Takes everything the film shows of the website from the website itself, as it is on 1 January 2027: the night of the
// countdown, the sheets, the cut-out letters, the ticket with the code, the shop with the code redeemed, the poster.
//   cd zaeven-website && PORT=4391 DEV_NOW=2027-01-01T12:00:00+01:00 DEV_CAPACITY=300 node tools/dev-server.mjs &
//   node zaeven-neujahr-promo/tools/export_site.cjs            (from the repo root)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const SITE = process.env.SITE || 'http://localhost:4391';
const OUT = path.join(__dirname, '..', 'assets', 'img');
const WEB = path.join(__dirname, '..', '..', 'zaeven-website', 'public', 'assets', 'img');
fs.mkdirSync(OUT, { recursive: true });

// a page whose clock starts at iso
async function open(browser, iso, { width, height, dpr = 2, motion = 'reduce' }) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: true, reducedMotion: motion });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('ERROR', e.message));
  await page.addInitScript((from) => {
    const D = Date, d0 = D.now(), base = D.parse(from), now = () => base + D.now() - d0;
    window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } };
  }, iso);
  await page.route('**/api/availability', (r) => r.abort());
  await page.goto(`${SITE}/`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const css = (page, content) => page.addStyleTag({ content });
const jpg = (name) => ({ path: path.join(OUT, name), type: 'jpeg', quality: 92 });
const box = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; }, sel);
const TODAY = '2027-01-01T12:00:00+01:00';

// the page on the phone, sharp enough for a close-up of the ticket: as it is, with an empty ticket (film.js puts the
// letters and prices on it, at the places in ticket.json), and the shop after the code has been redeemed
async function pages(browser) {
  const page = await open(browser, TODAY, { width: 390, height: 844, dpr: 3 });
  await page.waitForTimeout(700);
  for (let y = 0; y < 6500; y += 700) { await page.evaluate((v) => scrollTo(0, v), y); await page.waitForTimeout(50); }
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(200);
  await page.evaluate(() => [...document.querySelectorAll('body *')].filter((x) => ['fixed', 'sticky'].includes(getComputedStyle(x).position)).forEach((e) => { e.dataset.fixed = '1'; }));
  await css(page, '[data-fixed]{visibility:hidden!important}');
  const special = await box(page, '#silvester'), clip = { x: 0, y: Math.round(special.y), width: 390, height: Math.round(special.height) };
  const ticket = await page.evaluate((top) => {
    const n = (v) => +v.toFixed(2), rect = (e) => { const b = e.getBoundingClientRect(); return { x: n(b.x), y: n(b.y + scrollY - top), w: n(b.width), h: n(b.height) }; };
    const texts = (li) => { // every text of a row: its left edge, its baseline (Barlow's ascent is 1 em), size and colour
      const walk = document.createTreeWalker(li, NodeFilter.SHOW_TEXT), out = [];
      while (walk.nextNode()) {
        const t = walk.currentNode, e = t.parentElement, c = getComputedStyle(e), r = document.createRange(); r.selectNodeContents(t);
        const b = r.getBoundingClientRect(); if (!t.textContent.trim() || b.width < 3) continue;
        const size = parseFloat(c.fontSize); out.push({ text: c.textTransform === 'uppercase' ? t.textContent.toUpperCase() : t.textContent, x: n(b.x), y: n(b.y + scrollY - top + b.height / 2 + size * 0.4), w: n(b.width), size: n(size), weight: c.fontWeight, family: c.fontFamily.split(',')[0], color: c.color, spacing: c.letterSpacing, line: c.textDecorationLine });
      }
      return out;
    };
    const cs = getComputedStyle(document.querySelector('.coupon__prices li'));
    return {
      card: rect(document.querySelector('.coupon')), button: rect(document.querySelector('[data-special-redeem]')), rule: { color: cs.borderBottomColor, w: cs.borderBottomWidth },
      letters: [...document.querySelectorAll('.coupon__letters .ransom__l')].map((e) => ({ c: e.textContent, k: +e.className.match(/--(\d)/)[1], em: parseFloat(getComputedStyle(e).fontSize), ...rect(e) })),
      rows: [...document.querySelectorAll('.coupon__prices li')].map((e) => ({ ...rect(e), texts: texts(e) })),
    };
  }, special.y);
  fs.writeFileSync(path.join(OUT, 'ticket.json'), JSON.stringify(ticket, null, 1));
  await page.screenshot({ ...jpg('page-special.jpg'), fullPage: true, clip });
  await css(page, '.is-blank :is(.coupon__letters, .coupon__prices){visibility:hidden!important}');
  await page.evaluate(() => document.querySelector('.coupon').classList.add('is-blank'));
  await page.screenshot({ ...jpg('page-blank.jpg'), fullPage: true, clip });
  await page.evaluate(() => document.querySelector('.coupon').classList.remove('is-blank'));
  await page.click('[data-special-redeem]');
  await page.waitForTimeout(1800);
  await page.evaluate(() => { scrollTo(0, 0); document.activeElement?.blur(); });
  await css(page, '[data-fixed]{visibility:hidden!important}');
  await page.waitForTimeout(300);
  const shop = await box(page, '#tickets'), card = await box(page, '#tickets .ticket, #tickets label');
  await page.screenshot({ ...jpg('page-shop.jpg'), fullPage: true, clip: { x: 0, y: Math.round(shop.y), width: 390, height: 1240 } });
  console.log('ticket', JSON.stringify(ticket).slice(0, 1500), '\nshop', JSON.stringify(shop), 'card', JSON.stringify(card), await page.evaluate(() => document.querySelector('[data-special-status]').textContent));
  await page.context().close();
}

// the poster: the top of the home page without the bars around it
async function poster(browser) {
  const page = await open(browser, TODAY, { width: 390, height: 844, dpr: 3 });
  await page.waitForTimeout(700);
  const parts = await page.evaluate(() => {
    const hero = document.querySelector('.hero') || document.querySelector('main section'), t = document.querySelector('.hero__title') || hero;
    return { hero: hero.className, kids: [...hero.querySelectorAll('*')].filter((e) => e.offsetHeight > 14).slice(0, 26).map((e) => { const r = e.getBoundingClientRect(); return [(e.className.baseVal ?? e.className).toString().slice(0, 34) || e.tagName, Math.round(r.x), Math.round(r.y + scrollY), Math.round(r.width), Math.round(r.height)]; }), title: t.className };
  });
  console.log('hero', JSON.stringify(parts));
  await page.evaluate(() => [...document.querySelectorAll('body *')].filter((x) => ['fixed', 'sticky'].includes(getComputedStyle(x).position)).forEach((e) => { e.style.visibility = 'hidden'; }));
  await page.screenshot({ ...jpg('hero.jpg'), fullPage: true, clip: { x: 0, y: 0, width: 390, height: 760 } });
  await page.context().close();
}

// the night: the sky alone, cool and glowing, and the crowd alone; then sheets and letters
async function night(browser) {
  const page = await open(browser, '2026-12-31T23:50:02+01:00', { width: 540, height: 960, motion: 'no-preference' });
  await page.waitForSelector('.nye[open]', { timeout: 15000 });
  await page.waitForTimeout(2000);
  await css(page, '.nye__spark,.nye__sky,.nye__count,.nye__hint,.nye__close{visibility:hidden!important}');
  const heat = (v) => page.evaluate((h) => document.querySelector('.nye').style.setProperty('--heat', h), v);
  for (const h of [0, 1]) { await heat(h); await css(page, '.nye__crowd{visibility:hidden!important}'); await page.waitForTimeout(150); await page.screenshot(jpg(`sky-${h}.jpg`)); }
  await css(page, '.nye__crowd{visibility:visible!important} .nye{background:none!important} .nye::before,.nye::after,.nye::backdrop{display:none!important} html,body{background:none!important} html::before,html::after,body::before,body::after{display:none!important} body>*:not(.nye){visibility:hidden!important}');
  const crowd = await box(page, '.nye__crowd');
  for (const h of [0, 1]) { await heat(h); await page.waitForTimeout(150); await page.screenshot({ path: path.join(OUT, `crowd-${h}.png`), omitBackground: true, clip: crowd }); }
  console.log('crowd', JSON.stringify(crowd));

  const PAD = 800;
  const faces = [['sheet-0', 'foil', '<b class="nye__num nye__num--abril">0</b><span class="nye__unit">Sekunden</span>'], ['sheet-jan', 'cream', '<b class="nye__num nye__num--abril">1</b><span class="nye__unit">Januar</span>']];
  await page.setViewportSize({ width: 1000, height: 1200 });
  await page.evaluate(({ faces, PAD }) => {
    document.querySelector('.nye').close();
    document.body.innerHTML = '';
    document.documentElement.classList.remove('is-moving');
    document.documentElement.style.background = document.body.style.background = 'none';
    const b = document.createElement('div');
    b.className = 'nye';
    b.setAttribute('style', `--pad:${PAD}px;position:absolute;inset:auto;left:60px;top:80px;width:${PAD}px;height:${PAD * 1.16}px;overflow:visible;background:none;display:block;text-align:center`);
    b.innerHTML = `<div class="nye__pad" style="position:absolute;inset:0;width:auto;height:auto">${faces.map(([id, paper, html]) => `<div class="nye__sheet nye__sheet--${paper}" id="${id}" style="display:none"><div class="nye__face">${html}</div></div>`).join('')}</div>`;
    document.body.append(b);
  }, { faces, PAD });
  await css(page, 'body *{visibility:visible!important} html,body,.nye{background:none!important} .nye__pad::before{display:none}');
  await page.waitForTimeout(400);
  for (const [id] of faces) {
    await page.evaluate((v) => { document.querySelectorAll('.nye__sheet').forEach((e) => { e.style.display = e.id === v ? 'block' : 'none'; }); }, id);
    await page.waitForTimeout(60);
    await page.locator(`#${id}`).screenshot({ ...jpg(`${id}.jpg`), scale: 'css' });
  }
  // the letters: the code as on the ticket (the site's own classes), and the year as at midnight
  const CODE = [['N', 1], ['E', 2], ['W', 4], ['Y', 6], ['E', 3], ['A', 5], ['R', 1], ['2', 2], ['0', 4], ['2', 6], ['7', 3]]; // as coupon() prints them
  const set = [...CODE.map(([c, k], i) => [`c${i}`, c, k]), ...[['2', 5], ['0', 4], ['2', 1], ['7', 3]].map(([c, k], i) => [`y${i}`, c, k])];
  await page.evaluate((set) => {
    document.body.innerHTML = `<p class="ransom nye__year" style="font-size:230px;position:absolute;left:60px;top:80px;margin:0;display:block">${set.map(([id, c, k]) => `<span id="${id}" class="ransom__l ransom__l--${k}" style="display:none">${c}</span>`).join('')}</p>`;
  }, set);
  for (const [id] of set) {
    await page.evaluate((v) => { document.querySelectorAll('.ransom__l').forEach((e) => { e.style.display = e.id === v ? '' : 'none'; e.style.transform = 'none'; }); }, id);
    await page.waitForTimeout(40);
    const r = await box(page, `#${id}`);
    await page.screenshot({ path: path.join(OUT, `letter-${id}.png`), omitBackground: true, scale: 'css', clip: { x: r.x - 14, y: r.y - 14, width: r.width + 28, height: r.height + 28 } });
  }
  await page.context().close();
}

(async () => {
  const browser = await chromium.launch();
  const want = (process.argv[2] || 'pages,poster,night').split(',');
  await Promise.all([['pages', pages], ['poster', poster], ['night', night]].filter(([n]) => want.includes(n)).map(([, f]) => f(browser)));
  await browser.close();
  // papers and brushes, as they are; the crowd is grainy, WebP keeps it small
  for (const h of [0, 1]) if (fs.existsSync(path.join(OUT, `crowd-${h}.png`))) { execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(OUT, `crowd-${h}.png`), '-c:v', 'libwebp', '-quality', '86', path.join(OUT, `crowd-${h}.webp`)]); fs.unlinkSync(path.join(OUT, `crowd-${h}.png`)); }
  for (const f of ['gold-bg.jpg', 'gold-paper.jpg', 'gold-brush-wide.webp', 'gold-strip.webp', 'tape-1.webp']) fs.copyFileSync(path.join(WEB, f), path.join(OUT, f));
  // the other sheets and the binding are the ones of the countdown film
  for (const f of ['sheet-1.jpg', 'sheet-2.jpg', 'sheet-3.jpg', 'sheet-4.jpg', 'bind.png']) fs.copyFileSync(path.join(__dirname, '..', '..', 'zaeven-countdown-promo', 'assets', 'img', f), path.join(OUT, f));
  console.log(fs.readdirSync(OUT).map((f) => `${f} ${Math.round(fs.statSync(path.join(OUT, f)).size / 1024)}`).join(' KB, '), 'KB');
})();
