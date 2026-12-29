// Anime-style models for the prototype district. Each is built around its lot centre, front facing +z.
// `s` gets solid parts (cel shaded, ink outline, cast shadows); `f` gets flat parts (ground, glass, cloth: no outline).
import type { Rng } from "../../game/rng";
import { Shape } from "../shape";
import type { SignList, SignName } from "./signs";
import { A_GLOW_BLOSSOM, A_GLOW_LIGHT, A_GLOW_PETALS, A_GLOW_WINDOW, A_GLOW_WINDOW_LIT } from "./toon";

export interface Ctx {
  s: Shape;
  f: Shape;
  signs: SignList;
  r: Rng;
  /** Random numbers for decoration only (round 3). Separate from `r` so the layout stays as approved in round 2. */
  dr: Rng;
  detail: boolean;
  /** World positions of cherry trees, for falling petals. */
  sakura: [number, number][];
  /** Soft light halos at dusk: x, y, z, size, colour per entry (local space). */
  glows: number[];
  /** Thin ink lines (antennas, railings): two points per segment, x y z x y z (local space). No triangles. */
  lines: number[];
}

/** One thin ink line from a to b. */
export function line(c: Ctx, ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
  c.lines.push(ax, ay, az, bx, by, bz);
}

/** A soft halo around a light, drawn at dusk and night (fake bloom, one draw call for the whole district). */
export function glow(c: Ctx, x: number, y: number, z: number, size: number, colour: number): void {
  c.glows.push(x, y, z, size, colour);
}

export const COL = {
  walls: [0xf7f0e2, 0xfdf8ee, 0xeedfc6, 0xe2e9ec, 0xf4e2c6, 0xf0d4bc, 0xdce4d0, 0xf2e8d8],
  roofs: [0xc4683e, 0x8e4e3a, 0x5a6a8a, 0x4e5a72, 0xb85a3a, 0x6e7c6a, 0x7a5444, 0x5c6e94, 0xd08a4a, 0x46546a],
  frame: 0xf6f4ee,
  glass: 0x92cbe6,
  glassDark: 0x6a9ab8,
  door: 0x7a5038,
  blockWall: 0xc4c0b6,
  blockCap: 0xd8d4ca,
  garden: 0x9cc86a,
  gravel: 0xd4cbb8,
  concrete: 0xc8c4bc,
  asphalt: 0x737a88,
  trunk: 0x5e3e32,
  sakura: [0xf9bccf, 0xf6aac2, 0xfccfdc, 0xf4a2ba, 0xfbdbe4],
  leaf: [0x6cb04a, 0x5aa044, 0x7cba52],
  pole: 0xaaa69c,
  wire: 0x2c2a34,
  lantern: 0xe8382c,
  lanternWhite: 0xfff2d8,
};

export function pick<T>(r: Rng, items: readonly T[]): T {
  return items[r.int(items.length)];
}

const FACE: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];

/** A quad on a wall facing `face` (0 +z, 1 +x, 2 -z, 3 -x). (px, pz) is a point on the wall; u runs to the right. */
export function faceQuad(sh: Shape, face: number, px: number, pz: number, u0: number, u1: number, y0: number, y1: number, colour: number, glow = 0, off = 0.004): void {
  const [nx, nz] = FACE[face];
  const rx = nz;
  const rz = -nx;
  const ox = px + nx * off;
  const oz = pz + nz * off;
  sh.quad([ox + rx * u0, y0, oz + rz * u0], [ox + rx * u1, y0, oz + rz * u1], [ox + rx * u1, y1, oz + rz * u1], [ox + rx * u0, y1, oz + rz * u0], colour, glow);
}

/** Flat rectangle on the ground (or any height), for lot bases, paths and road paint. */
export function flat(sh: Shape, x0: number, z0: number, x1: number, z1: number, y: number, colour: number, glow = 0): void {
  sh.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], colour, glow);
}

/** Hip roof with the ridge along the longer side. */
export function hipRoof(s: Shape, cx: number, y0: number, cz: number, sx: number, sz: number, h: number, colour: number): void {
  const x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2, yt = y0 + h;
  if (sx >= sz) {
    const r = (sx - sz) / 2;
    s.quad([x0, y0, z1], [x1, y0, z1], [cx + r, yt, cz], [cx - r, yt, cz], colour);
    s.quad([x1, y0, z0], [x0, y0, z0], [cx - r, yt, cz], [cx + r, yt, cz], colour);
    s.tri([x1, y0, z1], [x1, y0, z0], [cx + r, yt, cz], colour);
    s.tri([x0, y0, z0], [x0, y0, z1], [cx - r, yt, cz], colour);
  } else {
    const r = (sz - sx) / 2;
    s.quad([x1, y0, z1], [x1, y0, z0], [cx, yt, cz - r], [cx, yt, cz + r], colour);
    s.quad([x0, y0, z0], [x0, y0, z1], [cx, yt, cz + r], [cx, yt, cz - r], colour);
    s.tri([x0, y0, z1], [x1, y0, z1], [cx, yt, cz + r], colour);
    s.tri([x1, y0, z0], [x0, y0, z0], [cx, yt, cz - r], colour);
  }
}

export function darker(c: number, k = 0.78): number {
  const r = ((c >> 16) & 255) * k, g = ((c >> 8) & 255) * k, b = (c & 255) * k;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}

/** Pale curtain colours seen through the glass by day (they turn warm at dusk with the rest of the window). */
const CURTAINS = [0xf4ecdc, 0xeef0ea, 0xf2dcd2, 0xdde6e2, 0xf0e4c4];

/** One window: white frame and a glass pane, lit at dusk with probability `lit`.
 *  With detail: a sill, and some windows get a curtain or a middle bar, so rows of windows don't look stamped. */
export function windowAt(c: Ctx, face: number, px: number, pz: number, u: number, y: number, w: number, h: number, lit: number): void {
  // With detail the frame reaches further down: a sill for free (same two triangles).
  faceQuad(c.f, face, px, pz, u - w / 2 - 0.014, u + w / 2 + 0.014, y - h / 2 - (c.detail ? 0.032 : 0.014), y + h / 2 + 0.014, COL.frame, 0, 0.004);
  const isLit = c.r.next() < lit;
  if (c.detail) {
    const v = c.dr.next();
    const g = isLit ? A_GLOW_WINDOW_LIT : A_GLOW_WINDOW;
    if (v < 0.35) {
      const left = c.dr.next() < 0.5;
      const cw = w * (0.3 + c.dr.next() * 0.25);
      faceQuad(c.f, face, px, pz, left ? u - w / 2 : u + w / 2 - cw, left ? u - w / 2 + cw : u + w / 2, y - h / 2, y + h / 2, pick(c.dr, CURTAINS), g, 0.009);
    } else if (v < 0.5 && w > 0.1) {
      faceQuad(c.f, face, px, pz, u - 0.008, u + 0.008, y - h / 2, y + h / 2, COL.frame, 0, 0.01);
    }
  }
  if (isLit && c.detail && c.r.next() < 0.3) {
    const [nx, nz] = FACE[face];
    glow(c, px + nz * u + nx * 0.05, y, pz - nx * u + nz * 0.05, Math.max(w, h) * 2.6, 0xffb860);
  }
  faceQuad(c.f, face, px, pz, u - w / 2, u + w / 2, y - h / 2, y + h / 2, isLit ? COL.glass : COL.glassDark, isLit ? A_GLOW_WINDOW_LIT : A_GLOW_WINDOW, 0.007);
}

