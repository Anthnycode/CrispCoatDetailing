/* Analytics tab: income vs costs (chemicals from Inventory, fuel from the mileage log), per detail and per package. */
let anRange = "month", anPick = null;
segPick("#anRange", r => { anRange = r; anPick = null; RENDER.analytics(); });

function buckets() {
  const now = new Date(), out = [];
  if (anRange === "month") {
    for (let i = 11; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1), e = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      out.push({ s: dkey(d), e: dkey(e), label: d.toLocaleDateString("en-US", { month: "short" }), title: d.toLocaleDateString("en-US", { month: "long", year: "numeric" }) }); }
  } else {
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    for (let i = 11; i >= 0; i--) { const s = new Date(monday); s.setDate(s.getDate() - 7 * i); const e = new Date(s); e.setDate(e.getDate() + 6);
      out.push({ s: dkey(s), e: dkey(e), label: (s.getMonth() + 1) + "/" + s.getDate(), title: "Week of " + s.toLocaleDateString("en-US", { month: "short", day: "numeric" }) }); }
  }
  return out;
}

RENDER.analytics = function () {
  const done = DB.bookings.filter(b => b.status === "done");
  const fj = fuelByJob();
  const job = b => { const inc = value(b), chem = chemCost(b.ref), fu = fj.byRef[b.ref] || 0; return { b, inc, chem, fu, profit: inc - chem - fu }; };
  const jobs = done.map(job);
  const bs = buckets().map(k => {
    const js = jobs.filter(j => j.b.day >= k.s && j.b.day <= k.e);
    const loose = Object.entries(fj.loose).filter(([d]) => d >= k.s && d <= k.e).reduce((s, [, c]) => s + c, 0);
    const miles = DB.miles.filter(l => l.day >= k.s && l.day <= k.e).reduce((s, l) => s + +l.miles, 0);
    return { ...k, js, inc: js.reduce((s, j) => s + j.inc, 0), chem: js.reduce((s, j) => s + j.chem, 0), fuel: js.reduce((s, j) => s + j.fu, 0) + loose, miles };
  });
  const cur = anPick == null ? bs.length - 1 : anPick, sel = bs[cur];
  const max = Math.max(1, ...bs.map(b => Math.max(b.inc, b.chem + b.fuel)));
  const h = v => (v / max * 100).toFixed(1) + "%";
  $("#anChart").innerHTML = bs.map((b, i) => `<button class="col" type="button" data-bk="${i}" aria-pressed="${i === cur}" title="${esc(b.title)}: income ${money(b.inc)}, chemicals ${money2(b.chem)}, fuel ${money2(b.fuel)}">
      <span class="rev" style="height:${h(b.inc)}"></span>
      <span class="cost" style="height:${h(b.chem + b.fuel)}"><i class="c-chem" style="height:${b.chem + b.fuel ? (b.chem / (b.chem + b.fuel) * 100).toFixed(1) : 0}%"></i><i class="c-fuel" style="height:${b.chem + b.fuel ? (b.fuel / (b.chem + b.fuel) * 100).toFixed(1) : 0}%"></i></span>
    </button>`).join("");
  $("#anX").innerHTML = bs.map(b => `<span>${b.label}</span>`).join("");
  const costs = sel.chem + sel.fuel, profit = sel.inc - costs, n = sel.js.length;
  $("#anStats").innerHTML = [
    [sel.title + " income", money(sel.inc), true], ["Costs", money(costs) + `<small class="muted" style="font:600 13px var(--body);display:block">${money2(sel.chem)} chemicals · ${money2(sel.fuel)} fuel</small>`],
    ["Profit", money(profit) + (sel.inc ? `<small class="muted" style="font:600 13px var(--body);display:block">${Math.round(profit / sel.inc * 100)}% margin</small>` : "")],
    ["Per detail", n ? money(profit / n) : "$0", false, `${n} job${n === 1 ? "" : "s"} · avg profit`], ["Miles", num(sel.miles, 0)],
  ].map(([k, v, hi, sub]) => `<div class="stat ${hi ? "hi" : ""}"><small>${esc(sub || k)}</small><b>${v}</b></div>`).join("");
  renderLine(bs, cur); renderPies(sel);
  $("#anDetailsH").textContent = "Details · " + sel.title;
  $("#anRows").innerHTML = n ? sel.js.slice().reverse().map(j => `<tr>
      <td>${esc(dayLabel(j.b.day))}</td><td>${j.b.customer_id ? `<a href="#" data-open-cust="${esc(j.b.customer_id)}">${esc(j.b.name)}</a>` : esc(j.b.name)}<small>${esc(j.b.vehicle || "")}</small></td><td>${esc(j.b.service)}</td>
      <td class="num">${money(j.inc)}</td><td class="num">${money2(j.chem)}</td><td class="num">${money2(j.fu)}</td><td class="num ${j.profit >= 0 ? "pos" : "neg"}">${money(j.profit)}</td></tr>`).join("")
    : `<tr><td colspan="7" class="muted">No finished jobs in this ${anRange}. Mark appointments done to count them.</td></tr>`;
  const by = {};
  sel.js.forEach(j => { const k = pkgNameOf(j.b); const o = by[k] = by[k] || { n: 0, inc: 0, cost: 0 }; o.n++; o.inc += j.inc; o.cost += j.chem + j.fu; });
  const rowsP = Object.entries(by).sort((a, b) => b[1].inc - a[1].inc);
  $("#anPkg").innerHTML = rowsP.length ? rowsP.map(([k, o]) => `<tr><td>${esc(k)}</td><td class="num">${o.n}</td><td class="num">${money(o.inc)}</td><td class="num">${money2(o.cost / o.n)}</td><td class="num ${o.inc - o.cost >= 0 ? "pos" : "neg"}">${money((o.inc - o.cost) / o.n)}</td></tr>`).join("")
    : `<tr><td colspan="5" class="muted">Nothing yet.</td></tr>`;
};
RENDER.analytics.lazy = true;
$("#anChart").addEventListener("click", e => { const b = e.target.closest("[data-bk]"); if (b) { anPick = +b.dataset.bk; RENDER.analytics(); } });

