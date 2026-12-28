// The Christmas Eve giveaway (Heiligabend-Gewinnspiel): tickets and Golden Tickets, drawn on 24 December 2026.
// The prizes are tickets like bought ones (issueGift() in shop.mjs): order/gw-<id>, ticket/<code>, mail/gw-<id>, inv/…
// What their mails say is in mail.mjs (giftText).
import { TOUR, showById } from "../../public/assets/js/tour-data.js";
import { ShopError, log } from "./deps.mjs";
import { issueGift } from "./shop.mjs";
import { layout } from "./newsletter-mail.mjs";
import { giveaway } from "./giveaway.mjs";

const g = TOUR.giveaway;
const cityOf = (entry) => showById(entry.city)?.city || "";

function confirmMail({ origin, entry: { name, ...entry }, confirmUrl }) {
  const host = origin.replace(/^https?:\/\//, "");
  const city = cityOf(entry);
  const blocks = [
    { h: "Bitte bestätige deine Teilnahme" },
    { p: `Hi ${name}, du hast dich für das Heiligabend-Gewinnspiel von ${TOUR.artist} angemeldet (Wunschstadt: ${city}). Klick auf den Button, damit du bei der Auslosung dabei bist.` },
    { button: { label: "Teilnahme bestätigen", href: confirmUrl } },
    { p: "Am 24.12. losen wir aus. Wenn du gewinnst, kommt dein Ticket per E-Mail an diese Adresse. Wir schreiben dir niemals per DM auf Instagram, TikTok oder anderswo." },
    { p: "Du hast dich nicht angemeldet? Dann ignoriere diese Mail einfach. Ohne Bestätigung nimmst du nicht teil." },
  ];
  return {
    subject: `Bitte bestätigen: Heiligabend-Gewinnspiel · ${TOUR.artist}`,
    html: layout({
      origin,
      preheader: "Ein Klick, dann bist du bei der Auslosung dabei.",
      kicker: "Heiligabend-Gewinnspiel",
      blocks,
      footerHtml: `Diese Mail wurde verschickt, weil deine Adresse im Gewinnspiel-Formular auf ${host} eingetragen wurde.`,
    }),
    text: [
      `Hi ${name},`,
      `bitte bestätige deine Teilnahme am Heiligabend-Gewinnspiel von ${TOUR.artist} (Wunschstadt: ${city}):`,
      confirmUrl,
      "",
      "Wenn du gewinnst, kommt dein Ticket per E-Mail. Wir schreiben dir niemals per DM.",
      "Du hast dich nicht angemeldet? Dann ignoriere diese Mail einfach.",
    ].join("\n"),
  };
}

async function award({ id, prize, entry, origin }) {
  const golden = prize === "golden";
  const res = await issueGift({
    orderId: `gw-${id}`,
    email: entry.email,
    name: entry.name,
    showId: entry.city,
    categoryId: golden ? g.goldenCategory : g.ticketCategory,
    qty: golden ? g.goldenQty : 1,
    giveaway: prize,
    origin,
  });
  if (res.status === "no_seat") log(`Gewinnspiel: kein Platz mehr in ${entry.city} für einen Gewinner, bitte im Admin-Bereich ansehen`);
  return res.status;
}

export const christmasEve = giveaway({
  key: "gw",
  letter: "g",
  name: "Heiligabend-Gewinnspiel",
  settings: g,
  prizes: () => [
    { id: "golden", count: g.golden, name: "Goldenes Ticket" },
    { id: "ticket", count: g.tickets, name: "Ticket" },
  ],
  nameHint: "Bitte gib deinen Namen ein. So steht er später auf dem Ticket.",
  over: "Die Teilnahme ist leider vorbei. Die Gewinner bekommen ihr Ticket am 24.12. per E-Mail.",
  fields: ({ city }) => {
    if (!showById(String(city ?? ""))) throw new ShopError("gw_city", "Bitte wähl deine Wunschstadt aus.");
    return { city };
  },
  confirmMail,
  confirmed: (entry) => ({ city: cityOf(entry) }),
  award,
  attempts: 5,
  row: (entry) => ({ city: cityOf(entry) }),
  carryOver: true,
});
