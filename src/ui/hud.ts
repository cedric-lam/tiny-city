// DOM panels: title and stats, build palette, time, city actions, quality, performance, my house, messages.
import { MY_HOUSE_LEVELS, MY_HOUSE_MAX_LEVEL } from "../game/catalog";
import { CLOCK, type Quality } from "../game/config";
import type { Game } from "../game/game";
import type { PerfNumbers } from "../render/city-renderer";
import { PALETTE, PAN_HINT, type Tool, type ToolButton } from "./tools";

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
  /** Anime preview only: daytime cast shadows on/off (round-4 fallback to compare). */
  toggleDayShadows(): void;
  /** Anime city or the classic look (fallback until Cedric approves the anime city). */
  toggleCityStyle(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  return e;
}

export class Hud {
  private toolButtons = new Map<string, HTMLButtonElement>();
  private stats: HTMLElement;
  private clock: HTMLElement;
  private phase: HTMLElement;
  private slider: HTMLInputElement;
  private speedButtons: HTMLButtonElement[] = [];
  private qualityButtons = new Map<Quality, HTMLButtonElement>();
  private growButton: HTMLButtonElement;
  private previewButton: HTMLButtonElement;
  private dayShadowsButton: HTMLButtonElement;
  private styleButton: HTMLButtonElement;
  private previewShown = false;
  private animeStyle = true;
  private palette: HTMLElement;
  private perf: HTMLElement;
  private message: HTMLElement;
  private myHouse: HTMLElement;
  private myHouseLevel: HTMLElement;
  private expandButton: HTMLButtonElement;
  private rotInfo: HTMLElement;
  private lastMessage = "";
  private hint = PAN_HINT;
  private draggingSlider = false;

