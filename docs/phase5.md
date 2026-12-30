# Phase 5: status, measurements and blockers

Brief of phase 5 (checkpoints AA–AH): make the finished city feel alive, personal and replayable, and harden it
for real play on a Surface Laptop-class machine. Every item is labelled **done** (built, wired in and tested),
**partial** (what exists is listed), **not attempted**, or **untested on hardware** where it needs a real
device. Headless numbers come from Chromium with SwiftShader (no GPU) and are claims to check on the Surface.

## Final report (checkpoint AH, after AA–AG)

All eight checkpoints are in, pushed and playable on `feat/item-1-foundation` (PR #1, not merged, nothing
published). The checks that held throughout:
- saves from phases 2–4 still load, and the new fields are optional;
- every new string is in English, 繁體中文 and 日本語;
- the anime look and the classic fallback both run;
- the dusk shadows behave as in phase 4 (measured below).

**Hardware is still the gap.** Frame rate, sound, a real gamepad, the Surface touch screen and a real screen
reader have not been tried. Every number here is headless.

### Status
| Checkpoint | Status | Commit |
|---|---|---|
| AA City journal, cards, year in review, printable page | done | 9f40396 |
| AB Scenario format 2, pack 2 (8 scenarios), Journeys campaign, balance runs | done; Island start never won by a scripted player | 71ac96a |
| AC Hobbies, friendships, part-time jobs, retirement, family trees, diaries, follow camera | done | 583b13e |
| AD Seasonal art and atmosphere 2, seasonal shop fronts, lanterns, photo frames | done; seasons and weather in the anime look only | 9580352 |
| AE District-kit editor, building customiser, scenario editor format 2, file checker | done; customs show in the anime look only | 978825d |
| AF Keys, colour-safe overlays, high contrast, reduced motion, screen-reader labels, guided tour | done; **untested with a real screen reader** | ee3b84b |
| AG Large map under budget, exact save/load replay (six bugs fixed), recovery drills, soak, mature city | done; **fps untested on hardware** | ab47b7e |
| AH Known issues, this report, guides, Surface checklist | done; the tour edge case is still open | this commit |

### Numbers (headless; details in each checkpoint below)
- **Render, Balanced, default view, 14:00** (draw calls / triangles):

| | phase 4 Z | phase 5 AG |
|---|---|---|
| Demo city (256) | 112 / 880k | 126 / 842k |
| Large map (384) | 114 / 1,106k (over budget) | 134 / 963k |
| Low, demo city | 81 / 684k | 95 / 646k |
| High, demo city | 185 / 1,275k | 199 / 1,241k |
| Classic look, demo city | 75 / 478k | 88 / 440k |

  Phase 5 first added 2–5 calls and up to 24k triangles for the seasonal decorations (AD). AG then took
  60k–205k triangles off for 10–17 more calls. Render JS is 1.6–2.4 ms a frame (3.2–3.7 ms at High).
- **Dusk shadows** (`cone.sh`, default view, after AG):
  - 1×: 0 ticks in 120 frames at 17:30 and 18:12;
  - 4×: 68 ticks at 17:30 (worst 120 ppm) and 1 at 18:12.

  Phase 4 Z measured 64 ticks (worst 122 ppm) and 1, so this is the same behaviour.
- **Saves**: a 4,201-building city saves at 98 KB, and 154 KB after three in-game years (the history is now
  packed). A day of the whole game costs 111–117 ms in Node at 20×.
- **Memory**: 9 soak cycles (new towns, every sheet, both looks, all qualities, three languages, editors). The
  heap stays at 105–165 MB, following town size with no upward trend. Listeners stay at 30 and there were no
  page errors.
- **Tests**:
  - **341 unit tests pass**, 3 skipped (the long report runs). Phase 4 ended at 281;
  - fuzz at 800 rounds: 13 pass. Recovery drills: 800 damaged saves, none crashed, 678 recovered;
  - browser checks: AA 9, AB 9, AC 9, AD 20, AE 20, AF 20 and AH 2 PASS; QA sweep 11 PASS (467 named
    controls); input 10 PASS; gamepad and touch (simulated) 14 PASS;
  - CI green on every pushed commit; the Pages workflow runs only by hand and was not run.

### Surface verification checklist (what Cedric must test)
1. **fps** (the profiler at the bottom right shows fps, cpu, draw calls and triangles):
   - Balanced on the demo city (Auto-grow): default view and closer, each at **day (14:00), dusk (18:12) and
     night (22:00)**;
   - then Low and High; then the classic look ("City look" button);
   - then a **Large map** (Settings → City generator → Map: New map from seed, Map size: Large (384 × 384), Size: City, Generate) at the same three
     times;
   - note any view under 50 fps. If the large map is slow, try `localStorage.setItem("tiny-city.ground-chunk",
     "128")` in the browser console and reload: fewer, bigger ground chunks (fewer draw calls, more
     triangles). Remove it with `localStorage.removeItem("tiny-city.ground-chunk")`.
2. **Shadow flicker**: Balanced, default view, 4×, watch **17:00 → 19:00** twice. Shadows should slide and fade,
   never flicker or jump. Then press "Day shadows: on" to turn day shadows off and check dusk is unchanged.
3. **Sound**: Sound → on. Raise and lower each slider. Listen to rain (Settings → World test controls → weather: rain), a
   night, a festival (the event menu there) and the town by the sea. Say if anything is too quiet, too loud or harsh.
   Captions on: they should name what you hear.
4. **Gamepad and touch**:
   - pad: left stick pans, right stick turns, triggers zoom, A uses the tool, B cancels, Y walks; remap a button
     in Settings → Controller;
   - touch screen: tap to place, one-finger drag pans, pinch zooms, twist turns, hold to cancel; open the tour
     (🧭) and step through it by tapping.
5. **Seasons and photos**: Settings → World test controls → date. Try **2 April** (cherry blossom, pink haze, petals),
   **20 June** with rain (wet streets, hydrangeas, indigo curtains), **12 August** at 18:40 (lanterns),
   **10 November** (leaf piles, falling leaves) and **20 January** with snow (slushy streets). Shift+P → Frame
   → "Today's season" → Save photo and Postcard.
6. **Accessibility**:
   - Narrator (Win+Ctrl+Enter): Tab through the panels and check they are named; press Shift + arrows over the
     map and listen for "open ground, Greenhill";
   - Settings → High-contrast interface, Reduce motion, text size 150 %;
   - Settings → Keys: change Walk to T, try it, then "Back to the default keys";
   - with a Japanese or Chinese IME on, check the game keys still work.
7. **Creator tools**: Creator studio → District kits (paint a lane, save it, stamp it); Buildings → Pick a
   building to customise (give a shop words on its sign); Check a file with `docs/example-pack.json`, then break
   a number in it.
8. **Saves**: reload and check the city is the same; load a phase-4 save (Settings → Import city file); make a
   transit line, save, reload and check its stops are still there.
