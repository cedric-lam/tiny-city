// DOM panels: title and stats, build palette, time, city actions, quality, performance, my house, messages.
// All text comes from i18n (t / translateMessage); a language change relabels everything in place.
import { CATALOG, MY_HOUSE_MAX_LEVEL, type BuildingKind } from "../game/catalog";
import { CLOCK, type Quality } from "../game/config";
import type { Game } from "../game/game";
import type { AdaptiveReason } from "../render/adaptive";
import type { PerfNumbers } from "../render/city-renderer";
import { LANGS, getLang, onLangChange, t, translateMessage, type Lang, type StringKey } from "./i18n";
import { PALETTE, PAN_HINT, type Tool, type ToolButton } from "./tools";
import { badgeText, icon, useBadge } from "./icons";

export interface HudActions {
  selectTool(tool: Tool): void;
  setClockSpeed(i: number): void;
  setHour(h: number): void;
  toggleAutoGrow(): void;
  save(): void;
  load(): void;
  newCity(): void;
  setQuality(q: Quality): void;
  expandHouse(): void;
  findHouse(): void;
  togglePreview(): void;
  /** Anime look only: daytime cast shadows on/off (round-4 fallback to compare). */
  toggleDayShadows(): void;
  /** Anime city or the classic look (fallback until Cedric approves the anime city). */
  toggleCityStyle(): void;
  setLang(l: Lang): void;
  setOverlay(mode: string): void;
}

/** My-house level names. */
export const LEVEL_NAMES: Record<Lang, string[]> = {
  en: ["Cosy cottage", "Family home with garden", "Villa with pool", "Grand manor"],
  "zh-Hant": ["溫馨小屋", "附花園的家庭住宅", "連泳池的別墅", "豪華大宅"],
  ja: ["こぢんまりした家", "庭付きの家", "プール付きの邸宅", "大きなお屋敷"],
};

/** JS heap in use (Chromium only; elsewhere "n/a"). */
/** The profiler's line on why the resolution is what it is (phase 4, O). */
function reasonText(r: AdaptiveReason | undefined): string {
  if (!r) return "";
  switch (r.key) {
    case "full": return t("adapt.full");
    case "down": return t("adapt.down", { fps: r.fps });
    case "up": return t("adapt.up", { fps: r.fps });
    case "frozen": return t("adapt.frozen", { s: r.seconds });
    case "manual": return t("adapt.manual", { pct: r.pct });
  }
}

let memAt = -Infinity;
let memText = "n/a";
/** JS heap in MB, read twice a second (reading performance.memory every frame cost about 0.3 ms; phase 4, O). */
function memoryText(): string {
  const now = performance.now();
  if (now - memAt > 500) {
    memAt = now;
    const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    memText = m ? `${Math.round(m.usedJSHeapSize / 1048576)} MB` : "n/a";
  }
  return memText;
}

/** Set text only when it changed (no DOM work on most frames). */
function setText(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  return e;
}

export class Hud {
  private toolButtons = new Map<string, HTMLButtonElement>();
  private stats: HTMLElement;
  private moneyLine: HTMLElement;
  /** The advisor's top tip (set by main a few times a minute), shown when no tool is in hand. */
  tip = "";
  private clock: HTMLElement;
  private phase: HTMLElement;
  private slider: HTMLInputElement;
  private speedButtons: HTMLButtonElement[] = [];
  private qualityButtons = new Map<Quality, HTMLButtonElement>();
  private growButton: HTMLButtonElement;
  private previewButton: HTMLButtonElement;
  private dayShadowsButton: HTMLButtonElement;
  private styleButton: HTMLButtonElement;
  private extraRow: HTMLElement;
  private overlaySel!: HTMLSelectElement;
  private previewShown = false;
  private animeStyle = true;
  private dayShadowsOn = true;
  private palette: HTMLElement;
  private perf: HTMLElement;
  private message: HTMLElement;
  private myHouse: HTMLElement;
  private myHouseLevel: HTMLElement;
  private expandButton: HTMLButtonElement;
  private rotInfo: HTMLElement;
  private lastMessage = "";
  private hint: StringKey = PAN_HINT;
  private draggingSlider = false;
  /** Re-apply every static label (language change). */
  private relabels: (() => void)[] = [];
  readonly side: HTMLElement;

