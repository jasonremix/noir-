# ZAEVEN – Tour 2027 · Website mit Ticketshop

Offizielle Website zur ersten ZAEVEN-Tour, gestaltet nach dem Tourposter, mit eigenem Ticketshop.

- **Startseite:**
  - Countdown bis zum Vorverkauf (Fr, 11.12.2026, 16 Uhr)
  - 12 Tourdaten
  - Ticketshop (Stehplatz 29,90 €, VIP 45,00 €)
  - Ticket-Alarm per E-Mail
  - Tour-Newsletter: jeden Freitag eine neue Info zur Tour, die erste Mail kommt sofort
  - FAQ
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
  assets/js/tour-data.js  ← Termine, Preise, Kontingente, VVK-Start, Veranstalter: HIER wird gepflegt
netlify/functions/      Kasse, Stripe-Webhook, Bestellung, Ticket, Einlass, Verfügbarkeit, Newsletter
netlify/lib/            Shop-Logik, E-Mail, Newsletter, Hilfen
  newsletter-content.mjs  ← Texte und Reihenfolge der Newsletter-Ausgaben
tools/                  lokaler Testserver, Bild-Generator, Deploy-Helfer
tests/                  automatische Tests von Ticketshop, Newsletter und Gewinnspiel
DESIGN.md               Farben, Schriften, Komponenten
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

### 2. Formulare einschalten (Ticket-Alarm)

Netlify → Site configuration → **Forms** → „Enable form detection“, dann einmal neu deployen. Die Anmeldungen erscheinen unter Forms → `ticket-alarm`. Unter „Form notifications“ lässt sich eine E-Mail für jede neue Anmeldung einstellen.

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
| `NEWSLETTER_FROM` | nein | eigener Absender für den Newsletter, z. B. `ZAEVEN Tour <news@deine-domain.de>`. Ohne ihn kommt der Newsletter von `MAIL_FROM`. |
| `SITE_URL` | nein | nur falls die Links in den Newsletter-Mails auf eine andere Adresse zeigen sollen als die Hauptdomain der Netlify-Seite |
| `PRESALE_START` | nein | nur zum Testen: z. B. `2026-12-01T10:00:00+01:00`, öffnet den Shop sofort. **Vor dem echten Start wieder löschen.** |
| `SHOP_PAUSED` | nein | `1` hält den Verkauf sofort an (z. B. bei einer Panne) |
| `STRIPE_TERMS_CONSENT` | nein | `1` = Käufer müssen in der Stripe-Kasse die AGB bestätigen (dazu in Stripe unter Settings → Public details die AGB-URL eintragen) |
| `STRIPE_INVOICES` | nein | `1` = Stripe erstellt zu jeder Bestellung eine Rechnung (kostet bei Stripe extra) |
| `VOUCHERS` | nein | Gutscheincodes, siehe „Gutscheine“ unter „Im Betrieb“. Leer = keine Gutscheine. |
| `GIVEAWAY_PIN` | fürs Gewinnspiel | mindestens 8 Zeichen; damit öffnest du `/gewinnspiel-admin.html` (Gewinnerliste). Die Auslosung selbst läuft auch ohne. |

Nach dem Ändern von Variablen: Deploys → „Trigger deploy“, damit sie wirken.

### 6. Kontingente eintragen (Pflicht vor dem Verkauf)

In `public/assets/js/tour-data.js` steht bei jeder Stadt `capacity: { stehplatz: null, vip: null }`. **`null` heißt: In dieser Stadt wird nichts verkauft.** Das ist eine Sicherung, damit nie unbegrenzt Tickets rausgehen.

Sobald die Hallen feststehen, die Zahlen eintragen, z. B.:

```js
{ id: "berlin", code: "BER", date: "2027-08-06", city: "Berlin", venue: "Columbia Theater", doors: "19:00", start: "20:00", capacity: { stehplatz: 800, vip: 50 } },
```

`venue`, `doors` und `start` erscheinen dann automatisch auf der Website, im Ticket und in der Kasse. Danach committen und pushen; Netlify veröffentlicht von selbst. Auch Preise, VVK-Start und die VIP-Beschreibung (`note`) werden in dieser Datei gepflegt.

### 7. Rechtstexte ausfüllen

Veranstalter, Anschrift, Newsletter, Weiterverkauf, Altersregel und Rückgabefrist stehen schon drin. Die restlichen offenen Stellen sind **pink markiert** (`[…]`):

