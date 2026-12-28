# Phase 4: status, measurements and blockers

Brief of 2026-12-25 (checkpoints L–Z). Every item is labelled **done** (built, wired in and tested), **partial**
(what exists is listed), **not attempted**, or **untested on hardware** where it needs a real device. Headless
numbers come from Chromium with SwiftShader (no GPU, no meaningful fps) and are claims to check on the Surface.

## Final report (checkpoint Z, after L–Y)

Checkpoints L–Y are in. All of it builds, runs and is playable. Saves from phases 2–4 load, and every new string
exists in English, 繁體中文 and 日本語. The anime look, the classic fallback and the shadow behaviour are kept.
Hardware testing is still to do: fps, sound, real touch and real gamepads have only been checked headless or
with simulated input.

### Status
| Item | Status | Commits |
|---|---|---|
| L1 Hills, walls, ramps | done; water flow downhill partial | f0f3168 |
| L2 Per-building lights | done (anime look) | 58a30f9 |
| L3 Utility networks | done | 93fabc0, 33c6b2e |
| L4 Tours, ferries, icon fallbacks | done | e8b3323 |
| L5 Sound mixer | done, **unheard** | f91dd91 |
| L6 Gamepad, touch, phone layout | done, **untested on hardware** | cf6ad6b |
| M1–M2 Balance, difficulty, goals, advisor | done | 23519eb, 857048e |
| N1–N4 Looks, kits, landmarks, story content, scenarios | done; resident looks, interiors, new pets not attempted | b2230b6, 914c02e, db2562f, d4c3da9 |
| O1 Performance, save format 3 | done | 2facc13, cd08da1 |
| P Fuzz and property tests, browser QA | done | c406a23 |
| Q Interim report and guides | done | 9a55d06, 9bf4e7b |
| R Map sizes, islands, tunnels, port, airport, region, districts | done | 4a2ff97 |
| S Transit lines, street rules, freight | done; vehicles do not stop at stops | b641d93 |
| T Economy and work | done; one goods pool, no trucks | 38ce85b |
| U1 Resident life | done; families not drawn in 3D | da6847f |
| U2 Home floors, rooms, garden, contests | done; extra floors not drawn in 3D | a14c2e9 |
| V1 Climate, extreme weather, floods, energy, ecology | done; turbines do not spin | 97e4c50 |
| V2 Lakeland, waterfalls, hot springs, reserves, trails, camping, aurora | done; water does not move | 7f265de |
| W Culture, sport, tourism, media | done; no crowds drawn | d573907 |
| X Governance, challenges, challenge mode, rankings, campaign, New Game Plus | done | c13ad89 |
| Y1 Creator studio and share codes | done; building looks anime only | e355122 |
| Y2 Statistics, replay, exports, printable guide | done | e355122 |
| Y2 Local co-op | **partial**: hot-seat turns only, no split screen, no network | e355122 |
| Z Hardening and this report | done (this commit) | |

### Performance (headless, same grown demo city and views as phase 3)
Render JS time is for `view.render` only. SwiftShader has no GPU, so fps must be measured on the Surface.

| Config, view, 14:00 still | Draw calls | Triangles | Render JS (mean / worst) |
|---|---|---|---|
| Phase 3 K, Balanced default | 112 | 907k | — |
| **Phase 4, Balanced default** | **112** | **880k** | 2.30 / 2.50 ms |
| Phase 3 K, Balanced closer | 119 | 887k | — |
| **Phase 4, Balanced closer** | **119** | **892k (+0.6 %)** | 2.31 / 2.70 ms |
| Low default | 81 | 684k | 1.86 / 2.00 ms |
| High default | 185 | 1,275k | 7.37 / 13.4 ms (first view; later views 3.1–4.0) |
| Classic default | 75 | 478k | 1.70 / 2.10 ms |

- Balanced dusk and night are 116–117 calls and 900k triangles (default), and 129–130 calls and 933k (closer).
- Panning adds 4–12 calls.
- **Verdict: Balanced is no worse than phase 3.** The default view has the same draw calls and 3 % fewer
  triangles. The closer view has the same calls and 0.6 % more triangles (5k: the new kinds' details in that
  view), which is within the run-to-run spread.
- The phase-4 extras cost nothing on an ordinary day:
  - the flood water is one draw call on storm days;
  - the aurora is one draw call on aurora nights;
  - waterfalls are one small static mesh;
  - building looks replace the models they paint;
  - storm, heat and blackout effects only change colours and uniforms.

  If a heavy city is slow, the quality buttons still recover it: Low is 81 calls and 684k triangles.
- **Shadows** (dusk motion sweep, default view):
  - at 1×, 17:30 and 18:20 show 0 ticks in 120 frames;
  - at 4×, 17:30 shows 64 ticks with the worst at 122 ppm (118 after P) and 18:20 shows 1 tick;
  - shadow passes are 1 a real minute at 1× and 2 at 4×.

  This is the same behaviour as phase 3.
- **Startup and saves**:
  - ready in 0.61 s and first frame at 0.62 s (headless);
  - a 4,200-building demo city saves at 92 KB (export 4.4 ms, import 17 ms);
  - simulation 0.3–0.6 ms a frame at 4×–20×;
  - heap 42 MB at start, steady at 194 MB in a long session with a 4,200-building city (the geometry is
    135 MB of that).

### Checks run for Z
- `npx tsc --noEmit`: clean.
- `npx vitest run`: 280 pass, 1 skipped.
- `FUZZ_ROUNDS=800 npx vitest run tests/qa`: 13 pass.
- `npm run build`: OK.
- The rule check (no Three.js, DOM or `Math.random` in `src/game`): clean.
- The balance report was refreshed after each economy-touching checkpoint (T, V, W, X), with no new
  soft-locks.
- Browser:
  - QA sweep: 11 PASS, every sheet in three languages, 376 named controls;
  - mouse input: 10 PASS;
  - simulated gamepad and touch: 14 PASS;
  - responsive: phone, tablet and desktop, nothing off-screen;
  - checkpoint checks: T 12, U1 11, U2 11, V1 10, V2 10, W 10, X 12 plus the blackout check, Y1 15, Y2 10.

### Surface checklist (what Cedric must test)
1. **fps**:
   - Balanced on the grown demo city (Auto-grow): default and closer views, at 14:00, dusk and night;
   - then Low, High and the classic look;
   - read the profiler (fps, cpu, draw calls, triangles).
2. **Dusk shadows**: at 4×, watch 17:00–19:00. Shadows should slide, not flicker.
3. **Saving**:
   - reload and check the city is the same;
   - load a phase-3 save;
   - use a slot and export / import;
   - try New Game Plus (Council) and check your wallet and achievements carry over.
4. **Walk mode** (G):
   - hills and ramps;
   - a hiking trail up a mountain (Path tool on a mountain);
   - a hot-spring bath;
   - a night at a campsite.
5. **Sound**: on, then the sliders, rain and night. Say if anything is too quiet, loud or harsh.
6. **Touch and gamepad**: tap, drag, pinch, twist, hold to cancel; the pad's sticks, triggers, A / B / Y and a
   remap.
7. **Terrain and network tools**: raise, lower, level, smooth, a retaining wall, a road up a slope, and
   detailed utilities.
8. **New in R–Y**:
   - Region and Transit sheets: a tram line, a one-way street;
   - My life: a career, buying a shop, neighbourhood clubs and a story answer;
   - Inside my home: a second floor and a kitchen;
   - Nature and climate: a flood wall by the river, Lakeland in New city, an aurora night looking north;
   - Culture and tourism, and Media;
   - Council: a petition, a referendum, a blackout on a hot day with little power;
   - Creator studio: make a look and paint a shop;
   - Statistics: play the replay and print the guide.

PowerShell 5.1, in the `tiny-city` folder, one line at a time:

```powershell
git fetch origin
```
Downloads the latest commits from GitHub.

```powershell
git checkout feat/item-1-foundation
```
Switches to the phase-4 branch.

```powershell
git pull
```
Brings your copy of the branch up to date.

```powershell
npm install
```
Installs or updates the libraries the game needs.

```powershell
npm run dev
```
Starts the game. Open http://localhost:5173 in Edge or Chrome, and press Ctrl+C here to stop it.

```powershell
npx vitest run
```
Optional: runs the 281 automatic tests (about 30 seconds).

### Known limits (honest list)
- **Untested on hardware**: fps on the Surface, sound on real speakers, touch on a real screen, real gamepads.
- **Partial**:
  - local co-op is hot-seat turns only;
  - water does not flow downhill (L1);
  - building looks show in the anime look only;
  - extra home floors are not drawn on the 3D house.
- **Not drawn in the 3D town**: residents' families, crowds at matches, shows and the marathon, campers and
  bathers, strikes and flu.
- **Simplified models** (described in each checkpoint): one goods pool with no trucks; storms flood a fixed
  reach from the water; the climate is a gentle game model; rankings are against invented neighbours; no
  online features at all (by design: no accounts, backend, payments or external APIs).
- **Not attempted**: resident looks, new pets and walk-in interiors (N3); an in-game terrain or map-pack
  editor; a 3D replay.

## Interim report (checkpoint Q, after L–P)

**Where things stand.** Checkpoints L–P are done and pushed, and R–Z come next.
- Parts not attempted: new resident looks, new pets and interiors (N3).
- Parts that stay partial: water flowing down hills (L1) and per-building lights in the classic look (L2).
- Untested on hardware: sound (unheard), gamepad and touch (simulated input only) and every frame rate.

| Checkpoint | Status | Commits |
|---|---|---|
| L1 hills, walls, ramps | done; water flow down hills partial | f0f3168 |
| L2 per-building lights, neon | done (anime look) | 58a30f9 |
| L3 utility networks | done | 93fabc0, 33c6b2e |
| L4 tours, ferries, icons | done (17–21 frames left on tours) | e8b3323 |
| L5 sound mixer | done, unheard | f91dd91 |
| L6 gamepad and touch | done, untested on hardware | cf6ad6b |
| M1 balance harness, difficulty, tuning | done | 23519eb |
| M2 goals, advisor, tutorial, messages | done | 857048e |
| N1 building looks | done | b2230b6 |
| N2 district kits, shrine, night market | done | 914c02e, db2562f |
| N3 story, festivals, items, wildlife, radio, mail | done; resident looks, pets, interiors not attempted | d4c3da9 |
| N4 scenarios, presets, sample packs | done | d4c3da9 |
| O1 performance, saves, adaptive quality | done | 2facc13, cd08da1 |
| P QA hardening | done | c406a23 |
| Q this report, guides | done | 9a55d06 |

- **Balance** (M1, 3 seeds × 5 play styles × 60 days):
  - A zoned town on Normal reaches **3,328 residents** by day 60, up from 206, with a surplus of +523 a day,
    against −119 before.
  - Building by hand is **no longer an economic dead end**: it was one on every seed before.
  - Difficulties are ordered by money, and Sandbox makes everything free.
- **Performance** (O1, headless):
  - Balanced draw calls and triangles are unchanged from phase 3 K: 112 / 880k (default view) and 119 / 891k
    (closer).
  - JavaScript per render is 1.5–3 ms, and worst panning frames went down: 12.8 → 10.2 ms (default) and
    11.0 → 5.5 ms (closer).
  - Saves are half the size (174 → 87 KB) and survive full storage.
  - A 30-day session shows no memory growth.
- **Shadows and motion** (`cone.sh`, default view, after P):
  - At 1×: 0 ticks in 120 still frames at 17:30 and 18:12, worst frame 2–4 ppm.
  - At 4×: 64 ticks at 17:30 (worst 118 ppm, biggest change 4/255) and 1 tick at 18:12. These are the sun's
    own small steps, within phase 3's 4× figures (worst 410 ppm, 6/255 at 14:00).
  - Panning measures 3–4 ppm per frame, which is the ambient animation.
  - Shadow maps are redrawn 0–2 times per real minute.
- **Tests**: 196 unit, property, fuzz and balance tests. Browser scripts: `input` 10 PASS, `padtouch` 14 PASS,
  `qa` 11 PASS, `responsive` with nothing off-screen, `m2shot` 6 PASS, `n34` 5 PASS. CI is green on every
  pushed commit.
- **Screenshots**: `docs/phase4/` (l1–l6, m2, n1, n2, the screenshot baseline `p-baseline.png`).
- **Guides**: [player guide](player-guide.md) and [architecture guide](architecture.md).
- **Known issues**: the prioritised list under P below.

### Surface checklist (what Cedric must test)
1. **fps**:
   - Balanced, the grown demo city (Auto-grow), default and closer views, at 14:00, dusk and night. Read the
     profiler (fps, cpu, draw calls, triangles, the resolution line and why it is set).
   - Then Low, High and the classic look.
2. **Dusk shadows**: at 4×, watch 17:00–19:00 in the default and closer views. Shadows should slide, not flicker
   or tick.
3. **Saving**:
   - build, reload the page, and check the city is the same;
   - load a phase-3 save if you kept one;
   - try a save slot and export / import a city file.
4. **Walk mode** (G): walk up a hill and onto a ramp, and check walls stop you. Visit a shrine for a fox.
5. **Sound**: turn it on. It should fade in quietly. Try the four category sliders, rain and night. Say if it is
   too quiet, too loud or harsh.
6. **Touch and gamepad**:
   - On the Surface touch screen: tap to build, one-finger drag, pinch, twist, and hold to cancel.
   - With an Xbox-style pad: sticks, triggers, A / B / Y, the prompts, and a remap in Settings → Controller.
7. **New terrain and network tools**:
   - raise, lower, level and smooth; a retaining wall; a road up a slope;
   - Settings → Utilities → Detailed, then lay power lines and pipes and check the overlays.
8. **New content**:
   - a district kit from the blueprint library (K);
   - a night market at night;
   - New with each difficulty;
   - the Report's advice and goals.

PowerShell 5.1, in the `tiny-city` folder, one line at a time:

```powershell
git fetch origin
```
Downloads the latest commits from GitHub.

```powershell
git checkout feat/item-1-foundation
```
Switches to the phase-4 branch.

