// Gamepad (phase 3, I; remapping and prompts in phase 4, L6), standard mapping by default: left stick pans the
// map (or walks), right stick turns and tilts, triggers zoom, A clicks at the centre of the screen (or
// interacts while walking), B cancels, Y starts or stops walking, X opens photo mode, Back opens places, Start
// pauses the clock. Buttons, dead zone, stick swap and inverted look are set in Settings (pad-map.ts).
// Polled once a frame; does nothing without a pad. Tested with simulated pads only: real controllers untested.
import type { Game } from "../game/game";
import type { CityRenderer } from "../render/city-renderer";
import { t, type StringKey } from "./i18n";
import { buttonName, loadBindings, readPad, type PadAction, type PadBindings } from "./pad-map";

export interface PadActions {
  clickCentre: () => void;
  cancel: () => void;
  toggleWalk: () => void;
  interact: () => void;
  photo?: () => void;
  places?: () => void;
}

export class GamepadInput {
  private prev: boolean[] = [];
  connected = false;
  bindings: PadBindings = loadBindings();
  private prompt: HTMLElement;
  private promptKey = "";

  constructor(private game: Game, private view: CityRenderer, private actions: PadActions) {
    this.prompt = document.createElement("div");
    this.prompt.id = "pad-prompts";
    this.prompt.setAttribute("aria-live", "polite");
    this.prompt.style.display = "none";
    document.body.append(this.prompt);
  }

  /** The on-screen prompt line for the current bindings and mode. */
  promptText(walking: boolean): string {
    const b = this.bindings;
    const item = (a: PadAction, key: StringKey) => `${buttonName(b, a)} ${t(key)}`;
    const parts = walking
      ? [`${t(b.swapSticks ? "pad.rightStick" : "pad.leftStick")} ${t("pad.walk")}`, item("click", "pad.interact"), item("walk", "pad.stopWalking"), item("run", "pad.run")]
      : [`${t(b.swapSticks ? "pad.rightStick" : "pad.leftStick")} ${t("pad.pan")}`, `${t(b.swapSticks ? "pad.leftStick" : "pad.rightStick")} ${t("pad.turn")}`, `${buttonName(b, "zoomOut")}/${buttonName(b, "zoomIn")} ${t("pad.zoom")}`, item("click", "pad.click"), item("cancel", "pad.cancel"), item("walk", "pad.walk")];
    return parts.join(" · ");
  }

  update(dt: number): void {
    const pads = navigator.getGamepads?.() ?? [];
    const pad = [...pads].find((p) => p && p.connected);
    this.connected = !!pad;
    const p = this.game.player;
    // Prompts show while a pad is connected and follow remapping and walk mode.
    const key = pad ? `${p.active}|${JSON.stringify(this.bindings)}|${document.documentElement.lang}` : "";
    if (key !== this.promptKey) {
      this.promptKey = key;
      this.prompt.style.display = pad ? "block" : "none";
      if (pad) this.prompt.textContent = this.promptText(p.active);
    }
    if (!pad) return;
    const f = readPad(pad, this.prev, this.bindings);
    const [lx, ly] = f.pan, [rx, ry] = f.turn;
    if (p.active) {
      const fw = { x: this.view.controls.target.x - this.view.camera.position.x, z: this.view.controls.target.z - this.view.camera.position.z };
      const len = Math.hypot(fw.x, fw.z) || 1;
      const fx = fw.x / len, fz = fw.z / len;
      p.move(fx * -ly - fz * lx, fz * -ly + fx * lx, dt, f.run);
    } else if (lx || ly) {
      this.view.panBy(lx * dt * this.view.viewDistance * 0.9, -ly * dt * this.view.viewDistance * 0.9);
    }
    if (rx || ry) this.view.rotateBy(-rx * dt * 1.6, ry * dt * 0.9);
    if (Math.abs(f.zoom) > 0.05) this.view.zoomBy(1 - f.zoom * dt * 1.5);
    if (f.pressed.has("click")) (p.active ? this.actions.interact : this.actions.clickCentre)();
    if (f.pressed.has("cancel")) this.actions.cancel();
    if (f.pressed.has("walk")) this.actions.toggleWalk();
    if (f.pressed.has("pause")) this.game.setClockSpeed(this.game.clock.speedIndex === 0 ? 1 : 0);
    if (f.pressed.has("photo")) this.actions.photo?.();
    if (f.pressed.has("places")) this.actions.places?.();
    this.prev = pad.buttons.map((b) => b.pressed);
  }
}
