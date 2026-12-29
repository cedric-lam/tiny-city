// Anime-style models for the buildable city: one model per (game building kind, variant, district style), built
// from the prototype district's props and squeezed to the game footprint. Each model is built around the centre of
// its footprint at ground level, front facing +z (the same convention as render/models.ts), so the instanced
// building layer can place it with the building's rotation.
import * as THREE from "three";
import { CATALOG, MY_HOUSE_LEVELS, type BuildingKind } from "../../game/catalog";
import type { DistrictStyle } from "../../game/districts";
import { Rng } from "../../game/rng";
import { Shape } from "../shape";
import { mansion, tvTower } from "./landmarks";
import {
  COL, LANE_SHOPS, MAIN_STREET_SHOPS, antenna, apartment, blockDetail, bodyWindows, cherryTree, faceQuad, flat, garden,
  glow, house, konbini, pick, roundTree, shop, vending, waterTank, type Ctx, type ShopKind,
} from "./props";
import { SignList, setCustomSignTexts, type SignName } from "./signs";
import { A_GLOW_LIGHT, A_GLOW_WINDOW, A_GLOW_WINDOW_LIT } from "./toon";
import { airport, campsite, cinema, customLook, containerPort, floodWall, gasPlant, hotel, onsen, reserve, ryokan, stadium, theatre, university, windTurbine, transitStop, crownTower, danchi, farmhouse, machiya, mixedUse, modernHouse, nightMarket, playground, rowHouses, shopDecor, shrine, terraceTower } from "./variants";
import type { BuildingLook } from "../../game/content-pack";

/** Palettes and habits per district style. */
interface StyleSpec {
  roofs: readonly number[];
  walls: readonly number[];
  /** Chance of a third storey on houses. */
  tall: number;
  /** Houses get a cherry tree in the garden (one variant in four). */
  sakura: boolean;
  /** Shop kinds used for the generic 1 x 1 shops of this district. */
  lane: readonly ShopKind[];
  /** Extra floors on apartments and offices (downtown is taller, old town lower). */
  lift: number;
}

export const STYLES: Record<DistrictStyle, StyleSpec> = {
  downtown: { roofs: [0x6a7488, 0x7c6a5c, 0x5a6478, 0x8a5a48], walls: [0xf6f2ea, 0xe6e4de, 0xece2d2, 0xdde4ea], tall: 0.4, sakura: false, lane: MAIN_STREET_SHOPS, lift: 3 },
  oldtown: { roofs: [0x4a5468, 0x56607a, 0x3e4658, 0x5e6880, 0x48505e], walls: [0xf4ecda, 0xeadcc0, 0xdcc8a8, 0xf2e8d4], tall: 0, sakura: true, lane: LANE_SHOPS, lift: -1 },
  riverside: { roofs: [0x4e8a7a, 0x5c9a82, 0x3e7468, 0x6a9e8c, 0x5a7090], walls: [0xf2f4ee, 0xe4ecea, 0xf4f0e4, 0xe8eee6], tall: 0.2, sakura: true, lane: MAIN_STREET_SHOPS, lift: 0 },
  harbour: { roofs: [0x8a7a72, 0x6a7280, 0x9a7a62, 0x76808a, 0x8e6e5e], walls: [0xf0ebe2, 0xe8e2d8, 0xece6dc, 0xdfe6ea], tall: 0.15, sakura: false, lane: ["sushi", "udon", "ramen", "izakaya", "cafe"], lift: 0 },
  suburb: { roofs: [0xc8683e, 0xb85a3a, 0xd48a4c, 0xa8503a, 0xc47a52], walls: [0xfaf6ee, 0xf4ecdc, 0xeee4d2, 0xfaf0e0], tall: 0.1, sakura: true, lane: ["bakery", "cafe", "flowers", "pharmacy"], lift: -1 },
  market: { roofs: [0x8e4e3a, 0x7a5444, 0x9a5c4a, 0x6a4a44, 0xa86a50], walls: [0xf8e4dc, 0xf6dccc, 0xfaeee4, 0xf2e2d2], tall: 0.3, sakura: false, lane: MAIN_STREET_SHOPS, lift: 0 },
  parkside: { roofs: [0x5a7090, 0x4e8a7a, 0x6a7488, 0x7a5a8a, 0x5c9a82], walls: [0xf2f4ee, 0xf8e4dc, 0xf4f0e4, 0xe8eee6], tall: 0.1, sakura: true, lane: ["cafe", "flowers", "bakery", "books"], lift: -1 },
  seaside: { roofs: [0x3a6a9a, 0x4a7aaa, 0x5a8ab0, 0x2e5a8a, 0x6a8a9a], walls: [0xfafaf6, 0xf0f4f6, 0xf6f2ea, 0xe6eef2], tall: 0.2, sakura: false, lane: ["sushi", "cafe", "udon", "flowers"], lift: 0 },
};

export const STYLE_NAMES = Object.keys(STYLES) as DistrictStyle[];

