// My Scale Media · website form endpoint on Vercel (the same job app/forms.php does on PHP hosting).
// Every form posts here (the pages post to api/contact.php; vercel.json sends that to this function):
//   quote    Get a quote (quote.html)            book     Book a call (quote.html)
//   onboard  the client form on plan.html         meeting  the meeting booking on book.html
//   contact  anything else
// For each submission it checks every field, saves it to the database, emails every field to the business inbox
// and answers the page with a reference number (MSM-XXXXXX), or with what to fix.
//
// DATABASE: Postgres on Neon (Vercel > the project > Storage > Create Database > Neon, free plan). Connecting it adds
// DATABASE_URL to the project. The table "form_submissions" (SCHEMA below) is created by itself on first use, one row
// per submission. See the rows in Vercel > Storage > the database > Open in Neon > Tables. A meeting time can only be
// booked once there; tick "cancelled" on a meeting row to offer its time again.
//
// EMAIL: Resend (resend.com, free plan) when RESEND_API_KEY is set. The notification is sent before the page gets its
// answer, so the visitor is told if nothing could be saved or sent. MAIL_FROM, an address on a domain verified in
// Resend (like "My Scale Media <hello@myscalemedia.com>"), also sends the client a confirmation email for the plan
// and meeting forms. Without MAIL_FROM, mail comes from onboarding@resend.dev, which Resend only delivers to the
// address the Resend account was made with: make the account with the business inbox.
// Without RESEND_API_KEY the email goes through FormSubmit as before (after the answer, because FormSubmit is slow).
// The inbox: MSM_NOTIFY_EMAIL or MSM_FORM_INBOX (environment variables), else FORM_INBOX below (from main.js).
//
//   GET api/contact.php?slots=1   booked meeting times (times only, no names) for book.html
//   GET api/contact.php?status=1  whether the database and email are set up (no secrets); creates the table
// The database address and the API key stay on the server; the pages never see them.
//
// DASHBOARD: with ADMIN_WEBHOOK_URL (https://admin.myscalemedia.com/api/webhooks/website) and WEBSITE_WEBHOOK_SECRET
// (the same value as in the dashboard's Vercel project) set, every form is also sent to the private dashboard,
// signed, so it shows there as an inquiry, a client and (for bookings) a meeting request. Without them nothing changes.
import { waitUntil } from "@vercel/functions";
import { neon } from "@neondatabase/serverless";
import { randomBytes, createHash, createHmac } from "node:crypto";

const FORM_INBOX = "myscalemedia@gmail.com";
const FORMSUBMIT_URL = "https://formsubmit.co/ajax";
const RESEND_URL = "https://api.resend.com/emails";
const SANDBOX_FROM = "My Scale Media Website <onboarding@resend.dev>";
const FORMSUBMIT_WAIT_MS = 9000; // how long the visitor waits for FormSubmit's answer before it carries on in the background
const WHATSAPP = "+92 309 3995616";
const TIMEZONE = "Asia/Karachi"; // the agency's time zone: booking emails show the call time here too
const THANKS = "Thanks! We'll be in touch within one business day.";
const SEND_FAILED = `Sorry, we couldn't send this right now. Please try again in a minute, or message us on WhatsApp at ${WHATSAPP}.`;
const NOT_PROVIDED = "Not provided";
const LIMIT_BYTES = 65536;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/u;
const PLATFORMS = ["Google Meet", "Zoom", "WhatsApp call"];
// Meeting times on book.html. Keep the same as SCHEDULE in tools/flow.mjs. Pakistan time is always UTC+5 (no
// daylight saving). The page offers times at least 3 hours ahead; here 1 hour is enough, for a visitor who took a while.
const SCHEDULE = { offsetMin: 300, days: [1, 2, 3, 4, 5], first: 11, last: 21, minutes: 30, leadMin: 60, daysAhead: 22 };

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

const HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "X-Robots-Tag": "noindex, nofollow" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: HEADERS });
// A promise's result, or `fallback` if it takes longer than ms (the promise itself keeps going).
const within = (promise, ms, fallback) => { let t; return Promise.race([promise, new Promise((r) => { t = setTimeout(() => r(fallback), ms); })]).finally(() => clearTimeout(t)); };
const errText = (e) => oneLine((e && e.message) || String(e), 200);

