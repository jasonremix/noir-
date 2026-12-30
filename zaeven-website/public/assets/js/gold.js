// Silvester: die ganze Website in Gold. Dieses kleine Skript steht im Kopf jeder Seite und läuft, bevor etwas zu sehen
// ist. Sonst wäre die Seite einen Augenblick lang lila. Alles andere (Umschalten um Mitternacht, Countdown): newyear.js.
// Die beiden Zeiten sind dieselben wie bei newYear in tour-data.js. `npm test` vergleicht sie.
(function () {
  var from = "2026-12-31T00:00:00+01:00";
  var until = "2027-01-01T23:59:59+01:00";
  var now = Date.now();
  // zum Anschauen, zu jeder Zeit: zaeven.eu/?vorschau=gold
  var preview = /[?&]vorschau=(gold|silvester|countdown|mitternacht)(&|$)/.test(location.search);
  if (!preview && (now < Date.parse(from) || now >= Date.parse(until) + 1000)) return;
  document.documentElement.classList.add("is-gold");
  var bar = document.querySelector('meta[name="theme-color"]');
  if (bar) bar.content = "#eac667";
})();
