/* Maps tab: the day's jobs on a map, the driving route (in appointment order or the cheapest order on gas, fewest road miles),
   miles + fuel for the day, a mileage log, and home base / fuel settings.
   Map: Leaflet + OpenStreetMap. Addresses and routes go through /api/geo (free Census geocoder + OSRM). */
const MAP = { day: todayKey(), mode: "gas", roundtrip: true, map: null, layer: null, cache: {}, busy: false, msg: "" };

RENDER.maps = function () {
  if (needUpdate("#routePanel")) { $("#mileage").innerHTML = ""; $("#mapSettings").innerHTML = ""; return; }
  renderMapDay(); renderMileage(); renderMapSettings(); planRoute();
};
RENDER.maps.lazy = true;

const jobsOn = day => DB.bookings.filter(b => b.day === day && b.status !== "cancelled").sort((a, b) => a.hour - b.hour);
const base = () => DB.settings.base || null;
const fullAddr = b => [b.address, b.town, "CA"].filter(Boolean).join(", ");

function renderMapDay() {
  const n = jobsOn(MAP.day).length;
  $("#mapDay").innerHTML = `<button class="calnav" data-md="-1" aria-label="Previous day">‹</button>
    <input class="inp" type="date" id="mdPick" value="${MAP.day}" style="width:auto">
    <button class="calnav" data-md="1" aria-label="Next day">›</button>
    ${MAP.day !== todayKey() ? `<button class="btn btn-sm" data-md="today">Today</button>` : ""}
    <div class="seg" id="mdMode"><button data-r="gas" aria-pressed="${MAP.mode === "gas"}">Cheapest on gas</button><button data-r="time" aria-pressed="${MAP.mode === "time"}">By appointment time</button></div>
    <span class="who">${n} job${n === 1 ? "" : "s"}</span>`;
}
$("#mapDay").addEventListener("click", e => {
  const b = e.target.closest("[data-md]"), m = e.target.closest("#mdMode [data-r]");
  if (b) { MAP.day = b.dataset.md === "today" ? todayKey() : addDays(MAP.day, +b.dataset.md); RENDER.maps(); }
  if (m) { MAP.mode = m.dataset.r; RENDER.maps(); }
});
$("#mapDay").addEventListener("change", e => { if (e.target.id === "mdPick" && e.target.value) { MAP.day = e.target.value; RENDER.maps(); } });

function ensureMap() {
  if (MAP.map || !window.L) return MAP.map;
  MAP.map = L.map("map", { zoomControl: true, attributionControl: true }).setView([33.93, -116.98], 11);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · routes <a href="https://project-osrm.org/">OSRM</a>' }).addTo(MAP.map);
  MAP.layer = L.layerGroup().addTo(MAP.map);
  return MAP.map;
}
const pin = (txt, home) => L.divIcon({ className: "", html: `<div class="pin${home ? " home" : ""}">${txt}</div>`, iconSize: [28, 28], iconAnchor: [14, 14] });

// Find coordinates for jobs that don't have them yet, and save them so it only happens once per address
async function locate(jobs) {
  for (const b of jobs) {
    if (b.lat != null) continue;
    const c = b.customer_id && DB.customers.find(x => x.id === b.customer_id);
    let g = c && c.lat != null && c.address === b.address ? { lat: c.lat, lng: c.lng } : null;
    if (!g) { try { g = await geoApi({ op: "geocode", q: fullAddr(b) }); } catch (e) { g = null; } }
    if (!g) { b._nogeo = true; continue; }
    b.lat = g.lat; b.lng = g.lng;
    sb.from("bookings").update({ lat: g.lat, lng: g.lng }).eq("ref", b.ref).then(() => {});
    if (c && c.lat == null && c.address === b.address) { c.lat = g.lat; c.lng = g.lng; sb.from("customers").update({ lat: g.lat, lng: g.lng }).eq("id", c.id).then(() => {}); }
  }
}

