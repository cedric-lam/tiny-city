// Telling taps from drags and pinches (phase 4, L6). Pure: fed pointer events with ids, so tests replay
// touch sequences. A tap uses the tool; a drag pans the camera; a pinch or twist zooms and turns, and never
// uses the tool, even when one finger stays still; a long press on touch cancels like a right click.
// Phase 3 compared each pointer-up with the last pointer-down only, so the still finger of a pinch could
// place a building.

export const CLICK_SLOP = 6;
/** A touch held this long without moving cancels the tool (like a right click). */
export const LONG_PRESS = 0.55;

export type TapResult = { kind: "none" } | { kind: "tap" | "secondary"; x: number; y: number };

interface Touch {
  x0: number;
  y0: number;
  moved: number;
  t0: number;
  button: number;
  touch: boolean;
}

export class TapTracker {
  private live = new Map<number, Touch>();
  /** More than one pointer was down at some point of the current gesture. */
  private multi = false;
  /** A long press already fired for the current gesture. */
  private longFired = false;

  get active(): number {
    return this.live.size;
  }

  /**
   * A pointer went down. `primary` is the browser's isPrimary: the first finger of a new touch gesture (or the
   * mouse). Any pointers still listed then lost their pointer-up (released outside the page, say) and are dropped.
   */
  down(id: number, x: number, y: number, button: number, time: number, touch: boolean, primary = this.live.size === 0): void {
    if (primary) this.live.clear();
    if (this.live.size === 0) {
      this.multi = false;
      this.longFired = false;
    }
    this.live.set(id, { x0: x, y0: y, moved: 0, t0: time, button, touch });
    if (this.live.size > 1) this.multi = true;
  }

  move(id: number, x: number, y: number): void {
    const p = this.live.get(id);
    if (p) p.moved = Math.max(p.moved, Math.hypot(x - p.x0, y - p.y0));
  }

  /** Long-press check, called every frame; returns a secondary action once when a still touch is held. */
  poll(time: number): TapResult {
    if (this.multi || this.longFired || this.live.size !== 1) return { kind: "none" };
    const [p] = this.live.values();
    if (!p.touch || p.moved > CLICK_SLOP || time - p.t0 < LONG_PRESS) return { kind: "none" };
    this.longFired = true;
    return { kind: "secondary", x: p.x0, y: p.y0 };
  }

  up(id: number, x: number, y: number): TapResult {
    const p = this.live.get(id);
    this.live.delete(id);
    if (!p) return { kind: "none" };
    p.moved = Math.max(p.moved, Math.hypot(x - p.x0, y - p.y0));
    if (this.multi || this.longFired || p.moved > CLICK_SLOP) return { kind: "none" };
    if (p.button === 0) return { kind: "tap", x, y };
    if (p.button === 2) return { kind: "secondary", x, y };
    return { kind: "none" };
  }

  /** The browser took the pointer (scrolling, a system gesture): the gesture can no longer be a tap. */
  cancel(id: number): void {
    if (this.live.delete(id)) this.multi = true;
  }
}
