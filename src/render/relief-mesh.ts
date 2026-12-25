// Hills mesh (phase 4, L1): the tiles inside the relief box, each with its own four corners, plus a wall wherever
// two neighbours meet at different heights: stone retaining walls where a tile is held flat (a wall, a building,
// a road), earth and rock elsewhere (a raised bank by the water or the mountains).
import * as THREE from "three";
import type { City } from "../game/city";
import { cornerColour } from "./terrain-mesh";
import { Tile } from "../game/terrain";

const STONE = new THREE.Color(0xbdb4a2);
const STONE_DARK = new THREE.Color(0x968c7a);
const EARTH = new THREE.Color(0x9a8466);
const EPS = 1e-3;
const HIGH = new THREE.Color(0xc8d48a);
const SLOPE = new THREE.Color(0x7e8f52);

/** Grass a little sunnier higher up, and darker on slopes, so hills read from above. */
function shade(out: THREE.Color, base: THREE.Color, h: number, slope: number): THREE.Color {
  out.copy(base).lerp(HIGH, Math.min(0.35, h * 0.12));
  return out.lerp(SLOPE, Math.min(0.45, slope * 1.6));
}

export function buildReliefGeometry(city: City): THREE.BufferGeometry | null {
  const R = city.relief;
  if (!R.hasRelief) return null;
  const [x0, z0, x1, z1] = R.box;
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const cc = [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()];
  const t = [0, 0, 0, 0], u = [0, 0, 0, 0];
  const push = (x: number, y: number, z: number, colour: THREE.Color) => {
    pos.push(x, y, z);
    col.push(colour.r, colour.g, colour.b);
  };
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      R.tileCorners(x, z, t);
      cornerColour(city.terrain, x, z, cc[0]);
      cornerColour(city.terrain, x + 1, z, cc[1]);
      cornerColour(city.terrain, x + 1, z + 1, cc[2]);
      cornerColour(city.terrain, x, z + 1, cc[3]);
      if (city.terrain.tiles[city.index(x, z)] === Tile.Grass) {
        const slope = Math.max(...t) - Math.min(...t);
        for (let k = 0; k < 4; k++) shade(cc[k], cc[k], Math.max(0, t[k]), slope);
      }
      // Same winding as the ground mesh: (nw, sw, ne), (ne, sw, se).
      push(x, t[0], z, cc[0]);
      push(x, t[3], z + 1, cc[3]);
      push(x + 1, t[1], z, cc[1]);
      push(x + 1, t[1], z, cc[1]);
      push(x, t[3], z + 1, cc[3]);
      push(x + 1, t[2], z + 1, cc[2]);
    }
  // Walls on east and south edges (and the box's own west and north edges, from the tile outside).
  const wall = (ax: number, az: number, bx: number, bz: number, a0: number, a1: number, b0: number, b1: number, held: boolean) => {
    if (Math.abs(a0 - b0) < EPS && Math.abs(a1 - b1) < EPS) return;
    const top = held ? STONE : EARTH;
    const low = held ? STONE_DARK : EARTH;
    // Both windings: the side facing the camera is drawn, the other is culled.
    const quad = (p: number[][], cs: THREE.Color[]) => {
      push(p[0][0], p[0][1], p[0][2], cs[0]);
      push(p[1][0], p[1][1], p[1][2], cs[1]);
      push(p[2][0], p[2][1], p[2][2], cs[2]);
      push(p[0][0], p[0][1], p[0][2], cs[0]);
      push(p[2][0], p[2][1], p[2][2], cs[2]);
      push(p[3][0], p[3][1], p[3][2], cs[3]);
    };
    const hiA = Math.max(a0, b0), loA = Math.min(a0, b0), hiB = Math.max(a1, b1), loB = Math.min(a1, b1);
    const p = [[ax, hiA, az], [bx, hiB, bz], [bx, loB, bz], [ax, loA, az]];
    quad(p, [top, top, low, low]);
    quad([p[0], p[3], p[2], p[1]], [top, low, low, top]);
  };
  for (let z = z0 - 1; z <= z1; z++)
    for (let x = x0 - 1; x <= x1; x++) {
      if (!city.inBounds(x, z) && !city.inBounds(x + 1, z) && !city.inBounds(x, z + 1)) continue;
      const inside = R.inBox(x, z);
      R.tileCorners(x, z, t);
      const heldT = R.isHeld(x, z);
      if (inside || R.inBox(x + 1, z)) {
        if (city.inBounds(x + 1, z)) {
          R.tileCorners(x + 1, z, u);
          wall(x + 1, z, x + 1, z + 1, t[1], t[2], u[0], u[3], heldT || R.isHeld(x + 1, z));
        }
      }
      if (inside || R.inBox(x, z + 1)) {
        if (city.inBounds(x, z + 1)) {
          R.tileCorners(x, z + 1, u);
          wall(x, z + 1, x + 1, z + 1, t[3], t[2], u[0], u[1], heldT || R.isHeld(x, z + 1));
        }
      }
    }
  void c;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aGlow", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
