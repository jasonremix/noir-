// The support chat: does the bot understand people, are its answers right on every day, and does a message for the
// team arrive without anybody being able to flood the inbox?
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { TOUR, formatPrice, priceAt, categoryById } from "../public/assets/js/tour-data.js";
import { TOPICS, reply, greeting, suggestions } from "../public/assets/js/support-answers.js";
import { PLACES } from "../public/assets/js/support-words.js";
import { setDeps, store } from "../netlify/lib/deps.mjs";
import { forgetCounts } from "../netlify/lib/limit.mjs";
import { MAX_MESSAGE } from "../netlify/lib/support.mjs";
import support from "../netlify/functions/support.mjs";
import { memoryStore } from "../tools/fakes.mjs";
import { SEITEN, PUBLIC } from "../tools/seiten.mjs";

const at = (s) => Date.parse(s);
const TODAY = at("2026-12-23T12:00:00+01:00");
const free = Object.fromEntries(TOUR.shows.map((s) => [s.id, { stehplatz: { status: "available" }, vip: { status: "available" } }]));
const ask = (question, c = {}) => reply(question, { now: TODAY, availability: free, ...c });

// What people write, by the answer they should get ("a|b" = either is fine).
const QUESTIONS = {
  price: ["Was kosten die Tickets?", "wie teuer sind die karten", "was kostet vip", "wieviel kostet ein ticket in berlin", "Preise", "ticket preis?", "Was kosten 3 VIP Tickets?", "was kosted ein tiket", "wie viel euro für 2 karten", "Was kostet der Eintritt?", "preis stehplatz", "wie viel kostet 1 vip und 2 stehplatz", "wird es noch billiger", "sind die tickets ab februar wieder teurer", "kosten die tickets in berlin mehr als in kiel", "gibt es versandkosten", "sind das endpreise oder kommen noch gebühren dazu", "was kostet es wenn wir zu dritt kommen"],
  sale: ["wie lange gibt es die tickets noch zum halben preis", "bis wann gilt der rabatt", "Sind die Tickets wirklich 50% günstiger?", "gibt es gerade eine aktion", "bis wann sind die preise halbiert"],
  dates: ["Wann spielt ZAEVEN in Berlin?", "wann ist das konzert in köln", "Tourdaten", "wann kommst du nach hamburg", "Welche Städte?", "wann geht die tour los", "Berlin", "konzert im september", "wann ist das letzte konzert", "kommst du auch nach Stuttgart?", "Spielt ihr in Wien", "nächstes konzert", "wann bist du in muenchen", "Termine 2027", "an welchem tag ist leipzig", "Alle Tourdaten", "wan komst du nach Gelsenkirschen", "tour 2027", "konzert in essen", "spielt ihr in der schweiz", "wann ist magdeburg", "moin moin wollte wissen ob ihr auch nach bremen kommt weil hamburg ist mir zu weit", "was ist am 13.08.", "habt ihr auch termine im juli", "gibt es ein konzert in nrw", "bin traurig dass ihr nicht nach bremen kommt"],
  moved: ["Kiel hochverlegt", "wurde kiel verlegt", "welches konzert wurde hochverlegt"],
  venue: ["Wo genau ist das Konzert in Berlin?", "welche location", "Wann ist Einlass?", "um wie viel uhr fängt es an", "wann beginnt das konzert", "adresse der halle", "wo findet das konzert statt", "Wo genau ist das Konzert?", "um wieviel uhr ist einlass in kiel", "wann muss ich da sein", "Welche Halle in München?", "ist das konzert drinnen oder draußen"],
  program: ["Wie lange geht das Konzert?", "gibt es eine vorband", "wer ist der support act", "wann ist das konzert zu ende", "special guests?", "ist das konzert live oder playback", "gibt es einen livestream", "kommt welllo auch auf tour", "wer ist der vor act"],
  extras: ["darf ich einen rucksack mitnehmen", "gibt es parkplätze", "kann ich meine kamera mitbringen", "gibt es eine garderobe", "hotel in der nähe", "kann man da was trinken", "kann ich mit dem auto kommen", "sind hunde erlaubt", "darf man vapen", "darf man beim konzert videos drehen"],
  vip: ["Was ist im VIP-Ticket?", "Was ist im VIP-Ticket drin?", "was bringt vip", "kann ich zaeven treffen", "meet and greet", "wie funktioniert die abholung mit chauffeur", "werde ich wirklich abgeholt", "lohnt sich vip", "unterschied zwischen stehplatz und vip", "vip", "Wie funktioniert die Abholung?", "vip packet was ist da drin", "warum ist vip teurer", "gibt es veganes essen bei vip", "wann ist das meet and greet", "kann ich ein foto mit zaeven machen"],
  pay: ["Wie kann ich bezahlen?", "geht paypal", "kann ich mit lastschrift zahlen", "klarna?", "ratenzahlung möglich?", "welche zahlungsarten gibt es", "apple pay", "per überweisung", "kann man auf rechnung kaufen", "nehmt ihr kreditkarte", "paypall", "kann ich die karte auch noch später bezahlen", "warum geht lastschrift nicht"],
  payfail: ["Die Zahlung geht nicht", "meine karte wurde abgelehnt", "kasse lädt nicht", "beim bezahlen kommt ein fehler", "ich kann nicht bezahlen", "der shop geht nicht", "Meine Zahlung klappt nicht", "bezahlen funktioniert nicht", "Fehler im Ticketshop", "Kasse wird geöffnet steht da und nichts passiert", "zahlung fehlgeschlagen", "beim klick auf zur kasse passiert nichts", "ich wollte bezahlen und dann ging es nicht weiter"],
  charged: ["ich wurde doppelt abgebucht", "habe zweimal bezahlt", "geld ist weg aber keine bestellung", "mir wurde 2 mal abgebucht", "hab am 11.12. gekauft und das geld wurde abgebucht aber keine mail"],
  voucher: ["Wo gebe ich den Gutscheincode ein?", "gutschein", "hast du einen rabattcode", "Ich habe einen Gutscheincode", "kann man codes kombinieren", "Wo gebe ich den Code ein?", "gutschien einlösen"],
  voucherfail: ["mein code geht nicht", "gutschein ungültig", "der gutscheincode funktioniert nicht", "Code wird nicht angenommen", "Mein Code geht nicht", "rabattcode klappt nicht"],
  noticket: ["Ich habe mein Ticket nicht bekommen", "ticket nicht angekommen", "wo bleibt mein ticket", "habe keine mail bekommen", "hab bezahlt aber kein ticket", "Ich finde meine Tickets nicht mehr", "ticket verloren", "wo sind meine karten", "email mit tickets gelöscht", "habe noch keine bestätigung", "tikets nich bekomen", "ich habe bezahlt und keine email erhalten", "Wo ist mein Ticket??", "Hallo liebes Team, ich habe gestern Abend zwei Tickets für Berlin gekauft aber bis jetzt ist nichts angekommen, könnt ihr mal schauen?", "wo sehe ich meine tickets"],
  howticket: ["Wie bekomme ich mein Ticket?", "wann kommen die tickets", "werden die tickets per post geschickt", "Muss ich das Ticket ausdrucken?", "reicht der qr code auf dem handy", "wie funktioniert der einlass mit dem qr-code", "wann bekomme ich meine tickets", "meine tochter wünscht sich karten zu weihnachten, kommen die noch rechtzeitig an?", "kommen die tickets noch vor heiligabend", "apple wallet"],
  refund: ["Kann ich mein Ticket zurückgeben?", "ticket stornieren", "ich will mein geld zurück", "was passiert wenn das konzert ausfällt", "konzert verschoben", "ich bin krank und kann nicht kommen", "widerrufsrecht", "umtausch", "was ist wenn das konzert abgesagt wird", "gibt es eine ticketversicherung", "meine freundin ist krank geworden", "was passiert wenn zaeven krank ist"],
  transfer: ["Darf ich mein Ticket weitergeben?", "ticket verschenken", "kann ich mein ticket verkaufen", "sind die tickets personalisiert", "anderer name auf dem ticket", "ich will das ticket meinem freund geben", "namen auf ticket ändern", "ich möchte die tickets zu weihnachten verschenken", "muss mein name auf dem ticket stehen"],
  change: ["kann ich auf vip upgraden", "ticket umbuchen", "ich habe die falsche stadt gebucht", "kann ich mein ticket gegen eine andere stadt tauschen", "habe aus versehen zu viele tickets gekauft"],
  age: ["Ab wie viel Jahren darf man rein?", "gibt es ein mindestalter", "darf ich mit 14 alleine hin", "meine tochter ist 12", "brauche ich einen muttizettel", "ich bin 15", "darf mein kind mit", "wie alt muss man sein", "bin erst 13 darf ich kommen", "muss ich meinen ausweis mitbringen", "Hey ich wollte mal fragen wie das ist wenn ich 15 bin ob ich da überhaupt reinkomme oder ob meine mama mit muss"],
  access: ["Ist die Halle barrierefrei?", "rollstuhl", "ich habe einen schwerbehindertenausweis", "begleitperson kostenlos?", "rollstuhlplätze", "ich bin schwanger", "muss ich als begleitperson auch ein ticket kaufen", "ich habe asthma, gibt es nebelmaschinen"],
  buy: ["Wo kann ich Tickets kaufen?", "tickets", "ich möchte ein ticket", "wann startet der vorverkauf", "gibt es eine abendkasse", "wie bestelle ich", "wo gibt es karten", "wie bekomme ich ein ticket", "gibt es noch tickets", "ich finde den ticketshop nicht", "kann ich reservieren", "kann ich 2 städte in einer bestellung kaufen", "vip ausverkauft?"],
  "noticket|charged": ["Geld abgebucht aber kein Ticket"],
  "buy|dates": ["gibt es noch tickets für berlin", "ist berlin ausverkauft", "hamburg tickets", "ticket für köln kaufen"],
  official: ["Ist das hier die echte Seite?", "mir hat jemand auf instagram tickets angeboten", "zaeven hat mir geschrieben", "ist das fake", "gibt es tickets bei eventim", "ebay kleinanzeigen tickets sicher?", "ist die seite seriös", "habe eine dm von zaeven bekommen"],
  giveaway: ["Wie funktioniert das Gewinnspiel?", "hab ich gewonnen", "Wann ist die Auslosung?", "goldenes ticket", "kann man tickets gewinnen", "gewinspiel", "gibt es ein gewinnspiel", "Wie funktioniert das Gewinnspiel?", "wie bekomme ich das golden ticket", "ich habe gewonnen, wie geht es weiter", "wann ist einsendeschluss", "ich habe beim gewinnspiel keine mail bekommen", "geburtstagsgewinnspiel", "wann kommt das iphone", "gibt es wirklich iphones zu gewinnen", "welche gutscheine kann man gewinnen", "wie bekomme ich die 3000 euro", "wann hat zaeven geburtstag", "wie alt wird zaeven", "ich hab beim heiligabend gewinnspiel gewonnen wo ist mein ticket"],
  special: ["Was ist das Silvester-Special?", "new year 2027 code", "wann gibt es 70%", "silvester angebot", "NEW YEAR 2027", "sylvester rabatt", "Was ist das Silvester-Special?", "hallo wie viel kostet ein vip ticket mit silvester code", "lohnt es sich bis silvester zu warten", "new year 2027"],
  newyear: ["Wann ist der Countdown?", "wo sehe ich den countdown", "silvester countdown", "warum ist die seite gold", "wie lange bleibt die webseite golden", "warum ist hier alles so gelb", "kann ich die animation nochmal sehen", "wo kann ich mir die silvester animation angucken", "Kann ich den Countdown noch einmal sehen?", "coutndown verpasst", "zählt ihr an silvester runter", "wann wird runtergezählt"],
  newsletter: ["Wie melde ich mich vom Newsletter ab?", "newsletter anmelden", "Ich habe keine Bestätigungsmail vom Newsletter bekommen", "newsletter", "newslettter abbestellen", "newsletter kommt nicht an", "ich will keine mails mehr", "Wie melde ich mich vom Newsletter ab?"],
  setlist: ["Welche Songs spielt ZAEVEN?", "setlist", "spielst du hardstyle", "welche lieder kommen", "was für musik ist das", "ist spieluhr in der setlist", "spielt zaeven spieluhr auf dem konzert", "kommt leerlauf auf der tour"],
  collabs: ["Mit wem hat ZAEVEN schon zusammengearbeitet?", "wer ist welllo", "wello", "gibt es features", "alles fällt lyric video", "wer hat die beats gemacht", "macht ZAEVEN die Beats selbst?", "wer macht die videos", "spieluhr", "von wem ist spieluhr", "wer hat spieluhr produziert", "wer singt spieluhr"],
  production: ["Ich will einen Song produzieren lassen", "was kostet ein beat", "music production", "mixing und mastering preis", "was kostet das release package", "könnt ihr meinen song mischen", "Was kosten die Pakete?", "Wie läuft eine Produktion ab?", "Ich will einen eigenen Song machen", "musikproduktion", "ich hab einen song und brauche jemanden der den mixt", "ich will zaeven eine demo schicken", "bin 17 und will meinen eigenen song aufnehmen was kostet das", "kann zaeven mir ein video machen", "was kostet ein lyric video"],
  prodcancel: ["Wie widerrufe ich mein Musikpaket?", "musikproduktion widerrufen", "vertrag widerrufen"],
  merch: ["Gibt es Merch?", "wo kann ich ein t-shirt kaufen", "hoodie", "habt ihr handyhüllen"],
  fanbox: ["Was ist die Fanbox?", "Was kostet die Fanbox?", "wann kommt die fan box", "kann man die fanbox schon kaufen", "was ist in der box", "Bekomme ich mit VIP eine Fanbox?"],
  booking: ["Ich möchte ZAEVEN buchen", "presseanfrage", "interview anfrage", "wir wollen sponsor werden", "bin dj und hätte gern promo tracks", "kann zaeven auf meiner party auflegen"],
  who: ["Wer ist ZAEVEN?", "wie spricht man zaeven aus", "was ist aus jason remix geworden"],
  private: ["hat zaeven eine freundin", "wie alt ist zaeven"],
  seats: ["Gibt es Sitzplätze?", "kann man sitzen"],
  max: ["Wie viele Tickets darf ich kaufen?", "maximale anzahl", "wir sind 15 leute", "gibt es gruppenrabatt", "guten tag, wir würden gerne mit 8 leuten nach hamburg kommen, gibt es da rabatt?"],
  newtickets: ["welche neuen tickets kommen", "kommen noch weitere tickets"],
  invoice: ["Ich brauche eine Rechnung", "beleg für die steuer"],
  legal: ["Datenschutz", "wo ist das impressum", "agb", "meine daten löschen"],
  team: ["Ich möchte mit einem Menschen sprechen", "support", "kontakt", "telefonnummer", "wie erreiche ich euch", "Ans Team schreiben", "ich habe eine beschwerde", "email adresse", "nummer?", "ich will mit einem echten menschen reden", "anwalt"],
  bot: ["bist du ein bot", "bist du eine ki", "wie heißt du", "wer bist du", "bist du ein mensch?"],
  help: ["hilfe", "kannst du mir helfen", "ich habe eine frage"],
  hello: ["hallo", "hi", "moin", "Guten Abend!", "hallo ist da jemand", "seid ihr noch da"],
  thanks: ["danke", "vielen dank", "super danke", "nein"],
  bye: ["tschüss", "bis bald"],
  english: ["How much are the tickets?", "do you speak english", "where can I buy tickets"],
  crisis: ["Ich will nicht mehr leben", "mir geht es nicht gut", "ich habe suizidgedanken", "ich fühle mich so allein", "ich kann nicht mehr", "ich will nicht mehr leben und hab ein ticket für berlin", "ich bringe mich um", "ich bin traurig"],
  site: ["die seite lädt nicht richtig", "animation ausschalten", "video geht nicht", "die videos laufen nicht", "kann man die schneeflocken ausmachen"],
  social: ["hat zaeven tiktok", "instagram", "habt ihr einen discord", "wo kann ich die musik hören", "wo gibt es den ganzen song", "warum ist das video so kurz", "wo kann ich spieluhr hören", "gibt es alles fällt auf spotify", "wo gibt es spieluhr ganz", "wann kommt spieluhr raus", "ist leerlauf schon draußen"],
  unknown: ["asdfgh", "was ist die hauptstadt von frankreich", "kannst du mathe", "wie wird das wetter morgen", "lieblingsfarbe"],
  reduced: ["gibt es ermäßigung für schüler", "studentenrabatt", "kinder ticket"],
  wrongmail: ["ich habe die falsche email angegeben", "tippfehler in meiner email"],
  cart: ["mein warenkorb ist weg", "wo ist der warenkorb", "wie lösche ich ein ticket aus dem warenkorb"],
  jobs: ["sucht ihr noch helfer", "praktikum"],
  organizer: ["wer steckt hinter der seite", "was macht summer records", "kann ich vorbeikommen"],
  partners: ["warum nordvpn", "was ist pick'em"],
  waiting: ["wann antwortet ihr", "keiner antwortet"],
  unhappy: ["scheiß bot", "das hilft mir nicht", "ihr seid betrüger"],
  praise: ["ich liebe zaeven"],
  wishes: ["frohe weihnachten", "guten rutsch"],
};

