// The countdown into the new year: a tear-off calendar in front of the night sky, and a sparkler that draws a circle of
// light around it. From 23:50 Uhr it loses one sheet a minute (10 to 1), then one a second (10 to 0). At 0 the rockets
// burst, the sky writes the year, and the picture that stays says: Frohes neues Jahr!
// newyear.js loads this file when somebody gets to see the countdown. play() is over when it is closed.
import { moving, fireworks, confetti, cover } from "./motion.js";
import { numberAt, clockText, torn, polygon } from "./newyear.js";

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// Every number has its own paper and its own letters, as if cut out of eleven different magazines.
const SHEETS = [["foil", "abril"], ["night", "dm"], ["cream", "cond"], ["foil", "brush"], ["white", "playfair"], ["night", "abril"], ["leaf", "slant"], ["white", "dm"], ["night", "playfair"], ["foil", "cond"], ["cream", "abril"]];

// ------------------------------------------------------------------ the sheets
function makeSheet(n, seconds) {
  const [paper, letters] = SHEETS[n];
  const el = document.createElement("div");
  el.className = `nye__sheet nye__sheet--${paper}`;
  const face = `<div class="nye__face"><b class="nye__num nye__num--${letters}${n > 9 ? " nye__num--two" : ""}">${n}</b><span class="nye__unit">${seconds ? (n === 1 ? "Sekunde" : "Sekunden") : n === 1 ? "Minute" : "Minuten"}</span></div>`;
  // The line along which it will tear, from top to bottom. The halves show the same sheet, each one its side of the line;
  // they are only there once it is torn.
  const line = torn(rand(36, 64), -1, rand(36, 64), 101, 20, 7);
  const half = (side, points) => `<div class="nye__half nye__half--${side}"><i style="clip-path:${points(1.6)}"></i><div style="clip-path:${points(0)}">${face}</div></div>`;
  const left = (rim) => polygon([[-2, -1], ...line.map(([x, y]) => [x + (rim ? rand(0.4, 2.6) : 0), y]), [-2, 101]]);
  const right = (rim) => polygon([[102, -1], ...line.map(([x, y]) => [x - (rim ? rand(0.4, 2.6) : 0), y]), [102, 101]]);
  el.innerHTML = `${face}${half("l", left)}${half("r", right)}<svg class="nye__tear" viewBox="0 0 100 100" preserveAspectRatio="none"><path/></svg>`;
  const path = el.querySelector("path");
  let drawn = -1;
  return {
    el,
    // how far it is torn already (0 to 1): the gap is open at the top and ends in a point
    tear(p) {
      const at = Math.round(clamp(p, 0, 1) * 200) / 200;
      if (at === drawn) return;
      drawn = at;
      const tip = at * 101;
      const open = [];
      for (let i = 0; i < line.length; i++) {
        const [x, y] = line[i];
        if (y <= tip) { open.push([x, y]); continue; }
        const [x0, y0] = line[i - 1] ?? line[i];
        const k = y === y0 ? 0 : (tip - y0) / (y - y0);
        open.push([x0 + (x - x0) * k, tip]);
        break;
      }
      const wide = (y) => 0.2 + (1 - y / Math.max(tip, 1)) * (1 + at * 4.2);
      path.setAttribute("d", at > 0.01 ? `M${[...open.map(([x, y]) => [x - wide(y), y]), ...open.reverse().map(([x, y]) => [x + wide(y), y])].map((q) => q.map((v) => v.toFixed(2)).join(" ")).join("L")}Z` : "");
    },
    // the two halves fly off: a throw to the side, then they fall and turn
    rip(ms) {
      el.classList.add("is-torn");
      const flights = [...el.querySelectorAll(".nye__half")].map((side, i) => {
        const dir = i ? 1 : -1;
        const [far, up, spin] = [rand(110, 190), rand(26, 60), rand(40, 95)];
        const steps = Array.from({ length: 11 }, (_, k) => {
          const t = k / 10;
          return { transform: `translate(${(dir * far * t).toFixed(1)}%, ${(-up * t + (up + 230) * t * t).toFixed(1)}%) rotate(${(dir * spin * t).toFixed(1)}deg)` };
        });
        return side.animate(steps, { duration: ms * rand(0.9, 1.1), fill: "forwards" }).finished;
      });
      Promise.allSettled(flights).then(() => el.remove());
    },
  };
}

