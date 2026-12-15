import { TOUR, showById, categoryById, formatPrice, formatDate, giveawayPhase, priceAt, saleAt, saleHeadline, merchUrl } from "./tour-data.js";
import { priceCart, describeVoucher } from "./pricing.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const CART_KEY = "zaeven-cart-v1";
const VOUCHER_KEY = "zaeven-voucher-v1";
const params = new URLSearchParams(location.search);

// ------------------------------------------------------------------ time & presale state
// The server sends its own clock and the presale start (which can be overridden there for tests),
// so a wrong clock on a fan's phone does not open or close the shop.
const state = {
  presaleStart: Date.parse(TOUR.presaleStart),
  clockOffset: 0,
  availability: null, // { [showId]: { [catId]: { status, remaining } } }
  forceOpen: params.get("vorschau") === "shop", // look at the open shop before the start (buying still checks the server)
};
const now = () => Date.now() + state.clockOffset;
const isOpen = () => state.forceOpen || now() >= state.presaleStart;

// "14,95 € statt 29,90 €" (old price struck through) during the price campaign, otherwise "29,90 €"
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

// Presale start in German time, all taken from tour-data.js:
// "Freitag", "11.12.", "11.12.2026", "18:00" and "18 Uhr"
const presaleParts = Object.fromEntries(
  new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Berlin" })
    .formatToParts(new Date(TOUR.presaleStart))
    .map((x) => [x.type, x.value])
);
const presaleWeekday = presaleParts.weekday;
const presaleDM = `${presaleParts.day}.${presaleParts.month}.`;
const presaleFull = `${presaleDM}${presaleParts.year}`;
const presaleHM = `${presaleParts.hour}:${presaleParts.minute}`;
const presaleH = presaleParts.minute === "00" ? `${Number(presaleParts.hour)} Uhr` : `${presaleHM} Uhr`;

// ------------------------------------------------------------------ countdown
function tickCountdown() {
  const el = $("[data-countdown]");
  if (!el) return;
  let diff = Math.max(0, state.presaleStart - now());
  const d = Math.floor(diff / 864e5); diff -= d * 864e5;
  const h = Math.floor(diff / 36e5); diff -= h * 36e5;
  const m = Math.floor(diff / 6e4); diff -= m * 6e4;
  const s = Math.floor(diff / 1e3);
  const pad = (n) => String(n).padStart(2, "0");
  $('[data-cd="d"]', el).textContent = d;
  $('[data-cd="h"]', el).textContent = pad(h);
  $('[data-cd="m"]', el).textContent = pad(m);
  $('[data-cd="s"]', el).textContent = pad(s);
  el.setAttribute("aria-label", `Noch ${d} Tage, ${h} Stunden und ${m} Minuten bis zum Vorverkauf`);
}

function applyOpenState() {
  const open = isOpen();
  document.body.classList.toggle("is-open", open);
  const lead = $("[data-shop-lead]");
  if (lead) {
    lead.textContent = open
      ? "Stadt wählen, Ticketart wählen, Anzahl wählen. Bezahlt wird sicher über Stripe, dein Ticket kommt per E-Mail."
      : `Der Vorverkauf startet am ${presaleWeekday}, ${presaleFull} um ${presaleHM} Uhr. Preise und Städte kannst du dir jetzt schon ansehen.`;
  }
  const claim = $("[data-footer-claim]");
  if (claim) claim.textContent = open ? "Tickets jetzt im Vorverkauf" : `Tickets ab ${presaleFull} im Vorverkauf`;
  updateCartButton();
}

let opened = isOpen();
function startClock() {
  tickCountdown();
  setInterval(async () => {
    tickCountdown();
    if (!opened && isOpen()) {
      opened = true;
      await loadAvailability();
      applyOpenState();
      renderDates();
      renderShop();
    }
  }, 1000);
}

