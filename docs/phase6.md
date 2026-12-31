# Phase 6: status, measurements and blockers

Brief of phase 6 (checkpoints AI–AP): deepen the simulation's long-term stories and give the player new ways to
play, while keeping performance and save compatibility. Every item is labelled **done** (built, wired in and
tested), **partial** (what exists is listed), **not attempted**, or **untested on hardware** where it needs a
real device. Headless numbers come from Chromium with SwiftShader (no GPU) and are claims to check on the Surface.

## Final report (wrap-up AP-lite, after AI–AN)
Phase 6 ended early: credits ran out. AI–AN are built, tested and pushed. **AO was not attempted.** AP was
cut down to this wrap-up: the task list, this report, the Surface checklist, README and guide updates, and
one final test run and build. It adds no new features and no new hardening.

### Status
| Checkpoint | Status | Commit |
|---|---|---|
| AI Living history: yearly rows for 300 years, eras, mayoral elections, events from data, museum exhibits, on this day | done; exhibits have no gameplay effect, no historical photos | 3e5453c |
| AJ Neighbourhood identity: characters, nicknames, local festivals, report cards, award and rivals, preserve / regenerate / affordable plans | done; gentrification moves no residents, festivals have lanterns but no stalls | b179dbc |
| AK Player life 2: career titles and side jobs, bigger home and renovations, seeds, pet care and tricks, invitations, hobby skills, retirement summary | done; the home grows in place, the pet is not drawn following you | 1192600 |
| AL Transport 2: cycle lanes, bus priority, park-and-ride, ferry timetables, delivery vans, incidents and roadworks, commute estimate and map | done; the commute is an estimate, cyclists do not seek out lanes | 7c14118 |
| AM Nature and climate 2: river floods and drainage, heat and trees, corridors, community gardens, waste sorting, energy choices, climate report, no punishment spiral | done; corridors are scored, not walked; gardens and rooftop panels are not drawn | 1392293 |
| AN Economy 2: shop health and closures, loans and grants, succession, chains, tourism seasons, revival, district report | done; empty shops are not drawn shuttered, closures keep their jobs in the simulation | e834fe9 |
| AO Modding and sharing 2: read-only snapshots, local pack browser, dependency checks, postcard studio | **not attempted** (credits ran out after AN) | — |
| AP Final hardening and handover 2 | **partial**: this report, the checklist and the docs only | this commit |

What AP asked for and did not get:
- a long-run soak of the phase 6 systems;
- a new migration test from the oldest save format (the phase 4 tests still load phase 2 and phase 3 saves
  and pass);
- re-profiling Low, High, classic and the Large map after AL–AN;
- re-measuring the 3-year save after AK–AN;
- fixing the known issues below.

### Tests and checks (final run in this commit)
- Unit tests: **393 pass, 3 skipped** (396), with 7–11 new tests per checkpoint. At the end of phase 5 the
  count was 341 pass, 3 skipped.
- Deterministic replay (60 days, save and load half-way and at 13:00) passes. It caught two phase 6 bugs
  before they shipped: incidents and works were picked from live traffic (AL), and shop records were saved
  in the order they were first met (AN).
- Fuzz at 800 rounds and the recovery drills pass. The fuzz run caught a hang: a mutated save with a day of
  2⁵³. Saves with a day beyond 1,000,000 are now refused as damaged (AJ).
- Browser checks: AI 9, AJ 9 (anime) and 9 (classic), AK 10, AL 10, AM 11 and AN 7 checks, all passing.
- QA sweep: 11 PASS. **514 named controls** with the six new sheets (History, Neighbourhoods, My life, the
  Getting around section, the Climate sections, High streets) checked in all three languages. Phase 5 ended
  with 473.
- CI: green on every phase 6 commit.

### Numbers (headless SwiftShader, so no fps; claims until checked on the Surface)
| | end of phase 5 | phase 6 (measured at AL, unchanged by AM and AN) |
|---|---|---|
| Demo city, Balanced, default day view | 126 calls / 842k triangles | 126 / 842k |
| Demo city, render JS a frame | 2.2 ms | 2.2 ms |
| Low, High, classic, Large map | 95 / 646k, 199 / 1,241k, 88 / 440k, 134 / 963k | 95 / 646k, 199 / 1,241k, 88 / 440k, 136 / 969k (final batch, table below) |

- New render cost appears only when it is used: cycle lanes on 1,783 road tiles add 2 draw calls and 6.2k
  triangles; 24 delivery vans add 1 call and 1.3k triangles; local festival lanterns use the existing decor
  layer; river floods use the existing flood layer.
- CPU per in-game morning on the 4,200-building city:

  | System | Cost |
  |---|---|
  | neighbourhoods | 0.56 ms |
  | my life | 0.006 ms |
  | mobility | 1.2 ms (3.7 ms when it picks works or an incident) |
  | ecology | 2.4 ms (8 ms on a river-flood morning) |

- Traffic: 0.32 ms a frame with or without the 24 vans.
- A full in-game day of the mature 3-year city costs about 120 ms headless (measured at AJ).
- Saves: the 3-year mature city saved 160.4 KB at AJ, against 154 KB at the end of phase 5. It was not
  re-measured after AK–AN. Their blocks are small: lifestyle about 320 bytes, mobility under 200, ecology
  about 110, and commerce only stores shops that differ from the default.
- Balance: AN's year with 525 shops left 16 empty with no schemes (3 %), or 2 with grants and loans, which
  cost about 137,000 that year. Over 120 days of AJ's plans, preserve ended about 3,000 ahead of no plan,
  while regenerate and affordable homes ended about 12,600 and 11,200 behind.

### Known issues (prioritised)
1. **High: untested on hardware.** fps on the Surface Laptop 4 (above all the Large map and High after the
   phase 6 additions), dusk shadows, sound, gamepad, touch and Narrator. Every number above is headless.
2. **High: AO not attempted.** There are no read-only city snapshots, no local pack browser, no pack
   dependency checks in the game (the `resolvePacks` code from phase 4 exists but has no browser) and no
   postcard studio beyond the phase 5 photo frames.
3. **Medium: phase 6 re-profiling.** *Soak and oldest-save test done in the final batch* (below); see the
   performance table there for Low, High, classic and Large.
4. **Medium: a river flood can wet many buildings at once.** *Softened in the polish batch*: the river now
   reaches buildings within 1 tile of river water instead of 2, which cut a full flood on the test map from
   121 to 73 of 1,201 buildings. It still costs little (capped) and lasts one day; Cedric should judge it.
5. **Medium: phase 4 storm repairs changed.** AM caps repairs at a quarter of a day's income (at least 300)
   and pays nothing for a town in debt. A storm that cost 2,280 on the test town now costs 715. This is
   intended, but it is a change to older behaviour.
