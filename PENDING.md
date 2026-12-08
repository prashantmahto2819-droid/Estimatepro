# Estimate Pro — pending work (kept with the code; not published)

Last updated at version 2026.11.21-z184

## A. Waiting for the owner
1. Server work: (-z21) module switches and a shared library of blocks and hatch patterns are built — the owner has to run `server/shared.sql` once in Supabase, then check that a switched-off module disappears for a normal user. Still open: shared 3D models / cut-outs / material pictures (large files — need Supabase Storage), WhatsApp update messages with real pictures attached (needs a sending gateway; links to the pictures are already added).
2. Files to supply (use only files with a licence that allows commercial use):
   - GLB models, a few of each kind, small files (ideally under 2–5 MB, not Draco-compressed). The owner can add them himself with Library → "＋ Add 3D models to my library (GLB)" (kept on that device); to ship them to every user they must come to the build session or the shared server library:
     - Vehicles: hatchback, sedan, SUV, pickup, bus, scooter, auto.
     - Sanitary & bath: WC (floor and wall-hung), basins, vanity, urinal, shower, bathtub, taps, accessories.
     - Furniture: sofa sets, beds, dining, wardrobes, office tables and chairs, TV unit.
     - Kitchen: modular units, hob, chimney, sink, fridge.
     - Lighting & fans, false-ceiling pieces, partitions, doors.
   - People and tree cut-outs as PNG with transparent background (10–20).
   - Optional: furniture / sanitary GLB models, sky pictures (JPG) for the background.
   Where to download (check the licence shown on each model before using it; keep a note of the author for CC-BY models):
   - Poly Haven — https://polyhaven.com/models — CC0, realistic furniture and props, glTF download.
   - Kenney — https://kenney.nl/assets — CC0 packs (furniture kit, car kit, city kit), GLB included, simple low-poly look.
   - Quaternius — https://quaternius.com — CC0 packs (cars, furniture, nature), glTF.
   - Poly Pizza — https://poly.pizza — small GLB models; mostly CC-BY (credit needed), some CC0.
   - Sketchfab — https://sketchfab.com/search?features=downloadable&type=models — biggest choice (sanitary ware, sofas, cars); set the licence filter to CC0 or CC BY; avoid NC (non-commercial) ones; download as glTF / GLB.
   - People / tree PNG cut-outs — https://www.gendo.ai/people-png , Viz-People free packs.
   A credits list (author + licence for every CC-BY file) must be kept. (-x: `credits.html` exists and each drawing has File ▾ → Credits for models and pictures. Files shipped with the app must be added to the table in `credits.html`.)
   Material pictures (tiles, marble, wood, wallpaper, fabric) for "＋ Add your own material picture" and for a built-in picture library:
   - ambientCG — https://ambientcg.com/list?type=material — CC0, seamless (tiles, marble, wood, plaster, fabric). Download the 1K JPG, use the "Color" picture.
   - Poly Haven textures — https://polyhaven.com/textures — CC0, seamless.
   - Share Textures — https://www.sharetextures.com/textures — CC0.
   - Company tile / laminate / ACP shade cards: use only with the company's or dealer's permission; a straight photo of the real sample taken by the owner is always fine.
   What to send in the chat, in this order (10–20 files at a time, name each file by what it is, e.g. `wc-wall-hung.glb`, `tile-600x600-beige.jpg`):
   1) sanitary ware and taps (GLB), 2) furniture — beds, sofas, wardrobes, TV units, doors (GLB), 3) decorative and garden lights (GLB), 4) cars, people, trees (GLB or PNG), 5) material pictures (JPG) with the real width of the area shown, 6) sky / site background (JPG). With each batch say the site it came from and the licence shown there.
3. Confirm the indicative Non-SOR rates: fencing — precast RCC post ₹1,275 each, strut ₹1,000 each (-r).
3b. Confirm / replace with quotations: 33 loose furniture and appliance rates (-t), 25 partition / grill / site-fitting rates (-v).
3a. Decisions: the 30 quick rates that differ from their analysis (tipper, tanker…). (Design Studio scales: done in -z20.)
4. Commercial plans (owner will describe).

