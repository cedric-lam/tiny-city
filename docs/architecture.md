# Tiny City: developer and architecture guide

TypeScript, Three.js r0.187, Vite, Vitest. No backend, no accounts, no external services; everything runs in the
browser and saves to localStorage.

## Layers and rules

```
src/game/    Pure game logic. No Three.js, no DOM, no window, no Math.random (seeded Rng only), no wall clock.
src/render/  Three.js view. Reads the game every frame; never changes it.
src/ui/      DOM: HUD, palette, sheets, input, i18n, sound, gamepad, touch. Calls Game methods.
src/main.ts  Wires everything and runs the frame loop.
```

- The rule for `src/game` is enforced by `tests/game/hardening.test.ts`, which greps for imports of three,
  `document.`, `window.` and `Math.random(`. The same test checks that every literal text key used in the UI
  exists.
- All game state changes go through `Game` (`src/game/game.ts`). Player actions are wrapped in `undoable()`,
  which keeps one snapshot per action.
- Game systems implement `GameSystem` (`id`, `save()`, `load(data)`, `reset()`) and each owns one block of
  `ext` in the save. `load` must accept a missing or damaged block and fall back to defaults; it must never
  throw.
- Text is never built from English in the UI. The UI calls `t(key, vars)` (`src/ui/i18n.ts`, three languages
  per entry). Game messages are English sentences, which `translateMessage` maps with regex patterns.

## Main game modules

| Module | What it owns |
|---|---|
| `city.ts` | tiles, roads, ways (paths, rail), zones, trees, buildings, occupancy, placement rules |
| `relief.ts`, `terraform.ts` | hills (levels 0–10), walls, ramps; dig, fill, raise, lower, level, smooth |
| `sim.ts` | coverage, land value, pollution, noise, happiness, population, jobs, demand, budget, policies, milestones |
| `difficulty.ts` | Relaxed / Normal / Challenging / Sandbox multipliers (saved in the sim block) |
| `networks.ts` | power lines, water pipes, waste routes, detailed-mode supply shares |
| `civics.ts` | education, health, goods, tourism, culture, troubles, reputation, elections |
| `land.ts` | demand-driven growth on zoned land; `room()` counts where buildings can still grow |
| `traffic.ts`, `transit.ts`, `ferries.ts` | cars, walkers, buses, trains, ferry routes (A* kept off the banks) |
| `life.ts`, `people.ts`, `activities.ts`, `festival.ts` | the player's life, residents, walk-mode activities, stalls |
| `story.ts`, `goals.ts`, `advice.ts`, `radio.ts` | chapters, noticeboard, mail; stage goals; advisor tips; radio lines |
| `scenario.ts`, `blueprint.ts`, `kits.ts`, `content-pack.ts`, `share.ts` | data files the player can load or share |
| `balance.ts` | scripted play styles for long balance runs (tests and the balance report) |
| `save.ts` | save format 3, migration from 1 and 2, packing of buildings and map layers |
| `region.ts`, `lines.ts`, `streets.ts` | (R, S) neighbouring towns and links; transit lines and timetables; one-way streets, junctions, road policies |
| `economy.ts` | (T) sectors, goods trade, markets, brands, rents and wages, careers, the player's business |
| `folk.ts`, `homeplan.ts` | (U) residents' ages, families, romance, clubs, rivals, moving, memories, gossip, stories; home floors, rooms, garden beds, contests |
| `climate.ts` | (V) energy mix, emissions and climate stress, storms, heatwaves, cold snaps, floods, biodiversity, nature notes, the aurora |
| `culture.ts`, `media.ts` | (W) shows, the league, the marathon, town festivals, beds, reviews, overtourism; paper, TV, feed, forecasts |
| `governance.ts`, `challenge.ts` | (X) budget crises, strikes, referendums, petitions, disasters, flu, blackouts; challenge mode, rankings, campaign |
| `creator.ts`, `records.ts` | (Y) pack building looks painted onto buildings; the build log, long history, hot-seat co-op |

Every phase-4 system implements `GameSystem` (save, load, reset), keeps its state in its own `ext` block, runs
once a morning from `Game.update`, and talks to the simulation only through named fields such as
`economyIncome`, `climateHappiness`, `cultureIncome`, `govCost` and `serviceCut`. That keeps each one easy to
test on its own: each has a test file under `tests/game/`.

