/* The service menu: categories, packages and add-ons. Shared by the public site and the staff page.
   Staff edit it on the Packages tab; it is saved to settings "catalog" and read back through /api/prices.
   DEFAULT is Christopher's December 2026 menu, used until the first save.
   {
     categories: [{ id, name, side }]                  side = what the job covers: full | ext | int (Inventory uses it)
     packages:   [{ id, cat, name, tag, pick, off, lines: [...], note, prices: { sedan, mid, suv } }]
     addons:     [{ id, name, price, from, info, cats: [category ids, empty = all], group, off }]
   }
   from = "price varies", shown as "from $110". group = customers can pick only one add-on with the same group.
   A price of 0 means quoted. off = hidden from the website, still there for staff. */
(function (root) {
  const SIZES = ["sedan", "mid", "suv"];
  const SIDES = { full: "Exterior and interior", ext: "Exterior only", int: "Interior only" };
  const px = (sedan, mid, suv) => ({ sedan, mid, suv });
  const WHEELS = "Wheel wells, rims, tires and tire shine";
  const DEFAULT = {
    categories: [
      { id: "full", name: "Full Detail", side: "full" },
      { id: "exterior", name: "Exterior", side: "ext" },
      { id: "interior", name: "Interior", side: "int" },
      { id: "paint", name: "Paint Correction & Coating", side: "ext" },
    ],
    packages: [
      { id: "standard", cat: "full", name: "Standard", tag: "Maintenance clean", prices: px(140, 170, 230),
        lines: [WHEELS, "2 step wash and wax", "Door jambs", "Exterior and interior glass", "Entire car vacuumed (trunks vary)", "Trim and plastics wiped down", "Upholstery and leather wiped down", "Seat rails wiped down"] },
      { id: "premier", cat: "full", name: "Premier", tag: "Most picked", pick: true, prices: px(240, 330, 400),
        lines: [WHEELS, "3 step wash", "Door jambs", "Exterior and interior glass", "Trim enhancement", "Iron decontamination", "Clay", "6 month sealant", "Full interior blow out", "Entire car vacuumed (trunks vary)", "Trim and plastics wiped down and restored", "Upholstery and leather wiped down", "Leather and fabric conditioned or shampooed", "Seat rails wiped down", "Mats and carpets conditioned or shampooed", "Minor stain removal (if needed)"] },
      { id: "xpress", cat: "exterior", name: "Exterior Xpress Wash", tag: "Maintenance clean", prices: px(75, 95, 125),
        lines: [WHEELS, "2 step wash and wax", "Door jambs", "Exterior glass"] },
      { id: "clay-seal", cat: "exterior", name: "Clay & Seal", tag: "Recommended every 8 months", prices: px(125, 180, 225),
        lines: [WHEELS, "3 step wash", "Door jambs", "Exterior glass", "Trim enhancement", "Iron decontamination", "Clay", "6 month sealant"] },
      { id: "enhancement", cat: "exterior", name: "Signature Paint Enhancement", tag: "", prices: px(250, 350, 385),
        lines: [WHEELS, "Door jambs", "3 step wash", "Iron decontamination", "Clay", "Full car polished"], note: "Does not remove swirls. It's a gloss enhancement for your vehicle's paint." },
      { id: "int-mini", cat: "interior", name: "Mini Interior Detail", tag: "Maintenance clean", prices: px(65, 75, 95),
        lines: ["Entire car vacuumed (trunks vary)", "Trim and plastics wiped down", "Upholstery and leather wiped down", "Interior glass cleaned", "Seat rails wiped down"] },
      { id: "int-full", cat: "interior", name: "Full Interior Detail", tag: "Major grime", prices: px(115, 150, 175),
        lines: ["Full interior blow out", "Entire car vacuumed (trunks vary)", "Trim and plastics wiped down and restored", "Upholstery and leather wiped down", "Leather and fabric conditioned or shampooed", "Interior glass cleaned", "Seat rails wiped down", "Mats and carpets conditioned or shampooed", "Minor stain removal (if needed)"] },
      { id: "int-reset", cat: "interior", name: "Interior Reset", tag: "Extremely dirty", prices: px(260, 285, 300),
        lines: ["Full interior blow out", "Entire car vacuumed (trunks vary)", "Trim and plastics wiped down and restored", "Upholstery and leather wiped down", "Leather and fabric conditioned or shampooed", "Interior glass cleaned", "Seat rails wiped down", "Mats and carpets conditioned or shampooed", "Stain removal and extraction", "Full steam clean"] },
      { id: "correction-1", cat: "paint", name: "1 Step Paint Correction", tag: "Light swirls", prices: px(400, 600, 800),
        lines: ["2 step wash", WHEELS, "Iron decontamination", "Clay", "1 step polish on paint"], note: "Removes 25% to 55% of swirls." },
      { id: "correction-2", cat: "paint", name: "2 Step Paint Correction", tag: "Heavy swirls", prices: px(1100, 1500, 1800),
        lines: ["2 step wash", WHEELS, "Iron decontamination", "Clay", "Cutting stage and polishing stage on paint"], note: "Removes 70% to 85% of swirls." },
    ],
    addons: [
      { id: "ceramic-3", name: "3 year ceramic coating", price: 200, info: "", cats: ["paint"], group: "Ceramic coating" },
      { id: "ceramic-5", name: "5 year ceramic coating", price: 365, info: "", cats: ["paint"], group: "Ceramic coating" },
      { id: "engine-bay", name: "Engine bay", price: 50, info: "", cats: [] },
      { id: "headlights", name: "Headlight restoration", price: 105, info: "Removes yellowing and fog, leaves a clean, clear finish.", cats: [] },
      { id: "trim", name: "Trim restoration", price: 15, info: "", cats: [] },
      { id: "odor", name: "Odor treatment", price: 110, from: true, info: "Full Bio Bomb system, eliminates general odor. Price varies on condition.", cats: [] },
      { id: "stains", name: "Stain removal", price: 40, info: "", cats: [] },
      { id: "leather", name: "Leather conditioning", price: 35, info: "", cats: [] },
      { id: "seats", name: "Seat shampooing", price: 35, info: "Does not remove stains.", cats: [] },
    ],
  };
  // Packages from before December 2026 (appointments booked with them keep these names)
  const OLD_NAMES = { mini: "Mini", plus: "Plus", premium: "Premium", ceramic: "Ceramic / correction", other: "Other" };

  const copy = x => JSON.parse(JSON.stringify(x));
  const str = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
  const num = v => { const n = Math.round(+v); return n >= 0 ? n : 0; };
  // Whatever was saved -> a complete, safe menu. Anything unusable (or nothing saved) gives the default.
  function clean(raw) {
    if (!raw || !Array.isArray(raw.categories) || !Array.isArray(raw.packages)) return clean(DEFAULT);
    const categories = raw.categories.filter(c => c && c.id && str(c.name, 60)).map(c => ({ id: String(c.id), name: str(c.name, 60), side: SIDES[c.side] ? c.side : "full" }));
    const has = id => categories.some(c => c.id === id);
    const packages = raw.packages.filter(p => p && p.id && str(p.name, 60) && has(p.cat)).map(p => ({
      id: String(p.id), cat: p.cat, name: str(p.name, 60), tag: str(p.tag, 60), pick: !!p.pick, off: !!p.off,
      lines: (Array.isArray(p.lines) ? p.lines : []).map(t => str(t, 140)).filter(Boolean), note: str(p.note, 300),
      prices: Object.fromEntries(SIZES.map(z => [z, num((p.prices || {})[z])])),
    }));
    if (!packages.length) return clean(DEFAULT);
    const addons = (Array.isArray(raw.addons) ? raw.addons : []).filter(a => a && a.id && str(a.name, 60)).map(a => ({
      id: String(a.id), name: str(a.name, 60), price: num(a.price), from: !!a.from, info: str(a.info, 200),
      cats: (Array.isArray(a.cats) ? a.cats : []).filter(has), group: str(a.group, 40), off: !!a.off,
    }));
    return { categories, packages, addons };
  }
  // What customers see: nothing hidden, no empty categories
  function forSite(c) {
    const packages = c.packages.filter(p => !p.off);
    return { packages, addons: c.addons.filter(a => !a.off), categories: c.categories.filter(k => packages.some(p => p.cat === k.id)) };
  }
  const addonsFor = (c, cat) => c.addons.filter(a => !a.cats.length || a.cats.includes(cat));
  // Turn an add-on on or off in a list of picked ids, keeping one per group
  function toggle(c, ids, id) {
    if (ids.includes(id)) return ids.filter(x => x !== id);
    const a = c.addons.find(x => x.id === id); if (!a) return ids;
    return ids.filter(x => { const o = c.addons.find(y => y.id === x); return !(a.group && o && o.group === a.group); }).concat(id);
  }
  // The picked add-ons that still exist and go with this category, in menu order
  const picked = (c, cat, ids) => addonsFor(c, cat).filter(a => (ids || []).includes(a.id));
  function price(c, pkgId, size, ids) {
    const p = c.packages.find(x => x.id === pkgId); if (!p) return null;
    if (!p.prices[size]) return null; // no price set: quoted
    return p.prices[size] + picked(c, p.cat, ids).reduce((s, a) => s + a.price, 0);
  }
  // "Premier · Full Detail". The category is left out when the package name already says it ("Mini Interior Detail").
  function pkgLabel(c, p) {
    const k = c.categories.find(x => x.id === p.cat), first = k ? k.name.split(/\s+/)[0].toLowerCase() : "";
    return !k || p.name.toLowerCase().split(/\s+/).includes(first) ? p.name : p.name + " · " + k.name;
  }
  // The service line saved on the booking and shown in texts and receipts
  function service(c, pkgId, ids) {
    const p = c.packages.find(x => x.id === pkgId); if (!p) return "Detail";
    return [pkgLabel(c, p), ...picked(c, p.cat, ids).map(a => a.name)].join(" + ");
  }
  const api = { SIZES, SIDES, DEFAULT, OLD_NAMES, copy, clean, forSite, addonsFor, toggle, picked, price, pkgLabel, service };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Catalog = api;
})(typeof self !== "undefined" ? self : this);
