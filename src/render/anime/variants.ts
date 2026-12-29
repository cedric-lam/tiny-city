// More building looks for the anime city (phase 4, N1). Each builder makes one variant on the usual lot (the
// footprint centred at the origin, front facing +z) from boxes, gables and quads, with windows that light at
// dusk through the same glow attributes as the rest of the city. The far (LOD) version skips the small parts.
// Variants 0..n-1 of every kind are unchanged: these only add new variant numbers.
import { A_GLOW_LIGHT } from "./toon";
import {
  COL, bodyWindows, cherryTree, darker, faceQuad, flat, glow, hipRoof, keiCar, lantern, nobori, pick, roundTree, vending, waterTank, type Ctx,
} from "./props";

export interface VariantStyle {
  roofs: readonly number[];
  walls: readonly number[];
  sakura: boolean;
  lift: number;
}

/** Windows per floor on the far (LOD) version: front and one side only, fewer of them. */
function lod(c: Ctx, per: [number, number, number, number]): [number, number, number, number] {
  return c.detail ? per : [Math.min(per[0], 2), Math.min(per[1], 1), 0, 0];
}

const WOOD = 0x6a4a34;
const WOOD_DARK = 0x4a3426;
const TILE = 0x4a5262;

/** Kyoto-style machiya: narrow wooden front with a lattice, a tiled eave over the ground floor, low upper floor. */
export function machiya(c: Ctx, _st: VariantStyle): void {
  const { s, f, detail } = c;
  flat(f, -0.49, -0.49, 0.49, 0.49, 0.02, COL.gravel);
  const w = 0.86, d = 0.7, bz = -0.1, front = bz + d / 2;
  const wall = pick(c.r, [0xe8dcc4, 0xf0e6d2, 0xdcccb0]);
  s.box(0, 0.02, bz, w, 0.3, d, WOOD);
  s.box(0, 0.32, bz - 0.04, w, 0.22, d - 0.08, wall);
  // Eave over the ground floor and the main roof.
  s.gable(0, 0.3, front - 0.02, w + 0.06, 0.2, 0.06, TILE, false, WOOD_DARK);
  s.gable(0, 0.54, bz - 0.04, w + 0.1, d + 0.04, 0.2, pick(c.r, [TILE, 0x3e4658, 0x56607a]), false, wall);
  faceQuad(f, 0, 0, front, -0.12, 0.08, 0.02, 0.24, COL.door);
  if (detail) {
    // Lattice (koshi) across the front and the upper-floor slatted window (mushiko).
    for (let i = 0; i < 9; i++) faceQuad(f, 0, 0, front, 0.12 + i * 0.033, 0.135 + i * 0.033, 0.05, 0.27, WOOD_DARK, 0, 0.012);
    for (let i = 0; i < 7; i++) faceQuad(f, 0, 0, front - 0.04, -0.3 + i * 0.09, -0.27 + i * 0.09, 0.37, 0.5, WOOD_DARK, 0, 0.012);
    faceQuad(f, 0, 0, front, -0.35, -0.15, 0.08, 0.24, 0xf2e0b8, A_GLOW_LIGHT, 0.006);
    s.box(0, 0.6, bz - 0.04, 0.06, 0.08, 0.06, 0xc8c0b0);
    if (c.dr.next() < 0.6) {
      // A noren and a little potted pine by the door.
      faceQuad(f, 0, -0.02, front + 0.03, -0.12, 0.08, 0.15, 0.25, pick(c.dr, [0x1e2a4a, 0xc8241e, 0x3a5a3a]), 0, 0);
      s.cylinder(-0.38, 0.02, front + 0.08, 0.04, 0.03, 0.06, 6, 0x8a6a4a);
      s.ball(-0.38, 0.12, front + 0.08, 0.05, 0x3e6a3a, { rings: 2, segments: 5 });
    }
    lantern(c, 0.1, 0.27, front + 0.04, 0.025, COL.lanternWhite);
  }
  bodyWindows(c, 0, bz - 0.04, w, d - 0.08, 0.32, 1, 0.22, [0, 1, 1, 1], 0.6);
}

/** Modern house: white offset boxes, a timber panel, flat roofs with solar panels, a carport. */
export function modernHouse(c: Ctx, _st: VariantStyle): void {
  const { s, f, detail } = c;
  flat(f, -0.49, -0.49, 0.49, 0.49, 0.02, c.r.next() < 0.5 ? COL.garden : COL.concrete);
  const wall = pick(c.r, [0xf6f6f2, 0xe8e8e4, 0x3a3e44, 0xeae2d6]);
  const fh = 0.28;
  s.box(-0.1, 0.02, -0.12, 0.6, fh, 0.56, wall);
  s.box(0.04, 0.02 + fh, -0.18, 0.62, fh, 0.44, wall === 0x3a3e44 ? 0xe8e8e4 : wall);
  s.box(-0.1, 0.02 + fh, -0.12, 0.62, 0.03, 0.58, darker(wall, 0.8));
  s.box(0.04, 0.02 + fh * 2, -0.18, 0.66, 0.035, 0.48, darker(wall, 0.75));
  faceQuad(f, 0, -0.1, 0.16, -0.24, -0.06, 0.02, 0.26, WOOD);
  faceQuad(f, 0, -0.1, 0.16, -0.04, 0.02, 0.02, 0.22, COL.door);
  faceQuad(f, 0, 0.04, 0.04, 0.05, 0.28, 0.02 + fh + 0.06, 0.02 + fh * 2 - 0.04, COL.glass, A_GLOW_LIGHT, 0.006);
  bodyWindows(c, -0.1, -0.12, 0.6, 0.56, 0.02, 1, fh, [0, 1, 1, 1], 0.6);
  bodyWindows(c, 0.04, -0.18, 0.62, 0.44, 0.02 + fh, 1, fh, [0, 1, 1, 1], 0.6);
  if (detail) {
    // Solar panels tilted on the upper roof, a carport with a car.
    for (let i = 0; i < 3; i++) {
      s.box(-0.14 + i * 0.18, 0.06 + fh * 2, -0.22, 0.16, 0.02, 0.26, 0x1e2e52, { top: 0x2a4a7a });
    }
    s.box(0.36, 0.02, 0.24, 0.02, 0.24, 0.02, 0xb8bcc0);
    s.box(0.36, 0.26, 0.2, 0.26, 0.02, 0.36, 0xd8dcd8);
    keiCar(c, 0.36, 0.26);
    if (c.dr.next() < 0.5) roundTree(c, -0.38, 0.34, 0.6);
  }
}

