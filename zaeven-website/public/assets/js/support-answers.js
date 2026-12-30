// What the support bot answers. It is not an AI: it looks for known words in a question (support-words.js) and answers with
// the texts below. That happens in the visitor's browser, nothing is sent anywhere.
//
// Prices, dates and deadlines come from tour-data.js and packages.js, so they are always right. Never write them into a text.
//
// Change an answer: edit its text in TOPICS. A new one: a new entry with the words that lead to it.
//   strong, some   words and phrases, separated by commas (5 and 3 points each, two of each count). Small letters, ae oe ue ss.
//                  wort* = begins with, *wort = ends with, *wort* = contains
//   when           extra points for a combination of words
//   solo           if this fits, it is the only answer, even if the question touches something else as well
// The topic with the most points answers. `npm test` checks many questions, that every suggestion has an answer and that all links exist.
import {
  TOUR, categoryById, showNotes, saleAt, saleUntilText, priceAt, formatPrice, formatDate, giveawayPhase, prizesText, specialPhase, specialPeriodText,
  berlinParts, hourText, merchUrl, isGoldTime, yearPhase,
} from "./tour-data.js";
import { specialPrice } from "./pricing.js";
import { perksText } from "./perks.js";
import { PACKAGES, euro } from "./packages.js";
import { read, learn, nearest, plain } from "./support-words.js";

// ------------------------------------------------------------------ small helpers for the texts
const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} und ${list.at(-1)}` : list[0] ?? "");
const NUMBERS = ["null", "eine", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf", "dreizehn"];
const word = (n) => NUMBERS[n] ?? String(n);
const weekday = new Intl.DateTimeFormat("de-DE", { weekday: "long", timeZone: "UTC" });
const day = (show) => `${weekday.format(new Date(`${show.date}T12:00:00Z`))}, ${formatDate(show.date).short}`;
const notesOf = (show) => (showNotes(show).length ? ` ${showNotes(show).join(". ")}.` : "");
const isOver = (show, t) => t > Date.parse(`${show.date}T23:59:59+02:00`);
const upcoming = (t) => TOUR.shows.filter((s) => !isOver(s, t));
const dayText = (time) => { const p = berlinParts(time); return `${p.day}.${p.month}.${p.year}`; };
const dayAndTime = (time) => `${dayText(time)}, ${hourText(berlinParts(time))}`;
const kinds = () => and(TOUR.categories.map((k) => k.name));
const says = (q, pattern) => pattern.test(q.text);

const SHOP = ["Zum Ticketshop", "/#tickets"];
const shopFor = (show) => [`Tickets für ${show.city}`, `/?show=${show.id}#tickets`];
const TERMS = ["Ticket-AGB lesen", "/agb.html"];
const NEWS = ["Zum Tour-Newsletter", "/#newsletter"];
const TEAM = "Ans Team schreiben";
const NOT_YET = "Sobald alles klar ist, steht es hier bei den Tourdaten. Im Tour-Newsletter bekommst du es per E-Mail.";
// Offers the form for a message to the team. `open` shows it at once, without the button.
const form = (topic, hint = "", open = false) => ({ topic, hint, open });

// ------------------------------------------------------------------ longer answers
const FAKE_PRIZE = "nichts bezahlen, keinen Link öffnen und keine Daten schicken";
const WHICH_MAIL = form("Gewinnspiel", "Mit welcher E-Mail-Adresse hast du mitgemacht?");

const GIVEAWAY_PAGE = /gewinnspiel|geburtstag/;
function birthdayGiveaway(q, c) {
  const g = TOUR.birthday;
  const phase = giveawayPhase(c.now, g);
  const [money, phones, vouchers] = g.prizes;
  const links = [["Zum Gewinnspiel", "/gewinnspiel.html"], ["Teilnahmebedingungen", "/geburtstag-bedingungen.html"]];
  const draw = `Ausgelost wird am ${dayAndTime(g.draw)}. Wer gewinnt, bekommt an dem Tag eine E-Mail.`;
  // "Ich habe gewonnen": before the draw that is a fake, or somebody means Christmas Eve. After it, "Habe ich gewonnen?" is only a question.
  const won = says(q, /\b(habe?n?|hat|haette?) (\w+ ){0,3}gewonnen\b|\bgewonnen (habe|haben|hat|zu haben)\b|\bgewinner(in)? (bin|sein|zu sein)\b|\b(bin|sei|waere) (\w+ )?gewinner/) && !says(q, /\bwer\b/);
  if (won && !(phase === "drawn" && says(q, /\bob\b|\b(habe?|haben|hat) (ich|wir|er|sie|mein\w*)\b/))) {
    return phase === "drawn" ? { text: [`Glückwunsch! In der Gewinner-Mail steht, was wir von dir brauchen. Antworte bis zum ${dayText(g.replyBy)} darauf, sonst verfällt dein Gewinn.`, `Kam die Nachricht nicht per E-Mail, sondern per Direktnachricht? Dann ist sie Fake: ${FAKE_PRIZE}.`], links, form: WHICH_MAIL }
      : { text: [`Beim Geburtstagsgewinnspiel wird erst am ${dayAndTime(g.draw)} ausgelost. Vorher hat niemand gewonnen. Schreibt dir jemand etwas anderes, ist das Fake: ${FAKE_PRIZE}.`, `Meinst du das Heiligabend-Gewinnspiel? Dann stecken deine Tickets in der E-Mail vom ${dayText(TOUR.giveaway.draw)}.`], links, form: WHICH_MAIL };
  }
  if (q.has("iphone*")) return { text: [`Zu gewinnen gibt es ${phones.count} × ${phones.name}, neu und ohne Vertrag. Die Gewinner bekommen es, sobald es in Deutschland verkauft wird. Den Versand bezahlen wir.`, ...(phase === "drawn" ? [] : [draw])], links };
  if (says(q, /\b3 ?000\b|\bgeld\b/)) return { text: [`Zu gewinnen gibt es ${money.count} × ${money.name}. Gewinnst du, überweisen wir das Geld auf dein Konto.`, ...(phase === "drawn" ? [] : [draw])], links };
  if (q.has("*gutschein*")) return {
    text: [
      `${vouchers.count} ${vouchers.many} ${vouchers.each} gibt es zu gewinnen, ${vouchers.detail}. Kostet dein Paket mehr, zahlst du nur den Unterschied. Auszahlen geht nicht, verschenken schon.`,
      `So löst du ihn ein: Schreib uns bis zum ${vouchers.until.split("-").reverse().join(".")} per E-Mail, welches Paket du möchtest. Für Tickets und in der Kasse gilt er nicht.`,
      phase === "drawn" ? `Du hast einen gewonnen? Antworte bis zum ${dayText(g.replyBy)} auf die Gewinner-Mail. Danach kommt der Gutschein innerhalb von 4 Wochen per E-Mail.` : draw,
    ],
    links: [...links, ["Pakete ansehen", "/music-production.html#pakete"]], chips: ["Wo gebe ich einen Rabattcode ein?"],
  };
  if (phase === "drawn") return { text: [`Die Gewinner sind ausgelost und bekommen am ${dayText(g.draw)} eine E-Mail. Schau auch im Spam-Ordner nach. Wer nicht gewonnen hat, bekommt keine Nachricht. Per Direktnachricht melden wir uns nie.`], links, chips: ["Was kosten die Tickets?"] };
  if (phase === "closed") return { text: [`Die Anmeldung ist zu. ${draw}`], links };
  if (says(q, MISSING)) return { text: ["Schau bitte im Spam-Ordner nach. Nichts da? Dann melde dich in ein paar Minuten noch einmal mit derselben Adresse an, vielleicht war ein Tippfehler drin.", "Dabei bist du erst, wenn du in der Mail auf „Teilnahme bestätigen“ geklickt hast."], links, form: form("Gewinnspiel", "Mit welcher E-Mail-Adresse hast du dich angemeldet?") };
  const what = `ZAEVEN wird am ${dayText(g.draw)} ${g.age} Jahre alt und verlost ${prizesText(g)}.`;
  if (phase === "before") return { text: [`${what} Das Gewinnspiel startet am ${dayAndTime(g.start)}.`], links };
  return { text: [`${what} Mitmachen geht kostenlos bis ${dayAndTime(g.end)}, ab 16 Jahren und einmal pro Person.`, `Wichtig: Bestätige deine Teilnahme über den Link in der E-Mail. ${draw}`], links };
}

// A voucher can be a prize or a code for the shop. On the giveaway page, after a question about it and wherever it is about
// music it is the prize. Elsewhere "Was für Gutscheine sind das?" means the prizes, "Wo gebe ich den Gutschein ein?" a code. After the
// draw "mein Gutschein" is one that somebody has won. With "Code" or "Rabatt" it is never the prize.
const VALID = /\b(wie lange|bis wann|gueltig\w*|laeuft ab|ablaeuft|ablauf\w*|abgelaufen|verfaellt)\b/;
function meansPrize(q, c, last) {
  if (!q.has("*gutschein, *gutscheine, *gutscheinen") || q.has("*code*, *rabatt*")) return false;
  if (last.prizes || GIVEAWAY_PAGE.test(c.page) || MUSIC.test(c.page) || q.has(`${PRODUCT}, musik`) || says(q, /\bwann (bekomm|krieg|komm)\w*/)) return true;
  return giveawayPhase(c.now, TOUR.birthday) === "drawn" ? says(q, /\b(der|den|dem|mein\w*) gutschein\b/)
    : !q.has(`einloes*, eingeb*, gebe, geb, gib, kasse*, warenkorb*, benutz*, gelten, gilt, gueltig*, aktiv*, ${TICKETS}`) && says(q, /\b(was (fuer|sind)|sind das|welche\w*|wofuer)\b.*gutschein|gutschein\w* .*\bwert\b/);
}

// It is over, but its winners still have questions.
const christmasGiveaway = () => ({
  text: [
    `Das Heiligabend-Gewinnspiel ist vorbei. Wer gewonnen hat, findet die Tickets in der E-Mail vom ${dayText(TOUR.giveaway.draw)} und kommt damit rein wie mit gekauften Tickets. Hast du ein Goldenes Ticket, antworte bitte auf die Mail, damit wir die Abholung und das Meet & Greet planen können.`,
    `Kam die Nachricht nicht per E-Mail, sondern per Direktnachricht? Dann ist sie Fake: ${FAKE_PRIZE}.`,
  ],
  links: [["Zum Geburtstagsgewinnspiel", "/gewinnspiel.html"], ["Teilnahmebedingungen", "/gewinnspiel-bedingungen.html"]], form: WHICH_MAIL,
});

// What is still for sale in a city, from /api/availability. Without that answer the bot does not guess.
function seats(show, c) {
  if (isOver(show, c.now)) return "Das Konzert ist schon vorbei.";
  const live = c.availability?.[show.id];
  if (!live) return "Was noch frei ist, siehst du im Ticketshop.";
  const names = (...states) => TOUR.categories.filter((k) => states.includes(live[k.id]?.status)).map((k) => k.name);
  const [free, gone, soon] = [names("available", "low"), names("soldout"), names("soon")];
  if (gone.length === TOUR.categories.length) return "Das Konzert ist ausverkauft.";
  const verb = (list) => (list.length > 1 ? "sind" : "ist");
  return [
    free.length && `${and(free)} ${verb(free)} noch zu haben.`,
    ...TOUR.categories.filter((k) => live[k.id]?.status === "low").map((k) => `Von ${k.name} gibt es nur noch ${live[k.id].remaining}.`),
    gone.length && `${and(gone)} ${verb(gone)} ausverkauft.`,
    soon.length && `${and(soon)} ${verb(soon)} bald verfügbar.`,
  ].filter(Boolean).join(" ");
}

