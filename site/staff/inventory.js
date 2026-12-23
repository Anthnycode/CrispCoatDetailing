/* Inventory tab: chemicals, how much each job uses (by package, exterior/interior and vehicle size), cost per job, stock. */
const SIDE_NAMES = { ext: "Exterior", int: "Interior", any: "Every job" };
const pkgKeys = () => [...CATALOG.packages.map(p => p.id), "other"];
// The December 2026 menu replaced Mini / Plus / Premium: which old package's amounts fit each new one
const AMOUNTS_FROM = { standard: "mini", xpress: "mini", "int-mini": "mini", premier: "plus", "clay-seal": "plus", "int-full": "plus", enhancement: "premium", "int-reset": "premium", "correction-1": "ceramic", "correction-2": "ceramic" };
const canCarry = p => Object.entries(AMOUNTS_FROM).some(([k, old]) => pkgById(k) && (p.amounts || {})[old]) && !pkgKeys().some(k => k !== "other" && (p.amounts || {})[k]);
const unitCost = p => +p.container_size > 0 ? (+p.container_cost || 0) / +p.container_size : 0;
const SIZE_KEYS = ["sedan", "mid", "suv"];
// how much one job of this package and vehicle size uses (0 = not used)
const amt = (p, pkg, size) => +((p.amounts || {})[pkg] || {})[size] || 0;
const pkgsOf = p => pkgKeys().filter(k => SIZE_KEYS.some(z => amt(p, k, z) > 0));
const range = (a, b, f) => a === b ? f(a) : f(a) + "–" + f(b);
const unitTxt = (n, u) => num(n, 2) + " " + (u || "");
// Products a job of this package/scope uses (same rule as the database trigger)
const usedBy = (p, pkg, scope) => p.active && (p.side === "any" || (p.side === "ext" && scope !== "int") || (p.side === "int" && scope !== "ext"));
const jobChem = (pkg, scope, size) => DB.products.filter(p => usedBy(p, pkg, scope)).reduce((s, p) => s + amt(p, pkg, size) * unitCost(p), 0);