/** Old farmhouse: a big hipped roof, an engawa veranda, a garden pond and a stone lantern. */
export function farmhouse(c: Ctx, st: VariantStyle): void {
  const { s, f, detail } = c;
  flat(f, -0.49, -0.49, 0.49, 0.49, 0.02, COL.garden);
  const wall = pick(c.r, [0xf2ead8, 0xe6dcc6, 0xeee6d0]);
  const w = 0.62, d = 0.44, bz = -0.18;
  s.box(0, 0.02, bz, w, 0.06, d + 0.12, 0x8a6a4a);
  s.box(0, 0.08, bz, w, 0.26, d, wall);
  hipRoof(s, 0, 0.34, bz, w + 0.22, d + 0.26, 0.3, pick(c.r, [0x4a4a4a, 0x5a5048, TILE, ...st.roofs.slice(0, 1)]));
  faceQuad(f, 0, 0, bz + d / 2, -0.24, 0.24, 0.1, 0.3, 0xf4ecd8, A_GLOW_LIGHT, 0.006);
  if (detail) {
    for (let i = 0; i < 5; i++) faceQuad(f, 0, 0, bz + d / 2, -0.24 + i * 0.12 - 0.005, -0.24 + i * 0.12 + 0.005, 0.1, 0.3, WOOD_DARK, 0, 0.01);
    // Pond with stepping stones, stone lantern, a pine.
    s.box(0.22, 0.015, 0.28, 0.3, 0.012, 0.2, 0x4a7aa0);
    for (let i = 0; i < 3; i++) s.box(-0.22 + i * 0.09, 0.02, 0.18 + i * 0.07, 0.06, 0.015, 0.05, 0xb8b4aa);
    s.box(-0.36, 0.02, 0.3, 0.05, 0.1, 0.05, 0xa8a49a);
    s.box(-0.36, 0.12, 0.3, 0.09, 0.03, 0.09, 0x9a968c);
    glow(c, -0.36, 0.1, 0.3, 0.2, 0xffd890);
    if (st.sakura && c.dr.next() < 0.5) cherryTree(c, 0.36, -0.36, 0.7);
    else roundTree(c, 0.36, -0.36, 0.7);
  }
  bodyWindows(c, 0, bz, w, d, 0.08, 1, 0.26, [0, 1, 1, 1], 0.6);
}

/** Two narrow row houses side by side, each with its own door, bicycle and pots. */
export function rowHouses(c: Ctx, st: VariantStyle): void {
  const { s, f, detail } = c;
  flat(f, -0.49, -0.49, 0.49, 0.49, 0.02, COL.concrete);
  for (const side of [-1, 1]) {
    const x = side * 0.23;
    const wall = pick(c.r, st.walls);
    const fh = 0.28;
    s.box(x, 0.02, -0.08, 0.44, fh * 2, 0.6, wall);
    s.gable(x, 0.02 + fh * 2, -0.08, 0.48, 0.66, 0.16, pick(c.r, st.roofs), false, wall);
    faceQuad(f, 0, x, 0.22, -0.12, -0.02, 0.02, 0.22, COL.door);
    bodyWindows(c, x, -0.08, 0.44, 0.6, 0.02, 2, fh, [1, side > 0 ? 1 : 0, 1, side < 0 ? 1 : 0], 0.65, true);
    if (detail) {
      s.box(x + 0.1, 0.02 + fh, 0.27, 0.18, 0.02, 0.1, 0xe6e2da);
      s.box(x + 0.12, 0.02, 0.33, 0.12, 0.08, 0.02, pick(c.dr, [0x3a6ad0, 0xd84a3a, 0x2a2a2a]));
      for (let i = 0; i < 2; i++) s.box(x - 0.16 + i * 0.06, 0.02, 0.32, 0.04, 0.05, 0.04, pick(c.dr, [0xb86a4a, 0x6a8a5a]));
    }
  }
}

/** Danchi: a long public-housing slab with balcony stripes, stair towers and a water tank. */
export function danchi(c: Ctx, st: VariantStyle): void {
  const { s, f, detail } = c;
  flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, COL.concrete);
  const floors = Math.max(4, 5 + Math.min(1, st.lift));
  const fh = 0.28, h = floors * fh;
  const wall = pick(c.r, [0xeeeae0, 0xe4e6e2, 0xf0e4d4]);
  const w = 1.8, d = 0.62, bz = -0.2, front = bz + d / 2;
  s.box(0, 0.02, bz, w, h, d, wall);
  s.box(0, 0.02 + h, bz, w + 0.04, 0.05, d + 0.04, darker(wall, 0.82));
  for (let fl = 1; fl <= floors && detail; fl++) {
    const y = 0.02 + fl * fh - 0.12;
    s.box(0, y, front + 0.06, w, 0.02, 0.12, 0xe8e4dc);
    s.box(0, y + 0.02, front + 0.115, w, 0.07, 0.012, pick(c.r, [0xd8dcd8, 0xc8d0d8]));
  }
  bodyWindows(c, 0, bz, w, d, 0.02, floors, fh, lod(c, [6, 1, 6, 1]), 0.6);
  for (const x of [-0.6, 0.6]) s.box(x, 0.02, front + 0.08, 0.16, h + 0.08, 0.16, darker(wall, 0.9));
  waterTank(c, 0.5, 0.07 + h, bz - 0.05, 0.1);
  if (detail) {
    // Laundry on the balconies, a playground strip and bicycles in front.
    for (let i = 0; i < 6; i++) faceQuad(f, 0, 0, front + 0.125, -0.8 + i * 0.3, -0.72 + i * 0.3, 0.02 + (1 + (i % floors)) * fh - 0.1, 0.02 + (1 + (i % floors)) * fh - 0.04, pick(c.dr, [0xf4f0e8, 0x9ad0f0, 0xf6c0c8, 0xf8e08a]), 0, 0.004);
    s.box(-0.3, 0.02, 0.62, 0.6, 0.012, 0.36, 0xd8c8a0);
    s.box(-0.44, 0.02, 0.62, 0.04, 0.18, 0.04, 0xd84a3a);
    s.box(-0.36, 0.17, 0.62, 0.18, 0.02, 0.04, 0xd84a3a);
    s.box(-0.1, 0.02, 0.6, 0.12, 0.06, 0.12, 0x8a9aaa);
    for (let i = 0; i < 5; i++) s.box(0.3 + i * 0.1, 0.02, 0.5, 0.02, 0.07, 0.12, pick(c.dr, [0x3a6ad0, 0xd84a3a, 0x2a2a2a, 0xe8e8e8]));
    roundTree(c, 0.78, 0.7, 0.9);
    roundTree(c, -0.8, 0.72, 0.8);
  }
}

