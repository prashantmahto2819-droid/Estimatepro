/* Estimate Pro — estimates: projects, parts, items, measurement sheets, header, abstract preview, export */
(function () {
  "use strict";
  var EP = window.EP, S = EP.S, U = EP.ui, esc = U.esc, inr = U.inr;
  function db() { return U.db(); }
  function doc() { return S.est.cur ? S.est.cur.doc : null; }
  function ro() { return !S.est.cur || (S.est.owner !== S.me.id && !S.me.isOwner); }
  function findItem(id) { var d = doc(); return d ? d.items.filter(function (i) { return i.id === id; })[0] : null; }
  function curPart() { var d = doc(); if (!d) return null; if (!d.parts.some(function (p) { return p.id === S.est.part; })) S.est.part = d.parts[0].id; return S.est.part; }

  /* ---------- loading & saving ---------- */
  function rowToEst(x) { return { id: x.id, owner: x.owner, name: x.name, created: Date.parse(x.created_at), updated: Date.parse(x.updated_at), srvAt: Date.parse(x.updated_at), doc: EP.migrate(x) }; }
  var estReq = 0;
  U.watchEst = async function (owner, keepSel) {
    var changed = owner !== S.est.lastOwner;
    S.est.owner = owner; if (changed && !keepSel) S.est.selId = null; S.est.lastOwner = owner;
    var my = ++estReq;
    var r = await db().from("estimates").select("*").eq("owner", owner).order("created_at", { ascending: false });
    if (my !== estReq) return;
    if (r.error && U.off && U.off.isNet(r.error)) { var cached = await U.off.getList(owner); if (my !== estReq) return; if (cached) { r = { data: cached, error: null }; S.off.online = false; } }
    else if (!r.error && U.off) { if (U.off.pending()) { await U.off.sync(); var r2 = await db().from("estimates").select("*").eq("owner", owner).order("created_at", { ascending: false }); if (!r2.error) r = r2; if (my !== estReq) return; } U.off.putList(owner, r.data); }
    if (U.fail(r, "Couldn't load estimates. Reload to try again.")) return;
    S.est.list = r.data.map(rowToEst);
    if (owner === S.me.id) S.est.mine = S.est.list;
    if (!S.est.list.some(function (x) { return x.id === S.est.selId; })) S.est.selId = S.est.list.length ? S.est.list[0].id : null;
    pick(); U.render();
    if (owner === S.me.id && S.me.isOwner) U.loadUsers();
  };
  function pick() { var f = S.est.list.filter(function (x) { return x.id === S.est.selId; })[0]; S.est.cur = f || null; S.est.part = f ? f.doc.parts[0].id : null; S.est.open = {}; }
  var saveT = 0;
  function save(now) {
    var e = S.est.cur; if (!e || ro()) return; clearTimeout(saveT);
    saveT = setTimeout(async function () {
      saveT = 0; var d = e.doc;
      var r = await db().from("estimates").update({ name: e.name || "Untitled estimate", gst: +d.gst || 0, data: d }).eq("id", e.id);
      if (r.error && U.off && U.off.isNet(r.error)) { await U.off.queue(e); var so = document.getElementById("save-state"); if (so) so.textContent = "Saved on this device (no network)"; return; }
      if (U.fail(r, "Couldn't save. Check your connection.")) return;
      if (U.off) U.off.touch(e);
      e.updated = Date.now(); e.srvAt = Date.now(); if (U.auditTick) U.auditTick(e); var st = document.getElementById("save-state"); if (st) st.textContent = "Saved";
    }, now ? 0 : 600);
    var st = document.getElementById("save-state"); if (st) st.textContent = "Saving…";
  }
  /* undo / redo of changes to the open estimate (kept in memory while the app is open; typing in one field counts as one step) */
  var UN = { id: null, u: [], r: [], t: 0 };
  function snap(force) { var e = S.est.cur; if (!e) return; if (UN.id !== e.id) UN = { id: e.id, u: [], r: [], t: 0 }; var now = Date.now(), quick = !force && now - UN.t < 900; UN.t = now; if (quick) return; UN.u.push(JSON.stringify(e.doc)); if (UN.u.length > 40) UN.u.shift(); UN.r = []; }
  function undoRedo(redo) {
    var e = S.est.cur; if (!e || ro()) return; var from = redo ? UN.r : UN.u, to = redo ? UN.u : UN.r;
    if (UN.id !== e.id || !from.length) { U.toast(redo ? "Nothing to redo" : "Nothing to undo"); return; }
    to.push(JSON.stringify(e.doc)); e.doc = JSON.parse(from.pop()); UN.t = 0; S.est.open = {}; S.est.repl = null; S.est.joinOpen = false; curPart(); save(); U.render();
    U.toast((redo ? "Redone" : "Undone") + " — " + from.length + " more step" + (from.length === 1 ? "" : "s") + " to " + (redo ? "redo" : "undo"));
  }
  function change(fn, rerender) { if (ro()) return; snap(rerender !== false); fn(doc()); save(); if (rerender !== false) U.render(); }
  /* One SOR item (or one NS-library item) only once per part; the same item may repeat in other parts. */
  function dupe(d, part, b, c, libId, exceptId) {
    return (d.items || []).filter(function (i) { return i.part === part && i.id !== exceptId && (b === "x" ? (libId && i.b === "x" && i.x && i.x.libId === libId) : (i.b === b && i.c === c)); })[0] || null;
  }
  function dupeMsg(d, it) { return (it.b === "x" ? "This NS item" : "Item " + it.c) + " is already in " + partName(d, it.part) + " (Sl " + EP.slOf(d, it) + "). Opened it — add more measurement rows there instead."; }
  U.saveNow = async function () { var e = S.est.cur; if (!e || ro()) return; clearTimeout(saveT); saveT = 0; var r = await db().from("estimates").update({ name: e.name || "Untitled estimate", gst: +e.doc.gst || 0, data: e.doc }).eq("id", e.id); if (r.error && U.off && U.off.isNet(r.error)) { await U.off.queue(e); return; } if (!r.error) { if (U.off) U.off.touch(e); e.srvAt = Date.now(); if (U.auditTick) U.auditTick(e); var st = document.getElementById("save-state"); if (st) st.textContent = "Saved"; } };
  U.est = { doc: doc, change: change, findItem: findItem, ro: ro, curPart: curPart, dupe: dupe, dupeMsg: dupeMsg };
  async function newEstimate(name, d) {
    var r = await db().from("estimates").insert({ name: name, gst: d.gst, data: d, owner: S.me.id }).select("id").single();
    if (r.error && U.off && U.off.isNet(r.error)) {   // no network: make it on this device, it is sent to the server on sync
      var nid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, function () { return (Math.random() * 16 | 0).toString(16); });
      var ne = { id: nid, owner: S.me.id, name: name, created: Date.now(), updated: Date.now(), srvAt: null, doc: d };
      await U.off.queue(ne, "insert"); S.est.list.unshift(ne); if (S.est.owner === S.me.id) S.est.mine = S.est.list;
      S.est.selId = nid; S.est.pickOpen = false; S.est.sub = "items"; pick(); U.render(); U.toast("Created " + name + " on this device — it will sync when the network is back"); return nid;
    }
    if (U.fail(r, "Couldn't create the estimate.")) return;
    if (U.logAct) U.logAct("est_new", name);
    S.est.selId = r.data.id; S.est.pickOpen = false; S.est.lastOwner = S.me.id; S.est.sub = "items"; await U.watchEst(S.me.id, true); U.toast("Created " + name);
    return r.data.id;
  }
  /* used by the Design Studio "add quantities" destinations */
  U.est.create = newEstimate;
  U.est.newDoc = function (firmId) { return EP.newDoc(defaults(firmId)); };
  U.est.select = async function (id) {
    if (S.est.owner !== S.me.id) { S.est.selId = id; await U.watchEst(S.me.id, true); }
    else { S.est.selId = id; pick(); }
    return S.est.cur && S.est.cur.id === id;
  };
  /* ---------- copy an estimate (reuse items, measurements, header) ---------- */
  function copyPanel(e) {
    if (!S.est.copyOpen) return "";
    var mine = S.est.owner === S.me.id;
    return '<form class="panel copy-box" id="copy-form" novalidate><h3 style="margin:0">Copy this estimate</h3>' +
      '<p class="muted" style="margin:0;font-size:13px">A new estimate is created in ' + (mine ? "your projects" : "<strong>your</strong> projects (the original stays with its owner)") + ' with the same parts, items, rates entered for this estimate, NS item analyses, header, signatures and GST. Change what is different and keep the rest.</p>' +
      '<label class="fld"><span class="lbl">Name of the new estimate</span><input class="in" id="copy-name" value="' + esc("Copy of " + (e.name || "estimate")) + '" required></label>' +
      '<label class="row" style="gap:8px;align-items:center"><input type="checkbox" id="copy-q" checked> Keep quantities and measurement sheets</label>' +
      '<label class="row" style="gap:8px;align-items:center"><input type="checkbox" id="copy-work"> Keep "Name of work" in the header</label>' +
      '<div class="row" style="gap:8px"><button class="btn pri" type="submit">Create copy</button><button class="btn ghost" type="button" id="copy-cancel">Cancel</button></div></form>';
  }
  U.cloneDoc = function (src, keepQ, keepWork) {
    var d = JSON.parse(JSON.stringify(src)), map = {};
    d.items.forEach(function (it) { var n = EP.uid(); map[it.id] = n; it.id = n; });
    d.items.forEach(function (it) {
      if (!keepQ) { it.q = ""; it.meas = []; delete it.rchk; return; }
      (it.meas || []).forEach(function (r) { if (r.ref) r.ref = map[r.ref] || ""; });
      if (it.rchk && it.rchk.ref) it.rchk.ref = map[it.rchk.ref] || "";
    });
    d.items.forEach(function (it) { if (it.x && it.x.libId) delete it.x.libId; });
    if (!keepWork && d.header) d.header.work = "";
    return d;
  };
  async function copyEstimate() {
    var e = S.est.cur; if (!e) return;
    var nm = (document.getElementById("copy-name") || {}).value || "", keepQ = (document.getElementById("copy-q") || {}).checked, keepW = (document.getElementById("copy-work") || {}).checked;
    nm = nm.trim() || "Copy of " + (e.name || "estimate");
    var d = U.cloneDoc(e.doc, keepQ, keepW);
    S.est.copyOpen = false;
    await newEstimate(nm, d);
    var st = document.getElementById("save-state"); if (st) st.textContent = "Saved";
  }
  function defaults(firmId) {
    var d = S.me.defaults || {}, f = firmId ? firms().filter(function (x) { return x.id === firmId; })[0] : null;
    if (f) return { header: Object.assign({}, f.header, { work: "" }), signs: f.signs, gst: f.gst };
    return { header: d.header, signs: d.signs, gst: d.gst };
  }
  /* ---------- saved firms / letter-heads (stored in the user's profile) ---------- */
  function firms() { return ((S.me.defaults || {}).firms || []).slice(); }
  function firmBox(d, R) {
    var F = firms(), h = '<div class="firm-box"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end"><div class="grow" style="min-width:220px"><h3 style="margin:0 0 4px">Saved firms / letter-heads</h3><p class="muted" style="margin:0;font-size:13px">Save this header (organisation, office, project, signatures and GST) under a firm name and apply it to any estimate in one click.</p></div>';
    if (F.length) h += '<label class="fld" style="min-width:220px"><span class="lbl">Firm</span><select class="in" id="firm-sel">' + F.map(function (f) { return '<option value="' + esc(f.id) + '">' + esc(f.name) + "</option>"; }).join("") + "</select></label>" + (R ? "" : '<button type="button" class="btn sec sm" id="firm-apply">Apply to this estimate</button><button type="button" class="btn ghost sm" id="firm-del">Delete firm</button>');
    if (!R) h += '<form id="firm-form" class="row" style="gap:6px"><input class="in" id="firm-name" placeholder="Firm name, e.g. ' + esc((d.header.org || "SECL Gevra").slice(0, 30)) + '" aria-label="Firm name" required><button class="btn pri sm" type="submit">Save current header as firm</button></form>';
    return h + "</div></div>";
  }
  async function saveFirms(list, msg) {
    var def = Object.assign({}, S.me.defaults || {}, { firms: list });
    var r = await db().from("profiles").update({ defaults: def }).eq("id", S.me.id);
    if (U.fail(r, "Couldn't save the firm.")) return; S.me.defaults = def; U.toast(msg); U.render();
  }

  /* ---------- project bar: owner (super admin) + searchable project picker ---------- */
  function projBar() {
    var P = S.est, cur = P.cur, h = '<div class="panel proj-bar">';
    if ((S.me.isOwner || S.me.groupAdmin) && P.users.length > 1) {
      var info = {}; (P.usersInfo || []).forEach(function (u) { info[u.id] = u; });
      h += '<label class="fld pb-owner"><span class="lbl">Projects of</span><select id="est-owner" class="in">' + P.users.map(function (u) { var n = info[u] ? info[u].estimates : null; return '<option value="' + esc(u) + '"' + (u === P.owner ? " selected" : "") + ">" + esc((u === S.me.id ? "Me (" + (S.me.name || "you") + ")" : U.nameOf(u)) + (n != null ? " · " + n : "")) + "</option>"; }).join("") + "</select></label>";
    }
    h += '<div class="pb-pick"><span class="lbl">Project</span><button type="button" class="in pb-btn" id="proj-btn" aria-haspopup="listbox" aria-expanded="' + !!P.pickOpen + '"><span class="pb-name">' + (cur ? esc(cur.name || "Untitled estimate") : (P.list.length ? "Choose a project…" : "No projects yet")) + '</span><span class="muted pb-meta">' + (P.list.length ? P.list.length + " project" + (P.list.length > 1 ? "s" : "") : "") + ' ▾</span></button>';
    if (P.pickOpen) {
      var q = (P.pq || "").toLowerCase(), list = P.list.filter(function (e) { return !q || (e.name || "").toLowerCase().indexOf(q) >= 0 || ((e.doc.header || {}).work || "").toLowerCase().indexOf(q) >= 0; });
      h += '<div class="proj-pop" role="dialog" aria-label="Projects">';
      if (P.list.length > 5) h += '<input class="in" id="proj-q" placeholder="Search projects…" autocomplete="off" value="' + esc(P.pq || "") + '">';
      h += '<div class="pp-list" role="listbox">' + (list.length ? list.map(function (e) { var T = EP.totals(e.doc); return '<button type="button" role="option" data-est="' + esc(e.id) + '" aria-selected="' + (e.id === P.selId) + '"><strong>' + esc(e.name || "Untitled estimate") + '</strong><span class="muted">' + e.doc.items.length + " items · " + e.doc.parts.length + " part" + (e.doc.parts.length > 1 ? "s" : "") + " · ₹" + inr(T.aT, 0) + (e.updated ? " · " + U.when(new Date(e.updated).toISOString()) : "") + "</span></button>"; }).join("") : '<div class="muted" style="padding:8px">' + (P.list.length ? "No project matches." : "No projects yet.") + "</div>") + "</div>";
      if (P.owner === S.me.id) h += '<form id="new-est" class="row pp-new" style="gap:8px"><input id="new-name" class="in grow" placeholder="New estimate name" aria-label="New estimate name" required>' + (firms().length ? '<select class="in" id="new-firm" aria-label="Header" style="max-width:180px"><option value="">My default header</option>' + firms().map(function (f) { return '<option value="' + esc(f.id) + '">' + esc(f.name) + "</option>"; }).join("") + "</select>" : "") + '<button class="btn pri sm" type="submit">Create</button></form>' + (!P.list.length ? '<button type="button" class="btn sec sm" id="mk-example" style="white-space:normal;height:auto;text-align:left;padding:6px 10px">Create example: weigh-bridge (Part A + Part B)</button>' : "");
      h += "</div>";
    }
    h += "</div>";
    if (P.owner === S.me.id) h += '<button type="button" class="btn pri" id="proj-new">+ New estimate</button>';
    return h + "</div>";
  }
  function openPicker(focusNew) { S.est.pickOpen = true; U.render(); setTimeout(function () { var n = document.getElementById(focusNew ? "new-name" : (document.getElementById("proj-q") ? "proj-q" : "new-name")); if (n) n.focus(); }, 30); }
  document.addEventListener("mousedown", function (e) { if (S.est && S.est.pickOpen && !(e.target.closest && e.target.closest(".pb-pick,#proj-new"))) { S.est.pickOpen = false; var pp = document.querySelector(".proj-pop"); if (pp) pp.remove(); var b = document.getElementById("proj-btn"); if (b) b.setAttribute("aria-expanded", "false"); } });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && S.est && S.est.pickOpen) { S.est.pickOpen = false; U.render(); } });

  /* ---------- views ---------- */
  U.views.estimates = function () {
    var h = '<div class="est-grid">' + projBar() + "<section class='ed'>";
    var e = S.est.cur;
    if (!e) return h + '<div class="panel empty">' + (S.est.list.length ? "Pick a project from the list above." : "No projects yet. Create one with “+ New estimate” above.") + '</div></section></div>';
    var d = e.doc, T = EP.totals(d), sub = S.est.sub;
    h += '<div class="row ed-top"><div class="grow" style="min-width:0"><div class="lbl">' + (S.est.owner === S.me.id ? "My project" : "Project of " + esc(U.nameOf(S.est.owner))) + ' · <span id="save-state">' + (ro() ? "Read-only" : (S.off && (!S.off.online || S.off.pending) ? "Saved on this device" : "Saved")) + '</span></div><input id="est-name" class="in title-in" value="' + esc(e.name) + '" aria-label="Estimate name"' + (ro() ? " disabled" : "") + "></div>" + (U.sendButton ? U.sendButton() : "") + (ro() ? "" : '<button class="btn sec sm" id="est-undo" type="button" title="Undo the last change (Ctrl+Z)">↶ Undo</button><button class="btn sec sm" id="est-redo" type="button" title="Redo (Ctrl+Y)">↷ Redo</button>') + (S.est.copyOpen ? "" : '<button class="btn sec sm" id="copy-est" type="button">Copy estimate</button>') + (ro() ? "" : '<button class="btn ghost sm" id="del-est" type="button">Delete estimate</button>') + "</div>" + copyPanel(e);
    if (U.sendPanel) h += U.sendPanel();
    h += '<div class="stats"><div class="stat"><div class="lbl">Estimate cost (SOR)</div><div class="v">₹' + inr(T.s) + '</div></div><div class="stat"><div class="lbl">Updated cost</div><div class="v">₹' + inr(T.a) + '</div></div><div class="stat"><div class="lbl">GST ' + esc(d.gst) + '%</div><div class="v">₹' + inr(T.ag) + '</div></div><div class="stat"><div class="lbl">Grand total (updated)</div><div class="v">₹' + inr(T.aT) + "</div></div></div>";
    var bad = []; d.parts.forEach(function (p) { EP.partItems(d, p.id).forEach(function (it, i) { var c = EP.rateCheck(EP.lineRates(d, it)); if (c) bad.push((d.parts.length > 1 ? p.name.replace(/^Part\s*/i, "").split(/[-\u2014]/)[0].trim() + "-" : "") + (i + 1) + " (" + (it.b === "x" ? "NS" : it.c) + ")"); }); });
    if (bad.length) h += '<div class="ds-msg farmsg" role="alert" style="border-color:#c62828;margin:8px 0"><b>⚠ Rate to check:</b> item ' + esc(bad.join(", ")) + ' — the updated rate is less than half or more than double the SOR rate. Open the item and check its rate analysis.</div>';
    h += '<div class="seg subtabs" role="group" aria-label="Estimate sections">' + [["items", "Items & measurement"], ["sugg", "Suggested items by work type"], ["header", "Header, parts & GST"], ["abstract", "Abstract"], ["par", "Plinth area estimate"], ["check", "Analysis check"], ["versions", "Versions & review"], ["history", "History"], ["export", "Export to Excel"]].map(function (s) { return '<button type="button" data-sub="' + s[0] + '" aria-pressed="' + (sub === s[0]) + '">' + s[1] + "</button>"; }).join("") + "</div>";
    if (sub === "header") h += viewHeader(d); else if (sub === "check" && U.anCheckView) h += U.anCheckView(d); else if (sub === "abstract") h += viewAbstract(d); else if (sub === "par" && U.parView) h += U.parView(d); else if (sub === "export") h += viewExport(d); else if (sub === "sugg" && U.suggView) h += U.suggView(d); else if (sub === "versions" && U.versionsView) h += U.versionsView(d); else if (sub === "history" && U.historyView) h += U.historyView(d); else h += viewItems(d);
    return h + "</section></div>";
  };

  /* ----- items & measurement ----- */
  /* ready rows for common shapes: [menu label, details, No., L, B, D/H, Factor] — the user overwrites the example sizes */
  var SHAPES = [
    ["Triangle — ½ × base × height", "Triangle (base × height × ½)", "1", "3", "2", "", "0.5"],
    ["Circle — area, π d² / 4", "Circular area, dia 1.2 m (L = B = dia)", "1", "1.2", "1.2", "", "pi/4"],
    ["Trapezium — (a + b) / 2 × height", "Trapezium, parallel sides 3 m and 5 m, height 4 m", "1", "(3+5)/2", "4", "", ""],
    ["Cylinder / round column — π d² / 4 × height", "Round column dia 0.45 m, height 3 m (L = B = dia)", "1", "0.45", "0.45", "3", "pi/4"],
    ["Circular ring / well steining — π × mean dia × thickness × height", "Ring, mean dia 2.3 m, wall 0.3 m, height 1.5 m", "1", "pi*2.3", "0.3", "1.5", ""],
    ["Pipe surface / round face — π × dia × length", "Round surface, dia 0.3 m, length 6 m", "1", "pi*0.3", "6", "", ""],
    ["Cone or pyramid — ⅓ × base area × height", "Pyramid, base 2 × 2 m, height 1.5 m", "1", "2", "2", "1.5", "1/3"],
    ["Dome (hemisphere) surface — 2 π r²", "Dome surface, radius 1.5 m (L = B = radius)", "1", "1.5", "1.5", "", "2*pi"],
    ["Sloping roof — plan area × slope factor", "Sloping roof, plan 8 × 5 m, pitch 1 vertical in 3 horizontal", "1", "8", "5", "", "sqrt(1+(1/3)^2)"],
    ["Trench with side slopes — (top + bottom) / 2 × depth", "Trench 30 m long, top 1.8 m, bottom 0.9 m, depth 1.2 m", "1", "30", "(1.8+0.9)/2", "1.2", ""],
    ["Stair waist slab — sloping length", "Waist slab, going 2.5 m, rise 1.5 m, width 1.2 m, thickness 0.15 m", "1", "sqrt(2.5^2+1.5^2)", "1.2", "0.15", ""]
  ];
  var TYPES = [["+", "Add"], ["-", "Deduct"], ["h", "Heading"], ["st", "Sub-total"], ["nt", "Net total (adds − deductions)"], ["ref", "Add qty of another item"], ["refm", "Deduct qty of another item"], ["bbs", "Steel bar (BBS)"], ["pc", "Add % extra on rows above"]];
  /* ---- items list view: section-wise grouping, column widths, drag & drop ---- */
  var CW0 = [30, 44, 150, 320, 60, 90, 90, 110, 170, 120, 190], CWMIN = [24, 36, 90, 120, 44, 60, 70, 90, 100, 90, 120];
  function view() { if (!S.est.view) { var v = null; try { v = JSON.parse(localStorage.getItem("ep.estview") || "null"); } catch (e) {} S.est.view = v || {}; } return S.est.view; }
  function saveView() { try { localStorage.setItem("ep.estview", JSON.stringify(S.est.view || {})); } catch (e) {} }
  /* the section of an item: its SOR chapter (sub head), NS items together */
  function secOf(it) {
    if (it.b === "x") return { k: "~NS", n: "Non-SOR (NS) items" };
    var inf = EP.itemInfo(it), code = String(inf.code || it.c || ""), ch = code.split(".")[0], B = EP.BOOKS[it.b] || {}, nm = B.ch && B.ch[ch];
    return { k: it.b + "|" + ch, n: (nm ? ch + " · " + nm : "Chapter " + ch) + (B.name && Object.keys(EP.BOOKS).length > 1 ? "  — " + B.name : "") };
  }
  /* text an item is found by: Sl no., code, book, description, remarks, measurement details */
  function findText(d, it, i) { var inf = EP.itemInfo(it); return ("#" + (i + 1) + " " + (inf.code || "") + " " + (it.b === "x" ? "ns non-sor" : ((EP.BOOKS[it.b] || {}).name || "")) + " " + (inf.desc || "") + " " + (it.rem || "") + " " + (it.meas || []).map(function (m) { return m.d || ""; }).join(" ")).toLowerCase(); }
  function findMatch(txt, q) { if (!q) return true; return q.toLowerCase().split(/\s+/).filter(Boolean).every(function (w) { return /^#\d+$/.test(w) ? (" " + txt + " ").indexOf(" " + w + " ") >= 0 : txt.indexOf(w) >= 0; }); }
  /* hide the rows (and empty sections) that do not match; count matches in the other parts */
  function applyFind() {
    var q = (S.est.find || "").trim(), tb = document.querySelector("table.est tbody"), nEl = document.getElementById("est-find-n"); if (!tb) return;
    var n = 0, shown = {}; [].forEach.call(tb.querySelectorAll("tr.irow"), function (tr) { var ok = findMatch(tr.dataset.ftxt || "", q); tr.style.display = ok ? "" : "none"; if (ok) { n++; shown[tr.dataset.isec] = 1; } tr.classList.toggle("found", !!q && ok); });
    [].forEach.call(tb.querySelectorAll("tr.secrow"), function (tr) { tr.style.display = !q || shown[tr.dataset.secrow] ? "" : "none"; });
    if (!nEl) return; if (!q) { nEl.innerHTML = ""; return; }
    var d = doc(), pid = curPart(), other = []; if (d) d.parts.forEach(function (p) { if (p.id === pid) return; var c = 0; EP.partItems(d, p.id).forEach(function (it, i) { if (findMatch(findText(d, it, i), q)) c++; }); if (c) other.push("<button type='button' class='btn ghost sm' data-part='" + esc(p.id) + "'>" + esc(p.name) + " (" + c + ")</button>"); });
    nEl.innerHTML = n + " found here" + (other.length ? " · also in " + other.join(" ") : "");
  }
  U.estFind = applyFind;
  function secNum(k) { if (k === "~NS") return 1e9; var ch = k.split("|")[1]; return parseFloat(ch) || 9e8; }
  /* move item ids before / after another item (or to the end of a part) — keeps the part's order */
  function moveItems(d, ids, targetId, after) {
    var mv = d.items.filter(function (x) { return ids.indexOf(x.id) >= 0; }); if (!mv.length || ids.indexOf(targetId) >= 0) return false;
    var rest = d.items.filter(function (x) { return ids.indexOf(x.id) < 0; }), t = rest.filter(function (x) { return x.id === targetId; })[0]; if (!t) return false;
    var at = rest.indexOf(t) + (after ? 1 : 0); mv.forEach(function (x) { x.part = t.part; });
    d.items = rest.slice(0, at).concat(mv, rest.slice(at)); return true;
  }
  function viewItems(d) {
    var pid = curPart(), R = ro();
    var h = '<div class="row" style="gap:8px;flex-wrap:wrap"><div class="seg" role="group" aria-label="Parts">' + d.parts.map(function (p) { var n = EP.partItems(d, p.id).length; return '<button type="button" data-part="' + esc(p.id) + '" aria-pressed="' + (p.id === pid) + '">' + esc(p.name) + ' <span class="cnt">(' + n + ")</span></button>"; }).join("") + "</div>" + (R ? "" : '<button type="button" class="btn ghost sm" id="add-part">+ Add part</button>') + "</div>";
    if (!R && S.est.repl) h += replBar(d);
    if (!R && !S.est.repl) h += dupBar(d, pid);
    if (!R) h += '<div class="row add-row"><div class="grow" style="position:relative"><input id="add-q" class="in" style="width:100%" placeholder="Add item to ' + esc(partName(d, pid)) + ': code (6.34.2, 3.3) or words — English or site words (gitti, sariya, khudai, pcc, wbm)" aria-label="Search items to add" autocomplete="off" value="' + esc(S.est.addQ) + '">' + addDropdown() + '</div><select class="in" id="add-book" aria-label="Search in" style="width:auto">' + bookOpts() + '</select><select class="in" id="add-ch" aria-label="Chapter" style="width:auto;max-width:260px">' + chOpts() + '</select><button type="button" class="btn sec" id="add-x">+ Non-SOR (NS) item</button><button type="button" class="btn sec" data-sub="sugg" title="Buildings, roads, drains, culverts, garden, dust suppression, interior, cladding…">Browse by work type</button></div>';
    var items = EP.partItems(d, pid), V = view(), cw = (V.cw || CW0).map(function (w, i) { return Math.max(CWMIN[i] || 24, w); }), secOn = !!V.sec;
    /* view bar: section-wise or plain list, full descriptions, column widths (like Excel: drag a column border) */
    var fq = S.est.find || "";
    h += '<div class="row" style="gap:8px;align-items:center;margin:6px 0"><input id="est-find" class="in grow" type="search" placeholder="Find an item in this estimate — code (5.2.2), Sl no. (#12) or words (shuttering, steel)" aria-label="Find an item in this estimate" value="' + esc(fq) + '" autocomplete="off"><span id="est-find-n" class="muted" role="status" style="font-size:13px;white-space:nowrap"></span></div>';
    h += '<div class="row estvbar" style="gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0"><div class="seg" role="group" aria-label="List view"><button type="button" data-evw="list" aria-pressed="' + !secOn + '">List</button><button type="button" data-evw="sec" aria-pressed="' + secOn + '">Section-wise</button></div>' +
      '<label class="row" style="gap:6px;font-size:13px"><input type="checkbox" data-evwrap="1"' + (V.wrap ? " checked" : "") + '> Full description</label>' +
      (V.cw ? '<button type="button" class="btn ghost sm" data-evcw="1">Reset column widths</button>' : "") +
      (secOn && !R ? '<button type="button" class="btn ghost sm" data-evarr="1" title="Put the items of each section together, sections in SOR chapter order">Arrange items section-wise</button>' : "") +
      '<span class="muted" style="font-size:12px">' + (R ? "Drag a column border to widen it." : "Drag ⠿ to move an item" + (secOn ? " or a whole section" : "") + " · drag a column border to widen it · tap a description to see all of it") + "</span></div>";
    var COLS = ["", "Sl", "SOR & item", "Description", "Unit", "Qty", "SOR rate ₹", "SOR amount ₹", "Updated rate ₹", "Updated amount ₹", ""], NUMC = { 1: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 1 };
    h += '<div class="tw"><table class="t est' + (V.wrap ? " wrapd" : "") + '" style="table-layout:fixed;width:' + cw.reduce(function (a, b) { return a + b; }, 0) + 'px"><colgroup>' + cw.map(function (w, i) { return '<col data-ci="' + i + '" style="width:' + w + 'px">'; }).join("") + "</colgroup><thead><tr>" +
      COLS.map(function (c, i) { return "<th" + (NUMC[i] ? " class='num'" : "") + " style='position:relative'>" + c + (i < COLS.length - 1 ? "<span class='cres' data-cres='" + i + "' title='Drag to widen / narrow' aria-hidden='true'></span>" : "") + "</th>"; }).join("") + "</tr></thead><tbody>";
    var ts = 0, ta = 0, rows = items.map(function (it, i) { return { it: it, i: i, sec: secOf(it) }; });
    if (secOn) { var so = []; rows.forEach(function (r) { if (so.indexOf(r.sec.k) < 0) so.push(r.sec.k); }); rows.sort(function (a, b) { return so.indexOf(a.sec.k) - so.indexOf(b.sec.k) || a.i - b.i; }); }
    var lastSec = null, shut = S.est.secShut || (S.est.secShut = {});
    rows.forEach(function (row) {
      var it = row.it, i = row.i;
      if (secOn && row.sec.k !== lastSec) {
        lastSec = row.sec.k; var mem = rows.filter(function (x) { return x.sec.k === row.sec.k; }), ss = 0, sa = 0; mem.forEach(function (x) { var rr = EP.lineRates(d, x.it); ss += rr.sa; sa += rr.aa; });
        var sk = pid + "|" + row.sec.k, cl = !!shut[sk];
        h += "<tr class='secrow' data-secrow='" + esc(row.sec.k) + "'><td class='dh'>" + (R ? "" : "<span class='drag' data-dragsec='" + esc(row.sec.k) + "' title='Drag to move this whole section' aria-label='Move section'>⠿</span>") + "</td><td colspan='6'><button type='button' class='btn ghost sm' data-secshut='" + esc(sk) + "' aria-expanded='" + !cl + "'>" + (cl ? "▸" : "▾") + "</button> <b>" + esc(row.sec.n) + "</b> <span class='muted'>(" + mem.length + " item" + (mem.length > 1 ? "s" : "") + ")</span></td><td class='num'><b>" + inr(ss) + "</b></td><td></td><td class='num'><b>" + inr(sa) + "</b></td><td></td></tr>";
      }
      if (secOn && shut[pid + "|" + row.sec.k]) { var rr2 = EP.lineRates(d, it); ts += rr2.sa; ta += rr2.aa; return; }
      var inf = EP.itemInfo(it), r = EP.lineRates(d, it), m = EP.measSum(d, it), open = !!S.est.open[it.id];
      ts += r.sa; ta += r.aa;
      var qcell = m.n ? '<span class="qv">' + U.qfmt(r.q) + "</span>" : "<input class='in small n' id='iq-" + it.id + "' data-iq='" + it.id + "' value='" + esc(it.q || "") + "' inputmode='decimal' aria-label='Quantity'" + (R ? " disabled" : "") + ">";
      h += "<tr class='irow" + (open ? " open" : "") + (S.est.descOpen && S.est.descOpen[it.id] ? " dopen" : "") + "' data-iid='" + it.id + "' data-ftxt='" + esc(findText(d, it, i)) + "' data-isec='" + esc(row.sec.k) + "' data-pic='" + esc(it.b === "x" ? "|" : it.b + "|" + inf.code) + "' data-pdesc='" + esc(inf.desc) + "' data-punit='" + esc(inf.unit) + "'><td class='dh'>" + (R ? "" : "<span class='drag' data-dragit='" + it.id + "' title='Drag to move this item' aria-label='Move item'>⠿</span>") + "</td><td class='num'>" + (i + 1) + "</td><td class='pc' style='white-space:nowrap'><span class='sw " + (it.b.indexOf("u:") === 0 ? "u" : it.b) + "'></span>" + esc(it.b === "x" ? "Non-SOR" : (EP.BOOKS[it.b] || {}).name || "SOR") + "<br><strong>" + esc(inf.code) + "</strong> <button type='button' class='pic-b' data-picb='1' title='Picture of this item' aria-label='Picture of this item'>🖼</button></td><td class='pc'><div class='desc' data-dtog='" + it.id + "' title='Tap to see all / less'>" + esc(inf.desc) + "</div>" + (inf.missing ? "<span class='badge warn'>Not in SOR</span>" : "") + "</td><td>" + esc(inf.unit) + "</td><td class='num'>" + qcell + "</td><td class='num'>" + inr(r.s) + "</td><td class='num'>" + inr(r.sa) + "</td><td class='num'>" + inr(r.a) + (Math.abs((r.a || 0) - (r.s || 0)) > 0.004 ? "<br><span class='badge ed'>" + esc(r.how) + "</span>" : "") + "</td><td class='num'>" + inr(r.aa) + "</td>" +
        "<td class='acts'><button class='btn " + (open ? "pri" : "sec") + " sm' data-open='" + it.id + "' aria-expanded='" + open + "'>" + (open ? "Close" : "Measure" + (m.n ? " (" + m.n + ")" : "")) + "</button>" + (R ? "" : "<button class='btn ghost sm' data-mv='" + it.id + "|-1' aria-label='Move up'>↑</button><button class='btn ghost sm' data-mv='" + it.id + "|1' aria-label='Move down'>↓</button><button class='btn ghost sm' data-del='" + it.id + "' aria-label='Remove item'>✕</button>") + "</td></tr>";

    });
    if (!items.length) h += "<tr><td colspan='11' class='empty'>No items in " + esc(partName(d, pid)) + " yet. Search above to add from CPWD DSOR 2023, CPWD DSR 2021, MPPWD SOR 2017, DSR Horticulture 2018 or your own SOR.</td></tr>";
    h += "</tbody><tfoot><tr><td colspan='7'>Total " + esc(partName(d, pid)) + "</td><td class='num'>" + inr(ts) + "</td><td></td><td class='num'>" + inr(ta) + "</td><td></td></tr></tfoot></table></div>";
    var oi = items.filter(function (x) { return S.est.open[x.id]; })[0];
    if (oi) { var inf2 = EP.itemInfo(oi); h += "<div class='panel mpanel' id='mpanel'><div class='row'><h3 class='grow'>Measurement · " + esc(partName(d, pid)) + " item " + EP.slOf(d, oi) + (inf2.code ? " · " + esc(inf2.code) : "") + "</h3><button class='btn ghost sm' data-open='" + oi.id + "'>Close</button></div><p class='muted' style='margin:0'>" + esc(inf2.desc) + "</p>" + measEditor(d, oi) + "</div>"; }
    return h;
  }
  function partName(d, id) { var p = d.parts.filter(function (x) { return x.id === id; })[0]; return p ? p.name : ""; }
  function measEditor(d, it) {
    var R = ro(), inf = EP.itemInfo(it), m = EP.measSum(d, it), kg = EP.isSteelUnit(inf.unit) || (it.meas || []).some(function (r) { return r.sec || r.k === "bbs"; }), uf = EP.unitFactor(inf.unit);
    var h = '<div class="meas">', MU = EP.itemQk(it) !== 1 ? "" : " (m)";   // rows converted from another unit are not in metres
    if (it.b === "x") {
      var x = it.x || {}, nsc = EP.withGst(d, function () { return EP.nsCalc(x); });
      h += '<div class="grid2"><label class="fld wide"><span class="lbl">Description</span><textarea class="in" rows="2" id="x-desc-' + it.id + '" data-x="' + it.id + '|desc"' + (R ? " disabled" : "") + ">" + esc(x.desc || "") + '</textarea></label><label class="fld"><span class="lbl">Unit</span><input class="in" id="x-unit-' + it.id + '" data-x="' + it.id + '|unit" value="' + esc(x.unit || "") + '"' + (R ? " disabled" : "") + '></label><label class="fld"><span class="lbl">Basis (printed as remark)</span><input class="in" id="x-src-' + it.id + '" data-x="' + it.id + '|src" value="' + esc(x.src || "") + '" placeholder="As per market quote"' + (R ? " disabled" : "") + '></label><label class="fld"><span class="lbl">Estimate rate ₹' + (nsc ? " (blank = analysis)" : "") + '</span><input class="in n" id="x-sor-' + it.id + '" data-x="' + it.id + '|sor" value="' + esc(x.sor || "") + '" placeholder="' + (nsc ? "Analysis: " + inr(nsc.rate) : "") + '"' + (R ? " disabled" : "") + '></label><label class="fld"><span class="lbl">Updated rate ₹ (blank = ' + (nsc ? "analysis" : "same") + ')</span><input class="in n" id="x-an-' + it.id + '" data-x="' + it.id + '|an" value="' + esc(x.an || "") + '" placeholder="' + (nsc ? "Analysis: " + inr(nsc.rate) : "") + '"' + (R ? " disabled" : "") + "></label></div>";
      h += "<label class='row' style='gap:6px;align-items:center;margin:4px 0 6px;font-size:13px'><input type='checkbox' data-xg='" + it.id + "'" + (x.gstIn ? " checked" : "") + (R ? " disabled" : "") + "> Rate already includes GST — no GST is added on this item in the abstract" + (x.par ? " (CPWD Plinth Area Rate, note 1 of the book)" : "") + "</label>";
      h += U.nsPanel ? EP.withGst(d, function () { return U.nsPanel(it, R); }) : "";
    }
    h += "<div class='mtw'><table class='t mt'><thead><tr><th>Type</th><th>Details</th>" + (kg ? "<th>Steel section (IS)</th>" : "") + "<th class='num'>No.</th><th class='num'>L" + MU + "</th><th class='num'>B" + MU + "</th><th class='num'>D / H" + MU + "</th><th class='num'>Factor</th><th class='num'>Qty " + esc(EP.itemQk(it) !== 1 ? it.qu : inf.unit) + "</th><th></th></tr></thead><tbody>";
    (it.meas || []).forEach(function (r, ri) {
      var k = it.id + "|" + ri, id = "m-" + it.id + "-" + ri + "-", q = EP.rowQty(d, r, 0, it);
      function inp(f, ph, cls) { return "<input class='in small " + (cls || "n") + "' id='" + id + f + "' data-mf='" + k + "|" + f + "' value='" + esc(r[f] == null ? "" : r[f]) + "' placeholder='" + (ph || "") + "' aria-label='" + f + "'" + (R ? " disabled" : "") + ">"; }
      h += "<tr data-mrow='" + k + "' class='k" + (r.k === "-" ? "m" : r.k === "h" ? "h" : r.k === "st" || r.k === "nt" ? "s" : r.k === "refm" ? "m" : r.k === "ref" ? "r" : "p") + "'><td style='white-space:nowrap'>" + (R ? "" : "<span data-mdrag='" + k + "' title='Drag to move this row up or down' aria-label='Drag to move this row' style='cursor:grab;touch-action:none;user-select:none;display:inline-block;padding:6px 6px 6px 0;color:#7a8794;font-size:16px;line-height:1;vertical-align:middle'>\u283f</span>") + "<select class='in small' style='width:calc(100% - 26px);vertical-align:middle' data-mk='" + k + "' aria-label='Row type'" + (R ? " disabled" : "") + ">" + TYPES.map(function (t) { return "<option value='" + t[0] + "'" + (r.k === t[0] ? " selected" : "") + ">" + t[1] + "</option>"; }).join("") + "</select></td>";
      if (r.k === "bbs") { r.uf = uf; h += U.bbsCells(d, it, r, k, id, R, kg); }
      else if (r.k === "st" || r.k === "nt") {
        h += "<td>" + inp("d", r.k === "nt" ? "e.g. Total wall of room 1 (after deductions)" : "Sub-total label, e.g. Total deductions", "wide") + "</td>" + (kg ? "<td></td>" : "") + "<td colspan='5' class='muted' style='font-size:12px'>" + (r.k === "nt" ? "Additions minus deductions since the previous net total." : "Rows above, back to the previous sub-total (a block of deductions only shows as a positive total).") + " Doesn't change the item's net quantity.</td>";
      } else if (r.k === "pc") {
        h += "<td>" + inp("d", "e.g. 5% extra (laps & wastage)", "wide") + "</td>" + (kg ? "<td></td>" : "") + "<td colspan='4' class='muted' style='font-size:12px'>% of all rows above (additions − deductions), e.g. 5 for 5 % extra steel. In a merged item it takes only the rows of its own Part block.</td><td class='num'>" + inp("f", "% e.g. 5") + "<span class='unit-s'>%</span></td>";
      } else if (EP.isRef(r)) {
        var others = d.items.filter(function (x) { return x.id !== it.id; });
        h += "<td>" + inp("d", "Note (optional)", "wide") + "<select class='in small' style='margin-top:4px;max-width:100%' data-mref='" + k + "' aria-label='Take quantity from item'" + (R ? " disabled" : "") + "><option value=''>Take quantity from item…</option>" + others.map(function (o) { var oi = EP.itemInfo(o); return "<option value='" + o.id + "'" + (r.ref === o.id ? " selected" : "") + ">" + esc(partName(d, o.part) + " #" + EP.slOf(d, o) + " · " + (oi.code || "") + " · " + oi.desc.slice(0, 60) + " (" + U.qfmt(EP.itemQty(d, o)) + " " + oi.unit + ")") + "</option>"; }).join("") + "</select>" + (function () { var tt = r.ref && findItem(r.ref), PP = tt ? EP.measParts(d, tt, 1) : []; if (!tt) return "";
            var hh = PP.length ? "<select class='in small' style='margin-top:4px;max-width:100%' data-msub='" + k + "' aria-label='Whole item or one part of it'" + (R ? " disabled" : "") + "><option value=''>Whole item — " + U.qfmt(EP.itemQty(d, tt)) + " " + esc(EP.itemInfo(tt).unit) + "</option>" + PP.map(function (p) { return "<option value='" + esc(p.label) + "'" + (r.sub === p.label ? " selected" : "") + ">Only part: " + esc(p.label.slice(0, 50)) + " — " + U.qfmt(EP.r3(p.qty * EP.itemQk(tt))) + " " + esc(EP.itemInfo(tt).unit) + "</option>"; }).join("") + (r.sub && !PP.some(function (p) { return p.label === r.sub; }) ? "<option value='" + esc(r.sub) + "' selected>Part \u201c" + esc(r.sub) + "\u201d — not found in that item now (0)</option>" : "") + "</select>" : "";
            if (!R && (tt.meas || []).length) hh += "<div style='margin-top:4px'><button class='btn ghost sm' data-mcopy='" + k + "' title='Put the measurement rows themselves here (with their details and sizes) in place of this linked row. They are a copy: later changes in that item do not come here.'>\u29c9 Copy " + (r.sub ? "this part\u2019s rows" : "its rows") + " here instead</button></div>";
            return hh; })() + (U.thumbCell ? U.thumbCell(d, r, k, R) : "") + "</td>" + (kg ? "<td></td>" : "") +
          "<td class='num'>" + inp("no", "1") + "</td><td colspan='3'><select class='in small' data-mm='" + k + "' aria-label='How'" + (R ? " disabled" : "") + ">" + Object.keys(EP.REFMODE).map(function (m) { return "<option value='" + m + "'" + ((r.m || "x") === m ? " selected" : "") + ">" + EP.REFMODE[m] + "</option>"; }).join("") + "</select></td><td class='num'>" + inp("n", r.m === "pct" ? "% e.g. 1" : r.m === "kgcum" ? "kg e.g. 50" : "1") + (r.m === "pct" ? "<span class='unit-s'>%</span>" : r.m === "kgcum" ? "<span class='unit-s'>kg/cum</span>" : "") + "</td>";
      } else {
        h += "<td>" + inp("d", r.k === "-" ? "e.g. Door D1" : r.k === "h" ? "Heading, e.g. Main building (sizes optional)" : "e.g. Main building", "wide") + (r.src && r.src.cad ? "<div class='muted' style='font-size:11px;margin-top:2px' title='Measured in CAD Studio on " + esc(new Date(r.src.at).toLocaleString("en-IN")) + "'>📐 From drawing “" + esc(r.src.name || "") + "” (" + ({ L: "length", A: "area", V: "area × depth", VL: "length × width × depth", N: "count", M: "weight" }[r.src.kind] || "") + ")</div>" : "") + "</td>";
        if (kg) { var sg0 = steelGroup(r); h += "<td><select class='in small' data-msecg='" + k + "' aria-label='Steel section type'" + (R ? " disabled" : "") + ">" + steelGroups(sg0) + "</select>" + (sg0 ? "<select class='in small' data-msec='" + k + "' aria-label='Steel section'" + (R ? " disabled" : "") + " style='margin-top:3px'><option value=''>— pick size —</option>" + steelOptions(r.sec, sg0) + "</select>" : "") + "</td>"; }
        var fph = r.sec === "__pct" ? "% e.g. 1" : r.sec === "__manual" ? "kg/m" : r.sec ? "" : "×";
        h += "<td class='num'>" + inp("n") + "</td><td class='num'>" + inp("l") + "</td><td class='num'>" + inp("b") + "</td><td class='num'>" + inp("h") + "</td><td class='num'>" + inp("f", fph) + (r.sec === "__pct" ? "<span class='unit-s'>%</span>" : r.sec === "__manual" ? "<span class='unit-s'>kg/m</span>" : "") + "</td>";
      }
      h += "<td class='num'>" + (r.k === "st" || r.k === "nt" ? "<span class='qv'><strong>" + U.qfmt(EP.subTotal(d, it, ri)) + "</strong></span>" : r.k === "h" && !EP.hasDims(r) ? "<span class='muted' style='font-size:11px'>heading</span>" : (EP.isRef(r) || r.k === "bbs" || r.k === "pc" ? "<span class='qv'>" + (r.k === "refm" ? "− " : "") + U.qfmt(q) + "</span>" : "<input class='in small n' id='" + id + "q' data-mf='" + k + "|q' value='" + esc(r.q == null ? "" : r.q) + "' placeholder='" + U.qfmt(q) + "' aria-label='Quantity (blank = calculated)'" + (R ? " disabled" : "") + ">")) + "</td><td>" + (R ? "" : "<span style='white-space:nowrap'><button class='btn ghost sm' data-mins='" + k + "' aria-label='Add an empty row below this one' title='Add an empty row below this one'>\uff0b</button><button class='btn ghost sm' data-mdup='" + k + "' aria-label='Copy this row below' title='Copy this row below'>⧉</button><button class='btn ghost sm' data-mdel='" + k + "' aria-label='Delete row'>✕</button></span>") + "</td></tr>";
    });
    if (!(it.meas || []).length) h += "<tr><td colspan='" + (kg ? 10 : 9) + "' class='muted'>No measurement rows. The quantity typed in the item row is used. Add rows to calculate No. × L × B × D × factor.</td></tr>";
    h += "</tbody></table></div>";
    if (!R) h += "<div class='row' style='gap:6px;flex-wrap:wrap'><button class='btn sec sm' data-madd='" + it.id + "|+'>+ Row</button><button class='btn sec sm' data-madd='" + it.id + "|-'>+ Deduction</button><button class='btn sec sm' data-madd='" + it.id + "|h'>+ Heading</button><button class='btn sec sm' data-madd='" + it.id + "|st'>+ Sub-total</button><button class='btn sec sm' data-madd='" + it.id + "|nt'>+ Net total</button><button class='btn sec sm' data-madd='" + it.id + "|ref'>+ Add qty of another item</button><button class='btn sec sm' data-madd='" + it.id + "|refm'>− Deduct qty of another item</button>" +
      "<select class='in small' style='width:auto' data-mshape='" + it.id + "' aria-label='Add a shape row'><option value=''>+ Shape row…</option>" + SHAPES.map(function (sh, si) { return "<option value='" + si + "'>" + esc(sh[0]) + "</option>"; }).join("") + "</select></div>" +
      (MU === "" ? "<p class='muted' style='font-size:12px;margin:4px 0 0'>These rows are measured in <b>" + esc(it.qu || "") + "</b> (see Convert below) — type plain numbers in that unit. Sums like <b>(3+5)/2</b> and <b>pi*0.6^2/4</b> work.</p>" : "<p class='muted' style='font-size:12px;margin:4px 0 0'>Sizes are in metres. You can also type <b>10'6\"</b>, <b>450mm</b>, <b>30cm</b>, <b>12ft</b> — they are read as metres — and sums like <b>(3+5)/2</b>, <b>pi*0.6^2/4</b>, <b>sqrt(3^2+4^2)</b>.</p>");
    if (kg && U.rfTools) h += U.rfTools(d, it, R);
    var cvOn = EP.itemQk(it) !== 1, mu0 = cvOn ? it.qu : inf.unit;
    h += "<div class='msum'><span>Additions <strong>" + U.qfmt(m.plus) + "</strong></span><span>− Deductions <strong>" + U.qfmt(m.minus) + "</strong></span>" + (cvOn ? "<span>= <strong>" + U.qfmt(m.net) + " " + esc(mu0) + "</strong> → converted</span>" : "") + "<span>= Net quantity used in abstract <strong>" + U.qfmt(EP.itemQty(d, it)) + " " + esc(inf.unit) + "</strong></span></div>";
    /* convert the measured total into the item's unit (e.g. area in sqm → number of sheets) */
    var qsz = it.qsz != null && it.qsz !== "" ? it.qsz : (cvOn ? String(+(1 / EP.itemQk(it)).toPrecision(6)) : "");
    h += "<details class='qcv' data-qcvd='" + it.id + "'" + ((S.est.cvOpen === it.id || (cvOn && S.est.cvOpen !== "-" + it.id)) ? " open" : "") + "><summary>⇄ Convert the measured quantity to another unit (e.g. sqm → nos)" + (cvOn ? " — on" : "") + "</summary><div class='row' style='gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px'>" +
      (function () { var iu = EP.units.get(inf.unit), CH = { L: ["ft", "in", "mm", "km"], A: ["sqft", "sqyd", "acre", "hectare", "decimal"], V: ["cft", "brass", "litre"], M: ["kg", "quintal", "tonne"], N: ["dozen", "100 nos", "1000 nos"] }[iu ? iu.dim : ""]; if (!CH || R) return "";
        return "<div class='row' style='gap:6px;flex-wrap:wrap;align-items:center;width:100%'><span class='muted' style='font-size:12px'>Quick: my rows are in</span>" + CH.filter(function (u) { var g = EP.units.get(u); return g && g.id !== iu.id; }).map(function (u) { return "<button type='button' class='btn " + (it.qu === u ? "pri" : "ghost") + " sm' data-qcvp='" + it.id + "|" + u + "'>" + u + "</button>"; }).join("") + (cvOn ? "<button type='button' class='btn ghost sm' data-qcvp='" + it.id + "|'>✕ no conversion</button>" : "") + "</div>"; })() +
      "<span>Rows above are measured in</span><input class='in small' style='width:80px' id='qcv-u-" + it.id + "' data-qcv='" + it.id + "|qu' value='" + esc(it.qu || "") + "' placeholder='sqm'" + (R ? " disabled" : "") + ">" +
      "<span>and 1 " + esc(inf.unit) + " =</span><input class='in small n' style='width:110px' id='qcv-s-" + it.id + "' data-qcv='" + it.id + "|qsz' value='" + esc(qsz) + "' placeholder='e.g. 0.418'" + (R ? " disabled" : "") + "><span>" + esc(it.qu || "measured unit") + "</span>" +
      "<label class='row' style='gap:4px;align-items:center'><input type='checkbox' data-qcv='" + it.id + "|qceil'" + (it.qceil ? " checked" : "") + (R ? " disabled" : "") + ">Round up to a whole number</label>" +
      (cvOn ? "<span class='muted' style='font-size:12px'>" + U.qfmt(m.net) + " " + esc(it.qu) + " ÷ " + esc(qsz) + " = " + U.qfmt(EP.r3(m.net * EP.itemQk(it))) + (it.qceil ? " → " + U.qfmt(EP.itemQty(d, it)) : "") + " " + esc(inf.unit) + "</span>" : "<span class='muted' style='font-size:12px'>Also change the item unit to the new unit (e.g. nos). Example: sheet 1.5 × 3 ft = 4.5 sq ft = 0.418 sqm.</span>") + "</div></details>";
    if (U.replaceTools) h += U.replaceTools(d, it, R);
    if (S.anchk && S.anchk.back === it.id) h += "<div class='row' style='gap:8px;align-items:center;margin:6px 0'><button type='button' class='btn pri sm' data-anback='1'>← Back to Analysis check</button><span class='muted' style='font-size:12px'>Opened from Analysis check. Edit the analysis below, then go back.</span></div>";
    if (U.anBanner) h += U.anBanner(it, R);
    var fnote = it.b !== "x" && EP.farNote ? EP.farNote(it.b, it.c) : "";
    if (fnote) h += "<div class='ds-msg farmsg' role='note'><b>MoRTH analysis differs a lot from the SOR rate.</b> " + esc(fnote) + "</div>";
    var rchk = EP.rateCheck ? EP.rateCheck(EP.lineRates(d, it)) : "";
    if (rchk) h += "<div class='ds-msg farmsg' role='alert' style='border-color:#c62828'><b>⚠ Check this rate:</b> " + esc(rchk) + ". If the analysis was edited for this estimate, open “Check / edit rate analysis” and correct the quantities or reset them to the book.</div>";
    if (it.b !== "x" && U.savedAnBox && U.savedFor && U.savedFor(it.b, it.c).length && !(S.anchk && S.anchk.open[it.id])) h += U.savedAnBox(it, R);
    if (it.b !== "x" && U.anTable) { var aop = !!(S.anchk && S.anchk.open[it.id]); h += "<div class='row' style='gap:8px;align-items:center;flex-wrap:wrap'><button type='button' class='btn " + (aop ? "pri" : "sec") + " sm' data-anop='" + it.id + "'>" + (aop ? "Hide rate analysis" : "Check / edit rate analysis") + "</button><span class='muted' style='font-size:12px'>" + esc(U.anStatus(d, it).msg) + "</span></div>" + (aop ? U.anTable(d, it, R) : ""); }
    var lib = it.b === "x" ? null : EP.anRate(it.b, it.c);
    if (!R) { var tw = twinsOf(d, it); if (tw.length) h += "<div class='row' style='gap:8px;align-items:center;flex-wrap:wrap'><button type='button' class='btn pri sm' data-mrgtw='" + it.id + "'>⇄ Merge the other " + esc(it.c) + " (Sl " + tw.map(function (i) { return EP.slOf(d, i); }).join(", ") + ") into this item</button><span class='muted' style='font-size:12px'>The same item is in this part more than once. Their measurements come here as Part A, Part B … with sub-totals.</span></div>"; }
    if (!R) h += "<div class='row' style='gap:8px;align-items:center;flex-wrap:wrap'><button type='button' class='btn sec sm' data-repl='" + it.id + "'>🔁 Change this item / merge into another</button><span class='muted' style='font-size:12px'>Pick another SOR item, or any item already in this estimate (also an NS / analysed item), for these measurements. If the item is already in the estimate, the measurements are merged into it.</span></div>";
    if (it.b !== "x" && !R && !inf.missing) h += "<div class='row' style='gap:8px;align-items:center;flex-wrap:wrap'><button type='button' class='btn sec sm' data-tons='" + it.id + "'>Make NS copy (modify this item's analysis)</button><span class='muted' style='font-size:12px'>For a changed specification: copies this item with its " + (EP.hasAn(it.b, it.c) ? "rate analysis" : "rate") + " and measurements as a non-SOR item you can edit.</span></div>";
    h += "<div class='grid2'>" + (it.b !== "x" ? "<label class='fld'><span class='lbl'>Updated rate for this estimate only ₹</span><input class='in n' id='anr-" + it.id + "' data-anr='" + it.id + "' value='" + esc(it.anr || "") + "' placeholder='" + (lib != null ? "Library: " + inr(lib) : "") + "'" + (R ? " disabled" : "") + "></label>" : "") +
      "<label class='fld wide'><span class='lbl'>Remark (printed after the SOR reference)</span><input class='in' id='rem-" + it.id + "' data-rem='" + it.id + "' value='" + esc(it.rem || "") + "' placeholder='" + esc(inf.src) + "'" + (R ? " disabled" : "") + "></label>" +
      (d.parts.length > 1 && !R ? "<label class='fld'><span class='lbl'>Move to part</span><select class='in' data-mvpart='" + it.id + "'>" + d.parts.map(function (p) { return "<option value='" + esc(p.id) + "'" + (p.id === it.part ? " selected" : "") + ">" + esc(p.name) + "</option>"; }).join("") + "</select></label>" : "") + "</div>";
    return h + "</div>";
  }
  /* steel: first the type (plate, ISA, ISMC, box pipe …), then only the sizes of that type */
  function steelGroup(r) { if (r.sec) { if (r.sec.indexOf("__") === 0) return "Manual"; var st = EP.STEEL.filter(function (s) { return s[0] === r.sec; })[0]; if (st) return st[3]; } return r.sg || ""; }
  function steelGroups(sel) { var gs = ["Manual"]; EP.STEEL.forEach(function (s) { if (gs.indexOf(s[3]) < 0) gs.push(s[3]); }); return "<option value=''>— section type —</option>" + gs.map(function (g) { var n = g === "Manual" ? EP.STEEL_SPECIAL.length : EP.STEEL.filter(function (s) { return s[3] === g; }).length; return "<option value='" + esc(g) + "'" + (g === sel ? " selected" : "") + ">" + esc(g === "Manual" ? "Manual / steel %" : g) + " (" + n + ")</option>"; }).join(""); }
  function steelOptions(sel, grp) {
    if (grp === "Manual") return EP.STEEL_SPECIAL.map(function (s) { return "<option value='" + s[0] + "'" + (s[0] === sel ? " selected" : "") + ">" + esc(s[1]) + "</option>"; }).join("");
    return EP.STEEL.filter(function (s) { return !grp || s[3] === grp; }).map(function (s) { return "<option value='" + esc(s[0]) + "'" + (s[0] === sel ? " selected" : "") + ">" + esc(s[0]) + " — " + s[1] + (/plate/i.test(s[0]) ? " kg/sqm" : " kg/m") + "</option>"; }).join("");
  }
  function searchItems(q, lim) {
    q = q.trim().toLowerCase(); if (!q) return [];
    var words = q.split(/\s+/), out = [];
    Object.keys(EP.BOOKS).forEach(function (b) {
      EP.BOOKS[b].list.forEach(function (it) {
        var c = it.code.toLowerCase(), s = 0;
        if (c === q) s = 3; else if (c.indexOf(q) === 0) s = 2;
        else { var dd = it.desc.toLowerCase(); if (words.every(function (w) { return dd.indexOf(w) >= 0 || c.indexOf(w) >= 0; })) s = 1; }
        if (s) out.push({ b: b, it: it, s: s });
      });
    });
    out.sort(function (a, b) { return b.s - a.s; });
    return out.slice(0, lim || 30);
  }
  function hl(text, q) {
    var t = esc(text), w = String(q || "").toLowerCase().split(/[^a-z0-9\u0900-\u097f.]+/i).filter(function (x) { return x.length > 1 && !/^[\d.]+$/.test(x); });
    if (!w.length) return t;
    w = w.map(function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); });
    return t.replace(new RegExp("(" + w.join("|") + ")", "gi"), "<mark>$1</mark>");
  }
  function bookOpts() {
    var o = [["all", "All rate books"]].concat(Object.keys(EP.BOOKS).map(function (b) { return [b, EP.BOOKS[b].name]; }));
    if ((S.nsLib || []).length) o.push(["ns", "My NS items"]);
    return o.map(function (x) { return '<option value="' + esc(x[0]) + '"' + ((S.est.addBook || "all") === x[0] ? " selected" : "") + ">" + esc(x[1]) + "</option>"; }).join("");
  }
  function rowBtn(b, it, q) { var d0 = doc(), inP = d0 && dupe(d0, curPart(), b, it.code); return '<button type="button" data-add="' + b + "|" + esc(it.code) + '"><span><span class="sw ' + (b.indexOf("u:") === 0 ? "u" : b) + '"></span><strong>' + esc(it.code) + '</strong><br><span class="muted" style="font-size:11px">' + esc(EP.BOOKS[b].name) + '</span>' + (inP ? '<br><span class="badge ed" style="font-size:10px">In this part</span>' : "") + (EP.anOf(b, it.code) && EP.anOf(b, it.code).far != null ? '<br><span class="badge warn" style="font-size:10px" title="The MoRTH analysis with the same description differs a lot from the SOR rate">Check analysis</span>' : "") + '</span><span class="desc">' + hl(it.desc, q) + '</span><span class="num">₹' + inr(it.sor) + "/" + esc(it.unit) + '<span class="ddi" role="button" tabindex="-1" title="Show full description" aria-label="Show full description">i</span></span></button>'; }
  function nsBtn(n, q) { var c = EP.nsCalc(n.data || {}), r = c ? c.rate : EP.ev(n.data && n.data.sor); return '<button type="button" class="nsrow" data-addns="' + esc(n.id) + '"><span><span class="badge ed">My NS</span></span><span class="desc">' + hl(n.name, q) + '</span><span class="num">' + (r != null ? "₹" + inr(r) + "/" : "") + esc(n.unit || "") + "</span></button>"; }
  /* chapters of a rate book: [ch, name, count], in book order */
  function chOf(it) { return String(it.ch != null && it.ch !== "" ? it.ch : String(it.code || "").split(".")[0]); }
  function chNum(c) { var m = String(c).match(/^(\d+)(?:\.(\d+))?/); return m ? +m[1] + (m[2] ? +("0." + m[2]) : 0) : 1e6; }
  function chapters(b) {
    var B = EP.BOOKS[b]; if (!B) return []; if (B._chs) return B._chs;
    var n = {}, order = []; B.list.forEach(function (it) { var c = chOf(it); if (!n[c]) { n[c] = 0; order.push(c); } n[c]++; });
    order.sort(function (a, c) { return chNum(a) - chNum(c) || (a < c ? -1 : a > c ? 1 : 0); });
    return (B._chs = order.map(function (c) { return [c, (B.ch && B.ch[c]) || "", n[c]]; }));
  }
  function chOpts() {
    var cur = S.est.addCh || "", bk = S.est.addBook || "all", h = '<option value="">' + (bk === "all" ? "Chapter: all books" : "All chapters") + "</option>";
    var books = bk === "all" ? Object.keys(EP.BOOKS) : EP.BOOKS[bk] ? [bk] : [];
    books.forEach(function (b) {
      var L = chapters(b); if (!L.length) return;
      h += '<optgroup label="' + esc(EP.BOOKS[b].name) + '">' + L.map(function (c) { var v = b + "|" + c[0]; return '<option value="' + esc(v) + '"' + (v === cur ? " selected" : "") + ">" + esc(c[0] + (c[1] ? " · " + c[1] : "") + " (" + c[2] + ")") + "</option>"; }).join("") + "</optgroup>";
    });
    return h;
  }
  function addDropdown() {
    var ach = S.est.addCh || "", ab = ach.split("|")[0], ac = ach.split("|").slice(1).join("|");
    if (ach && EP.BOOKS[ab]) {
      if (!S.est.addFocus) return "";
      var q0 = String(S.est.addQ || "").trim(), inCh = EP.BOOKS[ab].list.filter(function (it) { return chOf(it) === ac; });
      if (q0) { var ok = {}; (U.searchItems ? U.searchItems(q0, 5000, { book: ab }) : searchItems(q0, 5000)).forEach(function (r) { if (r.b === ab) ok[r.it.code] = r.s || 1; }); inCh = inCh.filter(function (it) { return ok[it.code]; }).sort(function (a, c) { return ok[c.code] - ok[a.code]; }); }
      var nm = (EP.BOOKS[ab].ch && EP.BOOKS[ab].ch[ac]) || "";
      var hh = '<div class="dd"><div class="dd-h">' + esc(EP.BOOKS[ab].name) + " — Chapter " + esc(ac) + (nm ? " · " + esc(nm) : "") + " (" + inCh.length + (q0 ? " matching" : " items") + ")</div>";
      if (!inCh.length) hh += '<div class="empty">No item in this chapter matches “' + esc(q0) + "”.</div>";
      return hh + inCh.slice(0, 600).map(function (it) { return rowBtn(ab, it, q0); }).join("") + "</div>";
    }
    var q = S.est.addQ || "", bk = S.est.addBook || "all", h;
    if (!q.trim()) {
      if (!S.est.addFocus) return "";
      var rec = U.recent ? U.recent().filter(function (x) { return EP.BOOKS[x[0]] && EP.item(x[0], x[1]) && (bk === "all" || bk === x[0]); }).slice(0, 10) : [];
      if (!rec.length) return "";
      return '<div class="dd"><div class="dd-h">Recently used</div>' + rec.map(function (x) { return rowBtn(x[0], EP.item(x[0], x[1]), ""); }).join("") + "</div>";
    }
    var ns = bk === "all" || bk === "ns" ? (U.nsLibSearch ? U.nsLibSearch(q) : []) : [];
    var res = bk === "ns" ? [] : (U.searchItems ? U.searchItems(q, 30, { book: bk }) : searchItems(q, 30));
    var mk = '<button type="button" class="dd-mk" data-addxq="1">+ Create a non-SOR (NS) item “' + esc(q) + '” with its own rate analysis</button>';
    if (!res.length && !ns.length) return '<div class="dd"><div class="empty">No item matches “' + esc(q) + '”' + (bk !== "all" ? " in this rate book" : "") + ".</div>" + mk + "</div>";
    h = '<div class="dd">';
    if (res.length && res[0].fz) h += '<div class="dd-h">No exact match. Closest items (spelling may differ):</div>';
    h += ns.map(function (n) { return nsBtn(n, q); }).join("") + res.map(function (r) { return rowBtn(r.b, r.it, q); }).join("");
    return h + mk + "</div>";
  }


  /* ----- join other estimates into this one: each as its own part(s), or merged into one part ----- */
  function sameItem(d, part, it) {
    if (it.b !== "x") return dupe(d, part, it.b, it.c);
    var nz = function (t) { return String(t || "").replace(/\s+/g, " ").trim().toLowerCase(); }, x = it.x || {};
    return (d.items || []).filter(function (i) { return i.part === part && i.b === "x" && i.x && ((x.libId && i.x.libId === x.libId) || (nz(i.x.desc) === nz(x.desc) && nz(i.x.unit) === nz(x.unit) && String(i.x.sor) === String(x.sor))); })[0] || null;
  }
  /* merged measurements are kept in labelled blocks inside the item — Part A, Part B … each with its own sub-total — so they are easy to check and edit */
  function secAdd(it, title, rows, firstTitle) {
    it.meas = it.meas || [];
    var n = it.meas.filter(function (r) { return r.k === "h" && r.sec; }).length;
    if (!n && it.meas.length) { it.meas.unshift({ k: "h", sec: 1, d: "Part A — " + firstTitle }); if (it.meas[it.meas.length - 1].k !== "st") it.meas.push({ k: "st", d: "Total of Part A" }); n = 1; }
    var L = n < 26 ? String.fromCharCode(65 + n) : String(n + 1);
    it.meas.push({ k: "h", sec: 1, d: "Part " + L + " — " + title }); it.meas = it.meas.concat(rows); it.meas.push({ k: "st", d: "Total of Part " + L });
  }
  U.joinEstimate = function (d, e, mode, tp) {
    var s = JSON.parse(JSON.stringify(e.doc)), map = {}, pmap = {}, acts = [], st = { add: 0, merge: 0, parts: 0 }, nm = e.name || "Estimate";
    var used = (s.parts || []).filter(function (p) { return (s.items || []).some(function (i) { return i.part === p.id; }); });
    if (mode !== "merge") used.forEach(function (p) { var id = EP.uid(); pmap[p.id] = id; d.parts.push({ id: id, name: nm + (used.length > 1 ? " — " + p.name : "") }); st.parts++; });
    used.forEach(function (p) {
      (s.items || []).filter(function (i) { return i.part === p.id; }).forEach(function (it) {
        var part = mode === "merge" ? tp : pmap[p.id], ex = mode === "merge" ? sameItem(d, part, it) : null, old = it.id;
        if (ex) { map[old] = ex.id; acts.push({ it: it, ex: ex, old: old, pn: p.name }); st.merge++; return; }
        it.id = EP.uid(); it.part = part; map[old] = it.id; if (mode === "merge") it.jfrom = nm + (used.length > 1 ? " — " + p.name : ""); d.items.push(it); acts.push({ it: it, old: old }); st.add++;
      });
    });
    acts.forEach(function (a) {
      var it = a.it, rows = it.meas || [];
      var src = (e.doc.items || []).filter(function (i) { return i.id === a.old; })[0];
      /* merged: a row linked to another item would now follow the joined total of that item, so it is kept as the value it had */
      if (mode === "merge") rows = it.meas = rows.map(function (r, i) { if (r.k !== "ref" && r.k !== "refm") return r; var q0 = src && src.meas && src.meas[i] ? EP.rowQty(e.doc, src.meas[i], 0, src) || 0 : 0; return { k: r.k === "refm" ? "-" : "+", d: (r.d || "Linked quantity") + " (value as in " + nm + ")", n: "", l: "", b: "", h: "", q: String(EP.r3(q0)) }; });
      else rows.forEach(function (r) { if (r.ref) r.ref = map[r.ref] || ""; });
      if (it.rchk && it.rchk.ref) it.rchk.ref = map[it.rchk.ref] || "";
      if (!a.ex) return;
      var ex = a.ex, qk = EP.itemQk(ex) || 1, lump = function (t, q) { return { k: "+", d: t, n: "", l: "", b: "", h: "", q: String(EP.r3(q / qk)) }; };
      if (!(ex.meas || []).length) { var v = EP.ev(ex.q); ex.meas = []; if (v) ex.meas.push(lump("Quantity entered earlier", v * qk)); ex.q = ""; }
      var plain = rows.length && (it.qu || "") === (ex.qu || "");
      if (it.rem && it.rem !== ex.rem) ex.rem = ex.rem ? ex.rem + "; " + it.rem : it.rem;
      secAdd(ex, nm + (used.length > 1 ? " — " + a.pn : ""), plain ? rows : [lump("Quantity of this item in " + nm, src ? EP.itemQty(e.doc, src) : 0)], ex.jfrom || (S.est.cur && S.est.cur.doc === d && S.est.cur.name) || "this estimate");
    });
    return st;
  };
  /* put the measurements of one item into another item of the same estimate and remove the first one */
  U.mergeItems = function (d, from, to, lab) {
    var qk = EP.itemQk(to) || 1, fq = EP.itemQty(d, from), lump = function (t, q) { return { k: "+", d: t, n: "", l: "", b: "", h: "", q: String(EP.r3(q / qk)) }; };
    var fix = function (it, other) { it.meas = (it.meas || []).map(function (r) { if ((r.k !== "ref" && r.k !== "refm") || r.ref !== other.id) return r; return { k: r.k === "refm" ? "-" : "+", d: (r.d || "Linked quantity") + " (value before merging)", n: "", l: "", b: "", h: "", q: String(EP.r3(EP.rowQty(d, r, 0, it) || 0)) }; }); };
    fix(from, to); fix(to, from);
    var rows = from.meas || [], nm = from.b === "x" ? "NS item" + (from.x && from.x.desc ? " “" + String(from.x.desc).slice(0, 40) + "”" : "") : "item " + from.c;
    if (!(to.meas || []).length) { var v = EP.ev(to.q); to.meas = []; if (v) to.meas.push(lump("Quantity entered earlier", v * qk)); to.q = ""; }
    if (rows.length || fq) {
      var same = from.b === to.b && from.b !== "x" && from.c === to.c, tn = same ? "Sl " + ((lab && lab[to.id]) || EP.slOf(d, to)) : to.b === "x" ? "this NS item" : "item " + to.c, keep = rows.length && (from.qu || "") === (to.qu || "");
      if (from.rem && from.rem !== to.rem) to.rem = to.rem ? to.rem + "; " + from.rem : from.rem;
      secAdd(to, lab && lab.t2 ? lab.t2 : same ? "earlier Sl " + ((lab && lab[from.id]) || EP.slOf(d, from)) : "merged from " + nm, keep ? rows : [lump("Quantity of " + nm, fq)], to.jfrom || (lab && lab.t1) || (same ? tn : tn + " (already here)"));
    }
    d.items = d.items.filter(function (i) { return i.id !== from.id; });
    d.items.forEach(function (i) { (i.meas || []).forEach(function (r) { if (r.ref === from.id) r.ref = to.id; }); if (i.rchk && i.rchk.ref === from.id) i.rchk.ref = to.id; });
    var u1 = from.b === "x" ? (from.x || {}).unit : EP.itemInfo(from).unit, u2 = to.b === "x" ? (to.x || {}).unit : EP.itemInfo(to).unit;
    return { unitDiff: String(u1 || "").toLowerCase() !== String(u2 || "").toLowerCase() ? (u1 || "?") + " → " + (u2 || "?") : "" };
  };
  /* join one part of this estimate into another: same items are merged (Part A, Part B … blocks named after the parts), the rest are moved */
  U.mergeParts = function (d, fromId, toId) {
    var ix = function (id) { return d.parts.map(function (p) { return p.id; }).indexOf(id); }, pf = d.parts[ix(fromId)], pt = d.parts[ix(toId)], st = { moved: 0, merged: 0 };
    if (!pf || !pt || pf === pt) return st;
    var t1 = pt.name + (pt.name === pf.name ? " (part " + (ix(toId) + 1) + ")" : ""), t2 = pf.name + (pt.name === pf.name ? " (part " + (ix(fromId) + 1) + ")" : "");
    d.items.filter(function (i) { return i.part === fromId; }).forEach(function (it) {
      var ex = sameItem(d, toId, it);
      if (ex) { U.mergeItems(d, it, ex, { t1: t1, t2: t2 }); st.merged++; } else { it.part = toId; if (!it.jfrom) it.jfrom = t2; st.moved++; }
    });
    d.items.forEach(function (i) { if (i.part === toId && !i.jfrom) i.jfrom = t1; });
    d.parts = d.parts.filter(function (p) { return p.id !== fromId; });
    return st;
  };
  function twinsOf(d, it) { return it.b === "x" ? [] : d.items.filter(function (i) { return i.id !== it.id && i.part === it.part && i.b === it.b && i.c === it.c; }); }
  function dupGroups(d, pid) { var g = {}, out = []; EP.partItems(d, pid).forEach(function (i) { if (i.b === "x") return; var k = i.b + "|" + i.c; (g[k] = g[k] || []).push(i); }); Object.keys(g).forEach(function (k) { if (g[k].length > 1) out.push(g[k]); }); return out; }
  function dupBar(d, pid) {
    var G = dupGroups(d, pid); if (!G.length) return "";
    return '<div class="ds-msg" role="note" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span class="grow"><b>Same item more than once in this part:</b> ' + G.map(function (g) { return esc(g[0].c) + " (Sl " + g.map(function (i) { return EP.slOf(d, i); }).join(", ") + ")"; }).join("; ") + '. Merge them to keep one item — the measurements stay in blocks (Part A, Part B …) with sub-totals.</span><button type="button" class="btn sec sm" id="dup-merge">Merge same items</button></div>';
  }
  function replBar(d) {
    var it = S.est.repl && findItem(S.est.repl); if (!it) { S.est.repl = null; return ""; }
    return '<div class="ds-msg" role="note" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span class="grow"><b>Changing Sl ' + EP.slOf(d, it) + " (" + esc(it.b === "x" ? "NS item" : it.c) + ')</b> — search and pick the new item below. The measurements are kept. If the picked item is already in this part, the measurements are merged into it.</span><button type="button" class="btn ghost sm" id="repl-cancel">Cancel</button>' +
      '<span style="flex-basis:100%;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span><b>or</b> merge into an item already in this estimate (also NS / analysed items):</span><select class="in grow" id="repl-into" style="min-width:240px"><option value="">Choose an item…</option>' +
      d.parts.map(function (p) { var L = EP.partItems(d, p.id).filter(function (i) { return i.id !== it.id; }); return L.length ? '<optgroup label="' + esc(p.name) + '">' + L.map(function (i) { var inf = i.b === "x" ? { desc: (i.x || {}).desc, unit: (i.x || {}).unit } : EP.itemInfo(i); return '<option value="' + esc(i.id) + '">Sl ' + EP.slOf(d, i) + " · " + esc(i.b === "x" ? "NS" : i.c) + " · " + esc(String(inf.desc || "").slice(0, 70)) + " (" + esc(inf.unit || "") + ")</option>"; }).join("") + "</optgroup>" : ""; }).join("") +
      '</select><button type="button" class="btn sec sm" id="repl-into-go">Merge into it</button></span></div>';
  }
  function joinBox(d) {
    var cur = S.est.cur, others = (S.est.list || []).filter(function (e) { return e.id !== cur.id; });
    var h = '<h3>Join other estimates into this one</h3>';
    if (!others.length) return h + '<p class="muted" style="margin:0">There is no other estimate in this list to join.</p>';
    if (!S.est.joinOpen) return h + '<p class="muted" style="margin:0">Bring the items and measurement sheets of other estimates here — each one as its own part, or merged into one part.</p><div class="row"><button type="button" class="btn sec sm" id="join-open">＋ Add other estimates…</button></div>';
    h += '<div class="panel copy-box" id="join-box"><div class="lbl">1. Tick the estimates to bring in</div><div style="max-height:240px;overflow:auto;display:flex;flex-direction:column;gap:6px">' + others.map(function (e) { var T = EP.totals(e.doc); return '<label class="row" style="gap:8px;align-items:center"><input type="checkbox" data-jsel="' + esc(e.id) + '"> <span class="grow">' + esc(e.name || "Untitled estimate") + '</span><span class="muted" style="font-size:12px">' + (e.doc.items || []).length + " items · ₹" + inr(T.a) + "</span></label>"; }).join("") + "</div>";
    h += '<div class="lbl">2. How to add them</div><label class="row" style="gap:8px;align-items:flex-start"><input type="radio" name="jmode" value="parts" checked> <span><strong>Separate parts</strong> — every estimate comes in as its own part (named after the estimate); the general abstract adds all parts.</span></label>';
    h += '<label class="row" style="gap:8px;align-items:flex-start"><input type="radio" name="jmode" value="merge"> <span><strong>Merge into one part</strong> — the same SOR item is kept once; inside it the measurements stay in blocks — Part A, Part B … named after each estimate, each with its own sub-total — so they are easy to check and edit.</span></label>';
    h += '<label class="fld"><span class="lbl">Part to merge into (used only for “Merge into one part”)</span><select class="in" id="join-part">' + d.parts.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === curPart() ? " selected" : "") + ">" + esc(p.name) + "</option>"; }).join("") + '<option value="__new">New part</option></select></label>';
    h += '<p class="muted" style="margin:0;font-size:13px">The other estimates are not changed. The header, GST and rate settings of this estimate apply to everything. To keep this estimate as it is, use “Copy” first and join into the copy.</p>';
    return h + '<div class="row" style="gap:8px"><button type="button" class="btn pri" id="join-go">Join into this estimate</button><button type="button" class="btn ghost" id="join-cancel">Cancel</button></div></div>';
  }
  function joinGo() {
    var box = document.getElementById("join-box"); if (!box) return;
    var ids = [].slice.call(box.querySelectorAll("[data-jsel]:checked")).map(function (x) { return x.dataset.jsel; }), mode = (box.querySelector("input[name=jmode]:checked") || {}).value || "parts", tp = (document.getElementById("join-part") || {}).value;
    if (!ids.length) { U.toast("Tick at least one estimate"); return; }
    var tot = { add: 0, merge: 0, parts: 0 };
    change(function (d) {
      if (mode === "merge" && tp === "__new") { tp = EP.uid(); d.parts.push({ id: tp, name: "Part " + String.fromCharCode(65 + d.parts.length) }); }
      ids.forEach(function (id) { var e = S.est.list.filter(function (x) { return x.id === id; })[0]; if (!e) return; var r = U.joinEstimate(d, e, mode, tp); tot.add += r.add; tot.merge += r.merge; tot.parts += r.parts; });
      S.est.joinOpen = false;
    });
    U.toast(mode === "merge" ? "Joined: " + tot.add + " items added, " + tot.merge + " merged with items already in the part" : "Joined: " + tot.parts + " parts added with " + tot.add + " items");
  }
  /* ----- header, parts, GST ----- */
  function viewHeader(d) {
    var R = ro() ? " disabled" : "", hd = d.header;
    var h = '<div class="panel form">' + firmBox(d, R) + '<h3>Header printed on every sheet</h3><div class="grid2">';
    [["org", "Organisation / company", "SOUTH EASTERN COALFIELDS LIMITED"], ["office", "Office", "OFFICE OF THE PROJECT ENGINEER (CIVIL)"], ["project", "Project / area", "GEVRA PROJECT"]].forEach(function (f) { h += '<label class="fld"><span class="lbl">' + f[1] + '</span><input class="in" id="hd-' + f[0] + '" data-hd="' + f[0] + '" value="' + esc(hd[f[0]] || "") + '" placeholder="' + esc(f[2]) + '"' + R + "></label>"; });
    h += '<label class="fld wide"><span class="lbl">Name of work</span><textarea class="in" rows="2" id="hd-work" data-hd="work" placeholder="Repair, renovation and beautification of …"' + R + ">" + esc(hd.work || "") + "</textarea></label></div>";
    h += '<h3>Signatures printed at the foot of each sheet</h3><div class="grid3">' + d.signs.map(function (s, i) { return '<div class="fld"><input class="in" id="sg-' + i + '-t" data-sg="' + i + '|title" value="' + esc(s.title) + '" placeholder="Designation" aria-label="Designation ' + (i + 1) + '"' + R + '><input class="in" id="sg-' + i + '-p" data-sg="' + i + '|place" value="' + esc(s.place) + '" placeholder="Place / office" aria-label="Place ' + (i + 1) + '"' + R + "></div>"; }).join("") + "</div>";
    h += '<h3>Rates & tax</h3><div class="grid2"><label class="fld"><span class="lbl">GST %</span><input class="in n" id="doc-gst" data-doc="gst" value="' + esc(d.gst) + '"' + R + '><span class="muted" style="font-size:12px">' + ((+d.gst || 0) > 0 ? "GST is added once, in the abstract. CPWD DSR 2023 / 2021 and E&amp;M rates and analyses are taken without their built-in GST (factor 0.2127 / 0.1405), as per CPWD order of 08.08.2024 — so GST is not counted twice." : "GST 0: the CPWD DSR / E&amp;M rates are used as printed, with their built-in GST (factor 0.2127 / 0.1405).") + '</span></label><label class="fld"><span class="lbl">Updated rate comes from</span><select class="in" data-doc="basis"' + R + '><option value="an"' + (d.basis !== "sor" ? " selected" : "") + '>Rate analysis with current basic rates (recommended)</option><option value="sor"' + (d.basis === "sor" ? " selected" : "") + ">SOR rate (unless an entered rate exists)</option></select></label></div>";
    if (U.rfSettings) h += U.rfSettings(d, !!R);
    h += '<h3>Parts</h3><p class="muted" style="margin:0">Each part gets its own measurement and abstract; the general abstract adds all parts.</p><div class="parts">' + d.parts.map(function (p) { var n = EP.partItems(d, p.id).length; return '<div class="row"><input class="in grow" id="pn-' + esc(p.id) + '" data-pname="' + esc(p.id) + '" value="' + esc(p.name) + '" aria-label="Part name"' + R + '><span class="muted">' + n + " items</span>" + (!R && d.parts.length > 1 ? '<select class="in" style="width:auto;max-width:230px" id="pm-' + esc(p.id) + '" aria-label="Merge this part into"><option value="">Merge into…</option>' + d.parts.filter(function (o) { return o.id !== p.id; }).map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.name) + " (" + (d.parts.indexOf(o) + 1) + ")</option>"; }).join("") + '</select><button type="button" class="btn sec sm" data-pmgo="' + esc(p.id) + '">Merge</button><button class="btn ghost sm" data-pdel="' + esc(p.id) + '">' + (n ? "Delete part & its items" : "Delete") + "</button>" : "") + "</div>"; }).join("") + "</div>" + (!R && d.parts.length > 1 ? '<p class="muted" style="margin:0;font-size:13px">To make one part out of several: choose “Merge into…” on a part and press Merge. Its items go to the chosen part; the same SOR item is kept once and its measurements stay in blocks (Part A, Part B … named after the parts) with sub-totals.</p>' : "") + (R ? "" : '<div class="row"><button type="button" class="btn sec sm" id="add-part">+ Add part</button><span class="grow"></span><button type="button" class="btn ghost" id="save-def">Use this header for my new estimates</button></div>');
    if (!R) h += joinBox(d);
    return h + "</div>";
  }

  /* ----- abstract preview ----- */
  function viewAbstract(d) {
    var T = EP.totals(d), g = +d.gst || 0, h = "";
    d.parts.forEach(function (p, pi) {
      var pt = T.parts[pi];
      h += '<div class="panel" style="padding:0;overflow:hidden"><div class="row" style="padding:10px 14px"><h3 class="grow">Abstract of cost — ' + esc(p.name) + '</h3></div><div class="tw" style="border:0;border-radius:0"><table class="t"><thead><tr><th class="num">Sl</th><th>Description</th><th>Unit</th><th class="num">Qty</th><th class="num">Estimate rate ₹</th><th class="num">Amount ₹</th><th class="num">Updated rate ₹</th><th class="num">Amount ₹</th><th>Remarks</th></tr></thead><tbody>';
      h += EP.partItems(d, p.id).map(function (it, i) { var inf = EP.itemInfo(it), r = EP.lineRates(d, it); return "<tr><td class='num'>" + (i + 1) + "</td><td><div class='desc'>" + esc(inf.desc) + "</div></td><td>" + esc(inf.unit) + "</td><td class='num'>" + U.qfmt(r.q) + "</td><td class='num'>" + inr(r.s) + "</td><td class='num'>" + inr(r.sa) + "</td><td class='num'>" + inr(r.a) + "</td><td class='num'>" + inr(r.aa) + "</td><td style='font-size:12px'>" + esc(inf.src + (it.rem ? " — " + it.rem : "")) + "</td></tr>"; }).join("") || "<tr><td colspan='9' class='empty'>No items.</td></tr>";
      h += "</tbody><tfoot><tr><td colspan='5'>Total</td><td class='num'>" + inr(pt.s) + "</td><td></td><td class='num'>" + inr(pt.a) + "</td><td></td></tr><tr><td colspan='5'>" + esc(EP.gstLabel(g, pt.sx)) + "</td><td class='num'>" + inr(pt.sg) + "</td><td></td><td class='num'>" + inr(pt.ag) + "</td><td></td></tr><tr><td colspan='5'>Grand total</td><td class='num'>" + inr(pt.s + pt.sg) + "</td><td></td><td class='num'>" + inr(pt.a + pt.ag) + "</td><td></td></tr></tfoot></table></div></div>";
    });
    h += '<div class="panel" style="padding:0;overflow:hidden"><div style="padding:10px 14px"><h3>General abstract of cost</h3></div><div class="tw" style="border:0;border-radius:0"><table class="t"><thead><tr><th class="num">Sl</th><th>Description</th><th class="num">Estimate cost ₹</th><th class="num">Updated cost ₹</th></tr></thead><tbody>' + T.parts.map(function (p, i) { return "<tr><td class='num'>" + (i + 1) + "</td><td>" + esc(p.name) + "</td><td class='num'>" + inr(p.s) + "</td><td class='num'>" + inr(p.a) + "</td></tr>"; }).join("") + "</tbody><tfoot><tr><td colspan='2'>Total</td><td class='num'>" + inr(T.s) + "</td><td class='num'>" + inr(T.a) + "</td></tr><tr><td colspan='2'>" + esc(EP.gstLabel(g, T.sx)) + "</td><td class='num'>" + inr(T.sg) + "</td><td class='num'>" + inr(T.ag) + "</td></tr><tr><td colspan='2'>Grand total</td><td class='num'>" + inr(T.sT) + "</td><td class='num'>" + inr(T.aT) + "</td></tr><tr><td colspan='2'>Say (₹ lakh)</td><td class='num'>" + inr(T.sT / 1e5) + "</td><td class='num'>" + inr(T.aT / 1e5) + "</td></tr></tfoot></table></div></div>";
    return h;
  }

  /* ----- export ----- */
  var XL = [["all", "Full estimate", "All sheets in one workbook, linked by formulas: Measurement → Analysis → Abstract (every part, one after another) → General Abstract → BOQ → General Abstract qty (item-wise, part-wise) → Combined Abstract (all parts as one) → Combined General Abstract."], ["meas", "Measurement", "Every item's No. × L × B × D × factor rows, deductions and totals with units, part by part."], ["an", "Analysis", "Rate analysis of each item with updated basic rates, add-ons and the rate adopted."], ["abs", "Abstract", "Abstract of cost for each part with SOR and updated rates and amounts, GST and grand total."], ["sum", "SOR & Non-SOR summary", "Total of SOR items and of non-SOR (NS) items for every part and overall, without GST and with GST, on SOR rates and updated rates."], ["gen", "General abstract", "All parts added together, GST and grand total, both estimate and updated cost."], ["genq", "General abstract of quantity", "Item-wise, part-wise quantities: every item once, then its quantity in each part (blank where a part does not have it) and the total quantity of the item."], ["comb", "Combined abstract (all parts as one)", "Three linked sheets: General Abstract qty → Combined Abstract (every item once, quantity = total of all parts, SOR and updated rate and amount, GST, grand total) → Combined General Abstract."], ["boq", "BOQ", "Bill of quantities for tender: description, unit and quantity, rate columns left blank."]];
  function viewExport(d) {
    var miss = [];
    if (!d.header.work) miss.push("name of work"); if (!d.header.org) miss.push("organisation");
    return '<div class="panel form">' + (miss.length ? '<div class="badge warn" style="white-space:normal;align-self:flex-start">Header is missing: ' + miss.join(", ") + '. Fill it in under “Header, parts & GST”.</div>' : "") + '<div class="xl-grid">' + XL.map(function (x) { return '<div class="xl"><h3>' + x[1] + '</h3><p class="muted">' + x[2] + '</p><button class="btn ' + (x[0] === "all" ? "pri" : "sec") + '" data-xl="' + x[0] + '">Download ' + x[1].toLowerCase() + " (.xlsx)</button>" + '<button class="btn sec" data-xlwa="' + x[0] + '" style="margin-top:6px;border-color:#25d366;color:#128c4a" title="Sends the same Excel file with a short message to the WhatsApp number in your profile; if that is not possible, opens the share options">🟢 Send on WhatsApp</button></div>'; }).join("") + '</div><p class="muted" style="font-size:12.5px;margin:0">Send on WhatsApp: the Excel file goes to the WhatsApp number in your profile with a message naming the estimate. If it cannot be sent that way, the share options open instead (on a phone pick WhatsApp and the chat; on a computer the file is downloaded and WhatsApp opens with the message — attach the file there).</p></div>';
  }
  /* the message that goes with an estimate sent on WhatsApp */
  function waText(which) { var nm = (S.est.cur && S.est.cur.name) || "estimate", lab = XL.filter(function (x) { return x[0] === which; })[0][1], d = doc(), work = d && d.header && d.header.work ? d.header.work : "";
    return "✅ *EstimatePro*\n\nआपने एस्टीमेट *“" + nm + "”* सफलतापूर्वक तैयार कर लिया है। " + (which === "all" ? "पूरा एस्टीमेट" : lab) + " (Excel) इस संदेश के साथ है।\nYou have successfully generated the estimate *“" + nm + "”*." + (work && work !== nm ? "\nWork: " + work : "") + "\n\nअगले एस्टीमेट के लिए भी EstimatePro का इस्तेमाल करते रहिए 🙏\nKeep using EstimatePro for your next estimates: " + (/^https?:/.test(location.origin) ? location.origin : "https://estimatepro.prashantmahto2819.workers.dev") + "/app"; }
  async function sendWa(which) {
    var d = doc(); if (!d) return; var blob, name = fileName(which), msg = waText(which);
    try { blob = EP.buildWorkbook(d, which); } catch (err) { console.error(err); U.toast("Couldn't create the Excel file."); return; }
    /* first choice: the server sends it through Vivid Relay to the WhatsApp number in the user's profile. If that cannot be done, the share sheet / WhatsApp link below is used (asking for one more tap when the phone needs it). */
    if (!S.est.waShare && navigator.onLine !== false) {
      var why = "";
      try { U.toast("Sending to your WhatsApp…"); var ss = await U.db().auth.getSession(), tok = ss && ss.data && ss.data.session && ss.data.session.access_token;
        if (tok) { var ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 45000);
          var res = await fetch("/api/wa-estimate", { method: "POST", headers: { authorization: "Bearer " + tok, "x-which": which, "x-name": encodeURIComponent((S.est.cur && S.est.cur.name) || "estimate"), "x-file": encodeURIComponent(name) }, body: blob, signal: ctl ? ctl.signal : undefined }); clearTimeout(tm);
          var jr = null; try { jr = await res.json(); } catch (e0) { jr = null; }
          if (jr && jr.ok) { U.toast("Sent to your WhatsApp number " + (jr.to || "") + " with the Excel file ✅"); return; }
          why = jr && jr.code === "no_phone" ? "Your profile has no WhatsApp number" : jr && jr.code === "limit_reached" ? "Today's limit is reached" : jr && jr.code === "not_configured" ? "" : (jr && jr.error) || "The server could not send it"; }
      } catch (e1) { why = "The server could not be reached"; }
      S.est.waShare = true; setTimeout(function () { S.est.waShare = false; }, 120000);   /* for the next two minutes the button goes straight to the share sheet */
      if (why) U.toast(why + " — using the share option instead.");
    }
    var file = null; try { file = new File([blob], name, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }); } catch (er) { file = null; }
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(msg).catch(function () {}); } catch (er2) {}   /* some phones drop the text when a file is shared: it is on the clipboard to paste */
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: msg, title: name }); U.toast("Sent to the app you picked. If the message did not go with the file, paste it — it is copied."); return; }
      catch (err2) { if (err2 && err2.name === "AbortError") return; if (err2 && err2.name === "NotAllowedError") { U.toast("Tap Send on WhatsApp once more to open the share options."); return; } }
    }
    EP.download(blob, name); window.open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank", "noopener");
    U.toast("Excel file downloaded. WhatsApp is opening with the message — attach the downloaded file there.");
  }
  function fileName(which) { var n = (S.est.cur.name || "estimate").replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "estimate"; var lab = XL.filter(function (x) { return x[0] === which; })[0][1]; return n + (which === "all" ? "" : " - " + lab) + ".xlsx"; }

  /* ---------- events ---------- */
  /* measurement rows: drag the grip at the left of a row to move it up or down (mouse and touch) */
  (function () {
    var drag = null, MARK = "inset 0 3px 0 #0b7a5c", MARKB = "inset 0 -3px 0 #0b7a5c";
    function clear() { if (drag && drag.over) drag.over.style.boxShadow = ""; }
    function rowAt(x, y) { var el = document.elementFromPoint(x, y), tr = el && el.closest && el.closest("tr[data-mrow]"); return tr && tr.dataset.mrow.split("|")[0] === drag.item ? tr : null; }
    document.addEventListener("pointerdown", function (e) { var g = e.target.closest && e.target.closest("[data-mdrag]"); if (!g || (e.button != null && e.button > 0)) return; var k = g.dataset.mdrag.split("|"), tr = g.closest("tr");
      drag = { item: k[0], from: +k[1], tr: tr, over: null, after: false, id: e.pointerId }; tr.style.opacity = "0.45"; document.body.style.cursor = "grabbing"; e.preventDefault(); });
    document.addEventListener("pointermove", function (e) { if (!drag || e.pointerId !== drag.id) return; e.preventDefault(); var tr = rowAt(e.clientX, e.clientY); clear(); drag.over = tr; if (!tr) return;
      var r = tr.getBoundingClientRect(); drag.after = e.clientY > r.top + r.height / 2; tr.style.boxShadow = drag.after ? MARKB : MARK;
      if (e.clientY < 70) window.scrollBy(0, -14); else if (e.clientY > window.innerHeight - 70) window.scrollBy(0, 14); }, { passive: false });
    function end(e, cancel) { if (!drag || (e && e.pointerId !== drag.id)) return; var dg = drag; clear(); dg.tr.style.opacity = ""; document.body.style.cursor = ""; drag = null;
      if (cancel || !dg.over) return; var to = +dg.over.dataset.mrow.split("|")[1] + (dg.after ? 1 : 0); if (to > dg.from) to--; if (to === dg.from) return;
      change(function () { var it = findItem(dg.item); if (!it || !it.meas || !it.meas[dg.from]) return; var row = it.meas.splice(dg.from, 1)[0]; it.meas.splice(Math.max(0, Math.min(it.meas.length, to)), 0, row); }); }
    document.addEventListener("pointerup", function (e) { end(e, false); });
    document.addEventListener("pointercancel", function (e) { end(e, true); });
    document.addEventListener("keydown", function (e) { if (drag && e.key === "Escape") end(null, true); });
  })();
  document.addEventListener("input", function (e) {
    var t = e.target, d = doc();
    if (t.id === "add-q") { S.est.addQ = t.value; U.render(); return; }
    if (t.id === "proj-q") { S.est.pq = t.value; U.render(); return; }
    if (!d || ro()) return;
    var ds = t.dataset;
    if (t.id === "est-name") { S.est.cur.name = t.value; save(); return; }
    if (ds.iq) { change(function () { findItem(ds.iq).q = t.value; }); return; }
    if (ds.mf) { var p = ds.mf.split("|"), it = findItem(p[0]); change(function () { it.meas[+p[1]][p[2]] = t.value; }, p[2] !== "d"); return; }
    if (ds.nsadopt) { change(function () { var it = findItem(ds.nsadopt); it.x = it.x || {}; it.x.an = t.value.trim(); it.x.sor = t.value.trim(); }); return; }
    if (ds.xg) { change(function () { var it = findItem(ds.xg); it.x = it.x || {}; if (t.checked) it.x.gstIn = true; else delete it.x.gstIn; }); return; }
    if (ds.x) { var q = ds.x.split("|"); change(function () { var it = findItem(q[0]); it.x = it.x || {}; it.x[q[1]] = t.value; }, q[1] === "sor" || q[1] === "an" || q[1] === "unit"); return; }
    if (ds.anr) { change(function () { findItem(ds.anr).anr = t.value; }); return; }
    if (ds.rem) { change(function () { findItem(ds.rem).rem = t.value; }, false); return; }
    if (ds.mshape && t.value !== "") { var shp = SHAPES[+t.value], sid = ds.mshape; if (shp) change(function () { var it = findItem(sid); if (!it) return; it.meas = it.meas || []; it.meas.push({ k: "+", d: shp[1], n: shp[2], l: shp[3], b: shp[4], h: shp[5], f: shp[6] }); }); return; }
    if (ds.qcv && t.type !== "checkbox") { var qp = ds.qcv.split("|"); S.est.cvOpen = qp[0]; change(function () { var it = findItem(qp[0]); if (!it) return; it[qp[1]] = t.value.trim(); if (qp[1] === "qu" && it.qu && !it.qsz && EP.units.canConv(EP.itemInfo(it).unit, it.qu)) it.qsz = String(+EP.units.conv(1, EP.itemInfo(it).unit, it.qu).toPrecision(7)); var sz = EP.ev(it.qsz); if (it.qu && sz > 0) it.qk = String(1 / sz); else { delete it.qk; if (!it.qu) delete it.qu; } }); return; }
    if (ds.hd) { change(function () { d.header[ds.hd] = t.value; }, false); return; }
    if (ds.sg) { var s = ds.sg.split("|"); change(function () { d.signs[+s[0]][s[1]] = t.value; }, false); return; }
    if (ds.pname) { change(function () { d.parts.filter(function (p) { return p.id === ds.pname; })[0].name = t.value; }, false); return; }
    if (ds.doc === "gst") { change(function () { d.gst = U.num(t.value) || 0; }); return; }
  });
  /* keep the "convert unit" box open / closed across re-renders */
  document.addEventListener("toggle", function (e) { var t = e.target; if (!t || !t.dataset || !t.dataset.qcvd) return; S.est.cvOpen = t.open ? t.dataset.qcvd : "-" + t.dataset.qcvd; }, true);
  document.addEventListener("change", function (e) {
    var t = e.target, ds = t.dataset, d = doc();
    if (t.id === "est-owner") { U.watchEst(t.value); return; }
    if (t.id === "add-ch") { S.est.addCh = t.value; if (t.value) { var cb = t.value.split("|")[0]; if ((S.est.addBook || "all") !== "all" && S.est.addBook !== cb) S.est.addBook = cb; } S.est.addFocus = true; U.render(); setTimeout(function () { var n = document.getElementById("add-q"); if (n) n.focus(); }, 30); return; }
    if (t.id === "add-book") { S.est.addBook = t.value; if (S.est.addCh && t.value !== "all" && S.est.addCh.split("|")[0] !== t.value) S.est.addCh = ""; S.est.addFocus = true; U.render(); setTimeout(function () { var n = document.getElementById("add-q"); if (n) n.focus(); }, 30); return; }
    if (!d || ro()) return;
    if (ds.qcv && t.type === "checkbox") { var qc = ds.qcv.split("|"); change(function () { var it = findItem(qc[0]); if (it) { if (t.checked) it.qceil = true; else delete it.qceil; } }); return; }
    if (ds.mk) { var p = ds.mk.split("|"); change(function () { var it = findItem(p[0]), r = it.meas[+p[1]]; r.k = t.value; if (r.k === "bbs") { if (!r.dia) r.dia = "10"; if (!r.sh) r.sh = "st"; if (!r.mem) r.mem = "slab"; if (!r.lvl) r.lvl = "above"; r.uf = EP.unitFactor(EP.itemInfo(it).unit); } }); }
    else if (ds.mref) { var a = ds.mref.split("|"); change(function () { var rw = findItem(a[0]).meas[+a[1]]; rw.ref = t.value; delete rw.sub; }); }
    else if (ds.msub) { var aS = ds.msub.split("|"); change(function () { var rw = findItem(aS[0]).meas[+aS[1]]; if (t.value) rw.sub = t.value; else delete rw.sub; }); }
    else if (ds.mm) { var b = ds.mm.split("|"); change(function () { var r = findItem(b[0]).meas[+b[1]]; r.m = t.value; if (t.value === "kgcum" && !r.n) r.n = "50"; }); }
    else if (ds.msecg) { var cg = ds.msecg.split("|"); change(function () { var r = findItem(cg[0]).meas[+cg[1]]; if (steelGroup(r) === t.value) return; r.sg = t.value; if (r.sec) { if (r.sec === "__pct") r.f = ""; else if (EP.steel(r.sec)) r.f = ""; r.sec = ""; } }); }
    else if (ds.msec) { var c = ds.msec.split("|"); change(function () { var r = findItem(c[0]).meas[+c[1]], st = EP.steel(t.value); var was = r.sec; r.sec = t.value || ""; if (st) r.f = String(st[1]); else if (t.value === "__pct" || was === "__pct") r.f = ""; }); }
    else if (ds.mvpart) { var mi = findItem(ds.mvpart), md = mi && (mi.b === "x" ? dupe(doc(), t.value, "x", null, mi.x && mi.x.libId, mi.id) : dupe(doc(), t.value, mi.b, mi.c, null, mi.id)); if (md) { var key = mi.id + "|" + t.value; if (S.est.mvAsk === key) { S.est.mvAsk = null; var mm; UN.t = 0; change(function (dd) { mm = U.mergeItems(dd, mi, md); }, false); S.est.part = md.part; S.est.open = {}; S.est.open[md.id] = true; U.render(); U.toast("Measurements merged into the same item in " + partName(doc(), md.part)); return; } S.est.mvAsk = key; t.value = mi.part; U.toast("Not moved — " + dupeMsg(doc(), md).replace(" Opened it — add more measurement rows there instead.", "") + " Choose that part once more to merge the measurements into it."); return; } change(function () { findItem(ds.mvpart).part = t.value; }); }
    else if (ds.doc === "basis") { change(function () { d.basis = t.value; }); }
  });
  /* full-description popup for search results */
  var tip = null, tipFor = null;
  function tipEl() { if (!tip) { tip = document.createElement("div"); tip.id = "dd-tip"; tip.setAttribute("role", "tooltip"); tip.hidden = true; document.body.appendChild(tip); } return tip; }
  function showTip(btn, tap) {
    var k = btn.dataset.add, i = k.indexOf("|"), b = k.slice(0, i), c = k.slice(i + 1), bk = EP.BOOKS[b], it = bk && EP.item ? EP.item(b, c) : null;
    if (!it && bk) it = (bk.items || []).filter(function (x) { return x.code === c; })[0];
    if (!it) return;
    var t = tipEl(); tipFor = btn;
    t.innerHTML = (U.picBlock ? '<div class="tt-pic">' + U.picBlock(b, c, it.desc, it.unit) + "</div>" : "") + '<div class="tt-h"><strong>' + esc(it.code) + '</strong><span class="muted">' + esc(bk.name) + '</span><span class="num">₹' + inr(it.sor) + " / " + esc(it.unit) + '</span></div><div class="tt-b">' + hl(it.desc, S.est.addQ) + "</div>";
    t.hidden = false; t.style.pointerEvents = tap ? "auto" : "none";
    var r = btn.getBoundingClientRect(), dd = btn.closest(".dd").getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight, tw = Math.min(420, W - 32);
    t.style.width = tw + "px";
    var th = t.offsetHeight, left, top;
    if (dd.right + 12 + tw <= W - 8) { left = dd.right + 12; top = Math.min(Math.max(8, r.top), H - th - 8); }
    else { left = Math.max(16, Math.min(r.right - tw - 40, W - tw - 16)); var below = r.bottom + 6, above = r.top - th - 6; top = (r.top > H / 2 && above >= 8) || below + th > H - 8 ? Math.max(8, above) : below; }
    t.style.left = left + "px"; t.style.top = top + "px";
  }
  function hideTip() { if (tip) tip.hidden = true; tipFor = null; }
  U.hideTip = hideTip;
  document.addEventListener("mouseover", function (e) { var b = e.target.closest && e.target.closest(".dd button[data-add]"); if (b) { if (b !== tipFor) showTip(b); } else if (tipFor && !(e.target.closest && e.target.closest("#dd-tip"))) hideTip(); });
  document.addEventListener("focusin", function (e) { var b = e.target.closest && e.target.closest(".dd button[data-add]"); if (b) showTip(b); else if (tipFor) hideTip(); });
  document.addEventListener("focusin", function (e) { if (e.target.id === "add-q" && !S.est.addFocus) { S.est.addFocus = true; if (!S.est.addQ) U.render(); } });
  document.addEventListener("mousedown", function (e) { if (S.est.addFocus && !(e.target.closest && e.target.closest(".add-row"))) { S.est.addFocus = false; if (!S.est.addQ) { var dd = document.querySelector(".add-row .dd"); if (dd) dd.remove(); } } });
  document.addEventListener("click", function (e) { var i = e.target.closest && e.target.closest(".ddi"); if (!i) return; e.preventDefault(); e.stopPropagation(); showTip(i.closest("button[data-add]"), true); }, true);
  document.addEventListener("click", function (e) { if (tipFor && !(e.target.closest && e.target.closest(".dd,#dd-tip"))) hideTip(); });
  window.addEventListener("scroll", function () { if (tipFor) { if (document.body.contains(tipFor)) showTip(tipFor, tip.style.pointerEvents === "auto"); else hideTip(); } }, true);
  document.addEventListener("keydown", function (e) {
    var b = e.target.closest && e.target.closest(".add-row .dd button"), q = e.target.id === "add-q";
    if ((b || q) && (e.key === "ArrowDown" || e.key === "ArrowUp")) { var all = [].slice.call(document.querySelectorAll(".add-row .dd button")); if (!all.length) return; e.preventDefault(); var n = q ? (e.key === "ArrowDown" ? 0 : all.length - 1) : all.indexOf(b) + (e.key === "ArrowDown" ? 1 : -1); if (n < 0) { document.getElementById("add-q").focus(); hideTip(); return; } all[Math.min(n, all.length - 1)].focus(); }
  });
  document.addEventListener("keydown", function (e) { if (!(e.ctrlKey || e.metaKey) || e.altKey || !document.getElementById("est-undo")) return; var k = String(e.key).toLowerCase(), tg = e.target, tn = tg && tg.tagName; if (k !== "z" && k !== "y") return; if (tn === "INPUT" || tn === "TEXTAREA" || tn === "SELECT" || (tg && tg.isContentEditable)) return; e.preventDefault(); undoRedo(k === "y" || e.shiftKey); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && S.est.addQ) { hideTip(); S.est.addQ = ""; U.render(); } });
  document.addEventListener("submit", function (e) {
    if (e.target.id === "copy-form") { e.preventDefault(); copyEstimate(); return; }
    if (e.target.id === "firm-form") { e.preventDefault(); var nm = document.getElementById("firm-name").value.trim(), dd = doc(); if (!nm || !dd) return;
      var list = firms().filter(function (f) { return f.name.toLowerCase() !== nm.toLowerCase(); });
      list.push({ id: EP.uid(), name: nm, header: { org: dd.header.org || "", office: dd.header.office || "", project: dd.header.project || "" }, signs: JSON.parse(JSON.stringify(dd.signs)), gst: dd.gst });
      list.sort(function (a, b) { return a.name.localeCompare(b.name); }); saveFirms(list, "Saved firm “" + nm + "”"); return; }
    if (e.target.id !== "new-est") return; e.preventDefault();
    var n = document.getElementById("new-name").value.trim(); if (!n) return;
    var fs = document.getElementById("new-firm");
    newEstimate(n, EP.newDoc(defaults(fs && fs.value)));
  });
  document.addEventListener("click", function (e) {
    var t = e.target.closest("button"); if (!t || t.closest("nav.tabs")) return;
    var ds = t.dataset, d = doc();
    if (t.id === "copy-est") { S.est.copyOpen = true; U.render(); setTimeout(function () { var n = document.getElementById("copy-name"); if (n) { n.focus(); n.select(); } }, 30); return; }
    if (t.id === "copy-cancel") { S.est.copyOpen = false; U.render(); return; }
    if (t.id === "proj-btn") { if (S.est.pickOpen) { S.est.pickOpen = false; U.render(); } else openPicker(false); return; }
    if (t.id === "proj-new") { openPicker(true); return; }
    if (ds.est) { S.est.copyOpen = false; S.est.selId = ds.est; S.est.pickOpen = false; S.est.pq = ""; pick(); U.render(); return; }
    if (ds.sub) { S.est.sub = ds.sub; U.render(); return; }
    if (ds.part) { S.est.part = ds.part; S.est.addQ = ""; S.est.repl = null; U.render(); return; }
    if (t.id === "mk-example") { example(); return; }
    if (ds.xlwa) { sendWa(ds.xlwa); if (U.logAct) U.logAct("export", (S.est.cur ? S.est.cur.name : "") + " · " + ds.xlwa + " · WhatsApp"); return; }
    if (ds.xl) { exportXl(ds.xl); if (U.logAct) U.logAct("export", (S.est.cur ? S.est.cur.name : "") + " · " + ds.xl); return; }
    if (ds.open) { var was = !!S.est.open[ds.open]; S.est.open = {}; if (!was) S.est.open[ds.open] = true; U.render(); if (!was) setTimeout(function () { var p = document.getElementById("mpanel"); if (p) p.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60); return; }
    if (!d || ro()) return;
    if (ds.add) { var p = ds.add.split("|"), b = p[0], c = p.slice(1).join("|"), id = EP.uid(); if (U.pushRecent) U.pushRecent(b, c);
      var rp = S.est.repl && findItem(S.est.repl);
      if (rp) { S.est.repl = null; S.est.addQ = ""; S.est.addFocus = false;
        var rd = dupe(d, rp.part, b, c, null, rp.id);
        if (!rd && rp.b === b && rp.c === c) { U.render(); U.toast("That is the same item — nothing changed"); return; }
        var u0 = rp.b === "x" ? (rp.x || {}).unit : EP.itemInfo(rp).unit, msg;
        if (rd) { var mr; UN.t = 0; change(function (dd) { mr = U.mergeItems(dd, rp, rd); }, false); S.est.open = {}; S.est.open[rd.id] = true; msg = "Measurements merged into " + c + " (Sl " + EP.slOf(doc(), rd) + ")" + (mr.unitDiff ? ". Unit changed " + mr.unitDiff + " — check the rows" : ""); }
        else { UN.t = 0; change(function () { rp.b = b; rp.c = c; delete rp.x; rp.anr = ""; delete rp.rchk; delete rp.qu; delete rp.qceil; }, false); S.est.open = {}; S.est.open[rp.id] = true; var u1 = EP.itemInfo(rp).unit; msg = "Item changed to " + c + " — measurements kept" + (String(u0 || "").toLowerCase() !== String(u1 || "").toLowerCase() ? ". Unit changed " + (u0 || "?") + " → " + (u1 || "?") + " — check the rows" : ""); }
        U.render(); U.toast(msg); return; }
      var dup = dupe(d, curPart(), b, c); if (dup) { S.est.addQ = ""; S.est.addFocus = false; S.est.open = {}; S.est.open[dup.id] = true; U.render(); U.toast(dupeMsg(d, dup)); return; } change(function () { d.items.push({ id: id, part: curPart(), b: b, c: c, q: "", rem: "", meas: [] }); }); S.est.addQ = ""; S.est.addFocus = false; S.est.open = {}; S.est.open[id] = true;
      var sv0 = U.savedFor ? U.savedFor(b, c) : []; if (sv0.length) { if (S.anchk) S.anchk.open[id] = true; U.render(); U.toast("You have " + sv0.length + " saved analysis for " + c + " — click “Use” below to apply it"); return; }
      var an0 = EP.anOf(b, c); if (an0 && an0.far != null) { if (S.anchk) S.anchk.open[id] = true; U.render(); U.toast("Check the analysis: MoRTH analysis differs " + (an0.far >= 0 ? "+" : "") + an0.far + "% from the SOR rate — it is opened below"); return; }
      U.render(); return; }
    if (t.id === "add-x") { var xid = EP.uid(); change(function () { d.items.push({ id: xid, part: curPart(), b: "x", x: { desc: "", unit: "", sor: "", an: "", src: "As per market quote" }, q: "", rem: "", meas: [] }); }); S.est.open = {}; S.est.open[xid] = true; U.render(); setTimeout(function () { var n = document.getElementById("x-desc-" + xid); if (n) n.focus(); }, 60); return; }
    if (t.id === "est-undo") { undoRedo(false); return; }
    if (t.id === "est-redo") { undoRedo(true); return; }
    if (ds.repl) { var ri = findItem(ds.repl); if (!ri) return; S.est.repl = ds.repl; S.est.part = ri.part; S.est.addQ = ""; U.render(); setTimeout(function () { var q = document.getElementById("add-q"); if (q) { q.scrollIntoView({ block: "center" }); q.focus(); } }, 40); return; }
    if (ds.mrgtw) { var keepIt = findItem(ds.mrgtw); if (!keepIt) return; var nT = 0, lb = {}; d.items.forEach(function (i) { lb[i.id] = EP.slOf(d, i); }); UN.t = 0; change(function (dd) { twinsOf(dd, keepIt).forEach(function (x) { U.mergeItems(dd, x, keepIt, lb); nT++; }); }, false); S.est.open = {}; S.est.open[keepIt.id] = true; U.render(); U.toast("Merged " + nT + " item" + (nT > 1 ? "s" : "") + " into " + keepIt.c + " — see Part A, Part B … in its measurement"); return; }
    if (t.id === "dup-merge") { var nG = 0, pidM = curPart(), lb2 = {}; d.items.forEach(function (i) { lb2[i.id] = EP.slOf(d, i); }); UN.t = 0; change(function (dd) { dupGroups(dd, pidM).forEach(function (g) { g.slice(1).forEach(function (x) { U.mergeItems(dd, x, g[0], lb2); }); nG++; }); }, false); S.est.open = {}; U.render(); U.toast("Merged the same items of " + nG + " SOR code" + (nG > 1 ? "s" : "") + " — each keeps its measurements as Part A, Part B …"); return; }
    if (ds.pmgo) { var sel = document.getElementById("pm-" + ds.pmgo), toP = sel && sel.value; if (!toP) { U.toast("Choose the part to merge into first"); return; }
      if (t.dataset.confirm !== toP) { t.dataset.confirm = toP; t.textContent = "Click again to merge"; return; }
      var ms; UN.t = 0; change(function (dd) { ms = U.mergeParts(dd, ds.pmgo, toP); }, false); S.est.part = toP; U.render(); U.toast("Parts joined: " + ms.moved + " items moved, " + ms.merged + " merged with the same item"); return; }
    if (t.id === "repl-into-go") { var rs = S.est.repl && findItem(S.est.repl), rt = findItem((document.getElementById("repl-into") || {}).value || ""); if (!rs) return; if (!rt) { U.toast("Choose the item to merge into first"); return; }
      var mi2; S.est.repl = null; UN.t = 0; change(function (dd) { mi2 = U.mergeItems(dd, rs, rt); }, false); S.est.part = rt.part; S.est.open = {}; S.est.open[rt.id] = true; U.render(); U.toast("Measurements merged into Sl " + EP.slOf(doc(), rt) + (mi2.unitDiff ? ". Unit changed " + mi2.unitDiff + " — check the rows" : "")); return; }
    if (t.id === "repl-cancel") { S.est.repl = null; U.render(); return; }
    if (t.id === "join-open") { S.est.joinOpen = true; U.render(); return; }
    if (t.id === "join-cancel") { S.est.joinOpen = false; U.render(); return; }
    if (t.id === "join-go") { joinGo(); return; }
    if (t.id === "add-part") { change(function () { var n = d.parts.length, id = EP.uid(); d.parts.push({ id: id, name: "Part " + String.fromCharCode(65 + n) }); S.est.part = id; }); return; }
    if (ds.pdel) { if (t.dataset.confirm !== "1") { t.dataset.confirm = "1"; t.textContent = "Click again to delete"; return; } change(function () { d.parts = d.parts.filter(function (p) { return p.id !== ds.pdel; }); d.items = d.items.filter(function (i) { return i.part !== ds.pdel; }); }); return; }
    if (ds.qcvp) { var qv = ds.qcvp.split("|"); S.est.cvOpen = qv[0]; change(function () { var it = findItem(qv[0]); if (!it) return; var iu = EP.itemInfo(it).unit; if (qv[1] === "") { delete it.qu; delete it.qk; delete it.qsz; return; } it.qu = qv[1]; var one = EP.units.conv(1, iu, qv[1]); it.qsz = String(+one.toPrecision(7)); it.qk = String(1 / one); }); return; }
    if (ds.mcopy) { var mc = ds.mcopy.split("|"), nC = 0; change(function (dd) { var it = findItem(mc[0]), ri = +mc[1], rw = it && it.meas && it.meas[ri], src = rw && findItem(rw.ref); if (!src) return;
        var rows = src.meas || [], a0 = 0, b0 = rows.length, lab = "";
        if (rw.sub) { var pp = EP.measParts(dd, src, 1).filter(function (x) { return x.label === rw.sub; })[0]; if (!pp) return; a0 = pp.from; b0 = pp.to; lab = pp.label; }
        var si = EP.itemInfo(src), ded = rw.k === "refm", out = [{ k: "h", d: (rw.d ? rw.d + " \u2014 " : "") + (ded ? "Deduct: " : "") + "from item " + EP.slOf(dd, src) + (si.code ? " (" + si.code + ")" : "") + (lab ? " \u2014 " + lab : "") }];
        for (var i = a0; i < b0; i++) { var x = rows[i]; if (x.k === "st" || x.k === "nt" || (x.k === "h" && i === a0 && lab)) continue; var cp = JSON.parse(JSON.stringify(x)); delete cp.src; if (ded) cp.k = cp.k === "+" ? "-" : cp.k === "-" ? "+" : cp.k === "ref" ? "refm" : cp.k === "refm" ? "ref" : cp.k; out.push(cp); nC++; }
        Array.prototype.splice.apply(it.meas, [ri, 1].concat(out)); }); if (nC) U.toast(nC + " row" + (nC > 1 ? "s" : "") + " copied here — check the sizes against this item\u2019s unit"); return; }
    if (ds.mins) { var mi = ds.mins.split("|"); change(function () { var it = findItem(mi[0]), ri = +mi[1]; if (it && it.meas && it.meas[ri]) { var kk = it.meas[ri].k === "-" ? "-" : "+"; it.meas.splice(ri + 1, 0, { k: kk, d: "", n: "1" }); } });
      setTimeout(function () { var n = document.getElementById("m-" + mi[0] + "-" + (+mi[1] + 1) + "-d"); if (n) n.focus(); }, 30); return; }
    if (ds.mdup) { var mdp = ds.mdup.split("|"); change(function () { var it = findItem(mdp[0]), ri = +mdp[1]; if (it && it.meas && it.meas[ri]) { var cp = JSON.parse(JSON.stringify(it.meas[ri])); delete cp.src; it.meas.splice(ri + 1, 0, cp); } }); return; }
    if (ds.madd) { var m = ds.madd.split("|"); change(function () { var it = findItem(m[0]); it.meas = it.meas || []; it.meas.push({ k: m[1], d: "", n: m[1] === "+" || m[1] === "-" ? "1" : "" }); }); setTimeout(function () { var it = findItem(m[0]), ri = it.meas.length - 1, n = document.getElementById("m-" + it.id + "-" + ri + "-d"); if (n) n.focus(); }, 60); return; }
    if (ds.mdel) { var md = ds.mdel.split("|"); change(function () { findItem(md[0]).meas.splice(+md[1], 1); }); return; }
    if (ds.evw) { view().sec = ds.evw === "sec"; saveView(); U.render(); return; }
    if (ds.evcw) { delete view().cw; saveView(); U.render(); return; }
    if (ds.secshut) { var shut = S.est.secShut || (S.est.secShut = {}); shut[ds.secshut] = !shut[ds.secshut]; U.render(); return; }
    if (ds.evarr) { change(function () { var pid2 = curPart(), its = EP.partItems(d, pid2), first = d.items.indexOf(its[0]); var srt = its.map(function (x, i) { return { x: x, i: i, k: secOf(x).k }; }).sort(function (a, b) { return secNum(a.k) - secNum(b.k) || (a.k < b.k ? -1 : a.k > b.k ? 1 : 0) || a.i - b.i; }).map(function (o) { return o.x; }); var rest = d.items.filter(function (x) { return its.indexOf(x) < 0; }); d.items = rest.slice(0, first).concat(srt, rest.slice(first)); }); U.toast("Items arranged section-wise (Undo to go back)"); return; }
    if (ds.mv) { var mv = ds.mv.split("|"); change(function () { var it = findItem(mv[0]), list = EP.partItems(d, it.part), i = list.indexOf(it), j = i + (+mv[1]); if (j < 0 || j >= list.length) return; var a = d.items.indexOf(it), b2 = d.items.indexOf(list[j]); d.items[a] = list[j]; d.items[b2] = it; }); return; }
    if (ds.del) { if (t.dataset.confirm !== "1") { t.dataset.confirm = "1"; t.textContent = "Remove?"; return; } change(function () { d.items = d.items.filter(function (i) { return i.id !== ds.del; }); d.items.forEach(function (i) { (i.meas || []).forEach(function (r) { if (r.ref === ds.del) r.ref = ""; }); }); }); return; }
    if (t.id === "save-def") { saveDefaults(); return; }
    if (t.id === "firm-apply") { var fid = document.getElementById("firm-sel").value, f = firms().filter(function (x) { return x.id === fid; })[0]; if (!f) return;
      change(function () { var w = d.header.work; d.header = Object.assign({}, f.header, { work: w }); d.signs = JSON.parse(JSON.stringify(f.signs || d.signs)); if (f.gst != null) d.gst = f.gst; }); U.toast("Applied “" + f.name + "” header"); return; }
    if (t.id === "firm-del") { if (t.dataset.confirm !== "1") { t.dataset.confirm = "1"; t.textContent = "Click again to delete"; return; } var fid2 = document.getElementById("firm-sel").value; saveFirms(firms().filter(function (x) { return x.id !== fid2; }), "Firm deleted"); return; }
    if (t.id === "del-est") {
      if (t.dataset.confirm !== "1") { t.dataset.confirm = "1"; t.textContent = "Click again to delete"; t.classList.add("sec"); return; }
      var did = S.est.cur.id;
      db().from("estimates").delete().eq("id", did).then(function (r) { if (U.fail(r, "Couldn't delete the estimate.")) return; if (U.logAct) U.logAct("est_del", (S.est.list.filter(function (x) { return x.id === did; })[0] || {}).name || ""); U.toast("Estimate deleted"); S.est.list = S.est.list.filter(function (x) { return x.id !== did; }); if (S.est.owner === S.me.id) S.est.mine = S.est.list; S.est.selId = S.est.list[0] ? S.est.list[0].id : null; pick(); U.render(); });
    }
  });
  async function saveDefaults() {
    var d = doc(), def = { header: Object.assign({}, d.header, { work: "" }), signs: d.signs, gst: d.gst, firms: firms() };
    var r = await db().from("profiles").update({ defaults: def }).eq("id", S.me.id);
    if (U.fail(r, "Couldn't save your default header.")) return; S.me.defaults = def; U.toast("New estimates will start with this header");
  }
  function exportXl(which) {
    var d = doc(); if (!d) return;
    try { EP.download(EP.buildWorkbook(d, which), fileName(which)); U.toast("Excel file downloaded"); }
    catch (err) { console.error(err); U.toast("Couldn't create the Excel file."); }
  }
  /* Example based on the weigh-bridge estimate (Part A: CPWD, Part B: MPPWD road) */
  function example() {
    var R = function (k, d, n, l, b, h, f) { return { k: k, d: d, n: n, l: l, b: b, h: h, f: f }; };
    var d = EP.newDoc(defaults());
    if (!d.header.org) d.header = { org: "SOUTH EASTERN COALFIELDS LIMITED", office: "OFFICE OF THE PROJECT ENGINEER (CIVIL)", project: "GEVRA PROJECT", work: "Repairing of control rooms of 15 weigh bridges and construction of approach road (example)" };
    else d.header.work = "Repairing of control rooms of weigh bridges and approach road (example)";
    d.parts = [{ id: "A", name: "Part A" }, { id: "B", name: "Part B" }];
    var sid = EP.uid(), cid = EP.uid();
    d.items = [
      { id: EP.uid(), part: "A", b: "cpwd", c: "14.87", meas: [R("+", "Roof type 1", "8", "5", "5"), R("+", "Roof type 2", "7", "5", "9")] },
      { id: EP.uid(), part: "A", b: "cpwd", c: "6.34.2", meas: [R("+", "Lumpsum repairs", "15", "2", "0.23", "1")] },
      { id: sid, part: "A", b: "cpwd", c: "10.1", meas: [{ k: "+", d: "Rafters", n: "96", l: "3.5", sec: "ISMB 100", f: "11.5" }, { k: "+", d: "Purlins", n: "8", l: "44", sec: "ISA 75x75x6", f: String(EP.steel("ISA 75x75x6")[1]) }] },
      { id: EP.uid(), part: "A", b: "cpwd", c: "13.88", meas: [R("+", "Main building walls", "1", "130", "3.1"), R("+", "Block A", "1", "40", "3.1"), R("h", "Deduction"), R("-", "Doors", "10", "0.9", "2.1"), R("-", "Windows", "18", "1.1", "1.1")] },
      { id: cid, part: "B", b: "mp", c: "13.6.B", meas: [R("+", "Road slab", "17", "20", "5", "0.3"), R("+", "Apron", "30", "10", "3", "0.15")] },
      { id: EP.uid(), part: "B", b: "mp", c: "3.3", meas: [R("+", "", "17", "20", "5", "0.7"), R("+", "Drain", "30", "20", "0.8", "0.3")] },
      { id: EP.uid(), part: "B", b: "mp", c: "4.1", meas: [R("+", "", "17", "20", "5", "0.3")] }
    ];
    if (EP.item("hort", "2.35")) d.items.push({ id: EP.uid(), part: "A", b: "hort", c: "2.35", q: "600", meas: [] });
    newEstimate("Weigh-bridge repairs & approach road (example)", d);
  }
  EP.exampleDoc = example;

  document.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest("[data-dtog]"); if (!t) return; var dop = S.est.descOpen || (S.est.descOpen = {}); dop[t.dataset.dtog] = !dop[t.dataset.dtog]; var trd = t.closest("tr"); if (trd) trd.classList.toggle("dopen", !!dop[t.dataset.dtog]); });
  document.addEventListener("change", function (e) { var t = e.target; if (t && t.dataset && t.dataset.evwrap) { view().wrap = t.checked; saveView(); U.render(); } });
  /* column borders: drag to widen / narrow (saved on this device) */
  document.addEventListener("pointerdown", function (e) {
    var h = e.target.closest && e.target.closest(".cres"); if (!h) return; e.preventDefault();
    var i = +h.dataset.cres, tbl = h.closest("table"), col = tbl.querySelector("col[data-ci='" + i + "']"), x0 = e.clientX, V = view(), cw = (V.cw || CW0).slice(), w0 = cw[i];
    function mv(ev) { cw[i] = Math.max(CWMIN[i] || 28, Math.round(w0 + ev.clientX - x0)); col.style.width = cw[i] + "px"; tbl.style.width = cw.reduce(function (a, b) { return a + b; }, 0) + "px"; }
    function up() { document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up); V.cw = cw; saveView(); }
    document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up);
  });
  /* drag & drop of an item (⠿) or of a whole section (⠿ on its heading) — mouse and touch */
  document.addEventListener("pointerdown", function (e) {
    var g = e.target.closest && e.target.closest("[data-dragit],[data-dragsec]"); if (!g || ro()) return; e.preventDefault();
    var tb = g.closest("tbody"), isSec = !!g.dataset.dragsec, src = g.closest("tr"), d = doc();
    var ids = isSec ? [].slice.call(tb.querySelectorAll("tr.irow[data-isec='" + CSS.escape(g.dataset.dragsec) + "']")).map(function (r) { return r.dataset.iid; }) : [g.dataset.dragit];
    if (isSec) { var pid0 = curPart(); EP.partItems(d, pid0).forEach(function (x) { if (secOf(x).k === g.dataset.dragsec && ids.indexOf(x.id) < 0) ids.push(x.id); }); }
    src.classList.add("dragging"); var mark = null, tgt = null, after = false;
    function clear() { if (mark) mark.classList.remove("dropb", "dropa"); mark = null; }
    function mv(ev) {
      var el = document.elementFromPoint(ev.clientX, ev.clientY), tr = el && el.closest && el.closest("tr.irow,tr.secrow"); clear(); tgt = null;
      if (!tr || tr.closest("tbody") !== tb || tr === src) return;
      var rc = tr.getBoundingClientRect(); after = ev.clientY > rc.top + rc.height / 2;
      if (tr.classList.contains("secrow")) { var first = tb.querySelector("tr.irow[data-isec='" + CSS.escape(tr.dataset.secrow) + "']"); if (!first) return; tgt = first.dataset.iid; after = false; }
      else tgt = tr.dataset.iid;
      if (isSec && tr.classList.contains("irow")) { var k2 = tr.dataset.isec, rowsK = [].slice.call(tb.querySelectorAll("tr.irow[data-isec='" + CSS.escape(k2) + "']")); var edge = after ? rowsK[rowsK.length - 1] : rowsK[0]; tgt = edge && edge.dataset.iid; }
      if (ids.indexOf(tgt) >= 0) { tgt = null; return; }
      mark = tr; tr.classList.add(after ? "dropa" : "dropb");
      var sc = ev.clientY < 90 ? -14 : ev.clientY > innerHeight - 60 ? 14 : 0; if (sc) window.scrollBy(0, sc);
    }
    function up() { document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up); src.classList.remove("dragging"); clear();
      if (tgt) change(function (dd) { moveItems(dd, ids, tgt, after); }); }
    document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up);
  });

  document.addEventListener("input", function (e) { if (e.target && e.target.id === "est-find") { S.est.find = e.target.value; applyFind(); } });
  document.addEventListener("keydown", function (e) { if (e.target && e.target.id === "est-find" && e.key === "Escape") { e.target.value = ""; S.est.find = ""; applyFind(); } });
  /* after every render of the list, keep the find filter */
  new MutationObserver(function () { if ((S.est.find || "") && document.querySelector("table.est tbody tr.irow:not([data-fd])")) { [].forEach.call(document.querySelectorAll("table.est tbody tr.irow"), function (t) { t.setAttribute("data-fd", "1"); }); applyFind(); } }).observe(document.body, { childList: true, subtree: true });
})();