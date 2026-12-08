// GET /api/vehicles?op=...  Free US government vehicle data, no API keys:
//   EPA fueleconomy.gov  -> makes, models, trims and specs (engine, drive, MPG, size class) for cars & light trucks, 1984+
//   NHTSA vPIC           -> every model incl. heavy-duty pickups and vans, plus VIN decoding
// ops: makes?year | models?year&make | trims?year&make&model | specs?id | vin?vin
// Answers are cached at Netlify's edge for a week, so each lookup only reaches the government sites once.
const { json } = require("./_lib");

const FE = process.env.FE_API || "https://www.fueleconomy.gov/ws/rest";
const VPIC = process.env.VPIC_API || "https://vpic.nhtsa.dot.gov/api/vehicles";
const THIS_YEAR = new Date().getFullYear();

// Common makes, used if the EPA list can't be reached (and to fill in makes EPA doesn't rate, like HD trucks)
const COMMON = ["Acura", "Audi", "BMW", "Buick", "Cadillac", "Chevrolet", "Chrysler", "Dodge", "Ford", "Genesis", "GMC", "Honda", "Hyundai",
  "Infiniti", "Jaguar", "Jeep", "Kia", "Land Rover", "Lexus", "Lincoln", "Lucid", "Mazda", "Mercedes-Benz", "Mini", "Mitsubishi", "Nissan",
  "Polestar", "Porsche", "Ram", "Rivian", "Subaru", "Tesla", "Toyota", "Volkswagen", "Volvo"];

const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const clean = s => String(s || "").trim().slice(0, 60);

async function get(url, accept = "application/json") {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(url, { headers: { Accept: accept, "User-Agent": "CrispCoatDetailing/1.0 (+https://crispcoatdetailing.com)" }, signal: ctl.signal });
    if (!r.ok) throw new Error("upstream " + r.status);
    const text = await r.text();
    return text ? JSON.parse(text) : null;
  } finally { clearTimeout(t); }
}
// fueleconomy.gov menus: { menuItem: [{text, value}] } or a single object when there's one item
const items = d => { const m = d && d.menuItem; return !m ? [] : Array.isArray(m) ? m : [m]; };
const feMenu = (path, q) => get(`${FE}/vehicle/menu/${path}?${new URLSearchParams(q)}`).then(items).catch(() => []);

// EPA size class -> the site's three price sizes
function sizeFromClass(vclass = "", type = "") {
  const c = vclass.toLowerCase();
  if (/standard (sport utility|pickup)|small pickup|pickup|minivan|\bvan|special purpose vehicles? 4wd/.test(c)) return "suv";
  if (/sport utility|special purpose|midsize station|crossover/.test(c)) return "mid";
  if (c) return "sedan";
  const t = type.toLowerCase();
  if (/truck|bus|incomplete|van/.test(t)) return "suv";
  if (/multipurpose/.test(t)) return "mid";
  if (/passenger car/.test(t)) return "sedan";
  return null;
}

async function makes(year) {
  const fe = (await feMenu("make", { year })).map(i => i.text);
  const set = new Map([...fe, ...COMMON].map(m => [norm(m), m]));
  return [...set.values()].sort((a, b) => a.localeCompare(b));
}

async function models(year, make) {
  const out = new Map();
  const add = (name, type) => { const k = norm(name); if (k && !out.has(k)) out.set(k, { name: clean(name), size: sizeFromClass("", type || "") }); };
  const types = ["car", "truck", "mpv"];
  const vp = year >= 1996 ? await Promise.all(types.map(t =>
    get(`${VPIC}/GetModelsForMakeYear/make/${encodeURIComponent(make)}/modelyear/${year}/vehicletype/${t}?format=json`)
      .then(d => (d && d.Results) || []).catch(() => []))) : [];
  const fe = await feMenu("model", { year, make });
  // EPA names carry drive/body ("F150 Pickup 4WD"); fold them under NHTSA's base name when one matches
  vp.forEach((list, i) => list.forEach(m => add(m.Model_Name, m.VehicleTypeName || ({ 0: "Passenger Car", 1: "Truck", 2: "Multipurpose Passenger Vehicle (MPV)" })[i])));
  const bases = [...out.keys()].sort((a, b) => b.length - a.length);
  fe.forEach(m => { const k = norm(m.text); if (!bases.some(b => k.startsWith(b))) add(m.text, ""); });
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
}

