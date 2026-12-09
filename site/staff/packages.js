/* Packages tab: Christopher adds, renames, reorders and removes packages, edits what each one includes
   (exterior and interior lines) and its prices by vehicle size: exterior, interior and full detail.
   Saved to settings "packages" as [{ id, name, tag, pick, ext: [...], int: [...], prices: { size: [ext, int] or [ext, int, full] } }].
   The public site reads them through /api/prices. Appointments already booked keep their package name and price. */
let PK = null;          // the copy being edited
let pkDirty = false;
const pkCopy = () => JSON.parse(JSON.stringify(PACKAGES));
const pkFull = p => (p[2] != null ? p[2] : p[0] + p[1]);
const SIDE_LABEL = { ext: "Exterior includes", int: "Interior includes" };

RENDER.packages = function renderPackagesTab() {
  if (!PK || !pkDirty) PK = pkCopy();
  const priceRow = (p, z) => {
    const v = p.prices[z.id] || [0, 0], f = pkFull(v), linked = v[2] == null || f === v[0] + v[1];
    const cell = (side, val, extra = "") => `<div class="money-in${side === "f" ? " full-in" : ""}"><span>$</span><input class="inp" type="number" min="0" step="1" inputmode="numeric" data-pp="${p.id}|${z.id}|${side}" value="${val}" aria-label="${esc(p.name)}, ${z.name}, ${{ e: "exterior", i: "interior", f: "full detail" }[side]}" ${extra}></div>`;
    return `<tr><td><b>${z.name}</b></td><td>${cell("e", v[0])}</td><td>${cell("i", v[1])}</td>
      <td>${cell("f", f, `data-linked="${linked}"`)}<small class="psum" data-sum="${p.id}|${z.id}">${linked ? "" : "Separately $" + (v[0] + v[1])}</small></td></tr>`;
  };
  const lines = (p, side) => `<div class="pk-lines"><h5>${SIDE_LABEL[side]}</h5>
    <ol>${p[side].map((t, n) => `<li><input class="inp" data-line="${p.id}|${side}|${n}" value="${esc(t)}" placeholder="What's included" aria-label="${esc(p.name)}, ${SIDE_LABEL[side].toLowerCase()} line ${n + 1}">
      <button type="button" class="iconbtn" data-line-del="${p.id}|${side}|${n}" aria-label="Remove this line" title="Remove this line">×</button></li>`).join("")}</ol>
    ${p[side].length ? "" : `<p class="note" style="margin:0 0 8px">Nothing listed. ${side === "int" ? "Leave it empty if this package is exterior only." : ""}</p>`}
    <button type="button" class="linkbtn" data-line-add="${p.id}|${side}">+ Add a line</button></div>`;
  $("#pkList").innerHTML = PK.map((p, i) => `<article class="pk" data-pk="${p.id}">
      <div class="pk-head">
        <div class="field"><label>Package name</label><input class="inp pk-name" data-pf="${p.id}|name" value="${esc(p.name)}" placeholder="Mini" maxlength="30"></div>
        <div class="field"><label>Short tag</label><input class="inp" data-pf="${p.id}|tag" value="${esc(p.tag || "")}" placeholder="Maintenance" maxlength="30"></div>
        <label class="pk-pick"><input type="checkbox" data-pick="${p.id}" ${p.pick ? "checked" : ""}> Highlight as most picked</label>
        <div class="pk-tools">
          <button type="button" class="btn btn-sm" data-pk-move="${p.id}|-1" ${i === 0 ? "disabled" : ""} aria-label="Move ${esc(p.name)} left">←</button>
          <button type="button" class="btn btn-sm" data-pk-move="${p.id}|1" ${i === PK.length - 1 ? "disabled" : ""} aria-label="Move ${esc(p.name)} right">→</button>
          <button type="button" class="btn btn-sm" data-pk-del="${p.id}">Remove package</button>
        </div>
      </div>
      <div class="pk-body">${lines(p, "ext")}${lines(p, "int")}
        <div class="pk-prices"><h5>Prices</h5><table class="ptable"><thead><tr><th></th><th>Exterior</th><th>Interior</th><th>Full</th></tr></thead><tbody>
          ${SIZES.map(z => priceRow(p, z)).join("")}</tbody></table></div>
      </div>
    </article>`).join("") || `<div class="empty">No packages. Add one below, or put back the originals.</div>`;
  $("#pkMsg").textContent = pkDirty ? "Not saved yet" : "";
};

