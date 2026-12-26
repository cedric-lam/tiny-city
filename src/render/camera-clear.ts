// Keeping a scripted camera out of buildings (phase 4, L4): tours used to glide straight through towers.
// Pure maths on a roof-height lookup, so it is unit-tested without a renderer.

/** Height of whatever stands on a world point (roof or ground), in world units. */
export type RoofLookup = (x: number, z: number) => number;

/** Camera offset from its target for a distance, polar angle (from straight up) and azimuth, as in three.js. */
export function orbitOffset(dist: number, phi: number, theta: number): [number, number, number] {
  return [dist * Math.sin(phi) * Math.sin(theta), dist * Math.cos(phi), dist * Math.sin(phi) * Math.cos(theta)];
}

/**
 * True when the camera at this orbit, and its line of sight to the target, stay above the roofs. The first
 * `skipNear` units of the sight line next to the target are not tested: the target is often the foot of the
 * building being shown.
 */
export function orbitClear(tx: number, ty: number, tz: number, dist: number, phi: number, theta: number, roof: RoofLookup, skipNear = 2.5, margin = 0.6): boolean {
  const [ox, oy, oz] = orbitOffset(dist, phi, theta);
  for (let d = Math.min(skipNear, dist); d <= dist + 1e-6; d += 0.35) {
    const k = d / dist;
    const x = tx + ox * k, y = ty + oy * k, z = tz + oz * k;
    // The camera body needs a little more room than the sight line.
    const need = d > dist - 1 ? margin : 0.25;
    if (roof(x, z) + need > y) return false;
  }
  return true;
}

/**
 * Polar angle at or above `phi` (smaller means higher) that clears the roofs, raising the camera in small
 * steps; `minPhi` (nearly overhead) is the last resort.
 */
export function clearPolar(tx: number, ty: number, tz: number, dist: number, phi: number, theta: number, minPhi: number, roof: RoofLookup): number {
  for (let p = phi; p > minPhi; p -= 0.03) if (orbitClear(tx, ty, tz, dist, p, theta, roof)) return p;
  return minPhi;
}