  /** Element whose text (and optional title) follow the language. */
  private label<K extends keyof HTMLElementTagNameMap>(tag: K, key: StringKey | null, attrs: Record<string, string> = {}, titleKey?: StringKey): HTMLElementTagNameMap[K] {
    const e = el(tag, attrs);
    const apply = () => {
      if (key) e.textContent = t(key);
      if (titleKey) e.title = t(titleKey);
    };
    apply();
    this.relabels.push(apply);
    return e;
  }

  constructor(root: HTMLElement, private actions: HudActions) {
    // Phase 5, AF: each panel is a named region, so a screen reader can jump between them.
    const title = el("div", { id: "title", class: "panel", role: "region" });
    const regionLabels = () => {
      title.setAttribute("aria-label", t("a11y.cityPanel"));
      this.palette?.setAttribute("aria-label", t("a11y.tools"));
      this.side?.setAttribute("aria-label", t("a11y.side"));
    };
    this.relabels.push(regionLabels);
    title.append(el("div", { class: "name" }, "Tiny City"));
    this.stats = el("div", { class: "stats" });
    this.moneyLine = el("div", { class: "stats money", id: "money" });
    title.append(this.stats, this.moneyLine);
    root.append(title);

    const palette = el("div", { id: "palette", class: "panel", role: "region" });
    this.palette = palette;
    for (const group of PALETTE) {
      palette.append(this.label("h2", group.title));
      const grid = el("div", { class: "grid" });
      for (const b of group.buttons) grid.append(this.toolButton(b));
      palette.append(grid);
    }
    this.rotInfo = el("div", { class: "rot" });
    palette.append(this.rotInfo);
    root.append(palette);

    const side = el("div", { id: "side", class: "panel", role: "region" });
    this.side = side;
    side.append(this.label("h2", "hud.time"));
    const clockRow = el("div");
    this.clock = el("span", { id: "clock" }, "21:30");
    this.phase = el("span", { id: "clock-phase" });
    clockRow.append(this.clock, this.phase);
    side.append(clockRow);
    this.slider = el("input", { type: "range", min: "0", max: "24", step: "0.25" });
    this.relabels.push(() => this.slider.setAttribute("aria-label", t("hud.timeOfDay")));
    this.slider.addEventListener("input", () => actions.setHour(Number(this.slider.value)));
    this.slider.addEventListener("pointerdown", () => (this.draggingSlider = true));
    this.slider.addEventListener("pointerup", () => (this.draggingSlider = false));
    side.append(this.slider);
    const speeds = el("div", { class: "row" });
    const speedLabels = ["⏸", "1×", "4×", "20×"];
    CLOCK.speeds.forEach((_, i) => {
      const b = el("button", {}, speedLabels[i]);
      const label = () => {
        b.title = i === 0 ? t("hud.stop") : t("hud.runs", { speed: speedLabels[i] });
        b.setAttribute("aria-label", b.title);
        if (i === 0) b.textContent = icon("⏸");
      };
      label();
      this.relabels.push(label);
      b.addEventListener("click", () => actions.setClockSpeed(i));
      this.speedButtons.push(b);
      speeds.append(b);
    });
    side.append(speeds);
    const nightDay = el("div", { class: "row" });
    nightDay.style.marginTop = "4px";
    for (const [key, hour] of [["hud.night", 22], ["hud.dawn", 6.2], ["hud.day", 13], ["hud.dusk", 18.2]] as const) {
      const b = this.label("button", key);
      b.addEventListener("click", () => actions.setHour(hour));
      nightDay.append(b);
    }
    side.append(nightDay);

    side.append(this.label("h2", "hud.city"));
    this.growButton = this.label("button", null, {}, "hud.autogrow.title");
    this.growButton.style.width = "100%";
    this.growButton.addEventListener("click", () => actions.toggleAutoGrow());
    side.append(this.growButton);
    const fileRow = el("div", { class: "row" });
    fileRow.style.marginTop = "4px";
    const save = this.label("button", "hud.save", {}, "hud.save.title");
    save.addEventListener("click", () => actions.save());
    const load = this.label("button", "hud.load", {}, "hud.load.title");
    load.addEventListener("click", () => actions.load());
    const fresh = this.label("button", "hud.new", {}, "hud.new.title");
    fresh.addEventListener("click", () => actions.newCity());
    fileRow.append(save, load, fresh);
    side.append(fileRow);
    this.previewButton = this.label("button", null, { id: "anime-preview" }, "hud.preview.title");
    this.previewButton.style.width = "100%";
    this.previewButton.style.marginTop = "4px";
    this.previewButton.addEventListener("click", () => actions.togglePreview());
    side.append(this.previewButton);
    this.dayShadowsButton = this.label("button", null, { id: "anime-day-shadows" }, "hud.shadows.title");
    this.dayShadowsButton.style.width = "100%";
    this.dayShadowsButton.style.marginTop = "4px";
    this.dayShadowsButton.style.display = "none";
    this.styleButton = this.label("button", null, { id: "city-style" }, "hud.style.title");
    this.styleButton.style.width = "100%";
    this.styleButton.style.marginTop = "4px";
    this.styleButton.addEventListener("click", () => actions.toggleCityStyle());
    side.append(this.styleButton);
    this.dayShadowsButton.addEventListener("click", () => actions.toggleDayShadows());
    side.append(this.dayShadowsButton);
    /** Buttons for panels added by later systems (report, settings...). */
    this.extraRow = el("div", { class: "row", id: "extra-row" });
    this.extraRow.style.marginTop = "4px";
    side.append(this.extraRow);

    this.myHouse = el("div", { id: "myhouse" });
    this.myHouse.append(this.label("h2", "hud.myHouse"));
    this.myHouseLevel = el("div", { class: "level" });
    this.myHouse.append(this.myHouseLevel);
    const houseRow = el("div", { class: "row" });
    this.expandButton = this.label("button", "hud.expand", {}, "hud.expand.title");
    this.expandButton.addEventListener("click", () => actions.expandHouse());
    const find = this.label("button", "hud.find");
    find.addEventListener("click", () => actions.findHouse());
    houseRow.append(this.expandButton, find);
    this.myHouse.append(houseRow);
    side.append(this.myHouse);

    side.append(this.label("h2", "hud.quality"));
    const q = el("div", { class: "row" });
    for (const id of ["low", "balanced", "high"] as Quality[]) {
      const b = this.label("button", `hud.${id}` as StringKey, {}, `hud.${id}.title` as StringKey);
      b.addEventListener("click", () => actions.setQuality(id));
      this.qualityButtons.set(id, b);
      q.append(b);
    }
    side.append(q);

    side.append(this.label("h2", "ov.title"));
    this.overlaySel = el("select", { id: "overlay" });
    const ovOptions: [string, StringKey][] = [
      ["none", "ov.none"], ["zones", "ov.zones"], ["traffic", "ov.traffic"], ["commute", "ov.commute"], ["heat", "ov.heat"], ["net:power", "ov.netPower"], ["net:water", "ov.netWater"], ["net:waste", "ov.netWaste"], ["landValue", "dash.landValue"], ["happiness", "dash.happiness"], ["pollution", "dash.pollution"], ["noise", "dash.noise"],
      ...(["power", "water", "waste", "fire", "health", "education", "library", "safety", "transport", "parks"] as const).map((v): [string, StringKey] => [`cov:${v}`, `svc.${v}` as StringKey]),
    ];
    const fillOv = () => {
      const v = this.overlaySel.value || "none";
      this.overlaySel.replaceChildren(...ovOptions.map(([id, key]) => el("option", { value: id }, t(key))));
      this.overlaySel.value = v;
    };
    fillOv();
    this.relabels.push(fillOv);
    this.relabels.push(() => this.overlaySel.setAttribute("aria-label", t("ov.title")));
    this.overlaySel.addEventListener("change", () => actions.setOverlay(this.overlaySel.value));
    side.append(this.overlaySel);

    side.append(this.label("h2", "hud.language"));
    const langSel = el("select", { id: "lang" });
    for (const l of LANGS) langSel.append(el("option", { value: l.id }, l.label));
    langSel.value = getLang();
    langSel.addEventListener("change", () => actions.setLang(langSel.value as Lang));
    this.relabels.push(() => {
      langSel.value = getLang();
      langSel.setAttribute("aria-label", t("hud.language"));
    });
    side.append(langSel);

    side.append(this.label("h2", "hud.performance"));
    this.perf = el("div", { id: "perf" });
    side.append(this.perf);
    root.append(side);

    this.message = el("div", { id: "message", role: "status", "aria-live": "polite" });
    root.append(this.message);
    regionLabels();
    onLangChange(() => this.relabel());
    this.setPreview(false);
    this.setDayShadows(true);
  }

