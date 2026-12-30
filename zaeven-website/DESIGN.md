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
| `--purple-night` | `#22102a` | dunkle Fläche des Ticketshops |
| `--night` | `#120914` | noch dunkler, fast schwarz: Silvester-Special, Einstieg von Music Production, Footer. So liegen Special und Ticketshop nicht als eine Fläche da |
| `--lavender` | `#cfb0e2` | Text und Linien auf dunklen Flächen |
| `--pink` | `#e0569e` | der einzige Akzent: Ransom-„U“, Preisaktion (pinker Papierschnipsel mit ink-Text, 4,9:1), Schatten der gewählten Ticketart, Zähler am Warenkorb, eine Rakete im Feuerwerk, die Kerzen der Geburtstagstorte. „Nur noch X Tickets“ steht in dunklerem Pink (`#9c1f66`), damit es auf Papier lesbar ist (6,5:1) |
| `--ok` / `--warn` / `--error` | `#2c7a4b` / `#9a5b00` / `#b3261e` | Statusmeldungen (Einlass, Formulare) |

Gemessene Kontraste (Ziel: mindestens 4,5:1):

- Text: ink auf paper 13,9:1, ink-soft auf paper 7,8:1.
- Lila: purple auf paper 6,2:1, Weiß auf purple 8,0:1, ink auf lavender 9,4:1 (Hinweisstreifen).
- Dunkle Flächen: lavender auf purple-night 9,3:1, pink auf purple-night 5,1:1, lavender auf night 10,2:1.
- Status: ok 4,6:1, warn 4,7:1, error 5,7:1, jeweils auf paper-light.

### Silvester in Gold

Am 31.12. und 01.01. tauscht die Klasse `.is-gold` die Farben und Papiere aus, sonst nichts: Aufbau, Schriften und Abstände bleiben gleich. Alles, was die Farbe der Seite ausmacht, ist deshalb eine Variable in `:root` und hat unter `.is-gold` einen zweiten Wert. Eine neue Farbe im CSS bekommt immer beide.

| Token | Gold | Rolle an Silvester |
|---|---|---|
| `--paper` | `#eac667` | Goldpapier, aus Blattgold-Stücken gelegt (`gold-paper.jpg`) |
| `--paper-light` | `#fff2c9` | Karten und Felder: helles Creme, damit man Preise und Formulare gut lesen kann |
| `--ink` | `#241803` | Text, Linien, Knöpfe auf hellem Grund (mit goldener Schrift) |
| `--purple` | `#5c3d00` | dunkles Goldbraun für Links, Preise, Nummern |
| `--night` | `#150e02` | dunkle Abschnitte: Blattgold unter einem braunen Schleier. Knöpfe und Pinselstriche sind dort hellgold mit dunkler Schrift |
| `--lavender` | `#f2d27c` | Text und Linien auf dunklen Flächen |
| `--pink` | `#ffc928` | der Akzent: sattes Goldgelb |

- Kontraste: ink auf paper 10,6:1, ink-soft 6,2:1, purple 6,0:1, goldene Schrift auf den Knöpfen 12,7:1, lavender auf night 13,0:1. Fehler und Hinweise mindestens 5,4:1.
- Gold ist hier Papier und Folie, kein Farbverlauf und kein Glitzer-Effekt auf der Schrift.
- Goldene Titel auf goldenem Papier bekommen etwas mehr Pinselstrich und einen Rand in seiner Farbe, sonst verschwimmen die Buchstaben dort, wo sie über ihn hinausragen.
- Bilder aus lila Papier haben einen goldenen Zwilling (`data-gold` am `<img>`, Dateien `gold-*`). Die Fotos bleiben schwarz-weiß.
- Nicht gold: Eintrittskarten, Einlass, interner Bereich, die Logos der Partner und die Videos von WELLLO.

Die Seite hat keinen Dark Mode. Das Poster ist hell, und die dunklen Flächen (Special, Shop, Footer) sind feste Teile des Layouts.

## Typografie

Alle Schriften liegen selbst gehostet in `public/assets/fonts/` (SIL Open Font License). Es gibt keine Anfrage an Google Fonts, das ist wegen der DSGVO wichtig.

