// Pointer and keyboard input on the map: hover preview, click to build, two-click roads, bridges and bulldozing.
// A drag always moves the camera; only a click (little movement) uses the tool. Touch: a tap uses the tool, a
// pinch or twist never does, and a long press cancels (phase 4, L6: see gestures.ts).
import { t as tr, translateMessage, type StringKey } from "./i18n";
import { MY_HOUSE_LEVELS, type BuildingKind } from "../game/catalog";
import type { Game } from "../game/game";
import type { CityRenderer } from "../render/city-renderer";
import { confirmBox } from "./modal";
import { PALETTE, type Tool } from "./tools";
import { actionFor, comboOf, keys } from "./keymap";
import { blueprintOrigin, rotateBlueprint, type Blueprint } from "../game/blueprint";
import { el } from "./hud";
import { hasHours, hoursOf, isOpen } from "../game/hours";

import { TapTracker, type TapResult } from "./gestures";

export class BoardInput {
  tool: Tool = { type: "none" };
  private manualRot: number | null = null;
  private autoRot = 0;
  private start: { x: number; z: number } | null = null;
  readonly taps = new TapTracker();
  /** Set by main: the Transit sheet redraws when a stop is added with the route tool. */
  onRouteChanged: () => void = () => {};
  private pointer: { x: number; y: number } | null = null;
  private hoverEl: HTMLElement;
  private busy = false;
  onToolChange: (tool: Tool) => void = () => {};
  onRotationText: (text: string) => void = () => {};
  /** The blueprint library opens (palette button or K). */
  onOpenLibrary: () => void = () => {};
  /** Keep a copied area in the library. */
  onSaveBlueprint: (bp: Blueprint) => void = () => {};
  /** Phase 5, AE: the customise tool picked a tile (main opens the customiser for the building there). */
  onCustomise: (x: number, z: number) => void = () => {};
  /** Phase 5, AF: the keyboard map cursor moved (main says what is there, for screen readers). */
  onCursor: (x: number, z: number) => void = () => {};
  /** The chosen rectangle of the Select tool (inclusive corners). */
  selection: { x0: number; z0: number; x1: number; z1: number } | null = null;
  /** What the Stamp tool places, already turned by `stampTurns`. */
  private stampBase: Blueprint | null = null;
  private stampTurns = 0;
  private stamp: Blueprint | null = null;
  private stampCheck: { key: string; res: ReturnType<Game["checkPaste"]> } | null = null;
  private selBar: HTMLElement;
  /** Keyboard map cursor (phase 3, I): Shift + arrows move it a tile, Enter clicks there, Esc hides it. */
  keyCursor: { x: number; z: number } | null = null;