5. Device limits (-x): owner ran `server/devices.sql` on 21 Nov. To check with the owner: the devices select shows in Users, a second device gets the 'in use on another device' screen.
6. Windows application: (21 Nov) first build for the owner's own use — Electron wrapper in `desktop/`, built by GitHub Actions (Actions → Windows app → Artifacts). Not yet confirmed that the build ran and the .exe opens — ask the owner. For the public release later: plan in `desktop/PLAN.md`. Owner to decide — publisher name / code-signing certificate, bundled files or live site, offline grace days, Microsoft Store or direct download. Then: Tauri wrapper + GitHub Actions build on windows-latest.

## B. 3D Studio — to build (no server needed)
1. (done in -u for one device: My 3D models.) (-v: texture colours baked per vertex.) Still open: true per-pixel textures, Draco files, a shared library for all users (needs the server), thumbnails, (-z67: plan symbol from the model outline.)
2. (done in -t: fittings light the scene, Night view.) (-z16: light stops at walls, columns and floors.) (-z19: furniture shadows from the nearest fitting, light through windows, nine storeys.) (-z64: the nearest nine fittings throw shadows, wall lights / spots along their beam, light cones.) Still open: shadows from fittings beyond the nearest nine, (-z23: light through doors shown open.) wall lights (the shadow map looks down only).
3. (done in -w: up to 5 own material pictures per drawing.) (-z40: turn in 45° steps and half-width shift, per picture.) Still open: a different turn on each surface, (-z67: 8 pictures per drawing), (-z66: a device library of material pictures.)
4. (done in -x: sky presets and an own background picture.) (-z66: the background picture lights the model.) (-r: sky saved per scene) ground materials by area.
5. (-u: sky reflection on glass and polished surfaces.) (-z8: water surfaces with ripples.) (-z18: water mirrors what is on screen beside it.) (-z19: ✨ Reflections on glass and polished floors.) (-z70: edge fill for rays that leave the screen.) (-z38: moving water in Play.) softer shadows.
6. (-z10: vehicles turn round and come back.) (-z18: walkers bob with each step.) (-z20: wheels that turn, walkers sway.) (-z22: DRIVEPATH — a vehicle follows its own route.) (-z39: slow at corners and ends.) (-z70: vehicles stop at gates.) limbs that move (needs animated models).
7. (-z2: CAMPATH + Tour walks the path; Record makes the video.) (-z3: speed, eye height, MP4 first.) (-z41: the camera-path walk climbs stairs.) (-z66: look-at point, doors on the path open during the tour.)
8. (done in -z17: cut faces hatched, cut-away parts throw no shadow.) (-z22: colour of the cut faces.) (-z42: the section box is shown on the plan.)
9. (done in -t: ✥ Move drags placed objects along the floor, ⟲ ⟳ turn by 15°.) (-z5: ▲ ▼ raise / lower, ⧉ copy.) (-z11: doors / windows / openings slide along their wall.) (-z12: walls move square to themselves, joined walls stretch.) (-z13: rooms, slabs and roofs follow the wall.) (-z22: snaps to wall faces within 90 mm.) (-z24: slanting walls and corners.) (-z25: other furniture standing square.) (-z70: ALIGNWALL — furniture square to a wall at any angle.)
10. Slanting outlines with inside corners (hip), gable roofs on slanting outlines, (-y: DOME and VAULT roof elements.) (-z2: smooth shading.) (-z5: cone, drum wall.) (-z14: ring beam.) (-z15: pyramid on a many-sided base.)