// ------------------------------------------------------------------ the sparkler
const LIGHTS = ["#fff8e2", "#ffe9ad", "#ffd95e", "#ffb52e"];
function sparkler(canvas) {
  const ctx = canvas.getContext("2d");
  let bits = [];
  let [w, h] = [0, 0];
  const glow = Object.assign(document.createElement("canvas"), { width: 128, height: 128 });
  const g = glow.getContext("2d");
  const light = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, color] of [[0, "#fffdf3"], [0.08, "#ffeeb5"], [0.25, "#ffc92888"], [0.6, "#ff9d1420"], [1, "#ff9d1400"]]) light.addColorStop(at, color);
  g.fillStyle = light;
  g.fillRect(0, 0, 128, 128);

  const fly = (x, y, a, v, life) => bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life, ink: pick(LIGHTS) });
  return {
    fit() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      [w, h] = [innerWidth, innerHeight];
      Object.assign(canvas, { width: Math.round(w * dpr), height: Math.round(h * dpr) });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    },
    clear() { bits = []; ctx.clearRect(0, 0, w, h); },
    // all of the circle lets go at once
    burst({ x, y, r }) {
      for (let i = 0; i < 130; i++) {
        const a = rand(0, TAU);
        fly(x + Math.cos(a) * r, y + Math.sin(a) * r, a + rand(-0.5, 0.5), rand(120, 620), rand(0.5, 1.3));
      }
    },
    // on: is it still burning? part: how much of the circle is drawn. quick: a lap a second, then the light fades behind it.
    draw({ x, y, r, part, quick, on, dt }) {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      if (on) {
        const a = part * TAU - TAU / 4;
        const tail = quick ? TAU * 0.86 : part * TAU;
        const steps = quick ? 40 : Math.max(1, Math.ceil(part * 60));
        for (let i = 0; i < steps; i++) { // the light it has drawn into the air
          const [k0, k1] = [i / steps, (i + 1) / steps];
          const far = quick ? k1 ** 2.2 : 0.5 + 0.5 * k1 ** 6;
          const [from, to] = [a - tail * (1 - k0), a - tail * (1 - k1)];
          for (const [wide, ink, alpha] of [[15, "#ff9d14", 0.13], [5.5, "#ffc928", 0.4], [1.9, "#fff6d8", 0.95]]) {
            ctx.globalAlpha = alpha * far * rand(0.82, 1);
            ctx.strokeStyle = ink;
            ctx.lineWidth = wide;
            ctx.beginPath();
            ctx.arc(x, y, r, from, to + 0.004);
            ctx.stroke();
          }
        }
        const glitter = Math.round((quick ? 46 : 70) * clamp(tail / TAU, 0.05, 1));
        for (let i = 0; i < glitter; i++) {
          const k = quick ? Math.sqrt(Math.random()) : Math.random();
          const at = a - tail * (1 - k);
          const [r0, len] = [r + rand(-7, 7), rand(1.5, 7)];
          const lean = at + rand(-0.9, 0.9);
          ctx.globalAlpha = (quick ? k * k : 0.75) * rand(0.3, 1);
          ctx.strokeStyle = pick(LIGHTS);
          ctx.lineWidth = rand(0.7, 1.7);
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(at) * r0, y + Math.sin(at) * r0);
          ctx.lineTo(x + Math.cos(at) * r0 + Math.cos(lean) * len, y + Math.sin(at) * r0 + Math.sin(lean) * len);
          ctx.stroke();
        }
        // the burning head: a glow, needles of light in all directions, and sparks that fall
        const [hx, hy] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
        const size = rand(82, 104);
        ctx.globalAlpha = 1;
        ctx.drawImage(glow, hx - size / 2, hy - size / 2, size, size);
        for (let i = 0; i < 16; i++) {
          const dir = rand(0, TAU);
          const len = rand(9, 40) * (Math.random() < 0.2 ? 1.5 : 1);
          ctx.globalAlpha = rand(0.35, 1);
          ctx.strokeStyle = pick(LIGHTS);
          ctx.lineWidth = rand(0.8, 2);
          ctx.beginPath();
          ctx.moveTo(hx + Math.cos(dir) * 4, hy + Math.sin(dir) * 4);
          ctx.lineTo(hx + Math.cos(dir) * len, hy + Math.sin(dir) * len);
          ctx.stroke();
        }
        for (let i = 0; i < (quick ? 4 : 2); i++) fly(hx, hy, quick ? a + TAU / 4 + rand(-1.2, 1.2) : rand(0, TAU), rand(60, quick ? 420 : 260), rand(0.35, 0.95));
      }
      bits = bits.filter((b) => (b.t += dt) < b.life);
      for (const b of bits) {
        const drag = 1 - Math.min(1, dt * 2.2);
        b.vx *= drag;
        b.vy = b.vy * drag + 520 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        ctx.globalAlpha = (1 - b.t / b.life) * (Math.random() < 0.12 ? 0.3 : 1);
        ctx.strokeStyle = b.ink;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(b.x - b.vx * 0.028, b.y - b.vy * 0.028);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    },
  };
}

