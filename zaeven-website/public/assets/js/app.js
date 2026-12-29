// The home page: prices, Silvester special, tour dates, ticket shop, cart, newsletter sign-up.
// Menu, footer and merch are in site.js. All prices come from pricing.js, which the checkout uses too.
import { TOUR, showById, categoryById, formatPrice, formatDate, showNotes, giveawayPhase, prizesText, priceAt, saleAt, saleHeadline, specialPhase, specialTerms, berlinParts, hourText } from "./tour-data.js";
import { priceCart, describeVoucher, normalizeCode, specialPrice } from "./pricing.js";
import { call } from "./api.js";
import { local } from "./storage.js";
import { perkList, sponsorHtml } from "./perks.js";
import { initMotion, later, reveal, glue, isChristmas, christmas, fireworks, show, confetti, depth, swing, drive, lid } from "./motion.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
// no line break between "0" and "Uhr" or "70" and "%"
const nb = (text) => String(text).replace(/ (?=Uhr|%)/g, "\u00a0");
const setText = (sel, text) => $$(sel).forEach((el) => (el.textContent = nb(text)));

const CART_KEY = "zaeven-cart-v1";
const VOUCHER_KEY = "zaeven-voucher-v1";
const preview = new URLSearchParams(location.search).get("vorschau"); // "silvester", "weihnachten", "feuerwerk" or "shop", see below

// ------------------------------------------------------------------ time
// The server sends its own clock and the presale start (which can be overridden there for tests),
// so a wrong clock on a fan's phone does not open or close anything.
const state = {
  presaleStart: Date.parse(TOUR.presaleStart),
  clockOffset: 0,
  availability: null, // { [showId]: { [catId]: { status, remaining } } }
};
const special = TOUR.special;
// zaeven.eu/?vorschau=silvester shows the page as it looks during the special. Only the look: the server has its
// own clock, so the code still works only in its period. ?vorschau=shop does the same for the shop before the presale.
const previewShift = preview === "silvester" && specialPhase(Date.now()) === "before" ? Date.parse(special.start) + 36e5 - Date.now() : 0;
const now = () => Date.now() + state.clockOffset + previewShift;
const isOpen = () => preview === "shop" || now() >= state.presaleStart;
const specialNow = () => specialPhase(now());
const christmasNow = () => isChristmas(now());