// ------------------------------------------------------------------ tour dates
function renderDates() {
  const list = $("[data-dates]");
  if (!list) return;
  list.innerHTML = "";
  TOUR.shows.forEach((show, i) => {
    const d = formatDate(show.date);
    const li = document.createElement("li");
    li.className = "date";
    const venue = [show.venue, show.doors && `Einlass ${show.doors}`, show.start && `Beginn ${show.start}`].filter(Boolean).join(" · ");
    li.innerHTML = `
      <span class="date__num" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
      <span class="date__when"><span class="date__wd">${d.weekday}</span>${d.day}. ${d.month} ${d.year}</span>
      <span class="date__city">${show.city}${venue ? `<span class="date__venue">${venue}</span>` : ""}</span>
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
      tag.textContent = { presale: `VVK ab ${presaleDM}`, soon: "Bald", soldout: "Ausverkauft", past: "Vorbei" }[st];
      action.append(tag);
    }
    list.append(li);
  });
}

// ------------------------------------------------------------------ shop form
const shop = { showId: TOUR.shows[0].id, catId: TOUR.categories[0].id, qty: 1 };

function fillCitySelects() {
  const shopSel = $("#shop-show");
  if (shopSel) {
    shopSel.innerHTML = TOUR.shows
      .map((s) => `<option value="${s.id}">${formatDate(s.date).short} · ${s.city}</option>`)
      .join("");
  }
  const alarmSel = $("[data-city-select]");
  if (alarmSel) {
    TOUR.shows.forEach((s) => alarmSel.add(new Option(`${s.city} (${formatDate(s.date).short})`, s.city)));
  }
}

function selectShow(id) {
  shop.showId = id;
  const sel = $("#shop-show");
  if (sel) sel.value = id;
  renderShop();
}

function availText(st) {
  switch (st.status) {
    case "presale": return `Ab ${presaleDM} um ${presaleH}`;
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

  // ticket types
  wrap.innerHTML = "";
  TOUR.categories.forEach((c) => {
    const st = statusFor(show.id, c.id);
    const label = document.createElement("label");
    label.className = "ticket-type";
    label.innerHTML = `
      <input type="radio" name="category" value="${c.id}">
      <span class="ticket-type__card">
        <span class="ticket-type__name">${c.name}</span>
        <span class="ticket-type__price">${priceHtml(c.price, priceAt(c, now()))}</span>
        ${c.note ? `<span class="ticket-type__note">${c.note}</span>` : ""}
        <span class="ticket-type__avail${st.status === "low" ? " ticket-type__avail--low" : ""}">${availText(st)}</span>
      </span>`;
    const input = $("input", label);
    input.checked = c.id === shop.catId;
    input.addEventListener("change", () => { shop.catId = c.id; renderShopState(); });
    wrap.append(label);
  });

  const venue = [show.venue, show.doors && `Einlass ${show.doors}`, show.start && `Beginn ${show.start}`].filter(Boolean).join(" · ");
  $("[data-show-meta]").textContent = `${d.weekday === "FR" ? "Freitag" : d.weekday}, ${d.short}${venue ? " · " + venue : " · Location wird noch bekanntgegeben"}`;
  renderShopState();
}

function inCart(showId, catId) {
  return getCart().filter((i) => i.showId === showId && i.catId === catId).reduce((n, i) => n + i.qty, 0);
}
function cartTotalQty() { return getCart().reduce((n, i) => n + i.qty, 0); }

function renderShopState() {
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
  $('[data-step="-1"]').disabled = shop.qty <= 1;
  $('[data-step="1"]').disabled = shop.qty >= max;

  $("[data-line-total]").innerHTML = priceHtml(cat.price * shop.qty, priceAt(cat, now()) * shop.qty);
  $("[data-qty-meta]").textContent = room < TOUR.maxPerOrder ? `Im Warenkorb: ${cartTotalQty()} von max. ${TOUR.maxPerOrder} Tickets` : `Max. ${TOUR.maxPerOrder} Tickets pro Bestellung`;

  const btn = $("[data-add-to-cart]");
  const status = $("[data-shop-status]");
  let reason = "";
  if (st.status === "presale") reason = `Der Vorverkauf startet am ${presaleFull} um ${presaleHM} Uhr.`;
  else if (st.status === "soon") reason = `Für ${show.city} sind noch keine Tickets im Verkauf.`;
  else if (st.status === "soldout") reason = `${cat.name} in ${show.city} ist ausverkauft.`;
  else if (st.status === "past") reason = "Dieses Konzert ist vorbei.";
  else if (room <= 0) reason = `Mehr als ${TOUR.maxPerOrder} Tickets pro Bestellung gehen nicht.`;
  else if (left <= 0) reason = "Alle verfügbaren Tickets liegen schon in deinem Warenkorb.";
  btn.disabled = Boolean(reason);
  btn.textContent = st.status === "presale" ? `Ab ${presaleDM} · ${presaleH}` : "In den Warenkorb";
  status.textContent = reason;

  // preview ticket
  const d = formatDate(show.date);
  $("[data-preview-city]").textContent = show.city;
  $("[data-preview-date]").textContent = `${d.weekday} · ${d.short}`;
  $("[data-preview-cat]").textContent = cat.name;
  $("[data-preview-price]").textContent = formatPrice(priceAt(cat, now()));
}

function initShopForm() {
  const form = $("#shop-form");
  if (!form) return;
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
    addToCart(shop.showId, shop.catId, shop.qty);
    const show = showById(shop.showId);
    $("[data-shop-status]").textContent = `${shop.qty} × ${categoryById(shop.catId).name} ${show.city} liegt im Warenkorb.`;
    $("#shop-qty").value = 1;
    renderShopState();
    openCart();
  });
  $$("[data-max-per-order]").forEach((el) => (el.textContent = TOUR.maxPerOrder));
  const notice = $("[data-shop-notice]");
  if (notice && TOUR.shopNotice) {
    notice.textContent = TOUR.shopNotice;
    notice.hidden = false;
  }
  initSaleNotes();
}

// Price campaign and "new tickets coming": a sticker in the hero and one at the top of the ticket shop.
function initSaleNotes() {
  const sale = saleAt(now());
  const box = $("[data-shop-sale]");
  if (box) {
    if (sale) {
      $("[data-shop-sale-title]", box).textContent = saleHeadline();
      // one line per ticket type: "Stehplatz 14,95 € statt 29,90 €"
      $("[data-shop-sale-prices]", box).replaceChildren(...priceListText().split(", ").map((t) => Object.assign(document.createElement("span"), { textContent: t })));
    }
    $("[data-shop-sale-title]", box).hidden = !sale;
    $("[data-shop-sale-prices]", box).hidden = !sale;
    const news = $("[data-ticket-news]", box);
    news.textContent = TOUR.ticketNews || "";
    news.hidden = !TOUR.ticketNews;
    box.hidden = !sale && !TOUR.ticketNews;
  }
  const hero = $("[data-hero-sale]");
  if (hero && sale) {
    hero.textContent = saleHeadline();
    hero.hidden = false;
  }
}

// ------------------------------------------------------------------ cart
function getCart() {
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    return raw.filter((i) => showById(i.showId) && categoryById(i.catId) && i.qty > 0);
  } catch { return []; }
}
function setCart(items) {
  localStorage.setItem(CART_KEY, JSON.stringify(items));
  renderCart();
  updateCartButton();
  if ($("#shop-form")) renderShopState();
}
// The voucher the buyer entered (as the server described it). The checkout checks it again.
function getVoucher() {
  try {
    const v = JSON.parse(localStorage.getItem(VOUCHER_KEY) || "null");
    if (!v || typeof v.code !== "string") return null;
    if (v.until && Date.parse(v.until) < now()) { localStorage.removeItem(VOUCHER_KEY); return null; }
    return v;
  } catch { return null; }
}
function setVoucher(v) {
  if (v) localStorage.setItem(VOUCHER_KEY, JSON.stringify(v)); else localStorage.removeItem(VOUCHER_KEY);
  renderCart();
}
function addToCart(showId, catId, qty) {
  const items = getCart();
  const hit = items.find((i) => i.showId === showId && i.catId === catId);
  if (hit) hit.qty += qty; else items.push({ showId, catId, qty });
  setCart(items);
}

function updateCartButton() {
  const n = cartTotalQty();
  $$("[data-cart-count]").forEach((el) => (el.textContent = n));
  $$("[data-open-cart]").forEach((b) => {
    b.dataset.empty = String(n === 0);
    b.hidden = !isOpen() && n === 0;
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
    const li = document.createElement("li");
    li.className = "cart-item";
    li.innerHTML = `
      <p class="cart-item__title">${show.city} · ${cat.name}</p>
      <p class="cart-item__price">${price}</p>
      <p class="cart-item__meta">ZAEVEN Tour 2027 · ${d.weekday} ${d.short} · ${formatPrice(line.unit)} pro Ticket${line.price < line.regular ? " · Aktionspreis" : ""}</p>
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
      <p class="cart-item__meta">${n === 1 ? "Freiticket" : "Freitickets"} mit Gutschein ${rule.code} · ZAEVEN Tour 2027 · ${d.weekday} ${d.short}</p>`;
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
  const status = $("[data-voucher-status]");
  if (rule) {
    $("[data-voucher-code]").textContent = rule.code;
    $("[data-voucher-label]").textContent = describeVoucher(rule);
    if (priced.problem) {
      status.textContent = priced.problem;
      status.className = "form-status form-status--error";
    } else if (status.classList.contains("form-status--error")) {
      status.textContent = "";
      status.className = "form-status";
    }
  }
}

function initVoucher() {
  const form = $("[data-voucher-form]");
  if (!form) return;
  const input = $("[data-voucher-input]");
  const btn = $("[data-voucher-apply]");
  const status = $("[data-voucher-status]");
  const say = (text, kind) => { status.textContent = text; status.className = `form-status${kind ? " form-status--" + kind : ""}`; };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = input.value.trim();
    if (!code) { say("Bitte gib einen Gutscheincode ein.", "error"); input.focus(); return; }
    btn.disabled = true;
    say("Wird geprüft …");
    try {
      const res = await fetch("/api/voucher", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.voucher) throw new Error(data.message || "Der Gutschein lässt sich gerade nicht prüfen. Bitte versuch es gleich noch einmal.");
      input.value = "";
      say(`Gutschein ${data.voucher.code} eingelöst.`, "ok");
      setVoucher(data.voucher);
      $("[data-voucher-remove]").focus();
    } catch (err) {
      say(err.message.startsWith("Failed") ? "Der Gutschein lässt sich gerade nicht prüfen. Bitte versuch es gleich noch einmal." : err.message, "error");
      input.focus();
    } finally {
      btn.disabled = false;
    }
  });
  $("[data-voucher-remove]").addEventListener("click", () => {
    say("", "");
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
  const form = $("[data-checkout-form]");
  const status = $("[data-checkout-status]");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    status.className = "form-status";
    if (!form.agb.checked) {
      status.textContent = "Bitte bestätige die Ticket-AGB.";
      status.classList.add("form-status--error");
      form.agb.focus();
      return;
    }
    const items = getCart();
    if (!items.length) return;
    const btn = $("[data-checkout]");
    btn.disabled = true;
    btn.textContent = "Kasse wird geöffnet …";
    status.textContent = "";
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: items.map((i) => ({ showId: i.showId, categoryId: i.catId, qty: i.qty })), voucher: getVoucher()?.code || "" }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        location.href = data.url;
        return;
      }
      // the code ran out or expired in the meantime: take it out, so the cart shows the real price again
      if (["voucher_invalid", "voucher_expired", "voucher_not_yet", "voucher_used_up"].includes(data.error)) setVoucher(null);
      throw new Error(data.message || "Die Kasse ist gerade nicht erreichbar. Bitte versuch es gleich noch einmal.");
    } catch (err) {
      status.textContent = err.message.startsWith("Failed") || err.message.includes("JSON")
        ? "Die Kasse ist gerade nicht erreichbar. Bitte versuch es gleich noch einmal."
        : err.message;
      status.classList.add("form-status--error");
      btn.disabled = false;
      btn.textContent = "Zur Kasse";
      await loadAvailability();
      renderShop();
      renderDates();
    }
  });
}

// ------------------------------------------------------------------ ticket alarm (Netlify Forms)
function initAlarm() {
  const form = $("[data-alarm-form]");
  if (!form) return;
  const status = $("[data-alarm-status]");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    status.className = "form-status";
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    const btn = $("button[type=submit]", form);
    btn.disabled = true;
    try {
      const res = await fetch("/", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(new FormData(form)).toString(),
      });
      if (!res.ok) throw new Error(res.status);
      form.reset();
      status.textContent = "Ticket-Alarm ist an. Wir melden uns zum Vorverkaufsstart.";
      status.classList.add("form-status--ok");
    } catch {
      status.textContent = "Das hat nicht geklappt. Bitte versuch es noch einmal.";
      status.classList.add("form-status--error");
    } finally {
      btn.disabled = false;
    }
  });
}

// ------------------------------------------------------------------ tour newsletter (double opt-in)
function initNewsletter() {
  const form = $("[data-newsletter-form]");
  if (!form) return;
  const status = $("[data-newsletter-status]");
  const citySel = $("[data-news-city]", form);
  TOUR.shows.forEach((s) => citySel.add(new Option(`${s.city} (${formatDate(s.date).short})`, s.id)));
  const say = (text, kind) => {
    status.textContent = text;
    status.className = `form-status form-status--${kind}`;
  };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!form.email.value.trim() || !form.email.validity.valid) {
      say("Bitte gib eine gültige E-Mail-Adresse ein.", "error");
      form.email.focus();
      return;
    }
    if (!form.consent.checked) {
      say("Bitte setz den Haken, damit wir dir den Newsletter schicken dürfen.", "error");
      form.consent.focus();
      return;
    }
    const btn = $("button[type=submit]", form);
    btn.disabled = true;
    say("", "ok");
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "subscribe", email: form.email.value, city: citySel.value, consent: true, website: form.website.value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Das hat nicht geklappt. Bitte versuch es noch einmal.");
      form.reset();
      say("Fast geschafft! Wir haben dir gerade eine E-Mail geschickt. Klick dort auf „Anmeldung bestätigen“, dann kommt sofort deine erste Ausgabe.", "ok");
    } catch (err) {
      say(err.message.startsWith("Failed") ? "Das hat nicht geklappt. Bitte versuch es noch einmal." : err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });
}

// ------------------------------------------------------------------ misc
function initNav() {
  const toggle = $(".nav-toggle");
  const nav = $("#site-nav");
  if (!toggle || !nav) return;
  const set = (open) => { toggle.setAttribute("aria-expanded", String(open)); nav.classList.toggle("is-open", open); };
  toggle.addEventListener("click", () => set(toggle.getAttribute("aria-expanded") !== "true"));
  $$("a", nav).forEach((a) => a.addEventListener("click", () => set(false)));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("is-open")) { set(false); toggle.focus(); } });
}

function initSocial() {
  const ul = $("[data-social]");
  if (!ul) return;
  const names = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", spotify: "Spotify" };
  Object.entries(TOUR.social).forEach(([k, url]) => {
    if (!url) return;
    const li = document.createElement("li");
    li.innerHTML = `<a href="${url}" target="_blank" rel="noopener">${names[k] || k}</a>`;
    ul.append(li);
  });
}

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
    performer: { "@type": "MusicGroup", name: "ZAEVEN" },
    organizer: { "@type": "Organization", name: TOUR.label, url: origin },
    offers: TOUR.categories.map((c) => ({
      "@type": "Offer", name: c.name, price: (priceAt(c, now()) / 100).toFixed(2), priceCurrency: TOUR.currency.toUpperCase(),
      ...(saleAt(now()) ? { priceValidUntil: TOUR.sale.until.slice(0, 10) } : {}),
      url: `${origin}/#tickets`, validFrom: TOUR.presaleStart,
      availability: isOpen() ? "https://schema.org/InStock" : "https://schema.org/PreOrder",
    })),
  }));
  const script = document.createElement("script");
  script.type = "application/ld+json";
  script.textContent = JSON.stringify({ "@context": "https://schema.org", "@graph": events });
  document.head.append(script);
}