async function planRoute() {
  const map = ensureMap(), day = MAP.day, jobs = jobsOn(day), home = base();
  const panel = $("#routePanel");
  if (!map) { panel.innerHTML = `<div class="empty">The map couldn't load. Check your connection and reload.</div>`; return; }
  setTimeout(() => map.invalidateSize(), 50);
  MAP.layer.clearLayers();
  if (home && home.lat != null) MAP.layer.addLayer(L.marker([home.lat, home.lng], { icon: pin("H", true) }).bindPopup("Home base"));
  if (!jobs.length) {
    if (home && home.lat != null) map.setView([home.lat, home.lng], 11);
    panel.innerHTML = `<h3>Route</h3><div class="empty">No jobs on ${esc(dayLabel(day))}.</div>`; $("#mapStats").innerHTML = ""; $("#mapNote").textContent = ""; return;
  }
  if (!home || home.lat == null) { panel.innerHTML = `<h3>Route</h3><div class="empty">Set your home base below so routes start and end there.</div>`; }
  else panel.innerHTML = `<h3>Route</h3><p class="muted">Finding addresses and the best route…</p>`;
  await locate(jobs);
  if (day !== MAP.day) return; // they moved on
  const found = jobs.filter(b => b.lat != null), missing = jobs.filter(b => b.lat == null);
  found.forEach(b => MAP.layer.addLayer(L.circleMarker([b.lat, b.lng], { radius: 4, color: "#c8f031" })));
  if (!home || home.lat == null || !found.length) {
    if (found.length) map.fitBounds(found.map(b => [b.lat, b.lng]), { padding: [30, 30] });
    if (home && home.lat != null) panel.innerHTML = `<h3>Route</h3><div class="empty">Couldn't find ${missing.length === 1 ? "that address" : "these addresses"} on the map. Check ${missing.map(b => esc(b.name)).join(", ")}.</div>`;
    return;
  }
  const pts = [[home.lat, home.lng], ...found.map(b => [b.lat, b.lng])];
  const key = [day, MAP.mode, MAP.roundtrip, ...pts.map(p => p.join(","))].join("|");
  let r = MAP.cache[key], alt = null;
  try {
    if (!r) r = MAP.cache[key] = await geoApi({ op: "route", points: pts, optimize: MAP.mode === "gas", roundtrip: MAP.roundtrip });
    if (MAP.mode === "gas") { const k2 = key.replace("|gas|", "|time|"); alt = MAP.cache[k2] || (MAP.cache[k2] = await geoApi({ op: "route", points: pts, optimize: false, roundtrip: MAP.roundtrip }).catch(() => null)); }
  } catch (e) {
    panel.innerHTML = `<h3>Route</h3><div class="empty">${e.status === 401 ? "Your login expired. Log out and back in." : "The routing service didn't answer. Try again in a minute."}</div>`; return;
  }
  if (day !== MAP.day) return;
  // r.order lists point indexes in driving order, starting with 0 (home)
  const stops = r.order.filter(i => i > 0).map(i => found[i - 1]);
  const legTo = {}; r.order.forEach((i, pos) => { if (i > 0) legTo[found[i - 1].ref] = r.legs[pos - 1]; });
  const back = MAP.roundtrip ? r.legs[r.legs.length - 1] : 0;
  MAP.layer.addLayer(L.polyline(r.line, { color: "#c8f031", weight: 4, opacity: .9 }));
  stops.forEach((b, n) => MAP.layer.addLayer(L.marker([b.lat, b.lng], { icon: pin(n + 1) }).bindPopup(`<b>${esc(hourLabel(b.hour))} · ${esc(b.name)}</b><br>${esc(b.address)}<br>${esc(b.service)}`)));
  map.fitBounds(r.line, { padding: [30, 30] });

  const f = fuel(), cost = r.miles / f.mpg * f.price;
  const logged = DB.miles.find(l => l.day === day && l.source === "route");
  $("#mapStats").innerHTML = [
    ["Stops", stops.length], ["Miles", num(r.miles), true], ["Drive time", r.minutes >= 60 ? Math.floor(r.minutes / 60) + "h " + (r.minutes % 60) + "m" : r.minutes + "m"], ["Fuel", money2(cost)],
  ].map(([k, v, hi]) => `<div class="stat ${hi ? "hi" : ""}"><small>${k}</small><b>${v}</b></div>`).join("");
  const saved = alt && alt.miles - r.miles;
  const gm = "https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=" + encodeURIComponent(home.address) +
    "&destination=" + encodeURIComponent(MAP.roundtrip ? home.address : fullAddr(stops[stops.length - 1])) +
    "&waypoints=" + encodeURIComponent((MAP.roundtrip ? stops : stops.slice(0, -1)).map(fullAddr).join("|"));
  const outOfOrder = MAP.mode === "gas" && stops.some((b, i) => i && b.hour < stops[i - 1].hour);
  panel.innerHTML = `<h3>Route</h3>
    <ol class="stops">
      <li><span class="n home">H</span><span>Leave home base<small>${esc(home.address)}</small></span><span></span></li>
      ${stops.map((b, n) => `<li><span class="n">${n + 1}</span><span>${esc(hourLabel(b.hour))} · ${b.customer_id ? `<a href="#" data-open-cust="${esc(b.customer_id)}">${esc(b.name)}</a>` : esc(b.name)}<small>${esc(b.address)}${b.town ? ", " + esc(b.town) : ""}</small><small>${esc(b.service)}${b.vehicle ? " · " + esc(b.vehicle) : ""}</small></span><span class="mi">${num(legTo[b.ref])} mi</span></li>`).join("")}
      ${MAP.roundtrip ? `<li><span class="n home">H</span><span>Back home</span><span class="mi">${num(back)} mi</span></li>` : ""}
    </ol>
    ${missing.length ? `<p class="note warn">Not on the map (address not found): ${missing.map(b => esc(b.name)).join(", ")}. Fix the address on the customer to include it.</p>` : ""}
    ${MAP.mode === "gas" ? `<p class="note">Stops are ordered for the fewest miles, which is the lowest gas cost.</p>` : ""}
    ${saved > 0.2 ? `<p class="note lime">Saves ${num(saved)} mi and ${money2(saved / f.mpg * f.price)} in gas compared to going in appointment order.</p>` : MAP.mode === "gas" && alt ? `<p class="note">Appointment order is already the cheapest on gas.</p>` : ""}
    ${outOfOrder ? `<p class="note">Heads up: this order doesn't follow the appointment times. Text customers if a start time needs to move, or switch to By appointment time.</p>` : ""}
    <div class="checks" style="margin-top:10px"><label><input type="checkbox" id="rtHome" ${MAP.roundtrip ? "checked" : ""}> End the day back home</label></div>
    <div class="row" style="margin-top:14px">
      <a class="btn btn-sm" href="${esc(gm)}" target="_blank" rel="noopener">Open in Google Maps</a>
      <button class="btn btn-sm btn-lime" data-log-route>${logged ? "Update today's log" : "Log " + num(r.miles) + " mi"}</button>
    </div>
    ${logged ? `<p class="note">Logged ${num(logged.miles)} mi for this day${logged.miles != r.miles ? ". Updating replaces it with this route" : ""}.</p>` : ""}`;
  $("#mapNote").textContent = "Times assume normal traffic. Fuel uses your MPG and gas price below.";
  panel.querySelector("#rtHome").onchange = e => { MAP.roundtrip = e.target.checked; planRoute(); };
  panel.querySelector("[data-log-route]").onclick = async e => {
    e.target.disabled = true;
    const legs = Object.fromEntries(stops.map(b => [b.ref, legTo[b.ref]]));
    const row = { day, miles: r.miles, mpg: f.mpg, fuel_price: f.price, fuel_cost: +cost.toFixed(2), legs, source: "route", notes: `${stops.length} stops` };
    const { error } = logged ? await sb.from("mileage_log").update(row).eq("id", logged.id) : await sb.from("mileage_log").insert(row);
    if (error) { e.target.disabled = false; e.target.textContent = "Couldn't save"; return; }
    await loadAll();
  };
}

/* ---------- mileage log ---------- */
function renderMileage() {
  const ym = todayKey().slice(0, 7), month = DB.miles.filter(l => l.day.startsWith(ym));
  const mi = month.reduce((s, l) => s + +l.miles, 0), cost = month.reduce((s, l) => s + mileCost(l), 0);
  $("#mileage").innerHTML = `<h3>Mileage log</h3>
    <p class="muted" style="margin:0 0 12px">This month: <b class="lime">${num(mi)} mi</b> · ${money2(cost)} in fuel</p>
    <form class="form" id="mlForm" style="grid-template-columns:1fr 1fr 1fr">
      <div class="field"><label for="ml-day">Day</label><input id="ml-day" name="day" type="date" value="${MAP.day}" required></div>
      <div class="field"><label for="ml-mi">Miles</label><input id="ml-mi" name="miles" type="number" step="0.1" min="0" inputmode="decimal" placeholder="or odometer"></div>
      <div class="field"><label for="ml-notes">Note</label><input id="ml-notes" name="notes" placeholder="Supply run"></div>
      <div class="field"><label for="ml-o1">Odometer start</label><input id="ml-o1" name="o1" type="number" min="0" inputmode="numeric"></div>
      <div class="field"><label for="ml-o2">Odometer end</label><input id="ml-o2" name="o2" type="number" min="0" inputmode="numeric"></div>
      <div class="field" style="justify-content:end"><button class="btn btn-lime">Add miles</button></div>
    </form>
    <p class="err" id="mlErr"></p>
    <table style="margin-top:6px"><thead><tr><th>Day</th><th>From</th><th class="num">Miles</th><th class="num">Fuel</th><th></th></tr></thead><tbody>
    ${DB.miles.slice(0, 25).map(l => `<tr><td>${esc(dayLabel(l.day))}</td><td>${l.source === "route" ? "Route" : "Manual"}${l.notes ? `<small>${esc(l.notes)}</small>` : ""}</td><td class="num">${num(l.miles)}</td><td class="num">${money2(mileCost(l))}</td><td class="num"><button class="linkbtn" style="margin:0" data-ml-del="${l.id}">Remove</button></td></tr>`).join("") || `<tr><td colspan="5" class="muted">No miles logged yet. Log a day's route above, or add miles here.</td></tr>`}
    </tbody></table>`;
  $("#mlForm").onsubmit = async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target)), f = fuel();
    let miles = fd.miles !== "" ? +fd.miles : (fd.o1 !== "" && fd.o2 !== "" ? +fd.o2 - +fd.o1 : NaN);
    if (!(miles >= 0) || !fd.day) return ($("#mlErr").textContent = "Enter the miles, or the odometer at the start and end.");
    const { error } = await sb.from("mileage_log").insert({ day: fd.day, miles: +miles.toFixed(1), mpg: f.mpg, fuel_price: f.price, fuel_cost: +(miles / f.mpg * f.price).toFixed(2), source: "manual", notes: fd.notes.trim() || (fd.o1 ? `Odometer ${fd.o1} to ${fd.o2}` : null) });
    if (error) return ($("#mlErr").textContent = "Couldn't save: " + error.message);
    loadAll();
  };
  $("#mileage").querySelectorAll("[data-ml-del]").forEach(b => b.onclick = async () => {
    if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = "Tap again"; return; }
    await sb.from("mileage_log").delete().eq("id", b.dataset.mlDel); loadAll();
  });
}

/* ---------- home base + fuel ---------- */
function renderMapSettings() {
  const h = base() || {}, f = fuel();
  $("#mapSettings").innerHTML = `<h3>Home base &amp; fuel</h3>
    <form class="form" id="msForm">
      <div class="field full"><label for="ms-addr">Home base (where the day starts)</label><input id="ms-addr" name="address" value="${esc(h.address || "")}" placeholder="Street, city"></div>
      <div class="field"><label for="ms-mpg">Work truck MPG</label><input id="ms-mpg" name="mpg" type="number" step="0.1" min="1" value="${esc(f.mpg)}"></div>
      <div class="field"><label for="ms-gas">Gas price ($/gal)</label><input id="ms-gas" name="price" type="number" step="0.01" min="0" value="${esc(f.price)}"></div>
      <p class="err" id="msErr" style="grid-column:1/-1;margin:0"></p>
      <div style="grid-column:1/-1"><button class="btn btn-lime">Save</button></div>
    </form>
    <p class="note">Fuel cost = miles ÷ MPG × gas price. Changes apply to new logs; past logs keep the numbers they were saved with.</p>`;
  $("#msForm").onsubmit = async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target)), btn = e.submitter; btn.disabled = true; btn.textContent = "Saving…";
    let ok = true;
    if (fd.address.trim() && fd.address.trim() !== h.address) {
      try { const g = await geoApi({ op: "geocode", q: fd.address.trim() }); ok = await saveSetting("base", { address: fd.address.trim(), lat: g.lat, lng: g.lng }); }
      catch (x) { ok = false; $("#msErr").textContent = "Couldn't find that address. Add the city and try again."; }
    }
    if (+fd.mpg > 0 && +fd.price >= 0) ok = (await saveSetting("fuel", { mpg: +fd.mpg, price: +fd.price })) && ok;
    btn.disabled = false; btn.textContent = ok ? "Saved" : "Save";
    if (ok) { MAP.cache = {}; RENDER.maps(); }
  };
}