/** Shops on the ground floor, flats above: two shop fronts with awnings, signs and lanterns. */
export function mixedUse(c: Ctx, st: VariantStyle, shopFront: (k: Ctx, half: number) => void): void {
  const { s, f, detail } = c;
  flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0xd8d0c0);
  const floors = Math.max(3, 4 + st.lift);
  const fh = 0.29;
  const wall = pick(c.r, st.walls);
  const w = 1.84, d = 1.3, bz = -0.28, front = bz + d / 2;
  s.box(0, 0.02, bz, w, 0.34, d, 0xe8e0d0);
  s.box(0, 0.36, bz - 0.05, w - 0.06, floors * fh, d - 0.1, wall);
  s.box(0, 0.36 + floors * fh, bz - 0.05, w, 0.05, d - 0.06, darker(wall, 0.78));
  bodyWindows(c, 0, bz - 0.05, w - 0.06, d - 0.1, 0.36, floors, fh, lod(c, [4, 2, 4, 2]), 0.6);
  for (const half of [-1, 1]) shopFront(c, half);
  faceQuad(f, 0, 0, front, -0.06, 0.06, 0.02, 0.26, COL.door);
  if (detail) {
    for (let fl = 1; fl < floors; fl++) s.box(0, 0.36 + fl * fh, front - 0.02, w - 0.06, 0.02, 0.1, 0xe4e0d8);
    waterTank(c, -0.6, 0.41 + floors * fh, bz - 0.2, 0.09);
    vending(c, 0.86, front + 0.12, 0);
  }
}

/** A stepped office tower with planted terraces on each step. */
export function terraceTower(c: Ctx, floors: number, glass: number): void {
  const { s, f, detail } = c;
  flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0xc8c4bc);
  const fh = 0.32;
  const steps = 3;
  let y = 0.02;
  for (let i = 0; i < steps; i++) {
    const w = 1.7 - i * 0.34, dd = 1.6 - i * 0.3;
    const fl = Math.max(2, Math.round(floors / steps) + (i === steps - 1 ? floors % steps : 0));
    const h = fl * fh;
    s.box(0, y, -0.05, w, h, dd, glass, { top: 0x7a8a6a });
    if (c.detail) for (let k = 1; k < fl; k++) s.box(0, y + k * fh, -0.05, w + 0.01, 0.025, dd + 0.01, 0xe4e2dc);
    bodyWindows(c, 0, -0.05, w, dd, y, fl, fh, lod(c, [3 - i, 2, 3 - i, 2]), 0.5);
    y += h;
    if (detail && i < steps - 1) {
      // A hedge and a small tree on the planted terrace (the box tops are green).
      s.box(0, y, -0.05 + dd / 2 - 0.04, w - 0.06, 0.05, 0.06, 0x4a7a3a);
      roundTree(c, -w / 2 + 0.14, -0.05 + dd / 2 - 0.1, 0.45);
    }
  }
  faceQuad(f, 0, 0, -0.05 + 0.8, -0.2, 0.2, 0.02, 0.3, 0xfff0c8, A_GLOW_LIGHT, 0.006);
  if (detail) roundTree(c, 0.78, 0.82, 0.8);
}

/** A slim glass tower with a lit crown. */
export function crownTower(c: Ctx, floors: number, glass: number): void {
  const { s, f, detail } = c;
  flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0xd4d0c8);
  const fh = 0.32, h = floors * fh;
  s.box(0, 0.02, 0, 1.3, 0.34, 1.3, 0xe8e6e0);
  s.box(0, 0.36, 0, 1.12, h, 1.12, glass);
  if (c.detail) for (let k = 1; k < floors; k++) s.box(0, 0.36 + k * fh, 0, 1.13, 0.02, 1.13, 0xdfe6ea);
  for (const [x, z] of [[-0.56, -0.56], [0.56, -0.56], [-0.56, 0.56], [0.56, 0.56]]) s.box(x, 0.36, z, 0.08, h, 0.08, 0xc8ccd4);
  bodyWindows(c, 0, 0, 1.12, 1.12, 0.36, floors, fh, lod(c, [3, 3, 3, 3]), 0.5);
  // Crown: stepped top with lit bands.
  const top = 0.36 + h;
  s.box(0, top, 0, 0.9, 0.18, 0.9, 0xe8e6e0);
  s.box(0, top + 0.18, 0, 0.6, 0.22, 0.6, 0xdcdad4);
  for (const face of [0, 1, 2, 3]) {
    const p: [number, number][] = [[0, 0.451], [0.451, 0], [0, -0.451], [-0.451, 0]];
    faceQuad(f, face, p[face][0], p[face][1], -0.4, 0.4, top + 0.06, top + 0.12, 0xfff4d8, A_GLOW_LIGHT, 0.004);
  }
  faceQuad(f, 0, 0, 0.65, -0.3, 0.3, 0.02, 0.3, 0xfff0c8, A_GLOW_LIGHT, 0.006);
  if (detail) {
    s.cylinder(0, top + 0.4, 0, 0.015, 0.01, 0.4, 4, 0xc8c8c8);
    glow(c, 0, top + 0.8, 0, 0.3, 0xff5040);
    for (const x of [-0.7, 0.7]) roundTree(c, x, 0.84, 0.7);
  }
}

/** Playground park: slide, swings, a sandpit, benches and trees. */
export function playground(c: Ctx, st: VariantStyle): void {
  const { s, f, detail } = c;
  flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, COL.garden);
  flat(f, -0.7, -0.6, 0.3, 0.4, 0.025, 0xd8c8a0);
  // Slide: ladder tower and a sloped chute.
  s.box(-0.4, 0.02, -0.3, 0.2, 0.36, 0.2, 0xd84a3a);
  s.box(-0.4, 0.38, -0.3, 0.24, 0.03, 0.24, 0x2a64c8);
  s.box(-0.15, 0.02, -0.3, 0.32, 0.03, 0.12, 0xf0c030);
  s.box(-0.25, 0.12, -0.3, 0.2, 0.03, 0.12, 0xf0c030);
  // Swings frame.
  for (const x of [0.0, 0.3]) s.box(x, 0.02, 0.1, 0.03, 0.4, 0.03, 0x5a8ad0);
  s.box(0.15, 0.42, 0.1, 0.34, 0.03, 0.03, 0x5a8ad0);
  if (detail) {
    for (const x of [0.08, 0.22]) {
      s.box(x, 0.12, 0.1, 0.008, 0.3, 0.008, 0x8a8a8a);
      s.box(x, 0.1, 0.1, 0.08, 0.02, 0.06, 0xd84a3a);
    }
    // Sandpit, spring rider, benches.
    s.box(-0.5, 0.02, 0.2, 0.3, 0.03, 0.24, 0xc8a060);
    s.box(-0.5, 0.025, 0.2, 0.26, 0.012, 0.2, 0xe8d8a8);
    s.cylinder(0.0, 0.02, -0.55, 0.02, 0.02, 0.08, 5, 0x8a8a8a);
    s.ball(0.0, 0.14, -0.55, 0.06, 0x7ac05a, { rings: 2, segments: 5 });
    for (const z of [-0.8, 0.75]) s.box(0.6, 0.02, z, 0.3, 0.06, 0.08, 0x8a6a4a);
  }
  for (const [x, z] of [[0.7, -0.6], [0.75, 0.2], [-0.8, 0.75], [-0.8, -0.8]] as [number, number][]) {
    if (st.sakura && (x + z) > 0) cherryTree(c, x, z, 1.0);
    else roundTree(c, x, z, 1.0);
  }
  if (detail) for (const z of [-0.2, 0.5]) nobori(c, 0.9, z, 0xf6efe0);
}

