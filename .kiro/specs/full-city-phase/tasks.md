# Full-city phase: tasks

Status: `[x]` done and tested, `[~]` partial (see note), `[ ]` not started. Updated at every checkpoint.
Priority order is the order below. Each checkpoint = one or more pushed commits that build and play.

## CP0 Plan
- [x] Requirements, design and tasks under `.kiro/specs/full-city-phase/`

## CP1 Full-city anime renderer (A1–A3, A6)
- [ ] Shared `atmosphere.ts` extracted from the prototype; prototype re-measured (no regression)
- [ ] Anime models for every game building kind and variant (near/far), signs, glow points
- [ ] `AnimeCity` scene: instanced buildings, outlines, signs, shadow casters on layer 1, terrain/roads/trees/traffic in toon
- [ ] Style switch "Classic city view (fallback)" in the HUD, saved
- [ ] Perf numbers day/dusk/night × default/closer; shadow motion metric on the full city

## CP2 Save versioning (A7)
- [ ] SAVE_VERSION 2 with migration from v1, tests

## CP3 District styles and street dressing (A4, A5)
- [ ] Per-district style in model keys; street props along roads (lamps, crossings, bus stops)

## CP4 i18n and settings (G3, G4 partial)
- [ ] `t()` with en / zh-Hant / ja, language switcher, key-completeness test
- [ ] Settings: UI text scale, reduced motion, flash reduction; saved

## CP5 Simulation core and dashboard (C1–C3, C6 partial)
- [ ] Coverage grid, land value, pollution/noise, happiness, demand, budget, taxes, funding, money floor, milestones
- [ ] New service buildings (school, clinic, fire, police box, library, power, water, waste)
- [ ] Dashboard panel and news feed

## CP6 Builder tools (B2, B3 partial)
- [ ] Undo/redo, move, copy/stamp, cost preview; seeded generation with preview

## CP7 Weather, seasons, calendar, events (D1, F1, F2 partial)
- [ ] Logic + render (rain, snow, petals, autumn tint), test controls, event list by date

## CP8 Player life (E3, E4, E5, E7 partial; D2 partial)
- [ ] Wallet, bank, loan, inventory, shops with rotating stock, museum donations, named residents, friendship, daily goals

## CP9 Content packs and share files (H1–H3), save slots/export (G2 partial)
## CP10 Profiler, audio, docs, Pages workflow (I1, G5, I5, I6)
