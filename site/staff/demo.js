/* Demo mode for the staff page: /staff?demo on a Netlify deploy preview (or localhost) opens the dashboard with
   made-up sample data and no login. Everything lives in this browser tab only: it never talks to the real database,
   and it is switched off on the live site (crispcoatdetailing.com / crispcoatdetailing.netlify.app). */
(function () {
  const host = location.hostname;
  const allowed = /^deploy-preview-\d+--/.test(host) || host === "localhost" || host === "127.0.0.1";
  if (!allowed || !new URLSearchParams(location.search).has("demo")) return;

  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "x" + Math.random().toString(36).slice(2) + Date.now().toString(36));
  const dk = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return dk(d); };
  const now = () => new Date().toISOString();
  const ref = () => "CC-" + Math.random().toString(36).slice(2, 7).toUpperCase();
  let seq = 1;

  /* ---------- sample data ---------- */
  const T = { staff: [{ email: "demo@crispcoat", name: "Demo", role: "owner" }], bookings: [], weekly_hours: [], blocks: [], customers: [], vehicles: [],
    booking_series: [], products: [], job_usage: [], mileage_log: [], settings: [] };
  for (let w = 0; w < 7; w++) T.weekly_hours.push({ weekday: w, hours: Array.from({ length: 23 }, (_, i) => 6 + i / 2) });
  T.settings.push({ key: "booking", value: { gap: 2 } }, { key: "base", value: { address: "550 Oak Valley Pkwy, Beaumont, CA", lat: 33.9445, lng: -117.0081 } }, { key: "fuel", value: { mpg: 18, price: 4.75 } });
  const towns = { Beaumont: [33.929, -116.977], Calimesa: [34.004, -117.061], Yucaipa: [34.034, -117.043], Redlands: [34.056, -117.182], Banning: [33.925, -116.876], "Cherry Valley": [33.972, -116.977] };
  const people = [
    ["Maria Lopez", "+19515550101", "12 Oak St", "Beaumont", [2019, "Honda", "Civic", "sedan", { engine: "2.0L 4-cyl", drive: "Front-Wheel Drive", class: "Midsize Cars", mpg_comb: 33 }, "Gray"]],
    ["Dan Ruiz", "+19515550102", "88 Pine Ave", "Yucaipa", [2019, "Ford", "F-350", "suv", { engine: "6.7L 8-cyl", drive: "4WD", body: "Pickup", fuel: "Diesel" }, "Black"]],
    ["Ann Lee", "+19515550103", "5 Elm Rd", "Calimesa", [2022, "Toyota", "RAV4", "mid", { engine: "2.5L 4-cyl", drive: "All-Wheel Drive", class: "Small Sport Utility Vehicle 4WD", mpg_comb: 30 }, "White"]],
    ["Bo Kim", "+19515550104", "9 Cedar Ln", "Redlands", [2020, "Ford", "Explorer", "mid", { engine: "2.3L 4-cyl", drive: "4-Wheel Drive", class: "Standard Sport Utility Vehicle 4WD", mpg_comb: 24 }, "Blue"]],
    ["Cy Diaz", "+19515550105", "300 Palm Dr", "Banning", [2021, "Chevrolet", "Tahoe", "suv", { engine: "5.3L 8-cyl", drive: "4-Wheel Drive", class: "Standard Sport Utility Vehicle 4WD", mpg_comb: 17 }, "Silver"]],
    ["Jess Park", "+19515550177", "41 Maple Dr", "Beaumont", [2021, "Jeep", "Grand Cherokee", "mid", { engine: "3.6L 6-cyl", drive: "4-Wheel Drive", class: "Standard Sport Utility Vehicle 4WD", mpg_comb: 21 }, "Red"]],
    ["Luis Ortega", "+19095550140", "17 Vine St", "Redlands", [2024, "Mercedes-Benz", "S580", "sedan", { engine: "4.0L 8-cyl", drive: "All-Wheel Drive", class: "Large Cars", mpg_comb: 21 }, "Obsidian"]],
    ["Kayla Nguyen", "+19515550160", "620 Sky Ln", "Cherry Valley", [2023, "Tesla", "Model 3", "sedan", { drive: "Rear-Wheel Drive", fuel: "Electricity", class: "Midsize Cars" }, "Blue"]],
  ];
  people.forEach(([name, phone, address, town, v], i) => {
    const [la, ln] = towns[town], c = { id: uuid(), created_at: new Date(Date.now() - (200 - i * 20) * 864e5).toISOString(), name, phone, email: null, address, town, lat: la + (i % 3 - 1) * 0.008, lng: ln + (i % 2 ? 0.01 : -0.01), notes: i === 2 ? "Gate code 4821. Friendly dog." : null };
    T.customers.push(c);
    T.vehicles.push({ id: uuid(), created_at: c.created_at, customer_id: c.id, year: v[0], make: v[1], model: v[2], trim: null, size: v[3], specs: v[4], color: v[5], plate: null, vin: null, notes: null });
  });
  // amounts: package -> [sedan, mid, suv]. The first two still have the old packages, to show "Copy amounts" on Inventory
  const P = (name, category, unit, size, cost, onHand, low, side, am) => T.products.push({ id: uuid(), created_at: now(), name, category, unit, container_size: size, container_cost: cost, on_hand: onHand, reorder_at: low, side,
    amounts: Object.fromEntries(Object.entries(am).map(([k, [s, m, l]]) => [k, { sedan: s, mid: m, suv: l }])), active: true, notes: null });
  P("Tire shine", "Exterior", "oz", 128, 32, 400, 24, "ext", { mini: [1, 1.5, 2], plus: [1, 1.5, 2], premium: [1.5, 2, 2.5] });
  P("Foam soap", "Exterior", "oz", 128, 38, 420, 32, "ext", { mini: [2, 2.5, 3], plus: [2, 2.5, 3], premium: [3, 3.5, 4], ceramic: [3, 3.5, 4] });
  P("Iron remover", "Exterior", "oz", 128, 55, 300, 32, "ext", { premier: [3, 4, 5], "clay-seal": [3, 4, 5], enhancement: [3, 4, 5], "correction-1": [4, 5, 6], "correction-2": [4, 5, 6] });
  P("Clay lube", "Exterior", "oz", 64, 22, 160, 16, "ext", { premier: [2, 2.5, 3], "clay-seal": [2, 2.5, 3], enhancement: [2, 2.5, 3], "correction-1": [3, 3.5, 4], "correction-2": [3, 3.5, 4] });
  P("Spray sealant", "Exterior", "oz", 32, 30, 120, 8, "ext", { premier: [1, 1.5, 2], "clay-seal": [1, 1.5, 2] });
  P("Interior cleaner", "Interior", "oz", 128, 28, 380, 32, "int", { standard: [1.5, 2, 2.5], premier: [2, 2.5, 3], "int-mini": [1.5, 2, 2.5], "int-full": [2, 2.5, 3], "int-reset": [3, 3.5, 4] });
  P("Leather conditioner", "Interior", "oz", 16, 24, 40, 4, "int", { premier: [1, 1, 1.5], "int-full": [1, 1, 1.5], "int-reset": [1, 1, 1.5] });
  P("Microfiber towels", "Supplies", "each", 24, 36, 60, 12, "any", { standard: [0.2, 0.2, 0.25], premier: [0.25, 0.25, 0.35], xpress: [0.2, 0.2, 0.25], "int-reset": [0.35, 0.4, 0.5] });

  // [service text, package, scope, add-ons]
  const CAT = Catalog.clean(null), sv = (pkg, adds = []) => [Catalog.service(CAT, pkg, adds), pkg, CAT.categories.find(c => c.id === CAT.packages.find(p => p.id === pkg).cat).side, adds];
  const SV = [sv("premier"), sv("standard"), sv("premier", ["engine-bay"]), sv("clay-seal"), sv("int-mini")];
  const price = (size, pkg, adds) => Catalog.price(CAT, pkg, size, adds);
  function addBooking(ci, d, hour, sv, status, extra = {}) {
    const c = T.customers[ci], v = T.vehicles[ci], [service, pkg, scope, adds] = sv;
    const b = { ref: ref(), created_at: now(), status, day: d, hour, service, size: v.size, quoted: price(v.size, pkg, adds), amount: null, name: c.name, phone: c.phone, email: null,
      address: c.address, town: c.town, vehicle: `${v.year} ${v.make} ${v.model}`, notes: null, source: "website", terms_version: "2026-11-23", terms_accepted_at: now(),
      customer_id: c.id, vehicle_id: v.id, series_id: null, pkg, scope, lat: c.lat, lng: c.lng, ...extra };
    T.bookings.push(b); return b;
  }
  // six months of finished jobs, a few a week
  for (let g = 1; g <= 48; g++) {
    const d = day(-(g * 4 - 1)), b = addBooking(g % 8, d, [6, 8, 10, 12, 14][g % 5], SV[g % 5], "confirmed");
    if (g % 4 === 0) b.amount = b.quoted + 20;
    setStatus(b, "done");
  }
  // one mileage log per work day
  [...new Set(T.bookings.map(b => b.day))].forEach(d => { const mi = 20 + (+d.slice(-2) % 17); T.mileage_log.push({ id: seq++, created_at: now(), day: d, miles: mi, mpg: 18, fuel_price: 4.75, fuel_cost: +(mi / 18 * 4.75).toFixed(2), legs: {}, source: "route", notes: "Route" }); });
  // today and coming up
  addBooking(2, day(0), 8, SV[0], "in_progress", { texts: [{ kind: "booked", at: now(), ok: true }, { kind: "started", at: now(), ok: true }] }); addBooking(4, day(0), 10, SV[1], "confirmed"); addBooking(1, day(0), 14, sv("enhancement"), "new");
  addBooking(3, day(1), 10, SV[0], "new"); addBooking(6, day(2), 8, sv("correction-1", ["ceramic-3"]), "new");
  addBooking(4, day(4), 12, SV[2], "confirmed");
  // one customer, two vehicles, same day
  const lee = T.customers[2], second = { id: uuid(), created_at: now(), customer_id: lee.id, year: 2021, make: "Audi", model: "SQ7", trim: null, size: "suv", specs: { engine: "4.0L 8-cyl", drive: "All-Wheel Drive" }, color: "Gray", plate: null, vin: null, notes: null };
  T.vehicles.push(second);
  addBooking(2, day(2), 10, SV[0], "confirmed");
  addBooking(2, day(2), 12, sv("int-mini", ["seats"]), "confirmed", { vehicle_id: second.id, vehicle: "2021 Audi SQ7", size: "suv", quoted: 130 });
  // a customer on an every-other-week repeat
  const sid = uuid(); T.booking_series.push({ id: sid, created_at: now(), active: true, every_weeks: 2, hour: 8, start_day: day(3), end_day: null, booked_through: null, skipped: [], template: { customer_id: T.customers[5].id } });
  for (let k = 0; k * 14 <= 180; k++) addBooking(5, day(3 + k * 14), 8, SV[0], k ? "confirmed" : "new", { series_id: sid, source: "repeat" });
  T.booking_series[0].booked_through = day(3 + Math.floor(180 / 14) * 14);

  /* ---------- the database rules the real backend enforces ---------- */
  function setStatus(b, status) {
    const was = b.status; b.status = status;
    if (status === "done" && was !== "done") {
      T.products.filter(p => p.active && (p.side === "any" || (p.side === "ext" && b.scope !== "int") || (p.side === "int" && b.scope !== "ext"))).forEach(p => {
        const amt = +((p.amounts[b.pkg] || {})[b.size || "sedan"]) || 0;
        if (amt > 0) { T.job_usage.push({ id: seq++, booking_ref: b.ref, product_id: p.id, name: p.name, unit: p.unit, amount: amt, unit_cost: p.container_size ? p.container_cost / p.container_size : 0, created_at: now() }); p.on_hand -= amt; }
      });
    } else if (was === "done" && status !== "done") {
      T.job_usage.filter(u => u.booking_ref === b.ref).forEach(u => { const p = T.products.find(x => x.id === u.product_id); if (p) p.on_hand += u.amount; });
      T.job_usage = T.job_usage.filter(u => u.booking_ref !== b.ref);
    }
  }
  const slotTaken = (d, h, except) => T.bookings.some(b => b !== except && b.day === d && +b.hour === +h && b.status !== "cancelled");
  const PK = { staff: "email", bookings: "ref", weekly_hours: "weekday", settings: "key" };
  const DEFAULTS = {
    customers: () => ({ id: uuid(), created_at: now(), lat: null, lng: null }), vehicles: () => ({ id: uuid(), created_at: now(), specs: {} }),
    products: () => ({ id: uuid(), created_at: now(), on_hand: 0, active: true }), mileage_log: () => ({ id: seq++, created_at: now(), legs: {}, source: "manual" }),
    blocks: () => ({ id: seq++ }), job_usage: () => ({ id: seq++, created_at: now() }),
  };
  const err = (code, message) => ({ data: null, error: { code, message } });
  const clone = x => JSON.parse(JSON.stringify(x));

  class Query {
    constructor(table) { this.t = table; this.f = []; this.o = []; this.op = "select"; this.one = 0; }
    select() { return this; }
    insert(v) { this.op = "insert"; this.v = v; return this; }
    upsert(v) { this.op = "upsert"; this.v = v; return this; }
    update(v) { this.op = "update"; this.v = v; return this; }
    delete() { this.op = "delete"; return this; }
    eq(c, v) { this.f.push(r => String(r[c]) === String(v)); return this; }
    neq(c, v) { this.f.push(r => String(r[c]) !== String(v)); return this; }
    gte(c, v) { this.f.push(r => r[c] >= v); return this; }
    lte(c, v) { this.f.push(r => r[c] <= v); return this; }
    is(c, v) { this.f.push(r => r[c] === v || (v === null && r[c] == null)); return this; }
    order(c, o = {}) { this.o.push([c, o.ascending === false ? -1 : 1]); return this; }
    single() { this.one = 1; return this; }
    maybeSingle() { this.one = 2; return this; }
    then(res, rej) { return new Promise(r => setTimeout(r, 60)).then(() => this.run()).then(res, rej); }
    run() {
      const rows = T[this.t]; if (!rows) return err("42P01", "no table");
      const hit = r => this.f.every(fn => fn(r));
      let out;
      if (this.op === "select") {
        out = rows.filter(hit);
        if (this.o.length) out = out.slice().sort((a, b) => { for (const [c, d] of this.o) { if (a[c] < b[c]) return -d; if (a[c] > b[c]) return d; } return 0; });
      } else if (this.op === "insert" || this.op === "upsert") {
        out = [];
        for (const v of [].concat(this.v)) {
          const k = PK[this.t], old = this.op === "upsert" && k && rows.find(r => String(r[k]) === String(v[k]));
          if (old) { Object.assign(old, clone(v)); out.push(old); continue; }
          if (this.t === "bookings" && slotTaken(v.day, v.hour)) return err("23505", "duplicate key value violates unique constraint");
          if (this.t === "customers" && v.phone && rows.some(r => r.phone === v.phone)) return err("23505", "duplicate key value violates unique constraint");
          const row = Object.assign((DEFAULTS[this.t] || (() => ({})))(), clone(v)); rows.push(row); out.push(row);
        }
      } else if (this.op === "update") {
        out = rows.filter(hit);
        for (const r of out) {
          if (this.t === "bookings" && "status" in this.v && this.v.status !== "cancelled" && r.status === "cancelled" && slotTaken(r.day, r.hour, r)) return err("23505", "duplicate key value violates unique constraint");
          if (this.t === "bookings" && ("day" in this.v || "hour" in this.v) && r.status !== "cancelled" && slotTaken(this.v.day ?? r.day, this.v.hour ?? r.hour, r)) return err("23505", "duplicate key value violates unique constraint");
          const { status, ...rest } = this.v; Object.assign(r, clone(rest));
          if (this.t === "bookings" && status !== undefined) setStatus(r, status); else if (status !== undefined) r.status = status;
        }
      } else if (this.op === "delete") {
        out = rows.filter(hit); T[this.t] = rows.filter(r => !hit(r));
        if (this.t === "customers") out.forEach(c => { T.vehicles = T.vehicles.filter(v => v.customer_id !== c.id); T.bookings.forEach(b => { if (b.customer_id === c.id) b.customer_id = null; }); });
      }
      out = clone(out);
      if (this.one) return out.length === 1 || (this.one === 2 && !out.length) ? { data: out[0] || null, error: null } : err("PGRST116", "not one row");
      return { data: out, error: null };
    }
  }

  function extendSeries(s) {
    let made = 0, d = s.booked_through ? day(0) : s.start_day;
    if (s.booked_through) { const x = new Date(s.booked_through + "T12:00"); x.setDate(x.getDate() + 7 * s.every_weeks); d = dk(x); }
    const last = s.end_day && s.end_day < day(183) ? s.end_day : day(183);
    while (d <= last) {
      if (T.blocks.some(b => b.day === d && (b.hour == null || b.hour === s.hour)) || slotTaken(d, s.hour)) s.skipped.push(d);
      else { T.bookings.push(Object.assign({}, clone(s.template), { ref: ref(), created_at: now(), day: d, hour: s.hour, status: "confirmed", source: "repeat", series_id: s.id, amount: null })); made++; }
      s.booked_through = d; const x = new Date(d + "T12:00"); x.setDate(x.getDate() + 7 * s.every_weeks); d = dk(x);
    }
    return made;
  }
  async function rpc(name, a) {
    await new Promise(r => setTimeout(r, 80));
    if (name === "book_job") {
      const j = a.j;
      if (slotTaken(j.day, j.hour)) return err("23505", "duplicate key value violates unique constraint");
      let c = j.customer_id && T.customers.find(x => x.id === j.customer_id) || (j.phone && T.customers.find(x => x.phone === j.phone));
      if (!c) { c = Object.assign(DEFAULTS.customers(), { name: j.name, phone: j.phone, email: j.email, address: j.address, town: j.town, notes: null }); T.customers.push(c); }
      let v = null, vo = j.vehicle;
      if (vo && typeof vo === "object") {
        v = vo.id ? T.vehicles.find(x => x.id === vo.id) : null;
        if (!v && vo.make) { v = Object.assign(DEFAULTS.vehicles(), { customer_id: c.id, year: vo.year, make: vo.make, model: vo.model, trim: vo.trim || null, size: vo.size || null, specs: vo.specs || {}, vin: vo.vin || null }); T.vehicles.push(v); }
      }
      const label = v ? [v.year, v.make, v.model].filter(Boolean).join(" ") : (typeof vo === "string" ? vo : null);
      const tpl = { service: j.service, size: j.size, quoted: j.quoted, pkg: j.pkg, scope: j.scope, name: j.name, phone: j.phone, email: j.email, address: j.address, town: j.town,
        vehicle: label, notes: j.notes, customer_id: c.id, vehicle_id: v ? v.id : null, lat: c.lat, lng: c.lng, terms_version: null, terms_accepted_at: null };
      let s = null;
      if (j.repeat_weeks) { s = { id: uuid(), created_at: now(), active: true, every_weeks: +j.repeat_weeks, hour: +j.hour, start_day: j.day, end_day: j.repeat_until || null, booked_through: j.day, skipped: [], template: tpl }; T.booking_series.push(s); }
      const b = Object.assign({}, clone(tpl), { ref: ref(), created_at: now(), day: j.day, hour: +j.hour, status: j.status || "new", source: j.source || "staff", series_id: s ? s.id : null, amount: null });
      T.bookings.push(b);
      const made = s ? extendSeries(s) : 0;
      return { data: { ref: b.ref, customer_id: c.id, vehicle_id: b.vehicle_id, series_id: s ? s.id : null, repeats_booked: made, repeats_skipped: s ? s.skipped : [] }, error: null };
    }
    if (name === "end_series") {
      const s = T.booking_series.find(x => x.id === a.sid); if (s) { s.active = false; s.end_day = a.from_day; }
      let n = 0; T.bookings.forEach(b => { if (b.series_id === a.sid && b.day > a.from_day && ["new", "confirmed"].includes(b.status)) { b.status = "cancelled"; n++; } });
      return { data: n, error: null };
    }
    if (name === "extend_series") return { data: T.booking_series.filter(s => s.active).reduce((t, s) => t + extendSeries(s), 0), error: null };
    return err("PGRST202", "no function " + name);
  }

  const session = { access_token: "demo", user: { id: "demo", email: "demo@crispcoat" } };
  const client = {
    from: t => new Query(t), rpc,
    auth: { getSession: async () => ({ data: { session } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => { location.href = location.pathname + "?demo"; }, signInWithPassword: async () => ({ error: null }), updateUser: async () => ({ error: null }), resetPasswordForEmail: async () => ({}) },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
  };

  // Maps in demo: real road routes from the public OSRM server straight from the browser; addresses are sample ones near town centers.
  async function geo(body) {
    if (body.op === "geocode") { const t = Object.keys(towns).find(k => body.q.includes(k)) || "Beaumont"; return { lat: towns[t][0] + (Math.random() - .5) * .02, lng: towns[t][1] + (Math.random() - .5) * .02, label: body.q }; }
    const pts = body.points, coords = pts.map(([la, ln]) => `${ln},${la}`).join(";"), M = 1609.344, common = "overview=full&geometries=geojson&steps=false";
    try {
      let order = pts.map((_, i) => i);
      if (body.optimize && pts.length > 2) {
        const t = await (await fetch(`https://router.project-osrm.org/table/v1/driving/${coords}?annotations=distance`)).json();
        order = solveOrder(t.distances.map(r => r.map(x => (x == null ? 1e12 : x))), body.roundtrip !== false);
      }
      const c = coords.split(";"), seqs = order.map(i => c[i]).concat(body.roundtrip !== false ? [c[0]] : []).join(";");
      const r = (await (await fetch(`https://router.project-osrm.org/route/v1/driving/${seqs}?${common}`)).json()).routes[0];
      const legs = r.legs, line = r.geometry.coordinates, dist = r.distance, dur = r.duration;
      return { order, legs: legs.map(l => +(l.distance / M).toFixed(2)), miles: +(dist / M).toFixed(1), minutes: Math.round(dur / 60), line: line.map(([ln, la]) => [la, ln]) };
    } catch (e) {
      // offline fallback: straight lines, road miles estimated at 1.3x
      const mi = (a, b) => { const R = 3958.8, r = x => x * Math.PI / 180, dLa = r(b[0] - a[0]), dLn = r(b[1] - a[1]); return 1.3 * 2 * R * Math.asin(Math.sqrt(Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLn / 2) ** 2)); };
      const order = body.optimize && pts.length > 2 ? solveOrder(pts.map(a => pts.map(b => mi(a, b))), body.roundtrip !== false) : pts.map((_, i) => i);
      const ordered = order.map(i => pts[i]), seqp = body.roundtrip !== false ? [...ordered, pts[0]] : ordered;
      const legs = seqp.slice(1).map((p, i) => +mi(seqp[i], p).toFixed(2)), total = legs.reduce((s, x) => s + x, 0);
      return { order, legs, miles: +total.toFixed(1), minutes: Math.round(total * 2), line: seqp };
    }
  }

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

  // Texts: pretend they all went out, and record them on the booking like the real text function does
  async function notify(ref, kinds, also = []) {
    const b = T.bookings.find(x => x.ref === ref);
    if (!b) return { ok: false, error: "not_found", results: {} };
    if (!b.phone) return { ok: false, error: "no_phone", results: {} };
    [ref, ...also].map(r => T.bookings.find(x => x.ref === r)).filter(Boolean).forEach(x => { x.texts = (x.texts || []).concat(kinds.map(k => ({ kind: k, at: now(), ok: true }))); });
    return { ok: true, results: Object.fromEntries(kinds.map(k => [k, "sent"])) };
  }
  window.CC_DEMO = { client, geo, notify };
  document.addEventListener("DOMContentLoaded", () => {
    document.body.insertAdjacentHTML("afterbegin", `<div style="background:#c8f031;color:#0b1002;font-weight:700;text-align:center;padding:8px 12px;font-size:14px">Demo with made-up sample data. Nothing you do here is saved, and real customers never see it. Reload to start over.</div>`);
  });
})();