6. **Medium: high-street costs.** *Fixed in the final batch:* a closed shop now has no jobs in the main
   simulation until it is re-let or revived. Grants and loans cost real money (about 137,000 a year on the demo city): judge whether the
   trade-off feels right. *Fixed in the polish batch:* empty shops are now drawn with their shutter down (no
   noren, flags, lanterns or lit sign), and chain shops have a sign board in their brand's colour, in both
   looks (see "Polish batch" below).
7. **Low: estimates rather than simulations.** The commute is a time-based estimate (not an origin-to-
   destination model); cyclists do not seek out lanes; vans do not carry shop stock; the heat map is a
   density model; wildlife corridors are scored, not walked.
8. **Low: renovation roof pieces are misplaced.** All counted things are drawn now, but three of the five
   renovation pieces float beside the house roof (see the micro batch note below).
9. **Carried from phase 5**: ground chunks add draw calls on the Large map; tours in the office quarter still
   show a tower edge in a few frames (15 of 4,337 after the polish batch, from 17–21); the classic look has no seasons or weather; water does not flow down
   hills; Island start (Journeys chapter 8) is now won by the helper player (final batch, below).

### Polish batch (after the wrap-up)
- **Empty shops drawn shuttered (done).** The decor layer draws a grey roller shutter with darker slats
  across an empty shop's front (scaled to the frontage, 48 triangles, within 24 tiles of the view) and skips
  its noren, flags, festival lanterns and lit sign. It works in the anime and the classic look, because the
  decor layer is shared. The commerce gained a `revision` (bumped on a closure, reopening or brand change)
  so the layer redraws when a shop closes or is revived mid-day.
- **Chain shops visually distinct (done).** A small sign board above the door in the brand's colour (red,
  blue or green for the three brands of a kind), within 12 tiles of the view. Chains are the brands with
  five shops of a kind (`Commerce.chainOf`). After 40 life years most shops on the demo city belong to a
  chain (170 signs near one shopping street), so the cue marks the local shops by their absence.
- **Checks**: a new test in `tests/game/commerce.test.ts` (shutter replaces the noren, chain sign, revision,
  `chainOf`). Unit tests: 394 pass, 3 skipped. Browser check `p1shot.mjs`: 6 shutters and 170 chain signs,
  the same in both looks, no page errors (`docs/phase6/polish-shops.jpg`).
- At the default view distance the shutters and signs are only a few pixels wide, as with the phase 5 noren.
  They read from close up.
- No new strings, and no save change (vacancy and brands were already saved).
- **Tour camera tower edge (partial: improved, not fixed).** AH tried moving tour stops to open spots and
  reverted it. This batch raised the camera path instead: the sight line now keeps 0.35 above the roofs it
  passes, and the look-ahead goes 1.8 s further (`src/ui/tours.ts`). `tourchk.mjs` over the same 4,337
  frames counted views through a roof as follows:

  | Start view | Before | After |
  |---|---|---|
  | Distance 18, tilt 72° | 21 | 15 |
  | Distance 30, tilt 62° | 17 | 15 |

  The camera was never inside a building, and the tour update costs 0.04–0.06 ms a frame. A faster lift
  (2.5 → 4) only saved one more frame and could look abrupt, so I left it out.
- **River floods softened (done).** `RIVER_REACH` went from 2 tiles to 1 (`src/game/ecology.ts`): 73
  buildings wet in a full flood on the 1,201-building test map, down from 121. The 11 ecology tests pass
  unchanged. Storm floods (phase 4) are not affected.
- **Closed shops count no jobs (done, final batch).** `Simulation.closedShop` (set by the game from the
  commerce) leaves an empty shop's jobs out of the job count and the shop tax base. Over one game year on
  the 1,500-building demo city (525 shops, 16 empty at the end): jobs 16,875 → 16,756, money gained
  1,072,138 → 1,065,654 (−0.6 %), population 8,953 and happiness 68.2 % unchanged. New test; replay passes.
- **Gardens, rooftop solar and the pet drawn (done, final batch).** In the shared decor and player layers,
  so both looks get them:
  - three raised vegetable beds in each park of a district with a community garden (36 triangles);
  - a tilted solar panel on each house roof within 12 tiles while rooftop solar is on (24 triangles);
  - your cat or dog trotting just behind you on walks (a small box animal, darker and bigger for a dog).
  `b2shot.mjs`: 7 beds and 117 solar roofs near one park, the dog 0.38–0.40 tiles behind you, in both looks,
  no page errors. New test in `tests/game/ecology.test.ts`. Screenshot `docs/phase6/final-drawn.jpg`; the
  classic shots there are partly hidden by towers (the counts confirm the pieces are drawn).
- **Long soak (done, final batch; nothing to fix).** Normal difficulty, the 4,200-building demo city, four
  game years at the fastest speed with every phase 6 option on: grants, loans, pop-ups, two-bin sorting,
  rooftop solar, the tree programme, 30-minute ferries, night works, two neighbourhood plans and a side job.

  | Year | Save | ms per in-game day | Population | Happiness | Shops (empty) | Journal cards | Heap |
  |---|---|---|---|---|---|---|---|
  | 1 | 142.4 KB | 149 | 24,309 | 78.1 % | 1,144 (1) | 162 | 95 MB |
  | 2 | 166.7 KB | 141 | 24,176 | 77.0 % | 1,144 (1) | 294 | 133 MB |
  | 3 | 188.7 KB | 138 | 24,066 | 76.1 % | 1,144 (1) | 408 | 81 MB |
  | 4 | 202.5 KB | 139 | 24,200 | 77.2 % | 1,144 (1) | 514 | 136 MB |

  - The save reloaded every year.
  - The per-day cost does not drift.
  - The heap swings with garbage collection but does not climb.
  - Money grows steadily (10.9 M after four years) and population holds at about 24,200. No soft-lock.
  - Save growth comes from capped lists: the journal (600 cards), the records log and the history, plus the
    commerce block (8.6 → 26.1 KB). The commerce block levels off once every shop has changed hands once;
    years 3 to 4 added 0.4 KB.
  - Climate stress sits at 100 % on this gas-powered city. That is phase 4 behaviour and costs only a little
    more weather; the town keeps growing richer.
- **Oldest-save migration (done, final batch; passed without a fix).** `tests/qa/oldest-save.test.ts` makes
  a v1 save (no day counter, no system blocks) from the phase 2 fixture. It loads it, migrates it to v3 and
  plays 30 days: all 1,367 buildings are kept, and neighbourhoods, high streets, commutes and heat all run.
  It then saves, reloads and compares the export text exactly.
