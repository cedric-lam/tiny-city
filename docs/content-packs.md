# Content packs

A content pack is one JSON file (at most 200,000 bytes) that adds items and neighbour chat lines. Load it in
**⚙ Settings → Content packs**. Packs are data only: nothing in them runs as code, and all text is shown as plain
text. A pack with any problem is refused as a whole, with a list of errors naming the JSON path (for example
`pack.items[2].price: whole number 1 to 100000`). Loaded packs are kept in this browser and can be removed.

Example: [`example-pack.json`](example-pack.json).

## Fields

| Field | Type | Rules |
|---|---|---|
| `format` | text | must be `"tiny-city-pack"` |
| `version` | number | must be `1` |
| `id` | text | `a-z`, `0-9`, `_`, starts with a letter, max 32. Item ids become `<pack id>.<item id>` |
| `name` | text | 1–60 characters |
| `author` | text, optional | 1–60 characters |
| `items` | list, optional | at most 200 |
| `dialogue` | list of text, optional | at most 300 lines, 1–140 characters each |

Item fields:

| Field | Type | Rules |
|---|---|---|
| `id` | text | as pack id; unique in the pack |
| `kind` | text | `furniture`, `clothing`, `food`, `fish`, `insect`, `fossil` or `art` |
| `name` | text | 1–40 characters (shown as written; not translated) |
| `price` | number | whole number 1–100,000 |
| `seasons` | list, optional | `spring`, `summer`, `autumn`, `winter` (fish and insects: when they can be caught) |
| `night` | true/false, optional | only caught at night |
| `deco` | number, optional | furniture only, 0–20 decoration points |
| `museum` | true/false, optional | the museum accepts it |

Unknown fields, control characters, wrong types or out-of-range numbers reject the pack.

## Not in version 1

Buildings, residents, events and clothing looks need models, schedules or art; they are not part of pack
version 1. The validator is written so these can be added as new optional lists in a version 2.

## Format 2 (phase 3): versions and dependencies

Set `"version": 2` to use three more optional fields:

| Field | Meaning |
|---|---|
| `packVersion` | Your pack's own version, like `"1.2.0"` (three numbers). Format 1 packs count as `1.0.0`. |
| `requires` | Up to 10 packs this one needs: `[{ "id": "base_pack", "min": "1.1.0" }]`. `min` defaults to `1.0.0`. |
| `minGame` | The lowest game pack level that works (this game is level 2). |

The game installs any valid pack, but uses one only when its `minGame` is met and every pack it needs is installed, at least `min`, and usable itself. Settings → Content packs shows the reason next to a pack that is not in use: game too old, missing pack, pack too old, or a loop of packs needing each other. Format 1 packs load as before. A pack from a newer format is refused with "made for a newer Tiny City".

The **pack editor** (Settings → Content packs → New pack, or Edit on an installed pack) builds the same JSON in a form, checks it live with these rules, and can install it or download it.

## Format 3 (phase 4, Y): building looks, radio lines, outfit colours, furniture glyphs
Set `"version": 3`. Everything from format 2 still applies. All of it is data and is checked field by field;
nothing is run as code, and text is always shown as text.
- `looks` (up to 40): `{ "id", "name", "base": "home" | "shop" | "office", "floors": 1–8, "walls", "roof",
  "trim": "#rrggbb", "roofStyle": "flat" | "gable" | "hip", "awning": "#rrggbb" | null, "sign": "#rrggbb" | null }`.
  You paint a look onto a building of the same base in the Creator studio. The anime look draws it; the classic
  look keeps the usual model.
- `radio` (up to 100 lines of up to 140 characters): the town radio reads one an hour.
- Items: `"colour": "#rrggbb"` on clothing (the player's outfit colour) and `"glyph"` on furniture. The glyph is
  one of 20 allowed pictures (listed in `GLYPHS` in `src/game/content-pack.ts`) shown in the home sheet.
- Packs and campaigns also travel as share codes (`TCP1.…` and `TCC1.…`).

## Checking a file (phase 5, AE)
**Creator studio → Check a file** reads a pack, scenario, blueprint (or district kit) or campaign, pasted or
opened. It says whether the game would load it. If not, it lists each problem with its line, its place in the
file (for example `items[3].price`), what is expected and the value found there, in English, 繁體中文 or 日本語.
The same validators decide as when loading, so the checker and the game always agree (tested on 800 damaged
files).
- A field named like code (`script`, `onload`, `eval`, …) refuses a pack, with its own explanation. In a scenario,
  blueprint or campaign, unknown fields are skipped, and the checker says so.
- Text that looks like HTML or script is allowed but noted. It is only ever shown as plain text (`textContent`),
  never as HTML, and never run.
- Pack errors in Settings use the same explanations.

Per-building customs (colours, roof, floors, awning, sign board and up to 12 characters of sign words) are kept in
the save, not in packs. Pack building looks cannot carry sign words.
