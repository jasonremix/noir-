// Everything that moves: snow, fairy lights, fireworks, confetti, the poster, the VIP pass and the car.
// All of it is decoration: every page reads and works the same without it.
//   - Nothing moves if the device asks for less motion, or after "Animationen anhalten". The choice made with that
//     button counts more than the device, also on the next visit.
//   - A scene only runs while it is on the screen, and never in a background tab.
//   - What runs without end starts once the page has loaded, and does less where the device cannot keep up.
import { TOUR } from "./tour-data.js";

const KEY = "zaeven-animationen";
const root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const watchers = new Set();
let choice = null; // "an" or "aus" once the button was used
try { choice = localStorage.getItem(KEY); } catch { /* storage is blocked: then only for this page */ }

export const moving = () => (choice === "an" || choice === "aus" ? choice === "an" : !calm.matches);

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function update() {
  root.classList.toggle("is-moving", moving());
  root.classList.toggle("is-still", !moving());
  watchers.forEach((fn) => fn(moving()));
}

// The button "Animationen anhalten". Where the device asks for less motion, it says "Animationen abspielen" from the start.
export function initMotion() {
  document.querySelectorAll("[data-motion-switch]").forEach((btn) => {
    btn.hidden = false; // without this script it would do nothing
    watchers.add((on) => (btn.textContent = on ? "Animationen anhalten" : "Animationen abspielen"));
    btn.addEventListener("click", () => {
      choice = moving() ? "aus" : "an";
      try { localStorage.setItem(KEY, choice); } catch { /* see above */ }
      update();
    });
  });
  calm.addEventListener?.("change", update);
  update();
}

// ------------------------------------------------------------------ tools
function seen(el, fn, options) {
  if (!("IntersectionObserver" in window)) return fn(true);
  new IntersectionObserver((entries) => fn(entries[entries.length - 1].isIntersecting), options).observe(el);
}

// Runs fn when the page has loaded and the browser has a quiet moment: on a slow phone the page itself comes first.
export function later(fn) {
  const soon = () => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
  if (document.readyState === "complete") soon(); else addEventListener("load", soon, { once: true });
}

// Something covers the whole window (the countdown): then only what is inside of it has to move. null: everything again.
let stage = null;
export const cover = (el) => { stage = el; if (!el) watchers.forEach((fn) => fn(moving())); };

// frame(dt) runs for every picture while el is on the screen. It returns false when there is nothing left to do;
// the function that loop() returns wakes it up again. Where the pictures keep coming late, less(1), less(2), … asks for
// less to draw. 30 a second are not late: an iPhone in low power mode never makes more.
function loop(el, frame, stop = () => {}, less = () => {}) {
  let id = 0;
  let last = 0;
  let visible = false;
  let late = 0;
  let step = 0;
  const may = () => visible && moving() && !document.hidden && (!stage?.isConnected || stage.contains(el));
  const run = (t) => {
    id = 0;
    const gap = (t - last) / 1000;
    const dt = Math.min(0.05, Math.max(0.001, gap));
    last = t;
    late = late * 0.97 + (gap > 0.037 ? 0.03 : 0);
    if (late > 0.6) { late = 0; less(++step); }
    if (may() && frame(dt) !== false && !id) id = requestAnimationFrame(run);
  };
  const wake = () => {
    if (id || !may()) return;
    last = performance.now();
    id = requestAnimationFrame(run);
  };
  seen(el, (v) => { visible = v; wake(); }, { rootMargin: "60px" });
  document.addEventListener("visibilitychange", wake);
  watchers.add((on) => (on ? wake() : stop()));
  return wake;
}

// A canvas that always fills its host. `sharp` limits the pixels per CSS pixel, to stay smooth on phones.
function canvasIn(host, className, sharp, onSize = () => {}) {
  const canvas = Object.assign(document.createElement("canvas"), { className });
  canvas.setAttribute("aria-hidden", "true");
  host.append(canvas);
  const c = { ctx: canvas.getContext("2d"), canvas, w: 0, h: 0, clear: () => c.ctx.clearRect(0, 0, c.w, c.h) };
  const fit = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, sharp);
    if (w === c.w && h === c.h) return;
    Object.assign(c, { w, h });
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    c.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    onSize();
  };
  new ResizeObserver(fit).observe(host);
  fit();
  return c;
}

// Runs fn as soon as the picture is there, or cannot be loaded.
function arrived(img, fn) {
  if (!img || img.complete) return fn();
  for (const type of ["load", "error"]) img.addEventListener(type, fn, { once: true });
}

// Things that appear when they are scrolled into view (.is-in, see site.css). Each one happens once. The card of a
// partner comes in together with its logo.
export function reveal(selector) {
  if (!("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    arrived(e.target.querySelector(".partner img"), () => e.target.classList.add("is-in"));
  }), { threshold: 0.35 });
  document.querySelectorAll(selector).forEach((el) => io.observe(el));
  root.classList.add("has-reveal"); // only now anything may be hidden until its turn
}