function initFaqPrices() {
  const el = $("[data-faq-prices]");
  if (!el) return;
  const sale = saleAt(now());
  el.textContent = sale
    ? `${saleHeadline()}: ${priceListText()}. Danach gelten wieder die normalen Preise. Die Preise gelten in allen zwölf Städten und sind Endpreise pro Ticket.`
    : `${priceListText()}. Die Preise gelten in allen zwölf Städten und sind Endpreise pro Ticket.`;
}

// Hint at the Christmas Eve giveaway in the hero, from the start of the sign-up until the draw.
function initGiveawayTeaser() {
  const el = $("[data-gw-teaser]");
  const g = TOUR.giveaway;
  if (!el || !g) return;
  const phase = giveawayPhase(Date.now());
  if (phase !== "open" && phase !== "closed") return;
  $("[data-gw-teaser-prizes]", el).textContent = `${g.tickets} Tickets + ${g.golden} Goldene Tickets`;
  $("[data-gw-teaser-cta]", el).textContent = phase === "open" ? "Jetzt mitmachen" : "Auslosung am 24.12.";
  el.hidden = false;
}

// Merch: the menu item and the section appear only while the Shopify shop is open (TOUR.merch).
function initMerch() {
  const url = merchUrl();
  if (!url) return;
  $$("[data-merch-link]").forEach((a) => (a.href = url));
  $$("[data-merch]").forEach((el) => (el.hidden = false));
}

// ------------------------------------------------------------------ start
async function start() {
  $$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
  initNav();
  initSocial();
  initFaqPrices();
  fillCitySelects();
  initShopForm();
  initCart();
  initVoucher();
  initAlarm();
  initNewsletter();
  initGiveawayTeaser();
  initMerch();
  applyOpenState();
  renderDates();
  renderShop();
  renderCart();
  startClock();

  await loadAvailability();
  opened = isOpen();
  applyOpenState();
  renderDates();
  renderShop();
  tickCountdown();
  injectEventData();

  const p = new URLSearchParams(location.search);
  if (p.get("show") && showById(p.get("show"))) selectShow(p.get("show"));
  if (p.get("abgebrochen")) {
    $("[data-shop-status]").textContent = "Zahlung abgebrochen. Deine Tickets liegen noch im Warenkorb.";
    $("#tickets")?.scrollIntoView();
  }
}

start();