- **Performance, all qualities (done, final batch).** `agprof.mjs` after every phase 6 change, headless
  SwiftShader (no fps), default view unless stated. Each cell is draw calls / triangles / render JS a frame.

  | Config | Day | Dusk | Night | End of phase 5 (day) |
  |---|---|---|---|---|
  | Low, demo city | 95 / 646k / 1.75 ms | 100 / 666k / 1.72 ms | 99 / 665k / 1.63 ms | 95 / 646k |
  | Balanced, demo city (measured at AL) | 126 / 842k / 2.2 ms | 131 / 863k / 2.2 ms | 130 / 862k / 2.2 ms | 126 / 842k |
  | High, demo city | 199 / 1,241k / 3.26 ms | 204 / 1,263k / 3.08 ms | 203 / 1,262k / 3.28 ms | 199 / 1,241k |
  | Classic look, Balanced | 88 / 440k / 1.63 ms | 93 / 461k / 1.72 ms | 93 / 461k / 1.68 ms | 88 / 440k |
  | Large map (384), Balanced | 136 / 969k / 2.11 ms | 141 / 993k / 2.14 ms | 140 / 993k / 2.00 ms | 134 / 963k |
  | Large map, far view | 128 / 1,004k / 2.17 ms | 138 / 1,058k / 2.04 ms | 137 / 1,057k / 2.26 ms | — |

  - The demo city is unchanged from phase 5 at every quality.
  - The Large map gained 2 calls and 6k triangles.
  - The Large map's far view at dusk and night is 1.06 M triangles, just over the 1.0 M ordinary-frame
    target (under the 1.3 M shadow-frame limit).
  - High stays over the 160-call target, as in phase 5.
- **Island start (done, final batch; no tuning needed).** I reran the phase 5 scripted players on the
  scenario before tuning anything (`SCENARIO_REPORT=1 SCENARIO_ONLY=islandStart`):

  | Player | Phase 5 (AB) | Now |
  |---|---|---|
  | Zoner | lost, 1,343 of 1,500 residents | lost: 1,652 residents and 57 % happy, but this player never builds a harbour or a sea link |
  | Spender | lost | lost, 881 residents |
  | Helper | lost, 1,370 of 1,500, all else met | **won on day 57 of 180, 3 stars**, score 2,342 |

  The phase 6 economy and neighbourhood changes lifted it over the line. The starting money, goals and
  timeline are unchanged. A person has still not played it.
- **Renovations drawn (done, micro batch).** Finished renovations appear on the roof of your house in both
  looks: a brick chimney (kitchen), a water heater (bath), a skylight (studio), a pale trim block
  (insulation) and a solar panel (solar). They are small tinted boxes from the shared decor layer, 12
  triangles each. New test in `tests/game/lifestyle.test.ts` (4 pieces and 1 panel for five renovations).
- **Screenshot check (last batch): partial.** `docs/phase6/renovations-check.jpg` shows all five pieces
  drawn in both looks, but only the studio skylight and the insulation trim sit on the roof. The kitchen
  chimney, the bath water heater and the solar panel float in the air behind and beside the roof. The
  pieces are placed from the centre of the house's whole plot, and the house model is smaller than the plot
  and sits off-centre in it. One attempt to shift the pieces forward (turned with the house) was not
  clearly better, so I reverted it. *Open*: place the pieces from the house model's own roof outline.
- **Remaining after the final batch**: known issue 1 (hardware testing), 2 (AO not attempted), 5 (the storm
  repair change), 7 (estimates rather than simulations) and the phase 5 carry-overs
  in 9 (Large-map draw calls, the tour edge at 15 of 4,337 frames, no seasons in the classic look, water not
  flowing downhill). Item 7 of the final batch (more small issues) was not reached.

### Surface verification checklist (phases 5 and 6 together)
The profiler at the bottom right shows fps, cpu, draw calls and triangles. Note anything under 50 fps.
1. **fps**:
   - **Balanced** on the demo city (Auto-grow): default view and closer, each at day (14:00), dusk (18:12)
     and night (22:00);
   - the same with **Low**, **High** and the **classic look** ("City look" button);
   - a **Large map** (Settings → City generator → Map: New map from seed, Map size: Large (384 × 384),
     Size: City, Generate) at the three times;
   - phase 6 extras: paint cycle lanes on several streets (Roads → 🚲 Cycle lane) and wait for delivery vans,
     then look at the fps again;
   - if the Large map is slow, type `localStorage.setItem("tiny-city.ground-chunk", "128")` in the browser
     console (F12) and reload; undo it with `localStorage.removeItem("tiny-city.ground-chunk")`.
2. **Dusk shadows at 4×**: Balanced, default view, speed 4×, watch 17:00 → 19:00 twice. Shadows should slide
   and fade, never flicker or jump. Then turn "Day shadows" off and check dusk is unchanged.
3. **Sound**: Sound → on; move each slider; listen to rain, a night, a festival and the sea. Captions on:
   they should name what you hear. Say if anything is too loud, quiet or harsh.
4. **Gamepad and touch**: on the pad, the left stick pans, the right stick turns, triggers zoom, A uses the
   tool, B cancels and Y walks; remap one button. On the touch screen, tap places, one finger pans, pinch
   zooms, twist turns and hold cancels; step through the 🧭 tour by tapping.
5. **Narrator** (Win+Ctrl+Enter): Tab through the panels and the six new phase 6 sheets and check every
   control is named; Shift + arrows over the map should read the tile and district. Try High contrast,
   Reduce motion and 150 % text.
6. **Seasonal photo frames**: Settings → World test controls → date: 2 April (blossom), 20 June with rain,
   12 August at 18:40 (lanterns), 10 November (leaves), 20 January with snow. Shift+P → Frame → "Today's
   season" → Save photo and Postcard. Also open 🏘 Neighbourhoods and jump to a district's festival date to
   see its red and gold lanterns.
7. **Creator tools**: Creator studio → District kits (paint, save, stamp); Buildings → customise a shop sign;
   check `docs/example-pack.json` with the file checker, then break a number in it.
8. **High streets**: let the city run a few in-game months, open 🏪 High streets, read the district grades,
   switch on grants and the loan fund, and revive an empty shop. Then try 🌱 My life, 📜 History, the Transit
   sheet's Getting around section and the Climate sheet's new sections once each.
9. **A pre-phase-6 save**: make a phase 5 save with the commands below, then load it on the phase 6 branch.
   It should keep every building and gain histories, neighbourhoods and the rest on the first morning.

PowerShell 5.1, in the `tiny-city` folder, one line at a time:

```powershell
git fetch origin
```
Downloads the latest commits from GitHub.

```powershell
git checkout 7fe931e
```
Switches to the last phase 5 commit, to make an old save (Git says "detached HEAD"; that is fine).

```powershell
npm install
```
Installs the libraries that version needs.

```powershell
npm run dev
```
Starts the phase 5 game at http://localhost:5173. Build or Auto-grow a city, use "⬇ Export city file", then press Ctrl+C here.