// The poster is glued together as soon as the page shows (site.css). On a mobile connection its pictures arrive later
// than that: then every piece waits for its picture and comes in with it.
export function glue(poster) {
  poster.querySelectorAll("img.piece").forEach((img) => {
    if (img.complete) return;
    img.classList.add("is-late");
    arrived(img, () => img.classList.remove("is-late"));
  });
}

// ------------------------------------------------------------------ Christmas
// Until 26.12. (christmas in tour-data.js); ?vorschau=weihnachten shows it at any time.
export const christmasAt = (t, c = TOUR.christmas) => Boolean(c) && t >= Date.parse(c.start) && t <= Date.parse(c.until);
export const isChristmas = (t) => new URLSearchParams(location.search).get("vorschau") === "weihnachten" || christmasAt(t);

// Fairy lights along the upper edge of `host`, and snow over it. `within`: where the things are on which it settles.
export function christmas(host, within = host) {
  root.classList.add("is-xmas");
  lights(host);
  later(() => snow(host, within));
}

// ------------------------------------------------------------------ snow
const PAPER = ["#ffffff", "#ffffff", "#ffffff", "#e2cdef", "#b885cd"];

// Snowflakes cut out of paper, drawn once as small pictures.
function flakePictures() {
  const cut = (color, draw) => {
    const el = Object.assign(document.createElement("canvas"), { width: 72, height: 72 });
    const ctx = el.getContext("2d");
    ctx.translate(36, 36);
    Object.assign(ctx, { fillStyle: color, strokeStyle: color, lineCap: "round", lineJoin: "round", shadowColor: "rgba(60, 20, 75, .5)", shadowBlur: 5, shadowOffsetY: 3 });
    ctx.beginPath();
    draw(ctx);
    return el;
  };
  const star = (branches, tip) => (ctx) => {
    for (let i = 0; i < 6; i++) {
      const at = (r, off = 0) => { const a = (i * Math.PI) / 3 + off; return [Math.cos(a) * r, Math.sin(a) * r]; };
      ctx.moveTo(0, 0);
      ctx.lineTo(...at(27));
      for (const [r, len] of branches) for (const side of [-1, 1]) { ctx.moveTo(...at(r)); ctx.lineTo(...at(r + len, (side * tip) / r)); }
    }
    ctx.lineWidth = 4.6;
    ctx.stroke();
  };
  const scrap = (ctx) => {
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; const r = 17 + ((i * 37) % 11); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.8); }
    ctx.closePath();
    ctx.fill();
  };
  const shapes = [star([[13, 8], [20, 5]], 7), star([[17, 8]], 9), star([[9, 6], [16, 7]], 6), scrap];
  return PAPER.map((color) => shapes.map((shape) => cut(color, shape)));
}

// The upper edge of an element inside its host, also when it is stuck on at an angle.
function upperEdge(el, host) {
  const a = el.getBoundingClientRect();
  const b = host.getBoundingClientRect();
  const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
  const turn = Math.atan2(m.b, m.a);
  const [cos, sin, w, h] = [Math.cos(turn), Math.sin(turn), el.offsetWidth / 2, el.offsetHeight / 2 - Number(el.dataset.snow || 0)];
  const [x, y] = [a.left - b.left + a.width / 2, a.top - b.top + a.height / 2];
  return { x0: x - w * cos + h * sin, y0: y - w * sin - h * cos, x1: x + w * cos + h * sin, y1: y + w * sin - h * cos, bottom: a.bottom - b.top };
}

