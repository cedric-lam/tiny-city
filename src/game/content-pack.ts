// Content packs (phase 2, H1–H2): JSON files that add items (furniture, clothing, food, fish, insects, fossils,
// art) and neighbour chat lines. Data only: nothing in a pack is ever run as code, and its text is always shown
// as text (never HTML). Every field is checked; anything unknown, too big or malformed rejects the whole pack with
// a list of errors that name the JSON path. Format documented in docs/content-packs.md.
import type { ItemKind, ItemSpec } from "./life";
import type { Season } from "./calendar";

export const PACK_FORMAT = "tiny-city-pack";
/** Newest pack format this game reads. Format 2 (phase 3) adds packVersion, requires and minGame; format 3
 *  (phase 4, Y) adds building looks, radio lines, outfit colours and furniture glyphs. */
export const PACK_VERSION = 3;
/** The game's pack API level; a pack can ask for at least this with minGame. */
export const GAME_PACK_API = 3;
const COLOUR = /^#[0-9a-fA-F]{6}$/;
/** Furniture glyphs a pack may use (one of these, shown in the home sheet). */
export const GLYPHS = ["🪑", "🛋", "🛏", "🪴", "🌵", "🌸", "🏮", "📚", "🖼", "🎎", "🧸", "🎸", "🎹", "🕰", "🪞", "🧺", "🍵", "🎏", "🪁", "⛩"] as const;
export const LOOK_BASES = ["home", "shop", "office"] as const;
export type LookBase = (typeof LOOK_BASES)[number];
export const ROOF_STYLES = ["flat", "gable", "hip"] as const;
export type RoofStyle = (typeof ROOF_STYLES)[number];
const MAX_LOOKS = 40;
const MAX_RADIO = 100;

/** A building look (format 3): a parametric facade a player can paint onto a building of the same base. */
export interface BuildingLook {
  id: string;
  name: string;
  base: LookBase;
  floors: number;
  walls: string;
  roof: string;
  trim: string;
  roofStyle: RoofStyle;
  awning: string | null;
  sign: string | null;
  /** Phase 5, AE: words on the sign board (per-building customs only; packs cannot set it). */
  text?: string;
}
const SEMVER = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/;
export const PACK_MAX_BYTES = 200_000;
const MAX_ITEMS = 200;
const MAX_LINES = 300;
const ID = /^[a-z][a-z0-9_]{0,31}$/;
const KINDS: ItemKind[] = ["furniture", "clothing", "food", "fish", "insect", "fossil", "art"];
const SEASONS: Season[] = ["spring", "summer", "autumn", "winter"];

export interface PackRequirement {
  id: string;
  /** Lowest version of that pack that works ("1.2.0"). */
  min: string;
}

export interface ContentPack {
  id: string;
  name: string;
  author?: string;
  /** The pack's own version (format 2; "1.0.0" for format 1). */
  packVersion: string;
  requires: PackRequirement[];
  minGame: number;
  items: ItemSpec[];
  /** Extra chat lines neighbours may say. */
  dialogue: string[];
  /** Format 3. */
  looks: BuildingLook[];
  radio: string[];
}

export type PackResult = { ok: true; pack: ContentPack } | { ok: false; errors: string[] };

/** Plain text: no control characters, bounded length. */
function text(v: unknown, path: string, max: number, errors: string[], optional = false): string | undefined {
  if (v === undefined && optional) return undefined;
  if (typeof v !== "string") {
    errors.push(`${path}: must be text`);
    return undefined;
  }
  if (v.length === 0 || v.length > max) errors.push(`${path}: must be 1 to ${max} characters`);
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\u2028\u2029]/.test(v)) errors.push(`${path}: contains control characters`);
  return v;
}

function onlyKeys(o: Record<string, unknown>, allowed: string[], path: string, errors: string[]): void {
  for (const k of Object.keys(o)) if (!allowed.includes(k)) errors.push(`${path}.${k}: unknown field`);
}

/** Validate a pack from its JSON text. Never throws. */
export function parsePack(json: string): PackResult {
  if (typeof json !== "string") return { ok: false, errors: ["pack: not text"] };
  if (json.length > PACK_MAX_BYTES) return { ok: false, errors: [`pack: larger than ${PACK_MAX_BYTES} bytes`] };
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, errors: ["pack: not valid JSON"] };
  }
  return validatePack(raw);
}

