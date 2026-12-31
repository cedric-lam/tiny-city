// City generator section of the Settings sheet (phase 3, E2): seed, map, size, mix, block size and services.
// Generating replaces the current city; the old save is kept as a backup first. A different map seed needs a
// fresh start of the page (the map is made when the game starts), so the choice is stored and the page reloads.
import type { GrowOptions } from "../game/autogrow";
import { SAVE_KEY } from "../game/config";
import type { Game } from "../game/game";
import { el } from "./hud";
import { t, translateMessage, type StringKey } from "./i18n";
import { confirmBox } from "./modal";
import { icon } from "./icons";
import { MAP_SIZES, MAP_STYLES, type MapStyle } from "../game/terrain";

export const PENDING_KEY = "tiny-city.pending-gen";
export const BACKUP_KEY = "tiny-city.save.backup";

export interface PendingGen {
  map: number;
  seed: number;
  opts: GrowOptions;
  /** Phase 4, R: map size and style of the new map. */
  size: number;
  style: MapStyle;
}

const SIZES = { small: 600, town: 1500, city: 4200 } as const;

/** Generator presets (phase 4, N4). */
const GEN_PRESETS: Record<string, { size: "small" | "town" | "city"; mix: NonNullable<GrowOptions["mix"]>; block: "small" | "normal" | "large"; services: boolean }> = {
  village: { size: "small", mix: "homes", block: "large", services: true },
  oldTown: { size: "small", mix: "homes", block: "small", services: true },
  gardenCity: { size: "town", mix: "green", block: "large", services: true },
  downtown: { size: "city", mix: "commerce", block: "normal", services: true },
};
const BLOCKS = { small: 6, normal: 7, large: 9 } as const;

/** Read (and clear) a generator run waiting for the page to restart on a new map. Validated: it is storage. */
export function takePending(): PendingGen | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    localStorage.removeItem(PENDING_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    const int = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 2 ** 31 ? (v as number) : null);
    const map = int(d?.map), seed = int(d?.seed);
    if (map === null || seed === null) return null;
    const o = d.opts ?? {};
    const opts: GrowOptions = {
      maxBuildings: Object.values(SIZES).includes(o.maxBuildings) ? o.maxBuildings : 1500,
      spacing: Object.values(BLOCKS).includes(o.spacing) ? o.spacing : 7,
      mix: ["balanced", "homes", "commerce", "green"].includes(o.mix) ? o.mix : "balanced",
      services: o.services === true,
    };
    const size = (MAP_SIZES as readonly number[]).includes(d.size) ? d.size : 256;
    const style: MapStyle = MAP_STYLES.includes(d.style) ? d.style : "mainland";
    return { map, seed, opts, size, style };
  } catch {
    return null;
  }
}

/** The map seed of the saved city, so the game starts on the right map. */
export function savedMapSeed(fallback: number): number {
  return savedMap(fallback).seed;
}

/** Seed, size and style of the saved city's map (phase 4, R: maps come in three sizes and two styles). */
export function savedMap(fallback: number): { seed: number; size: number; style: MapStyle } {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const d = raw ? JSON.parse(raw) : undefined;
    const s = d?.seed;
    return {
      seed: Number.isInteger(s) && s >= 0 && s < 2 ** 31 ? s : fallback,
      size: (MAP_SIZES as readonly number[]).includes(d?.size) ? d.size : 256,
      style: MAP_STYLES.includes(d?.mapStyle) ? d.mapStyle : "mainland",
    };
  } catch {
    return { seed: fallback, size: 256, style: "mainland" };
  }
}

