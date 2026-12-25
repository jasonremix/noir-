// Reads a question for the support bot: small letters, no umlauts, no signs, typos corrected if asked to. It finds cities,
// dates and amounts in it. What the bot answers stands in support-answers.js.
import { TOUR } from "./tour-data.js";

// "Wo ist mein VIP-Ticket?" → "wo ist mein vip ticket"
export function plain(text) {
  return String(text ?? "").normalize("NFC").toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/['’`´]/g, "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/%/g, " % ").replace(/[^a-z0-9%]+/g, " ").trim()
    .replace(/\be mails?\b/g, "email").replace(/\be ticket/g, "eticket");
}

// ------------------------------------------------------------------ cities
// Where the concerts are, to name the nearest one to somebody whose city is not on the tour.
export const PLACES = {
  berlin: [52.52, 13.4], muenchen: [48.14, 11.58], leipzig: [51.34, 12.37], hamburg: [53.55, 9.99], kiel: [54.32, 10.14], gelsenkirchen: [51.52, 7.1],
  magdeburg: [52.13, 11.63], koeln: [50.94, 6.96], saarbruecken: [49.23, 6.99], frankfurt: [50.11, 8.68], cottbus: [51.76, 14.33], potsdam: [52.4, 13.06],
  brandenburg: [52.41, 12.55],
};
const REGIONS = {
  nrw: ["gelsenkirchen", "koeln"], westfalen: ["gelsenkirchen", "koeln"], ruhrgebiet: ["gelsenkirchen"], ruhrpott: ["gelsenkirchen"], bayern: ["muenchen"], hessen: ["frankfurt"],
  sachsen: ["leipzig"], anhalt: ["magdeburg"], saarland: ["saarbruecken"], holstein: ["kiel"], brandenburg: ["potsdam", "cottbus", "brandenburg"],
};
const ELSEWHERE = [
  ["Stuttgart", 48.78, 9.18], ["Düsseldorf", 51.23, 6.78], ["Dortmund", 51.51, 7.47], ["Essen", 51.46, 7.01], ["Bremen", 53.08, 8.8], ["Dresden", 51.05, 13.74],
  ["Hannover", 52.37, 9.73], ["Nürnberg", 49.45, 11.08], ["Duisburg", 51.43, 6.76], ["Bochum", 51.48, 7.22], ["Wuppertal", 51.26, 7.15], ["Bielefeld", 52.02, 8.53],
  ["Bonn", 50.73, 7.1], ["Münster", 51.96, 7.63], ["Mannheim", 49.49, 8.47], ["Karlsruhe", 49.01, 8.4], ["Augsburg", 48.37, 10.9], ["Wiesbaden", 50.08, 8.24],
  ["Mönchengladbach", 51.19, 6.44], ["Braunschweig", 52.27, 10.52], ["Chemnitz", 50.83, 12.92], ["Aachen", 50.78, 6.08], ["Halle", 51.48, 11.97], ["Freiburg", 48, 7.85],
  ["Krefeld", 51.33, 6.56], ["Mainz", 50, 8.27], ["Lübeck", 53.87, 10.69], ["Erfurt", 50.98, 11.03], ["Oberhausen", 51.47, 6.86], ["Rostock", 54.09, 12.14],
  ["Kassel", 51.31, 9.49], ["Hagen", 51.37, 7.46], ["Heidelberg", 49.4, 8.67], ["Ulm", 48.4, 9.99], ["Regensburg", 49.01, 12.1], ["Würzburg", 49.79, 9.93],
  ["Ingolstadt", 48.77, 11.42], ["Osnabrück", 52.28, 8.05], ["Oldenburg", 53.14, 8.21], ["Göttingen", 51.54, 9.92], ["Wolfsburg", 52.42, 10.79], ["Koblenz", 50.36, 7.59],
  ["Jena", 50.93, 11.59], ["Trier", 49.76, 6.64], ["Schwerin", 53.63, 11.42], ["Flensburg", 54.79, 9.44], ["Siegen", 50.87, 8.02], ["Paderborn", 51.72, 8.75],
  ["Kaiserslautern", 49.44, 7.77], ["Zwickau", 50.72, 12.49], ["Görlitz", 51.15, 14.99], ["Wien", 48.21, 16.37], ["Graz", 47.07, 15.44], ["Linz", 48.31, 14.29],
  ["Salzburg", 47.8, 13.04], ["Innsbruck", 47.27, 11.4], ["Zürich", 47.37, 8.54], ["Basel", 47.56, 7.59], ["Bern", 46.95, 7.45], ["Luxemburg", 49.61, 6.13],
  ["Österreich", 47.6, 14.1], ["der Schweiz", 46.8, 8.2, "schweiz"], ["Niedersachsen", 52.8, 9.1], ["Thüringen", 50.9, 11], ["Baden-Württemberg", 48.6, 9, "wuerttemberg"],
  ["Rheinland-Pfalz", 49.9, 7.4, "pfalz"], ["Mecklenburg-Vorpommern", 53.8, 12.5, "mecklenburg"],
].map(([name, lat, lon, key]) => ({ name, at: [lat, lon], key: key ?? plain(name) }));

export function nearest(at, shows) {
  const far = ([lat, lon]) => Math.hypot(lat - at[0], (lon - at[1]) * 0.63); // a degree of longitude is shorter up here
  return shows.filter((s) => PLACES[s.id]).sort((a, b) => far(PLACES[a.id]) - far(PLACES[b.id]))[0];
}

// ------------------------------------------------------------------ lists of words: "ticket*, *code*, apple pay"
// wort* = begins with, *wort = ends with, *wort* = contains
const parsed = new Map();
function parse(list) {
  if (!parsed.has(list)) {
    parsed.set(list, list.split(",").map((term) => term.trim().split(" ").map((w) => ({ w: w.replace(/\*/g, ""), open: w.endsWith("*"), inside: w.startsWith("*") }))));
  }
  return parsed.get(list);
}
const fits = (word, k) => (k.inside && k.open ? word.includes(k.w) : k.inside ? word.endsWith(k.w) : k.open ? word.startsWith(k.w) : word === k.w);

// ------------------------------------------------------------------ typos
const SHORT = { // how people write on the phone
  wan: "wann", wnan: "wann", nich: "nicht", net: "nicht", ned: "nicht", nix: "nichts", hab: "habe", gibts: "gibt es", gibs: "gibt es", gehts: "geht es", ists: "ist es", isses: "ist es",
  kostets: "kostet es", wieviel: "wie viel", wieviele: "wie viele", tix: "tickets", tikets: "tickets", koln: "koeln", ffm: "frankfurt", munich: "muenchen", cologne: "koeln", mails: "email", mail: "email", stk: "stueck",
};
// Words that are right but look like a keyword with a typo.
const COMMON = new Set(("abfahrt aller alles alten anfaenger angeben angesprochen ansprechen anwalt bauern beachten begann begonnen bericht bewerten bewertung bewertungen " +
  "binden bruder dafuer daher darum deine druecken duerfen duerfte einen einer eines eisen filme firmen fragt fragte frauen gefuehrt general generell " +
  "genuegend gerechnet gerecht gerne geschieht gesucht getrennt gewann gewannen great green hafen halbe hallo halten handel handeln hassen heissen helden " +
  "helfer heute hilft hoechste hoelle immer inklusive instrument jetzt kalte kalten kasse kasten keine keinen kiste koennte koennten komme kommen konten " +
  "leider lieber meine meinen muenzen muesste musst musste mutter nicht nichts order posten praktisch rasen reaktion reden regel regeln rolle roten " +
  "sachen scheibe scheinen scheiss schieben schlager schlange schliesslich schneiden schon schreib schreibe schreibt schreien schwarzer schweigen " +
  "schweren setze setzen sieben siegen sieger singen sollte spiel spiele spieler spitze staat start statt stern sterne stirn store story studie taeuschen " +
  "tauchen taucht teile teilen tische treffer tueren ueber uebersicht unter vater verband verbindet verlassen verletzt verletzung verlor verlust versehen " +
  "verstand verstanden versuche versuchen versucht verwenden verwendet vorhanden warum weitere weiteren weiterer weiteres welle wellen werde werden " +
  "wieder wollen wollte wurde").split(" "));
let vocabulary = [];
// The bot tells which words it knows. Only single words are corrected.
export const learn = (lists) => {
  vocabulary = [
    ...lists.flatMap(parse).filter((term) => term.length === 1).map(([k]) => k),
    ...TOUR.shows.map((s) => ({ w: plain(s.city).split(" ")[0] })), ...ELSEWHERE.map((e) => ({ w: e.key })), ...Object.keys(REGIONS).map((w) => ({ w })),
  ].filter((k) => k.w.length > 4);
};

// How many slips lie between two words: a letter wrong, missing, too many or swapped with the next one.
function slips(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

function correct(w) {
  if (w.length < 5 || /\d/.test(w) || COMMON.has(w) || vocabulary.some((k) => fits(w, k))) return w;
  let [best, least] = [w, 3];
  for (const k of vocabulary) {
    if (k.w[0] !== w[0]) continue;
    const size = k.w.length;
    for (const n of new Set(k.open && size > 5 ? [size, size - 1, size + 1, w.length] : [w.length])) {
      if (n > w.length || Math.abs(n - size) > 2) continue;
      const s = slips(w.slice(0, n), k.w);
      if (s < least && s <= (size > 8 ? 2 : 1)) [best, least] = [k.w + w.slice(n), s];
    }
  }
  return best;
}

// ------------------------------------------------------------------ reading
const COUNT = { ein: 1, eine: 1, einen: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10 };
const TOGETHER = { zweit: 2, dritt: 3, viert: 4, fuenft: 5, sechst: 6, siebt: 7, acht: 8, neunt: 9, zehnt: 10 };
const AMOUNT = `(\\d{1,3}|${Object.keys(COUNT).join("|")})`;
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const count = (s) => COUNT[s] ?? Number(s);

// Gives back the question as words and text, and what it is about:
//   cities, elsewhere   concerts named by city, region or date; a place without a concert
//   cat, order, people  "vip"/"stehplatz"; amounts [{ n, cat }]; how many people come
//   month, day, minor   { n, name }; a date without a concert ("14.08."); somebody under 18 is meant
export function read(message, fix = false) {
  let words = plain(message).replace(/\bzu (zweit|dritt|viert|fuenft|sechst|siebt|acht|neunt|zehnt)\b/g, (_, w) => `${TOGETHER[w]} personen`)
    .split(" ").filter(Boolean).flatMap((w) => (SHORT[w] ?? w).split(" "));
  if (fix) words = words.map(correct);
  const text = words.join(" ");
  const hits = (list) => words.filter((_, i) => parse(list).some((term) => term.every((k, j) => words[i + j] !== undefined && fits(words[i + j], k)))).length;
  const q = { words, text, count: hits, has: (list) => hits(list) > 0 };

  const regions = Object.entries(REGIONS).filter(([name]) => words.includes(name) && !(name === "sachsen" && words.includes("anhalt")) && !(name === "brandenburg" && words.includes("havel"))).flatMap(([, ids]) => ids);
  q.cities = TOUR.shows.filter((s) => { const [name] = plain(s.city).split(" "); return regions.includes(s.id) || words.some((w) => w === name || w === `${name}er`); });
  // "Essen" and "Halle" are cities only where a city would stand
  q.elsewhere = ELSEWHERE.find(({ key }) => (["essen", "halle"].includes(key) ? new RegExp(`\\b(nach|in|bei) ${key}$|\\bhalle saale\\b`).test(text) : words.includes(key)));
  // "Ich komme aus Bremen und will nach Berlin": Bremen is not the question
  if (q.cities.length && q.elsewhere && new RegExp(`\\b(aus|von|wohne in) ${q.elsewhere.key}\\b`).test(text)) q.elsewhere = undefined;

  const month = MONTHS.findIndex((m) => words.includes(plain(m)));
  q.month = month < 0 ? null : { n: month + 1, name: MONTHS[month] };
  const date = String(message).match(/\b(\d{1,2})\.\s?(\d{1,2})\b(?!\s?(?:€|euro))/i) ?? (q.month && [0, text.match(/\b(\d{1,2}) (?=[a-z])/)?.[1], q.month.n]);
  if (date?.[1]) {
    const show = TOUR.shows.find((s) => Number(s.date.slice(5, 7)) === Number(date[2]) && Number(s.date.slice(8)) === Number(date[1]));
    if (show && !q.cities.length) q.cities = [show];
    else if (!show && Number(date[2]) < 13) q.day = `${Number(date[1])}.${Number(date[2])}.`;
  }

  q.cat = /\bvip/.test(text) === /\bsteh/.test(text) ? null : /\bvip/.test(text) ? "vip" : "stehplatz";
  q.order = [...text.matchAll(new RegExp(`\\b${AMOUNT} (?:x |mal |stueck )?(vip|steh\\w*|\\w*tickets?|karten?|personen|leuten?)\\b`, "g"))]
    .map((m) => ({ n: count(m[1]), cat: m[2] === "vip" ? "vip" : m[2].startsWith("steh") ? "stehplatz" : q.cat })).filter((o) => o.n > 0);
  if (q.order.length === 1 && q.order[0].n === 1) q.order = [];
  q.people = count(text.match(new RegExp(`\\b${AMOUNT} (?:personen|leuten?|freunden?|freundinnen|mann|jungs|maedels|kindern?|schuelern?)\\b`))?.[1] ?? 0);
  // "ich bin 15", "darf ich mit 14 rein", "meine Tochter ist 12", but not "wir sind 15 Leute"
  const age = Number(text.match(/\b(?:bin|ist|mit|unter|erst|sind)( \w+)? (\d{1,2})\b(?! (?:tickets?|karten?|euro|uhr|prozent|%|personen|leuten?|mal|x|vip|steh\w*|stueck|freunden?|freundinnen|jungs|maedels|kindern?|schuelern?|mann|minuten|stunden|tagen?))/)?.[2] ?? 99);
  q.minor = age > 2 && age < 18 && !date?.[1];
  return q;
}
