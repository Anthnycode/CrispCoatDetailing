/* Customers tab: everyone who has booked, their vehicles (with specs) and visit history. */
let custQ = "";
$("#custQ").addEventListener("input", e => { custQ = e.target.value.trim().toLowerCase(); RENDER.customers(); });

function custStats(c) {
  const visits = DB.bookings.filter(b => b.customer_id === c.id);
  const done = visits.filter(b => b.status === "done");
  const next = visits.filter(b => b.day >= todayKey() && ["new", "confirmed"].includes(b.status))[0];
  return { visits, done, spent: done.reduce((s, b) => s + value(b), 0), last: done.length ? done[done.length - 1].day : null, next };
}
RENDER.customers = function () {
  if (needUpdate("#custList")) { $("#custStats").innerHTML = ""; return; }
  const d = custQ.replace(/\D/g, "");
  const vehOf = id => DB.vehicles.filter(v => v.customer_id === id);
  const list = DB.customers.filter(c => !custQ || c.name.toLowerCase().includes(custQ) || (c.town || "").toLowerCase().includes(custQ) ||
    (d.length >= 3 && telOf(c.phone).includes(d)) || vehOf(c.id).some(v => vehicleLabel(v).toLowerCase().includes(custQ)));
  const regulars = new Set(DB.series.filter(s => s.active).map(s => s.template && s.template.customer_id)).size;
  const monthAgo = addDays(todayKey(), -30);
  $("#custStats").innerHTML = [
    ["Customers", DB.customers.length], ["Vehicles", DB.vehicles.length],
    ["On a repeat", regulars, true], ["New in 30 days", DB.customers.filter(c => c.created_at.slice(0, 10) >= monthAgo).length],
  ].map(([k, v, hi]) => `<div class="stat ${hi ? "hi" : ""}"><small>${k}</small><b>${v}</b></div>`).join("");
  $("#custList").innerHTML = list.length ? list.map(c => {
    const s = custStats(c), vs = vehOf(c.id);
    return `<button type="button" class="cust" data-open-cust="${esc(c.id)}">
      <span><b>${esc(c.name)}</b><small> · ${esc(c.phone ? fmtPhone(c.phone) : "no phone")}${c.town ? " · " + esc(c.town) : ""}</small>${vs.length > 1 ? ` <span class="pill cars">${vs.length} vehicles</span>` : ""}</span>
      <span class="num"><b>${money(s.spent)}</b></span>
      <small>${vs.length ? vs.map(vehicleLabel).filter(Boolean).map(esc).join(", ") : "No vehicle saved"}</small>
      <small class="num">${s.done.length} visit${s.done.length === 1 ? "" : "s"}${s.next ? " · next " + esc(dayLabel(s.next.day)) : s.last ? " · last " + esc(dayLabel(s.last)) : ""}</small>
    </button>`;
  }).join("") : `<div class="empty">${DB.customers.length ? "No one matches that." : "Customers show up here as they book on the site, or add one yourself."}</div>`;
};
$("#custList").addEventListener("click", e => { const b = e.target.closest("[data-open-cust]"); if (b) openCustomer(b.dataset.openCust); });
document.addEventListener("click", e => { if (e.target.closest("[data-new-cust]")) editCustomer(null); });