export interface AnimeModel {
  /** Solid and flat parts together (one draw call), toon material. */
  body: THREE.BufferGeometry;
  /** Solid parts with the outline attribute only (ink-outline shell). */
  outline: THREE.BufferGeometry | null;
  /** Sign quads (atlas UVs). Null when the model has no signs. */
  signs: THREE.BufferGeometry | null;
  /** Halo points in model space: x, y, z, size, colour per entry. */
  glows: number[];
  triangles: number;
}

function hashKey(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function newCtx(seed: number, detail: boolean): Ctx {
  return { s: new Shape(), f: new Shape(), signs: new SignList(), r: new Rng(seed), dr: new Rng(seed ^ 0x51ed), detail, sakura: [], glows: [], lines: [] };
}

/** Build `build` in its own space and merge it into `c` at (dx, dz), turned `rot` quarter turns. */
function sub(c: Ctx, dx: number, dz: number, rot: number, build: (k: Ctx) => void, scale?: [number, number, number]): void {
  const k = newCtx(c.r.int(1 << 30), c.detail);
  build(k);
  if (scale) {
    k.s.scale(...scale);
    k.f.scale(...scale);
    k.signs.scale(...scale);
    for (let i = 0; i < k.glows.length; i += 5) {
      k.glows[i] *= scale[0];
      k.glows[i + 1] *= scale[1];
      k.glows[i + 2] *= scale[2];
    }
  }
  c.s.add(k.s, dx, 0, dz, rot);
  c.f.add(k.f, dx, 0, dz, rot);
  k.signs.addTo(c.signs, dx, dz, rot);
  for (let i = 0; i < k.glows.length; i += 5) {
    let x = k.glows[i], z = k.glows[i + 2];
    for (let q = 0; q < rot; q++) [x, z] = [z, -x];
    c.glows.push(x + dx, k.glows[i + 1], z + dz, k.glows[i + 3], k.glows[i + 4]);
  }
}

// ---- archetypes the prototype did not have ----------------------------------------

/** Office block on a 2 x 2 lot: glass curtain wall in bands, a lit lobby, roof plant. */
function officeBlock(c: Ctx, floors: number, wall: number, glass: number): void {
  const { s, f, dr } = c;
  flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0xd8d4cc);
  const fh = 0.32, h = floors * fh, w = 1.6, d = 1.5, bz = -0.1;
  s.box(0, 0.02, bz, w, h, d, wall, { top: 0xc8c4bc });
  for (let face = 0; face < 4; face++) {
    const px = face === 1 ? w / 2 : face === 3 ? -w / 2 : 0;
    const pz = face === 0 ? bz + d / 2 : face === 2 ? bz - d / 2 : bz;
    const span = face % 2 === 0 ? w : d;
    for (let fl = 1; fl < floors; fl++) {
      const lit = c.r.next() < 0.6;
      faceQuad(f, face, px, pz, -span / 2 + 0.06, span / 2 - 0.06, fl * fh + 0.06, fl * fh + fh - 0.05, glass, lit ? A_GLOW_WINDOW_LIT : A_GLOW_WINDOW, 0.006);
    }
  }
  // Lobby: tall glass, lit all evening, with a halo.
  faceQuad(f, 0, 0, bz + d / 2, -w * 0.35, w * 0.35, 0.03, fh * 0.9, 0xe8f4ff, A_GLOW_LIGHT, 0.008);
  glow(c, 0, fh * 0.5, bz + d / 2 + 0.05, 1.2, 0xe8f4ff);
  // Roof plant room and tanks.
  s.box(w * 0.15, h + 0.02, bz - 0.15, w * 0.45, 0.18, d * 0.4, 0xb8b4ac);
  if (c.detail) {
    waterTank(c, -w * 0.25, h + 0.02, bz + 0.2, 0.12);
    antenna(c, w * 0.3, h + 0.2, bz - 0.2, 0.5, dr.next() * 3);
    // Red aircraft light on the tallest.
    if (floors >= 10) {
      s.box(-w * 0.4, h + 0.02, bz - d * 0.4, 0.04, 0.04, 0.04, 0xff4030, { glow: A_GLOW_LIGHT });
      glow(c, -w * 0.4, h + 0.06, bz - d * 0.4, 0.5, 0xff5040);
    }
  }
}