```powershell
git pull
```
Brings your copy of the branch up to date.

```powershell
npm install
```
Installs or updates the libraries the game needs.

```powershell
npm run dev
```
Starts the game; open http://localhost:5173 in Edge or Chrome, and press Ctrl+C here to stop it.

## Checkpoint L — finish the phase-3 partials

### L1 Hills, slopes, retaining walls, ramps and stairs (done; water flow partial)
- New terrain tools: **Raise** (U), **Lower** (J), **Level** (to the height of the first tile clicked), **Smooth**
  (each tile takes the rounded average of its neighbours) and **Retaining wall** (toggle). Two clicks for a
  rectangle of up to 24 × 24 tiles. Raise, lower, level and smooth cost 40 per tile and level moved; walls cost 80
  per tile, and removing them is free. Every edit is one undo step.
- Model (`game/relief.ts`): each grass tile has a whole-number level from 0 to 10 (0.4 world units, about 4 m,
  per level) and an optional wall flag. A tile is **held** flat at its own level when a building stands on it,
  when it has a wall, or when it carries a road, path or rail that would otherwise be twisted or too steep.
  Other grass tiles take the average level of their non-held neighbours at each corner, so steps become smooth
  slopes. Wherever two neighbours meet at different heights, a wall is drawn: stone where a tile is held (a
  retaining wall or foundation), earth elsewhere (a raised bank by water or mountains).
- **Slope-aware building**: a building needs every footprint tile at the same level ("The ground is not level
  there"), and then stands on that level with a stone foundation down to any lower neighbour.
- **Ramps and stairs**: roads, paths and rail may climb one level per tile. A straight road over a step becomes a
  ramp, and a path becomes a stair. A junction or bend on a slope is held flat with retaining walls. Bridges
  must start from level 0. Water can only be dug on level-0 ground.
- Everything follows the ground: road and rail geometry, lamps and light pools, street props, trees, buildings
  (both looks), shadow casters, cars, buses, walkers, cyclists, trains, the player, the pet, festival stalls,
  decorations, flags, laundry, birds, activity markers, the placement ghost and preview tiles, and the map
  overlays. Clicking on the map walks the camera ray to the ground, so a slope in front picks the right tile.
- The player cannot walk up a wall or cliff (more than a step of 0.25), but can walk up slopes and stairs.
- **Rendering**: tiles inside the edited box are dropped from the shared ground mesh and drawn by a hills mesh with
  their own corners and walls. Grass gets a little sunnier higher up and darker on slopes, so hills read from
  above. With no levels or walls the map is exactly as before, and every height query takes a fast path that
  returns 0.
- **Save**: the levels and walls are run-length encoded in the existing `ext.terrain` block. Old saves have none
  (tested). Undo snapshots include them.
- **Water flow (partial)**: water stays at level 0. Raised land beside water shows an earth bank, but there is no
  flowing water, waterfall or river editing. **Cliffs**: the rock and earth faces at banks, and walls of two or
  more levels, are the cliffs; there is no separate overhanging-cliff tool.
- Tests: `tests/game/relief.test.ts` (plateau and slopes, building levels, road ramps and the steepness limit,
  walls, lower, level and smooth, undo, save and load, old saves, walking up slopes but not walls, dig only on
  low ground).

Screenshots: `docs/phase4/l1-hills-anime.png`, `l1-hills-top.png`, `l1-hills-classic.png`.

### L2 Lit windows and signs per building (done in the anime look; the classic look keeps city-wide windows)
- Every building in the merged anime meshes carries its light schedule as a vertex attribute (`aHours`):
  - Shops, offices, banks and civic buildings have their business hours and closed days. Windows light at dusk only while they are open, and keep a dim 12 % "night light" when closed.
  - Homes have a bedtime between 22:00 and 01:00 and a wake-up time between 05:30 and 07:30, different per house, so the city goes dark gradually through the night.
  - Parks and services stay lit.
- The shaders read the clock, so nothing is rebuilt when the hour changes. Each change fades over half an in-game hour (30 s at 1×), so no window switches at once.
- Wall signs (the sign atlas) dim to 45 % at night when a shop is closed and glow 15 % brighter when it is open. Light halos fade with their building's hours too.
- The phase-3 lit boards at shop fronts now fade with their shop's hours in the shader, instead of switching on the hour. In Downtown and the Market Quarter, shops also get a neon blade sign (pink, cyan, lime, amber or violet, one colour per shop), with the same fade.
- Motion check, 1×, default and closer views: 0 ticks at 17:00, 18:00, 18:18 and 19:00 (closer 19:00 timed out). Worst single frames are 2–6 ppm, against 0–6 ppm in phase 3 K.
- Screenshots: `docs/phase4/l2-night-1930.png`, `l2-night-2130.png`, `l2-night-0030.png`.

### L3 Utility networks (done)
- **Two modes** (Settings → Utilities). **Simple** is the default and works as before: power, water and waste reach every building, and plant capacity decides the share served, with a regional floor of 65 %. **Detailed** means you lay the networks yourself (below), with a regional floor of 45 %, so nobody is ever fully cut off. Saves keep the mode in `ext.networks`; old saves load as simple.
- **Power lines** (20 a tile) and **water pipes** (25 a tile) are laid with two clicks like roads. **Remove lines** clears a rectangle for free, and bulldozing clears lines too. Lines may run along roads. Pipes cross water only along bridges, and neither can cross mountains or buildings. Lines cost 0.05 a tile per day in upkeep.
- In detailed mode a network (connected line tiles) gets the capacity of every plant within a tile of it. A building within 2 tiles of a line is on that network. Each network shares its capacity among its buildings, by residents plus jobs. An overloaded network serves less, which lowers that area's coverage, so power cuts and burst pipes (G's troubles) become more likely there.
- **Waste routes**: trucks drive up to 45 road tiles from each recycling centre. Buildings beside a reached road are served, sharing the centres' capacity.
- **Internet**: a new service and a new building, the **Internet hub** (1 × 1, 5,000, radius 24, from 300 residents). It adds a little land value and happiness. In detailed mode an unpowered hub reaches only a quarter of its radius.
- **Overlays**: Power network, Water network and Waste routes. Line tiles are striped cyan when they are fed by a plant, amber when overloaded and grey when no plant is attached. Buildings are green when served, amber when partly served and red when not served. In simple mode the overlays show the coverage per building.
- The power-line view shows wooden poles with wires (wires follow hills); water pipes show as round covers every few tiles. The Report's new **Utilities** section lists each network's buildings, load, capacity and share served.
- **Behaviour change**: the Report's power, water and waste shares now show the share actually supplied, not "homes within reach". That reach was always 100 %, so network strain and power cuts could never happen. On a city with no plants they now read 65 %.
- Tests: `tests/game/networks.test.ts` (simple mode ignores lines; detailed mode connection, partial and full service, overload; waste routes; powered and unpowered hubs; cost, upkeep, undo, save, load, bulldoze).

Screenshots: `docs/phase4/l3-lines.png`, `l3-overlay-power.png` (one row on the line, the far row not), `l3-overlay-waste.png`.

### L4 Phase-3 known issues (done; one edge case left on tours)
- **Tours no longer pass through towers.** Each frame the tour tilts the camera up just enough that the camera,
  and its view of the point it looks at, stay above the roofs. It checks now and 0.3, 0.7 and 1.2 s ahead on the
  glide, so it rises before it reaches a tower. It rises at up to 2.5 radians a second and eases back to the
  player's own tilt at 0.25 radians a second when the way is clear. The building being shown does not count as
  in the way. Timelapse uses the same rule. Code: `src/render/camera-clear.ts` (pure, unit-tested) and
  `src/ui/tours.ts`.
  - Measured on the grown demo city (4,201 buildings), whole tour in 1/30 s steps (4,337 frames, 16 stops):

    | Start view | Before: camera inside a building | Before: view through a roof | After: inside | After: through a roof |
    |---|---|---|---|---|
    | distance 18, tilt 72° | 5 frames | 763 frames | 0 | 21 |
    | distance 30, tilt 62° | 0 | 500 | 0 | 17 |

  - The frames left are all in the office quarter. There, the glide's look point is a narrow street between
    office blocks, and the camera is already nearly overhead, so a block edge still covers the street. The
    camera itself stays outside. The cost is 0.05–0.07 ms a frame, and only while a tour runs.
- **Ferries keep to open water and handle long routes.**
  - Routes are A* over water in eight directions, with no corner cutting. Each tile costs more the nearer it is
    to the bank: +4 beside the bank, +1.2 two tiles out, +0.35 three tiles out.
  - Each route is then straightened where a straight run stays at least two tiles from the bank, and its corners
    are rounded only where the rounding stays on water.
  - The old 600-tile limit is gone. Long routes cruise faster, so a trip takes about 75 s at most (normal speed
    1.6 tiles/s). Routes are cached until the terrain changes.
  - Hovering a pier says whether a ferry runs from it, or that it needs another pier on the same water.
  - Tests: `tests/game/ferries.test.ts`. On a 40 × 40 lake, no route point leaves the two-tile margin after the
    dock, and the route is under 1.4 × the straight distance. A bent three-tile channel keeps over 70 % of the
    route in its middle. A serpentine river route over 600 tiles stays on water. Separate waters get no route.
    On the real map, a corner-to-corner route is found in under 0.4 s and the reverse comes from the cache.
- **Icons no longer depend on one Windows font.**
  - Emoji use a font stack covering Windows, macOS, Linux, Android and Firefox (Segoe UI Emoji, Apple Color
    Emoji, Noto Color Emoji, Twemoji Mozilla and others).
  - At start the game draws each emoji on a small canvas and compares the result with a code point no font has.
    Where an emoji cannot be drawn, a palette button shows a letter badge taken from its own label (e.g. "Ro"
    for Road, "道" in Chinese). The home-room furniture shows the item's initial. Inline symbols (money,
    happiness, letters, stars, ticks, close buttons, the radio) switch to characters from the WGL4 set, which
    every desktop text font has.
  - **Settings → Icons** forces Emoji or Letters.
  - Tests: `tests/ui/icons.test.ts` checks that every stand-in is a WGL4 or Latin-1 character, that every
    inline `icon()` call has a stand-in, the style choice, and the badges in every language.
  - Screenshots: `docs/phase4/l4-icons-emoji-missing.png` is this build machine with emoji forced on. It has no
    emoji font, so the icons are blank: the phase-3 problem. `l4-icons-auto.png` is the same machine on
    Automatic, with letter badges. Symbols the machine can draw (▲ ▼ ≈ ✂) stay as they are.
- **Labels too**: translated labels with emoji (e.g. "🔊 Sound") go through the same rule. An emoji this machine
  cannot draw becomes its plain stand-in, or is dropped together with the space after it.

### L5 Sound mix (done; **unheard**: nobody has listened on real speakers)
- The mix is now pure functions in `src/ui/mixer.ts`, tested without speakers. `src/ui/audio.ts` turns them into
  Web Audio gains. The same voice graph renders offline (`renderOffline`, an OfflineAudioContext), so scripts
  measure the real output.
- **Volume categories** (Settings → Sound): Ambience (wind, rain, traffic), Nature (birds, crickets), Events
  (festival drums) and Interface (the build chime), under the master volume. Phase-3 sound settings load with
  the default category levels.
- **Safe defaults**: sound stays off until it is turned on. Turning it on fades in over 2 s. The master volume
  defaults to 70 %, with categories at 80 / 80 / 70 / 60 %.
- **No clipping by design**: full master volume is set so the worst-case peak of the loudest possible mix
  reaches −0.4 dBFS. That mix has every category at 100 %, rain, a festival, close up, heavy traffic, every
  voice peaking at once, and bed peaks at 4.5 × their RMS. The volume slider is linear in gain up to that
  point. A limiter at −3 dBFS stands behind it, and the measured peaks below never reach it.
- **Level-normalised beds**: each noise bed is scaled by its filter's measured RMS. Levels are the same at
  22 kHz and 48 kHz (within 1 dB), and moving the wind filter in snow or rain does not jump the level.
- **Weather and night mixes**:
  - Rain raises the wind and adds the rain bed, while birds stop.
  - Snow muffles the wind (low-pass from 380 to 260 Hz), quietens traffic and silences crickets.
  - At night traffic falls to about a third, birds stop and crickets start.
- **Ducking**: the beds dip to 55 % under the build chime and recover over 0.8 s.
- **Looping**: the noise loop is seeded and cross-faded with equal-power fades. A test checks that the level
  across the seam is within 1 dB of the loop, and that low-passed, the seam step is no bigger than any other.
  Calls (birds, crickets, drums) are scheduled on the audio clock 0.25 s ahead instead of with timers, so frame
  hitches do not bunch them.
- **Captions** show only voices loud enough to hear (above −46 dB before the master), so a category at 0 is
  not captioned. A steady sound is captioned after 0.5 s and stays 1.5 s after it stops, so captions do not
  flicker. The build chime stays captioned for 2.5 s.
- Measured offline at the default settings (8 s renders; the first 0.5 s skipped):

  | Scene | Peak dBFS (22 / 48 kHz) | RMS dBFS | Clipped samples | Captions |
  |---|---|---|---|---|
  | Day, clear, far | −20.9 / −21.9 | −33.2 | 0 | birdsong, traffic, wind |
  | Day, busy, close, 2 chimes | −15.4 / −16.3 | −28.1 | 0 | birdsong, traffic, wind |
  | Night, clear | −22.9 / −23.2 | −35.0 | 0 | crickets, traffic, wind |
  | Rain, day | −14.2 / −14.8 | −26.0 | 0 | rain, traffic, wind |
  | Snow, night | −21.3 / −20.6 | −32.7 | 0 | wind |
  | Festival evening, close, chime | −14.3 / −13.3 | −30.1 | 0 | birdsong, drums, traffic, wind |
  | Loudest: all 100 %, rain, festival, close, 3 chimes | −5.4 / −4.1 | −19.8 | 0 | drums, rain, traffic, wind |

- Live check in the browser: the master gain rises 0.04 → 0.17 → 0.30 → 0.42 → 0.52 over the first 2.3 s
  (target 0.522 at 70 %). The AudioContext runs, and captions read "[birdsong] [wind]".
