# Phase 3: status, measurements and blockers

Superseding brief of 2026-12-23. Every item is labelled **done** (built, wired into the game and tested),
**partial** (what exists is listed) or **not attempted**. Headless numbers come from Chromium with SwiftShader
(no GPU, no meaningful fps) on the auto-grown city (4,201 buildings). They are claims to check on the Surface.

## Final summary (checkpoint K)

### Status of every item

| # | Item | Status | Commit |
|---|---|---|---|
| A | Performance; automatic quality with manual override | done | 8499a5f |
| B | Zoning, demand growth, overlays, de-zoning | done | d0e2262 |
| B | Paths, plazas, parks networks; rail, stations, crossings, rail bridges | done | d0e2262 |
| B | Multi-select (rectangle), area bulldoze, rotate, copy, blueprints with cost preview and undo | done (multi-select is a rectangle only) | 9812831 |
| B | District street props (instanced, range-culled) | done (bus stops stay a building) | 9259cfd |
| B | Bookmarks and search | done | 9259cfd |
| C | Moving buses and trains, traffic density and congestion | done (no queueing behind stopped cars) | 1a54a16 |
| C | Named residents: jobs, schedules, families, requests, dialogue | done (not tied to individual walkers) | 4f87c62 |
| C | Ambient animation: pedestrians, cyclists, birds, flags, laundry, water, trees | done | b38a0c4 |
| D | Player character, outfits, third-person walk camera | done | 50f4cf8 |
| D | Home interior with furniture placement and visitors | done (2D top-down room, not 3D) | 50f4cf8 |
| D | Pets and wildlife with a log | done (animals idle, do not wander) | 50f4cf8 |
| D | Gardening, cooking, crafting, photography, deliveries, jobs, clean-up, treasure hunts, achievements | done | 50f4cf8 |
| E | Event stalls, event NPCs, mini-activities, photo spots | done | 2986502 |
| E | Seeded city generator with options | done | 15a44fb |
| E | Scenario editor with objectives, import and export | done | 0f35e5e |
| F | Terrain tools | partial (water ⇄ land only; no hills) | abf0d65 |
| F | Water bodies, harbour, ferries | done | abf0d65 |
| F | Landmarks (TV tower, temple) | done | abf0d65 |
| F | Business hours | done | abf0d65 |
| F | Illuminated signs | partial (lit open boards per building; windows inside merged meshes follow the city-wide glow) | abf0d65 |
| F | Seasonal decorations | done | abf0d65 |
| G | Education, healthcare, economy chain, tourism, culture, gentle disasters, reputation, elections | done | 89532e1 |
| G | Networks | partial (utility strain from coverage; no hand-laid pipes or cables) | 89532e1 |
| H | Story campaign, procedural quests, collections, relationship arcs, mail, noticeboard, radio | done (radio is text; sound comes from I) | 417badb |
| I | Save slots and damaged-save recovery | done | 417652c |
| I | Tutorial, minimap, photo mode, tours, timelapse | done | 417652c |
| I | Procedural audio and captions | done in code, not heard (headless, no audio device) | 417652c |
| I | Keyboard map operation | done | 417652c |
| I | Gamepad | partial (standard mapping written, no pad to test) | 417652c |
| I | Touch layout | partial (CSS and fold button, not tested on a touch screen) | 417652c |
| J | Visual pack editors | done (one editor for items and chat lines) | bb97787 |
| J | Pack dependency and version checks | done | bb97787 |
| J | Blueprint, postcard and scenario sharing | done (share codes and files; no online sharing by design) | bb97787 |
| K | Tests, CI, docs, final report | done | this commit |

### Performance, before (phase 2) and after (phase 3 K)

Balanced at 14:00 on the auto-grown city, headless (SwiftShader, so no fps).

| View / preset | Phase 2 | Phase 3 A | Phase 3 K (final) |
|---|---|---|---|
| Balanced default: normal / one map redrawn / both maps | 130 calls / 1,011k; 147 / 1,290k; 164 / 1,569k | 94 / 949k; 111 / 1,074k; 128 / 1,198k | 112 / 907k; 129 / 1,031k; 146 / 1,156k |
| Balanced closer: normal / one map redrawn | 117 / 964k | 100 / 885k; 117 / 1,010k | 119 / 887k; 136 / 1,012k |
| Balanced dusk (default) | – | – | 116 / 918k; both maps 156 / 1,223k |
| Low (anime) | 105 / 761k | 67 / 691k | 81 / 702k |
| High (anime) | 186 / 1,378k | 162 / 1,220k | 181 / 1,229k; redraw 214 / 1,457k |
| Classic Balanced / Low / High | 60 / 545k; –; – | 60 / 467k; 60 / 437k; 138 / 881k | 75 / 465k; 69 / 444k; 154 / 908k |
| Anime update CPU (Balanced / High) | – | 0.7 / 1.3 ms | 0.70 / 1.4–2.1 ms steady (the first calls after the city appears reach 6–9 ms) |

The extra 15–20 calls since A are the instanced layers: 7 street-prop kinds, ambient life, buses, bikes, trains, ferries, festival, decorations and markers. Each shows only when it has something to draw. Triangles are below phase 2 in every preset. Bundle: 1,140 kB (338 kB gzipped), up from 879 kB at B1. A full city's save is 177,523 characters, so the autosave, its spare copy and three slots fit in browser storage (tested).

### Shadow motion (full city, Balanced, 120 frames, same metric as rounds 4–5)