```powershell
git checkout feat/item-1-foundation
```
Switches back to the branch with phases 2–6.

```powershell
git pull
```
Brings the branch up to this commit.

```powershell
npm install
```
Installs or updates the libraries for phase 6.

```powershell
npm run dev
```
Starts the phase 6 game. Use "⬆ Import city file" with the phase 5 file, then do the checks above.

```powershell
npx vitest run
```
Optional: runs the 393 automatic tests (about a minute).


## Checkpoint AI — living history (done)
`src/game/history.ts` and the **📜 History** sheet (`src/ui/history-sheet.ts`).
- **Decades-long timeline**: at the end of every in-game year, the year closes into one row:
  - population (end and peak), growth, average happiness, money, buildings, visitors and biodiversity;
  - the era, the mayoral result and up to three events;
  - counts of storms and floods, festivals and earthquakes.

  Rows are kept for **300 years** (about 150 bytes each in the save), long after the daily history (10 years)
  and the journal (600 cards) have moved on. A city saved before phase 6 writes the years it has already
  lived on its first update, from whatever its daily history and journal still remember.
- **Eras**: each year is classified from its numbers and the year before:
  - founding (peak under 300), boom (+40 %), decline (−10 %), recovery (growth after a decline);
  - golden age (70 % happy and 5,000 people), green era (60 % biodiversity), village (under 1,500), growth
    (+10 %), steady.

  Runs of the same era form chapters ("The boom years · years 2–3"). A new chapter is news and a journal card.
  The timeline shows the eras newest first, a population chart with era bands for any number of years, and
  every year's row.
- **Mayoral terms and elections**: once a year you stand against a rival from the town. The rival's name comes
  from the seed and the year (invented names). The issue is the thing the year left most undone: jobs, homes,
  taxes, clean air, parks, transport, services, or "more of the same". Your share is the average of the
  year's council elections (phase 3), or today's standing if there were none.
  - **Losing changes nothing in the game.** The rival is mayor in the history, and you keep running the town.
  - The Mayors tab lists the terms. Results are news and journal cards.
  - Years written after the fact (old cities) go to you.
- **Historical events from the city's own data**: each year's row gets up to three, the most remarkable first:
  - population milestones (1,000 to 100,000), a boom, a year of growth, people moving away;
  - the first station, museum, airport, stadium, university and other landmarks opening;
  - the happiest year yet, record visitors, nature coming back, money running out;
  - a year of families (weddings and babies);
  - storms, festivals and earthquakes. These come every year, so they count only beyond the town's own record
    (a first year needs 20 storms or 22 festivals); the first earthquake is always an event.
  - a quiet year, or the founding.
- **Museum exhibits from journal entries**: with a museum in town, each year's two best moments go on show
  (milestones first, then firsts, sport, civic moments, stories). The Museum tab shows them as journal cards
  and lets you put up to 24 recent cards on show yourself, or take any down. Up to 60 exhibits: the museum's
  own picks make room first, yours stay. Exhibits are copies, so they last when the journal moves on.
  *Exhibits have no effect on tourism or culture* (not attempted, to keep the balance).
- **"On this day" memories**: every morning, if the journal has a card from the same date in an earlier year,
  the message bar says so ("On this day, a year ago: Shrine festival…"). The On this day tab shows the cards.
- **Three languages**: 9 eras, 8 issues, 16 kinds of event, the news lines and the sheet, all in English,
  繁體中文 and 日本語.
- **Cost**: one row closes once a year; "on this day" scans the journal (at most 600 cards) once a day. Two
  played years of a 400-building town took 32 s in the browser at the fastest speed with nothing drawn. No
  render cost.
- **Tests**: `tests/game/history.test.ts` (9 tests):
  - eras from nine scripted years, with era and mayor news;
  - elections on the council votes, a lost year, terms, the issue;
  - events from data (a crossing, a boom, an opening, hard times, the happiest year);
  - the record-only rule for storms, festivals and earthquakes;
  - museum picks, your picks, the 60-exhibit cap;
  - on this day;
  - a played game year through a save, and an old save without a history block;
  - 40 years making a handful of eras in under 10 KB;
  - every era, issue and event in three languages.

  Unit tests: 350 pass, 3 skipped.
- **Browser check** (`aishot.mjs`, 9 PASS):
  - two played years with a museum;
  - the timeline (eras, years, events, chart), mayors, adding an exhibit;
  - the on-this-day message and tab;
  - Japanese and Chinese;
  - no page errors.

  QA sweep: 11 PASS, now with the History sheet in its three-language pass (473 named controls).
- **Screenshot**: `docs/phase6/ai-history.jpg`.
- **Not done in AI**: no historical photos (the photo album is not linked to years); rivals have no platform
  beyond the issue; exhibits are not drawn inside the 3D museum.

## Checkpoint AJ — neighbourhood identity (done)
`src/game/neighbourhoods.ts` and the **🏘 Neighbourhoods** sheet (`src/ui/hood-sheet.ts`).
- **Character from buildings and residents**: every morning each of the nine districts is counted (houses and
  how many are old, flats, shops, offices, parks, culture, schools and a university, harbours and piers,
  shrines). The counts point to one character:
  - shopping street, student quarter, old town, harbour side, garden suburb, business district;
  - "a bit of everything" when nothing stands out, "still to be built" under 8 buildings.

  A new character settles after **7 days** (a district does not flip back and forth), and the change is news
  and a journal card. On the demo city: Downtown is a student quarter, Old Town, Harbour and Market Quarter are
  shopping streets, Riverside is a garden suburb, Greenhill is mixed, three districts are still empty.
- **Nicknames**: three per character in each language ("Campus Corner", "Hydrangea Hill", 「キャンパス角」,
  「校園角」), fixed for the map. Two districts of the same character never share one.
