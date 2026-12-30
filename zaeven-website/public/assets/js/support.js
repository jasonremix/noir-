// The support chat: the window behind the bubble at the bottom right. site.js loads this file when somebody opens it.
// The bot answers right here in the browser (support-answers.js). What was said stays in this tab until it is closed.
// Only "Ans Team schicken" sends something: the message and the address to answer to, as an e-mail to us (/api/support).
import { greeting, reply } from "./support-answers.js";
import { call } from "./api.js";
import { session } from "./storage.js";
import { previewShift } from "./newyear.js";

const TALK = "zaeven-support"; // what was said
const OPEN = "zaeven-support-offen"; // the page on which the chat is open, site.js opens it again after a reload
const KEEP = 60; // messages
const MAIL = "info@zaeven.eu";
const root = document.documentElement;
const touch = matchMedia("(pointer: coarse)");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const still = () => root.classList.contains("is-still") || (calm.matches && !root.classList.contains("is-moving"));
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// ------------------------------------------------------------------ the window
const box = document.createElement("dialog");
box.id = "support-chat";
box.className = "chat no-print";
box.setAttribute("aria-labelledby", "chat-title");
box.innerHTML = `
  <div class="chat__head">
    <h2 class="chat__title" id="chat-title" tabindex="-1">Support</h2>
    <p class="chat__lead">Der Bot antwortet sofort, das Team per E-Mail.</p>
    <button class="chat__close" type="button" aria-label="Chat schließen">×</button>
  </div>
  <div class="chat__scroll" tabindex="0" role="group" aria-label="Verlauf">
    <div class="chat__log" role="log" aria-label="Unterhaltung"></div>
    <div class="chat__msg chat__dots" aria-hidden="true" hidden><span></span><span></span><span></span></div>
    <div class="chat__chips"></div>
  </div>
  <form class="chat__bar">
    <label class="sr-only" for="chat-text">Deine Frage</label>
    <textarea class="field__control chat__text" id="chat-text" rows="1" maxlength="600" placeholder="Schreib deine Frage …" enterkeyhint="send" autocomplete="off"></textarea>
    <button class="btn chat__send" type="submit" aria-label="Senden"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 12h15M13 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3"/></svg></button>
  </form>`;
document.body.append(box);
const [title, scroller, log, dots, chips, bar, text] = [".chat__title", ".chat__scroll", ".chat__log", ".chat__dots", ".chat__chips", ".chat__bar", ".chat__text"].map((sel) => box.querySelector(sel));

const make = (tag, name, ...inside) => { const el = document.createElement(tag); if (name) el.className = name; el.append(...inside); return el; };
const link = (label, address, name) => Object.assign(make("a", name, label), { href: address });
const button = (label, name, tap) => { const b = make("button", name, label); b.type = "button"; b.addEventListener("click", tap); return b; };
// Our address becomes a link, and "17 Uhr" or "50 %" stays on one line.
const words = (t) => t.replace(/ (?=(?:Uhr|%|€)(?![\wäöüß]))/g, "\u00a0").split(MAIL).flatMap((part, i) => (i ? [link(MAIL, `mailto:${MAIL}`), part] : [part]));

// ------------------------------------------------------------------ what was said
// items: { me: text, team? } from the visitor, { text, list, links, form? } from the bot. last: for reply().
// draft: the question the form for the team starts with. chips: the suggestions under the last answer.
let talk = { items: [], last: undefined, draft: "", chips: [] };
try { talk = { ...talk, ...JSON.parse(session.get(TALK)) }; } catch { /* then it starts anew */ }
const save = () => session.set(TALK, JSON.stringify({ ...talk, items: talk.items.slice(-KEEP) }));

function draw(item) {
  if (item.me) return make("div", "chat__msg chat__msg--me", make("span", item.team ? "chat__to" : "sr-only", item.team ? "Nachricht ans Team" : "Du: "), item.me);
  const el = make("div", "chat__msg chat__msg--bot", make("span", "sr-only", "Support: "), ...item.text.map((t) => make("p", "", ...words(t))));
  if (item.list?.length) el.append(make("dl", "chat__list", ...item.list.map(([left, right]) => make("div", "", make("dt", "", left), make("dd", "", right)))));
  if (item.links?.length) el.append(make("p", "btn-row chat__links", ...item.links.map(([label, address], i) => link(label, address, `btn btn--small${i ? " btn--ghost" : ""}`))));
  if (item.form) el.append(item.form.open ? teamForm(item) : formButton(item));
  return el;
}

function suggest(list = []) {
  talk.chips = list;
  chips.replaceChildren(...list.map((q) => button(q, "chat__chip", () => { ask(q); rest(); })));
}

function add(item) {
  talk.items.push(item);
  log.append(draw(item));
  save();
}

// The last question at the top: then a long answer can be read from its beginning.
function lookAt(el = [...log.querySelectorAll(".chat__msg--me")].at(-1), smooth = !still()) {
  scroller.scrollTo({ top: el ? el.offsetTop - 12 : 0, behavior: smooth ? "smooth" : "auto" });
}

