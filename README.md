# Tiny City

A big, relaxing 3D city builder in the browser, in a Japanese-anime look. Build a whole city, run its budget,
decorate your home, fish, fill the museum, make friends, and watch the seasons and festivals go by. No fail
state: money never locks you out (a community grant refills the budget every morning), nothing breaks down.
Only the optional challenge mode (Council) can be lost, and then only the challenge ends, never the city.

Phase 4 added the region and transit lines, an economy with careers and a business of your own, resident lives
and stories, a bigger home, seasons with storms, floods, hot springs and the aurora, culture, sport, tourism and
local media, gentle governance (crises, strikes, referendums, petitions), and a creator studio with share codes,
statistics, replays and a printable town guide. The status of every item is in [`docs/phase4.md`](docs/phase4.md).

Phase 5 added a city journal with a year in review, the Journeys campaign and scenario format 2, residents'
hobbies, friendships, diaries and family trees, seasonal art (cherry blossom, the rainy season, leaf fall,
festival lanterns, photo frames), creator tools 2 (a district-kit editor, a building customiser, a file
checker), accessibility (remappable keys, high contrast, colour-safe overlays, screen-reader labels, a guided
tour), and exact save/load with recovery drills. Status, numbers and the Surface checklist:
[`docs/phase5.md`](docs/phase5.md).

Phase 6 added a living history (eras, mayors, a museum, "on this day"), neighbourhood characters with local
festivals and plans, player life 2 (side jobs, renovations, a pet with tricks, invitations, hobbies,
retirement), transport 2 (cycle lanes, bus priority, ferry timetables, delivery vans, incidents, commute
times), nature and climate 2 (river floods and drainage, heat and street trees, corridors, gardens, recycling,
energy choices) and high streets (loans, grants, succession, chains, tourism seasons). Modding and sharing 2
(AO) was not attempted. Status, numbers, known issues and the Surface checklist:
[`docs/phase6.md`](docs/phase6.md).

**New here? Start with the project summary: [`docs/SUMMARY.md`](docs/SUMMARY.md).**

Local only: no accounts, no server, no payments, no outside services. Everything saves in your browser.

## Run it (Windows PowerShell 5.1)

Run these one line at a time in the `tiny-city` folder:

```powershell
npm install
```
Installs the libraries the game needs (only needed once, or after an update).

```powershell
npm run dev
```
Starts the game. Open http://localhost:5173 in Edge or Chrome. Press Ctrl+C in the window to stop it.

## Controls

- **Camera:** drag to move, right-drag or Q / E to turn, wheel or pinch to zoom, WASD or arrows to move.
- **Build:** pick a tool on the left (or its key), click the map. Roads, bridges and bulldozing take two clicks.
  R turns the building you are placing. Esc or right-click cancels. The price shows in the hint at the bottom.
- **Edit:** Ctrl+Z undo, Ctrl+Y (or Ctrl+Shift+Z) redo, M move (pick up a building, refunded), C copy (eyedropper).
- **Right panel:** time and speed, Auto-grow, Save / Load / New, the anime prototype district, the city look switch
  (anime or classic fallback), day shadows, 📊 Report, ⚙ Settings, 🧺 My life, quality, language.
- **📊 Report:** money, income and upkeep, tax and service funding, happiness, land value, pollution, noise,
  demand, service coverage, policies (including free building), milestones, 30-day chart, districts, news.
- **🧺 My life:** wallet and bank (savings, one friendly loan), fishing and bug catching, today's shop, bag, home
  decoration and outfit, museum donations, neighbours (chat, gifts), daily goals.
- **⚙ Settings:** text size, reduce motion, reduce flashing; world test controls (date, weather, season, jump to
  event); export / import a city file; load content packs.
- **Language:** English, 繁體中文, 日本語 (bottom of the right panel; first visit follows the browser).

Phase 3 added (full list and status in [`docs/phase3.md`](docs/phase3.md)):
- **Builder:** paths (P), railway (L), zones (Z) with demand growth, map overlays, terrain tools (dig water, fill
  land), select area (V) to copy, turn (R) and paste, blueprints (K), street props, Places (F: search and bookmarks).
- **Living city:** buses between bus stops, trains on rail lines, level crossings, ferries between piers,
  congestion, cyclists, birds, flags, laundry, wind in the trees; residents with homes, jobs, schedules and wishes.
- **On foot (G):** walk with WASD, Space to pick up litter, dig treasure, photograph, deliver, work shifts,
  garden, watch animals and help with troubles; a pet; a home interior with visitors; achievements.
- **More to do:** festival stalls, a seeded city generator (Settings), scenarios (🎯), the Town hall (📮: story,
  noticeboard, mail, collections), the town radio, business hours, seasonal decorations, landmarks and a harbour.
- **Deeper simulation:** education, health, utility strain, harbour goods, tourism, culture, gentle troubles,
  reputation and elections (Report → City life).
- **Comfort and sharing:** save slots and damaged-save recovery, a tutorial, minimap (N), photo mode and
  postcards (Shift+P), tours and timelapse, sound and captions (off until you turn it on), keyboard map cursor
  (Shift + arrows, Enter), gamepad, touch layout, a pack editor, and share codes for blueprints, scenarios and
  postcard views.