/** Civic building (bank, museum): pale stone body, columns along a portico, sign over the door, low roof. */
function civicBlock(c: Ctx, size: number, floors: number, wall: number, roof: number, sign: SignName, gable: boolean): void {
  const { s, f } = c;
  const half = size / 2 - 0.01;
  flat(f, -half, -half, half, half, 0.02, 0xe0d8c8);
  const fh = 0.34, h = floors * fh, w = size * 0.82, d = size * 0.62, bz = -size * 0.1;
  s.box(0, 0.02, bz, w, h, d, wall, { top: 0xe8e0d0 });
  s.box(0, 0.02, bz + d / 2 + 0.08, w * 0.9, 0.05, 0.22, 0xd8d0c0);
  const cols = Math.max(4, Math.round(size * 2.5));
  for (let i = 0; i < cols; i++) {
    const x = -w * 0.42 + (w * 0.84 * i) / (cols - 1);
    s.cylinder(x, 0.07, bz + d / 2 + 0.12, 0.04, 0.04, h * 0.8 - 0.05, 6, 0xf4efe4, { cap: false });
  }
  s.box(0, h * 0.8 + 0.02, bz + d / 2 + 0.1, w * 0.92, 0.08, 0.26, 0xeee6d8);
  if (gable) s.gable(0, h + 0.02, bz, w + 0.06, d + 0.06, size * 0.22, roof, false, wall);
  else s.box(0, h + 0.02, bz, w + 0.04, 0.06, d + 0.04, roof);
  bodyWindows(c, 0, bz, w, d, 0.02, floors, fh, [0, 3, 3, 3], 0.4);
  faceQuad(f, 0, 0, bz + d / 2, -0.12, 0.12, 0.03, fh * 0.75, 0xfff0c8, A_GLOW_LIGHT, 0.008);
  c.signs.wall(sign, 0, h * 0.8 + 0.06, bz + d / 2 + 0.235, w * 0.5, 0.11);
  glow(c, 0, fh * 0.5, bz + d / 2 + 0.2, 1, 0xfff0d0);
  if (c.detail) for (const x of [-w * 0.3, w * 0.3]) roundTree(c, x, half - 0.12, 0.6);
}

/** Small neighbourhood park on a 2 x 2 lot: lawn, gravel paths, trees, benches, a lamp; variant 1 has a pond. */
function pocketPark(c: Ctx, pond: boolean, sakura: boolean): void {
  const { s, f } = c;
  flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0xa6d27a);
  flat(f, -0.12, -0.99, 0.12, 0.99, 0.024, COL.gravel);
  flat(f, -0.99, -0.12, 0.99, 0.12, 0.024, COL.gravel);
  if (pond) {
    f.cylinder(0.5, 0.026, -0.5, 0.34, 0.34, 0.002, 12, 0x6aa8c8);
    s.cylinder(0.5, 0.02, -0.5, 0.37, 0.37, 0.03, 12, 0xc8c0b0, { cap: false });
  }
  const spots: [number, number][] = [[-0.55, -0.55], [0.55, 0.55], [-0.55, 0.55], [0.55, -0.55]];
  spots.forEach(([x, z], i) => {
    if (pond && i === 3) return;
    if (sakura && i % 2 === 0) cherryTree(c, x, z, 0.9);
    else roundTree(c, x, z, 1.1);
  });
  // Benches facing the cross paths.
  for (const [x, z, sx, sz] of [[-0.3, 0.2, 0.26, 0.07], [0.3, -0.2, 0.26, 0.07]] as const) {
    s.box(x, 0.06, z, sx, 0.025, sz, 0x9a6a44);
    s.box(x, 0.02, z, sx * 0.8, 0.04, sz * 0.6, 0x6a6a70);
  }
  s.cylinder(0.16, 0.02, 0.16, 0.012, 0.012, 0.34, 5, 0x5a6068, { cap: false });
  s.box(0.16, 0.36, 0.16, 0.05, 0.035, 0.05, 0xfff4d8, { glow: A_GLOW_LIGHT });
  glow(c, 0.16, 0.37, 0.16, 0.7, 0xfff0d0);
}

/** Cedric's own house: a bigger house on a lawn; garden, fence, cherry tree, then a pool and a wing by level. */
function myHouse(c: Ctx, level: number): void {
  const size = MY_HOUSE_LEVELS[level - 1].size;
  const half = size / 2 - 0.01;
  const { s, f } = c;
  flat(f, -half, -half, half, half, 0.02, COL.garden);
  const k = Math.min(1.9, 1 + level * 0.25);
  sub(c, 0, -half + 0.5 * k, 0, (h) => house(h, { roofs: [0xc8683e], walls: [0xfaf6ee], tall: level >= 3 ? 1 : 0 }), [k, k, k]);
  // Low fence on three sides, open at the front path.
  for (const [x0, z0, x1, z1] of [[-half, -half, half, -half], [-half, -half, -half, half], [half, -half, half, half]] as const) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    s.box((x0 + x1) / 2, 0.02, (z0 + z1) / 2, x0 === x1 ? 0.04 : len, 0.12, z0 === z1 ? 0.04 : len, 0xf4efe4);
  }
  flat(f, -0.12, -half + k, 0.12, half, 0.024, COL.gravel);
  cherryTree(c, half - 0.45, half - 0.45, 1.1);
  if (level >= 2) roundTree(c, -half + 0.4, half - 0.4, 1.2);
  if (level >= 3) {
    flat(f, -half + 0.2, 0.1, -0.35, half - 0.8, 0.026, 0x7ac8e8, A_GLOW_WINDOW);
    s.box((-half + 0.2 - 0.35) / 2, 0.02, (0.1 + half - 0.8) / 2, half - 0.15, 0.02, half - 0.9, 0xe8e4dc);
  }
  if (level >= 4) sub(c, half - 0.6, -half + 0.6, 3, (h) => house(h, { roofs: [0xc8683e], walls: [0xfaf6ee], tall: 0 }));
  if (c.detail) vending(c, half - 0.15, half - 0.9, 3);
}

