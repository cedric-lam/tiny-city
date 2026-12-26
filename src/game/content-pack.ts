// Content packs (phase 2, H1–H2): JSON files that add items (furniture, clothing, food, fish, insects, fossils,
// art) and neighbour chat lines. Data only: nothing in a pack is ever run as code, and its text is always shown
// as text (never HTML). Every field is checked; anything unknown, too big or malformed rejects the whole pack with
// a list of errors that name the JSON path. Format documented in docs/content-packs.md.
import type { ItemKind, ItemSpec } from "./life";
import type { Season } from "./calendar";

export const PACK_FORMAT = "tiny-city-pack";
/** Newest pack format this game reads. Format 2 (phase 3) adds packVersion, requires and minGame. */
export const PACK_VERSION = 2;
/** The game's pack API level; a pack can ask for at least this with minGame. */
export const GAME_PACK_API = 2;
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
  onlyKeys(o, ["format", "version", "id", "name", "author", "items", "dialogue", "packVersion", "requires", "minGame"], "pack", errors);
  if (o.format !== PACK_FORMAT) errors.push(`pack.format: must be "${PACK_FORMAT}"`);
  if (o.version !== 1 && o.version !== 2) errors.push(o.version !== undefined && typeof o.version === "number" && o.version > PACK_VERSION ? `pack.version: made for a newer Tiny City (format ${o.version})` : "pack.version: must be 1 or 2");
  const v2 = o.version === 2;
  if (!v2) for (const k of ["packVersion", "requires", "minGame"]) if (o[k] !== undefined) errors.push(`pack.${k}: needs version 2`);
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
        onlyKeys(x, ["id", "kind", "name", "price", "seasons", "night", "deco", "museum"], p, errors);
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
  if (errors.length) return { ok: false, errors: errors.slice(0, 50) };
  if (requires.some((r) => r.id === id)) return { ok: false, errors: ["pack.requires: a pack cannot require itself"] };
  return { ok: true, pack: { id, name, author, items, dialogue, packVersion, requires, minGame } };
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