async function loadAvailability() {
  try {
    const res = await fetch("/api/availability", { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    state.presaleStart = Date.parse(data.presaleStart);
    state.clockOffset = Date.parse(data.now) - Date.now();
    state.availability = data.shows;
  } catch {
    state.availability = null; // static preview without functions: fall back to the tour data
  }
}

// ------------------------------------------------------------------ prices
// "14,95 € statt 29,90 €" (normal price struck through) while something is cheaper, otherwise "29,90 €"
function priceHtml(regular, current) {
  if (current >= regular) return formatPrice(current);
  return `${formatPrice(current)} <s class="price-was"><span class="sr-only">statt </span>${formatPrice(regular)}</s>`;
}
// "Stehplatz 14,95 € statt 29,90 €, VIP 22,50 € statt 45,00 €"
function priceListText() {
  return TOUR.categories.map((c) => {
    const p = priceAt(c, now());
    return `${c.name} ${formatPrice(p)}${p < c.price ? ` statt ${formatPrice(c.price)}` : ""}`;
  }).join(", ");
}

// ------------------------------------------------------------------ availability
function statusFor(showId, catId) {
  if (!isOpen()) return { status: "presale" };
  const live = state.availability?.[showId]?.[catId];
  if (live && live.status !== "presale") return live;
  const cap = showById(showId)?.capacity?.[catId];
  return { status: cap == null ? "soon" : "available" };
}

function showStatus(showId) {
  if (!isOpen()) return "presale";
  const list = TOUR.categories.map((c) => statusFor(showId, c.id).status);
  if (list.some((s) => s === "available" || s === "low")) return "available";
  if (list.includes("past")) return "past";
  if (list.length && list.every((s) => s === "soldout")) return "soldout";
  return "soon";
}

// Presale start in German time: "11.12." and "Freitag, 11.12.2026 um 16 Uhr"
const start = berlinParts(TOUR.presaleStart);
const presaleDay = `${start.day}.${start.month}.`;
const presaleText = `${start.weekday}, ${presaleDay}${start.year} um ${hourText(start)}`;

// ------------------------------------------------------------------ hero and sale notes
function renderOffer() {
  const open = isOpen();
  const sale = saleAt(now());
  setText("[data-offer-state]", open ? "Der Vorverkauf läuft." : `Vorverkauf ab ${presaleText}.`);
  TOUR.categories.forEach((c) => $$(`[data-price="${c.id}"]`).forEach((el) => (el.innerHTML = priceHtml(c.price, priceAt(c, now())))));
  if (!open) setText("[data-shop-lead]", `Der Vorverkauf startet am ${presaleText}. Preise und Städte kannst du dir jetzt schon ansehen.`);

  // price campaign and "new tickets coming": a sticker in the hero and one at the top of the ticket shop
  for (const el of $$("[data-hero-sale], [data-shop-sale-title]")) {
    el.textContent = sale ? saleHeadline() : "";
    el.hidden = !sale;
  }
  const news = $("[data-ticket-news]");
  if (news) {
    news.textContent = TOUR.ticketNews || "";
    news.hidden = !TOUR.ticketNews;
    $("[data-shop-sale]").hidden = !sale && !TOUR.ticketNews;
  }
}

// ------------------------------------------------------------------ Silvester special
// { dm: "31.12.", hour: "0 Uhr", full: "Donnerstag, 31.12.2026", short: "31.12." – with the hour if it is not midnight }
function dayTime(time) {
  const p = berlinParts(time);
  const dm = `${p.day}.${p.month}.`;
  const hour = hourText(p);
  return { dm, hour, full: `${p.weekday}, ${dm}${p.year}`, short: ["0 Uhr", "23:59 Uhr"].includes(hour) ? dm : `${dm}, ${hour}` };
}
const redeemed = () => Boolean(special) && normalizeCode(getVoucher()?.code) === normalizeCode(special.code);
// the special can be offered with one tap: it is running, and no other code is in use
const canRedeem = () => specialNow() === "active" && !getVoucher();
// The code in use if it is at least as good as the special for every ticket type (then it stays), otherwise "".
function betterCode() {
  const v = getVoucher();
  if (!v) return "";
  const unit = (c) => priceCart([{ showId: shop.showId, categoryId: c.id, qty: Math.max(1, v.minQty || 1) }], v, now()).lines[0].unit;
  return TOUR.categories.every((c) => unit(c) <= specialPrice(c)) ? v.code : "";
}

function renderSpecial() {
  const section = $("[data-special]");
  if (!section) return;
  const phase = specialNow();
  const show = phase === "before" || phase === "active";
  section.hidden = !show;
  $("[data-special-teaser]").hidden = !show;
  $("[data-special-faq]").hidden = !show;
  if (!show) return;

  const from = dayTime(special.start);
  const to = dayTime(special.until);
  const active = phase === "active";
  setText("[data-special-name]", special.name);
  setText("[data-special-percent]", `${special.percent} %`);
  setText("[data-special-teaser-title]", `${special.name}: ${special.percent} %`);
  setText("[data-special-teaser-text]", `mit Code ${special.code}, ${active ? `nur bis ${to.short}` : `ab ${from.short}`}`);
  setText("[data-special-clock-label]", active ? "Endet in" : "Startet in");

  // the code: once as plain text (screen readers, copying), once as cut-out letters, one row per word
  setText("[data-special-code]", special.code);
  let n = 0;
  $("[data-special-letters]").replaceChildren(...special.code.split(" ").map((word) => {
    const row = document.createElement("span");
    row.className = "ransom";
    row.append(...[...word].map((ch) => Object.assign(document.createElement("span"), { className: `ransom__l ransom__l--${[1, 2, 4, 6, 3, 5][n++ % 6]}`, textContent: ch })));
    return row;
  }));

  $("[data-special-prices]").innerHTML = TOUR.categories.map((c) => {
    const without = priceAt(c, now());
    return `<li><span class="coupon__cat">${c.name}</span><span class="coupon__price">${priceHtml(c.price, specialPrice(c))}</span>${without < c.price ? `<span class="coupon__without">ohne Code ${formatPrice(without)}</span>` : ""}</li>`;
  }).join("");

  const btn = $("[data-special-redeem]");
  btn.hidden = !active;
  btn.textContent = redeemed() ? "Tickets aussuchen" : "Code einlösen";
  const when = $("[data-special-when]");
  if (redeemed()) when.textContent = "Der Code ist eingelöst. Der Rabatt ist in den Preisen schon drin.";
  else if (active) when.textContent = nb(`Der Code gilt nur bis ${to.full}, ${to.hour}.`);
  else {
    when.textContent = nb(`Einlösen kannst du den Code ab ${from.full}, ${from.hour}.`);
    const sale = saleAt(now());
    if (sale && isOpen()) {
      const link = Object.assign(document.createElement("a"), { href: "#tickets", textContent: sale.percent === 50 ? "Alle Tickets gibt es schon jetzt zum halben Preis" : `Alle Tickets sind schon jetzt ${sale.percent} % günstiger` });
      when.append(" Nicht warten? ", link, ".");
    }
  }
  const terms = specialTerms();
  setText("[data-special-terms]", terms);
  setText("[data-special-faq-text]", `Mit dem Code ${special.code} bekommst du ${special.percent} % Rabatt auf den Normalpreis: ${TOUR.categories.map((c) => `${c.name} ${formatPrice(specialPrice(c))}`).join(", ")}. Gib ihn im Warenkorb unter „Gutscheincode“ ein. Ob groß oder klein, mit oder ohne Leerzeichen, ist egal. ${terms}`);
  if (previewShift && !$("[data-special-status]").textContent) setText("[data-special-status]", `Vorschau: So sieht die Seite ab ${from.dm} aus. Einlösen klappt erst dann.`);
}

function tickCountdown() {
  const el = $("[data-countdown]");
  const phase = specialNow();
  if (!el || (phase !== "before" && phase !== "active")) return;
  let diff = Math.max(0, Date.parse(phase === "before" ? special.start : special.until) - now());
  const d = Math.floor(diff / 864e5); diff -= d * 864e5;
  const h = Math.floor(diff / 36e5); diff -= h * 36e5;
  const m = Math.floor(diff / 6e4); diff -= m * 6e4;
  const s = Math.floor(diff / 1e3);
  const pad = (n) => String(n).padStart(2, "0");
  for (const [key, value] of [["d", d], ["h", pad(h)], ["m", pad(m)], ["s", pad(s)]]) $(`[data-cd="${key}"]`, el).textContent = value;
  $('[data-cd="d"] + .countdown__unit', el).textContent = d === 1 ? "Tag" : "Tage";
  el.setAttribute("aria-label", `Noch ${d} ${d === 1 ? "Tag" : "Tage"}, ${h} Stunden und ${m} Minuten bis zum ${phase === "before" ? "Start" : "Ende"}`);
}

// Checks a code on the server and keeps it for the cart. Throws an error with a text for visitors if it is not valid.
async function redeem(code) {
  const { voucher } = await call("/api/voucher", { code }, "Der Gutschein lässt sich gerade nicht prüfen. Bitte versuch es gleich noch einmal.");
  setVoucher(voucher);
  return voucher;
}

function say(el, text, kind) {
  el.textContent = text;
  el.className = `${el.classList.contains("shop-status") ? "shop-status" : "form-status"}${kind ? ` form-status--${kind}` : ""}`;
  if (text && el.closest("dialog[open]")) el.scrollIntoView({ block: "nearest" }); // the cart scrolls, and on phones the message could lie outside
}

function goToShop() {
  $("#tickets").scrollIntoView();
  $("#shop-show").focus({ preventScroll: true });
}

function initSpecial() {
  if (!special) return;
  // the button on the coupon leads to the shop, the ones in the shop and the cart stay where they are
  const redeemWith = (btn, status, after) => btn?.addEventListener("click", async () => {
    if (redeemed()) return after();
    const better = betterCode();
    if (better) {
      say(status, `Dein Code ${better} bringt dir schon mehr Rabatt. Er bleibt drin.`, "ok");
      return after();
    }
    btn.disabled = true;
    say(status, "Wird geprüft …");
    const party = partyFrom(btn);
    try {
      await redeem(special.code);
      say(status, `Code ${special.code} ist eingelöst.`, "ok");
      party();
      after();
    } catch (err) {
      say(status, err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });
  redeemWith($("[data-special-redeem]"), $("[data-special-status]"), goToShop);
  redeemWith($("[data-shop-redeem]"), $("[data-shop-status]"), () => $("[data-add-to-cart]").focus());
  redeemWith($("[data-voucher-offer-apply]"), $("[data-voucher-status]"), () => $("[data-voucher-remove]").focus());

  const copy = $("[data-special-copy]");
  copy?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(special.code);
      copy.textContent = "Kopiert!";
    } catch {
      copy.textContent = special.code; // no access to the clipboard: show it as text to select
    }
    setTimeout(() => (copy.textContent = "Code kopieren"), 2500);
  });
}

// ------------------------------------------------------------------ everything that moves (motion.js)
// Torn paper flies out of the button that was pressed. Its place is measured now, because it may be gone afterwards.
function partyFrom(btn) {
  const b = btn.getBoundingClientRect();
  return () => confetti({ x: b.left + b.width / 2, y: b.top + b.height / 2, within: btn.closest("dialog") || document.body });
}

// Snow and fairy lights until 26.12.; while the special is running, fireworks behind the poster in the colours of its
// markers. Also called when the clock of the server is known, because the one of the device can be wrong.
const started = new Set();
const once = (name, start) => { if (!started.has(name)) { started.add(name); start(); } };
function season() {
  document.documentElement.classList.toggle("is-xmas", christmasNow());
  if (christmasNow()) once("christmas", () => christmas($(".hero")));
  if (specialNow() === "active") once("fireworks", () => later(() => {
    const host = $("[data-hero-sky]");
    fireworks(host, {
      paper: true,
      spots: () => {
        if (specialNow() !== "active") return [];
        const o = host.getBoundingClientRect();
        const corners = (el, r, list) => {
          const b = el.getBoundingClientRect();
          return list.map(([fx, fy]) => ({ x: b.left - o.left + b.width * fx, y: b.top - o.top + b.height * fy, r }));
        };
        const r = Math.min(105, Math.max(66, o.width * 0.1));
        return [...corners($(".collage"), r, [[0, 0], [0.98, 0], [1.02, 0.6], [-0.02, 0.65]]), ...corners($(".offer"), r * 1.1, [[1, 0], [0.97, 1.06], [0.04, 1.04]])];
      },
    });
  }));
}

function initScenes() {
  initMotion();
  glue($(".collage"));
  reveal(".section-title, .vip__perks li, .collab__head, .partners__list li");
  depth($(".collage"));
  swing($("[data-pass]"));
  drive($("[data-limo]"));
  $("[data-fanbox]").hidden = !TOUR.fanbox; // it is only announced while it has a name
  lid($("[data-fanbox-art]"), { from: ".fanbox__glow", after: 950, n: 26, colors: ["#7a2f8e", "#cfb0e2", "#f4eeea", "#4c1a59"] });
  // they burst where the drawn ones are, as long as no text and no paper is in front of that place at this width
  const night = $("[data-special]");
  const host = $(".special__sky", night);
  fireworks(host, {
    tap: night,
    button: $("[data-rocket]"),
    spots: () => {
      const o = host.getBoundingClientRect();
      const taken = $$(".section-title span, .special__percent, .special__on, .countdown__cell, .special__terms, .coupon", night).map((el) => el.getBoundingClientRect());
      const free = (left, top, right, bottom) => !taken.some((k) => right > k.left && left < k.right && bottom > k.top && top < k.bottom);
      return $$(".fw", host).map((el) => el.getBoundingClientRect()).filter((b) => b.width).map((b) => {
        const [x, y] = [b.left + b.width / 2, b.top + b.height / 2];
        return free(x, y, x, y) && { x: x - o.left, y: y - o.top, r: b.width * 0.58, z: b.left > o.left && b.right < o.right && free(b.left, b.top, b.right, b.bottom) };
      }).filter(Boolean);
    },
  });
  season();
  if (preview === "feuerwerk") setTimeout(() => show("2027"), 1200); // ?vorschau=feuerwerk: the show of the midnights
}

// ------------------------------------------------------------------ tour dates
const venueText = (show) => [show.venue, show.doors && `Einlass ${show.doors}`, show.start && `Beginn ${show.start}`].filter(Boolean).join(" · ");

function renderDates() {
  const list = $("[data-dates]");
  if (!list) return;
  list.innerHTML = "";
  TOUR.shows.forEach((show, i) => {
    const d = formatDate(show.date);
    const li = document.createElement("li");
    li.className = "date";
    const venue = venueText(show);
    const notes = showNotes(show).map((n) => `<span class="date__note">${n}</span>`).join("");
    li.innerHTML = `
      <span class="date__num" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
      <span class="date__when"><span class="date__wd">${d.weekday}</span>${d.day}. ${d.month} ${d.year}</span>
      <span class="date__city">${show.city}${notes}${venue ? `<span class="date__venue">${venue}</span>` : ""}</span>
      <span class="date__action"></span>`;
    const action = $(".date__action", li);
    const st = showStatus(show.id);
    if (st === "available") {
      const btn = document.createElement("a");
      btn.className = "btn btn--small";
      btn.href = "#tickets";
      btn.textContent = "Tickets";
      btn.setAttribute("aria-label", `Tickets für ${show.city} am ${d.short}`);
      btn.addEventListener("click", () => selectShow(show.id));
      action.append(btn);
    } else {
      const tag = document.createElement("span");
      tag.className = "date__tag" + (st === "soldout" ? " date__tag--soldout" : "");
      tag.textContent = { presale: `VVK ab ${presaleDay}`, soon: "Bald", soldout: "Ausverkauft", past: "Vorbei" }[st];
      action.append(tag);
    }
    list.append(li);
  });
}

// ------------------------------------------------------------------ shop form
const shop = { showId: TOUR.shows[0].id, catId: TOUR.categories[0].id, qty: 1 };

// What the chosen number of tickets costs with the code that is in use: { regular, price, unit }, and why a code does not count.
function quote(cat) {
  const { lines, problem } = priceCart([{ showId: shop.showId, categoryId: cat.id, qty: shop.qty }], getVoucher(), now());
  return { ...lines[0], problem };
}

function selectShow(id) {
  shop.showId = id;
  const sel = $("#shop-show");
  if (sel) sel.value = id;
  renderShop();
}

function availText(st) {
  switch (st.status) {
    case "presale": return `Ab ${presaleDay} um ${hourText(start)}`;
    case "soon": return "Bald verfügbar";
    case "soldout": return "Ausverkauft";
    case "past": return "Konzert ist vorbei";
    case "low": return `Nur noch ${st.remaining} Tickets`;
    default: return "Verfügbar";
  }
}

function renderShop() {
  const wrap = $("[data-ticket-types]");
  if (!wrap) return;
  const show = showById(shop.showId);
  const d = formatDate(show.date);

  wrap.innerHTML = "";
  TOUR.categories.forEach((c) => {
    const st = statusFor(show.id, c.id);
    const label = document.createElement("label");
    label.className = "ticket-type";
    label.innerHTML = `
      <input type="radio" name="category" value="${c.id}">
      <span class="ticket-type__card">
        <span class="ticket-type__name">${c.name}</span>
        <span class="ticket-type__price" data-type-price="${c.id}"></span>
        <span class="ticket-type__code" data-type-code="${c.id}"></span>
        ${perkList(c).map((p) => `<span class="ticket-type__perk">${p}</span>`).join("")}${sponsorHtml(c)}
        <span class="ticket-type__avail${st.status === "low" ? " ticket-type__avail--low" : ""}">${availText(st)}</span>
      </span>`;
    const input = $("input", label);
    input.checked = c.id === shop.catId;
    input.addEventListener("change", () => { shop.catId = c.id; renderShopState(); });
    wrap.append(label);
  });

  const venue = venueText(show);
  $("[data-show-meta]").textContent = [`${{ FR: "Freitag", SA: "Samstag" }[d.weekday] ?? d.weekday}, ${d.short}`, ...showNotes(show), venue || "Location wird noch bekanntgegeben"].join(" · ");
  renderShopState();
}

function inCart(showId, catId) {
  return getCart().filter((i) => i.showId === showId && i.catId === catId).reduce((n, i) => n + i.qty, 0);
}
function cartTotalQty() { return getCart().reduce((n, i) => n + i.qty, 0); }

function renderShopState() {
  if (!$("#shop-form")) return;
  const show = showById(shop.showId);
  const cat = categoryById(shop.catId);
  const st = statusFor(show.id, cat.id);
  const qtyInput = $("#shop-qty");
  const room = Math.max(0, TOUR.maxPerOrder - cartTotalQty());
  const left = st.remaining != null ? Math.max(0, st.remaining - inCart(show.id, cat.id)) : Infinity;
  const max = Math.max(1, Math.min(room, left, TOUR.maxPerOrder));
  shop.qty = Math.min(Math.max(1, Number(qtyInput.value) || 1), max);
  qtyInput.value = shop.qty;
  qtyInput.max = max;
  $('#shop-form [data-step="-1"]').disabled = shop.qty <= 1;
  $('#shop-form [data-step="1"]').disabled = shop.qty >= max;
  $("[data-qty-meta]").textContent = room < TOUR.maxPerOrder ? `Im Warenkorb: ${cartTotalQty()} von max. ${TOUR.maxPerOrder} Tickets` : `Max. ${TOUR.maxPerOrder} Tickets pro Bestellung`;

  // prices: with a redeemed code the reduced price is the main one, during the special the price with its code stands below
  const rule = getVoucher();
  TOUR.categories.forEach((c) => {
    const q = quote(c);
    $(`[data-type-price="${c.id}"]`).innerHTML = priceHtml(c.price, q.unit);
    $(`[data-type-code="${c.id}"]`).textContent = q.unit < q.price ? `mit Code ${rule.code}` : canRedeem() ? `${formatPrice(specialPrice(c))} mit Code ${special.code}` : "";
  });
  const q = quote(cat);
  $("[data-line-total]").innerHTML = priceHtml(cat.price * shop.qty, q.unit * shop.qty);
  const note = $("[data-shop-voucher]");
  const offer = canRedeem();
  note.hidden = !rule && !offer;
  $("[data-shop-redeem]").hidden = !offer;
  $("[data-shop-voucher-text]").textContent = rule
    ? q.problem || `Code ${rule.code} ist eingelöst: ${describeVoucher(rule)}.`
    : offer ? `${special.name}: ${special.percent} % mit Code ${special.code}.` : "";

  const btn = $("[data-add-to-cart]");
  const status = $("[data-shop-status]");
  let reason = "";
  if (st.status === "presale") reason = `Der Vorverkauf startet am ${presaleText}.`;
  else if (st.status === "soon") reason = `Für ${show.city} sind noch keine Tickets im Verkauf.`;
  else if (st.status === "soldout") reason = `${cat.name} in ${show.city} ist ausverkauft.`;
  else if (st.status === "past") reason = "Dieses Konzert ist vorbei.";
  else if (room <= 0) reason = `Mehr als ${TOUR.maxPerOrder} Tickets pro Bestellung gehen nicht.`;
  else if (left <= 0) reason = "Alle verfügbaren Tickets liegen schon in deinem Warenkorb.";
  btn.disabled = Boolean(reason);
  btn.textContent = st.status === "presale" ? `Ab ${presaleDay} · ${hourText(start)}` : "In den Warenkorb";
  say(status, reason);

  // preview ticket: it turns over when another city or ticket type is chosen
  const d = formatDate(show.date);
  const stub = $(".ticket-stub");
  const chosen = `${show.id} ${cat.id}`;
  if (stub.dataset.chosen && stub.dataset.chosen !== chosen) {
    stub.classList.remove("is-new");
    void stub.offsetWidth;
    stub.classList.add("is-new");
  }
  stub.dataset.chosen = chosen;
  $("[data-preview-city]").textContent = show.city;
  $("[data-preview-date]").textContent = `${d.weekday} · ${d.short}`;
  $("[data-preview-cat]").textContent = cat.name;
  $("[data-preview-price]").textContent = formatPrice(q.unit);
}

function initShopForm() {
  const form = $("#shop-form");
  if (!form) return;
  $("#shop-show").innerHTML = TOUR.shows.map((s) => `<option value="${s.id}">${formatDate(s.date).short} · ${s.city}</option>`).join("");
  $("#shop-show").addEventListener("change", (e) => selectShow(e.target.value));
  $("#shop-qty").addEventListener("change", renderShopState);
  $$("[data-step]", form).forEach((b) =>
    b.addEventListener("click", () => {
      $("#shop-qty").value = Number($("#shop-qty").value) + Number(b.dataset.step);
      renderShopState();
    })
  );
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if ($("[data-add-to-cart]").disabled) return;
    const added = `${shop.qty} × ${categoryById(shop.catId).name} ${showById(shop.showId).city} liegt im Warenkorb.`;
    addToCart(shop.showId, shop.catId, shop.qty);
    $("#shop-qty").value = 1;
    renderShopState();
    if (!$("[data-shop-status]").textContent) say($("[data-shop-status]"), added);
    openCart();
  });
  $$("[data-pick]").forEach((a) => a.addEventListener("click", () => { shop.catId = a.dataset.pick; renderShop(); }));
  const notice = $("[data-shop-notice]");
  if (notice && TOUR.shopNotice) {
    notice.textContent = TOUR.shopNotice;
    notice.hidden = false;
  }
}

