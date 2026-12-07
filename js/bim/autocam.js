/* Estimate Pro BIM — automatic walkthrough route.
   B.autoCamPath(doc) → { pts: [[x, y, 0] …] mm, rooms, levels, stairs, msg } or { err }.
   The route starts outside the main door, goes through every room of the ground floor (through doors, openings, and
   between rooms that are open to each other), turns back out of each dead end, climbs the stair (if any) and does the
   same on each floor above. Rooms are reached by their middle, so the 3D Tour stops there and looks round. */
(function () {
  "use strict";
  var EP = window.EP, CAD = EP.cad, B = EP.bim, G = EP.geom;
  var SKIP = /shaft|duct|\bots\b|open to sky|cut ?out|void|sump|tank|septic|soak/i, STAIRN = /stair|सीढ़ी|सीढी|lift/i;
  function cen(P) { var a = 0, cx = 0, cy = 0; for (var i = 0, j = P.length - 1; i < P.length; j = i++) { var f = P[j][0] * P[i][1] - P[i][0] * P[j][1]; a += f; cx += (P[j][0] + P[i][0]) * f; cy += (P[j][1] + P[i][1]) * f; } if (Math.abs(a) < 1e-6) { cx = 0; cy = 0; P.forEach(function (q) { cx += q[0]; cy += q[1]; }); return [cx / P.length, cy / P.length]; } return [cx / (3 * a), cy / (3 * a)]; }
  function area(P) { var a = 0; for (var i = 0, j = P.length - 1; i < P.length; j = i++) a += P[j][0] * P[i][1] - P[i][0] * P[j][1]; return Math.abs(a) / 2; }
  /* a point well inside the room: its centre if that is inside, else the inside point (on a 250 mm grid) farthest from the walls */
  function inner(P) {
    var c = cen(P); if (G.inPoly(c, P) && edgeDist(c, P) > 450) return c;
    var x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18; P.forEach(function (q) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); });
    var best = c, bd = -1; for (var x = x0 + 125; x < x1; x += 250) for (var y = y0 + 125; y < y1; y += 250) { var p = [x, y]; if (!G.inPoly(p, P)) continue; var d = edgeDist(p, P) - Math.hypot(x - c[0], y - c[1]) * 0.15; if (d > bd) { bd = d; best = p; } }
    return best;
  }
  function segDist(p, a, b) { var ab = [b[0] - a[0], b[1] - a[1]], l2 = ab[0] * ab[0] + ab[1] * ab[1] || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / l2)); return Math.hypot(p[0] - a[0] - ab[0] * t, p[1] - a[1] - ab[1] * t); }
  function edgeDist(p, P) { var m = 1e18; for (var i = 0, j = P.length - 1; i < P.length; j = i++) m = Math.min(m, segDist(p, P[j], P[i])); return m; }

  B.autoCamPath = function (doc) {
    var d = doc.d, bs = B.ensure(d), lv = bs.levels.slice().sort(function (a, b) { return a.elev - b.elev; });
    var rooms = d.ents.filter(function (e) { return e.t === "room" && e.pts && e.pts.length >= 3 && !SKIP.test(e.name || "") && area(e.pts) > 1.2e6; });
    if (rooms.length < 1) return { err: "No rooms in the drawing yet — mark the rooms (Room tool, or Build in CAD from the planner) and try again." };
    var walls = d.ents.filter(function (e) { return e.t === "wall"; });
    var lvOf = function (e) { return e.lvl || (lv[0] && lv[0].id); };
    var byLv = {}; rooms.forEach(function (r) { (byLv[lvOf(r)] = byLv[lvOf(r)] || []).push(r); });
    var used = lv.filter(function (L) { return byLv[L.id]; }); if (!used.length) return { err: "No rooms on any level." };
    var roomAt = function (p, L) { var R = byLv[L] || [], hit = null; R.forEach(function (r) { if (G.inPoly(p, r.pts) && (!hit || area(r.pts) < area(hit.pts))) hit = r; }); return hit; };
    /* footprint box, for walking round the outside */
    var X0 = 1e18, Y0 = 1e18, X1 = -1e18, Y1 = -1e18; walls.concat(rooms).forEach(function (e) { (e.pts || [e.a, e.b]).forEach(function (q) { if (!q) return; X0 = Math.min(X0, q[0]); Y0 = Math.min(Y0, q[1]); X1 = Math.max(X1, q[0]); Y1 = Math.max(Y1, q[1]); }); });
    var RING = 2200; X0 -= RING; Y0 -= RING; X1 += RING; Y1 += RING;
    var ringPos = function (p) { var W = X1 - X0, H = Y1 - Y0, x = Math.max(X0, Math.min(X1, p[0])), y = Math.max(Y0, Math.min(Y1, p[1])), dl = x - X0, dr = X1 - x, db = y - Y0, dt = Y1 - y, m = Math.min(dl, dr, db, dt);
      if (m === db) return x - X0; if (m === dr) return W + (y - Y0); if (m === dt) return W + H + (X1 - x); return 2 * W + H + (Y1 - y); };
    var ringPt = function (s) { var W = X1 - X0, H = Y1 - Y0, P2 = 2 * (W + H); s = ((s % P2) + P2) % P2; if (s <= W) return [X0 + s, Y0]; s -= W; if (s <= H) return [X1, Y0 + s]; s -= H; if (s <= W) return [X1 - s, Y1]; s -= W; return [X0, Y1 - s]; };
    var aroundOutside = function (a, b) { var W = X1 - X0, H = Y1 - Y0, P2 = 2 * (W + H), sa = ringPos(a), sb = ringPos(b), fw = ((sb - sa) % P2 + P2) % P2, dir = fw <= P2 / 2 ? 1 : -1, len = dir > 0 ? fw : P2 - fw, out = [ringPt(sa)];
      var corners = [W, W + H, 2 * W + H, 0].map(function (c) { return c; });
      for (var k = 1; k <= 4; k++) { var best = null; corners.forEach(function (c) { var dd = dir > 0 ? ((c - sa) % P2 + P2) % P2 : ((sa - c) % P2 + P2) % P2; if (dd > 1 && dd < len - 1 && (!best || dd < best.d)) best = { d: dd, c: c }; }); if (!best) break; out.push(ringPt(best.c)); sa = best.c; len -= best.d; }
      out.push(ringPt(sb)); return out; };

    /* connections: doors and openings, and room edges with no wall on them */
    var conns = [];
    d.ents.forEach(function (o) {
      if (o.t !== "door" && o.t !== "opening") return; var pl = B.place(doc, o); if (!pl) return; var L = lvOf(pl.w), c = pl.p, n = pl.n, off = Math.max(450, (pl.w.th || 230) / 2 + 380);
      var pa = G.add(c, G.mul(n, off)), pb = G.sub(c, G.mul(n, off)), ra = roomAt(pa, L), rb = roomAt(pb, L); if (!ra && !rb) return; if (ra === rb) return;
      conns.push({ L: L, a: ra, b: rb, pa: pa, pb: pb, c: c, door: o.t === "door" ? o : null, ext: !ra || !rb, w: o.w || 900 });
    });
    var nearWall = function (p, L) { for (var i = 0; i < walls.length; i++) { var w = walls[i]; if (lvOf(w) !== L) continue; if (segDist(p, w.a, w.b) < (w.th || 230) / 2 + 60) return true; } return false; };
    Object.keys(byLv).forEach(function (L) { var R = byLv[L];
      for (var i = 0; i < R.length; i++) for (var j = i + 1; j < R.length; j++) { var A = R[i], Bq = R[j], run = [], best = null;
        if (conns.some(function (c) { return (c.a === A && c.b === Bq) || (c.a === Bq && c.b === A); })) continue;
        for (var e = 0, f = A.pts.length - 1; e < A.pts.length; f = e++) { var a = A.pts[f], b = A.pts[e], len = G.dist(a, b); if (len < 600) continue; var u = G.mul(G.sub(b, a), 1 / len), nn = G.perp(u);
          run = []; for (var s = 150; s < len - 150; s += 200) { var p = G.add(a, G.mul(u, s)), p1 = G.add(p, G.mul(nn, 350)), p2 = G.sub(p, G.mul(nn, 350)), ok = ((G.inPoly(p1, Bq.pts) && G.inPoly(p2, A.pts)) || (G.inPoly(p2, Bq.pts) && G.inPoly(p1, A.pts))) && !nearWall(p, L);
            if (ok) run.push(p); else { if (run.length >= 5 && (!best || run.length > best.length)) best = run.slice(); run = []; } }
          if (run.length >= 5 && (!best || run.length > best.length)) best = run.slice(); }
        if (best) { var mid = best[best.length >> 1], k = G.perp(G.norm(G.sub(best[best.length - 1], best[0]))), q1 = G.add(mid, G.mul(k, 500)), q2 = G.sub(mid, G.mul(k, 500)); conns.push({ L: L, a: A, b: Bq, pa: G.inPoly(q1, A.pts) ? q1 : q2, pb: G.inPoly(q1, A.pts) ? q2 : q1, c: mid, open: true, w: best.length * 200 }); }
      } });

    /* stairs that lead from one level to the next */
    var stairs = []; d.ents.forEach(function (st) { if (st.t !== "stair") return; var Sg; try { Sg = B.stairGeom(st); } catch (er) { return; } var L0 = B.level(d, st.lvl), bz = L0 ? L0.elev : 0;
      var steps = Sg.steps.slice().sort(function (a, b) { return a.z0 - b.z0; }); if (steps.length < 3) return;
      var mid = function (sp) { return sp.c || G.add(G.add(sp.a, G.mul(sp.u, sp.T / 2)), G.mul(sp.n, (sp.lw || sp.w) / 2)); }, cs = steps.map(mid), top = bz + steps[steps.length - 1].z1, nx = lv.filter(function (L) { return Math.abs(L.elev - top) < 260; })[0];
      if (!nx || !byLv[nx.id]) return; var s0 = steps[0], foot = G.sub(cs[0], G.mul(s0.u, Math.max(500, s0.T * 2))), sl = steps[steps.length - 1], head = G.add(cs[cs.length - 1], G.mul(sl.u, Math.max(450, sl.T * 2)));
      var polys = steps.map(function (sp) { var wS = sp.lw || sp.w; return sp.poly || [sp.a, G.add(sp.a, G.mul(sp.u, sp.T)), G.add(G.add(sp.a, G.mul(sp.u, sp.T)), G.mul(sp.n, wS)), G.add(sp.a, G.mul(sp.n, wS))]; });
      stairs.push({ e: st, from: L0.id, to: nx.id, foot: foot, pts: cs, head: head, polys: polys, u: s0.u, n: G.perp(s0.u) }); });
    /* walking to the foot of a stair must not cross its flights: go round them on the near side */
    var crosses = function (a, b, polys) { for (var t = 0.05; t < 0.96; t += 0.05) { var p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; for (var i = 0; i < polys.length; i++) if (G.inPoly(p, polys[i])) return true; } return false; };
    var toFoot = function (st, stRm) { var P0 = out[out.length - 1]; if (!P0 || !crosses(P0, st.foot, st.polys)) { push(st.foot); return; }
      var lo = 1e18, hi = -1e18; st.polys.forEach(function (P) { P.forEach(function (q) { var l = G.dot(G.sub(q, st.foot), st.n); lo = Math.min(lo, l); hi = Math.max(hi, l); }); });
      var side = G.dot(G.sub(P0, st.foot), st.n) >= (lo + hi) / 2 ? 1 : -1, lat = side > 0 ? hi + 800 : lo - 800, ax = G.dot(G.sub(P0, st.foot), st.u);
      var det = [G.add(G.add(st.foot, G.mul(st.u, ax)), G.mul(st.n, lat)), G.add(G.add(st.foot, G.mul(st.u, -900)), G.mul(st.n, lat)), G.add(st.foot, G.mul(st.u, -900))];
      /* the way round must stay inside the stair's own room — in a stair well as wide as the flights there is no room to go round, so walk straight to the foot */
      if (stRm && det.some(function (q) { return !G.inPoly(q, stRm.pts) || edgeDist(q, stRm.pts) < 250; })) { push(st.foot); return; }
      det.forEach(push); push(st.foot); };

    var out = [], push = function (p) { var q = out[out.length - 1]; if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 80) out.push([Math.round(p[0]), Math.round(p[1]), 0]); };
    var seen = [], visitedRooms = 0, usedStairs = [];
    function tour(L, start, startRoom, target) {
      var R = byLv[L] || [], adj = new Map(); R.forEach(function (r) { adj.set(r, []); });
      conns.forEach(function (c) { if (c.L !== L || !c.a || !c.b) return; adj.get(c.a).push({ to: c.b, c: c, from: "a" }); adj.get(c.b).push({ to: c.a, c: c, from: "b" }); });
      /* rooms open only to the outside (shops, a store with its own door) — reached from outside, on the ground floor */
      var outsideDoors = L === used[0].id ? conns.filter(function (c) { return c.L === L && c.ext; }) : [];
      var tree = new Map(), order = [];
      (function bfs(root) { var q = [root]; tree.set(root, null); while (q.length) { var r = q.shift(); order.push(r); adj.get(r).sort(function (x, y) { return G.dist(x.c.c, inner(r.pts)) - G.dist(y.c.c, inner(r.pts)); }).forEach(function (ed) { if (tree.has(ed.to)) return; tree.set(ed.to, { p: r, ed: ed }); q.push(ed.to); }); } })(startRoom);
      var kids = function (r) { var o = []; tree.forEach(function (v, k) { if (v && v.p === r) o.push({ r: k, ed: v.ed }); }); return o; };
      var holds = function (r, t) { while (t) { if (t === r) return true; var v = tree.get(t); t = v && v.p; } return false; };
      var through = function (ed) { var c = ed.c, near = ed.from === "a" ? c.pa : c.pb, far = ed.from === "a" ? c.pb : c.pa; return [near, c.c, far]; };
      function visit(r, tgt) {
        /* a stair well that the route is about to climb: no detour to its middle (that is on the flights) — straight to the foot of the stair */
        if (!(r === tgt && (STAIRN.test(r.name || "") || area(r.pts) < 1.4e7))) push(inner(r.pts)); if (seen.indexOf(r) < 0) { seen.push(r); visitedRooms++; }
        var ks = kids(r), last = null; ks.forEach(function (k) { if (tgt && holds(k.r, tgt)) { last = k; return; }
          var w = through(k.ed); w.forEach(push); visit(k.r, null); w.slice().reverse().forEach(push); push(inner(r.pts)); });
        if (last) { through(last.ed).forEach(push); visit(last.r, tgt); }
      }
      push(start); visit(startRoom, target && tree.has(target) ? target : null);
      return { tree: tree, outsideDoors: outsideDoors };
    }

    /* ground floor: in at the main door — on the road (front) side, into a hall / living / lobby if there is one */
    var g = used[0].id, ext = conns.filter(function (c) { return c.L === g && c.ext; }), main = null;
    ext.forEach(function (c) { var r = c.a || c.b, sc = (/living|hall|drawing|lobby|foyer|verandah|sit.?out|porch|entr|reception|baithak/i.test(r.name || "") ? -4000 : 0) + (c.door && /shutter|rolling/i.test((c.door.kind || "") + (c.door.preset || "")) ? 2500 : 0) + Math.min(c.pa[1], c.pb[1]) * 0.6; if (!main || sc < main.sc) main = { c: c, sc: sc }; });
    var gRooms = byLv[g], startRoom = main ? (main.c.a || main.c.b) : gRooms.slice().sort(function (a, b) { return cen(a.pts)[1] - cen(b.pts)[1]; })[0];
    var outP = main ? (main.c.a ? main.c.pb : main.c.pa) : null, inP = main ? (main.c.a ? main.c.pa : main.c.pb) : null;
    var lead = null;
    if (outP) { /* start a few steps in front of the main door — but inside the compound: not beyond a boundary wall or gate */
      var dirL = G.norm(G.sub(outP, inP)), far = 3500;
      for (var sL = 300; sL <= 3500; sL += 150) { var qL = G.add(outP, G.mul(dirL, sL)), hit = false; for (var wi = 0; wi < walls.length; wi++) { var wL = walls[wi]; if (wL.a && wL.b && segDist(qL, wL.a, wL.b) < (wL.th || 230) / 2 + 450) { hit = true; break; } } if (hit) { far = sL - 150; break; } }
      lead = G.add(outP, G.mul(dirL, Math.max(300, far))); }
    var nextStair = function (L) { return stairs.filter(function (s) { return s.from === L; })[0]; };
    var st = nextStair(g), stRoomG = st ? roomAt(st.foot, g) || roomAt(st.pts[0], g) : null;
    if (!lead) { var ys = startRoom.pts.map(function (q) { return q[1]; }), xs = startRoom.pts.map(function (q) { return q[0]; }), lowY = Math.min.apply(null, ys), mx = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2; lead = [mx, lowY - 3500]; outP = [mx, lowY - 600]; }
    push(lead); if (main) { push(outP); push(main.c.c); }
    var tg = tour(g, inP || inner(startRoom.pts), startRoom, stRoomG);
    /* rooms on the ground floor that open only to the outside: walk round the outside to each */
    var leftOut = tg.outsideDoors.filter(function (c) { var r = c.a || c.b; return seen.indexOf(r) < 0; });
    if (leftOut.length && !(st && stRoomG && tg.tree.has(stRoomG))) {
      if (main) { var backR = startRoom; push(inner(backR.pts)); push(inP); push(main.c.c); push(outP); }
      var cur = outP || out[out.length - 1];
      /* which outside door leads to the stair? that part is walked last, ending at the stair, so the route can carry on upstairs */
      var reachFrom = function (r0) { var S = [r0], st2 = [r0]; while (st2.length) { var x = st2.pop(); conns.forEach(function (c) { if (c.L !== g || !c.a || !c.b) return; var y = c.a === x ? c.b : c.b === x ? c.a : null; if (y && S.indexOf(y) < 0) { S.push(y); st2.push(y); } }); } return S; };
      var holdsStair = function (c) { return !!(st && stRoomG && reachFrom(c.a || c.b).indexOf(stRoomG) >= 0); };
      leftOut.sort(function (a, b) { return (holdsStair(a) ? 1 : 0) - (holdsStair(b) ? 1 : 0) || ringPos(a.a ? a.pb : a.pa) - ringPos(b.a ? b.pb : b.pa); }).forEach(function (c) { var r = c.a || c.b; if (seen.indexOf(r) >= 0) return; var o = c.a ? c.pb : c.pa, i = c.a ? c.pa : c.pb, toSt = holdsStair(c);
        aroundOutside(cur, o).forEach(push); push(o); push(c.c); push(i); var sub = tour(g, i, r, toSt ? stRoomG : null); if (toSt) return; push(i); push(c.c); push(o); cur = o; });
    }
    /* up the stairs, floor by floor */
    /* a stair that starts outside (temple, outside stair): back out through the main door and round to its foot */
    if (st && !stRoomG && outP) { if (main) { push(inP); push(main.c.c); } push(outP); aroundOutside(outP, st.foot).forEach(push); }
    var L = g, guard = 0;
    while ((st = nextStair(L)) && guard++ < 8) {
      var stR = roomAt(st.foot, L) || roomAt(st.pts[0], L); if (stR && out.length) { var last = out[out.length - 1]; if (!G.inPoly(last, stR.pts)) break; }
      if (!stR && L === g && main && roomAt(out[out.length - 1], g)) { push(inP); push(main.c.c); push(outP); }   /* an outside stair: out by the main door first */
      toFoot(st, stR); st.pts.forEach(push); push(st.head); usedStairs.push(st.e.id);
      var upR = roomAt(st.head, st.to) || roomAt(st.pts[st.pts.length - 1], st.to); if (!upR) break;
      var st2 = nextStair(st.to), stUp = st2 ? roomAt(st2.foot, st.to) || roomAt(st2.pts[0], st.to) : null;
      tour(st.to, st.head, upR, stUp); L = st.to; if (!st2 || !stUp) break;
    }
    if (out.length < 2) return { err: "Couldn't find a way through the rooms." };
    var len = 0; for (var i = 1; i < out.length; i++) len += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]);
    return { pts: out, rooms: visitedRooms, total: rooms.length, levels: 1 + usedStairs.length, stairs: usedStairs, len: len, lvl: g };
  };

  /* save it as the drawing's camera path, with comfortable walkthrough settings */
  B.applyAutoCamPath = function (ed) {
    var r = B.autoCamPath(ed.doc); if (r.err) return r;
    var L = ed.doc.d.layers; ed.doc.begin("Automatic walkthrough");
    if (!L["A-CAMPATH"]) { var Lc = CAD.clone(L); Lc["A-CAMPATH"] = { color: 6, lw: 0.25, lt: "DASHED", on: true, lock: false, frz: false, plot: false }; ed.doc.set("layers", Lc); }
    ed.doc.d.ents.filter(function (e) { return e.layer === "A-CAMPATH"; }).forEach(function (e) { ed.doc.del(e.id); });
    ed.doc.add({ t: "pline", pts: r.pts, closed: false, layer: "A-CAMPATH", lvl: r.lvl });
    var b = CAD.clone(B.ensure(ed.doc.d)); b.camFov = b.camFov || 110; if (b.camRooms == null) b.camRooms = true; b.camTurn = b.camTurn || 9; b.camSpeed = b.camSpeed || 0.9; if (b.camDoors == null) b.camDoors = true; b.camLvl = r.lvl; b.camStairs = r.stairs; b.camAuto = true;
    ed.doc.set("bim", b); ed.doc.commit(); return r;
  };
})();