// ---- input cleaning (same rules as app/lib/util.php)
const cut = (s, max) => [...s].slice(0, max).join("");
function clean(v, max = 500) {
  if (Array.isArray(v)) v = v.map((x) => (typeof x === "string" ? x.trim() : typeof x === "number" ? String(x) : "")).filter(Boolean).join(", ");
  if (v == null || typeof v === "boolean" || typeof v === "object") return "";
  const s = String(v).replace(/\r\n?/g, "\n").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
  return cut(s.trim(), max);
}
const oneLine = (v, max = 200) => clean(v, max).replace(/\s+/gu, " ").trim();
const isEmail = (s) => s.length <= 254 && EMAIL_RE.test(s);
const isDate = (v) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number), t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
const isTime = (v) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const validZone = (tz) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } };
const isPhone = (s) => /^[+()\d\s.-]{7,40}$/.test(s) && s.replace(/\D/g, "").length >= 7;
const isInstagram = (s) => /^@?[A-Za-z0-9._]{1,30}$/.test(s) || /instagram\.com\/[A-Za-z0-9._]+/i.test(s);
// a normalised http(s) URL, "" for empty input, or null when invalid
function httpUrl(v) {
  let s = clean(v, 500);
  if (s === "") return "";
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname || !u.hostname.includes(".")) return null;
  if (!/^[a-z0-9.-]+$/i.test(u.hostname) && !/^\[?[0-9a-f:.]+\]?$/i.test(u.hostname)) return null;
  return `${u.protocol}//${u.host}${u.pathname || "/"}${u.search}${u.hash}`;
}
// A number written in international form (+92…, 0092…) also gets a "Chat on WhatsApp" link in the email.
const waLink = (phone) => { const digits = phone.replace(/\D/g, "").replace(/^00/, ""); return /^(\+|00)/.test(phone) && digits.length >= 8 && digits.length <= 15 ? `https://wa.me/${digits}` : ""; };
// MSM-7K3Q9A: no 0/O or 1/I, so it reads well on the phone
const newRef = () => "MSM-" + Array.from(randomBytes(6), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");

// ---- request
const host = (req) => (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").split(",")[0].trim().toLowerCase();
const proto = (req) => (req.headers.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "") || "https").split(",")[0].trim();
// The form must come from a page on this same website (blocks other sites posting into it).
function sameOrigin(req) {
  const origin = req.headers.get("origin");
  if (!origin) { const site = req.headers.get("sec-fetch-site") || ""; return site === "" || site === "same-origin" || site === "none"; }
  try { return new URL(origin).host.toLowerCase() === host(req); } catch { return false; }
}
async function readInput(req) {
  if (Number(req.headers.get("content-length") || 0) > LIMIT_BYTES) throw new HttpError(413, "Request too large.");
  const type = (req.headers.get("content-type") || "").toLowerCase();
  if (type.includes("application/json")) {
    const raw = await req.text();
    if (raw.length > LIMIT_BYTES) throw new HttpError(413, "Request too large.");
    if (!raw) return {};
    try { const j = JSON.parse(raw); if (j && typeof j === "object" && !Array.isArray(j)) return j; } catch {}
    throw new HttpError(400, "Invalid JSON.");
  }
  let fd;
  try { fd = await req.formData(); } catch { return {}; }
  const out = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v !== "string") continue;
    if (k.endsWith("[]")) (out[k.slice(0, -2)] ||= []).push(v); else out[k] = v;
  }
  return out;
}
const clientIp = (req) => (req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
// The visitor's IP address is never stored: only this keyed hash, for the flood guard.
const ipHash = (ip) => createHash("sha256").update(`${ip || "unknown"}|${process.env.MSM_IP_SALT || dbUrl() || "msm"}`).digest("hex").slice(0, 24);

// Flood guard, part 1: 6 submissions per 10 minutes per visitor, per running instance (part 2 counts in the database).
const hits = new Map();
function rateLimit(key, max = 6, windowMs = 600000) {
  const now = Date.now(), list = (hits.get(key) || []).filter((t) => t > now - windowMs);
  if (hits.size > 5000) hits.clear();
  if (list.length >= max) { hits.set(key, list); return false; }
  list.push(now); hits.set(key, list); return true;
}

// ---- times
const zoneOffset = (ms, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - ms;
};
// "Mon, 14 Dec 2026, 14:00" in a time zone
const when = (ms, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${p.weekday}, ${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}`;
};
const PK_LABEL = TIMEZONE === "Asia/Karachi" ? "Pakistan time" : TIMEZONE;
// Book a call (quote.html): the date and time the visitor picked, in their own time zone, as the agency's time.
function callInLocalTime(date, time, tz) {
  if (!date || !time) return "";
  const [y, m, d] = date.split("-").map(Number), [h, mi] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, h, mi), zone = tz || TIMEZONE;
  let ms = wall - zoneOffset(wall, zone);
  ms = wall - zoneOffset(ms, zone);
  return `${when(ms, TIMEZONE)} (${PK_LABEL})`;
}
// book.html: the meeting start as a UTC time ("2026-12-14T09:00:00.000Z"). Returns the time in ms if it is one of
// the times the page offers (SCHEDULE), else null.
function meetingSlot(v) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/.test(v)) return null;
  const t = Date.parse(v), now = Date.now();
  if (!Number.isFinite(t) || t < now + SCHEDULE.leadMin * 60000 || t > now + SCHEDULE.daysAhead * 86400000) return null;
  const pk = new Date(t + SCHEDULE.offsetMin * 60000), h = pk.getUTCHours();
  if (!SCHEDULE.days.includes(pk.getUTCDay()) || h < SCHEDULE.first || h > SCHEDULE.last || pk.getUTCMinutes() || pk.getUTCSeconds() || pk.getUTCMilliseconds()) return null;
  return t;
}

// ---- database (Postgres on Neon, over HTTPS; see the top of this file)
const dbUrl = () => (process.env.DATABASE_URL || process.env.POSTGRES_URL || "").trim();
const dbReady = () => /^postgres(ql)?:\/\//i.test(dbUrl());
let sqlClient = null, schema = null;
const sql = () => (sqlClient ||= neon(dbUrl()));
// One table for every form. The columns hold what most forms ask; "details" holds the rest of each form (budget,
// timeline, requested call time…) as JSON. email_status: sending, sent, or failed: <reason>.
function ensureSchema() {
  return (schema ||= (async () => {
    const q = sql();
    await q`CREATE TABLE IF NOT EXISTS form_submissions (
      id BIGSERIAL PRIMARY KEY,
      ref TEXT NOT NULL UNIQUE,
      form TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      instagram TEXT,
      company TEXT,
      website TEXT,
      service TEXT,
      plan TEXT,
      plan_price TEXT,
      message TEXT,
      meeting_at TIMESTAMPTZ,
      meeting_timezone TEXT,
      meeting_platform TEXT,
      cancelled BOOLEAN NOT NULL DEFAULT false,
      details JSONB NOT NULL DEFAULT '{}'::jsonb,
      email_status TEXT NOT NULL DEFAULT 'sending',
      ip_hash TEXT
    )`;
    await q`CREATE UNIQUE INDEX IF NOT EXISTS form_submissions_meeting_time ON form_submissions (meeting_at) WHERE form = 'meeting' AND NOT cancelled`;
    await q`CREATE INDEX IF NOT EXISTS form_submissions_created ON form_submissions (created_at DESC)`;
    await q`CREATE INDEX IF NOT EXISTS form_submissions_ip ON form_submissions (ip_hash, created_at)`;
  })().catch((e) => { schema = null; throw e; }));
}
// Saves one submission. Resolves to "saved", or "taken" when the meeting time was booked a moment ago.
async function saveSubmission(r) {
  await ensureSchema();
  const n = (s) => (s === undefined || s === "" ? null : s);
  const rows = await sql()`INSERT INTO form_submissions
      (ref, form, name, email, phone, instagram, company, website, service, plan, plan_price, message, meeting_at, meeting_timezone, meeting_platform, details, ip_hash)
    VALUES (${r.ref}, ${r.form}, ${r.name}, ${r.email}, ${n(r.phone)}, ${n(r.instagram)}, ${n(r.company)}, ${n(r.website)}, ${n(r.service)}, ${n(r.plan)}, ${n(r.planPrice)}, ${n(r.message)},
      ${r.meetingAt ? new Date(r.meetingAt).toISOString() : null}, ${n(r.timezone)}, ${n(r.platform)}, ${JSON.stringify(r.details || {})}::jsonb, ${r.ipHash})
    ON CONFLICT DO NOTHING
    RETURNING id`;
  return rows.length ? "saved" : "taken";
}
const setEmailStatus = (ref, status) => sql()`UPDATE form_submissions SET email_status = ${oneLine(status, 250)} WHERE ref = ${ref}`;
async function recentFrom(hash) {
  await ensureSchema();
  const [row] = await sql()`SELECT count(*)::int AS n FROM form_submissions WHERE ip_hash = ${hash} AND created_at > now() - interval '10 minutes'`;
  return (row && row.n) || 0;
}
async function bookedSlots() {
  if (!dbReady()) return [];
  await ensureSchema();
  const rows = await sql()`SELECT to_char(meeting_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS iso
    FROM form_submissions WHERE form = 'meeting' AND NOT cancelled AND meeting_at > now() ORDER BY meeting_at LIMIT 1000`;
  return rows.map((r) => r.iso);
}

// ---- what the email says: the subject, every field as [label, value] in the form's order, and for the plan and
// meeting forms a short confirmation for the client.
function leadMail(kind, v) {
  const opt = (s) => (s !== "" && s != null ? s : NOT_PROVIDED);
  const first = v.name.split(/\s+/)[0];
  const wa = waLink(v.phone);
  const waRow = wa ? [["Chat on WhatsApp", wa]] : [];
  let subject, rows, confirm = null;
  if (kind === "onboard") {
    subject = `New client onboarding: ${v.plan || v.service || "no plan picked"} — ${v.name}`;
    rows = [["Reference", v.ref], ["Service", opt(v.service)], ["Plan", opt(v.plan)], ["Price", opt(v.planPrice)], ["Name", v.name], ["Email", v.email], ["WhatsApp", v.phone], ...waRow,
      ["Instagram", v.instagram], ["Company or brand", v.company], ["Website", opt(v.link)], ["Project description", v.message]];
    confirm = {
      subject: `We have your details — ${v.ref}`,
      title: `Thanks, ${first}. We have your details.`,
      text: `Thanks for choosing My Scale Media. We read every brief ourselves and will reply on WhatsApp or email within one working day. Your reference is ${v.ref}.`,
      rows: [["Reference", v.ref], ["Service", opt(v.service)], ["Plan", opt(v.plan)], ["Price", opt(v.planPrice)], ["Company or brand", v.company]],
    };
  } else if (kind === "meeting") {
    const pkTime = when(v.slot, TIMEZONE), pk = `${pkTime} (${PK_LABEL})`, theirs = v.timezone ? `${when(v.slot, v.timezone)} (${v.timezone.replace(/_/g, " ")})` : "";
    subject = `Meeting booked: ${when(v.slot, TIMEZONE)} PKT — ${v.name}`;
    rows = [["Reference", v.ref], ["Meeting time (Pakistan)", pkTime], ["Meeting time (client)", opt(theirs)], ["Length", `${SCHEDULE.minutes} minutes`], ["Meet on", v.platform],
      ["Service", opt(v.service)], ["Plan", opt(v.plan)], ["Price", opt(v.planPrice)], ["Name", v.name], ["Email", v.email], ["WhatsApp", v.phone], ...waRow, ["Company", opt(v.company)], ["Topics", opt(v.message)]];
    confirm = {
      subject: `Your meeting with My Scale Media — ${theirs || pk}`,
      title: `Thanks, ${first}. Your meeting is booked.`,
      text: (v.platform === "WhatsApp call" ? `We'll call you on WhatsApp at ${v.phone}.` : `We'll send you the ${v.platform} link before the call.`) +
        ` Need a different time? Just reply to this email. Your reference is ${v.ref}.`,
      rows: [["Reference", v.ref], ["When (your time)", opt(theirs)], ["Pakistan time", pkTime], ["Length", `${SCHEDULE.minutes} minutes`], ["Meet on", v.platform], ["Plan", opt(v.plan)]],
    };
  } else if (kind === "book") {
    const tz = v.timezone ? ` (${v.timezone.replace(/_/g, " ")})` : "";
    subject = `New Book a Call request — ${v.name}`;
    rows = [["Reference", v.ref], ["Name", v.name], ["Email", v.email], ["Requested time", opt(v.slotLabel) + tz], ["Pakistan time", v.localCall || NOT_PROVIDED], ["Call type", "Video call (Google Meet or Zoom)"], ["What to discuss", opt(v.message)]];
  } else if (kind === "quote") {
    subject = `New quote request — ${v.name}`;
    rows = [["Reference", v.ref], ["Name", v.name], ["Email", v.email], ["Company", opt(v.company)], ["Phone", opt(v.phone)], ...waRow,
      ["Services", opt(v.services)], ["Budget", opt(v.budget)], ["Timeline", opt(v.timeline)], ["Project details", opt(v.message)], ["Link", opt(v.link)]];
  } else {
    subject = `New contact message — ${v.name}`;
    rows = [["Reference", v.ref], ["Name", v.name], ["Email", v.email], ["Company", opt(v.company)], ["Service", opt(v.services)], ["Budget", opt(v.budget)], ["Message", opt(v.message)]];
  }
  return { subject: oneLine(subject, 200), rows, confirm };
}

// The email as HTML (a simple table that reads well in Gmail and on phones) and as plain text.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function cell(label, value) {
  if (value === NOT_PROVIDED) return `<span style="color:#8b8b86">${NOT_PROVIDED}</span>`;
  if (label === "Email") return `<a href="mailto:${esc(value)}" style="color:#096b6d">${esc(value)}</a>`;
  if (/^https?:\/\/\S+$/.test(value)) return `<a href="${esc(value)}" style="color:#096b6d">${esc(value)}</a>`;
  return esc(value).replace(/\n/g, "<br>");
}
function emailHtml(title, rows, intro = "") {
  const tr = rows.map(([k, val]) => `<tr><td style="padding:10px 16px 10px 0;border-bottom:1px solid #ebe9e4;color:#6d6d68;vertical-align:top;width:36%">${esc(k)}</td><td style="padding:10px 0;border-bottom:1px solid #ebe9e4;vertical-align:top;color:#0c0e0d">${cell(k, val)}</td></tr>`).join("");
  return `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#ebe9e4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="padding:22px 28px;background:#0c0e0f;color:#ffffff"><div style="font-size:12px;letter-spacing:.08em;color:#7fd6cc">MY SCALE MEDIA</div><div style="margin-top:6px;font-size:20px;font-weight:700;line-height:1.3">${esc(title)}</div></td></tr>
${intro ? `<tr><td style="padding:20px 28px 0;font-size:15px;line-height:1.6;color:#0c0e0d">${esc(intro)}</td></tr>` : ""}
<tr><td style="padding:12px 28px 26px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px;line-height:1.55">${tr}</table></td></tr>
</table></body></html>`;
}
const emailText = (title, rows, intro = "") => [title, intro, "", ...rows.map(([k, val]) => `${k}: ${val}`)].filter((x, i) => i !== 1 || x).join("\n");

// ---- sending: Resend (API) or FormSubmit
const resendKey = () => (process.env.RESEND_API_KEY || "").trim();
const mailFrom = () => oneLine(process.env.MAIL_FROM || "", 200);
function notifyInbox() {
  const set = oneLine(process.env.MSM_NOTIFY_EMAIL || "", 254);
  if (isEmail(set)) return set;
  const inbox = (process.env.MSM_FORM_INBOX || FORM_INBOX).trim();
  return isEmail(inbox) ? inbox : "";
}
// Sends one email through Resend. Resolves to "sent" or "failed: <reason>"; never throws.
async function resendSend({ to, subject, html, text, replyTo }) {
  try {
    const res = await fetch(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey()}`, "Content-Type": "application/json", "User-Agent": "MyScaleMedia-Website/1.0" },
      body: JSON.stringify({ from: mailFrom() || SANDBOX_FROM, to: [to], subject, html, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
      signal: AbortSignal.timeout(12000),
    });
    let data = null;
    try { data = await res.json(); } catch {}
    if (res.ok && data && data.id) return "sent";
    return `failed: ${oneLine((data && (data.message || data.error)) || "HTTP " + res.status, 180)}`;
  } catch (e) {
    return `failed: ${e && e.name === "TimeoutError" ? "no answer from Resend" : errText(e)}`;
  }
}
// FormSubmit (no API key): the same rows as a table. Resolves to a short status; never throws.
async function formsubmitSend(kind, mail, v, pageUrl) {
  const inbox = (process.env.MSM_FORM_INBOX || FORM_INBOX).trim();
  if (!inbox || inbox.startsWith("__") || !/^[A-Za-z0-9._%+@-]{3,254}$/.test(inbox)) return "failed: no form inbox set";
  const key = (label) => label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  const fields = { _subject: mail.subject, _template: "table", _captcha: "false", _replyto: v.email,
    ...(mail.confirm ? { _autoresponse: `${mail.confirm.title} ${mail.confirm.text}` } : {}), ...Object.fromEntries(mail.rows.map(([l, val]) => [key(l), val])) };
  const base = (process.env.MSM_FORMSUBMIT_URL || FORMSUBMIT_URL).replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/${inbox}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", Referer: pageUrl, Origin: new URL(pageUrl).origin, "User-Agent": "MyScaleMedia-Website/1.0" },
      body: JSON.stringify(fields),
      signal: AbortSignal.timeout(110000),
    });
    let data = null;
    try { data = await res.json(); } catch {}
    const msg = data && typeof data.message === "string" ? oneLine(data.message, 180) : "";
    if (data && String(data.success) === "true") return "sent";
    if (/activat/i.test(msg)) return 'failed: waiting for activation: click "Activate Form" in the FormSubmit email';
    if (res.status >= 500) return `failed: FormSubmit is down (HTTP ${res.status})`;
    return `failed: ${msg || "HTTP " + res.status}`;
  } catch (e) {
    return `failed: ${e && e.name === "TimeoutError" ? "no answer from FormSubmit" : errText(e)}`;
  }
}

