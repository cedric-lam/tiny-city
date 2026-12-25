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
| L6 gamepad and touch | done with simulated input, **untested on hardware** | this commit |
