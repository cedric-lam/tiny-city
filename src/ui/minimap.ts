// Minimap (phase 3, I): the whole map at the bottom right: land, water, roads, rail and buildings, with the
// view centre and its facing. Click or drag on it to move the view there. N or the 🗺 button shows and hides it.
import type { Game } from "../game/game";
import type { CityRenderer } from "../render/city-renderer";
import { Tile, isWater } from "../game/terrain";
import { t } from "./i18n";

const SIZE = 192;

export class Minimap {
  readonly canvas: HTMLCanvasElement;
  private base: ImageData | null = null;
  private seen = "";
  private timer = 0;
  visible = true;

  constructor(private game: Game, private view: CityRenderer) {
    this.canvas = document.createElement("canvas");
    this.canvas.id = "minimap";
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    this.canvas.setAttribute("role", "img");
    this.canvas.setAttribute("aria-label", t("map.label"));
    document.body.append(this.canvas);
    let dragging = false;
    const go = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      const s = this.game.city.size;
      const x = ((e.clientX - r.left) / r.width) * s, z = ((e.clientY - r.top) / r.height) * s;
      this.view.focus(x, z, this.view.viewDistance);
    };
    this.canvas.addEventListener("pointerdown", (e) => {
      dragging = true;
      this.canvas.setPointerCapture(e.pointerId);
      go(e);
    });
    this.canvas.addEventListener("pointermove", (e) => dragging && go(e));
    this.canvas.addEventListener("pointerup", () => (dragging = false));
    try {
      this.visible = localStorage.getItem("tiny-city.minimap") !== "off";
    } catch {
      // Storage blocked: shown.
    }
  }

  toggle(): void {
    this.visible = !this.visible;
    try {
      localStorage.setItem("tiny-city.minimap", this.visible ? "on" : "off");
    } catch {
      // Not important.
    }
  }

  private redraw(): void {
    const c = this.game.city;
    const s = c.size;
    const ctx = this.canvas.getContext("2d")!;
    const img = ctx.createImageData(s, s);
    const d = img.data;
    for (let i = 0; i < s * s; i++) {
      const tile = c.terrain.tiles[i];
      let rgb: [number, number, number] = tile === Tile.Grass ? [128, 168, 96] : tile === Tile.Beach ? [220, 206, 160] : tile === Tile.Mountain ? [120, 112, 100] : [70, 120, 180];
      if (isWater(tile)) rgb = [70, 120, 180];
      if (c.trees[i]) rgb = [86, 128, 70];
      if (c.zones[i]) rgb = [rgb[0] + 20, rgb[1] + 20, rgb[2] - 10];
      if (c.ways[i]) rgb = c.ways[i] === 1 ? [210, 190, 150] : [90, 84, 80];
      if (c.roads[i]) rgb = [60, 60, 66];
      if (c.occupancy[i] >= 0) {
        const b = c.buildings.get(c.occupancy[i]);
        rgb = b?.kind === "myhouse" ? [255, 200, 80] : b?.kind === "park" || b?.kind === "plaza" ? [100, 190, 90] : [236, 226, 210];
      }
      d.set([rgb[0], rgb[1], rgb[2], 255], i * 4);
    }
    // Draw at map size, then scale onto the canvas.
    const tmp = document.createElement("canvas");
    tmp.width = s;
    tmp.height = s;
    tmp.getContext("2d")!.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, SIZE, SIZE);
    this.base = ctx.getImageData(0, 0, SIZE, SIZE);
  }

  update(dt: number): void {
    this.canvas.style.display = this.visible && !this.view.previewOn ? "block" : "none";
    if (!this.visible) return;
    const c = this.game.city;
    const key = `${c.roadsRevision}:${c.buildingsRevision}:${c.waysRevision}:${c.zonesRevision}:${c.terrainRevision}:${c.treesRevision}`;
    this.timer -= dt;
    if (key !== this.seen && this.timer <= 0) {
      this.seen = key;
      this.timer = 1;
      this.redraw();
    }
    if (!this.base) return;
    const ctx = this.canvas.getContext("2d")!;
    ctx.putImageData(this.base, 0, 0);
    const k = SIZE / c.size;
    const tg = this.view.controls.target;
    const cam = this.view.camera.position;
    const half = Math.max(3, this.view.viewDistance * 0.55) * k;
    const ang = Math.atan2(tg.x - cam.x, tg.z - cam.z);
    ctx.save();
    ctx.translate(tg.x * k, tg.z * k);
    ctx.rotate(-ang);
    ctx.strokeStyle = "#ffe08a";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-half, -half * 0.7, half * 2, half * 1.4);
    ctx.beginPath();
    ctx.moveTo(0, half * 0.7);
    ctx.lineTo(0, half * 0.7 + 6);
    ctx.stroke();
    ctx.restore();
    const p = this.game.player;
    if (p.active) {
      ctx.fillStyle = "#ff5050";
      ctx.beginPath();
      ctx.arc(p.x * k, p.z * k, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
