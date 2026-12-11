// Läuft als Build-Befehl auf Netlify (siehe netlify.toml).
// Social-Media-Vorschauen brauchen eine absolute Bild-Adresse. Netlify kennt die
// Adresse der Seite (Variable URL, bei eigener Domain diese) – wir tragen sie ein.
// Lokal (ohne NETLIFY=true) wird nichts verändert.
import { readFile, writeFile } from "node:fs/promises";

const site = (process.env.SITE_URL || process.env.URL || "").replace(/\/+$/, "");
if (process.env.NETLIFY !== "true" || !/^https?:\/\//.test(site)) {
  console.log("prepare-deploy: nichts zu tun (kein Netlify-Build oder keine URL).");
  process.exit(0);
}

const file = new URL("../public/index.html", import.meta.url);
let html = await readFile(file, "utf8");
html = html
  .replace(/(<meta property="og:image" content=")\//, `$1${site}/`)
  .replace(/(<meta name="twitter:image" content=")\//, `$1${site}/`)
  .replace(/(<meta property="og:url" content=")\//, `$1${site}/`)
  .replace(/(<link rel="canonical" href=")\//, `$1${site}/`);
await writeFile(file, html);
console.log(`prepare-deploy: Vorschaubild-Adressen auf ${site} gesetzt.`);
