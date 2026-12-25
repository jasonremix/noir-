// ZAEVEN Tour-Newsletter – die Ausgaben.
//
// So funktioniert der Versand:
//   * Nach der Anmeldung kommt sofort eine Bestätigungs-Mail. Nach dem Klick auf „Anmeldung bestätigen“
//     kommt sofort die erste Ausgabe („willkommen“).
//   * Danach bekommt jede Person einmal pro Woche (SCHEDULE) die nächste Ausgabe aus ISSUES, die sie noch
//     nicht hatte – jede Woche also eine andere Info. Wer eine Stadt angegeben hat, bekommt den Tour-Stopp
//     seiner Stadt zuerst.
//   * Ausgaben mit `when` gehen nur raus, solange `when` true ergibt (z. B. kein Tour-Stopp nach dem Konzert).
//   * Eine Ausgabe mit first: true geht vor allen anderen raus (z. B. das Silvester-Special am 25.12.2026).
//     In den anderen Ausgaben dieser Tage steht das Special kurz mit drin (renderIssue).
//   * Sind alle Ausgaben verschickt, kommt jede Woche ein kurzes Tour-Update mit den nächsten Terminen
//     (fallbackIssue), bis die Tour vorbei ist.
//
// Neue Ausgabe? Einfach unten in ISSUES ein Objekt mit einer neuen, eindeutigen `id` ergänzen.
// Alle, die diese id noch nicht bekommen haben, erhalten sie in einer der nächsten Wochen.
// Eine `id` nie umbenennen oder wiederverwenden, sonst kommt eine Ausgabe doppelt.
//
// Bausteine für den Inhalt (blocks):
//   { h: "Überschrift" }   { p: "Absatz" }   { list: ["Punkt", "Punkt"] }
//   { cards: [{ title: "…", lines: ["…"] }] }   { button: { label: "…", href: "/#tickets" } }
//   Eine Karte mit sponsored: true bekommt darunter "spendiert von Summer Records" mit dem kleinen Logo.
// Links, die mit "/" anfangen, werden automatisch zur vollen Adresse der Website.
import { TOUR, formatDate, showNotes, formatPrice, priceAt, saleAt, saleHeadline, specialPhase, specialPeriodText, specialTerms, berlinParts, hourText } from "../../public/assets/js/tour-data.js";
import { specialPrice } from "../../public/assets/js/pricing.js";
import { perkList } from "../../public/assets/js/perks.js";

// Freitag (0 = Sonntag … 5 = Freitag), 17 Uhr deutscher Zeit. Die Tour-Konzerte sind auch freitags, nur die Zusatzshow nicht.
export const SCHEDULE = { weekday: 5, hour: 17, label: "jeden Freitag" };

// Steht neben der Checkbox im Formular und wird bei der Anmeldung mitgespeichert (Nachweis der Einwilligung).
export const CONSENT_TEXT =
  "Ja, ich möchte den ZAEVEN Tour-Newsletter: einmal pro Woche eine E-Mail mit Infos zur Tour. " +
  "Abmelden kann ich mich jederzeit über den Link in jeder Mail.";