export function validatePack(raw: unknown): PackResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, errors: ["pack: must be a JSON object"] };
  const o = raw as Record<string, unknown>;
  onlyKeys(o, ["format", "version", "id", "name", "author", "items", "dialogue", "packVersion", "requires", "minGame", "looks", "radio"], "pack", errors);
  if (o.format !== PACK_FORMAT) errors.push(`pack.format: must be "${PACK_FORMAT}"`);
  if (o.version !== 1 && o.version !== 2 && o.version !== 3) errors.push(o.version !== undefined && typeof o.version === "number" && o.version > PACK_VERSION ? `pack.version: made for a newer Tiny City (format ${o.version})` : "pack.version: must be 1, 2 or 3");
  const v2 = o.version === 2 || o.version === 3, v3 = o.version === 3;
  if (!v2) for (const k of ["packVersion", "requires", "minGame"]) if (o[k] !== undefined) errors.push(`pack.${k}: needs version 2`);
  if (!v3) for (const k of ["looks", "radio"]) if (o[k] !== undefined) errors.push(`pack.${k}: needs version 3`);
  let packVersion = "1.0.0";
  if (o.packVersion !== undefined) {
    if (typeof o.packVersion !== "string" || !SEMVER.test(o.packVersion)) errors.push("pack.packVersion: like 1.2.0");
    else packVersion = o.packVersion;
  }
  let minGame = 1;
  if (o.minGame !== undefined) {
    if (!Number.isInteger(o.minGame) || (o.minGame as number) < 1 || (o.minGame as number) > 99) errors.push("pack.minGame: whole number 1 to 99");
    else minGame = o.minGame as number;
  }
  const requires: PackRequirement[] = [];
  if (o.requires !== undefined) {
    if (!Array.isArray(o.requires) || o.requires.length > 10) errors.push("pack.requires: list of at most 10");
    else
      o.requires.forEach((r, i) => {
        const p = `pack.requires[${i}]`;
        const x = r as Record<string, unknown>;
        if (!x || typeof x !== "object" || Array.isArray(x)) return errors.push(`${p}: must be an object`);
        onlyKeys(x, ["id", "min"], p, errors);
        if (typeof x.id !== "string" || !ID.test(x.id)) errors.push(`${p}.id: a pack id`);
        const min = x.min === undefined ? "1.0.0" : x.min;
        if (typeof min !== "string" || !SEMVER.test(min)) errors.push(`${p}.min: like 1.0.0`);
        if (typeof x.id === "string" && ID.test(x.id) && typeof min === "string" && SEMVER.test(min)) requires.push({ id: x.id, min });
      });
  }
  const id = typeof o.id === "string" && ID.test(o.id) ? o.id : (errors.push("pack.id: lower-case letters, digits and _ (max 32), starting with a letter"), "");
  const name = text(o.name, "pack.name", 60, errors) ?? "";
  const author = text(o.author, "pack.author", 60, errors, true);
  const items: ItemSpec[] = [];
  if (o.items !== undefined) {
    if (!Array.isArray(o.items)) errors.push("pack.items: must be a list");
    else {
      if (o.items.length > MAX_ITEMS) errors.push(`pack.items: at most ${MAX_ITEMS}`);
      const seen = new Set<string>();
      o.items.slice(0, MAX_ITEMS).forEach((it, i) => {
        const p = `pack.items[${i}]`;
        if (!it || typeof it !== "object" || Array.isArray(it)) return errors.push(`${p}: must be an object`);
        const x = it as Record<string, unknown>;
        onlyKeys(x, ["id", "kind", "name", "price", "seasons", "night", "deco", "museum", "colour", "glyph"], p, errors);
        if (!v3 && (x.colour !== undefined || x.glyph !== undefined)) errors.push(`${p}: colour and glyph need version 3`);
        if (x.colour !== undefined && (typeof x.colour !== "string" || !COLOUR.test(x.colour) || x.kind !== "clothing")) errors.push(`${p}.colour: like #3a6ad8, clothing only`);
        if (x.glyph !== undefined && (!GLYPHS.includes(x.glyph as (typeof GLYPHS)[number]) || x.kind !== "furniture")) errors.push(`${p}.glyph: one of the furniture glyphs, furniture only`);
        if (typeof x.id !== "string" || !ID.test(x.id)) errors.push(`${p}.id: lower-case letters, digits and _ (max 32)`);
        else if (seen.has(x.id)) errors.push(`${p}.id: duplicate "${x.id}"`);
        else seen.add(x.id);
        if (!KINDS.includes(x.kind as ItemKind)) errors.push(`${p}.kind: one of ${KINDS.join(", ")}`);
        const nm = text(x.name, `${p}.name`, 40, errors);
        if (typeof x.price !== "number" || !Number.isInteger(x.price) || x.price < 1 || x.price > 100000) errors.push(`${p}.price: whole number 1 to 100000`);
        if (x.seasons !== undefined && (!Array.isArray(x.seasons) || x.seasons.length === 0 || !x.seasons.every((s) => SEASONS.includes(s as Season)))) errors.push(`${p}.seasons: list of ${SEASONS.join(", ")}`);
        if (x.night !== undefined && typeof x.night !== "boolean") errors.push(`${p}.night: true or false`);
        if (x.museum !== undefined && typeof x.museum !== "boolean") errors.push(`${p}.museum: true or false`);
        if (x.deco !== undefined && (typeof x.deco !== "number" || !Number.isInteger(x.deco) || x.deco < 0 || x.deco > 20)) errors.push(`${p}.deco: whole number 0 to 20`);
        if (x.deco !== undefined && x.kind !== "furniture") errors.push(`${p}.deco: only for furniture`);
        if (typeof x.id === "string" && nm && KINDS.includes(x.kind as ItemKind)) {
          items.push({
            // Namespaced so packs never replace built-in items or each other.
            id: `${id}.${x.id}`,
            kind: x.kind as ItemKind,
            name: nm,
            price: x.price as number,
            seasons: x.seasons as Season[] | undefined,
            night: x.night as boolean | undefined,
            deco: x.deco as number | undefined,
            museum: x.museum as boolean | undefined,
            ...(typeof x.colour === "string" && COLOUR.test(x.colour) ? { colour: x.colour.toLowerCase() } : {}),
            ...(GLYPHS.includes(x.glyph as (typeof GLYPHS)[number]) ? { glyph: x.glyph as string } : {}),
          });
        }
      });
    }
  }
  const dialogue: string[] = [];
  if (o.dialogue !== undefined) {
    if (!Array.isArray(o.dialogue)) errors.push("pack.dialogue: must be a list of text");
    else {
      if (o.dialogue.length > MAX_LINES) errors.push(`pack.dialogue: at most ${MAX_LINES}`);
      o.dialogue.slice(0, MAX_LINES).forEach((l, i) => {
        const v = text(l, `pack.dialogue[${i}]`, 140, errors);
        if (v) dialogue.push(v);
      });
    }
  }
  const looks: BuildingLook[] = [];
  if (o.looks !== undefined) {
    if (!Array.isArray(o.looks) || o.looks.length > MAX_LOOKS) errors.push(`pack.looks: list of at most ${MAX_LOOKS}`);
    else {
      const seen = new Set<string>();
      o.looks.forEach((lk, i) => {
        const p = `pack.looks[${i}]`;
        if (!lk || typeof lk !== "object" || Array.isArray(lk)) return errors.push(`${p}: must be an object`);
        const x = lk as Record<string, unknown>;
        onlyKeys(x, ["id", "name", "base", "floors", "walls", "roof", "trim", "roofStyle", "awning", "sign"], p, errors);
        if (typeof x.id !== "string" || !ID.test(x.id)) errors.push(`${p}.id: lower-case letters, digits and _ (max 32)`);
        else if (seen.has(x.id)) errors.push(`${p}.id: duplicate "${x.id}"`);
        else seen.add(x.id);
        const nm = text(x.name, `${p}.name`, 40, errors);
        if (!LOOK_BASES.includes(x.base as LookBase)) errors.push(`${p}.base: one of ${LOOK_BASES.join(", ")}`);
        if (!Number.isInteger(x.floors) || (x.floors as number) < 1 || (x.floors as number) > 8) errors.push(`${p}.floors: whole number 1 to 8`);
        for (const k of ["walls", "roof", "trim"]) if (typeof x[k] !== "string" || !COLOUR.test(x[k] as string)) errors.push(`${p}.${k}: a colour like #d8c8a8`);
        for (const k of ["awning", "sign"]) if (x[k] !== undefined && x[k] !== null && (typeof x[k] !== "string" || !COLOUR.test(x[k] as string))) errors.push(`${p}.${k}: a colour or null`);
        if (!ROOF_STYLES.includes(x.roofStyle as RoofStyle)) errors.push(`${p}.roofStyle: one of ${ROOF_STYLES.join(", ")}`);
        if (typeof x.id === "string" && ID.test(x.id) && nm && LOOK_BASES.includes(x.base as LookBase) && ROOF_STYLES.includes(x.roofStyle as RoofStyle) && Number.isInteger(x.floors) && ["walls", "roof", "trim"].every((k) => typeof x[k] === "string" && COLOUR.test(x[k] as string)))
          looks.push({ id: `${id}.${x.id}`, name: nm, base: x.base as LookBase, floors: Math.min(8, Math.max(1, x.floors as number)), walls: (x.walls as string).toLowerCase(), roof: (x.roof as string).toLowerCase(), trim: (x.trim as string).toLowerCase(), roofStyle: x.roofStyle as RoofStyle, awning: typeof x.awning === "string" && COLOUR.test(x.awning) ? x.awning.toLowerCase() : null, sign: typeof x.sign === "string" && COLOUR.test(x.sign) ? x.sign.toLowerCase() : null });
      });
    }
  }
  const radio: string[] = [];
  if (o.radio !== undefined) {
    if (!Array.isArray(o.radio) || o.radio.length > MAX_RADIO) errors.push(`pack.radio: list of at most ${MAX_RADIO} lines`);
    else o.radio.forEach((l, i) => {
      const v = text(l, `pack.radio[${i}]`, 140, errors);
      if (v) radio.push(v);
    });
  }
  if (errors.length) return { ok: false, errors: errors.slice(0, 50) };
  if (requires.some((r) => r.id === id)) return { ok: false, errors: ["pack.requires: a pack cannot require itself"] };
  return { ok: true, pack: { id, name, author, items, dialogue, packVersion, requires, minGame, looks, radio } };
}

