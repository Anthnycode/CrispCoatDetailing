// GET /api/prices -> { prices: { sedan: { mini: [exterior, interior], ... }, ... } | null }
// The package prices staff set on the staff page (settings key "prices"). null = use the prices built into the page.
const { sb, json } = require("./_lib");

exports.handler = async () => {
  try {
    const rows = await sb("settings?select=value&key=eq.prices");
    const r = json(200, { prices: (rows[0] && rows[0].value) || null });
    r.headers["Cache-Control"] = "public, max-age=0, must-revalidate";
    r.headers["Netlify-CDN-Cache-Control"] = "public, max-age=60, stale-while-revalidate=300";
    return r;
  } catch (e) { return json(200, { prices: null }); }
};