const LONG_DAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const longDay = (iso) => LONG_DAYS[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const nn = (i) => String(i + 1).padStart(2, "0");
const total = TOUR.shows.length;
const TOUR_TITLE = `${TOUR.artist} Tour ${TOUR.shows[0].date.slice(0, 4)}`; // "ZAEVEN Tour 2027"

function showFacts(show) {
  const lines = showNotes(show);
  if (show.venue) lines.push(`Location: ${show.venue}`);
  else lines.push("Die Location geben wir bald bekannt.");
  const times = [show.doors && `Einlass ${show.doors} Uhr`, show.start && `Beginn ${show.start} Uhr`].filter(Boolean).join(" · ");
  if (times) lines.push(times);
  return lines;
}

function showCard(c, show, { countdown = true } = {}) {
  const d = formatDate(show.date);
  const days = c.daysUntil(show);
  const lines = [`${longDay(show.date)}, ${d.short}`, ...showNotes(show), ...(show.venue ? [show.venue] : []), c.status(show)];
  if (countdown && days > 0) lines.push(days === 1 ? "Morgen ist es so weit!" : `Noch ${days} Tage`);
  if (days === 0) lines.push("Heute!");
  return { title: show.city, lines };
}

const presaleLine = (c) =>
  c.presaleOpen
    ? "Der Vorverkauf läuft: Tickets gibt es im Ticketshop auf der Website."
    : `Der Vorverkauf startet am ${c.presaleText} im Ticketshop auf der Website.`;

// "14,95 € statt 29,90 €" during the price campaign, otherwise "29,90 €"
const priceText = (cat, t) => {
  const p = priceAt(cat, t);
  return p < cat.price ? `${formatPrice(p)} statt ${formatPrice(cat.price)}` : formatPrice(p);
};
const prices = (c) => TOUR.categories.map((cat) => `${cat.name}: ${priceText(cat, c.now)}`).join(" · ");
const saleNote = (c) => (saleAt(c.now) ? [{ p: `${saleHeadline()}!` }] : []);

// ---- Silvester-Special (TOUR.special): ab 10 Tage vor dem Start eine Nachricht wert, danach bis zur letzten Minute
const specialNews = (c) => {
  const phase = specialPhase(c.now);
  return phase === "active" || (phase === "before" && Date.parse(TOUR.special.start) - c.now <= 10 * 864e5);
};
const specialPrices = () => TOUR.categories.map((cat) => `${cat.name}: ${formatPrice(specialPrice(cat))} statt ${formatPrice(cat.price)}`);
// "Nur noch heute bis 23:59 Uhr" am letzten Tag, vorher der ganze Zeitraum
const lastDay = (c) => {
  const [end, today] = [TOUR.special.until, c.now].map(berlinParts);
  return `${end.day}.${end.month}.${end.year}` === `${today.day}.${today.month}.${today.year}` ? end : null;
};
const specialTime = (c) => (lastDay(c) ? `Nur noch heute bis ${hourText(lastDay(c))} mit dem Code ${TOUR.special.code}` : `Mit dem Code ${TOUR.special.code} vom ${specialPeriodText()}`);
// Die Fanbox, solange sie angekündigt ist (TOUR.fanbox): ein Satz in der Willkommens-Mail und im Silvester-Special
const fanboxNote = () => (TOUR.fanbox ? [{ p: `Und vielleicht gibt es bald die ${TOUR.fanbox}, limitiert auf der Tour. Sobald es Neues gibt, liest du es hier im Newsletter.` }] : []);
const isChristmas = (c) => Boolean(TOUR.christmas) && c.now >= Date.parse(TOUR.christmas.start) && c.now <= Date.parse(TOUR.christmas.until);

export const ISSUES = [
  {
    id: "willkommen",
    welcome: true, // geht sofort nach der Bestätigung raus
    render: (c) => ({
      subject: "Willkommen im ZAEVEN Tour-Newsletter",
      preheader: `Ab jetzt ${SCHEDULE.label} eine neue Info zur Tour.`,
      blocks: [
        { h: "Schön, dass du dabei bist!" },
        { p: `Ab jetzt bekommst du ${SCHEDULE.label} eine E-Mail mit einer neuen Info zur ${TOUR_TITLE}, der ersten Tournee. Den Anfang macht der Überblick: ${total} Städte.` },
        { list: TOUR.shows.map((s) => `${formatDate(s.date).short} · ${[s.city, ...showNotes(s)].join(" · ")}`) },
        { p: presaleLine(c) },
        { p: `Preise: ${prices(c)}` },
        ...saleNote(c),
        ...fanboxNote(),
        { button: { label: "Zur Tour-Website", href: "/#tour" } },
      ],
    }),
  },
  {
    id: "silvester-special-2026",
    first: true,
    when: specialNews,
    render: (c) => {
      const s = TOUR.special;
      const offer = `${s.percent} % auf alle Tickets`;
      return {
        subject: lastDay(c) ? `Nur noch heute: ${offer}` : `${offer}: das ${s.name}`,
        preheader: `${specialTime(c)}.`,
        blocks: [
          { h: offer },
          { p: `${isChristmas(c) ? "Frohe Weihnachten! " : ""}Zum Jahreswechsel bekommst du mit unserem Code ${s.percent} % Rabatt auf den Normalpreis, in allen ${total} Städten.` },
          { cards: [{ title: `Code: ${s.code}`, lines: [lastDay(c) ? `Nur noch heute bis ${hourText(lastDay(c))}` : `Gültig vom ${specialPeriodText()}`] }] },
          { list: specialPrices() },
          { button: { label: `Zum ${s.name}`, href: "/#silvester" } },
          { p: "So geht es: Leg deine Tickets in den Warenkorb, gib den Code unter „Gutscheincode“ ein und tippe auf „Einlösen“. Ob groß oder klein geschrieben, ist egal." },
          ...(specialPhase(c.now) === "before" && saleAt(c.now) ? [{ p: `Du willst nicht so lange warten? Ohne Code gilt schon jetzt: ${saleHeadline()}.` }] : []),
          { p: specialTerms() },
          ...fanboxNote(),
        ],
      };
    },
  },
  {
    id: "die-erste-tournee",
    render: (c) => ({
      subject: "Die erste Tournee",
      preheader: "Aus Jason Remix wurde ZAEVEN.",
      blocks: [
        { h: "Aus Jason Remix wurde ZAEVEN" },
        { p: `2027 geht es zum ersten Mal auf Tour: ${total} Städte – von ${TOUR.shows[0].city} im August bis ${TOUR.shows[total - 1].city} im Oktober.` },
        { p: `Präsentiert wird die Tour von ${TOUR.label}.` },
        { p: presaleLine(c) },
        { button: { label: "Alle Tourdaten", href: "/#tour" } },
      ],
    }),
  },
  {
    id: "so-kommst-du-an-tickets",
    render: (c) => ({
      subject: "So kommst du an deine Tickets",
      preheader: "In drei Schritten zum Ticket.",
      blocks: [
        { h: "In drei Schritten zum Ticket" },
        { list: ["Stadt wählen", "Ticketart wählen: " + TOUR.categories.map((x) => x.name).join(" oder "), `Anzahl wählen – bis zu ${TOUR.maxPerOrder} Tickets pro Bestellung`] },
        { p: "Bezahlt wird sicher über Stripe. Welche Zahlungsarten es gibt, siehst du in der Kasse." },
        { p: "Direkt nach dem Kauf siehst du deine Tickets mit QR-Code auf der Website, und sie kommen zusätzlich per E-Mail." },
        { p: presaleLine(c) },
        { button: { label: "Zum Ticketshop", href: "/#tickets" } },
      ],
    }),
  },
  {
    id: "stehplatz-oder-vip",
    render: (c) => ({
      subject: "Stehplatz oder VIP?",
      preheader: saleAt(c.now) ? saleHeadline() : TOUR.categories.map((x) => `${x.name} ${formatPrice(x.price)}`).join(" · "),
      blocks: [
        { h: "Zwei Ticketarten für jede Stadt" },
        { cards: TOUR.categories.map((cat) => ({ title: `${cat.name} · ${priceText(cat, c.now)}`, lines: perkList(cat), sponsored: cat.sponsored })) },
        ...saleNote(c),
        { p: `Die Preise gelten für alle ${total} Konzerte.` },
        { button: { label: "Zum Ticketshop", href: "/#tickets" } },
      ],
    }),
  },
  // Ein Tour-Stopp pro Stadt, in Tour-Reihenfolge. Nach dem Konzert geht er nicht mehr raus.
  ...TOUR.shows.map((show, i) => ({
    id: `stopp-${show.id}`,
    showId: show.id,
    when: (c) => c.daysUntil(show) >= 0,
    render: (c) => {
      const d = formatDate(show.date);
      const days = c.daysUntil(show);
      return {
        subject: `Tour-Stopp ${nn(i)}/${total}: ${show.city}`,
        preheader: `${longDay(show.date)}, ${d.short} – ZAEVEN live in ${show.city}`,
        blocks: [
          { h: show.city },
          { p: `Am ${longDay(show.date)}, ${d.short} kommt ZAEVEN nach ${show.city}. Das ist Stopp ${i + 1} von ${total}.` },
          { list: showFacts(show) },
          { p: days > 1 ? `Noch ${days} Tage bis zum Konzert.` : days === 1 ? "Morgen ist es so weit!" : "Heute ist es so weit!" },
          { p: `Tickets: ${c.status(show)}` },
          { button: { label: `Tickets für ${show.city}`, href: `/?show=${show.id}#tickets` } },
        ],
      };
    },
  })),
  {
    id: "am-konzerttag",
    render: () => ({
      subject: "Am Konzerttag: So kommst du rein",
      preheader: "Dein Ticket ist ein QR-Code.",
      blocks: [
        { h: "So kommst du rein" },
        {
          list: [
            "Dein Ticket ist ein QR-Code. Du findest ihn in deiner Ticket-Mail und auf der Bestätigungsseite nach dem Kauf.",
            "Zeig den Code am Einlass auf dem Handy oder ausgedruckt.",
            "Jeder Code gilt genau einmal. Poste ihn nicht öffentlich: Wer ihn zuerst zeigt, kommt rein.",
            "Es gilt die Hausordnung der jeweiligen Location.",
          ],
        },
        { button: { label: "Fragen & Antworten", href: "/#faq" } },
      ],
    }),
  },
];

// Eine Ausgabe für den Versand. Solange das Silvester-Special ansteht oder läuft, steht es vor dem Knopf am Ende kurz
// mit drin, auch in der Willkommens-Mail: Wer sich kurz vor Weihnachten anmeldet, bekommt die eigene Ausgabe erst später.
export function renderIssue(issue, c) {
  const r = issue.render(c);
  if (issue.first || !specialNews(c)) return r;
  const s = TOUR.special;
  const note = [
    { cards: [{ title: `${s.name}: ${s.percent} %`, lines: [specialTime(c), ...specialPrices()] }] },
    { button: { label: `Zum ${s.name}`, href: "/#silvester" } },
  ];
  return { ...r, blocks: [...r.blocks.slice(0, -1), ...note, r.blocks.at(-1)] };
}

// Wenn alle Ausgaben verschickt sind: jede Woche die nächsten (bis zu 3) Termine mit aktuellem Ticket-Stand.
// Gibt null zurück, wenn kein Konzert mehr bevorsteht – dann geht keine Mail raus.
export function fallbackIssue(c, slot) {
  const next = TOUR.shows.filter((s) => c.daysUntil(s) >= 0).slice(0, 3);
  if (!next.length) return null;
  return {
    id: `update-${slot}`,
    render: () => ({
      subject: next.length === 1 ? `Tour-Update: ${next[0].city}` : `Tour-Update: ${next.map((s) => s.city).join(", ")}`,
      preheader: "Die nächsten Termine und der Stand bei den Tickets.",
      blocks: [
        { h: next.length === 1 ? "Der nächste Termin" : "Die nächsten Termine" },
        { cards: next.map((s) => showCard(c, s)) },
        { button: { label: "Zum Ticketshop", href: "/#tickets" } },
      ],
    }),
  };
}