RENDER.inventory = function () {
  if (needUpdate("#invRows")) { $("#invStats").innerHTML = ""; $("#invMatrix").innerHTML = ""; return; }
  const ps = DB.products;
  const low = ps.filter(p => p.active && p.reorder_at != null && +p.on_hand <= +p.reorder_at);
  const shelf = ps.reduce((s, p) => s + Math.max(0, +p.on_hand) * unitCost(p), 0);
  const ym = todayKey().slice(0, 7);
  const monthRefs = new Set(DB.bookings.filter(b => b.status === "done" && b.day.startsWith(ym)).map(b => b.ref));
  const usedMonth = DB.usage.filter(u => monthRefs.has(u.booking_ref)).reduce((s, u) => s + u.amount * u.unit_cost, 0);
  $("#invStats").innerHTML = [
    ["Chemicals", ps.filter(p => p.active).length], ["Running low", low.length, low.length > 0],
    ["Shelf value", money(shelf)], ["Used this month", money2(usedMonth)],
  ].map(([k, v, hi]) => `<div class="stat ${hi ? "hi" : ""}"><small>${k}</small><b>${v}</b></div>`).join("");
  const carry = ps.filter(canCarry);
  $("#invCarry").hidden = !carry.length;
  $("#invCarry").innerHTML = `<div class="row"><span>Your packages changed, so ${carry.length} chemical${carry.length === 1 ? " has" : "s have"} no amounts for the new ones yet.</span><span class="spacer"></span><button type="button" class="btn btn-lime btn-sm" data-carry>Copy amounts from Mini, Plus and Premium</button></div>
    <p class="note" style="margin:8px 0 0">Mini fills the maintenance cleans, Plus fills Premier, Clay &amp; Seal and Full Interior, Premium fills Paint Enhancement and Interior Reset, and Ceramic fills paint correction. You can edit any of them after.</p>`;
  $("#invRows").innerHTML = ps.length ? ps.map(p => {
    const isLow = p.reorder_at != null && +p.on_hand <= +p.reorder_at, cap = Math.max(+p.container_size || 0, +p.on_hand || 0, 1);
    const used = pkgsOf(p), all = used.flatMap(k => SIZE_KEYS.map(z => amt(p, k, z))).filter(x => x > 0);
    const lo = all.length ? Math.min(...all) : 0, hi = all.length ? Math.max(...all) : 0;
    return `<tr${p.active ? "" : ' class="dim"'}>
      <td><b>${esc(p.name)}</b><small>${esc(p.category || "")}${p.active ? "" : " · not in use"}</small></td>
      <td>${unitTxt(p.on_hand, p.unit)}${isLow ? ` <span class="warn">· low</span>` : ""}<div class="meter${isLow ? " low" : ""}"><i style="width:${Math.max(0, Math.min(100, (+p.on_hand / cap) * 100)).toFixed(0)}%"></i></div></td>
      <td>${esc(SIDE_NAMES[p.side])}<small>${used.map(k => esc(pkgName(k))).join(", ") || "No packages yet"}</small></td>
      <td class="num">${used.length ? range(lo, hi, x => num(x, 2)) + " " + esc(p.unit) : "–"}<small>${used.map(k => { const v = SIZE_KEYS.map(z => amt(p, k, z)).filter(x => x > 0); return esc(pkgName(k)) + " " + range(Math.min(...v), Math.max(...v), x => num(x, 2)); }).join(" · ")}</small></td>
      <td class="num">${used.length ? range(lo * unitCost(p), hi * unitCost(p), money2) : "–"}<small>${money2(unitCost(p))} per ${esc(p.unit)}</small></td>
      <td class="num"><div class="row" style="justify-content:flex-end"><button class="btn btn-sm" data-restock="${p.id}">Restock</button><button class="btn btn-sm" data-edit-product="${p.id}">Edit</button></div></td>
    </tr>`;
  }).join("") : `<tr><td colspan="6"><div class="empty">Add your chemicals with "Add chemical". Example: tire shine, exterior jobs, Standard 1 oz per sedan and 2 oz per truck, Premier 2 oz and 3 oz.</div></td></tr>`;
  const sizes = ["sedan", "mid", "suv"];
  $("#invMatrix").innerHTML = CATALOG.packages.map(p => `<tr><td>${esc(p.name)}<small>${esc(CATALOG.categories.find(c => c.id === p.cat).name)}</small></td>${sizes.map(z => `<td class="num">${money2(jobChem(p.id, sideOf(p.id), z))}</td>`).join("")}</tr>`).join("");
};
RENDER.inventory.lazy = true;

document.addEventListener("click", e => {
  if (e.target.closest("[data-new-product]")) return editProduct(null);
  const ca = e.target.closest("[data-carry]"); if (ca) return carryAmounts(ca);
  const ed = e.target.closest("[data-edit-product]"); if (ed) return editProduct(DB.products.find(p => p.id === ed.dataset.editProduct));
  const rs = e.target.closest("[data-restock]"); if (rs) return restock(DB.products.find(p => p.id === rs.dataset.restock));
});

async function carryAmounts(btn) {
  btn.disabled = true; btn.textContent = "Copying…";
  const res = await Promise.all(DB.products.filter(canCarry).map(p => {
    const amounts = { ...p.amounts };
    Object.entries(AMOUNTS_FROM).forEach(([k, old]) => { if (pkgById(k) && amounts[old]) amounts[k] = { ...amounts[old] }; });
    return sb.from("products").update({ amounts }).eq("id", p.id);
  }));
  if (res.some(r => r.error)) { btn.disabled = false; btn.textContent = "Some didn't save. Try again"; return; }
  loadAll();
}