// Paper snow over `host`. It settles on every [data-snow] element (data-snow="4": 4px below its edge) and falls off
// again when someone touches it.
function snow(host, within) {
  const STEP = 5; // px between two points of the snow cover
  const pictures = flakePictures();
  let flakes = [];
  let dust = [];
  let covers = [];
  let wind = 0;
  let mouse = null;
  let share = 1; // fewer flakes on slow phones, and in the end only the snow that already lies there
  let fade = 1;
  let settled = false; // the snow cover waits until the poster is glued together and the prices are there
  let c = null;
  const logo = host.querySelector(".poster__logo");
  const logoShape = logo && new Path2D(document.querySelector("#logo-path path").getAttribute("d"));
  let logoAt = null;

  const flake = (y = rand(-40, c.h)) => {
    const z = Math.random() ** 1.6; // near ones are rare, big and fast
    return { x: rand(-20, c.w + 20), y, z, size: 9 + z * 21, v: 26 + z * 58, turn: rand(0, 6), spin: rand(-1.1, 1.1), sway: rand(8, 26), p: rand(0, 6), f: rand(0.5, 1.4), kick: 0, pic: pick(pick(pictures)) };
  };

  function layout() {
    const n = Math.round(clamp((c.w * c.h) / 9500, 34, 110) * share);
    while (flakes.length < n) flakes.push(flake());
    flakes.length = n;
    if (logo) {
      const [h, b] = [host.getBoundingClientRect(), logo.getBoundingClientRect()];
      logoAt = { x: b.left - h.left, y: b.top - h.top, scale: b.width / logo.viewBox.baseVal.width };
    }
    if (!settled) return;
    const old = new Map(covers.map((k) => [k.el, k]));
    covers = [...within.querySelectorAll("[data-snow]")].filter((el) => el.offsetWidth).map((el) => {
      const e = upperEdge(el, host);
      const count = Math.max(3, Math.round((e.x1 - e.x0) / STEP));
      const before = old.get(el);
      const heights = before && before.h.length === count + 1 ? before.h : Float32Array.from({ length: count + 1 }, () => rand(1, 4));
      return { el, ...e, count, h: heights, max: new Float32Array(count + 1) };
    });
    for (const k of covers) {
      for (let i = 0; i <= k.count; i++) {
        const u = i / k.count;
        const x = k.x0 + (k.x1 - k.x0) * u;
        const y = k.y0 + (k.y1 - k.y0) * u;
        // something else is stuck on top here (the pink sale sticker on the ticket card): the snow lies on that instead
        const hidden = covers.some((o) => o !== k && k.el.contains(o.el) && x > o.x0 - 3 && x < o.x1 + 3 && o.y0 < y + 6 && o.bottom > y);
        const ends = Math.min(1, Math.min(u, 1 - u) * k.count * 0.22);
        k.max[i] = hidden ? 0 : (7 + 4 * Math.sin(i * 0.55 + k.x0) + 2.5 * Math.sin(i * 0.23)) * Math.sqrt(ends);
      }
    }
  }

  c = canvasIn(host, "snow", 1.5, () => { if (c) { layout(); wake(); } });

  function settle(k, x, amount) {
    const at = ((x - k.x0) / (k.x1 - k.x0)) * k.count;
    for (let i = Math.max(0, Math.ceil(at - 3)); i <= Math.min(k.count, at + 3); i++) k.h[i] += amount * (1 - ((i - at) / 3.4) ** 2);
  }

  function drawCover(k) {
    const { ctx } = c;
    const point = (i, up) => [k.x0 + ((k.x1 - k.x0) * i) / k.count, k.y0 + ((k.y1 - k.y0) * i) / k.count - up];
    let from = -1;
    for (let i = 0; i <= k.count + 1; i++) {
      const open = i <= k.count && k.max[i] > 0.01;
      if (open && from < 0) from = i;
      if (open || from < 0) continue;
      // one closed shape from `from` to i - 1: along the top and back along a slightly wavy lower edge
      const shape = (shift) => {
        ctx.beginPath();
        ctx.moveTo(point(from, 0)[0], point(from, 0)[1] + shift);
        for (let j = from; j < i - 1; j++) {
          const [ax, ay] = point(j, k.h[j]);
          const [bx, by] = point(j + 1, k.h[j + 1]);
          ctx.quadraticCurveTo(ax, ay + shift, (ax + bx) / 2, (ay + by) / 2 + shift);
        }
        ctx.lineTo(point(i - 1, 0)[0], point(i - 1, 0)[1] + shift);
        for (let j = i - 1; j >= from; j -= 1) { const [x, y] = point(j, -1.5 - Math.min(3.5, k.h[j] * 0.35) * Math.abs(Math.sin(j * 0.9 + k.x0))); ctx.lineTo(x, y + shift); }
        ctx.closePath();
      };
      shape(2.5);
      ctx.fillStyle = "rgba(76, 26, 89, .3)";
      ctx.fill();
      shape(0);
      ctx.fillStyle = "#fffcff";
      ctx.fill();
      from = -1;
    }
  }

  function shake(k) {
    for (let i = 0; i <= k.count; i++) {
      if (k.h[i] < 1.5) continue;
      const u = i / k.count;
      for (let j = 0; j < 2; j++) dust.push({ x: k.x0 + (k.x1 - k.x0) * u, y: k.y0 + (k.y1 - k.y0) * u - k.h[i], vx: rand(-70, 70), vy: rand(-150, -20), r: rand(1.2, 4), t: rand(0.7, 1.3) });
      k.h[i] = 0;
    }
  }

  function frame(dt) {
    if (!root.classList.contains("is-xmas")) return false; // Christmas is over
    const { ctx } = c;
    c.clear();
    wind += (Math.sin(performance.now() / 5200) * 22 - wind) * dt;

    for (const k of covers) for (let i = 0; i <= k.count; i++) {
      k.h[i] += (k.max[i] * 0.05 + 0.02) * dt * (k.h[i] < k.max[i] ? 1 : 0);
      if (k.h[i] > k.max[i]) k.h[i] += (k.max[i] - k.h[i]) * Math.min(1, dt * 1.5);
    }

    for (const f of flakes) {
      f.p += f.f * dt;
      f.turn += (f.spin + f.kick * 0.05) * dt;
      if (mouse) {
        const [dx, dy] = [f.x - mouse.x, f.y - mouse.y];
        const near = 1 - Math.hypot(dx, dy) / 110;
        if (near > 0) f.kick += Math.sign(dx || 1) * near * 900 * dt;
      }
      f.kick *= 1 - Math.min(1, dt * 1.6);
      f.x += (wind * (0.4 + f.z) + Math.cos(f.p) * f.sway + f.kick) * dt;
      const y = f.y;
      f.y += (f.v - Math.abs(f.kick) * 0.4) * dt;
      if (f.z > 0.25) for (const k of covers) {
        if (f.x < k.x0 || f.x > k.x1) continue;
        const u = (f.x - k.x0) / (k.x1 - k.x0);
        const top = k.y0 + (k.y1 - k.y0) * u - 4;
        if (y <= top && f.y > top && k.max[Math.round(u * k.count)] > 0) { settle(k, f.x, 1.2 + f.z * 2.4); Object.assign(f, flake(-30)); break; }
      }
      if (f.y > c.h + 30) Object.assign(f, flake(-30));
      if (f.x < -40) f.x = c.w + 30; else if (f.x > c.w + 40) f.x = -30;
    }

    covers.forEach(drawCover);
    for (const f of flakes) {
      ctx.globalAlpha = (0.72 + f.z * 0.28) * fade;
      ctx.translate(f.x, f.y);
      ctx.rotate(f.turn);
      ctx.drawImage(f.pic, -f.size / 2, -f.size / 2, f.size, f.size);
      ctx.rotate(-f.turn);
      ctx.translate(-f.x, -f.y);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#fffcff";
    dust = dust.filter((d) => (d.t -= dt) > 0);
    for (const d of dust) {
      d.vy += 620 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, 7);
      ctx.fill();
    }
    if (logoAt) { // nothing ever covers the ZAEVEN logo: its shape is cut out, so the snow falls behind it
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.translate(logoAt.x, logoAt.y);
      ctx.scale(logoAt.scale, logoAt.scale);
      ctx.fill(logoShape);
      ctx.restore();
    }
    if (share) return true;
    fade = Math.max(0, fade - dt);
    if (!fade) flakes = [];
    return fade > 0 || dust.length > 0;
  }

  const wake = loop(host, frame, c.clear, (step) => {
    if (step > 3) return;
    share = step < 3 ? 0.6 ** step : 0;
    if (share) layout();
  });
  within.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const b = host.getBoundingClientRect();
    mouse = { x: e.clientX - b.left, y: e.clientY - b.top };
  }, { passive: true });
  within.addEventListener("pointerleave", () => (mouse = null));
  within.addEventListener("pointerdown", (e) => {
    const hit = e.target.closest?.("[data-snow]");
    covers.filter((k) => hit && (hit.contains(k.el) || k.el.contains(e.target))).forEach(shake);
    wake();
  });
  setTimeout(() => { settled = true; layout(); wake(); }, 1700);
  layout();
}

