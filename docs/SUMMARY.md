# Tiny City: project summary

> **繁體中文摘要**：Tiny City 是一個在瀏覽器運行的 3D 城市建設遊戲，採用日本動畫風格，並加入悠閒的生活玩法：
> 釣魚、園藝、交朋友、經營小店、看四季與節慶。遊戲沒有失敗狀態，所有資料都保存在瀏覽器中，沒有帳戶、伺服器或
> 付費。專案以 TypeScript、Three.js 和 Vite 製作，經歷了六個開發階段，介面有英文、繁體中文和日文。最終狀態有
> 398 個自動測試通過。所有效能數字均為無頭瀏覽器量度，仍待在 Surface Laptop 4 上實機驗證。分支
> `feat/item-1-foundation` 的 PR #1 保持開啟，未合併、未發佈。

## 1. What Tiny City is
**Concept.** A big, relaxing 3D city builder in a Japanese-anime look, made for Cedric. You build a whole
city and run its budget. Around that sit gentle life systems:
- your own home and garden, fishing, a museum, friends, a pet, careers;
- the seasons and festivals going by.

There is no fail state: a community grant refills the budget every morning. Only the optional Council
challenge can be lost, and then only the challenge ends. Everything saves in the browser: no accounts, no
server, no payments, no outside services. The interface is in English, 繁體中文 and 日本語.

**Tech stack.** TypeScript, Three.js r0.187 and Vite.
- The game logic in `src/game/` is pure, with no Three.js, DOM or `Math.random`.
- `src/render/` draws it: an anime look, plus a lighter classic look as the fallback.
- `src/ui/` holds the panels and sheets.
- Tests run with Vitest, and browser checks with Playwright scripts.
- CI runs on every pull-request push. The GitHub Pages workflow runs only by hand and has never been run.

**How to run it** (Windows PowerShell 5.1, in the `tiny-city` folder, one line at a time):

```powershell
git fetch origin
```
Downloads the latest commits from GitHub.

```powershell
git checkout feat/item-1-foundation
```
Switches to the branch that holds all the work.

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
Starts the game; open http://localhost:5173 in Edge or Chrome, and press Ctrl+C here to stop it.

```powershell
npx vitest run
```
Optional: runs the automatic tests (about a minute).

**Branch and PR.** All work is on `feat/item-1-foundation`. PR #1 into `main` is **open and not merged**, by
instruction. Nothing has been published, and the Pages deploy has never been run.

## 2. What was built
| Phase | What it added | Final commits |
|---|---|---|
| Foundation and anime look | A city at scale, then the anime art-direction gate in three rounds: varied skyline and streets, colour zoning, a painted sky, stable shadows | 18cf177, b61f6e3 |
| Phase 2 (CP0–CP10) | The full anime city with the classic fallback and stable shadows, districts, tools, undo, saves v2 with migration, profiler lines and CI | e78ff95 (CP10) |
| Phase 3 (A–K) | Automatic quality, zoning and demand, paths and rail, multi-select and blueprints, buses and trains, named residents, walking as Cedric, a home interior, pets, activities, events, the city generator, a scenario editor, water and ferries, landmarks, business hours, city services, a story campaign, save slots and damaged-save recovery | c97caab (K) |
| Phase 4 (L–Z) | Hills and walls, per-building lights, utility networks, tours, a sound mixer, gamepad and touch, balance and difficulty, the region with islands, tunnels, port and airport, transit lines and street rules, an economy with careers and your own business, resident lives, home floors, storms, floods, hot springs and the aurora, culture, sport, tourism and media, gentle governance and challenge mode, creator tools and share codes, fuzz tests | 2fe11ab (Z), 35899fe |
| Phase 5 (AA–AH) | A city journal and year in review, scenario format 2 and the Journeys campaign, residents' hobbies, diaries and family trees, seasonal art (blossom, the rainy season, leaf fall, lanterns, photo frames), creator tools 2 (district-kit editor, building customiser, file checker), accessibility (remappable keys, high contrast, colour-safe overlays, screen-reader labels, a guided tour), the Large map under budget, exact save and load | c9f6d9b (AH), 7fe931e |
| Phase 6 (AI–AN) | A living history (eras, mayors, a museum, on this day), neighbourhood characters with festivals and plans, player life 2, transport 2 (cycle lanes, bus priority, ferry timetables, delivery vans, incidents, commute times), nature and climate 2 (river floods, heat and trees, corridors, gardens, recycling, energy choices; no punishment spiral), high streets (loans, grants, succession, chains, tourism seasons) | AI 3e5453c, AJ b179dbc, AK 1192600, AL 7c14118, AM 1392293, AN e834fe9 |
| Phase 6 wrap-up and batches | Final report and Surface checklist; then shuttered empty shops and chain signs, a raised tour camera, softer river floods; closed shops counting no jobs; garden beds, rooftop solar and the pet drawn; a four-year soak; a v1 save migration test; a full performance table; renovations on the house roof and a screenshot check of them | 53e7103; 576eb18, a8d313c, a05e430; 6d135d5, 602ad4d, 529253c, 2e069a8, a7b6d70; 5428fd9, bc0f2b9 |