/** Extra shop-front decoration for 1 x 1 shop variants 1 and 2 (variant 0 is the approved look). */
export function shopDecor(c: Ctx, variant: number): void {
  if (!c.detail || variant <= 0) return;
  const { s } = c;
  const r = c.dr;
  if (variant === 1) {
    // Planters, an A-board and a parked bicycle.
    for (const x of [-0.38, 0.38]) {
      s.box(x, 0.02, 0.42, 0.12, 0.08, 0.08, pick(r, [0x8a6a4a, 0xb8b4aa, 0x4a5a6a]));
      s.ball(x, 0.13, 0.42, 0.06, pick(r, [0x4a8a3a, 0x6a9a4a, 0xd86a8a]), { rings: 2, segments: 5 });
    }
    s.box(-0.18, 0.02, 0.44, 0.1, 0.14, 0.03, 0x2a2a2a);
    s.box(0.2, 0.02, 0.45, 0.16, 0.06, 0.02, pick(r, [0x3a6ad0, 0xd84a3a, 0xe8e8e8]));
  } else {
    // Nobori banners, a bench and a string of lights under the awning.
    nobori(c, -0.42, 0.44, pick(r, [0xd84a3a, 0x2a64c8, 0xf0c030, 0x3a9a5a]));
    nobori(c, 0.42, 0.44, pick(r, [0xd84a3a, 0x2a64c8, 0xf0c030, 0x3a9a5a]));
    s.box(0.1, 0.02, 0.44, 0.26, 0.06, 0.07, 0x8a6a4a);
    for (let i = 0; i < 5; i++) lantern(c, -0.32 + i * 0.16, 0.5, 0.42, 0.018, COL.lanternWhite);
  }
}

/** Neighbourhood shrine (phase 4, N2): a small hall on a stone base, a torii, a rope, lanterns and a sacred tree. */
export function shrine(c: Ctx): void {
  const { s, f, detail } = c;
  flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0xe0d8c0);
  flat(f, -0.16, -0.1, 0.16, 0.99, 0.024, 0xc8bea4);
  s.box(0, 0.02, -0.45, 0.9, 0.08, 0.7, 0xb8b2a4);
  s.box(0, 0.1, -0.45, 0.7, 0.32, 0.5, 0xf4ecd8, { top: 0x8a6a4a });
  faceQuad(f, 0, 0, -0.2, -0.22, 0.22, 0.12, 0.38, 0xffe8b0, A_GLOW_LIGHT, 0.006);
  s.gable(0, 0.42, -0.45, 1.0, 0.82, 0.3, 0x4a4a52, false, 0xf4ecd8);
  // Torii at the gate.
  for (const x of [-0.3, 0.3]) s.box(x, 0.02, 0.72, 0.06, 0.55, 0.06, 0xe0442c);
  s.box(0, 0.57, 0.72, 0.84, 0.06, 0.1, 0x2a2a30);
  s.box(0, 0.48, 0.72, 0.7, 0.04, 0.06, 0xe0442c);
  if (detail) {
    // Shimenawa rope, offering box, stone lanterns, a big sacred tree with a rope round it.
    s.box(0, 0.38, -0.19, 0.5, 0.03, 0.03, 0xe8d8a0);
    s.box(0, 0.12, -0.12, 0.2, 0.08, 0.1, 0x8a5a34);
    for (const x of [-0.35, 0.35]) {
      s.box(x, 0.02, 0.25, 0.07, 0.16, 0.07, 0xb8b2a4);
      s.box(x, 0.18, 0.25, 0.12, 0.06, 0.12, 0xfff0c8, { glow: A_GLOW_LIGHT });
      glow(c, x, 0.21, 0.25, 0.4, 0xffd080);
    }
    roundTree(c, 0.72, -0.6, 1.3);
    s.cylinder(0.72, 0.12, -0.6, 0.07, 0.07, 0.03, 8, 0xe8d8a0);
    cherryTree(c, -0.72, 0.6, 0.8);
  }
}

/** Night market (phase 4, N2): three stall bays under striped roofs, strings of lanterns, tables and stools. */
export function nightMarket(c: Ctx): void {
  const { s, f, detail } = c;
  flat(f, -1.49, -0.99, 1.49, 0.99, 0.02, 0xc8c0b0);
  const cols = [0xd8402c, 0xf0c030, 0x3a7ad8];
  for (let i = 0; i < 3; i++) {
    const x = -1 + i;
    s.box(x, 0.02, -0.4, 0.84, 0.22, 0.4, 0xf4ecd8);
    faceQuad(f, 0, x, -0.2, -0.38, 0.38, 0.05, 0.2, 0xffd890, A_GLOW_LIGHT, 0.006);
    for (const dx of [-0.42, 0.42]) s.box(x + dx, 0.02, -0.1, 0.03, 0.42, 0.03, 0x6a5a4a);
    s.gable(x, 0.44, -0.3, 0.92, 0.7, 0.12, cols[i], false, 0xf6efe0);
    if (detail) for (let k = 0; k < 3; k++) s.box(x - 0.3 + k * 0.3, 0.24, -0.25, 0.14, 0.02, 0.08, pick(c.dr, [0xf0e0c0, 0xd86a3a, 0x8ac05a, 0xf0a040]));
  }
  // Lantern strings along the front and tables in the aisle.
  for (let i = 0; i < 9; i++) lantern(c, -1.35 + i * 0.34, 0.5, 0.22, detail ? 0.028 : 0.04, i % 3 === 1 ? COL.lanternWhite : COL.lantern);
  if (detail) {
    for (const x of [-0.9, 0, 0.9]) {
      s.cylinder(x, 0.02, 0.55, 0.09, 0.09, 0.12, 8, 0xd8d4cc);
      for (const dx of [-0.16, 0.16]) s.cylinder(x + dx, 0.02, 0.55, 0.035, 0.035, 0.07, 6, 0xd84a3a);
    }
    nobori(c, -1.4, 0.8, 0xd8402c);
    nobori(c, 1.4, 0.8, 0xf0c030);
  }
}

