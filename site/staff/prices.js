/* Prices tab: package prices by vehicle size: exterior, interior and full detail. Saved to settings "prices"
   as { size: { pkg: [exterior, interior, full] } }; the public booking page reads them through /api/prices.
   Full starts as exterior + interior and follows them until it's edited on its own.
   Appointments already booked keep their price. */
const PRICE_PKGS = ["mini", "plus", "premium"];
const PRICE_DEFAULTS = JSON.parse(JSON.stringify(PRICES));
// Merge saved prices over the built-in ones (keeps any missing cells). [e, i] or [e, i, full].
function applyPrices(saved) {
  if (!saved) return;
  SIZES.forEach(({ id: z }) => PRICE_PKGS.forEach(k => {
    const v = saved[z] && saved[z][k];
    if (Array.isArray(v) && (v.length === 2 || v.length === 3) && v.every(n => +n >= 0)) PRICES[z][k] = v.map(Number);
  }));
}
const fullOf = p => (p[2] != null ? p[2] : p[0] + p[1]);
RENDER.prices = function renderPrices() {
  applyPrices(DB.settings.prices);
  const cell = (z, k, side, v, extra = "") => `<div class="money-in${side === "f" ? " full-in" : ""}"><span>$</span><input class="inp" type="number" min="0" step="1" inputmode="numeric" name="p_${z}_${k}_${side}" value="${v}" aria-label="${PKG_NAMES[k]}, ${z}, ${{ e: "exterior", i: "interior", f: "full detail" }[side]}" ${extra}></div>`;
  $("#priceForm").innerHTML = `<div class="pgrid">${SIZES.map(z => `<div class="pbox"><h4>${z.name}</h4>
      <table class="ptable"><thead><tr><th></th><th>Exterior</th><th>Interior</th><th>Full</th></tr></thead><tbody>
      ${PRICE_PKGS.map(k => { const p = PRICES[z.id][k], f = fullOf(p), linked = f === p[0] + p[1];
        return `<tr><td><b>${PKG_NAMES[k]}</b></td><td>${cell(z.id, k, "e", p[0])}</td><td>${cell(z.id, k, "i", p[1])}</td>
          <td>${cell(z.id, k, "f", f, `data-linked="${linked}"`)}<small class="psum" data-sum="${z.id}_${k}">${linked ? "" : "Separately $" + (p[0] + p[1])}</small></td></tr>`; }).join("")}
      </tbody></table></div>`).join("")}</div>
    <p class="note" style="margin:12px 0 0">Full is exterior plus interior until you type your own Full price, for example to give a discount for booking both.</p>
    <div class="row price-foot">
      <button type="button" class="linkbtn" data-price-reset>Put back the original prices</button>
      <div class="row"><span class="note" id="priceMsg"></span><button class="btn btn-lime">Save prices</button></div>
    </div>`;
};
const pInt = el => Math.max(0, Math.round(+el.value || 0));
function readPrices() {
  const f = $("#priceForm"), out = {};
  SIZES.forEach(({ id: z }) => { out[z] = {}; PRICE_PKGS.forEach(k => { out[z][k] = ["e", "i", "f"].map(s => pInt(f[`p_${z}_${k}_${s}`])); }); });
  return out;
}
function syncFull(z, k, editedFull) {
  const f = $("#priceForm"), e = pInt(f[`p_${z}_${k}_e`]), i = pInt(f[`p_${z}_${k}_i`]), full = f[`p_${z}_${k}_f`];
  if (editedFull) full.dataset.linked = String(full.value === "" || pInt(full) === e + i);
  if (full.dataset.linked === "true") full.value = e + i;
  const linked = full.dataset.linked === "true", s = $(`[data-sum="${z}_${k}"]`);
  if (s) s.textContent = linked ? "" : "Separately $" + (e + i);
}
document.addEventListener("input", e => {
  if (!e.target.closest("#priceForm")) return;
  const m = /^p_(\w+?)_(\w+)_([eif])$/.exec(e.target.name || "");
  if (m) syncFull(m[1], m[2], m[3] === "f");
  $("#priceMsg").textContent = "Not saved yet";
});
document.addEventListener("click", e => {
  if (!e.target.closest("[data-price-reset]")) return;
  const f = $("#priceForm");
  SIZES.forEach(({ id: z }) => PRICE_PKGS.forEach(k => {
    const d = PRICE_DEFAULTS[z][k]; f[`p_${z}_${k}_e`].value = d[0]; f[`p_${z}_${k}_i`].value = d[1];
    f[`p_${z}_${k}_f`].dataset.linked = "true"; syncFull(z, k, false);
  }));
  $("#priceMsg").textContent = "Not saved yet";
});
document.addEventListener("submit", async e => {
  if (e.target.id !== "priceForm") return;
  e.preventDefault();
  if (!DB.ready) return ($("#priceMsg").textContent = "Run the December database update first.");
  const p = readPrices(); $("#priceMsg").textContent = "Saving…";
  const ok = await saveSetting("prices", p);
  if (ok) { applyPrices(p); $("#priceMsg").textContent = "Saved. The booking page shows the new prices within a minute."; }
  else $("#priceMsg").textContent = "Couldn't save. Check your connection and try again.";
});