| Time | Default 1× still / pan | Closer 1× still / pan | Default 4× worst frame / pan | Closer 4× worst frame / pan |
|---|---|---|---|---|
| 09:00 | 0 ticks / 2 ppm | 0 / 0 | 118 ppm, 4/255 / 3 | 204, 4/255 / 0 |
| 14:00 | 0 / 3 | 0 / 0 | 416, 6/255 / 3 | 568, 5/255 / 0 |
| 16:30 | 0 / 4 | 0 / 0 | 362, 5/255 / 3 | 641, 5/255 / 0 |
| 17:00 | 0 / 3 | 0 / 0 | 79, 5/255 / 4 | 79, 3/255 / 0 |
| 18:00 | 0 (worst 2 ppm) / 3 | 0 (worst 6 ppm) / 0 | 437, 12/255 / 3 | 424, 31/255 / 0 |
| 18:18 | 0 / 2 | 0 (worst 2 ppm) / 0 | 66, 3/255 / 3 | 36, 3/255 / 0 |
| 18:30 | 0 / 4 | 0 / 0 | 197, 4/255 / 4 | 236, 3/255 / 0 |
| 19:00 | 0 / 2 | 0 / 0 | 5/255 wall fade / 3 | 4/255 wall fade / 0 |
| 19:24 | 0 / 3 | 0 / 0 | 0 / 3 | 0 / 0 |

Still frames at 1× have no ticks at any time in either view, as in A. The 4× worst-frame ppm figures match A within a few ppm. The default-view pan measure is 2–4 ppm per frame instead of A's 0: that is the ambient animation (swaying trees, flags, birds) added in C3, and switching the ambient layer off brings it back to 0. The bigger single-pixel changes at 18:00 (12/255 default, 31/255 closer) are birds shrinking away for the night over 17:30–18:30.

Three problems were found by these sweeps and fixed in K or F:
- **Stall shading (fixed in F):** festival stalls and the other small layers used Three's plain toon material, whose bands stepped at dusk. They now use smooth shading.
- **Black sign boards (fixed in K):** at 18:30 the lit sign boards appeared as black boards before they lit up (952 ppm, 99/255). They are now additive, so they fade in from nothing.
- **Birds vanishing (fixed in K):** birds disappeared at once at 18:36 (133/255). They now shrink away over an hour.

### Tests and checks
- 115 unit tests in 26 files, all passing. They include the new `tests/game/hardening.test.ts`: every literal i18n key used in the UI exists, the game layer never touches the browser, three.js or `Math.random`, a phase-2 save without any phase-3 block loads and plays, and a full city's save fits in storage.
- `npx tsc --noEmit` clean; `npm run build` passes; CI (typecheck, tests, build) is green on the last pushed commits.
- Headless click and keyboard checks: input 10/10, builder (select, copy, paste, rotate, undo, library, delete), places, transit, residents, walk, home room, festival, generator (including a new map surviving a reload), scenarios, terrain and ferries, troubles, town hall, tutorial, keyboard road, photo, slots, recovery, pack editor, share codes, postcard.

### Trade-offs and known bugs
- Many systems are deliberately gentle: troubles never destroy anything, a lost election only resets reputation, and money is topped up by the grant.
- The civics effects apply to old saves when they load: income changes a little (−381 a day on the demo city). Reputation starts at 50.
- Camera tours move the target straight between stops, so they can pass through tall buildings.
- Emoji icons (home room, palette) depend on the system font; the headless browser shows boxes.
- Ferries take the first water route found, which may hug a river bank. Routes over 600 tiles are not served.
- The default-view pan measure is 2–4 ppm because of the intended ambient motion. Reduced motion stops it.
- Audio, gamepad and touch could not be checked here. They are first on the list below.

### Surface acceptance checklist (in priority order)
1. **Frame rate:** default view, Balanced, day and dusk; then High. Expect 50+ fps (Performance panel), and watch "resolution (auto)" settle without bouncing.
2. **Shadows at dusk:** leave the clock at 1× from 17:00 to 19:30 in the default and closer views. There should be no flicker or step; only the slow wall fade around 19:00.
3. **Save safety:** play, reload, check the city is there; Settings → Save slots → save in slot 1, change something, load slot 1.
4. **Builder:** zone homes (Z) next to a road and watch buildings grow at 4×; lay rail (L) across a road, then select (V) → Copy → R → paste, then Ctrl+Z.
5. **Transit:** build two bus stops and a railway with a station; watch buses wait at stops and cars wait at the crossing.
6. **Walk (G):** walk around, Space on litter, an animal and a shop (delivery); check the camera does not hide you behind towers.
7. **Sound (🔊):** turn it on and listen at day, night and in rain (Settings → World → weather), then try captions.
8. **Gamepad** (if you have one): left stick, right stick, triggers, A, B, Y.
9. **Touch** (Surface screen): tap tools, pinch to zoom, the ☰ button.
10. **Town hall, Report → City life, Scenarios, Festival** (Settings → World → jump to an event): read, click, check all three languages once.
11. **Terrain and water:** dig a pond, place two ferry piers on it, watch a ferry.
12. **Photo mode:** Shift+P, a look, Save photo and Postcard; paste the postcard code into Places.

## Checkpoint A — performance (done)

### What changed
- **Signs:** every far group's sign quads go into one city-wide mesh whose index lists only the groups shown,
  instead of one mesh per group (about 40 draw calls became 1).
- **Shadow casters:** solid parts only (window panes, lot plates and other flat parts lie on walls or the ground
  and cast nothing visible). Caster triangles 376k → 183k.
- **Street lamps and light pools:** per-instance frustum culling with a near/far lamp model (they were all 2,217
  drawn every frame, even behind the camera).
