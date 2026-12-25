// Gamepad (phase 3, I), standard mapping: left stick pans the map (or walks), right stick turns and tilts,
// triggers zoom, A clicks at the centre of the screen (or interacts while walking), B cancels, Y starts or
// stops walking, Start pauses the clock. Polled once a frame; does nothing without a pad.
import type { Game } from "../game/game";
import type { CityRenderer } from "../render/city-renderer";

const DEAD = 0.18;

export interface PadActions {
  clickCentre: () => void;
  cancel: () => void;
  toggleWalk: () => void;
  interact: () => void;
}

export class GamepadInput {
  private prev: boolean[] = [];
  connected = false;

  constructor(private game: Game, private view: CityRenderer, private actions: PadActions) {}

  update(dt: number): void {
    const pads = navigator.getGamepads?.() ?? [];
    const pad = [...pads].find((p) => p && p.connected);
    this.connected = !!pad;
    if (!pad) return;
    const ax = (i: number) => {
      const v = pad.axes[i] ?? 0;
      return Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD);
    };
    const held = (i: number) => !!pad.buttons[i]?.pressed;
    const pressed = (i: number) => held(i) && !this.prev[i];
    const lx = ax(0), ly = ax(1), rx = ax(2), ry = ax(3);
    const p = this.game.player;
    if (p.active) {
      const fw = { x: this.view.controls.target.x - this.view.camera.position.x, z: this.view.controls.target.z - this.view.camera.position.z };
      const len = Math.hypot(fw.x, fw.z) || 1;
      const fx = fw.x / len, fz = fw.z / len;
      p.move(fx * -ly - fz * lx, fz * -ly + fx * lx, dt, held(10) || held(5));
    } else if (lx || ly) {
      this.view.panBy(lx * dt * this.view.viewDistance * 0.9, -ly * dt * this.view.viewDistance * 0.9);
    }
    if (rx || ry) this.view.rotateBy(-rx * dt * 1.6, ry * dt * 0.9);
    const zoom = (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0);
    if (Math.abs(zoom) > 0.05) this.view.zoomBy(1 - zoom * dt * 1.5);
    if (pressed(0)) (p.active ? this.actions.interact : this.actions.clickCentre)();
    if (pressed(1)) this.actions.cancel();
    if (pressed(3)) this.actions.toggleWalk();
    if (pressed(9)) this.game.setClockSpeed(this.game.clock.speedIndex === 0 ? 1 : 0);
    this.prev = pad.buttons.map((b) => b.pressed);
  }
}
