// Door check-in: scan a QR code (camera) or type the code. Needs CHECKIN_PIN.
import { TOUR, formatDate } from "./tour-data.js";

const $ = (s, r = document) => r.querySelector(s);
const PIN_KEY = "zaeven-door-pin";
let pin = sessionStorage.getItem(PIN_KEY) || "";
let busy = false;
let lastCode = "";
let lastAt = 0;

async function api(body) {
  const res = await fetch("/api/checkin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pin, ...body }) });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) { sessionStorage.removeItem(PIN_KEY); throw new Error("PIN falsch oder abgelaufen"); }
  if (!res.ok) throw new Error(data.message || "Server nicht erreichbar");
  return data;
}

function todayShowId() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
  return (TOUR.shows.find((s) => s.date === today) || TOUR.shows.find((s) => s.date >= today) || TOUR.shows[0]).id;
}

function showDoor() {
  $("[data-login]").hidden = true;
  $("[data-door]").hidden = false;
  const sel = $("[data-door-show]");
  sel.innerHTML = TOUR.shows.map((s) => `<option value="${s.id}">${formatDate(s.date).short} · ${s.city}</option>`).join("");
  sel.value = todayShowId();
  loadStats();
}

const RESULT = {
  ok: ["door-result--ok", "Gültig – rein!"],
  already: ["door-result--warn", "Schon eingecheckt"],
  wrong_show: ["door-result--warn", "Falsche Stadt"],
  void: ["door-result--bad", "Storniert"],
  invalid: ["door-result--bad", "Ungültiger Code"],
  busy: ["door-result--warn", "Bitte noch mal scannen"],
};

async function check(code) {
  code = String(code || "").trim().toUpperCase();
  if (!code || busy) return;
  if (code === lastCode && Date.now() - lastAt < 3000) return; // same QR still in front of the camera
  lastCode = code; lastAt = Date.now();
  busy = true;
  const box = $("[data-result]");
  try {
    const r = await api({ action: "checkin", code, showId: $("[data-door-show]").value });
    const [cls, title] = RESULT[r.result] || RESULT.invalid;
    const t = r.ticket;
    let detail = code;
    if (t) {
      detail = `${t.city} · ${t.date} · ${t.category}${t.name ? " · " + t.name : ""}`;
      if (r.result === "already" && t.checkedInAt) {
        detail += ` · um ${new Intl.DateTimeFormat("de-DE", { timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(t.checkedInAt))} Uhr`;
      }
    }
    box.className = `door-result ${cls}`;
    box.innerHTML = `<strong>${title}</strong><span>${detail}</span>`;
    navigator.vibrate?.(r.result === "ok" ? 80 : [60, 60, 60]);
  } catch (err) {
    box.className = "door-result door-result--bad";
    box.innerHTML = `<strong>Fehler</strong><span>${err.message}</span>`;
    if (err.message.startsWith("PIN")) location.reload();
  } finally {
    box.hidden = false;
    busy = false;
  }
}

async function loadStats() {
  const el = $("[data-stats]");
  try {
    const { rows } = await api({ action: "stats" });
    el.innerHTML = `<table class="stats"><thead><tr><th>Konzert</th><th>Ticketart</th><th>Verkauft</th><th>Reserviert</th><th>Kontingent</th></tr></thead><tbody>${rows
      .map((r) => `<tr><td>${r.date} ${r.city}</td><td>${r.category}</td><td>${r.sold}</td><td>${r.held}</td><td>${r.capacity ?? "–"}</td></tr>`)
      .join("")}</tbody></table>`;
  } catch (err) {
    el.textContent = err.message;
  }
}

// ---- camera
let stream = null;
let detector = null;
let jsQR = null;
async function startCam() {
  const wrap = $("[data-cam]");
  const video = $("[data-video]");
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
  video.srcObject = stream;
  await video.play();
  wrap.hidden = false;
  if ("BarcodeDetector" in window) {
    try { detector = new window.BarcodeDetector({ formats: ["qr_code"] }); } catch { detector = null; }
  }
  if (!detector && !jsQR) {
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "/assets/vendor/jsQR.js";
      s.onload = resolve;
      s.onerror = reject;
      document.head.append(s);
    });
    jsQR = window.jsQR;
  }
  const canvas = $("[data-canvas]");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const loop = async () => {
    if (!stream) return;
    try {
      if (detector) {
        const codes = await detector.detect(video);
        if (codes[0]) await check(codes[0].rawValue);
      } else if (video.videoWidth) {
        canvas.width = video.videoWidth; canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const hit = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
        if (hit) await check(hit.data);
      }
    } catch { /* keep scanning */ }
    setTimeout(loop, 180);
  };
  loop();
}
function stopCam() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $("[data-cam]").hidden = true;
}

// ---- wire up
$("[data-login-form]").addEventListener("submit", async (e) => {
  e.preventDefault();
  pin = e.target.pin.value;
  const status = $("[data-login-status]");
  try {
    await api({ action: "login" });
    sessionStorage.setItem(PIN_KEY, pin);
    showDoor();
  } catch (err) {
    status.textContent = err.message;
    status.className = "form-status form-status--error";
  }
});
$("[data-manual]").addEventListener("submit", (e) => {
  e.preventDefault();
  lastCode = "";
  check(e.target.code.value);
  e.target.code.select();
});
$("[data-cam-toggle]").addEventListener("click", async (e) => {
  if (stream) { stopCam(); e.target.textContent = "Kamera starten"; return; }
  try {
    await startCam();
    e.target.textContent = "Kamera stoppen";
  } catch {
    const box = $("[data-result]");
    box.hidden = false;
    box.className = "door-result door-result--bad";
    box.innerHTML = "<strong>Keine Kamera</strong><span>Erlaube den Kamerazugriff oder tippe den Code ein.</span>";
  }
});
$("[data-stats]").closest("details").addEventListener("toggle", (e) => { if (e.target.open) loadStats(); });

if (pin) api({ action: "login" }).then(showDoor).catch(() => {});