  /** A button in the side panel for a panel added by a later system. Its text follows the language. */
  addSideButton(key: StringKey, onClick: () => void, id?: string): HTMLButtonElement {
    const b = this.label("button", key, id ? { id } : {});
    b.addEventListener("click", onClick);
    this.extraRow.append(b);
    return b;
  }

  private relabel(): void {
    for (const f of this.relabels) f();
    this.setPreview(this.previewShown);
    this.setCityStyle(this.animeStyle);
    this.setDayShadows(this.dayShadowsOn);
    this.lastMessage = "";
  }

  private toolButton(b: ToolButton): HTMLButtonElement {
    const button = el("button");
    const name = el("span");
    const ic = el("span", { "aria-hidden": "true" });
    const apply = () => {
      button.title = t(b.hint);
      name.textContent = t(b.label);
      const badge = useBadge(b.icon);
      ic.className = badge ? "icon badge" : "icon emoji";
      ic.textContent = badge ? badgeText(t(b.label)) : b.icon;
    };
    apply();
    this.relabels.push(apply);
    button.append(ic, name);
    if (b.key) {
      const badge = el("span", { class: "key", "aria-hidden": "true" }, b.key);
      this.keyBadges.set(b.id, badge);
      button.append(badge);
    }
    button.addEventListener("click", () => this.actions.selectTool(this.isActive(b) ? { type: "none" } : b.tool));
    this.toolButtons.set(b.id, button);
    return button;
  }

