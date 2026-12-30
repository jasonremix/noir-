// New Year's Eve. From 31.12., 0 Uhr, until 01.01., 23:59 Uhr the whole website is gold. In the last ten minutes of the
// year it counts down from 10 to 0, and after that everybody can watch the countdown again, as often as they like.
// This file knows what time it is, changes the look while the page is open and opens the countdown. The countdown itself
// (countdown.js) is only loaded when somebody gets to see it. All times: newYear in tour-data.js.
//
// To look at it at any time, also on other pages:
//   ?vorschau=gold         the golden look
//   ?vorschau=silvester    the start page on 31.12., with the special
//   ?vorschau=countdown    from shortly before 23:50 Uhr
//   ?vorschau=mitternacht  the last half minute of the year
import { TOUR, specialPhase } from "./tour-data.js";

const NY = TOUR.newYear;
const MIN = 6e4;
const root = document.documentElement;
const $$ = (sel) => [...document.querySelectorAll(sel)];

// ------------------------------------------------------------------ the clock
export const isGoldTime = (t, ny = NY) => Boolean(ny) && t >= Date.parse(ny.gold) && t < Date.parse(ny.until) + 1000;

// "before", "count" (the last ten minutes of the year) or "over" (it can be watched again)
export function yearPhase(t, ny = NY) {
  if (!ny) return "off";
  if (t < Date.parse(ny.countdown)) return "before";
  return t < Date.parse(ny.midnight) ? "count" : "over";
}

// What is on the sheet: the minutes from 10 to 1, then the last ten seconds, then 0. `left` in milliseconds.
export function numberAt(left) {
  if (left <= 0) return 0;
  return left > 1e4 ? Math.min(10, Math.ceil(left / MIN)) : Math.ceil(left / 1000);
}

