// My Scale Media · website form endpoint on Vercel (the same job app/forms.php does on PHP hosting).
// Get a quote and Book a call post here (main.js posts to api/contact.php; vercel.json sends that to
// this function). Each submission is checked, the visitor gets the answer at once, and then this function
// emails every field to the inbox through FormSubmit, which can take a while: waitUntil keeps the function
// running after the answer (up to maxDuration in vercel.json). No database here and nothing is stored.
// The inbox: MSM_FORM_INBOX (Vercel environment variable) or FORM_INBOX from assets/js/main.js, which
// tools/package.mjs --vercel writes in below.
import { waitUntil } from "@vercel/functions";

const FORM_INBOX = "myscalemedia@gmail.com";
const FORMSUBMIT_URL = "https://formsubmit.co/ajax";
const TIMEZONE = "Asia/Karachi"; // the agency's time zone: booking emails show the call time here too
const THANKS = "Thanks! We'll be in touch within one business day.";
const NOT_PROVIDED = "Not provided";
const LIMIT_BYTES = 65536;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/u;

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

const HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "X-Robots-Tag": "noindex, nofollow" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: HEADERS });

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
// a normalised http(s) URL, "" for empty input, or null when invalid
function httpUrl(v) {
  let s = clean(v, 500);
  if (s === "") return "";
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname) return null;
  if (!/^[a-z0-9.-]+$/i.test(u.hostname) && !/^\[?[0-9a-f:.]+\]?$/i.test(u.hostname)) return null;
  return `${u.protocol}//${u.host}${u.pathname || "/"}${u.search}${u.hash}`;
}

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

// Best-effort flood guard: 6 submissions per 10 minutes per visitor, per running instance (Vercel keeps no
// shared memory; the honeypot and the same-site check do most of the work).
const hits = new Map();
function rateLimit(key, max = 6, windowMs = 600000) {
  const now = Date.now(), list = (hits.get(key) || []).filter((t) => t > now - windowMs);
  if (hits.size > 5000) hits.clear();
  if (list.length >= max) { hits.set(key, list); return false; }
  list.push(now); hits.set(key, list); return true;
}

// ---- times: the call the visitor picked, as the same moment in the agency's time zone
const zoneOffset = (ms, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - ms;
};
function callInLocalTime(date, time, tz) {
  if (!date || !time) return "";
  const [y, m, d] = date.split("-").map(Number), [h, mi] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, h, mi), zone = tz || TIMEZONE;
  let ms = wall - zoneOffset(wall, zone);
  ms = wall - zoneOffset(ms, zone);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, hourCycle: "h23", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const label = TIMEZONE === "Asia/Karachi" ? "Pakistan time" : TIMEZONE;
  return `${p.weekday}, ${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} (${label})`;
}

// ---- the email (same fields and order as app/lib/formsubmit.php lead_fields)
function leadFields(kind, v) {
  const opt = (s) => (s !== "" ? s : NOT_PROVIDED);
  let subject, rows;
  if (kind === "book") {
    const tz = v.timezone ? ` (${v.timezone.replace(/_/g, " ")})` : "";
    subject = `New Book a Call request — ${v.name}`;
    rows = { name: v.name, email: v.email, requested_time: opt(v.slot) + tz, pakistan_time: v.localCall || NOT_PROVIDED, call_type: "Video call (Google Meet or Zoom)", what_to_discuss: opt(v.message) };
  } else if (kind === "quote") {
    subject = `New quote request — ${v.name}`;
    rows = { name: v.name, email: v.email, company: opt(v.company), phone: opt(v.phone) };
    const digits = v.phone.replace(/\D/g, "").replace(/^00/, "");
    if (/^(\+|00)/.test(v.phone) && digits.length >= 8 && digits.length <= 15) rows.chat_on_whatsapp = `https://wa.me/${digits}`;
    Object.assign(rows, { services: opt(v.services), budget: opt(v.budget), timeline: opt(v.timeline), project_details: opt(v.message), link: opt(v.link) });
  } else {
    subject = `New contact message — ${v.name}`;
    rows = { name: v.name, email: v.email, company: opt(v.company), service: opt(v.services), budget: opt(v.budget), project_details: opt(v.message) };
  }
  return { _subject: oneLine(subject, 200), _template: "table", _captcha: "false", _replyto: v.email, ...rows };
}

