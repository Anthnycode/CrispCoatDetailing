/* Staff dashboard: shared helpers, login, data loading, tabs, drawer. Feature files add render functions to RENDER. */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => (n < 0 ? "-" : "") + "$" + Math.round(Math.abs(n || 0)).toLocaleString("en-US");
const money2 = n => (n < 0 ? "-" : "") + "$" + Math.abs(n || 0).toFixed(2);
const num = (n, d = 1) => (+n || 0).toLocaleString("en-US", { maximumFractionDigits: d });
const hourLabel = h => { const H = Math.floor(h), m = Math.round((h - H) * 60); return (H % 12 || 12) + ":" + String(m).padStart(2, "0") + (H < 12 ? " AM" : " PM"); };
const ALL_HOURS = Array.from({ length: 23 }, (_, i) => 6 + i / 2); // 6:00 AM to 5:00 PM every 30 minutes (6.5 = 6:30)
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dkey = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const fromKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const dayLabel = k => fromKey(k).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const todayKey = () => dkey(new Date());
const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return dkey(d); };
const value = b => b.amount != null ? +b.amount : (b.quoted != null ? +b.quoted : 0);
const telOf = p => String(p || "").replace(/[^\d+]/g, "");
// +19515550134 -> (951) 555-0134
const fmtPhone = p => { const d = String(p || "").replace(/\D/g, "").slice(-10); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : String(p || ""); };

// The menu (categories, packages, add-ons) Christopher edits on the Packages tab. Format and defaults: js/catalog.js
const SIZES = [{ id: "sedan", name: "Sedan" }, { id: "mid", name: "Mid Size" }, { id: "suv", name: "SUV / Truck" }];
let CATALOG = Catalog.clean(null);
const pkgById = id => CATALOG.packages.find(p => p.id === id);
const sideOf = pkg => { const p = pkgById(pkg), c = p && CATALOG.categories.find(x => x.id === p.cat); return c ? c.side : "full"; };
const pkgName = k => { const p = pkgById(k); return p ? p.name : Catalog.OLD_NAMES[k] || "Removed package"; };
const OTHER_SERVICES = ["Boat", "RV or trailer", "Fleet", "Motorcycle / powersports", "Other"];
// Bookings from before the pkg column was filled in: read it from the service text
const pkgOf = b => {
  if (b.pkg) return b.pkg;
  const first = String(b.service || "").split(" · ")[0].trim().toLowerCase();
  return ["mini", "plus", "premium"].includes(first) ? first : /ceramic|correction/i.test(b.service || "") ? "ceramic" : "other";
};
// What to call a booking's package in reports, also when that package was removed since
const pkgNameOf = b => { const k = pkgOf(b); return k !== "other" && (pkgById(k) || Catalog.OLD_NAMES[k]) ? pkgName(k) : String(b.service || "Other").split(/ [·+] /)[0]; };

// An invite or reset link lands here with its token in the address; read it before the client consumes it.
const LINK = new URLSearchParams(location.hash.slice(1));
const LINK_TYPE = LINK.get("type"), LINK_ERR = LINK.get("error_code") || LINK.get("error");
// Demo mode (deploy previews only, see demo.js) swaps in an in-browser stand-in with sample data.
const sb = window.CC_DEMO ? window.CC_DEMO.client : window.supabase.createClient(window.CC_CONFIG.supabaseUrl, window.CC_CONFIG.supabaseAnonKey);

const DB = { bookings: [], weekly: [], blocks: [], customers: [], vehicles: [], series: [], products: [], usage: [], miles: [], settings: {} };
let currentTab = "appts";
const RENDER = {};   // tab id -> render function (filled in by the feature files)