- **Cars and walkers:** far models beyond 60 / 34 tiles from the camera (no wheels; one-mesh walker).
- **Ink outlines:** skipped for groups more than 230 tiles away (past the outline fade, deep in the haze).
  In the default view no group is that far, so this changes nothing there.
- **Automatic quality** (`src/render/adaptive.ts`, Settings → "Automatic quality", on by default): lowers only
  the render resolution, in steps of 10 % down to 60 %. Buildings, LOD, shadows and outlines are never touched,
  so nothing pops or swaps. It steps down after 4 s under 46 fps and up after 12 s over 57 fps, waits 20 s
  after a step down, and backs off for 2, then 4, 8 and 16 minutes after each down-up-down. The current
  resolution is shown in the Performance panel. It is off by default under automated browsers, so scripted
  measurements keep a fixed resolution. 4 unit tests.

### Before / after (default view 80 tiles from the target, closer view 40; day 14:00)

| Preset | Phase 2: ordinary frame | Phase 2: shadow-redraw frame | Phase 3: ordinary frame | Phase 3: shadow-redraw frame |
|---|---|---|---|---|
| Balanced default | 130 calls / 1,011k | 147 / 1,290k | **94 / 949k** | **111 / 1,074k** |
| Balanced closer | 117 / 964k | 134 / 1,243k | **100 / 885k** | **117 / 1,010k** |
| Low default | 105 / 761k | no shadows | **67 / 691k** | no shadows |
| High default | 186 / 1,378k | — | **162 / 1,220k** | 193 / 1,432k |
| Classic Balanced | 60 / 545k | — | **60 / 467k** | — |
| Classic Low / High | — | — | 60 / 437k, 138 / 881k | — |

- Shadow-redraw spike on Balanced: +279k triangles → **+125k**. Frames redrawing both maps (after a 10-tile pan
  or a nearby build): 164 / 1,569k → 128 / 1,198k.
- Dusk 18:12 and night 22:00, Balanced default: 97 / 952k ordinary (phase 2: 133 / 1,017k).
- CPU time of the anime city's `update`: 0.7 ms on Balanced (unchanged), 0.4 ms on Low, 1.3 ms on High.
- Simulation recompute of the whole city: 1.8–17 ms per run (it varies with what else the browser does), at most
  once per in-game hour.

### Shadow motion (full city, Balanced, 120 frames; same metric as rounds 4–5)

| Time | Default 1× still / pan | Closer 1× still / pan | Default 4× worst frame / pan | Closer 4× worst frame / pan |
|---|---|---|---|---|
| 09:00 | 0 ticks / 0 ppm | 0 / 0 | 124 ppm, 4/255 / 0 | 208 ppm, 4/255 / 0 |
| 14:00 | 0 / 0 | 0 / 0 | 410, 6/255 / 0 | 572, 5/255 / 0 |
| 16:30 | 0 / 0 | 0 / 0 | 367, 5/255 / 0 | 637, 5/255 / 0 |
| 17:00 | 0 / 0 | 0 / 0 | 77, 5/255 / 0 | 77, 3/255 / 0 |
| 18:00 | 0 / 0 | 0 / 0 | 429, 6/255 / 0 | 424, 6/255 / 0 |
| 18:18 | 0 / 0 | 0 / 0 | 67, 3/255 / 0 | 34, 3/255 / 0 |
| 18:30 | 0 / 0 | 0 / 0 | 202, 4/255 / 0 | 253, 3/255 / 0 |
| 19:00 | 0 / 0 | 0 / 0 | 4–5/255 wall fade* / 0 | 4/255 wall fade* / 0 |
| 19:24 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |

Same as phase 2. *At 4×, 19:00 has the light swinging to its night direction (lit walls fade); it is the same with
cast shadows off. The first pan run showed 24–40 ppm per frame: cars and walkers chose their model by distance
from the view target, so panning moved the boundary. They now choose by distance from the camera (pan 0 ppm).

## Checkpoint B — builder (done)

### B1: done
- **Zoning**: Homes (Z), Shops and Offices zones plus De-zone, drawn corner to corner. Growth is free and driven by demand: a zoned tile next to a road grows a matching building when the sim has demand for it. Zones are saved in a new `ext.land` block, so older saves load unchanged (no version bump).
- **Paths (P)**: footpaths for walkers only. Paths that connect to parks or plazas extend park coverage. A road laid over a path replaces it.
- **Railway (L)**: rail over a road makes a level crossing; rail over water makes a rail bridge; rail cannot cross a road bridge. A train station gets full coverage only when rail touches it (otherwise 0.35 of its radius). Cars never use paths or rail.
- **Map overlays** (right panel, "Map overlay"): zones (with patterns, so they read without colour), land value, and the existing coverage maps.
- Undo/redo covers all of the above. `ROAD_COST`: path 15, rail 120, rail bridge 400.
- Tests: `tests/game/land.test.ts` (64 unit tests in total, all passing). Headless click test: road, path, rail with crossing, and a homes zone that grew 8 buildings; undo restores the zone.
- Performance with the new layers (Balanced default, day): 92 calls / 892k triangles (A: 94 / 949k). Overlays add draw calls only while one is shown.

Screenshots: `docs/phase3/b-zones.png`, `docs/phase3/b-built.png`, `docs/phase3/b-landvalue.png`.

