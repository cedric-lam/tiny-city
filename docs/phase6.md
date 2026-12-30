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