  constructor(root: HTMLElement, private actions: HudActions) {
    const title = el("div", { id: "title", class: "panel" });
    title.append(el("div", { class: "name" }, "Tiny City"));
    this.stats = el("div", { class: "stats" });
    title.append(this.stats);
    root.append(title);

    const palette = el("div", { id: "palette", class: "panel" });
    this.palette = palette;
    for (const group of PALETTE) {
      palette.append(el("h2", {}, group.title));
      const grid = el("div", { class: "grid" });
      for (const b of group.buttons) grid.append(this.toolButton(b));
      palette.append(grid);
    }
    this.rotInfo = el("div", { class: "rot" });
    palette.append(this.rotInfo);
    root.append(palette);

    const side = el("div", { id: "side", class: "panel" });
    side.append(el("h2", {}, "Time"));
    const clockRow = el("div");
    this.clock = el("span", { id: "clock" }, "21:30");
    this.phase = el("span", { id: "clock-phase" });
    clockRow.append(this.clock, this.phase);
    side.append(clockRow);
    this.slider = el("input", { type: "range", min: "0", max: "24", step: "0.25", "aria-label": "Time of day" });
    this.slider.addEventListener("input", () => actions.setHour(Number(this.slider.value)));
    this.slider.addEventListener("pointerdown", () => (this.draggingSlider = true));
    this.slider.addEventListener("pointerup", () => (this.draggingSlider = false));
    side.append(this.slider);
    const speeds = el("div", { class: "row" });
    const speedLabels = ["⏸", "1×", "4×", "20×"];
    CLOCK.speeds.forEach((_, i) => {
      const b = el("button", { title: i === 0 ? "Stop the clock" : `Time runs ${speedLabels[i]}` }, speedLabels[i]);
      b.addEventListener("click", () => actions.setClockSpeed(i));
      this.speedButtons.push(b);
      speeds.append(b);
    });
    side.append(speeds);
    const nightDay = el("div", { class: "row" });
    nightDay.style.marginTop = "4px";
    for (const [label, hour] of [["🌙 Night", 22], ["🌅 Dawn", 6.2], ["☀️ Day", 13], ["🌆 Dusk", 18.2]] as const) {
      const b = el("button", {}, label);
      b.addEventListener("click", () => actions.setHour(hour));
      nightDay.append(b);
    }
    side.append(nightDay);

    side.append(el("h2", {}, "City"));
    this.growButton = el("button", { title: "Grow a demo city: roads, blocks and buildings that suit each district" }, "🌱 Auto-grow city");
    this.growButton.style.width = "100%";
    this.growButton.addEventListener("click", () => actions.toggleAutoGrow());
    side.append(this.growButton);
    const fileRow = el("div", { class: "row" });
    fileRow.style.marginTop = "4px";
    const save = el("button", { title: "Save now (the city also saves itself after every change)" }, "💾 Save");
    save.addEventListener("click", () => actions.save());
    const load = el("button", { title: "Go back to the last save" }, "📂 Load");
    load.addEventListener("click", () => actions.load());
    const fresh = el("button", { title: "Start again with empty land" }, "🧹 New");
    fresh.addEventListener("click", () => actions.newCity());
    fileRow.append(save, load, fresh);
    side.append(fileRow);
    this.previewButton = el("button", { id: "anime-preview", title: "Art-direction test: one prototype district in the anime style. Your city is not changed." }, "🌸 Anime style preview");
    this.previewButton.style.width = "100%";
    this.previewButton.style.marginTop = "4px";
    this.previewButton.addEventListener("click", () => actions.togglePreview());
    side.append(this.previewButton);
    this.dayShadowsButton = el("button", { id: "anime-day-shadows", title: "Anime look only. Off: no cast shadows by day, just the cel shade on walls facing away from the sun. Dusk is the same either way." }, "");
    this.dayShadowsButton.style.width = "100%";
    this.dayShadowsButton.style.marginTop = "4px";
    this.dayShadowsButton.style.display = "none";
    this.styleButton = el("button", { id: "city-style", title: "Switch the whole city between the new anime look and the classic look. Your city and save are not changed." }, "");
    this.styleButton.style.width = "100%";
    this.styleButton.style.marginTop = "4px";
    this.styleButton.addEventListener("click", () => actions.toggleCityStyle());
    side.append(this.styleButton);
    this.dayShadowsButton.addEventListener("click", () => actions.toggleDayShadows());
    side.append(this.dayShadowsButton);
    this.setDayShadows(true);

    this.myHouse = el("div", { id: "myhouse" });
    this.myHouse.append(el("h2", {}, "My house"));
    this.myHouseLevel = el("div", { class: "level" });
    this.myHouse.append(this.myHouseLevel);
    const houseRow = el("div", { class: "row" });
    this.expandButton = el("button", { title: "Grow your house and garden by one tile in each direction (right and down)" }, "⬆️ Expand");
    this.expandButton.addEventListener("click", () => actions.expandHouse());
    const find = el("button", {}, "📍 Find");
    find.addEventListener("click", () => actions.findHouse());
    houseRow.append(this.expandButton, find);
    this.myHouse.append(houseRow);
    side.append(this.myHouse);

    side.append(el("h2", {}, "Quality"));
    const q = el("div", { class: "row" });
    for (const [id, label] of [["low", "Low"], ["balanced", "Balanced"], ["high", "High"]] as [Quality, string][]) {
      const b = el("button", { title: id === "high" ? "Shadows and sharper picture. Use if Balanced runs smoothly." : id === "low" ? "Fewer walkers and cars, lower resolution" : "Default" }, label);
      b.addEventListener("click", () => actions.setQuality(id));
      this.qualityButtons.set(id, b);
      q.append(b);
    }
    side.append(q);
    side.append(el("h2", {}, "Performance"));
    this.perf = el("div", { id: "perf" });
    side.append(this.perf);
    root.append(side);

    this.message = el("div", { id: "message" });
    root.append(this.message);
  }

  private toolButton(b: ToolButton): HTMLButtonElement {
    const button = el("button", { title: b.hint });
    button.append(el("span", {}, b.icon), el("span", {}, b.label));
    if (b.key) button.append(el("span", { class: "key" }, b.key));
    button.addEventListener("click", () => this.actions.selectTool(this.isActive(b) ? { type: "none" } : b.tool));
    this.toolButtons.set(b.id, button);
    return button;
  }