- **Local festivals**: each district has its own festival day, fixed for the map, named after its character
  (the late-night sale, the lantern walk, the fish market feast, the open-garden day, and so on). On the day:
  - red and gold lantern strings hang over that district's shop fronts, in the anime and the classic look
    (`DecorSeason.hoodFestivals` in the decor layer);
  - the district's happiness is +6 points;
  - the town takes 40 + 0.15 per resident in trade, at most 1,540 (534 for Downtown's 3,296 people);
  - news line and journal card.
- **Report card**: seven grades A–E (happiness, land value, green space, transport, clinics/schools/police,
  shops per resident, quiet and clean air), averaged into one overall grade. The sheet lists districts best
  first.
- **Rivalries**: every 28 days the best district with at least 100 people is **best neighbourhood**: +2
  happiness for a week, a news line naming the runner-up, and the two become each other's rival on the sheet.
  *A rival is a label and a news line only; there is no rivalry contest beyond the award.*
- **Plans with visible trade-offs** (a select per district; the sheet spells out each trade-off and the daily
  cost):

  | Plan | Daily cost | Land value | Happiness | Rule |
  |---|---|---|---|---|
  | Let it change | 0 | — | — | as before |
  | Preserve | 0 | −3 points | +1 | no flats grow; same as heritage in the Region sheet (kept in step both ways), so heritage visitors come |
  | Regenerate | 150 | +6 points | −1.5 | gentrification is flagged at a 1.5-point weekly rise instead of 4 |
  | Affordable homes | 80 | −3 points | +2 | no gentrification (rent controls) |

  Shifts apply to the plan's district only and are undone by changing back (tested to 6 decimals).
- **Balance, headless** (normal difficulty, 900-building demo city, Downtown's plan set on day 0, 120 days
  played at the fastest speed):

  | Plan | Downtown land value | Downtown happiness | City money gained |
  |---|---|---|---|
  | Let it change | 0.451 | 58.5 % | +241,321 |
  | Preserve | 0.421 | 59.2 % | +244,295 |
  | Regenerate | 0.511 | 57.6 % | +228,686 |
  | Affordable homes | 0.421 | 60.2 % | +230,074 |

  At first regeneration cost 300 a day and rent controls 150, which came to −30,600 and −19,600 over the 120
  days. That was too steep for "small and reversible", so I halved both. In a built-out city, regeneration
  costs about 105 a day net (150 minus about 45 in extra tax). It pays off when land value above 0.42 lets
  flats grow. Preserve earned 3,000 more than no plan over the 120 days: heritage visitors and slightly
  happier residents outweighed the lower land value. Its cost is that no flats grow, which a finished city
  does not feel.
- **Save**: `ext.hoods` is about 150 bytes (character, leaning, since, plan, rival per district; the award). The
  simulation's carry gains the per-district shifts and two numbers. A phase 5 save (no hoods block, no new carry
  fields) loads and gets characters on the first morning. A 3-year mature save is 160.4 KB (154 KB at the end
  of phase 5, before AI's history).
- **Cost**: 0.56 ms per in-game morning on a 4,200-building city (the 3-year run takes about 120 ms per day
  overall). The lantern change only adds the festival districts to the decor layer's rebuild key. No draw
  calls are added outside festival days.
- **Fix found on the way**: the 800-round fuzz run hung on a mutated save whose day was 2⁵³ (every daily
  system replays each missing morning). The bug predates AJ: the new `ext.hoods` key changed the fuzzer's
  random path onto that mutation. Saves with a day beyond 1,000,000 (about 2,700 years) are now refused as
  damaged. The neighbourhoods also replay at most 28 mornings after any clock jump. Fuzz at 800 rounds:
  9 pass in 40 s.
- **Tests**: `tests/game/neighbourhoods.test.ts` (8 tests):
  - the character from counts (all seven kinds and the empty case) and the letter grades;
  - characters, nicknames (no repeats), grades and festival days in a game, and the 7-day settling;
  - each plan's land value, happiness, cost and upkeep, reversal, and no effect on neighbours;
  - preserve grows no flats; gentrification judged on a 3-point and a 6-point week under each plan;
  - festival happiness, trade and news, and the lanterns coming down the next day;
  - the award, the week of pride and the rival pair;
  - heritage and preserve kept in step;
  - save and load, a phase 5 save, damaged blocks, the absurd-day refusal and the 28-morning cap;
  - every string in three languages.

  Unit tests: 358 pass, 3 skipped. Fuzz (800 rounds) and recovery drills pass.
- **Browser check** (`ajshot.mjs`, 9 PASS in the anime and 9 PASS in the classic look):
  - six characters on the demo city;
  - the sheet with 9 districts, 6 report cards and distinct nicknames;
  - regenerate through the select: Downtown land value 0.394 → 0.454, "150 a day" shown;
  - preserve sets heritage;
  - a festival day in Market Quarter: 162 lanterns over 120 shops;
  - Japanese and Chinese with no raw keys;
  - no page errors.

  QA sweep: 11 PASS with the Neighbourhoods sheet added (484 named controls).
- **Screenshot**: `docs/phase6/aj-neighbourhoods.jpg` (sheet, festival in both looks, Japanese).
- **Not done in AJ**:
  - residents are not moved out one by one when rents rise (gentrification stays the region's flag plus the
    happiness shift);
  - festivals have lanterns but no stalls or crowds of their own;
  - nicknames come from a fixed list, not from the district's own data;
  - the report card has no trend over time;
  - a district's festival day does not move if it clashes with a town-wide festival.

## Checkpoint AK — player life 2 (done, with the limits listed)
`src/game/lifestyle.ts` and the **🌱 My life** sheet (`src/ui/lifestyle-sheet.ts`, six tabs). Everything is
optional and builds on what the player already does on foot. Each morning the system reads the counters of
the activities, the life wallet and the folk events, and pays or levels from what changed. Nothing here
takes money or bond away for doing nothing, except the pet's bond, which slips gently (below).
- **Careers with promotions and side jobs**:
  - The five career levels from phase 4 now have titles: Trainee, Junior, Senior, Lead, Head (for example
    "Junior Chef"), and the sheet shows the shifts left to the next level.
  - **One side job** pays for things you already do: courier (each delivery +60), photographer (each new
    photo 40), stall keeper (each festival stall 70), dog walker (each walk with your own dog 50).
  - Side jobs have four levels at 5, 15 and 30 tasks, +20 % pay a level. A promotion is news.
- **Buying and renovating a bigger home**:
  - **Buy a bigger home** from your own wallet: 12,000 for the family home, 30,000 for the villa, 60,000
    for the manor. The house grows on the map as with the builder's Expand, and undo cannot shrink a
    house you paid for. *The builder's free Expand from phase 1 is still there.*
  - **Renovations** take 2–5 days of building work, one at a time: kitchen 4,000 (comfort +2, cooking skill
    ×1.5), deep bath 3,000 (comfort +2), insulation 5,000 (+1), solar panels 8,000 (+1 and 30 a day), hobby
    studio 6,000 (+1, crafting and photography ×1.5).
  - Comfort adds **2 % a point to every shift's pay**, up to 14 % with all five renovations.
  - **Home value** comes from the house level, floors, renovations and garden beds.
- **Garden and pet depth**:
  - **Seeds**: six crops with seasons and prices (strawberries 90 a bed in spring, sweet potatoes 80 in
    autumn…). Each harvest pays the crop's price per garden bed, half out of season. The sheet names what
    is in season today.
  - **Pet** (the cat or dog adopted in phase 3): one of six names, a bond out of 100, and three daily care
    actions (feed +5, walk +8 for dogs only, play +5), once each a day.
  - Tricks come at bond 30, 60 and 90 (sit, paw, spin), as news and journal cards.
  - Each day without care costs 3 bond, felt the next morning, and the bond never drops below 10. Tricks
    once learnt stay.
  - *The pet is not drawn following you* (not attempted).
- **Friendships and family events**:
  - Friend tiers (people you know, friends 20+, close friends 50+, best friends 80+) with names.
  - **Invitations from the town's own events**: when a close friend (50+) marries or has a baby (folk
    events from phase 4), you are invited. Going costs a gift (500 for a wedding, 300 for a baby), adds +10
    friendship and makes a journal card.
  - **Your own family**: Mum and Dad visit at New Year and Obon (free, and they leave 300). Your sister's
    wedding in year 2, her baby girl in year 3 and grandma's 88th birthday (beiju) in year 4 each come once,
    on a day fixed for the map. The sister and niece have names in each language.
  - Declining costs nothing. Invitations lapse after 3–7 days.
