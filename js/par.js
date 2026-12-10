/* Estimate Pro — CPWD Plinth Area Rates (preliminary estimate): rate book + calculation.
   Rates read from "Plinth Area Rates 2023" (CPWD), rates as on 01.04.2023, pages 3–9.
   The book's rates include CP & OH, GST and labour welfare cess (note 1 of the book). */
(function () {
  "use strict";
  var EP = window.EP;
  var TYPES = [["off", "Office / College"], ["hos", "Hospital"], ["sch", "School"], ["hst", "Hostel"], ["qtr", "Residential quarters"]];
  var P23 = {
    id: "par23", name: "CPWD Plinth Area Rates 2023", date: "01.04.2023",
    /* 1.1 / 1.2 building cost, ₹ per sqm of plinth area */
    bld: {
      rcc: { c36: "1.1.1", c30: "1.1.2", off: 30820, hos: 32370, sch: 24730, hst: 23530, qtr: 23530 },
      comp: { c36: "1.2.1", c30: "1.2.2", off: 26160, hos: 27480, sch: 21260, hst: 20070, qtr: 20070 }
    },
    r: {
      "1.3.1": 120, "1.3.2": 421, "1.3.3": 421, "1.3.4": 230, "1.3.5r": 1820, "1.3.5c": 710, "1.3.6": 12170, "1.3.7": 19460, "1.3.8": 2200, "1.3.9": 2050,
      "1.4.1": 23610, "1.4.2": 1140, "1.5.1": 460, "1.5.2": 890, "1.5.3": 1200, "1.6.1": 280, "1.6.2": 600, "1.7": 1050, "1.8.1": 9560, "1.8.2": 230
    },
    /* 2.0 services, % of building cost (1.0 excluding 1.3.4 to 1.3.9, 1.5 and 1.6): [code, label, off, hos, sch, hst, qtr, on by default] */
    svc: [
      ["2.1", "Internal water supply & sanitary installations", 4, 10, 5, 12, 9, 1],
      ["2.2.1", "Electrical external service connections", 3.75, 3.75, 3.75, 3.75, 3.75, 1],
      ["2.2.2", "Civil external service connections", 1.25, 1.25, 1.25, 1.25, 1.25, 1],
      ["2.2.3", "Local body approvals including tree cutting etc.", 1.25, 1.25, 1.25, 1.25, 1.25, 1],
      ["2.3", "Internal electric installations", 12.5, 12.5, 12.5, 12.5, 12.5, 1],
      ["2.4.1", "Extra for power wiring and plugs", 4, 4, 4, 4, 4, 0],
      ["2.4.2", "Extra for lightning conductors", 0.25, 0.25, 0.25, 0.25, null, 0],
      ["2.4.3", "Extra for telephone conduits", 0.25, 0.25, 0.25, 0.25, null, 0],
      ["2.4.4", "Third party quality assurance (only if the client wants it)", 1, 1, 1, 1, 1, 0],
      ["2.4.5", "Consultancy for design and planning, if out-sourced (only if the client wants it)", 1, 1, 1, 1, 1, 0]
    ],
    hstCommon: 8, /* 2.1 for hostels with common toilets (12% with attached toilets) */
    /* 3.0 lifts: [code, label, price ₹, extra per additional floor ₹] */
    lifts: [
      ["3.1.1", "Passenger lift, 8 persons, 1.0 m/s, G+4", 1724000, 99860], ["3.1.2", "Passenger lift, 8 persons, 1.5 m/s, G+5", 1939000, 99860],
      ["3.1.3", "Passenger lift, 13 persons, 1.0 m/s, G+4", 1939000, 99860], ["3.1.4", "Passenger lift, 13 persons, 1.5 m/s, G+5", 2155000, 122050],
      ["3.1.5", "Passenger lift, 16 persons, 1.0 m/s, G+4", 2585000, 122050], ["3.1.6", "Passenger lift, 16 persons, 1.5 m/s, G+5", 2801000, 122050],
      ["3.1.7", "Passenger lift, 16 persons, 2.5 m/s, G+12", 7541000, 122050],
      ["3.2.1", "Bed lift, 20 persons, 0.75 m/s, G+4", 2585000, 122050], ["3.2.2", "Bed lift, 20 persons, 1.5 m/s, G+5", 2909000, 122050], ["3.2.3", "Bed lift, 20 persons, 2.5 m/s, G+12", 8079000, 122050],
      ["3.3.1", "Goods lift (2 speed), 1 tonne, 0.5 m/s, G+4", 2801000, 94310], ["3.3.2", "Goods lift (2 speed), 2 tonne, 0.5 m/s, G+4", 3555000, 94310], ["3.3.3", "Goods lift (2 speed), 3 tonne, 0.25 m/s, G+4", 4417000, 110950]
    ],
    /* 4.0 tanks, 5.0 development of site, 6.0 specialised E&M: [code, label, unit, rate ₹, section] */
    q: [
      ["4.1", "RCC overhead tank without independent staging", "litre", 23, 4], ["4.2", "RCC overhead tank, staging up to 20 m", "litre", 34, 4],
      ["4.3", "RCC overhead tank, staging above 20 m up to 30 m", "litre", 40, 4], ["4.4", "RCC overhead tank, staging above 30 m up to 40 m", "litre", 46, 4],
      ["4.5", "RCC underground sump", "litre", 23, 4],
      ["5.1", "Levelling", "sqm", 340, 5], ["5.2.1", "Internal road with WBM and bituminous top", "sqm", 1930, 5], ["5.2.2", "Internal road with WMM and bituminous top", "sqm", 2100, 5],
      ["5.2.3", "Cement concrete pavement with vacuum dewatered concrete", "sqm", 2320, 5], ["5.2.4", "Footpath: PCC base, 60 mm paver blocks, kerb stone edging", "sqm", 2960, 5],
      ["5.3", "External sewerage", "metre", 3810, 5], ["5.4.1", "Filtered water supply: distribution lines up to 100 mm dia", "metre", 1930, 5],
      ["5.4.2", "Filtered water supply: peripheral grid, 150 to 300 mm dia pipes", "metre", 4100, 5], ["5.4.3", "Unfiltered water supply distribution lines", "metre", 1510, 5],
      ["5.5", "Storm water drains", "metre", 10150, 5], ["5.6", "Rain water harvesting (RWH)", "metre", 3810, 5], ["5.7", "Trenches for services", "metre", 7280, 5],
      ["5.8.1", "Boundary wall 1.5 m + 0.6 m MS grill, with gates: brickwork with RCC columns and plinth beam", "metre", 10870, 5],
      ["5.8.2", "Boundary wall 1.5 m + 0.6 m MS grill, with gates: precast RCC posts and wall panels", "metre", 9160, 5],
      ["5.9.1", "Horticulture: 300 mm earth filling, grassing, trees, shrubs, potted plants", "sqm", 312, 5], ["5.9.2", "Vertical plantation (on vertical gardening area, frame work not included)", "sqm", 7302, 5],
      ["6.1.1", "33 kV receiving substation with 33 kV / 11 kV HT cabling", "kVA", 3800, 6], ["6.2.1", "Substation equipment, 33/0.433 kV or 11/0.433 kV, with LT cabling to buildings", "kVA", 9000, 6],
      ["6.3.1", "Silent DG sets with AMF panel, cabling, exhaust and civil works", "kVA", 11560, 6], ["6.3.2", "Extra for synchronising panels", "kVA", 1070, 6],
      ["6.4.1", "Online 3 phase UPS with 30 minutes back-up", "kVA", 21290, 6], ["6.4.2", "UPS: add for every additional 30 minutes back-up", "kVA", 9580, 6],
      ["6.5.1", "Energy efficient central AC plant including low side works", "TR", 90380, 6], ["6.5.2", "Extra for stand-by chilling units, high side", "TR", 40860, 6],
      ["6.6.1", "VRV / VRF AC system", "HP", 58480, 6], ["6.7.1", "Precision air conditioning system", "TR", 110000, 6],
      ["6.8.1", "Grid interactive roof top solar PV system including space frame", "kWp", 58480, 6], ["6.9.1", "Solar water heating system (rate per 100 litre: enter capacity ÷ 100)", "100 litre", 23920, 6],
      ["6.10.1", "IP based CCTV, indoors (on total plinth area)", "sqm", 210, 6], ["6.10.2", "CCTV, external surveillance (on plot area minus ground floor plinth area)", "sqm", 210, 6],
      ["6.11.1", "Access control system (on plinth area of the high security area)", "sqm", 220, 6],
      ["6.12.1", "Integrated building management system, up to 10,000 sqm (on total plinth area)", "sqm", 430, 6], ["6.12.2", "IBMS: add extra for built up area above 10,000 sqm (on total plinth area)", "sqm", 130, 6],
      ["6.13.1", "Hydro pneumatic water supply system", "LPM", 1640, 6], ["6.14.1", "Lighting automation with occupancy sensors", "sqm", 220, 6],
      ["6.15.1", "Residential colony: intercom system (plinth area excluding service / common areas)", "sqm", 320, 6], ["6.15.2", "Residential colony: CCTV system (plinth area excluding service / common areas)", "sqm", 320, 6],
      ["6.16.1", "LAN system (plinth area excluding service / common areas)", "sqm", 560, 6], ["6.17.1", "IP based EPABX system (plinth area excluding service / common areas)", "sqm", 580, 6],
      ["6.18", "Conference hall audio visual system (on carpet area of the hall)", "sqm", 11890, 6], ["6.19.1", "LED street / compound / landscape lighting (on total plot area, plots over 1 acre)", "sqm", 160, 6],
      ["6.20.1", "STP / ETP plant, size up to 50 KLD", "KLD", 75000, 6], ["6.20.2", "STP / ETP: add for every KLD above 50 and up to 100 KLD", "KLD", 60000, 6], ["6.20.3", "STP / ETP: add for every KLD above 100 KLD", "KLD", 50000, 6],
      ["6.21.1", "Driver face and automatic number plate recording system", "set", 770890, 6], ["6.22.1", "Baggage scanner, small", "unit", 2259510, 6], ["6.22.2", "Baggage scanner, big", "unit", 3721550, 6],
      ["6.23.1", "Door frame metal detector, 20 zone or above", "set", 372160, 6], ["6.25.1", "Modular operation theatre, stainless steel technology (50 sqm OT)", "OT", 7200000, 6],
      ["6.25.2", "Modular operation theatre, SMS technology (50 sqm OT)", "OT", 10500000, 6], ["6.26.1", "Electromechanical boom barrier up to 6 m", "each", 125000, 6],
      ["6.27.1", "Sensor based car parking system (based on at least 250 cars)", "car", 10000, 6], ["6.28.1", "Illuminated signages (on total plinth area)", "sqm", 22, 6],
      ["6.29", "Motorised steel gate up to 6 m wide", "gate", 500000, 6]
    ],
    /* note 3: development works as % of building cost, when 5.1 to 5.7 cannot be measured */
    devPct: [["c", "Compact site: one large building, or a cluster of high rise blocks (over 12 storeys)", 4.5], ["s", "Semi compact site: a few mid rise blocks (6 to 12 storeys) in a gated compound", 6], ["l", "Large site: scattered low rise buildings (up to 4 storeys)", 7.5]]
  };
  EP.PAR = { par23: P23 };
  EP.PAR_TYPES = TYPES;
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function rs(v) { return Math.round(v); }
  function steps(d) { return d > 1e-6 ? Math.ceil((d - 1e-6) / 0.3) : 0; }
  var uid = 0;
  EP.parNew = function () { return { ed: "par23", ci: 100, ciE: 100, cont: 3, dep: 0, oth: 0, othD: "", devMode: "q", q: {}, lf: {}, rates: {}, blocks: [EP.parBlock("Main building")] }; };
  EP.parBlock = function (name) { return { id: "b" + Date.now().toString(36) + (++uid), name: name || "Building", type: "off", str: "rcc", gf: "", uf: "", n: 1, fh: "", plinth: "", fdn: "", later: false, ftype: "n", pile: "", heavy: "", bsA: "", bsH: "", bsV: false, ff: "", fa: "", stA: "", stH: "", toilets: "a", svc: {} }; };
  /* rate of a key, with the user's override */
  EP.parRate = function (par, key) { var B = EP.PAR[par.ed] || P23, o = par.rates && par.rates[key]; if (o != null && o !== "" && isFinite(+o)) return +o; if (key.indexOf("|") > 0) { var k = key.split("|"); return (B.bld[k[0]] || {})[k[1]] || 0; } if (B.r[key] != null) return B.r[key]; var i, a; for (i = 0; i < B.q.length; i++) if (B.q[i][0] === key) return B.q[i][3]; for (i = 0; i < B.lifts.length; i++) { a = B.lifts[i]; if (a[0] === key) return a[2]; if (a[0] + "x" === key) return a[3]; } return 0; };
  EP.parSvcPct = function (par, b, s) { var B = EP.PAR[par.ed] || P23, o = par.rates && par.rates[s[0] + "|" + b.type + (s[0] === "2.1" && b.type === "hst" && b.toilets === "c" ? "c" : "")]; if (o != null && o !== "" && isFinite(+o)) return +o; var i = ["off", "hos", "sch", "hst", "qtr"].indexOf(b.type); if (s[0] === "2.1" && b.type === "hst" && b.toilets === "c") return B.hstCommon; return s[2 + i]; };
  EP.parSvcOn = function (b, s) { var v = b.svc && b.svc[s[0]]; return v == null ? !!s[7] : !!v; };
  /* full calculation → sections of lines {c, d, q, u, r, a} */
  EP.parCalc = function (par) {
    var B = EP.PAR[par.ed] || P23, R = function (k) { return EP.parRate(par, k); }, out = { blocks: [], s1: 0, s2: 0, s3: 0, s4: 0, s5: 0, s6: 0, area: 0 };
    function L(arr, c, d, q, u, r) { var a = rs(q * r); arr.push({ c: c, d: d, q: q, u: u, r: r, a: a }); return a; }
    (par.blocks || []).forEach(function (b) {
      var res = b.type === "hst" || b.type === "qtr", nh = res ? 3 : 3.6, n = Math.max(1, Math.round(num(b.n)) || 1), gf = num(b.gf), uf = b.uf === "" || b.uf == null ? gf : num(b.uf);
      var tot = gf + (n - 1) * uf, code = B.bld[b.str][res ? "c30" : "c36"], lines = [], base = 0, ex = 0, i;
      var tname = TYPES.filter(function (t) { return t[0] === b.type; })[0][1];
      base += L(lines, code, (b.str === "rcc" ? "RCC framed structure" : "Composite (partly load bearing, partly RCC framed) structure") + ", up to six storeys, floor height " + nh.toFixed(2) + " m — " + tname + (n > 1 ? " (" + n + " storeys)" : ""), tot, "sqm", R(b.str + "|" + b.type));
      for (i = 7; i <= n; i += 6) { var set = Math.floor((i - 7) / 6) + 1, fl = Math.min(n, i + 5) - i + 1; base += L(lines, "1.3.1", "Extra for storeys " + i + " to " + Math.min(n, i + 5) + " (" + set + " × rate of a set of six additional storeys)", fl * uf, "sqm", R("1.3.1") * set); }
      var fh = num(b.fh); if (fh && Math.abs(fh - nh) > 1e-6) { var st = steps(Math.abs(fh - nh)), sg = fh > nh ? 1 : -1; base += L(lines, "1.3.2", (sg > 0 ? "Extra for additional" : "Deduct for less") + " floor height: " + fh + " m against " + nh.toFixed(2) + " m (" + st + " × 0.3 m)", tot, "sqm", sg * st * R("1.3.2")); }
      var pl = num(b.plinth); if (pl > 0.6) base += L(lines, "1.3.3", "Extra for higher plinth: " + pl + " m against 0.60 m (" + steps(pl - 0.6) + " × 0.3 m), on ground floor area", gf, "sqm", steps(pl - 0.6) * R("1.3.3"));
      var fd = num(b.fdn); if (fd > 1.2) ex += L(lines, "1.3.4", "Extra for deeper foundation: " + fd + " m against 1.20 m (" + steps(fd - 1.2) + " × 0.3 m), on ground floor area", gf, "sqm", steps(fd - 1.2) * R("1.3.4"));
      if (b.later) ex += L(lines, "1.3.5", "Stronger foundation to take one more floor later, on ground floor area", gf, "sqm", R(b.str === "rcc" ? "1.3.5r" : "1.3.5c"));
      if (b.ftype === "r") ex += L(lines, "1.3.6", "RCC raft foundation, on ground floor area", gf, "sqm", R("1.3.6"));
      if (b.ftype === "p") { ex += L(lines, "1.3.7", "Pile foundation up to 15 m depth, on ground floor area", gf, "sqm", R("1.3.7")); var pd = num(b.pile); if (pd > 15) ex += L(lines, "1.3.8", "Deeper pile foundation: " + pd + " m against 15 m (" + Math.ceil(pd - 15 - 1e-6) + " × 1.0 m), on ground floor area", gf, "sqm", Math.ceil(pd - 15 - 1e-6) * R("1.3.8")); }
      if (num(b.heavy) > 0) ex += L(lines, "1.3.9", "Stronger structural members for heavy load, above 500 up to 1000 kg per sqm", num(b.heavy), "sqm", R("1.3.9"));
      var bsA = num(b.bsA); if (bsA > 0) { base += L(lines, "1.4.1", "Basement floor, height up to 3.35 m, including water proofing (raft base not included)", bsA, "sqm", R("1.4.1")); var bh = num(b.bsH); if (bh && Math.abs(bh - 3.35) > 1e-6) { var bst = steps(Math.abs(bh - 3.35)), bsg = bh > 3.35 ? 1 : -1; base += L(lines, "1.4.2", (bsg > 0 ? "Add" : "Deduct") + " for basement height " + bh + " m against 3.35 m (" + bst + " × 0.3 m)", bsA, "sqm", bsg * bst * R("1.4.2")); } }
      var ffA = tot + bsA;
      if (b.ff) ex += L(lines, b.ff, "Fire fighting: " + ({ "1.5.1": "downcomer system", "1.5.2": "wet riser system", "1.5.3": "wet riser and sprinkler system" })[b.ff], ffA, "sqm", R(b.ff));
      if (b.fa) ex += L(lines, b.fa, "Fire alarm system: " + (b.fa === "1.6.1" ? "manual" : "automatic"), ffA, "sqm", R(b.fa));
      if (b.bsV && bsA > 0) base += L(lines, "1.7", "Pressurised mechanical ventilation of basement", bsA, "sqm", R("1.7"));
      var stA = num(b.stA); if (stA > 0) { base += L(lines, "1.8.1", "Stilt portion, floor height up to 3.60 m, on stilt area", stA, "sqm", R("1.8.1")); var sh = num(b.stH); if (sh > 3.6) base += L(lines, "1.8.2", "Extra for stilt height " + sh + " m against 3.60 m (" + steps(sh - 3.6) + " × 0.3 m)", stA, "sqm", steps(sh - 3.6) * R("1.8.2")); }
      var svc = [], sv = 0;
      B.svc.forEach(function (s) { if (!EP.parSvcOn(b, s)) return; var p = EP.parSvcPct(par, b, s); if (p == null) return; var a = rs(base * p / 100); svc.push({ c: s[0], d: s[1] + (s[0] === "2.1" && b.type === "hst" ? (b.toilets === "c" ? " (common toilets)" : " (attached toilets)") : ""), q: p, u: "%", r: base, a: a, pct: true }); sv += a; });
      out.blocks.push({ id: b.id, name: b.name, lines: lines, svc: svc, base: base, cost: base + ex, sv: sv, area: tot, gf: gf });
      out.s1 += base + ex; out.s2 += sv; out.area += tot;
    });
    out.lifts = []; B.lifts.forEach(function (l) { var n = num((par.q || {})[l[0]]); if (n <= 0) return; out.s3 += L(out.lifts, l[0], l[1], n, "No.", R(l[0])); var x = num((par.lf || {})[l[0]]); if (x > 0) out.s3 += L(out.lifts, l[0], "Extra for additional floors of the above lift (" + n + " lift × " + x + " floors)", n * x, "floor", R(l[0] + "x")); });
    out.tanks = []; out.dev = []; out.em = [];
    var pctOn = par.devMode && par.devMode !== "q" && par.devMode !== "b", skip = { "5.1": 1, "5.2.1": 1, "5.2.2": 1, "5.2.3": 1, "5.2.4": 1, "5.3": 1, "5.4.1": 1, "5.4.2": 1, "5.4.3": 1, "5.5": 1, "5.6": 1, "5.7": 1 };
    if (pctOn) { var dp = B.devPct.filter(function (x) { return x[0] === par.devMode; })[0]; if (dp) { var da = rs(out.s1 * dp[2] / 100); out.dev.push({ c: "Note 3", d: "Development of site (in place of items 5.1 to 5.7) — " + dp[1], q: dp[2], u: "%", r: out.s1, a: da, pct: true }); out.s5 += da; } }
    B.q.forEach(function (x) { var n = num((par.q || {})[x[0]]); if (n <= 0) return; if (x[4] === 5 && pctOn && skip[x[0]]) return; var arr = x[4] === 4 ? out.tanks : x[4] === 5 ? out.dev : out.em, a = L(arr, x[0], x[1], n, x[2], R(x[0])); out["s" + x[4]] += a; });
    out.civ = out.s1 + out.s2 + out.s4 + out.s5; out.elm = out.s3 + out.s6;
    var ci = num(par.ci) || 100, ciE = num(par.ciE) || 100;
    out.ci = ci; out.ciE = ciE; out.civI = rs(out.civ * ci / 100); out.elmI = rs(out.elm * ciE / 100);
    out.sub = out.civI + out.elmI;
    out.cont = rs(out.sub * num(par.cont) / 100); out.dep = rs((out.sub + out.cont) * num(par.dep) / 100); out.oth = rs(num(par.oth));
    out.total = out.sub + out.cont + out.dep + out.oth;
    out.perSqm = out.area > 0 ? out.total / out.area : 0;
    return out;
  };
  /* flat abstract rows for print / Excel: {h} heading, {t, a} total, or a line */
  EP.parRows = function (par) {
    var C = EP.parCalc(par), B = EP.PAR[par.ed] || P23, rows = [];
    C.blocks.forEach(function (b) {
      rows.push({ h: "1.0  Building cost — " + b.name + " (plinth area " + b.area.toFixed(2) + " sqm)" }); b.lines.forEach(function (l) { rows.push(l); }); rows.push({ t: "Building cost — " + b.name, a: b.cost });
      if (b.svc.length) { rows.push({ h: "2.0  Services — " + b.name + " (% of building cost ₹" + b.base.toLocaleString("en-IN") + ", items 1.3.4 to 1.3.9, 1.5 and 1.6 left out as per the book)" }); b.svc.forEach(function (l) { rows.push(l); }); rows.push({ t: "Services — " + b.name, a: b.sv }); }
    });
    [["3.0  Lifts", C.lifts, C.s3], ["4.0  RCC water tanks", C.tanks, C.s4], ["5.0  Development of site", C.dev, C.s5], ["6.0  Specialised E&M works", C.em, C.s6]].forEach(function (s) { if (!s[1].length) return; rows.push({ h: s[0] }); s[1].forEach(function (l) { rows.push(l); }); rows.push({ t: "Total of " + s[0].replace(/^[\d.]+\s+/, ""), a: s[2] }); });
    rows.push({ h: "Summary" });
    rows.push({ t: "A. Building, services, tanks and development (1, 2, 4, 5) at " + B.name.replace("CPWD ", "") + " rates", a: C.civ });
    rows.push({ t: "B. Cost index " + C.ci + " on A (base 100 as on " + B.date + ")", a: C.civI });
    if (C.elm) { rows.push({ t: "C. Lifts and specialised E&M works (3, 6) at book rates", a: C.elm }); rows.push({ t: "D. Cost index " + C.ciE + " on C", a: C.elmI }); }
    if (C.cont) rows.push({ t: "Contingencies @ " + num(par.cont) + "%", a: C.cont });
    if (C.dep) rows.push({ t: "Departmental / agency charges @ " + num(par.dep) + "%", a: C.dep });
    if (C.oth) rows.push({ t: par.othD || "Other provision (lump sum)", a: C.oth });
    rows.push({ t: "TOTAL PRELIMINARY ESTIMATE", a: C.total, g: true });
    return { rows: rows, C: C, B: B };
  };
})();
