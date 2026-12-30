# Phase 6: status, measurements and blockers

Brief of phase 6 (checkpoints AI–AP): deepen the simulation's long-term stories and give the player new ways to
play, while keeping performance and save compatibility. Every item is labelled **done** (built, wired in and
tested), **partial** (what exists is listed), **not attempted**, or **untested on hardware** where it needs a
real device. Headless numbers come from Chromium with SwiftShader (no GPU) and are claims to check on the Surface.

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