| Rolle | Schrift | Einsatz |
|---|---|---|
| Pinsel (`--f-brush`) | Sedgwick Ave Display | „ZAEVEN“, „TOUR 2027“, Abschnittstitel, Klebeband-Label, Songtitel der Setlist |
| Ransom-Buchstaben | Abril Fatface, Playfair Display 900, DM Serif Display | nur „ON TOUR“ und der Code auf dem Silvester-Gutschein, jedes Zeichen auf eigenem Papierschnipsel |
| Überschriften/UI (`--f-cond`) | Barlow Condensed 500–700 | Navigation, Buttons, Daten, Städte, Preise, Labels (meist in Versalien) |
| Fließtext (`--f-body`) | Barlow 400–600 | Texte, FAQ, Formular-Hinweise, Rechtstexte |

Skala: `--t-xs` 13 · `--t-sm` 15 · `--t-base` 17 (Fließtext, Zeilenhöhe 1,55) · `--t-md` 22 · `--t-lg` 32 · `--t-xl` 40–68 (Abschnittstitel). Die Schriften auf dem Poster haben keine festen Größen: Sie sind ein Anteil der Posterbreite (`cqi`), damit das Poster auf jedem Gerät gleich aussieht. Fließtext wird höchstens etwa 65 Zeichen breit.

## Abstände und Raster

- 4er-Raster: `--s1` 4 · `--s2` 8 · `--s3` 12 · `--s4` 16 · `--s5` 24 · `--s6` 32 · `--s7` 48 · `--s8` 64 · `--s9` 96 · `--s10` 128.
- Inhaltsbreite: `--content` 1120 px.
- Abschnitte: `--section-y`, 56–84 px oben und unten.

## Form und Tiefe

- Radius `--r`: 2 px. Papier hat keine runden Ecken.
- `--shadow-paper`: weicher Schatten unter Karten und Zetteln.
- `--shadow-cutout`: Schlagschatten für freigestellte Collage-Teile (`filter: drop-shadow`).
- Harte Versatzschatten (`3px 3px 0 var(--ink)`) nur bei Buttons und gewählten Karten. So wirkt es gedruckt und aufgeklebt.
- Kanten zwischen hellen und dunklen Abschnitten sind gerissen (`edge-a.webp`, `edge-b.webp`), nie gerade.

## Aufbau der Startseite

1. **Poster und Ticketkarte:** links das Tourposter, daneben sofort Preise und Kaufknopf. Auf dem Handy steht die Karte direkt unter dem Poster. Läuft das Geburtstagsgewinnspiel, hängt dort über dem Poster der Streifen `.gw-bar`.
2. **Silvester-Special** (dunkel, nur solange es angekündigt ist oder läuft)
3. **Tourdaten** (hell)
4. **VIP-Ticket** (hell): Pass, Leistungen, Knopf; die Limousine fährt auf der gerissenen Kante zum Ticketshop vor
5. **Ticketshop** (dunkel)
6. Story, Setlist (hell)
7. **Kollabos** (dunkel): Künstler, mit denen ZAEVEN gearbeitet hat, mit Videos
8. Fanbox (solange sie angekündigt ist), Silvester-Countdown (vorher die Ankündigung, danach die Erinnerung), Merch (sobald offen), Newsletter, FAQ, Partner (hell)
9. **Footer** (dunkel)

Dunkle Abschnitte liegen nie direkt aufeinander, dazwischen ist immer Papier.

## Komponenten

- **Poster** `.poster`: die Collage aus dem Tourposter, `ON TOUR` in Ransom-Buchstaben, darunter das lila Band mit ZAEVEN.
  - Der Pinselschriftzug `.brush-word` ist echter Text mit einer Maske (`drybrush.webp`). Ihre Lücken lassen die Buchstaben gemalt aussehen, wie auf dem gedruckten Poster.