- Tests: `tests/ui/mixer.test.ts` covers headroom in every weather, hour, distance and festival combination,
  the defaults, categories, the night and weather mixes, ducking, caption timing and flicker, and the loop seam.
- **What Cedric must check by ear**: whether the balance sounds pleasant, whether the default is too quiet
  (about −33 dBFS RMS on a quiet day), whether the drums are too strong, and whether the rain hiss is harsh.
  Screenshot: `docs/phase4/l5-sound-settings.png`.

### L6 Gamepad and touch (done with simulated input; **untested on hardware**: no real controller, tablet or phone)
- **Gamepad mapping** is pure (`src/ui/pad-map.ts`), read from a plain `{ axes, buttons }` snapshot:
  - The dead zone is now radial with rescaling. Inside it a drifting stick reads exactly 0; outside, output
    starts at 0 and reaches 1 at full tilt, keeping the direction, and a full diagonal is length 1.
  - Triggers zoom by how far they are pulled.
  - **Remapping** (Settings → Controller): every action can be put on any of the 17 standard buttons. The
    actions are use tool / talk, cancel, walk, pause, run, zoom in and out, and two new ones, photo mode (X)
    and places (Back). Two actions sharing a button are named in a warning. Dead zone (10–32 %), swap sticks and
    invert look are set in the same section, and Reset controller restores the defaults. Settings are kept in
    localStorage, and broken stored values are repaired.
  - **On-screen prompts** appear while a pad is connected (e.g. "Left stick move · Right stick turn · LT/RT zoom
    · A use tool · B cancel · Y walk"). They change in walk mode, follow remapping and stick swap, and come in
    all three languages.
- **Touch gestures** (`src/ui/gestures.ts`): a tap uses the tool, a one-finger drag pans, and a pinch or twist
  zooms and turns. A still touch held for 0.55 s cancels, like a right click.
  - **Fixed a phase-3 bug**: the old code compared each pointer-up only with the last pointer-down. A pinch
    whose still finger lifted last could therefore place a building. Pointers are now tracked by id, and a
    gesture that ever had two fingers down never uses the tool.
  - A pointer whose pointer-up is lost (released off the page) is dropped when the next gesture starts.
  - During a pinch the build preview stays where it was.
  - Touch screens show a one-time help chip with the gestures.
- **Phones**: the panels start folded so the city is visible, and the ☰ button moves to the top-right corner.
  The palette and side panel sit side by side at half the width each instead of overlapping, and the palette
  uses one column.
- **Tests**:
  - `tests/ui/input.test.ts`, with fake pads and replayed pointer sequences: dead zone, drift, diagonal clamp,
    NaN axes, press edges, trigger values, remap, swap and invert, repair of stored bindings, shared buttons;
    tap versus drag, pinch with a still finger (both lift orders), long press, mouse held still, right click,
    pointercancel, lost pointer-ups.
  - In the browser (`padtouch.mjs`, 14 PASS), with a fake `navigator.getGamepads` and DevTools multi-touch:
    - Gamepad: no prompts without a pad, and prompts with one. Drift does not move the view; the left stick
      pans 21.6 tiles. A places a house at the screen centre and B cancels the tool. Remapping to X updates the
      prompt, and the shared-button warning shows.
    - Touch: the help chip shows. A pinch zooms (distance 30 → 10.4) and places nothing. A one-finger drag pans
      and places nothing. A tap places a house, and a long press cancels the tool without building.
  - The phase-3 mouse test (`input.mjs`) still gives 10 PASS.
  - Note: headless frames here take about half a second and touch events arrive one per frame. The touch test
    therefore runs on the Low preset at half resolution, or a drag's first move would arrive after the
    long-press time.
- **What Cedric must test on hardware**:
  - With an Xbox-style pad: stick feel and dead zone, trigger zoom speed, prompts, remapping.
  - With a touch screen (the Surface Laptop 4 has one): tap to build, pinch, twist, long press, the help chip.
  - With a phone if one is at hand.
- **Responsive check** (`responsive.mjs`): the grown demo city at phone (390 × 844, touch), tablet (1024 × 768,
  touch) and desktop (1504 × 1003) sizes, with a check that no visible panel or button sticks out of the screen
  and that touch buttons outside the scrolling panels are at least 40 px tall. All three pass.
  - Fixed along the way: the palette and side panel ran 4 px past the bottom edge at tablet and desktop sizes,
    because their padding was not counted in their maximum height.
  - Fixed along the way: the clock-speed buttons had no tooltips until the language was changed, and the
    pause symbol (⏸) now has a fallback.
  - Screenshots: `docs/phase4/l6-phone.png` (panels folded, as phones start), `l6-phone-panels.png`,
    `l6-tablet.png` (with the touch help chip), `l6-tablet-folded.png`, `l6-desktop.png`.

### Checkpoint L summary
| Item | Status | Commit |
|---|---|---|
| L1 hills, walls, ramps, slope-aware building | done (water flow down hills: partial, as in L1) | `f0f3168` |
| L2 per-building lights, sign glow, neon | done in the anime look; the classic look keeps city-wide windows | `58a30f9` |
| L3 utility networks, simple and detailed modes | done | `93fabc0`, `33c6b2e` |
| L4 tours through towers, ferry routes, icon fonts | done (17–21 street-canyon frames left on tours) | `e8b3323` |
| L5 sound mix | done, **unheard** | `f91dd91` |
| L6 gamepad and touch | done with simulated input, **untested on hardware** | `cf6ad6b` |

## Checkpoint M — balance

### M1 Balance harness, difficulty presets and economy tuning (done)
- **Harness** (`src/game/balance.ts`). Scripted players run a city through the same Game actions a player uses
  (roads, zones, buildings), at the fastest clock, one update per in-game hour. Every day it records
  population, money, income, upkeep, happiness, the three demand bars, service coverage, utility supply,
  congestion, pollution, unemployment, unfilled jobs, a rent index (from land value), buildings and grants.
  The play styles are:
  - **zoner**: a road grid that grows ring by ring, zones painted from the demand bars, services added as the
    town grows;
  - **builder**: every building placed by hand and paid for;
  - **idle**: one street and four zoned blocks on day 0, then nothing;
  - **spender**: big civic buildings first, whatever they cost;
  - **autogrow**: the demo city, then left running.
- **Matrix**: 3 map seeds (20261220, 7, 424242) × 5 styles × 60 days on Normal; Relaxed, Challenging and Sandbox ×
  zoner / builder / spender; and village (90 days) and city (90 days) scales. Each run takes 2.5–11 s in Node.
  Full daily data: `docs/phase4/balance-before.json` (phase-3 economy, same scripted players) and
  `balance-after.json`. Run it again with `BALANCE_REPORT=after npx vitest run tests/balance/report.test.ts`.
- **Two kinds of stuck** are told apart:
  - **soft-lock**: 20 days in a row at the grant floor with upkeep above income, a real economic dead end;
  - **stalled**: 20 days in a row wanting to build, unable to afford it and not growing, a limit of the play
    style.

**What the phase-3 economy did** (before, Normal, all three seeds):
- A zoned town never got past about 200 residents. Shops and offices aimed at 0.42 jobs per resident against
  0.55 workers, so homes were never wanted for jobs. The happiness line for home demand was 0.5, above what a
  plain town reaches (about 0.38), so home demand was negative until services were built.
- Building by hand was an economic dead end on every seed (soft-lock). Every house, shop and office cost the
  city more upkeep than it paid in tax (a house: 0.7 a day in tax, 2 a day in upkeep). The town lived on the
  daily grant, 54–57 days of 60 at the floor, with net income −241 to −258 a day.
- The grant refilled any shortfall up to 5,000 every morning. Running the budget to zero paid more than a full
  22,000-resident city earned (+1,462, +631 and −61 a day on the three seeds).
- Sickness in a town without a clinic cost more than its homes paid in tax.

**Changes** (all in code comments marked "phase 4, M"):
- Private buildings (homes, shops, offices, banks) cost the city only street cleaning: upkeep house 2 → 0.2,
  apartments 10 → 2, office 20 → 4, shops 4–8 → 1–2, bank 15 → 4. Their hand-placed prices fell: house 800 →
  400, apartments 6,000 → 3,500, office 12,000 → 6,000, shops 2,000–5,000 → 1,200–3,000. Zoned growth stays
  free.
- Tax base: residents 2 → 1.75, shop jobs 6 → 1.8, office jobs 5 → 0.8 per day before the tax rate.
- Demand: shops aim at 0.14 jobs per resident (was 0.12) and offices at 0.36 (was 0.30). The happiness line
  for home demand moved from 0.5 to 0.42. A young town draws newcomers (+0.25 home demand, fading out by 1,500
  residents).
- Grant: tops up towards the floor by at most a cap a day (Normal: 1,500 towards 5,000).
- Sickness cost 1.5 → 0.5 per sick resident (before tax). Roads 40 → 25 a tile.
- Milestone rewards scale with the milestone (3,000 + 0.6 × population: 3,060 at 100, 21,000 at 30,000; was a
  flat 5,000).
- **Difficulty presets** (`src/game/difficulty.ts`, saved; saves from before phase 4 load as Normal):

  | Preset | Start money | Grant floor / cap a day | Income | Upkeep | Zone growth | Notes |
  |---|---|---|---|---|---|---|
  | Relaxed | 150,000 | 10,000 / 4,000 | ×1.15 | ×0.85 | ×1.25 | |
  | Normal | 100,000 | 5,000 / 1,500 | ×1 | ×1 | ×1 | |
  | Challenging | 60,000 | 2,000 / 600 | ×0.9 | ×1.15 | ×0.8 | no fail state |
  | Sandbox | 1,000,000 | kept at 1,000,000 | ×1 | none | ×1.5 | everything free and unlocked |

**Before → after** (Normal, town scale, day 10 / 30 / 60, mean of the three seeds; per-seed numbers in the JSON):

| Play style | Population | Money at day 60 | Net a day at 60 | Happiness | Unemployed / unfilled jobs | Days at grant floor | Soft-lock |
|---|---|---|---|---|---|---|---|
| zoner, before | 172 / 199 / 206 | 82,264 (unspent) | −119 | 0.35 | 0 % / 26 % | 0 | no (stalled at 200) |
| zoner, after | 389 / 1,445 / 3,328 | 3,829 (spent on growth) | +523 | 0.63 | 1 % / 1 % | 6 | no |
| builder, before | 98 / 247 / 477 | 1,000 | −250 | 0.35 | 0 % / 37 % | 57 | **yes, every seed** |
| builder, after | 134 / 309 / 543 | 1,200 | +75 | 0.35 | 0 % / 44 % | 47 | no |
| idle, before | 50 / 51 / 51 | 89,284 | −37 | 0.34 | 54 % / 0 % | 0 | no |
| idle, after | 59 / 61 / 62 | 89,058 | +7 | 0.35 | 62 % / 0 % | 0 | no |
| spender, before | 539 / 680 / 677 | 6,837 | −59 | 0.66 | 0 % / 26 % | 26 | no (stalled) |
| spender, after | 504 / 1,425 / 2,688 | 4,027 | +609 | 0.60 | 1 % / 3 % | 15 | no |
| autogrow, before | 22,265 / 22,520 / 22,351 | 195,160 | +677 | 0.49 | 0 % / 53 % | 0 | no |
| autogrow, after | 22,265 / 22,520 / 22,351 | 423,223 | +4,555 | 0.49 | 0 % / 53 % | 0 | no |

Other runs (after, seed 20261220):
- **Relaxed**: zoner 2,979 at day 60, with 33,631 left; builder 921; spender 4,710.
- **Challenging**: zoner 2,661, with 2,502 left and +236 a day. The builder (191) and the spender (476, −19 a
  day) stall. The spender is not a soft-lock, because it is never 20 days in a row at the floor; raising
  taxes or removing a museum gets it out. Challenging has no fail state.
- **Sandbox**: zoner 3,213, spender 4,829.
- **Village** (2 rings): zoner levels off at 1,426 with 64,029 left, which is the land limit.
- **City** (7 rings, 90 days): zoner 4,582, with no stall.

Congestion stays at 0 in every run: no road tile reached the busy threshold at these sizes (measured, not
assumed). Pollution stays 0.04–0.10 and the rent index 750–1,420 a month.

**What is still off, and stays as the player's job**:
- The idle town (homes and shops only) stalls at about 60 residents with 60 % unemployed, because nobody zoned
  offices. The new hints say so (M2).
- Building by hand is slow (about 540 residents in 60 days) because every building is paid for. The hints
  point to zoning.
- The demo city earns +4,500 a day at 22,000 residents. A rich late game is intended: landmarks and expansions
  are the money sinks.
- **Tests**: `tests/balance/balance.test.ts` (7 regression tests, about 30 s):
  - a zoned town passes 1,000 residents in 30 days with a positive budget, happiness over 0.5, and
    unemployment and unfilled jobs under 25 %;
  - hand building is never a dead end, and overspending ends with a positive budget;
  - difficulties are ordered by money;
  - the grant is capped;
  - Sandbox makes everything free and unlocked; difficulty is saved, and old saves load as Normal;
  - new-game money follows the difficulty.
  - Two phase-3 tests now read the new rules (grant cap, prices from the catalogue).

### M2 Difficulty in the game, sandbox clarity, goals, advisor, tutorial, empty states and messages (done)
- **New city** now asks which difficulty to play, in a dark choice box. Each option has a one-line explanation.
  The phase-3 box was English-only, including its Cancel button; it is now translated.
- **Settings → Difficulty** changes the rules from now on and explains that money and the city stay as they are.
- **Sandbox is obvious**: the money line reads "free" and the title line names the difficulty (Relaxed,
  Challenging or Sandbox; Normal shows nothing). Money tips are not shown in sandbox. The old "Free building
  (sandbox)" policy is renamed "Free building (no prices; the difficulty stays)", so the two are not confused.
- **Goals** (`src/game/goals.ts`, saved), shown in the Report. Finishing a stage pays a reward (none in
  sandbox):

  | Stage | Goals | Reward |
  |---|---|---|
  | Early | 10 road tiles; homes, shops and offices zoned; 200 residents; a park or plaza | 2,000 |
  | Mid | 1,500 residents; a clinic and a school; income above spending three days running; a bus stop, station or pier | 6,000 |
  | Late | 10,000 residents; solar farm, water works and recycling centre; a landmark; 70 % happiness with 5,000 or more | 15,000 |

  The scripted zoner finishes the early stage by day 20. A save from before phase 4 ticks off what it already
  has without paying rewards.
- **Advisor** (`src/game/advice.ts`): specific tips from the city's state, most urgent first. With no tool in
  hand the top tip leads the hint line, refreshed every 2 s; the Report lists up to four. Examples:
  - "52% of workers have no job: zone offices or shops."
  - "Building homes by hand costs money; zoned land is built by residents for free."
  - "You spend 120 a day more than you earn: raise taxes a little…"

  The tips cover:
  - getting started: the first road, then homes;
  - jobs, homes, shops and office room, and that offices need 2 × 2;
  - services in the order a town needs them: park, clinic, school, police, fire, buses, utilities;
  - money: losing money, the grant, taxes too high;
  - general unhappiness.

  Room is counted where the zone's usual building could really grow (`Land.room`).
- **Tutorial**: the zoning step names all three zone types and says they are free and that homes need jobs.
  The Report step mentions advice and goals.
- **Empty states**: the Report says "Nothing pressing" when there is no advice, explains that the chart starts
  after the first full day, and says "No news yet" when there is none.
- **Messages**: "Not enough money" for a building now ends "…Income arrives every morning; zoned land grows for
  free." This is translated in Traditional Chinese and Japanese. The "Remove your house?" confirmation, also
  English-only before, is translated too.
- **Tests**: `tests/game/advice.test.ts` (9):
  - tips for an empty map and for a road only;
  - "needs jobs" for the idle town and "zones are free" for the broke hand-builder;
  - no money tips in sandbox; tips ordered and capped;
  - the early stage pays once, and goals are saved;
  - old saves tick off goals without rewards; sandbox goals pay nothing;
  - the money message in all three languages.

  In the browser (`m2shot.mjs`, 6 PASS): the empty-map tip; the chooser with four options; sandbox shows "free"
  and its name, and costs are 0; the Settings description; the town tip changes to the jobs tip; and the Report
  shows advice and goals. The phase-3 mouse test still gives 10 PASS.
- Screenshots: `docs/phase4/m2-newgame.png`, `m2-report.png`, `m2-tip.png`.

## Checkpoint N — content and art

### N1 Building variants, roofs, signs, awnings, decoration and a playground (done)
- **New looks** in the anime style (`src/render/anime/variants.ts`). They are added at the end of each kind's
  variant list, so variants 0 to n−1 and every saved city look exactly as before:
  - **Houses** (4 → 8 looks):
    - a machiya townhouse with a wooden lattice, a tiled eave, a noren and a lantern;
    - a modern house with offset white boxes, a timber panel, solar panels and a carport;
    - an old farmhouse with a big hipped roof, an engawa, a pond, stepping stones and a stone lantern;
    - two narrow row houses.
  - **Apartments** (3 → 5): a danchi slab (balcony stripes, stair towers, laundry, a playground strip,
    bicycles), and a mixed-use block with two ground-floor shop fronts (awnings, lit fronts, signs from the
    sign atlas) and flats above.
  - **Offices** (4 → 6): a stepped tower with planted terraces, and a slim glass tower with a lit crown and an
    aircraft light.
  - **Parks** (2 → 3): a playground with a slide, swings, a sandpit, a spring rider, benches and trees.
  - **Small shops** (cafe, bakery, bookshop, clothing: 1 → 3 looks): planters, an A-board and a bicycle; or
    nobori banners, a bench and a string of lanterns.
- New buildings and auto-grow pick from all looks, so the demo city now mixes them in.
- **Instanced and LOD-scaled**: the new looks go into the same merged chunk meshes as the rest, so they add no
  draw calls. Their far versions keep the silhouette with front and side windows only. Triangles (near / far):
  machiya 134 / 48, modern 254 / 72, farmhouse 168 / 42, row houses 168 / 78, danchi 834 / 154, mixed-use
  610 / 162, terrace tower 788 / 162, crown tower 1,382 / 296, playground 419 / 210. For comparison: house
  look 0 is 284 / 66, apartments 0 is 715 / 156, office 0 is 414 / 88.
- **Classic look**: the classic models are unchanged. Phase-4 looks use an older classic model and share its
  instanced mesh, so the classic look gets no extra draw calls.
- **Performance** (headless, the grown 4,201-building demo city, Balanced, 14:00), phase 3 K → N1:

  | View | Draw calls | Triangles |
  |---|---|---|
  | default | 112 → 112 | 907k → 880k |
  | closer | 119 → 119 | 887k → 892k |

  Dusk and night: 117 / 901k and 116 / 900k (default), 124 / 910k and 123 / 908k (closer). Update CPU stays at
  0.65–0.96 ms. **Balanced is not slower.**
- Screenshots: `docs/phase4/n1-variants-day.png`, `n1-variants-dusk.png`, `n1-variants-night.png`,
  `n1-variants-classic.png`. They show the new looks in two rows (top: four houses and five shop looks; bottom:
  danchi, mixed-use, terrace tower, crown tower, playground).

### N2 District kits and two new landmarks (done)
- **Ten district kits** (`src/game/kits.ts`): built-in blueprints at the top of the blueprint library (K). Each
  is placed like any blueprint (checked, priced, one undo step, R turns it). The kits are a shopping street,
  station plaza, school campus, harbour, shrine and temple grounds, night market, office quarter, old town
  (machiya and farmhouses), parkland and waterfront.
  - Harbour and waterfront need water along their east side: the shore, or a canal dug with the terrain tools.
  - Kits mix in the N1 looks, zones, paths and cherry trees.
- **New buildings** (anime and classic models, three languages, palette buttons):
  - **Neighbourhood shrine**: 2 × 2, 4,000, from 200 residents. It has a torii, a rope, a sacred tree and
    stone lanterns, and gives park calm in a radius of 9 tiles.
  - **Night market**: 3 × 2, 7,000, from 600 residents, 16 shop jobs. It has three striped stall bays and
    strings of lanterns, opens 17:00–24:00 (its lights follow its hours), and draws tourists (attraction 60).
- **Tests**: `tests/game/kits.test.ts` checks that all ten kits are valid blueprints and that each pastes whole
  on open land in a sandbox city; shore kits paste after a canal is dug beside them. It also checks the new
  kinds' service and hours. In the browser the library lists the ten kits, and four of them were pasted for
  the screenshots.
- Screenshots: `docs/phase4/n2-kits-list.png`, `n2-kits-day.png`, `n2-kits-dusk.png` (shopping street, night
  market and old town).

### N3 Story, festivals, items, recipes, wildlife, radio, paper and mail (done)
- **Three more story chapters** follow the phase-3 campaign. Saves that finished chapter 8 continue into them:
  - **Shrine Day**: two shrines, a temple and seven district stamps; pays 12,000.
  - **Night Lights**: two night markets, eight stall visits and 800 tourists a day; pays 15,000.
  - **Green City**: twelve parks, 40 trees and 20,000 residents; pays 30,000.
- Noticeboard build wishes now include the shrine and the night market.
- **Festivals**: a spring shrine festival (3–5 May, stalls, dango), Tanabata (6–7 July, stalls, shaved ice) and
  autumn moon viewing (15–17 September), each with a news line and a radio mention.
- **Items** (17): six pieces of furniture for the home room (tatami mat, folding screen, goldfish tank, bonsai,
  record player, rice cooker) and four clothes (happi coat, straw hat, running shoes, kimono). Food: rice ball,
  mochi, ramen. Two museum exhibits (painted fan, celadon vase), plus an eel (summer and autumn nights) and a
  bell cricket (autumn nights). All are named in the three languages.
- **Recipes** (5): mochi, ramen, rice ball, a crafted bonsai and a goldfish tank.
- **Wildlife**: foxes live by shrines and temples, and owls in the trees at night. Both count towards the
  wildlife log.
- **Radio**: night-market lines (tonight, soon, open), a shrine line naming its district, a seasonal tip and
  four more songs (10 in all).
- **Newspaper**: a weekly feature about the most populous district, in six rotating topics.
- **Mail**: the town hall writes at the start of each season.
- **Not done in N**:
  - new resident looks or clothing colours on the walkers;
  - interior models beyond the home room's grid;
  - new pet species (pets are still the cat and dog).

  These are **not attempted**.
- **Tests**: `tests/game/content.test.ts` checks every key built at run time (chapters, events, species,
  seasons, songs, features, kits) in all three languages, the new items' names, that recipes use real items,
  the festival dates, foxes by a shrine, the new radio lines and the seasonal letter.

### N4 Scenarios, generator presets and sample packs (done)
- **Five more built-in scenarios**: Old town revival, Night market nights, Commuter town, City of learning and
  Tight budget (starts with 15,000). All seven built-in scenarios are now translated; in phase 3 their names
  and descriptions were English-only. Player-made scenarios keep their own text.
- **Generator presets** (Settings → City generator → Preset): Village, Old town, Garden city and Downtown. Each
  sets size, mix, block size and services together.
- **Sample content packs** in `docs/packs/`, all format 2: `autumn-evenings.json`, `night-market.json` and
  `old-town.json`. The last one requires the autumn pack, to show dependencies.
- **Tests**: `tests/game/samples.test.ts` checks that every sample pack parses, and that the built-in scenarios
  are valid and translated. In the browser (`n34.mjs`, 5 PASS) the new scenarios are listed, Japanese names
  show, the generator has its presets, a preset applies, and there are no page errors.

### Checkpoint N summary
| Item | Status | Commit |
|---|---|---|
| N1 building looks | done (anime look; classic reuses its models) | `b2230b6` |
| N2 district kits, shrine, night market | done | `914c02e`, `db2562f` |
| N3 story, festivals, items, recipes, wildlife, radio, paper, mail | done; resident looks, interiors and new pets not attempted | `d4c3da9` |
| N4 scenarios, generator presets, sample packs | done | `d4c3da9` |

Performance: measured after N1 and unchanged since (N2–N4 add no rendering unless the new buildings are
placed, and those are merged into the chunk meshes like the rest). Balanced is no slower than phase 3 K.

## Checkpoint O — performance

All numbers are headless Chromium with SwiftShader (software GPU) on the build machine. They show **JavaScript
cost, draw calls, triangles and counts**; frame rates here mean nothing. "Before" is `d4c3da9` (end of N),
measured in a separate checkout on the same machine and run straight after "after".

### O1 Profile, saves, adaptive quality and hot paths (done)
**Profile** (`oprof.mjs`, `cpuprof.mjs`, `frameloop.mjs`, `omatrix.mjs`; the grown 4,201-building demo city):
- **Startup**: set-up finished 534 ms after the page started, first frame at 541 ms.
- **Generation**: auto-grow of the 4,200-building demo city takes 600 ms.
- **Save and load**:
  - A full city save is 174 KB of JSON before O1 and 87 KB after (measured, the 4,201-building city).
  - Making it takes 2.7 ms, writing it to localStorage 0.3 ms, parsing it 0.7 ms, and loading it into the game
    8 ms.
- **Simulation**: 0.3–0.5 ms per update. Over a second of play it costs 0.8–1.7 ms at 1× and at 4×, depending
  on the preset (traffic agents).
- **Main loop**: 5.2 ms of JavaScript per frame before and 5.2 ms after (median 5.0 → 4.6 ms), Balanced,
  default view, 4×. A CPU profile of 12 s of play finds no single hot spot: traffic instancing 0.7 ms a frame,
  the HUD 0.3 ms, reading `performance.memory` 0.26 ms (now twice a second), and saving.
- **Shadow redraws**: 1 pass per real minute at 1× and 2 at 4× (Balanced and High); 0 on Low and in the
  classic look.
- **Memory and long sessions**: after warm-up the JS heap is 178 MB. It is 190 MB after 15 in-game days at 20×
  with panning (new chunks built) and 191 MB after 15 more days. GPU geometries go 126 → 131 → 131 and textures
  stay at 7; news is capped at 40 and mail at 60. **No growth in the second half: no leak found.**

**Changes**:
- **Save format 3**: buildings are packed into one base64 string, 6 bytes each, instead of a JSON list, and the
  road and tree layers into base64 run lengths (value byte plus a varint count) instead of number lists.
  Buildings go from about 92 KB to 34 KB; the whole demo-city save goes from 174 KB to 87 KB (a test keeps it
  under 100 KB).
  - Version 1 and 2 saves (phase 2 and 3) migrate on load and give back the same city (test). A version 3 save
    in an older game is refused with "from a newer Tiny City", as before.
  - Save slots read the building count without unpacking.
- **Full storage**: when the browser refuses a save, the game removes the spare copies one at a time (the
  damaged copy, the generator backup, the previous save) and tries again. It then says "Saved. Storage was full,
  so spare backup copies were removed." (translated). If the save still does not fit, it shows the existing
  clear refusal. Tested with a size-limited store.
- **Idle saves**: the camera was saved every 15 s by rewriting the whole save, even with nothing changed. It
  now saves only when the view moved (city changes still autosave as before).
- **Chunk merges**: building the merged chunk meshes made two small arrays per vertex. It now writes straight
  into the buffers, and the picture is unchanged: before/after screenshots differ only in moving cars, walkers
  and petals. Worst frames while panning, before → after: Balanced default 12.8 → 10.2 ms, closer 11.0 →
  5.5 ms; Low 13.4 → 10.4 ms; High 14.6 → 13.3 ms.
- **HUD**: text is written to the page only when it changed, and the heap size is read twice a second.
- **Automatic quality, explained and overridable**:
  - The profiler line now says why the resolution is what it is: "full", "auto: lowered at 38 fps", "auto:
    raised at 60 fps", "auto: held for 120 s (frame rate on the edge)" or "set by you (80%)".
  - With automatic quality off, **Settings → Resolution** sets 100 / 90 / 80 / 70 / 60 %.
  - The phase-3 anti-oscillation rules are unchanged; they are already tested and step one 10 % step at a time.

**Render matrix** (`omatrix.mjs`; JS ms of one `render()` call, mean of 12 frames, with the worst in brackets;
draw calls / triangles). Draw calls and triangles are identical before and after, so one value is shown:

| Config | View | Day still | Day pan | Dusk still | Dusk pan | Night still | Night pan | Calls / tris (day still) |
|---|---|---|---|---|---|---|---|---|
| Low before | default | 1.87 | 4.27 (13.4) | 1.73 | 2.57 | 1.60 | 2.57 | 81 / 684k |
| Low after | default | 1.65 | 3.88 (10.4) | 1.70 | 2.48 | 1.65 | 2.33 | 81 / 684k |
| Low before | closer | 2.22 | 2.30 | 1.77 | 2.54 | 1.72 | 2.37 | 100 / 731k |
| Low after | closer | 1.72 | 2.24 | 1.66 | 2.45 | 1.65 | 2.52 | 100 / 731k |
| Balanced before | default | 2.11 | 4.54 (12.8) | 2.28 | 3.01 | 2.05 | 2.76 | 112 / 880k |
| Balanced after | default | 2.32 | 4.63 (10.2) | 2.03 | 3.04 | 1.95 | 2.97 | 112 / 880k |
| Balanced before | closer | 2.12 | 3.58 (11.0) | 2.23 | 2.72 | 2.34 | 2.70 | 119 / 891k |
| Balanced after | closer | 2.11 | 2.93 (5.5) | 2.30 | 2.88 | 2.49 | 2.68 | 119 / 891k |
| High before | default | 11.63* | 5.23 (14.6) | 3.17 | 3.98 | 3.07 | 3.77 | 178 / 1,236k |
| High after | default | 9.30* | 5.43 (13.3) | 3.24 | 4.01 | 3.01 | 3.92 | 183 / 1,262k |
| High before | closer | 2.97 | 3.89 | 3.21 | 3.70 | 3.17 | 3.73 | 165 / 1,153k |
| High after | closer | 3.03 | 3.65 | 3.19 | 3.65 | 3.07 | 3.99 | 165 / 1,154k |
| classic before | default | 1.55 | 2.63 | 1.52 | 2.78 | 1.47 | 2.58 | 75 / 478k |
| classic after | default | 1.59 | 2.64 | 1.67 | 2.76 | 1.62 | 2.65 | 75 / 478k |
| classic before | closer | 1.53 | 1.95 | 1.52 | 2.12 | 1.48 | 2.10 | 90 / 411k |
| classic after | closer | 1.55 | 2.08 | 1.64 | 2.38 | 1.53 | 2.18 | 90 / 410k |

\* High's first cell still includes building its wide detailed area.

- Dusk and night add 5–25 draw calls: lit windows, signs and halos.
- At 1× and 4× the simulation costs are as listed above, and shadow passes are 0–2 per real minute in every
  configuration.
- **Honest summary**: the render path's JavaScript was already small (1.5–3 ms). O1 shortens the panning
  spikes, makes saves half the size and safer, removes idle full saves, and explains the automatic resolution.
  It does not change draw calls or triangles, so **GPU cost on the Surface should be the same as at the end of
  N**. That is untested on hardware.

## Checkpoint P — QA hardening

### P1 Property and fuzz tests, old saves, edge cities (done)
- `tests/qa/fuzz.test.ts` (9 tests, seeded so failures reproduce; `FUZZ_ROUNDS=800` for a long local run,
  which passed). It covers:
  - **saves**: random structural mutations and text damage. Nothing throws; refusals carry a message and leave
    the city exactly as it was; saves that still load give a consistent city that keeps running;
  - **interrupted imports**: a save cut at every tenth of its length is refused cleanly;
  - **content packs, blueprints and scenarios**: mutated files never throw. Accepted packs have valid items,
    accepted blueprints paste all or nothing, and names stay plain text;
  - **city**: 240 random road, building, zone, bulldoze, terrain, undo and redo steps keep the occupancy map
    consistent with the buildings, and the city saves and loads to itself;
  - **networks**: random lines and pipes in detailed mode keep every share between 0 and 1;
  - **economy**: random taxes, funding, policies and money (including NaN, Infinity and deep debt) keep every
    number finite and in range, and the grant always climbs out of debt;
  - **residents**: random chats, gifts, purchases, sales, deposits, loans and repayments keep wallets,
    friendships and inventories in range;
  - **determinism**: the same seed and the same actions give the same save, byte for byte;
  - **no money**: every kind is refused with a message.
- `tests/qa/old-saves.test.ts`: **real phase-2 and phase-3 saves**, written by the games at `e78ff95` and
  `c97caab` (fixtures in `tests/fixtures/`), load with every building and their money. They get Normal
  difficulty and simple utilities, play on for three days, and save again as format 3. An empty city and the
  full demo city also save and load; five copies of the full city fit in under 10 % of a 5 MB localStorage.
  (Full storage was tested in O1.)
- **Bugs found and fixed**:
  - The five new recipes from N3 had no labels, so the My life sheet threw an error and would not open in any
    language. A missing text now shows its key and logs a warning instead of breaking the page, and the
    content test covers recipe labels.
  - A file with off-map or overlapping buildings loaded the rest silently. It now says "N could not be placed
    (damaged or overlapping) and were left out" (translated).
  - Escape closed a sheet only when the focus was inside it. It now closes the top sheet from anywhere, and a
    confirmation box above a sheet still takes Escape first.
  - In Chinese the side-panel buttons broke one character per line, making buttons 88 px tall. They now keep
    words whole and are 31 px tall.
  - Four file inputs had no accessible name, and the My life and pack editor sheets had no dialog label.
  - A built-in scenario in progress lost its translated name after a reload. It now keeps its key.

### P2 Browser QA (done)
`qa.mjs` gives 11 PASS:
- **screenshot regression**: a fixed scene is compared against `docs/phase4/p-baseline.png`; 0.27 % of pixels
  differ, from petals and water, against a 1 % limit;
- **i18n sweep** in English, Traditional Chinese and Japanese: every sheet opens, with no raw keys and no
  clipped buttons;
- **accessibility**: all 238 controls have an accessible name, every sheet is a labelled dialog, and Tab focus
  shows an outline;
- **keyboard only**: 1, Shift+arrows and Enter lay a road, and Ctrl+Z undoes it;
- **soak**: 90 s at 20× while panning with no page errors or missing text (heap 45 → 45 MB);
- **damaged save**: the previous save loads, the damaged copy is kept, and the player is told.

Also re-run: `input.mjs` 10 PASS, `padtouch.mjs` (simulated gamepad and touch) 14 PASS, `responsive.mjs`
(phone, tablet, desktop) with nothing off-screen. Unit tests: 196 pass.

### Known issues (prioritised)
1. **High: untested on hardware.** Frame rate and GPU cost on the Surface Laptop 4, sound by ear, a real
   gamepad, the Surface touch screen and phones. Every number here is headless.
2. **Medium: tours in the office quarter.** 17–21 frames of a 4,337-frame tour still have a block edge across
   the street being looked at, when the camera is nearly overhead (L4). The camera never enters a building.
3. **Medium: water does not flow down hills.** Hills, walls and ramps are done, but rivers do not follow
   terrain edits (L1, partial).
4. **Medium: classic look.** It keeps city-wide window lights, not per-building hours (L2), and shows older
   models for the N1 looks.
5. **Low: no congestion.** Traffic never reached the busy threshold in any balance run, so congestion reads 0 %
   (M1).
6. **Low: stale radio time.** After a jump in time, the radio's greeting can name the old hour for up to 9 s.
7. **Low: goldfish.** The festival goldfish can also be caught in rivers (phase-3 data; it is not a museum fish).
8. **Low: grammar.** "1 buildings" in the load message.
9. **Not attempted in N:** new resident looks, new pet species, interiors beyond the home room.

## Checkpoint R — regions

### R1 Map sizes, islands, tunnels, port and airport (done)
- **Map sizes**: Small 192, Standard 256 and Large 384 tiles a side. **Map type**: Mainland (as before) or
  Islands (one big island with a ridge of hills and three small islands).
  - Both are chosen in Settings → City generator → New map; the page restarts on the new map. The save records
    size and type (format 3 `mapStyle`; saves without it are Mainland), and a save from another map is refused
    as before.
  - District centres, labels, tours, search and the festival and auto-grow starting points scale with the
    map; in phase 3 they were fixed to 256.
- **Tunnels**: a road may run through the mountains, at most 48 tiles, if it comes out on the other side or
  reaches the map edge (the way to a neighbouring town). Tunnel tiles cost 150 and road tiles 25; the preview
  shows the price and the tunnel length.
  - The road and its cars run on underground, hidden by the mountain, with a concrete portal at each mouth.
  - Street lamps and props are not placed inside.
- **Container port** (4 × 3, 30,000, from 3,000 residents, by the water, 90 jobs, some pollution): quay,
  stacked containers, two gantry cranes. It trades by sea (R2).
- **Airport** (6 × 4, 80,000, from 8,000 residents, one per city): runway with markings and lights,
  terminal, control tower and a parked plane. It is loud (noise 0.6), serves transport in a radius of 40,
  links every neighbouring town and draws tourists.
- Large map, 4,207 buildings, Balanced, 14:00: default view 114 calls / 1,106k triangles, closer 103 / 983k,
  whole map 84 / 957k.
  - The bigger terrain costs about 0.2 M triangles more than the Standard map, which is 112 / 880k.
  - **The Large map is over the 1.0 M budget in the default view; Low recovers it.** Untested on the Surface.
- The islands map with 1,446 buildings: 85 calls / 508k.
- Tests: `tests/game/region-maps.test.ts` checks that islands are mostly sea, with separate islands and
  Downtown on land, and that a Large map builds, grows, saves and loads. A save from another size or type is
  refused, and a Small islands map grows. A tunnel through the ridge is priced as one, and a road ending inside
  the mountain is refused. The port must be by water, and there is one airport per city. In the browser
  (`r1shot.mjs`, 3 PASS) a new islands map starts from the generator, and a tunnel, a port and an airport are
  built.
- Screenshots: `docs/phase4/r1-islands.png`, `r1-tunnel.png`, `r1-airport.png`, `r1-port.png`, `r1-large.png`.

### R2 Region: neighbours, links, commuting, trade, shared services, tourism, satellite towns (done)
- **Four neighbouring towns** lie beyond the map edges (`src/game/region.ts`). Each has a name, a speciality
  (industry, farming, tourism, university or fishing) and a population. They are the same for the same map.
- **Links**:
  - **road** or **rail** that reaches a town's edge of the map (often through a tunnel on the mainland's
    mountain edges);
  - **sea**, when that edge has water and the city has a container port, ferry pier or harbour;
  - **air**: an airport links all four.
