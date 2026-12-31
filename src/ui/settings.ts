// Settings sheet (G4) and world test controls (D1, F2): text size, reduce motion, reduce flashing; date, season
// look, weather and "jump to event". Saved in localStorage. All text from i18n.
import { explainError } from "../game/validator";
import { describeProblem } from "./check-text";
import { EVENTS, NIGHT_MARKET, SEASONS, WEATHERS, eventsOn, isRainySeason, monthDay, type EventId, type Season, type Weather } from "../game/calendar";
import type { Game } from "../game/game";
import { el } from "./hud";
import { getLang, onLangChange, t, translateMessage, type StringKey } from "./i18n";
import { confirmBox } from "./modal";
import { parsePack, resolvePacks, type ContentPack, type PackProblem } from "../game/content-pack";
import type { IconStyle } from "./icons";
import { DIFFICULTY_IDS, type DifficultyId } from "../game/difficulty";

const KEY = "tiny-city.settings";
const PACKS_KEY = "tiny-city.packs";

/** Packs kept in this browser (raw JSON, re-checked on every start). */
function storedPacks(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(PACKS_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Validate the stored packs and give their items to the game. */
/** Why an installed pack is not in use (dependency and version checks), by pack id. */
export let packProblems: PackProblem[] = [];

export function applyPacks(game: Game): ContentPack[] {
  const packs: ContentPack[] = [];
  for (const raw of storedPacks()) {
    const r = parsePack(raw);
    if (r.ok && !packs.some((p) => p.id === r.pack.id)) packs.push(r.pack);
  }
  const { active, problems } = resolvePacks(packs);
  packProblems = problems;
  game.life.extraItems = active.flatMap((p) => p.items);
  // Phase 4, Y1: building looks and radio lines from packs.
  game.creator.setPacks(active.flatMap((p) => p.looks ?? []), active.flatMap((p) => p.radio ?? []));
  return packs;
}

/** Install (or replace) a pack's JSON text in this browser. */
export function installPack(text: string): string[] {
  const r = parsePack(text);
  if (!r.ok) return r.errors;
  const kept = storedPacks().filter((raw) => {
    const p = parsePack(raw);
    return !(p.ok && p.pack.id === r.pack.id);
  });
  kept.push(text);
  try {
    localStorage.setItem(PACKS_KEY, JSON.stringify(kept));
  } catch {
    return ["storage full"];
  }
  return [];
}

/** The stored JSON of an installed pack (for the editor). */
export function storedPackText(id: string): string | null {
  return storedPacks().find((raw) => {
    const p = parsePack(raw);
    return p.ok && p.pack.id === id;
  }) ?? null;
}

export interface Settings {
  textScale: number;
  reducedMotion: boolean;
  reduceFlashing: boolean;
  /** Automatic quality (render resolution). */
  adaptive: boolean;
  /** Resolution when automatic quality is off (phase 4, O). */
  resolution: number;
  /** Emoji icons, letter badges, or automatic (letters where this machine cannot draw an emoji). */
  icons: IconStyle;
  /** Phase 5, AF: black panels, white text and borders, yellow focus and selection. */
  highContrast: boolean;
}

const DEFAULTS: Settings = { textScale: 1, reducedMotion: false, reduceFlashing: false, adaptive: true, icons: "auto", resolution: 1, highContrast: false };
const RESOLUTIONS = [1, 0.9, 0.8, 0.7, 0.6];
const ICON_STYLES: IconStyle[] = ["auto", "emoji", "letters"];
const SCALES = [0.9, 1, 1.15, 1.3, 1.5];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return {
      textScale: SCALES.includes(raw.textScale) ? raw.textScale : DEFAULTS.textScale,
      reducedMotion: raw.reducedMotion === true || (raw.reducedMotion === undefined && matchMedia?.("(prefers-reduced-motion: reduce)").matches === true),
      reduceFlashing: raw.reduceFlashing === true,
      // Off by default under automated browsers (scripted measurements need a fixed resolution).
      adaptive: typeof raw.adaptive === "boolean" ? raw.adaptive : !navigator.webdriver,
      icons: ICON_STYLES.includes(raw.icons) ? raw.icons : "auto",
      resolution: RESOLUTIONS.includes(raw.resolution) ? raw.resolution : 1,
      highContrast: raw.highContrast === true || (raw.highContrast === undefined && matchMedia?.("(prefers-contrast: more)").matches === true),
    };
  } catch {
    return { ...DEFAULTS, adaptive: !navigator.webdriver };
  }
}