/** Windows on the four faces of a box body. `per` = windows per floor on [front, right, back, left]. */
export function bodyWindows(c: Ctx, cx: number, cz: number, w: number, d: number, y0: number, floors: number, fh: number, per: [number, number, number, number], lit = 0.5, skipGroundFront = false): void {
  const faces: [number, number, number][] = [
    [cx, cz + d / 2, w],
    [cx + w / 2, cz, d],
    [cx, cz - d / 2, w],
    [cx - w / 2, cz, d],
  ];
  for (let f = 0; f < 4; f++) {
    const n = per[f];
    if (!n) continue;
    const [px, pz, width] = faces[f];
    const ww = Math.min(0.15, (width / n) * 0.5);
    for (let fl = 0; fl < floors; fl++) {
      if (skipGroundFront && f === 0 && fl === 0) continue;
      const y = y0 + fl * fh + fh * 0.55;
      for (let i = 0; i < n; i++) windowAt(c, f, px, pz, ((i + 0.5) / n - 0.5) * width, y, ww, fh * 0.42, lit);
    }
  }
}

// ---- building detail -------------------------------------------------------------

/** Point on wall `face` through (px, pz), `u` along it and `out` in front of it. */
export function onFace(face: number, px: number, pz: number, u: number, out: number): [number, number] {
  const [nx, nz] = FACE[face];
  return [px + nz * u + nx * out, pz - nx * u + nz * out];
}

/** Outdoor air-conditioner unit standing against a wall: pale box with a dark fan grille. */
export function acUnit(c: Ctx, face: number, px: number, pz: number, u: number, y: number): void {
  // Front, top and two ends only: the back is against the wall (10 triangles with the grille).
  const out = 0.065, y1 = y + 0.075, u0 = u - 0.055, u1 = u + 0.055;
  const [ax, az] = onFace(face, px, pz, u0, 0), [bx, bz] = onFace(face, px, pz, u1, 0);
  const [cx, cz] = onFace(face, px, pz, u1, out), [dx, dz] = onFace(face, px, pz, u0, out);
  c.f.quad([dx, y, dz], [cx, y, cz], [cx, y1, cz], [dx, y1, dz], 0xe9e7e0);
  c.f.quad([dx, y1, dz], [cx, y1, cz], [bx, y1, bz], [ax, y1, az], 0xf4f2ec);
  c.f.quad([cx, y, cz], [bx, y, bz], [bx, y1, bz], [cx, y1, cz], 0xdcdad2);
  c.f.quad([ax, y, az], [dx, y, dz], [dx, y1, dz], [ax, y1, az], 0xdcdad2);
  faceQuad(c.f, face, px, pz, u - 0.035, u + 0.025, y + 0.012, y + 0.062, 0x8c9094, 0, out + 0.002);
}

/** Thin bands between floors and a darker plinth along the bottom, on all four faces of a box body. */
export function wallBands(c: Ctx, cx: number, cz: number, w: number, d: number, y0: number, floors: number, fh: number, wall: number, every = 1): void {
  const faces: [number, number, number][] = [[cx, cz + d / 2, w], [cx + w / 2, cz, d], [cx, cz - d / 2, w], [cx - w / 2, cz, d]];
  const band = darker(wall, 0.9);
  const plinth = darker(wall, 0.72);
  for (let f = 0; f < 4; f++) {
    const [px, pz, width] = faces[f];
    faceQuad(c.f, f, px, pz, -width / 2, width / 2, y0, y0 + 0.045, plinth, 0, 0.003);
    if (f === 2) continue; // floor bands on the back are rarely seen
    for (let fl = every; fl < floors; fl += every) faceQuad(c.f, f, px, pz, -width / 2, width / 2, y0 + fl * fh - 0.012, y0 + fl * fh + 0.012, band, 0, 0.003);
  }
}

/** TV antenna on a roof: a mast with two crossbars, in ink lines. */
export function antenna(c: Ctx, x: number, y: number, z: number, h = 0.28, turn = 0): void {
  const dx = Math.cos(turn) * 0.09, dz = Math.sin(turn) * 0.09;
  line(c, x, y, z, x, y + h, z);
  for (const k of [0.75, 1]) line(c, x - dx, y + h * k, z - dz, x + dx, y + h * k, z + dz);
  line(c, x - dx * 0.6, y + h * 0.55, z - dz * 0.6, x + dx * 0.6, y + h * 0.55, z + dz * 0.6);
}

/** Rooftop water tank on short legs (the solid part casts a shadow and gets an ink outline). */
export function waterTank(c: Ctx, x: number, y: number, z: number, r = 0.1): void {
  for (const [lx, lz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) line(c, x + lx * r, y, z + lz * r, x + lx * r, y + 0.06, z + lz * r);
  c.s.cylinder(x, y + 0.06, z, r, r, r * 1.3, 8, 0xd4d8d6, { top: 0xe6e8e6 });
  c.f.cylinder(x, y + 0.06 + r * 0.55, z, r + 0.003, r + 0.003, 0.012, 8, 0x9aa4a8, { cap: false });
}

/** Front entrance: door frame, step, a little lamp (glows at dusk) and a name plate.
 *  `door` = colour of a new door leaf, or null when the building already drew its door. */
export function entrance(c: Ctx, face: number, px: number, pz: number, u: number, w: number, h: number, door: number | null): void {
  faceQuad(c.f, face, px, pz, u - w / 2 - 0.018, u + w / 2 + 0.018, 0.02, h + 0.018, COL.frame, 0, 0.002);
  if (door !== null) faceQuad(c.f, face, px, pz, u - w / 2, u + w / 2, 0.02, h, door, 0, 0.006);
  faceQuad(c.f, face, px, pz, u + w / 2 - 0.02, u + w / 2 - 0.008, h * 0.45, h * 0.55, 0xd8c070, 0, 0.009);
  // Step: a pale slab on the ground in front of the door.
  const [ax, az] = onFace(face, px, pz, u - w / 2 - 0.03, 0), [bx, bz] = onFace(face, px, pz, u + w / 2 + 0.03, 0.07);
  flat(c.f, Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), 0.03, 0xd2ccc0);
  faceQuad(c.f, face, px, pz, u + w / 2 + 0.03, u + w / 2 + 0.06, h - 0.04, h - 0.005, 0xfff0c8, A_GLOW_LIGHT, 0.008);
  faceQuad(c.f, face, px, pz, u - w / 2 - 0.075, u - w / 2 - 0.03, h * 0.55, h * 0.7, 0xf4f0e4, 0, 0.008);
}

// ---- small props -----------------------------------------------------------------