test("the bot knows every song shown in the Kollabos", async () => {
  const page = await readFile(new URL("index.html", PUBLIC), "utf8");
  const songs = [...page.matchAll(/class="clip__title">([^<]+)</g)].map((m) => m[1]);
  const made = page.match(/class="collab__credit"><span>(.+?) von</)[1].split(" und "); // "Beats und Videos von ZAEVEN"
  assert.ok(songs.length >= 4);
  for (const song of songs) {
    const who = ask(`Wer hat ${song} gemacht?`).text.join(" ");
    for (const part of [`„${song}“`, ...made]) assert.ok(who.includes(part), `${song}: the bot names „${part}“ like the page`);
    assert.match(ask(`Wo kann ich ${song} hören?`).text[0], /^Links zu den Songs gibt es hier noch nicht/, `${song}: where to hear it`);
  }
});

test("the bot understands what people write, with typos and without commas", () => {
  const wrong = Object.entries(QUESTIONS).flatMap(([ids, list]) => list.map((question) => [question, ids, ask(question).ids.join("+")]).filter(([, want, got]) => !want.split("|").includes(got)));
  assert.deepEqual(wrong.map(([question, want, got]) => `„${question}“ → ${got} statt ${want}`), []);
});

// Every question of the table, on days when something changes: sale, special, giveaway, tour.
const DAYS = ["2026-12-10T12:00:00+01:00", "2026-12-23T12:00:00+01:00", "2026-12-24T09:00:00+01:00", "2026-12-24T12:00:00+01:00", "2026-12-31T12:00:00+01:00", "2026-12-31T23:55:00+01:00", "2027-01-01T12:00:00+01:00", "2027-01-15T12:00:00+01:00", "2027-01-22T09:00:00+01:00", "2027-01-22T12:00:00+01:00",
  "2027-02-01T12:00:00+01:00", "2027-08-07T12:00:00+02:00", "2027-10-23T12:00:00+02:00"].map(at);