  private active = "none";
  private keyBadges = new Map<string, HTMLElement>();

  /** Phase 5, AF: show each tool's key as bound in Settings → Keys (and say it to screen readers). */
  setToolKeys(keyOf: (id: string) => string): void {
    for (const [id, badge] of this.keyBadges) {
      const k = keyOf(id);
      badge.textContent = k;
      badge.style.display = k ? "" : "none";
      const button = this.toolButtons.get(id);
      if (button) button.setAttribute("aria-keyshortcuts", k.replace(/^Shift\+/, "Shift+"));
    }
  }

  private isActive(b: ToolButton): boolean {
    return this.active === b.id;
  }

  setTool(tool: Tool): void {
    this.active = tool.type === "build" ? tool.kind : tool.type === "zone" ? `zone${tool.zone}` : tool.type === "terrain" ? `terrain-${tool.mode}` : tool.type === "line" ? `line-${tool.kind}` : tool.type;
    for (const [id, b] of this.toolButtons) {
      b.classList.toggle("on", id === this.active);
      b.setAttribute("aria-pressed", String(id === this.active));
    }
    const all = PALETTE.flatMap((g) => g.buttons);
    this.hint = all.find((b) => b.id === this.active)?.hint ?? (tool.type === "move" ? "hint.move" : tool.type === "copy" ? "hint.copy" : tool.type === "stamp" ? "hint.stamp" : PAN_HINT);
    this.lastMessage = "";
  }

  setOverlay(mode: string): void {
    this.overlaySel.value = mode;
  }

  setRotation(text: string): void {
    this.rotInfo.textContent = text;
  }

  setPreview(on: boolean): void {
    this.previewButton.classList.toggle("on", on);
    this.previewButton.textContent = on ? t("hud.back") : t("hud.preview");
    this.palette.classList.toggle("disabled", on);
    this.growButton.disabled = on;
    this.previewShown = on;
    this.styleButton.disabled = on;
    this.updateShadowButton();
  }

  setCityStyle(anime: boolean): void {
    this.animeStyle = anime;
    this.styleButton.textContent = anime ? t("hud.style.anime") : t("hud.style.classic");
    this.updateShadowButton();
  }

  private updateShadowButton(): void {
    this.dayShadowsButton.style.display = this.previewShown || this.animeStyle ? "" : "none";
  }

  setDayShadows(on: boolean): void {
    this.dayShadowsOn = on;
    this.dayShadowsButton.textContent = on ? t("hud.shadows.on") : t("hud.shadows.off");
  }

  private preset = "balanced";

  setQuality(q: Quality): void {
    this.preset = q;
    for (const [id, b] of this.qualityButtons) {
      b.classList.toggle("on", id === q);
      b.setAttribute("aria-pressed", String(id === q));
    }
  }

