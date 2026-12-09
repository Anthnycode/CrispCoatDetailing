// Runs once a day (see netlify.toml): keeps repeat bookings filled in about 6 months ahead.
const { sb, json } = require("./_lib");

exports.handler = async () => {
  try {
    const made = await sb("rpc/extend_series", { method: "POST", body: "{}" });
    return json(200, { ok: true, made });
  } catch (e) { return json(500, { error: "topup_failed" }); }
};