async function trims(year, make, model) {
  const fe = await feMenu("model", { year, make });
  const k = norm(model);
  const matches = fe.filter(m => norm(m.text) === k || norm(m.text).startsWith(k)).slice(0, 12);
  const lists = await Promise.all(matches.map(m => feMenu("options", { year, make, model: m.text }).then(opts => opts.map(o => ({
    id: String(o.value), label: (norm(m.text) === k ? "" : m.text + " · ") + o.text,
  })))));
  return lists.flat().slice(0, 60);
}

async function specs(id) {
  const v = await get(`${FE}/vehicle/${encodeURIComponent(id)}`);
  if (!v || !v.id) return null;
  const num = x => (x === undefined || x === null || x === "" || +x === 0 ? null : +x);
  const engine = [v.displ && +v.displ ? (+v.displ).toFixed(1) + "L" : null, v.cylinders ? v.cylinders + "-cyl" : null, v.atvType && v.atvType !== "null" ? v.atvType : null].filter(Boolean).join(" ");
  return {
    year: +v.year, make: v.make, model: v.model, trim: [v.trany, v.drive].filter(Boolean).join(", "),
    specs: {
      engine: engine || null, drive: v.drive || null, transmission: v.trany || null, fuel: v.fuelType1 || v.fuelType || null,
      class: v.VClass || null, mpg_city: num(v.city08), mpg_hwy: num(v.highway08), mpg_comb: num(v.comb08), epa_id: String(v.id),
    },
    size: sizeFromClass(v.VClass),
  };
}

async function vin(code) {
  const d = await get(`${VPIC}/DecodeVinValuesExtended/${encodeURIComponent(code)}?format=json`);
  const r = d && d.Results && d.Results[0];
  if (!r || !r.Make) return null;
  const s = x => (x && x !== "Not Applicable" ? String(x).trim() : null);
  return {
    year: +r.ModelYear || null, make: s(r.Make) && r.Make.replace(/\b([A-Z])([A-Z]+)\b/g, (_, a, b) => a + b.toLowerCase()), model: s(r.Model), trim: [s(r.Trim), s(r.Series)].filter(Boolean).join(" ") || null,
    specs: {
      engine: [r.DisplacementL ? (+r.DisplacementL).toFixed(1) + "L" : null, r.EngineCylinders ? r.EngineCylinders + "-cyl" : null].filter(Boolean).join(" ") || null,
      drive: s(r.DriveType), body: s(r.BodyClass), fuel: s(r.FuelTypePrimary), doors: s(r.Doors), gvwr: s(r.GVWR), type: s(r.VehicleType), seats: s(r.Seats) || null,
    },
    size: /pickup|van|bus/i.test(r.BodyClass || "") ? "suv" : /sport utility|crossover/i.test(r.BodyClass || "") ? "mid" : sizeFromClass("", r.VehicleType || ""),
  };
}

exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
  const year = parseInt(q.year, 10), make = clean(q.make), model = clean(q.model);
  const okYear = year >= 1984 && year <= THIS_YEAR + 1;
  try {
    let data;
    if (q.op === "years") data = Array.from({ length: THIS_YEAR + 2 - 1984 }, (_, i) => THIS_YEAR + 1 - i);
    else if (q.op === "makes" && okYear) data = await makes(year);
    else if (q.op === "models" && okYear && make) data = await models(year, make);
    else if (q.op === "trims" && okYear && make && model) data = await trims(year, make, model);
    else if (q.op === "specs" && /^\d{1,7}$/.test(q.id || "")) data = await specs(q.id);
    else if (q.op === "vin" && /^[A-HJ-NPR-Z0-9*]{11,17}$/i.test(q.vin || "")) data = await vin(q.vin.toUpperCase());
    else return json(400, { error: "bad_request" });
    const empty = data == null || (Array.isArray(data) && !data.length);
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        // Browsers keep it a day; Netlify's edge keeps it a week. Empty answers (upstream hiccup) are not cached long.
        "Cache-Control": empty ? "public, max-age=60" : "public, max-age=86400",
        "Netlify-CDN-Cache-Control": empty ? "public, max-age=60" : "public, max-age=604800, durable",
      },
      body: JSON.stringify({ data }),
    };
  } catch (e) { return json(502, { error: "vehicle_data_unavailable" }); }
};

module.exports.sizeFromClass = sizeFromClass;