/** Container port (phase 4, R): a quay, stacks of containers and two gantry cranes over the water side (+z). */
export function containerPort(c: Ctx): void {
  const { s, f, detail } = c;
  flat(f, -1.99, -1.49, 1.99, 1.49, 0.02, 0xb8b4aa);
  flat(f, -1.99, 1.0, 1.99, 1.49, 0.024, 0x8a8a84);
  const cols = [0xd84a3a, 0x3a7ad8, 0xf0c030, 0x3a9a5a, 0xe8e8e4, 0x8a4ab0];
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 5; col++) {
      const h = 1 + ((row * 7 + col * 3) % 3);
      for (let k = 0; k < (detail ? h : 1); k++) s.box(-1.6 + col * 0.42, 0.02 + k * 0.16, -1.1 + row * 0.34, 0.38, 0.15, 0.28, pick(c.dr, cols));
    }
  for (const x of [0.8, 1.55]) {
    for (const z of [0.2, 1.3]) s.box(x, 0.02, z, 0.06, 1.2, 0.06, 0xe8a030);
    s.box(x, 1.2, 0.6, 0.1, 0.1, 2.0, 0xe8a030);
    s.box(x, 1.1, 1.2, 0.18, 0.14, 0.18, 0xd8d0c0);
    if (detail) s.box(x, 0.6, 1.2, 0.01, 0.5, 0.01, 0x4a4a4a);
  }
  s.box(-1.5, 0.02, 1.1, 0.5, 0.4, 0.3, 0xe8e4dc);
  faceQuad(f, 0, -1.5, 1.251, -0.2, 0.2, 0.15, 0.35, 0xe8f4ff, A_GLOW_LIGHT, 0.006);
  for (const x of [-1.0, 0.0, 1.0]) glow(c, x, 0.9, 1.3, 0.5, 0xffe0a8);
}

/** Regional airport (phase 4, R): a runway with markings, a terminal with a glass front, a control tower and a
 *  parked plane. */
export function airport(c: Ctx): void {
  const { s, f, detail } = c;
  flat(f, -2.99, -1.99, 2.99, 1.99, 0.02, 0x8aa070);
  flat(f, -2.95, 0.4, 2.95, 1.4, 0.024, 0x4a4e54);
  if (detail) {
    for (let i = 0; i < 9; i++) flat(f, -2.6 + i * 0.6, 0.86, -2.35 + i * 0.6, 0.94, 0.028, 0xf4f4f0);
    for (const z of [0.5, 1.3]) for (let i = 0; i < 10; i++) glow(c, -2.8 + i * 0.62, 0.05, z, 0.18, i % 2 ? 0xffffff : 0x80b0ff);
  }
  // Terminal and apron.
  flat(f, -2.6, -1.8, 1.0, 0.3, 0.024, 0x9a9e9e);
  s.box(-1.4, 0.02, -1.25, 2.4, 0.45, 0.8, 0xe8ecf0, { top: 0x9aa4b0 });
  faceQuad(f, 0, -1.4, -0.85, -1.15, 1.15, 0.06, 0.4, 0x9ccbe8, A_GLOW_LIGHT, 0.006);
  s.box(-1.4, 0.47, -1.25, 2.6, 0.04, 1.0, 0xc8ccd4);
  // Control tower.
  s.cylinder(1.9, 0.02, -1.3, 0.16, 0.2, 1.3, 8, 0xe8e8e8);
  s.cylinder(1.9, 1.32, -1.3, 0.3, 0.24, 0.24, 8, 0x6a9ac8, { glow: A_GLOW_LIGHT });
  s.box(1.9, 1.56, -1.3, 0.5, 0.04, 0.5, 0xd8dcd8);
  glow(c, 1.9, 1.62, -1.3, 0.4, 0xff4030);
  // A parked plane: fuselage, wings, tail.
  const px = 0.2, pz = -0.4;
  s.box(px, 0.12, pz, 1.2, 0.16, 0.18, 0xf4f4f6);
  s.box(px + 0.05, 0.16, pz, 0.3, 0.03, 1.1, 0xe8e8ec);
  s.box(px - 0.5, 0.2, pz, 0.14, 0.22, 0.04, 0x2a64c8);
  s.box(px - 0.5, 0.18, pz, 0.12, 0.03, 0.4, 0xe8e8ec);
  if (detail) for (const z of [-0.25, 0.25]) s.cylinder(px + 0.1, 0.06, pz + z, 0.04, 0.04, 0.08, 6, 0x8a8a8a);
}

/** Stops of the new transit modes and the car park (phase 4, S). */
export function transitStop(c: Ctx, kind: string): void {
  const { s, f, detail } = c;
  if (kind === "tramstop") {
    flat(f, -0.49, -0.49, 0.49, 0.49, 0.02, 0xd8d0c0);
    s.box(0, 0.02, 0.05, 0.8, 0.04, 0.34, 0xb8b4aa);
    for (const x of [-0.32, 0.32]) s.box(x, 0.06, -0.06, 0.03, 0.26, 0.03, 0x5a5e64);
    s.box(0, 0.32, 0.02, 0.84, 0.03, 0.36, 0x3aa860);
    faceQuad(f, 0, 0.2, 0.22, -0.08, 0.08, 0.1, 0.26, 0xf4fbff, A_GLOW_LIGHT, 0.006);
    if (detail) s.box(-0.1, 0.06, 0.0, 0.36, 0.06, 0.08, 0x8a6a4a);
    return;
  }
  if (kind === "subway") {
    flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0xd8d0c0);
    // Entrance canopy over stairs going down, a lit "M" sign on a post.
    s.box(0, 0.02, 0.1, 0.9, 0.04, 1.0, 0x3a3e44);
    faceQuad(f, 0, 0, 0.6, -0.36, 0.36, 0.02, 0.1, 0x1a1c20, 0, 0.006);
    for (const x of [-0.46, 0.46]) s.box(x, 0.02, 0.1, 0.06, 0.4, 1.0, 0xd8dcd8);
    s.box(0, 0.42, 0.1, 1.0, 0.04, 1.1, 0xe8ecf0);
    s.box(0.75, 0.02, 0.75, 0.05, 0.6, 0.05, 0x8a8a8a);
    s.box(0.75, 0.6, 0.75, 0.2, 0.2, 0.04, 0x2a64c8, { glow: A_GLOW_LIGHT });
    glow(c, 0.75, 0.7, 0.75, 0.4, 0x80b0ff);
    if (detail) roundTree(c, -0.7, -0.7, 0.8);
    return;
  }
  if (kind === "monorail") {
    flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0xd8d0c0);
    for (const [x, z] of [[-0.6, -0.5], [0.6, -0.5], [-0.6, 0.5], [0.6, 0.5]] as const) s.box(x, 0.02, z, 0.12, 0.95, 0.12, 0xd8dcd8);
    s.box(0, 0.97, 0, 1.8, 0.08, 1.3, 0xc8ccd4);
    s.box(0, 1.05, -0.45, 1.8, 0.3, 0.06, 0x9ccbe8, { glow: A_GLOW_LIGHT });
    s.box(0, 1.35, 0, 1.9, 0.05, 1.4, 0xe8ecf0);
    s.box(0, 0.02, 0.6, 0.4, 0.95, 0.3, 0xe8e8ec);
    return;
  }
  if (kind === "cablecar") {
    flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0xd8d0c0);
    s.box(0, 0.02, -0.2, 1.3, 0.6, 1.0, 0x8a6a4a);
    faceQuad(f, 0, 0, 0.3, -0.5, 0.5, 0.06, 0.5, 0xffe8b0, A_GLOW_LIGHT, 0.006);
    s.gable(0, 0.62, -0.2, 1.5, 1.2, 0.35, 0x3a3a40, false, 0x8a6a4a);
    // The cable wheel and a mast for the line out.
    s.cylinder(0, 0.9, 0.5, 0.25, 0.25, 0.04, 10, 0x5a5a5a);
    s.box(0, 0.02, 0.75, 0.08, 1.6, 0.08, 0x9a9a9a);
    return;
  }
  // Car park: lines, a pay machine, parked cars.
  flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0x5a5e64);
  for (let i = 0; i < 5; i++) flat(f, -0.8 + i * 0.4, -0.7, -0.78 + i * 0.4, 0.0, 0.024, 0xf4f4f0);
  for (let i = 0; i < 5; i++) flat(f, -0.8 + i * 0.4, 0.2, -0.78 + i * 0.4, 0.9, 0.024, 0xf4f4f0);
  if (detail) for (let i = 0; i < 6; i++) if (c.dr.next() < 0.7) s.box(-0.6 + (i % 3) * 0.4, 0.025, i < 3 ? -0.35 : 0.55, 0.22, 0.12, 0.42, pick(c.dr, [0xd84a3a, 0x2a64c8, 0xe8e8e8, 0x2a2a2a, 0xf0c030]));
  s.box(0.85, 0.02, -0.85, 0.08, 0.2, 0.06, 0x3a7ad8);
}

