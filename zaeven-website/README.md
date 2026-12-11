# ZAEVEN – Tour 2027 · Website mit Ticketshop

Offizielle Website zur ersten ZAEVEN-Tour, gestaltet nach dem Tourposter, mit eigenem Ticketshop.

- **Startseite:**
  - Countdown bis zum Vorverkauf (Mo, 01.02.2027, 10 Uhr)
  - 12 Tourdaten
  - Ticketshop (Stehplatz 29,90 €, VIP 45,00 €)
  - Ticket-Alarm per E-Mail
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
  assets/js/tour-data.js  ← Termine, Preise, Kontingente, VVK-Start: HIER wird gepflegt
netlify/functions/      Kasse, Stripe-Webhook, Bestellung, Ticket, Einlass, Verfügbarkeit
netlify/lib/            Shop-Logik, E-Mail, Hilfen
tools/                  lokaler Testserver, Bild-Generator, Deploy-Helfer
tests/                  automatische Tests des Ticketshops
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
   - **SEPA-Lastschrift und andere „verzögerte“ Methoden ausschalten.** Ihre Zahlung bestätigt sich erst nach Tagen. Bis dahin ist die Reservierung abgelaufen, und eine ausverkaufte Stadt könnte überbucht werden.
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

### 5. Umgebungsvariablen bei Netlify

Netlify → Site configuration → **Environment variables** → „Add a variable“. Geheimnisse gehören **nur hierhin**, nie in den Code und nie ins Repository.

| Variable | Pflicht | Inhalt |
|---|---|---|
| `STRIPE_SECRET_KEY` | ja | `sk_test_…` zum Testen, `sk_live_…` für den echten Verkauf |
| `STRIPE_WEBHOOK_SECRET` | ja | `whsec_…` vom Webhook aus Schritt 3 (Test- und Live-Webhook haben verschiedene) |
| `TICKET_SECRET` | ja | lange Zufallszeichenfolge, z. B. 40 Zeichen aus einem Passwort-Generator. **Nach Verkaufsstart nie mehr ändern**, sonst passen die Ticket-Codes nicht mehr. |
| `CHECKIN_PIN` | für den Einlass | mindestens 6 Zeichen; damit meldet sich das Einlass-Team an |
| `RESEND_API_KEY` | für E-Mails | Schlüssel aus Schritt 4 |
| `MAIL_FROM` | für E-Mails | Absender, z. B. `ZAEVEN Tickets <tickets@deine-domain.de>` (Domain muss bei Resend bestätigt sein) |
| `MAIL_REPLY_TO` | nein | Adresse, an die Antworten auf die Ticket-Mail gehen |
| `PRESALE_START` | nein | nur zum Testen: z. B. `2026-12-01T10:00:00+01:00`, öffnet den Shop sofort. **Vor dem echten Start wieder löschen.** |
| `SHOP_PAUSED` | nein | `1` hält den Verkauf sofort an (z. B. bei einer Panne) |
| `STRIPE_TERMS_CONSENT` | nein | `1` = Käufer müssen in der Stripe-Kasse die AGB bestätigen (dazu in Stripe unter Settings → Public details die AGB-URL eintragen) |
| `STRIPE_INVOICES` | nein | `1` = Stripe erstellt zu jeder Bestellung eine Rechnung (kostet bei Stripe extra) |

Nach dem Ändern von Variablen: Deploys → „Trigger deploy“, damit sie wirken.

### 6. Kontingente eintragen (Pflicht vor dem Verkauf)

In `public/assets/js/tour-data.js` steht bei jeder Stadt `capacity: { stehplatz: null, vip: null }`. **`null` heißt: In dieser Stadt wird nichts verkauft.** Das ist eine Sicherung, damit nie unbegrenzt Tickets rausgehen.

Sobald die Hallen feststehen, die Zahlen eintragen, z. B.:

```js
{ id: "berlin", code: "BER", date: "2027-08-06", city: "Berlin", venue: "Columbia Theater", doors: "19:00", start: "20:00", capacity: { stehplatz: 800, vip: 50 } },
```

`venue`, `doors` und `start` erscheinen dann automatisch auf der Website, im Ticket und in der Kasse. Danach committen und pushen; Netlify veröffentlicht von selbst. Auch Preise, VVK-Start und die VIP-Beschreibung (`note`) werden in dieser Datei gepflegt.

### 7. Rechtstexte ausfüllen

In `public/impressum.html`, `public/datenschutz.html` und `public/agb.html` sind alle offenen Stellen **pink markiert** (`[…]`): Name und Anschrift des Veranstalters, Kontakt, Steuernummer bzw. USt-ID, Regeln für Weiterverkauf und Alter usw.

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

Der Shop öffnet sich dann von selbst am **Montag, 01.02.2027 um 10:00 Uhr**. Die Uhrzeit kommt vom Server, an der Handy-Uhr lässt sich nichts drehen.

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
- **Ticket-Alarm-Liste:** Netlify → Forms → `ticket-alarm` → als CSV exportieren, dann zum VVK-Start eine Mail an alle schicken, die zugestimmt haben.

## Lokal ausprobieren

Voraussetzung: Node.js 20 oder neuer.

```bash
cd zaeven-website
npm install
npm test                 # 16 automatische Tests des Ticketshops
npm run dev              # http://localhost:8888 – Shop zu, Countdown läuft

# Shop sofort offen, 300 Tickets pro Stadt und Ticketart, Test-Kasse ohne Stripe:
PRESALE_START=2026-01-01T00:00:00+01:00 DEV_CAPACITY=300 npm run dev
```

Lokal ersetzt eine Test-Kasse Stripe. E-Mails landen als HTML-Dateien in `out/dev-mail/`. Der Einlass hat die PIN `123456`. Mit `?vorschau=shop` an der Adresse sieht man die Shop-Ansicht schon vor dem Start; kaufen geht dann trotzdem erst ab VVK-Start.

## Bilder

- Die Fotos sind im Moment aus dem Tourposter ausgeschnitten (`tools/make_assets.py`). Mit den **Originalfotos in hoher Auflösung** werden sie deutlich schärfer: einfach die Dateien `public/assets/img/photo-*.webp` ersetzen (freigestellt, mit Papierrand).
- Das Link-Vorschaubild `public/assets/img/og.jpg` erzeugt `tools/make-og.cjs` neu. Dafür muss der Dev-Server laufen und Playwright installiert sein.
- Social-Links (Instagram, TikTok, YouTube, Spotify) in `tour-data.js` unter `social` eintragen. Leere Einträge werden nicht angezeigt.

## Noch offen

- [ ] Kontingente pro Stadt und Ticketart (ohne sie verkauft der Shop nichts)
- [ ] Locations, Einlass- und Beginnzeiten
- [ ] Was im VIP-Ticket enthalten ist (`note` in `tour-data.js`, FAQ)
- [ ] Impressum, Datenschutz und AGB ausfüllen und prüfen lassen
- [ ] Stripe-Konto verifizieren, Resend-Domain bestätigen
- [ ] Social-Links eintragen
