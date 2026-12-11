import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { setDeps } from "../netlify/lib/deps.mjs";
import { cleanAddress, sendMail, sendBatch, mailReady } from "../netlify/lib/mail.mjs";

let sent, logs;
beforeEach(() => {
  sent = [];
  logs = [];
  setDeps({
    log: (...a) => logs.push(a.join(" ")),
    fetch: async (url, init) => {
      const body = JSON.parse(init.body);
      for (const m of Array.isArray(body) ? body : [body]) sent.push(m);
      return new Response("{}", { status: 200 });
    },
  });
});
const withEnv = (env) => setDeps({ env: { RESEND_API_KEY: "re_test", MAIL_FROM: "", NEWSLETTER_FROM: "", MAIL_REPLY_TO: "", ...env } });

test("sender: correct values stay as they are", () => {
  assert.equal(cleanAddress("ZAEVEN Tickets <tickets@zaeven.eu>"), "ZAEVEN Tickets <tickets@zaeven.eu>");
  assert.equal(cleanAddress("news@zaeven.eu"), "news@zaeven.eu");
  assert.equal(cleanAddress('"Summer Records, ZAEVEN" <info@zaeven.eu>'), '"Summer Records, ZAEVEN" <info@zaeven.eu>');
});

test("sender: repairs typical phone-keyboard slips", () => {
  const cases = {
    "ZAEVEN Tour ‹news@zaeven. eu›": "ZAEVEN Tour <news@zaeven.eu>", // the real case from the live site
    "ZAEVEN Tour «news@zaeven.eu»": "ZAEVEN Tour <news@zaeven.eu>",
    "ZAEVEN Tour ＜news@zaeven.eu＞": "ZAEVEN Tour <news@zaeven.eu>",
    "ZAEVEN Tour <news@zaeven.eu": "ZAEVEN Tour <news@zaeven.eu>",
    "ZAEVEN Tour news@zaeven.eu>": "ZAEVEN Tour <news@zaeven.eu>",
    "ZAEVEN Tour news@zaeven.eu": "ZAEVEN Tour <news@zaeven.eu>",
    "  ZAEVEN   Tour <news @ ZAEVEN.EU.>  ": "ZAEVEN Tour <news@zaeven.eu>",
    "„ZAEVEN Tour“ <news@zaeven.eu>": "ZAEVEN Tour <news@zaeven.eu>",
    "ZAEVEN Tour <news@zae​ven.eu>": "ZAEVEN Tour <news@zaeven.eu>",
    "mailto:info@zaeven.eu": "info@zaeven.eu",
    "info@zaeven. eu": "info@zaeven.eu",
  };
  for (const [raw, want] of Object.entries(cases)) assert.equal(cleanAddress(raw), want, raw);
});

test("sender: gives up on values that are no address at all", () => {
  for (const raw of ["", "   ", "ZAEVEN Tour", "news@zaeven", "news@zäven.eu", "<>", null, undefined]) assert.equal(cleanAddress(raw), "", String(raw));
});

test("newsletter mails go out with the repaired sender and reply-to", async () => {
  withEnv({ NEWSLETTER_FROM: "ZAEVEN Tour ‹news@zaeven. eu›", MAIL_FROM: "ZAEVEN Tickets <tickets@zaeven.eu>", MAIL_REPLY_TO: "info@zaeven. eu" });
  assert.equal(mailReady(), true);
  await sendMail({ to: "fan@example.com", subject: "s", html: "h", text: "t" });
  await sendBatch([{ to: "a@example.com", subject: "s", html: "h", text: "t" }]);
  assert.deepEqual(sent.map((m) => [m.from, m.reply_to]), [
    ["ZAEVEN Tour <news@zaeven.eu>", "info@zaeven.eu"],
    ["ZAEVEN Tour <news@zaeven.eu>", "info@zaeven.eu"],
  ]);
});

test("an unusable NEWSLETTER_FROM falls back to MAIL_FROM, and says so in the log", async () => {
  withEnv({ NEWSLETTER_FROM: "ZAEVEN Tour", MAIL_FROM: "ZAEVEN Tickets ‹tickets@zaeven.eu›" });
  await sendMail({ to: "fan@example.com", subject: "s", html: "h", text: "t" });
  assert.equal(sent[0].from, "ZAEVEN Tickets <tickets@zaeven.eu>");
  assert.equal(sent[0].reply_to, undefined);
  assert.ok(logs.some((l) => l.includes("NEWSLETTER_FROM")));
});

test("no usable sender at all: newsletter is not ready and nothing is sent", async () => {
  withEnv({ MAIL_FROM: "ZAEVEN Tickets" });
  assert.equal(mailReady(), false);
  assert.equal(await sendMail({ to: "fan@example.com", subject: "s", html: "h", text: "t" }), false);
  assert.equal(sent.length, 0);
});