// ------------------------------------------------------------------ cart
function getCart() {
  try {
    const raw = JSON.parse(local.get(CART_KEY) || "[]");
    return raw.filter((i) => showById(i.showId) && categoryById(i.catId) && i.qty > 0);
  } catch { return []; }
}
function setCart(items) {
  local.set(CART_KEY, JSON.stringify(items));
  renderCart();
  updateCartButton();
  renderShopState();
}
// The voucher the buyer entered (as the server described it). The checkout checks it again.
function getVoucher() {
  try {
    const v = JSON.parse(local.get(VOUCHER_KEY) || "null");
    if (!v || typeof v.code !== "string") return null;
    if (v.until && Date.parse(v.until) < now()) { local.remove(VOUCHER_KEY); return null; }
    return v;
  } catch { return null; }
}
function setVoucher(v) {
  if (v) local.set(VOUCHER_KEY, JSON.stringify(v)); else local.remove(VOUCHER_KEY);
  renderCart();
  renderShopState();
  renderSpecial();
}
function addToCart(showId, catId, qty) {
  const items = getCart();
  const hit = items.find((i) => i.showId === showId && i.catId === catId);
  if (hit) hit.qty += qty; else items.push({ showId, catId, qty });
  setCart(items);
}

// Top right: a link to the ticket shop while the cart is empty, the cart as soon as something is in it.
function updateCartButton() {
  const n = cartTotalQty();
  setText("[data-cart-count]", n);
  $$("[data-ticket-link]").forEach((a) => (a.hidden = n > 0));
  $$("[data-open-cart]").forEach((b) => {
    b.hidden = n === 0;
    b.setAttribute("aria-label", `Warenkorb, ${n} ${n === 1 ? "Ticket" : "Tickets"}`);
  });
}

