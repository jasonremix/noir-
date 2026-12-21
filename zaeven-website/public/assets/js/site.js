// On every public page: the menu button, the links that only exist while something is open (merch),
// the social links and the year in the footer. And torn-paper confetti where there is something to celebrate.
import { TOUR, merchUrl } from "./tour-data.js";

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

$$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
initNav();
initSocial();
initMerch();
if ($("[data-party]")) import("./motion.js").then(({ initMotion, confetti }) => { initMotion(); confetti({ y: innerHeight * 0.45, n: 150 }); });
