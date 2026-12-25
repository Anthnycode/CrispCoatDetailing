/* Appointments tab + the "New appointment" form (customer, vehicle, service, time, repeat). */
let apptRange = "upcoming", apptDays = 14;

function seriesText(sid) {
  const s = DB.series.find(x => x.id === sid); if (!s) return "";
  const wd = DOW[fromKey(s.start_day).getDay()];
  return (s.every_weeks === 1 ? "Every " + wd : s.every_weeks === 2 ? "Every other " + wd : `Every ${s.every_weeks} weeks`) + (s.active ? "" : " (ended)");
}
// Which texts went out for this booking (from the texts column the text function fills in)
function textLine(b) {
  const t = Array.isArray(b.texts) ? b.texts : []; if (!t.length) return "";
  const last = {}; t.forEach(x => (last[x.kind] = x));
  return `<p class="texts">Texts: ${Object.keys(TEXT_NAMES).filter(k => last[k]).map(k => `<span class="${last[k].ok ? "ok" : "bad"}" title="${esc(new Date(last[k].at).toLocaleString() + (last[k].error ? " · " + last[k].error : ""))}">${TEXT_NAMES[k]} ${last[k].ok ? "✓" : "✕"}</span>`).join(" ")}</p>`;
}
// Everything booked for the same customer on the same day (one card per vehicle), in start-time order
const sameVisit = b => DB.bookings.filter(x => x.day === b.day && x.status !== "cancelled" && (b.customer_id ? x.customer_id === b.customer_id : x.ref === b.ref || (!x.customer_id && b.phone && x.phone === b.phone))).sort((a, c) => a.hour - c.hour);
// The appointment list, with a customer's vehicles for the day boxed together under one heading
function cardList(list) {
  const seen = new Set();
  return list.map(b => {
    if (seen.has(b.ref)) return "";
    const all = b.status === "cancelled" ? [b] : sameVisit(b);
    if (all.length < 2) return card(b);
    const here = all.filter(x => list.includes(x)); here.forEach(x => seen.add(x.ref));
    const elsewhere = all.length - here.length, quote = all.some(x => x.amount == null && x.quoted == null);
    return `<section class="visit" aria-label="${esc(b.name)}, ${all.length} vehicles">
      <div class="visit-top"><b>${esc(b.name)}</b><span class="pill cars">${all.length} vehicles</span><span class="muted">${esc(dayLabel(b.day))} · ${money(all.reduce((s, x) => s + value(x), 0))}${quote ? " + quote" : ""}${elsewhere ? ` · ${elsewhere} more under ${apptRange === "past" ? "Upcoming" : "Past"}` : ""}</span><span class="spacer"></span>
        ${b.day >= todayKey() ? `<button type="button" class="btn btn-sm" data-add-car="${esc(b.ref)}">+ Add vehicle</button>` : ""}</div>
      ${here.map(x => card(x, `Vehicle ${all.indexOf(x) + 1} of ${all.length}`)).join("")}</section>`;
  }).join("");
}
function flash(cardEl, msg, bad) {
  const p = document.createElement("p"); p.className = "note " + (bad ? "warn" : "lime"); p.textContent = msg; p.style.gridColumn = "1/-1";
  cardEl.appendChild(p); setTimeout(() => p.remove(), 9000);
}
function card(b, nth = "") {
  const tel = telOf(b.phone), v = b.vehicle_id && DB.vehicles.find(x => x.id === b.vehicle_id);
  const specs = v && window.VehiclePicker ? VehiclePicker.specLine(v.specs) : "";
  const done = b.status === "done", chem = done ? chemCost(b.ref) : 0;
  const s = b.series_id && DB.series.find(x => x.id === b.series_id);
  return `<article class="card ${b.status === "new" ? "new" : ""}" data-ref="${esc(b.ref)}">
    <div class="when"><b>${hourLabel(b.hour)}</b><small>${esc(dayLabel(b.day))}</small>${nth ? `<small class="nth">${nth}</small>` : ""}</div>
    <div>
      ${b.vehicle ? `<p class="car-line">${esc(b.vehicle)}</p>` : ""}
      <h3>${b.customer_id ? `<a href="#" data-open-cust="${esc(b.customer_id)}">${esc(b.name)}</a>` : esc(b.name)} · ${esc(b.service)} <span class="pill ${esc(b.status)}">${esc(b.status.replace("_", " "))}</span>${s ? ` <span class="pill repeat">${esc(seriesText(s.id))}</span>` : ""}</h3>
      <p><a href="tel:${esc(tel)}">${esc(fmtPhone(b.phone))}</a> · <a href="sms:${esc(tel)}">Text</a>${b.email ? " · " + esc(b.email) : ""}</p>
      <p>${esc(b.address)}${b.town ? ", " + esc(b.town) : ""}</p>
      ${specs ? `<p class="dim">${esc(specs)}</p>` : ""}
      <p>Quoted ${b.quoted == null ? "(needs a quote)" : money(b.quoted)} · Ref ${esc(b.ref)}${b.terms_accepted_at ? " · Agreed to terms" : ""}${done && chem ? ` · Chemicals ${money2(chem)}` : ""}</p>
      ${b.notes ? `<p>“${esc(b.notes)}”</p>` : ""}
      ${textLine(b)}
    </div>
    <div class="acts">
      ${b.status === "new" ? `<button class="btn btn-sm btn-lime" data-set="confirmed">Confirm</button>` : ""}
      ${["new", "confirmed"].includes(b.status) ? `<button class="btn btn-sm ${b.day <= todayKey() ? "btn-lime" : ""}" data-start>Start detail</button>` : ""}
      ${["new", "confirmed"].includes(b.status) ? `<button class="btn btn-sm" data-move>Change time</button>` : ""}
      ${["new", "confirmed", "in_progress"].includes(b.status) ? `<button class="btn btn-sm ${b.status === "in_progress" ? "btn-lime" : ""}" data-finish>Finish detail</button>` : ""}
      ${b.status === "done" ? `<button class="btn btn-sm" data-receipt>Text receipt</button>` : ""}
      ${b.status !== "cancelled" ? `<button class="btn btn-sm" data-set="cancelled">Cancel &amp; free time</button>` : `<button class="btn btn-sm" data-set="new">Restore</button>`}
      ${s && s.active ? `<button class="btn btn-sm" data-end-series="${esc(s.id)}" data-day="${esc(b.day)}">Stop repeating</button>` : ""}
      ${!nth && b.day >= todayKey() && b.status !== "cancelled" ? `<button class="btn btn-sm" data-add-car="${esc(b.ref)}">+ Add vehicle</button>` : ""}
      <label>Charged ($)<input type="number" min="0" step="1" inputmode="numeric" data-amount value="${b.amount ?? ""}" placeholder="${b.quoted ?? ""}"></label>
    </div>
  </article>`;
}
RENDER.appts = function renderAppts() {
  const t = todayKey();
  const live = DB.bookings.filter(b => b.status !== "cancelled");
  const pick = { upcoming: b => b.day >= t && b.status !== "cancelled" && b.status !== "done", today: b => b.day === t && b.status !== "cancelled", past: b => b.day < t || b.status === "done", all: () => true }[apptRange];
  let list = DB.bookings.filter(pick);
  if (apptRange === "past") list = list.slice().reverse();
  const wkEnd = addDays(t, 7);
  $("#apptStats").innerHTML = [
    ["Today", live.filter(b => b.day === t).length],
    ["Next 7 days", live.filter(b => b.day >= t && b.day <= wkEnd).length],
    ["Waiting to confirm", live.filter(b => b.status === "new").length, true],
    ["Booked value ahead", money(live.filter(b => b.day >= t && b.status !== "done").reduce((s, b) => s + value(b), 0))],
  ].map(([k, v, hi]) => `<div class="stat ${hi ? "hi" : ""}"><small>${k}</small><b>${v}</b></div>`).join("");
  // Repeat visits fill the calendar months ahead: Upcoming shows the next two weeks, with a button for more
  let more = 0;
  if (apptRange === "upcoming") { const end = addDays(t, apptDays); more = list.filter(b => b.day > end).length; list = list.filter(b => b.day <= end); }
  $("#apptList").innerHTML = (list.length ? cardList(list.slice(0, 400)) : `<div class="empty">Nothing ${apptRange === "upcoming" ? "in the next " + apptDays + " days" : "here yet"}.</div>`) +
    (more ? `<button class="btn" data-more-appts>Show the next 30 days (${more} more booked later)</button>` : "");
};
segPick("#apptRange", r => { apptRange = r; RENDER.appts(); });