// ------------------------------------------------------------------ fairy lights
// A string of paper bulbs along the upper edge of the host. They blink in four groups (site.css).
function lights(host) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "lights");
  svg.setAttribute("aria-hidden", "true");
  host.append(svg);
  let width = 0;
  const draw = () => {
    const w = host.clientWidth;
    if (!w || w === width) return;
    width = w;
    const arcs = Math.max(2, Math.round(w / 210));
    const span = w / arcs;
    const sag = 13;
    const per = Math.max(4, Math.round(span / 40));
    let wire = "M0 -2";
    const groups = [[], [], [], []];
    let n = 0;
    for (let i = 0; i < arcs; i++) {
      wire += `Q${(i + 0.5) * span} ${sag * 2} ${(i + 1) * span} -2`;
      for (let j = 0; j < per; j++, n++) {
        const u = (j + 0.5) / per;
        const x = (i + u) * span;
        const y = 4 * (sag + 1) * u * (1 - u) - 2; // the same curve as the wire
        groups[n % 4].push(`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((n * 47) % 26) - 13})"><circle cy="11" r="20" fill="url(#glow-${n % 4})"/><path class="lights__bulb" d="M0 3C6 5 6.500 13 0 18C-6.500 13 -6 5 0 3Z"/><path class="lights__cap" d="M-3 -1H3V4H-3Z"/></g>`);
      }
    }
    svg.setAttribute("viewBox", `0 -2 ${w} 44`);
    const glow = ["#e0569e", "#b98fd6", "#ffe9b8", "#9b3fb8"].map((color, i) => `<radialGradient id="glow-${i}"><stop offset=".25" stop-color="${color}" stop-opacity=".62"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`).join("");
    svg.innerHTML = `${glow}<path class="lights__wire" d="${wire}"/>${groups.map((g, i) => `<g class="lights__set lights__set--${i + 1}">${g.join("")}</g>`).join("")}`;
  };
  new ResizeObserver(draw).observe(host);
  draw();
}

// ------------------------------------------------------------------ fireworks
const INKS = {
  night: ["#e0569e", "#cfb0e2", "#ffffff", "#c47fe0"],
  paper: ["#7a2f8e", "#e0569e", "#a768bd"],
  goldNight: ["#ffc928", "#f2d27c", "#ffffff", "#ffa632"], // New Year's Eve (.is-gold)
  goldPaper: ["#5c3d00", "#ffffff", "#9a5f00"],
};
const isGold = (el = root) => Boolean(el.closest?.(".is-gold"));