/** Services and transport (phase 2), in the anime style. */
function serviceModel(c: Ctx, kind: BuildingKind): void {
  const { s, f } = c;
  switch (kind) {
    case "school": {
      // Long three-storey school with a clock over the entrance and a sports ground in front.
      flat(f, -1.49, -0.99, 1.49, 0.99, 0.02, 0xd8c8a0);
      flat(f, -1.3, 0.25, 1.3, 0.9, 0.024, 0xc8a878);
      const fh = 0.3, floors = 3, w = 2.6, d = 0.7, bz = -0.55;
      s.box(0, 0.02, bz, w, floors * fh, d, 0xf2ece0, { top: 0xd8d0c4 });
      wallBandsLite(c, w, d, bz, floors, fh);
      bodyWindows(c, 0, bz, w, d, 0.02, floors, fh, [8, 2, 6, 2], 0.3);
      s.box(0, floors * fh + 0.02, bz + 0.1, 0.4, 0.3, 0.3, 0xf2ece0);
      s.cylinder(0, floors * fh + 0.2, bz + 0.26, 0.1, 0.1, 0.02, 12, 0xffffff, { glow: A_GLOW_LIGHT });
      c.signs.wall("school", 0, 0.24, bz + d / 2 + 0.01, 0.4, 0.1);
      if (c.detail) for (const x of [-1.2, -0.6, 0.6, 1.2]) cherryTree(c, x, 0.9, 0.8);
      break;
    }
    case "clinic":
      sub(c, 0, 0, 0, (k) => mansion(k, 3, [0xf6f8f6, 0xeef4f2]));
      s.box(0, 1.0, 0.3, 0.26, 0.08, 0.02, 0x3aa86a, { glow: A_GLOW_LIGHT });
      s.box(0, 0.91, 0.3, 0.08, 0.26, 0.02, 0x3aa86a, { glow: A_GLOW_LIGHT });
      c.signs.wall("clinic", -0.55, 0.2, 0.27, 0.3, 0.1);
      break;
    case "fire": {
      flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, COL.concrete);
      const h = 0.62;
      s.box(0, 0.02, -0.15, 1.7, h, 1.2, 0xe24a3a, { top: 0xb83a2e });
      for (const x of [-0.45, 0.45]) faceQuad(f, 0, x, 0.45, -0.28, 0.28, 0.03, 0.4, 0xeae4da, 0, 0.006);
      s.box(0.62, 0.02, -0.5, 0.32, 1.1, 0.32, 0xe24a3a);
      glow(c, 0, 0.5, 0.5, 0.8, 0xff6040);
      s.box(0, h + 0.02, 0.45, 0.2, 0.06, 0.04, 0xff3020, { glow: A_GLOW_LIGHT });
      break;
    }
    case "police": {
      // Koban: small box with a red lamp over the door.
      flat(f, -0.49, -0.49, 0.49, 0.49, 0.02, COL.concrete);
      s.box(0, 0.02, -0.08, 0.62, 0.36, 0.56, 0xf0ece4, { top: 0x3a4a6a });
      s.box(0, 0.38, -0.08, 0.68, 0.04, 0.62, 0x3a4a6a);
      faceQuad(f, 0, 0, 0.2, -0.12, 0.12, 0.03, 0.26, 0xfff0c8, A_GLOW_LIGHT, 0.006);
      s.box(0, 0.3, 0.22, 0.06, 0.05, 0.04, 0xff3020, { glow: A_GLOW_LIGHT });
      glow(c, 0, 0.32, 0.26, 0.6, 0xff4030);
      break;
    }
    case "library":
      civicBlock(c, 2, 2, 0xe8e0d0, 0x4a5a6a, "books", true);
      break;
    case "power": {
      flat(f, -1.49, -1.49, 1.49, 1.49, 0.02, 0xa6c27a);
      for (let r = 0; r < 5; r++) for (let k = 0; k < 2; k++) {
        const x0 = -1.3 + k * 1.35, x1 = x0 + 1.15, z = -1.2 + r * 0.55;
        s.quad([x0, 0.1, z + 0.2], [x1, 0.1, z + 0.2], [x1, 0.28, z], [x0, 0.28, z], 0x2a4a8a);
        s.box((x0 + x1) / 2, 0.02, z + 0.1, 0.04, 0.12, 0.04, 0x8a929c);
      }
      break;
    }
    case "water":
      flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, COL.concrete);
      for (const [x, z] of [[-0.45, -0.4], [0.45, -0.4], [0, 0.45]]) s.cylinder(x, 0.02, z, 0.32, 0.32, 0.42, 14, 0xe4ecf0, { top: 0x7ab8d8 });
      break;
    case "recycling":
      flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, COL.concrete);
      s.box(0, 0.02, -0.15, 1.7, 0.45, 1.1, 0x7aaa6a, { top: 0x5a8a4a });
      s.gable(0, 0.47, -0.15, 1.74, 1.14, 0.22, 0x4a7a40, false, 0x7aaa6a);
      faceQuad(f, 0, 0, 0.4, -0.3, 0.3, 0.03, 0.36, 0xe8e4da, 0, 0.006);
      break;
    case "station": {
      // Small local station: building, platform and canopy behind, lit name board.
      flat(f, -1.99, -0.99, 1.99, 0.99, 0.02, 0xe4ddd0);
      s.box(0, 0.02, 0.15, 2.4, 0.5, 0.7, 0xf4efe4, { top: 0xd8d2c6 });
      s.gable(0, 0.52, 0.15, 2.5, 0.8, 0.22, 0x3a5a8a, false, 0xf4efe4);
      faceQuad(f, 0, 0, 0.5, -0.5, 0.5, 0.03, 0.4, 0xe8f4ff, A_GLOW_LIGHT, 0.008);
      s.box(0, 0.02, -0.65, 3.9, 0.12, 0.5, 0xc8c2b6, { top: 0xd8d2c6 });
      flat(f, -1.9, -0.86, 1.9, -0.83, 0.122, 0xf2d24a);
      s.box(0, 0.46, -0.65, 3.6, 0.03, 0.4, 0x5a6a7a);
      for (let i = 0; i < 5; i++) s.box(-1.6 + i * 0.8, 0.12, -0.65, 0.04, 0.34, 0.04, 0x8a9098);
      c.signs.wall("station", 0, 0.62, 0.51, 0.9, 0.16);
      glow(c, 0, 0.3, 0.6, 1.4, 0xe8f4ff);
      break;
    }
    case "busstop":
      flat(f, -0.49, -0.49, 0.49, 0.49, 0.02, COL.concrete);
      s.box(0, 0.02, -0.25, 0.7, 0.3, 0.03, 0xb4d4e4);
      s.box(0, 0.32, -0.12, 0.78, 0.03, 0.34, 0x2a8a4a);
      s.box(0, 0.08, -0.18, 0.5, 0.03, 0.1, 0x9a6a44);
      s.cylinder(0.38, 0.02, 0.3, 0.015, 0.015, 0.36, 5, 0x5a6068, { cap: false });
      c.signs.wall("bus", 0.38, 0.33, 0.315, 0.14, 0.1);
      break;
    case "pier": {
      // Ferry pier: wooden deck out over the water, a small ticket hut with a lit sign.
      flat(f, -0.99, -0.49, 0.99, 0.49, 0.02, COL.concrete);
      s.box(0, -0.06, -0.85, 1.4, 0.08, 0.9, 0xb08a62, { top: 0xc49a6c });
      for (const x of [-0.6, 0, 0.6]) s.cylinder(x, -0.7, -1.25, 0.04, 0.04, 0.68, 6, 0x6a5a48, { cap: false });
      for (const x of [-0.65, 0.65]) s.cylinder(x, 0.02, -1.22, 0.035, 0.03, 0.08, 6, 0x50545c);
      s.box(-0.5, 0.02, 0.08, 0.62, 0.32, 0.42, 0xf4f0e6, { top: 0x3a6a9a });
      s.box(-0.5, 0.34, 0.08, 0.7, 0.03, 0.5, 0x3a6a9a);
      faceQuad(f, 0, -0.5, 0.3, -0.22, 0.22, 0.06, 0.24, 0xbfe6ff, A_GLOW_LIGHT, 0.006);
      s.box(0.5, 0.02, 0.3, 0.02, 0.4, 0.02, 0x5a6068);
      s.box(0.5, 0.36, 0.3, 0.16, 0.12, 0.02, 0x3a7ad8, { glow: A_GLOW_LIGHT });
      glow(c, -0.5, 0.2, 0.35, 0.6, 0xe8f4ff);
      break;
    }
    case "harbour": {
      // Warehouse, stacked containers and a gantry crane at the quay.
      flat(f, -1.49, -0.99, 1.49, 0.99, 0.02, COL.concrete);
      flat(f, -1.49, -0.99, 1.49, -0.9, 0.024, 0xf2d24a);
      s.box(-0.75, 0.02, 0.25, 1.4, 0.55, 0.95, 0xa8b4c0, { top: 0x7a8694 });
      s.gable(-0.75, 0.57, 0.25, 1.44, 0.99, 0.18, 0x6a7684, false, 0xa8b4c0);
      faceQuad(f, 0, -0.75, 0.73, -0.4, 0.4, 0.03, 0.4, 0xe8e4da, 0, 0.006);
      const boxes: [number, number, number, number][] = [[0.55, 0.45, 0, 0xd84a3a], [0.95, 0.45, 0, 0x3a7ad8], [0.55, 0.45, 1, 0xe8c040], [0.55, -0.05, 0, 0x4aa86a], [0.95, -0.05, 0, 0xe07a3a]];
      for (const [x, z, lv, col] of boxes) s.box(x, 0.02 + lv * 0.2, z, 0.36, 0.2, 0.42, col);
      for (const x of [0.45, 1.25]) for (const z of [-0.85, -0.35]) s.box(x, 0.02, z, 0.06, 1.3, 0.06, 0xe8a030);
      s.box(0.85, 1.32, -0.6, 0.9, 0.08, 0.08, 0xe8a030);
      s.box(0.85, 1.32, -1.2, 0.08, 0.08, 1.3, 0xe8a030);
      s.box(0.85, 1.0, -1.5, 0.04, 0.32, 0.04, 0x30343a);
      glow(c, 0.85, 1.4, -0.6, 0.6, 0xff4030);
      break;
    }
    case "tvtower":
      tvTower(c);
      break;
    case "telecom": {
      // Internet hub: a small equipment hut and a lattice mast with dishes and a red light.
      flat(f, -0.49, -0.49, 0.49, 0.49, 0.02, COL.concrete);
      s.box(0, 0.02, 0.18, 0.44, 0.26, 0.3, 0xe4e8ee, { top: 0x9aa4b0 });
      faceQuad(f, 0, 0, 0.335, -0.08, 0.08, 0.03, 0.2, 0xe8f4ff, A_GLOW_LIGHT, 0.006);
      s.cylinder(0, 0.02, -0.18, 0.06, 0.02, 1.35, 3, 0xd0d4dc, { cap: false });
      for (const y of [0.7, 1.0]) s.box(0, y, -0.18, 0.2, 0.05, 0.05, 0xf0f2f6);
      s.cylinder(0.1, 1.05, -0.12, 0.05, 0.05, 0.02, 8, 0xf6f6f6);
      s.box(0, 1.36, -0.18, 0.05, 0.05, 0.05, 0xff3020, { glow: A_GLOW_LIGHT });
      glow(c, 0, 1.38, -0.18, 0.5, 0xff4030);
      break;
    }
    case "temple": {
      // Temple grounds: gravel, a red hall with a deep dark roof, a torii at the gate, lanterns and two pines.
      flat(f, -1.49, -1.49, 1.49, 1.49, 0.02, 0xe0d8c0);
      flat(f, -0.25, 0.2, 0.25, 1.49, 0.024, 0xc8bea4);
      s.box(0, 0.02, -0.5, 1.9, 0.12, 1.3, 0xc8c0b0);
      s.box(0, 0.14, -0.5, 1.6, 0.5, 1.0, 0xb0482a, { top: 0x8a3a22 });
      faceQuad(f, 0, 0, 0.0, -0.5, 0.5, 0.2, 0.55, 0xffe0a0, A_GLOW_WINDOW, 0.006);
      s.gable(0, 0.64, -0.5, 2.3, 1.7, 0.55, 0x34343c, false, 0xb0482a);
      for (const x of [-0.45, 0.45]) s.box(x, 0.02, 1.15, 0.08, 0.75, 0.08, 0xe0442c);
      s.box(0, 0.76, 1.15, 1.25, 0.08, 0.12, 0x2a2a30);
      s.box(0, 0.64, 1.15, 1.05, 0.05, 0.07, 0xe0442c);
      for (const x of [-0.5, 0.5]) {
        s.box(x, 0.02, 0.45, 0.1, 0.3, 0.1, 0xb8b2a4);
        s.box(x, 0.32, 0.45, 0.16, 0.08, 0.16, 0xfff0c8, { glow: A_GLOW_LIGHT });
        glow(c, x, 0.36, 0.45, 0.5, 0xffd080);
      }
      if (c.detail) for (const [x, z] of [[-1.15, 0.9], [1.15, 0.9]] as const) roundTree(c, x, z, 0.8);
      break;
    }
    case "shrine":
      shrine(c);
      break;
    case "port":
      containerPort(c);
      break;
    case "tramstop":
    case "subway":
    case "monorail":
    case "cablecar":
    case "carpark":
      transitStop(c, kind);
      break;
    case "airport":
      airport(c);
      break;
    case "wind":
      windTurbine(c);
      break;
    case "gasplant":
      gasPlant(c);
      break;
    case "floodwall":
      floodWall(c);
      break;
    case "onsen":
      onsen(c);
      break;
    case "reserve":
      reserve(c);
      break;
    case "campsite":
      campsite(c);
      break;
    case "university":
      university(c);
      break;
    case "theatre":
      theatre(c);
      break;
    case "cinema":
      cinema(c);
      break;
    case "stadium":
      stadium(c);
      break;
    case "hotel":
      hotel(c);
      break;
    case "ryokan":
      ryokan(c);
      break;
    case "nightmarket":
      nightMarket(c);
      break;
    default: {
      // Plaza: paving, fountain, benches, cherry trees, lamps.
      flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0xe0d6c4);
      flat(f, -0.8, -0.8, 0.8, 0.8, 0.024, 0xd4c8b2);
      s.cylinder(0, 0.02, 0, 0.36, 0.36, 0.07, 14, 0xc8c0b0, { top: 0x7ab8d8 });
      s.cylinder(0, 0.09, 0, 0.05, 0.03, 0.18, 6, 0xc8c0b0, { cap: true });
      for (const [x, z] of [[-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7]] as const) cherryTree(c, x, z, 0.75);
      for (const z of [-0.5, 0.5]) s.box(0, 0.06, z, 0.3, 0.025, 0.07, 0x9a6a44);
      glow(c, 0, 0.2, 0, 0.9, 0xd8f0ff);
    }
  }
}