// ------------------------------------------------------------------ the show
const PAGE = (year, tap) => `
  <div class="nye__crowd" aria-hidden="true"></div>
  <div class="nye__sky" aria-hidden="true"></div>
  <div class="nye__count">
    <h2 class="nye__title" id="nye-title" tabindex="-1" autofocus>Countdown ins Jahr ${year}</h2>
    <div class="nye__pad" aria-hidden="true"><div class="nye__stack"></div><span class="nye__bind">Noch</span></div>
    <p class="nye__clock" role="timer" aria-live="off">0:00</p>
    <p class="nye__hint">${tap ? "Tippe" : "Klick"} in den Himmel und lass eine Rakete steigen</p>
  </div>
  <canvas class="nye__spark" aria-hidden="true"></canvas>
  <div class="nye__end" hidden>
    <p class="ransom nye__year"><span class="sr-only">${year}</span>${[...String(year)].map((d, i) => `<span class="ransom__l ransom__l--${[5, 4, 1, 3][i % 4]}" aria-hidden="true">${d}</span>`).join("")}</p>
    <p class="nye__wish"><span>Frohes </span><span>neues Jahr!</span></p>
    <p class="nye__tour">Wir sehen uns auf der ZAEVEN TOUR ${year}.</p>
    <div class="nye__buttons"><button class="btn" type="button" data-nye-again>Noch mal ansehen</button><button class="btn btn--paper" type="button" data-nye-close>Weiter zur Website</button></div>
  </div>
  <button class="nye__close" type="button" aria-label="Countdown schließen" data-nye-close><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button>
  <p class="sr-only" role="status"></p>`;

