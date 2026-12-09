/* Prices tab: package prices by vehicle size, exterior and interior. Saved to settings "prices";
   the public booking page reads them through /api/prices. Appointments already booked keep their price. */
const PRICE_PKGS = ["mini", "plus", "premium"];
const PRICE_DEFAULTS = JSON.parse(JSON.stringify(PRICES));
// Merge saved prices over the built-in ones (keeps any missing cells)
function applyPrices(saved) {
  if (!saved) return;
  SIZES.forEach(({ id: z }) => PRICE_PKGS.forEach(k => {
    const v = saved[z] && saved[z][k];
    if (Array.isArray(v) && v.length === 2 && v.every(n => +n >= 0)) PRICES[z][k] = v.map(Number);
  }));
}
RENDER.prices = function renderPrices() {
  applyPrices(DB.settings.prices);
  const cell = (z, k, side) => `<div class="money-in"><span>$</span><input class="inp" type="number" min="0" step="1" inputmode="numeric" name="p_${z}_${k}_${side}" value="${PRICES[z][k][side === "e" ? 0 : 1]}" aria-label="${PKG_NAMES[k]}, ${z}, ${side === "e" ? "exterior" : "interior"}"></div>`;
  $("#priceForm").innerHTML = `<div class="pgrid">${SIZES.map(z => `<div class="pbox"><h4>${z.name}</h4>
      <table class="ptable"><thead><tr><th></th><th>Exterior</th><th>Interior</th><th class="num">Full</th></tr></thead><tbody>
      ${PRICE_PKGS.map(k => `<tr><td><b>${PKG_NAMES[k]}</b></td><td>${cell(z.id, k, "e")}</td><td>${cell(z.id, k, "i")}</td><td class="num" data-full="${z.id}_${k}">$${PRICES[z.id][k][0] + PRICES[z.id][k][1]}</td></tr>`).join("")}
      </tbody></table></div>`).join("")}</div>
    <div class="row price-foot">
      <button type="button" class="linkbtn" data-price-reset>Put back the original prices</button>
      <div class="row"><span class="note" id="priceMsg"></span><button class="btn btn-lime">Save prices</button></div>
    </div>`;
};
function readPrices() {
  const f = $("#priceForm"), out = {};
  SIZES.forEach(({ id: z }) => { out[z] = {}; PRICE_PKGS.forEach(k => { out[z][k] = ["e", "i"].map(s => Math.max(0, Math.round(+f[`p_${z}_${k}_${s}`].value || 0))); }); });
  return out;
}
document.addEventListener("input", e => {
  if (!e.target.closest("#priceForm")) return;
  const p = readPrices();
  SIZES.forEach(({ id: z }) => PRICE_PKGS.forEach(k => { const c = $(`[data-full="${z}_${k}"]`); if (c) c.textContent = "$" + (p[z][k][0] + p[z][k][1]); }));
  $("#priceMsg").textContent = "Not saved yet";
});
document.addEventListener("click", e => {
  if (!e.target.closest("[data-price-reset]")) return;
  const f = $("#priceForm");
  SIZES.forEach(({ id: z }) => PRICE_PKGS.forEach(k => ["e", "i"].forEach((s, n) => (f[`p_${z}_${k}_${s}`].value = PRICE_DEFAULTS[z][k][n]))));
  f.dispatchEvent(new Event("input", { bubbles: true }));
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
