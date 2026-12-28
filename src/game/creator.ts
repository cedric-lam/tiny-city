// Creator tools in the game (phase 4, Y1): building looks from packs painted onto buildings, and pack radio
// lines. The looks themselves live in packs (data only, validated by content-pack.ts); this keeps which
// building wears which look, by position, in `ext.creator`. A look fits buildings of its base: homes, shops,
// or offices. The anime look draws them; the classic look keeps the usual model.
import { CATALOG, type BuildingKind } from "./catalog";
import type { City } from "./city";
import type { BuildingLook, LookBase } from "./content-pack";
import type { GameSystem } from "./game";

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

  /** The look a building wears (and its index in `looks`), if its look is still installed and fits. */
  lookFor(b: { kind: BuildingKind; x: number; z: number }): { look: BuildingLook; index: number } | null {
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
    this.revision++;
    return { ok: true, message: `Look applied: ${l.name}.` };
  }

  private lastDay = -1;

  /** Once a day: forget looks of buildings that are gone. */
  update(day: number): void {
    if (day === this.lastDay) return;
    this.lastDay = day;
    if (this.applied.size) this.tidy();
  }

  /** Drop looks of buildings that are gone. */
  tidy(): void {
    let n = 0;
    for (const k of [...this.applied.keys()]) {
      const [x, z] = k.split(",").map(Number);
      const b = this.city.buildingAt(x, z);
      if (!b || b.x !== x || b.z !== z) {
        this.applied.delete(k);
        n++;
      }
    }
    if (n) this.revision++;
  }

  save(): unknown {
    return { applied: [...this.applied.entries()] };
  }

  load(data: unknown): void {
    this.reset();
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object" || !Array.isArray(d.applied)) return;
    for (const e of (d.applied as unknown[]).slice(0, 20000)) {
      if (!Array.isArray(e) || typeof e[0] !== "string" || typeof e[1] !== "string" || !/^\d{1,4},\d{1,4}$/.test(e[0]) || !/^[a-z][a-z0-9_]{0,31}\.[a-z][a-z0-9_]{0,31}$/.test(e[1])) continue;
      this.applied.set(e[0], e[1]);
    }
    this.revision++;
  }

  reset(): void {
    this.applied.clear();
    this.revision++;
  }
}