### B2: done (area select, copy, rotate, blueprints)
- **Select area (V)**: two clicks pick a rectangle (up to 64 × 64). A bar offers Copy (Ctrl+C), Keep as blueprint, Bulldoze (Delete) and Cancel.
- **Copy and paste**: the copy carries roads, bridges, paths, rail, zones, trees and every building that lies wholly inside (your own house never). While placing, every tile shows green or red and the hover box shows the price or the first problem. R turns it 90° (Shift+R the other way). Pasting is all or nothing, costs the same as building it by hand, and is one undo step.
- **Blueprints (K)**: kept in this browser (`tiny-city.blueprints`, up to 50), renamed in place, downloaded as `.blueprint.json` and imported from a file. Files are validated field by field (format, version, size ≤ 64, known kinds, footprints inside, value ranges); they contain no code.
- Tests: `tests/game/blueprint.test.ts` (copy, cost, all-or-nothing, undo, partial buildings left out, four turns = identity, turned buildings still face their road, file validation, money check). 69 unit tests pass. Headless click test: select → keep → copy → paste (3 buildings, 7,920) → turn → paste → refused on top of itself → undo → library Place → select + Delete.
- Multi-select means the rectangle; there is no shift-click set of separate buildings.

Screenshots: `docs/phase3/b2-select.png`, `docs/phase3/b2-stamp-turned.png`, `docs/phase3/b2-library.png`.

### B3: done (street props, bookmarks, search)
- **Street props** (`render/street-props.ts`): vending machines, roadside shrines, fences, street trees, signposts, benches and postboxes, mixed by district look (Old Town gets shrines and fences, Downtown and Market Quarter vending machines and signs, Parkside trees and benches). Placed from the road layout with a fixed hash; tiles with a lamp are left clear; shrines and fences need an open plot. Signs and vending fronts glow at night. One instanced draw call per kind, frustum-culled, drawn only within the quality's prop range (Low 60, Balanced 85, High 140 from the camera). Props never cast shadows. Full grown city: about 1,200 props.
- Bus stops remain the existing Bus stop building; no separate bus-stop prop.
- **Places (F, or the 🔎 Places button)**: search by district, building kind (nearest 8 per kind) or `x, z`; Enter goes to the first hit. Bookmarks of the current view (up to 20, renamable, kept in `tiny-city.bookmarks`); Alt+1 to Alt+9 jump to the first nine.
- Cost (Balanced, 14:00): default view 98 calls / 896k triangles (B1: 92 / 892k); closer 107 / 864k (B1: 100 / 858k). Motion check after props at 09:00, 14:00, 18:18 and 19:00, default and closer views, 1×: 0 ticks, 0 ppm pan (unchanged).
- Tests: `tests/ui/places.test.ts`; 70 unit tests pass. Headless: search "bake" lists bakeries nearest first, Enter moves the camera, bookmark + Alt+1 return to it.

Screenshots: `docs/phase3/b3-props-oldtown.png`, `docs/phase3/b3-props-oldtown-night.png`, `docs/phase3/b3-places.png`.

Known limits of B: props are small at the default 80-tile view and readable mostly when zoomed in; multi-select is a rectangle only.

## Checkpoint C — living city (done, with limits listed below)

### C1: done (buses, trains, congestion)
- **Buses**: one per bus stop (2 stops needed, up to 16 buses). Each bus picks another stop, follows the shortest road route there (breadth-first search over road tiles), halts at the stop for 4 s, then picks the next. Removing a stop or a road re-plans.
- **Trains** (`game/transit.ts`): one train per connected railway line, up to 3 cars depending on length. Branched networks run along their longest line. Trains accelerate and brake, stop 5 s at every station touching the line and at both ends, then reverse. Not saved; they restart after a load.
- **Level crossings**: a road tile on the rail line closes while a train car is within 2.6 tiles; cars, buses and cyclists wait in front of it.
- **Congestion**: vehicles that share a tile and direction slow each other (speed ÷ (1 + 0.35 × (n − 1)), a bus counts as 2). A smoothed cars-per-tile map feeds the new **Traffic** map overlay and the Report's new Transport section (cars, buses and stops, trains, cyclists, congestion share).
- **Cyclists**: 10% of walkers ride bikes at the road edge, 0.9–1.3 tiles/s.
- Auto-grow does not build bus stops or rail, so buses and trains appear only after you build ≥ 2 bus stops or a railway.
- Tests: `tests/game/transit.test.ts` (train reaches both ends and dwells at the station, crossing closes and reopens, buses wait at both stops, cyclists exist, density map fills).

Screenshots: `docs/phase3/c1-train.png`, `docs/phase3/c1-bus.png`, `docs/phase3/c1-traffic.png`.

### C2: done (named residents)
- Each named resident (one per home building, up to 60, as before) now has a **household** (family members sharing the surname), a **role** (worker, student or retired) with a **workplace or school** picked from the five nearest, and a **daily schedule** (wake, leave, back, sleep; weekends free). The My life sheet shows where each one is now: asleep, at home, on the way, at work or school, or out in town. All of this is derived from fixed hashes and the city, so it needs no save data.
- **Requests**: each day about one in five residents without a wish makes one: a gift of an item kind (usually what they like) or a building of a kind near home (park, café, bakery, library, clinic, grocery, bus stop or bookshop within 12 tiles). Wishes last 3 days. A matching gift or the building appearing grants it: +8 friendship, +250 to the wallet. Residents with a wish are listed first.
- **Dialogue**: Chat shows a line on the resident's card: a greeting by personality and time of day, what they are doing, their wish, and a line by friendship. 33 new lines, all in en / zh-Hant / ja.
- Save: wishes are stored per resident in the existing `ext.life` block (`rq`), plus `requestDay` and `requestsDone`. Older saves load with no wishes; malformed wishes are dropped (tested).
- Named residents are not yet tied to individual walkers on the street; the walking crowd is still anonymous.
- Tests: `tests/game/people.test.ts` (4 tests). 78 unit tests pass.