const saleText = (sale) => `Bis ${saleUntilText(sale)} ${sale.percent === 50 ? "sind alle Tickets halbiert" : `kosten alle Tickets ${sale.percent} % weniger`}.`;
const specialOffer = () => `Mit dem Code ${TOUR.special.code} kostet ${and(TOUR.categories.map((k) => `${k.name} ${formatPrice(specialPrice(k))}`))}.`;
const specialRuns = (c) => ["before", "active"].includes(specialPhase(c.now));

// New Year's Eve: "Warum ist die Seite gold?", "Kann ich die Animation nochmal sehen?"
const GOLDEN = (q) => !q.has(TICKETS) && says(q, /\b(seite|website|webseite|homepage|alles|farben?|design|look|hintergrund)\b.*\b(gold|goldene?|goldig|gelb)\b|\b(gold|goldene?|gelb)\b.*\b(seite|website|webseite|homepage|farben?|design|look|hintergrund)\b/);
const AGAIN = (q) => says(q, /\banimation\w*\b.*\b(noch ?mal\w*|noch ?einmal|wieder|anschau\w*|anseh\w*|anguck\w*|sehen|gucken)\b|\b(silvester|neujahr|mitternacht)\w*\b.*\banimation/);

function prices(q, c) {
  const sale = saleAt(c.now);
  const cats = q.cat ? [categoryById(q.cat)] : TOUR.categories;
  const text = [`${sale ? `${saleText(sale)} ` : ""}Die Preise gelten in allen ${word(TOUR.shows.length)} Städten und sind Endpreise pro Ticket.`];
  let list = cats.map((k) => [k.name, sale ? `${formatPrice(priceAt(k, c.now))} statt ${formatPrice(k.price)}` : formatPrice(k.price)]);
  if (q.order.length) {
    // "Was kosten 2 Stehplatz und 1 VIP?"
    const lines = q.order.flatMap(({ n, cat }) => (cat ? [categoryById(cat)] : cats).map((k) => ({ n, k, sum: n * priceAt(k, c.now) })));
    list = lines.map((l) => [`${l.n} × ${l.k.name}`, formatPrice(l.sum)]);
    if (lines.length > 1 && q.order.every((o) => o.cat)) list.push(["Zusammen", formatPrice(lines.reduce((sum, l) => sum + l.sum, 0))]);
    if (q.order.reduce((n, o) => n + o.n, 0) > TOUR.maxPerOrder) text.push(`Pro Bestellung gehen höchstens ${TOUR.maxPerOrder} Tickets.`);
  }
  if (sale && says(q, /\b(danach|nach|ab|dann|wieder)\b/)) text.push("Danach gelten wieder die normalen Preise.");
  if (q.has("gebuehr*, versandkosten")) text.push("Es kommt nichts dazu, auch kein Versand: Die Tickets kommen per E-Mail.");
  if (specialPhase(c.now) === "active") text.push(`Heute noch günstiger: ${specialOffer()} Gib den Code im Warenkorb ein.`);
  else if (specialRuns(c) && says(q, /\b(noch|wieder) (guenstiger|billiger)\b/)) text.push(`Noch günstiger wird es beim ${TOUR.special.name}, vom ${specialPeriodText()}. ${specialOffer()}`);
  return { text, list, links: [q.cities.length === 1 ? shopFor(q.cities[0]) : SHOP], chips: [q.cat === "stehplatz" ? "Was kostet VIP?" : "Was ist im VIP-Ticket?", "Wie kann ich bezahlen?"] };
}

const EXTRA = /\bzusatz ?(show|konzert|termin)\w*/;
function dates(q, c) {
  const next = upcoming(c.now);
  const [first, last] = [TOUR.shows[0], TOUR.shows.at(-1)];
  if (!next.length) return { text: ["Die Tour 2027 ist vorbei. Danke, dass du dabei warst!"], links: [NEWS] };
  if (q.elsewhere) {
    const near = nearest(q.elsewhere.at, next);
    return { text: [`In ${q.elsewhere.name} gibt es 2027 kein Konzert. Am nächsten dran ist ${near.city} am ${day(near)}.`, seats(near, c)], links: [shopFor(near)], chips: ["Alle Tourdaten"] };
  }
  if (!q.cities.length && says(q, EXTRA)) q = { ...q, cities: next.filter((s) => s.extra) };
  if (q.cities.length === 1) {
    const [show] = q.cities;
    const which = show === first ? " Das ist der Tourstart." : show === last ? " Das ist das letzte Konzert der Tour." : "";
    return {
      text: [`${show.city} ist am ${day(show)}.${which}${notesOf(show)}${show.venue ? ` Location: ${show.venue}.` : ""}`, seats(show, c)],
      links: isOver(show, c.now) ? [] : [shopFor(show)], chips: ["Was kosten die Tickets?", "Wo genau ist das Konzert?"],
    };
  }
  let shows = next;
  let text = `Die Tour läuft vom ${formatDate(first.date).short} bis ${formatDate(last.date).short}, jeden Freitag eine Stadt.${TOUR.shows.filter((s) => s.extra).map((s) => ` Dazu kommt die Zusatzshow in ${s.city} am ${day(s)}.`).join("")}`;
  const month = q.month && next.filter((s) => Number(s.date.slice(5, 7)) === q.month.n);
  if (q.cities.length) [shows, text] = [q.cities, "Hier sind die Termine:"];
  else if (q.day) text = `Am ${q.day} ist kein Konzert. ${text}`;
  else if (says(q, /\bnaehe\b/)) text = "Sag mir deine Stadt, dann nenne ich dir das nächste Konzert. Das sind alle Termine:";
  else if (says(q, /\b(naechste\w*|erste\w*|tourstart|los)\b/)) [shows, text] = [[next[0]], next[0] === first ? "Mit diesem Konzert geht es los:" : "Das nächste Konzert:"];
  else if (says(q, /\bletzte\w*\b/)) [shows, text] = [[last], "Das letzte Konzert der Tour:"];
  else if (month?.length) [shows, text] = [month, `Diese Konzerte sind im ${q.month.name}:`];
  else if (month) text = `Im ${q.month.name} ist kein Konzert. ${text}`;
  return { text: [text], list: shows.map((s) => [s.city, day(s).replace(/^(..)[^,]*/, "$1")]), links: [SHOP], chips: shows.length > 2 ? ["Wo genau ist das Konzert?"] : ["Was kosten die Tickets?"] };
}

// ------------------------------------------------------------------ combinations of words
const TICKETS = "*ticket*, *karte, *karten, bestell*";
const FAIL = /\b(geht|gehen|ging|laeuft|laufen|lief|startet|klappt|klappte|funktioniert|funktionieren|laedt|nimmt|akzeptiert|reagiert|oeffnet|kann|konnte|komme|wird|wurde|laesst)\b( \w+){0,5} nicht\b|\b(fehler\w*|fehlgeschlagen|abgelehnt|haengt|kaputt|ungueltig\w*|nicht (moeglich|angenommen|erkannt|akzeptiert)|error|falsch\w*|nichts passiert|passiert nichts|abgebrochen|problem\w*)\b/;
const MISSING = new RegExp([
  "\\b(nicht|nie|nichts|keine?n?)\\b.*\\b(bekommen|angekommen|erhalten|gekommen|gekriegt|da|geschickt|zugeschickt)\\b", // noch keine Mail bekommen
  "\\b(angekommen|gekommen|kommt|kommen|kam|da)\\b.*\\b(nicht|nie)\\b|\\b(finde|sehe)\\b.*\\bnicht\\b", // die Mail kam nicht
  "\\bwo (ist|sind|bleibt|bleiben|finde ich|sehe ich)\\b.*\\b(mein|unser)\\w*", // wo bleibt mein Ticket
  "\\b(habe|kam|bisher|aber|bezahlt|gekauft|bestellt)\\b.*\\bkeine?n? (\\w+ )?(\\w*tickets?|email|bestaetigung\\w*|\\w*karten?)\\b(?!.*\\bmehr\\b)", // bezahlt, aber kein Ticket
  "\\b(fehlt|fehlen|verloren|geloescht|verschwunden|weg|warte)\\b",
].join("|"));
const SEVERAL = /\b(mehrere|zwei|drei|\d|verschiedene) (staedte|konzerte|termine)\b.*\b(kauf\w*|bestell\w*|buch\w*|warenkorb)\b|\b(kauf\w*|bestell\w*|buch\w*)\b.*\b(mehrere|zwei|drei|\d|verschiedene) (staedte|konzerte|termine)\b/;
const FOR_ME = /\b(mir|mich|uns|mein\w*|unser\w*|kaufen|bestellen|buchen|brauche\w*)\b/;
// "Könnt ihr mir ein Video machen?", "Was kostet ein Lyric Video?", but not "Das Video geht nicht" or "Wer macht die Videos?"
const videoWish = (q) => q.has("*video*") && says(q, /\b(mach\w*|dreh\w*|produzier\w*|schneid\w*|erstell\w*|brauche\w*|bestellen|buchen|kaufen|kost\w*|preis\w*|biete\w*)\b/) && (says(q, FOR_ME) || says(q, /\b(ihr|euch|man|kost\w*|preis\w*)\b/)) && !says(q, /\b(wer|wem|selbst|selber|darf|duerfen|erlaubt|konzert\w*)\b/);
// "Wo gibt es den ganzen Song?", "Warum ist das Video so kurz?": the page shows excerpts
const WHOLE = /\b(ganz\w*|komplett\w*|voll\w*) (\w+ )?(songs?|lied\w*|\w*videos?|tracks?)\b|\b(songs?|lied\w*|\w*videos?|tracks?)\b.*\b(kurz|laenger|in voller laenge)\b/;
const SONG = /\b(leerlauf|alles faellt|einsam wach|spiel ?uhr)\b/; // the songs in the Kollabos: add new ones here and in the topic "collabs"
const HEAR = /\b(hoeren|anhoeren|streamen|download\w*|herunterladen|runterladen|spotify|soundcloud)\b/;
const isOut = (q) => says(q, SONG) && says(q, /\b(ganz\w*|komplett\w*|raus|rausgekommen|draussen|veroeffentlicht|erscheint|erschienen|release\w*)\b/); // "wann kommt … raus"
const PRICE = "*preis*, kosten, kostet, koste, teuer*, wie viel, gebuehr*, versandkosten";
const PRODUCT = "*produktion*, *produzier*, produzent*, beat, beats, mixing*, mastering*, abmischen, songwriting*, songtext*, *paket*, package*, tonstudio*, studio, instrumental*, demo, demos, music production, cover*, artwork*";
const MOVING = "*animation*, ruckel*, langsam*, schnee*, schneit, *flocken, konfetti*, blinkt, blinken";
const RELATIVES = "eltern*, mutter, vater, mama, papa, oma, opa, tante, onkel, schwester, bruder, geschwister*";

// Somebody is in danger: always the first answer. Somebody is sad: only if the message is not about the tour.
const DANGER = /\b(suizid\w*|selbstmord\w*|umbringen|bringe? (ich )?mich um|umzubringen|selbst ?verletz\w*|ritze?n? mich|mich ritzen|mir (etwas|was) antun|nicht mehr (leben|aufwachen)|(lieber|besser) tot|(will|moechte|wuerde) (\w+ ){0,2}(sterben|tot sein)|lebensmued\w*|keinen sinn mehr|hasse (mein leben|mich))\b/;
const SAD = /\b(depression\w*|depressiv|fuehle? mich (\w+ ){0,3}(einsam|allein|alleine|leer|wertlos|schlecht)|(bin|so) (so |total |sehr |einfach )*(einsam|traurig|verzweifelt))\b|\bich kann nicht mehr$|\bmir\b.*\bgeht\b.*\b(nicht (so |mehr )?gut|schlecht|scheisse|beschissen|dreckig)\b|\bgeht\b.*\bmir\b.*\b(nicht (so |mehr )?gut|schlecht|scheisse|beschissen|dreckig)\b/;