// Where the sparks of a burst fly to (1 = its radius) and how long their trails are.
function sparks(kind, a, b) {
  const fan = (n, far, ink, more) => Array.from({ length: n }, (_, i) => {
    const w = ((i + rand(-0.14, 0.14)) / n) * 6.283;
    return { x: Math.cos(w) * far(i), y: Math.sin(w) * far(i), ink: ink(i), trail: 0.7, drop: 0.3, ...more };
  });
  if (kind === "willow") return fan(17, () => rand(0.6, 1), () => a, { trail: 1.1, drop: 0.95 });
  if (kind === "ring") return [...fan(24, () => 1, () => a, { trail: 0.3 }), ...fan(10, () => 0.45, () => b, { trail: 0.45 })];
  const n = 2 * Math.round(rand(7, 10));
  return fan(n, (i) => (i % 2 ? 0.58 : 1), (i) => (i % 2 ? b : a));
}

// Letters made of single strokes, each in a box 1.4 high: x, y, x, y, …
const ring = (x, y, r) => Array.from({ length: 9 }, (_, i) => [x + r * Math.cos(i * 0.7854), y + r * Math.sin(i * 0.7854)]).flat();
const STROKES = {
  Z: [[0, 0, 1.5, 0, 0, 1.4, 1.5, 1.4]],
  0: [[0.5, 0, 0.15, 0.12, 0, 0.45, 0, 0.95, 0.15, 1.28, 0.5, 1.4, 0.85, 1.28, 1, 0.95, 1, 0.45, 0.85, 0.12, 0.5, 0]],
  1: [[0, 0.36, 0.42, 0, 0.42, 1.48]], // the last spark of a line is left out: this way it still stands on the ground
  2: [[0, 0.38, 0.14, 0.1, 0.5, 0, 0.86, 0.1, 1, 0.4, 0.86, 0.72, 0, 1.4, 1, 1.4]],
  7: [[0, 0, 1, 0, 0.35, 1.4]],
  "%": [[1.08, 0, 0.08, 1.4], ring(0.24, 0.26, 0.24), ring(0.92, 1.14, 0.24)],
};
const GAP = 0.085; // between two sparks of a letter

// The same for a word: its sparks stand along the strokes of the letters. Its width is 2.
function writing(text, a, b) {
  const list = [];
  let x = 0;
  for (const letter of text) {
    const lines = STROKES[letter] || [];
    lines.forEach((line) => {
      for (let i = 0; i < line.length - 2; i += 2) {
        const [x0, y0, x1, y1] = line.slice(i, i + 4);
        const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / GAP));
        for (let j = 0; j < n; j++) list.push({ x: x + x0 + ((x1 - x0) * j) / n, y: y0 + ((y1 - y0) * j) / n - 0.7 });
      }
    });
    x += lines.length ? Math.max(...lines.flat().filter((_, i) => i % 2 === 0)) + 0.36 : 0.3;
  }
  const half = (x - 0.36) / 2;
  return list.map((p, i) => ({ x: (p.x - half) / half, y: p.y / half, ink: i % 4 ? a : b, trail: 0.1, drop: 0.1, dot: (0.34 * GAP) / half }));
}

