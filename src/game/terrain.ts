// The generated map: sea, coast, river, beaches, mountains, forests and districts.
import { MAP_SIZE } from "./config";
import { nearestDistrict } from "./districts";
import { fbm } from "./noise";
import { hash2 } from "./rng";

export const Tile = {
  Sea: 0,
  River: 1,
  Beach: 2,
  Grass: 3,
  Mountain: 4,
} as const;

/** Water surface height in world units. */
export const WATER_LEVEL = -0.4;

export interface Terrain {
  size: number;
  /** Tile kind per tile, index `z * size + x`. */
  tiles: Uint8Array;
  /** District id per tile. */
  district: Uint8Array;
  /** Height per tile corner, index `j * (size + 1) + i`. Buildable land is flat at 0. */
  heights: Float32Array;
  /** Tree variant per tile at the start of a new city (0 = none). */
  startTrees: Uint8Array;
}

/** River centre line, in tiles, from the northern mountains to the bay. */
const RIVER_POINTS: [number, number][] = [
  [58, -4], [64, 24], [78, 52], [100, 78], [106, 104], [116, 128], [140, 140], [168, 146], [196, 150], [224, 152],
];

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/** Dense polyline along the river with a half-width at each point. */
function riverPolyline(seed: number): { x: number; z: number; w: number }[] {
  const pts: { x: number; z: number; w: number }[] = [];
  const n = RIVER_POINTS.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = RIVER_POINTS[Math.max(0, i - 1)];
    const p1 = RIVER_POINTS[i];
    const p2 = RIVER_POINTS[i + 1];
    const p3 = RIVER_POINTS[Math.min(n - 1, i + 2)];
    for (let s = 0; s < 24; s++) {
      const t = s / 24;
      const x = catmull(p0[0], p1[0], p2[0], p3[0], t);
      const z = catmull(p0[1], p1[1], p2[1], p3[1], t);
      const along = (i + t) / (n - 1);
      const wobble = (fbm(x, z, seed + 11, 30, 2) - 0.5) * 1.6;
      pts.push({ x, z, w: 2.2 + along * 2.6 + wobble });
    }
  }
  return pts;
}

/** Map styles (phase 4, R): the mainland coast and bay, or an archipelago of islands. */
export type MapStyle = "mainland" | "islands" | "lakes";
export const MAP_STYLES: readonly MapStyle[] = ["mainland", "islands", "lakes"];
/** Map sizes offered by the generator (tiles per side). */
export const MAP_SIZES = [192, 256, 384] as const;

/** Island blobs (centre x, z and radius in 256-map tiles): a main island and three smaller ones. */
const ISLANDS: [number, number, number][] = [[124, 116, 64], [214, 44, 26], [212, 206, 28], [52, 214, 24]];

