// Takes everything the film shows of the website from the website itself: the page before and after it turns gold, the
// night at 23:50 Uhr, the calendar sheets of the countdown, and the papers.
//   cd zaeven-website && PORT=4391 DEV_NOW=2026-12-31T10:00:00+01:00 DEV_CAPACITY=300 node tools/dev-server.mjs &
//   node zaeven-countdown-promo/tools/export_site.cjs            (from the repo root)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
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

(async () => {
  const browser = await chromium.launch();
  const phone = { width: 390, height: 844 };
  const shot = (page, name, opts = {}) => page.screenshot({ path: path.join(OUT, name), ...(name.endsWith('.jpg') ? { type: 'jpeg', quality: 92 } : {}), ...opts });

  // 1  the page as it was yesterday, and as it is today
  for (const [name, iso] of [['purple', '2026-12-30T21:00:00+01:00'], ['gold', '2026-12-31T12:00:00+01:00']]) {
    const page = await open(browser, iso, phone);
    await page.waitForTimeout(900);
    for (let y = 0; y < 7000; y += 600) { await page.evaluate((v) => scrollTo(0, v), y); await page.waitForTimeout(60); }
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(300);
    const head = await page.evaluate(() => {
      const h = [...document.querySelectorAll('body > header, header')].find((e) => ['sticky', 'fixed'].includes(getComputedStyle(e).position));
      const r = h.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: Math.ceil(r.height) };
    });
    const sections = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('main [id]')].filter((e) => e.offsetHeight > 200).map((e) => [e.id, Math.round(e.getBoundingClientRect().top + scrollY)])));
    if (name === 'gold') console.log('header', JSON.stringify(head), 'sections', JSON.stringify(sections));
    // the chat bubble alone, then the header alone, then the long page without either
    const bubble = await page.evaluate(() => { const e = [...document.querySelectorAll('body *')].find((x) => getComputedStyle(x).position === 'fixed' && x.offsetWidth > 40 && x.offsetWidth < 90); if (!e) return null; e.dataset.bubble = '1'; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
    if (name === 'gold') console.log('bubble', JSON.stringify(bubble));
    await shot(page, `${name}-head.jpg`, { clip: head });
    await shot(page, `${name}-top.jpg`);
    if (name === 'gold') {
      await css(page, '[data-bubble]{visibility:hidden!important}');
      await page.evaluate((y) => { const h = [...document.querySelectorAll('body > header, header')].find((e) => ['sticky', 'fixed'].includes(getComputedStyle(e).position)); h.style.visibility = 'hidden'; }, 0);
      await shot(page, 'gold-page.jpg', { fullPage: true, clip: { x: 0, y: 0, width: 390, height: 6400 } });
    }
    await page.context().close();
  }

  // 2  the night: on the phone (ten minutes to go), and as large as the film, cool and glowing
  const bare = '.nye__spark,.nye__sky{visibility:hidden!important}';
  {
    const page = await open(browser, '2026-12-31T23:50:02+01:00', { ...phone, motion: 'no-preference' });
    await page.waitForSelector('.nye[open]', { timeout: 15000 });
    await page.waitForTimeout(2600);
    await css(page, bare);
    await page.waitForTimeout(150);
    const pad = await page.evaluate(() => { const r = document.querySelector('.nye__pad').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    console.log('pad on the phone', JSON.stringify(pad));
    await shot(page, 'phone-night.jpg');
    await page.context().close();
  }
  {
    const page = await open(browser, '2026-12-31T23:50:02+01:00', { width: 540, height: 960, motion: 'no-preference' });
    await page.waitForSelector('.nye[open]', { timeout: 15000 });
    await page.waitForTimeout(2200);
    await css(page, `${bare} .nye__count,.nye__hint,.nye__close{visibility:hidden!important}`);
    for (const heat of [0, 1]) {
      await page.evaluate((v) => document.querySelector('.nye').style.setProperty('--heat', v), heat);
      await page.waitForTimeout(120);
      await shot(page, `night-${heat}.jpg`);
    }

    // 3  the sheets, large: 10 to 1 (there is no 0: that one is only on the website), an empty one, today's date, the binding
    const PAD = 800;
    const SHEETS = [null, ['night', 'dm'], ['cream', 'cond'], ['foil', 'brush'], ['white', 'playfair'], ['night', 'abril'], ['leaf', 'slant'], ['white', 'dm'], ['night', 'playfair'], ['foil', 'cond'], ['cream', 'abril']];
    const faces = SHEETS.map((s, n) => s && [`sheet-${n}`, s[0], `<b class="nye__num nye__num--${s[1]}${n > 9 ? ' nye__num--two' : ''}">${n}</b><span class="nye__unit">${n === 1 ? 'Sekunde' : 'Sekunden'}</span>`]).filter(Boolean);
    faces.push(['sheet-blank', 'cream', '']);
    faces.push(['sheet-31', 'cream', '<b class="nye__num nye__num--abril nye__num--two">31</b><span class="nye__unit">Dezember</span>']);
    await page.setViewportSize({ width: 1000, height: 1200 });
    await page.evaluate(({ faces, PAD }) => {
      document.querySelector('.nye').close();
      document.body.innerHTML = '';
      document.documentElement.style.background = document.body.style.background = 'none';
      const box = document.createElement('div');
      box.className = 'nye';
      box.setAttribute('style', `--pad:${PAD}px;position:absolute;inset:auto;left:60px;top:80px;width:${PAD}px;height:${PAD * 1.16}px;overflow:visible;background:none;display:block;text-align:center`);
      box.innerHTML = `<div class="nye__pad" style="position:absolute;inset:0;width:auto;height:auto">${faces.map(([id, paper, html]) => `<div class="nye__sheet nye__sheet--${paper}" id="${id}" style="display:none"><div class="nye__face">${html}</div></div>`).join('')}<div class="nye__bind" id="bind" style="display:none">Noch</div></div>`;
      document.body.append(box);
    }, { faces, PAD });
    await css(page, 'html,body,.nye{background:none!important} .nye__pad::before{display:none} html::before,html::after,body::before,body::after{display:none!important}');
    await page.waitForTimeout(500);
    for (const [id] of faces) {
      await page.evaluate((v) => { document.querySelectorAll('.nye__sheet').forEach((e) => { e.style.display = e.id === v ? 'block' : 'none'; }); }, id);
      await page.waitForTimeout(60);
      await page.locator(`#${id}`).screenshot({ path: path.join(OUT, `${id}.jpg`), type: 'jpeg', quality: 92, scale: 'css' });
    }
    await page.evaluate(() => { document.querySelectorAll('.nye__sheet').forEach((e) => { e.style.display = 'none'; }); document.querySelector('#bind').style.display = 'grid'; });
    await page.locator('#bind').screenshot({ path: path.join(OUT, 'bind.png'), omitBackground: true, scale: 'css' });
    await page.context().close();
  }
  await browser.close();

  // 4  papers and brushes, as they are
  for (const f of ['gold-bg.jpg', 'gold-paper.jpg', 'gold-brush-wide.webp', 'gold-strip.webp', 'gold-swatch-light.webp', 'gold-light.webp', 'gold-patch.webp', 'purple-bg.jpg', 'brush-wide.webp', 'tape-1.webp', 'logo.svg']) fs.copyFileSync(path.join(WEB, f), path.join(OUT, f));
  console.log(fs.readdirSync(OUT).map((f) => `${f} ${Math.round(fs.statSync(path.join(OUT, f)).size / 1024)}`).join(' KB, '), 'KB');
})();
