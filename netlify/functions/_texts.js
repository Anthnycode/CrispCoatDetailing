// The texts customers get. Kept short: one text is 160 characters, longer ones cost 2-3 segments.
const { hourLabel, dayLabel, sb } = require("./_lib");

const SHOP = "Crisp Coat Detailing";
const PHONE = "(840) 278-3041";
const money = n => "$" + (+n).toFixed(+n % 1 ? 2 : 0);
const vehicleOf = b => b.vehicle || "vehicle";

const TEXTS = {
  // Sent when a booking is made (website or staff page)
  booked: (b, x = {}) => `${SHOP}: you're booked! ${b.service}, ${dayLabel(b.day)} at ${hourLabel(+b.hour)}, ${b.address}${b.town ? ", " + b.town : ""}. ` +
    `${b.quoted == null ? "We'll text you a price." : "Price: " + money(b.quoted) + "."}${x.every ? ` Repeats ${x.every}; repeat prices may vary.` : ""} By booking, you confirm you have read and agree to our Terms of Service. Ref ${b.ref}. Reply STOP to opt out.`,
  // Several vehicles for one customer on the same day
  bookedMany: list => {
    const b = list[0], priced = list.every(x => x.quoted != null);
    return `${SHOP}: you're booked for ${list.length} vehicles! ${dayLabel(b.day)}, ${b.address}${b.town ? ", " + b.town : ""}.\n` +
      list.map(x => `${hourLabel(+x.hour)}: ${x.vehicle ? x.vehicle + ", " : ""}${x.service}${x.quoted == null ? "" : " " + money(x.quoted)}`).join("\n") +
      `\n${priced ? "Total: " + money(list.reduce((s, x) => s + +x.quoted, 0)) + "." : "We'll text you a price."} By booking, you confirm you have read and agree to our Terms of Service. Ref ${list.map(x => x.ref).join(", ")}. Reply STOP to opt out.`;
  },
  // Staff moved the booking to another day or time
  moved: b => `${SHOP}: your appointment has a new time: ${dayLabel(b.day)} at ${hourLabel(+b.hour)}. ${b.service}${b.vehicle ? ", " + b.vehicle : ""}. Doesn't work for you? Call or text ${PHONE}. Ref ${b.ref}. Reply STOP to opt out.`,
  movedMany: list => `${SHOP}: your appointment has a new time: ${dayLabel(list[0].day)}.\n` +
    list.map(x => `${hourLabel(+x.hour)}: ${x.vehicle || x.service}`).join("\n") +
    `\nDoesn't work for you? Call or text ${PHONE}. Ref ${list.map(x => x.ref).join(", ")}. Reply STOP to opt out.`,
  started: b => `${SHOP}: we've started on your ${vehicleOf(b)}. We'll text you as soon as it's done.`,
  finished: b => `${SHOP}: your ${vehicleOf(b)} is done and ready! Thanks for choosing Crisp Coat. Your receipt is next.`,
  receipt: b => {
    const total = b.amount != null ? b.amount : b.quoted;
    return `${SHOP} receipt\n${dayLabel(b.day)} · Ref ${b.ref}\n${b.service}${b.vehicle ? "\n" + b.vehicle : ""}\nTotal: ${total == null ? "see invoice" : money(total)}` +
      `${b.paid_with ? "\nPaid: " + b.paid_with : ""}\nThank you! Questions? ${PHONE}`;
  },
};

// Add a line to the booking's text history (best effort: an old database without the column is fine)
async function logText(ref, kind, r) {
  try {
    const [b] = await sb(`bookings?select=texts&ref=eq.${encodeURIComponent(ref)}`);
    const texts = ((b && b.texts) || []).concat({ kind, at: new Date().toISOString(), ok: !!r.ok, ...(r.ok ? {} : { error: String(r.error || "failed").slice(0, 120) }) });
    await sb(`bookings?ref=eq.${encodeURIComponent(ref)}`, { method: "PATCH", body: JSON.stringify({ texts: texts.slice(-30) }) });
  } catch (e) {}
}

module.exports = { TEXTS, logText };
