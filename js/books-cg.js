/* Estimate Pro — Chhattisgarh rate books (WRD SOR 2025, PHED USOR 2020), loaded in the background after the app starts */
(function () {
  "use strict";
  var EP = window.EP;
  var LIST = [
    ["cgwrd25", "cgwrd25.json", { name: "CG WRD SOR 2025", short: "CG WRD SOR 2025", long: "Chhattisgarh Water Resources Department — Schedule of Rates 2025 (in force from 01.05.2025). Rates without GST; they include 10% profit, 2.5% overheads, 1% sundries and 1% labour cess.", note: "CG WRD SOR 2025", basicNote: "CG WRD SOR 2025 — Annexure IV materials (April 2025), Annexure V wages (order dt 25.09.2024)" }],
    ["cgphed20", "cgphed20.json", { name: "CG PHED USOR 2020", short: "CG PHED USOR 2020", long: "Chhattisgarh PHED — Unified Schedule of Rates for water supply, sewerage & allied works (in force from 01.06.2020). Rates without GST; they include 10% profit, 1% T&P, 3% sundries, 1% water and 1% labour cess.", note: "CG PHED USOR 2020", basicNote: "CG PHED USOR 2020 — Annexure 1 issue rates" }]
  ];
  var tries = 0;
  function load() {
    if (!EP || !EP.addBookData || !EP.BOOKS || !Object.keys(EP.BOOKS).length) { if (++tries < 120) setTimeout(load, 500); return; }
    LIST.forEach(function (b) {
      if (EP.BOOKS[b[0]]) return;
      fetch(b[1]).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
        EP.addBookData(b[0], d, b[2]);
        if (EP.ui && EP.ui.render && document.querySelector("#add-q, #add-book")) EP.ui.render();
      }).catch(function (e) { console.warn("Rate book " + b[1] + " not loaded", e); });
    });
  }
  if (document.readyState === "complete") setTimeout(load, 300); else window.addEventListener("load", function () { setTimeout(load, 300); });
})();
