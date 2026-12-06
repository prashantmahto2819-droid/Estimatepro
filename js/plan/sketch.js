/* Estimate Pro — Building Planner: sketch the layout by hand, and CAD Studio's "Make building" button.
   Sketch pad: draw the walls with a finger or the mouse — each stroke is straightened (square to the plot), snapped to the walls
   already drawn and to a 15 cm grid; tap inside a space to name it. The sketch becomes a line drawing that goes through the same
   reader as a CAD drawing (plan/cadimp.js), so "Make the building" gives walls, doors, windows, stairs, frame, MEP, 3D and the estimate. */
(function () {
  "use strict";
  var EP = window.EP, U = EP.ui, PL = EP.plan, CAD = EP.cad, esc = U.esc;
  var KEY = "ep_plsketch_v1", GRID = 0.15, SNAP = 0.4;
  var NAMES = [["Living", "Living / Hall"], ["Bedroom", "Bedroom"], ["Master bedroom", "Master bedroom"], ["Kitchen", "Kitchen"], ["Dining", "Dining"], ["Toilet", "Toilet / Bath"], ["Stair", "Stair"], ["Passage", "Passage"], ["Pooja", "Pooja"], ["Store", "Store"], ["Parking", "Parking / Porch"], ["Verandah", "Verandah / Sit-out"], ["Balcony", "Balcony"], ["Study", "Study / Office"], ["Utility", "Utility / Wash"], ["Guest room", "Guest room"], ["Shop", "Shop"], ["Lobby", "Lobby"], ["?", "Other name…"]];
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function sk() { var P = PL.planUI && PL.planUI.state(); if (!P) return null; if (!P.sk) { var s0 = load(); P.sk = s0 || { W: 0, D: 0, lines: [], labels: [], mode: "wall", name: "Bedroom", road: "S", floors: 1, hist: [], open: false }; P.sk.hist = P.sk.hist || []; } var s = P.sk; if (!(s.W > 0)) { var pw = +(P.plot && P.plot.w) || 12, pd = +(P.plot && P.plot.d) || 18; s.W = Math.max(4, Math.round((pw - 2.5) * 2) / 2); s.D = Math.max(5, Math.round((pd - 4) * 2) / 2); } return s; }
  function save() { var s = sk(); if (!s) return; try { localStorage.setItem(KEY, JSON.stringify({ W: s.W, D: s.D, lines: s.lines, labels: s.labels, mode: s.mode, name: s.name, road: s.road, floors: s.floors, open: s.open })); } catch (e) {} }
  function snapshot(s) { s.hist.push(JSON.stringify({ lines: s.lines, labels: s.labels })); if (s.hist.length > 60) s.hist.shift(); }
  var r2 = function (x) { return Math.round(x * 100) / 100; };

  /* ---------- the pad ---------- */
  PL.sketchPanel = function () {
    var s = sk(); if (!s) return ""; var M = 1.2, W = s.W, D = s.D, vb = [-M, -M, W + 2 * M, D + 2 * M], o = [];
    for (var x = 0; x <= W + 1e-6; x += 1) o.push('<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + D + '" stroke="#dfe6ee" stroke-width="' + (x % 5 ? 0.02 : 0.045) + '"/>');
    for (var y = 0; y <= D + 1e-6; y += 1) o.push('<line x1="0" y1="' + (D - y) + '" x2="' + W + '" y2="' + (D - y) + '" stroke="#dfe6ee" stroke-width="' + (y % 5 ? 0.02 : 0.045) + '"/>');
    o.push('<rect x="0" y="0" width="' + W + '" height="' + D + '" fill="none" stroke="#2e7d32" stroke-width="0.05" stroke-dasharray="0.3 0.2"/>');
    var rd = { S: [W / 2, D + 0.8, 0], N: [W / 2, -0.5, 0], W: [-0.7, D / 2, -90], E: [W + 0.7, D / 2, 90] }[s.road || "S"];
    o.push('<text x="' + rd[0] + '" y="' + rd[1] + '" font-size="0.5" text-anchor="middle" fill="#c62828" font-weight="700" transform="rotate(' + rd[2] + " " + rd[0] + " " + rd[1] + ')">ROAD / सड़क</text>');
    s.lines.forEach(function (l) { o.push('<line x1="' + l[0] + '" y1="' + (D - l[1]) + '" x2="' + l[2] + '" y2="' + (D - l[3]) + '" stroke="#111" stroke-width="0.23" stroke-linecap="square"/>'); });
    s.labels.forEach(function (t) { o.push('<text x="' + t[0] + '" y="' + (D - t[1]) + '" font-size="0.42" text-anchor="middle" dominant-baseline="middle" fill="#0d47a1" font-weight="600">' + esc(t[2]) + "</text>"); });
    var sz = function (k, v) { return '<label style="display:flex;flex-direction:column;gap:2px"><span class="muted small">' + k + '</span><input class="in small" type="number" step="0.5" min="3" max="80" value="' + v + '" data-plskv="' + (k[0] === "W" ? "W" : "D") + '" style="width:80px"></label>'; };
    var modeB = function (m, lab) { return '<button type="button" class="btn ' + (s.mode === m ? "pri" : "sec") + ' small" data-plsk="mode:' + m + '">' + lab + "</button>"; };
    return '<section class="panel" style="padding:12px 14px"><details' + (s.open ? " open" : "") + ' data-plskd="1"><summary><b>✏ Sketch the layout by hand</b> <span class="muted">— draw the walls with your finger or mouse; crooked lines come out straight</span></summary>' +
      '<p class="muted small" style="margin:6px 0">1) Set the building size. 2) <b>Walls</b>: draw each wall as one stroke (a room can be drawn as one loop) — it is straightened and joined to the walls near it. 3) <b>Name rooms</b>: pick a name, then tap inside each room. 4) <b>Make the building</b>. Doors and windows are placed for you; one floor drawn can be repeated upwards.</p>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end">' + sz("Width across the road (m)", W) + sz("Depth (m)", D) +
      '<label style="display:flex;flex-direction:column;gap:2px"><span class="muted small">Road is at the</span><select class="in small" data-plskv="road">' + [["S", "bottom"], ["N", "top"], ["W", "left"], ["E", "right"]].map(function (x) { return '<option value="' + x[0] + '"' + (s.road === x[0] ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select></label>" +
      '<label style="display:flex;flex-direction:column;gap:2px"><span class="muted small">Floors</span><select class="in small" data-plskv="floors">' + [[1, "Ground only"], [2, "G+1 (same plan)"], [3, "G+2"], [4, "G+3"]].map(function (x) { return '<option value="' + x[0] + '"' + (+s.floors === x[0] ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select></label>" +
      '<button type="button" class="btn ghost small" data-plsk="outer" title="Draw the four outer walls at the building size">▭ Outer walls</button></div>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px;align-items:center">' + modeB("wall", "✏ Walls") + modeB("room", "🏷 Name rooms") + modeB("erase", "⌫ Erase") +
      (s.mode === "room" ? '<select class="in small" data-plskv="name">' + NAMES.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (s.name === x[0] ? " selected" : "") + ">" + esc(x[1]) + "</option>"; }).join("") + "</select>" : "") +
      '<span class="grow"></span><button type="button" class="btn ghost small" data-plsk="undo"' + (s.hist.length ? "" : " disabled") + '>↶ Undo</button><button type="button" class="btn ghost small" data-plsk="clear">Clear</button></div>' +
      '<svg data-plsk-pad="1" viewBox="' + vb.join(" ") + '" style="width:100%;max-width:760px;aspect-ratio:' + vb[2] + "/" + vb[3] + ';touch-action:none;background:#fff;border:1px solid var(--line);border-radius:8px;margin-top:8px;cursor:crosshair;user-select:none" role="img" aria-label="Layout sketch pad: ' + s.lines.length + " walls, " + s.labels.length + ' rooms named">' + o.join("") + "</svg>" +
      '<div class="muted small" style="margin-top:4px">' + s.lines.length + " wall line" + (s.lines.length === 1 ? "" : "s") + " · " + s.labels.length + " room" + (s.labels.length === 1 ? "" : "s") + " named · 1 square = 1 m</div>" +
      '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn pri small" data-plsk="read"' + (s.lines.length < 4 ? " disabled" : "") + '>Read the sketch → plan</button><button type="button" class="btn pri small" data-plsk="build"' + (s.lines.length < 4 ? " disabled" : "") + '>🏗 Make the building now</button><button type="button" class="btn sec small" data-plsk="cad"' + (s.lines.length ? "" : " disabled") + ">Open the sketch in CAD Studio</button></div>" +
      (s.msg ? '<p class="small" style="margin:6px 0 0" role="status">' + s.msg + "</p>" : "") + "</details></section>";
  };

  /* ---------- a stroke → straight walls ---------- */
  function rdp(P, eps) { if (P.length < 3) return P.slice(); var a = P[0], b = P[P.length - 1], ab = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(ab[0], ab[1]) || 1e-9, imax = 0, dmax = 0;
    for (var i = 1; i < P.length - 1; i++) { var d = Math.abs((P[i][0] - a[0]) * ab[1] - (P[i][1] - a[1]) * ab[0]) / L; if (d > dmax) { dmax = d; imax = i; } }
    if (dmax <= eps) return [a, b]; return rdp(P.slice(0, imax + 1), eps).slice(0, -1).concat(rdp(P.slice(imax), eps)); }
  function straighten(raw, s) {
    var len = 0; for (var i = 1; i < raw.length; i++) len += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]); if (len < 0.5) return [];
    var closed = len > 3 && Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]) < Math.max(0.8, len * 0.08);
    var V = rdp(raw, Math.max(0.25, Math.min(0.6, len * 0.03))), segs = [];
    for (i = 1; i < V.length; i++) { var dx = V[i][0] - V[i - 1][0], dy = V[i][1] - V[i - 1][1], l = Math.hypot(dx, dy); if (l < 0.35) continue; var h = Math.abs(dx) >= Math.abs(dy); if (segs.length && segs[segs.length - 1].h === h) { var g = segs[segs.length - 1]; g.pts.push(V[i]); g.l += l; } else segs.push({ h: h, pts: [V[i - 1], V[i]], l: l }); }
    if (closed && segs.length > 1 && segs[0].h === segs[segs.length - 1].h) { var f = segs.pop(); segs[0].pts = f.pts.concat(segs[0].pts); segs[0].l += f.l; }
    if (!segs.length) return [];
    /* each run's line: its average x (vertical) or y (horizontal), snapped to walls already drawn, the outline, then the grid */
    var xs = [0, s.W], ys = [0, s.D]; s.lines.forEach(function (q) { if (Math.abs(q[0] - q[2]) < 1e-6) xs.push(q[0]); if (Math.abs(q[1] - q[3]) < 1e-6) ys.push(q[1]); });
    var snapTo = function (v, arr, lim) { var b = null; arr.forEach(function (a) { if (Math.abs(a - v) < (lim || SNAP) && (b == null || Math.abs(a - v) < Math.abs(b - v))) b = a; }); return b != null ? b : Math.round(v / GRID) * GRID; };
    segs.forEach(function (g) { var t = 0, w = 0; for (var k = 1; k < g.pts.length; k++) { var a = g.pts[k - 1], b = g.pts[k], ll = Math.hypot(b[0] - a[0], b[1] - a[1]); t += (g.h ? (a[1] + b[1]) : (a[0] + b[0])) / 2 * ll; w += ll; } g.c = snapTo(t / (w || 1), g.h ? ys : xs); });
    /* corners where runs meet; free ends taken onto the run's line and snapped to a wall they nearly touch */
    var pts = [], n = segs.length;
    var endSnap = function (p, g) { var v = g.h ? p[0] : p[1], arr = g.h ? xs : ys, sv = snapTo(v, arr, 0.75); return g.h ? [sv, g.c] : [g.c, sv]; };
    if (closed && n >= 3) { for (i = 0; i < n; i++) { var A = segs[i], Bq = segs[(i + 1) % n]; pts.push(A.h ? [Bq.c, A.c] : [A.c, Bq.c]); } pts.push(pts[0]); }
    else {
      pts.push(endSnap(segs[0].pts[0], segs[0]));
      for (i = 0; i < n - 1; i++) { var A2 = segs[i], B2 = segs[i + 1]; pts.push(A2.h ? [B2.c, A2.c] : [A2.c, B2.c]); }
      var lg = segs[n - 1]; pts.push(endSnap(lg.pts[lg.pts.length - 1], lg));
    }
    var out = []; for (i = 1; i < pts.length; i++) { var p = pts[i - 1], q = pts[i]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.3) continue; out.push([r2(Math.max(0, Math.min(s.W, p[0]))), r2(Math.max(0, Math.min(s.D, p[1]))), r2(Math.max(0, Math.min(s.W, q[0]))), r2(Math.max(0, Math.min(s.D, q[1])))]); }
    return out;
  }
  /* overlapping pieces on one line become one */
  function merge(L) {
    var H = {}, V = {}, out = []; L.forEach(function (l) { if (Math.abs(l[1] - l[3]) < 1e-6) (H[l[1]] = H[l[1]] || []).push([Math.min(l[0], l[2]), Math.max(l[0], l[2])]); else if (Math.abs(l[0] - l[2]) < 1e-6) (V[l[0]] = V[l[0]] || []).push([Math.min(l[1], l[3]), Math.max(l[1], l[3])]); else out.push(l); });
    var join = function (arr) { arr.sort(function (a, b) { return a[0] - b[0]; }); var o = []; arr.forEach(function (s) { var t = o[o.length - 1]; if (t && s[0] <= t[1] + 0.05) t[1] = Math.max(t[1], s[1]); else o.push(s.slice()); }); return o; };
    Object.keys(H).forEach(function (y) { join(H[y]).forEach(function (s) { out.push([s[0], +y, s[1], +y]); }); });
    Object.keys(V).forEach(function (x) { join(V[x]).forEach(function (s) { out.push([+x, s[0], +x, s[1]]); }); });
    return out;
  }

  /* ---------- the sketch as a CAD line drawing ---------- */
  PL.sketchDoc = function (s) {
    var d = CAD.newDoc("Hand sketch — " + s.W + " × " + s.D + " m", "m"), M = 1000, add = function (e) { e.id = CAD.uid(); d.ents.push(e); };
    s.lines.forEach(function (l) { add({ t: "line", a: [l[0] * M, l[1] * M], b: [l[2] * M, l[3] * M], layer: "WALL" }); });
    s.labels.forEach(function (t) { add({ t: "text", p: [t[0] * M, t[1] * M], s: String(t[2]).toUpperCase(), h: 300, rot: 0, al: "c", layer: "TEXT" }); });
    var rd = { S: [s.W / 2, -1.5], N: [s.W / 2, s.D + 1.5], W: [-1.5, s.D / 2], E: [s.W + 1.5, s.D / 2] }[s.road || "S"];
    add({ t: "text", p: [rd[0] * M, rd[1] * M], s: "ROAD", h: 600, rot: 0, al: "c", layer: "TEXT" });
    return d;
  };
  async function readSketch(s, andBuild) {
    var bad = []; if (!s.labels.length) bad.push("name the rooms (🏷 Name rooms, then tap inside each)");
    if (bad.length) { s.msg = "First " + bad.join(" and ") + "."; U.render(); return; }
    s.msg = "Reading the sketch…"; U.render();
    var res = await PL.planUI.readDoc(PL.sketchDoc(s), { unit: "mm", road: "auto", floors: +s.floors > 1 ? +s.floors : 0 }), ci = PL.planUI.ci();
    if (!res) { s.msg = "Couldn't make a plan from the sketch: " + String(ci.msg || "").replace(/<[^>]+>/g, "") + " Check that every room is closed by walls on all sides (gaps up to 1.6 m are taken as doors)."; U.render(); return; }
    s.msg = "✓ " + String(ci.msg || "Plan made.").replace(/<[^>]+>/g, ""); save();
    if (andBuild) await PL.planUI.build(0); else U.render();
  }

  /* ---------- pointer: draw / name / erase ---------- */
  var cur = null;
  function toM(svg, e) { var pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; var m = svg.getScreenCTM(); if (!m) return null; var q = pt.matrixTransform(m.inverse()), s = sk(); return [q.x, s.D - q.y]; }
  document.addEventListener("pointerdown", function (e) {
    var svg = e.target.closest && e.target.closest("svg[data-plsk-pad]"); if (!svg) return; var s = sk(), p = toM(svg, e); if (!p) return; e.preventDefault();
    if (s.mode === "room") { var nm = s.name; if (nm === "?") { nm = (prompt("Name of this room (e.g. Bedroom, Kitchen, Toilet, Stair)") || "").trim(); if (!nm) return; }
      snapshot(s); s.labels = s.labels.filter(function (t) { return Math.hypot(t[0] - p[0], t[1] - p[1]) > 0.9; }); s.labels.push([r2(p[0]), r2(p[1]), nm]); s.msg = ""; save(); U.render(); return; }
    if (s.mode === "erase") { var best = null; s.lines.forEach(function (l, i) { var ab = [l[2] - l[0], l[3] - l[1]], l2 = ab[0] * ab[0] + ab[1] * ab[1] || 1, t = Math.max(0, Math.min(1, ((p[0] - l[0]) * ab[0] + (p[1] - l[1]) * ab[1]) / l2)), dd = Math.hypot(p[0] - l[0] - ab[0] * t, p[1] - l[1] - ab[1] * t); if (dd < 0.45 && (!best || dd < best.d)) best = { d: dd, i: i, k: "l" }; });
      s.labels.forEach(function (t, i) { var dd = Math.hypot(t[0] - p[0], t[1] - p[1]); if (dd < 0.7 && (!best || dd < best.d)) best = { d: dd, i: i, k: "t" }; });
      if (best) { snapshot(s); if (best.k === "l") s.lines.splice(best.i, 1); else s.labels.splice(best.i, 1); save(); U.render(); } return; }
    cur = { svg: svg, pts: [p], el: document.createElementNS("http://www.w3.org/2000/svg", "polyline") }; cur.el.setAttribute("fill", "none"); cur.el.setAttribute("stroke", "#e65100"); cur.el.setAttribute("stroke-width", "0.12"); cur.el.setAttribute("stroke-linecap", "round"); cur.el.setAttribute("stroke-linejoin", "round"); svg.appendChild(cur.el);
    try { svg.setPointerCapture(e.pointerId); } catch (er) {}
  });
  document.addEventListener("pointermove", function (e) { if (!cur) return; var p = toM(cur.svg, e); if (!p) return; var l = cur.pts[cur.pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 0.05) return; cur.pts.push(p); var D = sk().D; cur.el.setAttribute("points", cur.pts.map(function (q) { return q[0].toFixed(2) + "," + (D - q[1]).toFixed(2); }).join(" ")); });
  document.addEventListener("pointerup", function () { if (!cur) return; var c = cur; cur = null; var s = sk(), segs = straighten(c.pts, s); if (c.el.parentNode) c.el.parentNode.removeChild(c.el); if (!segs.length) return; snapshot(s); s.lines = merge(s.lines.concat(segs)); s.msg = ""; save(); U.render(); });
  document.addEventListener("pointercancel", function () { if (cur && cur.el.parentNode) cur.el.parentNode.removeChild(cur.el); cur = null; });

  document.addEventListener("change", function (e) { var t = e.target, k = t && t.dataset && t.dataset.plskv; if (!k) return; var s = sk(); if (k === "W" || k === "D") { var v = +t.value; if (v >= 3 && v <= 80) s[k] = v; } else if (k === "floors") s.floors = +t.value; else s[k] = t.value; save(); U.render(); });
  document.addEventListener("toggle", function (e) { var t = e.target; if (t && t.dataset && t.dataset.plskd) { var s = sk(); if (s) { s.open = t.open; save(); } } }, true);
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-plsk]"); if (!b || b.tagName === "svg") return; var s = sk(), a = b.dataset.plsk;
    if (a.indexOf("mode:") === 0) { s.mode = a.slice(5); save(); U.render(); return; }
    if (a === "undo") { var h = s.hist.pop(); if (h) { var o = JSON.parse(h); s.lines = o.lines; s.labels = o.labels; save(); U.render(); } return; }
    if (a === "clear") { if (!s.lines.length && !s.labels.length) return; snapshot(s); s.lines = []; s.labels = []; s.msg = "Cleared — Undo brings it back."; save(); U.render(); return; }
    if (a === "outer") { snapshot(s); s.lines = merge(s.lines.concat([[0, 0, s.W, 0], [s.W, 0, s.W, s.D], [s.W, s.D, 0, s.D], [0, s.D, 0, 0]])); save(); U.render(); return; }
    if (a === "read") { readSketch(s, false); return; }
    if (a === "build") { readSketch(s, true); return; }
    if (a === "cad") { (async function () { var d = PL.sketchDoc(s); EP.S.tab = "cad"; try { history.replaceState(null, "", "#cad"); } catch (er) {} await CAD.newDrawing(d.name, "m", d); window.scrollTo(0, 0); try { var ed = EP.S.cad && EP.S.cad.ed; if (ed && ed.zoomExtents) ed.zoomExtents(); } catch (er) {} U.toast("Sketch opened in CAD Studio — tidy it, then press 🏗 Make building at the top"); })(); return; }
  });

  /* ---------- CAD Studio: 🏗 Make building from the line drawing that is open ---------- */
  if (CAD && CAD.HOOKS) {
    CAD.HOOKS.top.push(function () { return "<button type='button' class='btn sec sm' data-cad='toplan' title='Make the whole building (walls, doors, windows, stairs, frame, MEP, 3D, estimate) from the line plan drawn here — walls as lines, each room\\'s name written inside it'>🏗 Make building</button>"; });
    CAD.ACTIONS.toplan = function (ed) {
      if (!ed || !ed.doc) return; var opt = { road: "auto", floors: 0, unit: "auto" };
      var sel = function (k, list) { return "<select class='in small' data-tpl='" + k + "'>" + list.map(function (x) { return "<option value='" + x[0] + "'>" + x[1] + "</option>"; }).join("") + "</select>"; };
      var body = "<h3>🏗 Make the building from this drawing</h3><p class='muted small'>Walls drawn as lines (one centre line, or both faces up to 35 cm apart), the name of each room written inside it, and the word ROAD on the road side. Door and window gaps up to 1.6 m are fine. Upper floors can be drawn beside the ground floor with titles GROUND FLOOR / FIRST FLOOR, or repeated from one floor.</p>" +
        "<div class='row' style='gap:10px;flex-wrap:wrap'><label class='cad-f' style='grid-template-columns:auto 1fr'><span>Road is at the</span>" + sel("road", [["auto", "Auto (word ROAD)"], ["S", "bottom"], ["N", "top"], ["W", "left"], ["E", "right"]]) + "</label>" +
        "<label class='cad-f' style='grid-template-columns:auto 1fr'><span>Floors</span>" + sel("floors", [[0, "As drawn"], [2, "G+1 (repeat)"], [3, "G+2 (repeat)"], [4, "G+3 (repeat)"]]) + "</label>" +
        "<label class='cad-f' style='grid-template-columns:auto 1fr'><span>Drawn in</span>" + sel("unit", [["auto", "Auto"], ["mm", "mm"], ["cm", "cm"], ["m", "m"], ["ft", "feet"]]) + "</label></div>" +
        "<div class='row' style='gap:8px;justify-content:flex-end;margin-top:10px'><button type='button' class='btn ghost sm' data-dlg='close'>Cancel</button><button type='button' class='btn sec sm' data-tplgo='check'>Check the plan in the Planner</button><button type='button' class='btn pri sm' data-tplgo='build'>Make the building now</button></div>";
      var dlg = CAD.ui.dialog(body, function (b) {
        if (!b.dataset.tplgo) return; dlg.querySelectorAll("[data-tpl]").forEach(function (x) { opt[x.dataset.tpl] = x.value; });
        var d = CAD.clone(ed.doc.d), go = b.dataset.tplgo; CAD.ui.closeDialog();
        var tb = document.getElementById("tab-planner"); if (tb) tb.click();
        setTimeout(async function () { var P = PL.planUI.state(); P.mode = "building"; var res = await PL.planUI.readDoc(d, { road: opt.road, floors: +opt.floors, unit: opt.unit });
          if (!res) { U.toast("Couldn't read the drawing — see the message in the Planner"); window.scrollTo(0, 0); return; }
          if (go === "build") await PL.planUI.build(0); else U.toast("Plan read — check it below and press Build"); }, 120);
      });
    };
  }
})();
