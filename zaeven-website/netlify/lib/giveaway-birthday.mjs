// ZAEVEN's birthday giveaway (Geburtstagsgewinnspiel, 22 January 2027): money, phones and vouchers.
//
// The website draws and tells the winners. We hand over the prizes ourselves: every winner gets an e-mail that says what to
// answer, and the team gets the list of all winners (ANFRAGE_AN). Both name the "Gewinn-Nummer". It cannot be guessed, so
// an answer with the right number really comes from the winner. That matters before 3.000 € leave the account.
import { TOUR } from "../../public/assets/js/tour-data.js";
import { env, log } from "./deps.mjs";
import { cleanAddress, sendMail } from "./mail.mjs";
import { inquiryRecipient, esc } from "./inquiry.mjs";
import { mailTable, mailWrap } from "./production.mjs";
import { layout, blockText } from "./newsletter-mail.mjs";
import { giveaway, hmac } from "./giveaway.mjs";

const g = TOUR.birthday;
const NAME = "Geburtstagsgewinnspiel";
const dayText = (date) => date.slice(0, 10).split("-").reverse().join(".");
const REPLY_BY = dayText(g.replyBy);
const FAKE = "Wir schreiben dir niemals per DM auf Instagram, TikTok oder anderswo.";
const prizeOf = (id) => g.prizes.find((p) => p.id === id);
// Where the winners' answers go. Never empty: otherwise they would go to the sender of the tickets, which may have no inbox.
const answersTo = () => cleanAddress(env("MAIL_REPLY_TO")) || "info@zaeven.eu";