/** Distance from (x, z) to the segment a-b. */
function segDist(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

export function generateTerrain(seed: number, size = MAP_SIZE, style: MapStyle = "mainland"): Terrain {
  const n = size * size;
  const tiles = new Uint8Array(n);
  const district = new Uint8Array(n);
  const startTrees = new Uint8Array(n);
  const tileHeight = new Float32Array(n);
  const s = size / 256;

  // 1. Sea, mountains and grass.
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const i = z * size + x;
      const coastX = (206 + (fbm(0, z, seed + 1, 40) - 0.5) * 44) * s;
      const coastZ = (226 + (fbm(x, 0, seed + 2, 40) - 0.5) * 30) * s;
      const bayDx = x - 214 * s;
      const bayDz = (z - 160 * s) * 1.4;
      const inBay = Math.hypot(bayDx, bayDz) < (24 + (fbm(x, z, seed + 3, 12) - 0.5) * 10) * s;
      let sea = x > coastX || z > coastZ || inBay || x + z > (430 + (fbm(x, z, seed + 4, 30) - 0.5) * 30) * s;
      const mountN = (18 + fbm(x, 0, seed + 5, 26) * 14) * s - z;
      const mountW = (14 + fbm(0, z, seed + 6, 26) * 12) * s - x;
      let mountain = Math.max(mountN, mountW);
      if (style === "islands") {
        // Land only inside the island blobs (wobbly edges).
        const u = x / s, v = z / s;
        let land = -Infinity;
        for (const [cx, cz, r] of ISLANDS) land = Math.max(land, r * (0.82 + fbm(u, v, seed + 30, 18) * 0.36) - Math.hypot(u - cx, v - cz));
        sea = land < 0;
        // A ridge of hills down the east of the main island, clear of the river (tunnels go through it).
        mountain = (6.5 - segDist(u, v, 166, 72, 172, 120)) * s + (fbm(u, v, seed + 31, 10) - 0.5) * 4 * s;
      }
      if (sea) {
        tiles[i] = Tile.Sea;
        tileHeight[i] = -1.6;
      } else if (mountain > 0) {
        tiles[i] = Tile.Mountain;
        const rough = fbm(x, z, seed + 8, 14, 4);
        tileHeight[i] = Math.min(4 + mountain * 1.1, 26) * (0.55 + rough * 0.9);
      } else {
        tiles[i] = Tile.Grass;
      }
    }
  }

  // 1b. Lakeland (phase 4, V2): the mainland with five lakes, the first at the foot of the northern mountains.
  if (style === "lakes") {
    for (let k = 0; k < 5; k++) {
      const cx = (k === 0 ? 70 : 40 + hash2(k, seed, 61) * 140) * s, cz = (k === 0 ? 26 : 50 + hash2(seed, k, 62) * 140) * s;
      const r = (k === 0 ? 11 : 6 + hash2(k, k + seed, 63) * 6) * s;
      for (let z = Math.floor(cz - r * 1.6); z <= Math.ceil(cz + r * 1.6); z++)
        for (let x = Math.floor(cx - r * 1.6); x <= Math.ceil(cx + r * 1.6); x++) {
          if (x < 0 || z < 0 || x >= size || z >= size) continue;
          const i = z * size + x;
          if (tiles[i] === Tile.Sea) continue;
          if (Math.hypot(x - cx, (z - cz) * 1.25) < r * (0.75 + fbm(x, z, seed + 64 + k, 8) * 0.5)) {
            tiles[i] = Tile.River;
            tileHeight[i] = -1.4;
          }
        }
    }
  }

  // 2. River cut through everything except the open sea.
  for (const p of riverPolyline(seed)) {
    const r = Math.ceil(p.w + 1);
    for (let z = Math.floor(p.z * s) - r; z <= Math.ceil(p.z * s) + r; z++) {
      for (let x = Math.floor(p.x * s) - r; x <= Math.ceil(p.x * s) + r; x++) {
        if (x < 0 || z < 0 || x >= size || z >= size) continue;
        const i = z * size + x;
        if (tiles[i] === Tile.Sea) continue;
        if (Math.hypot(x + 0.5 - p.x * s, z + 0.5 - p.z * s) <= p.w) {
          tiles[i] = Tile.River;
          tileHeight[i] = -1.4;
        }
      }
    }
  }

  // 3. Beaches: land within two tiles of the sea.
  const seaDist = new Uint8Array(n).fill(255);
  let frontier: number[] = [];
  for (let i = 0; i < n; i++) {
    if (tiles[i] === Tile.Sea) {
      seaDist[i] = 0;
      frontier.push(i);
    }
  }
  for (let d = 1; d <= 2; d++) {
    const next: number[] = [];
    for (const i of frontier) {
      const x = i % size;
      const z = (i - x) / size;
      for (const [dx, dz] of NEIGHBOURS) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= size || nz >= size) continue;
        const j = nz * size + nx;
        if (seaDist[j] !== 255 || tiles[j] === Tile.River) continue;
        seaDist[j] = d;
        next.push(j);
        if (tiles[j] === Tile.Grass || (tiles[j] === Tile.Mountain && tileHeight[j] < 6)) {
          tiles[j] = Tile.Beach;
          tileHeight[j] = d === 1 ? -0.5 : -0.18;
        }
      }
    }
    frontier = next;
  }

  // 4. Districts (borders warped a little so they are not straight lines) and start forests.
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const i = z * size + x;
      const wx = (fbm(x, z, seed + 20, 40) - 0.5) * 40;
      const wz = (fbm(x, z, seed + 21, 40) - 0.5) * 40;
      district[i] = nearestDistrict(x / s + wx, z / s + wz);
      const forest = fbm(x, z, seed + 9, 22, 3);
      const t = tiles[i];
      const r = hash2(x, z, seed + 30);
      if (t === Tile.Grass && forest > 0.64 && r < (forest - 0.6) * 3.5) {
        startTrees[i] = 1 + Math.floor(hash2(x, z, seed + 31) * 4);
      } else if (t === Tile.Mountain && tileHeight[i] < 14 && r < 0.55) {
        startTrees[i] = 1 + Math.floor(hash2(x, z, seed + 32) * 4);
      }
    }
  }

  // 5. Corner heights. A corner touching buildable grass is at 0 so every grass tile is flat.
  const heights = new Float32Array((size + 1) * (size + 1));
  for (let j = 0; j <= size; j++) {
    for (let i = 0; i <= size; i++) {
      let sum = 0;
      let count = 0;
      let touchesGrass = false;
      for (let dz = -1; dz <= 0; dz++) {
        for (let dx = -1; dx <= 0; dx++) {
          const x = i + dx;
          const z = j + dz;
          if (x < 0 || z < 0 || x >= size || z >= size) continue;
          const k = z * size + x;
          if (tiles[k] === Tile.Grass) touchesGrass = true;
          sum += tileHeight[k];
          count++;
        }
      }
      heights[j * (size + 1) + i] = touchesGrass ? 0 : count ? sum / count : -1.6;
    }
  }

  return { size, tiles, district, heights, startTrees };
}

