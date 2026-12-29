# Phase 5: status, measurements and blockers

Brief of phase 5 (checkpoints AA–AH): make the finished city feel alive, personal and replayable, and harden it
for real play on a Surface Laptop-class machine. Every item is labelled **done** (built, wired in and tested),
**partial** (what exists is listed), **not attempted**, or **untested on hardware** where it needs a real
device. Headless numbers come from Chromium with SwiftShader (no GPU) and are claims to check on the Surface.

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