  private active = "none";

  private isActive(b: ToolButton): boolean {
    return this.active === b.id;
  }

  setTool(tool: Tool): void {
    this.active = tool.type === "build" ? tool.kind : tool.type;
    for (const [id, b] of this.toolButtons) b.classList.toggle("on", id === this.active);
    const all = PALETTE.flatMap((g) => g.buttons);
    this.hint = all.find((b) => b.id === this.active)?.hint ?? PAN_HINT;
    this.lastMessage = "";
  }

  setRotation(text: string): void {
    this.rotInfo.textContent = text;
  }

  setPreview(on: boolean): void {
    this.previewButton.classList.toggle("on", on);
    this.previewButton.textContent = on ? "⬅ Back to my city" : "🌸 Anime style preview";
    this.palette.classList.toggle("disabled", on);
    this.growButton.disabled = on;
    this.previewShown = on;
    this.styleButton.disabled = on;
    this.updateShadowButton();
  }

  setCityStyle(anime: boolean): void {
    this.animeStyle = anime;
    this.styleButton.textContent = anime ? "🎨 City look: anime (new)" : "🎨 City look: classic (fallback)";
    this.updateShadowButton();
  }

  private updateShadowButton(): void {
    this.dayShadowsButton.style.display = this.previewShown || this.animeStyle ? "" : "none";
  }

  setDayShadows(on: boolean): void {
    this.dayShadowsButton.textContent = on ? "☀ Day shadows: on" : "☀ Day shadows: off (cel only)";
  }

  setQuality(q: Quality): void {
    for (const [id, b] of this.qualityButtons) b.classList.toggle("on", id === q);
  }

  update(game: Game, perf: PerfNumbers, extra: { trees: number; roadChunks: number }): void {
    const s = game.city.stats();
    this.stats.textContent = `${s.buildings.toLocaleString()} buildings · ${s.residents.toLocaleString()} residents\n`;
    this.stats.textContent += `${(s.roads + s.bridges).toLocaleString()} road tiles · ${s.bridges} bridge · ${extra.trees.toLocaleString()} trees`;
    this.stats.style.whiteSpace = "pre-line";

    const clock = game.clock;
    this.clock.textContent = clock.label();
    const h = clock.hour;
    this.phase.textContent = h >= 21 || h < 5 ? "night" : h < 7 ? "dawn" : h < 17.5 ? "day" : "evening";
    if (!this.draggingSlider) this.slider.value = String(Math.round(h * 4) / 4);
    this.speedButtons.forEach((b, i) => b.classList.toggle("on", i === clock.speedIndex));
    this.growButton.classList.toggle("on", game.autoGrowing);
    this.growButton.textContent = game.autoGrowing ? "⏹ Stop auto-grow" : "🌱 Auto-grow city";

    const house = game.city.myHouse;
    this.myHouse.style.display = house || game.city.myHouseLevel > 1 ? "block" : "none";
    const lvl = game.city.myHouseLevel;
    this.myHouseLevel.textContent = `Level ${lvl} of ${MY_HOUSE_MAX_LEVEL}: ${MY_HOUSE_LEVELS[lvl - 1].name}${house ? "" : " (not placed)"}`;
    this.expandButton.disabled = lvl >= MY_HOUSE_MAX_LEVEL;

    this.perf.textContent =
      `${perf.fps.toFixed(0).padStart(3)} fps   cpu ${perf.frameMs.toFixed(1)} ms\n` +
      `${perf.drawCalls} draw calls\n` +
      `${(perf.triangles / 1000).toFixed(0)}k triangles\n` +
      `${perf.cars} cars · ${perf.walkers} walkers shown`;

    const m = game.message;
    const key = `${m.ok}|${m.message}|${this.hint}`;
    if (key !== this.lastMessage) {
      this.lastMessage = key;
      this.message.className = m.message ? (m.ok ? "ok" : "bad") : "";
      this.message.textContent = m.message;
      const hint = document.createElement("span");
      hint.className = "hint";
      hint.textContent = this.hint;
      this.message.append(hint);
    }
  }
}
