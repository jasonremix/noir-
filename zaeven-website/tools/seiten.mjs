// Kopf und Fuß aller öffentlichen Seiten: Menü, Logo, Links, Rechtliches.
// Hier ändern, dann einmal:   npm run seiten
// Das Skript schreibt beides in jede Seite, zwischen die Markierungen <!-- kopf --> … <!-- /kopf --> und
// <!-- fuss --> … <!-- /fuss -->. Der Rest der Seiten bleibt, wie er ist. `npm test` prüft, dass alle Seiten
// denselben Stand haben.
//
// Nicht dabei sind die internen Seiten einlass.html und gewinnspiel-admin.html: Sie haben bewusst kein Menü.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export const SEITEN = [
  "index.html", "music-production.html", "gewinnspiel.html", "geburtstag-bedingungen.html", "gewinnspiel-bedingungen.html",
  "danke.html", "ticket.html", "newsletter.html", "anfrage-danke.html", "buchung-danke.html", "widerruf.html",
  "agb.html", "agb-produktion.html", "datenschutz.html", "impressum.html", "404.html",
];

const LOGO = "M0.0176 0.0350 L0.0939 0.1431 L1.0411 0.1431 L0.0000 0.9639 L1.3666 0.9639 L1.3646 0.9185 L1.3176 0.8480 L0.3498 0.8481 L1.3755 0.0357 Z M2.2032 0.9648 L2.3708 0.9606 L2.9670 0.2101 L3.5573 0.9641 L3.7217 0.9634 L2.9668 0.0096 Z M4.6595 0.0352 L5.8500 0.0352 L5.8500 0.1431 L4.6595 0.1431 Z M4.6595 0.4194 L5.8195 0.4194 L5.8195 0.5312 L4.6595 0.5312 Z M4.6588 0.8481 L5.8540 0.8481 L5.8540 0.9639 L4.6588 0.9639 Z M6.6635 0.0357 L7.3947 0.9841 L8.1294 0.0355 L7.9652 0.0355 L7.3943 0.7788 L6.8228 0.0351 Z M8.9846 0.0350 L10.1731 0.0350 L10.1731 0.1431 L8.9846 0.1431 Z M8.9846 0.4194 L10.1432 0.4194 L10.1432 0.5312 L8.9846 0.5312 Z M8.9843 0.8481 L10.1753 0.8481 L10.1753 0.9639 L8.9843 0.9639 Z M11.1310 0.0000 L11.1325 0.9639 L11.2640 0.9639 L11.2640 0.2378 L12.3509 0.9395 L12.4504 1.0000 L12.4504 0.0422 L12.3102 0.0406 L12.3102 0.7629 Z";
const TICKET_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 8h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4V8Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M14 8v10" stroke="currentColor" stroke-width="2" stroke-dasharray="2 2"/></svg>`;

// [Text, Adresse]. "#…" sind Abschnitte der Startseite. "merch" erscheint erst, wenn der Merch-Shop offen ist.
const MENUE = [
  ["Tourdaten", "#tour"],
  ["Tickets", "#tickets"],
  ["Setlist", "#setlist"],
  ["Merch", "#merch"],
  ["Newsletter", "#newsletter"],
  ["FAQ", "#faq"],
  ["Music Production", "/music-production.html"],
];
const FUSS = [
  ["Tour 2027", [["Tourdaten", "#tour"], ["Tickets", "#tickets"], ["Setlist", "#setlist"], ["Kollabos", "#kollabos"], ["Merch", "#merch"], ["Newsletter", "#newsletter"], ["Fragen & Antworten", "#faq"], ["Silvester-Countdown", "#countdown"], ["Support-Chat", "#support"], ["Partner", "#partner"]]],
  ["Summer Records", [["Music Production", "/music-production.html"], ["Pakete und Preise", "/music-production.html#pakete"], ["Anfrage stellen", "/music-production.html#anfrage"]]],
  ["Rechtliches", [["Impressum", "/impressum.html"], ["Datenschutz", "/datenschutz.html"], ["Ticket-AGB", "/agb.html"], ["AGB Musikproduktion", "/agb-produktion.html"], ["Vertrag widerrufen", "/widerruf.html"]]],
];

const html = (s) => s.replace(/&/g, "&amp;");

