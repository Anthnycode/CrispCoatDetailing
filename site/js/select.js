/* Crisp Coat dropdowns: replaces the browser's default <select> menu with a styled one on computers.
   The real <select> stays in the page (hidden) and keeps its value, so forms and scripts work unchanged:
   picking an option sets select.value and fires "input" and "change" on it.
   Phones and tablets keep the native picker, which is the better experience there.
   Handles selects added later (drawers, re-renders), option lists that change, and disabled selects. */
(function () {
  if (!window.matchMedia || !matchMedia("(pointer: fine)").matches) return;

  const css = `
.cs { position: relative; display: block; width: 100%; }
.cs > select { position: absolute !important; inset: 0; width: 100% !important; height: 100% !important; opacity: 0 !important; pointer-events: none !important; }
.cs-btn { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 10px 12px;
  background: var(--bg, #090c0b); color: var(--text, #eef2ef); border: 1px solid var(--line, #252d29); font: inherit; line-height: 1.3; cursor: pointer;
  transition: border-color .15s, background-color .15s; }
.cs-btn:hover { border-color: #3a4540; }
.cs-btn:focus-visible, .cs-btn[aria-expanded="true"] { border-color: var(--lime, #c8f031); outline: none; }
.cs-btn[disabled] { opacity: .45; cursor: not-allowed; }
.cs-btn .cs-val { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cs-btn .cs-val.ph { color: var(--dim, #69736e); }
.cs-btn .cs-chev { width: 10px; height: 10px; flex: none; border-right: 2px solid var(--mute, #9aa59f); border-bottom: 2px solid var(--mute, #9aa59f);
  transform: translateY(-3px) rotate(45deg); transition: transform .15s; }
.cs-btn[aria-expanded="true"] .cs-chev { transform: translateY(2px) rotate(225deg); border-color: var(--lime, #c8f031); }
.cs-list { position: fixed; z-index: 9999; box-sizing: border-box; margin: 0; padding: 6px; list-style: none; overflow-y: auto; overscroll-behavior: contain;
  background: var(--bg-2, #101513); border: 1px solid #333d38; box-shadow: 0 18px 40px rgba(0,0,0,.55); font: 500 15px/1.3 var(--body, system-ui, sans-serif); color: var(--text, #eef2ef);
  animation: cs-in .12s ease-out; }
@keyframes cs-in { from { opacity: 0; transform: translateY(-4px); } }
.cs-list li { display: flex; align-items: center; gap: 10px; padding: 9px 10px; cursor: pointer; user-select: none; }
.cs-list li[role="option"]::after { content: ""; margin-left: auto; width: 5px; height: 10px; border-right: 2px solid transparent; border-bottom: 2px solid transparent; transform: translateY(-2px) rotate(45deg); flex: none; }
.cs-list li[aria-selected="true"] { color: var(--lime, #c8f031); font-weight: 700; }
.cs-list li[aria-selected="true"]::after { border-color: var(--lime, #c8f031); }
.cs-list li.on { background: rgba(200, 240, 49, .09); }
.cs-list li[aria-disabled="true"] { color: var(--dim, #69736e); cursor: default; background: none; }
.cs-list li.cs-grp { padding: 10px 10px 4px; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--dim, #69736e); cursor: default; }
.cs-list::-webkit-scrollbar { width: 8px; } .cs-list::-webkit-scrollbar-thumb { background: #2c3531; }
@media (prefers-reduced-motion: reduce) { .cs-list { animation: none; } .cs-btn, .cs-btn .cs-chev { transition: none; } }`;
  const style = document.createElement("style"); style.textContent = css; document.head.appendChild(style);

  const proto = HTMLSelectElement.prototype;
  const valDesc = Object.getOwnPropertyDescriptor(proto, "value"), idxDesc = Object.getOwnPropertyDescriptor(proto, "selectedIndex");
  let open = null, uid = 0;

  function enhance(sel) {
    if (sel.dataset.cs || sel.multiple || sel.size > 1 || sel.closest(".cs")) return;
    sel.dataset.cs = "1";
    const wrap = document.createElement("div"); wrap.className = "cs";
    if (sel.style.width) wrap.style.width = sel.style.width;
    sel.parentNode.insertBefore(wrap, sel); wrap.appendChild(sel);
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "cs-btn";
    btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = `<span class="cs-val"></span><span class="cs-chev" aria-hidden="true"></span>`;
    wrap.appendChild(btn); sel.tabIndex = -1; sel.setAttribute("aria-hidden", "true");
    const lab = sel.id && document.querySelector(`label[for="${CSS.escape(sel.id)}"]`) || sel.closest("label");
    if (sel.getAttribute("aria-label")) btn.setAttribute("aria-label", sel.getAttribute("aria-label"));
    else if (lab) { lab.id = lab.id || "cs-l" + ++uid; btn.id = btn.id || "cs-b" + uid; btn.setAttribute("aria-labelledby", lab.id + " " + btn.id); }
    sel._csBtn = btn;
    // Keep the button in step when a script sets the value directly
    Object.defineProperty(sel, "value", { configurable: true, get() { return valDesc.get.call(this); }, set(v) { valDesc.set.call(this, v); sync(this); } });
    Object.defineProperty(sel, "selectedIndex", { configurable: true, get() { return idxDesc.get.call(this); }, set(v) { idxDesc.set.call(this, v); sync(this); } });
    new MutationObserver(() => sync(sel)).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "selected", "label"] });
    btn.addEventListener("click", () => (open && open.sel === sel ? close(true) : show(sel)));
    btn.addEventListener("keydown", e => {
      if (open && open.sel === sel) return listKey(e);
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); show(sel); }
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { typeAhead(sel, e.key, true); }
    });
    sel.addEventListener("focus", () => btn.focus());
    sel.addEventListener("change", () => sync(sel)); sel.addEventListener("input", () => sync(sel));
    sync(sel);
  }

  function sync(sel) {
    const btn = sel._csBtn; if (!btn) return;
    const o = sel.options[sel.selectedIndex], v = btn.firstElementChild;
    v.textContent = o ? o.textContent : ""; v.classList.toggle("ph", !o || o.value === "");
    btn.disabled = sel.disabled;
    if (open && open.sel === sel) build();
  }

  function items(sel) { return [...sel.querySelectorAll("option")]; }

  function build() {
    const { sel, ul } = open; const opts = items(sel); let html = "", lastG = null;
    opts.forEach((o, i) => {
      const g = o.parentNode.tagName === "OPTGROUP" ? o.parentNode : null;
      if (g && g !== lastG) html += `<li class="cs-grp" role="presentation">${esc(g.label)}</li>`;
      lastG = g;
      if (o.hidden || o.hasAttribute("data-ph")) return;
      html += `<li role="option" id="${ul.id}-${i}" data-i="${i}" aria-selected="${o.selected}"${o.disabled || (g && g.disabled) ? ' aria-disabled="true"' : ""}>${esc(o.textContent)}</li>`;
    });
    ul.innerHTML = html; setActive(open.active != null ? open.active : sel.selectedIndex, false);
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function place() {
    const { btn, ul } = open, r = btn.getBoundingClientRect(), vh = innerHeight, gap = 4;
    const below = vh - r.bottom - 12, above = r.top - 12, want = Math.min(ul.scrollHeight, 320);
    const up = below < Math.min(want, 200) && above > below;
    ul.style.left = Math.max(8, Math.min(r.left, innerWidth - Math.max(r.width, 180) - 8)) + "px";
    ul.style.minWidth = r.width + "px"; ul.style.maxWidth = Math.max(r.width, Math.min(420, innerWidth - 16)) + "px";
    ul.style.maxHeight = Math.max(120, Math.min(320, up ? above : below)) + "px";
    if (up) { ul.style.top = ""; ul.style.bottom = (vh - r.top + gap) + "px"; } else { ul.style.bottom = ""; ul.style.top = (r.bottom + gap) + "px"; }
  }

  function show(sel) {
    close(false); if (sel.disabled) return;
    const btn = sel._csBtn, ul = document.createElement("ul");
    ul.className = "cs-list"; ul.setAttribute("role", "listbox"); ul.id = "cs-list" + ++uid; ul.tabIndex = -1;
    if (btn.getAttribute("aria-labelledby")) ul.setAttribute("aria-labelledby", btn.getAttribute("aria-labelledby").split(" ")[0]);
    document.body.appendChild(ul);
    open = { sel, btn, ul, active: null };
    btn.setAttribute("aria-expanded", "true"); btn.setAttribute("aria-controls", ul.id);
    build(); place();
    const cur = ul.querySelector('[aria-selected="true"]'); if (cur) cur.scrollIntoView({ block: "nearest" });
    ul.addEventListener("mousemove", e => { const li = e.target.closest("li[role=option]"); if (li && !li.classList.contains("on")) setActive(+li.dataset.i, false); });
    ul.addEventListener("mousedown", e => e.preventDefault()); // keep focus on the button
    ul.addEventListener("click", e => { const li = e.target.closest("li[role=option]"); if (li && li.getAttribute("aria-disabled") !== "true") pick(+li.dataset.i); });
  }

  function close(focus) {
    if (!open) return; const { btn, ul } = open; open = null;
    ul.remove(); btn.setAttribute("aria-expanded", "false"); btn.removeAttribute("aria-controls"); btn.removeAttribute("aria-activedescendant");
    if (focus) btn.focus();
  }

  function setActive(i, scroll = true) {
    if (!open) return; open.active = i;
    open.ul.querySelectorAll("li.on").forEach(li => li.classList.remove("on"));
    const li = open.ul.querySelector(`li[data-i="${i}"]`);
    if (li) { li.classList.add("on"); open.btn.setAttribute("aria-activedescendant", li.id); if (scroll) li.scrollIntoView({ block: "nearest" }); }
  }

  function step(dir) {
    const lis = [...open.ul.querySelectorAll('li[role=option]:not([aria-disabled="true"])')]; if (!lis.length) return;
    const pos = lis.findIndex(li => +li.dataset.i === open.active);
    const next = dir === "first" ? lis[0] : dir === "last" ? lis[lis.length - 1] : lis[Math.max(0, Math.min(lis.length - 1, (pos < 0 ? (dir > 0 ? -1 : lis.length) : pos) + dir))];
    setActive(+next.dataset.i);
  }

  function pick(i) {
    const sel = open.sel, changed = sel.selectedIndex !== i;
    idxDesc.set.call(sel, i); sync(sel); close(true);
    if (changed) { sel.dispatchEvent(new Event("input", { bubbles: true })); sel.dispatchEvent(new Event("change", { bubbles: true })); }
    // A re-render may have replaced the select: put focus on the new one
    if (sel.id) setTimeout(() => { if (!document.body.contains(sel)) { const n = document.getElementById(sel.id); if (n && n._csBtn) n._csBtn.focus(); } });
  }

  let ta = "", taT = 0;
  function typeAhead(sel, ch, commit) {
    clearTimeout(taT); ta += ch.toLowerCase(); taT = setTimeout(() => (ta = ""), 600);
    const opts = items(sel), start = commit ? sel.selectedIndex : (open.active ?? -1);
    for (let n = 1; n <= opts.length; n++) {
      const i = (start + (ta.length > 1 ? n - 1 : n) + opts.length) % opts.length, o = opts[i];
      if (!o.disabled && !o.hidden && !o.hasAttribute("data-ph") && o.textContent.trim().toLowerCase().startsWith(ta)) {
        if (commit) { if (i !== sel.selectedIndex) { idxDesc.set.call(sel, i); sync(sel); sel.dispatchEvent(new Event("input", { bubbles: true })); sel.dispatchEvent(new Event("change", { bubbles: true })); } }
        else setActive(i);
        return;
      }
    }
  }

  function listKey(e) {
    const k = e.key;
    if (k === "ArrowDown") { e.preventDefault(); step(1); }
    else if (k === "ArrowUp") { e.preventDefault(); if (e.altKey) close(true); else step(-1); }
    else if (k === "Home") { e.preventDefault(); step("first"); }
    else if (k === "End") { e.preventDefault(); step("last"); }
    else if (k === "PageDown") { e.preventDefault(); for (let n = 0; n < 8; n++) step(1); }
    else if (k === "PageUp") { e.preventDefault(); for (let n = 0; n < 8; n++) step(-1); }
    else if (k === "Enter" || k === " ") { e.preventDefault(); if (open.active != null && open.active >= 0) pick(open.active); else close(true); }
    else if (k === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (k === "Tab") { if (open.active != null && open.active >= 0 && open.active !== open.sel.selectedIndex) pick(open.active); close(false); }
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey) typeAhead(open.sel, k, false);
  }

  document.addEventListener("mousedown", e => { if (open && !open.ul.contains(e.target) && !open.btn.contains(e.target)) close(false); }, true);
  addEventListener("resize", () => close(false));
  document.addEventListener("scroll", e => { if (open && !open.ul.contains(e.target)) place(); }, true);

  const scan = root => { if (root.tagName === "SELECT") enhance(root); else if (root.querySelectorAll) root.querySelectorAll("select").forEach(enhance); };
  new MutationObserver(ms => ms.forEach(m => {
    m.addedNodes.forEach(n => n.nodeType === 1 && scan(n));
    if (open && !document.body.contains(open.btn)) close(false); // its form was re-rendered
  })).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => scan(document)); else scan(document);
})();