/**
 * Waterfalls (phase 4, V2): where water meets a high mountain face. Up to `max` spots, at least 16 tiles apart:
 * the water tile, the direction of the cliff, and the height of its top.
 */
export function waterfallSpots(t: Terrain, max = 6): { x: number; z: number; dir: number; top: number }[] {
  const size = t.size, out: { x: number; z: number; dir: number; top: number }[] = [];
  const corner = (i: number, j: number) => t.heights[j * (size + 1) + i];
  for (let z = 1; z < size - 1 && out.length < max; z += 2)
    for (let x = 1; x < size - 1 && out.length < max; x += 2) {
      if (t.tiles[z * size + x] !== Tile.River) continue;
      for (let d = 0; d < 4; d++) {
        const [dx, dz] = NEIGHBOURS[d];
        if (t.tiles[(z + dz) * size + x + dx] !== Tile.Mountain) continue;
        // The two corners on the shared edge.
        const e = d === 0 ? [corner(x, z), corner(x + 1, z)] : d === 1 ? [corner(x + 1, z), corner(x + 1, z + 1)] : d === 2 ? [corner(x, z + 1), corner(x + 1, z + 1)] : [corner(x, z), corner(x, z + 1)];
        const far = d === 0 ? [corner(x, z - 1), corner(x + 1, z - 1)] : d === 1 ? [corner(x + 2, z), corner(x + 2, z + 1)] : d === 2 ? [corner(x, z + 2), corner(x + 1, z + 2)] : [corner(x - 1, z), corner(x - 1, z + 1)];
        const top = Math.min(...far);
        if (top < 4 || Math.max(...e) > top) continue;
        if (out.some((o) => Math.abs(o.x - x) + Math.abs(o.z - z) < 16)) continue;
        out.push({ x, z, dir: d, top });
        break;
      }
    }
  return out;
}

export const NEIGHBOURS: readonly [number, number][] = [
  [0, -1], // north (dir 0)
  [1, 0], // east (dir 1)
  [0, 1], // south (dir 2)
  [-1, 0], // west (dir 3)
];

export function isWater(t: number): boolean {
  return t === Tile.Sea || t === Tile.River;
}

/** Height of the ground at a world point (bilinear between tile corners). */
export function groundHeight(terrain: Terrain, x: number, z: number): number {
  const size = terrain.size;
  const cx = Math.min(Math.max(x, 0), size - 1e-4);
  const cz = Math.min(Math.max(z, 0), size - 1e-4);
  const i = Math.floor(cx);
  const j = Math.floor(cz);
  const fx = cx - i;
  const fz = cz - j;
  const w = size + 1;
  const h = terrain.heights;
  const a = h[j * w + i];
  const b = h[j * w + i + 1];
  const c = h[(j + 1) * w + i];
  const d = h[(j + 1) * w + i + 1];
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
