// GET /api/prices -> { packages: [{ id, name, tag, pick, ext, int, prices: { size: [ext, int, full?] } }] | null,
//                      prices: { sedan: { mini: [exterior, interior, full?], ... }, ... } | null }
// What staff set on the Packages tab (settings "packages"; older saves used "prices").
// null = use the packages built into the page.
const { sb, json } = require("./_lib");

exports.handler = async () => {
  try {
    const rows = await sb("settings?select=key,value&key=in.(prices,packages)");
    const get = k => (rows.find(r => r.key === k) || {}).value || null;
    const r = json(200, { packages: get("packages"), prices: get("prices") });
    r.headers["Cache-Control"] = "public, max-age=0, must-revalidate";
    r.headers["Netlify-CDN-Cache-Control"] = "public, max-age=60, stale-while-revalidate=300";
    return r;
  } catch (e) { return json(200, { packages: null, prices: null }); }
};