export function cherryTree(c: Ctx, x: number, z: number, scale = 1, wx = 0, wz = 0): void {
  const { s, f, r } = c;
  const k = scale * (0.85 + r.next() * 0.3);
  s.cylinder(x, 0.02, z, 0.045 * k, 0.034 * k, 0.3 * k, 6, COL.trunk, { cap: false });
  if (c.detail) s.cylinder(x + 0.05 * k, 0.2 * k, z + 0.02 * k, 0.028 * k, 0.02 * k, 0.18 * k, 5, COL.trunk, { cap: false });
  const blobs: [number, number, number, number][] = c.detail
    ? [[0, 0.48, 0, 0.25], [0.18, 0.42, 0.07, 0.18], [-0.17, 0.44, -0.04, 0.19], [0.04, 0.42, -0.18, 0.17], [-0.05, 0.58, 0.12, 0.15]]
    : [[0, 0.48, 0, 0.27], [0.12, 0.42, 0.08, 0.19]];
  for (const [bx, by, bz, br] of blobs) {
    s.ball(x + bx * k, by * k, z + bz * k, br * k, pick(r, COL.sakura), { rings: 3, segments: c.detail ? 6 : 5, glow: A_GLOW_BLOSSOM });
  }
  if (c.detail) f.cylinder(x, 0.022, z, 0.36 * k, 0.36 * k, 0.002, 9, 0xf4cad6, { glow: A_GLOW_PETALS, capGlow: A_GLOW_PETALS });
  c.sakura.push([x + wx, z + wz]);
}

export function roundTree(c: Ctx, x: number, z: number, scale = 1): void {
  const { s, r } = c;
  const k = scale * (0.8 + r.next() * 0.35);
  s.cylinder(x, 0.02, z, 0.03 * k, 0.025 * k, 0.2 * k, 5, COL.trunk, { cap: false });
  s.ball(x, 0.34 * k, z, 0.17 * k, pick(r, COL.leaf), { rings: 3, segments: 6 });
  if (c.detail) s.ball(x + 0.07 * k, 0.44 * k, z - 0.03 * k, 0.11 * k, pick(r, COL.leaf), { rings: 3, segments: 5 });
}

export function keiCar(c: Ctx, x: number, z: number, along: "x" | "z" = "z"): void {
  const { s, f, r } = c;
  const col = pick(r, [0xf6f6f2, 0xf6d8a8, 0xa8d4e8, 0xf0b8c0, 0xd8e8b0, 0x5a6a8a, 0xe8584a]);
  const lx = along === "z" ? 0.17 : 0.3;
  const lz = along === "z" ? 0.3 : 0.17;
  s.box(x, 0.03, z, lx, 0.1, lz, col);
  s.box(x + (along === "x" ? -0.02 : 0), 0.13, z + (along === "z" ? -0.02 : 0), lx * 0.94, 0.09, lz * 0.66 + (along === "x" ? lz * 0.3 : 0), col);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.box(x + sx * lx * 0.42, 0.02, z + sz * lz * 0.32, along === "z" ? 0.03 : 0.06, 0.05, along === "z" ? 0.06 : 0.03, 0x22222a);
  if (c.detail) {
    if (along === "z") {
      faceQuad(f, 0, x, z + lz * 0.31, -0.07, 0.07, 0.14, 0.205, COL.glass, A_GLOW_WINDOW);
      faceQuad(f, 1, x + lx / 2 * 0.94, z - 0.02, -0.08, 0.08, 0.14, 0.205, COL.glass, A_GLOW_WINDOW);
      faceQuad(f, 3, x - lx / 2 * 0.94, z - 0.02, -0.08, 0.08, 0.14, 0.205, COL.glass, A_GLOW_WINDOW);
      faceQuad(f, 0, x, z + lz / 2, -0.07, -0.04, 0.07, 0.1, 0xfff4d0, A_GLOW_LIGHT);
      faceQuad(f, 0, x, z + lz / 2, 0.04, 0.07, 0.07, 0.1, 0xfff4d0, A_GLOW_LIGHT);
    } else {
      faceQuad(f, 1, x + lx / 2 * 0.94 - 0.02, z, -0.07, 0.07, 0.14, 0.205, COL.glass, A_GLOW_WINDOW);
      faceQuad(f, 0, x - 0.02, z + lz / 2 * 0.98, -0.08, 0.08, 0.14, 0.205, COL.glass, A_GLOW_WINDOW);
    }
  }
}

export function vending(c: Ctx, x: number, z: number, face = 0): void {
  const { s, f, r } = c;
  const col = pick(r, [0xd8342c, 0x2a64c8, 0xf4f4f0, 0x2e9a5a]);
  s.box(x, 0.02, z, face % 2 ? 0.1 : 0.14, 0.3, face % 2 ? 0.14 : 0.1, col);
  const [nx, nz] = FACE[face];
  faceQuad(f, face, x + nx * 0.05, z + nz * 0.05, -0.055, 0.055, 0.17, 0.3, 0xf2fbff, A_GLOW_LIGHT);
  faceQuad(f, face, x + nx * 0.05, z + nz * 0.05, -0.04, 0.04, 0.06, 0.09, 0x1a1a1a);
}

export function nobori(c: Ctx, x: number, z: number, colour: number): void {
  c.s.cylinder(x, 0.02, z, 0.008, 0.008, 0.5, 4, 0xd0d0cc, { cap: false });
  faceQuad(c.f, 0, x + 0.04, z, -0.035, 0.035, 0.2, 0.48, colour, 0, 0);
  faceQuad(c.f, 2, x + 0.04, z, -0.035, 0.035, 0.2, 0.48, colour, 0, 0);
}

/** Paper lantern (chochin). */
export function lantern(c: Ctx, x: number, y: number, z: number, r: number, colour = COL.lantern): void {
  glow(c, x, y, z, r * 9, colour === COL.lantern ? 0xff7048 : 0xffe0a8);
  c.s.ball(x, y, z, r, colour, { rings: 3, segments: 5, sy: 1.3, glow: A_GLOW_LIGHT });
  c.s.box(x, y + r * 1.25, z, r * 1.1, r * 0.25, r * 1.1, 0x1a1a1a);
  c.s.box(x, y - r * 1.5, z, r * 1.1, r * 0.25, r * 1.1, 0x1a1a1a);
}

// ---- utility pole and street furniture --------------------------------------------

export const POLE = { top: 1.15, armY: 1.07, armHalf: 0.15, telecomY: 0.84 };

/** Concrete utility pole, cross-arm along local z, optional transformer and street light (arm towards +z). */
export function utilityPole(c: Ctx, transformer: boolean, light: boolean, warning: boolean): void {
  const { s, f } = c;
  s.cylinder(0, 0, 0, 0.032, 0.024, POLE.top, 5, COL.pole, { cap: false });
  s.box(0, 0.0, 0, 0.07, 0.16, 0.07, 0xf2d440);
  s.box(0, 0.06, 0, 0.074, 0.03, 0.074, 0x2a2a2a);
  s.box(0, POLE.armY - 0.015, 0, 0.03, 0.03, POLE.armHalf * 2 + 0.06, 0x8a8a84);
  if (c.detail) for (const z of [-POLE.armHalf, 0, POLE.armHalf]) s.box(0, POLE.armY + 0.015, z, 0.02, 0.03, 0.02, 0xf0f0ea);
  s.box(0.03, POLE.telecomY - 0.01, 0, 0.03, 0.03, 0.06, 0x6a6a66);
  if (transformer) {
    s.cylinder(-0.07, 0.74, 0, 0.045, 0.045, 0.13, 6, 0x9ca2a8);
    s.box(-0.04, 0.8, 0, 0.04, 0.02, 0.02, 0x6a6a66);
  }
  if (light) {
    s.box(0, 0.66, 0.08, 0.018, 0.018, 0.16, 0x6a6a66);
    s.box(0, 0.64, 0.17, 0.05, 0.03, 0.07, 0xfff2d4, { glow: A_GLOW_LIGHT });
    glow(c, 0, 0.62, 0.17, 0.55, 0xffe6b0);
  }
  if (warning && c.detail) {
    s.box(0, 0.25, 0.035, 0.07, 0.2, 0.01, 0xffd84a);
    c.signs.wall("tobidashi", 0, 0.35, 0.041, 0.06, 0.18, 0);
  }
  void f;
}