- Impressum: Name der Inhaberin bzw. des Inhabers (bei GmbH/UG: Geschäftsführung und Handelsregister), Kontakt-E-Mail, Telefon (optional), USt-ID (oder Zeile löschen), verantwortliche Person nach § 18 MStV, Bildrechte
- Datenschutz: Name, Kontakt-E-Mail; Auftragsverarbeitungsverträge (DPA) mit Netlify und Resend im jeweiligen Konto abschließen
- AGB: Name, Kontakt-E-Mail

Die Texte sind eine solide Vorlage, aber **keine Rechtsberatung**. Vor dem Verkaufsstart bitte von einer Anwältin oder einem Anwalt bzw. einem Rechtstext-Dienst prüfen lassen, gerade die Ticket-AGB.

### 8. Eigene Domain

Netlify → Domain management → „Add a domain“. Entweder die Nameserver zu Netlify umstellen oder beim Anbieter die angezeigten DNS-Einträge setzen. Das HTTPS-Zertifikat kommt automatisch.

Danach:

- Die Webhook-URL in Stripe auf die neue Domain ändern.
- Einmal neu deployen. Beim Deploy trägt `tools/prepare-deploy.mjs` die Domain automatisch in das Vorschaubild für WhatsApp, Instagram usw. ein.

### 9. Testlauf vor dem echten Verkauf

1. Mit **Test-Schlüsseln** und `PRESALE_START` in der Vergangenheit deployen. In `tour-data.js` für eine Stadt testweise ein Kontingent eintragen.
2. Ticket kaufen mit Stripe-Testkarte `4242 4242 4242 4242`, beliebigem Datum in der Zukunft und beliebiger Prüfziffer.
3. Prüfen, ob die Danke-Seite mit QR-Code erscheint, die E-Mail ankommt und `/einlass.html` den Code als „Gültig“ und beim zweiten Scan als „Schon eingecheckt“ zeigt.
4. In Stripe die Zahlung erstatten. Das Ticket wird dann automatisch ungültig, und der Platz ist wieder frei.
5. Für den Start:
   - `PRESALE_START` löschen.
   - `STRIPE_SECRET_KEY` und `STRIPE_WEBHOOK_SECRET` auf die **Live**-Werte umstellen (Live-Webhook separat anlegen).
   - Echte Kontingente eintragen und neu deployen.

Der Shop öffnet sich dann von selbst am **Freitag, 11.12.2026 um 16:00 Uhr**. Die Uhrzeit kommt vom Server, an der Handy-Uhr lässt sich nichts drehen.

**Testen, während der Verkauf schon läuft:** In Netlify für `STRIPE_SECRET_KEY` und `STRIPE_WEBHOOK_SECRET` bei „Deploy Previews“ eigene **Test**-Werte eintragen und einen Test-Webhook auf die Vorschau-Adresse (`https://deploy-preview-<Nr>--<projekt>.netlify.app/api/stripe-webhook`) anlegen. Mit einem Test-Schlüssel nutzt der Shop einen eigenen Speicher (`zaeven-tickets-test`): Testkäufe belegen keine echten Plätze, und Testtickets gelten nicht am echten Einlass. SEPA testen mit der Stripe-Test-IBAN `DE89370400440532013000` (klappt) oder `DE62370400440532013001` (scheitert).

**Zahlungsart vorübergehend abschalten:** In `tour-data.js` unter `pausedPaymentMethods` die Stripe-Namen eintragen, z. B. `["sepa_debit"]` für Lastschrift. Die Kasse bietet sie dann nicht mehr an, auch wenn sie im Stripe-Dashboard eingeschaltet ist. Den Hinweis für die Besucher im Ticketshop steuert `shopNotice`. Wieder einschalten: `pausedPaymentMethods: []` und `shopNotice: ""`.

---

## Im Betrieb

- **Einlass:**
  - `https://<domain>/einlass.html` auf dem Handy öffnen, PIN eingeben, Stadt wählen, scannen.
  - Mehrere Handys gleichzeitig sind kein Problem, ein Ticket kommt trotzdem nur einmal rein.
  - Ohne Kamera kann man den Code auch abtippen.
  - Unten steht die Liste: verkauft und eingecheckt, pro Stadt.