- **Every morning**:
  - **Commuters**: spare jobs draw workers from linked towns, and spare workers commute out. Both are capped by
    the towns' size and the links.
  - **Trade**: with a sea link the port exports, more with industry and fishing towns linked. The harbour and
    port import goods.
  - **Tourism**: visitors from linked towns, twice as many from tourism towns. They add to the city's tourists.
  - **Money**: commuters, visitors and exports pay into the daily income, shown as region income.
  - **Growth**: linked towns grow faster. A town that passes 5,000 people becomes a **satellite town** (news
    line, highlighted in the view).
- **Shared services**: buy power, water or waste capacity from the region, each worth 4,000 residents for 90 a
  day. It raises the supplied share and counts in upkeep. Saved.
- **Region view** (Region button): the map in the middle and the four towns around it, with a line per link.
  It lists each town's links (or how to link it), the day's flows and money, the utility purchases, and the
  districts (R3).
- Tests: `tests/game/region.test.ts`:
  - the neighbours are stable, and an empty map is unlinked;
  - a road (and tunnel) to the west edge links the west town, and an airport links all four;
  - after linking, commuters, visitors and income appear, and the linked town grows faster than an unlinked
    one;
  - bought power raises the share, costs the fee, and survives save and load.
- Screenshot: `docs/phase4/r2-region.png`.