- **Ticketkarte** `.offer__card`: Papierkarte mit Ink-Rahmen und lila Schatten, beide Preise, ein Knopf, eine Zeile Text. Der pinke Schnipsel der Preisaktion „hält“ die Karte fest, ohne Aktion ist es ein Klebeband.
- **Hinweisstreifen** `.strip` unter der Ticketkarte: `--night` für das Silvester-Special (mit Rakete), `--party` in Lavendel für das Geburtstagsgewinnspiel (mit Torte). Links die Zeichnung, daneben der Text. Höchstens diese zwei.
- **Gewinnspiel-Streifen oben** `.gw-bar`: Lavendel-Papier in voller Breite, unten abgerissen, hängt unter der Kopfzeile heraus. Torte, Name, Gewinne in einer Zeile und ein lila Pfeil (ab 600 px mit „Jetzt mitmachen“). Er ersetzt `--party` überall, wo man den Hinweis sonst erst nach dem Scrollen sieht: unter 900 px Breite und in niedrigen Fenstern. Immer nur einer von beiden ist sichtbar. Beim Laden darf durch ihn nichts springen (`gw-bar.js`).
- **Silvester-Special** `.special`: Nachthimmel mit gezeichnetem Feuerwerk (Linien wie mit dem Marker, Inline-SVG). Sie stehen neben dem Text, nie dahinter. Bewegt sich die Seite, steigen an denselben Stellen echte Raketen auf, und „Rakete starten“ oder ein Tipp in den Himmel schickt eine eigene los. Die Zahl „70 %“ in Pinselschrift ist das Größte im Abschnitt.
- **Silvester-Countdown** `.nye`: füllt den ganzen Bildschirm. Die Nacht fällt wie ein Vorhang über die Seite, davor hängt ein Abreißkalender am Nagel. Jede Zahl ist ein anderer Zettel in der Schrift einer Ransom-Letter, um sie brennt ein Kreis aus Wunderkerzen ab: eine Runde ist eine Minute, am Ende eine Sekunde. Unten steht das Publikum. In den letzten zehn Sekunden wächst der Kalender, und der Himmel wird heller. Logo, Titel und „Schließen“ bleiben immer frei.
- **Kleiner Zähler** `.nye-badge`: ein Kalenderblatt mit Restzeit, unten links, nur in den letzten zehn Minuten des Jahres und kurz danach. Rechts sitzt die Support-Bubble.
- **Silvester-Foto** `.nye-photo`: ein Sofortbild mit Klebeband in `#countdown`. Vorher zeigt es das Blatt mit der 10, danach „2027“ und ein gelbes Abspielzeichen. Es bleibt auch dann golden, wenn die Seite wieder lila ist, denn es ist die Erinnerung an diese Nacht. Die Ankündigung im Silvester-Special (`.nye-note`) ist nur eine Zeile mit dem Kalenderblatt, kein dritter Hinweisstreifen.
- **VIP-Pass** `.pass`: ein Backstage-Pass am Band, lila Papier, Maskenfoto, „VIP“ in Ransom-Buchstaben, unten das Summer-Records-Logo. Seine Schriften sind ein Anteil der Passbreite (`cqi`).
- **VIP-Leistungen** `.vip__perks`: drei Zeilen mit Marker-Symbol und Pinselstrich darunter, wie bei den Tourdaten.
- **Limousine** `.limo`: gezeichnet, dunkles Lila mit Papierrand, das Summer-Records-Logo auf der Tür. Der Chauffeur zieht die Mütze.
- **„Spendiert von“** `.sponsor`: kleiner Text, dahinter das Summer-Records-Logo in Zeilenhöhe statt des Namens. Nie größer als der Text der Leistungen, denn die sind die Hauptsache.
- **Gutschein** `.coupon`: Papierticket mit Abrisslinie und zwei Kerben. Oben der Code in Ransom-Buchstaben, ein Wort pro Zeile, darunter „Code kopieren“. Unten die Preise mit Code, der normale Preis durchgestrichen und dazu „ohne Code 14,95 €“, damit niemand die Ersparnis falsch versteht. Der Gutschein liegt gerade, denn er trägt Preise.
- **Button** `.btn`: Lila, Barlow Condensed in Versalien, mindestens 48 px hoch, harter Ink-Schatten.
  - Hover: dunkleres Lila, der Button hebt sich 1 px an.
  - Aktiv: der Button wird „gedrückt“.
  - Fokus: Papierring plus Lila-Ring (`--focus`).
  - Gesperrt: grau, ohne Schatten.
  - Varianten: `--ghost` (Umriss), `--paper` (hell auf dunklen Flächen), `--big`, `--small`, `--block`.