// ------------------------------------------------------------------ the topics
export const TOPICS = [
  // first of all: somebody who needs help of another kind
  { id: "crisis", solo: true, when: (q) => (says(q, DANGER) || (says(q, SAD) && !q.has(`${TICKETS}, konzert*, tour, ausverkauft*`) && !q.cities.length && !q.elsewhere) ? 99 : 0),
    answer: () => ({
      text: ["Das klingt schwer, und ich bin nur ein Bot. Bitte sprich mit einem Menschen darüber.", "Die TelefonSeelsorge ist rund um die Uhr da, kostenlos und anonym: 0800 1110111. Bei akuter Gefahr ruf die 112 an."],
      links: [["0800 1110111 anrufen", "tel:08001110111"]],
    }) },

  // ---- something went wrong
  { id: "charged", solo: true, when: (q) => (says(q, /\b(doppelt|zweimal|2 ?mal|mehrfach)\b.*\b(abgebucht|bezahlt|gebucht|gezahlt|belastet)|\b(abgebucht|bezahlt|gebucht|gezahlt|belastet)\b.*\b(doppelt|zweimal|2 ?mal|mehrfach)|\bgeld\b.*\b(weg|abgebucht|abgegangen|runter)\b/) ? 14 : 0),
    answer: () => ({
      text: ["Bezahl bitte nicht noch einmal. Schau zuerst in dein E-Mail-Postfach, auch in den Spam-Ordner: Sind die Tickets da, hat der Kauf geklappt.", "Wurde zu viel abgebucht oder sind keine Tickets da? Dann schreib dem Team, es schaut nach."],
      form: form("Problem mit einer Zahlung", "Am schnellsten geht es mit der E-Mail-Adresse vom Kauf, dem Tag und dem Betrag."),
    }) },
  { id: "wrongmail", solo: true, when: (q) => (says(q, /\b(falsch\w*|tippfehler|vertippt|verschrieben)\b.*\b(email|\w*adresse)\b|\b(email|\w*adresse)\b.*\b(falsch\w*|vertippt|tippfehler|verschrieben|aendern)\b/) && !q.has("newsletter*") ? 13 : 0),
    answer: () => ({
      text: ["Deine Tickets stehen auch auf der Bestätigungsseite nach der Zahlung, vielleicht ist sie noch in deinem Browserverlauf. Mit der Adresse hilft dir das Team."],
      form: form("Falsche E-Mail-Adresse", "Welche Adresse hast du beim Kauf eingegeben, und welche ist richtig?"),
    }) },
  { id: "cart", solo: true, when: (q) => (says(q, /\bwarenkorb\b.*\b(leer|weg|verschwunden|geloescht|loesch\w*|entfern\w*|aender\w*)\b|\b(wo|finde|oeffne\w*|loesch\w*|entfern\w*|aender\w*|rausnehmen|raus)\b.*\bwarenkorb\b/) ? 14 : 0),
    answer: (q) => (says(q, /\bwarenkorb\b.*\b(leer|weg|verschwunden|geloescht)\b/)
      ? { text: ["Der Warenkorb ist nur in dem Browser gespeichert, in dem du ihn gefüllt hast. Öffne die Seite dort oder leg die Tickets noch einmal rein.", "Nach einem Kauf ist er leer, das ist richtig so. Dann sind deine Tickets per E-Mail unterwegs."], links: [SHOP], chips: ["Ich habe mein Ticket nicht bekommen"] }
      : { text: ["Den Warenkorb öffnest du auf der Startseite oben rechts, sobald etwas drin liegt. Dort änderst du die Anzahl, löschst Tickets und gibst einen Gutscheincode ein."], links: [SHOP] }) },
  { id: "noticket", solo: true, when: (q) => (says(q, MISSING) && q.has(`${TICKETS}, email, bestaetigung*, qr`) && !q.has("newsletter*, *gewinn*, *code*, gutschein*, neue, neuen, ticketshop*") ? 11 : 0),
    answer: () => ({
      text: ["Deine Tickets kommen direkt nach der Zahlung per E-Mail. Schau bitte auch im Spam-Ordner nach. Auf der Bestätigungsseite nach der Zahlung stehen sie ebenfalls, vielleicht ist sie noch in deinem Browserverlauf.", "Nichts zu finden? Dann schreib dem Team."],
      form: form("Ticket nicht angekommen", "Am schnellsten geht es mit der E-Mail-Adresse, mit der du gekauft hast, und dem Tag des Kaufs."),
    }) },
  { id: "voucherfail", solo: true, when: (q) => (says(q, FAIL) && q.has("*code*, gutschein*, coupon*, rabatt*") && !q.has("qr*") ? 12 : 0),
    answer: () => ({
      text: ["Prüf kurz drei Dinge: Ist der Code richtig geschrieben? Gilt er heute? Und passt er zu deinen Tickets? Manche gelten erst ab einer bestimmten Anzahl. Große und kleine Buchstaben sind egal, und pro Bestellung geht ein Code.", "Klappt es trotzdem nicht? Dann schreib dem Team, welcher Code es ist."],
      form: form("Gutscheincode geht nicht", "Schreib dazu, welcher Code es ist und was im Warenkorb steht."),
    }) },
  { id: "payfail", solo: true, when: (q) => ((says(q, FAIL) && q.has("*zahl*, *kasse*, checkout*, *karte, paypal*, klarna*, *shop*, warenkorb*, bestell*, kauf*, stripe*, visa, mastercard, apple pay, google pay")) || says(q, /\bkasse wird geoeffnet\b/) ? 11 : 0),
    answer: () => ({
      text: ["Ärgerlich. Lad die Seite einmal neu und versuch es noch mal, am besten mit einer anderen Zahlungsart. Deine Auswahl liegt noch im Warenkorb.", "Klappt es immer noch nicht? Dann schreib dem Team. Wurde schon Geld abgebucht, bezahl bitte nicht noch einmal."],
      links: [SHOP], form: form("Problem beim Bezahlen", "Was ist passiert, und welche Zahlungsart war es?"),
    }) },
  { id: "site", when: (q) => (q.has(MOVING) || (q.has("seite, website*, webseite*, homepage*, *video*, app, button*, knopf*, link, links, ton, sound") && says(q, FAIL)) ? 8 : 0),
    answer: (q) => ({
      text: [q.has(MOVING) ? "Unten auf dem Tourposter auf der Startseite gibt es „Animationen anhalten“. Danach steht alles still, und die Seite merkt es sich." : `${q.has("*video*, ton, sound") ? "Tippe das Video einmal an und prüf die Lautstärke. Läuft es nicht, lad" : "Lad"} die Seite neu, das hilft meistens. Wenn nicht: Schreib dem Team, was du siehst.`],
      form: form("Problem mit der Website", "Was siehst du, und mit welchem Handy oder Browser bist du hier?"),
    }) },

  // ---- tickets
  { id: "price", strong: PRICE.replace(", wie viel", ", eintritt, endpreis*"), some: "wie viel, euro, guenstig*, billig*",
    when: (q) => (q.has(PRICE) && (q.cat || q.order.length || q.has(`${TICKETS}, eintritt*`)) ? 5 : q.cat === "stehplatz" && q.words.length === 1 ? 5 : 0),
    answer: prices },
  { id: "reduced", strong: "*ermaessig*, student*, studierende*, schueler*, azubi*, auszubildende*, rentner*, senioren*, kinderticket*, kinderpreis*",
    when: (q) => (q.has("*ermaessig*, student*, studierende*, schueler*, azubi*, auszubildende*, rentner*, senioren*") && q.has(`${PRICE}, ${TICKETS}, *rabatt*, guenstig*, *ermaessig*`) ? 6 : 0) + (says(q, /\bkinder ?(ticket\w*|karten?|preis\w*)\b/) ? 11 : 0),
    answer: (q, c) => ({ ...prices({ ...q, order: [] }, c), text: [`Eigene Preise für Kinder, Schüler oder Studierende gibt es nicht.${saleAt(c.now) ? ` ${saleText(saleAt(c.now))}` : ""}`] }) },
  { id: "sale", strong: "halbiert*, halbpreis*, haelfte, *preisaktion*", some: "aktion*, *angebot*, prozent*, rabatt*, reduziert*",
    when: (q) => (says(q, /\bhalb\w*|\bhaelfte\b|\b50 ?(%|prozent)/) ? 12 : q.has("aktion*, *angebot*, prozent*, rabatt*, reduziert*") && !q.has("*code*, gutschein*, *silvester*, *gewinn*") ? 4 : 0),
    answer: (q, c) => {
      const sale = saleAt(c.now);
      return { ...prices(q, c), text: [sale ? `${saleText(sale)} Das gilt in jeder Stadt, auch für VIP.` : "Im Moment läuft keine Preisaktion. Neue Aktionen stehen zuerst hier und im Tour-Newsletter."] };
    } },
  { id: "dates", strong: "termin*, zusatzshow*, zusatzkonzert*, zusatztermin*, datum, tourdat*, tourplan*, staedte*, stadt, *konzerttermin*, tourstart*", some: "wann, tour, konzert, konzerte, auftritt*, kommst, spielst, spielt",
    when: (q) => (q.cities.length || q.elsewhere || q.day || (q.month && q.has("konzert*, spielst, spielt, tour*, wann, termin*, wo")) ? 4 : 0)
      + (says(q, /\b(wann|wo|welche\w*|naechste\w*|erste\w*|letzte\w*)\b/) && q.has("konzert, konzerte, tour, spielst, spielt, kommst, kommt ihr, seid ihr, bist, zaeven, termin*, los") ? 3 : 0),
    answer: dates },
  { id: "buy", strong: "vorverkauf*, vvk, abendkasse*, restkarten*, ausverkauft*, verfuegbar*, ticketshop*, reservier*", some: "*ticket*, *karte, *karten, kauf*, bestell*, buchen, shop*",
    when: (q) => (says(q, /\b(wo|will|moechte|haette|brauche|gibt es|noch|vor ort|hol\w*|reservier\w*|kauf\w*|bestell\w*|bekomm\w*|krieg\w*)\b/) && q.has("*ticket*, *karte, *karten, bestell*") ? 3 : 0) + (says(q, /\bkomme? (ich|man|wir) an (\w+ )?(tickets?|karten)\b/) ? 6 : 0) + (says(q, SEVERAL) ? 6 : 0),
    answer: (q, c) => {
      if (says(q, SEVERAL)) return { text: [`Ja, das geht. Leg die Tickets für jede Stadt in den Warenkorb und bezahl alles zusammen. Pro Bestellung sind es höchstens ${TOUR.maxPerOrder} Tickets.`], links: [SHOP] };
      if (!upcoming(c.now).length || q.cities.length || q.elsewhere) return dates(q, c);
      // sold out: the cities without any ticket, or without the kind of ticket somebody asks for
      const wanted = q.cat ? [categoryById(q.cat)] : TOUR.categories;
      const gone = c.availability ? upcoming(c.now).filter((s) => wanted.every((k) => c.availability[s.id]?.[k.id]?.status === "soldout")).map((s) => s.city) : [];
      const text = [c.now < Date.parse(TOUR.presaleStart) ? `Der Vorverkauf startet am ${dayAndTime(TOUR.presaleStart)}, nur hier auf zaeven.eu.` : "Tickets gibt es nur hier auf zaeven.eu, der Vorverkauf läuft. Such dir im Ticketshop deine Stadt und deine Ticketart aus."];
      if (gone.length) text.push(`${q.cat ? `${wanted[0].name} ist` : "Schon"} ausverkauft: ${and(gone)}.`);
      else if (c.availability && says(q, /\bausverkauft|\bgibt es noch\b|\bnoch (\w+ )?(tickets?|karten|plaetze|vip)\b/)) text.push(q.cat ? `${wanted[0].name} ist noch in keiner Stadt ausverkauft.` : "Ausverkauft ist noch keine Stadt.");
      if (q.has("reservier*")) text.push("Reservieren geht nicht: Sicher ist dein Ticket, sobald es bezahlt ist.");
      if (says(q, /\babendkasse|\bvor ort\b|\beinlass\b/)) text.push("Ob es eine Abendkasse gibt, steht noch nicht fest. Sicher bist du mit einem Ticket aus dem Vorverkauf.");
      return { text, links: [SHOP], chips: ["Was kosten die Tickets?", "Alle Tourdaten", "Wie kann ich bezahlen?"] };
    } },
  { id: "vip", strong: "vip*, meet*, greet*, backstage*, chauffeur*, limo*, abhol*, abgeholt", some: "treffen, autogramm*, *selfie*, anfahrt*, *unterschied*",
    when: (q) => (says(q, /\b(drin|enthalten|dabei|bringt|lohnt|unterschied\w*|beinhaltet|bekomm\w*|inklusive|paket|noch)\b/) && q.has("vip*") ? 4 : 0) + (says(q, /\btreffen\b.*\b(zaeven|dich|ihn)\b|\b(zaeven|dich|ihn)\b.*\btreffen\b|\b(foto\w*|selfie\w*|bild|autogramm\w*)\b.*\b(mit|von) (zaeven|dir|ihm)\b|\bunterschied\w*\b.*\btickets?\b|\b(warum|wieso)\b.*\bvip\b/) ? 9 : 0),
    answer: (q, c) => {
      const vip = categoryById("vip");
      const price = specialPhase(c.now) !== "active" && !saleAt(c.now) ? formatPrice(vip.price) : `gerade ${formatPrice(priceAt(vip, c.now))} statt ${formatPrice(vip.price)}`;
      const inside = `Neben dem Konzert ist im VIP-Ticket drin: ${perksText(vip)}${vip.sponsored ? `, spendiert von ${TOUR.label}` : ""}.`;
      if (q.has("abhol*, abgeholt, chauffeur*, limo*, anfahrt*, holt")) return { text: [inside, "Wie das mit der Abholung in deiner Stadt läuft, klärt das Team direkt mit dir."], links: [["Zum VIP-Ticket", "/#vip"]], form: form("VIP und Abholung", "Welche Stadt, und von wo sollen wir dich abholen?") };
      if (q.has("vegan*, vegetar*, allergi*, unvertraeg*, halal*, koscher*, glutenfrei*")) return { text: [inside, "Was du nicht isst oder nicht verträgst, sagst du am besten gleich dem Team."], links: [["Zum VIP-Ticket", "/#vip"]], form: form("VIP und Essen", "Welche Stadt, und worauf sollen wir beim Essen achten?") };
      if (says(q, /\b(wann|wo|ablauf|laeuft|uhrzeit|treffpunkt)\b/) && q.has("meet*, treffen")) return { text: [inside, `Uhrzeit und Treffpunkt fürs Meet & Greet stehen noch nicht fest. ${NOT_YET}`], links: [["Zum VIP-Ticket", "/#vip"], NEWS] };
      return { text: [inside, `Der Preis: ${price}.${q.cities.length === 1 ? ` ${q.cities[0].city}: ${seats(q.cities[0], c)}` : ""}`], links: [["Zum VIP-Ticket", "/#vip"], q.cities.length === 1 ? shopFor(q.cities[0]) : SHOP], chips: ["Wie funktioniert die Abholung?"] };
    } },
  { id: "seats", strong: "sitzplatz*, sitzplaetze*, sitzen, sitz, sitze, bestuhl*, tribuene*, golden circle, front of stage", some: "stehplaetze*",
    answer: () => ({ text: [`Im Verkauf sind gerade ${kinds()}. Sitzplätze gibt es im Moment nicht.${TOUR.ticketNews ? ` ${TOUR.ticketNews}` : ""}`, "Kannst du nicht lange stehen? Dann schreib dem Team."], links: [SHOP], form: form("Sitzplatz", "In welche Stadt möchtest du?") }) },
  { id: "max", strong: "maximal*, hoechstens, gruppe*, gruppen*, schulklasse*", when: (q) => (says(q, /\bwie viele (\w+ )?(ticket\w*|karten)|\bmehr als (10|zehn)\b/) || q.order.some((o) => o.n > TOUR.maxPerOrder) || q.people > 5 ? 13 : 0),
    answer: (q, c) => ({ text: [...(q.has("*rabatt*, *preis*, guenstig*, billig*") ? [`Einen eigenen Gruppenpreis gibt es im Ticketshop nicht.${saleAt(c.now) ? ` ${saleText(saleAt(c.now))}` : ""}`] : []), `Pro Bestellung gehen höchstens ${TOUR.maxPerOrder} Tickets. Ihr seid mehr? Dann bestell in zwei Schritten oder schreib dem Team.`], links: [SHOP], form: form("Gruppe", "Wie viele seid ihr, und welche Stadt soll es sein?") }) },
  { id: "newtickets", strong: "early bird*, ticketarten, kategorien", when: (q) => (says(q, /\b(neue\w*|weitere\w*|andere\w*) (ticket\w*|karten|kategorie\w*)/) ? 9 : 0),
    answer: () => ({ text: [TOUR.ticketNews ? `${TOUR.ticketNews} Welche das sind, steht dann im Ticketshop.` : `Im Verkauf sind ${kinds()}. Neue Ticketarten sind gerade nicht angekündigt.`, "Im Tour-Newsletter erfährst du es per E-Mail."], links: [NEWS] }) },
  { id: "pay", strong: "zahlungsart*, zahlungsmethode*, zahlungsmoeglichkeit*, paypal*, klarna*, *kreditkarte*, debitkarte*, ec karte, girocard*, amex, american express, lastschrift*, sepa*, ueberweis*, ratenzahlung*, raten, giropay, sofortueberweisung, visa, mastercard, bar, bitcoin*, vorkasse, apple pay, google pay, stripe*, auf rechnung, per rechnung, rechnungskauf", some: "bezahlen, zahlen, bezahlung*, zahlung*, zahle, bezahle, bezahlt",
    when: (q) => (says(q, /\b(auf|per|gegen) rechnung\b/) ? 5 : says(q, /\bspaeter (be)?zahl\w*/) ? 9 : 0),
    answer: (q) => {
      const paused = TOUR.pausedPaymentMethods.includes("sepa_debit");
      if (paused && q.has("lastschrift*, sepa*")) return { text: ["Lastschrift ist vorübergehend nicht möglich. Bitte nimm an der Kasse eine andere Zahlungsart, zum Beispiel Kreditkarte oder Klarna."], links: [SHOP] };
      return {
        text: ["Du zahlst verschlüsselt über Stripe, zum Beispiel mit Kreditkarte oder Klarna. Alle Zahlungsarten, die gerade gehen, siehst du an der Kasse, bevor du bezahlst.", ...(paused ? ["Nur Lastschrift ist vorübergehend nicht möglich."] : [])],
        links: [SHOP], chips: ["Meine Zahlung klappt nicht", "Ich habe einen Gutscheincode"],
      };
    } },
  { id: "invoice", strong: "rechnung*, quittung*, beleg*, kaufbeleg*", answer: () => ({ text: ["Dafür ist das Team da. Schreib kurz, was du gekauft hast."], form: form("Rechnung", "Mit welcher E-Mail-Adresse hast du gekauft, und auf welchen Namen soll die Rechnung sein?") }) },
  { id: "voucher", strong: "gutschein*, *code*, coupon*, freiticket*", some: "rabatt*, einloes*, kombinier*", when: (q) => (q.has("gutschein*, *code*, coupon*, freiticket*") && !q.has("qr*") ? (says(q, VALID) ? 13 : 4) : 0),
    answer: (q, c) => {
      const how = "Den Gutscheincode gibst du im Warenkorb ein, bevor du zur Kasse gehst. Der Preis ändert sich sofort. Pro Bestellung gilt ein Code.";
      if (q.has(PRODUCT) || MUSIC.test(c.page)) return { text: ["Gutscheincodes gelten nur für Tickets, nicht für Musikpakete.", how], links: [SHOP], chips: ["Mein Code geht nicht"] };
      const chips = ["Mein Code geht nicht", ...(giveawayPhase(c.now, TOUR.birthday) === "drawn" ? ["Wie löse ich einen gewonnenen Gutschein ein?"] : [])];
      if (says(q, VALID)) return { text: ["Ob dein Code noch gilt, siehst du im Warenkorb: Gib ihn dort ein, dann ändert sich der Preis sofort. Pro Bestellung gilt ein Code."], links: [SHOP], chips };
      if (!specialRuns(c)) return { text: [how], links: [SHOP], chips };
      const one = `Einen Code verrate ich dir: ${TOUR.special.code}, der vom ${TOUR.special.name}. Er gilt vom ${specialPeriodText()}.`;
      return { text: says(q, /\b(gib|gibt|hast|habt|welche\w*|brauche|bekomm\w*|kriege?)\b/) ? [one, how] : [how, one], links: [SHOP], chips: ["Mein Code geht nicht", `Was ist das ${TOUR.special.name}?`] };
    } },
  { id: "special", strong: "*silvester*, sylvester*, neujahr*, new year*, newyear*, special*, jahreswechsel*", when: (q) => (says(q, /\bnew ?year\b|\bs[iy]lvester|\b70\b/) ? 12 : 0),
    answer: (q, c) => {
      const s = TOUR.special;
      if (!specialRuns(c)) return { text: ["Das Silvester-Special ist vorbei. Was gerade gilt, steht im Ticketshop."], links: yearPhase(c.now) === "over" ? [SHOP, ["Countdown ansehen", "/#countdown"]] : [SHOP], chips: ["Was kosten die Tickets?"] };
      return {
        text: [`${specialPhase(c.now) === "active" ? "Es läuft gerade! " : ""}${specialOffer()} Das sind ${s.percent} % weniger als der normale Preis. Der Code gilt vom ${specialPeriodText()}.`, `Gib ihn im Warenkorb ein.${saleAt(Date.parse(s.start)) ? " Er ersetzt die Halbpreis-Aktion und kommt nicht noch dazu." : ""}`],
        links: [["Zum Silvester-Special", "/#silvester"]], chips: ["Wo gebe ich den Code ein?"],
      };
    } },
  { id: "newyear", strong: "*countdown*", some: "feuerwerk*",
    when: (q) => (says(q, /\bcountdown|\bcount down\b|\b(runter|herunter|rueckwaerts)( ?zu)? ?(ge)?zaehl|\bzaehl\w* .*\b(runter|herunter|rueckwaerts)\b/) || GOLDEN(q) || AGAIN(q) ? 22 : 0),
    answer: (q, c) => {
      const ny = TOUR.newYear;
      const phase = yearPhase(c.now);
      if (phase === "off") return { text: ["Einen Countdown gibt es gerade nicht."], chips: ["Alle Tourdaten"] };
      const look = GOLDEN(q) && (isGoldTime(c.now) ? `Zum neuen Jahr ist die ganze Website gold, bis zum ${dayAndTime(ny.until)}. Danach ist sie wieder lila.`
        : phase === "before" ? `Zum neuen Jahr wird die ganze Website gold, vom ${dayAndTime(ny.gold)} bis zum ${dayAndTime(ny.until)}.`
          : "Zum neuen Jahr war die ganze Website gold. Jetzt ist sie wieder lila.");
      const count = {
        before: `Am ${dayText(ny.countdown)} um ${hourText(berlinParts(ny.countdown))} zählt die Website von 10 bis 0 herunter, live bis Mitternacht. Dann kommt das Feuerwerk. Öffne einfach die Startseite.`,
        count: "Der Countdown läuft gerade! Die Website zählt von 10 bis 0, um Mitternacht kommt das Feuerwerk.",
        over: "Den Countdown kannst du dir ansehen, so oft du willst: von 10 bis 0, dann Feuerwerk.",
      }[phase];
      return { text: [look, count].filter(Boolean), links: [[phase === "over" ? "Countdown ansehen" : "Zum Countdown", "/#countdown"]], chips: specialRuns(c) ? [`Was ist das ${TOUR.special.name}?`] : ["Alle Tourdaten"] };
    } },
  { id: "howticket", strong: "qr*, *ausdruck*, drucken, *wallet*, pdf*, eticket*, per post, verschickt, versand, zugeschickt, versendet, screenshot*", some: "geschickt, handy*, iphone*",
    when: (q) => (q.has("qr*, *ausdruck*, drucken, *wallet*, pdf*, screenshot*") ? 6 : 0) + (says(q, /\b(wie|wann)\b.*\b(bekomm\w*|krieg\w*|erhalt\w*|kommt|kommen)\b.*\b(mein\w*|die|das|unser\w*) (ticket\w*|karten?)|\b(wie|wann) kommen? (die|meine|das|mein) (ticket\w*|karten?)/) ? 9 : 0) + (says(q, /\b(kommen|kommt|bekomm\w*|krieg\w*|sind|ist|da)\b.*\b(rechtzeitig|puenktlich|sofort|heute noch|noch heute|(vor|bis|zu) (weihnachten|heiligabend|silvester))\b/) && q.has(TICKETS) ? 14 : 0),
    answer: (q) => ({
      text: ["Direkt nach der Zahlung siehst du deine Tickets auf der Bestätigungsseite und bekommst sie per E-Mail, jedes mit eigenem QR-Code. Per Post schicken wir nichts.", `Am Einlass zeigst du den QR-Code auf dem Handy oder ausgedruckt. Jeder Code gilt einmal, also poste ihn nirgends.${q.has("*wallet*") ? " In die Wallet laden kannst du ihn nicht, ein Screenshot reicht." : ""}`],
      chips: ["Ich habe mein Ticket nicht bekommen", "Darf ich mein Ticket weitergeben?"],
    }) },
  { id: "prodcancel", solo: true, when: (q) => (q.has("widerruf*, storn*, kuendig*, zurueck*") && q.has(`${PRODUCT}, vertrag*, musik*`) ? 13 : 0),
    answer: () => ({ text: ["Hast du ein Musikpaket online gebucht, kannst du den Vertrag 14 Tage lang widerrufen. Das geht direkt hier auf der Website, und du bekommst sofort eine Eingangsbestätigung per E-Mail.", "Für Konzerttickets gilt das nicht."], links: [["Vertrag widerrufen", "/widerruf.html"]] }) },
  { id: "moved", when: (q) => (says(q, /\bhoch ?verleg\w*|\bgroesser\w* (halle|location)\b/) || (q.has("verlegt*, verlegung*") && q.cities.some((s) => s.moved)) ? 20 : 0),
    answer: (q, c) => {
      const moved = upcoming(c.now).filter((s) => s.moved);
      if (!moved.length) return { text: ["Im Moment ist kein Konzert hochverlegt."], links: [["Zu den Tourdaten", "/#tour"]] };
      return { text: [...moved.map((s) => `${s.city} wird in eine größere Location hochverlegt${s.venue ? `: ${s.venue}` : ""}. Das Konzert bleibt am ${day(s)}, dein Ticket gilt weiter.`), ...(moved.every((s) => s.venue) ? [] : [`Welche Location es wird, steht noch nicht hier. ${NOT_YET}`])], links: [...moved.map(shopFor), NEWS] };
    } },
  { id: "refund", strong: "zurueckgeb*, zurueckgegeben, rueckgabe*, storn*, widerruf*, erstatt*, umtausch*, absag*, abgesagt, ausfall*, ausfaellt, ausfallen, verschob*, verlegt*, verlegung*, rueckerstatt*, *versicherung*",
    when: (q) => (says(q, /\bgeld\b.*\b(zurueck|wieder)\b|\bzurueck\b.*\bgeld|\bfaellt\b.*\baus\b|\b(krank|verhindert)\b|\bkann( \w+){0,4} nicht (kommen|hin|hingehen|mehr kommen|mehr hin|gehen|dabei sein)\b|\bkann (\w+ )?doch nicht\b/) ? 8 : 0) + (q.has("zurueck*, storn*, widerruf*, erstatt*, umtausch*, absag*, abgesagt, *versicherung*") && q.has(`${TICKETS}, konzert*`) ? 5 : 0),
    answer: (q) => ({
      text: [`${q.has("*versicherung*") ? "Eine Ticketversicherung gibt es bei uns nicht. " : ""}Konzerttickets kannst du leider nicht zurückgeben, dafür gibt es kein gesetzliches Widerrufsrecht. Du darfst sie aber privat weitergeben.`, "Fällt ein Konzert ersatzlos aus, bekommst du dein Geld zurück. Wird es verlegt, gilt dein Ticket für den neuen Termin. Passt der dir nicht, kannst du es innerhalb von 4 Wochen zurückgeben."],
      links: [TERMS], chips: ["Darf ich mein Ticket weitergeben?", "Wie widerrufe ich mein Musikpaket?"],
    }) },
  { id: "transfer", strong: "weitergeb*, *verschenk*, *geschenk*, weiterverkauf*, *personalisiert*, umschreib*, uebertrag*",
    when: (q) => (says(q, /\b(ticket\w*|karten?)\b.*\b(verkaufen|geben|schenken|abgeben|loswerden)\b/) ? 8 : says(q, /\bnamen? .*\b(aendern|falsch|wechseln|stehen|steht|draufstehen)\b|\b(ander\w*|falsch\w*|neue\w*) namen?\b/) ? 11 : 0) + (q.has("*verschenk*, *geschenk*, schenken") ? 6 : 0),
    answer: (q) => {
      if (q.has("*verschenk*, *geschenk*, schenken")) return { text: ["Gute Idee! Kauf das Ticket ganz normal, du bekommst es sofort per E-Mail. Zum Verschenken druckst du es aus oder schickst die Mail weiter.", "Die Person zeigt am Einlass nur den QR-Code. Jeder Code gilt einmal."], links: [SHOP], chips: ["Was kosten die Tickets?", "Was ist im VIP-Ticket?"] };
      if (says(q, /\bnamen?\b|\bpersonalisiert\w*/)) return { text: ["Auf dem Ticket steht der Name aus der Bestellung. Weitergeben darfst du es privat trotzdem: Am Einlass zählt der QR-Code, und der gilt einmal."], links: [TERMS], form: form("Name auf dem Ticket", "Welcher Name steht drauf, und welcher soll es sein?") };
      return { text: ["Ja, privat an Freunde und Familie, höchstens zum Originalpreis. Schick einfach die Mail mit dem QR-Code weiter und benutz ihn danach nicht mehr selbst: Rein kommt, wer ihn zuerst zeigt.", "Teurer weiterverkaufen ist nicht erlaubt."], links: [TERMS] };
    } },
  { id: "change", strong: "upgrad*, umbuch*, umsteigen, tausch*", when: (q) => (says(q, /\bfalsche\w* (stadt|ticket\w*|datum|termin|tag|konzert|karten?)\b|\b(andere\w*|anderes) (stadt|termin|tag|konzert|datum)\b.*\b(tausch\w*|wechsel\w*|aender\w*|umbuch\w*)|\b(tausch\w*|wechsel\w*|aender\w*)\b.*\b(ticket\w*|stadt|termin|karten?)|\b(aus versehen|versehentlich|zu viele)\b.*\b(gekauft|gebucht|bestellt)\b/) ? 12 : q.has("upgrad*, umbuch*") ? 6 : 0),
    answer: () => ({ text: ["Gekaufte Tickets sind vom Umtausch ausgeschlossen. Ob in deinem Fall trotzdem etwas geht, kann dir nur das Team sagen."], form: form("Ticket ändern", "Was hast du gekauft, und was möchtest du stattdessen?"), links: [TERMS] }) },
  { id: "official", strong: "fake*, betrug*, betrueg*, abzock*, serioes*, scam*, echt, echte, echten, offiziell*, ebay*, kleinanzeigen, viagogo*, eventim*, ticketmaster*, reservix*, *gefaelscht*, angeschrieben, direktnachricht*, vertrauenswuerdig*, legit", some: "sicher, geschrieben",
    when: (q) => (q.has("insta*, tiktok*, dm, dms, whatsapp*, telegram*, snapchat*, facebook*, zaeven") && q.has("angeboten, geschrieben, nachricht*, verkauft, schreibt, dm, dms, angebot*") ? 9 : 0) + (q.has("ebay*, kleinanzeigen, viagogo*, eventim*, ticketmaster*, reservix*") ? 6 : 0) + (says(q, /\bseite\b.*\b(von zaeven|sicher|echt\w*|offiziell\w*)\b/) ? 8 : 0),
    answer: () => ({ text: ["Echte Tickets gibt es nur hier auf zaeven.eu. ZAEVEN und das Team schreiben dich niemals per Direktnachricht an.", "Bietet dir dort jemand Tickets an, ist das Fake: nichts bezahlen und keinen Link öffnen. Schon Geld geschickt? Dann ruf sofort deine Bank an."], links: [SHOP] }) },

  // ---- the concert
  { id: "venue", strong: "wo genau, location*, venue*, adresse, *einlass*, beginn*, uhrzeit*, anfang*, faengt, veranstaltungsort*, drinnen, draussen, open air, regen, regnet", some: "halle, hallen, uhr",
    when: (q) => (says(q, /\bwo (genau )?(ist|findet|sind|finden|spielt)\b.*\b(konzert\w*|statt|zaeven)\b|\bwelche (halle|location)\b|^wo$|\bwie viel uhr\b|\bwann\b.*\b(einlass|beginnt|faengt|startet)\b|\bwie komme (ich|wir|man) (da|dort|dahin|dorthin|hin|zum konzert|zur location)|\bwie (viele (leute|menschen)|gross)\b|\b(wann|vorher|frueher|spaetestens)\b.*\b(da|dort|vor ort) sein\b/) && !says(q, /\b(tour|vorverkauf|qr)\b/) ? 11 : 0),
    answer: (q) => {
      const show = q.cities.length === 1 ? q.cities[0] : null;
      const known = show && [show.venue && `Location: ${show.venue}.`, show.doors && `Einlass: ${show.doors}.`, show.start && `Beginn: ${show.start}.`].filter(Boolean);
      if (known?.length) return { text: [`${show.city}, ${day(show)}.${notesOf(show)} ${known.join(" ")}`], links: [shopFor(show)] };
      return { text: [`${show ? `${show.city} ist am ${day(show)}.${notesOf(show)} ` : ""}Location, Einlass und Beginn stehen noch nicht fest. ${NOT_YET}`], links: [NEWS, ["Zu den Tourdaten", "/#tour"]], chips: show ? ["Was kosten die Tickets?"] : ["Alle Tourdaten"] };
    } },
  { id: "program", strong: "vorband*, vorprogramm*, opener, gastauftritt*, dauer*, aftershow*, playback*, livestream*, aufgezeichnet, aufzeichnung*, singt, singst, liveband*", when: (q) => (says(q, /\bsupport ?act\w*|\bwer (ist|macht)( der| den)? support\b|\bvor ?act\w*|\blive oder\b|\bspecial guests?\b|\bwie lange (geht|dauert|spielt|spielst|ist)\b|\bzu ende\b|\bwann\b.*\b(ende|endet)\b|\bwer (spielt|tritt|ist)\b.*\b(noch|sonst)\b/) && !q.has(`aktion*, rabatt*, *gewinn*, vorverkauf*, *antwort*, *angebot*, ${PRODUCT}`) ? 12 : 0) + (says(q, /\bwell?lo\b.*\b(tour|konzert|live|dabei|auftritt)\b/) ? 25 : 0),
    answer: (q, c) => {
      const chips = ["Welche Songs spielt ZAEVEN?"];
      // the support acts that are known; about another city or the length of the concert nothing is published
      const acts = upcoming(c.now).filter((s) => s.support && (!q.cities.length || q.cities.includes(s)));
      if (acts.length && (q.has("vorband*, vorprogramm*, opener, gastauftritt*") || says(q, /\bsupport\b|\bvor ?act|\bguests?\b|\bwell?lo\b|\bwer (spielt|tritt|ist)\b/))) {
        return { text: [acts.map((s) => `Support Act in ${s.city} am ${day(s)} ist ${s.support}.`).join(" "), ...(q.cities.length ? [] : [`Für die anderen Städte ist noch nichts veröffentlicht. ${NOT_YET}`])], links: acts.map(shopFor), chips };
      }
      return { text: [`Dazu ist noch nichts veröffentlicht. ${NOT_YET}`], links: [NEWS], chips };
    } },
  { id: "extras", strong: "rucksack*, tasche*, kamera*, garderobe*, park*, hotel*, uebernacht*, *getraenk*, trinken, *alkohol*, bier, mitbringen, mitnehmen, hund*, rauchen, vape*, vapen, filmen, fotografieren, anreise*, auto, bahnhof*, bus, busse, shuttle*, zug, bahn, schliessfach*, powerbank*, hausordnung*", some: "essen, foto*",
    when: (q) => (says(q, /\b(darf|duerfen)\b.*\bvideos?\b|\bvideos?\b.*\berlaubt\b|\bkonzert\w*\b.*\bvideos?\b.*\b(mach\w*|dreh\w*|aufnehm\w*)\b/) ? 12 : 0),
    answer: () => ({ text: [`Das hängt von der Location ab, und die steht noch nicht fest. ${NOT_YET}`], links: [NEWS], form: form("Frage zum Konzertabend", "In welche Stadt gehst du?") }) },
  { id: "age", strong: "mindestalter*, alter, *altersgrenze*, *altersbeschraenkung*, minderjaehrig*, muttizettel*, jugendschutz*, erziehungs*, kind, kinder, tochter, sohn, u16, u18, fsk, *ausweis*", some: RELATIVES,
    when: (q) => (q.has(`${PRODUCT}, song, songs, lied, track`) ? -9 : says(q, /\bab (wie viel|wann|welchem alter|\d+)\b.*\b(jahr\w*|darf|rein)\b|\bwie alt (muss|darf|sollte|muessen)\b/) ? 9 : q.minor ? 8 : q.has("*ausweis*") ? 3 : 0),
    answer: (q) => ({
      text: ["Ab 16 kommst du allein rein. Bist du jünger, muss ein Elternteil mit oder eine erwachsene Person, die deine Eltern beauftragt haben.", `Außerdem gelten das Jugendschutzgesetz und die Altersregeln der Location, und die steht noch nicht fest.${q.has("*ausweis*") ? " Nimm zur Sicherheit einen Ausweis mit." : q.has("muttizettel*") ? " Den Auftrag der Eltern nehmt ihr am besten schriftlich mit." : ""}`],
      links: [TERMS], form: form("Frage zum Alter", "Wie alt bist du, und in welche Stadt möchtest du?"),
    }) },
  { id: "access", strong: "*rollstuhl*, rolli*, *barriere*, *behinder*, begleitperson*, gehoerlos*, blind*, *schwanger*, epileps*, *stroboskop*, asthma*, nebel, nebelmaschine*, assistenz*, stufenlos*, inklusion*",
    when: (q) => (q.has("*rollstuhl*, *barriere*, *behinder*, *stroboskop*, begleitperson*") ? 5 : 0),
    answer: () => ({ text: ["Das hängt von der Location ab, und die steht noch nicht fest. Schreib dem Team am besten schon jetzt, was du brauchst und in welche Stadt du möchtest."], form: form("Barrierefreiheit", "Was brauchst du, und in welche Stadt möchtest du?") }) },
  { id: "setlist", strong: "setlist*, songs, song, lieder, lied, hardstyle*, hardtekk*, uptempo*, genre*, musikrichtung*, slap house", some: "tracks, titel", when: (q) => (says(q, /\b(welche|was fuer) (\w+ )?(musik|songs|lieder|titel)\b|\bwas spiel\w*/) ? 6 : 0) + (says(q, SONG) && says(q, /\b(setlist\w*|tour|konzert\w*|live|auftritt\w*)\b/) ? 20 : 0),
    answer: () => ({ text: ["Auf der Setlist stehen elf Songs, von Slap House über Hardstyle bis Uptempo."], links: [["Zur Setlist", "/#setlist"]], chips: ["Mit wem hat ZAEVEN schon zusammengearbeitet?"] }) },

  // ---- around the tour
  { id: "giveaway", strong: "*gewinn*, gewonnen, *verlos*, auslos*, ausgelost, golden*, heiligabend*, teilnahmebeding*, teilnehmen, teilnahme, mitmachen, *einsendeschluss*, teilnahmeschluss*", some: "iphone*, geburtstag*",
    when: (q) => (q.has("*gewinn*, gewonnen, *verlos*, auslos*, ausgelost") || (q.has("golden*") && q.has(TICKETS)) ? 8 : 0) + (q.has("iphone*") && !q.has(`${TICKETS}, *huelle*, *pay, wallet, qr`) ? 5 : 0) + (says(q, /\b3 ?000\b|\bwann (hat|hast|ist)\b.*\bgeburtstag\b|\bwie alt wir(d|st)\b/) ? 12 : 0),
    answer: (q, c) => (q.has("golden*, heiligabend*, weihnacht*") ? christmasGiveaway() : birthdayGiveaway(q, c)) },
  { id: "newsletter", strong: "newsletter*, abonn*, rundmail*", some: "abmelden, anmelden, abbestellen", when: (q) => (q.has("newsletter*") ? 8 : says(q, /\bkeine email mehr\b|\bemail\b.*\b(abmelden|abbestellen)\b/) ? 12 : 0),
    answer: (q) => {
      if (says(q, /\b(abmeld\w*|melde .*\bab|abbestell\w*|kuendig\w*|loswerden|keine email mehr|austragen)\b/)) return { text: ["Unten in jeder Newsletter-Mail steht ein Link zum Abmelden. Klick ihn an und bestätige es, dann löschen wir deine Adresse sofort."], form: form("Newsletter abmelden", "Welche E-Mail-Adresse sollen wir austragen?") };
      if (says(q, MISSING)) return { text: ["Die Bestätigungsmail kommt sofort nach der Anmeldung. Schau bitte im Spam-Ordner nach und prüf, ob deine Adresse richtig geschrieben war. Sonst melde dich einfach noch einmal an."], links: [NEWS], form: form("Newsletter", "Mit welcher E-Mail-Adresse hast du dich angemeldet?") };
      return { text: ["Im Tour-Newsletter bekommst du jeden Freitag eine neue Info zur Tour. Nach der Anmeldung kommt eine Mail: einmal bestätigen, dann bist du dabei."], links: [NEWS] };
    } },
  { id: "collabs", strong: "kollab*, collab*, zusammengearbeitet, zusammenarbeit*, welllo*, wello*, *feature*, feat, leerlauf*, spieluhr*, *lyric*",
    when: (q) => (says(q, /\bmit wem\b|\bwell?lo\b/) || says(q, SONG) ? 8 : 0) + (says(q, /\b(wer|wem)\b.*\b(beats?|\w*videos?)\b|\b(beats?|\w*videos?)\b.*\b(wem|selbst|selber)\b/) && !says(q, FOR_ME) ? 12 : 0),
    answer: () => ({ text: ["ZAEVEN hat zum Beispiel mit WELLLO gearbeitet: Die Beats und die Lyric Videos zu „Leerlauf“, „Alles fällt“, „Einsam wach“ und „Spieluhr“ sind von ZAEVEN. Ausschnitte siehst du auf der Startseite."], links: [["Zu den Kollabos", "/#kollabos"]], chips: ["Ich will einen eigenen Song machen"] }) },
  { id: "production", strong: PRODUCT, some: "song, musik, label, release*, aufnahme*, rapper*, saenger*",
    when: (q) => (says(q, /\b(song|songs|lied|musik|track|stimme)\b.*\b(mach\w*|aufnehm\w*|aufnimmt|\w*misch\w*|mix\w*|master\w*|produzier\w*|veroeffentlich\w*)\b/) ? 9 : 0) + (q.has(`${PRODUCT}, song, songs, lied, track`) && q.has(PRICE) ? 9 : 0) + (q.has("*musikpaket*, *produktion*, *package*") && (q.minor || says(q, /\b(wie lange|raten\w*|rechte)\b/)) ? 9 : 0) + (says(q, /\brechte?\b.*\b(song|songs|musik|beat|track)\b/) ? 12 : 0) + (videoWish(q) ? 14 : 0),
    answer: (q) => {
      const page = "/music-production.html";
      const links = [["Pakete ansehen", `${page}#pakete`], ["Anfrage stellen", `${page}#anfrage`]];
      if (videoWish(q)) return { text: ["Videos gehören zu keinem unserer Pakete. Schreib dem Team, was du vorhast, dann bekommst du eine Antwort per E-Mail."], links: [["Beispiele ansehen", "/#kollabos"], links[0]], form: form("Video", "Zu welchem Song, und wo soll das Video laufen?") };
      if (q.minor || says(q, /\b(minderjaehrig|unter 18)\b/)) return { text: ["Unter 18 kannst du nicht direkt buchen, aber kostenlos anfragen. Deine Eltern stimmen zu und unterschreiben den Vertrag mit."], links: [links[1]] };
      if (q.has("demo, demos")) return { text: [`Demos nimmt ${TOUR.label} über die Anfrage an. Schreib kurz, was du vorhast, und setz einen Link zum Song dazu.`], links: [links[1]] };
      if (says(q, /\brechte?\b/)) return { text: ["Wer welche Rechte am Song bekommt, steht im Produktionsvertrag. Den bekommst du, bevor die Produktion losgeht."], links: [["AGB Musikproduktion", "/agb-produktion.html"], links[1]] };
      if (says(q, /\bwie lange\b/)) return { text: ["Den Zeitplan stimmen wir mit dir ab, er hängt vom Paket und von deinem Projekt ab. Schreib am besten in die Anfrage, bis wann du fertig sein möchtest."], links };
      if (says(q, /\b(ablauf|laeuft|ablaufen|funktioniert|vorgehen)\b/)) return { text: ["Du buchst ein Paket direkt oder fragst erst kostenlos an. Dann klären wir die Details per E-Mail, du bekommst den Produktionsvertrag, und es geht los.", "Unter 18? Dann nimm die Anfrage: Deine Eltern unterschreiben mit."], links };
      // "Was kostet ein Beat?": only the packages whose name fits
      const wanted = PACKAGES.filter((p) => plain(p.name).split(" ").some((w) => w.length > 3 && !/^(production|package|full|artist)$/.test(w) && q.words.some((x) => x.startsWith(w.slice(0, 6)))));
      return {
        text: [wanted.length && wanted.length < PACKAGES.length ? "Das passt dazu:" : `${TOUR.label}, das Label von ZAEVEN, produziert deinen Song. Es gibt ${word(PACKAGES.length)} Pakete. Du kannst direkt buchen oder erst kostenlos anfragen.`],
        list: (wanted.length ? wanted : PACKAGES).map((p) => [p.name, euro(p.price)]), links, chips: ["Wie läuft eine Produktion ab?"],
      };
    } },
  { id: "merch", strong: "merch*, *shirt*, hoodie*, pulli*, pullover*, handyhuelle*, fanartikel*, poster*, muetze*, fanshop*", when: (q) => (q.has("merch*, *shirt*, hoodie*, handyhuelle*") ? 4 : 0),
    answer: () => {
      const url = merchUrl();
      return url ? { text: ["Shirts, Hoodies, Handyhüllen und mehr gibt es im Merch-Shop. Er läuft über Shopify, du bezahlst dort getrennt von deinen Tickets."], links: [["Zum Merch-Shop", url]] }
        : { text: ["Merch gibt es hier im Moment noch nicht. Sobald der Merch-Shop offen ist, findest du ihn oben im Menü."], links: [NEWS], chips: TOUR.fanbox ? ["Was ist die Fanbox?"] : [] };
    } },
  { id: "fanbox", solo: true, strong: "fanbox*", when: (q) => (says(q, /\bfan ?box\w*|\bbox\b/) ? 20 : 0),
    answer: () => (TOUR.fanbox
      ? { text: [`Vielleicht gibt es bald die ${TOUR.fanbox}, limitiert auf der Tour. Kaufen kannst du sie noch nicht. Inhalt, Preis und Termin kenne ich auch noch nicht.`, "Sobald es Neues gibt, steht es auf der Startseite und im Tour-Newsletter."], links: [["Zur Fanbox", "/#fanbox"], NEWS] }
      : { text: ["Eine Fanbox ist im Moment nicht angekündigt."], links: [NEWS] }) },
  { id: "booking", strong: "booking*, promo, presse*, interview*, *akkredit*, *sponsor*, gaesteliste*, promo pool, bemuster*, kooperation*, *management*, radio*, zeitung*, magazin*, journalist*, reporter*, redaktion*, podcast*, berichten", some: "auftritt*, auflegen",
    when: (q) => (says(q, /\bzaeven\b.*\b(buchen|auftreten|auflegen|engagieren|einladen)\b|\b(auf|bei|fuer) (mein\w*|unser\w*|eine\w*) (party|feier|event|hochzeit|geburtstag|club|festival|veranstaltung|abiball)\b|\bdjs?\b|\bpartner (werden|sein)\b|\b(wir sind|bin) (ein\w* )?(club|agentur|festival|verein|schule|label|radio|band|dj|veranstalter)\b|\b(feature|collab\w*|kollab\w*|zusammenarbeiten)\b.*\b(haben|machen|mit (dir|euch|ihm|zaeven))\b/) ? 10 : 0),
    answer: () => ({ text: ["Booking, Presse, DJ-Promo und Kooperationen klärt das Team direkt. Schreib kurz, wer du bist und worum es geht."], form: form("Booking, Presse oder Kooperation", "Wer bist du, worum geht es, und gibt es schon einen Termin?", true) }) },
  { id: "jobs", strong: "job, jobs, praktik*, bewerb*, ehrenamt*, aushilfe*, nebenjob*, ordner, security", some: "helfer, arbeiten", when: (q) => (says(q, /\b(bei euch|fuer euch|mit euch) arbeiten\b|\bsucht ihr\b/) ? 6 : 0),
    answer: () => ({ text: ["Ob gerade jemand gesucht wird, weiß ich nicht. Schreib dem Team kurz, wer du bist und was du machen möchtest."], form: form("Mitarbeiten", "Wer bist du, und was möchtest du machen?") }) },
  { id: "private", when: (q) => (says(q, /\b(wie alt ist|wo wohnt|freundin|verheiratet|single|(echter|richtiger) name|heisst .*richtig)\b/) && q.has("zaeven, jason, er, du, dein, deine") ? 12 : 0), answer: () => ({ text: ["Private Fragen beantworte ich nicht. Frag mich lieber etwas zur Tour."], chips: ["Alle Tourdaten", "Welche Songs spielt ZAEVEN?"] }) },
  { id: "who", strong: "biografie*, jason remix, aussprache, aussprechen, ausgesprochen", when: (q) => (says(q, /\bwer ist (\w+ )?zaeven\b|\bueber zaeven\b|\bspricht\b.*\baus\b/) ? 9 : q.text === "zaeven" ? 5 : 0),
    answer: (q) => {
      const [first, last] = [TOUR.shows[0], TOUR.shows.at(-1)];
      if (says(q, /\b(aussp\w*|ausgesp\w*|spricht)\b/)) return { text: ["Man sagt „Säwen“, mit weichem S wie in „Sonne“."], chips: ["Wer ist ZAEVEN?"] };
      return { text: [`Aus Jason Remix wurde ZAEVEN. 2027 geht es zum ersten Mal auf Tour, vom ${formatDate(first.date).short} in ${first.city} bis ${formatDate(last.date).short} in ${last.city}.`], links: [["Mehr über ZAEVEN", "/#story"]], chips: ["Welche Songs spielt ZAEVEN?", "Mit wem hat ZAEVEN schon zusammengearbeitet?"] };
    } },
  { id: "organizer", when: (q) => (says(q, /\bwer (steckt|veranstaltet|organisiert|betreibt|macht) |\bsummer records\b|\bveranstalter\b|\banschrift\b/) ? 7 : says(q, /\bvorbeikommen\b|\b(adresse|anschrift)\b.*\b(buero|firma|label|veranstalter|euch|summer)\b/) ? 12 : 0),
    answer: () => ({ text: [`${TOUR.label} ist das Label von ZAEVEN und veranstaltet die Tour. Alle Angaben stehen im Impressum.`], links: [["Impressum", "/impressum.html"], ["Music Production", "/music-production.html"]] }) },
  { id: "partners", strong: "nordvpn*, pick em, pickem*, partner, partnern", answer: () => ({ text: ["NordVPN und pick’em sind Partner von ZAEVEN."], links: [["Zu den Partnern", "/#partner"]] }) },
  { id: "social", when: (q) => (says(q, WHOLE) ? 12 : 0) + (isOut(q) || (says(q, SONG) && says(q, HEAR)) ? 20 : 0) + (q.has("insta*, tiktok*, youtube*, spotify*, facebook*, social*, kanal*, soundcloud*, discord*, twitch*, snapchat*") ? 6 : says(q, /\b(hoeren|anhoeren|streamen|download\w*|herunterladen|runterladen)\b/) ? 7 : 0),
    answer: (q) => {
      const names = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", spotify: "Spotify" };
      const links = Object.entries(TOUR.social).filter(([, url]) => url).map(([k, url]) => [names[k] ?? k, url]);
      if (links.length) return { text: ["Hier geht es zu den offiziellen Kanälen."], links };
      if (says(q, WHOLE) || isOut(q)) return { text: ["Songs und Videos gibt es hier nur als Ausschnitt. Links zu den ganzen Songs haben wir noch nicht."], links: [["Zu den Kollabos", "/#kollabos"]] };
      if (says(q, HEAR)) return { text: ["Links zu den Songs gibt es hier noch nicht. Ausschnitte kannst du dir auf der Startseite bei den Kollabos ansehen."], links: [["Zu den Kollabos", "/#kollabos"], ["Zur Setlist", "/#setlist"]] };
      return { text: ["Die offiziellen Kanäle sind hier noch nicht verlinkt. Achtung: Tickets gibt es dort nirgends, nur auf zaeven.eu."], chips: ["Ist das hier die echte Seite?"] };
    } },
  { id: "legal", strong: "datenschutz*, impressum*, agb*, dsgvo*, cookie*, geschaeftsbedingungen", when: (q) => (says(q, /\bdaten\b.*\bloesch\w*|\bloesch\w*\b.*\bdaten\b|\bmeine daten\b/) ? 9 : 0),
    answer: (q) => {
      const links = [["Datenschutz", "/datenschutz.html"], ["Ticket-AGB", "/agb.html"], ["Impressum", "/impressum.html"]];
      if (says(q, /\bdaten\b/)) return { text: ["Welche Daten wir speichern und wie lange, steht in der Datenschutzerklärung. Sollen wir deine löschen, schreib dem Team."], links, form: form("Datenschutz", "Um welche E-Mail-Adresse geht es?") };
      return { text: ["Das findest du hier:"], links };
    } },

  // ---- people and small talk
  { id: "team", strong: "mensch*, mitarbeiter*, team, ansprechpartner*, kontakt*, *telefon*, anrufen, ruf mich, hotline*, whatsapp*, beschwer*, kundenservice, kundendienst, kundensupport, erreich*, reklam*, nummer, anwalt*, verbraucherzentrale*, polizei*", some: "support, email*, schreiben, schreibt, sprechen",
    when: (q) => (says(q, /\bemail ?adresse|\becht\w* (person|mensch\w*)|\bans team\b/) ? 9 : 0),
    answer: (q) => ({ text: [`${q.has("*telefon*, anrufen, ruf mich, hotline*, whatsapp*, nummer") ? "Eine Telefonnummer gibt es hier nicht. " : ""}Schreib uns hier, die Antwort kommt per E-Mail. Oder direkt an info@zaeven.eu.`], form: form("Nachricht aus dem Chat", "", true) }) },
  { id: "waiting", when: (q) => (says(q, /\bantwort(et|en)?\b/) && says(q, /\b(wann|wie lange|wie schnell|keiner|niemand|keine|warte|noch nicht|nie)\b/) ? 12 : 0),
    answer: () => ({ text: ["Wann genau das Team antwortet, kann ich dir nicht sagen. Schau auch im Spam-Ordner nach, manchmal landet die Antwort dort.", "Wartest du schon länger? Dann schreib gern noch einmal."], form: form("Ich warte auf eine Antwort", "Wann hast du geschrieben, und worum ging es?") }) },
  { id: "bot", solo: true, when: (q) => (says(q, /\b(bist|seid) (du|ihr)\b.*\b(bot|ki|ai|mensch|echt|roboter|programm|computer|maschine|real)\b|\bwer bist du\b|\bwie heisst du\b|\bchatgpt\b|\bwas kannst du\b|\bist das (hier )?(ein |eine )?(ki|ai|bot|roboter|mensch)\b|\bdich programmiert\b/) ? 14 : 0),
    answer: () => ({ text: ["Ich bin der Support-Bot von ZAEVEN, ein Programm und kein Mensch. Ich kenne Preise, Termine und Regeln. Alles andere geht ans Team."], chips: ["Was kosten die Tickets?", "Alle Tourdaten", TEAM] }) },
  { id: "english", solo: true, when: (q) => ((q.text.match(/\b(the|how|much|what|where|when|are|do|you|speak|english|can|buy|my|have|received|i|please|does|cost|is|get|would|like|to)\b/g) ?? []).length > 2 && !says(q, /\b(der|die|das|ist|ich|und|wie|was|wann|wo|nicht|ein|eine|kann|mein)\b/) ? 14 : q.text === "english" ? 5 : 0),
    answer: () => ({ text: ["Sorry, I only speak German. You can write to our team here, the answer comes by e-mail."], form: form("Question in English", "", true) }) },
  { id: "help", some: "hilfe, helfen, frage, fragen, problem*, hilf", when: (q) => (says(q, /^(was|hae|wie|wie bitte|warum|wieso|test|info|infos)$/) ? 5 : says(q, /\b(problem\w*|frage\w*)\b.*\b(zu|wegen|zum|zur|mit|bei) (\w+ )?(bestellung|tickets?|karten?)$/) ? 12 : says(q, /\bfrage\w*\b.*\b(zu|wegen|zum|zur)\b/) ? 5 : 0),
    answer: (q, c) => ({ text: ["Klar. Worum geht es?"], chips: suggestions(q.has(TICKETS) ? { ...c, page: "/danke.html" } : c) }) },
  { id: "unhappy", when: (q) => (says(q, /\b(scheiss\w*|dumm\w*|bloed\w*|nutzlos|kacke|idiot\w*|fick\w*|arsch\w*|hurensohn|schlechter bot|verstehst (du )?(mich|es|gar)|hilft (mir )?(nicht|nix|nichts)|meine? ich nicht|falsche antwort|stimmt nicht|unsinn|quatsch|bringt nichts)\b/) ? 7 : says(q, /\b(seid|bist|sind)( \w+)? (betrueger\w*|abzocker\w*|verbrecher\w*|diebe)\b|\bzeige euch an\b/) ? 16 : 0), answer: () => ({ text: ["Das hat dir nicht geholfen, tut mir leid. Schreib es dem Team, dort liest es ein Mensch."], form: form("Nachricht aus dem Chat", "", true) }) },
  { id: "praise", when: (q) => (says(q, /\b(liebe|feier\w*|beste\w*|geil\w*|krass\w*|mega|hammer|freue? mich|fan)\b/) && q.has("zaeven, tour, dich, seite, website, musik, song, songs, konzert, bin, euch, drauf, darauf") ? 5 : 0), answer: () => ({ text: ["Das hören wir gern! Sehen wir uns auf der Tour?"], chips: ["Alle Tourdaten", "Was ist im VIP-Ticket?"] }) },
  { id: "wishes", when: (q) => (q.words.length < 9 && says(q, /\b(alles (gute|liebe)|glueckwunsch|happy (birthday|bday))\b/) ? 14 : q.words.length < 9 && says(q, /\b(frohe\w*|schoene\w*|froehliche\w*|besinnliche\w*) (weihnacht\w*|feiertag\w*|fest\w*|ostern|neue\w* jahr|neues)\b|\bguten rutsch\b|\b(merry|happy) \w+/) ? 12 : 0),
    answer: (q) => ({ text: [says(q, /\b(alles (gute|liebe)|glueckwunsch|birthday|bday)\b/) ? "Danke für die Glückwünsche!" : "Danke, das wünschen wir dir auch!"], chips: ["Alle Tourdaten", "Was kosten die Tickets?"] }) },
  { id: "thanks", when: (q) => (q.words.length < 6 && says(q, /\b(dank\w*|thx|merci|super|perfekt|top|alles klar|ok|okay|cool|egal)\b/) ? 4 : 0), answer: () => ({ text: ["Gern! Wenn noch etwas ist, schreib mir einfach."] }) },
  { id: "bye", when: (q) => (says(q, /\b(tschuess\w*|tschau|ciao|bye|bis bald|bis dann|auf wiedersehen|gute nacht|schoenen (tag|abend))\b/) ? 5 : 0), answer: () => ({ text: ["Bis dann! Wir sehen uns auf der Tour."] }) },
  { id: "hello", when: (q) => (says(q, /^(hallo\w*|hi|hey\w*|hei|moin\w*|servus|na|gruess\w*|guten (tag|abend|morgen)|yo|tach|huhu|hello|bonjour|ciao|wie geht es( dir)?|was geht)\b/) && q.words.length < 5 ? 4 : says(q, /\b(jemand|keiner|niemand|noch) da$/) && q.words.length < 6 ? 4 : 0), answer: (q, c) => ({ text: ["Hi! Wobei kann ich dir helfen?"], chips: suggestions(c) }) },
];
const byId = (id) => TOPICS.find((t) => t.id === id);

