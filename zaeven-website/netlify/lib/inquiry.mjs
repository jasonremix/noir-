// Music Production inquiries: the form "musikproduktion" on music-production.html is stored by Netlify Forms.
// For every verified submission Netlify starts netlify/functions/submission-created.mjs, which hands it to
// notifyInquiry(): inquiries from this form go out by e-mail (Resend) to ANFRAGE_AN, with the person asking
// as reply address. Submissions of other forms (Ticket-Alarm) are ignored.
import { env, log } from "./deps.mjs";
import { cleanAddress, sendMail } from "./mail.mjs";

export const INQUIRY_FORM = "musikproduktion";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Where inquiries go: ANFRAGE_AN, else MAIL_REPLY_TO (the inbox for replies to ticket mails), else info@zaeven.eu.
export const inquiryRecipient = () => cleanAddress(env("ANFRAGE_AN")) || cleanAddress(env("MAIL_REPLY_TO")) || "info@zaeven.eu";

const FIELDS = [
  ["paket", "Paket"],
  ["kuenstlername", "Künstlername"],
  ["vorname", "Vorname"],
  ["nachname", "Nachname"],
  ["email", "E-Mail"],
  ["projekt", "Musikprojekt"],
  ["vertrag", "Vertragsabschluss"],
  ["alter", "Alter"],
  ["vertreter_name", "Gesetzliche Vertreter"],
  ["vertreter_email", "E-Mail der Vertreter"],
  ["bedingungen", "Bedingungen zugestimmt"],
  ["datenschutz", "Datenschutz bestätigt"],
];

export function inquiryMail(data) {
  const val = (k) => String(data?.[k] ?? "").trim();
  const oneLine = (s) => s.replace(/\s+/g, " ");
  const rows = FIELDS.filter(([k]) => val(k));
  const name = [val("vorname"), val("nachname")].filter(Boolean).join(" ");
  const who = val("kuenstlername") ? `${val("kuenstlername")} (${name})` : name;
  const minor = val("alter") === "unter 18";
  const note = minor ? "Unter 18: Die gesetzlichen Vertreter müssen zustimmen und den Vertrag mit unterschreiben." : "";
  const subject = oneLine(`Neue Anfrage: ${val("paket") || "Music Production"} – ${who || "ohne Namen"}${minor ? " – unter 18" : ""}`).slice(0, 200);
  const text = [
    "Neue Anfrage über zaeven.eu (Music Production)",
    "",
    ...rows.map(([k, label]) => `${label}: ${val(k)}`),
    "",
    ...(note ? [note] : []),
    "Mit „Antworten“ schreibst du direkt an die Person, die angefragt hat.",
  ].join("\n");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#1d1320;max-width:640px">
<p style="margin:0 0 12px;font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#7a2f8e;font-weight:bold">Music Production · Neue Anfrage</p>
<table style="border-collapse:collapse;width:100%;font-size:15px;line-height:1.45">
${rows.map(([k, label]) => `<tr><td style="padding:6px 12px 6px 0;vertical-align:top;color:#4b3d50;white-space:nowrap">${esc(label)}</td><td style="padding:6px 0;white-space:pre-wrap">${esc(val(k))}</td></tr>`).join("\n")}
</table>
${note ? `<p style="margin:16px 0 0;padding:10px 12px;background:#efe3f6;font-size:15px">${esc(note)}</p>` : ""}
<p style="margin:16px 0 0;font-size:13px;color:#4b3d50">Mit „Antworten“ schreibst du direkt an die Person, die angefragt hat.</p>
</div>`;
  return { subject, text, html };
}

// Returns "sent", "failed" or "skipped" (another form).
export async function notifyInquiry(submission) {
  const form = submission?.form_name ?? submission?.data?.["form-name"];
  if (form !== INQUIRY_FORM) return "skipped";
  const data = submission.data ?? {};
  const mail = { ...inquiryMail(data), to: inquiryRecipient(), replyTo: cleanAddress(data.email) || undefined };
  const ok = await sendMail(mail, { sender: "tickets", idempotencyKey: submission.id ? `anfrage-${submission.id}` : undefined });
  if (!ok) log("Anfrage-Mail nicht verschickt: RESEND_API_KEY oder MAIL_FROM fehlt, oder Resend lehnt ab", submission.id ?? "");
  return ok ? "sent" : "failed";
}