function editProduct(p) {
  const isNew = !p;
  p = p || { name: "", category: "", unit: "oz", container_size: 128, container_cost: "", on_hand: 0, reorder_at: "", side: "ext", amounts: {}, active: true, notes: "" };
  const units = ["oz", "ml", "gal", "each", "pad", "towel"];
  openDrawer(isNew ? "Add chemical" : "Edit chemical", `<form class="form" id="epForm">
    <div class="field full"><label for="ep-name">Name</label><input id="ep-name" name="name" value="${esc(p.name)}" placeholder="Tire shine" required></div>
    <div class="field"><label for="ep-cat">Category</label><input id="ep-cat" name="category" value="${esc(p.category || "")}" placeholder="Exterior, Interior, Coating"></div>
    <div class="field"><label for="ep-unit">Measured in</label><select id="ep-unit" name="unit">${units.map(u => `<option ${u === p.unit ? "selected" : ""}>${u}</option>`).join("")}</select></div>
    <h4>Cost</h4>
    <div class="field"><label for="ep-size">Container size (<span data-u>${esc(p.unit)}</span>)</label><input id="ep-size" name="container_size" type="number" step="0.01" min="0" value="${esc(p.container_size ?? "")}" placeholder="128 for a gallon"></div>
    <div class="field"><label for="ep-cost">Container price ($)</label><input id="ep-cost" name="container_cost" type="number" step="0.01" min="0" value="${esc(p.container_cost ?? "")}"></div>
    <div class="field"><label for="ep-hand">On hand (<span data-u>${esc(p.unit)}</span>)</label><input id="ep-hand" name="on_hand" type="number" step="0.01" value="${esc(p.on_hand ?? 0)}"></div>
    <div class="field"><label for="ep-low">Warn me at (<span data-u>${esc(p.unit)}</span>)</label><input id="ep-low" name="reorder_at" type="number" step="0.01" min="0" value="${esc(p.reorder_at ?? "")}" placeholder="Optional"></div>
    <h4>Used on</h4>
    <div class="field full"><span class="flabel">Which jobs</span><div class="checks">${Object.entries(SIDE_NAMES).map(([k, v]) => `<label><input type="radio" name="side" value="${k}" ${k === p.side ? "checked" : ""}> ${v}</label>`).join("")}</div>
      <p class="note" style="margin:4px 0 0">Exterior = full details and exterior-only jobs. Interior = full details and interior-only jobs.</p></div>
    <div class="field full"><span class="flabel">Amount per job (<span data-u>${esc(p.unit)}</span>). Leave a package blank if it doesn't use this.</span>
      <div class="tbl-wrap"><table class="amts"><thead><tr><th>Package</th><th class="num">Sedan</th><th class="num">Mid Size</th><th class="num">SUV / Truck</th><th></th></tr></thead><tbody>
      ${pkgKeys().map(k => `<tr><td>${esc(pkgName(k))}</td>${SIZE_KEYS.map(z => `<td class="num"><input class="inp" type="number" step="0.01" min="0" inputmode="decimal" name="a_${k}_${z}" value="${amt(p, k, z) || ""}" aria-label="${esc(pkgName(k))} ${z}"></td>`).join("")}<td><button type="button" class="linkbtn" style="margin:0" data-fill="${k}" title="Copy the sedan amount to the other sizes">Same for all</button></td></tr>`).join("")}
      </tbody></table></div></div>
    <p class="note" id="epCost" style="grid-column:1/-1;margin:0"></p>
    <div class="field full"><div class="checks"><label><input type="checkbox" name="active" ${p.active ? "checked" : ""}> In use (counts toward job costs)</label></div></div>
    <div class="field full"><label for="ep-notes">Notes</label><textarea id="ep-notes" name="notes" placeholder="Dilution, where to buy">${esc(p.notes || "")}</textarea></div>
    <p class="err" id="epErr" style="grid-column:1/-1"></p>
    <div class="drawer-foot" style="grid-column:1/-1">${isNew ? "" : `<button type="button" class="btn" data-ep-del style="margin-right:auto">Delete</button>`}<button type="button" class="btn" data-close>Cancel</button><button class="btn btn-lime">Save</button></div>
  </form>`);
  const form = $("#epForm");
  const read = () => {
    const fd = new FormData(form); const o = Object.fromEntries(fd); o.active = fd.has("active");
    // amounts for packages that aren't on the menu anymore stay, for appointments already booked with them
    o.amounts = Object.fromEntries(Object.entries(p.amounts || {}).filter(([k]) => !pkgKeys().includes(k)));
    pkgKeys().forEach(k => { const row = {}; SIZE_KEYS.forEach(z => { const v = +o[`a_${k}_${z}`]; if (v > 0) row[z] = v; }); if (Object.keys(row).length) o.amounts[k] = row; });
    return o;
  };
  form.addEventListener("click", e => { const f = e.target.closest("[data-fill]"); if (!f) return; const k = f.dataset.fill, v = form[`a_${k}_sedan`].value; SIZE_KEYS.slice(1).forEach(z => (form[`a_${k}_${z}`].value = v)); preview(); });
  const preview = () => {
    const o = read(), uc = +o.container_size > 0 ? (+o.container_cost || 0) / +o.container_size : 0;
    $$("#epForm [data-u]").forEach(s => (s.textContent = o.unit));
    const used = Object.keys(o.amounts).filter(k => pkgKeys().includes(k));
    $("#epCost").textContent = !uc ? "Add the container size and price to see the cost per job." : !used.length ? `${money2(uc)} per ${o.unit}. Fill in the packages that use it.` :
      `${money2(uc)} per ${o.unit}. Sedan cost per job: ` + used.map(k => `${pkgName(k)} ${money2(uc * (o.amounts[k].sedan || 0))}`).join(", ") + ".";
  };
  form.addEventListener("input", preview); preview();
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const o = read();
    if (!o.name.trim()) return ($("#epErr").textContent = "Give it a name.");
    const n = x => (x === "" || x == null ? null : +x);
    const row = { name: o.name.trim(), category: o.category.trim() || null, unit: o.unit, container_size: n(o.container_size), container_cost: n(o.container_cost), on_hand: n(o.on_hand) || 0,
      reorder_at: n(o.reorder_at), side: o.side || "ext", amounts: o.amounts, active: o.active, notes: o.notes.trim() || null };
    const { error } = isNew ? await sb.from("products").insert(row) : await sb.from("products").update(row).eq("id", p.id);
    if (error) return ($("#epErr").textContent = "Couldn't save: " + error.message);
    closeDrawer(); loadAll();
  });
  const del = $("[data-ep-del]");
  if (del) del.addEventListener("click", async () => {
    if (!del.dataset.armed) { del.dataset.armed = 1; del.textContent = "Tap again (past job costs stay)"; return; }
    await sb.from("products").delete().eq("id", p.id); closeDrawer(); loadAll();
  });
}