- **Link**: Lila, 2 px Unterstrich; beim Hover `--purple-deep`.
- **Eingabefeld** `.field__control`: paper-light, 2 px Ink-Rahmen, Fokusring wie beim Button.
- **Ticketart** `.ticket-type`: Radio-Karte. Gewählt bekommt sie einen Lila-Rahmen, einen pinken Versatzschatten und ein Häkchen, und sie dreht sich leicht. Jede Karte ist so hoch wie ihr Inhalt, wie zwei verschieden große Zettel. Pfeiltasten wechseln die Auswahl.
- **Tourdaten-Zeile**:
  - Nummer auf einem Lila-Pinselstrich, Wochentag und Datum, Stadt.
  - Rechts der Button „Tickets“ oder der Status („Bald“, „Ausverkauft“, „Vorbei“).
  - Unter der Stadt in Lila `.date__note`: „Hochverlegt …“, „Zusatzshow · Support: …“.
  - Unter jeder Zeile ein Pinselstrich.
- **Ticket-Vorschau** `.ticket-stub`: Papierticket mit Abriss-Linie, Stadt in Pinselschrift, Muster-QR-Code. Es ist mit Klebeband befestigt.
- **Countdown** `.countdown`: vier Lila-Schnipsel (Tage, Std, Min, Sek), nur im Silvester-Special: erst bis zum Start, dann bis zum Ende.
- **Warenkorb**: `<dialog>` als Seitenleiste mit Fokusfalle; Escape schließt ihn.
- **Navigation**: Kopfzeile bleibt oben, mit Logo links und Tickets-Knopf bzw. Warenkorb rechts. Sie ist auf allen Seiten gleich und wird wie der Footer aus `tools/seiten.mjs` in die Seiten geschrieben. Unter 1040 px Breite (Handy, Tablet) gibt es einen „Menü“-Knopf, weil die bis zu sieben Menüpunkte sonst nicht in eine Zeile passen.
- **Preisaktion** `.sale-sticker`: pinker Papierschnipsel, leicht schief, Text in ink und Versalien („Alle Preise bis … halbiert“). Auf der Ticketkarte und oben im Ticketshop. Preise zeigen den Aktionspreis zuerst und den normalen Preis kleiner und durchgestrichen dahinter (`.price-was`).
- **Setlist** `.setlist__sheet`: ein Zettel wie am Bühnenrand, an zwei Ecken festgeklebt. Oben das Logo, darunter die Songs in fester Reihenfolge: links die Nummer (01, 02 …) in Lila, daneben der Titel in Pinselschrift (jeder dritte in Lila) und darunter Original-Artist und Remix in Barlow Condensed.
- **Merch** `.merch__board`: Papierkarte wie beim Newsletter (Ink-Rahmen, lila Versatzschatten, oben Klebeband). Links Titel, ein Satz, der Button „Zum Merch-Shop“ und der Hinweis, dass Merch bei Shopify bezahlt wird. Rechts die Produktarten als schief aufgeklebte Papierschnipsel (Lavendel, Lila mit weißer Schrift, Weiß, Kraftpapier), Pinselschrift in Versalien. Kein Pink, das bleibt der Preisaktion. Erscheint erst, wenn der Shop offen ist.
- **Fanbox** `.fanbox__box`: eine gezeichnete Box, unten fast schwarz, der Deckel aus lila Papier, rundherum Papierrand wie bei der Limousine. Vorn das ZAEVEN-Logo, darunter der Name in Pinselschrift und eine Banderole in Lavendel: „Limitiert auf der Tour“. Auf der Seite klebt ein Zettel „Inhalt: ?“. Der Deckel steht einen Spalt offen, und heraus kommt nur Licht: Was drin ist, zeigt die Zeichnung erst, wenn es feststeht. Dahinter Strahlen in blassem Lila, in Gold nur an Silvester.
- **Kollabo** `.collab`: dunkel wie im Kino, denn die Videos sind schwarz. Der Name ist der Schriftzug des Künstlers, nicht unsere Pinselschrift. Bei WELLLO ist er aus dem Video nachgezeichnet: Die drei L fallen herunter, und der Fuß des letzten läuft als Linie über die ganze Breite, von Weiß nach Pink. An ihrem Ende steht wie im Abspann eines Films, was ZAEVEN bei allen gezeigten Songs gemacht hat, mit dem ZAEVEN-Schriftzug (`.collab__credit`); er geht an wie ein Leuchtschild, sobald die Linie angekommen ist.
- **Video** `.clip`: Startbild mit Titel, unten links ein lila Abspielknopf wie unsere Buttons (56 px, harter Schatten). Die ganze Fläche ist der Knopf. Danach übernimmt die Leiste des Browsers. Nichts spielt von allein. Vier Videos stehen am Computer und auf dem Tablet zu zweit, auf dem Handy untereinander.
- **Partner** `.partner`: jedes Logo auf einem eigenen weißen Papierschnipsel mit Klebeband, der ganze Schnipsel ist der Link. Fremde Logos bleiben genau so, wie sie sind: gerade, in ihren Farben, ohne Schatten oder andere Effekte und nie mit dem ZAEVEN-Logo zusammen auf einer Karte (Regeln von NordVPN). Schief sind nur Papier und Klebeband. Rund um das NordVPN-Logo bleibt mindestens ein Viertel seiner Breite frei, so viel Rand hat auch die Originaldatei. Breite Logos wie pick’em bekommen `.partner__wide`, damit alle etwa gleich groß wirken.
- **Music Production** (`music-production.html`): dunkler Einstieg wie der Ticketshop. Titel in Barlow Condensed (Versalien, „Production“ in Lavendel), Untertitel in Pinselschrift, rechts das Summer-Records-Logo. Danach Paketkarten, Ablauf in vier nummerierten Schritten und eine Papierkarte mit den beiden Formularen.
- **Schalter** `.switch`: zwei Felder nebeneinander, „Buchen“ und „Anfragen“. Das gewählte ist lila mit weißer Schrift, darunter steht nur dieses eine Formular. Beide Felder sind Links (`#buchen`, `#anfrage`), man kann also direkt auf ein Formular verlinken.
- **Hinweis** `.notice`: lavendelfarbene Fläche mit lila Balken links, für einen wichtigen Satz über einem Formular.
- **Buchen-Knopf auf der Paketkarte** `.package__cta`: Hauptknopf „Jetzt buchen“ (springt zum Formular „Buchen“), darunter der kleine Textlink `.package__ask` „oder erst unverbindlich anfragen“.
- **Paketkarte** `.package`: paper-light, Ink-Rahmen, Versatzschatten. Nummer lila und kursiv, Name in Versalien, Preis groß, Leistungen mit kurzem lila Strich, Button unten. „Unsere Empfehlung“ (04): lila Rahmen, Schatten und Etikett. „Premium“ (07): dunkle Karte über die ganze Breite, Etikett in Lavendel, heller Button.
- **Support-Bubble** `.chat-bubble`: eine ausgeschnittene lila Sprechblase mit Papierrand und hartem Schatten, fest unten rechts. Auf dem Handy 60 px breit, am Computer 76 px. Das Wort „Support“ steht erst ab 1480 px daneben, denn dort verdeckt es nichts.
- **Support-Chat** `.chat`: oben ein dunkler Kopf mit gerissener Kante, darunter Papier. Fragen stehen rechts auf Lila, Antworten links auf einer Papierkarte mit Ink-Rahmen, Preise und Termine darin als Liste. Vorschläge `.chat__chip` sind Umriss-Knöpfe. Am Computer ist es ein Fenster neben der Seite, auf dem Handy der ganze Bildschirm. Klappt dort die Tastatur auf, passt er in den Platz darüber. Der Bot stellt sich als Bot vor, ohne erfundenen Namen und ohne Foto.
- **Geburtstagstorte** `.cake` (Gewinnspiel-Seite): gezeichnet, mit Papierrand wie ausgeschnitten. Der Teig ist das lila Papier vom Poster, Guss und Perlen sind weiß, vorn steht das ZAEVEN-Logo. Die beiden Kerzen sind die Zahl „21“, pink-weiß gestreift. Sie ist das Größte auf der Seite.
- **Wimpelkette** `.bunting`: Wimpel in Lila, Weiß, Pink und Lavendel an einer Schnur, oben über die ganze Fensterbreite. Sie hängt über nichts, was man lesen muss.
- **Gewinne** `.prizes`: drei verschiedene Zeichnungen statt drei gleicher Karten: ein Scheck, ein Handy mit der Gewinn-Mail, ein Stapel Gutscheine. Daneben die Anzahl in Lila und der Name groß. Das Handy ist selbst gezeichnet, ohne Apple-Logo und ohne Produktfoto. Auf Scheck und Gutschein steht derselbe Wert wie daneben im Text. Der Hinweis auf der Startseite nennt nur „15 Gutscheine“: Der Wert steht nie ohne den Zusatz da, wofür sie gelten.
- **Warnung vor Fakes** `.gw-warn`: blasses Pink mit pinkem Balken links. Steht direkt unter dem Formular, weil Betrüger genau mit solchen Gewinnen locken.
- **Footer**: dunkel, mit gerissener Oberkante, beiden Logos (ZAEVEN und Summer Records, `summer-records.webp`) und drei Spalten: Tour 2027, Summer Records, Rechtliches (mit „Vertrag widerrufen“). Auf der Startseite steht darüber die Publikum-Silhouette.