learn([
  ...TOPICS.flatMap((t) => [t.strong, t.some].filter(Boolean)),
  // words the combinations above look for
  "bekommen, angekommen, erhalten, bestaetigung*, bezahlen, funktioniert, abgelehnt, warenkorb, geoeffnet, naechste*, tickets, ticket, bestellt, gekauft, bezahlt, gezahlt, gebucht, belastet, verkaufen, konzert*, musik, zaeven, ungueltig, abgebucht, doppelt, zweimal, verloren, geloescht, verschwunden, wechseln, ausgelost, geschrieben, angeboten, schenken, antwort*, danke, fehler, stehplatz, september, oktober, august",
]);

// ------------------------------------------------------------------ answering
// What the bot suggests first, depending on the page and the date.
export function suggestions({ now = Date.now(), page = "/" } = {}) {
  if (MUSIC.test(page)) return ["Was kosten die Pakete?", "Wie läuft eine Produktion ab?", "Mit wem hat ZAEVEN schon zusammengearbeitet?", "Wie widerrufe ich mein Musikpaket?", TEAM];
  if (/danke|ticket/.test(page)) return ["Ich habe mein Ticket nicht bekommen", "Muss ich das Ticket ausdrucken?", "Darf ich mein Ticket weitergeben?", "Kann ich mein Ticket zurückgeben?", TEAM];
  if (/newsletter/.test(page)) return ["Ich habe keine Bestätigungsmail vom Newsletter bekommen", "Wie melde ich mich vom Newsletter ab?", "Alle Tourdaten", TEAM];
  const special = specialRuns({ now }) ? [`Was ist das ${TOUR.special.name}?`] : [];
  if (isGoldTime(now)) special.push(yearPhase(now) === "over" ? "Kann ich den Countdown noch einmal sehen?" : "Wann ist der Countdown?");
  const phase = giveawayPhase(now, TOUR.birthday);
  const giveaway = phase === "open" ? ["Wie funktioniert das Gewinnspiel?"] : [];
  if (GIVEAWAY_PAGE.test(page)) return [...giveaway, ...(phase === "drawn" ? ["Ich habe gewonnen"] : ["Wann ist die Auslosung?", "Wann bekomme ich das iPhone?"]), "Was kosten die Tickets?", TEAM];
  return ["Was kosten die Tickets?", "Alle Tourdaten", "Was ist im VIP-Ticket?", ...special, ...giveaway, "Ich habe mein Ticket nicht bekommen", TEAM];
}