Screenshot: `docs/phase3/c2-residents.png`.

### C3: done (ambient animation)
- **Trees bend in the wind** (anime look): a sway added to the trees' own toon material, in the colour pass only. Shadow maps use the plain depth material, so tree shadows do not move. The classic look does not sway.
- **Birds**: small flocks of 6 circle over about half the parks and plazas in the daytime (06:00–18:36), wings flapping.
- **Flags** on the roofs of schools, banks, museums, stations, fire and police stations, libraries and clinics, swinging and fluttering. The roof height comes from each building's anime model.
- **Laundry lines** on the open plot behind about a third of houses, with three pieces of washing swaying. Drawn within 45 tiles of the view target.
- Pedestrians (existing), cyclists (C1) and water ripples (existing) complete the list. With Reduced motion on, all of it holds still.
- None of these cast shadows; one instanced draw call each (5), shown only near the view target.

### Checkpoint C cost and motion (Balanced, 14:00, full city)
| View | B3 | C3 |
|---|---|---|
| Default normal | 98 calls / 896k | 106 / 898k |
| Closer normal | 107 / 864k | 113 / 877k |
| Anime update CPU | 0.57 ms | 0.63 ms |
| Low default | 67 / 691k (A) | 75 / 693k |
| High default | 162 / 1,220k (A) | 177 / 1,237k |
| Classic Balanced / Low / High | 60 / 467k; 60 / 437k; 138 / 881k (A) | 69 / 456k; 63 / 436k; 148 / 895k |

The extra calls are the street-prop kinds (B3) and the ambient meshes (C3).

Motion check (09:00, 14:00, 18:18, 19:00, default and closer, 1× and 4×): still frames are unchanged from A at both speeds (1×: 0 ticks; 4× at 14:00: worst 410 ppm, 6/255, the same as A). Correction (found while checking F): from C3 on, the 1× pan measure in the default view is 2–3 ppm per frame, not 0 (A–C2 were 0; the closer view stays 0). At 4× it shows 5–7 ppm per frame. Both are that is the birds, flags and swaying trees themselves. With the ambient layer switched off for the test, pan returns to 0 ppm. It is intended motion, not shadow flicker; Reduced motion removes it.

### What C does not do yet
- Named residents are not individual walkers on the street, and buses and trains carry no counted passengers.
- Auto-grow builds no bus stops, stations or rail, so a demo city shows buses and trains only after you build them.
- Congestion slows cars that share a tile. There is no queueing behind a stopped car (vehicles may overlap briefly at a stop or crossing).

## Checkpoint D — Cedric in his town (done, with limits listed below)

### D1 Player, outfits, walk camera
- **Walk (G)** puts Cedric in front of his house (or near the view centre if he has none). WASD or arrows walk relative to the camera, Shift runs, drag or Q/E looks around, the wheel zooms, and G or Esc returns to the map view at the same place. He walks on grass, beach, roads, bridges, paths and rail; buildings, water and mountains block him, and he slides along walls.
- The figure wears the outfit chosen in My life (yukata, raincoat with hat, scarf, cap, or the default). A soft ring marks him.
- The follow camera pulls in when a building would hide him, using each building's roof height from the models in use.
- Position, facing and distance walked are saved in `ext.player`. Walk mode always starts off.

### D2 Activities and achievements (Space while walking; a prompt shows what Space will do)
- **Clean-up**: 12 pieces of litter a day on streets around home → scrap.
- **Treasure hunt**: 3 buried spots a day; the prompt says "near" within 8 tiles and "very close" within 3, where a sparkle also shows. Digs give coins or a fossil.
- **Photography**: parks, plazas, museums, stations, libraries, schools and banks, once each → photo album (last 60).
- **Deliveries**: take a job at a shop; an arrow marks the resident's home; delivering pays 150 and +3 friendship.
- **Job shifts**: weekdays 08:00–18:00 at a workplace; stay within 4 tiles for one in-game hour → 400.
- **Gardening**: the plot next to your house: plant, water, harvest 3 turnips 12 in-game hours later.
- **Cooking and crafting** (My life): bento (turnip + dango), grilled fish (carp), planter (3 scrap), birdhouse (5 scrap).
- **Achievements**: 17, each +100, announced in the message bar and listed in My life.
- Daily spots use fixed hashes per day around home, so a day always has the same hunt. Spots already done survive a save.

### D3 Wildlife and pets
- 9 species in their habitats (cats and dogs by houses, ducks, herons and frogs at the water, sparrows and squirrels in parks, tanuki at the trees, crows on streets), up to 10 a day around home, idling. Space watches one and logs it.
- After watching cats (or dogs) three times you can adopt one in My life; the pet trots after you while you walk.

### D4 Home interior and visitors
- **Inside my home** (My life → 🏠): a top-down tatami room whose size grows with the house level. Furniture placed at home appears there; drag to move (swapping with what is there), click and R or Turn to rotate, arrow keys to nudge. The layout is saved.
- Friends (♥ 20+) visit some evenings (17:00–22:00); Welcome gives +4 friendship, plus up to +4 more for a well-furnished room, once a day.

### Tests and checks
- `tests/game/activities.test.ts` (player movement and collisions; spots; deliveries, photos, garden, cooking, crafting; shifts; achievements and save; wildlife and adoption; damaged save block; home layout, visitors). 85 unit tests pass. Headless input check 10/10. Headless walk check: G enters walk mode, W moves, Space picks litter and watches an animal, the achievement shows, Esc leaves.