/** Floor bands on a block without the heavier block detail. */
function wallBandsLite(c: Ctx, w: number, d: number, bz: number, floors: number, fh: number): void {
  for (let fl = 1; fl < floors; fl++) c.s.box(0, fl * fh, bz, w + 0.02, 0.02, d + 0.02, 0xe0d8ca);
}

/** Two shop units side by side on a 2 x 1 lot become one wide shop squeezed from the 1 x 1 design. */
function wideShop(c: Ctx, kind: ShopKind): void {
  sub(c, 0, 0, 0, (k) => shop(k, kind), [2, 1, 1]);
}

/** Apartment variants on a 2 x 2 lot. */
function apartmentLot(c: Ctx, variant: number, st: StyleSpec): void {
  if (variant === 0) {
    sub(c, 0, 0.5, 0, (k) => apartment(k, Math.max(2, 3 + Math.min(0, st.lift)), st.walls));
    sub(c, -0.5, -0.5, 0, garden);
    sub(c, 0.5, -0.5, 0, (k) => {
      flat(k.f, -0.49, -0.49, 0.49, 0.49, 0.02, COL.concrete);
      for (const x of [-0.25, 0.25]) k.s.box(x, 0.02, 0, 0.2, 0.01, 0.4, 0xffffff);
    });
  } else {
    mansion(c, Math.max(3, (variant === 1 ? 4 : 6) + st.lift), st.walls);
  }
}