const MUSIC = /production|produktion|buchung|anfrage|widerruf/;
export const greeting = (c = {}) => ({ text: [`Hi! Ich bin der Support-Bot von ZAEVEN. Frag mich etwas zu ${MUSIC.test(c.page) ? "den Musikpaketen, zu Tickets oder Terminen" : "Tickets, Terminen oder VIP"}. Weiß ich nicht weiter, kannst du direkt dem Team schreiben.`], chips: suggestions(c) });

function rank(q) {
  const points = (t) => (t.strong ? 5 * Math.min(2, q.count(t.strong)) : 0) + (t.some ? 3 * Math.min(2, q.count(t.some)) : 0) + (t.when?.(q) ?? 0);
  return TOPICS.map((topic) => ({ topic, score: points(topic) })).filter((r) => r.score > 2).sort((a, b) => b.score - a.score)[0];
}

// Takes the question as it stands. Corrects typos only where that makes it clearly easier to understand.
function understand(message) {
  const [as, fixed] = [read(message), read(message, true)];
  const [a, b] = [rank(as), rank(fixed)];
  const gain = (b?.score ?? 0) - (a?.score ?? 2) + (fixed.cities.length > as.cities.length ? 3 : 0);
  return b && gain > 2 ? { q: fixed, ...b } : { q: as, ...a };
}