- **Hobbies with skill levels**: seven skills (fishing and bug catching, photography, gardening, cooking,
  crafting, walking and running, stargazing), levelled from what you already do. There are six levels,
  Beginner to Legend, at 5, 15, 35, 70 and 120 XP. A new level is news and a journal card. *Skills have no
  gameplay perk beyond the renovation speed-ups* (kept simple on purpose).
- **Retirement ending summary**: retire whenever you like. You get a pension of 150 a day, plus 30 for each
  career level above the first. The sheet shows a **summary of your life in town** in 11 lines: time in town,
  career title and shifts, side jobs, home and its value, garden, pet, friends by tier, events attended, best
  hobby, wallet, and the town (people, eras, years as mayor). The summary is saved, and you can go back to
  work at any time. *Retirement does not end or freeze the game*: the city carries on, as the brief asked
  for the city to stay the core.
- **Save**: `ext.lifestyle` is about 320 bytes. A phase 5 save (no block) loads with nothing set, and its
  first morning only notes the counters, so nothing done before is paid twice. Damaged blocks fall back
  field by field.
- **Cost**: 0.006 ms per in-game morning (60 residents, 4,200-building city). No render cost.
- **Tests**: `tests/game/lifestyle.test.ts` (8 tests):
  - skill, side-job and pension levels;
  - XP, side-job pay with levels, and in-season garden pay from activity counters;
  - renovations over days, comfort in shift pay, solar income, buying a bigger home (no house, no money,
    then bought and not undoable);
  - pet care, tricks, the gentle bond decay;
  - New Year visit, the sister's wedding, a close friend's wedding from a folk event (gift, friendship, no
    double invitation, lapsing);
  - retirement, pension and back to work;
  - save, a phase 5 save, a damaged block;
  - every string in three languages.

  Unit tests: 366 pass, 3 skipped. Fuzz (800 rounds) and recovery drills: 39 pass.