export function clockText(left) {
  const s = Math.max(0, Math.ceil(left / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const preview = new URLSearchParams(globalThis.location?.search ?? "").get("vorschau");
const START = {
  silvester: specialPhase(Date.now()) === "before" && Date.parse(TOUR.special.start) + 36e5,
  countdown: NY && Date.parse(NY.countdown) - 7000,
  mitternacht: NY && Date.parse(NY.midnight) - 28e3,
}[preview];
export const previewShift = START ? START - Date.now() : 0; // the whole page then lives at that time
const alwaysGold = Boolean(NY) && ["gold", "silvester", "countdown", "mitternacht"].includes(preview);

// The clock of the device. What the server says is up to 15 seconds old (the answer comes from a cache), so it only
// counts where the device is completely wrong.
let offset = 0;
export const setClock = (byServer) => { offset = Math.abs(byServer) > 3e4 ? byServer : 0; };
export const now = () => Date.now() + (previewShift || offset);

// ------------------------------------------------------------------ the look
export const isGold = () => root.classList.contains("is-gold");
const joins = () => Boolean(NY && document.querySelector('script[src*="/gold.js"]')); // tickets and the internal pages stay as they are

// Pictures made of purple paper have a golden twin (data-gold). Until it is in place they are hidden (site.css).
export function dress(on) {
  root.classList.toggle("is-gold", on);
  const bar = document.querySelector('meta[name="theme-color"]');
  if (bar) bar.content = on ? "#eac667" : "#7a2f8e";
  for (const el of $$("[data-gold]")) {
    const key = el.hasAttribute("src") ? "src" : "href";
    if (on && !el.dataset.lila) {
      el.dataset.lila = el.getAttribute(key);
      el.setAttribute(key, el.dataset.gold);
    } else if (!on && el.dataset.lila) {
      el.setAttribute(key, el.dataset.lila);
      delete el.dataset.lila;
    }
  }
}

// The golden pictures have to be there before the look changes, or the page is bare for a moment.
const GOLD = ["paper.jpg", "bg.jpg", "strip.webp", "tall.webp", "patch.webp", "light.webp", "rose.webp", "edge-a.webp", "edge-b.webp", "crowd.jpg", "scrap-a.webp", "scrap-b.webp", "scrap-c.webp", "brush-wide.webp", "brush-wide-light.webp", "swatch.webp", "swatch-light.webp", "brushline.webp"];
let warmed = null;
const warm = () => (warmed ??= Promise.all(GOLD.map((name) => {
  const img = new Image();
  img.src = `/assets/img/gold-${name}`;
  return img.decode().catch(() => {});
})));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// A torn line from one point to another, for clip-path: polygon(). In percent.
export function torn(x0, y0, x1, y1, n, amp) {
  const out = [];
  const [dx, dy] = [x1 - x0, y1 - y0];
  const len = Math.hypot(dx, dy) || 1;
  let drift = 0;
  for (let i = 0; i <= n; i++) {
    drift = drift * 0.72 + (Math.random() - 0.5) * amp;
    const off = i === 0 || i === n ? 0 : drift + (Math.random() - 0.5) * amp * 0.45;
    out.push([x0 + (dx * i) / n - (dy / len) * off, y0 + (dy * i) / n + (dx / len) * off]);
  }
  return out;
}
export const polygon = (points) => `polygon(${points.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(", ")})`;

// While the page is open: a sheet of paper in the new colour is pulled over the window, from top to bottom.
let turning = null;
function turn(on) {
  turning ??= (async () => {
    if (on) await Promise.race([warm(), wait(4000)]);
    const { moving } = await import("./motion.js");
    if (!moving() || document.hidden || !document.body.animate) return dress(on);
    const sheet = document.createElement("div");
    sheet.className = `turn${on ? " is-gold" : ""}`;
    sheet.setAttribute("aria-hidden", "true");
    const edge = (inset) => [...torn(0, 4 + inset, 100, 4 + inset, 46, 1.1), ...torn(100, 96 - inset, 0, 96 - inset, 46, 1.1)];
    for (const inset of [0, 0.9]) {
      const layer = document.createElement("span");
      layer.style.clipPath = polygon(edge(inset));
      sheet.append(layer);
    }
    document.body.append(sheet);
    const go = (frames, options) => sheet.animate(frames, { fill: "forwards", ...options }).finished;
    await go([{ transform: "translateY(-100%)" }, { transform: "none" }], { duration: 620, easing: "cubic-bezier(.45,0,.8,.75)" });
    dress(on);
    await wait(140);
    await go([{ transform: "none" }, { transform: "translateY(100%)" }], { duration: 780, easing: "cubic-bezier(.3,.15,.35,1)" });
    sheet.remove();
  })().finally(() => (turning = null));
  return turning;
}
// app.js lets its fireworks wait for this. Its clock may tick a moment before the one below: then the page turns now.
export const turned = () => { if (NY && joins()) tick(); return turning ?? Promise.resolve(); };

// ------------------------------------------------------------------ the countdown
let countdown = null; // countdown.js, once it is loaded
let isOpen = false;
const canShow = "HTMLDialogElement" in globalThis; // very old iPhones (before iOS 15.4) turn gold, but have no countdown
const load = () => (countdown ??= import("./countdown.js").catch((err) => { countdown = null; throw err; }));

// live: it counts to midnight. Otherwise it is the memory: 10 to 0 in ten seconds.
export async function openCountdown({ live = false, from } = {}) {
  if (isOpen || !canShow) return;
  isOpen = true;
  try {
    const { play } = await load();
    await play({ left: live ? () => Date.parse(NY.midnight) - now() : null, year: NY.year, from });
  } catch { document.querySelector(".nye")?.remove(); } // no connection, or something went wrong: the page simply goes on
  isOpen = false;
  tick();
}

// Nobody is interrupted who is filling something in, has the cart or the chat open, or is watching or listening to
// something. They only see the badge.
const busy = () => Boolean(document.querySelector("dialog[open], .show") || document.activeElement?.matches("input, select, textarea") || $$("video, audio").some((m) => !m.paused));

let badge = null;
function showBadge(left) {
  if (!badge) {
    badge = document.createElement("button");
    badge.type = "button";
    badge.className = "nye-badge is-gold no-print";
    badge.setAttribute("aria-label", `Countdown bis ${NY.year} öffnen`);
    badge.innerHTML = '<b class="nye-badge__n"></b><span class="nye-badge__text"><small></small><strong></strong></span>';
    badge.addEventListener("click", () => openCountdown({ live: now() < Date.parse(NY.midnight), from: badge }));
    document.body.append(badge);
  }
  const over = left <= 0;
  badge.querySelector("b").textContent = over ? "0" : numberAt(left);
  badge.querySelector("small").textContent = over ? "Frohes neues Jahr!" : `bis ${NY.year}`;
  badge.querySelector("strong").textContent = over ? "Ansehen" : clockText(left);
  badge.classList.toggle("is-last", left <= 1e4 && !over);
}

// The texts on the home page: what is coming, that it is running, or that it can be watched again.
function renderNotes(t) {
  const phase = canShow ? yearPhase(t) : "off";
  const today = isGoldTime(t);
  const when = { before: today ? "Heute um 23:50\u00a0Uhr" : "Am 31.12. um 23:50\u00a0Uhr", count: "Läuft gerade", over: "Als Erinnerung, so oft du willst" }[phase];
  for (const el of $$("[data-nye-when]")) el.textContent = when;
  for (const el of $$("[data-nye-text]")) {
    el.textContent = phase === "over" ? `So ging es ins Jahr ${NY.year}: von 10 bis 0, dann Feuerwerk.`
      : "Die Website zählt die letzten zehn Minuten des Jahres herunter, von 10 bis 0. Sei dabei.";
  }
  for (const el of $$("[data-nye-open]")) {
    el.hidden = phase === "before";
    el.textContent = phase === "count" ? "Zum Countdown" : "Countdown ansehen";
  }
  for (const el of $$("[data-nye]")) { el.hidden = phase === "off"; el.dataset.phase = phase; }
  for (const el of $$("[data-nye-link]")) el.hidden = phase !== "over"; // the link in the footer of every page
}

let shown = "";
let opened = ""; // what has already opened by itself: "start", "end"
let last = Infinity; // when somebody last looked at this page
let tried = 0; // when countdown.js was last asked for
function tick() {
  const t = now();
  const gold = alwaysGold || isGoldTime(t);
  if (!gold && t > Date.parse(NY.gold) - MIN && t < Date.parse(NY.gold)) warm();
  if (gold !== isGold() && !turning) turn(gold);

  const phase = `${yearPhase(t)}${isGoldTime(t)}`;
  if (phase !== shown) { shown = phase; renderNotes(t); }
  if (!canShow) return;

  const left = Date.parse(NY.midnight) - t;
  const running = yearPhase(t) === "count";
  const justOver = left <= 0 && left > -2 * MIN && last < Date.parse(NY.midnight); // the phone was in the pocket at midnight, or another tab was open
  if (!document.hidden) last = t;
  if (left > 0 && left < 11 * MIN && t - tried > 2e4) { tried = t; load().catch(() => {}); } // no connection: once more in 20 seconds

  if (!isOpen && !document.hidden && (running || justOver)) {
    const part = left > 12e3 ? "start" : "end"; // at 23:50 Uhr on the home page, for the last ten seconds on every page
    if (part !== opened && (part === "end" || document.querySelector("[data-nye]"))) {
      opened = part;
      if (!busy()) import("./motion.js").then(({ moving }) => { if (moving() && !busy()) openCountdown({ live: true }); });
    }
  }
  if (left > -10 * MIN && left <= 10 * MIN) { if (!isOpen) showBadge(left); } else if (badge) { badge.remove(); badge = null; }
}

export function initNewYear() {
  if (!joins()) return isGold() && dress(false); // newYear: null, but gold.js still has its own times
  if (isGold()) dress(true); // gold.js has only set the class
  document.addEventListener("click", (e) => {
    const el = e.target.closest?.("[data-nye-open], [data-nye-photo], a[href$='#countdown']");
    if (!el || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const phase = yearPhase(now());
    if (phase === "before") return; // the link then leads to the announcement
    e.preventDefault();
    openCountdown({ live: phase === "count", from: el });
  });
  // Whoever walks through the website in the last minutes of the year sees the badge, not the countdown on every page.
  if (yearPhase(now()) === "count" && document.referrer.startsWith(location.origin)) opened = "start";
  tick();
  setInterval(tick, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  // zaeven.eu/countdown: afterwards this is the way to watch it again. Not once more after a reload or with the back button.
  if (location.hash === "#countdown" && yearPhase(now()) === "over" && performance.getEntriesByType("navigation")[0]?.type === "navigate") {
    import("./motion.js").then(({ moving }) => { if (moving() && !busy()) openCountdown(); });
  }
}