9. **Journal and residents**: Journal → Print or save as PDF; My life → a resident → Diary, Family tree, Follow;
   Scenarios → Journeys → chapter 1.

PowerShell 5.1, in the `tiny-city` folder, one line at a time:

```powershell
git fetch origin
```
Downloads the latest commits from GitHub.

```powershell
git checkout feat/item-1-foundation
```
Switches to the branch with phases 2–5.

```powershell
git pull
```
Brings your copy of the branch up to date.

```powershell
npm install
```
Installs or updates the libraries the game needs.

```powershell
npm run dev
```
Starts the game. Open http://localhost:5173 in Edge or Chrome; press Ctrl+C here to stop it.

```powershell
npx vitest run
```
Optional: runs the 341 automatic tests (about a minute).

### Known issues (prioritised)
1. **High: untested on hardware.** fps on the Surface Laptop 4 (above all the Large map and High), sound by ear,
   a real gamepad, the Surface touch screen, Narrator or NVDA.
2. **Medium: ground chunks add draw calls.** AG traded 60k–205k triangles for 10–17 calls. Only the Surface
   can say which matters more; the chunk size is one constant (`GROUND_CHUNK`).
3. **Medium: tours in the office quarter** (phase 4). 17–21 of 4,337 tour frames still show a tower edge
   across the view when the camera is nearly overhead. AH tried aiming district stops at the most open spot
   nearby; it measured 21 → 21 and 17 → 19 frames, so it was taken out.
4. **Medium: the classic look** has no seasons, weather, per-building lights or custom looks (by design it is
   the fallback).
5. **Medium: water does not flow down hills** (phase 4, L1).
6. **Low: traffic is visual.** Cars and walkers are not saved and their number follows the graphics quality.
   They change only the congestion-charge income and the bus delay shown, but that one sum differs between
   Low and High.
7. **Low: Island start** (Journeys chapter 8) was not won by any scripted player; it is labelled hard.
8. **Low: high contrast** does not follow Windows' own high-contrast themes (`forced-colors`) beyond what the
   browser does.
9. **Not attempted** (phases 4–5): resident looks, new pets and walk-in interiors; a 3D replay; a terrain or
   map-pack editor; split-screen or online co-op (no network by design); new building shapes in packs.

Fixed in phase 5 from the phase 4 list:
- the Large map over budget (AG);
- the radio naming the old hour after a clock jump (AH);
- goldfish caught in rivers (AH);
- "1 buildings" (AH).

## Checkpoint AA — city journal and memories (done)
`src/game/journal.ts` (saved in `ext.journal`) and a new **Journal** sheet (side button 📔).
- **What goes in**:
  - milestones and satellite towns;
  - festivals and town festivals, and the marathon (the weekly night market is left out, or it would fill
    the book);
  - residents' weddings, babies, grown-up children and retirements, and story endings (from `folk.ts`);
  - sport (titles, your marathon), the home contest and promotions;
  - civic moments (a challenge won, a referendum passed, a petition kept, a crisis over);
  - nature (floods, storms, fireflies, swans, geese, earthquakes).

  It also records **firsts** (the first building of each kind that is not a home, office or small fitting)
  and **your achievements**. Each entry keeps its day.
- **Starts quietly**: a loaded or generated town gets one "the journal begins" card, not a card for every kind
  already standing. A town auto-grown in one go gets one "the town grew" card instead of dozens.
- **Cards**:
  - each card has a small SVG picture made from fixed shapes, with no images or files;
  - the sky and ground follow the season of the entry's day, and the motif follows its kind (a skyline,
    fireworks, a heart, a star, a pitch, a town hall, mountains and water, a house, a calendar);
  - the card shows the kind, the date ("Year 1, Spring, day 20") and the text in the current language;
  - you can filter by year and by kind.
- **Year in review**: every 365 days a year-end card and a news line appear. The review shows:
  - residents at the start, the end and the peak;
  - new buildings and the total;
  - average happiness;
  - counts of festivals, weddings, babies, achievements and firsts;
  - the year's highlight.

  The current year shows a review "so far".
- **Export**:
  - **Print or save as PDF** opens a print-friendly page: cards in a grid, no page breaks inside a card, the
    Print button hidden when printed;
  - **Download page (HTML)** saves the same page as a file;
  - the page is built with DOM text nodes (no HTML from game data and no scripts) and has every year, oldest
    first, with its review.
- **Save**: compact rows, at most 600 entries. Damaged rows are dropped, and an older save without a journal
  starts a fresh one.
- **Tests**: `tests/game/journal.test.ts` (4 tests):
  - the quiet start, a first, a chosen news line, an ignored grant, the night market left out, an achievement
    and a story ending;
  - an auto-grown town as one card;
  - a year of mornings and its review (population, babies, festivals, happiness, the highlight, the year card
    and the news line);
  - the save, the 600 cap, damaged rows and an old save.

  `content.test.ts` checks every kind and story name in three languages.
- **Browser check** (`aashot.mjs`, 9 PASS): a year and two weeks of play gave 119 entries across 8 kinds. The
  check covered cards with pictures, the reviews for year 2 and year 1, the kind filter, the downloaded page
  (with SVGs and no scripts), the print page (119 cards), and Chinese and Japanese with no raw keys. QA sweep:
  11 PASS with 382 named controls.
- Screenshots: `docs/phase5/aa-journal.png` (the sheet) and `aa-print.png` (the printable page).
- **Cost**: the journal does no work in the frame loop. It reads news as it is posted and checks for new kinds
  only when the buildings change.
- **Not done in AA**: the cards are drawings, not photos of your town (photo mode still saves real pictures);
  PDF comes from the browser's "Save as PDF" in the print dialog, with no PDF library.

## Checkpoint AB — scenario pack 2 and the Journeys campaign (done; Island start was not won by any scripted player)
- **Scenario format 2** (`src/game/scenario.ts`; format 1 files still load, format 3 is refused as "newer").
  It adds:
  - **eleven goal types**: transit riders %, biodiversity %, clean power %, visitors a day, visitor rating,
    festivals held, children in town, twin towns, exports a day, linked neighbours and trail tiles;
  - **a map of its own** (style, size, seed); starting such a scenario restarts the page on that map;
  - **setups**: an empty town, a grown town, an ageing town (75 % of residents 62–84, the rest young and
    single, no children), or a bust town (500 in the bank, funding at 120 %, a crisis with the loan already
    used);
  - **rules**: banned kinds, a road-tile cap and a tax ceiling. They are enforced while you play, with
    translated messages;
  - **a score bonus** for one measure.

  Every field is checked; a format-2 field in a format-1 file is refused.
- **Scoring and stars**: progress (the mean share of each goal, up to 1,000), plus for a win 500 and up to 500
  for time left, plus the scenario's bonus (up to 500). A win gets one star, two with 30 % of the time left,
  three with 55 %. The result is kept in the save.