function renderCart() {
  const list = $("[data-cart-items]");
  if (!list) return;
  const items = getCart();
  list.innerHTML = "";
  $("[data-cart-empty]").hidden = items.length > 0;
  $("[data-checkout]").disabled = items.length === 0;
  const rule = getVoucher();
  const priced = priceCart(items.map((i) => ({ showId: i.showId, categoryId: i.catId, qty: i.qty })), rule, now());
  items.forEach((item, idx) => {
    const show = showById(item.showId);
    const cat = categoryById(item.catId);
    const d = formatDate(show.date);
    const line = priced.lines[idx];
    const price = line.unit < line.regular
      ? `<s><span class="sr-only">Normalpreis </span>${formatPrice(line.regular * item.qty)}</s> <span class="sr-only">jetzt </span>${formatPrice(line.unit * item.qty)}`
      : formatPrice(line.unit * item.qty);
    // what makes it cheaper: the special replaces the campaign, other codes come on top of it
    const why = line.unit < line.price ? ` · mit Code ${rule.code}` : line.price < line.regular ? " · Aktionspreis" : "";
    const li = document.createElement("li");
    li.className = "cart-item";
    li.innerHTML = `
      <p class="cart-item__title">${show.city} · ${cat.name}</p>
      <p class="cart-item__price">${price}</p>
      <p class="cart-item__meta">${d.weekday} ${d.short} · ${formatPrice(line.unit)} pro Ticket${why}</p>
      <div class="cart-item__row">
        <div class="stepper">
          <button class="stepper__btn" type="button" data-d="-1" aria-label="Ein Ticket weniger: ${show.city} ${cat.name}">−</button>
          <input class="stepper__input" type="number" inputmode="numeric" min="1" max="${TOUR.maxPerOrder}" value="${item.qty}" aria-label="Anzahl ${show.city} ${cat.name}">
          <button class="stepper__btn" type="button" data-d="1" aria-label="Ein Ticket mehr: ${show.city} ${cat.name}">+</button>
        </div>
        <button class="cart-item__remove" type="button">Entfernen</button>
      </div>`;
    const input = $("input", li);
    const change = (q) => {
      const all = getCart();
      const others = all.reduce((n, it, j) => (j === idx ? n : n + it.qty), 0);
      const st = statusFor(item.showId, item.catId);
      const cap = Math.min(TOUR.maxPerOrder - others, st.remaining ?? Infinity);
      all[idx].qty = Math.max(1, Math.min(q, cap));
      setCart(all);
      $$(".cart-item input")[idx]?.focus();
    };
    $('[data-d="-1"]', li).addEventListener("click", () => change(item.qty - 1));
    $('[data-d="1"]', li).addEventListener("click", () => change(item.qty + 1));
    input.addEventListener("change", () => change(Number(input.value) || 1));
    $(".cart-item__remove", li).addEventListener("click", () => {
      const all = getCart();
      all.splice(idx, 1);
      setCart(all);
      ($(".cart-item__remove") || $("[data-close-cart]")).focus();
    });
    list.append(li);
  });
  if (priced.free) {
    const show = showById(priced.free.showId);
    const cat = categoryById(priced.free.categoryId);
    const d = formatDate(show.date);
    const n = priced.free.qty;
    const li = document.createElement("li");
    li.className = "cart-item cart-item--free";
    li.innerHTML = `
      <p class="cart-item__title">${n > 1 ? n + " × " : ""}${show.city} · ${cat.name}</p>
      <p class="cart-item__price">${formatPrice(0)}</p>
      <p class="cart-item__meta">${n === 1 ? "Freiticket" : "Freitickets"} mit Gutschein ${rule.code} · ${d.weekday} ${d.short}</p>`;
    list.append(li);
  }
  $("[data-cart-total]").textContent = formatPrice(priced.total);
  const discount = $("[data-cart-discount]");
  discount.hidden = !(priced.discount > 0);
  if (priced.discount > 0) {
    $("[data-cart-discount-label]").textContent = `Gutschein ${rule.code}`;
    $("[data-cart-discount-amount]").textContent = `−${formatPrice(priced.discount)}`;
  }
  renderVoucher(rule, priced, items.length > 0);
}

