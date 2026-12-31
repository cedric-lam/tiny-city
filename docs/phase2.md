# Phase 2: measurements, status and Surface checklist

All numbers are headless (Chromium with SwiftShader, no GPU, 1504×1003 for performance, 1000×667 for motion) on
the auto-grown demo city (4,201 buildings, 29,293 residents, 600 cars, 1,200 walkers shown). They are claims:
fps can only be measured on the Surface.

## Performance (anime city)

| View (Balanced) | Ordinary frame | Sun-step frame (1 shadow map, about every 0.75 s at 1×) | Casters change (2 maps) | CPU `update` |
|---|---|---|---|---|
| Default, day 14:00 | 130 calls / 1,011k | 147 / 1,290k | 164 / 1,569k | 0.8 ms |
| Default, dusk 18:12 | 133 / 1,017k | no redraw (dusk hold) | 173 / 1,665k | 0.9 ms |
| Default, night 22:00 | 133 / 1,017k | 152 / 1,332k | 171 / 1,647k | 0.9 ms |
| Closer, day | 117 / 964k | 134 / 1,243k | 151 / 1,522k | 0.7 ms |
| Closer, dusk | 120 / 970k | no redraw | 160 / 1,618k | 0.7 ms |
| Closer, night | 120 / 970k | 139 / 1,285k | 158 / 1,600k | 0.7 ms |

- Shadow cost on Balanced: one pass of about 280k triangles (24 caster groups, 376k simple-model triangles inside
  the light's box) on sun-step frames; none on most frames; two passes when the casters change (every 10 tiles of
  panning, or when a building nearby is placed or removed).
- Low, default day: 105 calls / 761k (no shadows, shorter draw distance, no outlines far away).
  High, default day: 186 calls / 1,378k on ordinary frames (4096 map, 60-tile shadow area).
- Classic look (fallback), Balanced, default day: 60 calls / 545k.
- Simulation recompute: about 12 ms for the full city, at most once per in-game hour or twice a second while the
  city changes. Its share of a frame is shown as "sim" in the Performance panel.

## Shadow motion (anime city, Balanced, 120 frames)

Same metric as rounds 4 and 5 (`.tools/cdusk.mjs`): **tick** = a frame where more than 20 pixels change by 3/255 or
more; **ghost** = largest area halfway through a shadow step that differs by 8/255 from both its start and end
(a doubled edge).

| Time | Default 1× still | Default 1× slow pan | Closer 1× still | Closer 1× slow pan | Default 4× worst frame | Closer 4× worst frame |
|---|---|---|---|---|---|---|
| 09:00 | 0 ticks | 0 ppm | 0 | 0 | 120 ppm (4/255) | 202 ppm (4/255) |
| 14:00 | 0 | 0 | 0 | 0 | 401 (6) | 573 (5) |
| 16:30 | 0 | 0 | 0 | 0 | 364 (5) | 641 (5) |
| 17:00 | 0 | 0 | 0 | 0 | 77 (5) | 79 (3) |
| 18:00 | 0 | 0 | 0 | 0 | 424 (6) | 409 (6) |
| 18:18 (fading out) | 0 | 0 | 0 | 0 | 67 (3) | 34 (3) |
| 18:30 (hold) | 0 | 0 | 0 | 0 | 202 (4) | 253 (3) |
| 19:00 (hold) | 0 | 0 | 0 | 0 | 4/255 wall fade* | 4/255 wall fade* |
| 19:24 (fading in) | 0 | 0 | 0 | 0 | 0 | 0 |

At 4× every frame changes a little because shadows really move four times faster; no frame jumps above its
neighbours by more than 6/255, as in round 5. *19:00 at 4×: the light swings to the night direction, so lit walls
fade (one frame of 5–11 % of the screen at 4–5/255); the same happens with cast shadows switched off.

Two full-city problems were found by this metric and fixed before measuring: simple versions of chunk groups
appeared one by one while the camera watched (built now on every city change), and detailed chunks swapped in
mid-view (now built ahead of need, with distance hysteresis).

The prototype district renders the same as round 5 except its signs, which are sharper (sign atlas 2048 px).

## Screenshots

`docs/phase2/`: `city-default-{day,dusk,night}.png`, `city-closer-{day,dusk,night}.png`, `wx-snow.png`,
`wx-rain.png`, `wx-autumn.png`, `wx-fireworks.png`, `dash-en.png` (report), `life-en.png`, `lang-zh-Hant.png`.

## Status by section

Legend: **done** (built and tested), **partial** (what exists is listed), **not done**.