  update(game: Game, perf: PerfNumbers, extra: { trees: number; roadChunks: number }): void {
    const s = game.city.stats();
    setText(this.stats, t("hud.stats", { buildings: s.buildings.toLocaleString(), residents: s.residents.toLocaleString() }) + "\n" + t("hud.stats2", { roads: (s.roads + s.bridges).toLocaleString(), bridges: s.bridges, trees: extra.trees.toLocaleString() }));
    this.stats.style.whiteSpace = "pre-line";

    const clock = game.clock;
    this.clock.textContent = clock.label();
    const h = clock.hour;
    this.phase.textContent = t(h >= 21 || h < 5 ? "phase.night" : h < 7 ? "phase.dawn" : h < 17.5 ? "phase.day" : "phase.evening");
    if (!this.draggingSlider) this.slider.value = String(Math.round(h * 4) / 4);
    this.speedButtons.forEach((b, i) => {
      b.classList.toggle("on", i === clock.speedIndex);
      if (b.getAttribute("aria-pressed") !== String(i === clock.speedIndex)) b.setAttribute("aria-pressed", String(i === clock.speedIndex));
    });
    this.growButton.classList.toggle("on", game.autoGrowing);
    this.growButton.textContent = game.autoGrowing ? icon("⏹") + " " + t("hud.autogrow").replace(/^\S+\s/, "") : t("hud.autogrow");

    const house = game.city.myHouse;
    this.myHouse.style.display = house || game.city.myHouseLevel > 1 ? "block" : "none";
    const lvl = game.city.myHouseLevel;
    this.myHouseLevel.textContent = house ? t("hud.level", { level: `${lvl}/${MY_HOUSE_MAX_LEVEL}`, name: LEVEL_NAMES[getLang()][lvl - 1] }) : t("hud.notPlaced");
    this.expandButton.disabled = lvl >= MY_HOUSE_MAX_LEVEL;

    setText(this.perf, t("hud.perf", {
      fps: perf.fps.toFixed(0).padStart(3),
      cpu: perf.frameMs.toFixed(1),
      calls: perf.drawCalls,
      tris: (perf.triangles / 1000).toFixed(0),
      cars: perf.cars,
      walkers: perf.walkers,
    }) + "\n" + t("hud.prof", {
      worst: perf.worstMs.toFixed(1),
      shadow: perf.shadowPasses,
      sim: game.simMs.toFixed(2),
      mem: memoryText(),
      preset: this.preset,
      res: `${Math.round(perf.resolution * 100)}% · ${reasonText(perf.reason)}`,
    }));

    // Locked kinds (milestone unlocks) look disabled; the hint of a building tool shows its price.
    for (const [id, b] of this.toolButtons) {
      if (id in CATALOG) b.classList.toggle("locked", !game.sim.isUnlocked(id as BuildingKind));
    }
    let hintText = t(this.hint);
    // With no tool in hand the advisor's top tip leads the hint line (phase 4, M).
    if (this.hint === PAN_HINT && this.tip) hintText = `${t("tip.line", { tip: this.tip })}\n${hintText}`;
    const kind = this.active as BuildingKind;
    if (this.hint === "hint.build") {
      hintText = `${t("cost", { cost: game.sim.costOf(kind).toLocaleString() })} · ${hintText}`;
      if (!game.sim.isUnlocked(kind)) hintText = `${t("dash.unlock", { pop: game.sim.unlockedAt(kind) })} · ${hintText}`;
    }
    // Sandbox shows "free" instead of the money; other presets than normal are named after the numbers.
    const diff = game.sim.difficulty;
    const money = game.sim.diff.sandbox ? t("hud.free") : Math.round(game.sim.money).toLocaleString();
    this.moneyLine.textContent = `${icon("💰")} ${money} · ${icon("☺")} ${Math.round(game.sim.happiness * 100)}% · ${icon("👥")} ${game.sim.population.toLocaleString()}${diff !== "normal" ? " · " + t(`diff.${diff}` as StringKey) : ""}`;

    const m = game.message;
    const key = `${m.ok}|${m.message}|${hintText}`;
    if (key !== this.lastMessage) {
      this.lastMessage = key;
      this.message.className = m.message ? (m.ok ? "ok" : "bad") : "";
      this.message.textContent = translateMessage(m.message);
      const hint = document.createElement("span");
      hint.className = "hint";
      hint.textContent = hintText;
      this.message.append(hint);
    }
  }
}