const SIGNS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // like the ticket codes: no I L O U
export function winNumber(id) {
  const s = [...hmac(`gewinn:${id}`)].slice(0, 8).map((byte) => SIGNS[byte % 32]).join("");
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

// max.muster@gmail.com, maxmuster@googlemail.com and maxmuster+2@gmail.com end up in the same mailbox: one person, one sign-up.
function mailbox(email) {
  const [local, host] = email.split("@");
  const name = local.split("+")[0] || local;
  return /^(gmail|googlemail)\.com$/.test(host) ? `${name.replaceAll(".", "")}@gmail.com` : `${name}@${host}`;
}

const mailOf = ({ origin, preheader, kicker, blocks, why }) => ({
  html: layout({
    origin, preheader, kicker, blocks,
    footerHtml: `${why} Alle Regeln stehen in den <a href="${esc(origin)}/geburtstag-bedingungen.html" style="color:#4b3d50">Teilnahmebedingungen</a>.`,
  }),
  text: [...blocks.map((b) => blockText(b, origin)), `${why} Alle Regeln: ${origin}/geburtstag-bedingungen.html`].join("\n\n"),
});

function confirmMail({ origin, entry, confirmUrl }) {
  return {
    subject: `Bitte bestätigen: ${NAME} · ${TOUR.artist}`,
    ...mailOf({
      origin,
      preheader: "Ein Klick, dann bist du bei der Auslosung dabei.",
      kicker: NAME,
      blocks: [
        { h: "Bitte bestätige deine Teilnahme" },
        { p: `Hi ${entry.name}, du hast dich für das ${NAME} von ${TOUR.artist} angemeldet. Klick auf den Button, damit du bei der Auslosung dabei bist.` },
        { button: { label: "Teilnahme bestätigen", href: confirmUrl } },
        { p: `Am ${dayText(g.draw)} losen wir aus. Wenn du gewinnst, bekommst du eine E-Mail an diese Adresse. Schau dann auch in deinen Spam-Ordner. ${FAKE}` },
        { p: "Du hast dich nicht angemeldet? Dann ignoriere diese Mail einfach. Ohne Bestätigung nimmst du nicht teil." },
      ],
      why: `Diese Mail wurde verschickt, weil deine Adresse im Gewinnspiel-Formular auf ${origin.replace(/^https?:\/\//, "")} eingetragen wurde.`,
    }),
  };
}

// ------------------------------------------------------------------ the winners
const WON = {
  geld: {
    what: "3.000 €",
    need: ["deinen Vor- und Nachnamen", "deine Adresse", "die IBAN eines Kontos, das auf deinen Namen läuft"],
    then: "Danach überweisen wir dir das Geld innerhalb von 4 Wochen.",
    minor: " Dann darf es auch das Konto eines Elternteils sein.",
  },
  iphone: {
    what: "ein iPhone 18",
    need: ["deinen Vor- und Nachnamen", "deine Adresse in Deutschland, Österreich oder der Schweiz"],
    then: "Danach schicken wir dir das iPhone 18, sobald es in Deutschland verkauft wird. Den Versand bezahlen wir.",
  },
  gutschein: {
    what: `einen ${prizeOf("gutschein").name}`,
    need: ["deinen Vor- und Nachnamen"],
    then: "Danach bekommst du den Gutschein innerhalb von 4 Wochen per E-Mail.",
    use: (site) => [
      `So löst du ihn ein: Such dir auf ${site}/music-production.html ein Paket aus und schreib uns bis zum ${dayText(prizeOf("gutschein").until)} per E-Mail, welches du möchtest. Buch es nicht selbst in der Kasse, dort zahlst du den vollen Preis.`,
      "Kostet das Paket mehr als dein Gutschein, zahlst du nur den Unterschied. Kostet es weniger, bleibt dir der Rest als Guthaben. Du machst keine Musik? Dann darfst du den Gutschein verschenken: Schreib uns einfach, wer ihn bekommt.",
    ],
    minor: " Den Produktionsvertrag unterschreiben sie später mit.",
  },
};

function winnerMail({ id, prize, entry, origin }) {
  const { what, need, then, use = () => [], minor = "" } = WON[prize];
  const { name, detail } = prizeOf(prize);
  const site = origin.replace(/^https?:\/\//, "");
  return {
    subject: `Dein Gewinn beim ${NAME} von ${TOUR.artist}`,
    replyTo: answersTo(),
    ...mailOf({
      origin,
      preheader: `Du hast ${what} gewonnen. Antworte bitte bis zum ${REPLY_BY}.`,
      kicker: NAME,
      blocks: [
        { h: `Du hast ${what} gewonnen!` },
        { p: `Hi ${entry.name}, ${TOUR.artist} wird ${g.age}, und das Geschenk bekommst du. Herzlichen Glückwunsch!` },
        { cards: [{ title: name, lines: [...(detail ? [detail[0].toUpperCase() + detail.slice(1)] : []), `Gewinn-Nummer: ${winNumber(id)}`] }] },
        { p: `So bekommst du deinen Gewinn: Antworte bis zum ${REPLY_BY} auf diese Mail und schreib uns:` },
        { list: need },
        { p: then },
        { p: "Lass deine Gewinn-Nummer in der Antwort stehen und zeig sie sonst niemandem. An ihr erkennen wir, dass der Gewinn wirklich dir gehört." },
        ...use(site).map((p) => ({ p })),
        { p: `Du bist unter 18? Dann müssen deine Eltern einverstanden sein. Lass bitte einen Elternteil in der Antwort dazuschreiben, dass das so ist, mit Vor- und Nachnamen.${minor}` },
        { p: `Mehr brauchen wir nicht. Wir fragen nie nach Passwörtern, PIN, TAN oder Kartennummern, und du musst nie etwas bezahlen, um deinen Gewinn zu bekommen. ${FAKE}` },
        { p: `Hören wir bis zum ${REPLY_BY} nichts von dir, verfällt der Gewinn.` },
      ],
      why: `Du bekommst diese Mail, weil du beim ${NAME} auf ${site} mitgemacht und gewonnen hast.`,
    }),
  };
}

async function award({ id, prize, entry, origin }) {
  const mail = { to: entry.email, ...winnerMail({ id, prize, entry, origin }) };
  const sent = await sendMail(mail, { idempotencyKey: `geb-gewinn-${id}`, sender: "tickets" }).catch((err) => (log("Gewinn-Mail nicht verschickt", err?.message), false));
  return sent ? "sent" : "mail_failed";
}

// The list of the winners for us: with it we check every answer before we hand something over.
async function report(rows, { entries, drawnAt }) {
  const table = rows.map((r) => [prizeOf(r.prize).name, `${r.name}\n${r.email}\nGewinn-Nummer: ${r.number}${r.status === "sent" ? "" : "\nAchtung: Die E-Mail kam nicht an. Bitte selbst anschreiben."}`]);
  const paras = [
    `Die Website hat ausgelost: ${rows.length} ${rows.length === 1 ? "Gewinn" : "Gewinne"} unter ${entries} ${entries === 1 ? "Teilnahme" : "Teilnahmen"}. Alle Gewinner haben eine E-Mail bekommen und sollen bis zum ${REPLY_BY} antworten.`,
    "Bevor du Geld überweist oder etwas verschickst: Vergleiche die Gewinn-Nummer und die Absender-Adresse mit dieser Liste. Nur wenn beides stimmt, ist die Antwort echt. Das Konto muss auf den Namen in der Liste laufen, bei Gewinnern unter 18 darf es das eines Elternteils sein.",
  ];
  const mail = {
    to: inquiryRecipient(),
    subject: `${NAME}: Das sind die Gewinner`,
    html: mailWrap(`${NAME} · Die Gewinner`, `${paras.map((p) => `<p style="font-size:15px;line-height:1.5">${esc(p)}</p>`).join("\n")}\n${mailTable(table)}\n<p style="margin:16px 0 0;font-size:13px;color:#4b3d50">Bitte nicht weiterleiten: Die Liste enthält persönliche Daten. Sie steht auch im Admin-Bereich (/gewinnspiel-admin.html).</p>`),
    text: [...paras, ...table.map(([what, who]) => `${what}\n${who}`)].join("\n\n"),
  };
  return sendMail(mail, { idempotencyKey: `geb-liste-${drawnAt}`, sender: "tickets" }).catch((err) => (log("Gewinner-Liste nicht verschickt", err?.message), false));
}

export const birthday = giveaway({
  key: "geb",
  letter: "b",
  name: NAME,
  settings: g,
  prizes: () => g.prizes,
  nameHint: "Bitte gib deinen Vor- und Nachnamen ein.",
  over: `Die Teilnahme ist leider vorbei. Die Gewinner bekommen am ${dayText(g.draw)} eine E-Mail.`,
  mailbox,
  perConnection: 25,
  confirmMail,
  award,
  attempts: 300, // with a try every 5 minutes that is a whole day: then Resend's daily limit is free again
  row: (entry, id) => ({ number: winNumber(id) }),
  report,
});
