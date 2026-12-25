// Camera tours and timelapse (phase 3, I). A tour glides past every district centre and landmark, a few
// seconds each; a timelapse runs the clock fast while the camera circles slowly. Any key, click or wheel
// on the map ends both.
import * as THREE from "three";
import { DISTRICTS } from "../game/districts";
import type { Game } from "../game/game";
import type { CityRenderer } from "../render/city-renderer";

const HOLD = 6;
const MOVE = 3;

export class Tours {
  mode: "none" | "tour" | "timelapse" = "none";
  private stops: [number, number][] = [];
  private i = 0;
  private time = 0;
  private from = new THREE.Vector3();
  private savedSpeed = 1;
  onEnd: () => void = () => {};

  constructor(private game: Game, private view: CityRenderer) {
    const stop = () => this.mode !== "none" && this.stop();
    view.renderer.domElement.addEventListener("pointerdown", stop);
    view.renderer.domElement.addEventListener("wheel", stop);
    window.addEventListener("keydown", stop);
  }

  start(mode: "tour" | "timelapse"): void {
    this.mode = mode;
    this.time = 0;
    this.i = 0;
    this.from.copy(this.view.controls.target);
    if (mode === "tour") {
      const marks = [...this.game.city.buildings.values()].filter((b) => ["tvtower", "temple", "museum", "station", "harbour", "myhouse"].includes(b.kind));
      this.stops = [...DISTRICTS.map((d) => [d.x, d.z] as [number, number]), ...marks.map((b) => [b.x + b.w / 2, b.z + b.d / 2] as [number, number])];
    } else {
      this.savedSpeed = this.game.clock.speedIndex;
      this.game.setClockSpeed(3);
    }
  }

  stop(): void {
    if (this.mode === "timelapse") this.game.setClockSpeed(this.savedSpeed);
    this.mode = "none";
    this.onEnd();
  }

  update(dt: number): void {
    if (this.mode === "none") return;
    this.time += dt;
    if (this.mode === "timelapse") {
      this.view.rotateBy(dt * 0.08);
      return;
    }
    const target = this.stops[this.i];
    if (!target) return this.stop();
    const k = THREE.MathUtils.smoothstep(Math.min(1, this.time / MOVE), 0, 1);
    const c = this.view.controls.target;
    const x = this.from.x + (target[0] - this.from.x) * k, z = this.from.z + (target[1] - this.from.z) * k;
    this.view.panBy(0, 0);
    const dx = x - c.x, dz = z - c.z;
    c.x += dx;
    c.z += dz;
    this.view.camera.position.x += dx;
    this.view.camera.position.z += dz;
    this.view.rotateBy(dt * 0.12);
    if (this.time > MOVE + HOLD) {
      this.from.copy(c);
      this.time = 0;
      this.i++;
    }
  }
}
