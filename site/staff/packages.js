/* Packages tab: Christopher runs the whole menu from here. Categories, packages (name, tag, what's included, note,
   price per vehicle size) and add-ons can be added, edited, reordered, hidden from the website and removed.
   Saved to settings "catalog" (format in js/catalog.js); the public site reads it through /api/prices.
   Appointments already booked keep the package name and price they were booked with. */
let PK = null;          // the copy being edited
let pkDirty = false, pkTab = null;   // pkTab = a category id or "addons"
const pkId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const pkPkg = id => PK.packages.find(p => p.id === id), pkAdd = id => PK.addons.find(a => a.id === id), pkCat = () => PK.categories.find(c => c.id === pkTab);
const pkStatus = t => { $("#pkMsg").textContent = t; };
const pkTouch = () => { pkDirty = true; pkStatus("Not saved yet"); };
const btnSm = (attr, text, off, label) => `<button type="button" class="btn btn-sm" ${attr} ${off ? "disabled" : ""} ${label ? `aria-label="${esc(label)}"` : ""}>${text}</button>`;
const tick = (attr, on, text) => `<label class="pk-tick"><input type="checkbox" ${attr} ${on ? "checked" : ""}> ${text}</label>`;
const dollars = (attr, val, label) => `<div class="money-in"><span>$</span><input class="inp" type="number" min="0" step="1" inputmode="numeric" ${attr} value="${val}" aria-label="${esc(label)}"></div>`;

