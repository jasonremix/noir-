// On every public page: the menu button, the links that only exist while something is open (merch), the social links
// and the year in the footer, the bubble of the support chat. And torn-paper confetti where there is something to
// celebrate. On New Year's Eve the golden look and the countdown (newyear.js).
import { TOUR, merchUrl } from "./tour-data.js";
import { session } from "./storage.js";
import { initNewYear } from "./newyear.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function initNav() {
  const toggle = $(".nav-toggle");
  const nav = $("#site-nav");
  if (!toggle || !nav) return;
  const set = (open) => { toggle.setAttribute("aria-expanded", String(open)); nav.classList.toggle("is-open", open); };
  toggle.addEventListener("click", () => set(toggle.getAttribute("aria-expanded") !== "true"));
  $$("a", nav).forEach((a) => a.addEventListener("click", () => set(false)));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("is-open")) { set(false); toggle.focus(); } });
}

// Links from TOUR.social; empty ones are not shown.
function initSocial() {
  const names = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", spotify: "Spotify" };
  const items = Object.entries(TOUR.social).filter(([, url]) => url);
  $$("[data-social]").forEach((ul) => ul.replaceChildren(...items.map(([key, url]) => {
    const li = document.createElement("li");
    const a = Object.assign(document.createElement("a"), { href: url, target: "_blank", rel: "noopener", textContent: names[key] || key });
    li.append(a);
    return li;
  })));
}

// Merch: the menu item and the section appear only while the Shopify shop is open (TOUR.merch).
function initMerch() {
  const url = merchUrl();
  if (!url) return;
  $$("[data-merch-link]").forEach((a) => (a.href = url));
  $$("[data-merch]").forEach((el) => (el.hidden = false));
}

// The support chat. The bubble at the bottom right opens it, and so does every link to #support. The chat itself
// (support.js and the answers) is only loaded when somebody wants it. Without JavaScript the links lead to the part of
// the home page that names our e-mail address.
let chat = null;
const loadChat = () => (chat ??= import("./support.js").catch((err) => { chat = null; throw err; }));
const openChat = (options) => loadChat().then(({ open }) => open(options), () => { location.href = "mailto:info@zaeven.eu"; });

function initSupport() {
  if (!/^\/ticket(\.html)?$/.test(location.pathname)) { // there it could lie on the QR code
    const bubble = document.createElement("button");
    bubble.type = "button";
    bubble.className = "chat-bubble no-print";
    if (!document.referrer.startsWith(location.origin)) bubble.classList.add("chat-bubble--hello"); // pops up once, not again on every page
    bubble.setAttribute("aria-label", "Support-Chat öffnen");
    bubble.setAttribute("aria-haspopup", "dialog");
    bubble.innerHTML = `<span class="chat-bubble__label">Support</span><svg viewBox="0 0 76 70" aria-hidden="true" focusable="false"><path class="chat-bubble__paper" d="M3 9 38 2l34 7 2 38-29 4-19 17-1-16-23-4z"/><path class="chat-bubble__cut" d="M8 13.500 38 7.500l29.500 6 1.500 29-26 4-12 11-1-10-23-4z"/><g class="chat-bubble__dots"><circle cx="24" cy="28" r="4.200"/><circle cx="38.500" cy="27" r="4.400"/><circle cx="53" cy="28" r="4.200"/></g></svg>`;
    for (const sign of ["pointerenter", "touchstart", "focus"]) bubble.addEventListener(sign, () => loadChat().catch(() => {}), { once: true, passive: true });
    bubble.addEventListener("click", () => openChat({ from: bubble }));
    document.body.append(bubble);
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.('a[href$="#support"], a[data-support]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    openChat({ from: a });
  });
  // zaeven.eu/support, and a chat that was open before: on a computer on every page, on a phone only after a reload
  const was = session.get("zaeven-support-offen");
  if (location.hash === "#support") openChat();
  else if (was && (was === location.pathname || (innerWidth >= 640 && innerHeight >= 480))) openChat({ quiet: true });
}

$$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
initNewYear();
initNav();
initSocial();
initMerch();
initSupport();
if ($("[data-party]")) import("./motion.js").then(({ initMotion, confetti }) => { initMotion(); confetti({ y: innerHeight * 0.45, n: 150 }); });
