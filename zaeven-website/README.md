# ZAEVEN – Tour 2027 · Website mit Ticketshop

Offizielle Website zur ersten ZAEVEN-Tour, gestaltet nach dem Tourposter, mit eigenem Ticketshop.

- **Startseite:**
  - Tourposter, daneben die Preise und der Knopf „Tickets kaufen“
  - Weihnachts-Look mit Schnee und Lichterkette, bis 26.12.
  - Silvester-Special: Gutscheincode mit Countdown und Feuerwerk, erscheint und verschwindet von selbst
  - Silvester: am 31.12. und 01.01. ist die ganze Website gold. Ab 23:50 Uhr zählt sie von 10 bis 0, danach kann man sich den Countdown immer wieder ansehen
  - 13 Tourdaten, mit Hinweis auf Hochverlegung, Zusatzshow und Support Act
  - VIP-Ticket: Meet & Greet, Essen und Chauffeur, spendiert von Summer Records
  - Ticketshop (Stehplatz 29,90 €, VIP 45,00 €, bis 31.01.2027 zum halben Preis)
  - Setlist
  - Tour-Newsletter: jeden Freitag eine neue Info zur Tour, die erste Mail kommt sofort
  - FAQ
- **Weitere Seiten:** Geburtstagsgewinnspiel (Auslosung am 22.01.2027), Music Production (Pakete buchen oder anfragen), „Vertrag widerrufen“, Rechtstexte
- **Kasse:** Stripe Checkout. Karte, Apple Pay, Google Pay, PayPal usw., je nachdem, was im Stripe-Konto aktiviert ist.
- **Tickets:**
  - Nach der Zahlung zeigt die Danke-Seite das E-Ticket mit QR-Code.
  - Zusätzlich kommt es per E-Mail (über Resend).
  - Jeder Code ist nur einmal gültig.
- **Einlass:** `/einlass.html` mit PIN. Das Handy scannt die QR-Codes und warnt bei doppelten, gefälschten oder erstatteten Tickets.
- **Kontingent:** Es wird nie mehr verkauft als freigegeben, auch wenn viele gleichzeitig kaufen. Getestet: 25 parallele Käufer bei 10 Plätzen ergeben genau 10 Verkäufe.

Alles läuft auf **Netlify** (Hosting, Functions, Blobs-Speicher, Forms). Eine eigene Datenbank und ein eigener Server sind nicht nötig.

```
public/                 die Website (HTML, CSS, JS, Bilder, Schriften)
  assets/js/tour-data.js  ← Termine, Preise, VIP-Leistungen, Aktionen, Silvester-Special, Kontingente, Veranstalter: HIER wird gepflegt
  assets/js/newyear.js      Silvester: wann die Website gold ist und wann der Countdown läuft (countdown.js: der Countdown selbst)
  assets/js/motion.js       alle anderen Animationen: Schnee, Lichterkette, Feuerwerk, Geburtstagstorte, Fanbox, VIP-Pass, Limousine, Konfetti
netlify/functions/      Kasse, Stripe-Webhook, Bestellung, Ticket, Einlass, Verfügbarkeit, Newsletter, Gewinnspiel, Widerruf
netlify/lib/            Shop-Logik, E-Mail, Newsletter, Musikpakete, Hilfen
  newsletter-content.mjs  ← Texte und Reihenfolge der Newsletter-Ausgaben
tools/                  lokaler Testserver, Bild-Generator, Deploy-Helfer
  seiten.mjs              ← Menü und Fußzeile aller Seiten (danach `npm run seiten`)
tests/                  automatische Tests von Ticketshop, VIP, Special, Newsletter, Gewinnspielen, Musikpaketen, Animationen, Silvester und allen Seiten
DESIGN.md               Farben, Schriften, Komponenten, Bewegung
```

---

## Online stellen – Schritt für Schritt

### 1. Bei Netlify anlegen (aus GitHub)

1. Auf https://app.netlify.com ein Konto anlegen und „Add new site“ → „Import an existing project“ → GitHub wählen.
2. Das Repository `jasonremix/noir-` auswählen. Den Branch nehmen, auf dem die Website liegt (am besten erst nach `main` mergen).
3. **Base directory:** `zaeven-website`. Alles andere füllt Netlify aus `netlify.toml` aus (Publish `public`, Functions `netlify/functions`).
4. „Deploy“ klicken. Nach etwa einer Minute ist die Seite unter `https://<name>.netlify.app` erreichbar.

> Wichtig: **Nicht** per Drag-and-Drop hochladen. Dann laufen die Functions nicht, und ohne Functions gibt es keinen Ticketshop. Nur der Weg über GitHub (oder die Netlify-CLI) richtet alles ein.

Nach jedem Push auf den Branch baut Netlify die Seite automatisch neu.

### 2. Formulare einschalten (Anfragen für Music Production)

Netlify → Site configuration → **Forms** → „Enable form detection“, dann einmal neu deployen. Die Anfragen erscheinen unter Forms → `musikproduktion`. Jede Anfrage kommt außerdem sofort per E-Mail, wenn Resend eingerichtet ist (Schritt 4).

### 3. Stripe einrichten