function pkCard(p, i, list) {
  const f = k => `data-pf="${esc(p.id)}|${k}"`, id = "pk-" + p.id;
  return `<article class="pk${p.off ? " off" : ""}" data-pk="${esc(p.id)}">
    <div class="pk-head">
      <div class="field"><label for="${id}-n">Package name</label><input class="inp pk-name" id="${id}-n" ${f("name")} value="${esc(p.name)}" placeholder="Premier" maxlength="60"></div>
      <div class="field"><label for="${id}-t">Short tag (optional)</label><input class="inp" id="${id}-t" ${f("tag")} value="${esc(p.tag)}" placeholder="Maintenance clean" maxlength="60"></div>
      <div class="field"><label for="${id}-c">Category</label><select id="${id}-c" ${f("cat")}>${PK.categories.map(c => `<option value="${esc(c.id)}" ${c.id === p.cat ? "selected" : ""}>${esc(c.name || "New category")}</option>`).join("")}</select></div>
    </div>
    <div class="pk-body">
      <div class="field"><label for="${id}-l">What's included, one per line</label><textarea id="${id}-l" ${f("lines")} rows="${Math.max(5, p.lines.length + 1)}" placeholder="3 step wash&#10;Clay&#10;6 month sealant">${esc(p.lines.join("\n"))}</textarea></div>
      <div class="pk-side">
        <div class="pk-prices">${SIZES.map(z => `<div class="field"><span class="flabel">${z.name}</span>${dollars(`data-pp="${esc(p.id)}|${z.id}"`, p.prices[z.id], p.name + ", " + z.name + " price")}</div>`).join("")}</div>
        <p class="note" style="margin:0">A price of 0 shows as "Quote".</p>
        <div class="field"><label for="${id}-o">Note under the list (optional)</label><input class="inp" id="${id}-o" ${f("note")} value="${esc(p.note)}" placeholder="Anything customers should know" maxlength="300"></div>
        <div>${tick(`data-pshow="${esc(p.id)}"`, !p.off, "Show on the website")}${tick(`data-pick="${esc(p.id)}"`, p.pick, "Highlight as most picked")}</div>
      </div>
    </div>
    <div class="pk-tools">${btnSm(`data-pmove="${esc(p.id)}|-1"`, "↑", i === 0, "Move " + p.name + " earlier")}${btnSm(`data-pmove="${esc(p.id)}|1"`, "↓", i === list.length - 1, "Move " + p.name + " later")}
      ${btnSm(`data-pcopy="${esc(p.id)}"`, "Duplicate")}<span class="spacer"></span>${btnSm(`data-pdel="${esc(p.id)}"`, "Remove package")}</div>
  </article>`;
}
function pkAddon(a, i) {
  const f = k => `data-af="${esc(a.id)}|${k}"`, id = "ad-" + a.id;
  return `<article class="pk${a.off ? " off" : ""}" data-ad="${esc(a.id)}">
    <div class="ad-head">
      <div class="field"><label for="${id}-n">Add-on name</label><input class="inp pk-name" id="${id}-n" ${f("name")} value="${esc(a.name)}" placeholder="Engine bay" maxlength="60"></div>
      <div class="field"><span class="flabel">Price</span>${dollars(f("price"), a.price, a.name + " price")}</div>
      <div class="field"><label for="${id}-i">Details (optional)</label><input class="inp" id="${id}-i" ${f("info")} value="${esc(a.info)}" placeholder="Anything customers should know" maxlength="200"></div>
    </div>
    <div class="ad-opts">
      <div class="field"><span class="flabel">Offer it with (none ticked = everything)</span><div class="checks">${PK.categories.map(c => `<label><input type="checkbox" data-acat="${esc(a.id)}|${esc(c.id)}" ${a.cats.includes(c.id) ? "checked" : ""}> ${esc(c.name || "New category")}</label>`).join("")}</div></div>
      <div class="field"><label for="${id}-g">Pick-one group (optional)</label><input class="inp" id="${id}-g" ${f("group")} value="${esc(a.group)}" placeholder="Leave blank for none" maxlength="40"></div>
    </div>
    <div>${tick(`data-ashow="${esc(a.id)}"`, !a.off, "Show on the website")}${tick(`data-afrom="${esc(a.id)}"`, a.from, 'Price varies (shows "from")')}</div>
    <div class="pk-tools">${btnSm(`data-amove="${esc(a.id)}|-1"`, "↑", i === 0, "Move " + a.name + " earlier")}${btnSm(`data-amove="${esc(a.id)}|1"`, "↓", i === PK.addons.length - 1, "Move " + a.name + " later")}<span class="spacer"></span>${btnSm(`data-adel="${esc(a.id)}"`, "Remove add-on")}</div>
  </article>`;
}
function pkDraw() {
  if (pkTab !== "addons" && !pkCat()) pkTab = PK.categories.length ? PK.categories[0].id : "addons";
  $("#pkTabs").innerHTML = PK.categories.map(c => `<button type="button" data-ptab="${esc(c.id)}" aria-pressed="${c.id === pkTab}">${esc(c.name || "New category")}</button>`).join("") +
    `<button type="button" data-ptab="addons" aria-pressed="${pkTab === "addons"}">Add-ons</button><button type="button" data-cat-add class="lime">+ Category</button>`;
  if (pkTab === "addons") {
    $("#pkCat").innerHTML = `<p class="muted" style="margin:0">Extras customers can add to a package when they book. Add-ons in the same pick-one group can't be picked together, like 3 year or 5 year ceramic.</p>`;
    $("#pkList").innerHTML = (PK.addons.map(pkAddon).join("") || `<div class="empty">No add-ons yet.</div>`) + `<button type="button" class="btn btn-lime" data-addon-add>+ Add an add-on</button>`;
    return;
  }
  const c = pkCat(), i = PK.categories.indexOf(c), list = PK.packages.filter(p => p.cat === c.id);
  $("#pkCat").innerHTML = `<div class="cat-row">
      <div class="field"><label for="cat-n">Category name</label><input class="inp" id="cat-n" data-cf="name" value="${esc(c.name)}" placeholder="Full Detail" maxlength="60"></div>
      <div class="field"><label for="cat-s">These jobs cover</label><select id="cat-s" data-cf="side">${Object.entries(Catalog.SIDES).map(([k, v]) => `<option value="${k}" ${k === c.side ? "selected" : ""}>${v}</option>`).join("")}</select></div>
      <div class="row">${btnSm(`data-cmove="-1"`, "←", i === 0, "Move category left")}${btnSm(`data-cmove="1"`, "→", i === PK.categories.length - 1, "Move category right")}${btnSm("data-cdel", "Remove category", PK.categories.length < 2)}</div>
    </div>`;
  $("#pkList").innerHTML = (list.map(pkCard).join("") || `<div class="empty">No packages here yet. The category stays off the website until it has one.</div>`) + `<button type="button" class="btn btn-lime" data-pk-add>+ Add a package</button>`;
}
// A background refresh (a new booking came in) must not wipe what's being typed
RENDER.packages = function () { if (PK && pkDirty) return; PK = Catalog.copy(CATALOG); pkDraw(); pkStatus(""); };