/** One of the two ground-floor shop fronts of a mixed-use block (half -1 left, 1 right). */
const FRONTS: [SignName, number, number][] = [["ramen", 0xd8322c, 0xffd890], ["cafe", 0x3a7a4a, 0xffe0a8], ["books", 0x2a4a7a, 0xfff0d0], ["bakery", 0xd84a3a, 0xffe6b0], ["pharmacy", 0x2a7ad8, 0xf4fbff], ["clothes", 0xe86a9a, 0xfff0f4]];
function shopFront(c: Ctx, half: number, st: StyleSpec): void {
  const [sign, awning, inside] = pick(c.r, FRONTS);
  const x = half * 0.46, front = -0.28 + 0.65;
  faceQuad(c.f, 0, x, front, -0.36, 0.36, 0.04, 0.24, inside, A_GLOW_WINDOW_LIT, 0.006);
  c.s.box(x, 0.25, front + 0.08, 0.8, 0.03, 0.16, awning);
  c.s.box(x, 0.28, front + 0.01, 0.62, 0.07, 0.02, 0xf6f4ee);
  c.signs.wall(sign, x, 0.315, front + 0.025, 0.56, 0.06, 0);
  if (c.detail) glow(c, x, 0.15, front + 0.1, 0.5, 0xffc070);
  void st;
}