Screenshots: `docs/phase3/d1-walk.png`, `docs/phase3/d2-animal.png`, `docs/phase3/d2-life.png`, `docs/phase3/d4-home.png`.

### Limits of D
- The home interior is a 2D top-down room, not a 3D scene. Furniture icons are emoji, which the headless test browser cannot draw; Windows draws them.
- Animals idle in place; they do not wander. Wildlife and walk-mode markers show only while walking.
- The headless browser runs at about 2–3 real frames a second, so walking there looks slow; movement is time-based and normal on a real machine.

## Checkpoint E — events, generator, scenarios (done)

### E1 Festival stalls (commit 2986502)
- On days with stalls (night market every Saturday, snow festival, hanami, summer festival, school festival, Halloween, autumn market, Christmas market) up to 6 parks and plazas nearest Downtown and your house get up to 5 stalls each on the surrounding pavement: food and game stalls with striped awnings and lanterns that brighten after dark, and a red lantern-arch photo spot. A vendor stands at every stall and 2–3 visitors in front. Instanced, near the view target, both looks, no shadows.
- While walking, Space at a stall: **food** (150) gives the event's treat (dango, shaved ice, takoyaki, amazake, candy apple, roasted sweet potato); the **game** (100) wins a prize about half the time (goldfish, daruma doll, festival mask, dango); the **arch** takes a festival photo for the album. New achievement "Festival goer" (5 stalls).
- Screenshot: `docs/phase3/e1-festival.png`.

### E2 Seeded city generator (commit 15a44fb)
- Settings → City generator: city seed (or 🎲), this map or a new map from a map seed, size (village 600 / town 1,500 / city 4,200 buildings), mix (balanced, mostly homes, shops and offices, green), block size (small, normal, large), and services (schools, clinics, fire and police, libraries, bus stops).
- The same seed and options always give the same city (tested). Plain Auto-grow is unchanged: still 4,201 buildings (tested).
- Generating keeps the old save in `tiny-city.save.backup` first. A new map restarts the page. The game now starts on the map of the saved city, so a generated map stays after a reload (headless check: map seed 777 survives a reload).
- Screenshots: `docs/phase3/e2-generated.png`, `docs/phase3/e2-newmap.png`.

### E3 Scenarios and editor
- 🎯 Scenarios: the active scenario with a progress bar per goal and days left; two examples ("Green town", "Market street"); an editor with name, description, day limit, starting money, 1–10 goals (population, happiness %, money, buildings, buildings of a kind, service coverage %, land value %) and an option to include the current city as the starting point. Start it, export it as `.scenario.json`, or import a file.
- Files are validated field by field (format, version, goal types and ranges, known building kinds and services, sizes) and contain no code. A file with its own city asks before replacing yours; the city must be on the same map.
- Won and lost are announced once; progress is saved in `ext.scenario` (without the embedded city).
- Tests: `tests/game/scenario.test.ts`, `tests/game/generator.test.ts`; 92 unit tests pass. Headless: start an example, import a scenario file (won at once on a grown city), a damaged file is refused.
- Screenshot: `docs/phase3/e3-scenarios.png`.

## Checkpoint F — terrain, water, waterfront, landmarks, hours, seasons (done, with limits)

### F1 Terrain tools and water bodies
- New **Terrain** palette group: **Dig water** turns grass and beach into water (60 a tile), **Fill land** turns water and beach into flat grass (120 a tile). Two clicks for a rectangle of up to 24 × 24, with a tile preview and the price. Roads, bridges, rail and buildings are skipped. Undo restores the land.
- Corner heights follow the generator's rule (any corner touching grass is at 0), so land next to a pond stays flat and buildable. Dug water also gets a flat water surface, so a one-tile pond shows water too. Rail can bridge dug water; roads need the Bridge tool, as on the river.
- Saved as a list of changed tiles in `ext.terrain`. Old saves have none. Edits are applied before buildings load, so a house on filled land comes back. New city restores the generated map.
- No raising hills or lowering mountains: only water ⇄ land. Labelled partial for "terrain tools".

### F2 Harbour and ferries
- **Ferry pier** (2 × 1, from 300 residents, transport coverage 18) and **Harbour** (3 × 2 warehouse, containers and gantry crane, 60 jobs, from 800 residents). Both must touch water.
- With two or more piers on the same water, each pier sends a ferry to the next pier it can reach. The route is a breadth-first search over water tiles (under bridges too), smoothed. Ferries wait 6 s at each end. They are not saved.

### F3 Landmarks
- **TV tower** (3 × 3, one per city, from 2,000 residents; the red and white tower from the prototype district) and **Temple** (3 × 3, red hall, torii, stone lanterns, pines; parks coverage). Classic and anime models for all four new kinds.

### F4 Business hours and lit signs
- Opening hours per kind (`game/hours.ts`): offices and banks on weekdays only, the bakery closed on Tuesdays, the museum and library on Mondays, and so on. The hover box shows the hours and "open now" or "closed now". Deliveries start only at open shops, and shifts only at open workplaces.
- After dusk a lit sign board hangs at the front of every open shop, café, bank and office within 70 tiles of the view. It fades in with the evening and goes dark when the place closes (all 290 in view at 20:00 were gone at 23:30 in the headless check).
- Not done: the windows and sign atlas inside the merged building meshes still follow the city-wide night glow, not each building's hours.

### F5 Seasonal decorations
- Kadomatsu pairs by doors at New Year, pumpkins at Halloween, wreaths over doors during the Christmas market, Tanabata bamboo with paper strips at shops on 1–7 July, and snowmen in parks all winter. They are instanced, shown within 120 tiles of the view, and cast no shadows.