function renderVoucher(rule, priced, hasItems) {
  const form = $("[data-voucher-form]");
  if (!form) return;
  form.hidden = !hasItems;
  $("[data-voucher-entry]").hidden = Boolean(rule);
  $("[data-voucher-applied]").hidden = !rule;
  $("[data-voucher-offer]").hidden = !canRedeem();
  if (canRedeem()) $("[data-voucher-offer-text]").textContent = `${special.percent} % mit Code ${special.code}`;
  const status = $("[data-voucher-status]");
  if (rule) {
    $("[data-voucher-code]").textContent = rule.code;
    $("[data-voucher-label]").textContent = describeVoucher(rule);
    if (priced.problem) say(status, priced.problem, "error");
    else if (status.classList.contains("form-status--error")) say(status, "");
  }
}

function initVoucher() {
  const form = $("[data-voucher-form]");
  if (!form) return;
  const input = $("[data-voucher-input]");
  const btn = $("[data-voucher-apply]");
  const status = $("[data-voucher-status]");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = input.value.trim();
    if (!code) { say(status, "Bitte gib einen Gutscheincode ein.", "error"); input.focus(); return; }
    btn.disabled = true;
    say(status, "Wird geprüft …");
    const party = partyFrom(btn);
    try {
      const voucher = await redeem(code);
      party();
      input.value = "";
      say(status, `Gutschein ${voucher.code} eingelöst.`, "ok");
      $("[data-voucher-remove]").focus();
    } catch (err) {
      say(status, err.message, "error");
      input.focus();
    } finally {
      btn.disabled = false;
    }
  });
  $("[data-voucher-remove]").addEventListener("click", () => {
    say(status, "");
    setVoucher(null);
    input.focus();
  });
}