/* ---------- auth ---------- */
async function start() {
  const { data: { session } } = await sb.auth.getSession();
  if (LINK_ERR && !session) return showLogin("That link has expired or was already used. Use \"Forgot your password?\" to get a new one.");
  if (session && (LINK_TYPE === "invite" || LINK_TYPE === "recovery") && !start.pwDone) return showSetPw(session.user.email);
  if (!session) return showLogin();
  const { data: me } = await sb.from("staff").select("email,name").eq("email", session.user.email).maybeSingle();
  if (!me) { await sb.auth.signOut(); return showLogin("That login isn't on the staff list yet."); }
  $("#who").textContent = me.name || me.email;
  $("#login").hidden = true; $("#app").hidden = false;
  await loadAll();
  if (!start.live) { start.live = true; sb.channel("bk").on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => loadAll()).subscribe(); }
}
function showLogin(msg = "") { $("#app").hidden = true; $("#setpw").hidden = true; $("#login").hidden = false; $("#loginErr").classList.remove("ok"); $("#loginErr").textContent = msg; }
function showSetPw(email) {
  $("#app").hidden = true; $("#login").hidden = true; $("#setpw").hidden = false;
  $("#setpwFor").textContent = "For " + email + ". Only you will know it. Use at least 8 characters.";
  $("#np1").focus();
}
$("#setpwForm").addEventListener("submit", async e => {
  e.preventDefault(); const a = $("#np1").value, b = $("#np2").value;
  if (a.length < 8) return ($("#setpwErr").textContent = "Use at least 8 characters.");
  if (a !== b) return ($("#setpwErr").textContent = "Those two don't match.");
  const btn = e.submitter; btn.disabled = true; btn.textContent = "Saving…";
  const { error } = await sb.auth.updateUser({ password: a });
  btn.disabled = false; btn.textContent = "Save password";
  if (error) return ($("#setpwErr").textContent = /different/i.test(error.message) ? "Pick a password you haven't used here before." : "Couldn't save that password. Try again.");
  start.pwDone = true; history.replaceState(null, "", location.pathname); $("#setpw").hidden = true; start();
});
$("#forgot").addEventListener("click", async () => {
  const email = $("#em").value.trim();
  if (!email) { $("#loginErr").textContent = "Type your email above first."; return $("#em").focus(); }
  await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/staff" });
  $("#loginErr").classList.add("ok");
  $("#loginErr").textContent = "If that email is on the staff list, a link to set a new password is on its way.";
});
sb.auth.onAuthStateChange((event, session) => { if (event === "PASSWORD_RECOVERY" && session && !start.pwDone) showSetPw(session.user.email); });
$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault(); $("#loginErr").textContent = "";
  const { error } = await sb.auth.signInWithPassword({ email: $("#em").value.trim(), password: $("#pw").value });
  if (error) return ($("#loginErr").textContent = "Email or password didn't match.");
  start();
});
$("#logout").addEventListener("click", async () => { await sb.auth.signOut(); showLogin(); });

/* ---------- data ---------- */
// Tables added in the December update may not exist until the database update has been run: treat them as empty.
const rows = r => (r && !r.error && r.data) || [];
async function loadAll() {
  const yearAgo = addDays(todayKey(), -400);
  const [b, w, k, c, v, s, p, u, m, st] = await Promise.all([
    sb.from("bookings").select("*").order("day", { ascending: true }).order("hour", { ascending: true }),
    sb.from("weekly_hours").select("*").order("weekday"),
    sb.from("blocks").select("*").gte("day", todayKey()),
    sb.from("customers").select("*").order("name"),
    sb.from("vehicles").select("*").order("created_at"),
    sb.from("booking_series").select("*"),
    sb.from("products").select("*").order("name"),
    sb.from("job_usage").select("*"),
    sb.from("mileage_log").select("*").gte("day", yearAgo).order("day", { ascending: false }),
    sb.from("settings").select("*").neq("key", "ig_token"),
  ]);
  DB.bookings = rows(b); DB.weekly = rows(w); DB.blocks = rows(k); DB.customers = rows(c); DB.vehicles = rows(v);
  DB.series = rows(s); DB.products = rows(p); DB.usage = rows(u); DB.miles = rows(m);
  // Start times can be half hours (6.5 = 6:30); the database may send them as strings, so make them numbers
  DB.bookings.forEach(x => (x.hour = +x.hour)); DB.blocks.forEach(x => x.hour != null && (x.hour = +x.hour));
  DB.weekly.forEach(x => (x.hours = (x.hours || []).map(Number)));
  DB.settings = Object.fromEntries(rows(st).map(x => [x.key, x.value]));
  CATALOG = Catalog.clean(DB.settings.catalog);
  DB.ready = !c.error; // false = database update not run yet
  renderAll();
}
function renderAll() { Object.entries(RENDER).forEach(([id, fn]) => { try { if (id === currentTab || !fn.lazy) fn(); } catch (e) { console.error(id, e); } }); }
function needUpdate(where) {
  if (DB.ready) return false;
  $(where).innerHTML = `<div class="empty">This part needs the December database update. Run <b>supabase/migrations/2026-12-08_customers_vehicles_ops.sql</b> in Supabase &gt; SQL editor, then reload.</div>`;
  return true;
}

// Fuel settings, with defaults
const fuel = () => Object.assign({ mpg: 18, price: 4.75 }, DB.settings.fuel || {});
async function saveSetting(key, val) {
  DB.settings[key] = val;
  const { error } = await sb.from("settings").upsert({ key, value: val });
  return !error;
}