/** Date label in the current language. */
export function dateLabel(dayOfYear: number): string {
  const { month, day } = monthDay(dayOfYear);
  const lang = getLang();
  const m = lang === "en" ? MONTHS_EN[month - 1] : `${month}月`;
  return t("world.dateFmt", { day, month: m });
}

export class SettingsSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private timer = 0;

  private packs: ContentPack[] = [];
  private packErrors: string[] = [];
  /** Set by main: camera view for exports, and what to do after an import. */
  getView: () => unknown = () => undefined;
  onImported: (view: unknown) => void = () => {};

  constructor(private game: Game, private settings: Settings, private apply: (s: Settings) => void) {
    this.packs = applyPacks(game);
    this.root = el("div", { id: "settings", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "settings-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("hud.settings");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("hud.settings"));
      if (this.open) this.render();
    };
    relabel();
    onLangChange(relabel);
    this.root.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.toggle(false);
    });
    this.apply(settings);
  }

  toggle(on = !this.open): void {
    this.open = on;
    this.root.style.display = on ? "flex" : "none";
    if (on) {
      this.render();
      (this.root.querySelector("#settings-close") as HTMLButtonElement | null)?.focus();
    }
  }

  update(dt: number): void {
    if (!this.open) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 1;
    const today = this.root.querySelector("#world-today");
    if (today) today.textContent = this.todayText();
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.settings));
    } catch {
      // Not important.
    }
    this.apply(this.settings);
  }

  private todayText(): string {
    const c = this.game.clock;
    const list = eventsOn(c.dayOfYear).map((e) => t(`event.${e.id}` as StringKey));
    if (isRainySeason(c.dayOfYear)) list.push(t("season.tsuyu"));
    return `${dateLabel(c.dayOfYear)} · ${t(`season.${this.game.calendar.season(c.dayOfYear)}` as StringKey)} · ${t(`weather.${this.game.calendar.weather(c.day, c.dayOfYear)}` as StringKey)} · ${t("world.today", { list: list.length ? list.join(", ") : t("world.none") })}`;
  }

  private render(): void {
    const b = this.body;
    b.textContent = "";
    const s = this.settings;
    const disp = el("section");
    disp.append(el("h2", {}, t("hud.settings")));
    const sizeRow = el("label", { class: "slider" });
    const size = el("select", { id: "set-text" });
    for (const v of SCALES) size.append(el("option", { value: String(v) }, `${Math.round(v * 100)}%`));
    size.value = String(s.textScale);
    size.addEventListener("change", () => {
      s.textScale = Number(size.value);
      this.save();
    });
    sizeRow.append(el("span", {}, t("set.textScale")), size);
    disp.append(sizeRow);
    const iconRow = el("label", { class: "slider" });
    const icons = el("select", { id: "set-icons" });
    for (const v of ICON_STYLES) icons.append(el("option", { value: v }, t(`set.icons.${v}` as StringKey)));
    icons.value = s.icons;
    icons.addEventListener("change", () => {
      s.icons = icons.value as IconStyle;
      this.save();
    });
    iconRow.append(el("span", {}, t("set.icons")), icons);
    disp.append(iconRow);
    const check = (key: StringKey, field: "reducedMotion" | "reduceFlashing" | "adaptive" | "highContrast", id: string) => {
      const lab = el("label", { class: "check" });
      const box = el("input", { type: "checkbox", id });
      box.checked = s[field];
      box.addEventListener("change", () => {
        s[field] = box.checked;
        this.save();
      });
      lab.append(box, el("span", {}, t(key)));
      disp.append(lab);
    };
    // Difficulty (phase 4, M): changes the rules from now on.
    const diffRow = el("label", { class: "slider" });
    const diffSel = el("select", { id: "set-difficulty" }) as HTMLSelectElement;
    for (const id of DIFFICULTY_IDS) diffSel.append(el("option", { value: id }, t(`diff.${id}` as StringKey)));
    diffSel.value = this.game.sim.difficulty;
    const diffDesc = el("div", { class: "note", id: "set-difficulty-desc" }, `${t(`diff.${this.game.sim.difficulty}.desc` as StringKey)} ${t("diff.note")}`);
    diffSel.addEventListener("change", () => {
      this.game.setDifficulty(diffSel.value as DifficultyId);
      diffDesc.textContent = `${t(`diff.${this.game.sim.difficulty}.desc` as StringKey)} ${t("diff.note")}`;
    });
    diffRow.append(el("span", {}, t("diff.title")), diffSel);
    disp.append(diffRow, diffDesc);
    check("set.reducedMotion", "reducedMotion", "set-motion");
    check("set.highContrast", "highContrast", "set-contrast");
    check("set.reduceFlashing", "reduceFlashing", "set-flash");
    check("set.adaptive", "adaptive", "set-adaptive");
    // With automatic quality off, the player picks the resolution (phase 4, O).
    const resRow = el("label", { class: "slider" });
    const res = el("select", { id: "set-resolution" }) as HTMLSelectElement;
    for (const v of RESOLUTIONS) res.append(el("option", { value: String(v) }, `${Math.round(v * 100)}%`));
    res.value = String(s.resolution);
    res.disabled = s.adaptive;
    res.addEventListener("change", () => {
      s.resolution = Number(res.value);
      this.save();
    });
    resRow.append(el("span", {}, t("set.resolution")), res);
    disp.append(resRow, el("div", { class: "note" }, t("set.resolutionNote")));
    (disp.querySelector("#set-adaptive") as HTMLInputElement | null)?.addEventListener("change", (e) => (res.disabled = (e.target as HTMLInputElement).checked));
    b.append(disp);

    const world = el("section");
    const cal = this.game.calendar, clock = this.game.clock;
    world.append(el("h2", {}, t("world.title")));
    world.append(el("div", { class: "note", id: "world-today" }, this.todayText()));
    const dateRow = el("label", { class: "slider" });
    const date = el("input", { type: "range", min: "0", max: "364", step: "1", value: String(clock.dayOfYear), id: "world-date" });
    const dateVal = el("b", {}, dateLabel(clock.dayOfYear));
    date.addEventListener("input", () => {
      clock.setDayOfYear(Number(date.value));
      cal.settle(clock.day, clock.dayOfYear, clock.hour);
      dateVal.textContent = dateLabel(clock.dayOfYear);
    });
    dateRow.append(el("span", {}, t("world.date")), date, dateVal);
    world.append(dateRow);
    const select = (labelKey: StringKey, id: string, options: [string, string][], value: string, onChange: (v: string) => void) => {
      const row = el("label", { class: "slider" });
      const sel = el("select", { id });
      for (const [v, text] of options) sel.append(el("option", { value: v }, text));
      sel.value = value;
      sel.addEventListener("change", () => onChange(sel.value));
      row.append(el("span", {}, t(labelKey)), sel);
      world.append(row);
    };
    select("world.weather", "world-weather", [["", t("world.auto")], ...WEATHERS.map((w): [string, string] => [w, t(`weather.${w}` as StringKey)])], cal.weatherOverride ?? "", (v) => {
      cal.weatherOverride = (v || null) as Weather | null;
      cal.settle(clock.day, clock.dayOfYear, clock.hour);
    });
    select("world.season", "world-season", [["", t("world.auto")], ...SEASONS.map((x): [string, string] => [x, t(`season.${x}` as StringKey)])], cal.seasonOverride ?? "", (v) => {
      cal.seasonOverride = (v || null) as Season | null;
      cal.settle(clock.day, clock.dayOfYear, clock.hour);
    });
    const events: [string, string][] = [["", "…"], ...[...EVENTS, NIGHT_MARKET].map((e): [string, string] => [e.id, t(`event.${e.id}` as StringKey)])];
    select("world.event", "world-event", events, "", (v) => {
      if (!v) return;
      this.game.jumpToEvent(v as EventId);
      if (v === "fireworks" || v === "newYear") this.game.clock.setHour(20.5);
      this.render();
    });
    world.append(el("div", { class: "note" }, t("world.animeOnly")));
    b.append(world);

    const file = el("section");
    file.append(el("h2", {}, t("file.title")));
    const exp = el("button", { id: "file-export" }, t("file.export"));
    exp.addEventListener("click", () => {
      const blob = new Blob([this.game.exportText(this.getView())], { type: "application/json" });
      const a = el("a", { href: URL.createObjectURL(blob), download: `tiny-city-day${this.game.clock.day + 1}.tinycity.json` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    const imp = el("input", { type: "file", accept: ".json,application/json", id: "file-import", "aria-label": t("file.import") });
    imp.style.display = "none";
    imp.addEventListener("change", async () => {
      const f = imp.files?.[0];
      imp.value = "";
      if (!f || f.size > 5_000_000) return;
      const text = await f.text();
      if (!(await confirmBox(t("file.confirm"), t("file.replace")))) return;
      const r = this.game.importText(text);
      if (r.ok) this.onImported(r.view);
      this.render();
      const note = this.root.querySelector("#file-status");
      if (note) note.textContent = translateMessage(r.message);
    });
    const impBtn = el("button", {}, t("file.import"));
    impBtn.addEventListener("click", () => imp.click());
    const fr = el("div", { class: "row wrap" });
    fr.append(exp, impBtn, imp);
    file.append(fr, el("div", { class: "note", id: "file-status", role: "status" }), el("div", { class: "note" }, t("file.note")));
    b.append(file);

    const packs = el("section");
    packs.append(el("h2", {}, t("pack.title")));
    const pin = el("input", { type: "file", accept: ".json,application/json", id: "pack-file", "aria-label": t("pack.load") });
    pin.style.display = "none";
    pin.addEventListener("change", async () => {
      const f = pin.files?.[0];
      pin.value = "";
      if (!f) return;
      const text = f.size > 300_000 ? "x".repeat(300_000) : await f.text();
      const r = parsePack(text);
      this.packErrors = r.ok ? [] : r.errors;
      if (r.ok) {
        const kept = storedPacks().filter((raw) => {
          const p = parsePack(raw);
          return !(p.ok && p.pack.id === r.pack.id);
        });
        kept.push(text);
        try {
          localStorage.setItem(PACKS_KEY, JSON.stringify(kept));
        } catch {
          this.packErrors = ["storage full"];
        }
        this.packs = applyPacks(this.game);
      }
      this.render();
    });
    const pbtn = el("button", { id: "pack-load" }, t("pack.load"));
    pbtn.addEventListener("click", () => pin.click());
    const newPack = el("button", { id: "pack-new" }, t("pe.new"));
    newPack.addEventListener("click", () => this.onEditPack(null));
    packs.append(pbtn, newPack, pin);
    if (!this.packs.length) packs.append(el("div", { class: "note" }, t("pack.none")));
    for (const p of this.packs) {
      const r = el("div", { class: "row wrap" });
      const prob = packProblems.find((x) => x.id === p.id);
      r.append(el("span", { class: "grow" }, `${t("pack.loaded", { name: p.name, items: p.items.length, lines: p.dialogue.length })} · v${p.packVersion}`));
      if (prob) r.append(el("span", { class: "bad" }, t(`pack.problem.${prob.reason}` as StringKey, prob.vars)));
      const ed = el("button", { class: "pack-edit" }, t("pe.edit"));
      ed.addEventListener("click", () => this.onEditPack(storedPackText(p.id)));
      r.append(ed);
      const rm = el("button", {}, t("pack.remove"));
      rm.addEventListener("click", () => {
        const kept = storedPacks().filter((raw) => {
          const x = parsePack(raw);
          return !(x.ok && x.pack.id === p.id);
        });
        localStorage.setItem(PACKS_KEY, JSON.stringify(kept));
        this.packs = applyPacks(this.game);
        this.render();
      });
      r.append(rm);
      packs.append(r);
    }
    if (this.packErrors.length) {
      packs.append(el("div", { class: "note status", role: "alert" }, t("pack.rejected")));
      const ul = el("ul", { class: "news", id: "pack-errors" });
      // Phase 5, AE: each error explained in the player's language, with where it is in the file.
      for (const e of this.packErrors) ul.append(el("li", {}, describeProblem(explainError(e))));
      packs.append(ul);
    }
    b.append(packs);
    for (const f of this.extra) b.append(f());
  }

  /** Set by main: open the pack editor (with a pack's JSON, or empty). */
  onEditPack: (json: string | null) => void = () => {};

  /** More sections added by main (city generator, scenarios). */
  extra: (() => HTMLElement)[] = [];

  /** Redraw if open (after a generator run or a scenario change). */
  refresh(): void {
    if (this.open) this.render();
  }
}