### Motion check after F, and a fix to E1
The 18:18 check found a one-frame change (28–64 ppm, 7–8/255) that started at E1. The festival stalls used Three's plain toon material, whose hard light bands step as the dusk light moves. The stall, decoration, walk-mode and player layers now use smooth Lambert shading. After the fix, at 14:00 and 18:18, default and closer, 1×: 0 ticks, 0 ppm still. Pan is 2 ppm default (ambient animation, see the C3 correction) and 0 closer.

Cost (Balanced 14:00, grown city): default 112 calls / 907k (E3 not measured separately; C3 106 / 898k), closer 119 / 888k, anime update 0.8 ms.

Tests: `tests/game/terraform.test.ts`, `tests/game/waterfront.test.ts`; 98 unit tests pass. Headless: dig a 48-tile pond by clicks, two piers and 2 ferries, fill 7 river tiles, New Year decor and signs at 20:00, signs gone at 23:30, bakery hover shows hours.

Screenshots: `docs/phase3/f1-pond.png`, `f2-ferry.png`, `f4-signs-newyear.png`, `f5-halloween.png`.

## Checkpoint G — deeper simulation (done, gentle by design)

New `game/civics.ts`, saved in `ext.civics`. It reads the main simulation after every recompute and feeds back two numbers: extra income and a happiness bonus.
- **Education**: the well-educated share moves 5 % a day towards what schools and libraries allow (20–95 %). Above 30 % it raises office income.
- **Healthcare**: clinic coverage and pollution decide how many people are off sick each day. Sick days cost a little income.
- **Networks**: network strain = 1 − the lowest of power, water and waste coverage. Low power makes power cuts possible.
- **Economy chain**: each harbour job supplies about four shop jobs. Well-supplied shops earn up to 20 % more.
- **Tourism**: attractions (TV tower 400 a day, temple 160, museum 120, pier, station, plazas, parks) times appeal (happiness, transport, culture, reputation, festival days) gives tourists a day and their spending.
- **Culture**: museums, libraries, the temple, the TV tower and plazas against the population. It adds up to +4 % happiness.
- **Gentle troubles**: at most one new trouble a day (about a 30 % chance, at most three open, never in towns under 30 buildings): a small fire where fire cover is thin, a burst pipe, a power cut when power is short, a flooded street by the water on rainy days. A marker floats over the building, and a news line names the district. Fix one in the Report (60 % of the cost, +2 reputation), or walk there and press Space (free, +3 reputation, 200 thank-you to your wallet). After three days the city fixes it at full cost. Nobody is hurt, and nothing is destroyed.
- **Reputation** (0–100) drifts daily towards happiness, services and culture, less open troubles.
- **Elections** every 28 days (from 20 buildings). The vote share comes mostly from reputation, with a small random swing. A win adds 2,000 + 500 per term to the budget. A loss is gentle: no game over, the council asks for better services, and reputation gets a fresh start at 45 or more.
- Report → **City life** shows all of it: education, healthcare, off sick, strain, goods supply, tourists and their income, culture, reputation, days to the election and the polls, the last result, the net extra income, and the open troubles with Fix now and Go.
- Effect on a plain auto-grown city (4,201 buildings): extra income −381 a day (sickness slightly outweighs tourism). Income 26,640 against upkeep 23,910 a day, so still positive. Existing saves gain these effects when loaded. An old save without `ext.civics` starts at reputation 50, the next election 28 days after day 0, and no troubles (tested).
- Also fixed: the performance panel showed "100 (auto)%"; it now reads "100% (auto)".
- Tests: `tests/game/civics.test.ts` (4). 102 unit tests pass. Headless: a trouble appears, its marker shows, the Report lists it, and Fix now clears it.

Screenshots: `docs/phase3/g-trouble.png`, `docs/phase3/g-report.png`.

Not attempted in G: separate water and power pipe networks you lay by hand (utilities remain coverage by capacity), and traffic accidents.

## Checkpoint H — story and town life (done)

New `game/story.ts`, saved in `ext.story`, `game/radio.ts`, and a 📮 **Town hall** sheet (the button shows the number of unread letters).
- **Story campaign**: eight chapters (Arrival, Neighbours, Main street, Growing up, All aboard, Festival days, Waterfront, Hometown). Each has an intro, 2–3 goals with progress bars and a city reward (1,500 to 25,000). Finishing a chapter sends a letter and announces it.
- **Noticeboard**: three different procedural jobs every morning (pick up litter, take photos, deliveries, harvest, catch fish or bugs, plant trees, build a kind), each from a named resident. Take up to three at once. They count only what happens after you take them, and the reward goes to your wallet with a thank-you letter.
- **Relationship arcs**: each resident writes when your friendship reaches 20, 50 and 80. That is three letters per personality type (18 in all), each in three languages. A save from before H gets no flood of letters for friendships it already had (tested).
- **Mail**: up to 60 letters; click one to read it, and unread letters are highlighted.
- **Collections**: district stamps (walk into each of the 9 districts), festival treats (6, bought at stalls), plus links to the wildlife log and museum counts.
- **Town radio** (📻, on by default, remembered): one line every 9 seconds at the bottom left. Lines cover the time of day, the weather, today's events, traffic, open troubles, the election poll in its last week, tourists, new noticeboard jobs, a resident's wish, and the "now playing" song. Text only; sound is in checkpoint I.
- Tests: `tests/game/story.test.ts` (4: chapter completion and reward; job counting from acceptance; letters, stamps and treats with save and load; no letter flood for old saves; every radio, story and letter key exists). 106 unit tests pass. Headless: the radio line shows, a job is taken, a friendship letter is read in the Town hall.