// Fireworks in marker strokes. spots() gives the places for them: [{ x, y, r }], next to the text, not behind it.
// A tap on `tap` sends a rocket exactly there, `button` one to such a place. `paper`: for a light background.
// `spots` returns places { x, y, r, z }. Where `z` is true there is room for a Z for ZAEVEN, now and then.
export function fireworks(host, { spots = () => [], tap, button, paper = false } = {}) {
  const c = canvasIn(host, "sky", 2);
  const colors = () => INKS[isGold(host) ? (paper ? "goldPaper" : "goldNight") : paper ? "paper" : "night"]; // the look can change while the page is open
  let inks = colors();
  let shots = [];
  let next = 0.1;
  let pause = 1; // longer between two rockets on slow phones, and in the end only those that someone starts
  let count = 0;

  // The look has changed while they were in the air (New Year's Eve): the rockets change their colours with it.
  function recolor() {
    const now = colors();
    if (now === inks) return;
    const other = (ink) => now[inks.indexOf(ink) % now.length] ?? ink;
    for (const s of shots) { s.a = other(s.a); for (const p of s.sparks) p.ink = other(p.ink); }
    inks = now;
  }

  function launch({ x, y, r, z, text, from, after = 0, rise = rand(0.55, 0.85), bold = 1 }) {
    if (z) count++;
    const word = text || (z && count % 3 === 1 && "Z"); // words stay longer, so that everyone can read them
    const kind = word ? "word" : pick(["star", "star", "willow", "ring"]);
    recolor();
    const a = pick(inks);
    const b = pick(inks.filter((ink) => ink !== a));
    shots.push({
      x, y, r: text ? r : word ? r * 0.8 : r * rand(0.85, 1.1), a, word: Boolean(word), t: -after, rise, bold, life: word ? 2.9 : kind === "willow" ? 2.5 : 1.9,
      fromX: from ? from.x : x + rand(-60, 60), fromY: from ? from.y : Math.max(y + r + 60, Math.min(c.h + 20, y + r * 2.8)),
      sparks: word ? writing(word, paper ? a : "#ffffff", a === "#ffffff" ? b : a) : sparks(kind, a, b),
    });
  }

  function drawShot(s) {
    const { ctx } = c;
    if (s.t < s.rise) { // the rocket: a short stroke on its way up, with sparks behind it
      const at = (u) => { const k = clamp(u, 0, 1); return [s.fromX + (s.x - s.fromX) * k * k + Math.sin(u * 9) * 3, s.fromY + (s.y - s.fromY) * (1 - (1 - k) ** 2)]; };
      const u = s.t / s.rise;
      ctx.strokeStyle = ctx.fillStyle = s.a;
      ctx.lineWidth = 3.4 * (1 - u * 0.5);
      ctx.beginPath();
      ctx.moveTo(...at(u - 0.15));
      ctx.lineTo(...at(u));
      ctx.stroke();
      for (let i = 1; i < 6; i++) { const [x, y] = at(u - 0.15 - i * 0.05); if (u > 0.15 + i * 0.05) ctx.fillRect(x + Math.sin(s.t * 60 + i * 2) * 2.5, y, 2.4 - i * 0.3, 2.4 - i * 0.3); }
      return;
    }
    const t = (s.t - s.rise) / s.life;
    const size = clamp(s.r / 95, 0.7, 1.5);
    if (t < 0.22 && !paper) { // the light of the burst
      const light = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 0.62);
      light.addColorStop(0, s.a);
      light.addColorStop(1, `${s.a}00`);
      ctx.globalAlpha = 0.34 * (1 - t / 0.22);
      ctx.fillStyle = light;
      ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
    }
    const head = 1 - Math.exp(-(s.word ? 9 : 4.8) * t);
    const end = 1 - clamp((t - 0.62) / 0.38, 0, 1);
    ctx.globalAlpha = 1;
    s.sparks.forEach((p, i) => {
      const at = (k) => [s.x + p.x * k * s.r, s.y + (p.y * k + p.drop * t * t * (k / head) ** 2) * s.r];
      const u = clamp((t - 0.05) / (0.12 + 0.62 * p.trail), 0, 1);
      const tail = head * u * u * (3 - 2 * u);
      const dark = t > 0.5 && Math.sin(s.t * 31 + i * 2.3) < -0.25 - end * 0.5; // the sparks flicker before they go out
      ctx.strokeStyle = ctx.fillStyle = p.ink;
      if (u < 1) {
        const [x0, y0] = at(tail);
        const [x1, y1] = at((tail + head) / 2);
        const [x2, y2] = at(head);
        ctx.lineWidth = (s.word ? 1.6 : 3.3) * size * (1 - 0.45 * u);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(2 * x1 - (x0 + x2) / 2, 2 * y1 - (y0 + y2) / 2, x2, y2);
        ctx.stroke();
      }
      if (t > 0.12 && !dark) {
        ctx.beginPath();
        ctx.arc(...at(head), (p.dot ? Math.max(1.9, p.dot * s.r) * s.bold : 2.7 * size) * (0.35 + 0.65 * end), 0, 7);
        ctx.fill();
      }
    });
  }

  const wake = loop(host, (dt) => {
    next -= dt;
    if (next <= 0 && pause < Infinity) {
      const places = spots();
      if (places.length) launch(pick(places));
      next = rand(0.3, 0.8) * pause;
    }
    c.clear();
    c.ctx.lineCap = "round";
    recolor();
    shots = shots.filter((s) => (s.t += dt) < s.rise + s.life);
    for (const s of shots) if (s.t > 0) drawShot(s);
    return shots.length > 0 || pause < Infinity;
  }, () => { shots = []; c.clear(); }, (step) => (pause = step < 3 ? 2 ** step : Infinity));

  tap?.addEventListener("pointerdown", (e) => {
    if (!moving() || e.target.closest("a, button, input")) return;
    const b = host.getBoundingClientRect();
    launch({ x: e.clientX - b.left, y: e.clientY - b.top, r: rand(85, 130) });
    wake();
  });
  button?.addEventListener("click", () => {
    const [h, b] = [host.getBoundingClientRect(), button.getBoundingClientRect()];
    const from = { x: b.left - h.left + 13, y: b.top - h.top };
    const places = spots();
    const above = places.filter((s) => Math.abs(s.x - from.x) < (from.y - s.y) * 1.4); // a rocket flies up, not sideways
    if (above.length) launch({ ...pick(above), z: false, from });
    else if (places.length) launch({ ...pick(places), z: false }); // none of them is above the button: it rises right below its place
    wake();
  });
  return { launch, wake };
}