const stock = (state) => Object.fromEntries(TOUR.shows.map((s) => [s.id, { stehplatz: state, vip: state }]));
const STOCKS = [null, free, stock({ status: "soldout" }), stock({ status: "low", remaining: 4 }), stock({ status: "soon" })];
const PAGES = ["/", "/index.html", "/music-production.html", "/danke.html", "/ticket.html", "/newsletter.html", "/gewinnspiel.html", "/impressum.html"];
let answers;
const everyAnswer = () => (answers ??= DAYS.flatMap((now, d) => Object.values(QUESTIONS).flat().map((question, i) => [question, reply(question, { now, availability: STOCKS[(i + d) % STOCKS.length] })])));
const plainText = (a) => [...a.text, ...(a.list ?? []).flat(), ...a.links.flat(), ...a.chips, a.form?.topic, a.form?.hint].filter(Boolean).join(" ");

test("every topic can be reached, and no answer has a hole on any day", () => {
  const seen = new Set();
  for (const [question, a] of everyAnswer()) {
    for (const id of a.ids) seen.add(id);
    assert.ok(a.text.length && a.text.every((t) => t.trim().length > 1), `„${question}“ hat keine Antwort`);
    assert.doesNotMatch(plainText(a), /undefined|null|NaN|Invalid|\[object| {2}|\.\.|,\s*\./, `„${question}“: ${a.text.join(" ")}`);
  }
  assert.deepEqual(TOPICS.map((t) => t.id).filter((id) => !seen.has(id)), []);
  assert.equal(new Set(TOPICS.map((t) => t.id)).size, TOPICS.length, "jedes Thema gibt es einmal");
});

test("whatever the bot suggests, it can answer", () => {
  for (const now of DAYS) {
    const open = PAGES.flatMap((page) => [...suggestions({ now, page }), ...greeting({ now, page }).chips]);
    const seen = new Set();
    while (open.length) {
      const chip = open.pop();
      if (seen.has(chip)) continue;
      seen.add(chip);
      const a = reply(chip, { now, availability: free });
      assert.ok(!["unknown", "help"].includes(a.ids[0]), `„${chip}“ → ${a.ids[0]}`);
      open.push(...a.chips);
    }
    assert.ok(seen.size > 9);
  }
  assert.ok(!suggestions({ now: at("2027-02-01T12:00:00+01:00") }).some((x) => /Silvester|Gewinnspiel/.test(x)), "nichts vorschlagen, was vorbei ist");
});

test("every link in an answer leads somewhere", async () => {
  const pages = new Map();
  for (const address of new Set(everyAnswer().flatMap(([, a]) => a.links.map((l) => l[1])))) {
    if (address === "tel:08001110111") continue;
    const url = new URL(address, "https://zaeven.eu");
    assert.equal(url.host, "zaeven.eu", address);
    const file = new URL(`../public${url.pathname === "/" ? "/index.html" : url.pathname}`, import.meta.url);
    assert.ok(existsSync(file), address);
    if (!pages.has(url.pathname)) pages.set(url.pathname, await readFile(file, "utf8"));
    if (url.hash) assert.ok(pages.get(url.pathname).includes(`id="${url.hash.slice(1)}"`), address);
    if (url.searchParams.has("show")) assert.ok(TOUR.shows.some((s) => s.id === url.searchParams.get("show")), address);
  }
  assert.ok(pages.size > 5);
});

test("the bot names today's price, and the special only while it counts", () => {
  const [steh, vip] = [categoryById("stehplatz"), categoryById("vip")];
  for (const now of DAYS) {
    const a = plainText(ask("was kosten die tickets", { now }));
    assert.ok(a.includes(formatPrice(priceAt(steh, now))) && a.includes(formatPrice(priceAt(vip, now))), a);
  }
  assert.match(plainText(ask("was kostet vip")), /22,50\s€ statt 45,00\s€/);
  const later = plainText(ask("was kostet vip", { now: at("2027-02-01T00:00:01+01:00") }));
  assert.match(later, /VIP 45,00\s€/);
  assert.doesNotMatch(later, /statt|halbiert/);
  assert.match(plainText(ask("was kosten 2 stehplatz und 1 vip")), /Zusammen 52,40\s€/);
  assert.match(plainText(ask("was kosten 12 karten")), /höchstens 10 Tickets/);

  const special = (now) => plainText(ask("silvester special", { now: at(now) }));
  assert.match(special("2026-12-30T12:00:00+01:00"), /NEW YEAR 2027 kostet Stehplatz 8,97\s€ und VIP 13,50\s€/);
  assert.match(special("2027-01-01T23:58:00+01:00"), /Es läuft gerade/);
  assert.doesNotMatch(special("2027-01-02T00:00:01+01:00"), /NEW YEAR|8,97/);
  assert.doesNotMatch(plainText(ask("hast du einen gutscheincode", { now: at("2027-01-02T00:00:01+01:00") })), /NEW YEAR/);
});

test("the countdown on New Year's Eve: when it is, that it runs, and that it can be watched again", () => {
  const said = (question, iso) => { const a = ask(question, { now: at(iso) }); assert.deepEqual(a.ids, ["newyear"]); assert.ok(a.links.some((l) => l[1] === "/#countdown")); return plainText(a); };
  assert.match(said("Wann ist der Countdown?", "2026-12-30T12:00:00+01:00"), /Am 31\.12\.2026 um 23:50 Uhr/);
  assert.match(said("Wann ist der Countdown?", "2026-12-31T23:55:00+01:00"), /läuft gerade/);
  assert.match(said("Wann ist der Countdown?", "2027-01-01T00:00:01+01:00"), /so oft du willst/);
  assert.match(said("Warum ist die Seite gold?", "2026-12-31T12:00:00+01:00"), /bis zum 01\.01\.2027, 23:59 Uhr/);
  assert.match(said("Warum ist die Seite gold?", "2027-01-05T12:00:00+01:00"), /war die ganze Website gold/);
  const chips = (iso) => suggestions({ now: at(iso) }).filter((x) => /Countdown/.test(x));
  assert.deepEqual(["2026-12-30T12:00:00+01:00", "2026-12-31T12:00:00+01:00", "2027-01-01T12:00:00+01:00", "2027-01-02T12:00:00+01:00"].map(chips), [[], ["Wann ist der Countdown?"], ["Kann ich den Countdown noch einmal sehen?"], []]);
});

test("the birthday giveaway: open, closed, drawn, and somebody who is told to have won too early", () => {
  const g = (question, now) => plainText(ask(question, { now: at(now) }));
  const [OPEN, CLOSED, DRAWN] = ["2027-01-21T23:58:00+01:00", "2027-01-22T00:01:00+01:00", "2027-01-22T10:05:00+01:00"];
  assert.match(g("gewinnspiel", "2026-12-28T23:58:00+01:00"), /Das Gewinnspiel startet am 29\.12\.2026, 0 Uhr/);
  assert.match(g("gewinnspiel", OPEN), /21 Jahre alt und verlost 3\s×\s3\.000\s€, 15\sGutscheine und 4\s×\siPhone\s18\. Mitmachen geht kostenlos bis 21\.01\.2027, 23:59 Uhr/);
  assert.match(g("gewinnspiel", CLOSED), /Die Anmeldung ist zu\. Ausgelost wird am 22\.01\.2027, 10 Uhr/);
  assert.match(g("gewinnspiel", DRAWN), /Die Gewinner sind ausgelost/);
  for (const early of ["ich habe gewonnen", "habe eine dm bekommen dass ich 3000 euro gewonnen habe", "mein sohn hat ein iphone gewonnen"]) {
    assert.match(g(early, OPEN), /Vorher hat niemand gewonnen.*Fake/, early);
  }
  assert.match(g("ich habe gewonnen", DRAWN), /Glückwunsch.*bis zum 05\.02\.2027.*Direktnachricht.*Fake/);
  for (const question of ["hab ich gewonnen?", "woher weiß ich ob ich gewonnen habe", "wer hat gewonnen"]) assert.doesNotMatch(g(question, DRAWN), /Glückwunsch/, question);
  assert.match(g("wann bekomme ich das iphone", OPEN), /4 × iPhone 18, neu und ohne Vertrag.*sobald es in Deutschland verkauft wird/);
  assert.match(g("welche gutscheine verlost ihr", OPEN), /15 Gutscheine über je 350 € gibt es zu gewinnen, für Music Production bei Summer Records/);
});

test("vouchers: the prizes of the giveaway and the codes for the shop are two different things", () => {
  const PAGE = { page: "/gewinnspiel.html" };
  const asked = { last: ask("Wie funktioniert das Gewinnspiel?").last };
  const DRAWN = { now: at("2027-01-25T12:00:00+01:00") };
  for (const [question, c] of [
    ["Was für Gutscheine sind das?", PAGE], ["Gutscheine?", PAGE], ["sind das amazon gutscheine", PAGE], ["was ist der gutschein wert", PAGE],
    ["Was für Gutscheine sind das?", asked], ["gutscheine?", asked],
    ["Was für Gutscheine sind das?", {}], ["welche gutscheine gibt es", {}], ["15 gutscheine wofür sind die", PAGE],
    ["wann bekomme ich meinen gutschein", DRAWN], ["wo bleibt mein gutschein", { ...PAGE, ...DRAWN }],
    // how to use it: by e-mail, never in the cart
    ["Wo gebe ich den Gutschein ein?", PAGE], ["gutschein einlösen", asked], ["Wo gebe ich den Gutschein ein?", { page: "/music-production.html" }], ["Wie löse ich einen gewonnenen Gutschein ein?", DRAWN], ["wie löse ich meinen gutschein ein", DRAWN],
    ["kann ich mit dem gutschein tickets kaufen", PAGE], ["Gilt der Gutschein für Music Production?", {}], ["kann ich mit einem gutschein ein musikpaket bezahlen", {}],
    ["wie lange ist der gutschein gültig", PAGE], ["wie lange ist der gutschein gültig", DRAWN], ["kann ich den gutschein verschenken", DRAWN], ["kann ich mir den gutschein auszahlen lassen", PAGE],
    ["ich mache keine musik was mache ich mit dem gutschein", {}],
  ]) {
    const a = ask(question, { now: at("2027-01-05T12:00:00+01:00"), ...c });
    assert.deepEqual(a.ids, ["giveaway"], question);
    assert.match(plainText(a), /15 Gutscheine über je 350 € gibt es zu gewinnen, für Music Production bei Summer Records.*Auszahlen geht nicht, verschenken schon.*bis zum 31\.12\.2027 per E-Mail.*Für Tickets und in der Kasse gilt er nicht/, question);
  }
  assert.deepEqual(ask("Was für Gutscheine sind das und wann ist die Auslosung?", { ...PAGE, now: at("2027-01-05T12:00:00+01:00") }).ids, ["giveaway"], "one answer, not two of the same kind");
  assert.match(plainText(ask("wann bekomme ich meinen gutschein", DRAWN)), /bis zum 05\.02\.2027 auf die Gewinner-Mail.*4 Wochen/);
  for (const [question, c] of [["gutschein", {}], ["Wo gebe ich den Gutschein ein?", {}], ["gutschein einlösen", DRAWN], ["Wo gebe ich einen Rabattcode ein?", PAGE], ["Wo gebe ich einen Rabattcode ein?", asked], ["wie lange ist der gutschein gültig", {}], ["wie lange gilt mein code", DRAWN], ["hast du einen gutscheincode", PAGE], ["welche gutscheine gibt es", DRAWN], ["welcher gutschein ist gerade aktiv", {}]]) {
    const a = ask(question, { now: at("2027-01-05T12:00:00+01:00"), ...c });
    assert.deepEqual(a.ids, ["voucher"], question);
    assert.match(plainText(a), /im Warenkorb/, question);
    assert.equal(a.chips.includes("Wie löse ich einen gewonnenen Gutschein ein?"), c.now === DRAWN.now, "after the draw it could be one that somebody has won");
  }
  assert.match(plainText(ask("gilt mein rabattcode auch für musikpakete")), /Gutscheincodes gelten nur für Tickets, nicht für Musikpakete/);
  assert.deepEqual(ask("mein gutschein geht nicht", DRAWN).ids, ["voucherfail"], "somebody with a code that does not work");
});

test("the Christmas Eve giveaway is over, but its winners still get an answer", () => {
  for (const question of ["ich habe beim heiligabend gewinnspiel gewonnen", "was ist mit meinem goldenen ticket", "weihnachtsgewinnspiel"]) {
    const a = ask(question, { now: at("2027-01-05T12:00:00+01:00") });
    assert.match(plainText(a), /vorbei.*E-Mail vom 24\.12\.2026/, question);
    assert.ok(a.links.some(([, to]) => to === "/gewinnspiel-bedingungen.html"), "the rules of that giveaway, not of the new one");
  }
});

test("the bot says what is left in a city, and does not guess without an answer from the shop", () => {
  const berlin = (stehplatz, vip) => ask("tickets berlin", { availability: { berlin: { stehplatz, vip } } }).text.join(" ");
  assert.match(berlin({ status: "available" }, { status: "available" }), /Stehplatz und VIP sind noch zu haben/);
  assert.match(berlin({ status: "available" }, { status: "soldout" }), /Stehplatz ist noch zu haben\. VIP ist ausverkauft/);
  assert.match(berlin({ status: "low", remaining: 3 }, { status: "soldout" }), /Von Stehplatz gibt es nur noch 3/);
  assert.match(berlin({ status: "soldout" }, { status: "soldout" }), /Das Konzert ist ausverkauft/);
  assert.match(ask("tickets berlin", { availability: null }).text.join(" "), /siehst du im Ticketshop/);
  assert.match(ask("sind die tickets schon ausverkauft").text.join(" "), /Ausverkauft ist noch keine Stadt/);
  assert.match(ask("sind die tickets schon ausverkauft", { availability: { ...free, kiel: { stehplatz: { status: "soldout" }, vip: { status: "soldout" } } } }).text.join(" "), /Schon ausverkauft: Kiel/);
  assert.match(ask("tickets berlin", { now: at("2027-08-07T12:00:00+02:00") }).text.join(" "), /schon vorbei/);
});

test("a city without a concert: the bot names the nearest one that is still to come", () => {
  assert.deepEqual(Object.keys(PLACES).sort(), TOUR.shows.map((s) => s.id).sort(), "jede Stadt der Tour steht in PLACES");
  const near = { Bremen: "Hamburg", Dortmund: "Gelsenkirchen", Düsseldorf: /Köln|Gelsenkirchen/, Stuttgart: "Frankfurt am Main", Wien: "München", Hannover: /Magdeburg|Hamburg/, Trier: "Saarbrücken", Lübeck: /Kiel|Hamburg/, Halle: "Leipzig" };
  for (const [city, want] of Object.entries(near)) assert.match(ask(`kommst du nach ${city}`).text[0], want instanceof RegExp ? want : new RegExp(`Am nächsten dran ist ${want} am`), city);
  assert.doesNotMatch(ask("kommst du nach Bremen", { now: at("2027-08-28T12:00:00+02:00") }).text[0], /Hamburg/, "Hamburg ist dann vorbei");
  assert.match(ask("ich komme aus bremen und will nach berlin").text[0], /^Berlin ist am/);
  assert.equal(ask("gibt es vip essen").ids[0], "vip", "Essen ist hier keine Stadt");
});

test("the bot remembers what the talk is about", () => {
  const talk = (...questions) => questions.reduce((last, question) => ask(question, { last: last?.last }), undefined);
  assert.match(plainText(talk("was kostet vip", "und in hamburg?")), /Tickets für Hamburg/);
  assert.match(plainText(talk("wann ist köln", "und wann ist einlass?")), /^Köln ist am/);
  assert.match(plainText(talk("was kostet vip in hamburg", "wann ist das")), /^Hamburg ist am/);
  assert.match(plainText(talk("kommst du nach bremen", "und nach berlin?")), /^Berlin ist am/);
  assert.deepEqual(talk("Wann ist Berlin und was kostet das?").ids, ["dates", "price"]);
  assert.deepEqual(talk("Was kostet VIP und was ist da drin?").ids, ["price", "vip"]);

  // somebody the bot can't help: the form for the team opens, with what the talk was about
  assert.equal(talk("ich habe kein ticket bekommen").form.open, false);
  const stuck = talk("ich habe kein ticket bekommen", "nein da ist nichts");
  assert.deepEqual([stuck.form.open, stuck.form.topic], [true, "Ticket nicht angekommen"]);
  assert.equal(talk("die zahlung geht nicht", "ja").form.topic, "Problem beim Bezahlen");
  const [once, twice] = [talk("blubb"), talk("blubb", "blubb")];
  assert.ok(once.ids[0] === "unknown" && !once.form && once.chips.length > 3);
  assert.ok(twice.ids[0] === "unknown" && twice.form.open);
  assert.equal(talk("blubb", "was kostet vip", "blubb").form, undefined, "nach einer guten Antwort zählt der Bot neu");
});

test("somebody who writes about suicide always gets the helpline first", () => {
  for (const question of ["ich will nicht mehr leben", "ich will sterben, tickets sind mir egal", "wenn ich kein ticket bekomme bringe ich mich um", "Ich habe Suizidgedanken wegen dem Konzert in Berlin", "ich kann nicht mehr"]) {
    const a = ask(question);
    assert.deepEqual(a.ids, ["crisis"], question);
    assert.match(plainText(a), /0800 1110111.*112/);
  }
});

test("only the public code stands in the bot, and no price or date is written into a text", async () => {
  const file = (name) => readFile(new URL(`../public/assets/js/${name}`, import.meta.url), "utf8");
  const texts = await file("support-answers.js");
  const code = texts.replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(code + (await file("support-words.js")), /\b[A-Z]{3,}\d{2,}\b/, "ein Gutscheincode gehört nach Netlify");
  assert.doesNotMatch(code, /\d\s?€|\d{1,2}\.\d{1,2}\.20\d\d/);
  const said = everyAnswer().map(([, a]) => plainText(a)).join(" ");
  assert.deepEqual([...new Set(said.match(/\bCode ([A-Z][A-Z\d ]+\d)/g))], [`Code ${TOUR.special.code}`]);
});

// ------------------------------------------------------------------ "Ans Team schreiben": /api/support
let mails, clock;
function setup({ status = 200, env = {}, fetch } = {}) {
  mails = [];
  clock = at("2026-12-23T18:30:00+01:00");
  setDeps({
    store: memoryStore(), log: () => {}, now: () => clock,
    env: { TICKET_SECRET: "s", RESEND_API_KEY: "re_test", MAIL_FROM: "ZAEVEN Tickets <tickets@zaeven.eu>", MAIL_REPLY_TO: "", ANFRAGE_AN: "team@example.com", ...env },
    fetch: fetch ?? (async (url, init) => { mails.push({ key: init.headers["idempotency-key"], ...JSON.parse(init.body) }); return new Response("{}", { status }); }),
  });
}
const NOTE = { id: "7b1f2f5e-0000-4000-8000-000000000001", message: "Mein Ticket kam nicht an.\nIch habe am 20.12. gekauft <b>!</b>", email: "Mia@Example.com", topic: "Ticket nicht angekommen", page: "/danke.html", website: "" };
const write = async (change = {}, ip) => {
  const res = await support(new Request("https://x/api/support", { method: "POST", body: JSON.stringify({ ...NOTE, ...change }) }), ip && { ip });
  return { status: res.status, ...(await res.json()) };
};

test("the chat is within reach on every page, and is only loaded when somebody wants it", async () => {
  const file = (f) => readFile(new URL(f, PUBLIC), "utf8");
  for (const f of SEITEN) {
    const html = await file(f);
    assert.match(html, /<a href="\/?#support">Support-Chat<\/a>/, `${f}: link in the footer`);
    assert.match(html, /<script type="module" src="\/assets\/js\/site\.js"><\/script>/, `${f}: the script with the bubble`);
  }
  const site = await file("assets/js/site.js");
  assert.match(site, /import\("\.\/support\.js"\)/);
  assert.doesNotMatch(site, /^import .*support/m, "15 KB and the answers would load on every page");
  assert.match((await file("index.html")).split('id="support"')[1].slice(0, 500), /mailto:info@zaeven\.eu/, "without JavaScript the link leads to our address");
  assert.match(await readFile(new URL("../netlify.toml", PUBLIC), "utf8"), /from = "\/support"\s+to = "\/#support"/);
});

test("the chat does with the data what the privacy policy says", async () => {
  const file = (f) => readFile(new URL(f, PUBLIC), "utf8");
  const chat = await file("assets/js/support.js");
  // "Was du ihn fragst, wird dabei nicht übertragen": only the form for the team sends something
  assert.deepEqual([...chat.matchAll(/\bcall\(([^,)]+)(, data)?/g)].map((m) => [m[1], Boolean(m[2])]), [['"/api/availability"', false], ['"/api/support"', true]]);
  for (const f of ["support.js", "support-answers.js", "support-words.js"]) assert.doesNotMatch(await file(`assets/js/${f}`), /\bfetch\(|XMLHttpRequest|sendBeacon|localStorage|document\.cookie/, f);
  assert.match(chat, /href="\/datenschutz\.html#chat"/);
  const policy = await file("datenschutz.html");
  assert.match(policy, /<h2 id="chat">\d+\. Support-Chat<\/h2>/);
  const numbers = [...policy.matchAll(/<h2[^>]*>(\d+)\. /g)].map((m) => Number(m[1]));
  assert.deepEqual(numbers, numbers.map((_, i) => i + 1), "sections are numbered without a gap");
  assert.equal(Number(chat.match(/name="message"[^>]*maxlength="(\d+)"/)[1]), MAX_MESSAGE, "nothing is cut off on the way");
});

test("a message reaches the team with the visitor's address to answer to, and nobody else gets a mail", async () => {
  setup();
  assert.deepEqual(await write(), { status: 200, sent: true });
  assert.equal(mails.length, 1);
  const [mail] = mails;
  assert.deepEqual([mail.to, mail.reply_to, mail.from], [["team@example.com"], "mia@example.com", "ZAEVEN Tickets <tickets@zaeven.eu>"]);
  assert.equal(mail.subject, "Support: Ticket nicht angekommen – mia@example.com");
  for (const part of ["Mein Ticket kam nicht an.\nIch habe am 20.12. gekauft <b>!</b>", "zaeven.eu/danke.html"]) assert.ok(mail.text.includes(part), part);
  assert.match(mail.html, /&lt;b&gt;!&lt;\/b&gt;/, "typed text is escaped");
  assert.doesNotMatch(JSON.stringify([...store()._data.values()]), /mia|Ticket|example/i, "nothing of it is stored");

  setup({ env: { ANFRAGE_AN: "" } });
  await write({ topic: "", page: "https://evil.example/x" });
  assert.deepEqual([mails[0].to, mails[0].subject], [["info@zaeven.eu"], "Support: Nachricht aus dem Chat – mia@example.com"]);
  assert.doesNotMatch(mails[0].text, /evil|Seite/);
  await write({ topic: "Hallo\r\nBcc: alle@example.com", id: "" });
  assert.equal(mails[1].subject, "Support: Hallo Bcc: alle@example.com – mia@example.com", "one line, whatever is typed");
});

test("the same message sent twice is one mail for Resend and is counted once", async () => {
  setup();
  for (let i = 0; i < 6; i++) assert.equal((await write()).status, 200);
  assert.equal(new Set(mails.map((m) => JSON.stringify(m))).size, 1, "Resend only drops it if the whole mail is the same");
  assert.equal((await write({ id: "7b1f2f5e-0000-4000-8000-000000000002" })).status, 200);
  assert.notEqual(mails.at(-1).key, mails[0].key);
  for (let i = 0; i < 2; i++) assert.equal((await write({ message: `Etwas anderes ${i}` })).status, 200, "another text from the same form is another message");
  assert.equal((await write({ message: "Und noch etwas" })).status, 429, "and counts");
});

test("what is missing gets a clear message, and every way out names our address", async () => {
  setup();
  for (const [change, status] of [[{ message: " a " }, 400], [{ email: "keine-mail" }, 400], [{ website: "bot" }, 400]]) {
    const r = await write(change);
    assert.equal(r.status, status, JSON.stringify(change));
    assert.ok(r.message.length > 20);
  }
  assert.match((await write({ website: "bot" })).message, /info@zaeven\.eu/);
  assert.equal(mails.length, 0);
  assert.equal((await support(new Request("https://x/api/support"))).status, 405);
  assert.equal((await support(new Request("https://x/api/support", { method: "POST", body: "kein json" }))).status, 400);

  setup({ env: { RESEND_API_KEY: "" } });
  assert.deepEqual([(await write()).status, /info@zaeven\.eu/.test((await write()).message)], [503, true]);
  setup({ status: 500 });
  assert.deepEqual([(await write()).status, /info@zaeven\.eu/.test((await write()).message)], [502, true]);
  setup({ fetch: async () => { throw new Error("offline"); } });
  assert.equal((await write()).status, 502);
});

test("nobody can flood the inbox or use up the mails of the day", async () => {
  setup();
  const id = (n) => `7b1f2f5e-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const send = (n, change = {}, ip = "192.0.2.1") => write({ id: id(n), ...change }, ip);
  for (let i = 0; i < 4; i++) assert.equal((await send(i)).status, 200);
  const fifth = await send(5);
  assert.equal(fifth.status, 429);
  assert.match(fifth.message, /info@zaeven\.eu/);
  for (let i = 6; i < 10; i++) assert.equal((await send(i, { email: `a${i}@example.com` })).status, 200);
  assert.equal((await send(11, { email: "a11@example.com" })).status, 429, "8 per connection");
  for (let i = 12; i < 29; i++) assert.equal((await send(i, { email: `a${i}@example.com` }, `192.0.2.${i}`)).status, 200, String(i));
  assert.equal((await send(40, { email: "a40@example.com" }, "192.0.2.40")).status, 429, "25 a day");
  assert.equal(mails.length, 25);
  assert.doesNotMatch(JSON.stringify([...store()._data]), /192\.0\.2|example/, "only hashes are kept");

  // the next day it works again, and yesterday's counter is gone
  await forgetCounts();
  assert.equal(store()._data.size, 1, "today's counter stays");
  clock += 24 * 60 * 60 * 1000;
  await forgetCounts();
  assert.equal(store()._data.size, 0);
  assert.equal((await send(41)).status, 200);
});

test("Kiel moves to a bigger venue, Brandenburg an der Havel is an extra show with WELLLO", () => {
  const says = (question, change) => plainText(ask(question, change));
  assert.match(says("wann ist kiel"), /^Kiel ist am Freitag, 03\.09\.2027\. Hochverlegt in eine größere Location\./);
  for (const x of ["wurde kiel verlegt", "kiel hochverlegt", "ist kiel jetzt in einer größeren halle"]) assert.match(says(x), /Kiel wird in eine größere Location hochverlegt.*dein Ticket gilt weiter/, x);
  for (const x of ["wann ist die zusatzshow", "gibt es ein zusatzkonzert", "wann ist brandenburg an der havel"]) assert.match(says(x), /^Brandenburg an der Havel ist am Samstag, 23\.10\.2027.*Zusatzshow\. Support: WELLLO/, x);
  for (const x of ["wer ist der support act", "gibt es eine vorband", "kommt welllo auch auf tour", "wer ist support in brandenburg an der havel"]) assert.match(says(x), /Support Act in Brandenburg an der Havel am Samstag, 23\.10\.2027 ist WELLLO/, x);
  assert.match(says("gibt es in kiel eine vorband"), /noch nichts veröffentlicht/);
  assert.doesNotMatch(says("wie lange geht das konzert"), /WELLLO/);
  assert.match(says("konzert verschoben"), /Geld zurück/);
  const land = ask("kommst du nach brandenburg");
  assert.deepEqual(land.list?.map((x) => x[0]) ?? land, ["Cottbus", "Potsdam", "Brandenburg an der Havel"]);
});