// Where the focus waits. Not in the text field on a phone: the keyboard would cover half of the answer.
const rest = () => (touch.matches ? title : text).focus({ preventScroll: true });

// ------------------------------------------------------------------ question and answer
// What is left in each city, and the time on our server. Without an answer the bot says where to look.
let stock = { at: 0, shows: null, shift: 0 };
async function look() {
  if (Date.now() - stock.at < 60_000) return;
  try {
    const data = await call("/api/availability");
    stock = { at: Date.now(), shows: data.shows ?? null, shift: Date.parse(data.now) - Date.now() || 0 };
  } catch { /* the next question tries again */ }
}
const context = () => ({ now: Date.now() + (previewShift || stock.shift), availability: stock.shows, page: location.pathname, last: talk.last });

function think(question) {
  try { return reply(question, context()); } catch (err) {
    console.error(err);
    return { ids: ["unknown"], text: ["Da muss ein Mensch ran. Schick die Frage ans Team, die Antwort kommt per E-Mail."], form: { topic: "Frage aus dem Chat", hint: "", open: true }, last: { misses: 2 } };
  }
}

// What the form for the team starts with: what the bot did not understand, or the question it passes on.
function draft(question, { ids, form, last }) {
  if (ids.includes("unknown")) return last.misses > 1 && talk.draft ? `${talk.draft}\n${question}` : question;
  if (!ids.includes("team")) return form ? question : "";
  return talk.last?.form && question.split(/\s+/).length > 3 ? `${talk.draft}\n${question}` : talk.draft; // "Nein, da ist auch nichts"
}

function ask(question) {
  add({ me: question });
  suggest();
  answer(question);
}

let [turn, waiting] = [Promise.resolve(), 0]; // one answer after the other
function answer(question) {
  waiting++;
  dots.hidden = false;
  lookAt();
  turn = turn.then(async () => {
    await Promise.race([look(), wait(1500)]);
    const a = think(question);
    talk.draft = draft(question, a);
    talk.last = a.last;
    if (!still()) await wait(Math.min(900, 350 + 2 * a.text.join("").length));
    if (a.form?.open) closeForms();
    add({ text: a.text, list: a.list, links: a.links, form: a.form && { ...a.form, message: talk.draft } });
    suggest(a.chips);
    save();
  }).catch(console.error).then(() => { // the next question gets its answer in any case
    dots.hidden = !--waiting;
    lookAt();
  });
}

// ------------------------------------------------------------------ "Ans Team schreiben"
const formButton = (item) => button("Ans Team schreiben", "chat__chip chat__chip--team", (e) => {
  closeForms();
  item.form.open = true;
  const el = teamForm(item);
  e.currentTarget.replaceWith(el);
  save();
  lookAt(el);
  (touch.matches ? el : el.elements[el.elements.message.value ? "email" : "message"]).focus({ preventScroll: true });
});

// Only one form at a time. What was typed into the other one is still there when it opens again.
function closeForms() {
  for (const item of talk.items) if (item.form) item.form.open = false;
  log.querySelectorAll(".chat__team").forEach((el) => el.replaceWith(el.button()));
}

function teamForm(item) {
  const { form } = item;
  form.id ??= crypto.randomUUID?.(); // a second click sends the same message, not another one
  const el = make("form", "chat__team");
  el.tabIndex = -1;
  el.setAttribute("aria-label", "Nachricht ans Team");
  el.setAttribute("aria-live", "off"); // inside the log, but nothing to read out
  el.button = () => formButton(item);
  el.innerHTML = `
    <p class="field__hint" hidden></p>
    <div class="field"><label class="field__label" for="chat-message">Deine Nachricht</label><textarea class="field__control" id="chat-message" name="message" rows="3" maxlength="2000" required></textarea></div>
    <div class="field"><label class="field__label" for="chat-email">Deine E-Mail-Adresse</label><input class="field__control" id="chat-email" type="email" name="email" autocomplete="email" maxlength="254" required></div>
    <p class="hp"><label>Nicht ausfüllen: <input name="website" tabindex="-1" autocomplete="off"></label></p>
    <button class="btn btn--small" type="submit">Ans Team schicken</button>
    <p class="form-status" role="status"></p>
    <p class="chat__small">Deine Adresse nutzen wir nur für die Antwort (<a href="/datenschutz.html#chat">Datenschutz</a>). Schreib bitte keine Kartendaten oder Passwörter hinein.</p>`;
  const [hint, status, send] = [".field__hint", ".form-status", "button"].map((sel) => el.querySelector(sel));
  const { message, email, website } = el.elements;
  hint.textContent = form.hint || "";
  hint.hidden = !form.hint;
  message.value = form.message ?? "";
  email.value = form.email ?? "";
  // on a phone people look up their order in the mail app, and the page may have to load again when they come back
  el.addEventListener("input", () => { [form.message, form.email] = [message.value, email.value]; save(); });
  el.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = { id: form.id, message: message.value.trim(), email: email.value.trim(), topic: form.topic, page: location.pathname, website: website.value };
    const say = (t, error) => { status.replaceChildren(...words(t)); status.className = error ? "form-status form-status--error" : "form-status"; };
    send.disabled = true;
    say("Wird geschickt …");
    try {
      await call("/api/support", data, `Das hat nicht geklappt. Versuch es gleich noch einmal oder schreib an ${MAIL}.`);
      delete item.form;
      el.remove();
      Object.assign(talk, { draft: "", last: { ...talk.last, form: undefined, misses: 0 } });
      add({ me: data.message, team: true });
      add({ text: [`Ist angekommen. Das Team antwortet dir per E-Mail an ${data.email}. Schau bitte auch im Spam-Ordner nach.`] });
      suggest();
      save();
      lookAt();
      rest();
    } catch (err) {
      say(err.message, true);
      send.disabled = false;
    }
  });
  return el;
}