/** Shopping-street lamp with paper cherry blossoms and a hanging banner. */
export function shotengaiLamp(c: Ctx, bannerColour: number): void {
  const { s, f } = c;
  s.cylinder(0, 0, 0, 0.018, 0.016, 0.82, 6, 0xe8e2d0);
  s.ball(0, 0.84, 0, 0.055, 0xfff4dc, { rings: 3, segments: 6, glow: A_GLOW_LIGHT });
  glow(c, 0, 0.84, 0, 0.6, 0xffe0b0);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    s.ball(Math.cos(a) * 0.06, 0.72 + (i % 2) * 0.03, Math.sin(a) * 0.06, 0.035, pick(c.r, COL.sakura), { rings: 2, segments: 4 });
  }
  s.box(0, 0.62, 0.05, 0.012, 0.012, 0.1, 0xe8e2d0);
  faceQuad(f, 1, 0.003, 0.08, -0.03, 0.03, 0.36, 0.6, bannerColour, 0, 0);
  faceQuad(f, 3, -0.003, 0.08, -0.03, 0.03, 0.36, 0.6, bannerColour, 0, 0);
}

/** Gateway arch over the shopping street; the road runs along local x, posts stand at local z = +-0.52. */
export function shotengaiArch(c: Ctx): void {
  const { s } = c;
  for (const z of [-0.54, 0.54]) {
    s.box(0, 0, z, 0.07, 1.0, 0.07, 0xe0587a);
    s.box(0, 0, z, 0.1, 0.06, 0.1, 0x8a8a84);
  }
  s.box(0, 0.84, 0, 0.05, 0.2, 1.2, 0xfff4f6, { glow: A_GLOW_LIGHT });
  s.box(0, 1.04, 0, 0.07, 0.03, 1.26, 0xe0587a);
  for (let i = 0; i < 7; i++) s.ball(0, 1.08, -0.54 + i * 0.18, 0.045, pick(c.r, COL.sakura), { rings: 3, segments: 5 });
  c.signs.wall("arch", 0.026, 0.94, 0, 1.08, 0.15, 1);
  c.signs.wall("arch", -0.026, 0.94, 0, 1.08, 0.15, 3);
}

/** Corner traffic mirror (orange pole, round mirror facing +z). */
export function trafficMirror(c: Ctx): void {
  c.s.cylinder(0, 0, 0, 0.012, 0.012, 0.6, 5, 0xf08a2a, { cap: false });
  c.s.box(0, 0.56, 0, 0.13, 0.13, 0.02, 0xf08a2a);
  faceQuad(c.f, 0, 0, 0.011, -0.05, 0.05, 0.575, 0.675, 0xdfeaf2, A_GLOW_WINDOW);
}

// ---- buildings ----------------------------------------------------------------

function blockWall(c: Ctx, gapAt: number): void {
  const { s } = c;
  const z = 0.45;
  const left = gapAt - 0.08;
  const right = gapAt + 0.08;
  if (left > -0.48) s.box((-0.48 + left) / 2, 0.02, z, left + 0.48, 0.09, 0.04, COL.blockWall, { top: COL.blockCap });
  if (right < 0.48) s.box((right + 0.48) / 2, 0.02, z, 0.48 - right, 0.09, 0.04, COL.blockWall, { top: COL.blockCap });
  s.box(-0.46, 0.02, 0.15, 0.04, 0.09, 0.56, COL.blockWall, { top: COL.blockCap });
  s.box(0.46, 0.02, 0.15, 0.04, 0.09, 0.56, COL.blockWall, { top: COL.blockCap });
}

export interface HouseOpts {
  sakura?: boolean;
  walls?: readonly number[];
  roofs?: readonly number[];
  /** Chance of a third storey. */
  tall?: number;
  lit?: number;
}

/** Detached two-storey house with a warm tiled roof, block wall and small front garden. */
export function house(c: Ctx, opts: HouseOpts = {}): void {
  const { s, f, r, detail } = c;
  const wall = pick(r, opts.walls ?? COL.walls);
  const roof = pick(r, opts.roofs ?? COL.roofs);
  flat(f, -0.49, -0.49, 0.49, 0.49, 0.02, r.next() < 0.6 ? COL.garden : COL.gravel);
  const roll = r.next();
  const floors = roll < 0.1 ? 1 : roll < 0.1 + (opts.tall ?? 0) ? 3 : 2;
  const lit = opts.lit ?? 0.7;
  const fh = 0.29;
  const w = 0.6 + r.next() * 0.14;
  const d = 0.5 + r.next() * 0.1;
  const bx = (r.next() - 0.5) * 0.1;
  const bz = -0.44 + d / 2;
  const h = floors * fh;
  s.box(bx, 0.02, bz, w, h, d, wall);
  if (detail && floors === 2 && r.next() < 0.35) s.box(bx, 0.02, bz, w + 0.006, fh, d + 0.006, darker(wall, 0.86));
  const rh = 0.2 + r.next() * 0.06;
  const ry = 0.02 + h;
  if (r.next() < 0.55) {
    s.gable(bx, ry, bz, w + 0.12, d + 0.12, rh, roof, false, wall);
    s.box(bx, ry + rh - 0.015, bz, w + 0.14, 0.035, 0.04, darker(roof, 0.7));
  } else {
    hipRoof(s, bx, ry, bz, w + 0.12, d + 0.12, rh, roof);
    s.box(bx, ry + rh - 0.015, bz, Math.max(0.04, w - d), 0.035, 0.04, darker(roof, 0.7));
  }
  const doorU = -w * 0.28;
  faceQuad(f, 0, bx, bz + d / 2, doorU - 0.055, doorU + 0.055, 0.02, 0.22, COL.door);
  if (detail) {
    bodyWindows(c, bx, bz, w, d, 0.02, floors, fh, [2, 1, 1, 1], lit, false);
    s.box(bx + doorU, 0.235, bz + d / 2 + 0.04, 0.16, 0.02, 0.08, darker(roof, 0.9));
    houseDetail(c, bx, bz, w, d, floors, fh, wall, doorU, ry + rh);
    if (floors === 2 && r.next() < 0.6) {
      const y = 0.02 + fh;
      const bw = w * 0.55;
      const bxx = bx + w * 0.2;
      s.box(bxx, y, bz + d / 2 + 0.06, bw, 0.025, 0.12, 0xe6e2da);
      s.box(bxx, y + 0.025, bz + d / 2 + 0.115, bw, 0.075, 0.012, 0xb8bcc0);
      if (r.next() < 0.5) faceQuad(f, 0, bxx, bz + d / 2 + 0.122, -bw * 0.4, bw * 0.1, y + 0.03, y + 0.12, pick(r, [0xf4f0e8, 0x9ad0f0, 0xf6c0c8, 0xf8e08a]), 0, 0);
    }
    s.box(bx + w / 2 + 0.05, 0.02, bz - 0.05, 0.08, 0.07, 0.12, 0xecece6);
    blockWall(c, doorU + bx);
    if (opts.sakura) cherryTree(c, 0.3, 0.28, 0.85);
    else {
      const g = r.next();
      if (g < 0.4) roundTree(c, 0.3, 0.3, 0.8);
      else if (g < 0.62) keiCar(c, 0.26, 0.28);
      else if (g < 0.7) cherryTree(c, 0.3, 0.3, 0.75);
    }
    if (r.next() < 0.35) for (let i = 0; i < 3; i++) s.box(-0.36 + i * 0.07, 0.02, 0.36, 0.05, 0.05, 0.05, pick(r, [0xb86a4a, 0x6a8a5a, 0xd8c8a8]));
  } else {
    bodyWindows(c, bx, bz, w, d, 0.02, floors, fh, [2, 1, 0, 0], lit, false);
    if (opts.sakura) cherryTree(c, 0.3, 0.28, 0.85);
  }
}