### R3 District character, heritage, redevelopment, gentrification (done)
- **Character**: each district is labelled homes, shopping, business, culture, green, harbour, mixed or still
  empty, from what is built there.
- **Heritage** (a checkbox per district in the Region view, saved): old houses (looks 0–3) are never
  redeveloped there, and each one adds visitors (up to 400 a day).
- **Redevelopment**: where land value is over 0.55 and the district is not heritage, now and then an old
  house is rebuilt in a newer look (modern house or row houses), at most two a day, with a news line.
- **Gentrification**: when a district's land value rises by more than 0.04 in a week (and it is not heritage),
  it shows "rents rising fast" and a news line says long-time residents are moving away. Each such district
  costs 1 % happiness. The first week of a new or loaded city only notes the values.
- Tests (in `tests/game/region.test.ts`):
  - characters are assigned;
  - heritage stops redevelopment, while redevelopment happens elsewhere, and heritage is saved;
  - a fast rise marks gentrification and costs happiness, and heritage stops it.
- **Partial / not done in R**:
  - neighbouring towns are numbers and links only (you cannot build in them);
  - commuters are not drawn as extra cars on the edge roads;
  - there is no rent model beyond land value and the rent index.

The QA sweep (`qa.mjs`) now includes the Region sheet: 11 PASS, 256 controls named. Unit tests: 207 pass.

## Checkpoint S — transport depth

### S1 Transit lines: modes, route editor, timetables, fares, transfers, crowding, delays, displays (done)
- **New stops**: tram stop (1 × 1, 900), subway station (2 × 2, 20,000, from 3,000 residents), monorail
  station (2 × 2, 16,000, from 2,500), cable-car station (2 × 2, 9,000, from 1,000) and **car park** (2 × 2,
  2,500). Each has anime and classic models and is named in three languages. Bus stops and train stations
  serve as stops too.