## Rendering

- `city-renderer.ts` owns the camera and controls, picking (it walks the ray onto hills), the anime and classic
  looks, quality presets, automatic quality (`adaptive.ts`, which changes resolution only) and the profiler
  numbers.
- **Anime look** (`render/anime/`): buildings are merged per 16 × 16-tile chunk, with a detailed near version
  and a simple far version per 32 × 32 group.
  - Draw calls stay at a few per visible chunk however many buildings there are.
  - Models come from `city-models.ts` (kind × variant × district style) and `variants.ts` (phase-4 looks), and
    are cached.
  - Each building's opening hours ride in a vertex attribute (`aHours`). Windows and signs fade in the shaders,
    so nothing is rebuilt when the hour changes.
- **Shadows**: `atmosphere.ts` keeps two stable shadow maps, redrawn only when the sun has moved one step or
  the caster set changes (0–2 passes per real minute). The motion sweep (`cdusk.mjs` / `cone.sh`) measures
  shadow flicker in pixels per million.
- The **classic look** (`models.ts`, `building-layer.ts`) uses one instanced mesh per kind and model. It is kept
  as a fallback and shares models for phase-4 variants.

## Saves

- A save is one JSON string under `tiny-city.save`. The previous good save goes in `.prev`, and a damaged one
  is set aside in `.damaged`. There are three slots.
- **Format 3**: buildings are packed into 6 bytes each (kind index, x and z as 16-bit, rot × 16 + variant) as
  base64, and roads and trees as base64 run lengths. The full demo city is 87 KB.
- `migrateSave` lifts v1 → v2 → v3 one step at a time and refuses saves from newer games. `parseSave` checks
  everything before the city is touched. Buildings that do not fit are left out, and the player is told how
  many.
- When storage is full, `saveTo` drops spare copies (damaged, backup, previous) one at a time and tries again.

## Adding things

- **A building kind**:
  1. add it to `BuildingKind` and `CATALOG` (`catalog.ts`);
  2. add an anime model (`city-models.ts` or `variants.ts`) and a classic model (`models.ts`);
  3. add `kind.<id>` in i18n and the `KIND_BY_LABEL` entry;
  4. add a palette button (`tools.ts`), and hours, attraction and culture if relevant.

  `tests/game/placement.test.ts` places every kind.
- **A look for an existing kind**: raise `variants` in the catalogue and add the builder for the new number.
  Never change what an existing variant number builds.
- **A district kit**: add a layout in `kits.ts`; `tests/game/kits.test.ts` pastes every kit.
- **Text**: add entries in all three languages. Keys built at run time (`story.<id>.title`, `event.<id>`,
  `life.make.<id>`, …) are covered by `tests/game/content.test.ts`; add new families there.
- **Content packs** are data only (items and chat lines). See `docs/content-packs.md` and the samples in
  `docs/packs/`.

## Tests and tools

- `npx tsc --noEmit`, `npx vitest run` (unit, property and balance regression tests) and `npm run build`. CI
  runs these on every push.
- `tests/qa/`:
  - fuzz and property tests (`FUZZ_ROUNDS=800` for a longer run);
  - real phase-2 and phase-3 save fixtures.
- `tests/balance/`: regression tests. `BALANCE_REPORT=after npx vitest run tests/balance/report.test.ts` writes
  the long before/after balance data.
- Headless browser scripts used during development (Playwright, not part of CI) are kept outside the repo:
  - `input.mjs`: mouse building;
  - `padtouch.mjs`: simulated gamepad and touch;
  - `responsive.mjs`: phone, tablet and desktop;
  - `qa.mjs`: i18n, accessibility, keyboard, soak, damaged save and the screenshot baseline
    `docs/phase4/p-baseline.png`;
  - `omatrix.mjs` and `oprof.mjs`: performance;
  - `cone.sh`: the shadow motion sweep.

  Headless numbers come from SwiftShader: draw calls, triangles and JavaScript time are real; frame rates are
  not.
- The Pages deploy workflow (`.github/workflows/pages.yml`) only runs when started by hand.