/** Three blades round a hub in the x–y plane at depth z (both faces, so they show from behind too). */
function blades(c: Ctx, hx: number, hy: number, hz: number, len: number, phase: number, colour: number): void {
  for (let k = 0; k < 3; k++) {
    const a = phase + (k * Math.PI * 2) / 3;
    const dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx;
    const w0 = 0.07, w1 = 0.025;
    const p0 = [hx + px * w0, hy + py * w0, hz], p1 = [hx - px * w0, hy - py * w0, hz];
    const p2 = [hx + dx * len - px * w1, hy + dy * len - py * w1, hz], p3 = [hx + dx * len + px * w1, hy + dy * len + py * w1, hz];
    c.s.quad(p1, p2, p3, p0, colour);
    c.s.quad(p0, p3, p2, p1, colour);
  }
}

/** Wind turbine (phase 4, V1): a tall white tower, a nacelle and three blades (still; the view does not spin them). */
export function windTurbine(c: Ctx): void {
  const { s, f, detail } = c;
  flat(f, -0.49, -0.49, 0.49, 0.49, 0.02, 0xc8c4b8);
  s.cylinder(0, 0.02, 0, 0.11, 0.06, 3.0, detail ? 10 : 6, 0xf2f2f0);
  s.box(0, 3.0, -0.05, 0.16, 0.16, 0.42, 0xe8e8e6);
  s.ball(0, 3.08, 0.18, 0.07, 0xf2f2f0, { rings: 3, segments: 6 });
  blades(c, 0, 3.08, 0.2, 1.05, Math.PI / 2 + (c.dr.next() - 0.5), 0xf6f6f4);
  if (detail) s.box(0, 3.05, -0.3, 0.05, 0.05, 0.05, 0xd84a3a, { glow: A_GLOW_LIGHT });
}

/** Gas power station (phase 4, V1): a turbine hall, two stacks with a red band, pipes and a fenced yard. */
export function gasPlant(c: Ctx): void {
  const { s, f, detail } = c;
  flat(f, -1.49, -1.49, 1.49, 1.49, 0.02, 0xa8a49a);
  s.box(-0.35, 0.02, -0.2, 1.8, 0.85, 1.6, 0xb8bcc0, { top: 0x6a7078 });
  faceQuad(f, 0, -0.35, 0.6, -0.7, 0.7, 0.35, 0.6, 0xffe8b0, A_GLOW_LIGHT, 0.006);
  for (const x of [0.95, 1.25]) {
    s.cylinder(x, 0.02, -0.8, 0.14, 0.11, 2.4, detail ? 10 : 6, 0xd8d8d4);
    s.cylinder(x, 1.9, -0.8, 0.115, 0.112, 0.18, detail ? 10 : 6, 0xd84a3a);
  }
  s.cylinder(0.9, 0.02, 0.75, 0.32, 0.32, 0.5, detail ? 12 : 8, 0xc8c8c0);
  if (detail) {
    s.box(0.25, 0.5, 0.75, 0.9, 0.06, 0.06, 0x8a8a84);
    s.box(-1.3, 0.02, 1.2, 0.04, 0.3, 0.04, 0x6a6a6a);
    glow(c, 1.1, 2.5, -0.8, 0.3, 0xff6a5a);
  }
}

/** Flood wall (phase 4, V1): a low concrete wall with a walkway and a gate post. */
export function floodWall(c: Ctx): void {
  const { s, f, detail } = c;
  flat(f, -0.49, -0.49, 0.49, 0.49, 0.02, 0xb8b4a8);
  s.box(0, 0.02, -0.15, 0.98, 0.42, 0.22, 0xc8c8c0, { top: 0xd8d8d0 });
  s.box(0, 0.02, 0.12, 0.98, 0.08, 0.3, 0xa8a8a0);
  if (detail) s.box(0.4, 0.44, -0.15, 0.06, 0.14, 0.24, 0x3a6aa8);
}

/** Hot spring (phase 4, V2): a wooden bathhouse with a noren curtain, and a steaming rock pool in a garden. */
export function onsen(c: Ctx): void {
  const { s, f, detail } = c;
  flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0xc8bca4);
  s.box(-0.45, 0.02, -0.35, 0.95, 0.55, 1.2, 0x8a6a4a, { top: 0x5a4636 });
  s.gable(-0.45, 0.57, -0.35, 1.15, 1.4, 0.32, 0x4a4e5a, true, 0x8a6a4a);
  faceQuad(f, 0, -0.45, 0.251, -0.25, 0.25, 0.05, 0.42, 0x2a4a8a, 0, 0.006);
  faceQuad(f, 0, -0.45, 0.255, -0.15, 0.15, 0.3, 0.42, 0xf4f0e8, A_GLOW_LIGHT, 0.008);
  // Rock pool with hot water.
  flat(f, 0.12, -0.75, 0.9, 0.6, 0.04, 0x7a7a72);
  flat(f, 0.2, -0.65, 0.82, 0.5, 0.05, 0x6ac0c8, A_GLOW_LIGHT);
  if (detail) {
    for (const [x, z] of [[0.15, -0.7], [0.85, -0.3], [0.2, 0.45], [0.8, 0.55]] as const) s.ball(x, 0.06, z, 0.08, 0x8a8a80, { rings: 3, segments: 6, sy: 0.6 });
    for (const [x, y, z] of [[0.4, 0.3, -0.2], [0.6, 0.45, 0.1], [0.5, 0.62, -0.05]] as const) s.ball(x, y, z, 0.09, 0xf4f4f4, { rings: 3, segments: 6 });
    s.box(0.85, 0.02, 0.85, 0.03, 0.3, 0.03, 0x5a4636);
    lantern(c, 0.85, 0.34, 0.85, 0.04);
  }
  glow(c, 0.5, 0.2, -0.1, 0.5, 0xffe8c0);
}