- **Lines** (`src/game/lines.ts`, saved): the **Transit** sheet makes a line of one mode. You click its stops
  on the map in order with the route tool (clicking the last stop again removes it). Each line has a colour
  (8), a **timetable** (every 5, 10, 15 or 30 minutes, 5:00–23:00) and a **fare** (0–300). Up to 24 lines of up
  to 16 stops.
- **Every morning, per line**:
  - **riders**: from residents and jobs within 8 tiles of each stop, more with short waits and low fares, and
    split between lines sharing a stop;
  - **transfers**: at shared stops;
  - **vehicles**: the round trip at the mode's speed divided by the interval;
  - **crowding**: riders against seats;
  - **delay**: buses and trams lose time in traffic unless bus and tram lanes are on, and every mode is late
    when crowded;
  - **money**: fare income and running costs.

  City-wide, riders take trips off the roads, so the traffic model draws fewer cars (down to 40 % of trips by
  car). They add up to 4 % happiness, and fares and costs go into the budget.
- **Park and ride**: a car park within 3 tiles of a subway, monorail, train or cable-car station adds 250
  riders a day.
- **In the view** (`src/render/transit-lines-layer.ts`): monorails run on a beam on pillars, and cable cars on a
  cable with masts. Trams, monorail cars and gondolas move along their routes in the line colour. Trams and
  buses follow the roads; buses and trams refuse stops not beside a road. Subways run unseen underground.
  While the Transit sheet is open every route is drawn as a coloured ribbon. One merged mesh and three
  instanced meshes, so the cost does not grow with the number of lines.
- **Station display**: hovering a stop shows its next three departures per line (late by the line's delay).
  The Transit sheet shows a departure board for any stop on a line.
- Tests (`tests/game/transit-lines.test.ts`):
  - a line needs two stops of its own kind, then has riders, vehicles, income and fewer car trips;
  - shorter waits and lower fares bring at least twice the riders, and shared stops give transfers;
  - trams are delayed in traffic but not with bus lanes, and trams follow the roads;
  - the departure board counts in the interval and is empty at night;
  - a car park adds riders, and lines and policies are saved.
- In the browser (`sshot.mjs`, 2 PASS) a monorail line runs and the sheet lists it: 125 draw calls, 741k
  triangles with the lines on.

### S2 Street rules, road policies, freight (done)
- **One-way streets** (One-way tool) work on straight road pieces only. Clicking cycles one way, the other way,
  and two-way. White arrows are drawn. Cars never enter or leave a one-way tile against it (test: 0 of all car
  moves in 30 s). Buses on a planned route may use it as contraflow.
- **Junctions** (Junction tool) cycle plain, **traffic signals** and **roundabout**, on junctions only.
  Roundabouts count 40 % less towards congestion and signals 20 % less. Drawn as a planted island or signal
  posts.
- **Roadworks**: during the phase-3 "roadworks" incident, three road tiles get cones and count 50 % more
  congestion.
- **Policies** (Transit sheet):
  - **bus and tram lanes**: no traffic delays for those modes;
  - **congestion charge**: 20 % fewer car trips, and a little income growing with congestion;
  - **emergency priority**: fire and police reach 15 % further.
- **Freight**: a railway line that touches a container port or harbour runs cargo trains. Their wagons have
  container colours; with stations on the line, passenger and cargo trips alternate. Port trade itself is in R2.
- Street rules are saved as run-length layers in `ext.streets`. Tests are in the same file: one-way only on
  straight pieces and obeyed by cars, junction cycling and weights, roadworks, emergency priority, the
  congestion charge, and freight wagons on a harbour railway.
- **Not done in S**:
  - delivery vans are not drawn differently from cars;
  - parking is only the car park building, with no on-street parking;
  - elevated rail is the monorail, and cargo rail is the freight train above, with no separate track type;
  - timetables are an interval, not per-trip schedules;
  - vehicles do not stop at the line's stops (they glide along).

The QA sweep now includes the Transit sheet: 11 PASS, 274 controls named. Unit tests: 215 pass.
Screenshots: `docs/phase4/s1-transit-sheet.png`, `s1-monorail.png`.

## Checkpoint T — economy and work

### T1 Sectors, goods, markets, brands, rents and wages (done, simple model)
- `src/game/economy.ts` runs once each morning and is saved in `ext.economy`. It is pure logic with no DOM,
  Three.js or `Math.random`.
- **Sectors**: retail, offices, industry and trade, tourism and leisure, and public services. Each building's
  jobs belong to one sector. Workers fill the jobs in proportion. A sector's output depends on its inputs:
  - shops need goods (the phase-3 goods supply);
  - offices need educated workers and internet coverage;
  - tourism needs visitors.
- **Imports and exports**: shops need goods in proportion to their jobs. A harbour or container port supplies
  some of them. The rest is imported, which costs a little income. Spare port goods are exported, which earns a
  little.
- **Markets**: food, clothes and books, furniture and electronics. Each has a daily price (100 is normal) that
  moves towards demand over supply, plus a small seeded wobble. Prices stay between 70 and 160.
- **Brands**: every shop belongs to one of three local brands of its kind. The brand is seeded by the building,
  so nothing extra is saved. The report shows the shops each brand has. Brand names are invented
  (`brand.0`–`brand.8`, in three languages).
- **Rent and wages**: rent per home follows land value. Each sector has a wage that also rises a little with
  land value. The report shows rent as a share of a typical wage.
- **Unemployment** is the share of workers without a job.
- **Feedback into the city is gentle** (`sim.economyIncome`, `sim.economyHappiness`):
  - high prices and exports add a little income, and imports cost a little;
  - busy offices add a little income;
  - unemployment above 8 % costs up to 4 points of happiness;
  - rent above 35 % of a wage costs up to 3 points.
- **Report → Economy** shows the sectors (jobs filled and wage), unemployment, rent, imports and exports, the
  effect on city income, market prices and brand shares.

### T2 Careers and a player business (done)
- **Careers** (My life → Work and career): shopkeeper, office worker, dock worker, teacher, nurse and chef.
  - Each career lists its workplaces.
  - In walk mode, a career workplace offers a shift first, between 8:00 and 20:00.
  - A shift there pays the sector's wage rate (never less than an ordinary shift), plus 25 % for each level.
  - Levels 2 to 5 come after 3, 8, 15 and 25 shifts, with a news line on each promotion.
  - "No career" keeps the old behaviour: any workplace, flat pay.
- **Business** (My life → My business):
  - the five shops nearest to you are listed with their brand and price (2.5 × the building cost + 2,000);
  - you buy one with your own wallet, not the city's money, and own one business at a time;
  - each morning its profit goes into the wallet: customers (shop size, land value, town size, tourists)
    times the margin (market price, goods supply), minus rent and running costs;
  - the upgrades are a sign (+30 % customers, 2,000), better stock (+25 % margin, 3,000) and staff (+40 %
    sales and 120 a day in wages, 5,000);
  - selling returns 80 % of the price;
  - if the building is removed, the business is dropped with a news line;
  - in a 1,500-person town a plain café makes about 230 a day and a fully upgraded one about 500, so it pays
    back in about a month.

### T balance check
The balance harness ran on checkpoint S and again with T, using the same 26 runs (`balance-after.json` is
refreshed). Results on Normal, town scale, day 60, comparing S with T:
- **Net income** for zoner, builder and spender changed by −2 % to +13 % (for example zoner seed 7: +454 → +515
  a day; zoner seed 20261220: +540 → +534). Autogrow is −3 %.
- **Population** at day 60 changed by −8 % to +5 %. Zoner seed 424242 went 3,638 → 3,332 and spender seed 7
  went 2,293 → 2,417. Happiness ended within 2 points.
- **Idle town** (homes and shops only, about 60 % unemployed) loses 4 points of happiness (0.35 → 0.31). This
  is the unemployment term doing its job: the advisor already says to zone work.
- **No new soft-locks.** The two Challenging stalls (builder and spender) were already stalled at S.
- A first draft paid +10–20 % more net income. Its feedback terms were halved before this commit.

### T tests and checks
- `tests/game/economy.test.ts` (10 tests):
  - sectors and unemployment;
  - imports without a harbour and exports with a port;
  - prices rise when shops are scarce and fall back, staying inside the band;
  - rent follows land value;
  - stable brands and shares that add up;
  - career levels and pay;
  - buying, profit, upgrades and selling;
  - a business dropped when its building goes;
  - the save round trip and bad blocks;
  - a whole-game save and an old save without the block.
- `tests/game/activities.test.ts` checks that a career workplace offers a shift in walk mode, pays the career
  rate and counts towards the level.
- `content.test.ts` checks that every career, sector, market, upgrade and brand name exists in all three
  languages.
- The browser check (`tshot.mjs`, 12 PASS) chose a career, bought a shop, bought the sign upgrade and saw the
  morning profit arrive. It found the report's Economy section in English, Chinese and Japanese, with no raw
  keys and no page errors.
- The QA sweep still gives 11 PASS.
- Screenshots: `docs/phase4/t-life.png` and `t-economy.png`.
- Unit tests: 226 pass, 1 skipped. No new buildings or meshes were added, so draw calls and triangles do not
  change.

### Not done in T
- The supply chain is one goods pool. There are no separate factories, farms or warehouses, and no trucks
  carry goods.
- Brands do not compete or open new shops by themselves; they are labels with shares.
- Only one business is allowed, and it must be an existing shop. You cannot found a new kind of business.
- Careers have no interviews, qualifications or schedule. Any shift at a workplace counts.
- Market prices do not change what the shops in "My life" charge you.

## Checkpoint U — resident life

### U1 Ages, families, school, romance, clubs, birthdays, retirement, moving, memories, gossip, rivals, arcs (done)
`src/game/folk.ts` gives each named resident (up to 60, one per home, from phase 3) a life of their own. It is
saved in `ext.folk`. **Time is compressed: a life year is 28 in-game days**, so every resident has a birthday
every 28 days, and children grow up over a long game. This is said in the game, in My life.
- **Ages** start from the phase-3 role: students are 13–17, retired people 65–82, workers 20–63. The role now
  follows the age, so a teen goes to school and a 65-year-old retires; the daily schedule changes with it.
- **Birthdays**: a resident ages a year on their birthday. If you are friends (20+), a news line says so.
  Chatting on the day gives +3 extra friendship and a birthday line.
- **Retirement** at 65, with a news line and a memory. Nobody dies, and nobody breaks up.
- **Children**: some adults start with children. Young married couples (both under 43) may have a baby, up to
  three children. Children start school at 6. If there is no school, the parent says so and the advisor tip
  "N children are old enough for school" appears.
- **Growing up**: at 18 a child leaves home. They move into the next new home built in town, under their
  family name, with a memory of growing up here. If no home comes, they eventually move to a neighbouring town.
- **Romance**: single adults (20–59, ages within 12 years) who share a club or live within 24 tiles may start
  dating. After 14 days they marry on a weekend (one wedding a day) at the shrine, temple, park or plaza, or
  quietly at home.
- **Clubs**: gardening, football, book, music, cooking and photography. Each meets on its own weekday at a
  venue (a park, library, café…). Residents join by personality. You can join two clubs in My life; each
  meeting then gives +1 friendship with every member you know.
- **Rivals**: two members of a club may become rivals. Rivalries fade with time or end through a story.
- **Moving**: a resident who is unhappy at home (happiness under 30 %) for ten days in a row, and is not your
  friend (under 20), moves to a neighbouring town. Someone new moves in. Friends stay.
- **Memories**: each resident keeps their last six life events, and the card in My life shows the latest
  ("Remembers: …").
- **Gossip**: when you chat, residents may tell you about someone else's recent news (dating, weddings,
  babies, retirement, moving, rivals, newcomers, a child starting school).
- **Branching stories**: six small stories, each with two answers and two or three endings. A friend (10+)
  may start one, with at most three going at once. You chat to hear it, choose an answer on their card, and
  the ending comes when you chat the next day:
  - lost cat: search the park (200 and +6) or put up posters (a neighbour finds her);
  - love letter: deliver it (they start dating) or say it yourself (dating, or they stay friends);
  - café dream: go for it (two mochi) or save first (300);
  - rivals: take their side (the rival sulks) or suggest working together (the rivalry ends);
  - old photo: give it to the museum (+2 reputation, or kept until there is a museum) or frame it;
  - exams (teens): study together at the library, or rest.
- **UI**: My life → Neighbourhood life lists this week's birthdays, recent events and clubs with Join and
  Leave. Each resident card shows age and stage, partner, children and their ages, club, rival, the latest
  memory and their story with its two answers.
- **Tests**: `tests/game/folk.test.ts` (10 tests):
  - ages fit the old roles and are the same every time;
  - birthdays and retirement (the schedule follows);
  - children grow up and take a new home;
  - the school tip;
  - dating, then a weekend wedding, then a baby;
  - club rules and club nights;
  - a story told, asked, answered and ended with its reward;
  - the letter and rivals endings;
  - moving away, where a friend stays;
  - gossip is never about the speaker;
  - the save, including newcomer names, damaged blocks and an old save.

  `content.test.ts` checks every memory, story, gossip, club, stage and weekday key in three languages. The
  browser check (`u1shot.mjs`, 11 PASS) covered the section, a club join, a card, a story answer and its ending
  the next day, and English, Chinese and Japanese with no raw keys. The QA sweep gives 11 PASS with 284 named
  controls. Screenshot: `docs/phase4/u1-neighbourhood.png`.
- **Not done in U1**:
  - children and partners are not drawn as extra people in the 3D town; they are part of the household on
    the card;
  - there are no conversations between residents that you can watch;
  - only the 60 named residents have lives, not the whole population count;
  - there is no dialogue tree beyond the one question in each story.

### U2 Home expansion: floors, rooms, garden, workshop, contests (done; floors not drawn in the 3D town)
`src/game/homeplan.ts` (saved in `ext.homeplan`) adds to the phase-3 home sheet (My life → Inside my home).
Everything is paid from your wallet.
- **Floors**: floor 2 (6,000) needs your house at level 2 and floor 3 (12,000) needs level 3 (⬆ Expand). The
  sheet has a tab for each floor. Furniture now belongs to a floor: select a piece and press "To floor N" to
  carry it there. Pieces bump only into pieces on the same floor. Old layouts load on floor 1.
