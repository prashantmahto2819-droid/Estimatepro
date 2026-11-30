/* Estimate Pro — Building Planner: a plan read from the user's own CAD line drawing.
   The drawing is a simple line plan: wall lines (single centre lines or double lines of the wall thickness), each room's name as a text inside
   it, optionally the plot line around the ground floor and the word ROAD on the road side. Upper floors are drawn beside the ground floor
   with a title (GROUND FLOOR / FIRST FLOOR …) or on their own CAD levels.
   The lines are read on a grid: wall lines a few cm apart are taken as one wall (its centre), door / window gaps up to 1.6 m in a wall are
   closed, and every closed space becomes a room. Room names are matched to the planner's room kinds (English and Hindi), so the plan then
   goes through the same "Build in CAD" as a planner layout: walls, doors, windows, stairs, frame, furniture, MEP, 3D and the estimate. */
(function () {
  "use strict";
  var EP = window.EP = window.EP || {}, PL = EP.plan = EP.plan || {};
  function r2(x) { return Math.round(x * 100) / 100; }
  var TOL = 0.35;   /* lines nearer than this are one wall */

  /* ---------- room names → planner room kinds ---------- */
  var NAMES = [
    [/stair|staircase|सीढ़ी|सीढी|जीना|zeena/i, "stair"], [/\blift\b|elevator|लिफ्ट|लिफ़्ट/i, "lift"],
    [/passage|corridor|lobby|gallery|पैसेज|गलियारा|लॉबी/i, "passage"],
    [/court|aangan|angan|आंगन|आँगन|open to sky|\bots\b/i, "court"],
    [/porch|car|parking|garage|पार्किंग|पोर्च|गैरेज/i, "car_park"], [/bike|scooter|two.?wheeler/i, "bike_park"],
    [/verandah|veranda|varandah|sit.?out|बरामदा|ओसारा/i, "sitout"], [/balcon|बालकनी/i, "balcony"],
    [/master|मास्टर/i, "master"], [/guest|अतिथि|गेस्ट/i, "guest"], [/kid|child|children|बच्च/i, "kids"], [/parent|elder|माता|बुजुर्ग/i, "elders"],
    [/bed|b\.r\.|\bbr\b|bedroom|शयन|बेड/i, "bed"],
    [/toilet|bath|\bwc\b|w\.c|latrine|washroom|शौचालय|बाथ|टॉयलेट|स्नान/i, "toilet"],
    [/kitchen|रसोई|किचन/i, "kitchen"], [/dining|डाइनिंग|भोजन/i, "dining"],
    [/drawing|living|baithak|baithka|hall|बैठक|ड्रॉइंग|हॉल|लिविंग/i, "living"], [/lounge|family|फैमिली/i, "lounge"],
    [/pooja|puja|mandir|prayer|पूजा|मंदिर/i, "pooja"], [/store|स्टोर|भंडार/i, "store"], [/utility|wash|dhulai|यूटिलिटी|धुलाई/i, "utility"],
    [/study|office|स्टडी|ऑफिस/i, "study"], [/servant|staff|नौकर/i, "servant"],
    [/shop|दुकान/i, "shop"], [/class/i, "classroom"], [/cabin|केबिन/i, "cabin"], [/reception|रिसेप्शन/i, "reception"]
  ];
  PL.cadRoomKind = function (name) { var s = String(name || ""); for (var i = 0; i < NAMES.length; i++) if (NAMES[i][0].test(s)) { var k = NAMES[i][1]; if (k === "shop" && !PL.SPACES.shop) k = PL.SPACES.shop_s ? "shop_s" : "bed"; return PL.SPACES[k] || k === "passage" ? k : "bed"; } return null; };
  var FLOOR_RX = [[/ground|\bg\.?\s*f\b|\bgf\b|भूतल|भू तल|ग्राउंड/i, 0], [/first|\b1st\b|\bf\.?\s*f\b|\bff\b|प्रथम|पहली|फर्स्ट/i, 1], [/second|\b2nd\b|\bs\.?\s*f\b|\bsf\b|द्वितीय|दूसरी/i, 2], [/third|\b3rd\b|तृतीय|तीसरी/i, 3], [/fourth|\b4th\b|चतुर्थ/i, 4]];
  function floorOf(s) { for (var i = 0; i < FLOOR_RX.length; i++) if (FLOOR_RX[i][0].test(s)) return FLOOR_RX[i][1]; return null; }
  var isDimText = function (s) { return /^[\s\d.,'"’”×xX*\-–:=()ftmcm]+$/.test(s) || /\d+\s*['’]?\s*[-–]?\s*\d*\s*["”]?\s*[xX×*]\s*\d/.test(s) && s.replace(/[\d\s'"’”xX×*.,\-–()]|ft|mm|cm|m\b/g, "").length < 2; };
  function cleanName(s) { return String(s || "").replace(/\\P|\n/g, " ").replace(/\{\\[^;]*;|\}|\\[A-Za-z][^;]*;/g, "").replace(/\s+/g, " ").trim(); }
  function stripDims(s) { return s.replace(/\(?\s*\d+(\.\d+)?\s*['’]?\s*[-–]?\s*(\d+(\.\d+)?\s*["”])?\s*[xX×*]\s*\d+(\.\d+)?\s*['’]?\s*[-–]?\s*(\d+(\.\d+)?\s*["”])?\s*(m|ft|mm|cm)?\s*\)?/g, " ").replace(/\s+/g, " ").trim(); }

  /* ---------- the drawing's straight lines (metres) ---------- */
  var SKIP = /^(DIM|TEXT|HATCH|FURNITURE|A-FURN|GRID|CENTRE|CENTER|DEFPOINTS|UNDERLAY|A-DOOR|A-WIN|DOOR-WIN|A-RAIL|A-CAMPATH|L-LAND|A-FINISH|A-CEIL|S-BEAM|S-FOOT|S-SLAB|A-ROOF|P-|E-|M-|MEP)/i;
  function collect(d, k) {
    var G = EP.geom, L = d.layers || {}, segs = [], texts = [];
    var on = function (e) { var l = L[e.layer || "0"]; return !l || (l.on !== false && !l.frz); };
    d.ents.forEach(function (e) {
      if (!on(e)) return;
      if (e.t === "text" || e.t === "mtext") { if (e.p && e.s) texts.push({ p: [e.p[0] * k, e.p[1] * k], s: cleanName(e.s), lvl: e.lvl || null, h: (e.h || 0) * k }); return; }
      if (e.t === "room" && e.pts && e.name) { var cx = 0, cy = 0; e.pts.forEach(function (q) { cx += q[0]; cy += q[1]; }); texts.push({ p: [cx / e.pts.length * k, cy / e.pts.length * k], s: cleanName(e.name), lvl: e.lvl || null, room: 1 }); return; }
      if (SKIP.test(e.layer || "")) return;
      var ss;
      if (e.t === "wall" && e.a && e.b) ss = [{ k: "L", a: e.a, b: e.b }];
      else if (/^(line|pline|insert|rect)$/.test(e.t)) { try { ss = G && G.segsOf ? G.segsOf(e, d.blocks) : []; } catch (er) { ss = []; } }
      else return;
      var plot = /PLOT|SITE|C-PROP|BOUNDARY|C-SETBACK/i.test(e.layer || "") && !/TXT/i.test(e.layer || "");
      if (/C-SETBACK/i.test(e.layer || "")) return;
      (ss || []).forEach(function (s) { if (s.k !== "L" || s.inf) return; segs.push({ a: [s.a[0] * k, s.a[1] * k], b: [s.b[0] * k, s.b[1] * k], lvl: e.lvl || null, plot: plot, wall: e.t === "wall" }); });
    });
    return { segs: segs, texts: texts };
  }
  /* only lines along x or y: h = { c: y, a: x0, b: x1 }, v = { c: x, a: y0, b: y1 } */
  function axis(segs) {
    var out = [], skew = 0;
    segs.forEach(function (s) { var dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], L = Math.hypot(dx, dy); if (L < 0.25) return;
      if (Math.abs(dy) <= 0.03 * Math.abs(dx)) out.push({ h: 1, c: (s.a[1] + s.b[1]) / 2, a: Math.min(s.a[0], s.b[0]), b: Math.max(s.a[0], s.b[0]), lvl: s.lvl, plot: s.plot });
      else if (Math.abs(dx) <= 0.03 * Math.abs(dy)) out.push({ h: 0, c: (s.a[0] + s.b[0]) / 2, a: Math.min(s.a[1], s.b[1]), b: Math.max(s.a[1], s.b[1]), lvl: s.lvl, plot: s.plot });
      else if (L > 1) skew++; });
    return { L: out, skew: skew };
  }
  function bboxOf(L) { var b = [1e9, 1e9, -1e9, -1e9]; L.forEach(function (s) { var x0 = s.h ? s.a : s.c, x1 = s.h ? s.b : s.c, y0 = s.h ? s.c : s.a, y1 = s.h ? s.c : s.b; if (x0 < b[0]) b[0] = x0; if (x1 > b[2]) b[2] = x1; if (y0 < b[1]) b[1] = y0; if (y1 > b[3]) b[3] = y1; }); return b; }
  function touch(p, q) {
    if (p.h === q.h) return Math.abs(p.c - q.c) <= TOL && p.a <= q.b + TOL && q.a <= p.b + TOL;
    var H = p.h ? p : q, V = p.h ? q : p; return V.c >= H.a - TOL && V.c <= H.b + TOL && H.c >= V.a - TOL && H.c <= V.b + TOL;
  }
  function components(L) {
    var par = L.map(function (_, i) { return i; }), f = function (i) { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    for (var i = 0; i < L.length; i++) for (var j = i + 1; j < L.length; j++) if (touch(L[i], L[j])) { var a = f(i), b = f(j); if (a !== b) par[a] = b; }
    var g = {}; L.forEach(function (s, i) { var r = f(i); (g[r] = g[r] || []).push(s); });
    return Object.keys(g).map(function (k) { var c = g[k]; return { L: c, bb: bboxOf(c) }; });
  }
  function inside(bb, o, m) { return o[0] >= bb[0] + m && o[1] >= bb[1] + m && o[2] <= bb[2] - m && o[3] <= bb[3] - m; }
  /* all lines of a component lie on its own outline (a plot line drawn around the building) */
  function ringLike(c) { var b = c.bb; return c.L.length <= 12 && c.L.every(function (s) { return s.h ? (Math.abs(s.c - b[1]) < TOL || Math.abs(s.c - b[3]) < TOL) : (Math.abs(s.c - b[0]) < TOL || Math.abs(s.c - b[2]) < TOL); }); }

  /* ---------- one floor: lines → grid → closed spaces → rooms ---------- */
  function cluster(vals) { /* [ [value, weight] ] → sorted list of centre values; a value maps to the nearest */
    vals.sort(function (a, b) { return a[0] - b[0]; }); var out = [], cur = null;
    vals.forEach(function (v) { if (cur && v[0] - cur.lo <= TOL) { cur.s += v[0] * v[1]; cur.w += v[1]; cur.hi = v[0]; } else { cur = { lo: v[0], hi: v[0], s: v[0] * v[1], w: v[1] }; out.push(cur); } });
    return out.map(function (c) { return { v: c.s / c.w, lo: c.lo, hi: c.hi }; });
  }
  function near(cs, v) { for (var i = 0; i < cs.length; i++) if (v >= cs[i].lo - 1e-9 && v <= cs[i].hi + 1e-9) return cs[i].v; return v; }
  function snapTo(list, v) { var best = v, bd = TOL + 1e-9; list.forEach(function (c) { var d = Math.abs(c - v); if (d < bd) { bd = d; best = c; } }); return best; }
  function union(iv, gapMax) { iv.sort(function (a, b) { return a[0] - b[0]; }); var o = []; iv.forEach(function (x) { var l = o[o.length - 1]; if (l && x[0] <= l[1] + gapMax) l[1] = Math.max(l[1], x[1]); else o.push(x.slice()); }); return o; }
  function covered(iv, a, b) { var s = 0; iv.forEach(function (x) { s += Math.max(0, Math.min(b, x[1]) - Math.max(a, x[0])); }); return s >= 0.6 * (b - a); }

  function floorRooms(L, gapMax, warn, label) {
    var Hs = L.filter(function (s) { return s.h; }), Vs = L.filter(function (s) { return !s.h; });
    if (Hs.length < 2 || Vs.length < 2) return null;
    var cy = cluster(Hs.map(function (s) { return [s.c, s.b - s.a]; })), cx = cluster(Vs.map(function (s) { return [s.c, s.b - s.a]; }));
    var ys = cy.map(function (c) { return c.v; }), xs = cx.map(function (c) { return c.v; });
    var lineH = {}, lineV = {};
    Hs.forEach(function (s) { var y = near(cy, s.c), a = snapTo(xs, s.a), b = snapTo(xs, s.b); (lineH[y] = lineH[y] || []).push([Math.min(a, b), Math.max(a, b)]); });
    Vs.forEach(function (s) { var x = near(cx, s.c), a = snapTo(ys, s.a), b = snapTo(ys, s.b); (lineV[x] = lineV[x] || []).push([Math.min(a, b), Math.max(a, b)]); });
    /* a gap is closed (a door / window left open in the wall) unless walls cross the line at both its ends — then it is a passage between two walls */
    var rawH = {}, rawV = {}; Object.keys(lineH).forEach(function (k) { rawH[k] = union(lineH[k], 0.01); }); Object.keys(lineV).forEach(function (k) { rawV[k] = union(lineV[k], 0.01); });
    var crossAt = function (raw, at, c) { var iv = raw[at]; return !!iv && iv.some(function (x) { return c >= x[0] - 0.05 && c <= x[1] + 0.05; }); };
    var fill = function (raw, other, list) { var o = []; Object.keys(raw).forEach(function (k) { var iv = raw[k], c = +k, out = [iv[0].slice()]; for (var i = 1; i < iv.length; i++) { var l = out[out.length - 1], g0 = l[1], g1 = iv[i][0];
      if (g1 - g0 <= gapMax && !(crossAt(other, String(snapTo(list, g0)), c) && crossAt(other, String(snapTo(list, g1)), c))) l[1] = Math.max(l[1], iv[i][1]); else out.push(iv[i].slice()); } o.push([k, out]); }); return o; };
    var fH = fill(rawH, rawV, xs), fV = fill(rawV, rawH, ys); fH.forEach(function (x) { lineH[x[0]] = x[1]; }); fV.forEach(function (x) { lineV[x[0]] = x[1]; });
    var nx = xs.length - 1, ny = ys.length - 1; if (nx < 1 || ny < 1) return null;
    /* wall on the vertical line xs[i] between ys[j] and ys[j+1]; on the horizontal line ys[j] between xs[i] and xs[i+1] */
    var wv = function (i, j) { var iv = lineV[xs[i]]; return !!iv && covered(iv, ys[j], ys[j + 1]); }, wh = function (i, j) { var iv = lineH[ys[j]]; return !!iv && covered(iv, xs[i], xs[i + 1]); };
    var id = function (i, j) { return j * nx + i; }, out = new Uint8Array(nx * ny), q = [];
    for (var i = 0; i < nx; i++) { if (!wh(i, 0)) { out[id(i, 0)] = 1; q.push([i, 0]); } if (!wh(i, ny)) { out[id(i, ny - 1)] = 1; q.push([i, ny - 1]); } }
    for (var j = 0; j < ny; j++) { if (!wv(0, j)) { out[id(0, j)] = 1; q.push([0, j]); } if (!wv(nx, j)) { out[id(nx - 1, j)] = 1; q.push([nx - 1, j]); } }
    function nb(i, j) { var o = []; if (i > 0 && !wv(i, j)) o.push([i - 1, j]); if (i < nx - 1 && !wv(i + 1, j)) o.push([i + 1, j]); if (j > 0 && !wh(i, j)) o.push([i, j - 1]); if (j < ny - 1 && !wh(i, j + 1)) o.push([i, j + 1]); return o; }
    while (q.length) { var c = q.pop(); nb(c[0], c[1]).forEach(function (n) { if (!out[id(n[0], n[1])]) { out[id(n[0], n[1])] = 1; q.push(n); } }); }
    var reg = new Int32Array(nx * ny).fill(-1), regions = [];
    for (var j2 = 0; j2 < ny; j2++) for (var i2 = 0; i2 < nx; i2++) { if (out[id(i2, j2)] || reg[id(i2, j2)] >= 0) continue;
      var R = { cells: [] }, st = [[i2, j2]]; reg[id(i2, j2)] = regions.length;
      while (st.length) { var cc = st.pop(); R.cells.push(cc); nb(cc[0], cc[1]).forEach(function (n) { if (reg[id(n[0], n[1])] < 0 && !out[id(n[0], n[1])]) { reg[id(n[0], n[1])] = regions.length; st.push(n); } }); }
      regions.push(R); }
    if (!regions.length) { warn.push(label + ": no closed room found — the outer wall lines must meet (gaps up to " + gapMax + " m for doors are closed)."); return null; }
    /* each region → one rectangle, a rectangle with one corner cut, or several rectangles */
    var rects = [];
    regions.forEach(function (R, ri) {
      var i0 = 1e9, i1 = -1, j0 = 1e9, j1 = -1, has = {}; R.cells.forEach(function (c) { i0 = Math.min(i0, c[0]); i1 = Math.max(i1, c[0]); j0 = Math.min(j0, c[1]); j1 = Math.max(j1, c[1]); has[c[0] + "," + c[1]] = 1; });
      var box = { x: xs[i0], y: ys[j0], w: xs[i1 + 1] - xs[i0], d: ys[j1 + 1] - ys[j0] }, full = (i1 - i0 + 1) * (j1 - j0 + 1);
      if (box.w < 0.6 || box.d < 0.6) return;   /* a sliver between two wall lines */
      if (R.cells.length === full) { rects.push({ reg: ri, x: box.x, y: box.y, w: box.w, d: box.d, cut: null }); return; }
      /* the missing cells: one rectangle at a corner → a cut */
      var mi0 = 1e9, mi1 = -1, mj0 = 1e9, mj1 = -1, miss = 0; for (var a = i0; a <= i1; a++) for (var b = j0; b <= j1; b++) if (!has[a + "," + b]) { miss++; mi0 = Math.min(mi0, a); mi1 = Math.max(mi1, a); mj0 = Math.min(mj0, b); mj1 = Math.max(mj1, b); }
      var isRect = miss === (mi1 - mi0 + 1) * (mj1 - mj0 + 1), atC = (mi0 === i0 || mi1 === i1) && (mj0 === j0 || mj1 === j1);
      if (isRect && atC) { rects.push({ reg: ri, x: box.x, y: box.y, w: box.w, d: box.d, cut: { x: xs[mi0], y: ys[mj0], w: xs[mi1 + 1] - xs[mi0], d: ys[mj1 + 1] - ys[mj0] } }); return; }
      /* otherwise: biggest rectangles first */
      var left = {}; Object.keys(has).forEach(function (k) { left[k] = 1; }); var k2 = 0;
      while (Object.keys(left).length && k2++ < 30) { var best = null;
        for (var a1 = i0; a1 <= i1; a1++) for (var b1 = j0; b1 <= j1; b1++) { if (!left[a1 + "," + b1]) continue;
          for (var a2 = a1; a2 <= i1 && left[a2 + "," + b1]; a2++) { for (var b2 = b1; b2 <= j1; b2++) { var ok = true; for (var aa = a1; aa <= a2; aa++) if (!left[aa + "," + b2]) { ok = false; break; } if (!ok) break; var ar = (xs[a2 + 1] - xs[a1]) * (ys[b2 + 1] - ys[b1]); if (!best || ar > best.ar) best = { ar: ar, a1: a1, a2: a2, b1: b1, b2: b2 }; } } }
        if (!best) break; for (var u = best.a1; u <= best.a2; u++) for (var v = best.b1; v <= best.b2; v++) delete left[u + "," + v];
        var rr = { reg: ri, x: xs[best.a1], y: ys[best.b1], w: xs[best.a2 + 1] - xs[best.a1], d: ys[best.b2 + 1] - ys[best.b1], cut: null, piece: 1 }; if (rr.w >= 0.6 && rr.d >= 0.6) rects.push(rr); }
    });
    /* the outline of the floor (for an L / U / odd-shaped building) */
    var inn = function (i, j) { return i >= 0 && j >= 0 && i < nx && j < ny && !out[id(i, j)] && reg[id(i, j)] >= 0; }, edges = [];
    for (var jj = 0; jj < ny; jj++) for (var ii = 0; ii < nx; ii++) { if (!inn(ii, jj)) continue;
      if (!inn(ii, jj - 1)) edges.push([[xs[ii], ys[jj]], [xs[ii + 1], ys[jj]]]); if (!inn(ii + 1, jj)) edges.push([[xs[ii + 1], ys[jj]], [xs[ii + 1], ys[jj + 1]]]);
      if (!inn(ii, jj + 1)) edges.push([[xs[ii + 1], ys[jj + 1]], [xs[ii], ys[jj + 1]]]); if (!inn(ii - 1, jj)) edges.push([[xs[ii], ys[jj + 1]], [xs[ii], ys[jj]]]); }
    return { rects: rects, regions: regions.length, outline: trace(edges), bb: [xs[0], ys[0], xs[nx], ys[ny]] };
  }
  function trace(edges) { /* boundary edges (counter-clockwise) → the longest closed loop, collinear points removed */
    var key = function (p) { return p[0].toFixed(4) + "," + p[1].toFixed(4); }, from = {}; edges.forEach(function (e, i) { (from[key(e[0])] = from[key(e[0])] || []).push(i); });
    var used = {}, best = null;
    edges.forEach(function (e0, i0) { if (used[i0]) return; var loop = [], i = i0, n = 0; while (i != null && !used[i] && n++ < 5000) { used[i] = 1; loop.push(edges[i][0]); var nx = (from[key(edges[i][1])] || []).filter(function (j) { return !used[j]; }); i = nx.length ? nx[0] : null; }
      if (!best || loop.length > best.length) best = loop; });
    if (!best) return null; var o = [];
    best.forEach(function (p, i) { var a = best[(i + best.length - 1) % best.length], b = best[(i + 1) % best.length]; if (Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-9) o.push(p); });
    return o.length >= 4 ? o : null;
  }

  /* ---------- the whole drawing ---------- */
  PL.readCadPlan = function (d, o) {
    o = o || {}; var warn = [], gapMax = o.gap != null ? +o.gap : 1.6;
    var k0 = 0.001, raw = collect(d, k0), bb0 = [1e9, 1e9, -1e9, -1e9];
    raw.segs.forEach(function (s) { [s.a, s.b].forEach(function (q) { bb0[0] = Math.min(bb0[0], q[0]); bb0[1] = Math.min(bb0[1], q[1]); bb0[2] = Math.max(bb0[2], q[0]); bb0[3] = Math.max(bb0[3], q[1]); }); });
    if (raw.segs.length < 4) return { err: "No straight wall lines found in this drawing. Draw the walls with LINE, PLINE, RECTANGLE or WALL (plain lines are enough)." };
    var ext = Math.max(bb0[2] - bb0[0], bb0[3] - bb0[1]);
    /* the unit the drawing was made in: CAD keeps millimetres, but a drawing typed as plain numbers may be in metres or feet */
    var unit = o.unit || "auto", f = { mm: 1, cm: 10, m: 1000, ft: 304.8, in: 25.4 }, guess = "mm";
    var ftHint = raw.texts.some(function (t) { return /\d\s*['’]|\d\s*ft\b|फीट|फुट/i.test(t.s); });
    if (unit === "auto") { if (ext < 0.2) guess = ext * 1000 > 45 || ftHint ? "ft" : "m"; else if (ext < 2.5) guess = "cm"; unit = guess; if (guess !== "mm") warn.push("The drawing is only " + r2(ext * 1000) + " units across — read as " + { ft: "feet", m: "metres", cm: "centimetres" }[guess] + ". Change “Drawing units” if that is wrong."); }
    var k = k0 * f[unit]; raw = collect(d, k); var A = axis(raw.segs), texts = raw.texts;
    if (A.L.length < 4) return { err: "No straight wall lines along x / y found in this drawing. Draw the walls with LINE, PLINE, RECTANGLE or WALL (plain lines are enough), straight across and up the screen." };
    if (A.skew) warn.push(A.skew + " slanting line(s) left out (furniture, symbols or slanted walls) — the planner reads walls along x and y only.");
    /* the road: the word ROAD outside the building turns the plan so that the road is in front (y < 0) */
    var road = "S", rt = texts.filter(function (t) { return /^\s*(road|सड़क|सडक|रोड|marg|मार्ग)\b|\b(road|सड़क|रोड)\s*$/i.test(t.s) && t.s.length < 40; })[0];
    if (rt) { /* the side of the nearest group of lines (the plot or the ground floor) the word is on */
      var cs = components(A.L).filter(function (c) { return c.L.length >= 4 && (c.bb[2] - c.bb[0]) >= 3 && (c.bb[3] - c.bb[1]) >= 3; }), gap = function (c) { return Math.hypot(Math.max(c.bb[0] - rt.p[0], 0, rt.p[0] - c.bb[2]), Math.max(c.bb[1] - rt.p[1], 0, rt.p[1] - c.bb[3])); };
      if (cs.some(function (c) { return gap(c) > 0; })) cs = cs.filter(function (c) { return gap(c) > 0; }); /* not a sheet border around everything */
      cs.sort(function (a, b) { return gap(a) - gap(b); }); var g0 = cs.length ? gap(cs[0]) : 0, area = function (c) { return (c.bb[2] - c.bb[0]) * (c.bb[3] - c.bb[1]); }; cs = cs.filter(function (c) { return gap(c) <= g0 + 4; }).sort(function (a, b) { return area(b) - area(a); }); var bb = cs.length ? cs[0].bb : bboxOf(A.L), cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2;
      var px = rt.p[0], py = rt.p[1], out = [["W", bb[0] - px], ["E", px - bb[2]], ["S", bb[1] - py], ["N", py - bb[3]]].sort(function (a, b) { return b[1] - a[1]; });
      road = out[0][1] > 0 ? out[0][0] : [["W", px - bb[0]], ["E", bb[2] - px], ["S", py - bb[1]], ["N", bb[3] - py]].sort(function (a, b) { return a[1] - b[1]; })[0][0]; void cx; void cy; }
    if (o.road && o.road !== "auto") road = o.road;
    var tf = road === "N" ? function (p) { return [-p[0], -p[1]]; } : road === "W" ? function (p) { return [-p[1], p[0]]; } : road === "E" ? function (p) { return [p[1], -p[0]]; } : function (p) { return p; };
    if (road !== "S") { A = axis(raw.segs.map(function (s) { return Object.assign({}, s, { a: tf(s.a), b: tf(s.b) }); })); texts = texts.map(function (t) { return Object.assign({}, t, { p: tf(t.p) }); }); }
    /* floors: CAD levels, else separate groups of lines */
    var levels = {}, bs = d.bim || null, roofLv = {};
    ((bs && bs.levels) || []).forEach(function (x) { if (/terrace|roof|mumty|छत/i.test(x.name || "") || x.id === "LT") roofLv[x.id] = 1; });
    A.L = A.L.filter(function (s) { return !(s.lvl && roofLv[s.lvl]); });
    A.L.forEach(function (s) { if (s.lvl) levels[s.lvl] = 1; });
    var groups = [], plotBB = null;
    if (Object.keys(levels).length >= 2) {
      var lv = (bs && bs.levels || []).slice().sort(function (a, b) { return a.elev - b.elev; }).map(function (x) { return x.id; }).filter(function (id) { return levels[id]; });
      Object.keys(levels).forEach(function (id) { if (lv.indexOf(id) < 0) lv.push(id); });
      lv.forEach(function (id, i) { var L = A.L.filter(function (s) { return s.lvl === id && !s.plot; }); if (L.length >= 4) groups.push({ L: L, fl: i, lvl: id }); });
      var pl = A.L.filter(function (s) { return s.plot; }); if (pl.length >= 3) plotBB = bboxOf(pl);
    } else {
      var comps = components(A.L).filter(function (c) { return (c.bb[2] - c.bb[0]) >= 2 || (c.bb[3] - c.bb[1]) >= 2; });
      /* a plot line: a ring (or lines on a PLOT / SITE layer) with other lines inside it */
      var plots = comps.filter(function (c) { return (ringLike(c) || c.L.every(function (s) { return s.plot; })) && comps.some(function (x) { return x !== c && inside(c.bb, x.bb, 0.2); }); });
      if (plots.length) { plots.sort(function (a, b) { return (b.bb[2] - b.bb[0]) * (b.bb[3] - b.bb[1]) - (a.bb[2] - a.bb[0]) * (a.bb[3] - a.bb[1]); }); plotBB = plots[0].bb; }
      var rest = comps.filter(function (c) { return plots.indexOf(c) < 0 && !c.L.every(function (s) { return s.plot; }); });
      /* lines inside another group (an inner wall that stops short of the outer wall) belong to it */
      rest.sort(function (a, b) { return (b.bb[2] - b.bb[0]) * (b.bb[3] - b.bb[1]) - (a.bb[2] - a.bb[0]) * (a.bb[3] - a.bb[1]); });
      var kept = []; rest.forEach(function (c) { var host = kept.filter(function (h) { return inside(h.bb, c.bb, -TOL); })[0]; if (host) { host.L = host.L.concat(c.L); } else kept.push({ L: c.L.slice(), bb: c.bb }); });
      kept = kept.filter(function (c) { return c.L.length >= 4; });
      /* which floor each group is: a title near it (GROUND FLOOR / FIRST FLOOR …), else the one in the plot is the ground floor, then left → right, top → bottom */
      kept.forEach(function (c) { c.bb = bboxOf(c.L); var best = null; texts.forEach(function (t) { var fl = floorOf(t.s); if (fl == null) return; var ddx = Math.max(c.bb[0] - t.p[0], 0, t.p[0] - c.bb[2]), ddy = Math.max(c.bb[1] - t.p[1], 0, t.p[1] - c.bb[3]), dd = Math.hypot(ddx, ddy); if (dd < 4 && (!best || dd < best.dd)) best = { dd: dd, fl: fl }; }); c.fl = best ? best.fl : null; c.inPlot = plotBB && inside(plotBB, c.bb, -TOL); });
      if (plotBB && !kept.some(function (c) { return c.fl === 0; })) kept.forEach(function (c) { if (c.inPlot && c.fl == null) c.fl = 0; });
      var free = kept.filter(function (c) { return c.fl == null; }).sort(function (a, b) { return Math.abs(a.bb[1] - b.bb[1]) > 3 ? b.bb[3] - a.bb[3] : a.bb[0] - b.bb[0]; }), taken = {}; kept.forEach(function (c) { if (c.fl != null) taken[c.fl] = 1; });
      free.forEach(function (c) { var n = 0; while (taken[n]) n++; c.fl = n; taken[n] = 1; });
      kept.sort(function (a, b) { return a.fl - b.fl; }); groups = kept.map(function (c, i) { return { L: c.L, fl: i, bb: c.bb, inPlot: c.inPlot }; });
    }
    if (!groups.length) return { err: "No closed building outline found. Draw the outer walls as a closed shape and the inner walls touching them." };
    /* rooms of each floor, every floor placed with its own lower-left corner at (0, 0) — floors on CAD levels keep their places over the ground floor */
    var floors = [], W = 0, D = 0, outline = null, base = null, sameXY = Object.keys(levels).length >= 2;
    var names = ["Ground floor", "First floor", "Second floor", "Third floor", "Fourth floor", "Fifth floor"];
    groups.forEach(function (g, gi) {
      var lab = names[gi] || "Floor " + gi, F = floorRooms(g.L, gapMax, warn, lab); if (!F) return;
      if (!base) base = [F.bb[0], F.bb[1]];
      var ox = sameXY ? base[0] : F.bb[0], oy = sameXY ? base[1] : F.bb[1];
      var tx = texts.filter(function (t) { return sameXY ? (!t.lvl || t.lvl === g.lvl) : true; });
      var regName = {}; F.rects.forEach(function (r) { if (regName[r.reg] != null) return; var nm = []; tx.forEach(function (t) { if (t.p[0] < r.x - 0.05 || t.p[0] > r.x + r.w + 0.05 || t.p[1] < r.y - 0.05 || t.p[1] > r.y + r.d + 0.05) return; if (r.cut && t.p[0] > r.cut.x && t.p[0] < r.cut.x + r.cut.w && t.p[1] > r.cut.y && t.p[1] < r.cut.y + r.cut.d) return; if (floorOf(t.s) != null && /floor|plan|तल|मंजिल/i.test(t.s)) return; var s = stripDims(t.s); if (!s || isDimText(s) || /^(north|n|उत्तर)$/i.test(s)) return; nm.push(s); }); regName[r.reg] = nm.join(" ").trim(); });
      /* pieces of one region share its name; a name found in any piece names them all */
      F.rects.forEach(function (r) { if (!regName[r.reg]) { var nm2 = ""; tx.forEach(function (t) { if (!nm2 && t.p[0] >= r.x && t.p[0] <= r.x + r.w && t.p[1] >= r.y && t.p[1] <= r.y + r.d) { var s = stripDims(t.s); if (s && !isDimText(s)) nm2 = s; } }); if (nm2) regName[r.reg] = nm2; } });
      var rooms = F.rects.map(function (r) { return { reg: r.reg, piece: r.piece, name: regName[r.reg] || "", x: r2(r.x - ox), y: r2(r.y - oy), w: r2(r.w), d: r2(r.d), cut: r.cut ? { x: r2(r.cut.x - ox), y: r2(r.cut.y - oy), w: r2(r.cut.w), d: r2(r.cut.d) } : null }; });
      var fw = r2(F.bb[2] - ox), fd = r2(F.bb[3] - oy); W = Math.max(W, fw); D = Math.max(D, fd);
      if (!floors.length && F.outline) { var ol = F.outline.map(function (q) { return [r2(q[0] - ox), r2(q[1] - oy)]; }), oa = 0; ol.forEach(function (q, i) { var p2 = ol[(i + 1) % ol.length]; oa += q[0] * p2[1] - p2[0] * q[1]; }); if (Math.abs(Math.abs(oa) / 2 - fw * fd) > 0.05) outline = ol; }
      floors.push({ rooms: rooms, label: lab, W: fw, D: fd, ox: ox, oy: oy });
      if (rooms.some(function (r) { return r.piece; })) warn.push(lab + ": an odd-shaped room was split into rectangles (a wall will be put between them) — draw it as a rectangle, or a rectangle with one corner cut, to keep it one room.");
    });
    if (!floors.length) return { err: "No closed rooms found. Make sure the wall lines meet at the corners." };
    /* the plot and the setbacks */
    var plot = null, rules = null;
    if (plotBB) { var g0 = floors[0]; plot = { w: r2(plotBB[2] - plotBB[0]), d: r2(plotBB[3] - plotBB[1]) }; rules = { l: r2(Math.max(0, g0.ox - plotBB[0])), f: r2(Math.max(0, g0.oy - plotBB[1])), rt: r2(Math.max(0, plotBB[2] - g0.ox - W)), r: r2(Math.max(0, plotBB[3] - g0.oy - D)) }; }
    floors.forEach(function (F, i) { if (i && (Math.abs(F.W - floors[0].W) > 0.3 || Math.abs(F.D - floors[0].D) > 0.3) && !sameXY) warn.push(F.label + " is " + F.W + " × " + F.D + " m, the ground floor " + floors[0].W + " × " + floors[0].D + " m — it is placed on the lower-left corner; put the floors on CAD levels to place them exactly."); });
    return { floors: floors, W: r2(W), D: r2(D), outline: outline, plot: plot, rules: rules, road: road, unit: unit, warn: warn };
  };

  /* ---------- the read drawing → a planner plan (the same shape as PL.generate's options) ---------- */
  var uidN = 0; function uid() { return "c" + (++uidN) + Math.random().toString(36).slice(2, 6); }
  PL.planFromCad = function (T, rd, o) {
    o = o || {}; var SP = PL.SPACES, warn = (rd.warn || []).slice(), unnamed = 0, counts = {};
    var fl = rd.floors.map(function (F) { return F.rooms; });
    /* one floor drawn and more asked for: the upper floors repeat the ground floor (parking and porch become a family lounge / balcony) */
    var want = +o.floors || 0;
    if (want > fl.length && fl.length === 1) { for (var i = 1; i < want; i++) fl.push(fl[0].map(function (r) { var c = Object.assign({}, r); var kd = PL.cadRoomKind(r.name); if (/^(car_park|bike_park|sitout)$/.test(kd || "")) c.name = kd === "sitout" ? "Balcony" : "Family lounge"; return c; })); warn.push("Only one floor was drawn — the " + (want - 1) + " upper floor(s) repeat it (porch / parking → lounge or balcony). Draw each floor to make them different."); }
    var floors = fl.map(function (rooms, fi) {
      var list = rooms.map(function (r) {
        var key = PL.cadRoomKind(r.name), nm = r.name;
        if (!nm) { nm = "Room " + (++unnamed); key = "bed"; }
        if (key === "toilet" && /att/i.test(nm)) key = SP.toilet_att ? "toilet_att" : "toilet";
        if (!key) key = "study";
        var A = r.w * r.d - (r.cut ? r.cut.w * r.cut.d : 0);
        if (key === "passage") return { uid: uid(), inst: null, key: "passage", name: nm.replace(/^./, function (c) { return c.toUpperCase(); }), x: r.x, y: r.y, w: r.w, d: r.d, cut: r.cut, z: 2, pass: 1, reg: r.reg, fi: fi };
        var sp = SP[key] || SP.bed, inst = { uid: uid(), key: key, sp: sp, base: nm, name: nm, a: r2(A), child: null, fl: "any", z: sp.z, minW: sp.minW || 1.2, main: !!sp.main && fi === 0, stair: sp.stair ? PL.stairDims(T, T.mode === "corr") : null };
        counts[key] = (counts[key] || 0) + 1;
        return { uid: inst.uid, inst: inst, key: key, name: nm, x: r.x, y: r.y, w: r.w, d: r.d, cut: r.cut, z: sp.z, reg: r.reg, fi: fi };
      });
      /* pieces of one split room: one name, and the main entrance once */
      var seen = {}; list.forEach(function (r) { if (seen[r.reg]) { r.name = r.name + " (part)"; if (r.inst) { r.inst = Object.assign({}, r.inst, { main: false, name: r.name }); } } seen[r.reg] = 1; });
      /* the main room for the entrance on the ground floor: living, else the biggest hall-like room */
      if (fi === 0 && !list.some(function (r) { return r.inst && r.inst.main; })) { var m = list.filter(function (r) { return /^(living|lounge|reception|sitout|dining)$/.test(r.key); })[0] || list.slice().sort(function (a, b) { return b.w * b.d - a.w * a.d; })[0]; if (m && m.inst) m.inst.main = true; }
      /* a toilet next to one bed room and no hall is that bed room's attached toilet */
      list.forEach(function (r) { if (!/^toilet/.test(r.key)) return; var nb = list.filter(function (q) { return q !== r && PL.shared(r, q) > 0.6; }), beds = nb.filter(function (q) { return /^(bed|master|guest|kids|elders|bed_att)$/.test(q.key); }), halls = nb.filter(function (q) { return q.pass || /^(living|dining|lounge|passage|sitout|utility|reception|court)$/.test(q.key); });
        if (beds.length === 1 && (!halls.length || /att/i.test(r.name))) { r.parent = beds[0].uid; if (r.inst) r.inst.name = r.name; } });
      list.forEach(function (r) { delete r.reg; delete r.fi; });
      return list;
    });
    if (floors.length > 1 && !floors[0].some(function (r) { return r.inst && r.inst.sp.stair; })) warn.push("There is more than one floor but no room named STAIR on the ground floor — name the stair room “Stair” (सीढ़ी) so the stair is drawn and goes up.");
    floors.forEach(function (rs, i) { if (i && floors[0].some(function (r) { return r.inst && r.inst.sp.stair; })) { var s0 = floors[0].filter(function (r) { return r.inst && r.inst.sp.stair; })[0]; if (!rs.some(function (r) { return r.inst && r.inst.sp.stair && Math.abs(r.x - s0.x) < 0.3 && Math.abs(r.y - s0.y) < 0.3; })) warn.push((["", "First", "Second", "Third", "Fourth"][i] || "Floor " + i) + " floor: the stair is not over the ground-floor stair — keep the stair room in the same place on every floor."); } });
    if (unnamed) warn.push(unnamed + " room(s) had no name inside — taken as bed rooms (Room 1, 2 …). Type the room name inside each room (TEXT).");
    var p = { floors: floors, W: rd.W, D: rd.D, outline: rd.outline || null, v: { k: "CAD", pass: 0, core: "C" }, sig: "cad", id: "cad", label: "Your plan", cad: true, nF: floors.length, T: T, shape: rd.outline ? "odd" : null };
    return { plan: p, warn: warn, counts: counts };
  };

  /* ---------- a sample line drawing: what the planner can read ---------- */
  /* plot 30 × 50 ft (9.14 × 15.24 m); building 7.6 × 11.6 m, 2 m back from the road; a 1.2 m passage reaches every room */
  var SMP = { inner: [[0, 3.2, 7.6, 3.2], [3.0, 0, 3.0, 11.6], [4.2, 3.2, 4.2, 11.6], [0, 6.6, 3.0, 6.6], [4.2, 6.6, 7.6, 6.6], [4.2, 8.4, 7.6, 8.4]],
    gf: [[1.5, 1.7, "PORCH", "3.0 x 3.2"], [5.3, 1.7, "LIVING", "4.6 x 3.2"], [1.5, 5.0, "STAIR", "3.0 x 3.4"], [3.6, 9.0, "PASSAGE", ""], [5.9, 5.0, "KITCHEN", "3.4 x 3.4"], [5.9, 7.6, "TOILET", "3.4 x 1.8"], [1.5, 9.2, "BED ROOM", "3.0 x 5.0"], [5.9, 10.1, "BED ROOM", "3.4 x 3.2"]],
    ff: [[1.5, 1.7, "BALCONY", ""], [5.3, 1.7, "FAMILY LOUNGE", ""], [1.5, 5.0, "STAIR", ""], [3.6, 9.0, "PASSAGE", ""], [5.9, 5.0, "BED ROOM", ""], [5.9, 7.6, "TOILET", ""], [1.5, 9.2, "BED ROOM", ""], [5.9, 10.1, "MASTER BED", ""]] };
  PL.cadSampleDoc = function () {
    var CAD = EP.cad, d = CAD.newDoc("Sample line plan for the Building Planner", "m"), add = function (e) { e.id = CAD.uid(); d.ents.push(e); }, M = 1000;
    var L = function (x1, y1, x2, y2) { add({ t: "line", a: [x1 * M, y1 * M], b: [x2 * M, y2 * M], layer: "WALL" }); }, T = function (x, y, s, h, lay) { add({ t: "text", p: [x * M, y * M], s: s, h: (h || 0.3) * M, rot: 0, al: "c", layer: lay || "TEXT" }); };
    var rect = function (x, y, w, h, lay) { add({ t: "pline", pts: [[x * M, y * M, 0], [(x + w) * M, y * M, 0], [(x + w) * M, (y + h) * M, 0], [x * M, (y + h) * M, 0]], closed: true, layer: lay || "WALL" }); };
    rect(0, 0, 9.14, 15.24, "0"); T(4.57, -1.2, "ROAD", 0.6); T(4.57, 15.9, "PLOT 30' x 50'", 0.35);
    function plan(ox, oy, rooms, title) { rect(ox, oy, 7.6, 11.6); SMP.inner.forEach(function (l) { L(ox + l[0], oy + l[1], ox + l[2], oy + l[3]); });
      rooms.forEach(function (r) { T(ox + r[0], oy + r[1], r[2], r[2] === "PASSAGE" ? 0.2 : 0.26); if (r[3]) T(ox + r[0], oy + r[1] - 0.45, r[3], 0.2, "DIM"); }); T(ox + 3.8, oy - 0.9, title, 0.4); }
    plan(0.75, 2.0, SMP.gf, "GROUND FLOOR"); plan(11.5, 2.0, SMP.ff, "FIRST FLOOR");
    return d;
  };
  /* the same sample as a picture for the help box */
  PL.cadSampleSVG = function () {
    var s = 15, X = function (x) { return (x + 1) * s; }, Y = function (y) { return (17.5 - y) * s; }, o = [];
    var ln = function (x1, y1, x2, y2, w, c) { o.push('<line x1="' + X(x1) + '" y1="' + Y(y1) + '" x2="' + X(x2) + '" y2="' + Y(y2) + '" stroke="' + (c || "#111") + '" stroke-width="' + (w || 2) + '"/>'); };
    var tx = function (x, y, t, z, c, b) { o.push('<text x="' + X(x) + '" y="' + Y(y) + '" font-size="' + (z || 9) + '" text-anchor="middle" fill="' + (c || "#111") + '"' + (b ? ' font-weight="700"' : "") + ">" + t + "</text>"); };
    var rc = function (x, y, w, h, wd, c, dash) { o.push('<rect x="' + X(x) + '" y="' + Y(y + h) + '" width="' + w * s + '" height="' + h * s + '" fill="none" stroke="' + (c || "#111") + '" stroke-width="' + (wd || 2) + '"' + (dash ? ' stroke-dasharray="5 3"' : "") + "/>"); };
    rc(0, 0, 9.14, 15.24, 1.2, "#2e7d32", 1); tx(4.57, -0.9, "ROAD / सड़क", 10, "#c62828", 1); tx(4.57, 15.7, "PLOT 30' × 50' (plot line)", 8, "#2e7d32");
    function pl(ox, oy, rooms, title) { rc(ox, oy, 7.6, 11.6, 2.4); SMP.inner.forEach(function (l) { ln(ox + l[0], oy + l[1], ox + l[2], oy + l[3], 1.6); });
      rooms.forEach(function (r) { if (r[2] === "PASSAGE") { o.push('<text x="' + X(ox + r[0]) + '" y="' + Y(oy + r[1]) + '" font-size="7" text-anchor="middle" fill="#0d47a1" transform="rotate(-90 ' + X(ox + r[0]) + " " + Y(oy + r[1]) + ')">PASSAGE</text>'); return; } tx(ox + r[0], oy + r[1], r[2].replace("FAMILY ", ""), 7.5, "#0d47a1", 1); if (r[3]) tx(ox + r[0], oy + r[1] - 0.75, r[3], 6.5, "#666"); }); tx(ox + 3.8, oy - 0.8, title, 9, "#111", 1); }
    pl(0.75, 2, SMP.gf, "GROUND FLOOR"); pl(11.5, 2, SMP.ff, "FIRST FLOOR");
    o.push('<circle cx="' + X(0.75 + 3.0) + '" cy="' + Y(2 + 1.6) + '" r="9" fill="none" stroke="#ef6c00" stroke-width="1.4"/>');
    return '<svg viewBox="0 0 ' + X(21) + " " + Y(-1.8) + '" width="100%" style="max-width:520px;background:#fff;border:1px solid var(--line);border-radius:8px" role="img" aria-label="Sample line drawing: two floors side by side with room names, the plot line and the word ROAD">' + o.join("") + "</svg>";
  };
})();