/* ---------- line chart: income, profit and costs over the 12 periods ---------- */
function renderLine(bs, cur) {
  const W = 1000, H = 240, L = 56, R = 12, Tp = 14, B = 26;
  const series = [
    { k: "inc", color: "var(--lime)", v: b => b.inc },
    { k: "profit", color: "var(--text)", v: b => b.inc - b.chem - b.fuel },
    { k: "cost", color: "var(--warn)", v: b => b.chem + b.fuel, dash: "6 5" },
  ];
  const vals = bs.flatMap(b => series.map(s => s.v(b)));
  const lo = Math.min(0, ...vals), hiRaw = Math.max(1, ...vals);
  const step = Math.pow(10, Math.floor(Math.log10(hiRaw))) * (hiRaw / Math.pow(10, Math.floor(Math.log10(hiRaw))) > 5 ? 2 : hiRaw / Math.pow(10, Math.floor(Math.log10(hiRaw))) > 2 ? 1 : 0.5);
  const hi = Math.ceil(hiRaw / step) * step;
  const x = i => L + (i * (W - L - R)) / (bs.length - 1), y = v => Tp + (H - Tp - B) * (1 - (v - lo) / (hi - lo || 1));
  let grid = "";
  for (let v = 0; v <= hi + 1e-9; v += step) grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${money(v)}</text>`;
  if (lo < 0) grid += `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="var(--dim)"/>`;
  const xs = bs.map((b, i) => `<text x="${x(i)}" y="${H - 6}" text-anchor="middle"${i === cur ? ' style="fill:var(--text)"' : ""}>${esc(b.label)}</text>`).join("");
  const lines = series.map(s => `<polyline fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" ${s.dash ? `stroke-dasharray="${s.dash}"` : ""} points="${bs.map((b, i) => x(i) + "," + y(s.v(b))).join(" ")}"/>` +
    bs.map((b, i) => `<circle cx="${x(i)}" cy="${y(s.v(b))}" r="${i === cur ? 5 : 3}" fill="${s.color}"><title>${esc(b.title)}: ${s.k === "inc" ? "income" : s.k === "profit" ? "profit" : "costs"} ${money(s.v(b))}</title></circle>`).join("")).join("");
  const hl = `<rect x="${x(cur) - 14}" y="${Tp}" width="28" height="${H - Tp - B}" fill="var(--bg-3)"/>`;
  $("#anLine").className = "line";
  $("#anLine").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Income, profit and costs for the last 12 ${anRange === "month" ? "months" : "weeks"}">${hl}${grid}${xs}${lines}</svg>`;
}