- **Rooms**: floor 1 has two slots besides the living room, and floors 2 and 3 have three each. There are
  seven kinds, one of each. Taking a room out refunds half its price.
  - kitchen (2,500): cooking makes two of each dish;
  - workshop (3,500): one scrap less on anything crafted, plus three new recipes (stool, wall shelf, paper
    kite) that only it can make; these never appear in the shop;
  - study (3,000): every shift pays 15 % more (on top of the career rate from T);
  - tea room (3,000): friends visit on about 90 % of evenings instead of 60 %, and a welcome gives +2 more
    friendship;
  - bedroom, bathroom and music room: comfort points for the contest.
- **Garden beds**: one to three (2,000, then 4,000). A harvest gives 3 turnips per bed.
- **Home and garden contest**: held on day 22 of every 28-day cycle, once your house is placed and you have
  four neighbours. Your score is the sum of five parts:
  - decoration (the phase-3 points);
  - room comfort;
  - 6 per extra floor;
  - 4 per garden bed, plus 3 if something is growing;
  - one per different piece of furniture.

  Four named neighbours enter too, and their scores rise from contest to contest. The prizes are 3,000, 1,500
  and 700, with a news line. The sheet shows the next date, your score now with its parts, the last result
  with the full board, and how many contests you have won.
- **Tests**: `tests/game/homeplan.test.ts` (7 tests):
  - floor and room rules, and the refund;
  - kitchen, workshop and study bonuses, and the workshop items staying out of the shop;
  - the tea room;
  - garden beds giving a 9-turnip harvest;
  - furniture on floors, through a save;
  - contest scoring, a win, a later loss and the board;
  - the save, damaged blocks and an old save.

  `content.test.ts` checks every room name and effect in three languages. The browser check (`u2shot.mjs`,
  11 PASS) built floor 2, a kitchen and a garden bed from the sheet, selected the sofa and carried it upstairs,
  switched floor tabs, and checked Chinese and Japanese with no raw keys. QA sweep: 11 PASS. Responsive check:
  nothing off-screen on phone, tablet or desktop. Screenshot: `docs/phase4/u2-home.png`.
- **Not done in U2**:
  - extra floors, rooms and garden beds are **not drawn on your house in the 3D town**; only the home sheet
    shows them (the 3D house still grows with ⬆ Expand);
  - rooms are a list per floor, not walls you draw on the floor plan;
  - the contest has no judges to visit and no photos.

### Checkpoint U summary
Both parts are done: U1 resident life and U2 home expansion. No new buildings or meshes were added, so the
Balanced draw calls and triangles are unchanged. Unit tests: 243 pass, 1 skipped.

## Checkpoint V — seasons, weather and nature

### V1 Storms, heatwaves, cold snaps, floods and flood defences, clean energy, climate stress, seasonal ecology (done)
`src/game/climate.ts` (saved in `ext.climate`) is a **gentle game model, not a climate forecast**, and the sheet
says so. A new side button opens it: **Nature and climate**.
- **Energy**: two new kinds.
  - Wind turbine (1×1, 5,000, 2,200 residents of power, clean, a little noise).
  - Gas power station (3×3, 8,000, 20,000 residents of power, pollutes). It is the cheap option.

  Clean power (solar farms, wind, bought regional power) is used first, and gas fills the rest. The sheet shows
  the clean share and the mix.
- **Emissions** are 1 a day per 1,000 residents on gas power, plus 0.6 per 1,000 residents at today's car
  share. They raise **climate stress** (0–100 %) slowly above 4 a day and lower it below. A clean town of 5,000
  stays at 0. A gas-powered one reaches 50 % in about four months. Stress makes spells a little more likely.
- **Spells** are decided day by day from the seed, the same every time, and checking tomorrow (the forecast)
  never changes today:
  - **storm**: on summer or autumn rain days, base 12 % of them, up to 37 % at full stress. The sky is darker,
    with lightning flashes. Low buildings (not on a raised terrace) within two tiles of a river or the sea
    flood for the day: 40 repairs each and up to −5 points of happiness. Flood water is drawn on their tiles.
    Nothing is destroyed;
  - **heatwave**: three summer days, with a warm haze in the view. It costs up to −4 points of happiness,
    reduced by cooling: parks coverage, trees, green roofs, and cooling centres (needs a library);
  - **cold snap**: two winter days of snow, with extra heating costs.

  The calendar, radio and civics see the spell's weather (storm → rain, heatwave → clear, cold snap → snow).
- **Adaptation**:
  - the **Flood wall** kind (1×1, 400, must stand by the water) keeps buildings within 6 tiles dry;
  - **Storm drains** (new policy, +3 % upkeep): only buildings right by the water flood;
  - **Cooling centres** (new policy, +2 % upkeep): needed together with a library;
  - green roofs (phase 3) now also cool.

  Both new policies are in the sheet and in Report → Policies.
- **Seasonal ecology**: a biodiversity score from forest cover, parks, temples and shrines, nature reserves
  (V2) and the river, against pollution and built-up land. Nature news comes once a year each:
  - cherry blossom;
  - a quiet spring when biodiversity is under 20 %;
  - fireflies by the river (35 %+);
  - migrating geese (30 %+);
  - peak autumn colour;
  - winter swans (river and 25 %+).
- **Balance**: the 60-day harness runs start in spring and see no spells, so its numbers are identical to T.
  A full year (zoner, seed 7, Normal) with the climate on versus off gave the same population (4,627) and
  happiness (0.711). Money was 190,652 against 192,768, so repairs and heating cost about 1 %. No soft-lock.
- **Save size**: the folk block from U1 was 24 KB in a grown city, which pushed the demo-city save over the P1
  storage limit. Folk now saves compact rows (8.5 KB). The U1 object format still loads, with a test.
- **Tests**:
  - `tests/game/climate.test.ts` (7 tests):
    - the energy merit order, emissions, and stress rising and falling;
    - spells the same every time, more of them under stress, and the forecast not changing today;
    - storm floods, a flood wall, storm drains, and the dry day after;
    - a flood wall must stand by the water;
    - heatwave cooling and the cold snap cost;
    - biodiversity, with nature news once a year each;
    - the save, damaged blocks and an old save.
  - `content.test.ts` covers every spell, weather, note and kind key.
  - The browser check (`v1shot.mjs`, 10 PASS) placed a wind turbine, a gas plant and a flood wall, forced a
    storm (143 buildings flooded in a 1,500-building demo city and drawn as water), opened the sheet, toggled
    storm drains, checked three languages, and forced a heatwave (flood water gone, haze on).
  - The QA sweep now includes the sheet: 11 PASS, 294 named controls.
- **Cost in the view**: the flood layer is one instanced draw call, and only on a storm day. Storm and heat
  only change colours. The new kinds are ordinary building meshes (anime and classic models).
- Screenshots: `docs/phase4/v1-storm.png`, `v1-heatwave.png` and `v1-climate-sheet.png`.
- **Not done in V1**:
  - turbine blades do not turn;
  - wind does not bend trees;
  - floods do not spread along the ground; they are a fixed reach from the water;
  - the classic look shows flood water but not the storm darkening or the heat haze (those are in the
    anime atmosphere);
  - snow and ice do not block roads.

### V2 Lakes, waterfalls, hot springs, reserves, trails, camping, stargazing, aurora (done; waterfalls are still)
- **Lakeland**: a new map style in New city → Map style. It is the mainland with five lakes, the first at the
  foot of the northern mountains. Existing mainland and island maps are unchanged (tested tile for tile), and
  a save stays tied to its map style.
- **Waterfalls**: wherever water meets a high mountain face, white water runs down the slope and cliff into a
  foam pool. There are up to six, at least 16 tiles apart, on any map. They are one merged mesh and do not
  animate.
- **Hot spring** (2×2, 9,000):
  - it must stand within 3 tiles of a mountain;
  - it gives parks coverage (radius 8) and 25 visitors;
  - in walk mode, Space takes a bath (200, once a day, 6:00–23:00); friends you meet there may gain
    friendship;
  - three baths unlock "Hot-spring lover".
- **Nature reserve** (4×4, 6,000): a fenced meadow with a pond, woodland and a bird hide. It gives parks
  coverage (radius 14) and 15 visitors, and raises biodiversity by up to 0.3 (with the V1 score).
- **Campsite** (2×2, 2,500):
  - after 19:00 in walk mode, Space camps for the night and you wake at 6:00;
  - on a clear night you watch the stars ("Stargazer" after three nights);
  - on an aurora night you see the aurora ("Aurora hunter").
- **Hiking trails**: the footpath tool now also climbs mountains.
  - Trail tiles lie on the mountain surface, and walkers and the player follow them.
  - The sheet counts trail tiles: paths on mountains or beside forest.
- **Aurora**: about one clear night in fourteen from late November to February, the same every time.
  - It is a curtain of green-to-violet rays in the northern sky, behind the hills and the town.
  - In the anime look it also tints the night sky a little green.
  - You only see the curtain itself when the camera looks towards the northern horizon; the default
    top-down view shows only the tint.
  - It costs one draw call, on those nights only.
- **Nature and climate → Nature places** lists the counts of reserves, hot springs, campsites and trail tiles,
  the nature visitors (about 40 a reserve, 60 a hot spring, 25 a campsite and 1 a trail tile, scaled by
  biodiversity), and tonight's sky (aurora likely, clear for stars, or cloudy).
- **Tests**: `tests/game/nature.test.ts` (5 tests):
  - Lakeland's lakes and waterfall spacing, the unchanged mainland, and the save tied to the map style;
  - the hot-spring rule, the bath price, once a day, and the achievement;
  - trails on a mountain: walkable, at mountain height, counted;
  - camping: woken at 6:00, stars and an aurora on a found night, auroras only in the winter months and
    fewer than 15 a year;
  - a reserve raising biodiversity and visitors.

  `placement.test.ts` now leaves the hot spring to `nature.test.ts`. The browser check (`v2shot.mjs`, 10 PASS)
  started a Lakeland map, placed all three kinds and a trail, camped on an aurora night, read the sheet, and
  checked Chinese and Japanese. QA sweep: 11 PASS with 297 named controls.
- Screenshots: `docs/phase4/v2-lakes-falls.png`, `v2-onsen-reserve.png`, `v2-trail.png` and `v2-aurora.png`.
- **Not done in V2**:
  - waterfalls and water do not move;
  - the classic look has the aurora curtain but not the sky tint;
  - there is no light-pollution model, so stars are the same everywhere on a clear night;
  - campers and bathers are not drawn as people;
  - lakes are at sea level (there is one water height in the game), so there are no raised mountain lakes.

### Checkpoint V summary
Both parts are done: V1 (climate, energy, floods, heat and nature) and V2 (nature places, Lakeland,
waterfalls, trails, camping, stars and the aurora). The view costs only appear on the days that need them: the
flood layer (storm days) and the aurora (aurora nights) are hidden otherwise. Waterfalls are one small static
mesh. Unit tests: 256 pass, 1 skipped.

## Checkpoint W — culture, sport, events, tourism and media

### W1 Culture and sport (done)
`src/game/culture.ts` (saved in `ext.culture`) adds six new kinds, with anime and classic models: University
(4×3, education radius 40), Theatre, Cinema, Stadium (5×4), Hotel and Ryokan inn. Everything is invented and
generic.
- **Shows**: each theatre puts on a play a week and each cinema shows a film a week. Titles are built from
  translated word lists (for example “The Lonely Orchestra”), and the genres are comedy, drama, musical,
  animation, mystery and documentary. The evening audience follows happiness and culture, and tickets add a
  little income.
- **League**: eight teams play a double round robin over 14 Sundays:
  - Tiny City FC;
  - four teams named after the neighbouring towns ("Hoshizora United");
  - three invented clubs.

  The table counts points, goal difference and goals. Tiny City FC gets stronger with a stadium, a happier
  and bigger town, and a university. A home game at the stadium brings a paying crowd. Results, the title and
  the season's end go into the news.
- **Town marathon**: each year in late October, if the town has 150 road tiles. Runners come from residents
  and visitors. You can sign up in the last two weeks (Culture and tourism sheet). On race day, walking 100
  tiles in walk mode finishes it, with a news line and the "Marathoner" achievement.
- **Town festivals**: arts (needs a theatre or museum), music (stadium, plaza or park) and film (cinema), three
  days each. They are generic and not tied to any religion or real event; the seasonal festivals from phase 3
  are unchanged. They bring visitors, income and a little happiness.