function openCustomer(id) {
  const c = DB.customers.find(x => x.id === id); if (!c) return;
  const s = custStats(c), vs = DB.vehicles.filter(v => v.customer_id === id);
  const fj = fuelByJob().byRef;
  const profit = s.done.reduce((t, b) => t + value(b) - chemCost(b.ref) - (fj[b.ref] || 0), 0);
  openDrawer(esc(c.name), `
    <div class="stats" style="grid-template-columns:repeat(3,1fr)">
      <div class="stat hi"><small>Spent</small><b>${money(s.spent)}</b></div>
      <div class="stat"><small>Visits</small><b>${s.done.length}</b></div>
      <div class="stat"><small>Profit</small><b>${money(profit)}</b></div>
    </div>
    <div class="panel" style="margin-bottom:14px">
      <p style="margin:0"><a href="tel:${esc(telOf(c.phone))}">${esc(fmtPhone(c.phone))}</a>${c.phone ? ` · <a href="sms:${esc(telOf(c.phone))}">Text</a>` : ""}${c.email ? " · " + esc(c.email) : ""}</p>
      <p class="muted" style="margin:4px 0 0">${esc(c.address || "")}${c.town ? ", " + esc(c.town) : ""}</p>
      ${c.notes ? `<p style="margin:8px 0 0">“${esc(c.notes)}”</p>` : ""}
      <div class="row" style="margin-top:12px"><button class="btn btn-sm btn-lime" data-c-book>New appointment</button><button class="btn btn-sm" data-c-edit>Edit details</button></div>
    </div>
    <div class="row" style="margin:6px 0 10px"><h3 style="font-size:24px">Vehicles${vs.length ? ` (${vs.length})` : ""}</h3><span class="spacer"></span><button class="btn btn-sm" data-c-addveh>+ Add vehicle</button></div>
    <div class="list">${vs.length ? vs.map(v => `<div class="vcard"><div class="row"><b>${esc(vehicleLabel(v) || "Vehicle")}</b><span class="spacer"></span>${v.size ? `<span class="chip">${esc(SIZES.find(z => z.id === v.size).name)}</span>` : ""}<button class="btn btn-sm" data-v-edit="${esc(v.id)}">Edit</button></div>
      ${VehiclePicker.specLine(v.specs) ? `<small>${esc(VehiclePicker.specLine(v.specs))}</small>` : ""}
      ${[v.color, v.plate && "Plate " + v.plate, v.vin && "VIN " + v.vin].filter(Boolean).length ? `<small>${esc([v.color, v.plate && "Plate " + v.plate, v.vin && "VIN " + v.vin].filter(Boolean).join(" · "))}</small>` : ""}
      ${v.notes ? `<small>“${esc(v.notes)}”</small>` : ""}</div>`).join("") : `<div class="empty">No vehicle saved yet.</div>`}</div>
    <h3 style="font-size:24px;margin:22px 0 10px">Visits</h3>
    <table><thead><tr><th>Day</th><th>Service</th><th>Status</th><th class="num">Income</th></tr></thead><tbody>
      ${s.visits.length ? s.visits.slice().reverse().slice(0, 50).map(b => `<tr><td>${esc(dayLabel(b.day))}</td><td>${esc(b.service)}<small>${esc(b.vehicle || "")}</small></td><td><span class="pill ${esc(b.status)}">${esc(b.status.replace("_", " "))}</span></td><td class="num">${b.status === "done" ? money(value(b)) : b.quoted != null ? `<span class="dim">${money(b.quoted)}</span>` : ""}</td></tr>`).join("") : `<tr><td colspan="4" class="muted">No visits yet.</td></tr>`}
    </tbody></table>`);
  drawer.box.onclick = e => {
    if (e.target.closest("[data-c-book]")) { closeDrawer(); newAppointment({ customer_id: id }); }
    else if (e.target.closest("[data-c-edit]")) editCustomer(c);
    else if (e.target.closest("[data-c-addveh]")) editVehicle(null, id);
    else { const v = e.target.closest("[data-v-edit]"); if (v) editVehicle(DB.vehicles.find(x => x.id === v.dataset.vEdit), id); }
  };
}

function editCustomer(c) {
  const isNew = !c; c = c || { name: "", phone: "", email: "", address: "", town: "Beaumont", notes: "" };
  openDrawer(isNew ? "Add customer" : "Edit customer", `<form class="form" id="ecForm">
    <div class="field"><label for="ec-name">Name</label><input id="ec-name" name="name" value="${esc(c.name)}" required></div>
    <div class="field"><label for="ec-phone">Mobile</label><input id="ec-phone" name="phone" type="tel" value="${esc(c.phone ? fmtPhone(c.phone) : "")}"></div>
    <div class="field full"><label for="ec-address">Street address</label><input id="ec-address" name="address" value="${esc(c.address || "")}"></div>
    <div class="field"><label for="ec-town">City</label><input id="ec-town" name="town" value="${esc(c.town || "")}"></div>
    <div class="field"><label for="ec-email">Email</label><input id="ec-email" name="email" type="email" value="${esc(c.email || "")}"></div>
    <div class="field full"><label for="ec-notes">Notes (gate code, pets, preferences)</label><textarea id="ec-notes" name="notes">${esc(c.notes || "")}</textarea></div>
    <p class="err" id="ecErr" style="grid-column:1/-1"></p>
    <div class="drawer-foot" style="grid-column:1/-1">${isNew ? "" : `<button type="button" class="btn" data-ec-del style="margin-right:auto">Delete customer</button>`}<button type="button" class="btn" data-close>Cancel</button><button class="btn btn-lime">Save</button></div>
  </form>`, isNew ? null : () => openCustomer(c.id));
  $("#ecForm").addEventListener("submit", async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target)), d = fd.phone.replace(/\D/g, "");
    if (!fd.name.trim()) return ($("#ecErr").textContent = "Add a name.");
    if (d && d.length !== 10 && !(d.length === 11 && d[0] === "1")) return ($("#ecErr").textContent = "Mobile number should be 10 digits.");
    const row = { name: fd.name.trim(), phone: d ? "+1" + d.slice(-10) : null, email: fd.email.trim() || null, address: fd.address.trim() || null, town: fd.town.trim() || null, notes: fd.notes.trim() || null };
    if (!isNew && row.address !== c.address) Object.assign(row, { lat: null, lng: null });
    const q = isNew ? sb.from("customers").insert(row).select().single() : sb.from("customers").update(row).eq("id", c.id).select().single();
    const { data, error } = await q;
    if (error) return ($("#ecErr").textContent = error.code === "23505" ? "Another customer already has that phone number." : "Couldn't save: " + error.message);
    drawer.onClose = null; closeDrawer(); await loadAll(); openCustomer(data.id);
  });
  const del = $("[data-ec-del]");
  if (del) del.addEventListener("click", async () => {
    if (!del.dataset.armed) { del.dataset.armed = 1; del.textContent = "Tap again to delete (visits stay)"; return; }
    await sb.from("customers").delete().eq("id", c.id); drawer.onClose = null; closeDrawer(); loadAll();
  });
}

