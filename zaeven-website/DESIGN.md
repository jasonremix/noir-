# ZAEVEN – Tour 2027 · Design

Die Richtung kommt komplett aus dem offiziellen Tourposter „ZAEVEN ON TOUR – ZAEVEN TOUR 2027 – Die erste Tournee“. Grundlage sind nur das Poster und das ZAEVEN-Logo. Keine fremde Website und keine Design-Bibliothek wurden als Vorlage genommen.

**Leitidee:** eine Collage aus gerissenem Papier. Schwarz-weiße Fotos, ausgerissene Lila-Flächen, Klebeband und Erpresserbrief-Buchstaben liegen auf hellem, leicht fleckigem Papier. Dazu kommen die Pinselschrift „ZAEVEN“ und Kritzeleien mit dem Marker (Krone, Stern). Alles ist ein bisschen schief, aber nie unordentlich.

Die Werte stehen als CSS-Variablen in `public/assets/css/site.css`, Abschnitt `:root`. Seiten benutzen nur die Variablen.

## Farbe

| Token | Wert | Rolle |
|---|---|---|
| `--paper` | `#ebe0db` | Seitenhintergrund, immer mit Papierstruktur (`paper.jpg`) |
| `--paper-light` | `#f4eeea` | Karten, Eingabefelder, Ticket-Vorschau |
| `--ink` | `#1d1320` | Text, Linien, Button-Schatten |
| `--ink-soft` | `#4b3d50` | Nebentext, Meta-Angaben |
| `--purple` | `#7a2f8e` | Primärfarbe: Buttons, Links, Nummern, Jahreszahl |
| `--purple-deep` | `#4c1a59` | Hover und aktive Zustände |
| `--purple-night` | `#22102a` | dunkle Flächen: Ticketshop, Footer |
| `--lavender` | `#cfb0e2` | Text und Linien auf dunklen Flächen |
| `--pink` | `#e0569e` | der einzige Akzent: Ransom-„U“, gewählte Ticketart, Hinweis „Nur noch X Tickets“, Preisaktion (pinker Papierschnipsel mit ink-Text, 4,9:1) |
| `--gold-foil` / `--gold-ink` | Verlauf `#9c6c17` bis `#fff0b3` / `#3d2804` | nur das Goldene Ticket beim Heiligabend-Gewinnspiel (Ticket auf der Gewinnspiel-Seite, Hinweis auf der Startseite). Text darauf in gold-ink |
| `--ok` / `--warn` / `--error` | `#2c7a4b` / `#9a5b00` / `#b3261e` | Statusmeldungen (Einlass, Formulare) |

Gemessene Kontraste (Ziel: mindestens 4,5:1):

- Text: ink auf paper 13,9:1, ink-soft auf paper 7,8:1.
- Lila: purple auf paper 6,2:1, Weiß auf purple 8,0:1.
- Dunkle Flächen: lavender auf purple-night 9,3:1, pink auf purple-night 5,1:1.
- Status: ok 4,6:1, warn 4,7:1, error 5,7:1, jeweils auf paper-light.
- Gold: gold-ink auf der Goldfolie 6,0:1 in der Mitte, wo der Text steht (an den dunklen Rändern 3,0:1, dort steht kein Text).

Die Seite hat keinen Dark Mode. Das Poster ist hell, und die dunklen Flächen (Shop, Footer) sind feste Teile des Layouts.

## Typografie

Alle Schriften liegen selbst gehostet in `public/assets/fonts/` (SIL Open Font License). Es gibt keine Anfrage an Google Fonts, das ist wegen der DSGVO wichtig.

| Rolle | Schrift | Einsatz |
|---|---|---|
| Pinsel (`--f-brush`) | Sedgwick Ave Display | „ZAEVEN“, „TOUR 2027“, Abschnittstitel, Klebeband-Label, Songtitel der Setlist |
| Ransom-Buchstaben | Abril Fatface, Playfair Display 900, DM Serif Display | nur „ON TOUR“, jeder Buchstabe auf eigenem Papierschnipsel |
| Überschriften/UI (`--f-cond`) | Barlow Condensed 500–700 | Navigation, Buttons, Daten, Städte, Preise, Labels (meist in Versalien) |
| Fließtext (`--f-body`) | Barlow 400–600 | Texte, FAQ, Formular-Hinweise, Rechtstexte |

Skala: `--t-xs` 13 · `--t-sm` 15 · `--t-base` 17 (Fließtext, Zeilenhöhe 1,55) · `--t-md` 22 · `--t-lg` 32 · `--t-xl` 40–68 (Abschnittstitel) · `--t-2xl` 52–120 („TOUR 2027“) · `--t-3xl` 72–224 („ZAEVEN“). Fließtext wird höchstens etwa 65 Zeichen breit.

## Abstände und Raster

- 4er-Raster: `--s1` 4 · `--s2` 8 · `--s3` 12 · `--s4` 16 · `--s5` 24 · `--s6` 32 · `--s7` 48 · `--s8` 64 · `--s9` 96 · `--s10` 128.
- Inhaltsbreite: `--content` 1120 px.
- Abschnitte: `--section-y`, 56–104 px oben und unten.

## Form und Tiefe

- Radius `--r`: 2 px. Papier hat keine runden Ecken.
- `--shadow-paper`: weicher Schatten unter Karten und Zetteln.
- `--shadow-cutout`: Schlagschatten für freigestellte Collage-Teile (`filter: drop-shadow`).
- Harte Versatzschatten (`3px 3px 0 var(--ink)`) nur bei Buttons und gewählten Karten. So wirkt es gedruckt und aufgeklebt.
- Kanten zwischen hellen und dunklen Abschnitten sind gerissen (`edge-a.webp`, `edge-b.webp`), nie gerade.