  constructor(private game: Game, private view: CityRenderer, canvas: HTMLCanvasElement) {
    this.hoverEl = document.createElement("div");
    this.hoverEl.id = "hover";
    document.body.append(this.hoverEl);
    this.selBar = el("div", { id: "selbar", class: "panel", role: "toolbar" });
    this.selBar.style.display = "none";
    document.body.append(this.selBar);
    canvas.addEventListener("pointerdown", (e) => {
      this.taps.down(e.pointerId, e.clientX, e.clientY, e.button, performance.now() / 1000, e.pointerType === "touch" || e.pointerType === "pen", e.isPrimary);
    });
    canvas.addEventListener("pointermove", (e) => {
      this.keyCursor = null;
      this.taps.move(e.pointerId, e.clientX, e.clientY);
      // While two fingers are down the preview stays where it was.
      if (this.taps.active < 2) this.pointer = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener("pointercancel", (e) => this.taps.cancel(e.pointerId));
    // A pointer released off the map still ends its gesture (it can no longer be a tap there).
    window.addEventListener("pointerup", (e) => e.target !== canvas && this.taps.cancel(e.pointerId));
    canvas.addEventListener("pointerleave", () => {
      this.pointer = null;
    });
    canvas.addEventListener("pointerup", (e) => this.tapped(this.taps.up(e.pointerId, e.clientX, e.clientY)));
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("keydown", (e) => this.key(e));
  }

  setTool(tool: Tool): void {
    if (tool.type === "library") {
      this.onOpenLibrary();
      return;
    }
    if (tool.type !== "select") this.setSelection(null);
    this.tool = tool;
    this.start = null;
    this.manualRot = null;
    this.onToolChange(tool);
  }

  /** Pick up a blueprint and place it with clicks (R turns it). */
  useBlueprint(bp: Blueprint): void {
    this.stampBase = bp;
    this.stampTurns = 0;
    this.stamp = bp;
    this.stampCheck = null;
    this.setTool({ type: "stamp" });
  }

  private cancel(): void {
    if (this.start) this.start = null;
    else if (this.selection) this.setSelection(null);
    else this.setTool({ type: "none" });
  }

  private setSelection(sel: BoardInput["selection"]): void {
    this.selection = sel;
    this.renderSelBar();
  }

  /** The bar under a selection: copy, keep as blueprint, bulldoze, cancel. */
  private renderSelBar(): void {
    const sel = this.selection;
    this.selBar.replaceChildren();
    if (!sel) {
      this.selBar.style.display = "none";
      return;
    }
    const w = sel.x1 - sel.x0 + 1, d = sel.z1 - sel.z0 + 1;
    this.selBar.append(el("span", { class: "dim" }, tr("sel.size", { w, d })));
    const button = (id: string, key: StringKey, fn: () => void, cls = "") => {
      const b = el("button", { id, class: cls }, tr(key));
      b.addEventListener("click", fn);
      this.selBar.append(b);
    };
    button("sel-copy", "sel.copy", () => this.copySelection());
    button("sel-keep", "sel.keep", () => {
      const bp = this.copyBlueprint();
      if (bp) this.onSaveBlueprint(bp);
    });
    button("sel-clear", "sel.bulldoze", () => {
      this.game.bulldoze(sel.x0, sel.z0, sel.x1, sel.z1);
      this.setSelection(null);
    }, "danger");
    button("sel-cancel", "sel.cancel", () => this.setSelection(null));
    this.selBar.style.display = "flex";
  }

  private copyBlueprint(): Blueprint | null {
    const sel = this.selection;
    if (!sel) return null;
    const bp = this.game.copyArea(sel.x0, sel.z0, sel.x1, sel.z1, tr("bp.defaultName", { w: sel.x1 - sel.x0 + 1, d: sel.z1 - sel.z0 + 1 }));
    if (!bp) this.game.message = { ok: false, message: "Nothing to copy there." };
    return bp;
  }

  private copySelection(): void {
    const bp = this.copyBlueprint();
    if (bp) this.useBlueprint(bp);
  }

  private key(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
    if (this.view.previewOn) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      if (k === "c" && this.selection) { e.preventDefault(); this.copySelection(); return; }
      if (k === "z" && !e.shiftKey) { e.preventDefault(); this.game.undo(); }
      else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); this.game.redo(); }
      return;
    }
    if (e.altKey) return;
    if (e.shiftKey && k.startsWith("arrow")) {
      e.preventDefault();
      const t = this.view.controls.target;
      const c = this.keyCursor ?? { x: Math.floor(t.x), z: Math.floor(t.z) };
      // Arrows follow the screen: "up" is away from the camera, rounded to the nearest map direction.
      const cam = this.view.camera.position;
      const fx = t.x - cam.x, fz = t.z - cam.z;
      const fwd: [number, number] = Math.abs(fx) > Math.abs(fz) ? [Math.sign(fx), 0] : [0, Math.sign(fz)];
      const right: [number, number] = [-fwd[1], fwd[0]];
      const d = k === "arrowup" ? fwd : k === "arrowdown" ? [-fwd[0], -fwd[1]] : k === "arrowright" ? right : [-right[0], -right[1]];
      const n = this.game.city.size - 1;
      this.keyCursor = { x: Math.max(0, Math.min(n, c.x + d[0])), z: Math.max(0, Math.min(n, c.z + d[1])) };
      this.onCursor(this.keyCursor.x, this.keyCursor.z);
      return;
    }
    if (this.keyCursor && k === "enter") {
      e.preventDefault();
      const p = this.view.toScreen(this.keyCursor.x + 0.5, 0, this.keyCursor.z + 0.5);
      void this.click(p.x, p.y);
      return;
    }
    if (k === "escape" && this.keyCursor) {
      this.keyCursor = null;
      return;
    }
    if (k === "escape") return this.cancel();
    if (this.tool.type === "select" && this.selection && (k === "delete" || k === "backspace")) {
      const s = this.selection;
      this.game.bulldoze(s.x0, s.z0, s.x1, s.z1);
      this.setSelection(null);
      return;
    }
    // Phase 5, AF: turning and tool keys come from Settings → Keys.
    const action = actionFor(keys.map, comboOf(e));
    const rotate = action === "rotate" || (action === null && k === "r" && e.shiftKey && keys.map.rotate === "R");
    if (rotate && this.tool.type === "stamp" && this.stampBase) {
      this.stampTurns = (this.stampTurns + (e.shiftKey ? 3 : 1)) % 4;
      this.stamp = rotateBlueprint(this.stampBase, this.stampTurns);
      this.stampCheck = null;
      return;
    }
    if (rotate && this.tool.type === "build") {
      this.manualRot = ((this.manualRot ?? this.autoRot) + 1) % 4;
      return;
    }
    if (!action?.startsWith("tool:")) return;
    for (const g of PALETTE) {
      for (const b of g.buttons) {
        if (`tool:${b.id}` === action) {
          const same = JSON.stringify(b.tool) === JSON.stringify(this.tool);
          this.setTool(same ? { type: "none" } : b.tool);
          return;
        }
      }
    }
  }

  /** A click at a screen point, as if with the mouse (gamepad A). */
  clickAt(cx: number, cy: number): void {
    void this.click(cx, cy);
  }

  /** Cancel the current step or tool (gamepad B). */
  back(): void {
    this.cancel();
  }

  private async click(cx: number, cy: number): Promise<void> {
    if (this.busy) return;
    const t = this.view.pick(cx, cy);
    if (!t) return;
    const game = this.game;
    const tool = this.tool;
    switch (tool.type) {
      case "route": {
        // Phase 4, S: clicking stops adds them to the line being edited (the last one again removes it).
        const b = game.city.buildingAt(t.x, t.z);
        const r = b ? game.lines.toggleStop(tool.line, b.id) : { ok: false, message: "Click a stop for this line." };
        game.message = { ok: r.ok, message: r.message };
        this.onRouteChanged();
        break;
      }
      case "oneway":
        game.message = game.toggleOneWay(t.x, t.z);
        break;
      case "junction":
        game.message = game.cycleJunction(t.x, t.z);
        break;
      case "cycle":
        game.message = game.toggleCycleLane(t.x, t.z);
        break;
      case "look":
        game.message = game.creator.apply(t.x, t.z, tool.look);
        break;
      case "customise":
        this.onCustomise(t.x, t.z);
        break;
      case "build":
        game.placeBuilding(tool.kind, t.x, t.z, this.rotation(tool.kind, t.x, t.z));
        // After placing your own house there is nothing more to place.
        if (tool.kind === "myhouse" && game.city.myHouse) this.setTool({ type: "none" });
        break;
      case "road":
      case "bridge":
      case "path":
      case "rail":
      case "zone":
      case "terrain":
      case "line":
      case "unline":
      case "bulldoze":
        if (!this.start) {
          this.start = t;
          break;
        }
        if (tool.type === "road") game.placeRoad(this.start.x, this.start.z, t.x, t.z);
        else if (tool.type === "bridge") game.placeBridge(this.start.x, this.start.z, t.x, t.z);
        else if (tool.type === "path") game.placePath(this.start.x, this.start.z, t.x, t.z);
        else if (tool.type === "rail") game.placeRail(this.start.x, this.start.z, t.x, t.z);
        else if (tool.type === "zone") game.zone(tool.zone, this.start.x, this.start.z, t.x, t.z);
        else if (tool.type === "terrain") game.terraformArea(tool.mode, this.start.x, this.start.z, t.x, t.z);
        else if (tool.type === "line") game.placeLine(tool.kind, this.start.x, this.start.z, t.x, t.z);
        else if (tool.type === "unline") game.clearLines(this.start.x, this.start.z, t.x, t.z);
        else game.bulldoze(this.start.x, this.start.z, t.x, t.z);
        // Roads, paths and rail continue from where the last one ended, so a line can be drawn click by click.
        this.start = (tool.type === "road" || tool.type === "path" || tool.type === "rail" || tool.type === "line") && game.message.ok ? t : null;
        break;
      case "select":
        if (!this.start) {
          this.start = t;
          this.setSelection(null);
          break;
        }
        this.setSelection(this.clampSelection(this.start.x, this.start.z, t.x, t.z));
        this.start = null;
        break;
      case "stamp": {
        if (!this.stamp) break;
        const o = blueprintOrigin(this.stamp, t.x, t.z);
        game.pasteBlueprint(this.stamp, o.x, o.z);
        this.stampCheck = null;
        break;
      }
      case "tree":
        game.placeTree(t.x, t.z);
        break;
      case "copy": {
        // Eyedropper: pick up the kind under the cursor and keep building it.
        const b = game.city.buildingAt(t.x, t.z);
        if (b && b.kind !== "myhouse") this.setTool({ type: "build", kind: b.kind });
        break;
      }
      case "move": {
        const r = game.pickUp(t.x, t.z);
        if (r.ok && r.kind) this.setTool({ type: "build", kind: r.kind });
        break;
      }
      case "remove": {
        const b = game.city.buildingAt(t.x, t.z);
        if (b?.kind === "myhouse") {
          this.busy = true;
          const yes = await confirmBox(tr("house.removeAsk"), tr("house.remove"));
          this.busy = false;
          if (!yes) return;
        }
        game.remove(t.x, t.z);
        break;
      }
      default:
        break;
    }
  }

  /** Selections are at most 64 tiles a side (the blueprint limit). */
  private clampSelection(ax: number, az: number, bx: number, bz: number): NonNullable<BoardInput["selection"]> {
    const max = 63;
    const cx = Math.max(ax - max, Math.min(ax + max, bx));
    const cz = Math.max(az - max, Math.min(az + max, bz));
    const n = this.game.city.size - 1;
    const c = (v: number) => Math.max(0, Math.min(n, v));
    return { x0: c(Math.min(ax, cx)), z0: c(Math.min(az, cz)), x1: c(Math.max(ax, cx)), z1: c(Math.max(az, cz)) };
  }

  private rotation(kind: BuildingKind, x: number, z: number): number {
    if (this.manualRot !== null) return this.manualRot;
    this.autoRot = this.game.city.bestFacing(kind, x, z, this.autoRot);
    return this.autoRot;
  }

  private tapped(r: TapResult): void {
    if (r.kind === "tap") this.click(r.x, r.y);
    else if (r.kind === "secondary") this.cancel();
  }

  /** Called every frame: refresh the preview for the tile under the pointer. */
  update(): void {
    this.tapped(this.taps.poll(performance.now() / 1000));
    const preview = this.view.preview;
    preview.hide();
    if (this.keyCursor) {
      // Follow the keyboard cursor: keep it on screen and use it as the pointer.
      const p = this.view.toScreen(this.keyCursor.x + 0.5, 0, this.keyCursor.z + 0.5);
      if (!p.visible) this.view.focus(this.keyCursor.x + 0.5, this.keyCursor.z + 0.5, this.view.viewDistance);
      this.pointer = { x: p.x, y: p.y };
    }
    const t = this.pointer ? this.view.pick(this.pointer.x, this.pointer.y) : null;
    if (!t || !this.pointer) {
      this.hoverEl.style.display = "none";
      return;
    }
    const city = this.game.city;
    let reason = "";
    let bad = false;
    const tool = this.tool;
    if (tool.type === "build") {
      const rot = this.rotation(tool.kind, t.x, t.z);
      const a = city.anchorFor(tool.kind, t.x, t.z, rot);
      const check = city.canPlace(tool.kind, a.x, a.z, rot);
      const variant = tool.kind === "myhouse" ? city.myHouseLevel : 0;
      preview.building(tool.kind, variant, a.x, a.z, a.w, a.d, rot, check.ok);
      reason = check.ok ? "" : check.message;
      bad = !check.ok;
      const dir = tr(`dir.${rot & 3}` as StringKey);
      this.onRotationText(tr(this.manualRot === null ? "rot.auto" : "rot.manual", { dir }));
    } else if (tool.type === "road" || tool.type === "bridge") {
      const s = this.start ?? t;
      const path = tool.type === "road" ? city.planRoad(s.x, s.z, t.x, t.z) : city.planBridge(s.x, s.z, t.x, t.z);
      const check = tool.type === "road" ? city.checkRoad(path) : this.start ? city.checkBridge(path) : { ok: true, message: "" };
      preview.setTiles(path, check.ok ? "ok" : "bad");
      reason = check.ok ? (this.start ? `${path.length} tiles. Click to build.` : "Click to start here.") : check.message;
      if (check.ok && this.start && tool.type === "road") {
        // Phase 4, R: the price, which tunnels make worth showing.
        const tunnel = path.filter(([x, z]) => city.inBounds(x, z) && city.terrain.tiles[city.index(x, z)] === 4 && !city.isRoad(x, z)).length;
        reason = `${path.length} tiles${tunnel ? ` (${tunnel} in a tunnel)` : ""} for ${this.game.roadCost(path)}. Click to build.`;
      }
      bad = !check.ok;
      this.onRotationText("");
    } else if (tool.type === "path" || tool.type === "rail") {
      const s = this.start ?? t;
      const path = city.planRoad(s.x, s.z, t.x, t.z);
      const kind = tool.type === "path" ? 1 : 2;
      const check = city.checkWay(kind, path);
      preview.setTiles(path, check.ok ? "ok" : "bad");
      const cost = this.game.wayCost(kind, s.x, s.z, t.x, t.z);
      reason = check.ok ? (this.start ? `${tr("cost", { cost: cost.toLocaleString() })} · ${path.length}` : tr("hint.start")) : check.message;
      bad = !check.ok;
      this.onRotationText("");
    } else if (tool.type === "zone") {
      if (this.start) {
        preview.box(this.start.x, this.start.z, t.x, t.z, 0.15, true);
        reason = tr("hint.zoneEnd");
      } else {
        preview.setTiles([[t.x, t.z]], "ok");
        reason = tr("hint.start");
      }
      this.onRotationText("");
    } else if (tool.type === "line") {
      const s = this.start ?? t;
      const path = city.planRoad(s.x, s.z, t.x, t.z);
      const check = this.game.networks.check(tool.kind === "power" ? 1 : 2, path);
      preview.setTiles(path, check.ok ? "ok" : "bad");
      const cost = this.game.lineCost(tool.kind, s.x, s.z, t.x, t.z);
      reason = check.ok ? (this.start ? `${tr("cost", { cost: cost.toLocaleString() })} · ${path.length}` : tr("hint.start")) : translateMessage(check.message);
      if (this.game.networks.mode === "simple") reason += ` · ${tr("net.simpleNote")}`;
      bad = !check.ok;
      this.onRotationText("");
    } else if (tool.type === "unline") {
      if (this.start) preview.box(this.start.x, this.start.z, t.x, t.z, 0.3);
      else preview.setTiles([[t.x, t.z]], "bad");
      reason = this.start ? tr("hint.zoneEnd") : tr("hint.start");
      this.onRotationText("");
    } else if (tool.type === "terrain") {
      const s = this.start ?? t;
      const plan = this.game.terraformCost(tool.mode, s.x, s.z, t.x, t.z);
      const cells: [number, number][] = plan.tiles.map((i) => [i % city.size, Math.floor(i / city.size)]);
      if (this.start) preview.box(s.x, s.z, t.x, t.z, 0.08, true);
      preview.setTiles(cells.length ? cells : [[t.x, t.z]], cells.length ? "ok" : "bad");
      reason = plan.tiles.length ? `${tr("cost", { cost: plan.cost.toLocaleString() })} · ${plan.tiles.length}${this.start ? "" : " · " + tr("hint.start")}` : translateMessage(plan.message);
      bad = !plan.tiles.length;
      if (plan.tiles.length && plan.message) reason += ` · ${translateMessage(plan.message)}`;
      this.onRotationText("");
    } else if (tool.type === "select") {
      if (this.start) {
        const s = this.clampSelection(this.start.x, this.start.z, t.x, t.z);
        preview.box(s.x0, s.z0, s.x1, s.z1, 0.3, true);
        reason = tr("sel.end", { w: s.x1 - s.x0 + 1, d: s.z1 - s.z0 + 1 });
      } else {
        if (this.selection) preview.box(this.selection.x0, this.selection.z0, this.selection.x1, this.selection.z1, 0.3, true);
        else preview.setTiles([[t.x, t.z]], "warn");
        reason = tr("hint.start");
      }
      this.onRotationText("");
    } else if (tool.type === "stamp" && this.stamp) {
      const o = blueprintOrigin(this.stamp, t.x, t.z);
      const key = `${o.x},${o.z},${this.stampTurns},${this.game.changeStamp},${this.game.sim.money}`;
      if (this.stampCheck?.key !== key) this.stampCheck = { key, res: this.game.checkPaste(this.stamp, o.x, o.z) };
      const res = this.stampCheck.res;
      preview.setCells(res.cells);
      preview.box(o.x, o.z, o.x + this.stamp.w - 1, o.z + this.stamp.d - 1, 0.05, res.ok);
      reason = res.ok ? tr("bp.cost", { cost: res.cost.toLocaleString() }) : `${translateMessage(res.message)} (${tr("cost", { cost: res.cost.toLocaleString() })})`;
      bad = !res.ok;
      this.onRotationText(tr("bp.turn", { name: this.stamp.name || "—", turns: this.stampTurns * 90 }));
    } else if (tool.type === "bulldoze") {
      if (this.start) {
        preview.box(this.start.x, this.start.z, t.x, t.z, 1.2);
        reason = "Click the opposite corner to clear this area.";
      } else {
        preview.setTiles([[t.x, t.z]], "bad");
        reason = "Click the first corner.";
      }
      this.onRotationText("");
    } else if (tool.type === "remove") {
      const b = city.buildingAt(t.x, t.z);
      const cells: [number, number][] = [];
      if (b) for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) cells.push([b.x + dx, b.z + dz]);
      else cells.push([t.x, t.z]);
      preview.setTiles(cells, "bad", b ? 0.1 : 0.06);
      this.onRotationText("");
    } else if (tool.type === "tree") {
      const check = city.checkTree(t.x, t.z);
      preview.setTiles([[t.x, t.z]], check.ok ? "ok" : "bad");
      reason = check.ok ? "" : check.message;
      bad = !check.ok;
      this.onRotationText("");
    } else {
      this.onRotationText("");
    }
    let name = city.describeTile(t.x, t.z);
    const b = city.buildingAt(t.x, t.z);
    if (b?.kind === "myhouse") name = `My house (${MY_HOUSE_LEVELS[city.myHouseLevel - 1].name})`;
    this.hoverEl.replaceChildren();
    const line = document.createElement("div");
    line.textContent = `${name} · `;
    const dim = document.createElement("span");
    dim.className = "dim";
    dim.textContent = `${city.districtName(t.x, t.z)} (${t.x}, ${t.z})`;
    line.append(dim);
    this.hoverEl.append(line);
    // Station display (phase 4, S): the next departures from a stop on a transit line.
    if (b) {
      const deps = this.game.lines.departures(b.id, this.game.clock.hour).filter((d) => d.minutes.length);
      if (deps.length) {
        const dl = document.createElement("div");
        dl.className = "dim";
        dl.textContent = deps.slice(0, 3).map((d) => tr("transit.departs", { line: d.line.id, mins: d.minutes.join(", ") })).join(" · ");
        this.hoverEl.append(dl);
      }
    }
    if (b && hasHours(b.kind)) {
      const h = hoursOf(b.kind);
      const open = isOpen(b.kind, this.game.clock.hour, this.game.clock.day);
      const hl = document.createElement("div");
      hl.className = open ? "dim" : "bad";
      const days = h.weekdays ? tr("hours.weekdays") : h.closedDay !== undefined ? tr("hours.closedOn", { day: tr(`dow.${h.closedDay}` as StringKey) }) : "";
      hl.textContent = `${tr("hours.span", { open: `${h.open}:00`, close: `${h.close}:00` })}${days ? " · " + days : ""} · ${tr(open ? "hours.openNow" : "hours.closedNow")}`;
      this.hoverEl.append(hl);
    }
    if (b?.kind === "pier") {
      const fl = document.createElement("div");
      fl.className = this.game.ferries.linked.has(b.id) ? "dim" : "bad";
      fl.textContent = tr(this.game.ferries.linked.has(b.id) ? "ferry.linked" : "ferry.lonely");
      this.hoverEl.append(fl);
    }
    if (reason) {
      const r = document.createElement("div");
      r.className = bad ? "bad" : "dim";
      r.textContent = reason;
      this.hoverEl.append(r);
    }
    this.hoverEl.style.display = "block";
    this.hoverEl.style.left = `${this.pointer.x}px`;
    this.hoverEl.style.top = `${this.pointer.y}px`;
  }
}