// ---- the private dashboard (see DASHBOARD at the top). Off until both settings exist.
const ADMIN_WAIT_MS = 5000; // how long the visitor waits for the dashboard's answer; after that it finishes in the background
const adminUrl = () => (process.env.ADMIN_WEBHOOK_URL || "").trim();
const adminSecret = () => (process.env.WEBSITE_WEBHOOK_SECRET || process.env.ADMIN_WEBHOOK_SECRET || "").trim();
const adminReady = () => /^https:\/\/\S+$/i.test(adminUrl()) && adminSecret().length >= 16;
// A date and time picked in a time zone (Book a call), as a UTC time ("2026-12-14T09:00:00.000Z").
function localIso(date, time, tz) {
  if (!date || !time) return null;
  const [y, m, d] = date.split("-").map(Number), [h, mi] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, h, mi), zone = tz || TIMEZONE;
  let ms = wall - zoneOffset(wall, zone);
  ms = wall - zoneOffset(ms, zone);
  return new Date(ms).toISOString();
}
// Sends one saved form to the dashboard, signed: header x-msm-signature "t=<unix seconds>,v1=<HMAC-SHA256 hex of
// `${t}.${body}`>". Resolves to "sent" or "failed: <reason>"; never throws.
async function sendToAdmin(r, kind, mDate, mTime) {
  const meetingAt = kind === "meeting" && r.meetingAt ? new Date(r.meetingAt).toISOString() : kind === "book" ? localIso(mDate, mTime, r.timezone) : null;
  const body = JSON.stringify({ ref: r.ref, form: kind, name: r.name, email: r.email, phone: r.phone || "", company: r.company || "", website: r.website || "",
    instagram: r.instagram || "", service: r.service || "", plan: r.plan || "", plan_price: r.planPrice || "", message: r.message || "", details: r.details || {},
    meeting_at: meetingAt, meeting_timezone: r.timezone || "", meeting_platform: r.platform || (kind === "book" ? "Google Meet" : ""), received_at: new Date().toISOString() });
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", adminSecret()).update(`${t}.${body}`).digest("hex");
  try {
    const res = await fetch(adminUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-msm-signature": `t=${t},v1=${sig}`, "User-Agent": "MyScaleMedia-Website/1.0" },
      body, signal: AbortSignal.timeout(15000),
    });
    if (res.ok) return "sent";
    let data = null;
    try { data = await res.json(); } catch {}
    return `failed: ${oneLine((data && data.message) || "HTTP " + res.status, 120)}`;
  } catch (e) {
    return `failed: ${e && e.name === "TimeoutError" ? "no answer from the dashboard" : errText(e)}`;
  }
}

