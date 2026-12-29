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