function openCart() {
  const dlg = $("#cart");
  if (!dlg || dlg.open) return;
  renderCart();
  dlg.showModal();
}

function initCart() {
  const dlg = $("#cart");
  if (!dlg) return;
  $$("[data-open-cart]").forEach((b) => b.addEventListener("click", openCart));
  $("[data-close-cart]").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  // emptied and closed: the cart button is gone, so the focus moves on to the ticket link in its place
  dlg.addEventListener("close", () => { if (document.activeElement === document.body) $("[data-ticket-link]:not([hidden])")?.focus(); });
  const form = $("[data-checkout-form]");
  const status = $("[data-checkout-status]");
  const btn = $("[data-checkout]");
  let leaving = false; // on the way to Stripe
  const ready = () => {
    leaving = false;
    btn.disabled = false;
    btn.textContent = "Zur Kasse";
  };
  const refresh = async () => {
    await loadAvailability();
    renderAll();
  };
  // Back from Stripe with the browser's back button or a swipe: the page comes out of the browser's memory exactly as
  // it was left, with the button still off. Without this nobody could try to pay again.
  addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    if (leaving) {
      ready();
      say(status, "Noch nicht bezahlt. Deine Tickets liegen noch im Warenkorb.");
    }
    refresh(); // prices, seats and the cart may have changed in the meantime, also in another tab
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!form.agb.checked) {
      say(status, "Bitte bestätige die Ticket-AGB.", "error");
      form.agb.focus();
      return;
    }
    const items = getCart();
    if (!items.length) return;
    btn.disabled = true;
    btn.textContent = "Kasse wird geöffnet …";
    say(status, "");
    const down = "Die Kasse ist gerade nicht erreichbar. Bitte versuch es gleich noch einmal.";
    try {
      const { url } = await call("/api/checkout", { items: items.map((i) => ({ showId: i.showId, categoryId: i.catId, qty: i.qty })), voucher: getVoucher()?.code || "" }, down);
      if (!url) throw new Error(down);
      leaving = true;
      location.href = url;
    } catch (err) {
      // the code ran out or expired in the meantime: take it out, so the cart shows the real price again
      if (["voucher_invalid", "voucher_expired", "voucher_not_yet", "voucher_used_up"].includes(err.code)) setVoucher(null);
      say(status, err.message, "error");
      ready();
      await refresh();
    }
  });
}

