/* Estimate Pro — packages in the app: what the user's package holds, locks on the buttons of the other modules and the
   "upgrade" window when one is pressed. The packages themselves are in js/plansdef.js; the server side is server/plans.sql.
   Rules (until server/plans.sql has been run nothing is locked):
   * no package set on the account (trial, and every account made before packages) = everything open;
   * the super admin and admins always have everything;
   * the Estimate module is in every package; a locked module's button shows 🔒 and opens the upgrade window instead.
   Locks are matched by selector, so a button anywhere (tab, ribbon, 3D bar, "Open in CAD", "Send for review") is caught
   before its own click handler runs. */
(function () {
  "use strict";
  var EP = window.EP, S = EP.S, U = EP.ui, esc = U.esc, PL = window.EP_PLANS;
  if (!PL) return;
  var P = EP.plan = { loaded: false, off: false, plan: null, mods: [], admin: null };

  /* which control belongs to which module (first match wins) */
  var GATES = [
    ["[data-tab='design']", "design"], ["#ds-cad", "cad"],
    ["[data-tab='cad']", "cad"],
    ["[data-tab='planner']", "bim"], ["[data-rtab='Building (BIM)']", "bim"], ["[data-cad='v3']", "bim"], ["[data-cad='impglb']", "bim"], ["[data-v3m]", "bim"],
    ["[data-tab='reviews']", "team"], ["#rv-submit", "team"], ["#grp-send-open", "team"]
  ];
  var TABMOD = { design: "design", cad: "cad", planner: "bim", reviews: "team" };

  function db() { return U.db && U.db(); }
  function gone(err) { var m = String((err && (err.message || "")) || "") + " " + String((err && err.code) || ""); return /PGRST202|PGRST205|42883|42P01|does not exist|schema cache|Could not find/i.test(m); }
  function isAdmin() { return !!(S.me && (S.me.isOwner || S.me.role === "super_admin" || S.me.role === "admin")); }
  function modsOf(plan, extra) { var p = PL.pkg(plan), m = p ? p.mods.slice() : []; (extra || []).forEach(function (x) { if (m.indexOf(x) < 0) m.push(x); }); return m; }

  P.has = function (m) {
    if (!m || m === "est") return true;
    if (isAdmin() || P.off || !P.loaded || !P.plan) return true;
    return modsOf(P.plan, P.mods).indexOf(m) >= 0;
  };
  P.name = function () { var p = PL.pkg(P.plan); return p ? p.hi : ""; };

  P.load = async function () {
    if (P.off || !db() || !S.me || !S.me.id) return;
    try {
      var r = await db().rpc("my_plan");
      if (r.error) { if (gone(r.error)) P.off = true; return; }
      var d = r.data || {}, before = P.plan + "|" + P.mods.join(",");
      P.plan = d.plan || null; P.mods = Array.isArray(d.modules) ? d.modules : []; P.loaded = true;
      if (before !== P.plan + "|" + P.mods.join(",")) { mark(); leaveLocked(); }
    } catch (e) {}
  };

  /* ---------- the upgrade window ---------- */
  P.show = function (m) {
    var M = PL.MODULES[m] || { hi: m, en: m, what: [] }, has = PL.PACKAGES.filter(function (p) { return p.mods.indexOf(m) >= 0; }), cur = PL.pkg(P.plan);
    var box = document.getElementById("plan-dlg"); if (!box) { box = document.createElement("div"); box.id = "plan-dlg"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "plan-dlg-h"); box.style.cssText = "position:fixed;inset:0;z-index:9995;background:rgba(15,30,45,.55);display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto"; document.body.appendChild(box); }
    box.innerHTML = "<div class='panel' style='max-width:520px;width:100%;padding:18px;display:flex;flex-direction:column;gap:10px'>" +
      "<h3 id='plan-dlg-h' style='margin:0'>🔒 " + esc(M.hi) + " <span class='muted' style='font-weight:400;font-size:14px'>· " + esc(M.en) + "</span></h3>" +
      "<p style='margin:0'>यह सुविधा आपके पैकेज" + (cur ? " (<b>" + esc(cur.hi) + "</b>)" : "") + " में नहीं है। इसके लिए अगला पैकेज लें।<br><span class='muted' style='font-size:13px'>This is not in your package" + (cur ? " (" + esc(cur.en) + ")" : "") + ". Upgrade to use it.</span></p>" +
      "<div><b style='font-size:13px'>इसमें मिलता है:</b><ul style='margin:4px 0 0;padding-left:20px;font-size:13px'>" + M.what.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul></div>" +
      "<div><b style='font-size:13px'>किन पैकेज में है:</b> " + has.map(function (p) { return "<span class='badge' style='margin:2px'>" + esc(p.hi) + "</span>"; }).join("") + "</div>" +
      "<p class='muted' style='margin:0;font-size:12px'>आपका काम और फ़ाइलें सुरक्षित हैं — पैकेज बदलने पर कुछ नहीं मिटता।</p>" +
      "<div class='row' style='gap:8px;justify-content:flex-end;flex-wrap:wrap'><button type='button' class='btn ghost' id='plan-dlg-x'>बंद करें</button><a class='btn' id='plan-dlg-go' href='pricing.html?need=" + encodeURIComponent(m) + "' target='_blank' rel='noopener'>पैकेज देखें / Upgrade</a></div></div>";
    box.hidden = false; var go = document.getElementById("plan-dlg-go"); if (go) go.focus();
    try { U.logAct && U.logAct("upgrade_prompt", m); } catch (e) {}
  };
  function closeDlg() { var b = document.getElementById("plan-dlg"); if (b) b.hidden = true; }
  document.addEventListener("click", function (e) { var t = e.target; if (!t || !t.closest) return; if (t.id === "plan-dlg-x" || t.id === "plan-dlg") { closeDlg(); return; } if (t.closest("#plan-dlg-go")) setTimeout(closeDlg, 50); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") { var b = document.getElementById("plan-dlg"); if (b && !b.hidden) closeDlg(); } });

  /* ---------- catch presses on locked controls before their own handlers ---------- */
  function gateOf(el) { if (!el || !el.closest) return null; for (var i = 0; i < GATES.length; i++) { if (el.closest(GATES[i][0])) return GATES[i][1]; } return null; }
  document.addEventListener("click", function (e) {
    var m = gateOf(e.target); if (!m || P.has(m)) return;
    if (e.target.closest && e.target.closest("#sw-panel")) return;   /* the admin's module switches */
    e.preventDefault(); e.stopImmediatePropagation(); P.show(m);
  }, true);

  /* ---------- 🔒 on locked controls ---------- */
  function mark() {
    var all = document.querySelectorAll(GATES.map(function (g) { return g[0]; }).join(","));
    for (var i = 0; i < all.length; i++) { var el = all[i], m = gateOf(el), lock = !!m && !P.has(m);
      if (lock && el.dataset.eplock !== "1") { el.dataset.eplock = "1"; el.setAttribute("title", "🔒 " + ((PL.MODULES[m] || {}).hi || m) + " — आपके पैकेज में नहीं"); }
      else if (!lock && el.dataset.eplock === "1") { delete el.dataset.eplock; el.removeAttribute("title"); } }
  }
  /* a locked tab that is open (remembered from before, or opened by code) goes back to Estimates */
  function leaveLocked() { var m = S.tab && TABMOD[S.tab]; if (m && !P.has(m)) { S.tab = "estimates"; if (U.render) U.render(); if (U.toast) U.toast("🔒 " + ((PL.MODULES[m] || {}).hi || m) + " आपके पैकेज में नहीं है।"); } }
  var st = document.createElement("style");
  st.textContent = "[data-eplock='1']{opacity:.72}[data-eplock='1']::after{content:' 🔒';font-size:.85em}";
  document.head.appendChild(st);
  var mo = null, tm = 0;
  function watch() { if (mo || !window.MutationObserver) return; mo = new MutationObserver(function () { if (tm) return; tm = setTimeout(function () { tm = 0; if (P.loaded && P.plan) { mark(); leaveLocked(); } }, 150); }); mo.observe(document.body, { childList: true, subtree: true }); }

  /* ---------- super admin: package per user in the Users tab ---------- */
  async function loadAdmin() { if (P.admin === "loading" || P.off || !db()) return; P.admin = "loading";
    try { var r = await db().rpc("admin_plans"); if (r.error) { if (gone(r.error)) P.off = true; P.admin = {}; } else P.admin = r.data || {}; } catch (e) { P.admin = {}; }
    if (U.render) U.render(); }
  var cell0 = U.phoneCell;
  U.phoneCell = function (u) {
    var h = cell0 ? cell0(u) : ""; if (P.off || !S.me || !S.me.isOwner || u.role === "super_admin") return h;
    if (!P.admin || P.admin === "loading") { loadAdmin(); return h; }
    var cur = (P.admin[u.id] || {}).plan || "";
    return h + "<br><select class='in small' style='margin-top:3px' data-uplan='" + esc(u.id) + "' title='Package of this user' aria-label='Package of " + esc(u.full_name || u.name || "this user") + "'>" +
      "<option value=''" + (cur ? "" : " selected") + ">Package: none — everything open</option>" +
      PL.PACKAGES.map(function (p) { return "<option value='" + p.id + "'" + (p.id === cur ? " selected" : "") + ">Package: " + esc(p.en) + "</option>"; }).join("") + "</select>";
  };
  document.addEventListener("change", async function (e) {
    var t = e.target, uid = t && t.dataset && t.dataset.uplan; if (!uid) return;
    var v = t.value, r = await db().rpc("admin_set_plan", { p_uid: uid, p_plan: v || null });
    if (U.fail && U.fail(r, "Couldn't change the package.")) { loadAdmin(); return; }
    if (P.admin && P.admin !== "loading") { if (v) P.admin[uid] = Object.assign({}, P.admin[uid], { plan: v }); else delete P.admin[uid]; }
    if (U.toast) U.toast(v ? "Package set: " + (PL.pkg(v) || {}).en : "Package removed — everything open for this user");
  });

  /* ---------- when to load ---------- */
  var n0 = U.loadNotice; U.loadNotice = async function () { var r = n0 ? await n0.apply(this, arguments) : undefined; await P.load(); watch(); return r; };
  setInterval(function () { if (document.visibilityState !== "hidden") P.load(); }, 10 * 60000);
  watch();
  setTimeout(function () { P.load(); }, 6500);
})();