Phase 4 so far (status, numbers and blockers in [`docs/phase4.md`](docs/phase4.md); how to play in the
[player guide](docs/player-guide.md); how it is built in the [architecture guide](docs/architecture.md)):
- **Terrain and utilities:** hills, retaining walls, ramps and stairs; per-building window and sign lights;
  power lines, water pipes, waste routes and internet hubs (Settings → Utilities: simple or detailed).
- **Comfort:** tours that rise over towers, ferries that keep to open water, icons that work without an emoji
  font, a sound mixer with volume categories (unheard), controller remapping and prompts, touch gestures and a
  phone layout (both tested with simulated input only).
- **Balance:** difficulty presets (Relaxed, Normal, Challenging, Sandbox), a tuned economy, goals in three
  stages and an advisor that says what the city needs.
- **Content:** new building looks (machiya, farmhouse, danchi, mixed-use, towers, playground), ten district
  kits, a shrine and a night market, three new story chapters, new festivals, items, recipes, wildlife, radio
  and paper lines, five more scenarios, generator presets and sample packs.
- **Performance and QA:** smaller saves (format 3), full-storage handling, explained automatic quality with a
  manual resolution, fuzz and property tests, real old-save fixtures and a browser QA sweep.

## Architecture

```
src/game/      Pure logic (no Three.js, no DOM, no Math.random, no wall clock). Tested with Vitest.
  city.ts autogrow.ts traffic.ts terrain.ts clock.ts     Map, building rules, demo city, cars and walkers, time and days
  sim.ts         Coverage, land value, pollution, noise, happiness, population, jobs, demand, budget, policies, milestones, incidents, news
  calendar.ts    Calendar, seasons, daily weather, yearly events
  life.ts        Wallet, bank, shop, bag, home decoration, outfits, fishing, museum, neighbours, daily goals
  content-pack.ts  JSON content-pack validator (format 2: versions and dependencies)
  land.ts transit.ts ferries.ts people.ts player.ts activities.ts festival.ts scenario.ts terraform.ts
  hours.ts civics.ts story.ts radio.ts blueprint.ts share.ts   Phase 3 systems (each saves its own block)
  save.ts        Save format v3 (packed buildings and layers), migration from v1 and v2; every system saves its own block
  relief.ts terraform.ts networks.ts difficulty.ts goals.ts advice.ts kits.ts balance.ts   Phase 4 systems
  journal.ts kit-editor.ts validator.ts   Phase 5: journal, district-kit editor model, file checker
  history.ts neighbourhoods.ts lifestyle.ts mobility.ts ecology.ts commerce.ts   Phase 6 systems
src/render/    Three.js view; reads the game, never changes it.
  city-renderer.ts   Camera, controls, picking, style switch (anime / classic), profiler numbers
  anime/atmosphere.ts  Shared anime light: sky, ridges, fog, stable two-map shadows (round 4), dusk hold (round 5), weather
  anime/anime-city.ts  Full city in the anime style: chunked buildings with LOD, shadow casters, toon layers, water, halos
  anime/city-models.ts Anime model per building kind, variant and district style
  anime/weather-fx.ts  Rain, snow, fireworks
  anime/anime-preview.ts  The approved prototype district (art-direction gate)
  models.ts, building-layer.ts, ...  The classic look (kept as a fallback)
src/ui/        HUD, palette, board input, report, settings, life sheet, i18n (all text)
```

## Performance budgets (Balanced, default full-city view, 4,201 buildings)

Targets: 50+ fps on a Surface Laptop 4; at most about 1.0 M triangles on ordinary frames and 1.3 M when a shadow
map is redrawn; under 160 draw calls; CPU under 4 ms. Headless numbers (SwiftShader, so no fps) are in
[`docs/phase2.md`](docs/phase2.md), [`docs/phase3.md`](docs/phase3.md), [`docs/phase4.md`](docs/phase4.md) and
[`docs/phase5.md`](docs/phase5.md) and [`docs/phase6.md`](docs/phase6.md). They are claims until checked on the Surface.

## Content packs

Packs add items, neighbour chat lines and (format 3) building looks, radio lines, outfit colours and furniture
pictures. They are data only and checked field by field. Make one without writing JSON in the Creator studio. See
[`docs/content-packs.md`](docs/content-packs.md) and [`docs/example-pack.json`](docs/example-pack.json).

## Tests

```powershell
npx tsc --noEmit
```
Checks the types.

```powershell
npx vitest run
```
Runs the unit tests (logic, saves, i18n, packs, balance regression, fuzz and property tests).

```powershell
npm run build
```
Builds the production version into `dist`.

## Releasing

`.github/workflows/ci.yml` checks every pull request. `.github/workflows/pages.yml` publishes to GitHub Pages and
runs **only when started by hand** from the Actions tab (it never runs on push or merge).

## Known limitations

The phase-6 list (prioritised) is in [`docs/phase6.md`](docs/phase6.md#known-issues-prioritised). The phase-5 list is in [`docs/phase5.md`](docs/phase5.md#known-issues-prioritised). The final phase-4 list is in [`docs/phase4.md`](docs/phase4.md#known-limits-honest-list); the earlier
prioritised list is in [`docs/phase4.md`](docs/phase4.md#known-issues-prioritised). Older limits:
[`docs/phase2.md`](docs/phase2.md#known-limitations-and-not-done), [`docs/phase3.md`](docs/phase3.md).
