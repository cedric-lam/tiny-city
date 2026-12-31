// Creator tools in the game (phase 4, Y1): building looks from packs painted onto buildings, and pack radio
// lines. The looks themselves live in packs (data only, validated by content-pack.ts); this keeps which
// building wears which look, by position, in `ext.creator`. A look fits buildings of its base: homes, shops,
// or offices. The anime look draws them; the classic look keeps the usual model.
// Phase 5, AE: one building's own colours and sign words (the customiser), kept in `ext.creator.custom`.
import { CATALOG, type BuildingKind } from "./catalog";
import type { City } from "./city";
import { ROOF_STYLES, type BuildingLook, type LookBase, type RoofStyle } from "./content-pack";
import type { GameSystem } from "./game";

/** What the customiser sets on one building. */
export interface BuildingCustom {
  floors: number;
  walls: string;
  roof: string;
  trim: string;
  roofStyle: RoofStyle;
  awning: string | null;
  sign: string | null;
  /** Words on the sign board, up to 12 characters (shown only with a sign board). */
  text: string;
}
export const CUSTOM_MAX = 500;
export const SIGN_TEXT_MAX = 12;
const HEX = /^#[0-9a-f]{6}$/;

/** A starting point for the customiser, by base and kind. */
export function defaultCustom(kind: BuildingKind): BuildingCustom {
  const base = baseOf(kind);
  if (base === "office") return { floors: 6, walls: "#dde4ea", roof: "#5a6478", trim: "#f4f6f8", roofStyle: "flat", awning: null, sign: "#2a4a7a", text: "" };
  if (base === "shop") return { floors: 2, walls: "#e8dcc8", roof: "#8e4e3a", trim: "#f4f0e8", roofStyle: "gable", awning: "#d84a3a", sign: "#ffd070", text: "" };
  return { floors: kind === "apartment" ? 4 : 2, walls: "#f2ead8", roof: "#4a5262", trim: "#f4f0e8", roofStyle: kind === "apartment" ? "flat" : "gable", awning: null, sign: null, text: "" };
}

/** Check a custom from the UI or a save; null if anything is wrong. Text is plain: no control characters. */
export function checkCustom(v: unknown): BuildingCustom | null {
  const o = v as Record<string, unknown>;
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  const col = (x: unknown) => (typeof x === "string" && HEX.test(x.toLowerCase()) ? x.toLowerCase() : null);
  const walls = col(o.walls), roof = col(o.roof), trim = col(o.trim);
  if (!walls || !roof || !trim || !Number.isInteger(o.floors) || (o.floors as number) < 1 || (o.floors as number) > 8 || !ROOF_STYLES.includes(o.roofStyle as RoofStyle)) return null;
  if (o.awning !== null && !col(o.awning)) return null;
  if (o.sign !== null && !col(o.sign)) return null;
  // eslint-disable-next-line no-control-regex
  const text = typeof o.text === "string" ? [...o.text.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, "").trim()].slice(0, SIGN_TEXT_MAX).join("") : "";
  return { floors: o.floors as number, walls, roof, trim, roofStyle: o.roofStyle as RoofStyle, awning: col(o.awning), sign: col(o.sign), text };
}

export function baseOf(kind: BuildingKind): LookBase | null {
  const c = CATALOG[kind].category;
  if (kind === "house" || kind === "apartment") return "home";
  if (c === "shops") return "shop";
  if (kind === "office" || kind === "bank") return "office";
  return null;
}

const key = (x: number, z: number) => `${x},${z}`;

export class Creator implements GameSystem {
  readonly id = "creator";
  /** Looks from the active packs (set by the UI when packs load). */
  looks: BuildingLook[] = [];
  /** Radio lines from the active packs. */
  radio: string[] = [];
  /** Building position "x,z" -> look id. */
  applied = new Map<string, string>();
  /** Building position "x,z" -> that building's own look (phase 5, AE). */
  custom = new Map<string, BuildingCustom>();
  private allCache: { rev: number; list: BuildingLook[]; index: Map<string, number> } | null = null;
  /** Bumped whenever looks or their placement change (the view rebuilds). */
  revision = 0;

  constructor(private city: City) {}

  setPacks(looks: BuildingLook[], radio: string[]): void {
    this.looks = looks.slice(0, 200);
    this.radio = radio.slice(0, 500);
    this.revision++;
  }

  look(id: string): BuildingLook | undefined {
    return this.looks.find((l) => l.id === id);
  }

  /** True when any building wears a look or a custom (the view then checks each building). */
  get any(): boolean {
    return this.applied.size > 0 || this.custom.size > 0;
  }

  /** Pack looks, then every custom as a look (ids custom.x_z), in the order the view numbers them. */
  allLooks(): BuildingLook[] {
    return this.all().list;
  }