// ------------------------------------------------------------------ tour newsletter (double opt-in)
function initNewsletter() {
  const form = $("[data-newsletter-form]");
  if (!form) return;
  const status = $("[data-newsletter-status]");
  const btn = $("button[type=submit]", form);
  btn.disabled = false; // off in the HTML until this script takes over: otherwise the address would end up in the URL
  const citySel = $("[data-news-city]", form);
  TOUR.shows.forEach((s) => citySel.add(new Option(`${s.city} (${formatDate(s.date).short})`, s.id)));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!form.email.value.trim() || !form.email.validity.valid) {
      say(status, "Bitte gib eine gültige E-Mail-Adresse ein.", "error");
      form.email.focus();
      return;
    }
    if (!form.consent.checked) {
      say(status, "Bitte setz den Haken, damit wir dir den Newsletter schicken dürfen.", "error");
      form.consent.focus();
      return;
    }
    btn.disabled = true;
    say(status, "");
    try {
      await call("/api/newsletter", { action: "subscribe", email: form.email.value, city: citySel.value, consent: true, website: form.website.value }, "Das hat nicht geklappt. Bitte versuch es noch einmal.");
      form.reset();
      say(status, "Fast geschafft! Wir haben dir gerade eine E-Mail geschickt. Klick dort auf „Anmeldung bestätigen“, dann kommt sofort deine erste Ausgabe.", "ok");
    } catch (err) {
      say(status, err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });
}