- **Erstattung:** in Stripe unter Zahlungen → „Erstatten“. Die Tickets der Bestellung werden ungültig, die Plätze gehen zurück in den Verkauf.
- **Kunde findet sein Ticket nicht:** In Stripe die Zahlung suchen. Die Checkout-Session-ID (`cs_…`) ergibt den Link `https://<domain>/danke.html?session_id=cs_…`. Dort stehen die Tickets wieder.
- **Verkauf anhalten:** `SHOP_PAUSED=1` setzen und neu deployen.
- **Ausverkauft:** Das passiert automatisch. Ab 20 verbleibenden Tickets zeigt die Seite „Nur noch X Tickets“.
- **Preisaktion:** In `tour-data.js` steht unter `sale`, um wie viel Prozent alle Tickets bis wann günstiger sind. Im Moment gilt `{ percent: 50, until: "2027-01-31T23:59:59+01:00" }`, also alle Preise bis 31.01.2027 halbiert.
  - Die Kasse berechnet den Aktionspreis. Die Website zeigt ihn mit dem normalen Preis durchgestrichen daneben: im Shop, im Warenkorb, in den FAQ und mit einem pinken Hinweis oben auf der Seite. Auch die Ticket-Mail und der Newsletter zeigen ihn.
  - Ab dem 01.02.2027 um 0:00 Uhr gilt von selbst wieder der normale Preis (`price` bei den Ticketarten). Du musst nichts ändern.
  - Gutscheine gelten zusätzlich, ihr Rabatt geht vom Aktionspreis ab. 50 % mit Gutschein auf 14,95 € ergibt 7,47 €.
  - In Stripe steht bei Zahlungen zum Aktionspreis unter „Metadaten“ `sale` mit dem Prozentsatz.
  - Für eine spätere Aktion kann `start` dazukommen, z. B. `start: "2027-06-01T00:00:00+02:00"`. Ohne Aktion: `sale: null`.
- **„Bald kommen neue Tickets dazu“:** Den Satz oben im Ticketshop steuert `ticketNews` in `tour-data.js`. Leer (`""`) blendet ihn aus.
- **Setlist:** Die Songs stehen direkt in `public/index.html` im Abschnitt `SETLIST`, ein `<li>` pro Song, in der Reihenfolge des Abends. Die Nummern (01, 02 …) setzt die Seite selbst. Dort änderst du Titel, Reihenfolge oder Artists.
- **Merch-Shop (Shopify):** In `tour-data.js` steht unter `merch` der Link zum Shopify-Shop. Solange `open: false` gilt, sind der Menüpunkt „Merch“ und der Merch-Bereich unter der Setlist ausgeblendet.
  - Zum Shop-Start in Shopify das Passwort entfernen und hier `open: true` setzen. Dann erscheinen beide, und „Zum Merch-Shop“ führt zur `url`.
  - Ist die Adresse shop.zaeven.eu mit Shopify verbunden, trägst du sie als `url` ein (mit `https://`).
  - Bezahlt wird Merch im Shopify-Shop, getrennt von den Tickets. Impressum, Datenschutz, AGB und Widerrufsbelehrung für den Merch richtest du in Shopify ein (Einstellungen → Richtlinien).
- **Music Production** (`/music-production.html`, im Menü ganz rechts): sieben Produktionspakete von Summer Records. Jedes Paket kann man direkt buchen (Stripe, wie die Tickets) oder erst unverbindlich anfragen.
  - **Buchen:** Formular „Buchen“ → `/api/produktion-checkout` → Stripe Checkout. Den Preis legt der Server fest (`netlify/lib/production.mjs`, `PACKAGES`); Gutscheine und Preisaktion gelten nicht. Nur ab 18 (Jüngere fragen an, die Eltern unterschreiben mit). Nach der Zahlung schickt der Webhook der Person die Bestätigung mit Widerrufsbelehrung und dir eine Mail „Neue Buchung (bezahlt)“ an `ANFRAGE_AN`. Es gelten die AGB Musikproduktion (`/agb-produktion.html`, mit Widerrufsbelehrung und Muster-Formular). Preise ändern: in `PACKAGES` **und** auf der Seite, die Tests vergleichen beides.
  - Pakete, Preise und Leistungen stehen direkt in `public/music-production.html`. `tests/production.test.mjs` prüft sie gegen die Liste dort, also beides zusammen ändern.
  - Jede Anfrage kommt sofort per E-Mail (Resend, Absender `MAIL_FROM`) an die Adresse in der Netlify-Variable `ANFRAGE_AN`. Ohne sie geht sie an `MAIL_REPLY_TO`, sonst an info@zaeven.eu. Mit „Antworten“ schreibst du direkt der Person, die angefragt hat. Das erledigt `netlify/functions/submission-created.mjs`, das Netlify bei jeder Formular-Einsendung selbst startet; Ticket-Alarm-Anmeldungen werden dabei nicht gemailt.
  - Zusätzlich liegt jede Anfrage in Netlify unter **Forms** im Formular „musikproduktion“. Eine Netlify-E-Mail-Benachrichtigung brauchst du nicht.
  - Angebot und Vertrag schickst du selbst per E-Mail (oder per Post, wenn das gewählt wurde; die Versandkosten nennst du im Angebot). Bei „unter 18“ stehen Name und E-Mail der gesetzlichen Vertreter in der Anfrage: Sie müssen zustimmen und mit unterschreiben.
  - Anfragen ohne Vertrag spätestens 6 Monate nach der letzten Nachricht in Netlify löschen. So steht es in der Datenschutzerklärung (Abschnitt 9).
