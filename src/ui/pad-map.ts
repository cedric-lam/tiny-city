// Gamepad mapping as pure functions (phase 4, L6): dead zones, remapping, stick swap and inverted look, read
// from a plain { axes, buttons } snapshot so tests drive it with fake pads. Real controllers are untested.

export type PadAction = "click" | "cancel" | "walk" | "pause" | "run" | "zoomIn" | "zoomOut" | "photo" | "places";
export const PAD_ACTIONS: readonly PadAction[] = ["click", "cancel", "walk", "pause", "run", "zoomIn", "zoomOut", "photo", "places"];

/** Standard-mapping button names, by index (https://w3c.github.io/gamepad/#remapping). */
export const BUTTON_NAMES = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "Back", "Start", "L3", "R3", "Up", "Down", "Left", "Right", "Home"] as const;

export interface PadBindings {
  buttons: Record<PadAction, number>;
  /** Radial dead zone, 0.05..0.4. */
  dead: number;
  invertY: boolean;
  /** Left stick turns, right stick pans. */
  swapSticks: boolean;
}

export const DEFAULT_BINDINGS: PadBindings = {
  buttons: { click: 0, cancel: 1, walk: 3, pause: 9, run: 10, zoomIn: 7, zoomOut: 6, photo: 2, places: 8 },
  dead: 0.18,
  invertY: false,
  swapSticks: false,
};

const KEY = "tiny-city.pad";

/** Bindings from storage, repaired: unknown actions get their default and indexes must be real buttons. */
export function parseBindings(raw: unknown): PadBindings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<PadBindings>;
  const buttons = { ...DEFAULT_BINDINGS.buttons };
  const rb = (r.buttons && typeof r.buttons === "object" ? r.buttons : {}) as Record<string, unknown>;
  for (const a of PAD_ACTIONS) {
    const v = rb[a];
    if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < BUTTON_NAMES.length) buttons[a] = v;
  }
  const dead = typeof r.dead === "number" && Number.isFinite(r.dead) ? Math.min(0.4, Math.max(0.05, r.dead)) : DEFAULT_BINDINGS.dead;
  return { buttons, dead, invertY: r.invertY === true, swapSticks: r.swapSticks === true };
}

export function loadBindings(): PadBindings {
  try {
    return parseBindings(JSON.parse(localStorage.getItem(KEY) ?? "{}"));
  } catch {
    return parseBindings({});
  }
}

export function saveBindings(b: PadBindings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(b));
  } catch {
    // Not important.
  }
}

/** Actions sharing a button with another action (shown as a warning in Settings). */
export function conflicts(b: PadBindings): PadAction[] {
  const seen = new Map<number, PadAction>();
  const out = new Set<PadAction>();
  for (const a of PAD_ACTIONS) {
    const i = b.buttons[a];
    const other = seen.get(i);
    if (other) out.add(other).add(a);
    else seen.set(i, a);
  }
  return [...out];
}

/**
 * Radial dead zone with rescaling: inside `dead` the stick reads 0; outside, the magnitude is rescaled from
 * 0 at the edge of the zone to 1 at full tilt, keeping the direction. Drifting sticks read exactly 0.
 */
export function stick(x: number, y: number, dead: number): [number, number] {
  const m = Math.hypot(x, y);
  if (!(m > dead)) return [0, 0];
  const k = Math.min(1, (m - dead) / (1 - dead)) / m;
  return [x * k, y * k];
}

export interface PadSnapshot {
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

export interface PadFrame {
  pan: [number, number];
  turn: [number, number];
  /** Positive zooms in. */
  zoom: number;
  run: boolean;
  /** Actions whose button went down this frame. */
  pressed: Set<PadAction>;
}

/** One frame of input from a pad snapshot and the buttons held last frame. */
export function readPad(pad: PadSnapshot, prev: readonly boolean[], b: PadBindings): PadFrame {
  const ax = (i: number) => {
    const v = pad.axes[i];
    return typeof v === "number" && Number.isFinite(v) ? v : 0;
  };
  const left = stick(ax(0), ax(1), b.dead), right = stick(ax(2), ax(3), b.dead);
  const [pan, turn] = b.swapSticks ? [right, left] : [left, right];
  if (b.invertY) turn[1] = -turn[1];
  const held = (i: number) => !!pad.buttons[i]?.pressed;
  const value = (i: number) => {
    const btn = pad.buttons[i];
    if (!btn) return 0;
    const v = Number.isFinite(btn.value) ? btn.value : btn.pressed ? 1 : 0;
    return v > 0.05 ? v : btn.pressed ? 1 : 0;
  };
  const pressed = new Set<PadAction>();
  for (const a of PAD_ACTIONS) if (a !== "zoomIn" && a !== "zoomOut" && a !== "run" && held(b.buttons[a]) && !prev[b.buttons[a]]) pressed.add(a);
  return {
    pan,
    turn,
    zoom: value(b.buttons.zoomIn) - value(b.buttons.zoomOut),
    run: held(b.buttons.run) || held(5),
    pressed,
  };
}

/** Short prompt text for an action, e.g. "A". */
export function buttonName(b: PadBindings, a: PadAction): string {
  return BUTTON_NAMES[b.buttons[a]] ?? "?";
}