## Bewegung

Alles bewegt sich wie Papier, Farbe und Klebeband auf einem Tisch: Schnipsel fliegen ein und werden festgeklebt, Titel werden gemalt, der VIP-Pass pendelt am Band, Konfetti ist gerissenes Papier. Kein sanftes Einblenden, kein Zoom, kein Hüpfen ohne Grund.

- **Der fertige Zustand ist der Normalfall.** Das CSS beschreibt das stehende Bild. Animationen hängen an der Klasse `.is-moving`. Ohne JavaScript, bei „Bewegung reduzieren“ und nach „Animationen anhalten“ fehlt also nichts, es steht nur still. Die Tests achten darauf. Der Knopf zählt mehr als das Gerät: Auch bei „Bewegung reduzieren“ kann man die Animationen einschalten.
- **Das Poster wartet auf seine Bilder.** Mit langsamem Internet fliegt jedes Teil erst ein, wenn sein Bild da ist.
- **Lesen geht vor.** Text, Preise und Formulare stehen still. Schnee und Konfetti ziehen nur kurz darüber.
- **Das ZAEVEN-Logo wird nie verdeckt.** Der Schnee fällt dahinter vorbei, Feuerwerk bleibt auf Abstand.
- **Weihnachten** (`.is-xmas`, bis 26.12.): ausgeschnittene Papierflocken, die auf Buchstaben und Karten liegen bleiben, eine gezeichnete Lichterkette, die Krone wird zur Weihnachtsmütze (nie auf einem Foto), und die Limousine bringt ein Geschenk mit.
- **Silvester:** Feuerwerk aus Marker-Strichen. Auf Nacht in Weiß, Lavendel, Lila und Pink, auf Papier in Lila-Tönen und Pink, im goldenen Look in Gold, Orange und Weiß. Schrift aus Funken nur dort, wo sie ganz zu sehen ist. Jedes Zeichen braucht seine Striche in `STROKES` (`motion.js`), sonst fehlt es am Himmel.
- **Von Lila zu Gold:** Ist die Seite um 0:00 Uhr offen, zieht jemand einen gerissenen Bogen Goldpapier von oben nach unten über das Fenster, und darunter ist alles golden. In der Nacht zum 02.01. kommt genauso das lila Papier zurück.
- **Countdown:** Jedes Blatt reißt ab, fällt und dreht sich, als hinge es an einem echten Kalender. Bei 0 fliegen Funken, der Kalender zerreißt, Raketen steigen und schreiben „2027“ an den Himmel. An derselben Stelle landen danach die Papierbuchstaben, darunter steht „Frohes neues Jahr!“. Raketen, die um 0 Uhr schon fliegen, wechseln die Farbe mit der Seite. Ohne Bewegung zählt er genauso, nur wechseln die Blätter still. Er spielt keinen Ton.
- **Geburtstag:** Sobald die Torte zu sehen ist, gehen die Kerzen nacheinander an und flackern. Ein Tipp auf die Torte oder auf „Kerzen auspusten“ bläst sie aus: Die Flammen kippen zur Seite, Rauch steigt auf, Konfetti fliegt, und kurz darauf brennen sie wieder. Die Gewinne werden wie Papier hingelegt, auf dem Handy rutscht die Gewinn-Mail herein. Am 22.01. um 0:00 Uhr schreibt das Feuerwerk auf der Startseite „21“.
- **Fanbox:** In der Box rumpelt es, dann springt der Deckel einen Spalt auf, und ein paar Papierschnipsel fliegen heraus. Danach steht sie ruhig da. Ein Tipp schließt sie und lässt sie noch einmal aufspringen.
- **Support-Bubble:** Sie ploppt einmal auf, wenn jemand auf die Website kommt, und kurz darauf bewegen sich ihre drei Punkte. Beim Weiterklicken steht sie still.
- **Nie beides zugleich:** Der Schnee hört auf, bevor das Feuerwerk beginnt.
- **Schnell bleiben:** Zuerst kommt die Seite: Schnee und Feuerwerk oben beginnen erst, wenn sie geladen ist. Gezeichnet wird nur, was gerade zu sehen ist. Kommt ein Handy nicht mit, fallen weniger Flocken und steigen weniger Raketen, zuletzt bleibt nur der Schnee, der schon liegt. 30 Bilder pro Sekunde reichen dafür aus, mehr zeigt ein iPhone im Stromsparmodus nie. Kein Stroboskop: Der Lichtschein einer Rakete ist klein und blass. In der Mitternachts-Show blitzt höchstens ein Zehntel der Fläche, die die WCAG (2.3.1) erlaubt.