const pkEdit = e => {
  const t = e.target, d = t.dataset; if (!t.closest("#packages")) return;
  if (d.pf) { const [id, k] = d.pf.split("|"), p = pkPkg(id); if (k === "lines") p.lines = t.value.split("\n"); else p[k] = t.value; if (k === "cat" && e.type === "change") { p.pick = false; pkDraw(); } }
  else if (d.pp) { const [id, z] = d.pp.split("|"); pkPkg(id).prices[z] = t.value; }
  else if (d.af) { const [id, k] = d.af.split("|"); pkAdd(id)[k] = t.value; }
  else if (d.cf) { pkCat()[d.cf] = t.value; if (d.cf === "name") $(`[data-ptab="${CSS.escape(pkTab)}"]`).textContent = t.value || "New category"; }
  else if (e.type !== "change") return;
  else if (d.pshow) { pkPkg(d.pshow).off = !t.checked; t.closest(".pk").classList.toggle("off", !t.checked); }
  else if (d.pick) { const p = pkPkg(d.pick); PK.packages.forEach(x => { if (x.cat === p.cat) x.pick = x === p && t.checked; }); $$("[data-pick]").forEach(x => (x.checked = !!pkPkg(x.dataset.pick).pick)); }
  else if (d.ashow) { pkAdd(d.ashow).off = !t.checked; t.closest(".pk").classList.toggle("off", !t.checked); }
  else if (d.afrom) pkAdd(d.afrom).from = t.checked;
  else if (d.acat) { const [id, c] = d.acat.split("|"), a = pkAdd(id); a.cats = t.checked ? [...a.cats, c] : a.cats.filter(x => x !== c); }
  else return;
  pkTouch();
};
document.addEventListener("input", pkEdit);
document.addEventListener("change", pkEdit);

