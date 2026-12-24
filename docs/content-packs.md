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