/** Small walk-up apartment block, two tiles wide (local x from -1 to 1), open corridors facing the road. */
export function apartment(c: Ctx, floorsWanted?: number, walls?: readonly number[]): void {
  const { s, f, r, detail } = c;
  const wall = pick(r, walls ?? [0xf4ecd8, 0xe8e4dc, 0xf6dcc0, 0xdde6ea, 0xe8d4c4]);
  flat(f, -0.99, -0.49, 0.99, 0.49, 0.02, COL.concrete);
  const floors = floorsWanted ?? (r.next() < 0.3 ? 2 : 3);
  const fh = 0.3;
  const h = floors * fh;
  const w = 1.6;
  const d = 0.6;
  const bz = -0.14;
  const front = bz + d / 2;
  s.box(-0.08, 0.02, bz, w, h, d, wall);
  s.box(-0.08, 0.02 + h, bz, w + 0.04, 0.05, d + 0.04, darker(wall, 0.8));
  const units = 4;
  for (let fl = 0; fl < floors; fl++) {
    const y = 0.02 + fl * fh;
    if (fl > 0) {
      s.box(-0.08, y, front + 0.07, w + 0.02, 0.025, 0.14, 0xe4e0d8);
      s.box(-0.08, y + 0.025, front + 0.135, w + 0.02, 0.08, 0.014, pick(r, [0xc8ccd0, 0xb87a5a, 0x8aa0b8]));
    }
    for (let u = 0; u < units; u++) {
      const cu = -0.08 + ((u + 0.5) / units - 0.5) * w;
      faceQuad(f, 0, -0.08, front, cu - 0.24 - 0.04, cu - 0.24 + 0.04, y + 0.01, y + 0.22, 0x8a7a6a);
      if (detail) windowAt(c, 0, cu - 0.08, front, 0, y + 0.17, 0.12, 0.08, 0.7);
    }
  }
  if (detail) {
    bodyWindows(c, -0.08, bz, w, d, 0.02, floors, fh, [0, 1, 4, 1], 0.7);
    for (let fl = 0; fl < floors; fl++) s.box(0.82, 0.02 + fl * fh, bz + 0.05, 0.16, fh, 0.28, 0xb8bcc0);
    s.cylinder(-0.5, 0.07 + h, bz - 0.05, 0.1, 0.1, 0.16, 8, 0xd8dcd8);
    blockDetail(c, -0.08, bz, w, d, floors, fh, wall, 0.07 + h);
    for (let i = 0; i < floors * 2; i++) s.box(-0.8 + i * 0.25, 0.04 + (i % floors) * fh, bz - d / 2 - 0.05, 0.1, 0.08, 0.06, 0xecece6);
    for (let i = 0; i < 4; i++) s.box(-0.7 + i * 0.07, 0.02, 0.38, 0.02, 0.07, 0.12, pick(r, [0x3a6ad0, 0xd84a3a, 0x2a2a2a, 0xe8e8e8]));
    if (r.next() < 0.5) roundTree(c, 0.6, 0.34, 0.8);
    else cherryTree(c, 0.6, 0.32, 0.8);
  } else {
    bodyWindows(c, -0.08, bz, w, d, 0.02, floors, fh, [0, 1, 0, 0], 0.55);
  }
}

export type ShopKind = "ramen" | "izakaya" | "yakitori" | "cafe" | "bakery" | "books" | "sushi" | "udon" | "pharmacy" | "flowers" | "clothes" | "karaoke" | "furniture" | "appliance";

interface ShopStyle {
  wall: number;
  sign: SignName;
  vsign?: SignName;
  awning: [number, number];
  interior: number;
  noren?: number;
  lanterns: number;
  floors: number;
}

const SHOPS: Record<ShopKind, ShopStyle> = {
  ramen: { wall: 0xffe2b0, sign: "ramen", vsign: "ramenV", awning: [0xd8322c, 0xf6efe0], interior: 0xffd890, noren: 0xc8241e, lanterns: 2, floors: 2 },
  izakaya: { wall: 0x8a5a3c, sign: "izakaya", vsign: "izakayaV", awning: [0x3a2a24, 0x5a4234], interior: 0xffc070, noren: 0x1e2a4a, lanterns: 3, floors: 2 },
  yakitori: { wall: 0x7a4a32, sign: "sake", vsign: "yakitori", awning: [0x2a1c18, 0x4a3428], interior: 0xffb860, noren: 0xf6efe0, lanterns: 4, floors: 2 },
  cafe: { wall: 0xffd8a8, sign: "cafe", vsign: "cafeV", awning: [0x3a7a4a, 0xf4ecd8], interior: 0xffe0a8, lanterns: 0, floors: 2 },
  bakery: { wall: 0xfff0b8, sign: "bakery", awning: [0xd84a3a, 0xfff6e8], interior: 0xffe6b0, lanterns: 0, floors: 2 },
  books: { wall: 0xbcd8f4, sign: "books", vsign: "booksV", awning: [0x2a4a7a, 0xe8ecf2], interior: 0xfff0d0, lanterns: 0, floors: 3 },
  sushi: { wall: 0xfff6e0, sign: "sushi", awning: [0x2a2a2a, 0x4a4a4a], interior: 0xffe8c0, noren: 0x1e2a4a, lanterns: 1, floors: 2 },
  udon: { wall: 0xeadcc0, sign: "udon", awning: [0x2a4a8a, 0xf6efe0], interior: 0xffe0a0, noren: 0x2a4a8a, lanterns: 1, floors: 2 },
  pharmacy: { wall: 0xd4ecff, sign: "pharmacy", vsign: "pharmacyV", awning: [0x2a7ad8, 0xffffff], interior: 0xf4fbff, lanterns: 0, floors: 3 },
  flowers: { wall: 0xd8f4c8, sign: "flowers", awning: [0x4aa86a, 0xf4f0e4], interior: 0xfff2d8, lanterns: 0, floors: 2 },
  clothes: { wall: 0xffd0e0, sign: "clothes", awning: [0xe86a9a, 0xffffff], interior: 0xfff0f4, lanterns: 0, floors: 3 },
  karaoke: { wall: 0x4a3a6a, sign: "izakaya", vsign: "karaoke", awning: [0x5a2a9a, 0x7a4aba], interior: 0xffd0ff, lanterns: 0, floors: 3 },
  // Full city only (2 x 1 lots, squeezed from this 1 x 1 design).
  furniture: { wall: 0xf0dcc0, sign: "furniture", awning: [0x8a5a34, 0xf4e8d4], interior: 0xffe8c8, lanterns: 0, floors: 2 },
  appliance: { wall: 0xf4f4f0, sign: "appliance", awning: [0xe8402c, 0xffffff], interior: 0xf4fbff, lanterns: 0, floors: 3 },
};

