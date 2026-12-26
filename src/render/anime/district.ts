// Lays out the prototype district and merges it into chunked meshes (so the camera and the shadow pass can skip
// chunks they don't see).
//
// Layout (tiles): a railway along z = 0..1 with the station south of it; a wide avenue (x = 24..27, pavements on
// 24 and 27) running south from the station plaza; the covered-style shopping street along z = 14; an izakaya alley
// along z = 17; narrow residential side streets on a grid. Height falls off from the station: landmarks, then
// mid-rise flats, then two-storey houses. Each residential neighbourhood has its own roof and wall palette.
import * as THREE from "three";
import { Rng } from "../../game/rng";
import { Shape } from "../shape";
import { DISTRICT } from "./config";
import { avenueLamp, avenueTree, catenaryMast, crossingGate, deptStore, mansion, officeTower, plaza, station, tvTower } from "./landmarks";
import {
  COL, LANE_SHOPS, MAIN_STREET_SHOPS, POLE, apartment, carPark, flat, garden, house, keiCar, konbini, park, pick, roundTree, shop,
  shotengaiArch, shotengaiLamp, trafficMirror, utilityPole, vending, type Ctx, type ShopKind,
} from "./props";
import { SignList } from "./signs";
import { A_GLOW_LIGHT } from "./toon";

const ROAD = 1;
const MAIN = 2;
const LANE = 3;
const AVE = 4;
const WALK = 5;
const RAIL = 6;
const CROSS = 7;

const X_ROADS = new Set([-5, 3, 11, 19, 33, 41, 49, 57]);
const Z_ROADS = new Set([-8, -3, 8, 21, 28, 35, 42]);
const RAIL_Z = [0, 1];
const TRACKS = [0.32, 1.02];
const AVE_X0 = 24;
const AVE_X1 = 27;
const AVE_Z0 = 8;
const MAIN_Z = 14;
const MAIN_X = [4, 42];
const LANE_Z = 17;
const LANE_X = [28, 32];
const CHUNK = 16;

/** Wall and roof palettes per neighbourhood. Residential walls are soft; the shopping street is saturated. */
const PALETTES = {
  kawara: { roofs: [0x4a5468, 0x56607a, 0x3e4658, 0x5e6880, 0x48505e], walls: [0xf4ecda, 0xeadcc0, 0xdcc8a8, 0xf2e8d4] },
  akane: { roofs: [0xc8683e, 0xb85a3a, 0xd48a4c, 0xa8503a, 0xc47a52], walls: [0xfaf6ee, 0xf4ecdc, 0xeee4d2, 0xfaf0e0] },
  aoba: { roofs: [0x4e8a7a, 0x5c9a82, 0x3e7468, 0x6a9e8c, 0x5a7090], walls: [0xf2f4ee, 0xe4ecea, 0xf4f0e4, 0xe8eee6] },
  momo: { roofs: [0x8e4e3a, 0x7a5444, 0x9a5c4a, 0x6a4a44, 0xa86a50], walls: [0xf8e4dc, 0xf6dccc, 0xfaeee4, 0xf2e2d2] },
  centre: { roofs: [0x6a7488, 0x7c6a5c, 0x5a6478, 0x8a5a48], walls: [0xf6f2ea, 0xe6e4de, 0xece2d2, 0xdde4ea] },
  outer: { roofs: [0x8a7a72, 0x6a7280, 0x9a7a62, 0x76808a, 0x8e6e5e], walls: [0xf0ebe2, 0xe8e2d8, 0xece6dc] },
};
type PaletteName = keyof typeof PALETTES;

const AVENUE_SHOPS: ShopKind[] = ["cafe", "pharmacy", "clothes", "books", "bakery", "sushi", "karaoke", "udon", "flowers", "ramen"];

export interface Chunk {
  solid: THREE.BufferGeometry;
  flat: THREE.BufferGeometry;
  /** Inside the detailed core (casts shadows). */
  core: boolean;
}