- **Gutscheine:** Die Codes stehen in der Netlify-Variable `VOUCHERS`, nicht im Code. Das Repository ist öffentlich, sonst könnte sie jeder lesen. Der Wert ist eine Zeile, zum Beispiel:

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
- **Ticket-Alarm-Liste:** Netlify → Forms → `ticket-alarm` → als CSV exportieren, dann zum VVK-Start eine Mail an alle schicken, die zugestimmt haben.

## Heiligabend-Gewinnspiel

200 Tickets und 5 Goldene Tickets, ausgelost am 24.12.2026. Termine und Gewinne stehen in `public/assets/js/tour-data.js` unter `giveaway`. Wer sie ändert, muss auch die Teilnahmebedingungen (`public/gewinnspiel-bedingungen.html`) anpassen.

So läuft es für Fans:

1. Auf `https://<domain>/gewinnspiel` (kurz für `/gewinnspiel.html`) Name, E-Mail und Wunschstadt eintragen, Haken setzen. Bis 23.12.2026, 23:59 Uhr.
2. **Sofort** kommt eine Mail „Bitte bestätigen“. Nur wer bestätigt, ist bei der Auslosung dabei. So kommt der Gewinn auch sicher an.
3. Am **24.12.2026 ab 10:00 Uhr** lost die Website von selbst aus: zuerst die Goldenen Tickets, dann die Tickets. Niemand gewinnt zweimal.
4. Die Gewinner bekommen sofort eine Mail mit ihren Tickets (QR-Codes wie beim Kauf): 1 Stehplatz-Ticket, beim Goldenen Ticket 2 VIP-Tickets (für Gewinner und Begleitung). Die Tickets belegen Plätze im Kontingent und gelten am Einlass wie gekaufte.
5. Die Goldenen-Ticket-Gewinner antworten auf ihre Mail. Abholung, Meet & Greet und Essen plant ihr dann per E-Mail mit ihnen.

Was du tun musst:

- **Resend:** Der Free-Tarif schickt höchstens 100 Mails pro Tag. Jede Anmeldung braucht eine Bestätigungs-Mail, und am 24.12. gehen 205 Gewinner-Mails raus. Für Dezember brauchst du einen bezahlten Tarif (Resend Pro hat kein Tageslimit), sonst kommen Mails nicht an.
- **`GIVEAWAY_PIN`** setzen (siehe Tabelle oben). Dann zeigt `/gewinnspiel-admin.html` vor der Auslosung, wie viele mitmachen, danach alle Gewinner mit E-Mail-Adresse und ob ihre Mail raus ist.
- **Am 24.12.:** nichts. Die Funktion `gewinnspiel-auslosung` läuft im Dezember alle 5 Minuten. Ab 10:00 Uhr lost sie einmal aus und verschickt die Gewinne in Portionen, normalerweise in einer halben Stunde. Im Admin-Bereich gibt es einen Knopf, falls es hängt.
- **„Kein Platz“** im Admin-Bereich heißt: In der Wunschstadt war kein Ticket mehr frei. Biete der Person ein anderes Konzert an. **„Fehlgeschlagen“** heißt: Die Mail kam nach 5 Versuchen nicht an. Schreib der Person direkt.
- Nach dem Versand löscht die Website die Anmeldungen aller, die nicht gewonnen haben. Gespeichert bleiben nur die Gewinner.
- Wir schreiben niemals per DM. Das steht auf der Seite, in den Mails und in den Teilnahmebedingungen. Fake-Accounts unter deinen Posts melden und blockieren.

## Tour-Newsletter

So läuft es für Fans:

1. Auf der Startseite E-Mail eintragen, optional eine Stadt wählen, Haken setzen.
2. **Sofort** kommt eine Mail „Bitte bestätigen“ (Double-Opt-in, gesetzlich nötig).
3. Nach dem Klick auf „Anmeldung bestätigen“ kommt **sofort** die erste Ausgabe: Willkommen, alle 12 Termine, VVK-Start und Preise.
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