/** Grocery on a 2 x 2 lot: the convenience store squeezed from 3 x 2 (car park in front). */
function grocery(c: Ctx): void {
  sub(c, 0, 0, 0, konbini, [2 / 3, 1, 1]);
}

function buildInto(c: Ctx, kind: BuildingKind, variant: number, style: DistrictStyle): void {
  const st = STYLES[style];
  switch (kind) {
    case "house":
      // Phase 4, N1: variants 4 to 7 are new looks; 0 to 3 are unchanged.
      if (variant === 4) machiya(c, st);
      else if (variant === 5) modernHouse(c, st);
      else if (variant === 6) farmhouse(c, st);
      else if (variant === 7) rowHouses(c, st);
      else {
        house(c, { roofs: st.roofs, walls: st.walls, tall: st.tall, sakura: st.sakura && variant === 3 });
        if (st.sakura && variant === 3) cherryTree(c, 0.34, 0.34, 0.6);
      }
      break;
    case "apartment":
      if (variant === 3) danchi(c, st);
      else if (variant === 4) mixedUse(c, st, (k, half) => shopFront(k, half, st));
      else apartmentLot(c, variant, st);
      break;
    case "office": {
      if (variant >= 4) {
        const floors = Math.max(5, (variant === 4 ? 9 : 14) + st.lift);
        const glass = variant === 4 ? 0xa8c8d8 : 0x8ab4d4;
        if (variant === 4) terraceTower(c, floors, glass);
        else crownTower(c, floors, glass);
        break;
      }
      const floors = Math.max(4, [6, 8, 10, 13][variant % 4] + st.lift);
      const glass = [0x9ccbe8, 0xa8d4e0, 0x8ab8d8, 0xb4d0e4][variant % 4];
      officeBlock(c, floors, pick(c.r, [0xe8e6e0, 0xd8dce2, 0xf0ebe2, 0xc8ccd4]), glass);
      if (c.detail) blockDetail(c, 0, -0.1, 1.6, 1.5, floors, 0.32, 0xe8e6e0, floors * 0.32 + 0.02);
      break;
    }
    case "shop_clothing":
      shop(c, "clothes");
      break;
    case "cafe":
      shop(c, "cafe");
      break;
    case "bakery":
      shop(c, "bakery");
      break;
    case "bookshop":
      shop(c, "books");
      break;
    case "shop_furniture":
      wideShop(c, "furniture");
      break;
    case "shop_appliance":
      wideShop(c, "appliance");
      break;
    case "grocery":
      grocery(c);
      break;
    case "bank":
      civicBlock(c, 2, 3, 0xf4efe4, 0x8a7a6a, "bank", false);
      break;
    case "museum":
      civicBlock(c, 3, 2, 0xf2ece0, 0x6a5a5a, "museum", true);
      break;
    case "park":
      if (variant === 2) playground(c, st);
      else pocketPark(c, variant === 1, st.sakura);
      break;
    case "myhouse":
      myHouse(c, Math.max(1, Math.min(MY_HOUSE_LEVELS.length, variant)));
      break;
    default:
      serviceModel(c, kind);
  }
  // Shop variants 1 and 2 add decoration in front (phase 4, N1).
  if (CATALOG[kind].category === "shops" && CATALOG[kind].w === 1) shopDecor(c, variant);
  // A shop in a lane district sometimes gets a vending machine by the door.
  if (c.detail && CATALOG[kind].category === "shops" && CATALOG[kind].w === 1 && c.dr.next() < 0.3) vending(c, 0.38, 0.4, 0);
}