// ------------------------------------------------------------------ misc
// The dates for Google ("Events"), always with the current price.
function injectEventData() {
  const origin = location.origin;
  const events = TOUR.shows.map((s) => ({
    "@type": "MusicEvent",
    name: `ZAEVEN – Tour 2027 · ${s.city}`,
    startDate: s.date,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: { "@type": "Place", name: s.venue || s.city, address: { "@type": "PostalAddress", addressLocality: s.city, addressCountry: "DE" } },
    image: [`${origin}/assets/img/og.jpg`],
    description: "ZAEVEN – Die erste Tournee.",
    performer: ["ZAEVEN", s.support].filter(Boolean).map((name) => ({ "@type": "MusicGroup", name })),
    organizer: { "@type": "Organization", name: TOUR.label, url: origin },
    offers: TOUR.categories.map((c) => ({
      "@type": "Offer", name: c.name, price: (priceAt(c, now()) / 100).toFixed(2), priceCurrency: TOUR.currency.toUpperCase(),
      ...(saleAt(now()) ? { priceValidUntil: TOUR.sale.until.slice(0, 10) } : {}),
      url: `${origin}/#tickets`, validFrom: TOUR.presaleStart,
      availability: { available: "https://schema.org/InStock", low: "https://schema.org/LimitedAvailability", soldout: "https://schema.org/SoldOut" }[statusFor(s.id, c.id).status] || "https://schema.org/PreOrder",
    })),
  }));
  const script = document.createElement("script");
  script.type = "application/ld+json";
  script.textContent = JSON.stringify({ "@context": "https://schema.org", "@graph": events });
  document.head.append(script);
}

function renderFaq() {
  const all = "Die Preise gelten in allen 13 Städten und sind Endpreise pro Ticket.";
  setText("[data-faq-prices]", saleAt(now()) ? `${saleHeadline()}: ${priceListText()}. Danach gelten wieder die normalen Preise. ${all}` : `${priceListText()}. ${all}`);
  const venue = $("[data-faq-venue]");
  if (venue) venue.hidden = TOUR.shows.every((s) => s.venue);
}

// Hint at the birthday giveaway, from the start of the sign-up until the draw. It is there twice and site.css shows one:
// on a phone the strip at the very top (gw-bar), on a computer the note below the prices (strip--party).
const birthday = TOUR.birthday.draw.slice(0, 10); // "2027-01-22"
function renderGiveawayTeaser() {
  const phase = giveawayPhase(now(), TOUR.birthday);
  const open = phase === "open";
  const draw = `Auslosung am ${formatDate(birthday).short.slice(0, 6)}`;
  for (const el of $$("[data-gw-teaser]")) el.hidden = !open && phase !== "closed";
  $("[data-gw-teaser-prizes]").textContent = prizesText();
  $("[data-gw-teaser-cta]").textContent = open ? "Jetzt mitmachen" : draw;
  $("[data-gw-bar-text]").textContent = open ? prizesText().replace(" und ", ", ") : draw; // one line, also on small phones
  $("[data-gw-bar-cta]").textContent = open ? "Jetzt mitmachen" : "Ansehen";
}

// ------------------------------------------------------------------ start
function renderAll() {
  renderOffer();
  renderSpecial();
  renderGiveawayTeaser();
  renderDates();
  renderShop();
  renderCart();
  renderFaq();
  updateCartButton();
}

// Presale, price campaign, special and giveaway begin and end by themselves, also while the page is open.
const phases = () => [isOpen(), specialNow(), Boolean(saleAt(now())), giveawayPhase(now(), TOUR.birthday), christmasNow()].join();
let shown = "";

// The midnights: whoever is on the page when the special, the new year or ZAEVEN's birthday starts sees the sky light up.
const MIDNIGHTS = [[Date.parse("2027-01-01T00:00:00+01:00"), "2027"], [Date.parse(`${birthday}T00:00:00+01:00`), String(TOUR.birthday.age)]];
if (special) MIDNIGHTS.push([Date.parse(special.start), `${special.percent} %`]);
let lastTick = Infinity;
function celebrate() {
  const t = now();
  const hit = MIDNIGHTS.find(([at]) => lastTick < at && t >= at && t - lastTick < 12e4);
  lastTick = t;
  if (hit) show(hit[1]);
}

function tick() {
  tickCountdown();
  celebrate();
  if (phases() === shown) return;
  shown = phases();
  renderAll();
  tickCountdown();
  season();
}

async function init() {
  initShopForm();
  initCart();
  initVoucher();
  initNewsletter();
  initSpecial();
  tick();
  initScenes();

  // The special only appears now, so a link to a section below it (or to the special) has to be followed again.
  const isNew = performance.getEntriesByType("navigation")[0]?.type !== "reload";
  if (isNew && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });

  await loadAvailability();
  shown = phases();
  season();
  renderAll();
  tickCountdown();
  injectEventData();
  setInterval(tick, 1000);

  const p = new URLSearchParams(location.search);
  if (showById(p.get("show"))) selectShow(p.get("show"));
  if (p.get("abgebrochen")) {
    say($("[data-shop-status]"), "Zahlung abgebrochen. Deine Tickets liegen noch im Warenkorb.");
    $("#tickets").scrollIntoView();
    history.replaceState(null, "", location.pathname + location.hash); // not again after a reload
  }
}

init();