Screenshot: `docs/phase3/h-townhall.png`.

Limits: the campaign is linear, and chapter goals reuse existing systems; there are no cut-scenes or voiced dialogue.

## Checkpoint I — saves, onboarding, presentation, sound, controls (done / partial, see each line)

- **Save slots** (done): Settings → Save slots: three manual slots next to the autosave. Each shows the day, the building count and when it was saved; another map is marked and cannot be loaded. Load, overwrite and delete all ask first.
- **Damaged-save recovery** (done): every autosave keeps the one before it (`tiny-city.save.prev`). If the save is damaged at start-up, the game loads the previous save, or else the generator backup, keeps the damaged text in `tiny-city.save.damaged` (downloadable for a bug report) and says so. A save from another map or a newer version is never replaced. Tested in a unit test, and headless with a save cut to 200 characters.
- **Tutorial** (done): seven steps on a fresh start (road, house, zone, speed up, walk, Report, Town hall). They tick off as you do them, can be skipped, and can be restarted in Settings.
- **Minimap** (done): bottom right, N or 🗺. It shows land, water, trees, zones, paths, rail, roads and buildings (your house in gold), the view frame and your position while walking. Click or drag to move the view. It redraws at most once a second when the map changes.
- **Photo mode** (done): Shift+P or 📷 hides the interface. Five looks (natural, warm, film, black and white, dreamy). Save photo downloads a PNG with the look applied and counts towards the album and quests.
- **Tours and timelapse** (done): 🎥 glides past each district centre and landmark (3 s move, 6 s hold, slow turn). ⏩ runs the clock at 20× while the camera circles. Any key, click or wheel stops them.
- **Procedural audio** (done, off by default): 🔊 Sound. Wind; rain on rainy days; a traffic hum by car count, congestion and zoom; birdsong by day; crickets at night; festival drums on stall evenings; a chime when something is built. All of it is made with Web Audio (no recordings), with a volume setting. It is untested by ear in this environment (headless, no audio device). Cedric needs to listen on the Surface.
- **Captions** (done): Settings → Captions for sounds shows what is playing, for example "[wind] [birdsong] [chime: built]".
- **Keyboard map operation** (done): Shift + arrows moves a tile cursor relative to the screen, and Enter clicks there with the current tool. Headless: a 7-tile road was laid by keys alone. Esc hides the cursor; moving the mouse takes over again. All keys are listed in Settings.
- **Gamepad** (partial: written to the standard mapping, not tested with a real pad here): left stick pans the map or walks, right stick turns and tilts, triggers zoom, A clicks at the screen centre or interacts, B cancels, Y walks, Start pauses.
- **Touch layout** (partial: CSS and a fold button, not tested on a touch screen): on coarse pointers, buttons are at least 40 px and the text is larger. A ☰ button folds the palette and side panel away (also shown on screens narrower than 900 px). The side panel now scrolls when it is taller than the window. Pinch zoom was already there (map controls).
- Radio line moved to the top left so it no longer overlaps the message bar.
- Tests: `tests/game/recovery.test.ts`; 107 unit tests pass; headless input check 10/10.

Screenshots: `docs/phase3/i-tutorial-minimap.png`, `docs/phase3/i-photo-mode.png`.

## Checkpoint J — creating and sharing (done)

- **Visual pack editor** (Settings → Content packs → New pack, or Edit on an installed pack). It covers pack id, name, author, version, game level, the packs it needs, and an item table: id, kind, name, price, seasons, night only, museum, and decor score for furniture. Chat lines are one per line. The editor checks the pack live with the same validator the game uses to load packs and lists each problem by JSON path. Install puts the pack in this browser; Download saves the `.json`.
- **Pack versions and dependencies** (pack format 2, documented in `docs/content-packs.md`): `packVersion`, `requires` (id plus lowest version) and `minGame`. A pack is used only when its game level is met and every pack it needs is installed, new enough and usable itself. Chains resolve in dependency order; packs in a loop are refused. Settings shows why a pack is not in use. Format 1 packs load unchanged, and a newer format is refused with a clear message.
- **Share codes**: a blueprint, a scenario or a postcard view as one line of text (deflate-compressed, URL-safe base64, prefixed `TCB1.`, `TCS1.` or `TCV1.`). The code is checked by the normal parser for its kind after decoding, with size limits on both the code and the unpacked JSON. A 10 × 4 row of houses with a road is a 188-character code.
  - Blueprints: 🔗 Share code on each blueprint, and a paste box in the library.
  - Scenarios: 🔗 Share code in the editor, and a paste box that loads the scenario into the editor.
  - **Postcards**: in photo mode, type a message and press ✉ Postcard. It saves a PNG with the view in a cream frame, a caption ("Greetings from Downtown, Tiny City · day 1") and the message, and shows a view code. Places → Visit a postcard opens that view and time with the message. A view from another map is refused with its seed.
- Tests: `tests/game/sharing.test.ts` (format 1 and 2 checks, newer-format refusal, version compare, missing / old / game-level / looped dependencies and chain order, blueprint round trip shorter than JSON, damaged and foreign codes, view code sanitising). 111 unit tests pass. Headless: the editor shows errors for a bad id; installing adds the items; blueprint code → paste → imported; postcard PNG downloaded; its view code moves the camera and shows the message.

Screenshots: `docs/phase3/j-pack-editor.png`, `docs/phase3/j-postcard.png`.

Not attempted in J: online sharing (no accounts or backend, by the brief). Codes and files are passed by hand.