document.querySelector("main").addEventListener("click", async e => {
  if (e.target.closest("[data-more-appts]")) { apptDays += 30; return RENDER.appts(); }
  const ac = e.target.closest("[data-add-car]");
  if (ac) {
    const b = DB.bookings.find(x => x.ref === ac.dataset.addCar);
    return newAppointment({ customer_id: b.customer_id, name: b.name, phone: b.phone || "", email: b.email || "", address: b.address || "", town: b.town || "", day: b.day, adding: true });
  }
  const oc = e.target.closest("[data-open-cust]");
  if (oc) { e.preventDefault(); return openCustomer(oc.dataset.openCust); }
  const es = e.target.closest("[data-end-series]");
  if (es) {
    if (!es.dataset.armed) { es.dataset.armed = "1"; const n = DB.bookings.filter(b => b.series_id === es.dataset.endSeries && b.day > es.dataset.day && ["new", "confirmed"].includes(b.status)).length; es.textContent = `Tap again: cancel ${n} later visit${n === 1 ? "" : "s"}`; es.classList.add("btn-lime"); return; }
    es.disabled = true;
    await sb.rpc("end_series", { sid: es.dataset.endSeries, from_day: es.dataset.day });
    return loadAll();
  }
  const st = e.target.closest("[data-start]");
  if (st) {
    const cardEl = st.closest("[data-ref]"), b = DB.bookings.find(x => x.ref === cardEl.dataset.ref);
    if (!st.dataset.armed) { st.dataset.armed = "1"; st.textContent = `Tap again to start and text ${b.name.split(" ")[0]}`; setTimeout(() => { if (st.isConnected) { delete st.dataset.armed; st.textContent = "Start detail"; } }, 5000); return; }
    st.disabled = true; st.textContent = "Starting…";
    const { error } = await sb.from("bookings").update({ status: "in_progress" }).eq("ref", b.ref);
    if (error) { st.disabled = false; st.textContent = /check|status/i.test(error.message) ? "Needs the texts database update" : "Couldn't save"; return; }
    const res = b.phone ? await notify(b.ref, ["started"]) : { ok: false, error: "no_phone" };
    await loadAll();
    const again = document.querySelector(`[data-ref="${CSS.escape(b.ref)}"]`); if (again) flash(again, notifyMsg(res, b.name.split(" ")[0]), !res.ok);
    return;
  }
  const mv = e.target.closest("[data-move]");
  if (mv) return changeTime(DB.bookings.find(x => x.ref === mv.closest("[data-ref]").dataset.ref));
  const fin = e.target.closest("[data-finish]");
  if (fin) return finishDetail(DB.bookings.find(x => x.ref === fin.closest("[data-ref]").dataset.ref));
  const rc = e.target.closest("[data-receipt]");
  if (rc) {
    const cardEl = rc.closest("[data-ref]"), b = DB.bookings.find(x => x.ref === cardEl.dataset.ref);
    if (!rc.dataset.armed) { rc.dataset.armed = "1"; rc.textContent = "Tap again to send"; setTimeout(() => { if (rc.isConnected) { delete rc.dataset.armed; rc.textContent = "Text receipt"; } }, 5000); return; }
    rc.disabled = true; rc.textContent = "Sending…";
    const res = await notify(b.ref, ["receipt"]); await loadAll();
    const again = document.querySelector(`[data-ref="${CSS.escape(b.ref)}"]`); if (again) flash(again, notifyMsg(res, b.name.split(" ")[0]), !res.ok);
    return;
  }
  const btn = e.target.closest("[data-set]"); if (!btn) return;
  const ref = btn.closest("[data-ref]").dataset.ref; btn.disabled = true;
  const { error } = await sb.from("bookings").update({ status: btn.dataset.set }).eq("ref", ref);
  if (error) { btn.disabled = false; btn.textContent = error.code === "23505" ? "That time is taken now" : "Couldn't save"; return; }
  await loadAll();
});
document.querySelector("main").addEventListener("change", async e => {
  const inp = e.target.closest("[data-amount]"); if (!inp) return;
  const ref = inp.closest("[data-ref]").dataset.ref;
  const amount = inp.value === "" ? null : Math.max(0, Math.round(+inp.value));
  const { error } = await sb.from("bookings").update({ amount }).eq("ref", ref);
  if (error) inp.setCustomValidity("Couldn't save"), inp.reportValidity(); else { const b = DB.bookings.find(x => x.ref === ref); if (b) b.amount = amount; if (RENDER.analytics) RENDER.analytics(); }
});

