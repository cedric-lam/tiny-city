# Full-city phase: requirements

Source: Cedric's message of 2026-12-23 ("complete next major phase"). Sections A–I below follow his lettering.
Rules that apply to every requirement:

- Branch `feat/item-1-foundation`, PR #1. Never merge. Push every checkpoint.
- Every checkpoint builds (`npm run build`), passes `npx vitest run` and the headless input check, and is playable.
- Local-first: no accounts, backend, payments or external APIs. Saves in localStorage or local files.
- Headless numbers are claims. Cedric verifies fps and look on his Surface Laptop 4.
- Dark UI. Text for new UI goes through the i18n table (`src/ui/i18n.ts`), no hard-coded strings.
- Do not remove the classic (pre-anime) city view until Cedric approves.

## A. Full-city anime rollout
A1. The anime look (cel shading, ink outlines, Shinkai sky, ridges, fields, halos) renders the real, buildable city.
A2. A clearly labelled switch returns to the classic city view. The choice is saved.
A3. Shadows use the round-4 two-map cross-fade and the round-5 dusk hold-and-fade, shared code with the prototype.
    Motion metric (tick, ghost, pan) shows no regression at 09:00, 14:00, 16:30, 17:00, 18:00, 18:30, 19:00 and in the
    fade windows (18:12–18:27, 19:21–19:36).
A4. Distinct district looks: residential, shopping street, downtown/office, school/public, park/riverside,
    station/transport, old low-rise streets.
A5. Varied archetypes and street dressing: roofs, signs, awnings, windows, props, trees, lamps, crossings, bus stops,
    station details, landmarks, background fields and ridges.
A6. Instancing, shared geometry and materials, LOD, culling, quality scaling. Balanced target 50+ fps (Surface) in the
    default full-city view. Report triangles, draw calls, CPU and shadow cost for day/dusk/night, default/closer.
A7. Existing saves load. Saves carry a version and are migrated forward.

## B. Builder tools
B1. Zoning, roads, paths, rail, bridges, parks, plazas, trees, lamps, benches, public buildings.
B2. Bulldoze, move, rotate, copy, undo/redo, multi-select, blueprint/stamp, cost preview.
B3. Seeded procedural generation with district, density, river/coast, park, landmark controls; preview before replace.
B4. Scenario/editor mode; export/import scenario JSON.

## C. Simulation
C1. Population, homes, jobs, education, shops, parks, transport, happiness, land value, pollution, noise, demand.
C2. Utilities/services coverage: power, water, waste, internet, fire, clinic, school, library, safety, maintenance.
C3. Budget, taxes, service funding, policies, milestones, unlocks. Never punishing, no soft-lock (money floor, no debt spiral).
C4. Traffic, buses, trains, cycling, walking; stops, routes, congestion, crossings, headlights, day/night density.
C5. Gentle incidents only (roadworks, festival crowds, rain, power-saving day, lost pet, clean-up).
C6. Newspaper/radio feed, statistics dashboard, district reports, charts.

## D. Living world
D1. Weather and seasons with test controls. D2. Named residents with homes, jobs, schedules, personalities, dialogue,
friendship, gifts, requests, families, moving in/out. D3. Pets and wildlife. D4. Ambient animation.

## E. Player life
E1. Character creator, wardrobe, walk/follow camera. E2. Player home exterior/interior, furniture catalogue, placement,
storage, decoration score. E3. Wallet, jobs, bank savings, loan and repayment, no soft-lock. E4. Shops and inventory with
daily rotating stock, buy/sell. E5. Museum collections with donation and completion. E6. Activities. E7. Quests, daily
goals, achievements, mail, friendship rewards, main progression.

## F. Calendar and events
F1. Full-year calendar with seasonal events and decorations. F2. Event test control (jump to date), event NPCs/stalls,
rewards, photo spots. F3. Camera tours, timelapse, photo mode, postcards, screenshot export.

## G. UX, accessibility, localisation
G1. Tutorial, clear HUD, minimap/district finder, place search, camera bookmarks, settings, quality controls.
G2. Save slots, autosave, export/import, reset protection, keyboard/mouse/touch, phone and desktop layouts.
G3. Traditional Chinese, English, Japanese UI with a language switcher.
G4. UI text scale, colour-blind-safe indicators, reduced motion, flash reduction, captions, keyboard navigation, focus.
G5. Procedural ambience/music/SFX with independent volume and mute. No copyrighted audio.

## H. Modding
H1. Documented JSON content-pack schema (buildings, furniture, clothing, residents, dialogue, events, collectibles).
H2. Safe validation; malformed or unsafe packs rejected with clear errors; no code execution from packs.
H3. Local city share code/file export and import.

## I. Performance, testing, release prep
I1. Built-in profiler (fps, frame time, triangles, draw calls, shadow cost, sim cost, memory, preset, adaptive status).
I2. Stress tests (large city, dense traffic, rain/snow, night, crowds, soak/memory).
I3. Screenshot regression; motion metrics for shadows.
I4. Unit tests for every new logic module; typecheck, tests, build, input tests every checkpoint; dependency audit.
I5. GitHub Pages workflow prepared but manual-only (not triggered on push); release docs.
I6. README and docs: controls, architecture, budgets, content-pack format, known limitations, Surface checklist.