// ------------------------------------------------------------------ the text field
const grow = () => { text.style.height = ""; text.style.height = `${text.scrollHeight + 4}px`; }; // up to max-height in the CSS
function send() {
  const question = text.value.trim();
  if (!question) return text.focus();
  text.value = "";
  grow();
  if (touch.matches) text.blur();
  ask(question);
}
text.addEventListener("input", grow);
text.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
bar.addEventListener("submit", (e) => { e.preventDefault(); send(); });

// ------------------------------------------------------------------ open and close
let [back, leaving] = [null, false]; // where the focus goes afterwards
const bubble = () => document.querySelector(".chat-bubble");

// On a computer a window next to the page, on a phone the whole screen.
export function open({ from = null, quiet = false } = {}) {
  if (box.open) return rest();
  const full = innerWidth < 640 || innerHeight < 480;
  box.classList.toggle("chat--full", full);
  root.classList.toggle("has-chat", full);
  if (full) box.showModal();
  else if (quiet) box.setAttribute("open", ""); // opened again on the next page: the focus stays where it is
  else box.show();
  back = from;
  if (bubble()) bubble().hidden = true;
  session.set(OPEN, location.pathname);
  fit();
  lookAt(undefined, false);
  if (full || !quiet) rest();
  look();
}

function close({ focus = true } = {}) {
  leaving = !focus;
  box.close();
}
box.addEventListener("close", () => {
  session.remove(OPEN);
  root.classList.remove("has-chat");
  const b = bubble();
  if (b) b.hidden = false;
  if (!leaving) (back?.isConnected ? back : b)?.focus({ preventScroll: true });
  leaving = false;
});
box.querySelector(".chat__close").addEventListener("click", () => close());
box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } });

// The keyboard of a phone covers the lower half of the page without telling the page: the chat makes do with what is left.
function fit() {
  const v = window.visualViewport;
  if (!v || !box.open || v.scale > 1.01) return;
  const atEnd = scroller.scrollTop + scroller.clientHeight > scroller.scrollHeight - 30;
  const covered = root.clientHeight - v.offsetTop - v.height;
  for (const [name, value] of [["--top", v.offsetTop], ["--height", v.height], ["--covered", Math.max(0, covered)]]) box.style.setProperty(name, `${Math.round(value)}px`);
  const field = scroller.contains(document.activeElement) && document.activeElement;
  if (field) {
    const [f, s] = [field, scroller].map((el) => el.getBoundingClientRect());
    if (f.bottom > s.bottom - 12) scroller.scrollTop += f.bottom - s.bottom + 12;
    else if (f.top < s.top) scroller.scrollTop -= s.top - f.top + 12;
  } else if (atEnd) scroller.scrollTop = scroller.scrollHeight;
}
window.visualViewport?.addEventListener("resize", fit);
window.visualViewport?.addEventListener("scroll", fit);

// Links in the answers. A part of this very page: go there without loading it again. On a phone the chat closes first.
log.addEventListener("click", (e) => {
  const a = e.target.closest("a");
  if (!a || a.protocol === "mailto:" || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const target = a.pathname === location.pathname && a.hash && document.getElementById(a.hash.slice(1));
  if (target) e.preventDefault();
  if (box.classList.contains("chat--full")) close({ focus: false });
  if (!target) return;
  const [city, shop] = [new URLSearchParams(a.search).get("show"), document.querySelector("#shop-show")];
  if (city && shop) { shop.value = city; shop.dispatchEvent(new Event("change", { bubbles: true })); }
  history.replaceState(null, "", location.pathname + location.search); // so that the same place works twice
  location.hash = a.hash;
});

// ------------------------------------------------------------------ start
if (talk.items.length) {
  log.append(...talk.items.map(draw));
  suggest(talk.chips);
  const { me, team } = talk.items.at(-1);
  if (me && !team) answer(me); // the page was loaded again before the answer came
} else {
  const hello = greeting(context());
  add({ text: hello.text });
  suggest(hello.chips);
}
