// The Music Production packages: the checkout (netlify/lib/production.mjs) and the support bot read them from here.
// price in cents. Change packages or prices here AND on music-production.html (the tests compare both).
export const PACKAGES = [
  { id: "01", name: "Songwriting", price: 19900 },
  { id: "02", name: "Beat Production", price: 24900 },
  { id: "03", name: "Mixing & Mastering", price: 14900 },
  { id: "04", name: "Full Song Production", price: 39900 },
  { id: "05", name: "Artist Production", price: 79900 },
  { id: "06", name: "Release Package", price: 99900 },
  { id: "07", name: "Complete Artist Package", price: 149900 },
];
export const euro = (cents) => `${String(Math.round(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} €`;