export interface DistrictBuild {
  chunks: Chunk[];
  surroundFlat: THREE.BufferGeometry;
  hills: THREE.BufferGeometry;
  signs: THREE.Mesh;
  wires: THREE.BufferGeometry;
  sakura: [number, number][];
  /** x, y, z, size, colour per halo. */
  glows: number[];
  tracks: number[];
  lots: number;
}

export function buildDistrict(): DistrictBuild {
  const { x0, x1, z0, z1 } = DISTRICT;
  const W = x1 - x0 + 1;
  const D = z1 - z0 + 1;
  const r = new Rng(DISTRICT.seed);
  const inCore = (x: number, z: number) => x >= DISTRICT.coreX0 && x <= DISTRICT.coreX1 && z >= DISTRICT.coreZ0 && z <= DISTRICT.coreZ1;
  const centreZone = (x: number, z: number) => x >= 14 && x <= 37 && z >= 2 && z <= 31;
  const palette = (x: number, z: number): PaletteName => {
    if (!inCore(x, z)) return "outer";
    if (centreZone(x, z)) return "centre";
    if (z < 21) return x < 20 ? "kawara" : "akane";
    return x < 20 ? "aoba" : "momo";
  };

  // ---- road grid ----
  const road = new Uint8Array(W * D);
  const idx = (x: number, z: number) => (z - z0) * W + (x - x0);
  const inside = (x: number, z: number) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  const roadAt = (x: number, z: number) => (inside(x, z) ? road[idx(x, z)] : 0);
  /** Anything a building can face onto. */
  const street = (x: number, z: number) => {
    const t = roadAt(x, z);
    return t !== 0 && t !== RAIL;
  };
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      let t = 0;
      if (RAIL_Z.includes(z)) t = X_ROADS.has(x) ? CROSS : RAIL;
      else {
        if (X_ROADS.has(x) || Z_ROADS.has(z)) t = ROAD;
        if (z === MAIN_Z && x >= MAIN_X[0] && x <= MAIN_X[1]) t = MAIN;
        if (z === LANE_Z && x >= LANE_X[0] && x <= LANE_X[1]) t = LANE;
        if (x >= AVE_X0 && x <= AVE_X1 && z >= AVE_Z0) t = Z_ROADS.has(z) || z === MAIN_Z || (x !== AVE_X0 && x !== AVE_X1) ? AVE : WALK;
      }
      road[idx(x, z)] = t;
    }
  }

  // ---- chunked output ----
  const chunks = new Map<number, { s: Shape; f: Shape; core: boolean }>();
  const chunkFor = (x: number, z: number) => {
    const key = Math.floor((z - z0) / CHUNK) * 100 + Math.floor((x - x0) / CHUNK);
    let ch = chunks.get(key);
    if (!ch) chunks.set(key, (ch = { s: new Shape(), f: new Shape(), core: false }));
    return ch;
  };
  const surroundFlat = new Shape();
  const signs = new SignList();
  const sakura: [number, number][] = [];
  const glows: number[] = [];
  const wires: number[] = [];
  const taken = new Uint8Array(W * D);
  let lots = 0;

  /** Build a model in local space and drop it into the district at (cx, cz) turned `rot` quarter turns. */
  const put = (cx: number, cz: number, rot: number, detail: boolean, build: (c: Ctx) => void) => {
    const dr = new Rng((Math.round(cx * 2) * 73856093) ^ (Math.round(cz * 2) * 19349663) ^ 0x51ed);
    const c: Ctx = { s: new Shape(), f: new Shape(), signs: new SignList(), r, dr, detail, sakura: [], glows: [], lines: [] };
    build(c);
    const ch = chunkFor(Math.floor(cx), Math.floor(cz));
    if (detail) ch.core = true;
    ch.s.add(c.s, cx, 0, cz, rot);
    ch.f.add(c.f, cx, 0, cz, rot);
    c.signs.addTo(signs, cx, cz, rot);
    const turn = (x: number, z: number): [number, number] => {
      for (let k = 0; k < rot; k++) [x, z] = [z, -x];
      return [x + cx, z + cz];
    };
    for (const [x, z] of c.sakura) sakura.push(turn(x, z));
    for (let i = 0; i < c.lines.length; i += 3) {
      const [x, z] = turn(c.lines[i], c.lines[i + 2]);
      wires.push(x, c.lines[i + 1], z);
    }
    for (let i = 0; i < c.glows.length; i += 5) {
      const [x, z] = turn(c.glows[i], c.glows[i + 2]);
      glows.push(x, c.glows[i + 1], z, c.glows[i + 3], c.glows[i + 4]);
    }
  };
  const tileFlat = (x: number, z: number) => chunkFor(x, z).f;
  const take = (x: number, z: number, w: number, d: number) => {
    for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) taken[idx(x + dx, z + dz)] = 1;
    lots++;
  };
  const free = (x: number, z: number) => inside(x, z) && !roadAt(x, z) && !taken[idx(x, z)];
  const freeRect = (x: number, z: number, w: number, d: number) => {
    for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) if (!free(x + dx, z + dz)) return false;
    return true;
  };

  // ---- landmarks and special lots ----
  put(26.5, 3.5, 0, true, station);
  take(20, 2, 13, 3);
  put(26.5, 6.5, 0, true, plaza);
  take(20, 5, 13, 3);
  put(22, 11, 1, true, officeTower);
  take(20, 9, 4, 4);
  put(30.5, 11.5, 3, true, deptStore);
  take(28, 9, 5, 5);
  put(6.5, -5.5, 0, true, tvTower);
  take(5, -7, 3, 3);
  put(37.5, 25, 0, true, park);
  take(34, 22, 7, 6);
  for (const [kx, kz] of [[28, 15], [12, 22]]) {
    put(kx + 1.5, kz + 1, 2, true, konbini);
    take(kx, kz, 3, 2);
  }

  // ---- shopping street and the izakaya alley ----
  for (let x = MAIN_X[0]; x <= MAIN_X[1]; x++) {
    for (const [z, rot] of [[MAIN_Z - 1, 0], [MAIN_Z + 1, 2]] as [number, number][]) {
      if (!free(x, z)) continue;
      const kind = MAIN_STREET_SHOPS[(x * 7 + z * 3) % MAIN_STREET_SHOPS.length];
      const nearAvenue = Math.abs(x - 25.5) < 8;
      const floors = (nearAvenue ? 3 : 2) + (r.next() < 0.35 ? 1 : 0);
      put(x + 0.5, z + 0.5, rot, inCore(x, z), (c) => shop(c, kind, floors));
      take(x, z, 1, 1);
    }
  }
  for (let x = LANE_X[0]; x <= LANE_X[1]; x++) {
    for (const [z, rot] of [[LANE_Z - 1, 0], [LANE_Z + 1, 2]] as [number, number][]) {
      if (!free(x, z)) continue;
      const kind = LANE_SHOPS[(x + z) % LANE_SHOPS.length];
      put(x + 0.5, z + 0.5, rot, true, (c) => shop(c, kind, 2));
      take(x, z, 1, 1);
    }
  }

  const DIRS: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  /** Direction of an adjacent street (0 south, 1 east, 2 north, 3 west, same as rotation), or -1. */
  const facing = (x: number, z: number, reach: number): number => {
    for (let k = 1; k <= reach; k++) for (let d = 0; d < 4; d++) if (street(x + DIRS[d][0] * k, z + DIRS[d][1] * k)) return d;
    return -1;
  };
  /**
   * Try a w (along the street) x dp (deep) lot whose front row starts at (x, z) and faces street direction d.
   * Returns the lot centre or null.
   */
  const lotRect = (x: number, z: number, d: number, w: number, dp: number): { rx: number; rz: number; rw: number; rd: number } | null => {
    let rx = x, rz = z, rw = w, rd = dp;
    if (d === 0) rz = z - dp + 1;
    if (d === 1) { rx = x - dp + 1; rw = dp; rd = w; }
    if (d === 3) { rw = dp; rd = w; }
    if (!freeRect(rx, rz, rw, rd)) return null;
    for (let i = 0; i < w; i++) {
      const fx = d % 2 === 0 ? x + i : x;
      const fz = d % 2 === 0 ? z : z + i;
      if (!street(fx + DIRS[d][0], fz + DIRS[d][1])) return null;
    }
    return { rx, rz, rw, rd };
  };

  // ---- avenue frontage: mixed-use buildings of four to six floors ----
  for (let z = AVE_Z0; z <= z1; z++) {
    for (const [x, d] of [[AVE_X0 - 1, 1], [AVE_X1 + 1, 3]] as [number, number][]) {
      if (!free(x, z)) continue;
      if (r.next() < 0.3) {
        const lot = lotRect(x, z, d, 2, 2);
        if (lot) {
          const floors = z < 30 ? 5 + r.int(2) : 4 + r.int(2);
          put(lot.rx + lot.rw / 2, lot.rz + lot.rd / 2, d, inCore(x, z), (c) => mansion(c, floors, PALETTES.centre.walls));
          take(lot.rx, lot.rz, lot.rw, lot.rd);
          continue;
        }
      }
      const kind = AVENUE_SHOPS[(z * 5 + x) % AVENUE_SHOPS.length];
      const floors = z < 30 ? 4 + r.int(3) : 3 + r.int(2);
      put(x + 0.5, z + 0.5, d, inCore(x, z), (c) => shop(c, kind, floors));
      take(x, z, 1, 1);
    }
  }

  // ---- mid-rise flats near the station, walk-ups elsewhere ----
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      if (!free(x, z)) continue;
      const d = facing(x, z, 1);
      if (d < 0) continue;
      const pal = PALETTES[palette(x, z)];
      if (centreZone(x, z) && r.next() < 0.3) {
        const lot = lotRect(x, z, d, 2, 2);
        if (lot) {
          const floors = 4 + r.int(2);
          put(lot.rx + lot.rw / 2, lot.rz + lot.rd / 2, d, inCore(x, z), (c) => mansion(c, floors, pal.walls));
          take(lot.rx, lot.rz, lot.rw, lot.rd);
          continue;
        }
      }
      if (r.next() < (centreZone(x, z) ? 0.25 : inCore(x, z) ? 0.08 : 0.12)) {
        const lot = lotRect(x, z, d, 2, 1);
        if (lot) {
          const floors = centreZone(x, z) ? 3 + r.int(2) : 2 + r.int(2);
          put(lot.rx + lot.rw / 2, lot.rz + lot.rd / 2, d, inCore(x, z), (c) => apartment(c, floors, pal.walls));
          take(lot.rx, lot.rz, lot.rw, lot.rd);
        }
      }
    }
  }

  // ---- houses, gardens and small car parks ----
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      if (!free(x, z)) continue;
      const detail = inCore(x, z);
      const pal = PALETTES[palette(x, z)];
      const tall = centreZone(x, z) ? 0.45 : 0.05;
      const adj = facing(x, z, 1);
      take(x, z, 1, 1);
      if (adj >= 0) {
        // A cherry-tree street along the side road at x = 19, south of the shopping street.
        const avenue = (x === 18 || x === 20) && z > 21 && z < 35;
        put(x + 0.5, z + 0.5, adj, detail, (c) => house(c, { sakura: avenue, roofs: pal.roofs, walls: pal.walls, tall }));
        continue;
      }
      const near = facing(x, z, 3);
      const roll = r.next();
      if (roll < 0.3) put(x + 0.5, z + 0.5, 0, detail, garden);
      else if (roll < 0.42) put(x + 0.5, z + 0.5, Math.max(0, near), detail, carPark);
      else put(x + 0.5, z + 0.5, Math.max(0, near), detail, (c) => house(c, { roofs: pal.roofs, walls: pal.walls, tall }));
    }
  }

  // ---- road surfaces and paint ----
  const isJunctionRow = (z: number) => Z_ROADS.has(z) || z === MAIN_Z;
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      const t = roadAt(x, z);
      if (!t) continue;
      const f = tileFlat(x, z);
      if (t === MAIN) {
        // Shopping street: bright cream and rose paving.
        flat(f, x, z, x + 1, z + 1, 0.012, 0xf6e0c4);
        flat(f, x + 0.08, z + 0.3, x + 0.92, z + 0.7, 0.014, x % 2 ? 0xf0a090 : 0xf4c070);
        flat(f, x + 0.45, z + 0.05, x + 0.55, z + 0.95, 0.015, 0xfff4e4);
        continue;
      }
      if (t === LANE) {
        flat(f, x, z, x + 1, z + 1, 0.012, 0xa89e90);
        for (let k = 0; k < 4; k++) flat(f, x + 0.05 + k * 0.25, z + 0.12, x + 0.2 + k * 0.25, z + 0.88, 0.014, 0xbab0a2);
        continue;
      }
      if (t === WALK) {
        flat(f, x, z, x + 1, z + 1, 0.03, 0xd8cfc0);
        for (let k = 0; k < 4; k++) flat(f, x + 0.06, z + 0.04 + k * 0.25, x + 0.94, z + 0.06 + k * 0.25, 0.032, 0xc8bca8);
        const kerb = x === AVE_X0 ? x + 0.96 : x;
        flat(f, kerb, z, kerb + 0.04, z + 1, 0.034, 0x8a8a8a);
        continue;
      }
      if (t === AVE) {
        flat(f, x, z, x + 1, z + 1, 0.012, 0x5e6676);
        if (isJunctionRow(z)) continue;
        if (x === AVE_X0 + 2) {
          flat(f, x - 0.035, z, x - 0.01, z + 1, 0.014, 0xf2c838);
          flat(f, x + 0.01, z, x + 0.035, z + 1, 0.014, 0xf2c838);
        }
        flat(f, x + 0.49, z + 0.1, x + 0.51, z + 0.5, 0.014, 0xf4f4f0);
        if (isJunctionRow(z - 1) || isJunctionRow(z + 1)) {
          // Zebra crossing across the avenue next to every junction.
          const zz = isJunctionRow(z - 1) ? z + 0.15 : z + 0.45;
          for (let k = 0; k < 5; k++) flat(f, x + 0.05 + k * 0.19, zz, x + 0.15 + k * 0.19, zz + 0.4, 0.016, 0xf8f8f4);
        }
        continue;
      }
      if (t === RAIL || t === CROSS) {
        if (t === CROSS) {
          flat(f, x, z, x + 1, z + 1, 0.012, 0x6a7080);
          for (let k = 0; k < 6; k++) flat(f, x + 0.02, z + k * 0.17, x + 0.08, z + k * 0.17 + 0.09, 0.016, k % 2 ? 0x1a1a1a : 0xf2d03a);
          for (let k = 0; k < 6; k++) flat(f, x + 0.92, z + k * 0.17, x + 0.98, z + k * 0.17 + 0.09, 0.016, k % 2 ? 0x1a1a1a : 0xf2d03a);
        } else flat(f, x, z, x + 1, z + 1, 0.01, 0x9a9286);
        for (const tz of TRACKS) {
          if (Math.abs(tz - (z + 0.5)) > 0.5) continue;
          if (t === RAIL) {
            flat(f, x, tz - 0.2, x + 1, tz + 0.2, 0.02, 0xb8b0a2);
            for (let k = 0; k < 4; k++) flat(f, x + 0.06 + k * 0.25, tz - 0.14, x + 0.14 + k * 0.25, tz + 0.14, 0.03, 0x6a5444);
          }
          for (const o of [-0.07, 0.07]) flat(f, x, tz + o - 0.012, x + 1, tz + o + 0.012, 0.045, 0xc8ccd2);
        }
        continue;
      }
      // Narrow residential street: asphalt band with white edge lines and concrete gutters.
      const ew = street(x - 1, z) || street(x + 1, z);
      const ns = street(x, z - 1) || street(x, z + 1);
      flat(f, x, z, x + 1, z + 1, 0.011, 0xc6c2b8);
      if (ew && ns) {
        flat(f, x, z, x + 1, z + 1, 0.012, 0x737a88);
        continue;
      }
      if (ew) {
        flat(f, x, z + 0.12, x + 1, z + 0.88, 0.012, 0x737a88);
        flat(f, x, z + 0.16, x + 1, z + 0.18, 0.014, 0xf4f4f0);
        flat(f, x, z + 0.82, x + 1, z + 0.84, 0.014, 0xf4f4f0);
      } else {
        flat(f, x + 0.12, z, x + 0.88, z + 1, 0.012, 0x737a88);
        flat(f, x + 0.16, z, x + 0.18, z + 1, 0.014, 0xf4f4f0);
        flat(f, x + 0.82, z, x + 0.84, z + 1, 0.014, 0xf4f4f0);
      }
    }
  }
  // Zebra crossings and "stop" markings at side-street junctions in the core.
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      if (!X_ROADS.has(x) || !Z_ROADS.has(z) || !inCore(x, z)) continue;
      const f = tileFlat(x, z);
      for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const tx = x + dx, tz = z + dz;
        if (roadAt(tx, tz) !== ROAD) continue;
        for (let k = 0; k < 4; k++) {
          const a = 0.16 + k * 0.18;
          if (dz) flat(f, tx + a, tz + 0.3, tx + a + 0.09, tz + 0.7, 0.016, 0xf8f8f4);
          else flat(f, tx + 0.3, tz + a, tx + 0.7, tz + a + 0.09, 0.016, 0xf8f8f4);
        }
      }
      if (roadAt(x, z - 2) === ROAD) signs.ground("stop", x + 0.5, z - 1.72, 0.45, 0.2, 2);
      if (roadAt(x, z + 2) === ROAD) signs.ground("stop", x + 0.5, z + 1.72, 0.45, 0.2, 0);
      if (r.next() < 0.6) put(x - 0.12, z + 1.12, 0, true, trafficMirror);
    }
  }

  // ---- utility poles and wires (side streets only; the avenue's lines are underground) ----
  type Pole = { x: number; z: number; alongX: boolean; detail: boolean };
  const lines: Pole[][] = [];
  for (const z of Z_ROADS) {
    if (z < z0 || z > z1) continue;
    let line: Pole[] = [];
    for (let x = x0 + 1; x <= x1; x += 3) {
      if (roadAt(x, z) !== ROAD || X_ROADS.has(x)) {
        if (line.length > 1) lines.push(line);
        line = [];
        continue;
      }
      line.push({ x: x + 0.5, z: z + 0.14, alongX: true, detail: inCore(x, z) });
    }
    if (line.length > 1) lines.push(line);
  }
  for (const x of X_ROADS) {
    if (x < x0 || x > x1) continue;
    let line: Pole[] = [];
    for (let z = z0 + 1; z <= z1; z += 3) {
      if (roadAt(x, z) !== ROAD || Z_ROADS.has(z)) {
        if (line.length > 1) lines.push(line);
        line = [];
        continue;
      }
      line.push({ x: x + 0.14, z: z + 0.5, alongX: false, detail: inCore(x, z) });
    }
    if (line.length > 1) lines.push(line);
  }
  const sagLine = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, sag: number) => {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      wires.push(ax + (bx - ax) * t0, ay + (by - ay) * t0 - sag * 4 * t0 * (1 - t0), az + (bz - az) * t0);
      wires.push(ax + (bx - ax) * t1, ay + (by - ay) * t1 - sag * 4 * t1 * (1 - t1), az + (bz - az) * t1);
    }
  };
  for (const line of lines) {
    line.forEach((p, i) => {
      const rot = p.alongX ? 0 : 1;
      put(p.x, p.z, rot, p.detail, (c) => utilityPole(c, i % 3 === 1, i % 2 === 0, p.detail && r.next() < 0.12));
      const pts = (q: Pole): [number, number, number][] =>
        q.alongX
          ? [[q.x, POLE.armY, q.z - POLE.armHalf], [q.x, POLE.armY, q.z], [q.x, POLE.armY, q.z + POLE.armHalf], [q.x + 0.03, POLE.telecomY, q.z]]
          : [[q.x + POLE.armHalf, POLE.armY, q.z], [q.x, POLE.armY, q.z], [q.x - POLE.armHalf, POLE.armY, q.z], [q.x, POLE.telecomY, q.z - 0.03]];
      if (i > 0 && p.detail && line[i - 1].detail) {
        const a = pts(line[i - 1]);
        const b = pts(p);
        for (let k = 0; k < 4; k++) sagLine(...a[k], ...b[k], k === 3 ? 0.09 : 0.06);
      }
      if (p.detail && r.next() < 0.55) {
        const [tx, ty, tz] = pts(p)[3];
        const ex = p.alongX ? p.x + (r.next() - 0.5) * 0.6 : p.x - 0.42;
        const ez = p.alongX ? p.z - 0.42 : p.z + (r.next() - 0.5) * 0.6;
        sagLine(tx, ty, tz, ex, 0.46, ez, 0.05);
      }
    });
  }

  // ---- avenue: street trees and lamps on both pavements ----
  for (let z = AVE_Z0 + 1; z <= z1; z++) {
    if (isJunctionRow(z)) continue;
    for (const [x, rot] of [[AVE_X0 + 0.7, 1], [AVE_X1 + 0.3, 3]] as [number, number][]) {
      if (z % 2 === 0) put(x, z + 0.5, 0, inCore(Math.floor(x), z), avenueTree);
      else if (z % 4 === 1) put(x, z + 0.5, rot, inCore(Math.floor(x), z), avenueLamp);
    }
  }

  // ---- railway: masts, overhead wires, level-crossing gates ----
  for (let x = x0; x <= x1; x += 4) {
    if (X_ROADS.has(x)) continue;
    put(x + 0.5, -0.08, 0, inCore(x, 0), catenaryMast);
  }
  for (const tz of TRACKS) {
    for (let x = x0; x < x1; x += 4) sagLine(x + 0.5, 0.95, tz, x + 4.5, 0.95, tz, 0.03);
  }
  for (const x of X_ROADS) {
    if (x < x0 || x > x1) continue;
    put(x + 0.9, -0.18, 2, inCore(x, 0), crossingGate);
    put(x + 0.1, 2.18, 0, inCore(x, 1), crossingGate);
  }

  // ---- shopping street: arches, blossom lamps and bunting; lantern strings over the alley ----
  for (const x of [MAIN_X[0] + 0.25, MAIN_X[1] + 0.75, AVE_X0 - 0.25, AVE_X1 + 1.25]) put(x, MAIN_Z + 0.5, 0, true, shotengaiArch);
  const flags = [0xff4a6a, 0xffc830, 0x40b0ff, 0x60d060, 0xff8a3a, 0xc070f0];
  for (let x = MAIN_X[0] + 1; x <= MAIN_X[1] - 1; x += 2) {
    if (x >= AVE_X0 - 1 && x <= AVE_X1 + 1) continue;
    const banner = pick(r, [0xff4a7a, 0x2a7af0, 0xffc020, 0xf0302a]);
    put(x + 0.5, MAIN_Z + 0.08, 0, inCore(x, MAIN_Z), (c) => shotengaiLamp(c, banner));
    put(x + 0.5, MAIN_Z + 0.92, 2, inCore(x, MAIN_Z), (c) => shotengaiLamp(c, banner));
    if (!inCore(x, MAIN_Z)) continue;
    // Bunting across the street between the two lamps.
    const f = tileFlat(x, MAIN_Z);
    const za = MAIN_Z + 0.1, zb = MAIN_Z + 0.9, y0 = 0.7;
    sagLine(x + 0.5, y0, za, x + 0.5, y0, zb, 0.08);
    for (let k = 1; k < 8; k++) {
      const t = k / 8;
      const z = za + (zb - za) * t;
      const y = y0 - 0.08 * 4 * t * (1 - t);
      const col = flags[(k + x) % flags.length];
      f.tri([x + 0.5, y, z - 0.035], [x + 0.5, y, z + 0.035], [x + 0.5, y - 0.07, z], col);
      f.tri([x + 0.5, y, z + 0.035], [x + 0.5, y, z - 0.035], [x + 0.5, y - 0.07, z], col);
    }
  }
  const laneCh = chunkFor(LANE_X[0], LANE_Z);
  for (let x = LANE_X[0]; x <= LANE_X[1]; x++) {
    for (const ox of [0.25, 0.75]) {
      const lx = x + ox;
      const za = LANE_Z - 0.16;
      const zb = LANE_Z + 1.16;
      sagLine(lx, 0.62, za, lx, 0.62, zb, 0.07);
      for (const t of [0.25, 0.5, 0.75]) {
        const y = 0.62 - 0.07 * 4 * t * (1 - t) - 0.06;
        const z = za + (zb - za) * t;
        const col = t === 0.5 ? COL.lanternWhite : COL.lantern;
        laneCh.s.ball(lx, y, z, 0.035, col, { rings: 3, segments: 6, sy: 1.25, glow: A_GLOW_LIGHT });
        glows.push(lx, y, z, 0.32, t === 0.5 ? 0xffe0a8 : 0xff7048);
      }
    }
  }

  // ---- parked cars and vending machines ----
  for (let i = 0; i < 18; i++) {
    const x = Math.floor(DISTRICT.coreX0 + r.next() * (DISTRICT.coreX1 - DISTRICT.coreX0));
    const z = [21, 28, 35, -3][r.int(4)];
    if (roadAt(x, z) !== ROAD || X_ROADS.has(x)) continue;
    put(x + 0.5, z + 0.7, 0, true, (c) => keiCar(c, 0, 0, "x"));
  }
  for (let i = 0; i < 10; i++) {
    const x = MAIN_X[0] + r.int(MAIN_X[1] - MAIN_X[0]);
    if (X_ROADS.has(x) || (x >= AVE_X0 && x <= AVE_X1)) continue;
    put(x + 0.5, MAIN_Z - 0.02, 0, true, (c) => vending(c, 0.3, 0, 0));
  }

  // ---- rice paddies around the town, then hazy hills on the horizon ----
  const greens = [0x9ab878, 0xa2bc7e, 0x92b272, 0xa8c286];
  for (let z = z0 - 30; z < z1 + 30; z += 3) {
    for (let x = x0 - 36; x < x1 + 36; x += 4) {
      if (x + 4 > x0 - 1 && x < x1 + 2 && z + 3 > z0 - 1 && z < z1 + 2) continue;
      flat(surroundFlat, x + 0.12, z + 0.12, x + 3.88, z + 2.88, 0.008, pick(r, greens));
    }
  }
  // The round hills of round 2 are replaced by layered ridgelines (anime-preview.ts). The random draws stay,
  // so everything placed after this keeps its round-2 position.
  const hills = new Shape();
  for (let i = 0; i < 16; i++) for (let k = 0; k < 4; k++) r.next();
  for (let i = 0; i < 70; i++) {
    const a = r.next() * Math.PI * 2;
    const dist = 50 + r.next() * 40;
    const c: Ctx = { s: hills, f: surroundFlat, signs, r, dr: r, detail: false, sakura: [], glows: [], lines: [] };
    roundTree(c, 24 + Math.cos(a) * dist, 18 + Math.sin(a) * dist, 2 + r.next() * 1.5);
  }

  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute("position", new THREE.Float32BufferAttribute(wires, 3));
  return {
    chunks: [...chunks.values()].filter((c) => c.s.vertexCount || c.f.vertexCount).map((c) => ({ solid: c.s.toGeometry(true), flat: c.f.toGeometry(false), core: c.core })),
    surroundFlat: surroundFlat.toGeometry(false),
    hills: hills.toGeometry(false),
    signs: signs.toMesh(),
    wires: wireGeo,
    sakura,
    glows,
    tracks: TRACKS,
    lots,
  };
}
