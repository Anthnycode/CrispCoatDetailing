/* Availability tab: weekly start times, days off and blocked times. */
/* ---------- availability ---------- */
let calDay = null, calM = 0;
const CAL_MONTHS = 12; // staff can set availability up to a year ahead
RENDER.avail = function renderAvail() {
  const order = [1, 2, 3, 4, 5, 6, 0];
  // Times down the side, days across the top. Tap a time to open or close it; tap a day to open or close all its times.
  const hrsOf = wd => (DB.weekly.find(w => w.weekday === wd) || { hours: [] }).hours;
  $("#weekly").innerHTML = `<span></span>${order.map(wd => { const n = hrsOf(wd).length;
      return `<button class="dayhead" data-wdall="${wd}" title="${n ? "Close" : "Open"} every time on ${DOW[wd]}">${DOW[wd]}<small>${n} open</small></button>`; }).join("")}` +
    ALL_HOURS.map(h => `<span class="h${h % 1 ? " half" : ""}">${hourLabel(h).replace(" ", "\u00a0")}</span>${order.map(wd => { const on = hrsOf(wd).includes(h);
      return `<button data-wd="${wd}" data-h="${h}" aria-pressed="${on}" aria-label="${DOW[wd]} ${hourLabel(h)}"></button>`; }).join("")}`).join("");
  const gap = (DB.settings.booking && +DB.settings.booking.gap) || 2;
  $("#gapSel").innerHTML = [1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6].map(g => `<option value="${g}" ${g === gap ? "selected" : ""}>${g === 1 ? "1 hour" : g + " hours"}</option>`).join("");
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
async function saveWeek(wd, row, hours, el) {
  el.disabled = true;
  const { error } = await sb.from("weekly_hours").upsert({ weekday: wd, hours });
  if (!error) row.hours = hours, DB.weekly = [...DB.weekly.filter(x => x.weekday !== wd), row];
  else alertNote(error);
  renderAvail();
}
const alertNote = err => { const n = $("#weeklyMsg"); if (n) n.textContent = /integer/i.test(err.message || "") ? "Half-hour times need the December database update. Run it in Supabase, then try again." : "Couldn't save. Try again."; };
document.addEventListener("change", async e => {
  if (e.target.id !== "gapSel") return;
  const ok = await saveSetting("booking", { gap: +e.target.value });
  $("#gapMsg").textContent = ok ? "Saved." : "Couldn't save. Run the December database update first.";
});
$("#avail").addEventListener("click", async e => {
  const cm = e.target.closest("[data-calm]");
  if (cm) { calM += +cm.dataset.calm; return renderAvail(); }
  const all = e.target.closest("[data-wdall]");
  if (all) { const wd = +all.dataset.wdall, row = DB.weekly.find(x => x.weekday === wd) || { weekday: wd, hours: [] }; return saveWeek(wd, row, row.hours.length ? [] : [...ALL_HOURS], all); }
  const w = e.target.closest("[data-wd]"), d = e.target.closest("[data-day]"), off = e.target.closest("[data-dayoff]"), bh = e.target.closest("[data-blockh]");
  if (w) {
    const wd = +w.dataset.wd, h = +w.dataset.h, row = DB.weekly.find(x => x.weekday === wd) || { weekday: wd, hours: [] };
    const hours = row.hours.includes(h) ? row.hours.filter(x => x !== h) : [...row.hours, h].sort((a, b) => a - b);
    return saveWeek(wd, row, hours, w);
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