/* ---------- New appointment ---------- */
document.addEventListener("click", e => { if (e.target.closest("[data-new-appt]")) newAppointment(); });

// One customer, one day, one or more vehicles. Each vehicle is saved as its own appointment (its own package,
// price and start time), so finishing, receipts, chemicals and analytics work per vehicle.
const MAX_CARS = 6, FORM_HOURS = Array.from({ length: 30 }, (_, i) => 5 + i / 2); // 5:00 AM to 7:30 PM
function newAppointment(pre = {}) {
  const f = { textBooked: true, customer_id: null, name: "", phone: "", email: "", address: "", town: "Beaumont", day: addDays(todayKey(), 1), repeat: 0, until: "", notes: "", cars: [], ...pre };
  const first = CATALOG.packages.find(p => p.pick && !p.off) || CATALOG.packages.find(p => !p.off) || CATALOG.packages[0];
  const gap = Math.max(0.5, +((DB.settings.booking || {}).gap) || 2);
  const cv = () => DB.vehicles.filter(v => v.customer_id === f.customer_id);
  const vSize = c => { const v = c.vehicle_id ? DB.vehicles.find(x => x.id === c.vehicle_id) : c.vinfo; return v && v.size; };
  const autoPrice = c => c.pkg === "other" ? null : Catalog.price(CATALOG, c.pkg, c.size, c.addons);
  const refreshPrice = c => { if (!c.priceTouched) { const a = autoPrice(c); c.price = a == null ? "" : a; } };
  // Start times nobody picked by hand follow the vehicle before them
  const flowHours = () => f.cars.forEach((c, i) => { if (i && !c.hourTouched) c.hour = Math.min(19.5, +f.cars[i - 1].hour + gap); });
  // What this customer already has on the picked day
  const booked = () => f.customer_id && f.day ? sameVisit({ customer_id: f.customer_id, day: f.day }) : f.adding ? sameVisit({ phone: f.phone, day: f.day }) : [];
  // First start time after the customer's last vehicle that day that nobody else has
  function nextHour() {
    const taken = DB.bookings.filter(b => b.day === f.day && b.status !== "cancelled").map(b => b.hour), last = booked().pop();
    let h = last ? Math.min(19.5, last.hour + gap) : 8;
    while (last && taken.includes(h) && h < 19.5) h += 0.5;
    return h;
  }
  // A saved vehicle that isn't on this appointment yet (newest first), or a blank one
  function pickVehicle(c) {
    const used = [...f.cars.filter(x => x !== c), ...booked()].map(x => x.vehicle_id), free = cv().filter(v => !used.includes(v.id));
    Object.assign(c, { vehicle_id: free.length ? free[free.length - 1].id : null, vinfo: null, newVehicle: !free.length });
    if (vSize(c)) c.size = vSize(c);
  }
  function addCar() {
    const c = { vehicle_id: null, vinfo: null, newVehicle: false, pkg: first.id, addons: [], other: OTHER_SERVICES[0], size: "sedan", price: "", priceTouched: false, hour: f.cars.length ? 8 : nextHour(), hourTouched: false };
    f.cars.push(c); pickVehicle(c); flowHours();
  }
  function setCustomer(c) { Object.assign(f, { customer_id: c.id, name: c.name, phone: c.phone || "", email: c.email || "", address: c.address || "", town: c.town || "" }); }
  if (f.customer_id) { const c = DB.customers.find(x => x.id === f.customer_id); if (c) setCustomer(c); }
  addCar();

  function custBlock() {
    if (f.customer_id) return `<div class="vcard" style="grid-column:1/-1"><b>${esc(f.name)}</b><small>${esc(fmtPhone(f.phone))}${f.email ? " · " + esc(f.email) : ""}</small><small>${esc(f.address)}${f.town ? ", " + esc(f.town) : ""}</small>
      <div class="row" style="margin-top:6px"><button type="button" class="linkbtn" style="margin:0" data-f-unpick>Pick someone else</button></div></div>`;
    return `<div class="field full"><label for="na-q">Find a customer</label><input id="na-q" type="search" placeholder="Name or phone" autocomplete="off" data-f-search><div class="results" id="na-results" hidden></div></div>
      <div class="field"><label for="na-name">Name</label><input id="na-name" data-f="name" value="${esc(f.name)}" required></div>
      <div class="field"><label for="na-phone">Mobile</label><input id="na-phone" data-f="phone" type="tel" value="${esc(f.phone)}"></div>
      <div class="field full"><label for="na-address">Street address</label><input id="na-address" data-f="address" value="${esc(f.address)}"></div>
      <div class="field"><label for="na-town">City</label><input id="na-town" data-f="town" value="${esc(f.town)}"></div>
      <div class="field"><label for="na-email">Email</label><input id="na-email" data-f="email" type="email" value="${esc(f.email)}"></div>`;
  }
  function carBlock(c, i) {
    const list = cv(), many = f.cars.length > 1, id = k => `na-${k}-${i}`;
    const veh = list.length && !c.newVehicle
      ? `<div class="field full"><label for="${id("veh")}">Vehicle</label><select id="${id("veh")}" data-c-veh="${i}">${c.vehicle_id ? "" : `<option value="" selected>Pick a vehicle</option>`}${list.map(v => `<option value="${esc(v.id)}" ${v.id === c.vehicle_id ? "selected" : ""}>${esc(vehicleLabel(v) || "Vehicle")}</option>`).join("")}<option value="__new">+ Add a new vehicle</option></select></div>`
      : `<div id="${id("vp")}" class="vp"></div>${list.length ? `<button type="button" class="linkbtn" style="margin:0;grid-column:1/-1;justify-self:start" data-c-oldveh="${i}">Use a saved vehicle</button>` : ""}`;
    const pkgs = CATALOG.categories.map(k => { const ps = CATALOG.packages.filter(p => p.cat === k.id); return ps.length ? `<optgroup label="${esc(k.name)}">${ps.map(p => `<option value="${esc(p.id)}" ${p.id === c.pkg ? "selected" : ""}>${esc(p.name)}${p.off ? " (hidden)" : ""}</option>`).join("")}</optgroup>` : ""; }).join("");
    const p = pkgById(c.pkg), adds = p ? Catalog.addonsFor(CATALOG, p.cat) : [];
    return `<fieldset class="car ${many ? "many" : ""}"><legend>${many ? "Vehicle " + (i + 1) : "Vehicle"}</legend>
      ${many ? `<button type="button" class="linkbtn car-x" data-c-del="${i}">Remove</button>` : ""}${veh}
      <div class="field"><label for="${id("pkg")}">Package</label><select id="${id("pkg")}" data-c="${i}|pkg">${pkgs}<optgroup label="Not on the menu"><option value="other" ${c.pkg === "other" ? "selected" : ""}>Other</option></optgroup></select></div>
      <div class="field"><label for="${id("size")}">Size</label><select id="${id("size")}" data-c="${i}|size">${SIZES.map(s => `<option value="${s.id}" ${s.id === c.size ? "selected" : ""}>${s.name}</option>`).join("")}</select></div>
      ${c.pkg === "other" ? `<div class="field full"><label for="${id("other")}">Service</label><select id="${id("other")}" data-c="${i}|other">${OTHER_SERVICES.map(o => `<option ${o === c.other ? "selected" : ""}>${o}</option>`).join("")}</select></div>` : ""}
      ${adds.length ? `<div class="field full"><span class="flabel">Add-ons</span><div class="checks">${adds.map(a => `<label><input type="checkbox" data-c-add="${i}|${esc(a.id)}" ${c.addons.includes(a.id) ? "checked" : ""}> ${esc(a.name)} <span class="dim">$${a.price}${a.from ? "+" : ""}</span></label>`).join("")}</div></div>` : ""}
      <div class="field"><label for="${id("hour")}">Start</label><select id="${id("hour")}" data-c="${i}|hour">${FORM_HOURS.map(h => `<option value="${h}" ${h === +c.hour ? "selected" : ""}>${hourLabel(h)}</option>`).join("")}</select></div>
      <div class="field"><label for="${id("price")}">Price ($)</label><input id="${id("price")}" data-c="${i}|price" type="number" min="0" step="1" inputmode="numeric" value="${esc(c.price)}" placeholder="Quote"></div>
    </fieldset>`;
  }
  const sumText = () => { const ps = f.cars.map(c => c.price); return `${f.cars.length} vehicles · ${ps.some(p => p === "") ? "needs a quote" : money(ps.reduce((s, p) => s + +p, 0)) + " total"}`; };
  function html() {
    f.cars.forEach(refreshPrice);
    return `<form class="form" id="naForm" novalidate>
      <h4>Customer</h4>${custBlock()}
      <h4>When</h4>
      <div class="field"><label for="na-day">Day</label><input id="na-day" data-f="day" type="date" value="${esc(f.day)}"></div>
      <div class="field"><label for="na-rep">Repeat</label><select id="na-rep" data-f="repeat">${[[0, "Doesn't repeat"], [1, "Every week"], [2, "Every 2 weeks"], [3, "Every 3 weeks"], [4, "Every 4 weeks"]].map(([w, t]) => `<option value="${w}" ${w === +f.repeat ? "selected" : ""}>${t}</option>`).join("")}</select></div>
      ${+f.repeat ? `<div class="field"><label for="na-until">Until (optional)</label><input id="na-until" data-f="until" type="date" value="${esc(f.until)}"></div>
        <p class="note" style="grid-column:1/-1;margin:0">${esc(repeatSummary())}. Visits are put on the calendar about 6 months ahead and kept topped up. Taken or blocked dates are skipped. The customer is told repeat prices may vary and can go down for regulars or more cars, so adjust Charged on each visit as needed.</p>` : ""}
      ${booked().length ? `<p class="note lime" style="grid-column:1/-1;margin:0">Already booked that day: ${booked().map(b => `${esc(b.vehicle || b.service)} at ${hourLabel(b.hour)}`).join(", ")}. This adds to it.</p>` : ""}
      ${f.cars.map(carBlock).join("")}
      <div class="row" style="grid-column:1/-1">${f.cars.length < MAX_CARS ? `<button type="button" class="btn" data-c-new>+ Add another vehicle</button>` : ""}${f.cars.length > 1 ? `<b id="naSum">${sumText()}</b>` : ""}</div>
      <div class="field full"><label for="na-notes">Notes</label><textarea id="na-notes" data-f="notes">${esc(f.notes)}</textarea></div>
      <div class="field full"><div class="checks"><label><input type="checkbox" id="na-text" ${f.textBooked ? "checked" : ""}> Text the customer a booking confirmation</label></div></div>
      <p class="err" id="naErr" style="grid-column:1/-1"></p>
      <div class="drawer-foot" style="grid-column:1/-1"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn btn-lime">${f.cars.length > 1 ? `Save ${f.cars.length} appointments` : "Save appointment"}</button></div>
    </form>`;
  }
  // Re-renders keep the drawer where it was scrolled to
  function render() {
    const box = $("#naBox"), at = drawer.box.scrollTop;
    if (box) box.innerHTML = html(); else openDrawer(f.adding ? "Add a vehicle" : "New appointment", `<div id="naBox">${html()}</div>`);
    f.cars.forEach((c, i) => {
      const el = $("#na-vp-" + i); if (!el) return;
      VehiclePicker.mount(el, { value: c.vinfo, vin: true, prefix: "na" + i, onChange: v => {
        c.vinfo = v.make || v.label ? v : null;
        if (v.size && v.size !== c.size) { c.size = v.size; const s = $("#na-size-" + i); if (s) s.value = v.size; showPrice(c, i); }
      } });
    });
    wire(); if (box) drawer.box.scrollTop = at;
  }
  function repeatSummary() { const wd = fromKey(f.day).toLocaleDateString("en-US", { weekday: "long" }); return +f.repeat === 1 ? "Every " + wd : +f.repeat === 2 ? "Every other " + wd : `Every ${f.repeat} weeks on ${wd}`; }
  function showPrice(c, i) { refreshPrice(c); const p = $("#na-price-" + i); if (p && !c.priceTouched) p.value = c.price; if ($("#naSum")) $("#naSum").textContent = sumText(); }
  function wire() {
    const form = $("#naForm");
    form.addEventListener("input", e => {
      const d = e.target.dataset;
      if (d.f) f[d.f] = e.target.value;
      if (d.c) { const [i, k] = d.c.split("|"), c = f.cars[i]; c[k] = e.target.value; if (k === "price") c.priceTouched = e.target.value !== ""; if (k === "price" || k === "size") showPrice(c, i); }
      if (d.fSearch !== undefined) search(e.target.value);
    });
    form.addEventListener("change", e => {
      const d = e.target.dataset;
      if (e.target.id === "na-text") f.textBooked = e.target.checked;
      if (d.f === "repeat" || (d.f === "day" && f.day)) return render();
      if (d.c) {
        const [i, k] = d.c.split("|"), c = f.cars[i];
        if (k === "pkg") { c.priceTouched = false; return render(); }
        if (k === "hour") { c.hour = +c.hour; c.hourTouched = true; flowHours(); if (f.cars.length > 1) return render(); }
      }
      if (d.cAdd) { const [i, id] = d.cAdd.split("|"), c = f.cars[i]; c.addons = Catalog.toggle(CATALOG, c.addons, id); c.priceTouched = false; showPrice(c, i); $$(`[data-c-add^="${i}|"]`).forEach(x => (x.checked = c.addons.includes(x.dataset.cAdd.split("|")[1]))); }
      if (d.cVeh !== undefined) {
        const i = d.cVeh, c = f.cars[i];
        if (e.target.value === "__new") { Object.assign(c, { newVehicle: true, vehicle_id: null, vinfo: null }); return render(); }
        c.vehicle_id = e.target.value || null; const s = vSize(c); if (s) { c.size = s; $("#na-size-" + i).value = s; showPrice(c, i); }
      }
    });
    form.addEventListener("click", e => {
      const hit = s => e.target.closest(s); let b;
      if ((b = hit("[data-pick-cust]"))) { setCustomer(DB.customers.find(x => x.id === b.dataset.pickCust)); f.cars.forEach(c => (c.vehicle_id = null)); f.cars.forEach(c => { if (!c.vinfo) pickVehicle(c); else c.newVehicle = true; }); return render(); }
      if (hit("[data-f-unpick]")) { f.customer_id = null; f.cars.forEach(c => Object.assign(c, { vehicle_id: null, newVehicle: false })); return render(); }
      if ((b = hit("[data-c-oldveh]"))) { const c = f.cars[b.dataset.cOldveh]; pickVehicle(c); if (c.newVehicle) Object.assign(c, { newVehicle: false, vehicle_id: null }); return render(); }
      if ((b = hit("[data-c-del]"))) { f.cars.splice(+b.dataset.cDel, 1); flowHours(); return render(); }
      if (hit("[data-c-new]")) { addCar(); render(); const l = $$("#naForm .car").pop(); if (l) l.scrollIntoView({ block: "start", behavior: "smooth" }); }
    });
    form.addEventListener("submit", save);
  }
  function search(q) {
    const box = $("#na-results"); q = q.trim().toLowerCase(); const d = q.replace(/\D/g, "");
    if (q.length < 2) { box.hidden = true; return; }
    const hits = DB.customers.filter(c => c.name.toLowerCase().includes(q) || (d.length >= 3 && telOf(c.phone).includes(d))).slice(0, 8);
    box.hidden = !hits.length;
    box.innerHTML = hits.map(c => `<button type="button" data-pick-cust="${esc(c.id)}"><b>${esc(c.name)}</b><small>${esc(fmtPhone(c.phone))}${c.town ? " · " + esc(c.town) : ""} · ${DB.vehicles.filter(v => v.customer_id === c.id).map(vehicleLabel).filter(Boolean).map(esc).join(", ") || "no vehicle yet"}</small></button>`).join("");
  }
  async function save(e) {
    e.preventDefault();
    const err = $("#naErr"), btn = e.submitter || $("#naForm [type=submit]"), label = btn.textContent, many = f.cars.length > 1;
    const digits = String(f.phone).replace(/\D/g, "");
    if (!f.name.trim()) return (err.textContent = "Add the customer's name.");
    if (digits && digits.length !== 10 && !(digits.length === 11 && digits[0] === "1")) return (err.textContent = "Mobile number should be 10 digits.");
    if (!f.address.trim()) return (err.textContent = "Add the address so it shows on the route.");
    if (!f.day) return (err.textContent = "Pick a day.");
    // Check every start time first, so a clash is caught before anything is saved
    for (let i = 0; i < f.cars.length; i++) {
      const h = +f.cars[i].hour;
      if (f.cars.findIndex(c => +c.hour === h) !== i) return (err.textContent = `Two vehicles start at ${hourLabel(h)}. Give each one its own start time, 30 minutes apart is fine.`);
      const other = DB.bookings.find(b => b.day === f.day && b.hour === h && b.status !== "cancelled");
      if (other) return (err.textContent = `${hourLabel(h)} is already booked for ${other.name}. Pick another time${many ? " for vehicle " + (i + 1) : ""}.`);
    }
    btn.disabled = true; btn.textContent = "Saving…"; err.textContent = "";
    const phone = digits ? "+1" + digits.slice(-10) : null, saved = [], total = f.cars.length;
    let made = 0, skipped = [];
    while (f.cars.length) {
      const c = f.cars[0], v = c.vinfo;
      const { data, error } = await sb.rpc("book_job", { j: {
        customer_id: f.customer_id, name: f.name.trim(), phone, email: f.email.trim() || null, address: f.address.trim(), town: f.town.trim(),
        day: f.day, hour: +c.hour, service: c.pkg === "other" ? c.other : Catalog.service(CATALOG, c.pkg, c.addons), size: c.size, pkg: c.pkg, scope: c.pkg === "other" ? "full" : sideOf(c.pkg),
        quoted: c.price === "" ? null : Math.round(+c.price), notes: f.notes.trim() || null, status: "confirmed", source: "staff",
        // a new vehicle, also a typed-in one, is saved to the customer for next time
        vehicle: c.vehicle_id ? { id: c.vehicle_id } : v && v.make ? { year: v.year, make: v.make, model: v.model, trim: v.trim, size: v.size, specs: v.specs || {}, vin: v.vin } : v && v.label ? { make: v.label.slice(0, 60), size: c.size, specs: {} } : null,
        ...(+f.repeat ? { repeat_weeks: +f.repeat, repeat_until: f.until || null } : {}),
      } });
      if (error) {
        const why = error.code === "23505" ? "that start time was just taken. Pick another time." : /book_job|function/i.test(error.message) ? "the December database update hasn't been run yet." : error.message;
        await loadAll();
        // Keep the vehicles that still need saving in the form. The customer exists now, so tie them to it.
        if (saved.length) { const cu = DB.customers.find(x => x.id === f.customer_id); if (cu) setCustomer(cu); f.cars[0].hourTouched = true; }
        render(); const el = $("#naErr");
        el.textContent = saved.length ? `${saved.length} of ${total} saved. This one didn't: ${why}` : "Couldn't save: " + why;
        if (saved.length) await textThem();
        return;
      }
      f.customer_id = (data && data.customer_id) || f.customer_id;
      if (data && data.ref) saved.push(data.ref);
      made += (data && data.repeats_booked) || 0; skipped = skipped.concat((data && data.repeats_skipped) || []);
      f.cars.shift();
    }
    const texted = await textThem();
    closeDrawer(); await loadAll();
    if (texted) { const c = document.querySelector(`[data-ref="${CSS.escape(saved[0])}"]`); if (c) flash(c, notifyMsg(texted, f.name.trim().split(" ")[0]), !texted.ok); }
    if (+f.repeat || total > 1) {
      const sk = skipped.length, days = [...new Set(skipped)];
      $("#apptList").insertAdjacentHTML("beforebegin", `<p class="note lime" id="naMsg">Saved${total > 1 ? ` ${total} vehicles for ${esc(f.name.trim())}` : ""}${+f.repeat ? `, plus ${made} repeat visit${made === 1 ? "" : "s"}${sk ? `. Skipped ${sk} that ${sk === 1 ? "was" : "were"} taken or blocked: ${days.map(dayLabel).join(", ")}` : ""}` : ""}.</p>`);
      setTimeout(() => $("#naMsg") && $("#naMsg").remove(), 12000);
    }
    // One text covers every vehicle saved
    function textThem() { return f.textBooked && phone && saved.length ? notify(saved[0], ["booked"], saved.slice(1)) : null; }
  }
  render();
}