function formKind(f) {
  const k = oneLine(f.form, 20).toLowerCase();
  if (["contact", "quote", "book", "onboard", "meeting"].includes(k)) return k;
  const t = oneLine(f.form_type, 80).toLowerCase();
  if (t.includes("book") || t.includes("call")) return "book";
  if (t.includes("quote")) return "quote";
  return "contact";
}

async function handleSubmit(req) {
  if (!sameOrigin(req)) throw new HttpError(403, "This form can only be sent from the website.");
  const f = await readInput(req);
  if (clean(f.website) !== "") return json({ ok: true, message: THANKS }); // honeypot: bots fill the hidden field

  // 1. check every field
  const kind = formKind(f), errors = {}, flow = kind === "onboard" || kind === "meeting";
  const name = oneLine(f.name, 120), email = oneLine(f.email, 254).toLowerCase();
  if (name === "") errors.name = "Please tell us your name.";
  if (email === "") errors.email = "Please enter your email address.";
  else if (!isEmail(email)) errors.email = "Please enter a valid email address.";
  const message = clean(f.message, kind === "book" || kind === "meeting" ? 3000 : 5000);
  const phone = oneLine(f.whatsapp ?? f.phone, 40);
  if (flow && phone === "") errors.whatsapp = "Please enter your WhatsApp number.";
  else if (phone !== "" && (flow ? !isPhone(phone) : !/^[+()\d\s.-]{5,40}$/.test(phone))) errors[flow ? "whatsapp" : "phone"] = "Please enter a valid phone or WhatsApp number, with your country code.";
  const services = clean(f.services ?? f.service, 300), budget = oneLine(f.budget, 80), timeline = oneLine(f.timeline, 80);
  const company = oneLine(f.company, 160), slotLabel = oneLine(f.slot, 120);
  const service = oneLine(f.service, 120), plan = oneLine(f.plan, 200), planPrice = oneLine(f.plan_price, 60), planId = oneLine(f.plan_id, 120);
  const mDate = isDate(f.meeting_date) ? f.meeting_date : null, mTime = isTime(f.meeting_time) ? f.meeting_time : null;
  let tzName = oneLine(f.timezone, 60).replace(/[^\w/+-]/g, "");
  if (tzName && !validZone(tzName)) tzName = "";
  const v = { name, email, phone, company, services, budget, timeline, message, link: "", slotLabel, timezone: tzName, service, plan, planPrice };

  if (kind === "onboard") {
    v.instagram = oneLine(f.instagram, 200);
    if (v.instagram === "") errors.instagram = "Please enter your Instagram profile.";
    else if (!isInstagram(v.instagram)) errors.instagram = "Please enter your Instagram handle (like @yourbrand) or profile link.";
    if (company === "") errors.company = "Please enter your company or brand name.";
    if (message === "") errors.message = "Please describe your project.";
    else if ([...message].length < 10) errors.message = "Please tell us a little more about your project (at least 10 characters).";
    v.link = httpUrl(f.link);
    if (v.link === null) errors.link = "Please enter a valid website address, like yourbrand.com.";
    if (clean(f.consent) === "") errors.consent = "Please tick this box so we can contact you.";
  } else if (kind === "meeting") {
    v.slot = meetingSlot(f.slot_iso);
    if (v.slot === null) errors.slot = "That time isn't available any more. Please pick another one.";
    v.platform = PLATFORMS.includes(f.platform) ? f.platform : PLATFORMS[0];
    if (clean(f.consent) === "") errors.consent = "Please tick this box so we can contact you.";
  } else if (kind === "book") {
    if (slotLabel === "" && !mDate) errors.slot = "Please pick a date and time.";
  } else {
    v.link = httpUrl(f.link);
    if (v.link === null) errors.link = "Please enter a valid link.";
    if (kind === "contact" && message === "") errors.message = "Please add a short message.";
  }
  if (Object.keys(errors).length) return json({ ok: false, message: "Please check the highlighted fields.", errors }, 422);

  // 2. flood guard
  const ip = clientIp(req), hash = ipHash(ip), db = dbReady();
  if (!rateLimit(hash)) return json({ ok: false, message: "Too many submissions. Please wait a few minutes and try again." }, 429);
  if (db) {
    try { if ((await recentFrom(hash)) >= 6) return json({ ok: false, message: "Too many submissions. Please wait a few minutes and try again." }, 429); }
    catch (e) { console.error("[forms] database (rate):", errText(e)); }
  }

  // 3. save. A meeting time can only be booked once (the database holds it); without a database the team sorts out
  // a clash by email.
  v.ref = newRef();
  if (kind === "book") v.localCall = callInLocalTime(mDate, mTime, tzName);
  const details = kind === "quote" || kind === "contact" ? { services, budget, timeline }
    : kind === "book" ? { requested_time: slotLabel, meeting_date: mDate, meeting_time: mTime, pakistan_time: v.localCall }
    : planId ? { plan_id: planId } : {};
  const record = { ref: v.ref, form: kind, name, email, phone, instagram: v.instagram, company, website: v.link || "", service: service || (kind === "quote" ? services : ""), plan, planPrice, message,
    meetingAt: kind === "meeting" ? v.slot : null, timezone: tzName, platform: v.platform, details: Object.fromEntries(Object.entries(details).filter(([, x]) => x)), ipHash: hash };
  let saved = false;
  if (db) {
    try {
      let result = await saveSubmission(record);
      if (result === "taken") { record.ref = v.ref = newRef(); result = await saveSubmission(record); } // in case the reference number was used before
      if (result === "taken" && kind === "meeting") return json({ ok: false, message: "That time was just booked by someone else. Please pick another one.", errors: { slot: "That time was just booked by someone else. Please pick another one." } }, 409);
      saved = result === "saved";
    } catch (e) { console.error(`[forms] ${kind} ${v.ref} database (save):`, errText(e)); }
  }
  // 3b. the private dashboard, when it is set up; runs while the email goes out
  const toAdmin = adminReady() ? sendToAdmin(record, kind, mDate, mTime) : null;

  // 4. email the business inbox: through Resend when it is set up, else (or when Resend fails) through FormSubmit.
  const mail = leadMail(kind, v);
  const title = mail.subject.replace(/ — .*$/, "");
  const inbox = notifyInbox();
  const page = `${proto(req)}://${host(req)}/quote.html`; // FormSubmit treats each page as its own form: all report this one
  const after = []; // work that may finish after the answer (waitUntil keeps the function going)
  const log = (status, via) => console.log(`[forms] ${kind} ${v.ref} saved=${saved} email (${via}) ${status}`);
  let status = "", via = "";
  if (resendKey() && inbox) {
    via = "Resend";
    status = await resendSend({ to: inbox, subject: mail.subject, html: emailHtml(title, mail.rows), text: emailText(title, mail.rows), replyTo: email });
    log(status, via);
  }
  if (status !== "sent") {
    // FormSubmit often needs 30-60 seconds. Wait a few seconds for its answer, so a refusal or an outage can be told
    // to the visitor; if it is still busy after that, it finishes after the answer.
    via = "FormSubmit";
    const job = formsubmitSend(kind, mail, v, page);
    status = await within(job, FORMSUBMIT_WAIT_MS, "pending");
    if (status === "pending") after.push(job.then((s) => { log(s, via); return saved ? setEmailStatus(v.ref, s) : null; }).catch((e) => console.error("[forms] database (status):", errText(e))));
    else log(status, via);
  }
  const emailed = status === "sent";
  const forwarded = toAdmin ? await within(toAdmin, ADMIN_WAIT_MS, "pending") : "";
  if (forwarded === "pending") after.push(toAdmin.then((s) => console.log(`[forms] ${kind} ${v.ref} dashboard ${s}`)));
  else if (forwarded) console.log(`[forms] ${kind} ${v.ref} dashboard ${forwarded}`);
  // Nothing kept anywhere: say so, and the page offers to send the same details on WhatsApp instead.
  if (!saved && !emailed && status !== "pending" && forwarded !== "sent") {
    if (after.length) waitUntil(Promise.all(after));
    return json({ ok: false, message: SEND_FAILED, fallback: "whatsapp" }, 502);
  }
  if (saved && status !== "pending") after.push(setEmailStatus(v.ref, status).catch((e) => console.error("[forms] database (status):", errText(e))));
  // The client's confirmation: from Resend when a sender address is set up, or FormSubmit's automatic reply.
  let confirm = false;
  if (via === "Resend" && emailed && mail.confirm && mailFrom()) {
    confirm = true;
    after.push(resendSend({ to: email, subject: mail.confirm.subject, html: emailHtml(mail.confirm.title, mail.confirm.rows, mail.confirm.text), text: emailText(mail.confirm.title, mail.confirm.rows, mail.confirm.text), replyTo: inbox })
      .then((st) => console.log(`[forms] ${kind} ${v.ref} client confirmation ${st}`)));
  } else if (via === "FormSubmit" && (emailed || status === "pending")) confirm = !!mail.confirm;
  if (after.length) waitUntil(Promise.all(after));
  const done = kind === "book" ? "Your call request is in. We'll confirm the time by email." : kind === "meeting" ? "Your meeting is booked." : kind === "onboard" ? "Your details are with our team." : THANKS;
  return json({ ok: true, ref: v.ref, saved, emailed, confirm, message: done });
}

