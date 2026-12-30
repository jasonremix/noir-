// ZAEVEN TOUR 2027 – zentrale Daten für die Website UND die Kasse.
// Website und Kasse lesen beide diese Datei. Wenn du hier etwas änderst, gilt es überall.
//
//  presaleStart  Start des Vorverkaufs (deutsche Zeit). Vorher steht auf der Seite "Vorverkauf ab …", die Kasse ist zu.
//  categories    Ticketarten. price ist in Cent: 2990 = 29,90 €. Das ist der normale Preis.
//                perks ist das, was zusätzlich zum Konzert im Ticket steckt.
//  christmas     Weihnachts-Look: Schnee, Lichterkette und Geschenke auf der Startseite.
//  sale          Preisaktion: bis "until" kosten alle Tickets "percent" Prozent weniger. null = keine Aktion.
//  special       Silvester-Special: ein Gutscheincode, den die Website selbst ankündigt. null = kein Special.
//  newYear       Silvester: die ganze Website in Gold und der Countdown von 10 bis 0. null = beides aus.
//  birthday      Geburtstagsgewinnspiel: Termine und Gewinne.
//  shows         Die 13 Termine. venue / doors / start erscheinen auf der Seite, sobald sie ausgefüllt sind.
//                moved: true   = hochverlegt. Ohne venue steht da "Hochverlegt in eine größere Location", mit venue nur "Hochverlegt".
//                extra: true   = Zusatzshow.   support: "NAME" = Support Act. Alle drei sind freiwillig.
//  capacity      Wie viele Tickets pro Ticketart in dieser Stadt verkauft werden dürfen.
//                null = noch nicht festgelegt -> in dieser Stadt wird NICHT verkauft ("Bald verfügbar").
//  fanbox        Ankündigung der Fanbox auf der Startseite, im Support-Bot und im Newsletter. "" = keine Ankündigung.
//  merch         Merch-Shop bei Shopify: Menüpunkt "Merch" und Merch-Bereich erscheinen erst mit open: true.