- **Browser check** (`akshot.mjs`, 10 PASS):
  - "Junior Chef" and the next promotion;
  - choosing a side job through the select;
  - starting a renovation (the others wait);
  - feeding and walking the dog (bond 13);
  - a friend's wedding invitation accepted (friendship 60 → 70);
  - seven hobbies listed;
  - retiring and the 11-line summary;
  - Japanese and Chinese;
  - no page errors.

  The check found a duplicate element id (the Retirement tab's section and its button), now fixed. QA sweep:
  11 PASS with the My life sheet (493 named controls).
- **Screenshot**: `docs/phase6/ak-my-life.jpg`.
- **Not done in AK**: no moving to a different house elsewhere in town (the bigger home grows in place); no
  partner or children for the player; the pet is not drawn following you; hobby skills give no perk of their
  own; renovations are not drawn on the house.

## Checkpoint AL — transport 2 (done, with the limits listed)
`src/game/mobility.ts` ties the phase 3–4 transport systems together each morning. Changes elsewhere:
- `streets.ts`: cycle lanes, plus incident and maintenance tiles;
- `traffic.ts`: delivery vans and a variable cycling share;
- `ferries.ts`: timetables;
- `lines.ts`: bus priority per line.

The Transit sheet has a new **Getting around** section, and there is a **🚲 Cycle lane** tool and a
**Commute times** map overlay.
- **Bicycles and cycling lanes**: one click paints a green lane along both kerbs of the whole straight street,
  up to its junctions. It costs 40 a tile, plus 0.05 a tile a day in upkeep.
  - The share of short trips by bike rises from 10 % to as much as 35 % at 25 % lane cover.
  - More cyclists are drawn, and the car share falls by 0.6 × the extra cycling share.
  - Happiness rises by up to 2 points.
  - The lane layer is saved; older saves have none.
- **Bus priority**: a per-line option for bus and tram lines (20 a day). Its own lane and green waves take
  away the line's traffic delays, as the city-wide bus-lane policy from phase 4 does for every line.
- **Park-and-ride**: the lines already counted riders from a car park beside a rail stop. Now such car parks
  (within 3 tiles of a train, subway or monorail stop on a line) are listed as sites. Each has up to 150 users
  a day (0.4 % of the population), who pay a 2 fee and take cars off the road.
- **Harbour ferries with timetables**: departures every 20, 30 or 60 minutes from 06:00 to 22:00, or
  shuttling as before.
  - A boat waits at its pier for the next departure. The sheet lists each route, pier to pier, with its
    length and next departure time.
  - Each route carries 120–300 riders a day at full demand (more with frequent sailings), at a fare of 3, and
    costs 45–120 a day to run.
  - Ferries are still not saved (they restart from their piers); the timetable is.
- **Delivery and logistics vans**: a new traffic kind. Vans drive from a harbour, port or recycling depot to
  a shop, unload for 3 s and drive back.
  - Without a depot, goods come by road from shop to shop.
  - There is one van per 10 shops, at most 24, and never more than a sixth of the car cap or a tenth of the
    road tiles.
  - Vans count in congestion like cars. They are drawn as small vans in four liveries, in both looks.
- **Traffic incidents and roadworks**:
  - Each morning a minor bump or a breakdown may happen on a busy road. The chance is 8 % plus up to 60 % with
    the cars-to-roads load. It lasts 4 hours, or 2 with the emergency-priority policy.
  - Its tile counts 3× in congestion, it is drawn as a broken-down car with a warning sign and cones, and it
    is news.
  - Every week the two busiest road tiles get two days of maintenance (cones; 1.5× congestion). With **night
    roadworks** (150 a day while works are on) there is no daytime congestion.
  - "Busy" is read from the city (buildings fronting the tile, junctions double), not from the live traffic.
    The replay test found that the live-traffic version broke save-and-load determinism, so it was replaced.
- **Commute visualiser**: an estimate for every home cell of the door-to-door time to the town's centre of
  jobs.
  - The choices are car (slowed by congestion), bus or tram (if a stop on a line is within 8 tiles; slowed
    unless it has priority or bus lanes), rail, bike (faster and more attractive with lanes), walking (under
    24 tiles) and ferry. A logit on time shares people between them.
  - The sheet shows the average minutes, a mode-split bar and minutes by district. **Commute times** on the
    map overlay shows the cells, full colour at 30 minutes.
  - On the 1,200-building test city: 12 minutes on average, 68 % car, 30 % bike with lanes painted. *This is
    an estimate for the visualiser; it does not drive the traffic model*.
- **Cost, profiled** (headless Chromium, SwiftShader, demo city of 4,201 buildings unless stated):
  - **Draw calls and triangles** (`agprof.mjs`, nine views): identical before (AK, 1192600) and after:
    126 calls and 842k triangles in the default day view. On a fixed view with cycle lanes painted on 1,783
    road tiles: +2 draw calls (the street-marks mesh is not drawn while a city has no marks), +6.2k triangles. 24
    delivery vans add +1 draw call and +1.3k triangles (`alprof.mjs`).
  - **Render JS** (`agprof.mjs`): 2.2 ms both before and after (within noise).
  - **Traffic CPU**: 0.32 ms a frame with or without 24 vans (1,840 agents).
  - **Mobility**: 1.2 ms per daily recount, 3.7 ms on a morning with a maintenance or incident pick.
  - **Save**: `ext.mobility` is under 200 bytes; the cycle layer is run-length packed.
- **Tests**: `tests/game/mobility.test.ts` (9 tests):
  - cycle lanes (paint cost, share, cars, happiness, upkeep, recounting does not cut cars twice, the bike
    share in the commute estimate, removal);
  - bus priority (delay 0, cost, road lines only, saved);
  - park-and-ride sites, users and fees;
  - ferry departure times and boats waiting for them, riders and costs;
  - vans on the road with goals;
  - incidents (weight, expiry, 2 hours with emergency priority) and weekly maintenance by day or at night;
  - the commute estimate;
  - save, older saves without lanes or the block, damaged blocks;
  - strings in three languages.

  Unit tests: 375 pass, 3 skipped. Replay (60 days, save and load mid-way and at 13:00) passes. Fuzz (800
  rounds) and recovery drills: 39 pass.
- **Browser check** (`alshot.mjs`, 10 PASS; QA sweep 11 PASS, 497 named controls):
  - lanes painted on 196 tiles (18 % ride);
  - 24 vans on the road;
  - an incident and two maintenance tiles drawn;
  - the Getting around section;
  - ferry timetable and night works through the controls;
  - the commute map opened from the sheet;
  - Japanese and Chinese;
  - no page errors.
- **Screenshot**: `docs/phase6/al-transport.jpg`.
- **Not done in AL**: cyclists do not choose cycle-lane streets (they wander as before, only more of them);
  vans do not deliver to specific shop stock; ferries have no on-screen departure board at the pier; the
  commute estimate is not an origin–destination model, and no commute flow lines are drawn on the map.

## Checkpoint AM — nature and climate 2 (done, with the limits listed)
`src/game/ecology.ts` hooks into the phase 4 climate model through seven small callbacks: dry buildings,
extra clean power, a battery boost, an emissions change, the heating factor, extra cooling and a nature
bonus. The Climate sheet has seven new sections, and there is a **Heat** map overlay.
- **No punishment spiral; recovery is always possible** (`repairBill` in climate.ts):
  - Storm and river-flood repairs are capped at a quarter of a day's income (at least 300).
  - A town already in debt pays nothing for weather damage: regional aid pays, and that is news.
  - Floods dry out the next day, happiness effects last one day, and climate stress always falls once
    emissions drop below 4 a day.
  - The test runs 40 days of storms and rain on a town held at −5,000: weather costs 0, and aid news is
    posted.
  - *This changes phase 4 behaviour*: an uncapped storm bill of 2,280 on the test town is now 715. The
    phase 4 test now asserts the capped bill.
- **River flooding and drainage**:
  - The river level is the share of rainy days in the last ten, with storms counting double. At 60 % or more
    the river floods low buildings within 2 tiles of river water, at most once every 30 days. Repairs are 120
    a building (capped as above), with −1 happiness for the day. The water is drawn.
  - **Sustainable drainage** (rain gardens and permeable paving, 3,000 a district) keeps the whole district
    dry in river floods and storms. A **nature reserve** within about 8 tiles works as a wetland. Flood
    walls still work.
  - The sheet lists the flood-prone districts with a button for each.
- **Heat islands and tree planting**:
  - A heat value per simulation cell from buildings, roads, trees, parks and water, averaged where people
    live. The hottest district is named.
  - Less heat adds up to 20 % cooling in heatwaves.
  - **Plant 20 street trees** (30 each) on free grass in the hottest cells, or a **tree programme** of 5 a
    week.
  - On the 1,200-building test city, 20 trees moved the heat from 0.499 to 0.495. That is a small number,
    because heat is averaged over every home.
- **Wildlife corridors**:
  - Green tiles (trees, parks, reserves, plazas) are joined into networks (4-neighbour). The share of green
    that is one network adds up to 8 points of biodiversity; gardens add a little more (at most 10 together).
  - **Plant a corridor** plants up to 40 trees on the straight line between the two largest patches,
    skipping roads and buildings.
  - The demo city's green is scattered: 707 patches, and the largest network holds 1 % of the green tiles.
    *Corridors are scored, not walked*: no animals move along them.
- **Community gardens**: one per district that has a park, at 2,000 plus 10 a day. Each adds +0.3 points of
  happiness (at most 1.5) and a little nature, and has a harvest-day news item each autumn.
- **Recycling and waste sorting**:
  - 1.2 kg of waste a resident a day. Sorting is none, two bins or five bins, which sorts 15 %, 40 % or 65 %
    for recycling. Two bins cost 40 + 5 per 1,000 residents a day; five bins cost 120 + 15.
  - Each recycling centre takes 4,000 kg a day. Recycled material sells at 0.02 a kg.
  - Landfill adds 0.15 emissions per tonne. Two bins also add +0.2 happiness (tidier streets).
- **Renewable energy choices**:
  - **Rooftop solar** on houses: 100 a day, 1.5 capacity a house.
  - **Community batteries**: 8,000 once, built clean power goes 20 % further.
  - **Heat pumps**: 60 a day, −0.1 emissions per 1,000 residents, and cold snaps cost 60 % less.
- **A gentle climate report**: the sheet lists what is going well (clean power, thriving nature, connected
  green, recycling, cool streets, gardens, a calm climate) and **one thing to try**. Every 365 days it is a
  news item and a journal card. It never scolds.
- **Lists in Chinese and Japanese** now join with 「、」 (a new `joinList` helper, also used in the My life
  sheet).
- **Cost**:
  - 2.4 ms per in-game morning on the 4,200-building city (heat map, networks, waste), 8 ms on a river-flood
    morning.
  - Planting a corridor takes 18 ms per click.
  - `ext.ecology` is about 110 bytes. No new draw calls: flood water uses the phase 4 flood layer.
- **Tests**: `tests/game/ecology.test.ts` (11 tests):
  - green networks and the repair cap;
  - heat and trees (cost, cooler, the weekly programme);
  - river floods (rain, the 30-day gap, drainage, storms kept dry);
  - **no punishment spiral** (40 days of weather in debt cost nothing; capped bills; stress falls);
  - a corridor;
  - gardens (needs a park, cost, happiness, harvest);
  - sorting (recycling share, landfill emissions, income);
  - energy choices (rooftop, batteries, heat pumps against a cold snap);
  - the report;
  - save, an older save, damaged blocks;
  - strings.

  Unit tests: 386 pass, 3 skipped. Replay, fuzz (800 rounds) and recovery drills pass.
- **Browser check** (`amshot.mjs`, 11 PASS):
  - a river flood drawn after rain (121 buildings, 400 water tiles);
  - all seven sections;
  - drainage, 20 trees (heat down), a corridor (40 trees) and a garden through the buttons;
  - two-bin sorting and rooftop solar through the controls;
  - the heat map from the sheet;
  - Japanese and Chinese with 「、」;
  - no page errors.

  QA sweep: 11 PASS, 509 named controls.
- **Screenshot**: `docs/phase6/am-climate.jpg`.
- **Not done in AM**:
  - no animals walk the corridors;
  - community gardens are not drawn as beds in the parks;
  - waste is not collected by trucks;
  - rooftop panels are not drawn on houses;
  - the heat map is a building-density model, not a temperature simulation;
  - a river flood can wet many buildings at once (121 of 1,200 on the test map). It is gentle in cost and
    lasts a day, but Cedric should judge whether it feels too big.

## Checkpoint AN — economy 2 (done, with the limits listed)
`src/game/commerce.ts` and the **🏪 High streets** sheet (`src/ui/commerce-sheet.ts`), built on the phase 4
economy (its brands, the "shop local" policy, tourists).
- **Trade per shop**: each morning every shop gets a health from 0 to 1. It comes from the residents within
  10 tiles, land value, tourists in season and the shops of the same kind nearby.
  - A shop below 0.28 for 30 days **closes and stands empty**, at most one a fortnight, so a bad patch never
    empties a street.
  - Empty units cost a little business tax and a little happiness (at most −2 points).
  - An empty unit in a good spot re-lets by itself now and then after 28 days.
- **Small-business loans and grants** (optional schemes):
  - The loan fund lends 5,000 to struggling shops, repaid over 100 days at 3 %. A loan gives +0.1 health
    while it is out. Up to 2 new loans a day and 20 at once. A loan on a shop that closes is written off.
  - Start-up grants give struggling shops +0.15 health for 30 a shop a day, at most 600 a day.
- **Shop succession**: every shop has an owner (a first name and an age, seeded) who retires at 68, with
  ages counted in life years of 28 days as for the residents. The shop then passes:
  - to the family (45 %);
  - to the staff (more likely the better the trade);
  - to a growing chain (not with "shop local");
  - or it closes (only weak shops).
- **Local brands into chains**: a brand with 5 shops of its kind is a chain. That is news and a journal card.
  Chain shops trade slightly better (+0.05), and chains buy shops at succession unless "shop local" is on.
- **Tourism seasons**: cherry blossom (×1.4), summer festivals (×1.3), autumn leaves (×1.2) and a quiet
  winter (×0.7) scale tourist spending in the shops.
- **Vacant-shop revival**: pop-up shops in empty units (15 a unit a day) halve the lost tax and cheer the
  street a little. A **revival grant** (1,500) reopens a unit with a new local owner.
- **Business district health report**: shops, empty units, trade health, chain shops, loans and a grade (A–E)
  per district, the season and tourist spending, chains by brand, and what happened when owners retired.
- **Balance, simulated headlessly** (normal difficulty, the 1,500-building demo city with 525 shops, one
  game year at the fastest speed, about 38 s each):

  | Setting | Empty after a year | Closures | Re-let | Retired: family / staff / chain / closed | Chains | Commerce net a day | City money gained |
  |---|---|---|---|---|---|---|---|
  | No schemes | 16 (3 %) | 17 | 1 | 63 / 53 / 26 / 3 | 21 | −57 | +1,072,138 |
  | Grants and loans | 2 | 7 | 5 | 65 / 49 / 28 / 7 | 21 | +676 (income 1,056 incl. repayments, cost 380) | +935,595 |

  The first version closed far more: 49 empty after a year (9 %), and 262 loans that pushed the city to
  −12,466. I tuned it before committing: a gentler rivalry penalty (capped at −0.25), a lower struggle line
  (0.28), one closure a fortnight, a loan cap and re-letting. Grants and loans cost about 137,000 a year on
  this city for 14 fewer empty shops. That is a real choice, and the numbers are for Cedric to judge.
- **Fix found on the way**: the replay test caught that the shop records were saved in the order they were
  first met. They are now sorted by building id, so a loaded city saves the same text.
- **Save**: `ext.commerce` stores only shops whose state is not the default. Older saves have no block and
  load with all shops open and the first owners.
- **Tests**: `tests/game/commerce.test.ts` (7 tests):
  - seasons;
  - health and district grades, with season spending;
  - closure after a month (one at a time), the empty-unit mood and a revival grant;
  - the loan cap, repayments and the grant cap;
  - succession after 40 life years (family, staff, no chains with "shop local");
  - save, an older save, damaged blocks;
  - strings.

  Unit tests: 393 pass, 3 skipped. Replay passes. Fuzz (800 rounds) and recovery drills: 27 pass. The
  creator drill was not rerun at AN.
- **Browser check** (`anshot.mjs`, 7 PASS):
  - 337 shops with successions after 40 life years;
  - the report;
  - grants and the loan fund through the checkboxes;
  - an empty shop revived;
  - Japanese and Chinese with no raw keys;
  - no page errors.

  The check caught a missing number in the Japanese and Chinese succession line, now fixed. QA sweep with
  the High streets sheet: no failures, 514 named controls.
- **Cost**: not measured on its own. A full game year of the 1,500-building city with it on took 36–39 s
  headless.
- **Screenshot**: `docs/phase6/an-high-streets.jpg`.
- **Not done in AN**:
  - empty shops are not drawn shuttered;
  - a closure does not remove the shop's jobs from the simulation (it only affects commerce income and
    happiness);
  - chain shops do not change their look;
  - shop owners are not residents in the folk;
  - only one succession story a week is news (the report counts all).