Die Ausgaben bauen sich aus `tour-data.js` zusammen. Sobald dort Locations, Einlasszeiten oder Kontingente stehen, stehen sie auch in den Mails, mit dem aktuellen Ticket-Status („Vorverkauf ab …“, „Nur noch wenige Tickets“, „Ausverkauft“). Texte ändern oder neue Ausgaben ergänzen: `netlify/lib/newsletter-content.mjs`.

Gut zu wissen:

- Der Versand läuft über eine geplante Netlify-Funktion (`newsletter-weekly`, stündlich; sie verschickt nur freitags ab 17 Uhr). Geplante Funktionen laufen **nur auf der veröffentlichten Seite**, nicht in Deploy-Vorschauen. In Netlify unter Logs → Functions → `newsletter-weekly` sieht man jeden Lauf.
- Die Abonnenten liegen im Netlify-Blobs-Speicher (mit Zeitpunkt und Text der Einwilligung als Nachweis). Unbestätigte Anmeldungen werden nach 14 Tagen gelöscht.
- Der kostenlose Resend-Tarif hat ein Tages- und ein Monatslimit (zuletzt 100 Mails pro Tag und 3.000 pro Monat; aktuell bei Resend nachsehen). Jede Newsletter-Mail zählt einzeln. Wird das Limit erreicht, macht der Versand beim nächsten stündlichen Lauf weiter. Bei mehr als etwa 100 Abonnenten lohnt sich der bezahlte Tarif, damit alle am Freitag ihre Mail bekommen.

## Lokal ausprobieren

Voraussetzung: Node.js 20 oder neuer.

```bash
cd zaeven-website
npm install
npm test                 # 73 automatische Tests (Ticketshop, Preisaktion, Merch-Link, Music Production mit Buchung, Newsletter, Gewinnspiel, E-Mail-Absender)
npm run dev              # http://localhost:8888 – Shop zu, Countdown läuft

# Shop sofort offen, 300 Tickets pro Stadt und Ticketart, Test-Kasse ohne Stripe:
PRESALE_START=2026-01-01T00:00:00+01:00 DEV_CAPACITY=300 npm run dev

# dazu ein Test-Gutschein:
VOUCHERS='{"ZAEVEN27":{"percent":50,"free":1}}' DEV_CAPACITY=300 npm run dev
```

Lokal ersetzt eine Test-Kasse Stripe. E-Mails landen als HTML-Dateien in `out/dev-mail/`. Newsletter testen: auf der Startseite anmelden, die Bestätigungsmail aus `out/dev-mail/` im Browser öffnen und bestätigen; `http://localhost:8888/__dev/newsletter-versand` löst den Freitagsversand sofort aus. Gewinnspiel testen: unter `/gewinnspiel` mitmachen (der Shop-Testschalter gilt hier nicht: das Formular ist nur vom 12.12. bis 23.12. offen, die Zeiten stehen in `tour-data.js`), bestätigen, dann löst `http://localhost:8888/__dev/gewinnspiel-auslosung` die Auslosung sofort aus. Der Gewinnspiel-Bereich hat lokal die PIN `12345678`. Der Einlass hat die PIN `123456`. Mit `?vorschau=shop` an der Adresse sieht man die Shop-Ansicht schon vor dem Start; kaufen geht dann trotzdem erst ab VVK-Start.

## Bilder

- Die Fotos sind im Moment aus dem Tourposter ausgeschnitten (`tools/make_assets.py`). Mit den **Originalfotos in hoher Auflösung** werden sie deutlich schärfer: einfach die Dateien `public/assets/img/photo-*.webp` ersetzen (freigestellt, mit Papierrand).
- Das Link-Vorschaubild `public/assets/img/og.jpg` erzeugt `tools/make-og.cjs` neu. Dafür muss der Dev-Server laufen und Playwright installiert sein.
- Social-Links (Instagram, TikTok, YouTube, Spotify) in `tour-data.js` unter `social` eintragen. Leere Einträge werden nicht angezeigt.

## Noch offen

- [ ] Kontingente pro Stadt und Ticketart (ohne sie verkauft der Shop nichts)
- [ ] Locations, Einlass- und Beginnzeiten
- [ ] Was im VIP-Ticket enthalten ist (`note` in `tour-data.js`, FAQ)
- [ ] Restliche pinke Stellen in Impressum, Datenschutz und AGB ausfüllen und prüfen lassen
- [ ] Stripe-Konto verifizieren, Resend-Domain bestätigen (ohne Resend kein Newsletter)
- [ ] Social-Links eintragen