export const TOUR = {
  artist: "ZAEVEN",
  name: "ZAEVEN TOUR 2027",
  subtitle: "Die erste Tournee",
  label: "Summer Records",

  // Veranstalter: steht im Fuß jeder Newsletter-Mail (Impressum, Datenschutz und AGB sind eigene Seiten).
  organizer: {
    name: "Summer Records",
    street: "Clara-Zetkin-Straße 37",
    city: "14770 Brandenburg an der Havel",
  },

  presaleStart: "2026-12-11T16:00:00+01:00",

  currency: "eur",
  maxPerOrder: 10,

  // Zahlungsarten, die die Kasse vorübergehend NICHT anbietet (Stripe-Namen, z. B. "sepa_debit" = Lastschrift).
  // [] = alle Zahlungsarten, die im Stripe-Dashboard eingeschaltet sind.
  pausedPaymentMethods: ["sepa_debit"],

  // Hinweis im Ticketshop für die Besucher. "" = kein Hinweis.
  shopNotice: "Zahlung per Lastschrift ist vorübergehend nicht möglich. Bitte wähle an der Kasse eine andere Zahlungsart, zum Beispiel Kreditkarte oder Klarna.",

  // Heiligabend-Gewinnspiel (vorbei, ausgelost am 24.12.2026): Teilnahmebedingungen /gewinnspiel-bedingungen.html.
  // Die Gewinner stehen im Admin-Bereich /gewinnspiel-admin.html.
  //  start / end   Zeitraum, in dem man sich anmelden kann (deutsche Zeit)
  //  draw          ab hier lost die Website von selbst aus und verschickt die Gewinner-Tickets per E-Mail
  //  replyBy       bis dann sollen sich die Goldenen-Ticket-Gewinner melden (steht in der Gewinner-Mail)
  //  tickets       so viele Gewinner bekommen je 1 Ticket der Art ticketCategory
  //  golden        so viele Goldene Tickets: je goldenQty Tickets der Art goldenCategory (Gewinner + Begleitung)
  // Wer hier etwas ändert, muss die Teilnahmebedingungen (public/gewinnspiel-bedingungen.html) anpassen.
  giveaway: {
    start: "2026-12-12T00:00:00+01:00",
    end: "2026-12-23T23:59:59+01:00",
    draw: "2026-12-24T10:00:00+01:00",
    replyBy: "2027-01-10",
    tickets: 200,
    ticketCategory: "stehplatz",
    golden: 5,
    goldenCategory: "vip",
    goldenQty: 2,
  },

  // Geburtstagsgewinnspiel: ZAEVEN wird am 22.01.2027 21. Seite /gewinnspiel.html (kurz: zaeven.eu/geburtstag),
  // Teilnahmebedingungen /geburtstag-bedingungen.html.
  //  start / end   Zeitraum, in dem man sich anmelden kann (deutsche Zeit)
  //  draw          ab hier lost die Website von selbst aus und schickt allen Gewinnern eine E-Mail
  //  replyBy       bis dann müssen die Gewinner antworten, sonst verfällt ihr Gewinn
  //  forget        ab hier löscht die Website von selbst die Daten der Gewinner (steht so im Datenschutz). Erst wenn auch
  //                die Gutscheine abgelaufen sind, denn beim Einlösen vergleicht ihr die Gewinn-Nummer mit der Liste
  //  prizes        die Gewinne, in dieser Reihenfolge wird gezogen: count = wie viele, name = was, many = Mehrzahl
  //                each = was jeder wert ist, detail = wofür der Gutschein gilt, until = bis wann man ihn einlösen kann
  // Wer hier etwas ändert, muss die Teilnahmebedingungen (public/geburtstag-bedingungen.html) anpassen.
  birthday: {
    age: 21,
    start: "2026-12-29T00:00:00+01:00",
    end: "2027-01-21T23:59:59+01:00",
    draw: "2027-01-22T10:00:00+01:00",
    replyBy: "2027-02-05",
    forget: "2028-01-01T00:00:00+01:00",
    prizes: [
      { id: "geld", count: 3, name: "3.000 €" },
      { id: "iphone", count: 4, name: "iPhone 18" },
      { id: "gutschein", count: 15, name: "Gutschein über 350 €", many: "Gutscheine", each: "über je 350 €", detail: "für Music Production bei Summer Records", until: "2027-12-31" },
    ],
  },

  // Preisaktion: Die Kasse berechnet den Aktionspreis, die Website zeigt den normalen Preis durchgestrichen daneben.
  // Nach "until" gilt automatisch wieder der normale Preis. Gutscheine gelten zusätzlich, auf den Aktionspreis.
  sale: { percent: 50, until: "2027-01-31T23:59:59+01:00" },

  // Silvester-Special: Gutscheincode mit eigenem Bereich auf der Startseite. Die Kasse kennt ihn von hier,
  // in Netlify (VOUCHERS) muss er nicht eingetragen werden.
  //  name          Überschrift auf der Startseite
  //  code          der Code in Großbuchstaben, so wie er auf der Seite steht. Aus den Wörtern werden die aufgeklebten
  //                Buchstaben. Beim Eintippen ist die Schreibweise egal: "new Year 2027" oder "newyear2027" klappt auch.
  //  percent       Rabatt auf den NORMALEN Preis. Er ersetzt die Preisaktion und kommt nicht noch dazu:
  //                70 heißt 8,97 € statt 29,90 € (und nicht 70 % vom halben Preis).
  //  start, until  Zeitraum (deutsche Zeit). Vorher zeigt die Website die Ankündigung mit Countdown, in dieser Zeit
  //                den Knopf zum Einlösen, danach verschwindet alles von selbst. null statt { … } = kein Special.
  special: {
    name: "Silvester-Special",
    code: "NEW YEAR 2027",
    percent: 70,
    start: "2026-12-31T00:00:00+01:00",
    until: "2027-01-01T23:59:59+01:00",
  },

  // Silvester: Von gold bis until ist die ganze Website golden. Ab countdown zählt sie die letzten zehn Minuten des Jahres
  // herunter: jede Minute ein Blatt, von 10 bis 1, dann die letzten zehn Sekunden bis 0. Danach kann man sich den Countdown
  // auf der Startseite und unter zaeven.eu/countdown immer wieder ansehen (null: auch das nicht mehr).
  // gold und until stehen noch einmal in gold.js, das vor allen anderen Dateien läuft. `npm test` vergleicht beides.
  newYear: {
    year: 2027,
    gold: "2026-12-31T00:00:00+01:00",
    countdown: "2026-12-31T23:50:00+01:00",
    midnight: "2027-01-01T00:00:00+01:00",
    until: "2027-01-01T23:59:59+01:00",
  },

  // Hinweis im Ticketshop auf neue Tickets. "" = kein Hinweis.
  ticketNews: "Bald kommen neue Tickets dazu.",

  // Fanbox: Hier steht ihr Name. Solange er da steht, kündigen Startseite, Support-Bot und Newsletter sie als "vielleicht
  // bald" an, limitiert auf der Tour. "" = keine Ankündigung. Steht mehr fest (Inhalt, Preis, Termin), müssen die Texte
  // dazu neu geschrieben werden: public/index.html, support-answers.js und netlify/lib/newsletter-content.mjs.
  fanbox: "ZAEVEN Fanbox 2027",

  // Merch-Shop (Shirts, Hoodies, Handyhüllen …) bei Shopify. Bezahlt wird dort, getrennt von den Tickets.
  //  open  false = Menüpunkt "Merch" und Merch-Bereich bleiben ausgeblendet (solange der Shop noch ein Passwort hat).
  //        true  = beides erscheint, der Button "Zum Merch-Shop" führt zu url.
  //  url   Adresse des Shops, muss mit https:// beginnen. Wenn shop.zaeven.eu verbunden ist, hier eintragen.
  merch: {
    open: false,
    url: "https://kzfwvp-a0.myshopify.com",
  },

  // Weihnachts-Look: in diesem Zeitraum (deutsche Zeit) schneit es auf der Startseite, dazu kommen
  // Lichterkette und Geschenke. Danach verschwindet alles von selbst. null statt { … } = kein Weihnachts-Look.
  christmas: { start: "2026-12-01T00:00:00+01:00", until: "2026-12-26T23:59:59+01:00" },

  // Ticketarten
  //  perks      was zusätzlich zum Konzert drin ist. Steht im Ticketshop, in der Kasse, auf dem Ticket, in der Ticket-Mail
  //             und im Newsletter. Der VIP-Bereich und die Frage dazu stehen in public/index.html.
  //  sponsored  true = darunter steht "spendiert von Summer Records", auf der Website mit dem kleinen Logo
  categories: [
    { id: "stehplatz", name: "Stehplatz", price: 2990, perks: [] },
    {
      id: "vip", name: "VIP", price: 4500, sponsored: true,
      perks: ["Meet & Greet mit ZAEVEN", "kostenloses Essen", "kostenlose Anfahrt oder Abholung mit Chauffeur"],
    },
  ],

  shows: [
    { id: "berlin", code: "BER", date: "2027-08-06", city: "Berlin", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "muenchen", code: "MUC", date: "2027-08-13", city: "München", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "leipzig", code: "LEJ", date: "2027-08-20", city: "Leipzig", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "hamburg", code: "HAM", date: "2027-08-27", city: "Hamburg", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "kiel", code: "KEL", date: "2027-09-03", city: "Kiel", moved: true, venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "gelsenkirchen", code: "GEL", date: "2027-09-10", city: "Gelsenkirchen", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "magdeburg", code: "MAG", date: "2027-09-17", city: "Magdeburg", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "koeln", code: "CGN", date: "2027-09-24", city: "Köln", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "saarbruecken", code: "SCN", date: "2027-10-01", city: "Saarbrücken", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "frankfurt", code: "FRA", date: "2027-10-08", city: "Frankfurt am Main", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "cottbus", code: "CBU", date: "2027-10-15", city: "Cottbus", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "potsdam", code: "POT", date: "2027-10-22", city: "Potsdam", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "brandenburg", code: "BRB", date: "2027-10-23", city: "Brandenburg an der Havel", extra: true, support: "WELLLO", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
  ],

  // Links in der Fußzeile. Leere Einträge werden nicht angezeigt.
  social: {
    instagram: "",
    tiktok: "",
    youtube: "",
    spotify: "",
  },
};

// ---- Hilfsfunktionen (nicht ändern) ------------------------------------------------------

export const showById = (id) => TOUR.shows.find((s) => s.id === id);
// What is special about a concert: ["Zusatzshow", "Support: WELLLO"], ["Hochverlegt in eine größere Location"] or []
export const showNotes = (s) => [
  s.extra && "Zusatzshow",
  s.moved && (s.venue ? "Hochverlegt" : "Hochverlegt in eine größere Location"),
  s.support && `Support: ${s.support}`,
].filter(Boolean);
export const categoryById = (id) => TOUR.categories.find((c) => c.id === id);

// The price campaign running at time t (ms), or null.
export function saleAt(t, sale = TOUR.sale) {
  if (!sale || !(sale.percent > 0)) return null;
  if (sale.start && t < Date.parse(sale.start)) return null;
  return t <= Date.parse(sale.until) ? sale : null;
}

// cents minus percent, rounded to whole cents: discounted(2990, 50) = 1495
export const discounted = (cents, percent) => cents - Math.round((cents * percent) / 100);

// What one ticket of this category costs at time t (ms), in cents.
export function priceAt(cat, t) {
  const sale = saleAt(t);
  return sale ? discounted(cat.price, sale.percent) : cat.price;
}

// "31.01.2027": the last day of the campaign, German time
export function saleUntilText(sale = TOUR.sale) {
  return new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" }).format(new Date(sale.until));
}

// "Alle Preise bis 31.01.2027 halbiert"
export function saleHeadline(sale = TOUR.sale) {
  return `Alle Preise bis ${saleUntilText(sale)} ${sale.percent === 50 ? "halbiert" : `${sale.percent} % günstiger`}`;
}

// German time of a moment: { weekday: "Donnerstag", day: "31", month: "12", year: "2026", hour: "00", minute: "00" }
const berlinFormat = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Berlin" });
export const berlinParts = (time) => Object.fromEntries(berlinFormat.formatToParts(new Date(time)).map((x) => [x.type, x.value]));

// "0 Uhr", "16 Uhr", "23:59 Uhr"
export const hourText = (p) => `${p.minute === "00" ? Number(p.hour) : `${p.hour}:${p.minute}`} Uhr`;

// Where the special stands at time t (ms): "before" (announced) | "active" | "over", or null without a special.
export function specialPhase(t, s = TOUR.special) {
  if (!s || !s.code || !(s.percent > 0)) return null;
  if (t < Date.parse(s.start)) return "before";
  return t <= Date.parse(s.until) ? "active" : "over";
}

// "31.12.2026, 0 Uhr bis 01.01.2027, 23:59 Uhr"
export function specialPeriodText(s = TOUR.special) {
  return [s.start, s.until].map(berlinParts).map((p) => `${p.day}.${p.month}.${p.year}, ${hourText(p)}`).join(" bis ");
}

// New Year's Eve (TOUR.newYear). Is the whole website gold at time t (ms)?
export const isGoldTime = (t, ny = TOUR.newYear) => Boolean(ny) && t >= Date.parse(ny.gold) && t < Date.parse(ny.until) + 1000;

// And the countdown: "before", "count" (the last ten minutes of the year), "over" (it can be watched again) or "off".
export function yearPhase(t, ny = TOUR.newYear) {
  if (!ny) return "off";
  if (t < Date.parse(ny.countdown)) return "before";
  return t < Date.parse(ny.midnight) ? "count" : "over";
}

// The small print of the special, the same everywhere it is announced.
export function specialTerms(s = TOUR.special) {
  const normal = TOUR.categories.map((c) => `${c.name} ${formatPrice(c.price)}`).join(", ");
  return `Gilt vom ${specialPeriodText(s)} für ${TOUR.categories.map((c) => c.name).join(" und ")} in allen Städten, solange es Tickets gibt. `
    + `Die ${s.percent} % gehen vom Normalpreis ab (${normal})${saleAt(Date.parse(s.start)) ? " und gelten statt der Halbpreis-Aktion, nicht zusätzlich" : ""}. `
    + `Pro Bestellung ein Code und höchstens ${TOUR.maxPerOrder} Tickets. Nicht für Music Production.`;
}

// The merch shop link while the shop is open, else null. Only https links count.
export function merchUrl(merch = TOUR.merch) {
  if (!merch || merch.open !== true) return null;
  try {
    const url = new URL(merch.url);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

export function formatPrice(cents) {
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: TOUR.currency.toUpperCase() }).format(cents / 100);
}

const WEEKDAYS = ["SO", "MO", "DI", "MI", "DO", "FR", "SA"];
const MONTHS = ["JAN", "FEB", "MÄR", "APR", "MAI", "JUN", "JUL", "AUG", "SEP", "OKT", "NOV", "DEZ"];

// "2027-08-06" -> { day: "06", month: "AUG", year: "2027", weekday: "FR", short: "06.08.2027" }
export function formatDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const dd = String(d).padStart(2, "0");
  const mm = String(m).padStart(2, "0");
  return { day: dd, month: MONTHS[m - 1], year: String(y), weekday: WEEKDAYS[wd], short: `${dd}.${mm}.${y}` };
}

// Where a giveaway (TOUR.birthday, TOUR.giveaway) stands at time t (ms): "before" | "open" | "closed" (sign-up over,
// draw not yet) | "drawn" (from the draw time on).
export function giveawayPhase(t, g) {
  if (t < Date.parse(g.start)) return "before";
  if (t <= Date.parse(g.end)) return "open";
  if (t < Date.parse(g.draw)) return "closed";
  return "drawn";
}

// "3 × 3.000 €, 15 Gutscheine und 4 × iPhone 18": what ends with a number comes last, "iPhone 18 und 15 …" would be misread.
// No line break within a prize.
export function prizesText({ prizes } = TOUR.birthday) {
  const list = [...prizes].sort((a, b) => /\d$/.test(a.name) - /\d$/.test(b.name)).map((p) => (p.many ? `${p.count} ${p.many}` : `${p.count} × ${p.name}`).replaceAll(" ", "\u00a0"));
  return `${list.slice(0, -1).join(", ")} und ${list.at(-1)}`;
}
