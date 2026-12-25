// POST /api/notify  { ref, kinds: ["booked" | "moved" | "started" | "finished" | "receipt", ...], also?: [refs] }  (staff only)
// also = more vehicles of the same customer that day: one "booked" or "moved" text covers them all.
// Texts the customer of booking `ref`, in the order given, and records each text on the booking.
const { sb, sms, json, staffFromEvent, textingProvider } = require("./_lib");
const { TEXTS, logText } = require("./_texts");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "method" });
  const staff = await staffFromEvent(event).catch(() => null);
  if (!staff) return json(401, { error: "staff_only" });
  let b; try { b = JSON.parse(event.body || "{}"); } catch { return json(400, { error: "bad_json" }); }
  const ref = String(b.ref || "").slice(0, 20);
  const kinds = (Array.isArray(b.kinds) ? b.kinds : []).filter(k => ["booked", "moved", "started", "finished", "receipt"].includes(k)).slice(0, 4);
  if (!ref || !kinds.length) return json(400, { error: "missing" });
  if (!textingProvider()) return json(503, { error: "texting_off" });

  const [bk] = await sb(`bookings?select=*&ref=eq.${encodeURIComponent(ref)}`).catch(() => []);
  if (!bk) return json(404, { error: "not_found" });
  if (!bk.phone) return json(400, { error: "no_phone" });

  const more = [];
  for (const r of (Array.isArray(b.also) ? b.also : []).slice(0, 5)) {
    const [x] = await sb(`bookings?select=*&ref=eq.${encodeURIComponent(String(r).slice(0, 20))}`).catch(() => []);
    if (x && x.phone === bk.phone && x.day === bk.day) more.push(x);
  }

  const results = {};
  for (const k of kinds) { // one after another, so "finished" arrives before the receipt
    const many = more.length && TEXTS[k + "Many"]; // kinds that can cover several vehicles
    const r = await sms(bk.phone, many ? many([bk, ...more].sort((x, y) => x.hour - y.hour)) : TEXTS[k](bk));
    results[k] = r.ok ? "sent" : r.error || "failed";
    await logText(ref, k, r);
    if (many) for (const x of more) await logText(x.ref, k, r);
  }
  const ok = Object.values(results).every(v => v === "sent");
  return json(ok ? 200 : 502, { ok, results });
};