export function generatorSection(game: Game, done: () => void): () => HTMLElement {
  const state = { mapSize: game.city.size as number, mapStyle: game.city.mapStyle as MapStyle, seed: Math.floor(Math.random() * 1e6), map: game.city.seed, newMap: false, size: "town" as keyof typeof SIZES, block: "normal" as keyof typeof BLOCKS, mix: "balanced" as NonNullable<GrowOptions["mix"]>, services: true };
  const render = (): HTMLElement => {
    const sec = el("section", { id: "generator" });
    sec.append(el("h2", {}, t("gen.title")));
    const row = (label: string, input: HTMLElement) => {
      const l = el("label", { class: "kv" });
      l.append(el("span", {}, label), input);
      sec.append(l);
    };
    const num = (v: number, on: (n: number) => void) => {
      const i = el("input", { type: "number", min: "0", max: "2147483646", step: "1", value: String(v) }) as HTMLInputElement;
      i.addEventListener("change", () => on(Math.max(0, Math.min(2147483646, Math.floor(Number(i.value) || 0)))));
      return i;
    };
    const select = <T extends string>(value: T, options: [T, string][], on: (v: T) => void) => {
      const s = el("select") as HTMLSelectElement;
      for (const [v, label] of options) s.append(el("option", { value: v }, label));
      s.value = value;
      s.addEventListener("change", () => on(s.value as T));
      return s;
    };
    const seedIn = num(state.seed, (n) => (state.seed = n));
    seedIn.id = "gen-seed";
    const dice = el("button", { id: "gen-random" }, icon("🎲"));
    dice.setAttribute("aria-label", t("gen.random"));
    dice.addEventListener("click", () => {
      state.seed = Math.floor(Math.random() * 1e6);
      seedIn.value = String(state.seed);
    });
    const seedRow = el("span", { class: "row" });
    seedRow.append(seedIn, dice);
    row(t("gen.seed"), seedRow);
    const mapSel = select(state.newMap ? "new" : "same", [["same", t("gen.sameMap")], ["new", t("gen.newMap")]], (v) => {
      state.newMap = v === "new";
      mapIn.disabled = !state.newMap;
    });
    row(t("gen.map"), mapSel);
    const mapIn = num(state.map, (n) => (state.map = n));
    mapIn.disabled = !state.newMap;
    row(t("gen.mapSeed"), mapIn);
    // Phase 4, R: the new map's size and style (a new map restarts the page).
    const sizeSel = select(String(state.mapSize), MAP_SIZES.map((n) => [String(n), t(`gen.mapSize.${n}` as StringKey)] as [string, string]), (v) => (state.mapSize = Number(v)));
    sizeSel.id = "gen-map-size";
    const styleSel = select(state.mapStyle, MAP_STYLES.map((m) => [m, t(`gen.mapStyle.${m}` as StringKey)] as [MapStyle, string]), (v) => (state.mapStyle = v));
    styleSel.id = "gen-map-style";
    row(t("gen.mapSize"), sizeSel);
    row(t("gen.mapStyle"), styleSel);
    const syncMapFields = () => {
      sizeSel.disabled = styleSel.disabled = !state.newMap;
    };
    syncMapFields();
    mapSel.addEventListener("change", syncMapFields);
    // Presets (phase 4, N4) set size, mix, blocks and services together; the map stays as chosen.
    const presetSel = select("custom" as string, [["custom", t("gen.preset.custom")], ...Object.keys(GEN_PRESETS).map((k) => [k, t(`gen.preset.${k}` as StringKey)] as [string, string])], (v) => {
      const p = GEN_PRESETS[v];
      if (!p) return;
      Object.assign(state, p);
      const fresh = render();
      sec.replaceWith(fresh);
    });
    presetSel.id = "gen-preset";
    row(t("gen.preset"), presetSel);
    row(t("gen.size"), select(state.size, [["small", t("gen.small")], ["town", t("gen.town")], ["city", t("gen.city")]], (v) => (state.size = v)));
    row(t("gen.mix"), select(state.mix, [["balanced", t("gen.balanced")], ["homes", t("gen.homes")], ["commerce", t("gen.commerce")], ["green", t("gen.green")]], (v) => (state.mix = v)));
    row(t("gen.blocks"), select(state.block, [["small", t("gen.blockSmall")], ["normal", t("gen.blockNormal")], ["large", t("gen.blockLarge")]], (v) => (state.block = v)));
    const svc = el("input", { type: "checkbox" }) as HTMLInputElement;
    svc.checked = state.services;
    svc.addEventListener("change", () => (state.services = svc.checked));
    row(t("gen.services"), svc);
    const go = el("button", { id: "gen-go", class: "danger" }, t("gen.go"));
    const status = el("div", { class: "note", role: "status" });
    go.addEventListener("click", async () => {
      if (!(await confirmBox(t("gen.confirm"), t("gen.go")))) return;
      try {
        const old = localStorage.getItem(SAVE_KEY);
        if (old) localStorage.setItem(BACKUP_KEY, old);
      } catch {
        // Storage blocked: nothing to back up.
      }
      const opts: GrowOptions = { maxBuildings: SIZES[state.size], spacing: BLOCKS[state.block], mix: state.mix, services: state.services };
      const differentMap = state.map !== game.city.seed || state.mapSize !== game.city.size || state.mapStyle !== game.city.mapStyle;
      if (state.newMap && differentMap) {
        try {
          localStorage.setItem(PENDING_KEY, JSON.stringify({ map: state.map, seed: state.seed, opts, size: state.mapSize, style: state.mapStyle }));
          localStorage.removeItem(SAVE_KEY);
        } catch {
          status.textContent = translateMessage("Could not save: the browser refused (storage full or blocked).");
          return;
        }
        location.reload();
        return;
      }
      const r = game.generateCity(state.seed, opts);
      status.textContent = translateMessage(r.message);
      done();
    });
    sec.append(go, status, el("div", { class: "note" }, t("gen.note")));
    return sec;
  };
  return render;
}
