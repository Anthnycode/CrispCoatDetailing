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
  $("#anDetailsH").textContent = "Details · " + sel.title;
  $("#anRows").innerHTML = n ? sel.js.slice().reverse().map(j => `<tr>
      <td>${esc(dayLabel(j.b.day))}</td><td>${j.b.customer_id ? `<a href="#" data-open-cust="${esc(j.b.customer_id)}">${esc(j.b.name)}</a>` : esc(j.b.name)}<small>${esc(j.b.vehicle || "")}</small></td><td>${esc(j.b.service)}</td>
      <td class="num">${money(j.inc)}</td><td class="num">${money2(j.chem)}</td><td class="num">${money2(j.fu)}</td><td class="num ${j.profit >= 0 ? "pos" : "neg"}">${money(j.profit)}</td></tr>`).join("")
    : `<tr><td colspan="7" class="muted">No finished jobs in this ${anRange}. Mark appointments done to count them.</td></tr>`;
  const by = {};
  sel.js.forEach(j => { const k = pkgOf(j.b) === "other" ? j.b.service.split(" · ")[0] : PKG_NAMES[pkgOf(j.b)]; const o = by[k] = by[k] || { n: 0, inc: 0, cost: 0 }; o.n++; o.inc += j.inc; o.cost += j.chem + j.fu; });
  const rowsP = Object.entries(by).sort((a, b) => b[1].inc - a[1].inc);
  $("#anPkg").innerHTML = rowsP.length ? rowsP.map(([k, o]) => `<tr><td>${esc(k)}</td><td class="num">${o.n}</td><td class="num">${money(o.inc)}</td><td class="num">${money2(o.cost / o.n)}</td><td class="num ${o.inc - o.cost >= 0 ? "pos" : "neg"}">${money((o.inc - o.cost) / o.n)}</td></tr>`).join("")
    : `<tr><td colspan="5" class="muted">Nothing yet.</td></tr>`;
};
RENDER.analytics.lazy = true;
$("#anChart").addEventListener("click", e => { const b = e.target.closest("[data-bk]"); if (b) { anPick = +b.dataset.bk; RENDER.analytics(); } });
