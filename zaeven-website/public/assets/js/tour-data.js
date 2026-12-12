// ZAEVEN TOUR 2027 – zentrale Daten für die Website UND die Kasse.
// Website und Kasse lesen beide diese Datei. Wenn du hier etwas änderst, gilt es überall.
//
//  presaleStart  Start des Vorverkaufs (deutsche Zeit). Vorher läuft der Countdown, die Kasse ist zu.
//  categories    Ticketarten. price ist in Cent: 2990 = 29,90 €.
//  shows         Die 12 Termine. venue / doors / start erscheinen auf der Seite, sobald sie ausgefüllt sind.
//  capacity      Wie viele Tickets pro Ticketart in dieser Stadt verkauft werden dürfen.
//                null = noch nicht festgelegt -> in dieser Stadt wird NICHT verkauft ("Bald verfügbar").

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

  // Heiligabend-Gewinnspiel: Seite /gewinnspiel.html, Teilnahmebedingungen /gewinnspiel-bedingungen.html.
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

  categories: [
    { id: "stehplatz", name: "Stehplatz", price: 2990, note: "" },
    { id: "vip", name: "VIP", price: 4500, note: "Details zum VIP-Ticket folgen." },
  ],

  shows: [
    { id: "berlin", code: "BER", date: "2027-08-06", city: "Berlin", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "muenchen", code: "MUC", date: "2027-08-13", city: "München", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "leipzig", code: "LEJ", date: "2027-08-20", city: "Leipzig", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "hamburg", code: "HAM", date: "2027-08-27", city: "Hamburg", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "kiel", code: "KEL", date: "2027-09-03", city: "Kiel", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "gelsenkirchen", code: "GEL", date: "2027-09-10", city: "Gelsenkirchen", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "magdeburg", code: "MAG", date: "2027-09-17", city: "Magdeburg", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "koeln", code: "CGN", date: "2027-09-24", city: "Köln", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "saarbruecken", code: "SCN", date: "2027-10-01", city: "Saarbrücken", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "frankfurt", code: "FRA", date: "2027-10-08", city: "Frankfurt am Main", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "cottbus", code: "CBU", date: "2027-10-15", city: "Cottbus", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
    { id: "potsdam", code: "POT", date: "2027-10-22", city: "Potsdam", venue: "", doors: "", start: "", capacity: { stehplatz: 1000, vip: 1000 } },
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
export const categoryById = (id) => TOUR.categories.find((c) => c.id === id);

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

// Where the Christmas Eve giveaway stands at time t (ms): "before" | "open" | "closed" (sign-up over,
// draw not yet) | "drawn" (from the draw time on).
export function giveawayPhase(t, g = TOUR.giveaway) {
  if (t < Date.parse(g.start)) return "before";
  if (t <= Date.parse(g.end)) return "open";
  if (t < Date.parse(g.draw)) return "closed";
  return "drawn";
}
