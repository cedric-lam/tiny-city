// Lays out the prototype district (streets, lots, poles, wires) and merges everything into a few meshes.
import * as THREE from "three";
import { Rng } from "../../game/rng";
import { Shape } from "../shape";
import { DISTRICT } from "./config";
import {
  COL, LANE_SHOPS, MAIN_STREET_SHOPS, POLE, apartment, carPark, flat, garden, house, keiCar, konbini, park, pick, roundTree, shop,
  shotengaiArch, shotengaiLamp, trafficMirror, utilityPole, vending, type Ctx,
} from "./props";
import { SignList } from "./signs";
import { A_GLOW_LIGHT } from "./toon";

const ROAD = 1;
const MAIN = 2;
const LANE = 3;

const EW_ROADS = new Set([-8, -2, 2, 8, 14, 21, 28, 35, 42]);
const MAIN_Z = 14;
const LANE_Z = 17;
const isNS = (x: number) => (((x - 3) % 8) + 8) % 8 === 0;

export interface DistrictBuild {
  solidCore: THREE.BufferGeometry;
  solidOuter: THREE.BufferGeometry;
  flat: THREE.BufferGeometry;
  signs: THREE.Mesh;
  wires: THREE.BufferGeometry;
  sakura: [number, number][];
  lots: number;
}

