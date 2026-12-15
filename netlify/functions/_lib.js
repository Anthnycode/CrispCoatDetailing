// Shared helpers for the booking functions. Secrets come from Netlify env vars:
// SUPABASE_URL, SUPABASE_SERVICE_KEY, TEXTBELT_KEY (or TELNYX_API_KEY + TELNYX_FROM, or TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM), OWNER_PHONES, TZ_NAME
const SB = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_KEY;
const TZ = process.env.TZ_NAME || "America/Los_Angeles";

async function sb(path, opts = {}) {
  const r = await fetch(SB + "/rest/v1/" + path, {
    ...opts,
    headers: { apikey: KEY, ...(KEY && KEY.startsWith("eyJ") ? { Authorization: "Bearer " + KEY } : {}), "Content-Type": "application/json", Prefer: "return=representation", ...(opts.headers || {}) },
  });
  const text = await r.text();
  if (!r.ok) { const e = new Error(text || r.statusText); e.status = r.status; throw e; }
  return text ? JSON.parse(text) : null;
}

function e164(p) {
  const d = String(p || "").replace(/\D/g, "");
  if (d.length === 10) return "+1" + d;
  if (d.length === 11 && d[0] === "1") return "+" + d;
  return null;
}

// Texts go out through Telnyx (TELNYX_API_KEY + TELNYX_FROM) or Twilio (TWILIO_SID + TWILIO_TOKEN + TWILIO_FROM),
// whichever is set up in Netlify. With neither, nothing is sent and the result says texting_off.
// Textbelt (TEXTBELT_KEY) needs no account or number registration: buy a key at textbelt.com and paste it in Netlify.
const textingProvider = () =>
  process.env.TEXTBELT_KEY ? "textbelt" :
  process.env.TELNYX_API_KEY && process.env.TELNYX_FROM ? "telnyx" :
  process.env.TWILIO_SID && process.env.TWILIO_TOKEN && process.env.TWILIO_FROM ? "twilio" : null;
async function sms(to, body) {
  const num = e164(to); if (!num) return { ok: false, error: "bad_number" };
  const p = textingProvider();
  if (!p) return { ok: false, error: "texting_off" };
  try {
    if (p === "textbelt") {
      const r = await fetch(`${process.env.TEXTBELT_API || "https://textbelt.com"}/text`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: num, message: body, key: process.env.TEXTBELT_KEY }),
      });
      const j = await r.json().catch(() => ({}));
      return j.success ? { ok: true, id: j.textId } : { ok: false, status: r.status, error: j.error || "send_failed" };
    }
    if (p === "telnyx") {
      const r = await fetch(`${process.env.TELNYX_API || "https://api.telnyx.com"}/v2/messages`, {
        method: "POST",
        headers: { Authorization: "Bearer " + process.env.TELNYX_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ from: process.env.TELNYX_FROM, to: num, text: body,
          ...(process.env.TELNYX_PROFILE_ID ? { messaging_profile_id: process.env.TELNYX_PROFILE_ID } : {}) }),
      });
      const j = await r.json().catch(() => ({}));
      return r.ok ? { ok: true, id: j.data && j.data.id } : { ok: false, status: r.status, error: (j.errors && j.errors[0] && (j.errors[0].detail || j.errors[0].title)) || "send_failed" };
    }
    const auth = Buffer.from(process.env.TWILIO_SID + ":" + process.env.TWILIO_TOKEN).toString("base64");
    const r = await fetch(`${process.env.TWILIO_API || "https://api.twilio.com"}/2010-04-01/Accounts/${process.env.TWILIO_SID}/Messages.json`, {
      method: "POST",
      headers: { Authorization: "Basic " + auth, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ To: num, From: process.env.TWILIO_FROM, Body: body }),
    });
    const j = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, id: j.sid } : { ok: false, status: r.status, error: j.message || "send_failed" };
  } catch (e) { return { ok: false, error: "send_failed" }; }
}

// Is the caller a logged-in staff member? Checks the Supabase login token sent by the staff page.
async function staffFromEvent(event) {
  const tok = String(event.headers.authorization || event.headers.Authorization || "").replace(/^Bearer\s+/i, "");
  if (!tok || !SB) return null;
  const r = await fetch(SB + "/auth/v1/user", { headers: { apikey: KEY, Authorization: "Bearer " + tok } });
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  if (!u || !u.email) return null;
  const rows = await sb("staff?select=email,name&email=eq." + encodeURIComponent(u.email));
  return rows && rows[0] ? rows[0] : null;
}

// Today's date (YYYY-MM-DD) and hour in the shop's time zone
function nowLocal() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour % 24 + (+p.minute || 0) / 60 };
}
// Hours a booking holds the calendar (staff set it on the Availability tab). Default 2.
// Phone push alerts for the shop through ntfy (free app, no account): the topic is in settings "alerts" { ntfy_topic }
// or env NTFY_TOPIC. Works even when a phone company filters texts from shared numbers.
async function push(title, body, click) {
  // Settings "alerts" = { ntfy_topic, email }. email (optional) makes ntfy also send each alert by email.
  let topic = process.env.NTFY_TOPIC || "", email = process.env.ALERT_EMAIL || "";
  try { const [r] = await sb("settings?select=value&key=eq.alerts"); const v = (r && r.value) || {}; topic = topic || v.ntfy_topic || ""; email = email || v.email || ""; } catch (e) {}
  if (!/^[^\s@,]+@[^\s@,]+\.[a-z]{2,}$/i.test(email)) email = "";
  if (!/^[\w-]{6,64}$/.test(topic)) return { ok: false, error: "push_off" };
  try {
    const r = await fetch(`${process.env.NTFY_API || "https://ntfy.sh"}/${topic}`, {
      method: "POST", body,
      headers: { Title: title, Priority: "high", Tags: "car", ...(click ? { Click: click } : {}), ...(email ? { Email: email } : {}) },
    });
    return r.ok ? { ok: true } : { ok: false, status: r.status, error: "push_failed" };
  } catch (e) { return { ok: false, error: "push_failed" }; }
}
async function bookingGap() {
  try { const [r] = await sb("settings?select=value&key=eq.booking"); const g = r && +r.value.gap; return g >= 0.5 && g <= 8 ? g : 2; }
  catch (e) { return 2; }
}
const hourLabel = h => { const H = Math.floor(h), m = Math.round((h - H) * 60); return (H % 12 || 12) + ":" + String(m).padStart(2, "0") + (H < 12 ? " AM" : " PM"); };
const dayLabel = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
const json = (status, data) => ({ statusCode: status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify(data) });

module.exports = { push, bookingGap, textingProvider, sb, sms, e164, nowLocal, hourLabel, dayLabel, json, staffFromEvent };