## Komponenten

- **Button** `.btn`: Lila, Barlow Condensed in Versalien, mindestens 48 px hoch, harter Ink-Schatten.
  - Hover: dunkleres Lila, der Button hebt sich 1 px an.
  - Aktiv: der Button wird „gedrückt“.
  - Fokus: Papierring plus Lila-Ring (`--focus`).
  - Gesperrt: grau, ohne Schatten.
  - Varianten: `--ghost` (Umriss), `--paper` (hell auf dunklen Flächen), `--big`, `--small`, `--block`.
- **Link**: Lila, 2 px Unterstrich; beim Hover `--purple-deep`.
- **Eingabefeld** `.field__control`: paper-light, 2 px Ink-Rahmen, Fokusring wie beim Button.
- **Ticketart** `.ticket-type`: Radio-Karte. Gewählt bekommt sie einen Lila-Rahmen, einen pinken Versatzschatten und ein Häkchen, und sie dreht sich leicht. Pfeiltasten wechseln die Auswahl.
- **Tourdaten-Zeile**:
  - Nummer auf einem Lila-Pinselstrich, Wochentag und Datum, Stadt.
  - Rechts der Status („VVK ab 01.02.“, „Bald“, „Ausverkauft“, „Vorbei“) oder der Button „Tickets“.
  - Unter jeder Zeile ein Pinselstrich.
- **Ticket-Vorschau** `.ticket-stub`: Papierticket mit Abriss-Linie, Stadt in Pinselschrift, Muster-QR-Code. Es ist mit Klebeband befestigt.
- **Countdown**: vier Lila-Schnipsel (Tage, Std, Min, Sek) bis zum Vorverkaufsstart.
- **Warenkorb**: `<dialog>` als Seitenleiste mit Fokusfalle; Escape schließt ihn.
- **Navigation**: Kopfzeile bleibt oben, mit Logo links und Warenkorb rechts. Unter 1040 px Breite (Handy, Tablet) gibt es einen „Menü“-Knopf, weil die bis zu sieben Menüpunkte sonst nicht in eine Zeile passen.
- **Preisaktion** `.sale-sticker`: pinker Papierschnipsel, leicht schief, Text in ink und Versalien („Alle Preise bis … halbiert“). Im Hero und oben im Ticketshop. Preise zeigen den Aktionspreis zuerst und den normalen Preis kleiner und durchgestrichen dahinter (`.price-was`).
- **Setlist** `.setlist__sheet`: ein Zettel wie am Bühnenrand, an zwei Ecken festgeklebt. Oben das Logo, darunter die Songs in fester Reihenfolge: links die Nummer (01, 02 …) in Lila, daneben der Titel in Pinselschrift (jeder dritte in Lila) und darunter Original-Artist und Remix in Barlow Condensed.
- **Merch** `.merch__board`: Papierkarte wie beim Ticket-Alarm (Ink-Rahmen, lila Versatzschatten, oben Klebeband). Links Titel, ein Satz, der Button „Zum Merch-Shop“ und der Hinweis, dass Merch bei Shopify bezahlt wird. Rechts die Produktarten als schief aufgeklebte Papierschnipsel (Lavendel, Lila mit weißer Schrift, Weiß, Kraftpapier), Pinselschrift in Versalien. Kein Pink, das bleibt der Preisaktion. Erscheint erst, wenn der Shop offen ist.
- **Music Production** (`music-production.html`): dunkler Einstieg wie der Ticketshop. Titel in Barlow Condensed (Versalien, „Production“ in Lavendel), Untertitel in Pinselschrift, rechts das Summer-Records-Logo. Danach Paketkarten, Ablauf in vier nummerierten Schritten und das Anfrageformular als Papierkarte.
- **Buchen-Knopf auf der Paketkarte** `.package__cta`: Hauptknopf „Jetzt buchen“ (springt zum Formular „Buchen“), darunter der kleine Textlink `.package__ask` „oder erst unverbindlich anfragen“.
- **Paketkarte** `.package`: paper-light, Ink-Rahmen, Versatzschatten. Nummer lila und kursiv, Name in Versalien, Preis groß, Leistungen mit kurzem lila Strich, Button unten. „Unsere Empfehlung“ (04): lila Rahmen, Schatten und Etikett. „Premium“ (07): dunkle Karte über die ganze Breite, Etikett in Lavendel, heller Button.
- **Footer**: dunkel, mit Publikum-Silhouette, gerissener Oberkante, Logos (ZAEVEN | Summer-Records-Logo `summer-records.webp`) und Rechtslinks.

## Bilder und Icons

- Fotos sind schwarz-weiß, freigestellt und mit weißem Papierrand. Sie stammen im Moment aus dem Poster (`tools/make_assets.py`). Mit Originalfotos in hoher Auflösung werden sie schärfer.
- Papierflächen, Schnipsel, Klebeband und Pinselstriche erzeugt `tools/make_assets.py`. Das Logo kommt als Vektor aus `assets-src/logo.json`.
- Icons sind nur Linienzeichnungen im Marker-Stil (Krone, Stern) und wenige UI-Symbole als Inline-SVG. Es gibt keine Emoji und kein Icon-Paket.
- Das Vorschaubild für geteilte Links (`og.jpg`, 1200×630) baut `tools/make-og.cjs` aus denselben Bausteinen.

## Bewusst vermieden

Farbverläufe, Glas-Effekte, drei gleiche Feature-Karten, erfundene Zahlen oder Zitate, Stockfotos. Wenn etwas schief steht, ist es Absicht und bleibt klein: höchstens etwa 4 Grad, nie bei Fließtext, Preisen oder Formularen.
