// GET /api/instagram -> { posts: [{ id, img, link, label, alt, video, at }] | null }
// Newest Instagram posts for the "Recent work" row. null = not set up yet, the page keeps its own photos.
// Cached at Netlify's edge for 15 minutes. If Instagram can't be reached, the last good list is served.
const { json } = require("./_lib");
const ig = require("./_ig");

exports.handler = async () => {
  let out = { posts: null };
  try {
    const live = await ig.posts(12);
    if (live.posts && live.posts.length) {
      out = { posts: live.posts };
      await Promise.all([ig.putSetting("ig_posts", { posts: live.posts, at: new Date().toISOString() }).catch(() => {}), ig.refresh(false).catch(() => {})]);
    } else if (live.error !== "instagram_off") {
      const last = await ig.getSetting("ig_posts").catch(() => null);
      if (last && Array.isArray(last.posts)) out = { posts: last.posts, stale: true };
    }
  } catch (e) {}
  const r = json(200, out);
  r.headers["Cache-Control"] = "public, max-age=0, must-revalidate";
  r.headers["Netlify-CDN-Cache-Control"] = out.posts ? "public, max-age=900, stale-while-revalidate=3600" : "public, max-age=120";
  return r;
};
