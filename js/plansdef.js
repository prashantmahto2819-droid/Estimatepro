/* Estimate Pro — packages and modules (one list for the app, the pricing page and, later, the payment server).
   A package is a set of modules. Every package has the Estimate module; the others are added on top.
   price: rupees for the period, or null while the price is not fixed yet (the pricing page then shows "price soon").
   Change names, prices and what a package holds here only — js/plans.js and pricing.html read this file. */
(function (w) {
  "use strict";
  var MODULES = {
    est: {
      hi: "एस्टीमेट", en: "Estimate",
      what: ["एस्टीमेट, पार्ट, माप शीट, BBS और स्टील की लाइनें", "सभी रेट बुक: CPWD DSOR 2023 / DSR 2021, E&M 2022, Horticulture, MPPWD 2017 / 2025, CG WRD 2025, CG PHED 2020",
        "Non-SOR आइटम और रेट एनालिसिस, SECL मशीन रेट", "Plinth area estimate (CPWD PAR 2023)", "Abstract, Excel एक्सपोर्ट, WhatsApp पर भेजना",
        "Rate library, Basic rates, अपनी SOR अपलोड", "Versions, history, analysis check", "GPS कैमरा, डॉक्यूमेंट स्कैनर, बैकअप"]
    },
    design: {
      hi: "स्ट्रक्चरल डिज़ाइन", en: "Structural design (Design Studio)",
      what: ["30 डिज़ाइन मॉड्यूल: स्टील शेड, ट्रस, नाली, पुलिया, रिटेनिंग वॉल, टंकी, सड़क, RCC, पुल", "Design / Check my design / Thumb rule", "कैलकुलेशन रिपोर्ट, ड्रॉइंग PDF / DXF, BBS",
        "मात्राएँ सीधे एस्टीमेट में", "ड्रॉइंग रिव्यू, लोड गाइड, कोड"]
    },
    cad: {
      hi: "CAD ड्राफ्टिंग", en: "CAD drafting (2D)",
      what: ["AutoCAD जैसा 2D ड्राफ्टिंग", "DXF / DWG खोलना, PDF पर ट्रेस", "DXF / PDF / PNG एक्सपोर्ट, शीट प्लॉट", "ड्रॉइंग से मात्रा निकालकर एस्टीमेट में",
        "सड़क, अर्थवर्क, L-section, MEP ड्रॉइंग", "Design Studio की ड्रॉइंग CAD में खोलना"]
    },
    bim: {
      hi: "BIM 3D और बिल्डिंग प्लानर", en: "BIM 3D and Building Planner",
      what: ["बिल्डिंग प्लानर: नियमों से प्लान बनाना, CAD में बिल्डिंग", "दीवार, कॉलम, स्लैब, छत, सीढ़ी, रेलिंग, इंटीरियर", "3D व्यू, वॉक, वॉकथ्रू वीडियो, मटेरियल, धूप",
        "Blender वाला फ़ाइनल रेंडर पैक, GLB / OBJ / IFC", "मॉडल की मात्राएँ एस्टीमेट में"]
    },
    team: {
      hi: "टीम और स्वीकृति", en: "Team and approvals",
      what: ["ग्रुप / संस्था, ग्रुप एडमिन", "JE → AE → EE स्वीकृति, टिप्पणी, लौटाना", "एस्टीमेट ग्रुप में भेजना", "ग्रुप के रेट और साझा एनालिसिस"]
    }
  };
  var PACKAGES = [
    { id: "est", hi: "एस्टीमेट", en: "Estimate", mods: ["est"], devices: 1, for: "जिन्हें सिर्फ़ एस्टीमेट बनाने हैं — JE, ठेकेदार, कंसल्टेंट",
      price: { m1: null, m6: null, m12: null } },
    { id: "design", hi: "एस्टीमेट + डिज़ाइन", en: "Estimate + Design", mods: ["est", "design"], devices: 1, for: "एस्टीमेट के साथ शेड, नाली, पुलिया, RCC का डिज़ाइन",
      price: { m1: null, m6: null, m12: null } },
    { id: "studio", hi: "स्टूडियो (पूरा)", en: "Studio (complete)", mods: ["est", "design", "cad", "bim"], devices: 2, best: true, for: "ड्रॉइंग, 3D, प्लानर — सब कुछ एक जगह",
      price: { m1: null, m6: null, m12: null } },
    { id: "office", hi: "ऑफ़िस / संस्था", en: "Office / organisation", mods: ["est", "design", "cad", "bim", "team"], devices: 1, seats: true, for: "विभाग, फ़र्म, PSU — हर सदस्य की एक सीट, स्वीकृति और ग्रुप रेट",
      price: { m12: null } }
  ];
  w.EP_PLANS = { MODULES: MODULES, PACKAGES: PACKAGES, ORDER: ["est", "design", "cad", "bim", "team"],
    pkg: function (id) { for (var i = 0; i < PACKAGES.length; i++) if (PACKAGES[i].id === id) return PACKAGES[i]; return null; },
    /* the smallest package that has module m */
    cheapestWith: function (m) { for (var i = 0; i < PACKAGES.length; i++) if (PACKAGES[i].mods.indexOf(m) >= 0) return PACKAGES[i]; return null; } };
})(window);