/** Every game kind whose look depends on the district style. Parks, civic buildings and my house do not. */
export function styled(kind: BuildingKind): boolean {
  const c = CATALOG[kind].category;
  return c !== "services" && kind !== "bank" && kind !== "museum" && kind !== "myhouse" && kind !== "plaza";
}

export function modelKey(kind: BuildingKind, variant: number, style: DistrictStyle): string {
  return `${kind}:${variant}:${styled(kind) ? style : "-"}`;
}

/** Build one anime model. `detail` false gives the far (LOD) version: same silhouette and signs, fewer parts. */
/** Pack building looks (phase 4, Y1), set by the view: variant 1000 + n builds look n. */
let customLooks: BuildingLook[] = [];
/** Phase 5, AE: the sign slot of each custom look with words (undefined: no words). */
let customSlots: (number | undefined)[] = [];
export function setCustomLooks(looks: BuildingLook[]): void {
  customLooks = looks;
  // One atlas slot per distinct (words, board colour); the words go dark or light against the board.
  const styles: { text: string; bg: string; fg: string }[] = [];
  const seen = new Map<string, number>();
  customSlots = looks.map((l) => {
    if (!l.text || !l.sign) return undefined;
    const k = `${l.text}|${l.sign}`;
    let s = seen.get(k);
    if (s === undefined) {
      s = styles.length;
      seen.set(k, s);
      const v = parseInt(l.sign.slice(1), 16), lum = (0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
      styles.push({ text: l.text, bg: l.sign, fg: lum > 0.6 ? "#1a1a1a" : "#ffffff" });
    }
    return s;
  });
  const fitted = setCustomSignTexts(styles);
  customSlots = customSlots.map((s) => (s !== undefined && s < fitted ? s : undefined));
}

export function buildAnimeModel(kind: BuildingKind, variant: number, style: DistrictStyle, detail: boolean): AnimeModel {
  const c = newCtx(hashKey(modelKey(kind, variant, style)), detail);
  const look = variant >= 1000 ? customLooks[variant - 1000] : undefined;
  if (look) customLook(c, look, CATALOG[kind].w, CATALOG[kind].d, customSlots[variant - 1000]);
  else buildInto(c, kind, variant, style);
  const all = new Shape().add(c.s).add(c.f);
  const body = all.toGeometry(false);
  const full = c.s.toGeometry(true);
  const outline = new THREE.BufferGeometry();
  outline.setAttribute("position", full.getAttribute("position"));
  outline.setAttribute("aOutline", full.getAttribute("aOutline"));
  outline.setIndex(full.getIndex());
  outline.boundingSphere = full.boundingSphere;
  const signs = c.signs.items.length ? c.signs.toGeometry() : null;
  return { body, outline, signs, glows: c.glows, triangles: all.triangles };
}