/* ---------- money per job (used by Appointments, Customers and Analytics) ---------- */
function chemCost(ref) { return DB.usage.filter(u => u.booking_ref === ref).reduce((s, u) => s + (+u.amount) * (+u.unit_cost), 0); }
// Fuel per finished job: miles driven to reach it (when the day's route was logged), plus an even share of the rest of that day's fuel.
function fuelByJob() {
  const out = {}, done = DB.bookings.filter(b => b.status === "done");
  const byDay = {}; done.forEach(b => (byDay[b.day] = byDay[b.day] || []).push(b.ref));
  const loose = {}; // fuel on days with no finished job
  DB.miles.forEach(l => {
    const f = fuel(), mpg = +l.mpg || f.mpg, price = +l.fuel_price || f.price;
    const cost = l.fuel_cost != null ? +l.fuel_cost : (+l.miles / mpg) * price;
    const refs = byDay[l.day] || [];
    let assigned = 0;
    Object.entries(l.legs || {}).forEach(([ref, mi]) => { if (refs.includes(ref)) { const c = (+mi / mpg) * price; out[ref] = (out[ref] || 0) + c; assigned += c; } });
    const rest = Math.max(0, cost - assigned);
    if (refs.length) refs.forEach(r => (out[r] = (out[r] || 0) + rest / refs.length)); else loose[l.day] = (loose[l.day] || 0) + rest;
  });
  return { byRef: out, loose };
}
function mileCost(l) { const f = fuel(); return l.fuel_cost != null ? +l.fuel_cost : (+l.miles / (+l.mpg || f.mpg)) * (+l.fuel_price || f.price); }

/* ---------- tabs ---------- */
function showTab(id) {
  currentTab = id;
  $$("nav button").forEach(x => x.dataset.tab === id ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current"));
  $$("main > section").forEach(s => (s.hidden = s.id !== id));
  if (RENDER[id]) RENDER[id]();
}
document.querySelector("nav").addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if (b) showTab(b.dataset.tab); });
function segPick(id, cb) {
  $(id).addEventListener("click", e => {
    const b = e.target.closest("[data-r]"); if (!b) return;
    $(id).querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
    cb(b.dataset.r);
  });
}

/* ---------- drawer (side panel for forms) ---------- */
const drawer = { el: $("#drawer"), box: $("#drawer > div"), onClose: null };
function openDrawer(title, html, onClose) {
  drawer.box.onclick = null;
  drawer.box.innerHTML = `<div class="drawer-top"><h2 id="drawerH">${title}</h2><button type="button" class="x" data-close aria-label="Close">×</button></div>${html}`;
  drawer.el.hidden = false; drawer.onClose = onClose || null; document.body.style.overflow = "hidden";
  const f = drawer.box.querySelector("input:not([type=hidden]), select, textarea"); if (f) setTimeout(() => f.focus(), 30);
}
function closeDrawer() { drawer.el.hidden = true; drawer.box.innerHTML = ""; document.body.style.overflow = ""; const cb = drawer.onClose; drawer.onClose = null; if (cb) cb(); }
drawer.el.addEventListener("click", e => { if (e.target === drawer.el || e.target.closest("[data-close]")) closeDrawer(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !drawer.el.hidden) closeDrawer(); });

// Calls the staff-only map function with this login's token
async function geoApi(body) {
  if (window.CC_DEMO) return window.CC_DEMO.geo(body);
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch("/api/geo", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + (session ? session.access_token : "") }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || "failed"), { status: r.status });
  return d;
}
// Text the customer of a booking: kinds = ["booked" | "started" | "finished" | "receipt"]. Returns { ok, results, error }.
const TEXT_NAMES = { booked: "Booked", moved: "New time", started: "Started", finished: "Finished", receipt: "Receipt", owner: "Shop text", push: "Phone alert" };
// also = other booking refs of the same customer and day, covered by the same "booked" or "moved" text
async function notify(ref, kinds, also = []) {
  if (window.CC_DEMO) return window.CC_DEMO.notify(ref, kinds, also);
  try {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch("/api/notify", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + (session ? session.access_token : "") }, body: JSON.stringify({ ref, kinds, also }) });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok && d.ok, results: d.results || {}, error: d.error };
  } catch (e) { return { ok: false, results: {}, error: "offline" }; }
}
const notifyMsg = (res, name) => res.ok ? `Texted ${name}.` :
  res.error === "texting_off" ? "Texting isn't connected yet, so no text went out." :
  res.error === "no_phone" ? "This booking has no mobile number, so no text went out." :
  "Some texts didn't go through: " + Object.entries(res.results || {}).filter(([, v]) => v !== "sent").map(([k, v]) => `${TEXT_NAMES[k] || k} (${v})`).join(", ") + ".";
const vehicleLabel = v => v ? [v.year, v.make, v.model].filter(Boolean).join(" ") : "";