export function buildDistrict(): DistrictBuild {
  const { x0, x1, z0, z1 } = DISTRICT;
  const W = x1 - x0 + 1;
  const D = z1 - z0 + 1;
  const r = new Rng(DISTRICT.seed);
  const inCore = (x: number, z: number) => x >= DISTRICT.coreX0 && x <= DISTRICT.coreX1 && z >= DISTRICT.coreZ0 && z <= DISTRICT.coreZ1;

  // ---- road grid ----
  const road = new Uint8Array(W * D);
  const idx = (x: number, z: number) => (z - z0) * W + (x - x0);
  const inside = (x: number, z: number) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  const roadAt = (x: number, z: number) => (inside(x, z) ? road[idx(x, z)] : 0);
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      let t = 0;
      if (isNS(x) || EW_ROADS.has(z)) t = ROAD;
      if (z === MAIN_Z && x >= 4 && x <= 42 && !isNS(x)) t = MAIN;
      if (z === LANE_Z && x >= 28 && x <= 34) t = LANE;
      road[idx(x, z)] = t;
    }
  }

  const coreS = new Shape();
  const outerS = new Shape();
  const flatS = new Shape();
  const signs = new SignList();
  const sakura: [number, number][] = [];
  const wires: number[] = [];
  const taken = new Uint8Array(W * D);
  let lots = 0;

  /** Build a model in local space and drop it into the district at (cx, cz) turned `rot` quarter turns. */
  const put = (cx: number, cz: number, rot: number, detail: boolean, build: (c: Ctx) => void) => {
    const c: Ctx = { s: new Shape(), f: new Shape(), signs: new SignList(), r, detail, sakura: [] };
    build(c);
    (detail ? coreS : outerS).add(c.s, cx, 0, cz, rot);
    flatS.add(c.f, cx, 0, cz, rot);
    c.signs.addTo(signs, cx, cz, rot);
    for (let [x, z] of c.sakura) {
      for (let k = 0; k < rot; k++) [x, z] = [z, -x];
      sakura.push([x + cx, z + cz]);
    }
  };
  const take = (x: number, z: number, w: number, d: number) => {
    for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) taken[idx(x + dx, z + dz)] = 1;
    lots++;
  };
  const free = (x: number, z: number) => inside(x, z) && !roadAt(x, z) && !taken[idx(x, z)];

  // ---- special lots ----
  put(39.5, 25, 0, true, park);
  take(36, 22, 7, 6);
  for (const [kx, kz] of [[28, 15], [12, 22]]) {
    put(kx + 1.5, kz + 1, 2, true, konbini);
    take(kx, kz, 3, 2);
  }

  // ---- shopping street and the izakaya lane ----
  for (let x = 4; x <= 42; x++) {
    for (const [z, rot] of [[MAIN_Z - 1, 0], [MAIN_Z + 1, 2]] as [number, number][]) {
      if (!free(x, z)) continue;
      const kind = MAIN_STREET_SHOPS[(x * 7 + z * 3) % MAIN_STREET_SHOPS.length];
      put(x + 0.5, z + 0.5, rot, inCore(x, z), (c) => shop(c, kind));
      take(x, z, 1, 1);
    }
  }
  for (let x = 28; x <= 34; x++) {
    for (const [z, rot] of [[LANE_Z - 1, 0], [LANE_Z + 1, 2]] as [number, number][]) {
      if (!free(x, z)) continue;
      const kind = LANE_SHOPS[(x + z) % LANE_SHOPS.length];
      put(x + 0.5, z + 0.5, rot, true, (c) => shop(c, kind));
      take(x, z, 1, 1);
    }
  }

  // ---- facing: the direction of an adjacent road (0 south, 1 east, 2 north, 3 west, same as rotation) ----
  const DIRS: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const facing = (x: number, z: number, reach: number): number => {
    for (let k = 1; k <= reach; k++) for (let d = 0; d < 4; d++) if (roadAt(x + DIRS[d][0] * k, z + DIRS[d][1] * k)) return d;
    return -1;
  };

  // ---- small apartment blocks (two tiles along the road) ----
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      if (!free(x, z)) continue;
      const d = facing(x, z, 1);
      if (d < 0 || r.next() > (inCore(x, z) ? 0.13 : 0.2)) continue;
      const [px, pz] = d % 2 === 0 ? [x + 1, z] : [x, z + 1];
      if (!free(px, pz) || facing(px, pz, 1) !== d) continue;
      const cx = d % 2 === 0 ? x + 1 : x + 0.5;
      const cz = d % 2 === 0 ? z + 0.5 : z + 1;
      put(cx, cz, d, inCore(x, z) && inCore(px, pz), apartment);
      take(x, z, d % 2 === 0 ? 2 : 1, d % 2 === 0 ? 1 : 2);
    }
  }

  // ---- houses, gardens and small car parks ----
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      if (!free(x, z)) continue;
      const detail = inCore(x, z);
      const adj = facing(x, z, 1);
      take(x, z, 1, 1);
      if (adj >= 0) {
        // A cherry-tree avenue along the north-south road at x = 19, south of the shopping street.
        const avenue = (x === 18 || x === 20) && z > 21 && z < 35;
        put(x + 0.5, z + 0.5, adj, detail, (c) => house(c, { sakura: avenue }));
        continue;
      }
      const near = facing(x, z, 3);
      const roll = r.next();
      if (roll < 0.3) put(x + 0.5, z + 0.5, 0, detail, garden);
      else if (roll < 0.42) put(x + 0.5, z + 0.5, Math.max(0, near), detail, carPark);
      else put(x + 0.5, z + 0.5, Math.max(0, near), detail, (c) => house(c));
    }
  }

  // ---- road surfaces and paint ----
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      const t = roadAt(x, z);
      if (!t) continue;
      if (t === MAIN) {
        flat(flatS, x, z, x + 1, z + 1, 0.012, 0xdccab0);
        flat(flatS, x + 0.05, z + 0.3, x + 0.95, z + 0.7, 0.014, 0xc88a6e);
        if (x % 2 === 0) flat(flatS, x + 0.45, z + 0.05, x + 0.55, z + 0.95, 0.015, 0xe8dcc4);
        continue;
      }
      if (t === LANE) {
        flat(flatS, x, z, x + 1, z + 1, 0.012, 0xb8b0a2);
        for (let k = 0; k < 4; k++) flat(flatS, x + 0.05 + k * 0.25, z + 0.1, x + 0.2 + k * 0.25, z + 0.9, 0.014, 0xc6beb0);
        continue;
      }
      flat(flatS, x, z, x + 1, z + 1, 0.012, COL.asphalt);
      const ew = roadAt(x - 1, z) && roadAt(x + 1, z);
      const ns = roadAt(x, z - 1) && roadAt(x, z + 1);
      const junction = (roadAt(x - 1, z) || roadAt(x + 1, z)) && (roadAt(x, z - 1) || roadAt(x, z + 1));
      if (junction) continue;
      if (ew || EW_ROADS.has(z)) {
        flat(flatS, x, z + 0.07, x + 1, z + 0.1, 0.014, 0xf4f4f0);
        flat(flatS, x, z + 0.9, x + 1, z + 0.93, 0.014, 0xf4f4f0);
      } else if (ns || isNS(x)) {
        flat(flatS, x + 0.07, z, x + 0.1, z + 1, 0.014, 0xf4f4f0);
        flat(flatS, x + 0.9, z, x + 0.93, z + 1, 0.014, 0xf4f4f0);
      }
    }
  }
  // Zebra crossings next to junctions in the core, and "stop" painted on north-south approaches.
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      if (!isNS(x) || !EW_ROADS.has(z) || !inCore(x, z)) continue;
      for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const tx = x + dx, tz = z + dz;
        if (roadAt(tx, tz) !== ROAD) continue;
        for (let k = 0; k < 5; k++) {
          const a = 0.12 + k * 0.17;
          if (dz) flat(flatS, tx + a, tz + 0.3, tx + a + 0.09, tz + 0.7, 0.016, 0xf8f8f4);
          else flat(flatS, tx + 0.3, tz + a, tx + 0.7, tz + a + 0.09, 0.016, 0xf8f8f4);
        }
      }
      if (roadAt(x, z - 2) === ROAD && z !== MAIN_Z) signs.ground("stop", x + 0.5, z - 1.72, 0.5, 0.22, 2);
      if (roadAt(x, z + 2) === ROAD && z !== MAIN_Z) signs.ground("stop", x + 0.5, z + 1.72, 0.5, 0.22, 0);
      if (r.next() < 0.6) put(x - 0.12, z + 1.12, 0, true, trafficMirror);
    }
  }

  // ---- utility poles and wires ----
  type Pole = { x: number; z: number; alongX: boolean; detail: boolean };
  const lines: Pole[][] = [];
  for (const z of EW_ROADS) {
    if (z === MAIN_Z || z < z0 || z > z1) continue;
    let line: Pole[] = [];
    for (let x = x0 + 1; x <= x1; x += 3) {
      if (roadAt(x, z) !== ROAD || isNS(x)) {
        if (line.length > 1) lines.push(line);
        line = [];
        continue;
      }
      line.push({ x: x + 0.5, z: z + 0.07, alongX: true, detail: inCore(x, z) });
    }
    if (line.length > 1) lines.push(line);
  }
  for (let x = x0; x <= x1; x++) {
    if (!isNS(x)) continue;
    let line: Pole[] = [];
    for (let z = z0 + 1; z <= z1; z += 3) {
      if (roadAt(x, z) !== ROAD || EW_ROADS.has(z) || z === LANE_Z) {
        if (line.length > 1) lines.push(line);
        line = [];
        continue;
      }
      line.push({ x: x + 0.07, z: z + 0.5, alongX: false, detail: inCore(x, z) });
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
      // Attachment points on this pole, in world space.
      const pts = (q: Pole): [number, number, number][] =>
        q.alongX
          ? [[q.x, POLE.armY, q.z - POLE.armHalf], [q.x, POLE.armY, q.z], [q.x, POLE.armY, q.z + POLE.armHalf], [q.x + 0.03, POLE.telecomY, q.z]]
          : [[q.x + POLE.armHalf, POLE.armY, q.z], [q.x, POLE.armY, q.z], [q.x - POLE.armHalf, POLE.armY, q.z], [q.x, POLE.telecomY, q.z - 0.03]];
      if (i > 0 && p.detail && line[i - 1].detail) {
        const a = pts(line[i - 1]);
        const b = pts(p);
        for (let k = 0; k < 4; k++) sagLine(...a[k], ...b[k], k === 3 ? 0.09 : 0.06);
      }
      // Service drops to the houses behind the pole.
      if (p.detail && r.next() < 0.55) {
        const [tx, ty, tz] = pts(p)[3];
        const ex = p.alongX ? p.x + (r.next() - 0.5) * 0.6 : p.x - 0.42;
        const ez = p.alongX ? p.z - 0.42 : p.z + (r.next() - 0.5) * 0.6;
        sagLine(tx, ty, tz, ex, 0.46, ez, 0.05);
      }
    });
  }

  // ---- shopping street: arches, lamps with paper blossoms; lantern strings over the lane ----
  for (const x of [4.25, 42.75]) put(x, MAIN_Z + 0.5, 0, true, shotengaiArch);
  for (let x = 5; x <= 41; x += 2) {
    if (isNS(x)) continue;
    const banner = pick(r, [0xe0587a, 0x2a6ad0, 0xf0c030, 0xd8322c]);
    put(x + 0.5, MAIN_Z + 0.08, 0, inCore(x, MAIN_Z), (c) => shotengaiLamp(c, banner));
    put(x + 0.5, MAIN_Z + 0.92, 2, inCore(x, MAIN_Z), (c) => shotengaiLamp(c, banner));
  }
  const laneS = new Shape();
  for (let x = 28; x <= 34; x++) {
    for (const ox of [0.25, 0.75]) {
      const lx = x + ox;
      const za = LANE_Z - 0.16;
      const zb = LANE_Z + 1.16;
      sagLine(lx, 0.62, za, lx, 0.62, zb, 0.07);
      for (const t of [0.25, 0.5, 0.75]) {
        const y = 0.62 - 0.07 * 4 * t * (1 - t) - 0.06;
        laneS.ball(lx, y, za + (zb - za) * t, 0.035, t === 0.5 ? COL.lanternWhite : COL.lantern, { rings: 3, segments: 6, sy: 1.25, glow: A_GLOW_LIGHT });
      }
    }
  }
  coreS.add(laneS);

  // ---- scattered street life ----
  for (let i = 0; i < 18; i++) {
    const x = Math.floor(DISTRICT.coreX0 + r.next() * (DISTRICT.coreX1 - DISTRICT.coreX0));
    const z = [2, 8, 21, 28, 35][r.int(5)];
    if (roadAt(x, z) !== ROAD || isNS(x)) continue;
    put(x + 0.5, z + 0.72, 0, true, (c) => keiCar(c, 0, 0, "x"));
  }
  for (let i = 0; i < 10; i++) {
    const x = 4 + r.int(38);
    if (isNS(x)) continue;
    put(x + 0.5, MAIN_Z - 0.02, 0, true, (c) => vending(c, 0.3, 0, 0));
  }

  // ---- rice paddies around the town, then hazy hills on the horizon ----
  const fields = new Shape();
  const greens = [0x9cc46e, 0xa2c872, 0x98c06c, 0xa6ca76];
  for (let z = z0 - 30; z < z1 + 30; z += 3) {
    for (let x = x0 - 36; x < x1 + 36; x += 4) {
      if (x + 4 > x0 - 1 && x < x1 + 2 && z + 3 > z0 - 1 && z < z1 + 2) continue;
      flat(fields, x + 0.12, z + 0.12, x + 3.88, z + 2.88, 0.008, pick(r, greens));
    }
  }
  flatS.add(fields);
  const hills = new Shape();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + r.next() * 0.3;
    const dist = 230 + r.next() * 110;
    const rad = 60 + r.next() * 50;
    hills.ball(24 + Math.cos(a) * dist, -rad * 0.6, 18 + Math.sin(a) * dist, rad, pick(r, [0x7aa070, 0x6c9472, 0x84a87c, 0x6a8c78]), { rings: 6, segments: 12, sy: 0.7 });
  }
  for (let i = 0; i < 70; i++) {
    const a = r.next() * Math.PI * 2;
    const dist = 50 + r.next() * 40;
    const c: Ctx = { s: hills, f: flatS, signs, r, detail: false, sakura: [] };
    roundTree(c, 24 + Math.cos(a) * dist, 18 + Math.sin(a) * dist, 2 + r.next() * 1.5);
  }
  outerS.add(hills);

  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute("position", new THREE.Float32BufferAttribute(wires, 3));
  return {
    solidCore: coreS.toGeometry(true),
    solidOuter: outerS.toGeometry(true),
    flat: flatS.toGeometry(false),
    signs: signs.toMesh(),
    wires: wireGeo,
    sakura,
    lots,
  };
}