11. Materials: (done in -y: 386 looks — paint shade card, putty / primer / distemper, enamel, textures, tiles, granite, marble, wood, laminate, metal, glass, ACP; any material of a library item can be swapped in Properties.) Still open: picture-based (photo) materials built in for all users (needs the files above), bump / roughness maps, (-p: search box in Paint) (-r: favourites) (-z6: colour chips) brand shade codes.
12. Plaster and façade decoration: (done in -y: 37 pieces — cornices, bands, surrounds, quoins, columns, balusters, jali, kangura.) (-z: RUN draws cornices, bands, skirting, LED lines from point to point with mitred corners.) (-d: 14 arch and round pieces — surrounds, infills that make an opening round-headed, fan-light, round window, niche, arcade bay, entrance arch.) (-f: doors, windows and openings take a round or flat-arched head, with a fan-light.) (-i: arch area deducted exactly; no lintel under an arch.) (-k: dashed bow on plan.) Still open: arched head / in the door schedule, (-z7: pointed arch) horseshoe arches, (-g: CURVEDWALL makes a round wall from short straight walls) (-z48: curved walls shaded as one smooth surface, joints hidden) (-z66: arcs on the plan of a curved wall.) (-j: mouldings, LED lines, cladding and units follow an arc or a full circle) (-z71: RUNWALL, grooves, own profiles; ends are closed by the profile.) (-z45: horseshoe arch built.)
13. ACP / POP: (done in -y: ACP sheet finishes for WALLFINISH, 11 ACP pieces, 7 POP ceiling designs with lights.) (-z: CLADDING draws WPC louvres / planks, ACP panels / planks, HPL, stone strips, fins and glass panels from point to point, with LED in joints / top / bottom.) (-a: cladding is cut round the doors and windows of the wall behind, area deducted.) (-z70: CEILZONE — ceiling cladding, sloping, start corner, several heights in one room.) (-b: a room's false ceiling takes a design — tray, double step, island, border — with LED and spot lights, counted in Σ Quantities.) (-o: free-shape POP bands, panels, grooves and rafters drawn by points / arc / circle with RUN.) (-p: a POP band drawn inside a room with a false ceiling hangs under it by itself.) different heights in parts of one room.
14. Lights: (done in -y: 30 more decorative / garden lights.) (-z: LED and lamp surfaces glow; LED colour per run.) (-d: light colour and brightness per fitting; LED runs and ceilings throw their own colour.) (-g: glow round lamps and LED lines at night.) (-z16: walls stop the light.) (-z64: shadows from the nearest nine fittings, light cones / scallops on walls.) (The light triangles seen on cabinet fronts in -c … -g were not shadows: fixed in -h, see CHANGELOG.)
15. Furniture / doors / fittings: (-a: any library item takes its own width, depth and height — a plain stretch.) (-c: CABINET draws wardrobes, loft, kitchen base / wall / tall units, TV unit, crockery, bookshelf, study table, vanity and shoe cabinet from point to point; shutters, drawers and handles follow the length.) (-e: units can show their inside — shelves, rail, drawers; 14 size-driven furniture items — beds, sofas, dining sets, tables, desks, reception, bench, shelves, mirror, curtain, rug.) (-g: sink and hob on the kitchen counter.) (-i: clean inside corners, chimney over the hob.) (-k: fridge bay and tall oven / microwave unit as unit kinds.) (-z7: washing machine / dishwasher bay.) Still open: corner carousel shown inside, (-z65: chairs and stools of chosen design round rectangular and round tables, recliner sofa, sofa-cum-bed.) (-b: 12 door designs and 5 handle types on the door element.) (-z38: architrave.) (-z65: frame designs, double door with a fixed leaf; arched heads were done earlier.) (-z26: window safety grills in four patterns, weighed.) (-z38: diamond grid.) (-z44: bars with a band of rings.) (-z65: scroll-work grill.)

16. Estimate link for the new elements: (done in -l: rows with no SOR item take a Non-SOR item with its ready rate analysis — wardrobes, kitchen base / wall units, TV unit, study table, LED profile, taps; kitchen counter → CPWD 8.2.2.2, sink opening → CPWD 8.5.) (-m: six new Non-SOR templates with analysis — POP cornice ₹222/rm, stepped-ceiling extra ₹560/rm, plaster band ₹292/rm, GRC cornice ₹2,097/rm, decorative piece ₹1,773 each, kitchen chimney ₹22,000 each — and their rows in Σ Quantities. OWNER: these six rates are my indicative market figures; check them against local quotations and tell me what to change.) Still without an item: loose furniture (beds, sofas, dining), curtains, mirrors, whole decorative columns and arches (now priced as one 'decorative piece' each, which is too low for large pieces).

## C. CAD Studio — to build
1. (done in -x: SHEET puts plan + elevations + sections in one frame at one scale and plots with the title block.) (-s: portrait.) (-z4: SHEETADD — several sheets, each with its own scale; plot all.) (-z5: all sheets in one PDF, list of sheets.) (-z12: DETAILVIEW — a snapshot at another scale.) (-z14: details refresh with Update views and before plotting.)
2. (-z15: building elements now exported; trial export with real DIMENSION entities — waiting for the owner to open it in AutoCAD.) Still open: ellipse and spline as true entities (need a newer DXF version than R12); DWG is not possible in the browser.
3. (curved walls done in -e; ramps / sloping slabs done in -s: RAMP.) (-z5: ramp kerbs.) (-z11: ramp railing.) (-z12: room floor raised / sunk.) (-z15: STEPS element; cross fall on ramps / sloping slabs.) (-z23: STEPS → Door places steps at a door between floors of different height.)
4. (done in -x: ELEVATION, SECTION, VIEWSUPDATE.) (-n: cut parts are filled.) Still open: (-o: overall width and height on every view) (-q: level-to-level chain and door / window size tags) (-z9: finish notes and opening marks on elevations.) (-z43: a wall painted on its own is named on its elevation.) Still open: outlines for library items that have no edges, (-z38: VIEWSAUTO.)
5. (done in -r: SCHEDULE — door / window and room finish tables.) (-z5: column, beam and wall schedules.)
6. (-w: 37 hatch patterns.) (-z15: STONE, RUBBLE.) (-z13: HATCHLOAD reads .pat files) (-z10: bold / italic text) (-z14: Times / Courier fonts) (-z13: block library on the device.) Still open: block library shared between users (needs the server).
7. (done in -r: PIPE — CPVC, rain-water pipes, conduits, cable trays with lengths and SOR rates.) (-z6: drain pipes and wiring in conduit as runs.) (-z7: trench excavation and refilling.) (-z14: fall and manholes.) (-z22: manholes at ends, bends and junctions, shown on plan; 120 × 90 cm and extra depth by depth.) (-z38: circular manholes beyond 2.5 m.) Still open: manholes deeper than 2.5 m (circular), drop connections. (-z24: covers shown in 3D.) (Fittings are inside the SOR pipe / conduit rates.)
8. (done in -r: north point and scale bar.) (-s: plot boundary from bearings, spot levels.) (-z5: SETBACK, AREASTATEMENT with coverage and FAR.) (-z6: CONTOURS; permitted coverage / FAR check.) (-z7: CUTFILL, height check.) (-z14: joined, rounded contours.)

9. Electrical and plumbing (MEP): done in -z57 … -z63 — symbols, wiring, points by room, single line diagram, plumbing pipes, isometric, auto plumbing and drainage, tank, septic tank, rain-water pipes, cables and earthing, separate E / P sheets, MEPAUTO for the whole building. Still open: check on a real drawing of the owner.

## C2. Stairs
1. (-z27: corner fitting, side, clear distances, wall warning, opening in the slab above.) (-z28: railing on the flights, headroom check.) (-z29: rail at the landing and round the opening above, landing length and gap as fields, STAIRUP repeats the stair on the floors above.) (-z30: L-shaped (done z101) stair with a quarter landing.) (-z31: U-shaped stair, spiral stair, rails on the outer edges of landings.) (-z32: three winders on the L stair, warning for the height between the turns of a spiral.) (-z33: steel spiral weighed under structural steel, top platform.) (-z46: winders on the dog-leg stair.) (-z47: winders on the U stair.) Still open: a top platform for the spiral, an opening that leaves the slab over the low end, railing on the outer edge of the landing.

## C3. Floors
1. (-z34: skirting at doors, flooring at openings, shuttering of opening sides, raised-floor edge.) (-z35: ceiling plaster net of walls, sunk floor filling and waterproofing.) (-z38: plaster net of beams.) Still open: a brick-bat / cinder filling rate item, (-z36: rooms follow their walls.) (-z37: slabs and roofs follow walls on the plan.) stair openings and beams that follow, false ceiling less openings, flooring in door thresholds.

## E. Building Planner — open
1. State-wise rules (owner: later, starting with Chhattisgarh — CG Bhumi Vikas Niyam 1984, RWH for plots over 500 m², own setback / FAR tables). India standard (MBBL 2016 / NBC 2016) stays the default.
2. (-z88: sloped roofs on L / U buildings, one roof per wing.) (-z89: courtyard house with sloped roofs round the court.)
3. Porch needs a front setback of 2 m or more; car ramp needs about 3.3 m in front of the porch.
4. (-z90: MEP on separate E / P sheets per floor; plans show the building only.)
5. (-z86: done — flats fitted to the plot.) (-z87: two per floor on small plots via shallower flats and no lift up to 3 storeys.)
6. Not yet checked by the owner on a real phone.
7. Owner's list of 26 Nov — to build: budget plan (-z91 done), construction programme + payment stages (-z91 done), client proposal (-z91 done), floor-by-floor (phased) plan (-z92 done), sun and wind check (-z92 done), auto 3D walkthrough video (-z93: path made on Build; Tour / Record by the user), colony / layout planner (-z95 done), road / drain / culvert planner (-z94 done), interior planner (-z95 done), renovation / extension planner (-z95 done). Colony on irregular land (-z103 done), interior for kitchen / toilet (-z104 done). Renovation from an existing drawing (-z105 done). All of item 7 done.
9. Owner's plot list of 26 Nov (build step by step): odd-shaped plot from four sides (-z96 done), full-plot button (-z96 done); draw the plot by tapping corners / CAD polyline (-z99 done); plots with an inward corner (-z101 done), building following a slanted side (done z102), corner plot (-z97 done), outside stair (-z98: side, G+1; -z101: back wall, dog-leg for G+2 and higher; front -z106 done), full-width front verandah (-z97 done).
8. Owner's list of 26 Nov — kept for later (owner said: pending): rental house (-z106 done: 1 RK / 1 BHK / 2 BHK units, owner's flat; -z107 shops below), farmhouse / village house (-z106 done: cattle shed, grain store, aangan, tractor shed, tile roof; -z107 biogas, well, solar pump), government scheme buildings (PMAY house, community hall, toilet block, godown) to their type designs.
10. Owner 30 Nov: (-z143 done: plan from the user's CAD line drawing.) Pending, owner said later: plan from a photo of a hand / line drawing with dimensions written (needs either an AI vision key on the server or a trace-on-photo tool + OCR of dimensions); better layout options (courtyard / L / U / central-hall arrangements, room-position choices, drag rooms).
11. DAR 2023 line-by-line check: done in -z170 — all 3,100 analyses verified against the PDF text (79 special layouts checked by script and by eye: 72 matched as stored; 26.94 and 26.80.1 match line by line (26.80.1's printed total W is 5107.50 more than its lines — kept as an adjustment); fixed 2.25(a) (excavator, mate, beldar lines were missing), 9.124.1 (lines of another item → door shutter analysis), 18.85.3 (2 % T&P line added), 26.74.1 (full precast wall analysis); 2.24.1 removed (DAR gives only “20 % of the rate of the item”, no analysis). Then DSR 2021 (cpwd.json) and E&M 2022 the same way if the owner sends those PDFs.

## D. Other
1. Design Studio sheets: (-z20: scales 1:15 / 30 / 40 / 60 added so views are larger.) Still open: labels that overlap — needs the owner to point at a sheet where it happens.
2. (-t: 37 furniture / appliance / garden keys take Non-SOR items.) (-v: 25 more — partitions, grills, railing, curtains, site fittings.) (-z9: fountain, DG set, transformer, main panel as budget Non-SOR items.) Still open: temple pieces, boundary-wall bays and grand gates (composite works — need item-wise estimates), rain-water pipes as library pieces. (Floor lamps, rugs, recliner, table sets: already in the library.)
3. Deeper testing of screens that need a signed-in server session.

- Owner: run server/consent.sql in Supabase (consent log, record_consent, consent columns; stops WhatsApp updates to accounts that have not agreed yet).

## Owner: real-model library for the Blender render (folder D:\EP_Library on the Z440)
Download GLB / glTF models and name them by what they replace (details in READ_ME.txt of the Blender zip):
- Trees: tree_ashoka, tree_gulmohar, tree_champa, tree_palm, tree_round, tree_small, tree_pine, or generic tree_1 … tree_5 — https://polyhaven.com/models , https://sketchfab.com (Downloadable, CC0 / CC BY)
- Plants: bush_1 … bush_3, hedge_1, planter_1, rock_1 — https://polyhaven.com/models
- People: man_1, woman_1, person_1, child_1, worker_1 — https://sketchfab.com (CC0 / CC BY scanned people)
- Vehicles: car_1, car_suv, pickup, bus, auto, scooter, bicycle, tipper — https://sketchfab.com
- Lights: street_light, garden_light — https://polyhaven.com/models
- Sky: sky.hdr in the render folder — https://polyhaven.com/hdris

## Owner: run server/delete_user.sql once in Supabase (SQL editor) to switch on "Delete user"
