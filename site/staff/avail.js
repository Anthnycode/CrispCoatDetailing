/* Availability tab: weekly start times, days off and blocked times. */
/* ---------- availability ---------- */
let calDay = null, calM = 0;
const CAL_MONTHS = 12; // staff can set availability up to a year ahead
RENDER.avail = function renderAvail() {
  const order = [1, 2, 3, 4, 5, 6, 0];
  $("#weekly").innerHTML = `<span></span>${ALL_HOURS.map(h => `<span class="h">${hourLabel(h)}</span>`).join("")}` +
    order.map(wd => { const hrs = (DB.weekly.find(w => w.weekday === wd) || { hours: [] }).hours;
      return `<span>${DOW[wd]}</span>${ALL_HOURS.map(h => `<button data-wd="${wd}" data-h="${h}" aria-pressed="${hrs.includes(h)}" aria-label="${DOW[wd]} ${hourLabel(h)}">${hrs.includes(h) ? "Open" : "Off"}</button>`).join("")}`; }).join("");
  const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate()), days = [];
  calM = Math.max(0, Math.min(CAL_MONTHS, calM));
  const first = new Date(today.getFullYear(), today.getMonth() + calM, 1);
  for (let d = new Date(first); d.getMonth() === first.getMonth(); d.setDate(d.getDate() + 1)) if (d >= today) days.push(new Date(d));
  const lead = (days[0].getDay() + 6) % 7;
  $("#calHead").innerHTML = `<button class="calnav" data-calm="-1" aria-label="Previous month" ${calM > 0 ? "" : "disabled"}>‹</button><b>${first.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</b><button class="calnav" data-calm="1" aria-label="Next month" ${calM < CAL_MONTHS ? "" : "disabled"}>›</button>`;
  $("#cal").innerHTML = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => `<span class="dow">${d}</span>`).join("") + Array(lead).fill("<span></span>").join("") +
    days.map(d => { const k = dkey(d), off = DB.blocks.some(b => b.day === k && b.hour == null), n = DB.bookings.filter(b => b.day === k && b.status !== "cancelled").length;
      return `<button data-day="${k}" class="${off ? "off" : ""}" aria-pressed="${k === calDay}"><b>${d.getDate()}</b><small>${off ? "Off" : n ? n + " booked" : "&nbsp;"}</small></button>`; }).join("");
  if (!calDay) return ($("#dayPanel").innerHTML = "");
  const wd = fromKey(calDay).getDay(), hrs = (DB.weekly.find(w => w.weekday === wd) || { hours: [] }).hours;
  const dayOff = DB.blocks.some(b => b.day === calDay && b.hour == null);
  $("#dayPanel").innerHTML = `<div style="margin-top:16px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <b>${esc(dayLabel(calDay))}</b>
      <button class="btn btn-sm ${dayOff ? "btn-lime" : ""}" data-dayoff="${dayOff ? "open" : "block"}">${dayOff ? "Open this day again" : "Block whole day"}</button></div>
    ${dayOff ? `<p class="note">This day is off. Customers can't book it.</p>` : `<div class="dayhours">${hrs.length ? hrs.map(h => {
      const bk = DB.bookings.find(b => b.day === calDay && b.hour === h && b.status !== "cancelled"), off = DB.blocks.some(b => b.day === calDay && b.hour === h);
      return bk ? `<button class="booked" disabled title="${esc(bk.name)}">${hourLabel(h)} · booked</button>` : `<button class="${off ? "off" : ""}" data-blockh="${h}">${hourLabel(h)}${off ? " · blocked" : ""}</button>`;
    }).join("") : `<span class="note">No start times on ${DOW[wd]}s. Turn some on in weekly hours.</span>`}</div>`}
`;
};
const renderAvail = () => RENDER.avail();
$("#avail").addEventListener("click", async e => {
  const cm = e.target.closest("[data-calm]");
  if (cm) { calM += +cm.dataset.calm; return renderAvail(); }
  const w = e.target.closest("[data-wd]"), d = e.target.closest("[data-day]"), off = e.target.closest("[data-dayoff]"), bh = e.target.closest("[data-blockh]");
  if (w) {
    const wd = +w.dataset.wd, h = +w.dataset.h, row = DB.weekly.find(x => x.weekday === wd) || { weekday: wd, hours: [] };
    const hours = row.hours.includes(h) ? row.hours.filter(x => x !== h) : [...row.hours, h].sort((a, b) => a - b);
    w.disabled = true;
    const { error } = await sb.from("weekly_hours").upsert({ weekday: wd, hours });
    if (!error) row.hours = hours, DB.weekly = [...DB.weekly.filter(x => x.weekday !== wd), row];
    renderAvail();
  } else if (d) { calDay = d.dataset.day === calDay ? null : d.dataset.day; renderAvail(); }
  else if (off) {
    off.disabled = true;
    if (off.dataset.dayoff === "block") await sb.from("blocks").insert({ day: calDay, hour: null });
    else await sb.from("blocks").delete().eq("day", calDay).is("hour", null);
    await loadAll();
  } else if (bh) {
    const h = +bh.dataset.blockh, has = DB.blocks.find(b => b.day === calDay && b.hour === h); bh.disabled = true;
    if (has) await sb.from("blocks").delete().eq("id", has.id); else await sb.from("blocks").insert({ day: calDay, hour: h });
    await loadAll();
  }
});