// The show for a special moment: the whole window turns to night, and the fireworks write a word. A tap or Esc ends it.
// Nobody is interrupted who is just filling something in or has the cart open.
export function show(word) {
  if (!moving() || document.hidden || document.querySelector(".show, dialog[open]") || document.activeElement?.matches("input, select, textarea")) return;
  const night = Object.assign(document.createElement("div"), { className: "show" });
  night.setAttribute("aria-hidden", "true");
  document.body.append(night);
  const { launch, wake } = fireworks(night);
  const [w, h] = [innerWidth, innerHeight];
  for (let i = 0; i < 9; i++) launch({ x: rand(0.1, 0.9) * w, y: rand(0.12, 0.5) * h, r: rand(80, 140), after: 0.3 + i * 0.22 });
  const half = Math.max(...writing(word).map((p) => p.y)); // of its height, compared to the width: a short word must not get taller than the window
  launch({ x: w / 2, y: h * 0.42, r: Math.min(w * 0.41, h * 0.7, 460, (h * 0.25) / half), text: word, after: 2.2 });
  for (let i = 0; i < 14; i++) launch({ x: rand(0.05, 0.95) * w, y: rand(0.1, 0.75) * h, r: rand(80, 150), after: 4.9 + i * 0.12 });
  wake();
  const end = () => { night.remove(); removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") end(); };
  night.addEventListener("click", end);
  addEventListener("keydown", onKey);
  setTimeout(end, 9000);
}

// ------------------------------------------------------------------ boxes that open
// The fan box (home page): the lid jumps open a little as soon as it is in view (site.css), and `after` so many
// milliseconds paper flies out of `from`. A tap closes the box and opens it again.
export function lid(el, { from, after, n, colors }) {
  let busy = false;
  const open = () => {
    if (busy) return;
    busy = true;
    el.classList.remove("is-in");
    void el.offsetWidth;
    el.classList.add("is-in");
    setTimeout(() => {
      const b = el.querySelector(from).getBoundingClientRect();
      confetti({ x: b.left + b.width / 2, y: b.top, n, colors });
    }, after);
    setTimeout(() => (busy = false), 3200);
  };
  let waiting = true;
  seen(el, (v) => { if (v && waiting) { waiting = false; open(); } }, { threshold: 0.6 });
  el.addEventListener("click", open);
}

// The birthday cake (gewinnspiel.html): somebody lights the candles as soon as it is in view. A tap on the cake or on
// `button` blows them out, with smoke and confetti. A moment later they burn again.
export function cake(el, button) {
  let out = false;
  const blow = () => {
    if (out || !moving()) return;
    out = true;
    el.classList.add("is-in", "is-out");
    const b = el.getBoundingClientRect();
    setTimeout(() => confetti({ x: b.left + b.width / 2, y: b.top + b.height * 0.2, n: 110 }), 380);
    setTimeout(() => {
      el.classList.remove("is-out");
      out = false;
    }, 2700);
  };
  seen(el, (v) => v && el.classList.add("is-in"), { threshold: 0.45 });
  el.addEventListener("click", blow);
  button.addEventListener("click", blow);
}

// ------------------------------------------------------------------ confetti
// Torn paper from the point (x, y) of the window. `within`: an open dialog, because nothing else can lie on top of it.
// On New Year's Eve (.is-gold) the paper is golden, whatever `colors` says.
const PAPERS = ["#7a2f8e", "#cfb0e2", "#e0569e", "#f4eeea", "#d9c9a3", "#4c1a59"];
const GOLD_PAPERS = ["#ffc928", "#fff2c9", "#b87d00", "#fffdf3", "#f2d27c", "#5c3d00"];
export function confetti({ x = innerWidth / 2, y = innerHeight * 0.4, n = 90, within = document.body, colors = PAPERS } = {}) {
  if (!moving()) return;
  if (isGold(within)) colors = GOLD_PAPERS;
  const canvas = Object.assign(document.createElement("canvas"), { className: "confetti" });
  canvas.setAttribute("aria-hidden", "true");
  within.append(canvas);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const [w, h] = [innerWidth, innerHeight];
  Object.assign(canvas, { width: w * dpr, height: h * dpr });
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  let bits = Array.from({ length: n }, () => {
    const a = rand(-2.7, -0.44);
    const v = rand(260, 900);
    const s = rand(5, 12);
    return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: rand(0, 6), spin: rand(-6, 6), flip: rand(0, 6), f: rand(5, 11), color: pick(colors), shape: [[-s, -s * rand(0.4, 0.8)], [s * rand(0.6, 1), -s * 0.6], [s, s * rand(0.3, 0.7)], [-s * rand(0.5, 0.9), s * 0.6]] };
  });
  let last = performance.now();
  const run = (t) => {
    const dt = Math.min(0.04, (t - last) / 1000);
    last = t;
    ctx.clearRect(0, 0, w, h);
    bits = bits.filter((b) => b.y < h + 30);
    for (const b of bits) {
      const drag = 1 - Math.min(1, dt * 2.1);
      b.vx = b.vx * drag + Math.sin(b.flip) * 60 * dt;
      b.vy = b.vy * drag + 620 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.a += b.spin * dt;
      b.flip += b.f * dt;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.a);
      ctx.scale(1, Math.cos(b.flip));
      ctx.fillStyle = b.color;
      ctx.beginPath();
      b.shape.forEach((p) => ctx.lineTo(...p));
      ctx.fill();
      ctx.restore();
    }
    if (bits.length && moving()) requestAnimationFrame(run); else canvas.remove();
  };
  requestAnimationFrame(run);
}

