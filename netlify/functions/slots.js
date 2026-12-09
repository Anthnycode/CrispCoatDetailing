// GET /api/slots -> { days: { "2026-11-23": [8,10,...], ... } } open start times for the next HORIZON days (about 6 months).
const HORIZON = 183; // must match HORIZON in the booking page
// Returns no customer details, only which times are free.
const { sb, nowLocal, json, bookingGap } = require("./_lib");

exports.handler = async () => {
  try {
    const { day: today, hour: nowH } = nowLocal();
    const end = new Date(today + "T12:00:00Z"); end.setUTCDate(end.getUTCDate() + HORIZON);
    const last = end.toISOString().slice(0, 10);
    const [weekly, blocks, booked, gap] = await Promise.all([
      sb("weekly_hours?select=weekday,hours"),
      sb(`blocks?select=day,hour&day=gte.${today}&day=lte.${last}`),
      sb(`bookings?select=day,hour&status=neq.cancelled&day=gte.${today}&day=lte.${last}`),
      bookingGap(),
    ]);
    const hoursOf = Object.fromEntries(weekly.map(w => [w.weekday, w.hours]));
    const dayBlocked = new Set(blocks.filter(b => b.hour == null).map(b => b.day));
    const blocked = new Set(blocks.filter(b => b.hour != null).map(b => b.day + "T" + +b.hour));
    const jobs = {}; booked.forEach(b => (jobs[b.day] = jobs[b.day] || []).push(+b.hour));
    // A start time is taken when it's blocked or within `gap` hours of a booked job
    const days = {};
    for (let i = 0; i <= HORIZON; i++) {
      const d = new Date(today + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + i);
      const key = d.toISOString().slice(0, 10);
      if (dayBlocked.has(key)) { days[key] = []; continue; }
      days[key] = (hoursOf[d.getUTCDay()] || []).map(Number).filter(h => !blocked.has(key + "T" + h) && !(jobs[key] || []).some(j => Math.abs(j - h) < gap - 1e-9) && !(i === 0 && h - 1 <= nowH)).sort((a, b) => a - b);
    }
    return json(200, { days });
  } catch (e) { return json(500, { error: "slots_unavailable" }); }
};