// GET ?status=1: what is set up, without secrets. Also creates the table, so it is ready before the first form.
async function setupStatus() {
  const out = { ok: true, database: "not connected (add a Neon database in Vercel > Storage)", email: resendKey() ? (mailFrom() ? "Resend, with client confirmations" : "Resend") : "FormSubmit (add RESEND_API_KEY to use Resend)", inbox: notifyInbox() ? "set" : "missing", dashboard: adminReady() ? "set" : "not set" };
  if (dbReady()) {
    try { await ensureSchema(); await sql()`SELECT 1 AS ok`; out.database = "ready"; }
    catch (e) { console.error("[forms] database (status):", errText(e)); out.database = "error: see the function logs in Vercel"; }
  }
  return out;
}

export default {
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "GET" && url.searchParams.has("slots")) {
      // book.html: meeting times already taken (times only)
      try { return json({ ok: true, booked: await bookedSlots() }); }
      catch (e) { console.error("[forms] database (slots):", errText(e)); return json({ ok: true, booked: [] }); }
    }
    if (req.method === "GET" && url.searchParams.has("status")) return json(await setupStatus());
    if (req.method !== "POST") return json({ ok: false, message: "Method not allowed." }, 405);
    try { return await handleSubmit(req); }
    catch (e) {
      if (e instanceof HttpError) return json({ ok: false, message: e.message }, e.status);
      console.error("[forms]", errText(e));
      return json({ ok: false, message: SEND_FAILED }, 500);
    }
  },
};