- **Pack 2**: eight built-in scenarios, each with a different set of goals (tested), rules and bonus. All text
  is in three languages.

| Scenario | Start | Goals | Rules | Bonus |
|---|---|---|---|---|
| Green city | empty, 100,000 | 3,000 residents, 100 % clean power, biodiversity 45 %, happiness 65 % | no gas power | biodiversity |
| Boom and bust | bust town (1,300 buildings) | 25,000 in the bank, happiness 55 % | tax ≤ 12 % | money |
| Ageing town | ageing town (900) | health coverage 70 %, happiness 60 %, 15 children | | children |
| Mountain town | empty on Lakeland, 70,000 | 2,000 residents, a hot spring, 8 trail tiles, biodiversity 40 % | ≤ 900 road tiles | trails |
| Sister-city trade | grown town (1,200), 60,000 | 3 linked neighbours, a harbour, a twin town | | linked towns |
| Transit first | empty, 120,000 | 3,000 residents, 8 % on transit | ≤ 700 road tiles | transit |
| Festival city | grown town (700) | a theatre, 4 festivals, 1,200 visitors a day, rating 4★ | | visitors |
| Island start | empty on the islands, 80,000 | 1,500 residents, a harbour, a link by sea, happiness 50 % | | linked towns |

- **Twinning on request**: Council → Referendum now offers "Propose twinning with …" for each linked
  neighbour (needs reputation 50). This starts the twinning vote in 7 days. Before, a twin town depended on
  which referendum question came up.
- **Journeys campaign** (Scenarios sheet): the eight in order of difficulty from the balance runs below.
  - Each win opens the next chapter and gives a keepsake for your home (bonsai, daruma, kimono, aquarium,
    records, screen, vase, happi coat).
  - Gentle: losing keeps progress, and a chapter lost twice can be skipped.
  - Stars and best scores are kept in this browser.

### Balance runs (headless, Normal difficulty, `docs/phase5/scenarios-balance.json`)
`SCENARIO_REPORT=1 npx vitest run tests/balance/scenarios.test.ts` plays every scenario with three scripted
players: **zoner** and **spender** (the M1 styles, which know nothing of the goals) and **helper** (the zoner
plus a few goal-minded moves: building the kinds a goal names, wind power, a reserve, attractions, a trail,
bus lines, a harbour on the nearest shore, trimming funding and using the tax room, proposing twinning). A
person can do better than all three. Two rounds of tuning came first; the numbers below are from the final
targets.

| Scenario | zoner | spender | helper | Difficulty (honest) |
|---|---|---|---|---|
| Green city | won day 53 ★★★ | won day 103 ★★ | won day 54 ★★★ | **easy** |
| Boom and bust | lost (3,630 of 25,000) | won day 23 ★★★ | won day 26 ★★★ | **easy–medium**: you must cut spending |
| Ageing town | won day 122 ★ | lost (health 68 of 70 %) | won day 122 ★ | **medium**: children come slowly |
| Mountain town | lost (no hot spring, no trails) | lost | won day 42 ★★★ | **medium**: needs the hot spring and a trail on purpose |
| Sister-city trade | lost (no links) | lost | won day 52 ★★★ | **medium**: needs links, a harbour and a proposal |
| Transit first | lost (0 % on transit) | lost | won day 45 ★★★ | **medium**: needs bus lines from the start |
| Festival city | lost (rating 3.3★) | lost (rating 3.8★, no theatre) | won day 120 ★ | **hard**: the 4★ rating needs many attractions |
| Island start | lost (1,343 of 1,500) | lost | lost (1,370 of 1,500, all else met) | **hard**: the scripted grid fits one island; untested by a person |

What changed in tuning (first run → final):
- ageing town: 20 → 15 children;
- boom and bust: 40,000 in 90 days → 25,000 in 120;
- island: 2,500 → 1,500 residents and happiness 60 → 50, over 180 days;
- mountain: 12 → 8 trail tiles;
- sister city: exports of 200 → a harbour (exports need about five ports in a town that size);
- transit: 25 % → 8 % in 180 days (three bus lines reached 4 %, six reached 8 %).