  private all(): { list: BuildingLook[]; index: Map<string, number> } {
    if (this.allCache?.rev === this.revision) return this.allCache;
    const list = [...this.looks];
    const index = new Map<string, number>();
    for (const [k, c] of this.custom) {
      index.set(k, list.length);
      const base: LookBase = "home";
      list.push({ id: `custom.${k.replace(",", "_")}`, name: c.text || "Custom", base, floors: c.floors, walls: c.walls, roof: c.roof, trim: c.trim, roofStyle: c.roofStyle, awning: c.awning, sign: c.sign, ...(c.text && c.sign ? { text: c.text } : {}) });
    }
    this.allCache = { rev: this.revision, list, index };
    return this.allCache;
  }

  /** A building's own look, if it has one. */
  customFor(x: number, z: number): BuildingCustom | undefined {
    const b = this.city.buildingAt(x, z);
    return b ? this.custom.get(key(b.x, b.z)) : undefined;
  }

  /** Give one home, shop or office its own colours and sign (replacing a painted look). */
  customise(x: number, z: number, spec: unknown): { ok: boolean; message: string } {
    const b = this.city.buildingAt(x, z);
    if (!b || !baseOf(b.kind)) return { ok: false, message: "Click a home, shop or office to customise it." };
    const c = checkCustom(spec);
    if (!c) return { ok: false, message: "Those colours or words cannot be used." };
    const k = key(b.x, b.z);
    if (!this.custom.has(k) && this.custom.size >= CUSTOM_MAX) return { ok: false, message: `At most ${CUSTOM_MAX} buildings can be customised.` };
    this.custom.set(k, c);
    this.applied.delete(k);
    this.revision++;
    return { ok: true, message: "Building customised." };
  }

  uncustomise(x: number, z: number): boolean {
    const b = this.city.buildingAt(x, z);
    if (!b || !this.custom.delete(key(b.x, b.z))) return false;
    this.revision++;
    return true;
  }

  /** The look a building wears (and its index in allLooks), if its look is still installed and fits. */
  lookFor(b: { kind: BuildingKind; x: number; z: number }): { look: BuildingLook; index: number } | null {
    if (this.custom.size) {
      const ci = this.all().index.get(key(b.x, b.z));
      if (ci !== undefined && baseOf(b.kind)) return { look: this.all().list[ci], index: ci };
    }
    const id = this.applied.get(key(b.x, b.z));
    if (!id) return null;
    const index = this.looks.findIndex((l) => l.id === id);
    if (index < 0 || this.looks[index].base !== baseOf(b.kind)) return null;
    return { look: this.looks[index], index };
  }

  apply(x: number, z: number, lookId: string | null): { ok: boolean; message: string } {
    const b = this.city.buildingAt(x, z);
    if (!b) return { ok: false, message: "Click a home, shop or office to give it the look." };
    if (lookId === null) {
      if (!this.applied.delete(key(b.x, b.z))) return { ok: false, message: "That building has its usual look." };
      this.revision++;
      return { ok: true, message: "Back to its usual look." };
    }
    const l = this.look(lookId);
    if (!l) return { ok: false, message: "That look is not installed." };
    const base = baseOf(b.kind);
    if (base !== l.base) return { ok: false, message: `This look is for ${l.base === "home" ? "homes" : l.base === "shop" ? "shops" : "offices"}.` };
    this.applied.set(key(b.x, b.z), l.id);
    this.custom.delete(key(b.x, b.z));
    this.revision++;
    return { ok: true, message: `Look applied: ${l.name}.` };
  }

  private lastDay = -1;

  /** Once a day: forget looks of buildings that are gone. */
  update(day: number): void {
    if (day === this.lastDay) return;
    this.lastDay = day;
    if (this.any) this.tidy();
  }

  /** Drop looks of buildings that are gone. */
  tidy(): void {
    let n = 0;
    for (const map of [this.applied, this.custom] as Map<string, unknown>[])
      for (const k of [...map.keys()]) {
        const [x, z] = k.split(",").map(Number);
        const b = this.city.buildingAt(x, z);
        if (!b || b.x !== x || b.z !== z || (map === this.custom && !baseOf(b.kind))) {
          map.delete(k);
          n++;
        }
      }
    if (n) this.revision++;
  }

  save(): unknown {
    return { applied: [...this.applied.entries()], ...(this.custom.size ? { custom: [...this.custom.entries()] } : {}) };
  }

  load(data: unknown): void {
    this.reset();
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object" || !Array.isArray(d.applied)) return;
    for (const e of (d.applied as unknown[]).slice(0, 20000)) {
      if (!Array.isArray(e) || typeof e[0] !== "string" || typeof e[1] !== "string" || !/^\d{1,4},\d{1,4}$/.test(e[0]) || !/^[a-z][a-z0-9_]{0,31}\.[a-z][a-z0-9_]{0,31}$/.test(e[1])) continue;
      this.applied.set(e[0], e[1]);
    }
    if (Array.isArray(d.custom))
      for (const e of (d.custom as unknown[]).slice(0, CUSTOM_MAX)) {
        if (!Array.isArray(e) || typeof e[0] !== "string" || !/^\d{1,4},\d{1,4}$/.test(e[0])) continue;
        const c = checkCustom(e[1]);
        if (c) this.custom.set(e[0], c);
      }
    this.revision++;
  }

  reset(): void {
    this.applied.clear();
    this.custom.clear();
    this.revision++;
  }
}