| | Status | Notes |
|---|---|---|
| A1–A3 anime full city, fallback, stable shadows | done | measured above |
| A4 districts | partial | 8 district styles (palettes, shop kinds, heights). School/public and station districts come from the new service buildings, not from the map. |
| A5 archetypes and street dressing | partial | houses, walk-ups, mansions, glass offices, shops with signs, konbini, civic, services, station, bus stop, plaza, parks. No new street props along roads (lamps and crossings are the classic ones). |
| A6 performance | done (headless) | Surface fps to be confirmed |
| A7 saves | done | v2 with migration from v1 |
| B1 tools | partial | roads, bridges, services, parks, plazas, trees, bus stops, station. No zoning, paths, rail, lamps or benches as tools. |
| B2 edit | partial | undo/redo, move, copy. No multi-select, blueprints or stamps. |
| B3 generation with controls and preview | not done | auto-grow only |
| B4 scenario editor | not done | city file export/import exists |
| C1–C3 simulation, budget, policies, milestones | done | |
| C4 transport simulation | partial | bus stop and station coverage only; no routes, buses, trains, cycling, congestion |
| C5 gentle incidents | done | |
| C6 news, dashboard, districts, chart | done | no radio |
| D1 weather, seasons, test controls | done | anime look only |
| D2 residents | partial | names, personalities, homes, friendship, chats, gifts, moving in/out with homes; no schedules, jobs, families, dialogue trees |
| D3 pets and wildlife, D4 ambient animation | not done | |
| E1 character and walk camera | not done | |
| E2 player home | partial | furniture in the home with a decoration score, storage, outfits; no interior view or placement |
| E3 money, E4 shop, E5 museum | done | rotating stock, buy/sell, bank, loan, collections |
| E6 activities | partial | fishing, bug catching (fossils sometimes); no gardening, cooking, crafting, photography, delivery, jobs |
| E7 quests | partial | three daily goals with rewards, milestones; no mail, achievements or main story |
| F1–F2 calendar, events, jump to date | partial | 10 events with news, shop boosts and fireworks; no stalls, event NPCs or photo spots |
| F3 tours, timelapse, photo mode | not done | |
| G1 onboarding, minimap, search, bookmarks | not done | |
| G2 saves | partial | autosave, export/import file, reset confirmation; no save slots |
| G3 languages | done | en, zh-Hant, ja; key-completeness test |
| G4 accessibility | partial | text size, reduce motion, reduce flashing, visible focus, values written next to every bar, patterns on low bars; no full keyboard navigation of the map tools, no captions (no audio yet) |
| G5 audio | not done | |
| H1–H3 content packs, share file | done | packs v1 cover items and chat lines only |
| I1 profiler | partial | fps, CPU, worst frame, draw calls, triangles, shadow passes, sim ms, memory, preset; adaptive quality not built |
| I2 stress, I3 screenshot regression | partial | full-city perf and motion scripts in `.tools/` (outside the repo), not automated in CI |
| I4 tests | done | 55 unit tests; headless input check 10/10 |
| I5 Pages workflow | done | manual only |
| I6 docs | done | this file, README, content-packs.md |

## Known limitations and not done

- Weather, seasons, snow and fireworks appear only in the anime look.
- Shadows are cast by buildings only (trees, cars and trains do not cast), as in rounds 4–5.
- From 18:27 to 19:21 there are no cast shadows (round-5 dusk hold).
- Districts follow the existing map; there is no zoning tool yet.
- The emoji on some buttons depend on the system font (fine on Windows).
- Pack items are shown with their pack name in every language.

## Surface acceptance checklist

1. `git pull`, `npm install`, `npm run dev`, open http://localhost:5173.
2. Press **Auto-grow city**. Wait until it says it finished. Note fps in Performance (Balanced, default view):
   target 50+.
3. Zoom in to street level and pan slowly around Downtown and Old Town: buildings must not pop in or change
   detail in front of you.
4. Record video at 1× with the camera still and with a slow pan at about 09:00, 14:00, 16:30, 17:00, 18:00,
   18:30 and 19:00 (Settings: leave weather on "Follow the calendar"). Look for shadow ticks or doubled edges.
5. Same at 4×.
6. Switch **City look** to classic and back: both work, the city is the same.
7. Settings → Weather: Rain, Snow, then Season: Autumn. Jump to event: Fireworks night (sets 20:30).
8. Open 📊 Report: change tax, try a policy, check the news. Place a school next to houses and watch coverage.
9. Place and undo (Ctrl+Z) a few buildings; move one with M.
10. Open 🧺 My life: fish, buy something, chat with a neighbour, donate to the museum.
11. Switch language to 繁體中文 and 日本語: every panel follows.
12. Settings → Export city file, then New, then Import it back.
13. Reload the page: city, money, bag, language and settings are kept.
14. The anime prototype district (🌸 button) still looks like round 5.