/* ---------- Change time: move a booking to another day or start time, and text the customer ---------- */
function changeTime(b) {
  if (!b) return;
  const first = b.name.split(" ")[0], gap = Math.max(0.5, +((DB.settings.booking || {}).gap) || 2);
  // The customer's other vehicles that day that haven't been started can move along by the same amount
  const others = sameVisit(b).filter(x => x.ref !== b.ref && ["new", "confirmed"].includes(x.status));
  const f = { day: b.day < todayKey() ? todayKey() : b.day, hour: b.hour, all: others.length > 0, text: !!b.phone };
  const moving = () => (f.all ? [b, ...others] : [b]).map(x => ({ b: x, day: f.day, hour: x.hour + f.hour - b.hour }));
  const jobsThatDay = () => { const refs = moving().map(m => m.b.ref); return DB.bookings.filter(x => x.day === f.day && x.status !== "cancelled" && !refs.includes(x.ref)); };
  const hours = [...new Set([...FORM_HOURS, b.hour])].sort((x, y) => x - y);
  const when = m => `${dayLabel(m.day)} at ${hourLabel(m.hour)}`;

  // What stops the move, or null
  function problem() {
    if (!f.day) return "Pick a day.";
    if (f.day < todayKey()) return "Pick today or a later day.";
    if (f.day === b.day && f.hour === b.hour) return "Pick a new day or start time.";
    const jobs = jobsThatDay();
    for (const m of moving()) {
      if (m.hour < hours[0] || m.hour > hours[hours.length - 1]) return `That would put the ${m.b.vehicle || "other vehicle"} at ${hourLabel((m.hour + 24) % 24)}. Pick another time, or move only this vehicle.`;
      const hit = jobs.find(x => x.hour === m.hour);
      if (hit) return `${hourLabel(m.hour)} is already booked for ${hit.name}${hit.vehicle ? ` (${hit.vehicle})` : ""}. Pick another time.`;
    }
    return null;
  }
  // Worth knowing, but staff can still save
  function headsUp() {
    if (!f.day) return "";
    const out = [], ms = moving(), jobs = jobsThatDay();
    if (DB.blocks.some(x => x.day === f.day && x.hour == null)) out.push("That day is marked off.");
    else if (ms.some(m => DB.blocks.some(x => x.day === f.day && x.hour === m.hour))) out.push("That time is blocked on your calendar.");
    const near = jobs.find(x => ms.some(m => x.hour !== m.hour && Math.abs(x.hour - m.hour) < gap));
    if (near) out.push(`${near.name} is booked at ${hourLabel(near.hour)}, less than ${gap} hour${gap === 1 ? "" : "s"} apart.`);
    return out.join(" ");
  }
  function html() {
    const jobs = jobsThatDay();
    return `<form class="form" id="ctForm">
      <p class="note" style="grid-column:1/-1;margin:0">${esc(b.name)} · ${esc(b.service)}${b.vehicle ? " · " + esc(b.vehicle) : ""}<br>Now: ${esc(when(b))}</p>
      <div class="field"><label for="ct-day">New day</label><input id="ct-day" type="date" min="${todayKey()}" value="${esc(f.day)}" required></div>
      <div class="field"><label for="ct-hour">New start</label><select id="ct-hour">${hours.map(h => { const x = jobs.find(j => j.hour === h); return `<option value="${h}" ${h === f.hour ? "selected" : ""}>${hourLabel(h)}${x ? ` (${esc(x.name.split(" ")[0])} booked)` : ""}</option>`; }).join("")}</select></div>
      ${others.length ? `<div class="field full"><div class="checks"><label><input type="checkbox" id="ct-all" ${f.all ? "checked" : ""}> Move ${esc(first)}'s other ${others.length === 1 ? "vehicle" : others.length + " vehicles"} too</label></div>
        ${f.all ? `<p class="note" style="margin:6px 0 0">${moving().slice(1).map(m => `${esc(m.b.vehicle || m.b.service)}: ${hourLabel((m.hour + 24) % 24)}`).join(" · ")}</p>` : ""}</div>` : ""}
      ${b.series_id ? `<p class="note" style="grid-column:1/-1;margin:0">This is a repeat visit. Only this one moves, the later ones keep their time.</p>` : ""}
      <div class="field full">${b.phone ? `<div class="checks"><label><input type="checkbox" id="ct-text" ${f.text ? "checked" : ""}> Text ${esc(first)} the new time</label></div>` : `<p class="note warn" style="margin:0">No mobile number on this booking, so ${esc(first)} won't get a text.</p>`}</div>
      <p class="note warn" id="ctWarn" style="grid-column:1/-1;margin:0" ${headsUp() ? "" : "hidden"}>${esc(headsUp())}</p>
      <p class="err" id="ctErr" role="alert" style="grid-column:1/-1"></p>
      <div class="drawer-foot" style="grid-column:1/-1"><button type="button" class="btn" data-close>Cancel</button><button class="btn btn-lime" id="ctSave">${f.text ? `Save and text ${esc(first)}` : "Save new time"}</button></div>
    </form>`;
  }
  function render() {
    const box = $("#ctBox");
    if (box) box.innerHTML = html(); else openDrawer("Change time", `<div id="ctBox">${html()}</div>`);
    const form = $("#ctForm");
    form.addEventListener("change", e => {
      const id = e.target.id;
      if (id === "ct-day") f.day = e.target.value;
      if (id === "ct-hour") f.hour = +e.target.value;
      if (id === "ct-all") f.all = e.target.checked;
      if (id === "ct-text") f.text = e.target.checked;
      render(); const el = $("#" + id); if (el) el.focus({ preventScroll: true });
    });
    form.addEventListener("submit", save);
  }
  async function save(e) {
    e.preventDefault();
    const err = $("#ctErr"), btn = $("#ctSave"), label = btn.textContent, bad = problem();
    if (bad) return (err.textContent = bad);
    btn.disabled = true; btn.textContent = "Saving…"; err.textContent = "";
    // Vehicles moving within a day step out of each other's way: the last one first when moving later
    const ms = moving().sort((x, y) => (f.hour > b.hour ? y.hour - x.hour : x.hour - y.hour)), done = [];
    for (const m of ms) {
      const { error } = await sb.from("bookings").update({ day: m.day, hour: m.hour }).eq("ref", m.b.ref);
      if (!error) { done.push(m); continue; }
      // Put back the ones already moved, so a visit is never left split
      for (const d of done.reverse()) await sb.from("bookings").update({ day: d.b.day, hour: d.b.hour }).eq("ref", d.b.ref);
      btn.disabled = false; btn.textContent = label;
      err.textContent = error.code === "23505" ? `${hourLabel(m.hour)} was just taken. Pick another time.` : "Couldn't save: " + error.message;
      return;
    }
    const res = f.text && b.phone ? await notify(b.ref, ["moved"], done.map(m => m.b.ref).filter(r => r !== b.ref)) : null;
    const msg = `Moved to ${when({ day: f.day, hour: f.hour })}.${res ? " " + notifyMsg(res, first) : ""}`;
    if (apptRange === "upcoming") while (addDays(todayKey(), apptDays) < f.day) apptDays += 30; // keep the moved card in view
    closeDrawer(); await loadAll();
    const c = document.querySelector(`[data-ref="${CSS.escape(b.ref)}"]`);
    if (c) { c.scrollIntoView({ block: "center" }); flash(c, msg, res && !res.ok); }
    else { $("#apptList").insertAdjacentHTML("beforebegin", `<p class="note lime" id="ctMsg">${esc(b.name)}: ${esc(msg)}</p>`); setTimeout(() => $("#ctMsg") && $("#ctMsg").remove(), 9000); }
  }
  render();
}

/* ---------- Finish a detail: amount, how they paid, and the done + receipt texts ---------- */
const PAY_METHODS = ["Cash", "Card", "Zelle", "Venmo", "Cash App", "Apple Pay", "Check", "Other"];
function finishDetail(b) {
  if (!b) return;
  const first = b.name.split(" ")[0], amt = b.amount != null ? b.amount : b.quoted;
  openDrawer("Finish detail", `<form class="form" id="fdForm">
    <p class="note" style="grid-column:1/-1;margin:0">${esc(b.name)} · ${esc(b.service)}${b.vehicle ? " · " + esc(b.vehicle) : ""}</p>
    <div class="field"><label for="fd-amt">Charged ($)</label><input id="fd-amt" type="number" min="0" step="1" inputmode="numeric" value="${amt ?? ""}" placeholder="Amount"></div>
    <div class="field"><label for="fd-pay">Paid with</label><select id="fd-pay"><option value="">Not paid yet</option>${PAY_METHODS.map(m => `<option ${m === b.paid_with ? "selected" : ""}>${m}</option>`).join("")}</select></div>
    <div class="field full"><span class="flabel">Texts to ${esc(first)}</span><div class="checks">
      <label><input type="checkbox" id="fd-done" checked> "Your car is done"</label>
      <label><input type="checkbox" id="fd-rc" checked> Receipt</label></div>
      ${b.phone ? "" : `<p class="note warn" style="margin:6px 0 0">No mobile number on this booking, so no texts can go out.</p>`}</div>
    <div class="field full"><span class="flabel">Receipt preview</span><pre class="receipt" id="fdPrev"></pre></div>
    <p class="err" id="fdErr" style="grid-column:1/-1"></p>
    <div class="drawer-foot" style="grid-column:1/-1"><button type="button" class="btn" data-close>Cancel</button><button class="btn btn-lime" id="fdSave">Mark done</button></div>
  </form>`);
  const form = $("#fdForm");
  const preview = () => {
    const a = $("#fd-amt").value, pay = $("#fd-pay").value, any = $("#fd-done").checked || $("#fd-rc").checked;
    $("#fdPrev").textContent = `Crisp Coat Detailing receipt\n${dayLabel(b.day)} · Ref ${b.ref}\n${b.service}${b.vehicle ? "\n" + b.vehicle : ""}\nTotal: ${a === "" ? "see invoice" : "$" + Math.round(+a)}${pay ? "\nPaid: " + pay : ""}\nThank you! Questions? (840) 278-3041`;
    $("#fdPrev").parentElement.hidden = !$("#fd-rc").checked;
    $("#fdSave").textContent = any && b.phone ? "Mark done and text " + first : "Mark done";
  };
  form.addEventListener("input", preview); form.addEventListener("change", preview); preview();
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = $("#fdSave"), err = $("#fdErr"), a = $("#fd-amt").value;
    const upd = { status: "done", amount: a === "" ? null : Math.max(0, Math.round(+a)), paid_with: $("#fd-pay").value || null };
    btn.disabled = true; btn.textContent = "Saving…"; err.textContent = "";
    let { error } = await sb.from("bookings").update(upd).eq("ref", b.ref);
    if (error && /paid_with/.test(error.message || "")) { delete upd.paid_with; ({ error } = await sb.from("bookings").update(upd).eq("ref", b.ref)); }
    if (error) { btn.disabled = false; preview(); err.textContent = "Couldn't save: " + error.message; return; }
    const kinds = [$("#fd-done").checked && "finished", $("#fd-rc").checked && "receipt"].filter(Boolean);
    const res = kinds.length && b.phone ? await notify(b.ref, kinds) : null;
    closeDrawer(); await loadAll();
    const c = document.querySelector(`[data-ref="${CSS.escape(b.ref)}"]`);
    if (c) flash(c, res ? notifyMsg(res, first) : "Marked done.", res && !res.ok);
  });
}