/** Board colour behind the shop sign, matching the sign background. */
const SIGN_BOARD: Partial<Record<ShopKind, number>> = {
  ramen: 0xd8322c, izakaya: 0x2a1c18, yakitori: 0x1e2a4a, cafe: 0x6a4028, bakery: 0xfff0c8, books: 0x1e3a6a, sushi: 0xf8f4ea,
  udon: 0xf8f4ea, pharmacy: 0x2a7ad8, flowers: 0x4aa86a, clothes: 0xe86a9a, karaoke: 0x2a1c18, furniture: 0x8a5a34, appliance: 0xe8402c,
};

export const MAIN_STREET_SHOPS: ShopKind[] = ["ramen", "cafe", "bakery", "books", "sushi", "udon", "pharmacy", "flowers", "clothes", "karaoke", "izakaya", "ramen", "yakitori"];
export const LANE_SHOPS: ShopKind[] = ["izakaya", "yakitori", "izakaya", "ramen", "yakitori", "sushi", "izakaya"];

/** Narrow two- or three-storey shop with flat at the top, sign board, awning, noren and lanterns. */
export function shop(c: Ctx, kind: ShopKind, floorsWanted?: number): void {
  const { s, f, r, detail, signs } = c;
  const st = SHOPS[kind];
  flat(f, -0.5, -0.5, 0.5, 0.5, 0.02, 0xd8d0c0);
  const floors = floorsWanted ?? st.floors + (r.next() < 0.25 ? 1 : 0);
  const fh = 0.3;
  const h = floors * fh;
  const w = 0.96;
  const d = 0.82;
  const bz = -0.08;
  const front = bz + d / 2;
  s.box(0, 0.02, bz, w, h, d, st.wall);
  // Roof: flat with a parapet, or a small tiled front gable.
  if (r.next() < 0.6) s.box(0, 0.02 + h, bz, w + 0.02, 0.05, d + 0.02, darker(st.wall, 0.72));
  else {
    s.gable(0, 0.02 + h, bz, w + 0.06, d + 0.08, 0.16, pick(r, COL.roofs), false, st.wall);
  }
  // Shop front.
  faceQuad(f, 0, 0, front, -0.42, 0.16, 0.03, 0.2, st.interior, A_GLOW_LIGHT);
  if (detail) glow(c, -0.13, 0.14, front + 0.08, 0.7, st.interior);
  faceQuad(f, 0, 0, front, 0.2, 0.4, 0.02, 0.21, st.noren ? 0x5a3a28 : st.interior, st.noren ? 0 : A_GLOW_LIGHT);
  s.box(0, 0.232, front + 0.025, w - 0.04, 0.11, 0.05, SIGN_BOARD[kind] ?? 0x2a2a2a);
  signs.wall(st.sign, 0, 0.287, front + 0.051, w - 0.1, 0.095, 0);
  // Awning in two-colour stripes.
  const aw = 6;
  for (let i = 0; i < aw; i++) {
    const x0 = -0.46 + (0.92 * i) / aw;
    const x1 = x0 + 0.92 / aw;
    const col = st.awning[i % 2];
    f.quad([x0, 0.17, front + 0.15], [x1, 0.17, front + 0.15], [x1, 0.225, front + 0.002], [x0, 0.225, front + 0.002], col);
    if (detail) f.quad([x0, 0.15, front + 0.152], [x1, 0.15, front + 0.152], [x1, 0.17, front + 0.152], [x0, 0.17, front + 0.152], col);
  }
  if (st.noren && detail) {
    for (let i = 0; i < 3; i++) faceQuad(f, 0, 0, front + 0.012, 0.21 + i * 0.065, 0.265 + i * 0.065, 0.11, 0.205, st.noren, 0, 0);
  }
  for (let i = 0; i < st.lanterns; i++) {
    const x = st.lanterns === 1 ? -0.44 : -0.44 + (0.88 * i) / Math.max(1, st.lanterns - 1);
    lantern(c, x, 0.12, front + 0.14, detail ? 0.04 : 0.05, i === 0 && kind === "izakaya" ? COL.lanternWhite : COL.lantern);
  }
  if (st.vsign && floors >= 2) {
    s.box(0.4, 0.33, front + 0.07, 0.03, 0.44, 0.13, 0xf6f4ee);
    signs.wall(st.vsign, 0.4 + 0.016, 0.55, front + 0.07, 0.11, 0.4, 1);
    signs.wall(st.vsign, 0.4 - 0.016, 0.55, front + 0.07, 0.11, 0.4, 3);
  }
  bodyWindows(c, 0, bz, w, d, 0.02 + fh, floors - 1, fh, [2, 1, detail ? 1 : 0, 1], 0.75);
  if (detail) {
    if (r.next() < 0.5) nobori(c, -0.4, front + 0.3, pick(r, [0xd8322c, 0x2a6ad0, 0xf0c030, 0x3aa860]));
    if (kind === "flowers") for (let i = 0; i < 5; i++) s.box(-0.36 + i * 0.12, 0.02, front + 0.08, 0.08, 0.07, 0.08, pick(r, [0xf06a8a, 0xffd04a, 0xf4f0ff, 0xb070e0, 0x6ac06a]));
    if (kind === "izakaya" || kind === "yakitori") for (let i = 0; i < 2; i++) s.box(-0.3 + i * 0.1, 0.02 + i * 0, front + 0.06, 0.08, 0.06 + i * 0.03, 0.06, i ? 0xf0c030 : 0xd8342c);
    if (kind === "cafe") s.box(-0.3, 0.02, front + 0.08, 0.06, 0.12, 0.03, 0x3a2a24);
    if (r.next() < 0.4) s.box(w / 2 - 0.06, 0.04 + h - fh * 0.6, bz - 0.2, 0.06, 0.06, 0.1, 0xecece6);
    shopDetail(c, kind, w, d, bz, floors, fh, st, !!st.vsign);
  }
}

const TENANTS: SignName[] = ["dentist", "eikaiwa", "salon", "juku", "fudosan", "clinic"];

