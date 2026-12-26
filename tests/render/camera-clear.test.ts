import { describe, expect, it } from "vitest";
import { clearPolar, orbitClear, orbitOffset } from "../../src/render/camera-clear";

// A 12-unit tower on the tiles 6..9 x -2..1, east of a target at the origin; flat ground elsewhere.
const roof = (x: number, z: number) => (x >= 6 && x < 9 && z >= -2 && z < 1 ? 12 : 0);

describe("tour camera keeps clear of towers (phase 4, L4)", () => {
  it("a low camera looking through the tower is blocked; raising it clears the view", () => {
    const theta = Math.PI / 2; // camera east of the target
    expect(orbitClear(0, 0, 0, 20, 1.2, theta, roof)).toBe(false);
    const phi = clearPolar(0, 0, 0, 20, 1.2, theta, 0.17, roof);
    expect(phi).toBeLessThan(1.2);
    expect(phi).toBeGreaterThan(0.17);
    expect(orbitClear(0, 0, 0, 20, phi, theta, roof)).toBe(true);
    // The camera body itself is above the roofs where it stands.
    const [ox, oy, oz] = orbitOffset(20, phi, theta);
    expect(oy).toBeGreaterThan(roof(ox, oz));
  });

  it("a clear view is left alone", () => {
    const theta = -Math.PI / 2; // camera west of the target, away from the tower
    expect(clearPolar(0, 0, 0, 20, 1.2, theta, 0.17, roof)).toBe(1.2);
  });

  it("the building at the target does not block (the tour looks at its foot)", () => {
    const own = (x: number, z: number) => (Math.abs(x) < 1.5 && Math.abs(z) < 1.5 ? 30 : 0);
    expect(orbitClear(0, 0, 0, 20, 1.2, 0, own)).toBe(true);
  });

  it("a camera inside a tower is never clear", () => {
    const tall = (x: number) => (x > 10 && x < 30 ? 40 : 0);
    expect(orbitClear(0, 0, 0, 20, 1.3, Math.PI / 2, tall)).toBe(false);
    // Raising the camera takes it back over open ground.
    const phi = clearPolar(0, 0, 0, 20, 1.3, Math.PI / 2, 0.17, tall);
    expect(phi).toBeLessThan(0.6);
    expect(orbitClear(0, 0, 0, 20, phi, Math.PI / 2, tall)).toBe(true);
    // Overhead is the last resort when nothing clears.
    expect(clearPolar(0, 0, 0, 20, 1.3, Math.PI / 2, 0.17, () => 99)).toBe(0.17);
  });
});
