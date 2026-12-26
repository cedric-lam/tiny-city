# Tiny City — Project Brief for Kiro

> Purpose: Cedric relays only a short task line (e.g. "跟 brief 做第 3 項").
> Read this file before starting any task. JAJAJA (Cedric's coordinator) maintains
> this brief; Cedric approves merges. If this brief conflicts with Cedric's latest
> message, Cedric's message wins — and say so in your report.

## Goal
A large-scale, relaxing 3D city builder: SimCity scale, Animal Crossing ease.
Cedric builds a whole city, earns money, expands and decorates his own house
with better furniture and appliances, shops, saves and borrows at the bank,
changes outfits, befriends residents, visits the museum and parks, and joins
city events. No fail state, no bankruptcy pressure. Scale is a feature: aim
big, use the Kiro credits, stay smooth on his Surface Laptop (4th gen).

Core loop: build and decorate → earn money (rent, shops, events, favours) →
bigger house, nicer furniture → more residents → bigger, prettier city.

## Repo / workflow
- Repo: `cedric-lam/tiny-city` (new). Work on a feature branch, open/update a PR.
- NEVER merge yourself. Cedric merges only after testing on his Surface.
- Do only the item Cedric names. Do not bundle extra items or refactor unasked.
- Headless/self checks are claims, not proof. Every report must state: what changed,
  commit hash, and exactly what Cedric should look at / test. Visual quality is judged
  by Cedric's screenshot, not by your checks.
- If a step needs Cedric's approval or a decision, stop and ask — do not guess.

## Non-negotiables
- Dark UI by default, deeper rather than lighter (bright white hurts Cedric's eyes).
- Smooth on Surface Laptop (4th gen) is the hard limit; report draw calls /
  triangles / frame cost every round. Use instancing and LOD to go big.
- Three.js, TypeScript, Vite — same stack as tower-defence and victoria-harbour.
- Secrets and real personal data never go into git. Save game in localStorage.
- Shell commands for Cedric: his PowerShell is 5.1 and rejects `&&` — give commands
  as separate lines or separated by `;`, each with a one-line plain explanation.

## Status (verify, do not assume — update every round)
- 2026-12-20: project starting, large-scale hybrid brief approved by Cedric.
- 2026-12-20: item 1 (foundation) built on branch `feat/item-1-foundation`, PR open, waiting for Cedric's test on the Surface. Items 2 and 3 not started.
- 2026-12-21: art direction changed to an anime city (Cedric). Gate: one prototype district behind the 🌸 Anime style preview button, same branch / PR #1. Waiting for Cedric to approve the look before the style is rolled out to the whole city.
- 2026-12-21: anime gate round 2 (Cedric): varied heights and landmarks, varied street widths, colour zoning, Shinkai sky with halos, closer camera, brighter dusk windows, preview shadows on Balanced. Game now starts at 14:00 at Cedric's request (overrides "night default" in item 1). Still waiting for approval before rollout.
- 2026-12-21: anime gate round 3 (Cedric): stable daytime shadows (top priority), building detail, softer daytime palette, hazy field plain with layered ridges. Dusk lighting and sky kept as round 2. Still prototype district only; rollout later in stages with fps per stage.
- 2026-12-23: anime gate round 4 (Cedric): removed the remaining daytime shadow tick (two shadow maps cross-faded per clock step, eased toon bands, exact re-centring). Switchable fallback in the preview: "☀ Day shadows" off = cel shade only by day, dusk unchanged; default on. Still prototype district only; Cedric records video on the Surface before approving rollout.
- 2026-12-23: anime gate round 5 (Cedric): dusk shadow flicker. Cause: after sunset (18:12-19:36) the light swings ~90 degrees to the night direction, so long shadows swept several texels per step and the cross-fade showed them twice. Fix: over that swing cast shadows hold the sunset/night direction and fade out (18:12-18:27) and back in (19:21-19:36). Lighting, colours, sky, windows unchanged. Still prototype district only.
- 2026-12-23: phase 2 (Cedric, while round 5 is still being video-tested): full city in the anime style with the classic look as a switchable fallback, save v2, three languages, simulation and budget, services, undo/redo, calendar/weather/events, player life (bank, shop, museum, neighbours), content packs, city files, docs and a manual-only Pages workflow. Plan and status: .kiro/specs/full-city-phase/, docs/phase2.md. Not merged; waiting for Cedric's Surface test.

## Items (do only the item Cedric names)
1. Foundation at scale: large terrain with river/coast and districts, orbit/pan/zoom,
   day-night cycle (night default, warm lit windows), build palette: houses,
   apartments, office towers, shops (clothing, furniture, appliances, cafe, bakery,
   grocery, bookshop), bank, museum, park, trees, roads, bridges. Cedric's own house
   placeable and expandable. Place/remove/bulldoze, save/load localStorage,
   auto-grow demo city button, residents walking, cars with headlights.
   Acceptance: Cedric builds a district in minutes, reload keeps it, smooth on Surface.
2. Life systems: money loop (rent, shop income, favours), bank (save with interest,
   borrow to expand, no bankruptcy), shopping (buy clothes and change outfit, buy
   furniture/appliances and decorate house interior), museum collections and
   exhibitions, residents with personalities, chat/gifts/friendship, requests.
   Only after item 1 accepted.
3. Events and growth: seasonal events (Christmas market, cherry blossom, summer
   fireworks), weekly market, fishing/photo contests, new districts unlock,
   weather/seasons, city rating, screenshot export. Only after item 2 accepted.

## Acceptance checklist (every round)
- [ ] Only the named item changed; nothing else regressed
- [ ] Placement/removal/save-load verified with real input in headless checks
- [ ] Performance numbers reported
- [ ] PR updated, NOT merged; report lists what Cedric must verify himself