/** Upper floors of a shop: floor bands, AC units on the side, roof clutter, a tenant sign, a side sign, an A-board. */
function shopDetail(c: Ctx, kind: ShopKind, w: number, d: number, bz: number, floors: number, fh: number, st: ShopStyle, hasVSign: boolean): void {
  const { f, dr, signs } = c;
  const front = bz + d / 2;
  const h = floors * fh;
  wallBands(c, 0, bz, w, d, 0.02 + fh, floors - 1, fh, st.wall);
  // Awning end flaps and a scalloped valance edge.
  for (const x of [-0.46, 0.46]) f.quad([x, 0.15, front + 0.152], [x, 0.15, front + 0.002], [x, 0.225, front + 0.002], [x, 0.17, front + 0.152], st.awning[0]);
  for (let i = 0; i < 6; i++) {
    const x0 = -0.46 + (0.92 * i) / 6;
    f.tri([x0, 0.15, front + 0.153], [x0 + 0.153, 0.15, front + 0.153], [x0 + 0.077, 0.128, front + 0.153], st.awning[i % 2]);
  }
  for (let fl = 1; fl < floors; fl++) if (dr.next() < 0.6) acUnit(c, dr.next() < 0.5 ? 1 : 3, dr.next() < 0.5 ? w / 2 : -w / 2, bz, (dr.next() - 0.5) * d * 0.6, 0.03 + fl * fh);
  if (dr.next() < 0.5) waterTank(c, -0.2 + dr.next() * 0.3, 0.07 + h, bz - 0.15, 0.08);
  else antenna(c, 0.25, 0.07 + h, bz - 0.1, 0.24, dr.next() * 3);
  if (floors >= 3 && kind !== "karaoke" && dr.next() < 0.7) signs.wall(pick(dr, TENANTS), -0.18, 0.02 + fh * 1.55, front + 0.011, 0.3, 0.08, 0);
  if (!hasVSign && floors >= 2) {
    // Projecting sign board at first-floor height, seen side-on from the street.
    c.s.box(0.44, 0.36, front + 0.1, 0.025, 0.2, 0.14, SIGN_BOARD[kind] ?? 0xf6f4ee);
  }
  if (dr.next() < 0.6) {
    f.quad([0.06, 0.02, front + 0.32], [0.16, 0.02, front + 0.32], [0.14, 0.13, front + 0.29], [0.08, 0.13, front + 0.29], 0x3a3230);
    f.quad([0.085, 0.06, front + 0.312], [0.135, 0.06, front + 0.312], [0.13, 0.115, front + 0.297], [0.09, 0.115, front + 0.297], 0xf6f2e4);
  }
  for (const x of [-0.46, -0.4]) if (dr.next() < 0.5) {
    c.f.cylinder(x, 0.02, front + 0.24, 0.022, 0.018, 0.04, 6, 0xb86a4a);
    c.f.ball(x, 0.08, front + 0.24, 0.035, pick(dr, COL.leaf), { rings: 2, segments: 5 });
  }
}

/** Walk-up and mansion blocks: floor bands, AC units on the side and back, roof antenna and railing. */
export function blockDetail(c: Ctx, cx: number, bz: number, w: number, d: number, floors: number, fh: number, wall: number, roofY: number): void {
  const { dr } = c;
  wallBands(c, cx, bz, w, d, 0.02, floors, fh, wall);
  for (let fl = 0; fl < floors; fl++) {
    for (const face of [1, 3]) if (dr.next() < 0.55) acUnit(c, face, face === 1 ? cx + w / 2 : cx - w / 2, bz, (dr.next() - 0.5) * d * 0.5, 0.03 + fl * fh);
    for (let k = 0; k < 2; k++) if (dr.next() < 0.5) acUnit(c, 2, cx, bz - d / 2, (dr.next() - 0.5) * w * 0.8, 0.03 + fl * fh + 0.12);
  }
  antenna(c, cx + w * 0.3, roofY, bz, 0.3, dr.next() * 3);
  if (dr.next() < 0.5) antenna(c, cx - w * 0.1, roofY, bz - d * 0.2, 0.22, dr.next() * 3);
  // Roof railing: a top rail on posts.
  const x0 = cx - w / 2 + 0.03, x1 = cx + w / 2 - 0.03, z0 = bz - d / 2 + 0.03, z1 = bz + d / 2 - 0.03, y = roofY + 0.06;
  line(c, x0, y, z0, x1, y, z0); line(c, x1, y, z0, x1, y, z1); line(c, x1, y, z1, x0, y, z1); line(c, x0, y, z1, x0, y, z0);
  for (let i = 0; i <= 6; i++) { const x = x0 + ((x1 - x0) * i) / 6; line(c, x, roofY - 0.01, z1, x, y, z1); }
}

/** House extras: floor band and plinth, framed front door with a lamp, back AC unit, TV antenna, gutter. */
function houseDetail(c: Ctx, bx: number, bz: number, w: number, d: number, floors: number, fh: number, wall: number, doorU: number, ridgeY: number): void {
  const { dr } = c;
  wallBands(c, bx, bz, w, d, 0.02, floors, fh, wall);
  entrance(c, 0, bx, bz + d / 2, doorU, 0.11, 0.2, null);
  if (dr.next() < 0.7) acUnit(c, 2, bx, bz - d / 2, (dr.next() - 0.5) * w * 0.5, 0.03);
  if (floors >= 2 && dr.next() < 0.5) acUnit(c, dr.next() < 0.5 ? 1 : 3, dr.next() < 0.5 ? bx + w / 2 : bx - w / 2, bz, 0.1, 0.03 + fh);
  if (dr.next() < 0.65) antenna(c, bx + (dr.next() - 0.5) * w * 0.5, ridgeY - 0.01, bz, 0.26, dr.next() * 3);
  // Down pipe at the front corner.
  line(c, bx + w / 2 - 0.02, 0.02, bz + d / 2 + 0.02, bx + w / 2 - 0.02, 0.02 + floors * fh, bz + d / 2 + 0.02);
}

/** Convenience store on a 3 x 2 lot: building at the back, car park in front, pole sign. */
export function konbini(c: Ctx): void {
  const { s, f, r, signs, detail } = c;
  flat(f, -1.49, -0.99, 1.49, 0.99, 0.02, COL.asphalt);
  for (let i = 0; i < 5; i++) flat(f, -1.2 + i * 0.5, 0.25, -1.17 + i * 0.5, 0.85, 0.024, 0xffffff);
  const bz = -0.45;
  const d = 1.0;
  const front = bz + d / 2;
  s.box(0, 0.02, bz, 2.7, 0.44, d, 0xfafaf6);
  s.box(0, 0.46, bz, 2.74, 0.03, d + 0.04, 0xd8d8d4);
  faceQuad(f, 0, 0, front, -1.25, 0.95, 0.04, 0.3, 0xeef8ff, A_GLOW_LIGHT);
  for (const x of [-0.9, -0.2, 0.5]) glow(c, x, 0.2, front + 0.1, 0.9, 0xe8f6ff);
  glow(c, 1.3, 1.1, 0.8, 0.8, 0xffffff);
  faceQuad(f, 0, 0, front, 1.0, 1.25, 0.03, 0.3, 0xdff2ff, A_GLOW_LIGHT);
  for (const face of [0, 1, 3]) {
    const px = face === 1 ? 1.35 : face === 3 ? -1.35 : 0;
    const pz = face === 0 ? front : bz;
    const half = face === 0 ? 1.35 : 0.5;
    faceQuad(f, face, px, pz, -half, half, 0.32, 0.355, 0x2f9a56, 0, 0.005);
    faceQuad(f, face, px, pz, -half, half, 0.355, 0.37, 0xffffff, 0, 0.005);
    faceQuad(f, face, px, pz, -half, half, 0.37, 0.405, 0x2f6ad0, 0, 0.005);
  }
  s.box(-0.3, 0.49, front - 0.04, 1.3, 0.16, 0.05, 0xffffff, { glow: A_GLOW_LIGHT });
  signs.wall("konbini", -0.3, 0.57, front - 0.014, 1.2, 0.13, 0);
  signs.wall("open24", 0.75, 0.57, front - 0.014, 0.34, 0.12, 0);
  s.box(0.75, 0.49, front - 0.04, 0.38, 0.16, 0.05, 0xffffff, { glow: A_GLOW_LIGHT });
  // Pole sign at the corner of the car park.
  s.cylinder(1.3, 0.02, 0.8, 0.025, 0.025, 1.05, 6, 0xb8b8b4);
  s.box(1.3, 1.02, 0.8, 0.36, 0.34, 0.06, 0xffffff, { glow: A_GLOW_LIGHT });
  signs.wall("konbini", 1.3, 1.25, 0.8 + 0.031, 0.33, 0.08, 0);
  signs.wall("open24", 1.3, 1.1, 0.8 + 0.031, 0.18, 0.08, 0);
  signs.wall("konbini", 1.3, 1.25, 0.8 - 0.031, 0.33, 0.08, 2);
  signs.wall("open24", 1.3, 1.1, 0.8 - 0.031, 0.18, 0.08, 2);
  if (detail) {
    keiCar(c, -0.95, 0.5);
    if (r.next() < 0.7) keiCar(c, 0.05, 0.5);
    vending(c, 1.25, front + 0.08, 0);
    vending(c, 1.1, front + 0.08, 0);
    for (let i = 0; i < 3; i++) s.box(-1.25 + i * 0.1, 0.02, front + 0.07, 0.08, 0.12, 0.08, [0x3a8a5a, 0x3a6ad0, 0xd8a030][i]);
    for (let i = 0; i < 3; i++) s.box(-1.3 + i * 0.3, 0.48, bz - 0.2, 0.18, 0.1, 0.18, 0xd8dcdc);
    for (let i = 0; i < 5; i++) s.box(-1.42, 0.02, -0.1 + i * 0.09, 0.12, 0.07, 0.02, pick(r, [0x3a6ad0, 0xd84a3a, 0x2a2a2a, 0xe8e8e8]));
  }
}