### AB tests
- `tests/game/scenarios2.test.ts` (6 tests):
  - pack 2 valid and round-tripping, every goal set different, Journeys holding all eight;
  - format-2 checks (the new fields refused in format 1, a bad map, setup, banned kind, tax or bonus, a
    target over 100 %, format 3);
  - rules enforced (no gas plant, the 700-tile road cap, the tax ceiling, the bust setup's crisis);
  - the ageing setup (over 60 % retired, no children);
  - the island scenario asking for its own map and starting on it;
  - scoring and stars (a quick win ★★★ beats a slow ★, a loss gets 0, the result survives a save);
  - proposing twinning.

  `scenario.test.ts` now treats format 3 as the future format. `content.test.ts` checks every goal type,
  metric, setup and pack-2 name in three languages. Unit tests: 290 pass, 2 skipped (the two opt-in balance
  reports).
- The browser check (`abshot.mjs`, 9 PASS):
  - Journeys with eight chapters and their rules;
  - Green city started on fresh land after the confirmation, and the gas plant refused;
  - a win recorded with ★★★, chapter 2 opened and the bonsai in the bag;
  - Chinese and Japanese with no raw keys;
  - **Island start restarting the page on the islands map** (seed 51501) with the scenario running.

  QA sweep: 11 PASS, 383 named controls. Screenshot: `docs/phase5/ab-journeys.png`.
- **Not done in AB**: Island start has no human playtest yet; the campaign's keepsakes are existing items, not
  new ones.

## Checkpoint AC — resident depth 2 (done)
`src/game/folk.ts` grows. The new fields are saved in the same compact `ext.folk` rows, and rows from U1 and AB
saves load with defaults (tested).
- **Hobbies**: every resident has one of ten (gardening, fishing, painting, running, baking, music, board
  games, birdwatching, photography, reading). A hobby with a club (gardening, running → football, reading →
  books, music, baking → cooking, photography) leads to that club when the town has its venue.
- **Friendships between residents**: three people a day look for a friend among club-mates and near
  neighbours. Friendship is mutual, at most three friends each, never with a rival. There is a memory, a town
  event and gossip ("… have become good friends"). Rivalries (U1) stay as they were.
- **Part-time jobs for students**: residents aged 15–17 find a job at the nearest café, bakery, grocery,
  bookshop, cinema or night market (within 30 tiles of home). They earn 30–59 every Saturday, and the job
  ends at 18. The card shows the place and the earnings.
- **Retirement life**: residents over 65 show "retired, spends the days on …". Their diary has retirement
  lines for each hobby: volunteering at the library, pruning roses, baking for the grandchildren and so on.
- **Family trees across generations**:
  - a grown-up child who moves into a new home (U1) now keeps their parents' names and is the next
    generation;
  - **Family tree** on a resident's card shows grandparents, parents (or "moved away"), the resident and
    their generation, partner, children at home with ages, grown-up children living in town, and
    grandchildren;
  - first-generation residents say their story starts in this town.
- **Diaries**: **Diary** on a card shows the last seven days, newest first.
  - Days with a memory show it (birthdays, weddings, a new friend, a part-time job, club nights…).
  - Other days get a line from their life: a club night, rain or snow, time with a friend by name, a Saturday
    shift, retirement pastimes, their hobby, or their stage of life. There are 3 variants of each and 60 lines
    in all, in three languages.
  - Diaries are **derived when you read them**: the same each time, nothing extra in the save, nothing in the
    daily loop.
- **Follow this resident**:
  - **Follow** on a card closes the sheet and keeps the camera centred on where they are now: at home, at work
    or school, out at their favourite kind of place, or on the way (between home and work, by the time);
  - a tag above them says who and where, with a Stop button (Esc also stops);
  - it works in both looks; walk mode takes over the camera while you walk.
- **Profile, before → after** (60 named residents, a 1,500-building town, Node):

| | before AC | after AC |
|---|---|---|
| `folk.daily` (one morning) | 0.258 ms | 0.255 ms |
| one in-game day of the whole game at 20× | 107.5 ms | 102.9 ms (run-to-run spread) |
| `residentInfo` for all 60 | 3.46 ms | 3.35 ms |
| all 60 diaries (a week each) | — | 0.10 ms |
| `residentPosition` (one call, per frame while following) | — | 0.06 ms |
| `ext.folk` in the save | 13.4 KB | 15.0 KB |

  The daily work is bounded: three friendship tries a day, teens only for jobs. The demo-city save stays under
  the 100 KB test limit.
- **Tests**: `tests/game/folk2.test.ts` (5 tests):
  - hobbies, and mutual friendships capped at three and never with a rival, with the town event;
  - a teen's job near home, Saturday pay, the job ending at 18;
  - a grown-up child's parents and generation, the tree in both directions (grandchild included), through a
    save;
  - diaries: seven days, memories on their day, stable, nothing saved;
  - the follow position: asleep at home, at work, on the way.

  `folk.test.ts` checks the movers' new form. `content.test.ts` covers every hobby and diary line. Unit tests:
  295 pass, 2 skipped.
- The browser check (`acshot.mjs`, 9 PASS) read a card with hobby and friends, a week's diary and a family tree,
  then followed a resident. The camera ended 0.25 tiles from them, moved 6.8 tiles, and stayed with them when
  the clock moved to 14:00. Stop ended it, and both languages were checked. QA sweep: 11 PASS. Screenshots:
  `docs/phase5/ac-cards.png` and `ac-follow.png`.
- **Not done in AC**:
  - followed residents are not drawn as their own figure; the tag marks where they are;
  - children at home are names on the family card, not separate residents;
  - part-time pay does not reach the city's economy.

## Checkpoint AD — seasonal art and atmosphere 2 (done; fps on the Surface untested)
The calendar (`src/game/calendar.ts`) now marks the **blossom weeks** (22 March – 14 April), the **rainy season**
(tsuyu, 5 June – 15 July) and the **leaf fall** (20 October – 30 November). Its eased look gains `blossom`,
`tsuyu`, `wet`, `summer` and `leafFall`, each 0..1. A season forced in the creator photo studio wins over the
date. None of these are saved, so saves are unchanged.
- **Rainy season weather**: 43 % rain and 32 % cloud in tsuyu, against 20 % rain in the rest of summer. Over 20
  seeds this is more than 1.7 times the wet days of the summer after it (tested). News on the first day of each
  period (blossom, rainy season starts, rainy season ends, autumn colours) goes into the journal as a nature
  card. The radio talks about the blossom and the rain, and the date line in Settings says "Rainy season".
- **Trees** (anime look, toon shader in `src/render/anime/toon.ts`):
  - real cherry trees (in gardens, plazas, pocket parks, your house, the old-town street) are tagged in the
    model. They are pink only in the blossom weeks and green the rest of the year, and then turn with autumn
    and stand bare in winter like other trees. The fallen petals under them sink out of sight when the
    blossom ends. Paper blossoms on shopping-street lamps and arches stay pink, as they are decorations;
  - spring leaves are a lighter, fresher green until the rainy season.
- **Streets and roofs**: after rain, up-facing surfaces darken with a cool tint, grey paving and slate the most.
  They dry over about 8 game hours (slower in tsuyu). Snow (phase 3) already lay on every roof, tree and
  landmark. Streets now have their own material, so the snow on them is thin and slushy and the street plan
  still reads in winter.
- **Light and fog by season** (`seasonGrade` in `atmosphere.ts`, by day, fading out at night):
  - blossom: a pink-cream haze;
  - tsuyu: cool green-grey, a dimmer sun and closer fog;
  - summer: a deeper blue sky and stronger colour;
  - autumn: a golden sun and warm haze;
  - winter: cool and a little paler, with snow lifting the light from below.
- **In the air**: drifting cherry petals in the blossom weeks and falling leaves in the leaf fall, in one
  draw call while shown. Rain knocks them down. With reduced motion they stand still.
- **Shop fronts and decorations** (`src/render/decor-layer.ts`, both looks, within 40 tiles of the view):
  - every shop gets a **noren** (door curtain) in the season's colour: pink in spring, indigo in tsuyu, pale
    in summer, rust in autumn, deep red in winter;
  - about half the shops have a **nobori** flag in a matching colour;
  - on festival days, **strings of paper lanterns** hang over shop fronts and landmarks (shrine, temple,
    station, museum, library, night market, ryokan, theatre): pink and white for hanami, red and white for the
    shrine and summer festivals, yellow and blue for Tanabata, orange for the autumn market. They glow at
    dusk;
  - **leaf piles** in parks, plazas, shrines and temples and by some houses in the leaf fall;
  - **hydrangeas** by houses and in parks in the rainy season (four at a shrine or temple).

  The phase 3 decorations (kadomatsu, pumpkins, wreaths, Tanabata bamboo, snowmen) stay.
- **Photo frames** (`src/ui/photo-frames.ts`): photo mode has a **Frame** menu with No frame, Today's season,
  Cherry blossom, Rainy season, Summer festival, Autumn leaves and Snow.
  - The frame shows live over the view and is drawn onto the saved photo and the postcard.
  - "Today's season" picks the lanterns on a summer-type festival day (New Year, shrine festival, Tanabata,
    summer festival, fireworks, school festival), the rain frame in tsuyu, and otherwise the season's frame.
  - The creator photo studio has the same menu (default: Today's season) and opens photo mode with it.
  - Frames are drawn from fixed shapes with a seeded scatter, so a frame always looks the same.
- **Classic look**: the decorations are shared and show in both looks (checked). The shader effects (blossom,
  wet, slush, grading, drifting petals) are anime only, as the classic look has no weather.
- **Cost, headless, before → after** (grown demo city, Balanced, default view at 80; the same date, weather and
  hour on both builds; `adprof.mjs`):

| Scene | Draw calls | Triangles | Render JS mean (ms) |
|---|---|---|---|
| Blossom, 2 Apr 14:00 | 113 → 117 | 880k → 902k | 2.42 → 2.47 |
| Rainy season, 20 Jun, rain | 115 → 118 | 910k → 925k | 2.11 → 2.19 |
| Summer, 25 Jul | 115 → 117 | 910k → 915k | 1.97 → 2.05 |
| Summer festival, 12 Aug 18:36 | 125 → 128 | 939k → 962k | 2.23 → 2.31 |
| Leaf fall, 10 Nov | 121 → 126 | 906k → 930k | 2.00 → 1.97 |
| Snow, 20 Jan | 122 → 123 | 929k → 933k | 1.86 → 1.85 |
| Classic look, festival | 81 → 84 | 500k → 521k | 1.70 → 1.61 |
| Classic look, blossom | 76 → 79 | 478k → 500k | 1.66 → 1.72 |

  The first version was 1.26–1.35 M triangles: round lanterns and hydrangeas, shown out to 70–120 tiles. The
  shipped pieces are low-poly (12–80 triangles each) and stop at 40 tiles, where they are a few pixels. The
  worst scene adds 5 draw calls and 24k triangles. The 1.0 M Balanced budget still holds at the default
  view. Frame rate on the Surface (day, dusk, rain, festival night) is **untested on hardware**.
- **Tests**: `tests/game/seasons2.test.ts` (8 tests):
  - the periods' dates;
  - tsuyu's rain share against the rest of summer;
  - the eased look (bloom, tsuyu, summer, leaf fall), wet streets that dry over hours, and a forced season;
  - the season news reaching the journal as nature cards;
  - the grading (pink haze, closer tsuyu fog and dimmer sun, golden autumn sun, paler winter, none at night);
  - every frame drawn inside its picture, the same each time, and "none" drawing nothing;
  - today's frame choice;
  - shop-front colours by season, with lanterns, leaf piles and hydrangeas coming and going, on an auto-grown
    town.

  Unit tests: 303 pass, 2 skipped. Fuzz at 800 rounds: 13 pass.
- **Browser checks**:
  - `adphoto.mjs` (20 PASS):
    - the seven frame choices;
    - each frame covering 77–84 % of the top band and none of the middle;
    - "Today's season" resolving to sakura, tsuyu, festival, leaves and snow on 2 Apr, 20 Jun, 12 Aug, 10 Nov
      and 20 Jan;
    - the saved photo's corner is the snow frame band;
    - the postcard;
    - the studio menu opening photo mode with the festival frame;
    - Japanese and Chinese labels;
    - no page errors.
  - QA sweep: 11 PASS, 419 named controls; the baseline screenshot differs by 0.51 % (limit 1 %).
- **Screenshots**:
  - `docs/phase5/ad-seasons.jpg`: the same streets on six dates;
  - `ad-close.jpg`: close-ups of noren, flags, lanterns and a hydrangea;
  - `ad-frames.jpg`: the five frames and the classic look on a festival evening.
- **Not done in AD**:
  - the classic look has no weather or season colours (as before);
  - no puddle reflections or wet-road light streaks;
  - umbrellas on walkers in the rain were not attempted;
  - instanced street trees do not blossom (only the real cherry trees do);
  - the leaf piles do not build up over the weeks.

## Checkpoint AE — creator tools 2 (done; the customiser shows only in the anime look)
- **District-kit editor** (`src/game/kit-editor.ts` model, `src/ui/kit-editor.ts` sheet). It opens from the
  blueprint library (**＋ New district kit**, **Edit** on your blueprints, **Edit a copy** on the ten built-in
  kits) or from Creator studio → District kits.
  - It is a grid of 4 to 32 tiles each way. You paint roads, paths, homes, shops and office zones, trees and an
    eraser, and set any building kind (except your house) turned four ways. Buildings must fit, stay off roads
    and paths, and not overlap; the editor says why when one doesn't fit.
  - Mouse: click or drag. Keyboard: arrows move a cursor, Space or Enter paints or sets, Shift+arrows paints a
    line, R turns, Delete erases. The status line reads out the cell under the cursor.
  - **Save to my blueprints** writes back to the library entry it was opened from. **Stamp it in the city**
    uses the usual blueprint stamp (checked, priced, one undo step). **Download** saves a JSON file, **Share
    code** makes a TCB code, and **Open a kit file** reads one, explaining exactly what is wrong if it is
    damaged.
  - A kit is an ordinary blueprint, made through `parseBlueprint`. Every built-in kit opens and re-saves with
    the same buildings and roads (tested). Rail in a copied area is not paintable, so it is dropped when such
    an area is opened in the editor.
- **Building customiser** (`src/ui/customiser.ts`, `Creator.customise`). Use Creator studio → Buildings →
  **Pick a building to customise**, then click a home, shop or office.
  - You set wall, roof and trim colours, roof style, floors (1–8), an awning, a sign board and up to 12
    characters of **sign words**. Changes show at once.
  - Customs are kept in the save (`ext.creator.custom`, at most 500), checked on load (bad entries skipped), and
    dropped when the building goes. Older saves load unchanged.
  - The words are drawn on the sign board from 48 slots added to the sign atlas. When more than 48 different
    words are in use, the extra boards show without words.
  - The classic look keeps the usual model (as with pack looks).
- **Scenario editor, format 2** (Scenarios sheet). New "More options" section:
  - a map of its own (shape, size, seed);
  - how the town starts (empty, grown, ageing, bust; buildings at the start);
  - rules (banned building kinds, most road tiles, highest tax);
  - a score bonus (goal type, weight).

  The file is saved as format 2 exactly when something needs it, so the format 2 goal types in the list now
  work; before, they failed as "damaged". The creator studio's quick quests use the same rule. Problems name the
  field ("Line … · constraints.maxRoads: must be a whole number from 10 to 100000").
- **Pack validator with clear messages** (`src/game/validator.ts`, Creator studio → Check a file; see
  `docs/content-packs.md`):
  - it works on packs, scenarios, blueprints and kits, and campaigns;
  - a small JSON scanner gives the line of every value and the line and column of a syntax error;
  - each problem says its place in the file, what is expected and the value found, in three languages;
  - `parseScenario` and `parseBlueprint` now also return their first problem with its JSON path, while their
    old messages are unchanged;
  - code-named fields refuse a pack with their own message, and HTML-like text is noted as shown as text;
  - Settings' pack errors use the same words.
- **No code in packs, ever**: nothing was added that runs pack content. The checks are:
  - a pack with `script` or `onload` fields is refused (unit test and browser);
  - a pack whose name and item are `<img src=x onerror=…>` and `<script>…</script>` installs, shows as literal
    text, creates no `img` element and runs nothing (browser check: `window.__pwned` stays unset).
- **Tests**: `tests/game/creator2.test.ts` (12 tests):
  - syntax errors located;
  - pack problems with path, line and value;
  - code fields refused and HTML text noted;
  - scenarios, blueprints and campaigns checked to the field;
  - every validator reason mapped to a code with words in three languages;
  - the checker agrees with the real parsers on 150 damaged files (800 with `FUZZ_ROUNDS=800`);
  - the kit editor's paint and placement rules;
  - blueprint round trips and all ten built-in kits;
  - a kit stamped into a city and undone;
  - custom checks (colours, floors, words cut at 12 characters, control characters removed);
  - customs through a save, winning over a painted look, and dropped with the building;
  - format 2 detection.

  Unit tests: 315 pass, 2 skipped. Fuzz at 800 rounds: 13 pass.
- **Browser check** (`aeshot.mjs`, 20 PASS):
  - kit editor:
    - painting by mouse drag and by keys (12 road, 3 zoned, 1 tree, 2 buildings; a second house on the same
      tile refused with a reason);
    - saved to the library, downloaded (671 bytes), a share code made;
    - stamped into the city (704 → 706 buildings), reopened from the library;
  - customiser: a bookshop customised (walls, roof, words さくら珈琲), drawn in the anime look, kept through
    export and import;
  - scenario editor: a format 2 scenario exported with map, setup, ban, tax limit and bonus;
  - checker:
    - English: "Line 11 · items[0].price: must be a whole number from 1 to 100000 (it is 0).";
    - the code field explained;
    - a missing comma found at line 6, column 3;
    - the kit file accepted;
    - the same in Japanese;
  - Settings explaining pack errors, and the HTML pack staying text;
  - the kit editor and customiser in all three languages with no raw keys and every control named;
  - no page errors.

  QA sweep: 11 PASS, 430 named controls (was 419); the baseline screenshot differs by 0.55 %.
- **Screenshots**: `docs/phase5/ae-tools.jpg` (kit editor, checker, scenario options) and `ae-custom.jpg` (the
  customised bookshop).
- **Not done in AE**:
  - no undo inside the kit editor (Clear all, then the eraser, instead), and customising is not on the city's
    undo stack;
  - the scenario editor has no visual map preview of a seed;
  - packs still cannot add new building shapes, only the parametric looks of phase 4.

## Checkpoint AF — accessibility and comfort (done; screen readers, real keyboards and real colour-vision users untested)
- **Full keyboard play**:
  - every tool already had a key; the camera now has zoom keys (= and -) as well as pan and turn;
  - Space pauses and resumes at the speed it had;
  - Shift + arrows moves a map cursor and Enter clicks there (phase 4). Phase 5 has a screen reader say what
    is under the cursor ("60, 60: open ground, Greenhill").
- **Remappable keys** (`src/ui/keymap.ts`, Settings → Keys):
  - 37 actions: pan ×4, turn ×2, zoom ×2, walk, pause, photo, minimap, places, turn building, and every tool
    that has a key;
  - click an action and press the new key. A key in use swaps with the other action, so no key is ever bound
    twice;
  - camera keys refuse Shift (they are held down), and the fixed keys refuse to be bound (Esc, Tab, Enter,
    arrows, Delete);
  - digits are read by position, so Shift+1 is still "1";
  - only changes are stored (`tiny-city.keys`), and damaged entries go back to their default. The tool
    buttons show the bound key;
  - the gamepad remapping of phase 4 is unchanged.
- **Colour-blind-safe overlays** (`src/render/palette.ts`):
  - utilities, zones and trouble markers use the Okabe–Ito colours;
  - every network state has its own pattern (lines solid, dashed or sparse; buildings solid, dotted or
    cross-hatched);
  - trouble markers have their own shapes (flame, drop, diamond).

  A unit test simulates protanopia, deuteranopia and tritanopia (Machado 2009, full severity). It measures the
  smallest colour difference (CIE ΔE76) between any two states:

| Set | normal | protanopia | deuteranopia | tritanopia |
|---|---|---|---|---|
| Buildings served / partly / not served, before → after | 61 → 68 | 14 → 37 | 14 → 34 | 54 → 60 |
| Trouble markers, before → after | 64 → 68 | 44 → 50 | 25 → 34 | 61 → 61 |
| Network lines (after) | 33 | 27 | 33 | 39 |
| Zones (after) | 70 | 52 | 56 | 17 |

  Before AF, "served" and "not served" nearly merged for red-green colour vision (ΔE 14). The value ramp
  (dark blue → teal → yellow) rises in lightness for all four, so it reads in any of them. The zones' weakest
  pair is 17 for tritanopia, so they still rely on their dots, stripes and checks.
- **Text scaling**: 90–150 % (phase 3). At 150 % no button in the side or tool panels is clipped (browser
  check).
- **Reduced motion**: switches on by itself from the system setting (phase 3). It stops the scene's time,
  wind sway and ambient motion. AF also turns off every CSS transition and animation, and hides the drifting
  petals and leaves (they would hang still).
- **High-contrast HUD** (new setting, `body.high-contrast`):
  - black panels, white text and 2 px borders, yellow focus rings and selected buttons, dashed borders on
    disabled buttons;
  - it switches on by itself from `prefers-contrast: more`;
  - measured in the browser: the smallest text contrast over 130 visible labels is **10.5:1** (WCAG AAA asks
    7:1).
- **Screen-reader labels**:
  - the three HUD panels are named regions;
  - tool, quality and speed buttons carry `aria-pressed`, and tool buttons carry `aria-keyshortcuts`;
  - the map canvas is focusable, named, and described by a live summary (place, time, day, weather,
    residents) updated every 2 s;
  - the overlay and language menus are now named;
  - the earlier live regions stay: message, radio, captions, tutorial and pad prompts.

  **axe-core 4.14** (WCAG 2.0/2.1 A and AA rules, run in the browser from the tool folder, not shipped): before
  the fixes it found 2 unnamed menus on the main screen and 1 in Scenarios. After: **0 violations** on the main
  screen in both looks. Settings, Scenarios, Creator studio, Journal and My life each show 0 serious or
  critical problems. The QA sweep counts **467** named controls (430 at AE).
- **First-run guided tour** (`src/ui/guided-tour.ts`):
  - eight steps; each rings a part of the screen (city summary, tools, time, panel buttons, overlays,
    Settings) and says what it is for;
  - the step on moving around names the keys as currently bound;
  - Next / Back / Skip by mouse or touch, Enter or → / ← / Esc by keyboard, with focus on Next;
  - shown on the very first visit before the tutorial checklist, and remembered (`tiny-city.tour`);
  - replayable from **🧭 How to play** in the side panel and from Settings → Sound and help.
- **A bug found on the way**: the global Escape handler (capture phase, phase 4) swallowed the Escape meant to
  cancel a key change and closed Settings. It now leaves Escape alone while Settings waits for a key.
- **Tests**: `tests/ui/a11y.test.ts` (7 tests):
  - default keys complete and without clashes;
  - key names by position, with Ctrl and Alt left alone;
  - swapping, reserved keys, and Shift refused on camera keys;
  - stored bindings repaired;
  - the colour-vision distances above, against the old colours;
  - a pattern for every state and a ramp rising in lightness;
  - every tour step in three languages, with only known key placeholders.

  Unit tests: 322 pass, 2 skipped. Fuzz at 800 rounds: 13 pass.
- **Browser check** (`afshot.mjs`, 20 PASS; `docs/phase5/af-browser-check.txt`):
  - the tour: on the first visit only; 8 steps by keyboard, each note inside the window and clear of its
    ring; back, skip, remembered, replayed by mouse; inside an 820 × 620 window; in Japanese with the bound
    keys;
  - keyboard only: key 3, Shift + arrows and Enter placed a house, and the cursor was read out; the zoom key
    and Space pause and resume worked;
  - remapping: G → T for walk, T for the minimap swapped walk to N, Shift+I refused for a camera key, Tab
    refused; the new N key started walking; reset;
  - 150 % text with no clipping;
  - high contrast at 10.5:1; reduced motion;
  - regions, map summary and pressed states;
  - axe on the main screen in both looks and on five sheets;
  - no page errors.

  QA sweep: 11 PASS (467 named controls). Input check: 10 PASS. Gamepad and touch check: 14 PASS.
- **Screenshot**: `docs/phase5/af-access.jpg` (tour, high contrast, 150 % text, power overlay).
- **Needs a person to test (not done here)**:
  - NVDA or Narrator on the Surface: region names, the map summary and cursor read-out, and the tour dialog;
  - remapping on a real keyboard layout (Japanese or Chinese IME on);
  - the overlays with someone who has a colour-vision difference;
  - high contrast and 150 % text on the Surface screen;
  - the tour on a touch screen.
- **Not done in AF**:
  - the 3D map itself is not described tile by tile beyond the cursor;
  - building and sheet text inside the canvas (signs, labels) is not read out;
  - Windows high-contrast themes (`forced-colors`) are not specially styled, beyond what the browser does;
  - captions cover sounds (phase 4) but not the music.

## Checkpoint AG — performance and robustness 2 (done; Surface fps untested)
All render numbers are headless (Chromium with SwiftShader, no GPU), 1504 × 1003, the same date and weather on
both builds, and the mean of 12 frames after 40 warm-up frames (`agprof.mjs`). "Before" is the AF commit
ee3b84b, served from a separate worktree; "after" is this commit. Draw calls and triangles are exact. Render JS
is the CPU time of `view.render` and moves by ±0.2 ms from run to run on this machine.

### Where the triangles went (large map, Balanced, default view, before)
The 384-tile map with 4,207 buildings drew **1,126k triangles in 117 calls**:
- buildings 564k (390k bodies and 174k ink outlines, all far LOD at this distance);
- the ground mesh **295k in one call**: two triangles per tile, always drawn whole, sea floor included;
- roads 132k, trees 33k, decorations 32k, traffic 27k, the surroundings 23k, the rest under 12k each.

### Cuts (all keep the look; checked by picture comparison below)
1. **Open-sea floor merged** (`openSeaRects` in `src/render/terrain-mesh.ts`):
   - sea tiles with sea on all eight sides and a flat floor lie under the water surface, which is 92 % opaque.
     They are drawn as large rectangles reusing the existing corner vertices: 42,098 tiles become a few hundred
     rectangles on the large map;
   - their edges run through vertices at the same height, so the join stays level;
   - result: the ground mesh fell from 295k to 211k triangles.
2. **Ground in 64-tile chunks** (`buildTerrainChunks`):
   - the chunks share one vertex buffer, so positions, colours and normals are stored once;
   - off-screen chunks are frustum-culled (three.js), and in the anime look a chunk entirely beyond the haze is
     skipped. The true fog distance is used, not Low's shorter building range, so no hole can open.
3. **Far outlines at Balanced** (`OUTLINE_CULL_BY_QUALITY`): the outline shader already thins outlines to 35 %
   beyond about 160 tiles, which is 0.48 px at Balanced's pixel ratio of at most 1.25. Far groups whose nearest
   point is past 170 tiles skip the outline pass. High keeps 230 (0.77 px) and Low keeps none (as before).

### Before → after: draw calls / triangles

| Map, quality, view | Day | Dusk |
|---|---|---|
| Large 384, Balanced, default | 117 / 1,126k → 134 / **963k** | 122 / 1,150k → 139 / **988k** |
| Large 384, Balanced, closer | 120 / 1,071k → 131 / 865k | 125 / 1,094k → 136 / 888k |
| Large 384, Balanced, far (260) | 114 / 1,214k → 126 / 998k | 121 / 1,243k → 136 / 1,051k |
| Large 384, Low, default | 88 / 931k → 105 / 768k | 93 / 955k → 110 / 792k |
| Large 384, High, default | 201 / 1,594k → 218 / 1,429k | 206 / 1,632k → 223 / 1,469k |
| Demo 256, Balanced, default | 116 / 902k → 126 / 842k | 121 / 922k → 131 / 863k |
| Demo 256, Balanced, far (180) | 138 / 1,109k → 137 / 969k | 143 / 1,131k → 142 / 991k |
| Demo 256, Low, default | 85 / 706k → 95 / 646k | 90 / 726k → 100 / 666k |
| Demo 256, High, default | 189 / 1,301k → 199 / 1,241k | 194 / 1,322k → 204 / 1,262k |
| Demo 256, classic look, default | 78 / 500k → 88 / 440k | 83 / 520k → 93 / 461k |

Every view of every config is in `docs/phase5/ag-render-matrix.json`, with render JS.
- **The large map's default and closer views are now under the 1.0 M Balanced budget at day, dusk and night.**
  Phase 4 listed this as a known issue. Its far view at dusk is 1,051k.
- **The trade**:
  - 10–17 more draw calls (the visible ground chunks); render JS is within ±0.2 ms in the anime look;
  - the classic look measured 1.45 → 1.75 ms at its default view, which may be partly that cost and partly
    noise;
  - on the Surface it is a GPU-triangle saving for some CPU draw-call cost, and only fps there can tell which
    matters more. *Untested on hardware.*
- **Pictures** (`agvis.mjs`, `pngdiff.mjs`, `docs/phase5/ag-ground-before-after.jpg`):
  - over the sea and the far view, 13–14 % of pixels differ by a little. They are the water's subtle shading
    over the sea floor and the outline cull at distance, and no differences are visible side by side;
  - in the default view 0.45 % of pixels differ, 0.13 % of them clearly (moving ambient life);
  - no holes, cracks or seams were found at the coast or at chunk edges.

### Memory-leak soak (`agsoak.mjs`, 9 cycles, forced garbage collection before each reading)
Each cycle:
- generates a new 1,500–2,700-building town;
- opens and closes every side-panel sheet (25);
- switches anime ↔ classic and Low → High → Balanced;
- switches through the three languages;
- opens photo mode with a frame, the kit editor and the customiser;
- plays 20 s at 20× while panning.

| | start | cycle 1 | cycle 3 | cycle 6 | cycle 9 |
|---|---|---|---|---|---|
| JS heap (MB) | 44 | 150 | 133 | 105 | 108 |
| three.js geometries | 40 | 266 | 217 | 184 | 184 |
| textures / shader programs | 6 / 14 | 6 / 54 | 6 / 55 | 7 / 56 | 7 / 56 |
| DOM elements | 516 | 2,697 | 2,685 | 2,686 | 2,679 |
| window and document listeners | 30 | 30 | 30 | 30 | 30 |

The heap follows the town's size (1,500 or 2,700 buildings) with no upward trend, geometries fall back as
caches settle, and listeners stay at 30. No page errors. **No leak found.**

### A mature city (`tests/balance/mature.test.ts`, `MATURE_REPORT=1`, `docs/phase5/mature-city.json`)
The auto-grown demo city (4,201 buildings) was played for three in-game years at 20×, one in-game hour per step.
- **Day cost** (the whole game, Node): 116.6 ms in the first season, 110.8 ms in the twelfth.
- **Save**: 116 KB → 154 KB after three years. The long history (one row a day, kept up to ten years) was the
  growing part. It is now **packed by column as base-128 deltas** (`packHistory` in `records.ts`), 3–5 times
  smaller and exact; older saves' plain lists still load. Before packing, the save was 144 KB after one year.
- **Bounded**: journal 356 entries (cap 600), 60 named residents, 40 news lines, the build log capped at 2,000
  entries in the save, history capped at 3,650 days.

### Deterministic replay from a seed (`tests/game/replay.test.ts`)
The script:
- seed 7331, a generated 500-building town;
- roads, zones, a park, a clinic, a school, tax changes, two policies, a format 2 scenario with a tax limit, a
  bulldozed block and a new road, applied at 08:00 on set days;
- 60 days at 20×, one in-game hour per step.

Results:
- two runs give **the same city every day, byte for byte** (a hash of the whole save each day);
- **saving half-way, or at 13:00, then loading into a new game and playing on gives the same days and the same
  final save** as playing straight through. The 60 days take about 70 ms each.

That second check failed at first and found **six real bugs, all fixed**:
1. **A load renumbered every building from 1.** In any city where something had ever been demolished,
   anything that refers to a building by id then pointed at the wrong building or none: transit stops,
   residents' homes and jobs, troubles. Undo did the same. Ids now go in the save (as runs, 4 bytes for a grown
   city) and through undo. Older saves load numbered from 1, as before.
2. **After a load the simulation jumped a day ahead.** Occupancy took a whole day's step at once, the morning's
   inputs from other systems were zero until the next morning, and the day's events were announced again. The
   simulation now saves those inputs and timers (`ext.sim.run`, about 0.5 KB) and resumes from them.
3. Civics saved reputation and education rounded, so a loaded city drifted from the saved one. They are now
   saved at full precision.
4. Zoned-land growth had its own random stream and timer, which were not saved, so a loaded city grew
   differently. Both are saved now.
5. An **empty** latest save (cleaned or half-written) did not fall back to the previous save. It does now.
6. "The save is damaged (…)" messages had no Chinese or Japanese. Eleven message patterns were added.

Known limit: replays are exact for fixed in-game steps (the replay contract). The traffic agents are a visual
model, not saved, and their number depends on the graphics quality. They change only the congestion-charge
income and the delay shown for bus lines. In the browser, frame timing also decides when a fast-changing city
(auto-grow) is recomputed.

### Save-corruption recovery drills (`tests/game/recovery2.test.ts`, 14 tests)
Twelve named drills, each followed by a day of play:
- the latest save cut short, emptied, a flipped brace, damaged buildings, a damaged system block, a bad day
  number;
- a save from a newer version (refused, never overwritten), another map's save (left alone);
- latest and previous both damaged with a good generator backup (the backup comes back);
- every copy damaged (a fresh map), a stray old damaged copy, damaged ids (buildings numbered from 1).

Also:
- a full disk: spare copies are dropped so the city still saves; with no room at all the refusal is clear and
  the last good save stays; blocked storage never crashes the start;
- **800 random damages** of a grown city's save (cuts, flips, holes, duplications): no crash, money always
  finite; 678 came back from the previous save, 121 loaded as they were (damage inside a text field), 1 fresh
  map.

### CI and tests
- Unit tests: **339 pass**, 3 skipped (the balance, scenario and mature-city reports run only on request). Fuzz
  at 800 rounds: 13 pass. Recovery and file-checker drills at 800 rounds: pass.
- QA sweep: 11 PASS (467 named controls). Input check: 10 PASS. The build passes, and the `src/game` rule
  check (no DOM, three.js or Math.random) is clean.
- CI on GitHub: see the commit's run.

### Not done in AG
- No draw-call merging beyond the ground: roads (31 calls) and building groups (27 + 27) are as they were.
- Building far-LOD models were not simplified further (390k triangles at the large map's default view).
- The traffic model was not made part of the saved, replayable simulation (see the known limit above).
- No fps measured on real hardware. Cedric's Surface check is in AH.

## Checkpoint AH — final polish and handover (done; one known issue attempted and left open)
- **Phase 4 known issues fixed**:
  - **Stale radio time** (issue 6): after a jump of the clock (the slider, Night / Dawn / Day / Dusk, a date)
    the radio goes straight back to its greeting, which names the new hour. The browser check measured it 10 ms
    after Night ("It's 22:00. Late-night Tiny City Radio…"); before, it took up to 9 s.
  - **Goldfish** (issue 7): festival prizes (`FESTIVAL_ONLY`) are no longer in the river's catch. Tested over
    720 catches.
  - **Grammar** (issue 8): "1 building" in the load, auto-grow and generator messages, in all three languages.
- **Attempted and taken out**: tours over the office quarter (issue 2), measured above. The phase 4 behaviour is
  unchanged.
- **Docs**:
  - this report, with the status table, numbers, the Surface checklist and the prioritised known issues;
  - the player guide gains "New in phase 5" and the keyboard and accessibility notes;
  - the README points to phase 5;
  - `docs/content-packs.md` explains the file checker.
- **Tests**: `tests/game/polish.test.ts` (2 tests) and `ahshot.mjs` (2 PASS). Unit tests: 341 pass, 3 skipped.