## Bilder und Icons

- Fotos sind schwarz-weiß, freigestellt und mit weißem Papierrand. Sie stammen im Moment aus dem Poster (`tools/make_assets.py`). Mit Originalfotos in hoher Auflösung werden sie schärfer.
- Papierflächen, Schnipsel, Klebeband, Pinselstriche und das Gold erzeugt `tools/make_assets.py`. Das Logo kommt als Vektor aus `assets-src/logo.json`.
- Die Bilder sind so klein gerechnet, wie es ohne sichtbaren Unterschied geht (WebP, Startseite zusammen rund 1,1 MB). Neue Bilder bitte auch verkleinern, viele Fans kommen mit dem Handy.
- Icons sind nur Linienzeichnungen im Marker-Stil (Krone, Stern, Feuerwerk, VIP-Leistungen) und wenige UI-Symbole als Inline-SVG. Es gibt keine Emoji und kein Icon-Paket.
- **Website-Icon**: das „E“ aus dem Logo, also seine drei Striche, weiß auf Schwarz wie das Logo selbst. Quadratisch, das iPhone rundet die Ecken selbst. Der ganze Schriftzug wäre in dieser Größe nicht lesbar.
- Das Vorschaubild für geteilte Links (`og.jpg`, 1200×630) baut `tools/make-og.cjs` aus dem Poster der Startseite. Darauf stehen keine Preise und keine Aktionen, denn das Bild bleibt monatelang in alten Nachrichten stehen.

## Bewusst vermieden

Farbverläufe (außer Lichtschein), Glas-Effekte, drei gleiche Feature-Karten, erfundene Zahlen oder Zitate, Stockfotos. Wenn etwas schief steht, ist es Absicht und bleibt klein: höchstens etwa 4 Grad, nie bei Fließtext, Preisen oder Formularen.