/** Nature reserve (phase 4, V2): a fenced meadow with a pond, woodland, a bird hide and a sign. */
export function reserve(c: Ctx): void {
  const { s, f, detail } = c;
  flat(f, -1.99, -1.99, 1.99, 1.99, 0.02, 0x7aa860);
  flat(f, -0.2, -0.3, 1.4, 1.1, 0.03, 0x4a8ab8);
  // Fence posts around the edge.
  const posts = detail ? 9 : 4;
  for (let i = 0; i < posts; i++) {
    const t = -1.9 + (i * 3.8) / (posts - 1);
    for (const [x, z] of [[t, -1.92], [t, 1.92], [-1.92, t], [1.92, t]] as const) s.box(x, 0.02, z, 0.05, 0.22, 0.05, 0x6a4a34);
  }
  for (const [x, z, k] of [[-1.3, -1.2, 1], [-0.8, -1.5, 0.9], [-1.5, -0.4, 1.1], [-1.1, 0.6, 0.85], [0.4, -1.4, 1], [1.3, -1.1, 0.9], [-1.4, 1.4, 1]] as const) roundTree(c, x, z, k);
  s.box(-0.6, 0.02, 0.9, 0.5, 0.35, 0.4, 0x8a6a4a);
  s.gable(-0.6, 0.37, 0.9, 0.6, 0.5, 0.18, 0x5a4636);
  s.box(1.6, 0.02, 1.75, 0.04, 0.4, 0.04, 0x6a4a34);
  s.box(1.6, 0.32, 1.76, 0.36, 0.2, 0.03, 0x3a7a4a);
}

/** Campsite (phase 4, V2): tents round a campfire, a picnic table and a lantern post. */
export function campsite(c: Ctx): void {
  const { s, f, detail } = c;
  flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0x86a86a);
  for (const [x, z, col] of [[-0.5, -0.5, 0xe86a3a], [0.5, -0.45, 0x3a8ad8], [-0.45, 0.45, 0xf0c030]] as const) s.pyramid(x, 0.02, z, 0.6, 0.55, 0.45, col);
  s.cylinder(0.35, 0.02, 0.35, 0.16, 0.16, 0.04, 8, 0x5a5a52);
  s.cone(0.35, 0.06, 0.35, 0.09, 0.18, 6, 0xffa040, A_GLOW_LIGHT);
  glow(c, 0.35, 0.2, 0.35, 0.6, 0xffa050);
  if (detail) {
    s.box(0.65, 0.02, 0.75, 0.4, 0.14, 0.2, 0x8a6a4a);
    s.box(-0.85, 0.02, 0.85, 0.03, 0.4, 0.03, 0x5a4636);
    lantern(c, -0.85, 0.44, 0.85, 0.04);
  }
}

/** University (phase 4, W1): a main hall with a clock tower, two wings round a lawn, and trees. */
export function university(c: Ctx): void {
  const { s, f, detail } = c;
  flat(f, -1.99, -1.49, 1.99, 1.49, 0.02, 0xd8d0c0);
  flat(f, -1.0, -0.2, 1.0, 1.2, 0.025, 0x7aa860);
  s.box(0, 0.02, -0.95, 2.6, 0.9, 0.9, 0xc87a5a, { top: 0x5a4a4a });
  bodyWindows(c, 0, -0.95, 2.6, 0.9, 0.02, 3, 0.3, lod(c, [6, 2, 6, 2]), 0.5);
  s.box(0, 0.92, -0.95, 0.5, 0.9, 0.5, 0xc87a5a);
  s.pyramid(0, 1.82, -0.95, 0.6, 0.6, 0.4, 0x4a5262);
  faceQuad(f, 0, 0, -0.69, -0.14, 0.14, 1.25, 1.53, 0xf8f4e8, A_GLOW_LIGHT, 0.006);
  for (const x of [-1.6, 1.6]) {
    s.box(x, 0.02, 0.3, 0.7, 0.6, 1.9, 0xd8c8b0, { top: 0x5a4a4a });
    bodyWindows(c, x, 0.3, 0.7, 1.9, 0.02, 2, 0.3, lod(c, [1, 4, 1, 4]), 0.5);
  }
  if (detail) for (const [x, z] of [[-0.6, 0.5], [0.6, 0.5], [0, 1.0]] as const) roundTree(c, x, z, 0.9);
}

/** Theatre (phase 4, W1): a pale facade with columns and a lit marquee. */
export function theatre(c: Ctx): void {
  const { s, f, detail } = c;
  flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0xd8d0c0);
  s.box(0, 0.02, -0.15, 1.8, 0.95, 1.5, 0xe8dcc8, { top: 0x6a5a5a });
  s.gable(0, 0.97, -0.15, 1.9, 1.6, 0.3, 0x8a3a3a);
  for (let k = 0; k < (detail ? 5 : 3); k++) s.cylinder(-0.7 + (k * 1.4) / ((detail ? 5 : 3) - 1), 0.02, 0.72, 0.05, 0.05, 0.6, 6, 0xf4f0e8);
  s.box(0, 0.62, 0.72, 1.7, 0.08, 0.2, 0xe8dcc8);
  faceQuad(f, 0, 0, 0.606, -0.6, 0.6, 0.66, 0.82, 0xffd070, A_GLOW_LIGHT, 0.01);
  faceQuad(f, 0, 0, 0.601, -0.25, 0.25, 0.02, 0.45, 0x5a2a2a, A_GLOW_LIGHT, 0.006);
  glow(c, 0, 0.75, 0.85, 0.6, 0xffd890);
}

/** Cinema (phase 4, W1): a box with a big lit sign and poster frames. */
export function cinema(c: Ctx): void {
  const { s, f } = c;
  flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0xc8c4bc);
  s.box(0, 0.02, -0.1, 1.8, 0.85, 1.6, 0x3a3e4a, { top: 0x2a2e36 });
  s.box(0, 0.87, 0.6, 1.2, 0.35, 0.08, 0x2a2e36);
  faceQuad(f, 0, 0, 0.645, -0.55, 0.55, 0.9, 1.18, 0xff6a8a, A_GLOW_LIGHT, 0.006);
  for (const x of [-0.6, -0.2, 0.2, 0.6]) faceQuad(f, 0, x, 0.701, -0.13, 0.13, 0.2, 0.6, x < 0 ? 0x8ad0ff : 0xffe08a, A_GLOW_LIGHT, 0.006);
  glow(c, 0, 1.0, 0.8, 0.7, 0xff90b0);
}