// "Wann ist Berlin und was kostet das?": two questions, two answers
function split(message, whole) {
  const alone = (q) => q.words.some((w) => !/^(\d+|x|mal|in|fuer|vip|steh\w*|\w*tickets?|karten?|ein\w?\w?|zwei|drei|vier|fuenf)$/.test(w) && !q.cities.some((s) => plain(s.city).startsWith(w)));
  const parts = String(message).split(/[?!.]+|\bund\b|\baußerdem\b/i)
    .map((part) => { const p = understand(part); return p.topic || whole.cat !== "vip" ? p : understand(`vip ${part}`); }) // "Was kostet VIP und was ist da drin?"
    .filter((p) => p.score > 4 && !p.topic.solo && alone(p.q));
  const two = parts.filter((p, i) => parts.findIndex((x) => x.topic === p.topic) === i).slice(0, 2);
  return two.length === 2 ? two.map((p) => ({ ...p, q: { ...p.q, cities: p.q.cities.length ? p.q.cities : whole.cities } })) : null;
}

// "Ja, bitte" and "Da ist auch nichts" after an answer that names the team: the form opens
const YES = /^(ja|jo|jep|jup|gerne?|klar|yes|bitte|ja bitte|mach das|ja gerne?|ja mach( das)?)$/;
const STUCK = /^(nein|ne|nee|noe) \w+|\b(immer noch|da ist (auch )?nicht|trotzdem nicht|geht (auch |weiterhin )?nicht|hilft (auch )?nicht|(habe ich|schon) (schon |alles )?(gemacht|versucht|probiert|geschaut|geguckt|nachgesehen))/;

