// Läuft als Build-Befehl auf Netlify (siehe netlify.toml) und macht die Seiten fertig fürs Netz:
// 1. Vollständige Adressen für Google und für Link-Vorschauen (WhatsApp, Instagram …). Netlify kennt die Adresse
//    der Seite (Variable URL, bei eigener Domain diese).
// 2. Stylesheet und Vorschaubild bekommen eine Prüfsumme in ihre Adresse (site.css?v=…). Browser merken sich diese
//    Dateien einen Tag lang: Ohne neue Adresse sähen Stammgäste nach einem Update die neue Seite im alten Aussehen.
// 3. sitemap.xml für Google, dazu der Hinweis darauf in robots.txt.
// Lokal (ohne NETLIFY=true) wird nichts verändert.
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export const MIT_PRUEFSUMME = ["/assets/css/site.css", "/assets/img/og.jpg"];

export const pruefsumme = (inhalt) => createHash("sha256").update(inhalt).digest("hex").slice(0, 10);

// versionen: { "/assets/css/site.css": "3f9a…", … }. Darf auch ein zweites Mal über dieselbe Seite laufen.
export function prepareHtml(html, { site, versionen }) {
  for (const [datei, v] of Object.entries(versionen)) {
    html = html.replace(new RegExp(`${datei.replaceAll(".", "\\.")}(\\?v=\\w+)?"`, "g"), `${datei}?v=${v}"`);
  }
  // Netlify schreibt die Links auf den Seiten auf die kurze Form um (/agb statt /agb.html). Google soll dieselbe sehen.
  html = html.replace(/(<(?:meta property="og:url" content|link rel="canonical" href)="[^"]*?)\.html"/g, '$1"');
  return html.replace(/(<(?:meta property="og:(?:image|url)" content|meta name="twitter:image" content|link rel="canonical" href)=")\//g, `$1${site}/`);
}

// Die eigene Adresse einer Seite (<link rel="canonical">). Nur Seiten, die bei Google erscheinen sollen, haben eine.
export const adresse = (html) => html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? null;

export function sitemap(adressen) {
  const urls = adressen.map((a) => `  <url><loc>${a}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function robots(text, site) {
  return /^Sitemap:/m.test(text) ? text : `${text.trimEnd()}\n\nSitemap: ${site}/sitemap.xml\n`;
}

export async function prepareDeploy(ordner, site) {
  const versionen = {};
  for (const datei of MIT_PRUEFSUMME) versionen[datei] = pruefsumme(await readFile(new URL(`.${datei}`, ordner)));
  const seiten = (await readdir(ordner)).filter((f) => f.endsWith(".html")).sort();
  const adressen = [];
  for (const seite of seiten) {
    const file = new URL(seite, ordner);
    const html = prepareHtml(await readFile(file, "utf8"), { site, versionen });
    if (adresse(html)) adressen.push(adresse(html));
    await writeFile(file, html);
  }
  await writeFile(new URL("sitemap.xml", ordner), sitemap(adressen.sort()));
  const rob = new URL("robots.txt", ordner);
  await writeFile(rob, robots(await readFile(rob, "utf8"), site));
  return { seiten, adressen, versionen };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const site = (process.env.SITE_URL || process.env.URL || "").replace(/\/+$/, "");
  if (process.env.NETLIFY !== "true" || !/^https?:\/\//.test(site)) {
    console.log("prepare-deploy: nichts zu tun (kein Netlify-Build oder keine URL).");
  } else {
    const { seiten, adressen } = await prepareDeploy(new URL("../public/", import.meta.url), site);
    console.log(`prepare-deploy: ${seiten.length} Seiten auf ${site} eingestellt, ${adressen.length} davon in der sitemap.xml.`);
  }
}
