# Phase 4: status, measurements and blockers

Brief of 2026-12-25 (checkpoints L–Z). Every item is labelled **done** (built, wired in and tested), **partial**
(what exists is listed), **not attempted**, or **untested on hardware** where it needs a real device. Headless
numbers come from Chromium with SwiftShader (no GPU, no meaningful fps) and are claims to check on the Surface.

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
