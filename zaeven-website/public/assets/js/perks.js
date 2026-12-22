// What a ticket type includes besides the concert (perks and sponsored in tour-data.js), for the website and the mails.

// "Meet & Greet mit ZAEVEN, kostenloses Essen und kostenlose Anfahrt oder Abholung mit Chauffeur", "" for a ticket without extras
export const perksText = (cat) => (cat?.perks || []).join(", ").replace(/, (?=[^,]*$)/, " und ");

// the same as list items: ["Meet & Greet mit ZAEVEN", "Kostenloses Essen", …]
export const perkList = (cat) => (cat?.perks || []).map((p) => p[0].toUpperCase() + p.slice(1));

// "spendiert von [Summer Records]" under the extras, with the small logo instead of the name
export const sponsorHtml = (cat) => cat?.sponsored
  ? `<span class="sponsor">spendiert von <img class="sponsor__logo" src="/assets/img/summer-records.webp" alt="Summer Records" width="640" height="272"></span>`
  : "";
