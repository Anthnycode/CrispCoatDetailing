// Runs once a day (see netlify.toml): keeps the Instagram token fresh (it would expire after 60 days unused).
const { json } = require("./_lib");
const ig = require("./_ig");
exports.handler = async () => {
  try { return json(200, await ig.refresh(false)); } catch (e) { return json(500, { error: "refresh_failed" }); }
};