// left: milliseconds until midnight, as a function. null: it is the memory, and the last ten seconds start now.
export function play({ left = null, year, from }) {
  const box = document.createElement("dialog");
  box.className = "nye is-gold";
  box.setAttribute("aria-labelledby", "nye-title");
  box.innerHTML = PAGE(year, matchMedia("(pointer: coarse)").matches);
  const $ = (sel) => box.querySelector(sel);
  const [pad, stack, clock, sky, end, status] = [$(".nye__pad"), $(".nye__stack"), $(".nye__clock"), $(".nye__sky"), $(".nye__end"), $(".sr-only[role]")];
  document.body.append(box);
  box.showModal();
  const live = moving(); // without animations: only the numbers, then the picture at the end
  if (live) cover(box);
  setTimeout(() => box.classList.add("is-full"), 700);

  const ring = live && sparkler($(".nye__spark"));
  let place = { x: 0, y: 0, r: 0 }; // the circle around the calendar
  let size = 1; // the calendar gets bigger with every one of the last ten seconds, and the circle with it
  const measure = () => {
    if (!ring) return;
    ring.fit();
    const [w, h] = [pad.offsetWidth, pad.offsetHeight]; // where it hangs, not where it swings
    place = { x: pad.offsetLeft + w / 2, y: pad.offsetTop + h / 2, r: Math.min((Math.hypot(w, h) / 2 + 6) * size, innerWidth / 2 - 8) };
  };
  addEventListener("resize", measure);
  document.fonts?.ready.then(measure); // the letters of the title can still arrive

  // Rockets next to the calendar: a few while the minutes pass, none in the last seconds, many afterwards.
  let mood = "quiet";
  const beside = () => {
    const [w, h] = [innerWidth, innerHeight];
    if (mood === "quiet" || (mood === "wait" && Math.random() > 0.13) || (mood === "after" && Math.random() > 0.42)) return [];
    const r = clamp(Math.min(w, h) * 0.17, 60, 130);
    return [{ x: rand(0.06, 0.94) * w, y: rand(0.05, mood === "wait" ? 0.2 : 0.62) * h, r: r * rand(0.8, 1.15) }];
  };
  const { launch, wake } = live ? fireworks(sky, { spots: beside, tap: box }) : {};
  box.addEventListener("pointerdown", (e) => { if (!e.target.closest("button")) box.classList.add("has-tapped"); });

  let now = left; // milliseconds until midnight, now
  let top, below; // the sheet that is seen, and the one under it
  let shown = "";
  let said = "";
  let zero = 0; // when it struck midnight
  let steps = [];
  let frame = 0;
  let last = 0;

  const say = (text) => { if (text !== said) status.textContent = said = text; };
  const follows = (n, seconds) => (seconds ? [Math.max(0, n - 1), true] : n > 1 ? [n - 1, false] : [10, true]);

  function turnTo(n, seconds) {
    const next = below?.key === `${n}${seconds}` ? below : Object.assign(makeSheet(n, seconds), { key: `${n}${seconds}` });
    if (next !== below) { below?.el.remove(); stack.prepend(next.el); }
    const old = top;
    top = next;
    if (n > 0 || !seconds) {
      const [m, s] = follows(n, seconds);
      below = Object.assign(makeSheet(m, s), { key: `${m}${s}` });
      stack.prepend(below.el);
    } else below = null;
    if (!old) return;
    if (!live) return old.el.remove();
    old.tear(0);
    old.rip(seconds ? 1000 : 1500);
    pad.style.scale = size = seconds ? 1 + (10 - n) * 0.018 : 1;
    measure();
    pad.animate([{ scale: size * 1.07, rotate: `${pick([-1.6, 1.6])}deg` }, { scale: size * 0.99, rotate: ".5deg", offset: 0.5 }, { scale: size, rotate: "0deg" }], { duration: 420, easing: "ease-out" });
    box.style.setProperty("--heat", seconds ? (10 - n) / 10 : 0);
  }

  // What happens from midnight on, in seconds.
  const FINALE = [
    [0, () => { mood = "after"; ring.burst(place); wake(); say(`Frohes neues Jahr ${year}!`); }],
    [0.12, () => around(5, 0.1)],
    [1.05, () => { top.rip(1300); box.classList.add("is-over"); }],
    [1.15, () => {
      end.hidden = false; // it is there from now on, so that the sky writes exactly where the letters will be
      const b = $(".nye__year").getBoundingClientRect();
      launch({ x: b.left + b.width / 2, y: b.top + b.height / 2, r: Math.min(b.width / 2, innerWidth * 0.44), text: String(year), rise: 0.55, bold: 1.7 });
      wake();
    }],
    [2, () => around(6, 0.32)],
    [4.35, () => { box.classList.add("is-new"); around(8, 0.09); }],
    [4.95, () => confetti({ x: innerWidth / 2, y: innerHeight * 0.4, n: 130, within: box })],
    [6.6, () => box.classList.add("is-done")],
    [30, () => { mood = "wait"; }],
  ];
  function around(n, gap) {
    const [w, h] = [innerWidth, innerHeight];
    for (let i = 0; i < n; i++) launch({ x: (i % 2 ? rand(0.62, 0.96) : rand(0.04, 0.38)) * w, y: rand(0.08, 0.6) * h, r: clamp(Math.min(w, h) * 0.2, 75, 150) * rand(0.8, 1.2), after: i * gap });
    wake();
  }

  function look(t) {
    frame = requestAnimationFrame(look);
    const dt = clamp((t - last) / 1000, 0.001, 0.05);
    last = t;
    const l = now();
    if (l > 0) {
      const seconds = l <= 1e4;
      const n = numberAt(l);
      const key = `${n}${seconds}`;
      if (key !== shown) {
        shown = key;
        turnTo(n, seconds);
        if (seconds) mood = "quiet";
        say(seconds ? "Noch zehn Sekunden" : `Noch ${n} ${n === 1 ? "Minute" : "Minuten"}`);
      }
      box.classList.toggle("is-last", seconds);
      // the sheet tears bit by bit: over a whole minute, or in the second half of a second
      const part = seconds ? 1 - (l % 1000 || 1000) / 1000 : n > 1 ? 1 - ((l % 6e4) || 6e4) / 6e4 : 1 - (l - 1e4) / 5e4;
      top.tear(seconds ? (part - 0.45) / 0.5 : part * 0.97);
      const text = clockText(l);
      if (clock.textContent !== text) clock.textContent = text;
      if (live && l < 700 && !steps.length) { // these rockets rise during the last second and burst at 0
        steps = [...FINALE];
        const [w, h] = [innerWidth, innerHeight];
        for (let i = 0; i < 7; i++) launch({ x: ((i + 0.5) / 7) * w, y: rand(0.08, 0.32) * h, r: clamp(Math.min(w, h) * 0.2, 75, 150), rise: l / 1000 });
        wake();
      }
      if (live) ring.draw({ ...place, part: clamp(part, 0, 1), quick: seconds, on: true, dt });
      return;
    }
    if (!zero) {
      zero = t;
      if (shown !== "0true") { shown = "0true"; turnTo(0, true); }
      if (!live) return finish();
      if (!steps.length) steps = [...FINALE];
    }
    while (steps.length && (t - zero) / 1000 >= steps[0][0]) steps.shift()[1]();
    if ((t - zero) / 1000 < 3) ring.draw({ ...place, on: false, dt });
  }

  function finish() {
    cancelAnimationFrame(frame);
    end.hidden = false;
    box.classList.add("is-over", "is-new", "is-done");
    say(`Frohes neues Jahr ${year}!`);
  }

  function start() {
    cancelAnimationFrame(frame);
    end.hidden = true;
    box.classList.remove("is-over", "is-new", "is-done", "is-last");
    stack.replaceChildren();
    pad.style.scale = size = 1;
    [top, below, shown, said, zero, steps, mood] = [null, null, "", "", 0, [], left && left() > 1e4 ? "wait" : "quiet"];
    box.style.setProperty("--heat", 0);
    if (!now) { // the calendar is hung up first, then the ten seconds begin
      const at = performance.now() + (live ? 1500 : 600) + 1e4;
      now = () => Math.min(1e4, at - performance.now());
    }
    if (live) pad.animate([{ translate: "0 -90vh", rotate: "-7deg" }, { translate: "0 0", rotate: "5deg", offset: 0.42, easing: "ease-in-out" }, { rotate: "-3deg", offset: 0.62, easing: "ease-in-out" }, { rotate: "1.4deg", offset: 0.8, easing: "ease-in-out" }, { translate: "0 0", rotate: "0deg" }], { duration: 1150, easing: "cubic-bezier(.3,0,.7,1)" });
    if (live) ring.clear();
    measure();
    last = performance.now();
    look(last);
  }

  $("[data-nye-again]").addEventListener("click", () => { now = null; start(); $(".nye__title").focus(); });
  box.querySelectorAll("[data-nye-close]").forEach((btn) => btn.addEventListener("click", () => box.close()));
  start();

  return new Promise((over) => box.addEventListener("close", () => {
    cancelAnimationFrame(frame);
    removeEventListener("resize", measure);
    mood = "quiet";
    cover(null);
    box.remove();
    if (from?.isConnected) from.focus({ preventScroll: true });
    over();
  }, { once: true }));
}
