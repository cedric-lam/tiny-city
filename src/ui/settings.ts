// Settings sheet (G4) and world test controls (D1, F2): text size, reduce motion, reduce flashing; date, season
// look, weather and "jump to event". Saved in localStorage. All text from i18n.
import { EVENTS, NIGHT_MARKET, SEASONS, WEATHERS, eventsOn, monthDay, type EventId, type Season, type Weather } from "../game/calendar";
import type { Game } from "../game/game";
import { el } from "./hud";
import { getLang, onLangChange, t, type StringKey } from "./i18n";

const KEY = "tiny-city.settings";

export interface Settings {
  textScale: number;
  reducedMotion: boolean;
  reduceFlashing: boolean;
}

const DEFAULTS: Settings = { textScale: 1, reducedMotion: false, reduceFlashing: false };
const SCALES = [0.9, 1, 1.15, 1.3, 1.5];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return {
      textScale: SCALES.includes(raw.textScale) ? raw.textScale : DEFAULTS.textScale,
      reducedMotion: raw.reducedMotion === true || (raw.reducedMotion === undefined && matchMedia?.("(prefers-reduced-motion: reduce)").matches === true),
      reduceFlashing: raw.reduceFlashing === true,
    };
  } catch {
    return { ...DEFAULTS };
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

  constructor(private game: Game, private settings: Settings, private apply: (s: Settings) => void) {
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
    const check = (key: StringKey, field: "reducedMotion" | "reduceFlashing", id: string) => {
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
    check("set.reducedMotion", "reducedMotion", "set-motion");
    check("set.reduceFlashing", "reduceFlashing", "set-flash");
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
  }
}