/** Neighbourhood park with a small shrine, torii gate, pond and cherry trees. Lot is 7 x 6, centred. */
export function park(c: Ctx): void {
  const { s, f, r } = c;
  flat(f, -3.49, -2.99, 3.49, 2.99, 0.02, 0xa6d27a);
  flat(f, -0.2, -2.99, 0.2, 2.99, 0.024, COL.gravel);
  flat(f, -3.49, 0.8, 3.49, 1.1, 0.024, COL.gravel);
  // Shrine at the back.
  s.box(0, 0.02, -2.2, 1.3, 0.06, 0.9, 0xc8c0b0);
  s.box(0, 0.08, -2.25, 0.9, 0.34, 0.6, 0x9a5a34);
  s.gable(0, 0.42, -2.25, 1.15, 0.9, 0.32, 0x3c3c48, false, 0x9a5a34);
  s.box(0, 0.72, -2.25, 1.2, 0.04, 0.05, 0x2a2a34);
  faceQuad(f, 0, 0, -1.95, -0.3, 0.3, 0.1, 0.36, 0xffd890, A_GLOW_LIGHT);
  s.box(0, 0.34, -1.93, 0.5, 0.025, 0.02, 0xf4f0e0);
  for (const x of [-0.5, 0.5]) {
    s.box(x, 0.02, -1.4, 0.1, 0.06, 0.1, 0xb0aca4);
    s.box(x, 0.08, -1.4, 0.05, 0.14, 0.05, 0xb0aca4);
    s.box(x, 0.22, -1.4, 0.1, 0.06, 0.1, 0xfff0c8, { glow: A_GLOW_LIGHT });
    s.pyramid(x, 0.28, -1.4, 0.14, 0.14, 0.06, 0xa8a49c);
  }
  // Torii gate on the path.
  const tz = 0.3;
  for (const x of [-0.34, 0.34]) s.cylinder(x, 0.02, tz, 0.035, 0.035, 0.78, 8, 0xe0442c, { cap: false });
  s.box(0, 0.78, tz, 1.0, 0.05, 0.08, 0x2a2228);
  s.box(0, 0.73, tz, 0.9, 0.05, 0.07, 0xe0442c);
  s.box(0, 0.6, tz, 0.8, 0.035, 0.05, 0xe0442c);
  // Pond.
  f.cylinder(-2.2, 0.021, 1.9, 0.75, 0.75, 0.01, 14, 0xb8b0a0);
  f.cylinder(-2.2, 0.025, 1.9, 0.66, 0.66, 0.012, 14, 0x5ab4dc, { glow: A_GLOW_WINDOW });
  // Benches and lamps.
  for (const [x, z] of [[1.2, 1.4], [2.4, 1.4], [-1.2, -0.4]]) {
    s.box(x, 0.06, z, 0.36, 0.025, 0.1, 0x9a6a44);
    s.box(x, 0.02, z, 0.32, 0.04, 0.04, 0x4a4a4a);
  }
  for (const [x, z] of [[0.35, 2.4], [-0.35, -0.6], [2.8, 0.6], [-2.8, 0.6]]) {
    s.cylinder(x, 0.02, z, 0.014, 0.014, 0.5, 5, 0x3a4a3a, { cap: false });
    s.ball(x, 0.53, z, 0.045, 0xfff0d0, { rings: 3, segments: 6, glow: A_GLOW_LIGHT });
    glow(c, x, 0.53, z, 0.6, 0xffe0b0);
  }
  // Cherry trees around the edge and along the path.
  const spots: [number, number][] = [
    [-3.0, -2.5], [-2.0, -2.6], [2.0, -2.6], [3.0, -2.5], [-3.0, -1.2], [3.0, -1.2], [-1.4, -1.0], [1.4, -1.0],
    [-0.75, 0.2], [0.75, 0.2], [-0.75, 1.8], [0.75, 1.8], [1.8, 2.5], [3.0, 2.4], [3.0, -0.1], [-3.0, 0.0], [-1.0, 2.6], [2.2, 0.0],
  ];
  for (const [x, z] of spots) cherryTree(c, x + (r.next() - 0.5) * 0.2, z + (r.next() - 0.5) * 0.2, 1.25);
}

/** A tile with no road access: garden, car park, or a back house facing the nearest road. */
export function garden(c: Ctx): void {
  const { f, r } = c;
  flat(f, -0.49, -0.49, 0.49, 0.49, 0.02, COL.garden);
  if (c.detail) for (let i = 0; i < 3; i++) flat(f, -0.35, -0.3 + i * 0.22, 0.1, -0.24 + i * 0.22, 0.026, 0x6a4a34);
  if (r.next() < 0.35) cherryTree(c, 0.2, 0.1, 1.0);
  else roundTree(c, 0.25, 0.2, 1.0);
  if (c.detail && r.next() < 0.5) c.s.box(-0.25, 0.02, 0.3, 0.2, 0.14, 0.16, pick(r, [0xb8b0a0, 0x8a9aa8, 0xa86a4a]));
}

export function carPark(c: Ctx): void {
  flat(c.f, -0.49, -0.49, 0.49, 0.49, 0.02, COL.asphalt);
  flat(c.f, -0.02, -0.4, 0.02, 0.4, 0.024, 0xffffff);
  keiCar(c, -0.22, 0);
  if (c.r.next() < 0.6) keiCar(c, 0.22, 0);
}