function editVehicle(v, customerId) {
  const isNew = !v; v = v || {};
  let pick = isNew ? null : { year: v.year, make: v.make, model: v.model, trim: v.trim, size: v.size, specs: v.specs || {}, vin: v.vin };
  openDrawer(isNew ? "Add vehicle" : "Edit vehicle", `<form class="form" id="evForm">
    <div id="ev-vp" class="vp"></div>
    <div class="field"><label for="ev-size">Price size</label><select id="ev-size" name="size"><option value="">Not set</option>${SIZES.map(s => `<option value="${s.id}" ${s.id === v.size ? "selected" : ""}>${s.name}</option>`).join("")}</select></div>
    <div class="field"><label for="ev-color">Color</label><input id="ev-color" name="color" value="${esc(v.color || "")}"></div>
    <div class="field"><label for="ev-plate">Plate</label><input id="ev-plate" name="plate" value="${esc(v.plate || "")}"></div>
    <div class="field full"><label for="ev-notes">Notes (ceramic coated, paint issues, ...)</label><textarea id="ev-notes" name="notes">${esc(v.notes || "")}</textarea></div>
    <p class="err" id="evErr" style="grid-column:1/-1"></p>
    <div class="drawer-foot" style="grid-column:1/-1">${isNew ? "" : `<button type="button" class="btn" data-ev-del style="margin-right:auto">Delete vehicle</button>`}<button type="button" class="btn" data-close>Cancel</button><button class="btn btn-lime">Save</button></div>
  </form>`, () => openCustomer(customerId));
  VehiclePicker.mount($("#ev-vp"), { value: pick, vin: true, prefix: "ev", onChange: x => { pick = x; if (x.size) $("#ev-size").value = x.size; } });
  $("#evForm").addEventListener("submit", async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    if (!pick || !(pick.make || pick.label)) return ($("#evErr").textContent = "Pick the year, make and model (or type it).");
    const typed = !pick.make && pick.label;
    const row = typed ? { make: pick.label.slice(0, 60), model: null, year: null, trim: null, specs: {} }
      : { year: pick.year || null, make: pick.make, model: pick.model || null, trim: pick.trim || null, specs: pick.specs || {}, vin: pick.vin || v.vin || null };
    Object.assign(row, { size: fd.size || null, color: fd.color.trim() || null, plate: fd.plate.trim().toUpperCase() || null, notes: fd.notes.trim() || null });
    const { error } = isNew ? await sb.from("vehicles").insert({ ...row, customer_id: customerId }) : await sb.from("vehicles").update(row).eq("id", v.id);
    if (error) return ($("#evErr").textContent = "Couldn't save: " + error.message);
    drawer.onClose = null; closeDrawer(); await loadAll(); openCustomer(customerId);
  });
  const del = $("[data-ev-del]");
  if (del) del.addEventListener("click", async () => {
    if (!del.dataset.armed) { del.dataset.armed = 1; del.textContent = "Tap again to delete"; return; }
    await sb.from("vehicles").delete().eq("id", v.id); drawer.onClose = null; closeDrawer(); await loadAll(); openCustomer(customerId);
  });
}
