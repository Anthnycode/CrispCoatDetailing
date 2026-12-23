// GET /api/prices -> { catalog: { categories, packages, addons } | null }
// The menu staff set on the Packages tab (settings "catalog", format in site/js/catalog.js).
// null = use the menu built into the page.
const { sb, json } = require("./_lib");

exports.handler = async () => {
  try {
    const [row] = await sb("settings?select=value&key=eq.catalog");
    const r = json(200, { catalog: (row && row.value) || null });
    r.headers["Cache-Control"] = "public, max-age=0, must-revalidate";
    r.headers["Netlify-CDN-Cache-Control"] = "public, max-age=60, stale-while-revalidate=300";
    return r;
  } catch (e) { return json(200, { catalog: null }); }
};
