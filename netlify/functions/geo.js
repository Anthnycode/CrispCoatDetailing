// POST /api/geo  (staff only: needs the staff page's login token)
//   { op: "geocode", q: "123 Main St, Beaumont, CA" }         -> { lat, lng, label }
//   { op: "route", points: [[lat,lng], ...], optimize, roundtrip } -> { order, miles, minutes, legs, line }
// Free services, no keys or accounts: US Census geocoder (OpenStreetMap Nominatim as backup) and the
// OSRM routing server. Point GEOCODER_API / OSRM_API at a paid provider later if volume grows.
const { json, staffFromEvent } = require("./_lib");

const CENSUS = process.env.GEOCODER_API || "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress";
const NOMINATIM = process.env.NOMINATIM_API || "https://nominatim.openstreetmap.org/search";
const OSRM = process.env.OSRM_API || "https://router.project-osrm.org";
const UA = "CrispCoatDetailing/1.0 (+https://crispcoatdetailing.com)";
const M_PER_MI = 1609.344;

async function get(url) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(url, { headers: { Accept: "application/json", "User-Agent": UA }, signal: ctl.signal });
    if (!r.ok) throw new Error("upstream " + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

async function geocode(q) {
  try {
    const d = await get(`${CENSUS}?${new URLSearchParams({ address: q, benchmark: "Public_AR_Current", format: "json" })}`);
    const m = d && d.result && d.result.addressMatches && d.result.addressMatches[0];
    if (m) return { lat: m.coordinates.y, lng: m.coordinates.x, label: m.matchedAddress, via: "census" };
  } catch (e) {}
  const d = await get(`${NOMINATIM}?${new URLSearchParams({ q, format: "json", limit: "1", countrycodes: "us" })}`).catch(() => []);
  if (d && d[0]) return { lat: +d[0].lat, lng: +d[0].lon, label: d[0].display_name, via: "osm" };
  return null;
}

// Cheapest order for gas = fewest road miles. D is the road-distance matrix (meters), stop 0 is home base.
// Up to 8 stops: tries every order. More: nearest-neighbor start, then 2-opt swaps until nothing improves.
function solveOrder(D, roundtrip) {
  const n = D.length, stops = Array.from({ length: n - 1 }, (_, i) => i + 1);
  const cost = ord => { let c = 0, at = 0; for (const s of ord) { c += D[at][s]; at = s; } return c + (roundtrip ? D[at][0] : 0); };
  let best = stops.slice(), bestC = cost(best);
  if (stops.length <= 8) {
    const perm = (rest, path) => {
      if (!rest.length) { const c = cost(path); if (c < bestC) { bestC = c; best = path.slice(); } return; }
      rest.forEach((s, i) => { path.push(s); perm(rest.slice(0, i).concat(rest.slice(i + 1)), path); path.pop(); });
    };
    perm(stops, []);
  } else {
    const left = new Set(stops), ord = []; let at = 0;
    while (left.size) { let nx = null; left.forEach(s => { if (nx === null || D[at][s] < D[at][nx]) nx = s; }); ord.push(nx); left.delete(nx); at = nx; }
    best = ord; bestC = cost(ord);
    for (let improved = true; improved;) {
      improved = false;
      for (let i = 0; i < best.length - 1; i++) for (let k = i + 1; k < best.length; k++) {
        const cand = best.slice(0, i).concat(best.slice(i, k + 1).reverse(), best.slice(k + 1)), c = cost(cand);
        if (c < bestC - 1) { best = cand; bestC = c; improved = true; }
      }
    }
  }
  return [0, ...best];
}

// points[0] is home base. optimize: the order with the fewest road miles (lowest gas cost); otherwise keep the given order.
async function route(points, optimize, roundtrip) {
  const c = points.map(([lat, lng]) => `${(+lng).toFixed(6)},${(+lat).toFixed(6)}`);
  let order = points.map((_, i) => i);
  if (optimize && points.length > 2) {
    const t = await get(`${OSRM}/table/v1/driving/${c.join(";")}?annotations=distance`);
    if (!t || t.code !== "Ok" || !t.distances) throw new Error("no_table");
    order = solveOrder(t.distances.map(r => r.map(x => (x == null ? 1e12 : x))), roundtrip);
  }
  const seq = order.map(i => c[i]).concat(roundtrip ? [c[0]] : []).join(";");
  const d = await get(`${OSRM}/route/v1/driving/${seq}?overview=full&geometries=geojson&steps=false`);
  if (!d || d.code !== "Ok") throw new Error("no_route");
  const rt = d.routes[0];
  return {
    order,                                             // visiting order, as indexes into points (starts with 0 = base)
    legs: rt.legs.map(l => +(l.distance / M_PER_MI).toFixed(2)),  // legs[k] = miles from stop k to stop k+1 in that order (last = back home)
    miles: +(rt.distance / M_PER_MI).toFixed(1),
    minutes: Math.round(rt.duration / 60),
    line: rt.geometry.coordinates.map(([lng, lat]) => [+lat.toFixed(5), +lng.toFixed(5)]),
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "method" });
  if (!(await staffFromEvent(event).catch(() => null))) return json(401, { error: "staff_only" });
  let b; try { b = JSON.parse(event.body || "{}"); } catch { return json(400, { error: "bad_json" }); }
  try {
    if (b.op === "geocode") {
      const q = String(b.q || "").trim().slice(0, 200);
      if (q.length < 4) return json(400, { error: "bad_address" });
      const g = await geocode(q);
      return g ? json(200, g) : json(404, { error: "not_found" });
    }
    if (b.op === "route") {
      const pts = Array.isArray(b.points) ? b.points.filter(p => Array.isArray(p) && p.length === 2 && isFinite(p[0]) && isFinite(p[1])) : [];
      if (pts.length < 2 || pts.length > 25) return json(400, { error: "bad_points" });
      return json(200, await route(pts, !!b.optimize, b.roundtrip !== false));
    }
    return json(400, { error: "bad_op" });
  } catch (e) { return json(502, { error: "map_service_unavailable" }); }
};

exports.solveOrder = solveOrder;