// ------------------------------------------------------------------ poster
// The pieces of the collage lie at different depths: they shift a little with the mouse, on the phone with scrolling.
export function depth(poster) {
  const pieces = [...poster.querySelectorAll("[data-depth]")].map((el) => ({ el, d: Number(el.dataset.depth) }));
  if (!pieces.length) return;
  const to = { x: 0, y: 0 };
  const at = { x: 0, y: 0 };
  const place = () => pieces.forEach(({ el, d }) => (el.style.translate = `${(at.x * d).toFixed(2)}px ${(at.y * d).toFixed(2)}px`));
  const wake = loop(poster, (dt) => {
    const k = Math.min(1, dt * 7);
    at.x += (to.x - at.x) * k;
    at.y += (to.y - at.y) * k;
    place();
    return Math.abs(to.x - at.x) + Math.abs(to.y - at.y) > 0.004;
  }, () => { Object.assign(at, { x: 0, y: 0 }); place(); });
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    to.x = (e.clientX / innerWidth - 0.5) * -2;
    to.y = (e.clientY / innerHeight - 0.5) * -2;
    wake();
  }, { passive: true });
  if (matchMedia("(hover: none)").matches) addEventListener("scroll", () => { to.y = clamp(scrollY / 420, 0, 1.6); wake(); }, { passive: true });
}

// ------------------------------------------------------------------ VIP: the pass and the car
// The pass hangs on its pin. It swings when it comes into view, while the page scrolls, and when someone pulls it.
export function swing(el) {
  const card = el.querySelector(".pass");
  const shine = el.querySelector(".pass__shine");
  let a = 0;
  let v = 0;
  let pull = null; // the angle someone is holding it at
  let first = true;
  const show = () => {
    el.style.rotate = `${a.toFixed(4)}rad`;
    card.style.transform = `perspective(900px) rotateY(${(v * 7 + a * 26).toFixed(2)}deg)`;
    shine.style.backgroundPositionX = `${(50 + (a + v * 0.12) * 190).toFixed(1)}%`;
  };
  const wake = loop(el, (dt) => {
    if (first) { first = false; v = 1.9; }
    if (pull !== null) { const was = a; a += (pull - a) * Math.min(1, dt * 16); v = clamp((a - was) / dt, -5, 5); }
    else { v += (-30 * Math.sin(a) - 0.95 * v) * dt; a += v * dt; }
    show();
    return pull !== null || Math.abs(a) + Math.abs(v) > 0.003;
  }, () => { a = v = 0; show(); });
  let y = scrollY;
  addEventListener("scroll", () => { v += clamp(scrollY - y, -50, 50) * 0.0035; y = scrollY; wake(); }, { passive: true });
  el.addEventListener("pointerdown", (e) => {
    if (!moving()) return;
    const pin = el.getBoundingClientRect();
    const [px, py] = [pin.left + pin.width / 2, pin.top + 16];
    const angle = (ev) => clamp(Math.atan2(px - ev.clientX, Math.max(60, ev.clientY - py)), -0.9, 0.9);
    const grip = angle(e) - a;
    const move = (ev) => { pull = clamp(angle(ev) - grip, -0.9, 0.9); wake(); };
    const drop = () => { pull = null; removeEventListener("pointermove", move); removeEventListener("pointerup", drop); removeEventListener("pointercancel", drop); wake(); };
    addEventListener("pointermove", move);
    addEventListener("pointerup", drop);
    addEventListener("pointercancel", drop);
  });
  el.addEventListener("dragstart", (e) => e.preventDefault());
}

// The car drives up as soon as its road is in view, and the driver raises his cap. A tap sends it once around the block.
export function drive(car) {
  const wheels = () => car.style.setProperty("--turn", `${Math.round((innerWidth * 1.15 * 57.3) / ((car.getBoundingClientRect().width / 640) * 29))}deg`);
  let away = false;
  const arrive = () => { wheels(); car.classList.add("is-in"); };
  seen(car.parentElement, (v) => { if (v && !away) arrive(); }, { threshold: 0.5 });
  car.addEventListener("click", () => {
    if (!moving() || away || !car.classList.contains("is-in")) return;
    away = true;
    wheels();
    car.classList.add("is-off");
    setTimeout(() => { car.classList.remove("is-in", "is-off"); void car.getBoundingClientRect(); away = false; arrive(); }, 1900);
  });
}
