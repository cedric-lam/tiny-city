# Full-city phase: design

## Layering (unchanged rule)
`src/game` is pure logic: no Three.js, no DOM, no `Math.random`, no wall clock. Everything new that can be tested
without a browser goes there (simulation, economy, residents, calendar, weather, content packs, save migration,
undo history). `src/render` reads game state. `src/ui` is DOM and calls `Game` methods only.

## A. Anime city renderer
- `render/anime/atmosphere.ts` — **one** implementation of the anime light: sun + hemisphere, the two shadow-only
  lights with the cross-fade (round 4), the dusk hold-and-fade (round 5), sky dome, ridgelines, field ground, fog,
  halo strength. Both the prototype district (`AnimePreview`) and the full city (`AnimeCity`) use it, so shadow
  stability fixes apply to both and are measured once with the same metric (`.tools/dusk.mjs`).
- `render/anime/city-models.ts` — anime model per (game building kind, variant, district style), built from the
  prototype's props (`house`, `apartment`, `mansion`, `shop`, `konbini`, landmarks) into one merged geometry for
  solids and flats, a sign list, glow points and ink lines. Near (detail) and far (no detail) versions.
- `render/anime/anime-city.ts` — scene for the real city:
  - buildings: `LodInstances` per model (near/far, per-instance frustum culling) with the toon material, an
    instanced outline for near instances, instanced sign quads;
  - shadow casters: a separate instanced set on layer 1 holding the near models of every building within
    `CASTER_RADIUS` of a caster centre. The caster set changes only when the centre moves (then both maps redraw on
    one frame) or the city changes, so a map never holds different casters from its partner (no blend pop);
  - terrain, roads, trees and traffic: the existing layers, constructed again with the toon material;
  - halos: rebuilt from building glow points when buildings change.
- `CityRenderer` gets a `style` ("anime" | "classic"); the HUD switch is labelled "Classic city view (fallback)".
  The classic scene is untouched.
- District styles: `game/districts.ts` gets a `style` per district (residential, shopping, downtown, public,
  riverside, harbour, oldtown); the model key includes it, so palettes and archetypes differ by district.

## Save versioning
`SAVE_VERSION` 2. `game/save-migrate.ts` upgrades v1 → v2 (adds economy, residents, settings blocks with defaults).
Unknown future versions are refused with a clear message; nothing is changed on failure.

## Simulation (C) — `game/sim/*`
Coarse grid (8×8-tile cells) recomputed every simulated hour: coverage per service from service buildings (radius),
land value, pollution/noise from offices and roads, happiness per cell, demand per zone type. Budget per day: tax
income − upkeep × funding. Money floor: balance never blocks building below a grace amount; a "community grant"
tops up when broke, so no soft-lock.

## Economy and life (E) — `game/life/*`
Wallet, bank (savings interest per day, one loan with fixed instalments and no penalty), inventory, shop stock
rotated by day seed, residents with seeded names/personality/home/job, friendship points, gifts, requests.

## Calendar (F), weather (D) — `game/calendar.ts`, `game/weather.ts`
Day counter on the clock. Season from the day of year; weather seeded per day; events by date ranges. Test controls
set day, season and weather directly.

## i18n (G3) — `ui/i18n.ts`
Flat key table with `en`, `zh-Hant`, `ja`; `t(key, vars)`; a test checks every key exists in all three languages.

## Content packs (H) — `game/content-pack.ts`
JSON only. Schema checked field by field with size limits; strings length-capped and treated as text (never HTML);
ids namespaced; unknown fields rejected. Errors list the JSON path.

## Performance budgets (Balanced, default full-city view)
≤ 1.0 M triangles per frame on non-step frames, ≤ 1.3 M on shadow-step frames, ≤ 160 draw calls, CPU ≤ 4 ms.
