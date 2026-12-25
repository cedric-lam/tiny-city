import { describe, expect, it } from "vitest";
import { CLICK_SLOP, LONG_PRESS, TapTracker } from "../../src/ui/gestures";
import { DEFAULT_BINDINGS, conflicts, parseBindings, readPad, stick, type PadSnapshot } from "../../src/ui/pad-map";

/** A fake standard-mapping pad: 4 axes, 17 buttons. */
function pad(axes: number[] = [0, 0, 0, 0], down: number[] = [], values: Record<number, number> = {}): PadSnapshot {
  return { axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: values[i] ?? (down.includes(i) ? 1 : 0) })) };
}

describe("gamepad mapping (phase 4, L6; simulated pads only)", () => {
  it("radial dead zone: drift reads zero, full tilt reads one, direction is kept", () => {
    expect(stick(0.1, 0.1, 0.18)).toEqual([0, 0]);
    expect(stick(0.17, 0, 0.18)).toEqual([0, 0]);
    const [x, y] = stick(1, 0, 0.18);
    expect(x).toBeCloseTo(1);
    expect(y).toBe(0);
    // Diagonal full tilt is clamped to length 1, not 1.41.
    const d = stick(1, 1, 0.18);
    expect(Math.hypot(d[0], d[1])).toBeCloseTo(1);
    // Just past the zone the output starts near zero (no jump).
    expect(Math.hypot(...stick(0.2, 0, 0.18))).toBeLessThan(0.03);
    expect(stick(NaN, 0, 0.18)).toEqual([0, 0]);
  });

  it("buttons fire once per press; the triggers zoom by how far they are pulled", () => {
    const b = DEFAULT_BINDINGS;
    let f = readPad(pad([0, 0, 0, 0], [0]), [], b);
    expect(f.pressed.has("click")).toBe(true);
    const held = pad([0, 0, 0, 0], [0]).buttons.map((x) => x.pressed);
    f = readPad(pad([0, 0, 0, 0], [0]), held, b);
    expect(f.pressed.has("click")).toBe(false);
    f = readPad(pad([0, 0, 0, 0], [], { 7: 0.5 }), [], b);
    expect(f.zoom).toBeCloseTo(0.5);
    f = readPad(pad([0, 0, 0, 0], [6], { 6: 1 }), [], b);
    expect(f.zoom).toBeCloseTo(-1);
  });

  it("remapping, stick swap and inverted look", () => {
    const b = parseBindings({ buttons: { click: 2, photo: 0 }, swapSticks: true, invertY: true });
    let f = readPad(pad([0, 0, 0, 0], [2]), [], b);
    expect(f.pressed.has("click")).toBe(true);
    f = readPad(pad([0, 0, 0, 0], [0]), [], b);
    expect(f.pressed.has("photo")).toBe(true);
    expect(f.pressed.has("click")).toBe(false);
    f = readPad(pad([0.9, 0, 0, 0.9]), [], b);
    // Left stick now turns, right stick pans; look is inverted.
    expect(f.turn[0]).toBeGreaterThan(0.8);
    expect(f.pan[1]).toBeGreaterThan(0.8);
    const g = readPad(pad([0, 0.9, 0, 0]), [], b);
    expect(g.turn[1]).toBeLessThan(-0.8);
  });

  it("stored bindings are repaired, and shared buttons are reported", () => {
    const b = parseBindings({ buttons: { click: 99, cancel: -1, walk: "x", pause: 3 }, dead: 5 });
    expect(b.buttons.click).toBe(DEFAULT_BINDINGS.buttons.click);
    expect(b.buttons.cancel).toBe(DEFAULT_BINDINGS.buttons.cancel);
    expect(b.dead).toBe(0.4);
    // pause on 3 (Y) collides with walk (Y).
    expect(conflicts(b).sort()).toEqual(["pause", "walk"]);
    expect(conflicts(DEFAULT_BINDINGS)).toEqual([]);
    expect(parseBindings(null)).toEqual(DEFAULT_BINDINGS);
  });
});

describe("touch gestures (phase 4, L6; simulated touches only)", () => {
  it("a tap uses the tool; a drag does not", () => {
    const t = new TapTracker();
    t.down(1, 100, 100, 0, 0, true);
    expect(t.up(1, 102, 101)).toEqual({ kind: "tap", x: 102, y: 101 });
    t.down(2, 100, 100, 0, 1, true);
    t.move(2, 140, 100);
    expect(t.up(2, 101, 100).kind).toBe("none"); // came back, but it was a drag
  });

  it("a pinch never uses the tool, even when one finger stays still", () => {
    const t = new TapTracker();
    t.down(1, 100, 100, 0, 0, true); // still finger
    t.down(2, 200, 200, 0, 0.05, true);
    for (let k = 1; k <= 10; k++) t.move(2, 200 + k * 8, 200 + k * 8);
    expect(t.up(1, 100, 100).kind).toBe("none");
    expect(t.up(2, 280, 280).kind).toBe("none");
    // The phase-3 bug: finger 2 lifts first, finger 1 last, still near its start.
    t.down(1, 100, 100, 0, 2, true);
    t.down(2, 104, 102, 0, 2.02, true);
    expect(t.up(2, 104, 102).kind).toBe("none");
    expect(t.up(1, 100, 100).kind).toBe("none");
    // The next single tap works again.
    t.down(3, 50, 50, 0, 3, true);
    expect(t.up(3, 50, 50).kind).toBe("tap");
  });

  it("a long still press cancels once; a long drag does not", () => {
    const t = new TapTracker();
    t.down(1, 10, 10, 0, 0, true);
    expect(t.poll(LONG_PRESS - 0.1).kind).toBe("none");
    expect(t.poll(LONG_PRESS + 0.01).kind).toBe("secondary");
    expect(t.poll(LONG_PRESS + 0.5).kind).toBe("none");
    expect(t.up(1, 10, 10).kind).toBe("none"); // no tap after the long press
    t.down(2, 10, 10, 0, 5, true);
    t.move(2, 10 + CLICK_SLOP + 4, 10);
    expect(t.poll(5 + LONG_PRESS + 0.1).kind).toBe("none");
    // A mouse held still is not a long press.
    t.up(2, 30, 10);
    t.down(3, 10, 10, 0, 9, false);
    expect(t.poll(9 + 2).kind).toBe("none");
    expect(t.up(3, 10, 10).kind).toBe("tap");
  });

  it("right click cancels; a cancelled pointer is not a tap", () => {
    const t = new TapTracker();
    t.down(1, 10, 10, 2, 0, false);
    expect(t.up(1, 10, 10).kind).toBe("secondary");
    t.down(2, 10, 10, 0, 1, true);
    t.cancel(2);
    expect(t.up(2, 10, 10).kind).toBe("none");
  });
});

describe("lost pointer-ups", () => {
  it("a new primary touch drops pointers whose pointer-up never came", () => {
    const t = new TapTracker();
    t.down(1, 10, 10, 0, 0, true, true);
    // Pointer 1's up is lost; much later a new gesture starts.
    expect(t.poll(0.2).kind).toBe("none");
    t.down(7, 50, 50, 0, 30, true, true);
    expect(t.active).toBe(1);
    expect(t.up(7, 50, 50).kind).toBe("tap");
  });
});