function link([text, ziel], seite) {
  const start = seite === "index.html";
  const href = ziel.startsWith("#") && !start ? `/${ziel}` : ziel;
  const aktuell = ziel === `/${seite}` ? ' aria-current="page"' : "";
  const li = { "#merch": "<li data-merch hidden>", "#countdown": "<li data-nye-link hidden>" }[ziel] ?? "<li>"; // erscheinen von selbst (site.js, newyear.js)
  return `${li}<a href="${href}"${aktuell}>${html(text)}</a></li>`;
}

export function kopf(seite) {
  const start = seite === "index.html";
  // Rechts oben steht der Weg zu den Tickets. Auf der Startseite wird daraus der Warenkorb, sobald etwas drin liegt (app.js).
  const tickets = `<a class="cart-button" href="${start ? "" : "/"}#tickets"${start ? " data-ticket-link" : ""}>
        ${TICKET_ICON}
        <span>Tickets</span>
      </a>`;
  const knopf = !start ? tickets : `${tickets}
      <button class="cart-button cart-button--cart" type="button" data-open-cart aria-haspopup="dialog" hidden>
        ${TICKET_ICON}
        <span>Warenkorb</span>
        <span class="cart-button__count" data-cart-count>0</span>
      </button>`;
  return `<!-- kopf -->
  <a class="skip-link" href="#main">Zum Inhalt springen</a>
  <header class="site-header" id="top">
    <div class="site-header__inner">
      <a class="site-header__logo" href="/" aria-label="ZAEVEN – Startseite">
        <svg viewBox="0 0 12.4504 1" aria-hidden="true" focusable="false"><use href="#logo-path"/></svg>
      </a>
      <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav">
        <span class="nav-toggle__bars" aria-hidden="true"></span><span class="nav-toggle__label">Menü</span>
      </button>
      <nav class="site-nav" id="site-nav" aria-label="Hauptmenü">
        <ul>
          ${MENUE.map((m) => link(m, seite)).join("\n          ")}
        </ul>
      </nav>
      ${knopf}
    </div>
  </header>
  <svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
    <symbol id="logo-path" viewBox="0 0 12.4504 1"><path fill="currentColor" d="${LOGO}"/></symbol>
  </svg>
  <!-- /kopf -->`;
}

export function fuss(seite) {
  const start = seite === "index.html";
  const publikum = start
    ? `
    <div class="site-footer__crowd">
      <p class="footer-claim">Tickets jetzt im Vorverkauf</p>
    </div>`
    : "";
  return `<!-- fuss -->
  <footer class="site-footer${start ? " site-footer--crowd" : ""}">${publikum}
    <div class="site-footer__bar">
      <div class="footer-grid">
        <div class="footer-brand">
          <svg class="footer-logos__zaeven" viewBox="0 0 12.4504 1" role="img" aria-label="ZAEVEN"><use href="#logo-path"/></svg>
          <img class="footer-logos__label" src="/assets/img/summer-records.webp" alt="Summer Records" width="640" height="272" loading="lazy">
          <ul class="footer-social" data-social></ul>
        </div>
        <nav class="footer-nav" aria-label="Fußzeile">
          ${FUSS.map(([titel, links]) => `<div class="footer-col">
            <p class="footer-col__title">${titel}</p>
            <ul>
              ${links.map((l) => link(l, seite)).join("\n              ")}
            </ul>
          </div>`).join("\n          ")}
        </nav>
      </div>
      <p class="footer-copy">© <span data-year>2026</span> ZAEVEN · Summer Records</p>
    </div>
  </footer>
  <!-- /fuss -->`;
}

export const PUBLIC = new URL("../public/", import.meta.url);

// Setzt Kopf und Fuß in den Text einer Seite ein.
export function einsetzen(text, seite) {
  for (const [name, block] of [["kopf", kopf(seite)], ["fuss", fuss(seite)]]) {
    const re = new RegExp(`<!-- ${name} -->[\\s\\S]*?<!-- /${name} -->`);
    if (!re.test(text)) throw new Error(`${seite}: Markierung <!-- ${name} --> … <!-- /${name} --> fehlt.`);
    text = text.replace(re, () => block);
  }
  return text;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const seite of SEITEN) {
    const file = new URL(seite, PUBLIC);
    const alt = await readFile(file, "utf8");
    const neu = einsetzen(alt, seite);
    if (neu !== alt) await writeFile(file, neu);
    console.log(`${neu === alt ? "unverändert" : "aktualisiert"}  ${seite}`);
  }
}
