/* Estimate Pro — "Plinth area estimate" tab: CPWD preliminary estimate by plinth area rates, kept inside the project (doc.par) */
(function () {
  "use strict";
  var EP = window.EP, S = EP.S, U = EP.ui, esc = U.esc, inr = U.inr;
  function E() { return U.est; }
  function par() { var d = E().doc(); return d ? d.par : null; }
  function dis() { return E().ro() ? " disabled" : ""; }
  function inp(f, v, w, ph, typ) { return "<input class='in' data-parf='" + esc(f) + "' value='" + esc(v == null ? "" : v) + "' style='width:" + (w || 90) + "px;text-align:" + (typ === "t" ? "left" : "right") + "'" + (typ === "t" ? "" : " inputmode='decimal'") + (ph ? " placeholder='" + esc(ph) + "'" : "") + dis() + ">"; }
  function sel(f, v, opts) { return "<select class='in' data-parf='" + esc(f) + "'" + dis() + ">" + opts.map(function (o) { return "<option value='" + esc(o[0]) + "'" + (String(v || "") === String(o[0]) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>"; }
  function chk(f, on, label) { return "<label style='display:inline-flex;gap:6px;align-items:center'><input type='checkbox' data-parf='" + esc(f) + "'" + (on ? " checked" : "") + dis() + "> " + label + "</label>"; }
  function fld(label, html, hint) { return "<div class='parf'><div class='lbl'>" + label + "</div>" + html + (hint ? "<div class='parh'>" + hint + "</div>" : "") + "</div>"; }
  function rateIn(p, key) { var o = p.rates && p.rates[key], base = EP.parRate({ ed: p.ed, rates: {} }, key); return "<input class='in' data-parf='r:" + esc(key) + "' value='" + esc(o != null && o !== "" ? o : base) + "' style='width:96px;text-align:right" + (o != null && o !== "" && +o !== base ? ";border-color:#e08a00' title='Book rate " + base + "'" : "'") + " inputmode='decimal'" + dis() + ">"; }
  var CSS = "<style>.parf{display:flex;flex-direction:column;gap:3px;min-width:0}.parh{font-size:11px;opacity:.7}.parg .parh{max-width:230px}.parg{display:flex;flex-wrap:wrap;gap:12px 16px;align-items:flex-start}.part{width:100%;border-collapse:collapse;font-size:13px}.part td,.part th{border:1px solid var(--line);padding:5px 7px;vertical-align:top}.part th{text-align:left;background:rgba(127,127,127,.12)}.part .r{text-align:right;white-space:nowrap}.part tr.h td{font-weight:700;background:rgba(127,127,127,.08)}.part tr.t td{font-weight:700}.part tr.g td{font-weight:800;font-size:15px}.parb{padding:14px;margin:10px 0}.parb h3{margin:0 0 10px}.parq summary{cursor:pointer;font-weight:700;padding:6px 0}</style>";

  function blockView(p, b, C) {
    var B = EP.PAR[p.ed], res = b.type === "hst" || b.type === "qtr", nh = res ? "3.00" : "3.60", cb = C.blocks.filter(function (x) { return x.id === b.id; })[0] || { area: 0, cost: 0, sv: 0 }, k = "b:" + b.id + ":";
    var h = "<div class='panel parb'><div class='row' style='gap:10px;align-items:center;margin-bottom:10px'>" + inp(k + "name", b.name, 260, "Name of building / block", "t") + "<div class='grow'></div><b>Plinth area " + cb.area.toFixed(2) + " sqm · ₹" + inr(cb.cost + cb.sv) + "</b>" + (p.blocks.length > 1 && !E().ro() ? "<button type='button' class='btn ghost sm' data-parb='delblock:" + esc(b.id) + "'>Remove</button>" : "") + "</div>";
    h += "<div class='parg'>" +
      fld("Type of building", sel(k + "type", b.type, EP.PAR_TYPES)) +
      fld("Structure", sel(k + "str", b.str, [["rcc", "RCC framed"], ["comp", "Composite (part load bearing)"]])) +
      fld("Book rate ₹ / sqm", rateIn(p, b.str + "|" + b.type), "Item " + B.bld[b.str][res ? "c30" : "c36"] + ", floor height " + nh + " m") +
      fld("Ground floor plinth area (sqm)", inp(k + "gf", b.gf, 110)) +
      fld("No. of storeys", inp(k + "n", b.n, 70), "Above ground, including ground floor") +
      fld("Each upper floor (sqm)", inp(k + "uf", b.uf, 110, "same as ground"), "Leave blank if same as ground floor") +
      (b.type === "hst" ? fld("Hostel toilets", sel(k + "toilets", b.toilets, [["a", "Attached (12%)"], ["c", "Common (8%)"]])) : "") + "</div>";
    h += "<details class='parq'" + (S.parOpen && S.parOpen[b.id] ? " open" : "") + " data-pard='" + esc(b.id) + "'><summary>Extras (1.3 to 1.8): floor height, plinth, foundation, basement, fire fighting, stilt</summary><div class='parg' style='margin:8px 0'>" +
      fld("Floor height (m)", inp(k + "fh", b.fh, 80, nh), "1.3.2 — every 0.3 m more or less than " + nh + " m") +
      fld("Plinth height (m)", inp(k + "plinth", b.plinth, 80, "0.60"), "1.3.3 — every 0.3 m above 0.60 m") +
      fld("Foundation depth (m)", inp(k + "fdn", b.fdn, 80, "1.20"), "1.3.4 — every 0.3 m below 1.20 m") +
      fld("Foundation type", sel(k + "ftype", b.ftype, [["n", "Normal (in the basic rate)"], ["r", "RCC raft (1.3.6)"], ["p", "Pile (1.3.7)"]])) +
      (b.ftype === "p" ? fld("Pile depth (m)", inp(k + "pile", b.pile, 80, "15"), "1.3.8 — every 1 m below 15 m") : "") +
      fld("&nbsp;", chk(k + "later", b.later, "Foundation for one more floor later (1.3.5)")) +
      fld("Heavy load area (sqm)", inp(k + "heavy", b.heavy, 100), "1.3.9 — floors for 500 to 1000 kg per sqm") +
      fld("Basement area (sqm)", inp(k + "bsA", b.bsA, 100), "1.4.1") +
      fld("Basement height (m)", inp(k + "bsH", b.bsH, 80, "3.35"), "1.4.2 — every 0.3 m more or less") +
      fld("&nbsp;", chk(k + "bsV", b.bsV, "Basement mechanical ventilation (1.7)")) +
      fld("Fire fighting", sel(k + "ff", b.ff, [["", "None"], ["1.5.1", "Downcomer system"], ["1.5.2", "Wet riser system"], ["1.5.3", "Wet riser and sprinklers"]]), "On plinth area + basement") +
      fld("Fire alarm", sel(k + "fa", b.fa, [["", "None"], ["1.6.1", "Manual"], ["1.6.2", "Automatic"]])) +
      fld("Stilt area (sqm)", inp(k + "stA", b.stA, 100), "1.8.1") +
      fld("Stilt height (m)", inp(k + "stH", b.stH, 80, "3.60"), "1.8.2 — every 0.3 m above 3.60 m") + "</div></details>";
    h += "<details class='parq'" + (S.parOpen && S.parOpen["s" + b.id] ? " open" : "") + " data-pard='s" + esc(b.id) + "'><summary>Services (2.0), % of building cost</summary><div style='display:flex;flex-direction:column;gap:6px;margin:8px 0'>" +
      B.svc.map(function (s) { var pc = EP.parSvcPct(p, b, s); if (pc == null) return ""; return "<div>" + chk("s:" + b.id + ":" + s[0], EP.parSvcOn(b, s), "<b>" + s[0] + "</b> " + esc(s[1]) + " — " + pc + "%") + "</div>"; }).join("") + "</div></details>";
    return h + "</div>";
  }
  function qtyTable(p, title, rows, lifts, open) {
    var n = rows.filter(function (x) { return +(p.q || {})[x[0]] > 0; }).length;
    var h = "<details class='parq'" + (open ? " open" : "") + " data-pard='" + esc(title) + "'><summary>" + esc(title) + (n ? " — " + n + " taken" : "") + "</summary><table class='part'><tr><th style='width:60px'>Item</th><th>Description</th><th style='width:90px'>Qty</th><th style='width:70px'>Unit</th>" + (lifts ? "<th style='width:90px'>Extra floors per lift</th>" : "") + "<th style='width:110px'>Rate ₹</th>" + (lifts ? "<th style='width:110px'>Per extra floor ₹</th>" : "") + "</tr>";
    rows.forEach(function (x) { h += "<tr><td>" + x[0] + "</td><td>" + esc(x[1]) + "</td><td>" + inp("q:" + x[0], (p.q || {})[x[0]], 80) + "</td><td>" + (lifts ? "No." : esc(x[2])) + "</td>" + (lifts ? "<td>" + inp("lf:" + x[0], (p.lf || {})[x[0]], 70) + "</td>" : "") + "<td>" + rateIn(p, x[0]) + "</td>" + (lifts ? "<td>" + rateIn(p, x[0] + "x") + "</td>" : "") + "</tr>"; });
    return h + "</table></details>";
  }
  /* abstract lines, each with the cost index it takes (1, 2, 4, 5: civil index; 3, 6: E&M index) */
  function parLines(p) {
    var R = EP.parRows(p), C = R.C, sec = "", out = [];
    R.rows.forEach(function (x) { if (x.h) sec = x.h.charAt(0); else if (!x.t) out.push(Object.assign({ ci: sec === "3" || sec === "6" ? C.ciE : C.ci, sec: sec }, x)); });
    return out;
  }
  function absTable(p, act) {
    var R = EP.parRows(p), n = act ? 7 : 6, li = 0, h = "<table class='part'><tr><th style='width:64px'>Item</th><th>Description</th><th class='r' style='width:100px'>Qty / %</th><th style='width:60px'>Unit</th><th class='r' style='width:110px'>Rate ₹</th><th class='r' style='width:130px'>Amount ₹</th>" + (act ? "<th style='width:96px'>Detailed estimate</th>" : "") + "</tr>";
    R.rows.forEach(function (x) {
      if (x.h) h += "<tr class='h'><td colspan='" + n + "'>" + esc(x.h) + "</td></tr>";
      else if (x.t) h += "<tr class='" + (x.g ? "g" : "t") + "'><td colspan='5' class='r'>" + esc(x.t) + "</td><td class='r'>" + inr(x.a) + "</td>" + (act ? "<td></td>" : "") + "</tr>";
      else h += "<tr><td>" + esc(x.c) + "</td><td>" + esc(x.d) + "</td><td class='r'>" + (x.pct ? x.q + "%" : (+x.q).toFixed(2)) + "</td><td>" + (x.pct ? "of ₹" : esc(x.u)) + "</td><td class='r'>" + inr(x.r) + "</td><td class='r'>" + inr(x.a) + "</td>" +
        (act ? "<td><button type='button' class='btn ghost sm' data-parb='toest:" + (li++) + "' title='Add this line to the detailed estimate, in the part that is open. Its rate already includes GST (note 1 of the book), so no GST is added on it.'>+ Add to estimate</button></td>" : "") + "</tr>";
    });
    return h + "</table>";
  }
  /* one plinth-area line → a Non-SOR item of the detailed estimate; the rate includes GST, so it is kept out of the GST line */
  function toEstimate(d, i) {
    var L = parLines(d.par)[i]; if (!L) return;
    var B = EP.PAR[d.par.ed] || {}, ci = +L.ci || 100, pct = !!L.pct, base = pct ? L.a : L.r, rate = EP.r2(base * ci / 100), qty = pct ? 1 : EP.r3(+L.q || 0);
    var desc = "CPWD " + (B.name || "Plinth Area Rates").replace(/^CPWD\s+/, "") + ", item " + L.c + ": " + L.d + (pct ? " — " + L.q + "% of ₹" + inr(L.r) : "");
    var src = (B.name || "CPWD Plinth Area Rates") + " item " + L.c + (pct ? " (" + L.q + "% of ₹" + inr(L.r) + ")" : " @ ₹" + inr(L.r) + " per " + (L.u || "unit")) + (ci !== 100 ? " × cost index " + ci + "/100" : "") +
      " — rate includes CP & OH, GST and labour welfare cess (note 1 of the book), no GST added";
    var xid = EP.uid(), part = E().curPart();
    E().change(function (dd) { dd.items.push({ id: xid, part: part, b: "x", x: { desc: desc, unit: pct ? "job" : (L.u || ""), sor: String(rate), an: "", src: src, gstIn: true, par: { c: L.c, ed: dd.par.ed } }, q: String(qty), rem: "", meas: [] }); });
    var pn = ((d.parts || []).filter(function (p) { return p.id === part; })[0] || {}).name || "the open part";
    U.toast("Added to " + pn + ": item " + L.c + " — " + (pct ? "1 job" : qty + " " + (L.u || "")) + " @ ₹" + inr(rate) + " (GST already in the rate)");
  }
  U.parView = function (d) {
    var p = d.par, h = CSS;
    if (!p) return h + "<div class='panel parb'><h3>Preliminary estimate by CPWD Plinth Area Rates</h3><p>Work out the cost of a building from its plinth area, without item-wise measurement — for administrative approval and budget. It is kept in this same project, next to the detailed estimate, so both amounts can be compared.</p><p class='parh' style='max-width:none'>Rate book: CPWD Plinth Area Rates 2023 (rates as on 01.04.2023). The book's rates already include contractor's profit and overheads, GST and labour welfare cess.</p>" + (E().ro() ? "" : "<button type='button' class='btn pri' data-parb='start'>Start plinth area estimate</button>") + "</div>";
    var B = EP.PAR[p.ed], C = EP.parCalc(p), T = EP.totals(d), o = S.parOpen || {};
    h += "<div class='stats'><div class='stat'><div class='lbl'>Plinth area estimate</div><div class='v'>₹" + inr(C.total) + "</div></div><div class='stat'><div class='lbl'>Total plinth area</div><div class='v'>" + C.area.toFixed(2) + " sqm</div></div><div class='stat'><div class='lbl'>Cost per sqm</div><div class='v'>₹" + inr(Math.round(C.perSqm)) + "</div></div><div class='stat'><div class='lbl'>Detailed estimate (updated, with GST)</div><div class='v'>₹" + inr(T.aT) + (T.aT > 0 && C.total > 0 ? " <span style='font-size:12px;opacity:.75'>(" + (T.aT >= C.total ? "+" : "") + ((T.aT - C.total) / C.total * 100).toFixed(1) + "%)</span>" : "") + "</div></div></div>";
    h += "<div class='ds-msg' style='margin:8px 0'>Rate book: <b>" + esc(B.name) + "</b>, rates as on " + B.date + " (base 100). Rates include contractor's profit and overheads, GST and labour welfare cess, so GST is not added again. A changed rate shows an orange border.</div>";
    p.blocks.forEach(function (b) { h += blockView(p, b, C); });
    if (!E().ro()) h += "<button type='button' class='btn sec sm' data-parb='addblock'>+ Add another building / block</button>";
    h += "<div class='panel parb'>" + qtyTable(p, "3.0 Lifts", B.lifts, true, o["3.0 Lifts"]) +
      qtyTable(p, "4.0 RCC water tanks", B.q.filter(function (x) { return x[4] === 4; }), false, o["4.0 RCC water tanks"]) +
      "<div style='margin:8px 0'>" + fld("Development of site (5.1 to 5.7)", sel("g:devMode", p.devMode, [["q", "By quantities (items below)"]].concat(B.devPct.map(function (x) { return [x[0], x[2] + "% of building cost — " + x[1]]; }))), "Note 3 of the book: use a percentage when areas and lengths cannot be worked out yet. Boundary wall and horticulture (5.8, 5.9) are always by quantity.") + "</div>" +
      qtyTable(p, "5.0 Development of site", B.q.filter(function (x) { return x[4] === 5; }), false, o["5.0 Development of site"]) +
      qtyTable(p, "6.0 Specialised E&M works", B.q.filter(function (x) { return x[4] === 6; }), false, o["6.0 Specialised E&M works"]) + "</div>";
    h += "<div class='panel parb'><h3>Cost index and additions</h3><div class='parg'>" +
      fld("Cost index — building, services, development", inp("g:ci", p.ci, 80), "Your place's building cost index over PAR 2023 (base 100 as on " + B.date + "). 100 = book rates.") +
      fld("Cost index — lifts and E&M", inp("g:ciE", p.ciE, 80), "Keep 100 if these are taken at book / market rates.") +
      fld("Contingencies %", inp("g:cont", p.cont, 70)) + fld("Departmental / agency charges %", inp("g:dep", p.dep, 70), "On cost + contingencies") +
      fld("Other provision ₹ (lump sum)", inp("g:oth", p.oth, 120)) + fld("Its description", inp("g:othD", p.othD, 240, "Other provision (lump sum)", "t")) + "</div></div>";
    h += "<div class='panel parb'><div class='row' style='gap:8px;align-items:center;margin-bottom:8px'><h3 style='margin:0' class='grow'>Abstract of preliminary estimate</h3><button type='button' class='btn sec sm' data-parb='print'>Print / PDF</button><button type='button' class='btn sec sm' data-parb='xlsx'>Excel</button></div>" + absTable(p, !E().ro()) + "</div>";
    if (!E().ro()) h += "<button type='button' class='btn ghost sm' data-parb='clear'>Remove the plinth area estimate from this project</button>";
    return h;
  };
  function setField(p, f, v, t) {
    var a = f.split(":"), b;
    if (a[0] === "g") { p[a[1]] = v; return; }
    if (a[0] === "q" || a[0] === "lf") { p[a[0]] = p[a[0]] || {}; if (v === "" || !(+v > 0)) delete p[a[0]][a[1]]; else p[a[0]][a[1]] = +v; return; }
    if (a[0] === "r") { var key = a.slice(1).join(":"); p.rates = p.rates || {}; var base = EP.parRate({ ed: p.ed, rates: {} }, key); if (v === "" || !isFinite(+v) || +v === base) delete p.rates[key]; else p.rates[key] = +v; return; }
    b = (p.blocks || []).filter(function (x) { return x.id === a[1]; })[0]; if (!b) return;
    if (a[0] === "s") { b.svc = b.svc || {}; b.svc[a.slice(2).join(":")] = t.checked; return; }
    if (a[0] === "b") { b[a[2]] = t.type === "checkbox" ? t.checked : v; }
  }
  function title(d) { var hd = d.header || {}; return hd.work || hd.project || (S.est.cur && S.est.cur.name) || "Preliminary estimate"; }
  function printPar(d) {
    var p = d.par, R = EP.parRows(p), hd = d.header || {};
    var html = "<!doctype html><html><head><meta charset='utf-8'><title>Preliminary estimate</title><style>body{font:12px Arial,sans-serif;margin:12mm;color:#000}h1{font-size:15px;text-align:center;margin:2px 0}h2{font-size:13px;text-align:center;margin:2px 0;font-weight:normal}table{width:100%;border-collapse:collapse;margin-top:10px}td,th{border:1px solid #000;padding:4px 6px;vertical-align:top}th{background:#eee}.r{text-align:right;white-space:nowrap}tr.h td{font-weight:bold;background:#f4f4f4}tr.t td{font-weight:bold}tr.g td{font-weight:bold;font-size:14px}p.n{font-size:10.5px;margin:6px 0 0}@media print{button{display:none}}</style></head><body><button onclick='print()'>Print / Save as PDF</button>" +
      (hd.org ? "<h1>" + esc(hd.org) + "</h1>" : "") + (hd.office ? "<h2>" + esc(hd.office) + "</h2>" : "") + "<h1>PRELIMINARY ESTIMATE (PLINTH AREA RATES)</h1><h2>Name of work: " + esc(title(d)) + "</h2><h2>Based on " + esc(R.B.name) + ", rates as on " + R.B.date + " · total plinth area " + R.C.area.toFixed(2) + " sqm</h2>" +
      "<table><tr><th style='width:52px'>Item</th><th>Description</th><th style='width:74px'>Qty / %</th><th style='width:50px'>Unit</th><th style='width:84px'>Rate ₹</th><th style='width:104px'>Amount ₹</th></tr>" +
      R.rows.map(function (x) { return x.h ? "<tr class='h'><td colspan='6'>" + esc(x.h) + "</td></tr>" : x.t ? "<tr class='" + (x.g ? "g" : "t") + "'><td colspan='5' class='r'>" + esc(x.t) + "</td><td class='r'>" + inr(x.a) + "</td></tr>" : "<tr><td>" + esc(x.c) + "</td><td>" + esc(x.d) + "</td><td class='r'>" + (x.pct ? x.q + "%" : (+x.q).toFixed(2)) + "</td><td>" + (x.pct ? "of ₹" : esc(x.u)) + "</td><td class='r'>" + inr(x.r) + "</td><td class='r'>" + inr(x.a) + "</td></tr>"; }).join("") + "</table>" +
      "<p class='n'>Cost per sqm of plinth area: ₹" + inr(Math.round(R.C.perSqm)) + ". The book's rates include contractor's profit and overheads, GST and labour welfare cess. This is a preliminary estimate for administrative approval; the detailed estimate is prepared item-wise from the schedule of rates.</p>" +
      "<table style='margin-top:26mm;border:0'><tr>" + (d.signs || []).slice(0, 3).map(function (s) { return "<td style='border:0;text-align:center'><b>" + esc(s.title || "") + "</b><br>" + esc(s.place || "") + "</td>"; }).join("") + "</tr></table></body></html>";
    var w = window.open("", "_blank"); if (!w) { U.toast("Allow pop-ups to print"); return; }
    w.document.open(); w.document.write(html); w.document.close();
  }
  function xlsxPar(d) {
    var X = window.XW, p = d.par, R = EP.parRows(p), hd = d.header || {}, wb = X.book(), ws = wb.sheet("Plinth area estimate", { cols: [8, 70, 12, 9, 14, 18] }), r = 0;
    [hd.org, hd.office].forEach(function (t) { if (t) { ws.set(r, 0, t, X.S.title); ws.merge(r, 0, r, 5); r++; } });
    ws.set(r, 0, "PRELIMINARY ESTIMATE (PLINTH AREA RATES)", X.S.title); ws.merge(r, 0, r, 5); r++;
    ws.set(r, 0, "Name of work: " + title(d), X.S.bold); ws.merge(r, 0, r, 5); r++;
    ws.set(r, 0, "Based on " + R.B.name + ", rates as on " + R.B.date + " · total plinth area " + R.C.area.toFixed(2) + " sqm", X.S.subtitle); ws.merge(r, 0, r, 5); r++;
    ["Item", "Description", "Qty / %", "Unit", "Rate ₹", "Amount ₹"].forEach(function (l, c) { ws.set(r, c, l, X.S.head); }); r++;
    R.rows.forEach(function (x) {
      if (x.h) { ws.set(r, 0, x.h, X.S.btext); ws.merge(r, 0, r, 5); }
      else if (x.t) { ws.set(r, 0, x.t, X.S.btext); ws.merge(r, 0, r, 4); ws.set(r, 5, x.a, X.S.bnum); }
      else { ws.set(r, 0, x.c, X.S.center); ws.set(r, 1, x.d, X.S.text); ws.set(r, 2, x.q, X.S.num); ws.set(r, 3, x.pct ? "% of" : x.u, X.S.center); ws.set(r, 4, x.r, X.S.num); ws.set(r, 5, x.a, X.S.num, x.pct ? "ROUND(C" + (r + 1) + "*E" + (r + 1) + "/100,0)" : "ROUND(C" + (r + 1) + "*E" + (r + 1) + ",0)"); ws.height(r, Math.max(15, Math.ceil(x.d.length / 78) * 13)); }
      r++;
    });
    EP.download(wb.blob(), (title(d) || "estimate").replace(/[^\w\- ]+/g, "").slice(0, 60).trim() + " - plinth area estimate.xlsx");
  }
  document.addEventListener("toggle", function (e) { var t = e.target; if (t && t.dataset && t.dataset.pard) { S.parOpen = S.parOpen || {}; S.parOpen[t.dataset.pard] = t.open; } }, true);
  document.addEventListener("change", function (e) {
    var t = e.target, f = t && t.dataset && t.dataset.parf; if (!f) return;
    var v = t.type === "checkbox" ? t.checked : String(t.value).trim();
    E().change(function (d) { if (d.par) setField(d.par, f, v, t); });
  });
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-parb]"); if (!t) return; var a = t.dataset.parb.split(":"), d = E().doc(); if (!d) return;
    if (a[0] === "print") { if (d.par) printPar(d); return; }
    if (a[0] === "xlsx") { if (d.par) xlsxPar(d); return; }
    if (a[0] === "toest") { if (d.par && !E().ro()) toEstimate(d, +a[1]); return; }
    if (a[0] === "start") E().change(function (d) { d.par = EP.parNew(); });
    else if (a[0] === "addblock") E().change(function (d) { d.par.blocks.push(EP.parBlock("Building " + (d.par.blocks.length + 1))); });
    else if (a[0] === "delblock") { if (!confirm("Remove this building from the plinth area estimate?")) return; E().change(function (d) { d.par.blocks = d.par.blocks.filter(function (b) { return b.id !== a[1]; }); }); }
    else if (a[0] === "clear") { if (!confirm("Remove the plinth area estimate from this project? The detailed estimate is not touched.")) return; E().change(function (d) { delete d.par; }); }
  });
})();