function restock(p) {
  openDrawer("Restock " + esc(p.name), `<form class="form" id="rsForm">
    <div class="field"><label for="rs-n">Containers bought</label><input id="rs-n" name="n" type="number" min="0" step="1" value="1"></div>
    <div class="field"><label for="rs-size">Size each (${esc(p.unit)})</label><input id="rs-size" name="size" type="number" min="0" step="0.01" value="${esc(p.container_size ?? "")}"></div>
    <div class="field"><label for="rs-cost">Price each ($)</label><input id="rs-cost" name="cost" type="number" min="0" step="0.01" value="${esc(p.container_cost ?? "")}"></div>
    <div class="field"><span class="flabel">On hand after</span><b id="rsAfter" style="padding:10px 0"></b></div>
    <p class="note" style="grid-column:1/-1;margin:0">A new price updates the cost per ${esc(p.unit)} for future jobs.</p>
    <p class="err" id="rsErr" style="grid-column:1/-1"></p>
    <div class="drawer-foot" style="grid-column:1/-1"><button type="button" class="btn" data-close>Cancel</button><button class="btn btn-lime">Add to stock</button></div>
  </form>`);
  const form = $("#rsForm"), read = () => Object.fromEntries(new FormData(form));
  const upd = () => { const o = read(); $("#rsAfter").textContent = unitTxt(+p.on_hand + (+o.n || 0) * (+o.size || 0), p.unit); };
  form.addEventListener("input", upd); upd();
  form.addEventListener("submit", async e => {
    e.preventDefault(); const o = read();
    const { error } = await sb.from("products").update({ on_hand: +p.on_hand + (+o.n || 0) * (+o.size || 0), container_size: +o.size || p.container_size, container_cost: o.cost === "" ? p.container_cost : +o.cost }).eq("id", p.id);
    if (error) return ($("#rsErr").textContent = "Couldn't save: " + error.message);
    closeDrawer(); loadAll();
  });
}
