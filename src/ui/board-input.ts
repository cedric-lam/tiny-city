// Pointer and keyboard input on the map: hover preview, click to build, two-click roads, bridges and bulldozing.
// A drag always moves the camera; only a click (little movement) uses the tool.
import { t as tr, type StringKey } from "./i18n";
import { MY_HOUSE_LEVELS, type BuildingKind } from "../game/catalog";
import type { Game } from "../game/game";
import type { CityRenderer } from "../render/city-renderer";
import { confirmBox } from "./modal";
import { PALETTE, type Tool } from "./tools";

const CLICK_SLOP = 6;

export class BoardInput {
  tool: Tool = { type: "none" };
  private manualRot: number | null = null;
  private autoRot = 0;
  private start: { x: number; z: number } | null = null;
  private down: { x: number; y: number; button: number } | null = null;
  private pointer: { x: number; y: number } | null = null;
  private hoverEl: HTMLElement;
  private busy = false;
  onToolChange: (tool: Tool) => void = () => {};
  onRotationText: (text: string) => void = () => {};

  constructor(private game: Game, private view: CityRenderer, canvas: HTMLCanvasElement) {
    this.hoverEl = document.createElement("div");
    this.hoverEl.id = "hover";
    document.body.append(this.hoverEl);
    canvas.addEventListener("pointerdown", (e) => {
      this.down = { x: e.clientX, y: e.clientY, button: e.button };
    });
    canvas.addEventListener("pointermove", (e) => {
      this.pointer = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener("pointerleave", () => {
      this.pointer = null;
    });
    canvas.addEventListener("pointerup", (e) => {
      const d = this.down;
      this.down = null;
      if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > CLICK_SLOP) return;
      if (d.button === 0) this.click(e.clientX, e.clientY);
      else if (d.button === 2) this.cancel();
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("keydown", (e) => this.key(e));
  }

  setTool(tool: Tool): void {
    this.tool = tool;
    this.start = null;
    this.manualRot = null;
    this.onToolChange(tool);
  }

  private cancel(): void {
    if (this.start) this.start = null;
    else this.setTool({ type: "none" });
  }

  private key(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (this.view.previewOn) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      if (k === "z" && !e.shiftKey) { e.preventDefault(); this.game.undo(); }
      else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); this.game.redo(); }
      return;
    }
    if (e.altKey) return;
    if (k === "escape") return this.cancel();
    if (k === "r" && this.tool.type === "build") {
      this.manualRot = ((this.manualRot ?? this.autoRot) + 1) % 4;
      return;
    }
    for (const g of PALETTE) {
      for (const b of g.buttons) {
        if (b.key && b.key.toLowerCase() === k) {
          const same = JSON.stringify(b.tool) === JSON.stringify(this.tool);
          this.setTool(same ? { type: "none" } : b.tool);
          return;
        }
      }
    }
  }

  private async click(cx: number, cy: number): Promise<void> {
    if (this.busy) return;
    const t = this.view.pick(cx, cy);
    if (!t) return;
    const game = this.game;
    const tool = this.tool;
    switch (tool.type) {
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
        else game.bulldoze(this.start.x, this.start.z, t.x, t.z);
        // Roads, paths and rail continue from where the last one ended, so a line can be drawn click by click.
        this.start = (tool.type === "road" || tool.type === "path" || tool.type === "rail") && game.message.ok ? t : null;
        break;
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
          const yes = await confirmBox("Remove your house? Its level is kept, so you can place it again somewhere else.", "Remove my house");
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

  private rotation(kind: BuildingKind, x: number, z: number): number {
    if (this.manualRot !== null) return this.manualRot;
    this.autoRot = this.game.city.bestFacing(kind, x, z, this.autoRot);
    return this.autoRot;
  }

  /** Called every frame: refresh the preview for the tile under the pointer. */
  update(): void {
    const preview = this.view.preview;
    preview.hide();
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
        preview.box(this.start.x, this.start.z, t.x, t.z, 0.15);
        reason = tr("hint.zoneEnd");
      } else {
        preview.setTiles([[t.x, t.z]], "ok");
        reason = tr("hint.start");
      }
      this.onRotationText("");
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