const pkFind = id => PK.find(p => p.id === id);
const pkTouch = () => { pkDirty = true; $("#pkMsg").textContent = "Not saved yet"; };
function pkSyncFull(id, z, editedFull) {
  const p = pkFind(id), inp = s => $(`[data-pp="${id}|${z}|${s}"]`), full = inp("f");
  const e = Math.max(0, Math.round(+inp("e").value || 0)), i = Math.max(0, Math.round(+inp("i").value || 0));
  if (editedFull) full.dataset.linked = String(full.value === "" || Math.round(+full.value) === e + i);
  const linked = full.dataset.linked === "true";
  if (linked) full.value = e + i;
  p.prices[z] = linked ? [e, i] : [e, i, Math.max(0, Math.round(+full.value || 0))];
  const s = $(`[data-sum="${id}|${z}"]`); if (s) s.textContent = linked ? "" : "Separately $" + (e + i);
}
document.addEventListener("input", e => {
  if (!e.target.closest("#pkList")) return;
  const t = e.target;
  if (t.dataset.pp) { const [id, z, side] = t.dataset.pp.split("|"); pkSyncFull(id, z, side === "f"); }
  else if (t.dataset.pf) { const [id, k] = t.dataset.pf.split("|"); pkFind(id)[k] = t.value; }
  else if (t.dataset.line) { const [id, side, n] = t.dataset.line.split("|"); pkFind(id)[side][+n] = t.value; }
  else if (t.dataset.pick) return;
  pkTouch();
});
document.addEventListener("change", e => {
  const t = e.target; if (!t.closest("#pkList") || !t.dataset.pick) return;
  PK.forEach(p => (p.pick = p.id === t.dataset.pick && t.checked)); pkTouch(); RENDER.packages();
});
document.addEventListener("click", e => {
  if (!e.target.closest("#packages")) return;
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.lineAdd) {
    const [id, side] = d.lineAdd.split("|"); pkFind(id)[side].push(""); pkTouch(); RENDER.packages();
    const ins = $$(`[data-line^="${id}|${side}|"]`); if (ins.length) ins[ins.length - 1].focus();
  } else if (d.lineDel) {
    const [id, side, n] = d.lineDel.split("|"); pkFind(id)[side].splice(+n, 1); pkTouch(); RENDER.packages();
  } else if (d.pkMove) {
    const [id, dir] = d.pkMove.split("|"), i = PK.findIndex(p => p.id === id), j = i + +dir;
    if (j < 0 || j >= PK.length) return; [PK[i], PK[j]] = [PK[j], PK[i]]; pkTouch(); RENDER.packages();
  } else if (d.pkDel) {
    if (!d.armed) { d.armed = 1; b.textContent = "Tap again to remove"; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = "Remove package"; } }, 4000); return; }
    PK = PK.filter(p => p.id !== d.pkDel); pkTouch(); RENDER.packages();
  } else if ("pkAdd" in d) {
    const id = "p" + Date.now().toString(36);
    PK.push({ id, name: "", tag: "", ext: [""], int: [], prices: Object.fromEntries(SIZES.map(z => [z.id, [0, 0]])) });
    pkTouch(); RENDER.packages(); const n = $(`[data-pf="${id}|name"]`); if (n) { n.scrollIntoView({ block: "center" }); n.focus(); }
  } else if ("pkReset" in d) {
    if (!d.armed) { d.armed = 1; b.textContent = "Tap again: put back Mini, Plus and Premium as they were"; return; }
    delete d.armed; b.textContent = "Put back the original packages";
    PK = JSON.parse(JSON.stringify(DEFAULT_PACKAGES)); pkTouch(); RENDER.packages();
  } else if ("pkUndo" in d) {
    pkDirty = false; PK = null; RENDER.packages();
  } else if ("pkSave" in d) pkSave();
});
async function pkSave() {
  const msg = $("#pkMsg");
  if (!DB.ready) return (msg.textContent = "Run the December database update first.");
  const list = PK.map(p => ({ ...p, name: String(p.name || "").trim(), tag: String(p.tag || "").trim(),
    ext: p.ext.map(t => String(t).trim()).filter(Boolean), int: p.int.map(t => String(t).trim()).filter(Boolean) }));
  if (!list.length) return (msg.textContent = "Keep at least one package.");
  const unnamed = list.find(p => !p.name); if (unnamed) return (msg.textContent = "Every package needs a name.");
  const names = list.map(p => p.name.toLowerCase()); if (new Set(names).size !== names.length) return (msg.textContent = "Two packages have the same name.");
  if (list.some(p => !p.ext.length && !p.int.length)) return (msg.textContent = "Each package needs at least one line saying what's included.");
  list.forEach(p => { if (!p.pick) delete p.pick; });
  msg.textContent = "Saving…";
  const ok = await saveSetting("packages", list);
  if (!ok) return (msg.textContent = "Couldn't save. Check your connection and try again.");
  applyPackages(list); pkDirty = false; PK = null; renderAll();
  $("#pkMsg").textContent = "Saved. The website shows the new packages within a minute.";
}
