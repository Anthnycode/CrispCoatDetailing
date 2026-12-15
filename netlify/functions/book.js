// POST /api/book  -> saves the booking, then texts the customer and the shop.
const { push, sb, sms, e164, nowLocal, hourLabel, dayLabel, json, bookingGap } = require("./_lib");
const { TEXTS, logText } = require("./_texts");

const clip = (v, n) => String(v ?? "").trim().slice(0, n);

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "method" });
  let b; try { b = JSON.parse(event.body || "{}"); } catch { return json(400, { error: "bad_json" }); }
  if (b.website) return json(200, { ok: true, ref: "CC-OK" }); // honeypot field: bots fill it, people don't

  const day = clip(b.date, 10), hour = Number(b.hour);
  const name = clip(b.name, 80), phone = clip(b.phone, 30), address = clip(b.address, 160);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !(hour >= 0 && hour < 24 && Number.isInteger(hour * 2))) return json(400, { error: "bad_time" });
  if (name.length < 2 || !e164(phone) || address.length < 5) return json(400, { error: "missing_details" });
  if (b.agreed !== true) return json(400, { error: "terms_not_accepted" });

  try {
    // Is the time still offered?
    const { day: today, hour: nowH } = nowLocal();
    if (day < today || (day === today && hour - 1 <= nowH)) return json(409, { error: "taken" });
    const max = new Date(today + "T12:00:00Z"); max.setUTCDate(max.getUTCDate() + 183);
    if (day > max.toISOString().slice(0, 10)) return json(409, { error: "taken" });
    const wd = new Date(day + "T12:00:00Z").getUTCDay();
    const [[weekly], blocks, booked, gap] = await Promise.all([
      sb(`weekly_hours?select=hours&weekday=eq.${wd}`),
      sb(`blocks?select=hour&day=eq.${day}`),
      sb(`bookings?select=hour&status=neq.cancelled&day=eq.${day}`),
      bookingGap(),
    ]);
    if (!weekly || !weekly.hours.map(Number).includes(hour) || blocks.some(x => x.hour == null || +x.hour === hour)) return json(409, { error: "taken" });
    // Too close to another job that day (each job holds the calendar for `gap` hours)
    if (booked.some(x => Math.abs(+x.hour - hour) < gap - 1e-9)) return json(409, { error: "taken" });

    const quoted = Number.isFinite(+b.price) && b.price !== null && b.price !== "" ? Math.round(+b.price) : null;
    const pick = (v, list) => (list.includes(v) ? v : null);
    const veh = b.vehicle_info && typeof b.vehicle_info === "object" ? b.vehicle_info : {};
    const vyear = parseInt(veh.year, 10);
    const specs = veh.specs && typeof veh.specs === "object" ? Object.fromEntries(Object.entries(veh.specs).slice(0, 20).map(([k, v]) => [clip(k, 30), typeof v === "number" ? v : clip(v, 80)])) : {};
    const vehicle = clip(veh.make, 40) ? {
      year: vyear >= 1950 && vyear <= 2100 ? vyear : null, make: clip(veh.make, 40), model: clip(veh.model, 60) || null,
      trim: clip(veh.trim, 120) || null, size: pick(veh.size, ["sedan", "mid", "suv"]), specs,
    } : null;
    // Repeat visits: every 1, 2 or 4 weeks, optionally until a date
    const weeks = [1, 2, 4].includes(+b.repeat_weeks) ? +b.repeat_weeks : null;
    const until = weeks && /^\d{4}-\d{2}-\d{2}$/.test(String(b.repeat_until || "")) && b.repeat_until > day ? b.repeat_until : null;
    const job = {
      day, hour, name, phone: e164(phone), address,
      service: clip(b.service, 120) || "Detail", size: pick(b.size, ["sedan", "mid", "suv"]), quoted,
      pkg: /^[a-z0-9_-]{1,24}$/i.test(String(b.pkg || "")) ? String(b.pkg) : null, scope: pick(b.scope, ["full", "ext", "int"]),
      email: clip(b.email, 120) || null, town: clip(b.town, 60), vehicle: clip(b.vehicle, 80) || null, notes: clip(b.notes, 600) || null,
      terms_version: clip(b.terms_version, 20) || null, status: "new", source: "website",
      ...(vehicle ? { vehicle } : {}), ...(weeks ? { repeat_weeks: weeks, repeat_until: until } : {}),
    };
    let res;
    try { res = await sb("rpc/book_job", { method: "POST", body: JSON.stringify({ j: job }) }); }
    catch (e) {
      if (e.status === 409 || /duplicate|unique|23505/i.test(e.message)) return json(409, { error: "taken" });
      if (!(e.status === 404 || /PGRST202|book_job/.test(e.message))) throw e;
      // Database update not run yet: save the plain booking the old way (no customer record or repeats)
      const ref0 = "CC-" + Date.now().toString(36).slice(-5).toUpperCase();
      const old = { ref: ref0, day, hour, name, phone, address, service: job.service, size: job.size, quoted, email: job.email, town: job.town,
        vehicle: vehicle ? [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ") : job.vehicle, notes: job.notes,
        terms_version: job.terms_version, terms_accepted_at: new Date().toISOString() };
      try { await sb("bookings", { method: "POST", body: JSON.stringify(old) }); }
      catch (e2) { if (e2.status === 409 || /duplicate|unique/i.test(e2.message)) return json(409, { error: "taken" }); throw e2; }
      res = { ref: ref0 };
    }
    const ref = res.ref;
    const row = { service: job.service, vehicle: vehicle ? [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ") : job.vehicle, town: job.town, notes: job.notes };
    const every = weeks ? (weeks === 1 ? "every week" : `every ${weeks} weeks`) : "";

    const when = `${dayLabel(day)} at ${hourLabel(hour)}`, price = quoted == null ? "quote after a quick look" : "$" + quoted;
    const toCustomer = TEXTS.booked({ ref, day, hour, service: row.service, address, town: job.town, quoted }, { every });
    const toShop = `New booking ${ref}: ${name} ${phone}\n${row.service}${row.vehicle ? " · " + row.vehicle : ""}\n${when}\n${address}${row.town ? ", " + row.town : ""}\n${price}${every ? "\nRepeats " + every : ""}${row.notes ? "\nNotes: " + row.notes : ""}`;
    const owners = (process.env.OWNER_PHONES || "").split(",").map(s => s.trim()).filter(Boolean);
    // One at a time: some text services refuse several sends from one key at the same moment
    const sent = [await sms(phone, toCustomer)];
    for (const p of owners) sent.push(await sms(p, toShop));
    const pushed = await push(`New booking: ${name}`, toShop.replace(/^New booking [^:]+: /, ""), "https://crispcoatdetailing.com/staff");
    if (sent[0].error !== "texting_off") {
      await logText(ref, "booked", sent[0]);
      for (const r of sent.slice(1)) await logText(ref, "owner", r);
    }
    if (pushed.error !== "push_off") await logText(ref, "push", pushed);
    return json(200, { ok: true, ref, texted: sent[0].ok, owner_texted: sent.slice(1).every(r => r.ok), pushed: pushed.ok, repeats_booked: res.repeats_booked || 0, repeats_skipped: res.repeats_skipped || [] });
  } catch (e) { return json(500, { error: "server" }); }
};
