// Camera tours and timelapse (phase 3, I). A tour glides past every district centre and landmark, a few
// seconds each; a timelapse runs the clock fast while the camera circles slowly. Any key, click or wheel
// on the map ends both.
import * as THREE from "three";
import { DISTRICTS, districtCentre } from "../game/districts";
import type { Game } from "../game/game";
import { clearPolar } from "../render/camera-clear";
import type { CityRenderer } from "../render/city-renderer";

const HOLD = 6;
const MOVE = 3;
/** How fast the camera may rise to clear a roof, and settle back (radians of tilt a second). */
const RISE = 2.5;
/** Extra height kept between the sight line and the roofs it passes (phase 6 polish). */
const ROOF_MARGIN = 0.35;
const SETTLE = 0.25;
/** Moments of the glide looked ahead (seconds) for roofs, so the camera rises before it reaches a tower. */
const LOOK_AHEAD = [0.3, 0.7, 1.2, 1.8];

export class Tours {
  mode: "none" | "tour" | "timelapse" = "none";
  private stops: [number, number, number][] = [];
  /** The tilt the player had when the tour started; the camera returns to it once the way is clear. */
  private basePhi = 1;
  private fresh = false;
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
    this.basePhi = this.orbit().phi;
    this.fresh = true;
    if (mode === "tour") {
      const marks = [...this.game.city.buildings.values()].filter((b) => ["tvtower", "temple", "museum", "station", "harbour", "myhouse"].includes(b.kind));
      this.stops = [...DISTRICTS.map((d) => [...districtCentre(d.id, this.game.city.size), -1] as [number, number, number]), ...marks.map((b) => [b.x + b.w / 2, b.z + b.d / 2, b.id] as [number, number, number])];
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

  private orbit(): THREE.Spherical {
    return new THREE.Spherical().setFromVector3(new THREE.Vector3().subVectors(this.view.camera.position, this.view.controls.target));
  }

  /** Target point of the glide at a time into the current leg. */
  private glide(target: [number, number, number], time: number): [number, number] {
    const k = THREE.MathUtils.smoothstep(Math.min(1, time / MOVE), 0, 1);
    return [this.from.x + (target[0] - this.from.x) * k, this.from.z + (target[1] - this.from.z) * k];
  }

  /**
   * Tilt the camera up just enough that it and its view of the target stay clear of the roofs, now and a
   * moment ahead, and ease back to the player's tilt when the way is clear.
   */
  private keepClear(dt: number, x: number, z: number, ahead: (t: number) => [number, number], yawRate: number, skipId: number): void {
    const c = this.view.controls;
    const sph = this.orbit();
    const minPhi = c.minPolarAngle + 0.05;
    const city = this.game.city;
    // The building the camera looks at (the landmark, or whatever stands at a district centre) is not in the way.
    const skip = skipId >= 0 ? skipId : (city.buildingAt(Math.floor(x), Math.floor(z))?.id ?? -1);
    // Phase 6 polish: keep the sight line a little above the roofs (a raised path), not just on them.
    const roof = (px: number, pz: number) => this.view.obstacleAt(px, pz, skip) + ROOF_MARGIN;
    // The sight line ends on top of whatever stands at the target point: gliding over a block, the camera
    // looks at its roof.
    const top = (px: number, pz: number) => this.view.obstacleAt(px, pz);
    let need = clearPolar(x, top(x, z), z, sph.radius, this.basePhi, sph.theta, minPhi, roof);
    for (const t of LOOK_AHEAD) {
      const [ax, az] = ahead(t);
      need = Math.min(need, clearPolar(ax, top(ax, az), az, sph.radius, this.basePhi, sph.theta + yawRate * t, minPhi, roof));
    }
    let phi = sph.phi;
    // The first frame of a tour jumps straight to a clear view (the player's own view may be blocked).
    if (this.fresh) phi = Math.min(phi, need);
    else if (need < phi) phi = Math.max(need, phi - RISE * dt);
    else phi = Math.min(need, phi + SETTLE * dt);
    this.fresh = false;
    if (Math.abs(phi - sph.phi) > 1e-5) this.view.rotateBy(0, phi - sph.phi);
  }

  update(dt: number): void {
    if (this.mode === "none") return;
    this.time += dt;
    if (this.mode === "timelapse") {
      this.view.rotateBy(dt * 0.08);
      const t = this.view.controls.target;
      this.keepClear(dt, t.x, t.z, () => [t.x, t.z], 0.08, -1);
      return;
    }
    const target = this.stops[this.i];
    if (!target) return this.stop();
    const c = this.view.controls.target;
    const [x, z] = this.glide(target, this.time);
    const dx = x - c.x, dz = z - c.z;
    c.x += dx;
    c.z += dz;
    this.view.camera.position.x += dx;
    this.view.camera.position.z += dz;
    this.view.rotateBy(dt * 0.12);
    this.keepClear(dt, x, z, (t) => this.glide(target, this.time + t), 0.12, target[2]);
    if (this.time > MOVE + HOLD) {
      this.from.copy(c);
      this.time = 0;
      this.i++;
    }
  }
}