1. Ein Stripe-Konto anlegen (https://dashboard.stripe.com) und das Unternehmen verifizieren. Zum Testen reicht erst einmal der **Testmodus**.
2. **Zahlungsmethoden:** Settings → Payment methods. Karte, Apple Pay, Google Pay und PayPal einschalten.
   - **SEPA-Lastschrift** darf an sein. Ihre Zahlung bestätigt sich erst nach Tagen (bis zu 14 Bankarbeitstage). So lange bleiben die Tickets reserviert (21 Tage). Die Tickets kommen erst, wenn Stripe `checkout.session.async_payment_succeeded` meldet. Bei `…async_payment_failed` werden die Plätze wieder frei. Beide Ereignisse muss der Webhook empfangen.
   - Eine Lastschrift kann der Käufer bei seiner Bank bis zu 8 Wochen lang zurückbuchen lassen. Stripe meldet das als Streitfall (`charge.dispute.created`, auch bei Kreditkarten-Rückbuchungen). Dann storniert der Shop die Tickets der Bestellung und gibt die Plätze wieder frei.
3. **API-Schlüssel:** Developers → API keys → „Secret key“ kopieren (`sk_test_…` bzw. später `sk_live_…`).
4. **Webhook:** Developers → Webhooks → „Add endpoint“.
   - URL: `https://<deine-domain>/api/stripe-webhook`
   - Events:
     - `checkout.session.completed`
     - `checkout.session.async_payment_succeeded`
     - `checkout.session.async_payment_failed`
     - `checkout.session.expired`
     - `charge.refunded`
     - `charge.dispute.created`
   - Danach das „Signing secret“ kopieren (`whsec_…`).
5. Optional: Settings → Emails → „Successful payments“ einschalten. Dann bekommen Käufer zusätzlich die Zahlungsquittung von Stripe.

### 4. E-Mail-Versand der Tickets (Resend)

1. Konto bei https://resend.com anlegen und unter „Domains“ die eigene Domain eintragen. Die angezeigten DNS-Einträge beim Domain-Anbieter setzen.
2. Unter „API Keys“ einen Schlüssel erstellen.

Ohne Resend funktioniert der Shop trotzdem: Das Ticket erscheint dann nur auf der Danke-Seite. Man kann es dort drucken, als Screenshot sichern oder einzeln öffnen. Die E-Mail fehlt. Für den echten Verkauf sollte Resend eingerichtet sein.

Der **Tour-Newsletter** braucht Resend zwingend. Ohne `RESEND_API_KEY` und `MAIL_FROM` nimmt das Formular keine Anmeldungen an und sagt das freundlich.

Bei Resend unter Domains → die eigene Domain → „Click tracking“ und „Open tracking“ **ausgeschaltet** lassen. So steht es auch in der Datenschutzerklärung.

### 5. Umgebungsvariablen bei Netlify

Netlify → Site configuration → **Environment variables** → „Add a variable“. Geheimnisse gehören **nur hierhin**, nie in den Code und nie ins Repository.

| Variable | Pflicht | Inhalt |
|---|---|---|
| `STRIPE_SECRET_KEY` | ja | `sk_test_…` zum Testen, `sk_live_…` für den echten Verkauf |
| `STRIPE_WEBHOOK_SECRET` | ja | `whsec_…` vom Webhook aus Schritt 3 (Test- und Live-Webhook haben verschiedene) |
| `TICKET_SECRET` | ja | lange Zufallszeichenfolge, z. B. 40 Zeichen aus einem Passwort-Generator. **Nach Verkaufsstart nie mehr ändern**, sonst passen die Ticket-Codes nicht mehr. |
| `CHECKIN_PIN` | für den Einlass | mindestens 6 Zeichen; damit meldet sich das Einlass-Team an |
| `RESEND_API_KEY` | für E-Mails | Schlüssel aus Schritt 4 |
| `MAIL_FROM` | für E-Mails | Absender, z. B. `ZAEVEN Tickets <tickets@deine-domain.de>` (Domain muss bei Resend bestätigt sein). Typische Tippfehler vom Handy wie `‹ ›` statt `< >` oder ein Leerzeichen in der Adresse korrigiert die Seite selbst; ist der Wert gar keine Adresse, steht das im Funktions-Log. |
| `MAIL_REPLY_TO` | nein | Adresse, an die Antworten auf Ticket- und Newsletter-Mails gehen |
| `ANFRAGE_AN` | nein | Adresse, an die Nachrichten aus dem Support-Chat gehen, außerdem Anfragen, Buchungen und Widerrufe für Musikpakete. Ohne sie gehen sie an `MAIL_REPLY_TO`, sonst an info@zaeven.eu. |
| `NEWSLETTER_FROM` | nein | eigener Absender für den Newsletter, z. B. `ZAEVEN Tour <news@deine-domain.de>`. Ohne ihn kommt der Newsletter von `MAIL_FROM`. |
| `SITE_URL` | nein | nur falls die Links in den Newsletter-Mails auf eine andere Adresse zeigen sollen als die Hauptdomain der Netlify-Seite |
| `PRESALE_START` | nein | nur zum Testen: z. B. `2026-12-01T10:00:00+01:00`, öffnet den Shop sofort. **Vor dem echten Start wieder löschen.** |
| `SHOP_PAUSED` | nein | `1` hält den Verkauf sofort an (z. B. bei einer Panne) |
| `STRIPE_TERMS_CONSENT` | nein | `1` = Käufer müssen in der Stripe-Kasse die AGB bestätigen (dazu in Stripe unter Settings → Public details die AGB-URL eintragen) |
| `STRIPE_INVOICES` | nein | `1` = Stripe erstellt zu jeder Bestellung eine Rechnung (kostet bei Stripe extra) |
| `VOUCHERS` | nein | Gutscheincodes, siehe „Gutscheine“ unter „Im Betrieb“. Leer = keine Gutscheine. Der Code vom Silvester-Special gehört nicht hierhin, er steht in `tour-data.js`. |
| `GIVEAWAY_PIN` | für die Gewinnspiele | mindestens 8 Zeichen; damit öffnest du `/gewinnspiel-admin.html` (Gewinnerliste). Fehlt sie oder ist sie zu kurz, sagt dir die Seite beim Anmelden, was von beidem es ist. Die Auslosung selbst läuft auch ohne. |

Nach dem Ändern von Variablen: Deploys → „Trigger deploy“, damit sie wirken.

### 6. Kontingente eintragen (Pflicht vor dem Verkauf)

In `public/assets/js/tour-data.js` steht bei jeder Stadt `capacity: { stehplatz: null, vip: null }`. **`null` heißt: In dieser Stadt wird nichts verkauft.** Das ist eine Sicherung, damit nie unbegrenzt Tickets rausgehen.

Sobald die Hallen feststehen, die Zahlen eintragen, z. B.:

```js
{ id: "berlin", code: "BER", date: "2027-08-06", city: "Berlin", venue: "Columbia Theater", doors: "19:00", start: "20:00", capacity: { stehplatz: 800, vip: 50 } },
```

`venue`, `doors` und `start` erscheinen dann automatisch auf der Website, im Ticket und in der Kasse. Danach committen und pushen; Netlify veröffentlicht von selbst. Auch Preise, VVK-Start und die VIP-Beschreibung (`note`) werden in dieser Datei gepflegt.

Drei Angaben sind freiwillig und erscheinen bei den Tourdaten, im Ticketshop, auf dem Ticket, in den Mails und im Support-Bot:

- `moved: true`: hochverlegt. Solange `venue` leer ist, steht dort „Hochverlegt in eine größere Location“.
- `extra: true`: Zusatzshow.
- `support: "WELLLO"`: Support Act.

Neue Stadt: außerdem ihre Koordinaten in `support-words.js` (`PLACES`) und die festen Texte in `public/index.html` anpassen, `npm test` meldet das meiste davon.

### 7. Rechtstexte

Impressum, Datenschutz, Ticket-AGB, AGB Musikproduktion und die Teilnahmebedingungen beider Gewinnspiele sind ausgefüllt. Auftragsverarbeitungsverträge (DPA) mit Netlify und Resend schließt du im jeweiligen Konto ab.

Die Texte sind eine solide Vorlage, aber **keine Rechtsberatung**. Bitte von einer Anwältin oder einem Anwalt bzw. einem Rechtstext-Dienst prüfen lassen, gerade die Ticket-AGB und die Widerrufsbelehrung. Das amtliche Muster der Belehrung sieht auch eine Telefonnummer vor, auf der Website steht bisher keine.

### 8. Eigene Domain

Netlify → Domain management → „Add a domain“. Entweder die Nameserver zu Netlify umstellen oder beim Anbieter die angezeigten DNS-Einträge setzen. Das HTTPS-Zertifikat kommt automatisch.

Danach:

- Die Webhook-URL in Stripe auf die neue Domain ändern.
- Einmal neu deployen. `tools/prepare-deploy.mjs` macht die Seiten bei jedem Deploy von selbst fertig:
  - Es trägt die Domain in die Link-Vorschau (WhatsApp, Instagram usw.) und in die Adressen für Google ein.
  - Es schreibt `sitemap.xml` und den Hinweis darauf in `robots.txt`.
  - Stylesheet und Vorschaubild bekommen eine Prüfsumme in ihre Adresse. So sehen auch Stammgäste nach einem Update sofort das neue Aussehen.

### 9. Testlauf vor dem echten Verkauf

1. Mit **Test-Schlüsseln** und `PRESALE_START` in der Vergangenheit deployen. In `tour-data.js` für eine Stadt testweise ein Kontingent eintragen.
2. Ticket kaufen mit Stripe-Testkarte `4242 4242 4242 4242`, beliebigem Datum in der Zukunft und beliebiger Prüfziffer.
3. Prüfen, ob die Danke-Seite mit QR-Code erscheint, die E-Mail ankommt und `/einlass.html` den Code als „Gültig“ und beim zweiten Scan als „Schon eingecheckt“ zeigt.
4. In Stripe die Zahlung erstatten. Das Ticket wird dann automatisch ungültig, und der Platz ist wieder frei.
5. Für den Start:
   - `PRESALE_START` löschen.
   - `STRIPE_SECRET_KEY` und `STRIPE_WEBHOOK_SECRET` auf die **Live**-Werte umstellen (Live-Webhook separat anlegen).
   - Echte Kontingente eintragen und neu deployen.

Der Vorverkauf läuft seit **Freitag, 11.12.2026, 16:00 Uhr** (`presaleStart` in `tour-data.js`). Vor diesem Zeitpunkt steht auf der Website „Vorverkauf ab …“, und die Kasse ist zu. Die Uhrzeit kommt vom Server, an der Handy-Uhr lässt sich nichts drehen.

**Testen, während der Verkauf schon läuft:** In Netlify für `STRIPE_SECRET_KEY` und `STRIPE_WEBHOOK_SECRET` bei „Deploy Previews“ eigene **Test**-Werte eintragen und einen Test-Webhook auf die Vorschau-Adresse (`https://deploy-preview-<Nr>--<projekt>.netlify.app/api/stripe-webhook`) anlegen. Mit einem Test-Schlüssel nutzt der Shop auf der Vorschau-Adresse einen eigenen Speicher (`zaeven-tickets-test`): Testkäufe belegen keine echten Plätze, und Testtickets gelten nicht am echten Einlass. Deshalb eine Vorschau **nie live schalten** (siehe „Im Betrieb“). SEPA testen mit der Stripe-Test-IBAN `DE89370400440532013000` (klappt) oder `DE62370400440532013001` (scheitert).

**Zahlungsart vorübergehend abschalten:** In `tour-data.js` unter `pausedPaymentMethods` die Stripe-Namen eintragen, z. B. `["sepa_debit"]` für Lastschrift. Die Kasse bietet sie dann nicht mehr an, auch wenn sie im Stripe-Dashboard eingeschaltet ist. Den Hinweis für die Besucher im Ticketshop steuert `shopNotice`. Wieder einschalten: `pausedPaymentMethods: []` und `shopNotice: ""`.

---

## Im Betrieb

- **Änderungen online bringen:** Pull Request mergen. Netlify baut dann `main` als „Production“ und schaltet es live.
  - Jeder Live-Build kostet 15 Credits, Vorschauen kosten nichts. Der Free-Tarif hat 300 Credits im Monat, von denen auch die Besuche abgehen.
  - Sind sie aufgebraucht, überspringt Netlify neue Live-Builds und kann die Website pausieren. Dann hilft ein größerer Tarif (Usage & billing → „Change plan“), danach Deploys → „Trigger deploy“.
- **Eine „Deploy Preview“ nie mit „Publish deploy“ live schalten.** Sie behält die Test-Schlüssel der Vorschau, auch auf der echten Adresse. Passiert es doch:
  - Die Kasse bleibt zu („Die Kasse ist gerade nicht erreichbar“). So bekommt niemand mit einer Testkarte ein ungültiges Ticket.
  - Gewinnspiel, Newsletter, freie Plätze und Einlass laufen mit den echten Daten weiter.
  - Zurück geht es unter Deploys: den neuesten fertigen Eintrag „Production“ öffnen → „Publish deploy“.
- **Einlass:**
  - `https://<domain>/einlass.html` auf dem Handy öffnen, PIN eingeben, Stadt wählen, scannen.
  - Mehrere Handys gleichzeitig sind kein Problem, ein Ticket kommt trotzdem nur einmal rein.
  - Ohne Kamera kann man den Code auch abtippen.
  - Unten steht die Liste: verkauft und eingecheckt, pro Stadt.
- **Kurze Links für Posts und Stories:** `/tickets`, `/silvester`, `/countdown`, `/geburtstag`, `/gewinnspiel`, `/fanbox` und `/support`. Sie stehen in `netlify.toml`.
- **Erstattung:** in Stripe unter Zahlungen → „Erstatten“. Die Tickets der Bestellung werden ungültig, die Plätze gehen zurück in den Verkauf.
- **Kunde findet sein Ticket nicht** (die häufigste Nachricht aus dem Support-Chat): In Stripe die Zahlung suchen. Die Checkout-Session-ID (`cs_…`) ergibt den Link `https://<domain>/danke.html?session_id=cs_…`. Dort stehen die Tickets wieder.
- **Verkauf anhalten:** `SHOP_PAUSED=1` setzen und neu deployen.
- **Ausverkauft:** Das passiert automatisch. Ab 20 verbleibenden Tickets zeigt die Seite „Nur noch X Tickets“.
- **Preisaktion:** In `tour-data.js` steht unter `sale`, um wie viel Prozent alle Tickets bis wann günstiger sind. Im Moment gilt `{ percent: 50, until: "2027-01-31T23:59:59+01:00" }`, also alle Preise bis 31.01.2027 halbiert.
  - Die Kasse berechnet den Aktionspreis. Die Website zeigt ihn mit dem normalen Preis durchgestrichen daneben: im Shop, im Warenkorb, in den FAQ und mit einem pinken Hinweis oben auf der Seite. Auch die Ticket-Mail und der Newsletter zeigen ihn.
  - Ab dem 01.02.2027 um 0:00 Uhr gilt von selbst wieder der normale Preis (`price` bei den Ticketarten). Du musst nichts ändern.
  - Gutscheine aus `VOUCHERS` gelten zusätzlich, ihr Rabatt geht vom Aktionspreis ab. 50 % mit Gutschein auf 14,95 € ergibt 7,47 €. Ausnahme ist das Silvester-Special, siehe unten.
  - In Stripe steht bei Zahlungen zum Aktionspreis unter „Metadaten“ `sale` mit dem Prozentsatz.
  - Für eine spätere Aktion kann `start` dazukommen, z. B. `start: "2027-06-01T00:00:00+02:00"`. Ohne Aktion: `sale: null`.
- **Silvester-Special:** In `tour-data.js` steht unter `special` ein Gutscheincode, den die Website selbst ankündigt: Name, Code, Prozent, Beginn und Ende. Im Moment: `NEW YEAR 2027`, 70 %, vom 31.12.2026, 0:00 Uhr, bis 01.01.2027, 23:59 Uhr.
  - Vorher steht das Special als Ankündigung mit Countdown auf der Startseite. In der Zeit selbst gibt es Knöpfe zum Einlösen, auch im Ticketshop und im Warenkorb. Danach verschwindet alles von selbst.
  - Der Rabatt geht vom **normalen** Preis ab und ersetzt die Preisaktion: Stehplatz 8,97 € statt 29,90 €, VIP 13,50 € statt 45,00 €. Er kommt nicht noch auf den halben Preis obendrauf.
  - Beim Eintippen sind Groß- und Kleinschreibung und Leerzeichen egal: `new Year 2027` klappt genauso.
  - Der Code steht nur hier. Nicht zusätzlich in `VOUCHERS` eintragen.
  - Vorher ansehen: `https://<domain>/?vorschau=silvester` zeigt die Seite so, wie sie am 31.12. aussieht. Einlösen klappt trotzdem erst dann. Kurzer Link für Posts: `https://<domain>/silvester`.
  - In Stripe erkennst du die Käufe unter „Metadaten“ an `voucher: NEW YEAR 2027`.
  - Kein Special: `special: null`. Für ein neues Special Name, Code, Prozent und Zeitraum ändern, die Texte auf der Seite passen sich an.
- **Silvester in Gold und der Countdown:** In `tour-data.js` stehen unter `newYear` die Zeiten, alle nach deutscher Uhr. Alles schaltet sich von selbst um, auch bei denen, die die Seite gerade offen haben.
  - **Gold:** 31.12.2026, 0:00 Uhr, bis 01.01.2027, 23:59 Uhr, auf allen Seiten für Besucher. Eintrittskarten (`ticket.html`), Einlass und Gewinnspiel-Bereich bleiben, wie sie sind. Auch die Logos der Partner und die Videos von WELLLO behalten ihre Farben.
  - **Countdown:** 31.12., 23:50 Uhr, bis Mitternacht. Jede Minute fällt ein Kalenderblatt, von 10 bis 1. Dann zählen die letzten zehn Sekunden bis 0, und das Feuerwerk schreibt „2027“ an den Himmel.
    - Auf der Startseite öffnet er sich um 23:50 Uhr von selbst, die letzten zehn Sekunden auf jeder Seite. Sonst steht unten links ein kleiner Zähler zum Antippen.
    - Wer gerade etwas ausfüllt, den Warenkorb oder den Chat offen hat oder ein Video ansieht, wird nicht gestört. Wer Bewegung abgeschaltet hat, öffnet ihn selbst.
  - **Erinnerung:** Danach gibt es auf der Startseite „Countdown ansehen“, dazu einen Link im Fuß jeder Seite und `https://<domain>/countdown` für Posts. Dann zählt er in zehn Sekunden von 10 bis 0, so oft man will.
  - **Vorher ansehen**, auf jeder Seite: `?vorschau=gold` (nur der Look), `?vorschau=silvester` (die Startseite am 31.12. mit dem Special), `?vorschau=countdown` (kurz vor 23:50 Uhr) und `?vorschau=mitternacht` (die letzte halbe Minute des Jahres).
  - **Abschalten:** `newYear: null`. Dann gibt es weder Gold noch Countdown, auch nicht als Erinnerung.
  - **Nächstes Jahr:** Jahr und Zeiten unter `newYear` ändern. Beginn und Ende von Gold stehen noch einmal in `public/assets/js/gold.js`, weil dieses Skript vor allem anderen läuft. Sonst wäre die Seite kurz lila. `npm test` meldet, wenn beide nicht zusammenpassen.
- **VIP-Ticket:** Was drin ist, steht in `tour-data.js` bei den Ticketarten unter `perks`. Daraus entstehen die Texte im Ticketshop, in der Kasse, auf dem Ticket, in der Ticket-Mail und im Newsletter.
  - Der VIP-Bereich und die Antwort in den FAQ stehen direkt in `public/index.html`. Passt beides nicht mehr zusammen, meldet das ein Test.
  - `sponsored: true` zeigt „spendiert von“ mit dem kleinen Summer-Records-Logo. In E-Mails ist es ein PNG (`summer-records-mail.png`), weil viele Mailprogramme kein WebP anzeigen.
  - **Wie viele VIP-Tickets es gibt, steht pro Stadt unter `capacity.vip`.** Jedes davon verspricht Meet & Greet, Essen und Fahrt. Gib also nur so viele frei, wie ihr wirklich treffen, verköstigen und abholen könnt.
- **Weihnachts-Look:** Unter `christmas` in `tour-data.js` steht der Zeitraum, im Moment 01.12. bis 26.12.2026. Dann schneit es auf der Startseite, unter dem Menü hängt eine Lichterkette, und die Limousine bringt ein Geschenk mit. Danach verschwindet alles von selbst. `christmas: null` schaltet ihn ab. Außerhalb der Zeit ansehen: `https://<domain>/?vorschau=weihnachten`.
- **Animationen:** Unter dem Poster und beim Gewinnspiel steht „Animationen anhalten“. Der Browser merkt sich die Wahl. Wer am Gerät „Bewegung reduzieren“ eingestellt hat, sieht erst ein ruhiges Bild. Der Knopf heißt dort „Animationen abspielen“ und schaltet sie ein. Bewegt sich bei dir nichts, liegt es also meistens an dieser Einstellung.
  - Am 31.12. und am 22.01. um 0:00 Uhr wird die Startseite für alle, die sie gerade offen haben, kurz zur Nacht, und das Feuerwerk schreibt „70 %“ und zum Geburtstag „21“ an den Himmel. Am 01.01. gehört das Feuerwerk zum Countdown, siehe oben. Ein Tipp beendet die Show. Wer gerade etwas ausfüllt oder den Warenkorb offen hat, wird nicht gestört.
  - Die Show vorher ansehen: `https://<domain>/?vorschau=feuerwerk`.
- **„Bald kommen neue Tickets dazu“:** Den Satz oben im Ticketshop steuert `ticketNews` in `tour-data.js`. Leer (`""`) blendet ihn aus.
- **Menü und Fußzeile** sind auf allen Seiten gleich und stehen an einer Stelle: `tools/seiten.mjs`. Dort ändern, dann einmal `npm run seiten`. Das Skript schreibt beides in alle Seiten.
- **Setlist:** Die Songs stehen direkt in `public/index.html` im Abschnitt `SETLIST`, ein `<li>` pro Song, in der Reihenfolge des Abends. Die Nummern (01, 02 …) setzt die Seite selbst. Dort änderst du Titel, Reihenfolge oder Artists.
- **Merch-Shop (Shopify):** In `tour-data.js` steht unter `merch` der Link zum Shopify-Shop. Solange `open: false` gilt, sind der Menüpunkt „Merch“ und der Merch-Bereich unter der Setlist ausgeblendet.
  - Zum Shop-Start in Shopify das Passwort entfernen und hier `open: true` setzen. Dann erscheinen beide, und „Zum Merch-Shop“ führt zur `url`.
  - Ist die Adresse shop.zaeven.eu mit Shopify verbunden, trägst du sie als `url` ein (mit `https://`).
  - Bezahlt wird Merch im Shopify-Shop, getrennt von den Tickets. Impressum, Datenschutz, AGB und Widerrufsbelehrung für den Merch richtest du in Shopify ein (Einstellungen → Richtlinien).
- **Fanbox:** Die „ZAEVEN Fanbox 2027“ ist als „vielleicht bald, limitiert auf der Tour“ angekündigt: mit einem Bereich vor dem Newsletter (`/fanbox`), im Support-Bot und mit einem Satz in der Willkommens-Mail und im Silvester-Newsletter.
  - Ein Schalter steuert alles: `fanbox` in `tour-data.js`. Leer (`""`) blendet die Ankündigung überall aus.
  - Inhalt, Preis und Termin stehen nirgends, denn sie sind noch offen. Ein Test achtet darauf, dass Website, Bot und Newsletter dasselbe sagen.
  - Steht die Fanbox fest, die Texte in `public/index.html`, `support-answers.js` und `newsletter-content.mjs` neu schreiben und den Test (`tests/fanbox.test.mjs`) anpassen.
- **Partner:** Die Logos stehen direkt in `public/index.html` im Abschnitt `PARTNER`, ein `<li>` pro Partner, dazu der Satz mit den Namen. Die Bilder liegen als `partner-….webp` in `public/assets/img/`, ohne leeren Rand und rund 450 px breit.
  - Zeig nur Logos, für die du die Erlaubnis des Unternehmens hast. NordVPN verlangt sie schriftlich und erlaubt kein Drehen, Umfärben und keine Effekte ([Regeln](https://nordsecurity.com/trademark-policy)). Deshalb liegen alle Logos gerade, und ein Test achtet darauf.
  - Bekommst du Geld für Klicks oder Käufe (Partner-Link, Rabattcode), muss an der Stelle gut sichtbar „Werbung“ stehen.
- **Music Production** (`/music-production.html`, im Menü ganz rechts): sieben Produktionspakete von Summer Records. Jedes Paket kann man direkt buchen (Stripe, wie die Tickets) oder erst unverbindlich anfragen. Beide Formulare liegen auf einer Karte, der Schalter darüber wechselt zwischen „Buchen“ (`#buchen`) und „Anfragen“ (`#anfrage`).
  - **Buchen:** Formular „Buchen“ → `/api/produktion-checkout` → Stripe Checkout. Den Preis legt der Server fest (`public/assets/js/packages.js`); Gutscheincodes und Preisaktion gelten nicht. Die Gutscheine aus dem Geburtstagsgewinnspiel löst du per E-Mail ein, siehe „Gewinnspiele“. Nur ab 18 (Jüngere fragen an, die Eltern unterschreiben mit). Nach der Zahlung schickt der Webhook der Person die Bestätigung mit Widerrufsbelehrung und dir eine Mail „Neue Buchung (bezahlt)“ an `ANFRAGE_AN`. Es gelten die AGB Musikproduktion (`/agb-produktion.html`, mit Widerrufsbelehrung und Muster-Formular). Preise ändern: in `PACKAGES` **und** auf der Seite, die Tests vergleichen beides.
  - Pakete, Preise und Leistungen stehen direkt in `public/music-production.html`. `tests/production.test.mjs` prüft sie gegen die Liste dort, also beides zusammen ändern.
  - Jede Anfrage kommt sofort per E-Mail (Resend, Absender `MAIL_FROM`) an die Adresse in der Netlify-Variable `ANFRAGE_AN`. Ohne sie geht sie an `MAIL_REPLY_TO`, sonst an info@zaeven.eu. Mit „Antworten“ schreibst du direkt der Person, die angefragt hat. Das erledigt `netlify/functions/submission-created.mjs`, das Netlify bei jeder Formular-Einsendung selbst startet.
  - Zusätzlich liegt jede Anfrage in Netlify unter **Forms** im Formular „musikproduktion“. Eine Netlify-E-Mail-Benachrichtigung brauchst du nicht.
  - Angebot und Vertrag schickst du selbst per E-Mail (oder per Post, wenn das gewählt wurde; die Versandkosten nennst du im Angebot). Bei „unter 18“ stehen Name und E-Mail der gesetzlichen Vertreter in der Anfrage: Sie müssen zustimmen und mit unterschreiben.
  - **Widerruf:** Wer online ein Paket bucht, muss den Vertrag auch online widerrufen können (§ 356a BGB). Dafür gibt es die Seite `/widerruf.html`, verlinkt in der Fußzeile jeder Seite und in der Buchungs-Mail. Du bekommst den Widerruf per E-Mail an `ANFRAGE_AN`, die Person bekommt sofort eine Eingangsbestätigung mit Datum und Uhrzeit. **Das Geld erstattest du selbst in Stripe**, spätestens 14 Tage nach dem Widerruf. Hatte die Arbeit auf Wunsch schon begonnen, steht dir ein Anteil zu (siehe AGB Musikproduktion). Den Link „Vertrag widerrufen“ nie entfernen, solange Pakete online buchbar sind.
  - Anfragen ohne Vertrag spätestens 6 Monate nach der letzten Nachricht in Netlify löschen. So steht es in der Datenschutzerklärung (Abschnitt 9).
- **Gutscheine:** Die Codes stehen in der Netlify-Variable `VOUCHERS`, nicht im Code. Das Repository ist öffentlich, sonst könnte sie jeder lesen. (Nur der Code vom Silvester-Special steht im Code, der wird ja öffentlich beworben.) Der Wert ist eine Zeile, zum Beispiel:

  ```json
  {"ZAEVEN27":{"percent":50,"free":1,"from":"12.12.2026 03:00","until":"07.07.2027"}}
  ```

  | Angabe | Bedeutung |
  |---|---|
  | `percent` | Rabatt in Prozent auf jedes Ticket, 0 bis 90 |
  | `free` | Freitickets zusätzlich, 0 bis 5. Es ist immer die günstigste Ticketart im Warenkorb, für dasselbe Konzert. |
  | `from` / `until` | gültig ab / bis, deutsche Zeit. `07.07.2027` ohne Uhrzeit heißt: bis 23:59 Uhr an diesem Tag. Beides kann fehlen. |
  | `max` | wie viele Bestellungen den Code insgesamt nutzen dürfen. Fehlt es, gibt es keine Grenze. |
  | `categories` | nur für diese Ticketarten, z. B. `["vip"]`. Fehlt es, gilt der Code für alle. |
  | `minQty` | erst ab so vielen bezahlten Tickets |

  - Pro Bestellung gilt ein Code. Freitickets belegen einen Platz im Kontingent und bekommen einen eigenen QR-Code. Sie kommen zu den höchstens 10 bezahlten Tickets dazu.
  - Bei Erstattung oder Rückbuchung werden alle Tickets der Bestellung ungültig, auch das Freiticket. Bei Codes mit `max` wird die Nutzung wieder frei.
  - In Stripe steht bei jeder Zahlung mit Gutschein unter „Metadaten“ `voucher` mit dem Code. So siehst du, welcher Code wie oft genutzt wurde.
  - Ein fehlerhafter Eintrag gilt nicht, die anderen schon. Im Funktions-Log steht dann, welcher Code fehlerhaft ist.
  - Nach dem Ändern der Variable neu deployen (Deploys → „Trigger deploy“).
- **Ticket-Alarm:** Den gibt es seit dem Vorverkaufsstart nicht mehr. Falls in Netlify unter Forms → `ticket-alarm` noch alte Anmeldungen liegen, dort löschen: So steht es in der Datenschutzerklärung (Abschnitt 4).

## Gewinnspiele

### Geburtstagsgewinnspiel

ZAEVEN wird am 22.01.2027 21 Jahre alt und verlost 3 × 3.000 €, 4 × iPhone 18 und 15 Gutscheine über je 350 € für Music Production. Termine und Gewinne stehen in `public/assets/js/tour-data.js` unter `birthday`. Wer sie ändert, muss auch die Teilnahmebedingungen (`public/geburtstag-bedingungen.html`), die Beschreibung im Kopf von `gewinnspiel.html` und den Streifen oben in `index.html` (`gw-bar`) anpassen. `npm test` sagt dir, was nicht mehr passt.

So läuft es für Fans:

1. Auf `https://<domain>/geburtstag` (kurz für `/gewinnspiel.html`) Namen und E-Mail eintragen, Haken setzen. Vom 29.12.2026 bis 21.01.2027, 23:59 Uhr. Auf der Startseite weist ein Streifen darauf hin: auf dem Handy ganz oben unter der Kopfzeile, am Computer unter den Preisen.
2. **Sofort** kommt eine Mail „Bitte bestätigen“. Nur wer bestätigt, ist bei der Auslosung dabei.
3. Am **22.01.2027 ab 10:00 Uhr** lost die Website von selbst aus: zuerst das Geld, dann die iPhones, dann die Gutscheine. Niemand gewinnt zweimal.
4. Alle 22 Gewinner bekommen sofort eine Mail mit ihrer **Gewinn-Nummer** und dem, was sie antworten sollen. Zeit haben sie bis zum 05.02.2027, danach verfällt der Gewinn.

Was du tun musst:

- **Resend:** Der Free-Tarif schickt höchstens 100 Mails pro Tag, und jede Anmeldung braucht eine. Sind an einem Tag nur noch 15 frei, nimmt das Formular bis zum nächsten Tag keine neuen Anmeldungen an und sagt das auch. So kommen die Mails mit den gekauften Tickets immer noch an. Mit einem bezahlten Tarif ohne Tageslimit gibt es diese Pause nicht.
- **Am 22.01.:** nichts. Sobald alle Gewinner ihre Mail haben, bekommst du die **Liste der Gewinner** an `ANFRAGE_AN`. Dieselbe Liste steht unter `/gewinnspiel-admin.html` (PIN: `GIVEAWAY_PIN`).
- **Bevor du Geld überweist oder etwas verschickst:** Vergleiche die Gewinn-Nummer und die Absender-Adresse der Antwort mit der Liste. Nur wenn beides stimmt, ist die Antwort echt. Bei Gewinnern unter 18 müssen die Eltern zugestimmt haben.
- **iPhone 18:** Ende Dezember 2026 gab es nur das Pro. Laut Teilnahmebedingungen schickst du das iPhone 18, sobald es in Deutschland verkauft wird, oder ein iPhone 18 Pro. Kann man es bis zum 30.06.2027 nicht kaufen, schuldest du ein anderes neues iPhone, das mindestens gleichwertig ist.
- **Gutscheine:** Stimmt die Antwort mit der Liste überein, schickst du der Person innerhalb von 4 Wochen den Gutschein per E-Mail. Als Gutschein-Nummer nimmst du ihre Gewinn-Nummer, dann reicht die eine Liste. Eingelöst wird auch per E-Mail: Die Person schreibt bis zum 31.12.2027, welches Musikpaket sie möchte. Kostet es mehr als 350 €, zahlt sie dir den Unterschied, zum Beispiel über einen Zahlungslink aus Stripe. Kostet es weniger, bleibt der Rest bis dahin als Guthaben. Verschenken ist erlaubt (die Person schreibt dir, wer ihn bekommt), Auszahlen nicht. Die Kasse der Website kennt diese Gutscheine nicht. Notier dir, was eingelöst ist.
- **„Fehlgeschlagen“** im Admin-Bereich heißt: Die Mail kam einen ganzen Tag lang nicht an. Schreib der Person selbst.
- **Löschen macht die Website von selbst:** Wer nicht gewonnen hat, wird gelöscht, sobald alle Gewinner ihre Mail haben. Die Gewinner löscht sie im Januar 2028 (`forget`), wenn auch die Gutscheine abgelaufen sind.
- Wir schreiben niemals per DM. Das steht auf der Seite, in den Mails und in den Teilnahmebedingungen. Fake-Accounts unter deinen Posts melden und blockieren.

Schutz vor Betrug: Pro Postfach zählt eine Anmeldung (auch bei Schreibweisen wie `max.muster+2@gmail.com`), pro Internet-Anschluss gehen 25 am Tag. Die Gewinn-Nummer kann niemand erraten.

### Heiligabend-Gewinnspiel (vorbei)

200 Tickets und 5 Goldene Tickets, ausgelost am 24.12.2026. Einstellungen: `giveaway` in `tour-data.js`, Teilnahmebedingungen: `public/gewinnspiel-bedingungen.html`.

- Die Gewinner stehen unter `/gewinnspiel-admin.html`, Knopf „Heiligabend“. Ihre Tickets gelten am Einlass wie gekaufte.
- **Goldene Tickets:** Die Gewinner antworten bis zum 10.01.2027 auf ihre Mail. Abholung, Meet & Greet und Essen plant ihr dann per E-Mail mit ihnen.
- **„Kein Platz“** heißt: In der Wunschstadt war kein Ticket mehr frei. Biete der Person ein anderes Konzert an. **„Fehlgeschlagen“** heißt: Die Mail kam nach 5 Versuchen nicht an. Schreib der Person direkt.
- Anmeldungen, die ab dem 19.12.2026 im Test-Speicher gelandet waren, holt `netlify/lib/carry-over.mjs` von selbst zurück, die vom Newsletter auch.

### Noch ein Gewinnspiel?

Was für alle gleich ist (Anmeldung, Bestätigung, Auslosung), steht in `netlify/lib/giveaway.mjs`. Gewinne und Mails haben je eine eigene Datei: `giveaway-birthday.mjs` und `giveaway-christmas.mjs`. Ein neues kommt in die Liste in `giveaways.mjs`. Die Auslosung läuft alle 5 Minuten, aber nur im Januar und Dezember. Für einen anderen Monat änderst du die letzte Zeile in `netlify/functions/gewinnspiel-auslosung.mjs`.

## Tour-Newsletter

So läuft es für Fans:

1. Auf der Startseite E-Mail eintragen, optional eine Stadt wählen, Haken setzen.
2. **Sofort** kommt eine Mail „Bitte bestätigen“ (Double-Opt-in, gesetzlich nötig).
3. Nach dem Klick auf „Anmeldung bestätigen“ kommt **sofort** die erste Ausgabe: Willkommen, alle 13 Termine, VVK-Start und Preise.
4. Danach kommt **jeden Freitag ab 17 Uhr** eine neue Ausgabe. Wer erst kurz vorher bestätigt hat (weniger als 3 Tage), bekommt die nächste Ausgabe eine Woche später.
5. In jeder Mail steht unten „Newsletter abmelden“. Ein Klick, und die Adresse ist gelöscht. Viele Mail-Apps (z. B. Gmail) zeigen zusätzlich ihren eigenen Abmelde-Knopf.

Die Ausgaben in dieser Reihenfolge, jede Person bekommt jede nur einmal:

- Willkommen
- Die erste Tournee
- So kommst du an Tickets
- Stehplatz oder VIP
- je ein Tour-Stopp pro Stadt (Städte nach dem Konzert entfallen)
- Am Konzerttag
- danach jede Woche ein Update zu den nächsten Terminen, bis die Tour vorbei ist

Wer bei der Anmeldung eine Stadt gewählt hat, bekommt deren Tour-Stopp als erste Freitagsausgabe.

**Silvester-Special:** Am Freitag, 25.12.2026, ab 17 Uhr bekommen alle zuerst die Ausgabe „70 % auf alle Tickets: das Silvester-Special“, vor allen anderen. In den 10 Tagen vor dem Start und bis zum Ende am 01.01.2027 steht das Special auch kurz in jeder anderen Mail, zum Beispiel in der Willkommens-Mail. Wer am 25.12. noch keine Freitagsmail bekommt, weil die Anmeldung gerade erst war, bekommt die Ausgabe am 01.01.2027 mit „Nur noch heute“. Eine Ausgabe mit `first: true` geht immer vor.

Die Ausgaben bauen sich aus `tour-data.js` zusammen. Sobald dort Locations, Einlasszeiten oder Kontingente stehen, stehen sie auch in den Mails, mit dem aktuellen Ticket-Status („Vorverkauf ab …“, „Nur noch wenige Tickets“, „Ausverkauft“). Texte ändern oder neue Ausgaben ergänzen: `netlify/lib/newsletter-content.mjs`.

Gut zu wissen:

- Der Versand läuft über eine geplante Netlify-Funktion (`newsletter-weekly`, stündlich; sie verschickt nur freitags ab 17 Uhr). Geplante Funktionen laufen **nur auf der veröffentlichten Seite**, nicht in Deploy-Vorschauen. In Netlify unter Logs → Functions → `newsletter-weekly` sieht man jeden Lauf.
- Die Abonnenten liegen im Netlify-Blobs-Speicher (mit Zeitpunkt und Text der Einwilligung als Nachweis). Unbestätigte Anmeldungen werden nach 14 Tagen gelöscht.
- Der kostenlose Resend-Tarif hat ein Tages- und ein Monatslimit (zuletzt 100 Mails pro Tag und 3.000 pro Monat; aktuell bei Resend nachsehen). Jede Newsletter-Mail zählt einzeln. Wird das Limit erreicht, macht der Versand beim nächsten stündlichen Lauf weiter. Bei mehr als etwa 100 Abonnenten lohnt sich der bezahlte Tarif, damit alle am Freitag ihre Mail bekommen.

## Kollabos

Der Bereich „Kollabos“ auf der Startseite (`#kollabos`) zeigt, mit wem ZAEVEN schon zusammengearbeitet hat. Bisher ist das WELLLO mit „Leerlauf“, „Alles fällt“, „Einsam wach“ und „Spieluhr“. Die Beats und die Lyric Videos hat ZAEVEN gemacht.

- **Vorher klären:** Ist der Künstler mit dem Ausschnitt einverstanden, und was genau hat ZAEVEN gemacht? Nur das kommt auf die Seite.
- **Nur Ausschnitte:** Dieses Repository ist öffentlich. Ganze Songs und Videos kommen nicht hinein, sonst kann sie jeder herunterladen. `npm test` lässt höchstens 60 Sekunden durch.
- **Neues Video:** Ausschnitt als `public/assets/media/<name>.mp4` ablegen, das Startbild als `public/assets/img/<name>.webp` (960 × 540). In `public/index.html` ein `<li class="clip">` kopieren und Titel, Dateien und Länge anpassen. Ein neuer Künstler bekommt einen eigenen `<article class="collab">`. In die Zeile `collab__credit` kommt, was ZAEVEN bei allen gezeigten Songs gemacht hat, zum Beispiel „Beats und Videos von“. Gilt etwas nur für einzelne Songs, steht es darunter als Satz (`collab__note`). Dasselbe gehört in die Antwort des Support-Bots (`support-answers.js`, Thema `collabs`) und der Titel dort in `SONG`. Vergisst man das, meldet es `npm test`.
- **Schneiden** (hier 30 Sekunden ab 1:05), mit sauberem Anfang und Ende und so, dass es auf jedem iPhone läuft:

  ```bash
  ffmpeg -ss 65 -t 30 -i original.mp4 -map_metadata -1 -vf "fade=t=in:d=0.2,fade=t=out:st=29.4:d=0.6" \
    -af "afade=t=in:d=0.15,afade=t=out:st=29.4:d=0.6" -c:v libx264 -preset slow -crf 26 -profile:v high -pix_fmt yuv420p \
    -c:a aac -b:a 128k -movflags +faststart public/assets/media/name.mp4
  ```

- Wird ein Video ausgetauscht, bekommt die Datei einen neuen Namen. Browser merken sich die alte einen Tag lang.

## Support-Chat

Unten rechts liegt auf jeder Seite eine Sprechblase, nur nicht auf der Ticket-Seite (dort könnte sie auf dem QR-Code liegen). Dahinter antwortet ein Bot. Wer nicht weiterkommt, schreibt von dort aus ans Team. Kurzer Link für Posts: `https://<domain>/support` öffnet den Chat sofort.

- **Nachrichten ans Team** kommen per E-Mail an `ANFRAGE_AN` (sonst `MAIL_REPLY_TO`, sonst info@zaeven.eu), der Betreff beginnt mit „Support:“. Mit „Antworten“ schreibst du direkt der Person. Der Chat verspricht eine Antwort per E-Mail, also bitte regelmäßig ins Postfach schauen. Spätestens 6 Monate nach der letzten Antwort löschen, so steht es in der Datenschutzerklärung (Abschnitt 10).
- **Der Bot** ist ein Programm mit festen Antworten, keine KI. Er läuft im Browser der Besucher, kostet nichts und gibt keine Fragen weiter. Preise, Termine, Aktionen, Gewinne und Setlist liest er aus `tour-data.js`, die freien Plätze aus dem Ticketshop. Änderst du dort etwas, antwortet er sofort richtig.
- **Antworten ändern oder ergänzen:** in `public/assets/js/support-answers.js`. Oben in der Datei steht, wie ein Thema aufgebaut ist. Preise und Termine nie in einen Text schreiben, sonst stimmen sie irgendwann nicht mehr. `npm test` stellt dem Bot viele Fragen und meldet, wenn eine davon woanders landet als vorher.
- **Schutz vor Spam:** höchstens 4 Nachrichten pro Tag von einer E-Mail-Adresse, 8 von einem Internetanschluss und 25 insgesamt (`netlify/lib/support.mjs`). So bleibt vom Tageslimit bei Resend genug für die Tickets. Ist die Grenze erreicht, nennt der Chat die E-Mail-Adresse.

## Lokal ausprobieren

Voraussetzung: Node.js 20 oder neuer.

```bash
cd zaeven-website
npm install
npm test                 # alle automatischen Tests
npm run dev              # http://localhost:8888 – die Website mit Test-Kasse ohne Stripe

# So tun, als wäre es ein anderer Tag, z. B. mitten im Silvester-Special:
DEV_NOW=2026-12-31T12:00:00+01:00 npm run dev

# Oder kurz bevor der Silvester-Countdown beginnt:
DEV_NOW=2026-12-31T23:49:40+01:00 npm run dev

# Nur 3 Tickets pro Stadt und Ticketart, dazu ein Test-Gutschein:
DEV_CAPACITY=3 VOUCHERS='{"TEST50":{"percent":50,"free":1}}' npm run dev

npm run seiten           # nach einer Änderung an Menü oder Fußzeile (tools/seiten.mjs)
```

Lokal ersetzt eine Test-Kasse Stripe. E-Mails landen als HTML-Dateien in `out/dev-mail/`. Newsletter testen: auf der Startseite anmelden, die Bestätigungsmail aus `out/dev-mail/` im Browser öffnen und bestätigen; `http://localhost:8888/__dev/newsletter-versand` löst den Freitagsversand sofort aus. Gewinnspiel testen: unter `/geburtstag` mitmachen, bestätigen, dann löst `http://localhost:8888/__dev/gewinnspiel-auslosung` die Auslosung sofort aus. Das Formular ist nur im Zeitraum aus `tour-data.js` offen; eine andere Uhrzeit bekommst du mit `DEV_NOW=2027-01-05T15:00:00+01:00 npm run dev`. Der Gewinnspiel-Bereich hat lokal die PIN `12345678`. Der Einlass hat die PIN `123456`. Steht der VVK-Start in der Zukunft, zeigt `?vorschau=shop` an der Adresse die Shop-Ansicht trotzdem schon; kaufen geht dann erst ab VVK-Start.

Die Tests prüfen auch die Seiten selbst: ob alle Links, Sprungziele und Bilder existieren, ob Menü und Fußzeile überall gleich sind und ob feste Texte zu `tour-data.js` passen. Schlägt nach einer Textänderung ein Test fehl, steht dabei, welche Stelle nicht mehr stimmt.

Alle Seiten sprechen über `public/assets/js/api.js` mit dem Server. So bekommen Besucher bei einem Fehler immer einen deutschen Satz zu sehen.

## Bilder

- Die Fotos sind im Moment aus dem Tourposter ausgeschnitten (`tools/make_assets.py`). Mit den **Originalfotos in hoher Auflösung** werden sie deutlich schärfer: einfach die Dateien `public/assets/img/photo-*.webp` ersetzen (freigestellt, mit Papierrand).
- `python3 tools/make_assets.py` baut alle Papier-, Klebeband- und Fotobilder neu, immer mit demselben Ergebnis (braucht Pillow, numpy und scipy). `python3 tools/make_assets.py gold` baut nur die goldenen für Silvester (`gold-*`).
- Das Link-Vorschaubild `public/assets/img/og.jpg` erzeugt `node tools/make-og.cjs` neu. Dafür muss der Dev-Server laufen und Playwright installiert sein. Das Bild bleibt monatelang stehen, deshalb stehen darauf keine Preise und keine Aktionen.
- Das Website-Icon (Browser-Tab, Lesezeichen, Google, Home-Bildschirm) baut `python3 tools/make_icons.py` (braucht nur Pillow): `favicon.ico`, `icon-192.png` und `apple-touch-icon.png` in `public/`. Die Dateinamen bleiben immer gleich, denn Google will eine feste Adresse. Bei Google dauert es Tage bis Wochen, bis ein neues Icon erscheint.
- Social-Links (Instagram, TikTok, YouTube, Spotify) in `tour-data.js` unter `social` eintragen. Leere Einträge werden nicht angezeigt.

## Noch offen

- [ ] Locations, Einlass- und Beginnzeiten der 13 Konzerte, zuerst die neue Location in Kiel
- [ ] VIP: wie viele Tickets pro Stadt (`capacity.vip`, im Moment 1000) und bis zu welcher Entfernung ihr abholt
- [ ] Rechtstexte prüfen lassen, Telefonnummer für die Widerrufsbelehrung klären
- [ ] Alte Ticket-Alarm-Anmeldungen in Netlify löschen, falls noch welche da sind
- [ ] Social-Links eintragen
- [ ] Shopify-Shop öffnen, dann `merch.open: true`
- [ ] Fanbox: Kommt sie, und wenn ja, was ist drin, was kostet sie, und wo gibt es sie?