Details and the status of every item are in `docs/phase2.md` to `docs/phase6.md`.

## 3. The numbers
All are from headless Chromium (SwiftShader, no GPU), so there are **no fps figures**. Sources: the phase 5
and phase 6 reports.
- **Tests**: 398 unit tests pass, 3 skipped (the long balance reports), at 5428fd9; the later commits change
  only docs. This was 281 at the end of phase 4 and 341 at the end of phase 5.
- **QA sweep**: 11 PASS, with **514 named controls** checked in all three languages (at AN; 467 at the end of
  phase 5).
- **Draw calls and triangles** (default view, day):

  | View | Draw calls / triangles |
  |---|---|
  | Balanced, demo city (4,201 buildings) | 126 / 842k (unchanged from phase 5) |
  | Large map (384 × 384) | 136 / 969k |
  | Large map, far view at dusk | 138 / 1,058k (just over the 1.0 M ordinary-frame target) |
  | Low | 95 / 646k |
  | High | 199 / 1,241k (over the 160-call target, as in phase 5) |
  | Classic look | 88 / 440k |

  Render JS is 1.6–3.3 ms a frame.
- **Save size**: 154 KB after three in-game years at the end of phase 5. In the phase 6 soak, with every new
  system on, the 4,200-building city saved 142.4, 166.7, 188.7 and 202.5 KB after years 1 to 4. It reloaded
  every year, with no cost drift (138–149 ms per in-game day) and no climbing heap.
- **Deterministic replay**: 60 days from a seed, saved and loaded half-way and at 13:00, give the same city
  byte for byte. The test caught six save bugs in phase 5 and two in phase 6, all fixed.
- **Damaged saves**: 800 damaged saves in the phase 5 recovery drills; none crashed and 678 were recovered.
  Fuzz at 800 rounds passes. In phase 6 the fuzz run caught a hang on an absurd day count, which is now
  refused.
- **Oldest save**: a v1 save migrates to v3, plays 30 days with every phase 6 system, and saves and reloads
  exactly.

## 4. Honest limits
- **Untested on hardware.** fps, dusk shadows, sound, gamepad, touch and Narrator have only been checked
  headless or with simulated input. Every number above is a claim until it is checked on the Surface Laptop 4.
- **AO (modding and sharing 2) was not attempted**: read-only snapshots, a pack browser inside the game,
  pack dependency checks and a postcard studio. Credits ran out after AN.
- **Renovation roof pieces are misplaced.** All five are drawn in both looks, but the kitchen chimney, bath
  water heater and solar panel float beside the roof of your house. One fix was tried and reverted.
- **The tour camera edge**: in 15 of 4,337 tour frames the view passes through a tower edge (down from 17–21).
- **The classic look has no seasons or weather** (by design it is the lighter fallback).
- **Water does not flow down hills** (partial since phase 4).
- Some phase 6 systems are estimates, not simulations: commute times, the heat map and wildlife corridors.
- AM capped storm repairs, which changed phase 4 behaviour on purpose.

## 5. What remains
- **Surface verification** (the full checklist is in `docs/phase6.md`):
  - fps at day, dusk and night on Balanced, Low, High, the classic look and the Large map;
  - dusk shadows at 4×;
  - sound and captions;
  - gamepad and touch;
  - Narrator and the accessibility settings;
  - the seasonal photo frames;
  - the creator tools;
  - the High streets sheet and the other phase 6 sheets;
  - loading a save made before phase 6.
- **Merge decision**: PR #1 stays open until Cedric has checked the Surface results. Merging and any GitHub
  Pages deploy are his call.
- **Next steps if work resumes**:
  1. AO, modding and sharing 2, built on the phase 4 `resolvePacks` code and the phase 5 photo frames;
  2. place the renovation pieces from the house model's own roof outline;
  3. seasons and weather in the classic look;
  4. then the remaining items on the prioritised list in `docs/phase6.md`.