### W2 Tourism (done)
- **Beds**: a hotel has 120 and a ryokan 40. Up to 60 % of visitors stay the night if there is a bed, and
  spend 10 each against 2 for day-trippers (taxed at the city's rate).
- **Visitors** are the phase-3 tourists plus the V2 nature visitors, festival visitors and marathon runners.
- **Reviews**: one a day, 1–5 stars.
  - The rating follows attractions, transport coverage, happiness, crowding and full beds.
  - Topics are the hot spring, food, views, culture, transport, the stay and the crowds.
  - The sheet shows the average rating and the last reviews.
- **Overtourism**: above 40 visitors for every 100 residents, residents lose up to 5 points of happiness, with a
  news line at most once a month. Two new policies trade it off:
  - **Visitor cap**: at most 40 visitors per 100 residents, so less income;
  - **Tourist tax**: +2 a night from each guest and 10 % fewer visitors.
- Income and happiness reach the city through `sim.cultureIncome` and `sim.cultureHappiness`.

### W3 Media (done)
`src/game/media.ts` (the feed is saved in `ext.media`) and a new **Media** sheet with four tabs:
- **Paper** ("The Tiny Times"):
  - the headline is the biggest news of the last two days (floods, a title and overtourism first);
  - four more stories;
  - a three-day weather forecast, the league leaders, our position and a visitor review.
- **TV** (tonight's guide):
  - 18:00 the news;
  - 18:30 tomorrow's weather, with storm, heatwave and cold-snap warnings;
  - 19:00 a quiz;
  - 20:00 the match on Sundays, or the week's film;
  - 21:30 a nature film with the biodiversity score.
- **Town feed**: a gentle social-media parody. Each morning two to four posts come from named residents about
  the weather and spells, traffic, crowds, festivals, the match, the film, reviews, weddings, babies and
  newcomers, clean power, the mood, the shop cat and lunch, with hashtags and likes. All of it is invented,
  with no real accounts or services, and the sheet says so.
- **Forecast**: five days of weather with spells, plus what is coming up: the next match, the marathon,
  festivals, the home contest and the election.

### W checks
- **Balance** (60-day harness against V1):
  - zoner and builder changed by under 2 % net, with the same population;
  - the spender now also builds the new civic kinds, so it earned +27 % to +44 % net on two seeds and
    −1 % on the third, with population −6 % to +17 %;
  - autogrow +3 %;
  - no new soft-locks; the Challenging stalls are unchanged.
- **Tests**: `tests/game/culture.test.ts` (7 tests):
  - weekly shows and audiences only with venues;
  - fixtures: every team plays once a round and every pair meets home and away;
  - a season: a full table, points adding up, a champion, a new season, the stadium's strength and crowd;
  - the marathon: roads, the sign-up window, finishing on foot and the achievement;
  - festivals needing a venue;
  - tourism: beds, stayers, overtourism, the cap and the tax, star bounds;
  - media: the headline order, the forecast matching the calendar, TV slots, the feed's size and authors,
    the save, and damaged blocks.

  `content.test.ts` checks every genre, title word, team, festival, review, TV, feed, forecast and tab key in
  three languages.
- The browser check (`wshot.mjs`, 10 PASS) placed all six kinds, ran two months of mornings, and read the
  Culture sheet (shows, table, marathon, tourism), the visitor-cap toggle and all four Media tabs, in English,
  Chinese and Japanese with no raw keys.
- QA sweep: 11 PASS with 316 named controls. Responsive check: nothing off-screen on phone, tablet or desktop.
- Screenshots: `docs/phase4/w-buildings.png`, `w-culture.png`, `w-paper.png` and `w-feed.png`.

### Not done in W
- There are no crowds of people drawn at matches, shows or the marathon, and no race route on the roads.
- University students are not modelled apart from education coverage and team strength.
- Hotels have no prices, staff or individual reviews; reviews are about the town.
- TV and the paper are text, not pictures or video.

## Checkpoint X — gentle challenges and governance

### X1 Crises, strikes, referendums, petitions, gentle disasters, flu, blackouts, policy trade-offs (done)
`src/game/governance.ts` (saved in `ext.gov`) and a new **Council** sheet. Nothing here can end a normal game;
the sheet says so. Every challenge passes, and each choice states its plus and minus.
- **Budget crisis**: it starts after 7 days in the red with under 3,000 in the bank (and 100+ residents). You
  choose one way through:
  - **emergency loan**: +20,000 now, then 500 a day for 48 days;
  - **austerity**: upkeep −15 %, services −15 %;
  - **crisis tax**: about +3 points of tax income, −3.6 points of happiness.

  It ends after 3 days in the black or with 10,000 in the bank.
- **Strikes**: bin crews, bus drivers, nurses or teachers (only sectors the town has) stop for three days and
  the service works at half strength. The chance is about 1 % a day, more with funding under 90 % or an
  unhappy town. **Negotiate** costs a bonus of 1,500 plus 0.1 a resident and ends it the next day, with +1
  reputation; waiting costs −1 reputation.
- **Referendums** every 40 days in towns of 300+. The questions are car-free Sundays, quiet hours after 22:00,
  a tanuki mascot, twinning with a neighbouring town, and 5,000 for a bigger summer festival.
  - The poll is shown first.
  - Campaigning for or against costs 2,000 and moves the vote by 8 points.
  - The count comes 7 days later and a yes applies itself: a new **Car-free Sundays** policy, the existing
    quiet-nights policy, a mascot (+0.5 happiness, +30 a day), +3 reputation, or a happier month.
- **Petitions**: the biggest district without a park, bus stop, library or clinic petitions for one.
  - Signatures grow faster where that service is thin, up to 30 % of the district.
  - Answer within 7 days. **Accept** gives you 21 days to build it there: +4 reputation if you do, −4 if
    not. **Decline** costs −2.
- **Gentle disasters**:
  - a small earthquake, about 1.5 a year in a town of 50+ buildings, brings 2–5 repairs (the phase-3 trouble
    markers you can fix);
  - a heatwave can start a grass fire at a building beside forest.

  Nobody is hurt.
- **Flu**: a winter wave, at most every 60 days, lasting 10 days. Its peak is lower with good health
  coverage. While it lasts it costs happiness and some income. A **vaccination drive** (3,000 + 0.2 a
  resident) halves it and ends it within 4 days; **stay-home advice** cuts it by 30 % at the price of quieter
  shops.
- **Blackouts**: with power coverage under 85 % on a heatwave or cold-snap day (or now and then), the lights
  go out for the night. In the anime look the lit windows go dark: the lights show as at 4:00 and window and
  lamp glow drops to a sixth (`docs/phase4/x-night.png` against `x-blackout.png`). It costs happiness, and
  spoiled food costs a little money.
- **Policies with visible trade-offs**: the Council sheet lists every policy with its plus and its minus.
  - Two had no real cost before, so this commit adds one: quiet nights now cost 5 % of shop income, and
    car-free Sundays cost 2 % of the day's income.
  - The new **Car-free Sundays** policy is in the list too.
- **W follow-up**: phase-3 tourism now counts the V and W attractions (hot spring, reserve, campsite, theatre,
  cinema, stadium, university, ryokan) and their culture.

### X2 Challenge mode, rankings, campaign, New Game Plus (done)
`src/game/challenge.ts` (saved in `ext.challenge`).
- **Challenge mode** (Council → Start, with a confirmation) is the only way to lose a free game.
  - The goal is 5,000 residents with 50 % happiness within 180 days.
  - It is lost if a budget crisis lasts 30 days, happiness stays under 30 % for 14 days, or reputation falls
    under 15.
  - A warning comes halfway to a loss. Losing or giving up ends the challenge, never the city.
  - Wins and losses are counted per city.
- **Regional rankings**: population, happiness, nature and culture, against the four neighbours. Their scores
  come from their size and specialism and drift up a little over time.
- **Campaign**: five built-in scenarios in order (Tight budget → Green town → Commuter town → City of
  learning → Market street). Winning one unlocks the next, and progress is kept in this browser.
- **Records**: best population, happiness and money, challenges won and the New Game Plus round, kept in this
  browser across cities.
- **New Game Plus** (with a confirmation) starts a fresh, empty town on a new map.
  - Your own life carries over: half the wallet, savings, the bag, home furniture, outfit, achievements and
    their counters, career and levels, and the home plan.
  - The new town starts with +20 % money a round, up to +60 %.
  - It is validated like a save (a damaged bundle is refused).

### X checks
- **Balance** (60-day harness against W): no new soft-locks, and the Challenging stalls are unchanged.
  - The scripted players never answer petitions or campaign, so referendums decide on their own.
  - In zoner seed 20261220 the quiet-hours vote passed (53 %). The quiet-nights policy then raised happiness
    from 0.66 to 0.72 and population from 3,219 to 3,464, even after the new 5 % shop cost.
  - Other zoner runs changed by +3 % to +8 % in population.
  - The spender runs changed by −10 % to +1 %.
- **Tests**: `tests/game/governance.test.ts` (10 tests):
  - a crisis, the loan and its repayments, recovery, and austerity;
  - a strike, the cut service, negotiation and its end;
  - a referendum with a campaign, the mascot yes and its income, no repeated question;
  - a petition growing, presented, accepted and kept, with the reputation;
  - an earthquake's repairs, the flu curve and vaccination, a heatwave blackout;
  - the save and damaged blocks;
  - challenge mode won, lost to unhappiness, given up, and no double start;
  - rankings of five, best first;
  - the campaign keys;
  - New Game Plus carrying the wallet, bag, furniture, achievement, career level and study, with the round,
    the head start, an empty city and a refused bad bundle.

  `content.test.ts` covers every question, sector, crisis choice, ending, ranking, petition state and policy
  key in three languages.
- The browser check (`xshot.mjs`, 12 PASS):
  - read the sheet with a crisis, strike, flu, referendum and petition;
  - took the loan, negotiated, campaigned and accepted the petition;
  - started challenge mode through the confirmation box;
  - read the rankings and campaign in Chinese and Japanese;
  - ran **New Game Plus through a real page reload**: round 1, the wallet halved to 6,172, the achievement
    kept, 0 buildings.
- The blackout check (`xblackout.mjs`) passes. QA sweep: 11 PASS with 331 named controls. Responsive check:
  nothing off-screen.
- Screenshots: `docs/phase4/x-council.png` and `x-rankings.png`.

### Not done in X
- Campaign chapters play on your current city, not on prepared maps.
- Rankings are against the four invented neighbours only; there is no online leaderboard (no backend, by
  design).
- Strikes and flu are not drawn in the town.
- The classic look shows blackouts through the 4:00 window hours only; the glow dimming is in the anime
  atmosphere.

## Checkpoint Y — creator tools and sharing

### Y1 Creator studio: building, outfit, furniture, radio, quest and campaign editors, photo studio, packs and share codes (done; building looks are anime only)
A new **Creator studio** sheet (side button). What you make goes into one content pack, "My creations". It uses
the new **pack format 3**, data only, checked by the same validator as any pack (documented in
`docs/content-packs.md`), and is installed in this browser.
- **Buildings**: choose a base (homes, shops or offices), floors (1–8), wall, roof and trim colours, a flat,
  gable or hipped roof, and an optional awning and lit sign board.
  - **Paint** arms a tool: click buildings of that base to give them the look; another button gives them
    back their usual look.
  - The look is drawn by a new parametric model (`customLook` in `variants.ts`) in the anime city. The model
    cache is rebuilt when looks change.
  - Which building wears which look is saved by position in `ext.creator`, and dropped when the building goes.
  - The classic look keeps the usual models.
- **Outfits**: a name, a price and your own colour. The outfit goes into your bag; wearing it colours the
  player figure.
- **Furniture**: a name, a price, decoration points and one of 20 pictures. It goes into your bag and shows
  in the home sheet.
- **Radio**: up to 100 lines; the town radio reads one an hour.
- **Quests**: a scenario editor with a name, description, days (or no limit), start money and up to ten goals
  (residents, happiness, money, buildings, buildings of a kind, service coverage, land value). Play it now or
  get its share code (`TCS1`).
- **Campaigns**: paste up to ten quest codes to make a campaign. It is kept in this browser with a share code
  (`TCC1`). "Play" starts the next chapter, and winning it opens the one after.
- **Photo studio**: set the hour, weather and season and a caption, then photo mode opens. The postcard uses
  the caption.
- **Share**: a share code for the whole creations pack (`TCP1`) or the pack file. Pasting a pack or campaign
  code installs it.

### Y2 Statistics dashboard, replay, map export, printable guide, hot-seat co-op (done; co-op is partial)
`src/game/records.ts` (saved in `ext.log`) and a new **Statistics** sheet.
- **Long-term charts**: one sample a day for up to ten years across ten series:
  - population, money, happiness, jobs;
  - income, upkeep, buildings;
  - visitors, biodiversity, emissions.

  Up to three lines show at once, each on its own scale, with solid, dashed and dotted lines (colour is never
  the only cue). The legend gives the range and today's value.
- **Replay**:
  - every building you place or remove is logged with its time, and the replay map shows the town at any
    moment, with a slider and a play button;
  - towns made in one go (generated or auto-grown) stand from the start rather than being logged building by
    building, which keeps saves small;
  - the newest 2,000 entries are saved at 12 bytes each, and an auto-grown 4,000-building demo city saves at
    92 KB.
- **Exports** (all made in the browser and saved as files; nothing is uploaded):
  - statistics as CSV;
  - a replay file (JSON: the map, the build log, the history);
  - a map picture (PNG at 4 pixels a tile: terrain, roads, paths, trees, buildings by use).
- **Printable town guide**: a new window with the map, the town in numbers, districts, sights, neighbours and
  achievements, in the current language and with a Print button. Every name is set as text, never as HTML.
- **Hot-seat co-op (partial)**: two named players share the city on one device and take turns of 1–30 days.
  The turn passes by itself or with End turn, and a news line names who is next. Each building is credited to
  the player whose turn it was, with counts in the sheet and colours in the replay. **There is no split screen
  and no network play**; the sheet says so.

### Y checks
- **Tests**:
  - `tests/game/creator.test.ts` (3 tests): format-3 validation (looks, radio, colours, glyphs, and what is
    refused, including unknown fields, bad colours, a glyph that is not on the list, and v2 packs with looks);
    painting a look, a wrong base, a save, a missing pack, removal and a damaged block; pack radio on the air;
  - `tests/game/records.test.ts` (4 tests): the build log and the replay at three times; no double log after
    a save; the history and CSV; a generated town not logged; co-op turns, credit and its save.

  `sharing.test.ts` now treats format 4 as the future format. Unit tests: 281 (280 pass, 1 skipped).
- **Browser checks**:
  - `y1shot.mjs` (15 PASS): a look saved and painted onto a café by clicking it, outfit and furniture made,
    radio lines, a quest played and shared, a campaign code, the pack code, Chinese and Japanese, the photo
    studio opening photo mode, and a fresh browser installing the pack from its code;
  - `y2shot.mjs` (10 PASS): charts from 31 days, the replay playing and scrubbing back, all three downloads,
    the printable guide in a pop-up, co-op counts and End turn, and both languages.
- QA sweep: 11 PASS with 376 named controls. Responsive check: nothing off-screen.
- Screenshots: `docs/phase4/y1-look.png`, `y1-creator.png`, `y2-stats.png` and `y2-guide.png`.

### Not done in Y
- Building looks are not drawn in the classic look, and signs on looks have no text.
- There is no in-game editor for terrain or map packs.
- The replay is a 2D map, not a 3D playback.
- Co-op is hot-seat only (see above).
