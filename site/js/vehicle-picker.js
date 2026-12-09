/* Year / make / model / trim picker backed by /api/vehicles (EPA + NHTSA data).
   VehiclePicker.mount(el, { value, onChange, vin, prefix })
   value / onChange(v): { year, make, model, trim, size, specs, label }
   - Falls back to a plain text box if the vehicle data can't be reached, or if the customer taps "Type it instead".
   - vin: true adds a VIN box that fills everything in (staff page). */
(function () {
  const cache = new Map();
  const api = (params) => {
    const key = new URLSearchParams(params).toString();
    if (!cache.has(key)) cache.set(key, fetch("/api/vehicles?" + key).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(d => d.data)
      .catch(e => { cache.delete(key); throw e; }));
    return cache.get(key);
  };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const THIS_YEAR = new Date().getFullYear();
  const YEARS = Array.from({ length: THIS_YEAR + 2 - 1984 }, (_, i) => THIS_YEAR + 1 - i);
  const SIZE_NAME = { sedan: "Sedan", mid: "Mid Size", suv: "SUV / Truck / 3rd Row" };

  function label(v) {
    if (!v) return "";
    if (v.label && !v.make) return v.label;
    return [v.year, v.make, v.model].filter(Boolean).join(" ");
  }
  function specLine(s) {
    if (!s) return "";
    const bits = [s.engine, s.drive, s.body || s.class, s.fuel && !/regular/i.test(s.fuel) ? s.fuel : null, s.mpg_comb ? s.mpg_comb + " mpg" : null];
    return bits.filter(Boolean).join(" · ");
  }

  function mount(el, opts = {}) {
    const p = opts.prefix || "vp";
    let v = Object.assign({}, opts.value || {});
    let mode = v.label && !v.make ? "text" : "pick";
    let makes = [], models = [], trims = [], busy = "", err = "";
    const emit = () => { v.label = label(v); opts.onChange && opts.onChange(Object.assign({}, v)); };

    function render() {
      const sel = (name, lab, list, cur, ph, disabled) => `<div class="field"><label for="${p}-${name}">${lab}</label>
        <select id="${p}-${name}" name="${p}-${name}" data-vp="${name}" ${disabled ? "disabled" : ""}>
          <option value="" data-ph>${ph}</option>${list.map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(cur ?? "") ? "selected" : ""}>${esc(o.text)}</option>`).join("")}
        </select></div>`;
      if (mode === "text") {
        el.innerHTML = `<div class="vp vp-text"><div class="field full"><label for="${p}-label">Year, make &amp; model</label>
          <input id="${p}-label" name="${p}-label" data-vp="label" value="${esc(v.label || "")}" placeholder="2021 Toyota Tacoma" autocomplete="off"></div>
          <button type="button" class="vp-link" data-vp-mode="pick">Pick from the list instead</button></div>`;
        return;
      }
      const makeOther = v.make && makes.length && !makes.some(m => m === v.make);
      el.innerHTML = `<div class="vp">
        ${opts.vin ? `<div class="field full vp-vin"><label for="${p}-vin">VIN (optional, fills in the rest)</label><div class="vp-row"><input id="${p}-vin" name="${p}-vin" data-vp="vin" maxlength="17" value="${esc(v.vin || "")}" autocomplete="off" spellcheck="false" style="text-transform:uppercase"><button type="button" class="btn btn-sm" data-vp-decode="1">Look up</button></div></div>` : ""}
        <div class="vp-grid">
          ${sel("year", "Year", YEARS.map(y => ({ value: y, text: y })), v.year, "Year")}
          ${sel("make", "Make", (makeOther ? [v.make, ...makes] : makes).map(m => ({ value: m, text: m })), v.make, v.year ? (busy === "make" ? "Loading…" : "Make") : "Pick a year first", !v.year || !makes.length)}
          ${sel("model", "Model", models.map(m => ({ value: m.name, text: m.name })).concat(v.model && !models.some(m => m.name === v.model) ? [{ value: v.model, text: v.model }] : []), v.model, v.make ? (busy === "model" ? "Loading…" : "Model") : "Pick a make first", !v.make || (!models.length && !v.model))}
        </div>
        ${trims.length ? sel("trim", "Engine / trim (optional)", trims.map(t => ({ value: t.id, text: t.label })), v.specs && v.specs.epa_id, busy === "trim" ? "Loading…" : "Pick one for exact specs") : ""}
        ${v.specs && specLine(v.specs) ? `<p class="vp-specs">${esc(specLine(v.specs))}</p>` : ""}
        ${err ? `<p class="vp-err">${esc(err)}</p>` : ""}
        <button type="button" class="vp-link" data-vp-mode="text">Can't find it? Type it instead</button>
      </div>`;
    }

    async function loadMakes() {
      makes = []; busy = "make"; render();
      try { makes = await api({ op: "makes", year: v.year }); err = ""; }
      catch (e) { mode = "text"; err = ""; }
      busy = ""; render();
    }
    async function loadModels() {
      models = []; busy = "model"; render();
      try { models = await api({ op: "models", year: v.year, make: v.make }); err = models.length ? "" : "No models listed for that year. Type it instead below."; }
      catch (e) { err = "Couldn't load models just now. You can type it instead."; }
      busy = ""; render();
    }
    async function loadTrims() {
      trims = []; if (!v.model) return render();
      busy = "trim"; render();
      try { trims = await api({ op: "trims", year: v.year, make: v.make, model: v.model }); } catch (e) { trims = []; }
      if (trims.length === 1 && !(v.specs && v.specs.epa_id)) { busy = ""; return pickTrim(trims[0].id); }
      busy = ""; render();
    }
    async function pickTrim(id) {
      if (!id) { v.trim = null; v.specs = {}; emit(); return render(); }
      try {
        const d = await api({ op: "specs", id });
        if (d) { v.specs = d.specs; v.trim = ((trims.find(t => t.id === id) || {}).label || d.trim || "").split(" · ").pop(); if (d.size) v.size = d.size; }
      } catch (e) {}
      emit(); render();
    }

    el.addEventListener("change", e => {
      const k = e.target.dataset.vp; if (!k || k === "label" || k === "vin") return;
      const val = e.target.value;
      if (k === "year") { v = { year: +val || null }; models = []; trims = []; emit(); if (v.year) loadMakes(); else render(); }
      else if (k === "make") { v = { year: v.year, make: val || null }; trims = []; emit(); if (val) loadModels(); else render(); }
      else if (k === "model") {
        const m = models.find(x => x.name === val);
        v = { year: v.year, make: v.make, model: val || null, size: m && m.size || null, specs: {} }; emit(); loadTrims();
      } else if (k === "trim") pickTrim(val);
    });
    el.addEventListener("input", e => {
      if (e.target.dataset.vp === "label") { v = { label: e.target.value }; emit(); }
      if (e.target.dataset.vp === "vin") v.vin = e.target.value.trim().toUpperCase();
    });
    el.addEventListener("click", async e => {
      const b = e.target.closest("button"); if (!b || !el.contains(b)) return;
      if (b.dataset.vpMode) { e.stopPropagation(); mode = b.dataset.vpMode; if (mode === "text") v = { label: label(v) }; else { v = {}; } emit(); render(); if (mode === "pick" && !makes.length) render(); return; }
      if (b.dataset.vpDecode) {
        e.stopPropagation();
        const code = (v.vin || "").replace(/[^A-Za-z0-9]/g, "");
        if (code.length !== 17) { err = "A VIN is 17 letters and numbers."; return render(); }
        b.disabled = true; b.textContent = "Looking…";
        try {
          const d = await api({ op: "vin", vin: code });
          if (!d) throw 0;
          v = { year: d.year, make: d.make, model: d.model, trim: d.trim, size: d.size, specs: d.specs, vin: code }; err = "";
          if (v.year) { try { makes = await api({ op: "makes", year: v.year }); models = await api({ op: "models", year: v.year, make: v.make }); } catch (x) {} }
          emit();
        } catch (x) { err = "Couldn't read that VIN. Check it and try again."; }
        render();
      }
    });

    // restore a saved pick
    render();
    if (mode === "pick" && v.year) {
      (async () => {
        try { makes = await api({ op: "makes", year: v.year }); } catch (e) { mode = "text"; v = { label: label(v) }; return render(); }
        if (v.make) { try { models = await api({ op: "models", year: v.year, make: v.make }); } catch (e) {} }
        if (v.model) { try { trims = await api({ op: "trims", year: v.year, make: v.make, model: v.model }); } catch (e) {} }
        render();
      })();
    }
    return { get value() { return Object.assign({}, v, { label: label(v) }); } };
  }

  window.VehiclePicker = { mount, label, specLine, SIZE_NAME };
})();