// Destructive buttons ask once more
function pkArmed(b, ask) {
  if (b.dataset.armed) return true;
  const was = b.textContent; b.dataset.armed = 1; b.textContent = ask;
  setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = was; } }, 4000);
  return false;
}
function pkSwap(all, item, dir, same = () => true) {
  const list = all.filter(same), other = list[list.indexOf(item) + dir]; if (!other) return;
  const a = all.indexOf(item), b = all.indexOf(other); [all[a], all[b]] = [all[b], all[a]];
}
const pkShow = sel => { const el = $(sel); if (el) { el.scrollIntoView({ block: "center" }); el.focus(); } };
$("#packages").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.ptab) { pkTab = d.ptab; return pkDraw(); }
  if ("pkSave" in d) return pkSave(b);
  if ("pkUndo" in d) { pkDirty = false; return RENDER.packages(); }
  if ("pkReset" in d) { if (!pkArmed(b, "Tap again: replaces everything here")) return; delete b.dataset.armed; b.textContent = "Put back the December 2026 menu"; PK = Catalog.copy(Catalog.DEFAULT); PK = Catalog.clean(PK); }
  else if ("catAdd" in d) { const id = pkId("c"); PK.categories.push({ id, name: "", side: "full" }); pkTab = id; pkTouch(); pkDraw(); return pkShow("#cat-n"); }
  else if (d.cmove) pkSwap(PK.categories, pkCat(), +d.cmove);
  else if ("cdel" in d) {
    const n = PK.packages.filter(p => p.cat === pkTab).length;
    if (!pkArmed(b, n ? `Tap again: removes ${n} package${n === 1 ? "" : "s"} too` : "Tap again to remove")) return;
    PK.packages = PK.packages.filter(p => p.cat !== pkTab); PK.categories = PK.categories.filter(c => c.id !== pkTab);
    // An add-on offered only here would turn into "offered with everything": hide it instead
    PK.addons.forEach(a => { if (a.cats.length && a.cats.every(c => c === pkTab)) a.off = true; a.cats = a.cats.filter(c => c !== pkTab); });
  }
  else if ("pkAdd" in d) { const id = pkId("p"); PK.packages.push({ id, cat: pkTab, name: "", tag: "", pick: false, off: false, lines: [], note: "", prices: { sedan: 0, mid: 0, suv: 0 } }); pkTouch(); pkDraw(); return pkShow(`[data-pf="${id}|name"]`); }
  else if (d.pmove) { const [id, dir] = d.pmove.split("|"), p = pkPkg(id); pkSwap(PK.packages, p, +dir, x => x.cat === p.cat); }
  else if (d.pcopy) { const p = pkPkg(d.pcopy), id = pkId("p"); PK.packages.splice(PK.packages.indexOf(p) + 1, 0, { ...Catalog.copy(p), id, name: p.name + " copy", pick: false }); pkTouch(); pkDraw(); return pkShow(`[data-pf="${id}|name"]`); }
  else if (d.pdel) { if (!pkArmed(b, "Tap again to remove")) return; PK.packages = PK.packages.filter(p => p.id !== d.pdel); }
  else if ("addonAdd" in d) { const id = pkId("a"); PK.addons.push({ id, name: "", price: 0, from: false, info: "", cats: [], group: "", off: false }); pkTouch(); pkDraw(); return pkShow(`[data-af="${id}|name"]`); }
  else if (d.amove) { const [id, dir] = d.amove.split("|"); pkSwap(PK.addons, pkAdd(id), +dir); }
  else if (d.adel) { if (!pkArmed(b, "Tap again to remove")) return; PK.addons = PK.addons.filter(a => a.id !== d.adel); }
  else return;
  pkTouch(); pkDraw();
});

async function pkSave(btn) {
  const stop = (tab, msg) => { pkTab = tab; pkDraw(); pkStatus(msg); };
  if (!DB.ready) return pkStatus("Run the December database update first.");
  const blank = s => !String(s || "").trim();
  const c = PK.categories.find(x => blank(x.name)); if (c) return stop(c.id, "Give this category a name.");
  const p = PK.packages.find(x => blank(x.name)); if (p) return stop(p.cat, "Every package needs a name.");
  const a = PK.addons.find(x => blank(x.name)); if (a) return stop("addons", "Every add-on needs a name.");
  const empty = PK.packages.find(x => x.lines.every(blank)); if (empty) return stop(empty.cat, `Add at least one line to what ${empty.name} includes.`);
  const twin = PK.packages.find((x, i) => PK.packages.some((y, j) => j < i && y.cat === x.cat && y.name.trim().toLowerCase() === x.name.trim().toLowerCase())); if (twin) return stop(twin.cat, `Two packages here are called ${twin.name}.`);
  if (!PK.packages.some(x => !x.off)) return pkStatus("Keep at least one package showing on the website.");
  const list = Catalog.clean(PK), before = DB.settings.catalog;
  btn.disabled = true; pkStatus("Saving…");
  const ok = await saveSetting("catalog", list);
  btn.disabled = false;
  if (!ok) { DB.settings.catalog = before; return pkStatus("Couldn't save. Check your connection and try again."); }
  CATALOG = list; pkDirty = false; renderAll();
  pkStatus("Saved. The website shows it within a minute.");
}
addEventListener("beforeunload", e => { if (pkDirty) e.preventDefault(); });
