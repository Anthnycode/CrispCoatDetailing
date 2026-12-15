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

// Prices and packages, same as the public site
const SIZES = [{ id: "sedan", name: "Sedan" }, { id: "mid", name: "Mid Size" }, { id: "suv", name: "SUV / Truck" }];
// The packages Christopher edits on the Packages tab (settings "packages"). These are the originals.
const DEFAULT_PACKAGES = [
  { id: "mini", name: "Mini", tag: "Maintenance",
    ext: ["Two-step foam bath", "100% hand wash & dry", "Rim & tire detail + tire shine", "Interior & exterior glass"],
    int: ["Interior vacuum", "Wipe down all upholstery"],
    prices: { sedan: [60, 60], mid: [80, 80], suv: [90, 90] } },
  { id: "plus", name: "Plus", tag: "Most picked", pick: true,
    ext: ["Everything in Mini", "Full iron decontamination", "Clay bar + 3 week sealant", "Plastic & trim dressing"],
    int: ["Full interior blow out", "Interior scent of your choice"],
    prices: { sedan: [110, 70], mid: [130, 90], suv: [150, 100] } },
  { id: "premium", name: "Premium", tag: "The reset",
    ext: ["Everything in Plus", "Clay bar + 3 month sealant", "Spot buffing", "Engine bay detail"],
    int: ["Full interior steam clean", "Stain removal", "Seat shampoo or leather conditioning", "All carpets shampooed"],
    prices: { sedan: [160, 100], mid: [180, 120], suv: [200, 140] } },
];
let PACKAGES = JSON.parse(JSON.stringify(DEFAULT_PACKAGES));
const PRICES = { sedan: {}, mid: {}, suv: {} };
const PKG_NAMES = {};
const okPrice = v => Array.isArray(v) && (v.length === 2 || v.length === 3) && v.every(n => n !== null && n !== "" && +n >= 0);
// Use the saved packages (or the originals), and the older saved "prices" for packages that have no prices of their own.
function applyPackages(saved, oldPrices) {
  const list = Array.isArray(saved) && saved.length ? saved : DEFAULT_PACKAGES;
  PACKAGES = JSON.parse(JSON.stringify(list)).filter(p => p && p.id && p.name);
  SIZES.forEach(({ id: z }) => { Object.keys(PRICES[z]).forEach(k => delete PRICES[z][k]); });
  Object.keys(PKG_NAMES).forEach(k => delete PKG_NAMES[k]);
  PACKAGES.forEach(p => {
    p.ext = Array.isArray(p.ext) ? p.ext : []; p.int = Array.isArray(p.int) ? p.int : []; p.prices = p.prices || {};
    SIZES.forEach(({ id: z }) => {
      const own = p.prices[z], old = !Array.isArray(saved) && oldPrices && oldPrices[z] && oldPrices[z][p.id];
      PRICES[z][p.id] = (okPrice(old) ? old : okPrice(own) ? own : [0, 0]).map(Number);
      p.prices[z] = PRICES[z][p.id];
    });
    PKG_NAMES[p.id] = p.name;
  });
  PKG_NAMES.ceramic = "Ceramic / correction"; PKG_NAMES.other = "Other";
}
applyPackages(null);
// A booking's package name, even for a package that was removed later
const pkgName = k => PKG_NAMES[k] || (k ? k.charAt(0).toUpperCase() + k.slice(1) : "Other");
const SCOPE_NAMES = { full: "Full detail", ext: "Exterior only", int: "Interior only" };
const OTHER_SERVICES = ["Boat", "RV or trailer", "Fleet", "Motorcycle / powersports", "Other"];
const priceOf = (size, pkg, scope) => { const p = PRICES[size] && PRICES[size][pkg]; if (!p) return null; return scope === "ext" ? p[0] : scope === "int" ? p[1] : (p[2] != null ? p[2] : p[0] + p[1]); };
// Older bookings don't have pkg/scope columns filled in: read them from the service text
const pkgOf = b => {
  if (b.pkg) return b.pkg;
  const first = String(b.service || "").split(" · ")[0].trim().toLowerCase();
  const hit = PACKAGES.find(p => p.name.toLowerCase() === first) || DEFAULT_PACKAGES.find(p => p.name.toLowerCase() === first);
  return hit ? hit.id : /ceramic|correction/i.test(b.service || "") ? "ceramic" : "other";
};
const scopeOf = b => b.scope || (/exterior only/i.test(b.service || "") ? "ext" : /interior only/i.test(b.service || "") ? "int" : "full");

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
  applyPackages(DB.settings.packages, DB.settings.prices);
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
const TEXT_NAMES = { booked: "Booked", started: "Started", finished: "Finished", receipt: "Receipt", owner: "Shop text", push: "Phone alert" };
async function notify(ref, kinds) {
  if (window.CC_DEMO) return window.CC_DEMO.notify(ref, kinds);
  try {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch("/api/notify", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + (session ? session.access_token : "") }, body: JSON.stringify({ ref, kinds }) });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok && d.ok, results: d.results || {}, error: d.error };
  } catch (e) { return { ok: false, results: {}, error: "offline" }; }
}
const notifyMsg = (res, name) => res.ok ? `Texted ${name}.` :
  res.error === "texting_off" ? "Texting isn't connected yet, so no text went out." :
  res.error === "no_phone" ? "This booking has no mobile number, so no text went out." :
  "Some texts didn't go through: " + Object.entries(res.results || {}).filter(([, v]) => v !== "sent").map(([k, v]) => `${TEXT_NAMES[k] || k} (${v})`).join(", ") + ".";
const vehicleLabel = v => v ? [v.year, v.make, v.model].filter(Boolean).join(" ") : "";
