# Tiny City

A big, relaxing 3D city builder in the browser, in a Japanese-anime look. Build a whole city, run its budget,
decorate your home, fish, fill the museum, make friends, and watch the seasons and festivals go by. No fail
state: money never locks you out (a community grant refills the budget every morning), nothing breaks down.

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

## Architecture

```
src/game/      Pure logic (no Three.js, no DOM, no Math.random, no wall clock). Tested with Vitest.
  city.ts autogrow.ts traffic.ts terrain.ts clock.ts     Map, building rules, demo city, cars and walkers, time and days
  sim.ts         Coverage, land value, pollution, noise, happiness, population, jobs, demand, budget, policies, milestones, incidents, news
  calendar.ts    Calendar, seasons, daily weather, yearly events
  life.ts        Wallet, bank, shop, bag, home decoration, outfits, fishing, museum, neighbours, daily goals
  content-pack.ts  JSON content-pack validator
  save.ts        Save format v2 and migration from v1; every system saves its own block (GameSystem)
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
[`docs/phase2.md`](docs/phase2.md). They are claims until checked on the Surface.

## Content packs

Packs add items and neighbour chat lines; they are data only and checked field by field. See
[`docs/content-packs.md`](docs/content-packs.md) and [`docs/example-pack.json`](docs/example-pack.json).

## Tests

```powershell
npx tsc --noEmit
```
Checks the types.

```powershell
npx vitest run
```
Runs the unit tests (logic, saves, i18n, packs).

```powershell
npm run build
```
Builds the production version into `dist`.

## Releasing

`.github/workflows/ci.yml` checks every pull request. `.github/workflows/pages.yml` publishes to GitHub Pages and
runs **only when started by hand** from the Actions tab (it never runs on push or merge).

## Known limitations

See [`docs/phase2.md`](docs/phase2.md#known-limitations-and-not-done).