/** -1, 0 or 1. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) < (pb[i] ?? 0) ? -1 : 1;
  return 0;
}

export interface PackProblem {
  id: string;
  /** i18n-friendly code and values. */
  reason: "game" | "missing" | "old" | "cycle";
  vars: Record<string, string | number>;
}

/**
 * Which installed packs can be used: their game level is met and every pack they require is installed, new
 * enough and usable itself (repeated until stable, so a chain fails as a whole). Packs that require each other
 * in a loop are all refused. Order: dependencies first.
 */
export function resolvePacks(packs: ContentPack[], gameApi = GAME_PACK_API): { active: ContentPack[]; problems: PackProblem[] } {
  const problems: PackProblem[] = [];
  let ok = packs.filter((p) => {
    if (p.minGame > gameApi) {
      problems.push({ id: p.id, reason: "game", vars: { need: p.minGame, have: gameApi } });
      return false;
    }
    return true;
  });
  for (let changed = true; changed; ) {
    changed = false;
    for (const p of [...ok]) {
      for (const r of p.requires) {
        const dep = ok.find((x) => x.id === r.id);
        const installed = packs.find((x) => x.id === r.id);
        if (!dep || compareVersions(dep.packVersion, r.min) < 0) {
          problems.push(
            !installed
              ? { id: p.id, reason: "missing", vars: { dep: r.id, min: r.min } }
              : compareVersions(installed.packVersion, r.min) < 0
                ? { id: p.id, reason: "old", vars: { dep: r.id, min: r.min, have: installed.packVersion } }
                : { id: p.id, reason: "missing", vars: { dep: r.id, min: r.min } },
          );
          ok = ok.filter((x) => x !== p);
          changed = true;
          break;
        }
      }
    }
  }
  // Order by dependencies; packs in a loop (and packs that need them) are refused. 1 visiting, 2 done, 3 refused.
  const ordered: ContentPack[] = [];
  const state = new Map<string, number>();
  const visit = (p: ContentPack): boolean => {
    const st = state.get(p.id);
    if (st === 2) return true;
    if (st === 1 || st === 3) return false;
    state.set(p.id, 1);
    for (const r of p.requires) {
      const d = ok.find((x) => x.id === r.id);
      if (d && !visit(d)) {
        state.set(p.id, 3);
        problems.push({ id: p.id, reason: "cycle", vars: {} });
        return false;
      }
    }
    state.set(p.id, 2);
    ordered.push(p);
    return true;
  };
  for (const p of ok) visit(p);
  return { active: ordered, problems };
}