// Posts the fields to FormSubmit; resolves to a short status for the log (no visitor details).
async function formsubmitSend(fields, pageUrl) {
  const inbox = (process.env.MSM_FORM_INBOX || FORM_INBOX).trim();
  if (!inbox || inbox.startsWith("__") || !/^[A-Za-z0-9._%+@-]{3,254}$/.test(inbox)) return "not set up: no form inbox";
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
    if (/activat/i.test(msg)) return 'waiting for activation: click "Activate Form" in the FormSubmit email';
    return `failed: ${msg || "HTTP " + res.status}`;
  } catch (e) {
    return `failed: ${e && e.name === "TimeoutError" ? "no answer from FormSubmit" : (e && e.message) || "error"}`;
  }
}

function formKind(f) {
  const k = oneLine(f.form, 20).toLowerCase();
  if (["contact", "quote", "book"].includes(k)) return k;
  const t = oneLine(f.form_type, 80).toLowerCase();
  if (t.includes("book") || t.includes("call")) return "book";
  if (t.includes("quote")) return "quote";
  return "contact";
}

async function handleSubmit(req) {
  if (!sameOrigin(req)) throw new HttpError(403, "This form can only be sent from the website.");
  const f = await readInput(req);
  if (clean(f.website) !== "") return json({ ok: true, message: THANKS }); // honeypot: bots fill the hidden field

  const kind = formKind(f), errors = {};
  const name = oneLine(f.name, 120), email = oneLine(f.email, 254).toLowerCase();
  if (name === "") errors.name = "Please tell us your name.";
  if (!isEmail(email)) errors.email = "Please enter a valid email address.";
  const message = clean(f.message, kind === "book" ? 3000 : 5000);
  const phone = oneLine(f.phone ?? f.whatsapp, 40);
  if (phone !== "" && !/^[+()\d\s.-]{5,40}$/.test(phone)) errors.phone = "Please enter a valid phone or WhatsApp number.";
  const services = clean(f.services ?? f.service, 300), budget = oneLine(f.budget, 80), timeline = oneLine(f.timeline, 80);
  const company = oneLine(f.company, 160), slot = oneLine(f.slot, 120);
  const mDate = isDate(f.meeting_date) ? f.meeting_date : null, mTime = isTime(f.meeting_time) ? f.meeting_time : null;
  let tzName = oneLine(f.timezone, 60).replace(/[^\w/+-]/g, "");
  if (tzName && !validZone(tzName)) tzName = "";
  let link = "";
  if (kind === "book") {
    if (slot === "" && !mDate) errors.slot = "Please pick a date and time.";
  } else {
    link = httpUrl(f.link);
    if (link === null) errors.link = "Please enter a valid link.";
    if (kind === "contact" && message === "") errors.message = "Please add a short message.";
  }
  if (Object.keys(errors).length) return json({ ok: false, message: "Please check the highlighted fields.", errors }, 422);

  const ip = (req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  if (!rateLimit(ip || "unknown")) return json({ ok: false, message: "Too many submissions. Please wait a few minutes and try again." }, 429);

  const fields = leadFields(kind, { name, email, phone, company, services, budget, timeline, message, link: link || "", slot, timezone: tzName, localCall: callInLocalTime(mDate, mTime, tzName) });
  // FormSubmit treats every page address as its own form: all forms report the quote page, so the
  // website needs one "Activate Form" click (per domain).
  const page = `${proto(req)}://${host(req)}/quote.html`;
  waitUntil(formsubmitSend(fields, page).then((status) => console.log(`[forms] ${kind} ${page} ${status}`)));
  return json({ ok: true, saved: false, message: kind === "book" ? "Your call request is in. We'll confirm the time by email." : THANKS });
}

export default {
  async fetch(req) {
    if (req.method !== "POST") return json({ ok: false, message: "Method not allowed." }, 405);
    try { return await handleSubmit(req); }
    catch (e) {
      if (e instanceof HttpError) return json({ ok: false, message: e.message }, e.status);
      console.error("[forms]", e && e.message);
      return json({ ok: false, message: "Something went wrong. Please try again or email us directly." }, 500);
    }
  },
};
