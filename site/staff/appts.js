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
function flash(cardEl, msg, bad) {
  const p = document.createElement("p"); p.className = "note " + (bad ? "warn" : "lime"); p.textContent = msg; p.style.gridColumn = "1/-1";
  cardEl.appendChild(p); setTimeout(() => p.remove(), 9000);
}
function card(b) {
  const tel = telOf(b.phone), v = b.vehicle_id && DB.vehicles.find(x => x.id === b.vehicle_id);
  const specs = v && window.VehiclePicker ? VehiclePicker.specLine(v.specs) : "";
  const done = b.status === "done", chem = done ? chemCost(b.ref) : 0;
  const s = b.series_id && DB.series.find(x => x.id === b.series_id);
  return `<article class="card ${b.status === "new" ? "new" : ""}" data-ref="${esc(b.ref)}">
    <div class="when"><b>${hourLabel(b.hour)}</b><small>${esc(dayLabel(b.day))}</small></div>
    <div>
      <h3>${b.customer_id ? `<a href="#" data-open-cust="${esc(b.customer_id)}">${esc(b.name)}</a>` : esc(b.name)} · ${esc(b.service)} <span class="pill ${esc(b.status)}">${esc(b.status.replace("_", " "))}</span>${s ? ` <span class="pill repeat">${esc(seriesText(s.id))}</span>` : ""}</h3>
      <p><a href="tel:${esc(tel)}">${esc(fmtPhone(b.phone))}</a> · <a href="sms:${esc(tel)}">Text</a>${b.email ? " · " + esc(b.email) : ""}</p>
      <p>${esc(b.address)}${b.town ? ", " + esc(b.town) : ""}${b.vehicle ? " · " + esc(b.vehicle) : ""}</p>
      ${specs ? `<p class="dim">${esc(specs)}</p>` : ""}
      <p>Quoted ${b.quoted == null ? "(needs a quote)" : money(b.quoted)} · Ref ${esc(b.ref)}${b.terms_accepted_at ? " · Agreed to terms" : ""}${done && chem ? ` · Chemicals ${money2(chem)}` : ""}</p>
      ${b.notes ? `<p>“${esc(b.notes)}”</p>` : ""}
      ${textLine(b)}
    </div>
    <div class="acts">
      ${b.status === "new" ? `<button class="btn btn-sm btn-lime" data-set="confirmed">Confirm</button>` : ""}
      ${["new", "confirmed"].includes(b.status) ? `<button class="btn btn-sm ${b.day <= todayKey() ? "btn-lime" : ""}" data-start>Start detail</button>` : ""}
      ${["new", "confirmed", "in_progress"].includes(b.status) ? `<button class="btn btn-sm ${b.status === "in_progress" ? "btn-lime" : ""}" data-finish>Finish detail</button>` : ""}
      ${b.status === "done" ? `<button class="btn btn-sm" data-receipt>Text receipt</button>` : ""}
      ${b.status !== "cancelled" ? `<button class="btn btn-sm" data-set="cancelled">Cancel &amp; free time</button>` : `<button class="btn btn-sm" data-set="new">Restore</button>`}
      ${s && s.active ? `<button class="btn btn-sm" data-end-series="${esc(s.id)}" data-day="${esc(b.day)}">Stop repeating</button>` : ""}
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
  $("#apptList").innerHTML = (list.length ? list.slice(0, 400).map(card).join("") : `<div class="empty">Nothing ${apptRange === "upcoming" ? "in the next " + apptDays + " days" : "here yet"}.</div>`) +
    (more ? `<button class="btn" data-more-appts>Show the next 30 days (${more} more booked later)</button>` : "");
};
segPick("#apptRange", r => { apptRange = r; RENDER.appts(); });

document.querySelector("main").addEventListener("click", async e => {
  if (e.target.closest("[data-more-appts]")) { apptDays += 30; return RENDER.appts(); }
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

function newAppointment(pre = {}) {
  const f = { textBooked: true, customer_id: null, name: "", phone: "", email: "", address: "", town: "Beaumont", vehicle_id: null, vinfo: null, newVehicle: false,
    pkg: (PACKAGES.find(p => p.pick) || PACKAGES[0] || { id: "other" }).id, scope: "full", size: "sedan", other: OTHER_SERVICES[0], price: "", priceTouched: false, day: addDays(todayKey(), 1), hour: 8, repeat: 0, until: "", notes: "", status: "confirmed", ...pre };
  if (f.customer_id) { const c = DB.customers.find(x => x.id === f.customer_id); if (c) Object.assign(f, { name: c.name, phone: c.phone || "", email: c.email || "", address: c.address || "", town: c.town || "" }); }
  const cv = () => DB.vehicles.filter(v => v.customer_id === f.customer_id);
  if (f.customer_id && !f.vehicle_id && cv().length) f.vehicle_id = cv()[cv().length - 1].id;
  const vSize = () => { const v = f.vehicle_id ? DB.vehicles.find(x => x.id === f.vehicle_id) : f.vinfo; return v && v.size; };
  if (vSize()) f.size = vSize();
  const autoPrice = () => f.pkg === "other" || f.pkg === "ceramic" ? null : priceOf(f.size, f.pkg, f.scope);
  const hours = Array.from({ length: 30 }, (_, i) => 5 + i / 2); // 5:00 AM to 7:30 PM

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
  function vehicleBlock() {
    const list = cv();
    if (list.length && !f.newVehicle) return `<div class="field full"><label for="na-veh">Vehicle</label><select id="na-veh" data-f-veh>${list.map(v => `<option value="${esc(v.id)}" ${v.id === f.vehicle_id ? "selected" : ""}>${esc(vehicleLabel(v) || "Vehicle")}</option>`).join("")}<option value="__new">+ Add another vehicle</option></select></div>`;
    return `<div id="na-vp" class="vp"></div>${list.length ? `<button type="button" class="linkbtn" style="margin:0" data-f-oldveh>Use a saved vehicle</button>` : ""}`;
  }
  function render() {
    const auto = autoPrice(); if (!f.priceTouched) f.price = auto == null ? "" : auto;
    openDrawer("New appointment", `<form class="form" id="naForm" novalidate>
      <h4>Customer</h4>${custBlock()}
      <h4>Vehicle</h4>${vehicleBlock()}
      <h4>Service</h4>
      <div class="field"><label for="na-pkg">Package</label><select id="na-pkg" data-f="pkg">${Object.entries(PKG_NAMES).map(([k, v]) => `<option value="${k}" ${k === f.pkg ? "selected" : ""}>${v}</option>`).join("")}</select></div>
      ${f.pkg === "other" ? `<div class="field"><label for="na-other">Service</label><select id="na-other" data-f="other">${OTHER_SERVICES.map(o => `<option ${o === f.other ? "selected" : ""}>${o}</option>`).join("")}</select></div>`
        : `<div class="field"><label for="na-scope">Scope</label><select id="na-scope" data-f="scope">${Object.entries(SCOPE_NAMES).map(([k, v]) => `<option value="${k}" ${k === f.scope ? "selected" : ""}>${v}</option>`).join("")}</select></div>`}
      <div class="field"><label for="na-size">Size</label><select id="na-size" data-f="size">${SIZES.map(s => `<option value="${s.id}" ${s.id === f.size ? "selected" : ""}>${s.name}</option>`).join("")}</select></div>
      <div class="field"><label for="na-price">Price ($)</label><input id="na-price" data-f="price" type="number" min="0" step="1" inputmode="numeric" value="${esc(f.price)}" placeholder="Quote"></div>
      <h4>When</h4>
      <div class="field"><label for="na-day">Day</label><input id="na-day" data-f="day" type="date" value="${esc(f.day)}"></div>
      <div class="field"><label for="na-hour">Start</label><select id="na-hour" data-f="hour">${hours.map(h => `<option value="${h}" ${h === +f.hour ? "selected" : ""}>${hourLabel(h)}</option>`).join("")}</select></div>
      <div class="field"><label for="na-rep">Repeat</label><select id="na-rep" data-f="repeat">${[[0, "Doesn't repeat"], [1, "Every week"], [2, "Every 2 weeks"], [3, "Every 3 weeks"], [4, "Every 4 weeks"]].map(([w, t]) => `<option value="${w}" ${w === +f.repeat ? "selected" : ""}>${t}</option>`).join("")}</select></div>
      ${+f.repeat ? `<div class="field"><label for="na-until">Until (optional)</label><input id="na-until" data-f="until" type="date" value="${esc(f.until)}"></div>
        <p class="note" style="grid-column:1/-1;margin:0">${esc(repeatSummary())}. Visits are put on the calendar about 6 months ahead and kept topped up. Taken or blocked dates are skipped. The customer is told repeat prices may vary and can go down for regulars or more cars, so adjust Charged on each visit as needed.</p>` : ""}
      <div class="field full"><label for="na-notes">Notes</label><textarea id="na-notes" data-f="notes">${esc(f.notes)}</textarea></div>
      <div class="field full"><div class="checks"><label><input type="checkbox" id="na-text" ${f.textBooked ? "checked" : ""}> Text the customer a booking confirmation</label></div></div>
      <p class="err" id="naErr" style="grid-column:1/-1"></p>
      <div class="drawer-foot" style="grid-column:1/-1"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn btn-lime">Save appointment</button></div>
    </form>`);
    const vpEl = $("#na-vp");
    if (vpEl) VehiclePicker.mount(vpEl, { value: f.vinfo, vin: true, prefix: "na", onChange: v => { f.vinfo = v.make || v.label ? v : null; if (v.size && v.size !== f.size) { f.size = v.size; const s = $("#na-size"); if (s) s.value = v.size; refreshPrice(); } } });
    wire();
  }
  function repeatSummary() { const wd = fromKey(f.day).toLocaleDateString("en-US", { weekday: "long" }); return (+f.repeat === 1 ? "Every " + wd : +f.repeat === 2 ? "Every other " + wd : `Every ${f.repeat} weeks on ${wd}`) + " at " + hourLabel(+f.hour); }
  function refreshPrice() { if (f.priceTouched) return; const a = autoPrice(); f.price = a == null ? "" : a; const p = $("#na-price"); if (p) p.value = f.price; }
  function wire() {
    const form = $("#naForm");
    form.addEventListener("input", e => {
      const k = e.target.dataset.f;
      if (k) { f[k] = e.target.value; if (k === "price") f.priceTouched = true; if (["size", "scope"].includes(k)) refreshPrice(); }
      if (e.target.dataset.fSearch !== undefined) search(e.target.value);
    });
    form.addEventListener("change", e => {
      const k = e.target.dataset.f;
      if (["pkg", "repeat"].includes(k) || (k === "day" && +f.repeat) || (k === "hour" && +f.repeat)) { snapshot(); render(); }
      if (e.target.dataset.fVeh !== undefined) {
        if (e.target.value === "__new") { f.newVehicle = true; f.vehicle_id = null; snapshot(); return render(); }
        f.vehicle_id = e.target.value; const s = vSize(); if (s) { f.size = s; $("#na-size").value = s; refreshPrice(); }
      }
    });
    form.addEventListener("click", e => {
      const r = e.target.closest("[data-pick-cust]");
      if (r) { const c = DB.customers.find(x => x.id === r.dataset.pickCust); snapshot(); Object.assign(f, { customer_id: c.id, name: c.name, phone: c.phone || "", email: c.email || "", address: c.address || "", town: c.town || "", newVehicle: false, vinfo: null });
        const l = cv(); f.vehicle_id = l.length ? l[l.length - 1].id : null; if (vSize()) f.size = vSize(); return render(); }
      if (e.target.closest("[data-f-unpick]")) { snapshot(); Object.assign(f, { customer_id: null, vehicle_id: null, newVehicle: false }); return render(); }
      if (e.target.closest("[data-f-oldveh]")) { snapshot(); f.newVehicle = false; f.vinfo = null; f.vehicle_id = cv()[0].id; return render(); }
    });
    form.addEventListener("submit", save);
  }
  // keep typed values when the form re-renders
  function snapshot() { $$("#naForm [data-f]").forEach(el => (f[el.dataset.f] = el.value)); }
  function search(q) {
    const box = $("#na-results"); q = q.trim().toLowerCase(); const d = q.replace(/\D/g, "");
    if (q.length < 2) { box.hidden = true; return; }
    const hits = DB.customers.filter(c => c.name.toLowerCase().includes(q) || (d.length >= 3 && telOf(c.phone).includes(d))).slice(0, 8);
    box.hidden = !hits.length;
    box.innerHTML = hits.map(c => `<button type="button" data-pick-cust="${esc(c.id)}"><b>${esc(c.name)}</b><small>${esc(fmtPhone(c.phone))}${c.town ? " · " + esc(c.town) : ""} · ${DB.vehicles.filter(v => v.customer_id === c.id).map(vehicleLabel).filter(Boolean).map(esc).join(", ") || "no vehicle yet"}</small></button>`).join("");
  }
  async function save(e) {
    e.preventDefault(); snapshot();
    const err = $("#naErr"), btn = e.submitter || $("#naForm [type=submit]");
    const digits = String(f.phone).replace(/\D/g, "");
    if (!f.name.trim()) return (err.textContent = "Add the customer's name.");
    if (digits && digits.length !== 10 && !(digits.length === 11 && digits[0] === "1")) return (err.textContent = "Mobile number should be 10 digits.");
    if (!f.address.trim()) return (err.textContent = "Add the address so it shows on the route.");
    if (!f.day) return (err.textContent = "Pick a day.");
    const veh = f.vehicle_id ? { id: f.vehicle_id } : f.vinfo && f.vinfo.make ? { year: f.vinfo.year, make: f.vinfo.make, model: f.vinfo.model, trim: f.vinfo.trim, size: f.vinfo.size, specs: f.vinfo.specs || {}, vin: f.vinfo.vin } : null;
    const service = f.pkg === "other" ? f.other : f.pkg === "ceramic" ? "Ceramic / correction" : pkgName(f.pkg) + " · " + SCOPE_NAMES[f.scope];
    const j = {
      customer_id: f.customer_id, name: f.name.trim(), phone: digits ? "+1" + digits.slice(-10) : null, email: f.email.trim() || null, address: f.address.trim(), town: f.town.trim(),
      day: f.day, hour: +f.hour, service, size: f.size, pkg: f.pkg, scope: f.pkg === "other" ? "full" : f.scope, quoted: f.price === "" ? null : Math.round(+f.price),
      notes: f.notes.trim() || null, status: "confirmed", source: "staff",
      // a picked/saved vehicle goes in as an object; a typed-in one as plain text
      vehicle: veh || (f.vinfo && f.vinfo.label ? f.vinfo.label.slice(0, 80) : null),
      ...(+f.repeat ? { repeat_weeks: +f.repeat, repeat_until: f.until || null } : {}),
    };
    btn.disabled = true; btn.textContent = "Saving…"; err.textContent = "";
    const { data, error } = await sb.rpc("book_job", { j });
    btn.disabled = false; btn.textContent = "Save appointment";
    if (error) { err.textContent = error.code === "23505" ? "That start time is already booked. Pick another time." : /book_job|function/i.test(error.message) ? "The December database update hasn't been run yet." : "Couldn't save: " + error.message; return; }
    f.textBooked = !!($("#na-text") && $("#na-text").checked);
    const texted = f.textBooked && j.phone && data && data.ref ? await notify(data.ref, ["booked"]) : null;
    closeDrawer(); await loadAll();
    if (texted) { const c = document.querySelector(`[data-ref="${CSS.escape(data.ref)}"]`); if (c) flash(c, notifyMsg(texted, j.name.split(" ")[0]), !texted.ok); }
    if (data && data.series_id) {
      const sk = (data.repeats_skipped || []).length;
      $("#apptList").insertAdjacentHTML("beforebegin", `<p class="note lime" id="naMsg">Saved, plus ${data.repeats_booked} repeat visit${data.repeats_booked === 1 ? "" : "s"}${sk ? `. Skipped ${sk} date${sk === 1 ? "" : "s"} that ${sk === 1 ? "was" : "were"} taken or blocked: ${(data.repeats_skipped || []).map(dayLabel).join(", ")}` : ""}.</p>`);
      setTimeout(() => $("#naMsg") && $("#naMsg").remove(), 12000);
    }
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
