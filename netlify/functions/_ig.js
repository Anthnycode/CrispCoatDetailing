// Instagram feed for the "Recent work" row. Uses the Instagram API with Instagram Login (Business or Creator account).
// Setup: INSTAGRAM_TOKEN in Netlify = a long-lived token for @crispcoatdetailing (see README).
// Long-lived tokens last 60 days; this refreshes it every few days and keeps the newest one in settings "ig_token",
// so it never runs out as long as the site gets a visit (or the daily refresh runs) inside 60 days.
const { sb } = require("./_lib");
const IG = process.env.INSTAGRAM_API || "https://graph.instagram.com";
const REFRESH_EVERY = 5 * 864e5;

async function getSetting(key) { const r = await sb(`settings?select=value&key=eq.${key}`); return (r[0] && r[0].value) || null; }
async function putSetting(key, value) {
  await sb("settings?on_conflict=key", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ key, value }) });
}

// The token to use: the saved (refreshed) one, unless a different one was put in Netlify since.
async function token() {
  const env = process.env.INSTAGRAM_TOKEN || "";
  let saved = null; try { saved = await getSetting("ig_token"); } catch (e) {}
  if (saved && saved.token && (!env || saved.seed === env.slice(-12))) return { tok: saved.token, saved, env };
  return env ? { tok: env, saved: null, env } : null;
}

async function refresh(force) {
  const t = await token(); if (!t) return { ok: false, error: "instagram_off" };
  if (!force && t.saved && Date.now() - Date.parse(t.saved.refreshed_at || 0) < REFRESH_EVERY) return { ok: true, skipped: true };
  const r = await fetch(`${IG}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(t.tok)}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) return { ok: false, error: (j.error && j.error.message) || "refresh_failed" };
  await putSetting("ig_token", { token: j.access_token, refreshed_at: new Date().toISOString(), expires_in: j.expires_in, seed: t.env.slice(-12) });
  return { ok: true };
}

// First line of the caption, without hashtags or mentions, kept short for the photo label.
function label(caption) {
  const line = String(caption || "").split("\n").map(s => s.replace(/[#@][\w.]+/g, "").replace(/\s+/g, " ").trim()).find(Boolean) || "";
  return line.length > 34 ? line.slice(0, 33).replace(/\s+\S*$/, "") + "…" : line;
}

async function posts(limit = 12) {
  const t = await token(); if (!t) return { posts: null, error: "instagram_off" };
  const fields = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp";
  const r = await fetch(`${IG}/me/media?fields=${fields}&limit=${limit}&access_token=${encodeURIComponent(t.tok)}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !Array.isArray(j.data)) return { posts: null, error: (j.error && j.error.message) || "fetch_failed" };
  const list = j.data.map(m => ({
    id: m.id, link: m.permalink, at: m.timestamp, video: m.media_type === "VIDEO",
    img: m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url, label: label(m.caption),
    alt: String(m.caption || "").replace(/[#@][\w.]+/g, "").replace(/\s+/g, " ").trim().slice(0, 140) || "A recent detail by Crisp Coat Detailing",
  })).filter(p => p.img && p.link);
  return { posts: list };
}

module.exports = { refresh, posts, label, getSetting, putSetting };