/** Stadium (phase 4, W1): stands round a green pitch with lines, and four floodlight towers. */
export function stadium(c: Ctx): void {
  const { s, f, detail } = c;
  flat(f, -2.49, -1.99, 2.49, 1.99, 0.02, 0xb8b4aa);
  flat(f, -1.7, -1.2, 1.7, 1.2, 0.03, 0x4a9a4a);
  if (detail) {
    flat(f, -0.02, -1.2, 0.02, 1.2, 0.035, 0xf4f4f0);
    flat(f, -1.7, -1.2, 1.7, -1.17, 0.035, 0xf4f4f0);
    flat(f, -1.7, 1.17, 1.7, 1.2, 0.035, 0xf4f4f0);
  }
  for (const [x, z, w, d] of [[0, -1.6, 4.6, 0.7], [0, 1.6, 4.6, 0.7], [-2.15, 0, 0.6, 2.5], [2.15, 0, 0.6, 2.5]] as const) {
    s.box(x, 0.02, z, w, 0.5, d, 0xd8dce0, { top: 0x5a7ab8 });
  }
  s.box(0, 0.52, -1.75, 3.0, 0.08, 0.5, 0xe8ecf0);
  for (const [x, z] of [[-2.2, -1.7], [2.2, -1.7], [-2.2, 1.7], [2.2, 1.7]] as const) {
    s.box(x, 0.02, z, 0.08, 1.6, 0.08, 0x9a9a9a);
    s.box(x, 1.6, z, 0.3, 0.15, 0.1, 0xf4f4f4, { glow: A_GLOW_LIGHT });
  }
}

/** Hotel (phase 4, W2): a tall tower with a canopy and a lit name board. */
export function hotel(c: Ctx): void {
  const { s, f } = c;
  flat(f, -0.99, -0.99, 0.99, 0.99, 0.02, 0xc8c4bc);
  s.box(0, 0.02, -0.1, 1.5, 2.6, 1.3, 0xe8e4dc, { top: 0x8a8a8a });
  bodyWindows(c, 0, -0.1, 1.5, 1.3, 0.3, 7, 0.32, lod(c, [4, 3, 4, 3]), 0.6, true);
  s.box(0, 0.4, 0.65, 0.9, 0.05, 0.3, 0x3a3e4a);
  faceQuad(f, 0, 0, 0.551, -0.4, 0.4, 2.3, 2.5, 0xffe8b0, A_GLOW_LIGHT, 0.006);
  faceQuad(f, 0, 0, 0.551, -0.3, 0.3, 0.02, 0.36, 0xfff4d8, A_GLOW_LIGHT, 0.006);
}

/** Ryokan (phase 4, W2): a low wooden inn with a hipped roof, a garden and lanterns. */
export function ryokan(c: Ctx): void {
  const { s, f, detail } = c;
  flat(f, -1.49, -0.99, 1.49, 0.99, 0.02, 0xc8bca4);
  s.box(-0.3, 0.02, -0.25, 2.2, 0.55, 1.2, 0x8a6a4a, { top: 0x5a4636 });
  hipRoof(s, -0.3, 0.57, -0.25, 2.4, 1.4, 0.35, 0x4a4e5a);
  for (let k = 0; k < 4; k++) faceQuad(f, 0, -1.1 + k * 0.53, 0.351, -0.18, 0.18, 0.12, 0.42, 0xfff0c8, A_GLOW_LIGHT, 0.006);
  flat(f, 0.95, -0.6, 1.4, 0.8, 0.03, 0x6a9a5a);
  if (detail) {
    roundTree(c, 1.2, -0.4, 0.7);
    s.ball(1.15, 0.05, 0.5, 0.12, 0x8a8a80, { rings: 3, segments: 6, sy: 0.6 });
    for (const x of [-1.2, 0.6]) {
      s.box(x, 0.02, 0.75, 0.03, 0.32, 0.03, 0x5a4636);
      lantern(c, x, 0.36, 0.75, 0.04);
    }
  }
}

/** A pack building look (phase 4, Y1): a body of `floors` storeys on the footprint, windows, a flat, gable or
 *  hipped roof, an optional awning and sign board, in the look's colours. */
export function customLook(c: Ctx, look: { floors: number; walls: string; roof: string; trim: string; roofStyle: string; awning: string | null; sign: string | null }, w: number, d: number, signSlot?: number): void {
  const { s, f, detail } = c;
  const col = (h: string) => parseInt(h.slice(1), 16);
  const walls = col(look.walls), roof = col(look.roof), trim = col(look.trim);
  flat(f, -w / 2 + 0.01, -d / 2 + 0.01, w / 2 - 0.01, d / 2 - 0.01, 0.02, 0xc8c4bc);
  const bw = w - 0.2, bd = d - 0.3, fh = 0.32, h = look.floors * fh;
  s.box(0, 0.02, -0.05, bw, h, bd, walls, { top: look.roofStyle === "flat" ? roof : walls });
  if (detail) for (let k = 1; k < look.floors; k++) s.box(0, 0.02 + k * fh, -0.05, bw + 0.01, 0.025, bd + 0.01, trim);
  bodyWindows(c, 0, -0.05, bw, bd, 0.02, look.floors, fh, lod(c, [Math.max(1, Math.round(bw * 2)), Math.max(1, Math.round(bd * 1.5)), Math.max(1, Math.round(bw * 2)), Math.max(1, Math.round(bd * 1.5))]), 0.5);
  const top = 0.02 + h;
  if (look.roofStyle === "gable") s.gable(0, top, -0.05, bw + 0.12, bd + 0.12, Math.min(0.5, bw * 0.3), roof, bw < bd, walls);
  else if (look.roofStyle === "hip") hipRoof(s, 0, top, -0.05, bw + 0.12, bd + 0.12, Math.min(0.45, Math.min(bw, bd) * 0.35), roof);
  else s.box(0, top, -0.05, bw + 0.04, 0.05, bd + 0.04, trim);
  if (look.awning) s.box(0, 0.36, bd / 2 - 0.05 + 0.12, bw * 0.9, 0.04, 0.26, col(look.awning));
  if (look.sign) faceQuad(f, 0, 0, bd / 2 - 0.05 + 0.005, -bw * 0.3, bw * 0.3, Math.min(h - 0.05, 0.42), Math.min(h, 0.62), col(look.sign), A_GLOW_LIGHT, 0.006);
  // Phase 5, AE: the words a player chose, on the board.
  if (look.sign && signSlot !== undefined) {
    const y0 = Math.min(h - 0.05, 0.42), y1 = Math.min(h, 0.62);
    c.signs.wall(`custom${signSlot}`, 0, (y0 + y1) / 2, bd / 2 - 0.05 + 0.008, bw * 0.6, y1 - y0, 0);
  }
}
