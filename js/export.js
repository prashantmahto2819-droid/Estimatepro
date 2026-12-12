/* Estimate Pro — Excel export: Measurement, Analysis, Abstract (per part), General Abstract, BOQ */
(function () {
  "use strict";
  /* Excel formula of the GST line: (total cell − amount of items that already include GST) × GST% */
  function gf(cell, x, g) { return x > 0 ? "ROUND((" + cell + "-" + (+x).toFixed(2) + ")*" + g + "/100,2)" : cell + "*" + g + "/100"; }
  var EP = window.EP, X = null, T;
  function H(len, width) { var per = Math.max(10, Math.floor(width * 1.15)); return Math.max(14, Math.ceil((len || 1) / per) * 12.5 + 2); }
  function q(name) { return "'" + name.replace(/'/g, "''") + "'"; }

  function header(ws, r, n, doc, title, part) {
    var h = doc.header || {};
    [[h.org, X.S.title, 18], [h.office, X.S.subtitle, 15], [h.project, X.S.subtitle, 15]].forEach(function (x) {
      if (!x[0]) return; ws.set(r, 0, x[0], x[1]); ws.merge(r, 0, r, n - 1); ws.height(r, x[2]); r++;
    });
    if (h.work) { var t = "Name of work: " + h.work; ws.set(r, 0, t, X.S.bold); ws.merge(r, 0, r, n - 1); ws.height(r, H(t.length, n * 11)); r++; }
    ws.set(r, 0, title, X.S.title); ws.merge(r, 0, r, n - 1); ws.height(r, 17); r++;
    if (part) { ws.set(r, 0, part, X.S.subtitle); ws.merge(r, 0, r, n - 1); r++; }
    return r;
  }
  function footer(ws, r, n, doc) {
    r += 2; var s = (doc.signs || []).filter(function (x) { return x.title || x.place; }); if (!s.length) return r;
    var pos = s.length === 1 ? [n - 2] : s.length === 2 ? [1, n - 2] : [1, Math.floor((n - 1) / 2), n - 2];
    s.slice(0, 3).forEach(function (x, i) { var c = pos[i]; ws.set(r, c, x.title, X.S.signb); if (x.place) ws.set(r + 1, c, x.place, X.S.sign); });
    return r + 2;
  }
  function heads(ws, r, labels) { labels.forEach(function (l, c) { ws.set(r, c, l, X.S.head); }); ws.height(r, 28); return r + 1; }
  function box(ws, r, n, skip) { for (var c = 0; c < n; c++) if (!skip || skip.indexOf(c) < 0) { var row = ws.rows[r]; if (!row || !row[c]) ws.set(r, c, "", X.S.text); } }
  function partTitle(doc, p) { return doc.parts.length > 1 ? p.name : ""; }
  function itemsOf(doc, p) { return EP.partItems(doc, p.id); }
  function anKey(it) { return it.b === "x" ? "x|" + it.id : it.b + "|" + it.c + "|" + (EP.ev(it.anr) == null ? "" : EP.ev(it.anr)) + (EP.hasEstEdits(it) ? "|" + JSON.stringify(it.ab) : ""); }

  /* ---------- Measurement ---------- */
  function measurement(wb, doc, ctx) {
    var n = 10, ws = wb.sheet("Measurement", { cols: [6, 44, 7, 7, 8, 8, 8, 9, 12, 20] }), r = 0;
    doc.parts.forEach(function (p, pi) {
      if (pi) ws.pageBreak(r);
      r = header(ws, r, n, doc, "MEASUREMENT", partTitle(doc, p));
      r = heads(ws, r, ["Sl. No.", "Item / Details", "Unit", "No.", "L (m)", "B (m)", "D / H (m)", "Factor", "Qty", "Remarks"]);
      itemsOf(doc, p).forEach(function (it, ii) {
        var inf = EP.itemInfo(it);
        ws.set(r, 0, ii + 1, X.S.center); ws.set(r, 1, inf.desc, X.S.btext); ws.set(r, 2, inf.unit, X.S.center); ws.set(r, 9, inf.src, X.S.text);
        box(ws, r, n); ws.height(r, H(inf.desc.length, 44)); r++;
        var bP = [], bM = [], plus = [], minus = [], rows = it.meas || [], segP = [], segM = [], netP = [], netM = [], qk = EP.itemQk(it), mu = qk !== 1 ? it.qu : inf.unit;
        rows.forEach(function (m) {
          if (m.k === "h" && !EP.hasDims(m)) { if (m.sec) { bP.length = 0; bM.length = 0; } ws.set(r, 1, m.d || "", X.S.itext); box(ws, r, n); r++; return; }
          if (m.k === "st" || m.k === "nt") {
            var ri = rows.indexOf(m), sv = EP.subTotal(doc, it, ri), PP = m.k === "nt" ? netP : segP, MM = m.k === "nt" ? netM : segM;
            var fs = PP.length ? PP.map(function (c) { return "+" + c; }).concat(MM.map(function (c) { return "-" + c; })).join("").replace(/^\+/, "") : (m.k === "nt" ? MM.map(function (c) { return "-" + c; }).join("") : MM.join("+"));
            ws.set(r, 1, m.d || (m.k === "nt" ? "Net total" : "Sub-total"), X.S.btext); ws.set(r, 2, mu, X.S.center); ws.set(r, 8, sv, X.S.bqty, fs || null); box(ws, r, n); r++;
            segP = []; segM = []; if (m.k === "nt") { netP = []; netM = []; } return;
          }
          var val = EP.rowQty(doc, m, 0, it) || 0, cell, kf = EP.rowIsKg(m) ? EP.rowKgFactor(it) : 1, kfS = kf !== 1 ? "*" + kf : "";
          if (m.k === "bbs") {
            var bb = EP.bbs(doc, m), shp = { st: "straight", hk: "with hooks", ln: "L-bent", cr: "cranked", sr: "stirrups/ties", cl: "rings" }[m.sh || "st"];
            var spT = EP.ev(m.sp) && EP.ev(m.nb) == null ? " @ " + EP.ev(m.sp) + " mm c/c" : "";
            ws.set(r, 1, (m.d ? m.d + " — " : "") + bb.dia + " mm Ø " + shp + spT + " (" + bb.n + " × " + bb.nb + " bars; cutting length " + bb.cl.toFixed(3) + " m = " + bb.how + "; cover " + bb.cover + " mm; " + (m.lvl === "below" ? "up to plinth" : "above plinth") + ")", X.S.text);
            ws.set(r, 2, mu, X.S.center); ws.set(r, 3, bb.bars, X.S.dim); ws.set(r, 4, bb.cl, X.S.dim); ws.set(r, 7, EP.r3(bb.w * (m.uf || 1) * 1000) / 1000, X.S.dim);
            ws.height(r, H(ws.rows[r][1].v.length, 44));
            cell = ws.set(r, 8, val, X.S.qty, "D" + (r + 1) + "*E" + (r + 1) + "*H" + (r + 1));
          } else if (m.k === "pc") {
            var pcv = EP.ev(m.f) || 0;
            ws.set(r, 1, (m.d ? m.d + " — " : "") + "add " + pcv + " % on the above", X.S.text); ws.set(r, 2, mu, X.S.center); ws.set(r, 7, pcv, X.S.dim);
            cell = ws.set(r, 8, val, X.S.qty, bP.length ? "(" + bP.join("+") + (bM.length ? "-" + bM.join("-") : "") + ")*H" + (r + 1) + "/100" : null);
          } else if (EP.isRef(m)) {
            var t = doc.items.filter(function (i) { return i.id === m.ref; })[0], tq = t && ctx.qtyRow[t.id];
            var mult = EP.ev(m.n);
            ws.set(r, 1, (m.k === "refm" ? "Deduct: " : "") + (m.d ? m.d + " — " : "") + (t ? "Same as item " + EP.slOf(doc, t) + (doc.parts.length > 1 ? " of " + (doc.parts.filter(function (x) { return x.id === t.part; })[0] || {}).name : "") : "Same as another item"), X.S.text);
            var md = m.m === "pct" ? " × " + (mult || 0) + "% × 7850 kg/cum" : m.m === "kgcum" ? " @ " + (mult || 0) + " kg/cum" : (mult != null ? " × " + mult : "");
            if (m.sub) ws.rows[r][1].v += ", part \u201c" + m.sub + "\u201d only";
            ws.rows[r][1].v += " (" + EP.r3(t ? EP.refBase(doc, m, t, 1) : 0) + " " + (t ? EP.itemInfo(t).unit : "") + ")" + md;
            var cnt = EP.ev(m.no);
            if (cnt != null) { ws.set(r, 3, cnt, X.S.dim); ws.rows[r][1].v += " × " + cnt + " no."; }
            if (mult != null) ws.set(r, 7, mult, X.S.dim);
            ws.set(r, 2, mu, X.S.center);
            cell = ws.set(r, 8, val, X.S.qty, tq != null && !m.sub ? "I" + (tq + 1) + (cnt != null ? "*D" + (r + 1) : "") + (mult != null ? "*H" + (r + 1) + (m.m === "pct" ? "/100*7850" : "") : "") + kfS : null);
          } else {
            var st = m.sec ? EP.steel(m.sec) : null;
            var secTxt = !m.sec ? "" : m.sec === "__pct" ? "steel @ " + (EP.ev(m.f) || 0) + "% of concrete volume × 7850 kg/cum" : m.sec === "__manual" ? "@ " + (EP.ev(m.f) || 0) + " kg/m" : m.sec + " @ " + EP.ev(m.f) + (/plate/i.test(m.sec) ? " kg/sqm" : " kg/m") + (st ? " (" + st[2] + ")" : "");
            ws.set(r, 1, (m.k === "-" ? "Deduct: " : "") + (m.d || "") + (secTxt ? (m.d ? " — " : "") + secTxt : ""), EP.isDed(m) ? X.S.itext : m.k === "h" ? X.S.btext : X.S.text);
            ws.set(r, 2, mu, X.S.center);
            var f = [];
            [["n", 3], ["l", 4], ["b", 5], ["h", 6], ["f", 7]].forEach(function (k) { var v = EP.ev(m[k[0]]); if (v != null) { ws.set(r, k[1], v, X.S.dim); f.push(X.col(k[1]) + (r + 1)); } });
            var manual = EP.ev(m.q);
            var fx = null;
            if (manual == null && f.length) { if (m.sec === "__pct") { var dimsF = f.filter(function (c) { return c.charAt(0) !== "H"; }); fx = dimsF.length ? dimsF.join("*") + "*" + (EP.ev(m.f) || 0) + "/100*7850" : null; } else fx = f.join("*"); }
            if (fx && kfS) fx += kfS;
            cell = ws.set(r, 8, val, X.S.qty, fx);
          }
          var dd = EP.isDed(m); box(ws, r, n); if (m.k !== "pc") (dd ? bM : bP).push("I" + (r + 1)); (dd ? minus : plus).push("I" + (r + 1)); (dd ? segM : segP).push("I" + (r + 1)); (dd ? netM : netP).push("I" + (r + 1)); r++;
        });
        var conv = qk !== 1 && (plus.length || minus.length), qty = conv ? EP.r3(EP.measSum(doc, it).net) : EP.itemQty(doc, it);
        if (!plus.length && !minus.length) { ws.set(r, 1, "Quantity", X.S.btext); ws.set(r, 2, mu, X.S.center); ws.set(r, 8, qty, X.S.bqty); box(ws, r, n); ctx.qtyRow[it.id] = r; r++; }
        else if (minus.length) {
          var g = r; ws.set(r, 1, "Gross total", X.S.btext); ws.set(r, 2, mu, X.S.center); ws.set(r, 8, EP.measSum(doc, it).plus, X.S.bqty, plus.length ? plus.join("+") : null); box(ws, r, n); r++;
          var d = r; ws.set(r, 1, "Less: deductions", X.S.btext); ws.set(r, 2, mu, X.S.center); ws.set(r, 8, EP.measSum(doc, it).minus, X.S.bqty, minus.join("+")); box(ws, r, n); r++;
          ws.set(r, 1, "Net total", X.S.btext); ws.set(r, 2, mu, X.S.center); ws.set(r, 8, qty, X.S.bqty, conv ? "I" + (g + 1) + "-I" + (d + 1) : "ROUND(I" + (g + 1) + "-I" + (d + 1) + ",3)"); box(ws, r, n); ctx.qtyRow[it.id] = r; r++;
        } else { ws.set(r, 1, "Total", X.S.btext); ws.set(r, 2, mu, X.S.center); var tf = plus.length > 1 ? plus.join("+") : plus[0]; ws.set(r, 8, qty, X.S.bqty, conv ? tf : "ROUND(" + tf + ",3)"); box(ws, r, n); ctx.qtyRow[it.id] = r; r++; }
        if (conv && ctx.qtyRow[it.id] != null) { var pr = ctx.qtyRow[it.id]; ws.set(r, 1, "Quantity in " + inf.unit + " (" + mu + (it.qsz ? " ÷ " + it.qsz + (it.qceil ? ", rounded up" : "") : " × " + qk) + ")", X.S.btext); ws.set(r, 2, inf.unit, X.S.center); ws.set(r, 7, qk, X.S.dim); ws.set(r, 8, EP.itemQty(doc, it), X.S.bqty, it.qceil ? "ROUNDUP(ROUND(I" + (pr + 1) + "*H" + (r + 1) + ",3),0)" : "ROUND(I" + (pr + 1) + "*H" + (r + 1) + ",3)"); box(ws, r, n); ctx.qtyRow[it.id] = r; r++; }
        var sm = EP.bbsSummary ? EP.bbsSummary(doc, it) : null;
        if (sm) {
          var dz = Object.keys(sm.dia).map(Number).sort(function (a, b) { return a - b; });
          ws.set(r, 1, "Abstract of steel (kg): " + dz.map(function (x) { return x + " mm Ø = " + EP.r2(sm.dia[x]); }).join("; ") + " · total " + EP.r2(sm.kg) + " kg (up to plinth " + EP.r2(sm.lvl.below) + ", above plinth " + EP.r2(sm.lvl.above) + "). Weights as per IS 1786; laps included as required; no wastage.", X.S.note); ws.merge(r, 1, r, n - 1); ws.height(r, 30); r++;
        }
      });
      r++;
    });
    footer(ws, r, n, doc);
  }

  /* NS item: full analysis + market-rate justification (quotations) */
  function nsAnalysis(ws, r, n, it, inf, lr, ctx, key) {
    var c = EP.nsCalc(it.x), SECN = { M: "MATERIAL", L: "LABOUR", C: "CARRIAGE", P: "MACHINERY" };
    ws.set(r, 1, "Details of cost for " + c.basis + " " + inf.unit + " (non-schedule item — rate analysis)", X.S.itext); r++;
    r = heads(ws, r, ["Code", "Description", "Rate (₹)", "Per", "Unit", "Qty", "Amount (₹)"]);
    var first = r, sec = null, quotes = [];
    c.lines.forEach(function (cl) {
      var l = cl.l;
      if (l.sec !== sec) { sec = l.sec; ws.set(r, 1, SECN[sec] || "OTHER", X.S.btext); box(ws, r, n); r++; }
      var bk = EP.BOOKS[l.b], ref = l.t === "m" || (l.t === "mc" && !l.c) ? (l.t === "mc" ? "Hire" : "Market") : ({ cpwd: "CPWD ", mp: "MPPWD ", hort: "Hort. " }[l.b] || "") + l.c;
      ws.set(r, 0, ref, X.S.center); ws.set(r, 1, cl.desc + (l.t === "i" ? " (" + (l.use === "sor" ? "SOR" : "updated") + " rate)" : "") + (l.t === "mc" && cl.mc ? (cl.mc.own ? " — owning & operating cost per hour (A + B, below)" : " — " + cl.mc.how) + (cl.mc.hHow ? "; hours = " + cl.mc.hHow : "") : ""), X.S.text);
      if (cl.r != null) ws.set(r, 2, EP.r2(cl.r), X.S.num);
      ws.set(r, 3, 1, X.S.center); ws.set(r, 4, cl.unit || "", X.S.center);
      if (cl.q != null) ws.set(r, 5, cl.q, X.S.qty);
      ws.set(r, 6, EP.r2(cl.amt), X.S.num, cl.r != null && cl.q != null ? "C" + (r + 1) + "*F" + (r + 1) : null);
      box(ws, r, n); ws.height(r, H((cl.desc || "").length, 50)); r++;
      if (l.t === "mc" && cl.mc && cl.mc.own) { cl.mc.own.rows.forEach(function (rw) { ws.set(r, 0, rw[0], X.S.center); ws.set(r, 1, "   " + rw[1], /^(8|11|16|17)$/.test(rw[0]) ? X.S.btext : X.S.itext); if (typeof rw[2] === "number") ws.set(r, 2, rw[2], X.S.num); else ws.set(r, 2, rw[2], X.S.center); box(ws, r, n); r++; }); }
      if ((l.t === "m" || (l.t === "mc" && !l.c)) && (l.qs || []).some(function (z) { return EP.ev(z.r) != null; })) quotes.push(cl);
    });
    var tot = r; ws.set(r, 1, "TOTAL", X.S.btext); ws.set(r, 6, EP.r2(c.sub), X.S.bnum, "SUM(G" + (first + 1) + ":G" + r + ")"); box(ws, r, n); r++;
    var lastOn = -1; c.adds.forEach(function (a, j) { if (!a.off) lastOn = j; });
    c.adds.forEach(function (a, j) {
      if (a.off) return;
      ws.set(r, 1, "Add " + a.pct + "% " + a.label, X.S.text); ws.set(r, 6, EP.r2(a.amt), X.S.num, "G" + (tot + 1) + "*" + a.pct + "/100"); box(ws, r, n); var add = r; r++;
      ws.set(r, 1, j === lastOn ? "Cost for " + c.basis + " " + inf.unit : "TOTAL", X.S.btext); ws.set(r, 6, EP.r2(a.run), X.S.bnum, "G" + (tot + 1) + "+G" + (add + 1)); box(ws, r, n); tot = r; r++;
    });
    if (lastOn < 0) { ws.set(r, 1, "Cost for " + c.basis + " " + inf.unit, X.S.btext); ws.set(r, 6, EP.r2(c.total), X.S.bnum, "G" + (tot + 1)); box(ws, r, n); tot = r; r++; }
    if (c.basis !== 1) { ws.set(r, 1, "Cost for 1 " + inf.unit, X.S.btext); ws.set(r, 6, EP.r2(c.raw), X.S.bnum, "G" + (tot + 1) + "/" + c.basis); box(ws, r, n); r++; }
    var typed = EP.ev(it.x.an) != null || EP.ev(it.anr) != null;
    ws.set(r, 1, typed ? "Updated rate adopted (entered): " + lr.how : "Say (updated rate)", X.S.btext); ws.set(r, 6, lr.a, X.S.bnum); box(ws, r, n); ctx.anRow[key] = r; r++;
    if (quotes.length) {
      r++; ws.set(r, 1, "MARKET RATE JUSTIFICATION (quotations, rates without GST)", X.S.btext); ws.merge(r, 1, r, n - 1); r++;
      r = heads(ws, r, ["Sl", "Material / firm", "Date", "", "Unit", "", "Rate (₹)"]);
      quotes.forEach(function (cl) {
        var l = cl.l, qs = (l.qs || []).filter(function (z) { return EP.ev(z.r) != null; });
        ws.set(r, 1, cl.desc, X.S.btext); ws.merge(r, 1, r, n - 1); box(ws, r, n); r++;
        qs.forEach(function (z, i) { ws.set(r, 0, i + 1, X.S.center); ws.set(r, 1, z.v || "(firm not named)", X.S.text); ws.set(r, 2, z.dt ? z.dt.split("-").reverse().join(".") : "", X.S.center); ws.set(r, 4, cl.unit || "", X.S.center); ws.set(r, 6, EP.ev(z.r), X.S.num); box(ws, r, n); r++; });
        ws.set(r, 1, "Rate adopted (" + (l.pick === "avg" ? "average" : "lowest") + " of " + qs.length + " quotation" + (qs.length > 1 ? "s" : "") + ")", X.S.btext); ws.set(r, 6, EP.r2(cl.r), X.S.bnum); box(ws, r, n); r++;
      });
    }
    return r;
  }
  /* ---------- Analysis ---------- */
  function analysis(wb, doc, ctx) {
    /* every basic rate (labour, material, machine) used in the analyses is written once on "Basic Rates"; the analysis lines refer to it,
       so a rate changed there changes every analysis, the abstract and the general abstract together */
    var bws = wb.sheet("Basic Rates", { cols: [10, 56, 9, 13, 30] }), br = header(bws, 0, 5, doc, "BASIC RATES USED IN THE ANALYSES (change a rate here — every analysis, the abstract and the general abstract follow)", "");
    br = heads(bws, br, ["Code", "Description", "Unit", "Rate (₹)", "Used in (analysis)"]); var bRow = {}, bUse = {};
    function basicRef(book, l, where) {
      var B = EP.BOOKS[book]; if (!B || !l.code || !B.basic || !B.basic[l.code] || l.r == null || l.extra != null) return null;
      var key = book + "|" + l.code + "|" + (l.unit || "") + "|" + EP.r2(l.r);
      if (bRow[key] == null) { bRow[key] = br; var bd = B.basic[l.code], nm = Array.isArray(bd) ? bd[0] : (bd && (bd.n || bd.name)) || l.desc || "";
        bws.set(br, 0, l.code, X.S.center); bws.set(br, 1, String(nm || l.desc || "").slice(0, 160) + (EP.BOOKS[book] && Object.keys(EP.BOOKS).length > 1 ? "  (" + (B.short || book) + ")" : ""), X.S.text); bws.set(br, 2, l.unit || "", X.S.center); bws.set(br, 3, EP.r2(l.r), X.S.num); bUse[key] = []; br++; }
      if (where && bUse[key].indexOf(where) < 0) { bUse[key].push(where); bws.set(bRow[key], 4, bUse[key].join(", "), X.S.text); }
      return q("Basic Rates") + "!D" + (bRow[key] + 1);
    }
    var subLinks = [];
    var n = 7, ws = wb.sheet("Analysis", { cols: [10, 50, 11, 6, 8, 10, 13] }), r = 0, done = {}, k = 0;
    r = header(ws, r, n, doc, "ANALYSIS OF RATES (UPDATED)", "");
    var multi = doc.parts.length > 1;
    // sub-analyses (an analysis used as a line inside another analysis): printed once each at the end, numbered S-1, S-2 …
    var subQ = [], subId = {}, mainPlain = {};
    doc.parts.forEach(function (p) { itemsOf(doc, p).forEach(function (it) { if (it.b !== "x" && !EP.hasEstEdits(it)) mainPlain[it.b + "|" + it.c] = 1; }); });
    function subRef(book, code, self) {
      if (!book || !code || code === self || !EP.anOf(book, code)) return "";
      var kk = book + "|" + code;
      if (!subId[kk]) { subId[kk] = "S-" + (subQ.length + 1); subQ.push([book, code]); }
      return subId[kk];
    }
    var SECL = { M: "MATERIAL", L: "LABOUR", C: "CARRIAGE", P: "MACHINERY", T: "HIRE / T&P", R: "OTHER ITEMS (ADDED AFTER OVERHEADS)", I: "OTHER SOR ITEMS" };
    var rowOf = {};
    function lineRows(bu, book, self, where) {
      var first = r, sec = null, extraHdr = false; rowOf = {};
      bu.lines.forEach(function (l, li) {
        if (l.removed) return; rowOf[li] = r;
        if (l.extra != null && !extraHdr) { extraHdr = true; ws.set(r, 1, "LINES ADDED FOR THIS ESTIMATE", X.S.btext); box(ws, r, n); r++; sec = "x"; }
        else if (l.extra == null && l.sec && l.sec !== sec) { sec = l.sec; ws.set(r, 1, SECL[sec] || sec, X.S.btext); box(ws, r, n); r++; }
        var sref = l.extra != null ? (l.src === "i" && l.book === book ? subRef(book, l.code, self) : "") : subRef(book, l.code, self);
        var dsc = (l.desc || "") + (sref ? "  [detailed analysis: " + sref + " below]" : "");
        ws.set(r, 0, l.code || "", X.S.center); ws.set(r, 1, dsc, X.S.text);
        if (l.r != null) { var bref = basicRef(book, l, where); ws.set(r, 2, EP.r2(l.r), X.S.num, bref); if (!bref && sref && !l.extra && (l.k || 1) === 1) subLinks.push([r, book, l.code, l.r]); }
        if (l.per && l.per !== 1) ws.set(r, 3, l.per, X.S.center);
        ws.set(r, 4, l.unit || "", X.S.center);
        if (l.q != null) ws.set(r, 5, l.q, X.S.qty);
        ws.set(r, 6, EP.r2(l.amt), X.S.num, l.r != null && l.q != null ? "C" + (r + 1) + "*F" + (r + 1) + (l.per && l.per !== 1 ? "/D" + (r + 1) : "") : null);
        box(ws, r, n); ws.height(r, H(dsc.length, 50)); r++;
      });
      return first;
    }
    /* an add-on on part of the cost (water, GST … not on some lines): the formula leaves those lines out */
    function partAdd(anA, j, bu, tot, pct) {
      var A = anA && anA.A && anA.A[j], fl = A && A[4]; if (!fl) return null; var ex = [];
      bu.lines.forEach(function (x, i) { if (x.removed || rowOf[i] == null) return; var f = anA.L[i] ? anA.L[i][8] : ({ R: "R", L: "L", P: "T" }[x.sec] || ""); if (f && fl.indexOf(f) >= 0) ex.push("G" + (rowOf[i] + 1)); });
      return "(G" + (tot + 1) + (ex.length ? "-" + ex.join("-") : "") + ")*" + pct + "/100";
    }
    var subRateRow = {};
    doc.parts.forEach(function (p) {
      itemsOf(doc, p).forEach(function (it, ii) {
        var key = anKey(it); if (done[key]) return; done[key] = 1; k++;
        var inf = EP.itemInfo(it), lr = EP.lineRates(doc, it), start = r;
        // the analysis carries the SAME item number as the measurement / abstract (Sl. No. of the part) and the SOR item code
        var uses = doc.parts.map(function (pp) { var sl = itemsOf(doc, pp).map(function (x, i) { return anKey(x) === key ? i + 1 : 0; }).filter(Boolean); return sl.length ? (multi ? pp.name + " item " : "Item ") + sl.join(", ") : ""; }).filter(Boolean);
        r++;
        ws.set(r, 0, (multi ? (p.name || "").replace(/^Part\s*/i, "") + "-" : "") + (ii + 1), X.S.bold); ws.set(r, 1, inf.desc, X.S.bold); ws.merge(r, 1, r, n - 1); ws.height(r, H(inf.desc.length, 90)); r++;
        var bkx = EP.BOOKS[it.b], anx = it.b !== "x" ? EP.anOf(it.b, it.c) : null, refl = bkx && bkx.refLabel && anx ? bkx.refLabel(anx) : "";
        ws.set(r, 1, uses.join("; ") + " — " + (it.b === "x" ? inf.src : (bkx ? bkx.short : it.b) + " item No. " + it.c + " (" + inf.unit + ")") + (refl ? " · " + refl : ""), X.S.note); ws.merge(r, 1, r, n - 1); r++;
        var o = it.b !== "x" ? EP.itemOvr(it.b, it.c) : null;
        var custom = EP.customAn(it);
        var useBuild = (EP.hasAn(it.b, it.c) || custom) && lr.how !== "SOR rate" && !(o && o.mode === "manual") && EP.ev(it.anr) == null;
        if (EP.hasEstEdits(it) && useBuild) o = Object.assign({ mode: "build" }, EP.itemOv(it));
        var bu = EP.hasAn(it.b, it.c) || custom ? (custom ? EP.itemBuild(it) : EP.build(it.c, o && o.mode === "build" ? o : null, 0, it.b)) : null;
        if (bu) {   // null when the analysis cannot be built (no anchor rate): shown as "Basis of rate" below
          ws.set(r, 1, "Analysis of " + (bkx ? bkx.short : "") + " item No. " + it.c + " — details of cost for " + EP.r3(bu.basis) + " " + inf.unit + (bkx && bkx.basicNote && !(anx && anx.admin) && !custom ? "   (" + bkx.basicNote + ")" : ""), X.S.itext); r++;
          r = heads(ws, r, ["Code", "Description", "Rate (₹)", "Per", "Unit", "Qty", "Amount (₹)"]);
          var where = (multi ? (p.name || "").replace(/^Part\s*/i, "") + "-" : "") + (ii + 1);
          var first = lineRows(bu, it.b, it.c, where);
          var tot = r; ws.set(r, 1, "TOTAL", X.S.btext); ws.set(r, 6, EP.r2(bu.sub), X.S.bnum, "SUM(G" + (first + 1) + ":G" + r + ")"); box(ws, r, n); r++;
          var anA = custom ? null : EP.anOf(it.b, it.c);
          bu.adds.forEach(function (a, j) {
            if (a.off) return;
            ws.set(r, 1, "Add " + a.pct + "% " + (a.label || "").replace(/^\s*\d+(\.\d+)?\s*%\s*/, "") + (a.except || a.part ? " (on part of cost)" : ""), X.S.text);
            ws.set(r, 6, EP.r2(a.amt), X.S.num, a.except ? null : a.part ? partAdd(anA, j, bu, tot, a.pct) : "G" + (tot + 1) + "*" + a.pct + "/100"); box(ws, r, n); var add = r; r++;
            ws.set(r, 1, j === bu.adds.map(function (x) { return !x.off; }).lastIndexOf(true) ? "Cost for " + bu.basis + " " + inf.unit : "TOTAL", X.S.btext); ws.set(r, 6, EP.r2(a.run), X.S.bnum, "G" + (tot + 1) + "+G" + (add + 1)); box(ws, r, n); tot = r; r++;
          });
          /* the difference between the rate the app uses and this build-up is always shown, so the sheet adds up to the rate in the abstract */
          if (!bu.adj && !bu.noAdj && Math.abs(bu.rate * bu.basis - bu.total) >= 0.01) { bu = Object.assign({}, bu, { adj: bu.rate * bu.basis - bu.total }); bu.adjPct = bu.total ? bu.adj / bu.total * 100 : 0; }
          var perRow = tot;
          if (!bu.adj && bu.basis && bu.basis !== 1) { ws.set(r, 1, "Cost for 1 " + inf.unit, X.S.btext); ws.set(r, 6, EP.r2(bu.total / bu.basis), X.S.bnum, "G" + (tot + 1) + "/" + bu.basis); box(ws, r, n); perRow = r; r++; }
          if (bu.adj) {
            ws.set(r, 1, "Adjustment to agree with " + (bkx ? bkx.short : "") + " item No. " + it.c + " (" + bu.adjNote + ", " + (bu.adjPct >= 0 ? "+" : "") + bu.adjPct.toFixed(2) + "%)", X.S.text); ws.set(r, 6, EP.r2(bu.adj), X.S.num); box(ws, r, n); var adr = r; r++;
            ws.set(r, 1, "Cost for " + EP.r3(bu.basis) + " " + inf.unit + " as per item No. " + it.c, X.S.btext); ws.set(r, 6, EP.r2(bu.total + bu.adj), X.S.bnum, "G" + (tot + 1) + "+G" + (adr + 1)); box(ws, r, n); tot = r; perRow = r; r++;
            if (bu.basis && bu.basis !== 1) { ws.set(r, 1, "Cost for 1 " + inf.unit, X.S.btext); ws.set(r, 6, EP.r2(bu.rate), X.S.bnum, "G" + (tot + 1) + "/" + bu.basis); box(ws, r, n); perRow = r; r++; }
          }
          var st = (EP.BOOKS[it.b] && EP.BOOKS[it.b].round) || 0.05, same = Math.abs(lr.a - EP.roundRate(it.b, bu.rate)) < 0.005;
          if (!useBuild || !same) {
            ws.set(r, 1, "Updated rate adopted: " + lr.how + (o && o.why ? " — " + o.why : ""), X.S.btext); ws.set(r, 6, lr.a, X.S.bnum); box(ws, r, n); ctx.anRow[key] = r; r++;
          } else { ws.set(r, 1, "Say (updated rate)", X.S.btext); ws.set(r, 6, lr.a, X.S.bnum, st === 1 ? "ROUND(G" + (perRow + 1) + ",0)" : "ROUND(G" + (perRow + 1) + "/" + st + ",0)*" + st); box(ws, r, n); ctx.anRow[key] = r; r++; }
        } else if (it.b === "x" && EP.nsCalc(it.x)) {
          r = nsAnalysis(ws, r, n, it, inf, lr, ctx, key);
        } else {
          r = heads(ws, r, ["", "Basis of rate", "", "", "Unit", "", "Rate (₹)"]);
          var bk = EP.BOOKS[it.b];
          ws.set(r, 1, it.b === "x" ? "Estimate rate — " + inf.src : "Rate as per " + (bk ? bk.long : "") + ", item " + it.c, X.S.text); ws.set(r, 4, inf.unit, X.S.center); ws.set(r, 6, lr.s, X.S.num); box(ws, r, n); r++;
          var why = it.b === "x" ? (it.x && it.x.why) : (o && o.why) || (EP.item(it.b, it.c) || {}).anNote;
          ws.set(r, 1, "Updated rate — " + lr.how + (why ? ": " + why : ""), X.S.btext); ws.set(r, 4, inf.unit, X.S.center); ws.set(r, 6, lr.a, X.S.bnum); box(ws, r, n); ctx.anRow[key] = r; r++;
        }
        if (start === 0) {}
      });
    });
    // sub-analyses, each once (queue grows while printing: a sub-analysis may use another one)
    if (subQ.length) {
      r++; ws.set(r, 0, "SUB-ANALYSES — analyses used as a line inside the item analyses above (each printed once)", X.S.bold); ws.merge(r, 0, r, n - 1); r++;
      for (var si = 0; si < subQ.length && si < 400; si++) {
        var sb = subQ[si][0], sc = subQ[si][1], sid = subId[sb + "|" + sc], san = EP.anOf(sb, sc), sit = EP.item(sb, sc), sB = EP.BOOKS[sb] || {};
        var so = EP.itemOvr(sb, sc), sbu = EP.build(sc, so && so.mode === "build" ? so : null, 0, sb); if (!sbu) continue;
        var sunit = (sit && sit.unit) || san.unit || "unit", sdesc = (sit && sit.desc) || san.title || san.note || sc;
        r++; ws.set(r, 0, sid, X.S.bold); ws.set(r, 1, sdesc, X.S.bold); ws.merge(r, 1, r, n - 1); ws.height(r, H(sdesc.length, 90)); r++;
        ws.set(r, 1, (mainPlain[sb + "|" + sc] ? "Also an item of this estimate. " : "") + "Analysis of " + (sB.short || sb) + " " + (sit ? "item No. " : "") + sc + " — details of cost for " + EP.r3(sbu.basis) + " " + sunit + (sB.basicNote ? "   (" + sB.basicNote + ")" : ""), X.S.itext); ws.merge(r, 1, r, n - 1); r++;
        r = heads(ws, r, ["Code", "Description", "Rate (₹)", "Per", "Unit", "Qty", "Amount (₹)"]);
        var sfirst = lineRows(sbu, sb, sc, sid);
        var stot = r; ws.set(r, 1, "TOTAL", X.S.btext); ws.set(r, 6, EP.r2(sbu.sub), X.S.bnum, "SUM(G" + (sfirst + 1) + ":G" + r + ")"); box(ws, r, n); r++;
        if (!sbu.adj && !sbu.noAdj && Math.abs(sbu.rate * sbu.basis - sbu.total) >= 0.01) { sbu = Object.assign({}, sbu, { adj: sbu.rate * sbu.basis - sbu.total }); sbu.adjPct = sbu.total ? sbu.adj / sbu.total * 100 : 0; }
        sbu.adds.forEach(function (a, j) {
          if (a.off) return;
          ws.set(r, 1, "Add " + a.pct + "% " + (a.label || "").replace(/^\s*\d+(\.\d+)?\s*%\s*/, "") + (a.except || a.part ? " (on part of cost)" : ""), X.S.text);
          ws.set(r, 6, EP.r2(a.amt), X.S.num, a.except ? null : a.part ? partAdd(san, j, sbu, stot, a.pct) : "G" + (stot + 1) + "*" + a.pct + "/100"); box(ws, r, n); var sadd = r; r++;
          ws.set(r, 1, j === sbu.adds.length - 1 ? "Cost for " + EP.r3(sbu.basis) + " " + sunit : "TOTAL", X.S.btext); ws.set(r, 6, EP.r2(a.run), X.S.bnum, "G" + (stot + 1) + "+G" + (sadd + 1)); box(ws, r, n); stot = r; r++;
        });
        if (sbu.adj) { ws.set(r, 1, "Adjustment to agree with " + (sB.short || "") + " " + sc + " (" + (sbu.adjPct >= 0 ? "+" : "") + sbu.adjPct.toFixed(2) + "%)", X.S.text); ws.set(r, 6, EP.r2(sbu.adj), X.S.num); box(ws, r, n); var sadr = r; r++;
          ws.set(r, 1, "Cost for " + EP.r3(sbu.basis) + " " + sunit, X.S.btext); ws.set(r, 6, EP.r2(sbu.total + sbu.adj), X.S.bnum, "G" + (stot + 1) + "+G" + (sadr + 1)); box(ws, r, n); stot = r; r++; }
        ws.set(r, 1, "Rate for 1 " + sunit + " (used in the analyses above)", X.S.btext); ws.set(r, 6, EP.r2(sbu.rate), X.S.bnum, sbu.basis && sbu.basis !== 1 ? "G" + (stot + 1) + "/" + sbu.basis : "G" + (stot + 1)); box(ws, r, n); subRateRow[sb + "|" + sc] = [r, sbu.rate]; r++;
      }
    }
    /* a line that is another analysis (e.g. "rate as per item 13.85.1") refers to that analysis' rate row below */
    subLinks.forEach(function (x) { var t = subRateRow[x[1] + "|" + x[2]]; if (!t) return; var st = (EP.BOOKS[x[1]] && EP.BOOKS[x[1]].round) || 0.05;
      if (Math.abs(t[1] - x[3]) < 0.01) ws.set(x[0], 2, EP.r2(x[3]), X.S.num, "G" + (t[0] + 1));
      else if (Math.abs(EP.roundRate(x[1], t[1]) - x[3]) < 0.006) ws.set(x[0], 2, EP.r2(x[3]), X.S.num, st === 1 ? "ROUND(G" + (t[0] + 1) + ",0)" : "ROUND(G" + (t[0] + 1) + "/" + st + ",0)*" + st); });
    if (br === 0) {} else footer(bws, br + 1, 5, doc);
    footer(ws, r + 1, n, doc);
  }

  /* ---------- Abstract (one block per part) ---------- */
  function abstract(wb, doc, ctx, linked) {
    var n = 9, ws = wb.sheet("Abstract", { cols: [6, 46, 7, 11, 11, 14, 11, 14, 20] }), r = 0, g = (+doc.gst || 0);
    doc.parts.forEach(function (p, pi) {
      if (pi) ws.pageBreak(r);
      r = header(ws, r, n, doc, "ABSTRACT OF COST", partTitle(doc, p));
      ["Sl. No.", "Description", "Unit", "Qty", "Estimate (SOR)", "", "Updated cost", "", "Remarks"].forEach(function (l, c) { ws.set(r, c, l, X.S.head); ws.set(r + 1, c, "", X.S.head); });
      ws.set(r + 1, 4, "Rate (₹)", X.S.head); ws.set(r + 1, 5, "Amount (₹)", X.S.head); ws.set(r + 1, 6, "Rate (₹)", X.S.head); ws.set(r + 1, 7, "Amount (₹)", X.S.head);
      [0, 1, 2, 3, 8].forEach(function (c) { ws.merge(r, c, r + 1, c); }); ws.merge(r, 4, r, 5); ws.merge(r, 6, r, 7); r += 2;
      var first = r;
      itemsOf(doc, p).forEach(function (it, ii) {
        var inf = EP.itemInfo(it), lr = EP.lineRates(doc, it), R = r + 1; if (ctx.absRow) ctx.absRow[it.id] = r;
        ws.set(r, 0, ii + 1, X.S.center); ws.set(r, 1, inf.desc, X.S.text); ws.set(r, 2, inf.unit, X.S.center);
        ws.set(r, 3, lr.q, X.S.qty, linked && ctx.qtyRow[it.id] != null ? "Measurement!I" + (ctx.qtyRow[it.id] + 1) : null);
        ws.set(r, 4, lr.s, X.S.num); ws.set(r, 5, lr.sa, X.S.num, "ROUND(D" + R + "*E" + R + ",2)");
        ws.set(r, 6, lr.a, X.S.num, linked && ctx.anRow[anKey(it)] != null ? "Analysis!G" + (ctx.anRow[anKey(it)] + 1) : null);
        ws.set(r, 7, lr.aa, X.S.num, "ROUND(D" + R + "*G" + R + ",2)");
        var chk = EP.rateCheck ? EP.rateCheck(lr) : "";
        ws.set(r, 8, inf.src + (it.rem ? " — " + it.rem : "") + (chk ? " — CHECK: " + chk : ""), X.S.text);
        ws.height(r, H(inf.desc.length, 46)); r++;
      });
      var t = EP.totals(doc).parts[pi], last = r;
      ws.set(r, 1, "TOTAL", X.S.btext); ws.set(r, 4, "Rs.", X.S.btext); ws.set(r, 5, t.s, X.S.bnum, last > first ? "SUM(F" + (first + 1) + ":F" + last + ")" : null); ws.set(r, 6, "Rs.", X.S.btext); ws.set(r, 7, t.a, X.S.bnum, last > first ? "SUM(H" + (first + 1) + ":H" + last + ")" : null); box(ws, r, n);
      ctx.partTot[p.id] = r; var tr = r + 1; r++;
      ws.set(r, 1, EP.gstLabel(g, t.sx), X.S.text); ws.set(r, 5, t.sg, X.S.num, gf("F" + tr, t.sx, g)); ws.set(r, 7, t.ag, X.S.num, gf("H" + tr, t.ax, g)); box(ws, r, n); r++;
      ws.set(r, 1, "Grand total", X.S.btext); ws.set(r, 5, EP.r2(t.s + t.sg), X.S.bnum, "F" + tr + "+F" + (tr + 1)); ws.set(r, 7, EP.r2(t.a + t.ag), X.S.bnum, "H" + tr + "+H" + (tr + 1)); box(ws, r, n); r++;
      r = footer(ws, r, n, doc) + 1;
    });
  }

  /* ---------- General abstract ---------- */
  function general(wb, doc, ctx, linked) {
    var n = 5, ws = wb.sheet("General Abstract", { cols: [7, 42, 18, 18, 22] }), r = 0, T = EP.totals(doc), g = (+doc.gst || 0);
    r = header(ws, r, n, doc, "GENERAL ABSTRACT OF COST", "");
    r = heads(ws, r, ["Sl. No.", "Description", "Estimate cost (SOR) ₹", "Updated cost ₹", "Remarks"]);
    var first = r;
    T.parts.forEach(function (p, i) {
      var tr = ctx.partTot[p.id];
      ws.set(r, 0, i + 1, X.S.center); ws.set(r, 1, p.name, X.S.text);
      ws.set(r, 2, p.s, X.S.num, linked && tr != null ? "Abstract!F" + (tr + 1) : null); ws.set(r, 3, p.a, X.S.num, linked && tr != null ? "Abstract!H" + (tr + 1) : null); ws.set(r, 4, "", X.S.text); r++;
    });
    var tr2 = r + 1;
    ws.set(r, 1, "TOTAL", X.S.btext); ws.set(r, 2, T.s, X.S.bnum, "SUM(C" + (first + 1) + ":C" + r + ")"); ws.set(r, 3, T.a, X.S.bnum, "SUM(D" + (first + 1) + ":D" + r + ")"); box(ws, r, n); r++;
    ws.set(r, 1, EP.gstLabel(g, T.sx), X.S.text); ws.set(r, 2, T.sg, X.S.num, gf("C" + tr2, T.sx, g)); ws.set(r, 3, T.ag, X.S.num, gf("D" + tr2, T.ax, g)); box(ws, r, n); r++;
    ws.set(r, 1, "Grand total", X.S.btext); ws.set(r, 2, T.sT, X.S.bnum, "C" + tr2 + "+C" + (tr2 + 1)); ws.set(r, 3, T.aT, X.S.bnum, "D" + tr2 + "+D" + (tr2 + 1)); box(ws, r, n); r++;
    ws.set(r, 1, "Say (₹ in lakh)", X.S.text); ws.set(r, 2, EP.r2(T.sT / 1e5), X.S.num, "ROUND(C" + (tr2 + 2) + "/100000,2)"); ws.set(r, 3, EP.r2(T.aT / 1e5), X.S.num, "ROUND(D" + (tr2 + 2) + "/100000,2)"); box(ws, r, n); r++;
    footer(ws, r, n, doc);
  }

  /* ---------- General abstract of quantity: every item once, its quantity and cost in each part, total of the item; grand total at the end ---------- */
  function itemGroups(doc) {
    var nz = function (t) { return String(t || "").replace(/\s+/g, " ").trim().toLowerCase(); }, G = {}, order = [];
    doc.parts.forEach(function (p) { itemsOf(doc, p).forEach(function (it) {
      var inf = EP.itemInfo(it), k = it.b === "x" ? "x|" + nz(inf.desc) + "|" + nz(inf.unit) : it.b + "|" + it.c;
      if (!G[k]) { G[k] = { k: k, inf: inf, by: {}, all: [] }; order.push(k); } (G[k].by[p.id] = G[k].by[p.id] || []).push(it); G[k].all.push(it);
    }); });
    return order.map(function (k) { return G[k]; });
  }
  function generalQty(wb, doc, ctx, linked) {
    var n = 5, ws = wb.sheet("General Abstract qty", { cols: [7, 50, 9, 15, 24] }), r = 0;
    r = header(ws, r, n, doc, "GENERAL ABSTRACT OF QUANTITY", "");
    r = heads(ws, r, ["Sl. No.", "Description", "Unit", "Quantity", "Remarks"]);
    ctx.gqTot = ctx.gqTot || {};
    itemGroups(doc).forEach(function (g0, gi) {
      ws.set(r, 0, gi + 1, X.S.center); ws.set(r, 1, g0.inf.desc, X.S.text); ws.set(r, 2, "", X.S.text); ws.set(r, 3, "", X.S.text); ws.set(r, 4, g0.inf.src || "", X.S.text);
      ws.height(r, H(String(g0.inf.desc || "").length, 50)); r++;
      var first = r, tq = 0;
      doc.parts.forEach(function (p) {
        var L = g0.by[p.id] || [], q = 0; L.forEach(function (it) { q += EP.lineRates(doc, it).q || 0; }); tq += q;
        var c = linked ? L.map(function (it) { return ctx.absRow[it.id] != null ? "Abstract!D" + (ctx.absRow[it.id] + 1) : null; }) : [];
        ws.set(r, 0, "", X.S.text); ws.set(r, 1, p.name, X.S.text); ws.set(r, 2, L.length ? g0.inf.unit : "", X.S.center);
        if (L.length) ws.set(r, 3, EP.r3(q), X.S.qty, c.length && c.every(Boolean) ? c.join("+") : null); else ws.set(r, 3, "", X.S.text);
        ws.set(r, 4, L.map(function (it) { return it.rem; }).filter(Boolean).join("; "), X.S.text); r++;
      });
      ws.set(r, 0, "", X.S.text); ws.set(r, 1, "Total", X.S.btext); ws.set(r, 2, g0.inf.unit, X.S.center); ws.set(r, 3, EP.r3(tq), X.S.bqty, "SUM(D" + (first + 1) + ":D" + r + ")"); ws.set(r, 4, "", X.S.text); ctx.gqTot[g0.k] = r; r++;
    });
    footer(ws, r, n, doc);
  }

  /* ---------- Combined abstract: all parts together, every item once, quantity = its total in "General Abstract qty" ---------- */
  function combinedAbstract(wb, doc, ctx, linked) {
    var n = 9, ws = wb.sheet("Combined Abstract", { cols: [6, 46, 7, 11, 11, 14, 11, 14, 20] }), r = 0, g = (+doc.gst || 0);
    r = header(ws, r, n, doc, "COMBINED ABSTRACT OF COST (ALL PARTS)", "");
    ["Sl. No.", "Description", "Unit", "Qty", "Estimate (SOR)", "", "Updated cost", "", "Remarks"].forEach(function (l, c) { ws.set(r, c, l, X.S.head); ws.set(r + 1, c, "", X.S.head); });
    ws.set(r + 1, 4, "Rate (₹)", X.S.head); ws.set(r + 1, 5, "Amount (₹)", X.S.head); ws.set(r + 1, 6, "Rate (₹)", X.S.head); ws.set(r + 1, 7, "Amount (₹)", X.S.head);
    [0, 1, 2, 3, 8].forEach(function (c) { ws.merge(r, c, r + 1, c); }); ws.merge(r, 4, r, 5); ws.merge(r, 6, r, 7); r += 2;
    var first = r, TS = 0, TA = 0, eq = function (a, b) { return Math.abs((+a || 0) - (+b || 0)) < 0.005; };
    itemGroups(doc).forEach(function (g0, gi) {
      var L = g0.all.map(function (it) { return EP.lineRates(doc, it); }), Q = 0, sa = 0, aa = 0, R = r + 1;
      L.forEach(function (x) { Q += x.q || 0; sa += x.sa || 0; aa += x.aa || 0; }); Q = EP.r3(Q);
      var sU = L.every(function (x) { return eq(x.s, L[0].s); }), aU = L.every(function (x) { return eq(x.a, L[0].a); });
      var sR = sU ? L[0].s : (Q ? EP.r2(sa / Q) : 0), aR = aU ? L[0].a : (Q ? EP.r2(aa / Q) : 0);
      var sAmt = sU ? EP.r2(Q * (+sR || 0)) : EP.r2(sa), aAmt = aU ? EP.r2(Q * (+aR || 0)) : EP.r2(aa), it0 = g0.all[0];
      var cells = function (col) { return g0.all.map(function (it) { return ctx.absRow[it.id] != null ? "Abstract!" + col + (ctx.absRow[it.id] + 1) : null; }); }, ok = function (c) { return linked && c.length && c.every(Boolean); };
      ws.set(r, 0, gi + 1, X.S.center); ws.set(r, 1, g0.inf.desc, X.S.text); ws.set(r, 2, g0.inf.unit, X.S.center);
      ws.set(r, 3, Q, X.S.qty, ctx.gqTot && ctx.gqTot[g0.k] != null ? q("General Abstract qty") + "!D" + (ctx.gqTot[g0.k] + 1) : null);
      ws.set(r, 4, sR, X.S.num, sU && linked && ctx.absRow[it0.id] != null ? "Abstract!E" + (ctx.absRow[it0.id] + 1) : null);
      ws.set(r, 5, sAmt, X.S.num, sU ? "ROUND(D" + R + "*E" + R + ",2)" : (ok(cells("F")) ? cells("F").join("+") : null));
      ws.set(r, 6, aR, X.S.num, aU && linked && ctx.absRow[it0.id] != null ? "Abstract!G" + (ctx.absRow[it0.id] + 1) : null);
      ws.set(r, 7, aAmt, X.S.num, aU ? "ROUND(D" + R + "*G" + R + ",2)" : (ok(cells("H")) ? cells("H").join("+") : null));
      var rems = []; g0.all.forEach(function (it) { if (it.rem && rems.indexOf(it.rem) < 0) rems.push(it.rem); });
      ws.set(r, 8, g0.inf.src + (rems.length ? " — " + rems.join("; ") : "") + (!sU || !aU ? " — rate differs between parts: average rate shown, amount is the sum of the parts" : ""), X.S.text);
      ws.height(r, H(String(g0.inf.desc || "").length, 46)); TS += sAmt; TA += aAmt; r++;
    });
    var last = r, tr = r + 1; TS = EP.r2(TS); TA = EP.r2(TA);
    ws.set(r, 1, "TOTAL", X.S.btext); ws.set(r, 4, "Rs.", X.S.btext); ws.set(r, 5, TS, X.S.bnum, last > first ? "SUM(F" + (first + 1) + ":F" + last + ")" : null); ws.set(r, 6, "Rs.", X.S.btext); ws.set(r, 7, TA, X.S.bnum, last > first ? "SUM(H" + (first + 1) + ":H" + last + ")" : null); box(ws, r, n);
    ctx.combTot = r; ctx.combVal = { s: TS, a: TA }; r++;
    var TT = EP.totals(doc), cgs = EP.r2((TS - TT.sx) * g / 100), cga = EP.r2((TA - TT.ax) * g / 100);
    ws.set(r, 1, EP.gstLabel(g, TT.sx), X.S.text); ws.set(r, 5, cgs, X.S.num, gf("F" + tr, TT.sx, g)); ws.set(r, 7, cga, X.S.num, gf("H" + tr, TT.ax, g)); box(ws, r, n); r++;
    ws.set(r, 1, "Grand total", X.S.btext); ws.set(r, 5, EP.r2(TS + cgs), X.S.bnum, "F" + tr + "+F" + (tr + 1)); ws.set(r, 7, EP.r2(TA + cga), X.S.bnum, "H" + tr + "+H" + (tr + 1)); box(ws, r, n); r++;
    footer(ws, r, n, doc);
  }
  /* ---------- General abstract of the combined abstract ---------- */
  function combinedGeneral(wb, doc, ctx) {
    var n = 5, ws = wb.sheet("Combined General Abstract", { cols: [7, 42, 18, 18, 22] }), r = 0, g = (+doc.gst || 0), V = ctx.combVal || { s: 0, a: 0 }, src = q("Combined Abstract") + "!";
    r = header(ws, r, n, doc, "GENERAL ABSTRACT OF COST (COMBINED)", "");
    r = heads(ws, r, ["Sl. No.", "Description", "Estimate cost (SOR) ₹", "Updated cost ₹", "Remarks"]);
    var TT = EP.totals(doc), tr = r + 1, gs = EP.r2((V.s - TT.sx) * g / 100), ga = EP.r2((V.a - TT.ax) * g / 100);
    ws.set(r, 0, 1, X.S.center); ws.set(r, 1, "Cost of work as per combined abstract (all parts: " + doc.parts.map(function (p) { return p.name; }).join(", ") + ")", X.S.text);
    ws.set(r, 2, V.s, X.S.num, ctx.combTot != null ? src + "F" + (ctx.combTot + 1) : null); ws.set(r, 3, V.a, X.S.num, ctx.combTot != null ? src + "H" + (ctx.combTot + 1) : null); ws.set(r, 4, "", X.S.text);
    ws.height(r, H(60 + doc.parts.map(function (p) { return p.name; }).join(", ").length, 42)); r++;
    ws.set(r, 1, "TOTAL", X.S.btext); ws.set(r, 2, V.s, X.S.bnum, "C" + tr); ws.set(r, 3, V.a, X.S.bnum, "D" + tr); box(ws, r, n); r++;
    ws.set(r, 1, EP.gstLabel(g, TT.sx), X.S.text); ws.set(r, 2, gs, X.S.num, gf("C" + (tr + 1), TT.sx, g)); ws.set(r, 3, ga, X.S.num, gf("D" + (tr + 1), TT.ax, g)); box(ws, r, n); r++;
    ws.set(r, 1, "Grand total", X.S.btext); ws.set(r, 2, EP.r2(V.s + gs), X.S.bnum, "C" + (tr + 1) + "+C" + (tr + 2)); ws.set(r, 3, EP.r2(V.a + ga), X.S.bnum, "D" + (tr + 1) + "+D" + (tr + 2)); box(ws, r, n); r++;
    ws.set(r, 1, "Say (₹ in lakh)", X.S.text); ws.set(r, 2, EP.r2((V.s + gs) / 1e5), X.S.num, "ROUND(C" + (tr + 3) + "/100000,2)"); ws.set(r, 3, EP.r2((V.a + ga) / 1e5), X.S.num, "ROUND(D" + (tr + 3) + "/100000,2)"); box(ws, r, n); r++;
    footer(ws, r, n, doc);
  }

  /* ---------- SOR / Non-SOR summary, without and with GST ---------- */
  function summary(wb, doc) {
    var n = 10, ws = wb.sheet("SOR & NS Summary", { cols: [6, 22, 18, 7, 16, 14, 16, 16, 14, 16] }), r = 0, g = (+doc.gst || 0);
    r = header(ws, r, n, doc, "SUMMARY OF SOR AND NON-SOR ITEMS (WITHOUT AND WITH GST)", "");
    r = heads(ws, r, ["Sl.", "Part", "Items", "No.", "Estimate cost (SOR) ₹", "GST " + g + "% ₹", "With GST ₹", "Updated cost ₹", "GST " + g + "% ₹", "With GST ₹"]);
    var rowsS = [], rowsN = [], sl = 0;
    function line(part, label, items, bold) {
      var sa = 0, aa = 0, sx = 0, ax = 0; items.forEach(function (it) { var lr = EP.lineRates(doc, it); sa += lr.sa; aa += lr.aa; if (EP.itemGstIn(it)) { sx += lr.sa; ax += lr.aa; } });
      sx = EP.r2(sx); ax = EP.r2(ax);
      var R = r + 1, st = bold ? X.S.bnum : X.S.num;
      ws.set(r, 0, bold ? "" : ++sl, X.S.center); ws.set(r, 1, part, bold ? X.S.btext : X.S.text); ws.set(r, 2, label, bold ? X.S.btext : X.S.text); ws.set(r, 3, items.length, X.S.center);
      ws.set(r, 4, EP.r2(sa), st); ws.set(r, 5, EP.r2((sa - sx) * g / 100), st, gf("E" + R, sx, g)); ws.set(r, 6, EP.r2(sa + (sa - sx) * g / 100), st, "E" + R + "+F" + R);
      ws.set(r, 7, EP.r2(aa), st); ws.set(r, 8, EP.r2((aa - ax) * g / 100), st, gf("H" + R, ax, g)); ws.set(r, 9, EP.r2(aa + (aa - ax) * g / 100), st, "H" + R + "+I" + R);
      box(ws, r, n); r++; return R;
    }
    function sumRow(part, label, refs, cnt) {
      var R = r + 1; ws.set(r, 1, part, X.S.btext); ws.set(r, 2, label, X.S.btext); ws.set(r, 3, cnt, X.S.center);
      ["E", "F", "G", "H", "I", "J"].forEach(function (c, k) {
        var v = refs.reduce(function (a, rr) { return a + (ws.rows[rr - 1] && ws.rows[rr - 1][4 + k] ? +ws.rows[rr - 1][4 + k].v || 0 : 0); }, 0);
        ws.set(r, 4 + k, EP.r2(v), X.S.bnum, refs.map(function (rr) { return c + rr; }).join("+"));
      });
      box(ws, r, n); r++; return R;
    }
    var partTotals = [];
    doc.parts.forEach(function (p) {
      var its = itemsOf(doc, p), sor = its.filter(function (i) { return i.b !== "x"; }), ns = its.filter(function (i) { return i.b === "x"; });
      var a = line(p.name, "SOR items", sor), b = line(p.name, "Non-SOR (NS) items", ns);
      rowsS.push(a); rowsN.push(b);
      partTotals.push(sumRow(p.name, "Total of part", [a, b], its.length));
    });
    r++;
    var cS = doc.items.filter(function (i) { return i.b !== "x"; }).length, cN = doc.items.filter(function (i) { return i.b === "x"; }).length;
    sumRow("All parts", "SOR items", rowsS, cS);
    sumRow("All parts", "Non-SOR (NS) items", rowsN, cN);
    sumRow("All parts", "GRAND TOTAL", partTotals, cS + cN);
    ws.set(r, 1, "SOR items = items of CPWD DSR / MPPWD SOR / Horticulture / uploaded SORs. Non-SOR = NS items with market rate or rate analysis.", X.S.note); ws.merge(r, 1, r, n - 1); r++;
    footer(ws, r + 1, n, doc);
  }

  /* ---------- BOQ (for tender; rates left blank for bidders) ---------- */
  function boq(wb, doc, ctx, linked) {
    var n = 7, ws = wb.sheet("BOQ", { cols: [6, 50, 8, 11, 12, 24, 15] }), r = 0;
    doc.parts.forEach(function (p, pi) {
      if (pi) ws.pageBreak(r);
      r = header(ws, r, n, doc, "BILL OF QUANTITIES", partTitle(doc, p));
      r = heads(ws, r, ["Sl. No.", "Description of item", "Unit", "Quantity", "Rate (₹) in figures", "Rate in words", "Amount (₹)"]);
      var first = r;
      itemsOf(doc, p).forEach(function (it, ii) {
        var inf = EP.itemInfo(it), R = r + 1;
        ws.set(r, 0, ii + 1, X.S.center); ws.set(r, 1, inf.desc, X.S.text); ws.set(r, 2, inf.unit, X.S.center);
        ws.set(r, 3, EP.itemQty(doc, it), X.S.qty, linked && ctx.qtyRow[it.id] != null ? "Measurement!I" + (ctx.qtyRow[it.id] + 1) : null);
        ws.set(r, 4, "", X.S.num); ws.set(r, 5, "", X.S.text); ws.set(r, 6, 0, X.S.num, "IF(E" + R + "=\"\",0,D" + R + "*E" + R + ")");
        ws.height(r, H(inf.desc.length, 50)); r++;
      });
      ws.set(r, 1, "Total", X.S.btext); ws.set(r, 6, 0, X.S.bnum, r > first ? "SUM(G" + (first + 1) + ":G" + r + ")" : null); box(ws, r, n); r++;
      r = footer(ws, r, n, doc) + 1;
    });
  }

  /* which: all | meas | an | abs | gen | boq */
  EP.buildWorkbook = function (doc, which) { return EP.withGst(doc, function () { return buildWorkbook0(doc, which); }); };
  function buildWorkbook0(doc, which) {
    X = window.XW; var wb = X.book(), ctx = { qtyRow: {}, anRow: {}, partTot: {}, absRow: {} }, all = which === "all";
    // Build hidden-order: Measurement and Analysis first so the abstract can link to them.
    if (all) { measurement(wb, doc, ctx); analysis(wb, doc, ctx); abstract(wb, doc, ctx, true); general(wb, doc, ctx, true); summary(wb, doc); boq(wb, doc, ctx, true); generalQty(wb, doc, ctx, true); combinedAbstract(wb, doc, ctx, true); combinedGeneral(wb, doc, ctx); }
    else if (which === "comb") { generalQty(wb, doc, ctx, false); combinedAbstract(wb, doc, ctx, false); combinedGeneral(wb, doc, ctx); }
    else if (which === "genq") generalQty(wb, doc, ctx, false);
    else if (which === "sum") summary(wb, doc);
    else if (which === "meas") measurement(wb, doc, ctx);
    else if (which === "an") analysis(wb, doc, ctx);
    else if (which === "abs") abstract(wb, doc, ctx, false);
    else if (which === "gen") general(wb, doc, ctx, false);
    else if (which === "boq") boq(wb, doc, ctx, false);
    return wb.blob();
  }
  EP.download = function (blob, filename) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };
})();