// c: { now, availability, page, last }. `last` is what the previous answer gave back, so that "und in Hamburg?" works.
// Gives back { ids, text: […], list: [[left, right], …], links: [[label, address], …], chips: […], form: { topic, hint, open }, last }.
export function reply(message, context = {}) {
  const c = { now: Date.now(), availability: null, page: "/", ...context };
  const last = c.last ?? {};
  const best = understand(message);
  const { q } = best;
  const only = (id) => [{ topic: byId(id), q }];

  let hits = best.topic ? [best] : [];
  if (!q.words.length) hits = only(/\?/.test(message) ? "help" : "thanks"); // only signs or an emoji
  else if (says(q, YES)) hits = only(last.misses || last.form ? "team" : "help");
  else if (last.form && !best.topic?.solo && says(q, STUCK)) hits = only("team");
  else if (says(q, /^(nein|ne|nee|noe|nope|no|nein danke)$/)) hits = only("thanks");
  else if (best.topic && !best.topic.solo && !(best.topic.id === "production" && q.minor)) hits = split(message, q) ?? hits;

  // "Und in Hamburg?" after a question about prices, "Und wann ist Einlass?" after one about Berlin
  const more = says(q, /^(und|auch|oder)\b/);
  if (more && last.topic && (q.cities.length || q.elsewhere || q.cat || q.order.length) && !(best.score > 5)) hits = only(q.elsewhere ? "dates" : last.topic);
  for (const h of hits) if (!h.q.cities.length && !h.q.elsewhere && last.cities?.length && !says(q, /\b(erste|naechste|letzte|alle|andere)\w*\b/) && (more || h.topic.id === "venue" || says(q, /\b(da|dort|dafuer|dahin)\b|\b(das|es)$/))) h.q = { ...h.q, cities: TOUR.shows.filter((s) => last.cities.includes(s.id)) };

  hits = hits.map((h) => (["voucher", "production", "transfer", "buy", "program"].includes(h.topic.id) && meansPrize(h.q, c, last) ? { ...h, topic: byId("giveaway") } : h))
    .filter((h, i, list) => list.findIndex((x) => x.topic === h.topic) === i);

  if (!hits.length) {
    const misses = (last.misses ?? 0) + 1;
    if (misses > 1 || q.words.length > 30) return { ids: ["unknown"], text: ["Da muss ein Mensch ran. Schick die Frage ans Team, die Antwort kommt per E-Mail."], links: [], chips: [], form: form("Frage aus dem Chat", "", true), last: { ...last, form: undefined, misses } };
    return { ids: ["unknown"], text: ["Das habe ich nicht verstanden. Frag mich mit anderen Worten, tipp auf einen Vorschlag oder schreib dem Team."], links: [], chips: suggestions(c), last: { ...last, form: undefined, misses } };
  }

  const answers = hits.map((h) => (h.topic.id === "team" && last.form && !best.topic?.solo && (says(q, YES) || says(q, STUCK))
    ? { text: ["Dann schaut das Team nach. Die Antwort kommt per E-Mail."], form: { ...last.form, open: true } } : h.topic.answer(h.q, c)));
  const all = (key) => answers.flatMap((a) => a[key] ?? []);
  const unique = (list, name) => list.filter((x, i) => list.findIndex((y) => name(y) === name(x)) === i);
  const [topic, cities] = [hits.at(-1).topic.id, hits.find((h) => h.q.cities.length)?.q.cities];
  return {
    ids: hits.map((h) => h.topic.id), text: all("text"), list: all("list"), links: unique(all("links"), (l) => l[1]).slice(0, 3),
    chips: unique(all("chips"), (x) => x).slice(0, 7), form: answers.map((a) => a.form).find(Boolean),
    last: { form: answers.map((a) => a.form).find((f) => f && !f.open), topic: ["price", "dates", "buy", "venue", "vip"].includes(topic) ? topic : last.topic, cities: cities?.map((s) => s.id) ?? last.cities, prizes: topic === "giveaway", misses: 0 },
  };
}