/* ---------- pie charts for the picked period ---------- */
function donut(el, parts, center) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.v), 0);
  if (!total) { el.innerHTML = `<p class="muted" style="grid-column:1/-1;margin:0">No finished jobs in this period yet.</p>`; return; }
  const R = 70, C = 2 * Math.PI * R; let off = 0;
  const rings = parts.filter(p => p.v > 0).map(p => { const len = (p.v / total) * C, s = `<circle r="${R}" cx="85" cy="85" fill="none" stroke="${p.color}" stroke-width="26" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 85 85)"><title>${esc(p.name)}: ${money(p.v)}</title></circle>`; off += len; return s; }).join("");
  el.innerHTML = `<svg viewBox="0 0 170 170" role="img" aria-label="${esc(parts.map(p => p.name + " " + money(p.v)).join(", "))}"><circle r="${R}" cx="85" cy="85" fill="none" stroke="var(--bg-3)" stroke-width="26"/>${rings}
      <text x="85" y="82" text-anchor="middle" style="fill:var(--text);font:800 italic 26px var(--display)">${center[0]}</text><text x="85" y="102" text-anchor="middle" style="fill:var(--mute);font:600 11px var(--body);text-transform:uppercase;letter-spacing:.06em">${center[1]}</text></svg>
    <ul>${parts.map(p => `<li><i style="background:${p.color}"></i><span>${esc(p.name)}</span><b>${money(p.v)}</b><small>${Math.round((Math.max(0, p.v) / total) * 100)}%</small></li>`).join("")}</ul>`;
}
function renderPies(sel) {
  const profit = sel.inc - sel.chem - sel.fuel;
  $("#anPie1H").textContent = "Where the money goes · " + sel.title;
  donut($("#anPie1"), [
    { name: "Kept as profit", v: Math.max(0, profit), color: "var(--lime)" },
    { name: "Chemicals", v: sel.chem, color: "var(--warn)" },
    { name: "Fuel", v: sel.fuel, color: "#7fa7c9" },
  ], [money(sel.inc), "income"]);
  const by = {};
  sel.js.forEach(j => { const k = pkgNameOf(j.b); by[k] = (by[k] || 0) + j.inc; });
  const PAL = ["var(--lime)", "#7fa7c9", "#b48ee0", "#5fc9b5", "#e889b3", "#eef2ef", "var(--warn)", "#8b7bf0"];
  // Biggest first; past eight packages the rest share one slice so every color stays its own
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]), many = top.length > PAL.length;
  const parts = top.slice(0, many ? PAL.length - 1 : PAL.length).map(([name, v], i) => ({ name, v, color: PAL[i] }));
  if (many) parts.push({ name: "Everything else", v: top.slice(PAL.length - 1).reduce((s, [, v]) => s + v, 0), color: "#69736e" });
  $("#anPie2H").textContent = "Income by package · " + sel.title;
  donut($("#anPie2"), parts, [String(sel.js.length), sel.js.length === 1 ? "job" : "jobs"]);
}
