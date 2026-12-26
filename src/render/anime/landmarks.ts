// Taller landmark buildings and the station area for the prototype district: they give the skyline its rhythm.
// Same conventions as props.ts: built around the lot centre, front facing +z, `s` solid, `f` flat.
import { Shape } from "../shape";
import { COL, type Ctx, acUnit, antenna, blockDetail, cherryTree, darker, entrance, faceQuad, flat, glow, keiCar, line, pick, roundTree, bodyWindows, waterTank } from "./props";
import { A_GLOW_LIGHT, A_GLOW_WINDOW, A_GLOW_WINDOW_LIT } from "./toon";

/** Railway station on a 13 x 3 lot. The platform and canopy stick out behind it over the track. */
export function station(c: Ctx): void {
  const { s, f, signs } = c;
  flat(f, -6.5, -1.5, 6.5, 1.5, 0.02, 0xe4ddd0);
  // Platform behind the building, along the second track.
  s.box(0, 0, -1.9, 12.6, 0.12, 0.7, 0xc8c2b6, { top: 0xd8d2c6 });
  flat(f, -6.3, -1.62, 6.3, -1.58, 0.122, 0xf2d24a);
  for (let i = 0; i < 7; i++) s.box(-5.4 + i * 1.8, 0.12, -2.05, 0.05, 0.42, 0.05, 0x8a9098);
  s.box(0, 0.54, -1.95, 12.4, 0.04, 0.82, 0x6a7e98);
  for (let i = 0; i < 4; i++) glow(c, -4.5 + i * 3, 0.5, -1.9, 0.9, 0xfff0d0);
  // Main hall.
  s.box(0, 0.02, -0.25, 8, 1.05, 2.3, 0xf6f1e8);
  faceQuad(f, 0, 0, 0.9, -3.6, 3.6, 0.06, 0.62, 0xbfe6ff, A_GLOW_LIGHT);
  for (let i = 0; i <= 8; i++) faceQuad(f, 0, 0, 0.9, -3.6 + i * 0.9 - 0.02, -3.6 + i * 0.9 + 0.02, 0.06, 0.62, 0xf6f4ee, 0, 0.009);
  bodyWindows(c, 0, -0.25, 8, 2.3, 0.66, 1, 0.38, [8, 2, 0, 2], 0.8);
  s.box(0, 1.07, -0.25, 8.3, 0.08, 2.6, 0x5c6c88);
  s.box(0, 0.64, 1.15, 7.6, 0.05, 0.5, 0x5c6c88);
  for (const x of [-3.6, -1.2, 1.2, 3.6]) s.box(x, 0.02, 1.35, 0.06, 0.62, 0.06, 0xe8e6e0);
  for (const x of [-2, 0, 2]) glow(c, x, 0.4, 1.1, 1.4, 0xe8f4ff);
  // Clock tower.
  s.box(0, 1.15, 0.3, 1.2, 1.3, 1.0, 0xf6f1e8);
  s.pyramid(0, 2.45, 0.3, 1.36, 1.16, 0.45, 0x5c6c88);
  f.cylinder(0, 1.9, 0.81, 0.3, 0.3, 0.01, 12, 0xffffff, { glow: A_GLOW_LIGHT });
  f.box(0, 1.9, 0.82, 0.02, 0.22, 0.01, 0x1a1a2a);
  f.box(0.07, 1.9, 0.82, 0.14, 0.02, 0.01, 0x1a1a2a);
  glow(c, 0, 1.9, 0.85, 1.2, 0xfff6e0);
  s.box(0, 0.7, 1.42, 4.2, 0.36, 0.06, 0xffffff, { glow: A_GLOW_LIGHT });
  signs.wall("station", 0, 0.8, 1.452, 4, 0.22, 0);
  signs.wall("stationEn", 0, 0.62, 1.452, 1.4, 0.1, 0);
  // Lower wings with a bicycle park.
  for (const sx of [-1, 1]) {
    s.box(sx * 5.25, 0.02, -0.45, 2.5, 0.62, 1.9, 0xe6e2da);
    s.box(sx * 5.25, 0.64, -0.45, 2.6, 0.05, 2.0, 0x5c6c88);
    bodyWindows(c, sx * 5.25, -0.45, 2.5, 1.9, 0.02, 2, 0.3, [3, 1, 0, 1], 0.7);
  }
  if (c.detail) for (let i = 0; i < 14; i++) s.box(-6.2 + i * 0.12, 0.02, 1.25, 0.02, 0.08, 0.16, pick(c.r, [0x3a6ad0, 0xd84a3a, 0x2a2a2a, 0xe8e8e8, 0xf0c030]));
}

/** Station plaza on a 13 x 3 lot: bus stop, taxis, a clock, planters. */
export function plaza(c: Ctx): void {
  const { s, f, signs, r } = c;
  flat(f, -6.5, -1.5, 6.5, 1.5, 0.02, 0xe8dccb);
  for (let i = -6; i <= 6; i += 2) flat(f, i - 0.4, -1.2, i + 0.4, 1.2, 0.022, 0xd8c8b4);
  f.cylinder(0, 0.022, 0, 0.9, 0.9, 0.004, 16, 0xc8a890);
  f.cylinder(0, 0.025, 0, 0.6, 0.6, 0.02, 16, 0x5ab4e8, { glow: A_GLOW_WINDOW });
  s.cylinder(0, 0.02, 0, 0.66, 0.66, 0.06, 16, 0xd8d2c6, { cap: false });
  // Clock pole.
  s.cylinder(1.6, 0.02, -0.6, 0.03, 0.03, 0.9, 6, 0x4a5a6a);
  s.cylinder(1.6, 0.92, -0.6, 0.12, 0.12, 0.05, 10, 0xffffff, { glow: A_GLOW_LIGHT });
  // Bus stop with a waiting bus, and a taxi rank.
  s.box(-4.2, 0.02, 0.9, 1.4, 0.03, 0.34, 0xcfd4d8);
  s.box(-4.2, 0.4, 0.9, 1.5, 0.03, 0.4, 0x2a8a4a);
  for (const x of [-4.85, -3.55]) s.box(x, 0.02, 0.75, 0.04, 0.38, 0.04, 0x8a9098);
  signs.wall("bus", -3.3, 0.5, 0.71, 0.24, 0.1, 0);
  s.box(-4.0, 0.03, 0.15, 1.5, 0.34, 0.38, 0x46a85a);
  s.box(-4.0, 0.37, 0.15, 1.5, 0.04, 0.38, 0xf4f4f0);
  faceQuad(f, 0, -4.0, 0.34, -0.7, 0.55, 0.15, 0.3, COL.glass, A_GLOW_WINDOW_LIT);
  faceQuad(f, 2, -4.0, -0.04, -0.7, 0.7, 0.15, 0.3, COL.glass, A_GLOW_WINDOW_LIT);
  for (let i = 0; i < 3; i++) {
    keiCar(c, 3.4 + i * 0.55, 0.5);
    s.box(3.4 + i * 0.55, 0.24, 0.48, 0.08, 0.03, 0.04, 0xffe04a, { glow: A_GLOW_LIGHT });
  }
  for (const [x, z] of [[-6, -1], [-2.2, -1.1], [2.6, -1.1], [6, -1], [-6, 1.1], [6, 1.1]]) {
    s.box(x, 0.02, z, 0.5, 0.12, 0.34, 0xc8bca8);
    if (r.next() < 0.5) cherryTree(c, x, z, 1.1);
    else roundTree(c, x, z, 1.2);
  }
  for (const x of [-1.6, 4.8]) {
    s.cylinder(x, 0.02, 1.2, 0.016, 0.016, 0.62, 5, 0x4a5a6a, { cap: false });
    s.ball(x, 0.65, 1.2, 0.05, 0xfff0d0, { rings: 3, segments: 6, glow: A_GLOW_LIGHT });
    glow(c, x, 0.65, 1.2, 0.7, 0xffe0b0);
  }
}

/** Department store on a 5 x 5 lot: seven storeys, display windows, rooftop garden, big signs. */
export function deptStore(c: Ctx): void {
  const { s, f, signs } = c;
  flat(f, -2.5, -2.5, 2.5, 2.5, 0.02, 0xe0d6c6);
  const fh = 0.36;
  const floors = 7;
  const h = floors * fh;
  s.box(0, 0.02, -0.15, 4.6, h, 4.1, 0xf4e6cc);
  // Vertical bands of glass and a gold cornice.
  for (const u of [-1.6, -0.55, 0.55, 1.6]) faceQuad(f, 0, 0, 1.9, u - 0.3, u + 0.3, fh, h - 0.05, 0x9ccbe8, A_GLOW_WINDOW_LIT);
  for (const u of [-1.4, 0, 1.4]) faceQuad(f, 1, 2.3, -0.15, u - 0.35, u + 0.35, fh, h - 0.05, 0x9ccbe8, A_GLOW_WINDOW_LIT);
  for (const u of [-1.4, 0, 1.4]) faceQuad(f, 3, -2.3, -0.15, u - 0.35, u + 0.35, fh, h - 0.05, 0x9ccbe8, A_GLOW_WINDOW_LIT);
  for (let fl = 1; fl < floors; fl++) for (const face of [0, 1, 3]) {
    const px = face === 1 ? 2.3 : face === 3 ? -2.3 : 0;
    const pz = face === 0 ? 1.9 : -0.15;
    faceQuad(f, face, px, pz, -2.3, 2.3, fl * fh, fl * fh + 0.03, 0xe6d2ae, 0, 0.01);
  }
  s.box(0, 0.02 + h, -0.15, 4.72, 0.1, 4.22, 0xd8a848);
  // Display windows and entrance canopy.
  faceQuad(f, 0, 0, 1.9, -2.2, 2.2, 0.05, 0.3, 0xfff0c8, A_GLOW_LIGHT);
  for (const x of [-1.6, -0.5, 0.6, 1.7]) glow(c, x, 0.2, 2.0, 1.0, 0xffe8b0);
  s.box(0, 0.32, 2.05, 2.2, 0.04, 0.3, 0xb8203a);
  // Signs: on the top front, and a vertical one on the corner.
  s.box(0, 0.12 + h, 1.6, 3.2, 0.5, 0.08, 0xfff8ec, { glow: A_GLOW_LIGHT });
  signs.wall("dept", 0, 0.37 + h, 1.645, 3.0, 0.4, 0);
  glow(c, 0, 0.37 + h, 1.7, 3.2, 0xffe0c0);
  s.box(2.26, 0.12 + h, -0.15, 0.08, 0.5, 3.2, 0xfff8ec, { glow: A_GLOW_LIGHT });
  signs.wall("dept", 2.305, 0.37 + h, -0.15, 3.0, 0.4, 1);
  glow(c, 2.35, 0.37 + h, -0.15, 3.2, 0xffe0c0);
  s.box(2.22, 0.9, 2.0, 0.08, 1.4, 0.3, 0xb8203a, { glow: A_GLOW_LIGHT });
  signs.wall("deptV", 2.265, 1.6, 2.0, 0.26, 1.3, 1);
  // Back wall AC units and roof plant.
  if (c.detail) {
    for (let fl = 1; fl < floors; fl++) for (const u of [-1.9, 1.9]) if (c.dr.next() < 0.5) acUnit(c, 2, 0, -2.2, u, 0.03 + fl * fh);
    for (const x of [-0.4, 0.1]) c.f.box(x, 0.12 + h, -1.6, 0.32, 0.14, 0.28, 0xdadcdc, { top: 0x9aa0a6 });
    antenna(c, 1.6, 0.48 + h, -1.6, 0.5, 0.4);
  }
  // Rooftop: garden, a small penthouse and a water tank.
  flat(f, -2.1, -1.9, 0.4, 0.4, 0.13 + h, 0x8cc46a);
  s.box(1.3, 0.12 + h, -1.2, 1.2, 0.36, 1.2, 0xe8dcc4);
  s.cylinder(1.3, 0.48 + h, -1.2, 0.3, 0.3, 0.25, 8, 0xc8ccd0);
  if (c.detail) for (const [x, z] of [[-1.5, -1.4], [-0.6, -0.8], [-1.2, 0]]) {
    s.cylinder(x, 0.12 + h, z, 0.012, 0.012, 0.2, 4, 0xe8e8e8, { cap: false });
    s.cone(x, 0.3 + h, z, 0.2, 0.08, 6, pick(c.r, [0xf06a4a, 0x4aa8e8, 0xf0c040]));
  }
}

/** Office tower (a bank head office) on a 4 x 4 lot: stone podium and a glass shaft of 14 floors. */
export function officeTower(c: Ctx): void {
  const { s, f, signs } = c;
  flat(f, -2, -2, 2, 2, 0.02, 0xd8d4cc);
  s.box(0, 0.02, -0.1, 3.6, 0.7, 3.4, 0xd8d0c2);
  faceQuad(f, 0, 0, 1.6, -1.6, 1.6, 0.06, 0.5, 0xd4ecff, A_GLOW_LIGHT);
  glow(c, 0, 0.3, 1.7, 1.6, 0xe8f4ff);
  const fh = 0.32;
  const floors = 14;
  const h = floors * fh;
  s.box(0, 0.72, -0.3, 2.6, h, 2.6, 0x6aa0d0);
  for (let fl = 0; fl <= floors; fl++) for (const face of [0, 1, 2, 3]) {
    const px = face === 1 ? 1.3 : face === 3 ? -1.3 : 0;
    const pz = face === 0 ? 1.0 : face === 2 ? -1.6 : -0.3;
    faceQuad(f, face, px, pz, -1.3, 1.3, 0.72 + fl * fh - 0.025, 0.72 + fl * fh + 0.02, 0xe8eef4, 0, 0.006);
  }
  bodyWindows(c, 0, -0.3, 2.6, 2.6, 0.72, floors, fh, [6, 6, 4, 6], 0.75);
  s.box(0, 0.72 + h, -0.3, 2.3, 0.4, 2.3, 0xc8d0d8);
  s.box(0, 1.12 + h, -0.3, 1.2, 0.3, 1.2, 0x8a96a4);
  s.box(0, 0.94 + h, 1.02, 1.8, 0.24, 0.04, 0xffffff, { glow: A_GLOW_LIGHT });
  signs.wall("bank", 0, 1.06 + h, 1.045, 1.7, 0.2, 0);
  for (const [x, z] of [[-1.1, -1.4], [1.1, -1.4], [-1.1, 0.8], [1.1, 0.8]]) {
    s.box(x, 1.12 + h, z, 0.06, 0.06, 0.06, 0xff3030, { glow: A_GLOW_LIGHT });
    glow(c, x, 1.15 + h, z, 0.6, 0xff4040);
  }
  if (c.detail) {
    for (const x of [-1.5, 1.5]) roundTree(c, x, 1.75, 1.3);
    // Roof plant: cooling units, a maintenance rail and two antennas.
    const ry = 1.12 + h;
    for (const [x, z] of [[-0.8, -1.2], [-0.8, -0.7], [0.8, -1.2]]) c.f.box(x, ry, z, 0.36, 0.14, 0.3, 0xdadcdc, { top: 0x9aa0a6 });
    line(c, -1.12, ry + 0.02, 0.8, 1.12, ry + 0.02, 0.8);
    line(c, -1.12, ry + 0.02, -1.4, 1.12, ry + 0.02, -1.4);
    for (const x of [-0.25, 0.3]) { line(c, x, ry + 0.3, -0.3, x, ry + 0.9, -0.3); line(c, x - 0.08, ry + 0.7, -0.3, x + 0.08, ry + 0.7, -0.3); }
  }
}

/** Red and white broadcast tower on a 3 x 3 lot, visible from all over town. */
export function tvTower(c: Ctx): void {
  const { s, f } = c;
  flat(f, -1.5, -1.5, 1.5, 1.5, 0.02, 0xc8c4bc);
  const bands = 10;
  const top = 8;
  const radius = (y: number) => 1.15 * Math.pow(1 - y / (top + 0.6), 1.6) + 0.06;
  for (let i = 0; i < bands; i++) {
    const y0 = (i / bands) * top;
    const y1 = ((i + 1) / bands) * top;
    s.cylinder(0, y0, 0, radius(y0), radius(y1), y1 - y0, 4, i % 2 ? 0xf6f2ec : 0xe8432c, { cap: false });
  }
  for (const [y, w] of [[3.6, 1.1], [6.0, 0.55]] as const) {
    s.box(0, y, 0, w, 0.32, w, 0xf6f2ec);
    for (const face of [0, 1, 2, 3]) {
      const px = face === 1 ? w / 2 : face === 3 ? -w / 2 : 0;
      const pz = face === 0 ? w / 2 : face === 2 ? -w / 2 : 0;
      faceQuad(f, face, px, pz, -w * 0.45, w * 0.45, y + 0.06, y + 0.26, 0xbfe6ff, A_GLOW_WINDOW_LIT, 0.006);
    }
    glow(c, 0, y + 0.16, 0, w * 2.4, 0xffd090);
  }
  s.cylinder(0, top, 0, 0.05, 0.015, 1.8, 4, 0xe8432c, { cap: false });
  for (const y of [top + 1.75, 6.4, 3.95]) {
    s.box(0, y, 0, 0.07, 0.07, 0.07, 0xff3030, { glow: A_GLOW_LIGHT });
    glow(c, 0, y, 0, 0.9, 0xff4a3a);
  }
}

/** Mid-rise apartment building (mansion) on a 2 x 2 lot, 4 to 6 floors with glass balconies. */
export function mansion(c: Ctx, floors: number, walls?: readonly number[]): void {
  const { s, f, r, detail } = c;
  const wall = pick(r, walls ?? [0xf6f2ea, 0xe8e6e0, 0xf2e0c8, 0xdfe8ee, 0xe8d8cc]);
  flat(f, -1, -1, 1, 1, 0.02, 0xd4d0c8);
  const fh = 0.3;
  const h = floors * fh;
  const bz = -0.3;
  const d = 1.1;
  const front = bz + d / 2;
  s.box(0, 0.02, bz, 1.78, h, d, wall);
  s.box(0, 0.02 + h, bz, 1.84, 0.06, d + 0.06, darker(wall, 0.78));
  const units = 3;
  for (let fl = 0; fl < floors; fl++) {
    const y = 0.02 + fl * fh;
    if (fl > 0) {
      s.box(0, y, front + 0.08, 1.78, 0.025, 0.16, 0xe8e6e2);
      f.quad([-0.89, y + 0.025, front + 0.16], [0.89, y + 0.025, front + 0.16], [0.89, y + 0.11, front + 0.16], [-0.89, y + 0.11, front + 0.16], 0x9cc8e0);
    }
    for (let u = 0; u < units; u++) {
      const cu = ((u + 0.5) / units - 0.5) * 1.78;
      const lit = r.next() < 0.72;
      faceQuad(f, 0, 0, front, cu - 0.2, cu + 0.2, y + 0.04, y + 0.24, lit ? COL.glass : COL.glassDark, lit ? A_GLOW_WINDOW_LIT : A_GLOW_WINDOW);
      if (lit && detail && r.next() < 0.35) glow(c, cu, y + 0.14, front + 0.1, 0.55, 0xffb860);
      if (detail && fl > 0 && r.next() < 0.3) faceQuad(f, 0, 0, front + 0.155, cu - 0.15, cu + 0.05, y + 0.12, y + 0.22, pick(r, [0xf4f0e8, 0x9ad0f0, 0xf6c0c8, 0xf8e08a]), 0, 0);
    }
  }
  bodyWindows(c, 0, bz, 1.78, d, 0.02, floors, fh, [0, 2, 3, 2], 0.7);
  s.box(0.7, 0.24, front + 0.2, 0.36, 0.03, 0.3, darker(wall, 0.7));
  if (detail) {
    s.box(-0.5, 0.08 + h, bz, 0.4, 0.14, 0.3, 0xc8ccd0);
    blockDetail(c, 0, bz, 1.78, d, floors, fh, wall, 0.08 + h);
    waterTank(c, 0.45, 0.08 + h, bz - 0.15, 0.11);
    entrance(c, 0, 0, front, 0.7, 0.2, 0.22, 0x9ab8c8);
    // Balcony partitions between flats and a handrail line on the balcony fronts.
    for (let fl = 1; fl < floors; fl++) {
      const y = 0.02 + fl * fh;
      for (const u of [-0.297, 0.297]) f.quad([u, y + 0.025, front], [u, y + 0.025, front + 0.155], [u, y + 0.25, front + 0.155], [u, y + 0.25, front], 0xdedcd6);
      line(c, -0.89, y + 0.115, front + 0.162, 0.89, y + 0.115, front + 0.162);
    }
    for (let i = 0; i < 5; i++) s.box(-0.85 + i * 0.07, 0.02, 0.85, 0.02, 0.07, 0.12, pick(r, [0x3a6ad0, 0xd84a3a, 0x2a2a2a, 0xe8e8e8]));
    keiCar(c, 0.1, 0.62, "x");
    if (r.next() < 0.5) cherryTree(c, 0.75, 0.75, 0.9);
    else roundTree(c, 0.75, 0.75, 0.9);
  }
}

/** Street tree for the avenue pavement (zelkova). */
export function avenueTree(c: Ctx): void {
  const { s, f, r } = c;
  f.box(0, 0.02, 0, 0.3, 0.012, 0.3, 0x6a5040);
  s.cylinder(0, 0.02, 0, 0.035, 0.028, 0.32, 5, COL.trunk, { cap: false });
  for (const [x, y, z, rad] of [[0, 0.5, 0, 0.24], [0.14, 0.44, 0.06, 0.16], [-0.13, 0.46, -0.05, 0.17]]) s.ball(x, y, z, rad, pick(r, [0x5ab040, 0x68b848, 0x4ea03c]), { rings: 3, segments: 6 });
}

/** Avenue street light, arm reaching over the road towards +z. */
export function avenueLamp(c: Ctx): void {
  c.s.cylinder(0, 0.02, 0, 0.018, 0.015, 0.9, 5, 0x5a6470, { cap: false });
  c.s.box(0, 0.9, 0.14, 0.03, 0.025, 0.3, 0x5a6470);
  c.s.box(0, 0.88, 0.28, 0.1, 0.03, 0.06, 0xfff2d4, { glow: A_GLOW_LIGHT });
  glow(c, 0, 0.86, 0.28, 0.9, 0xffe6b8);
}

/** Overhead line mast beside the railway, arm over both tracks (towards +z). */
export function catenaryMast(c: Ctx): void {
  c.s.box(0, 0, 0, 0.05, 1.05, 0.05, 0x8a929c);
  c.s.box(0, 0.95, 0.55, 0.035, 0.035, 1.15, 0x8a929c);
}

/** Level crossing post with warning lights and a raised barrier. */
export function crossingGate(c: Ctx): void {
  const { s } = c;
  s.cylinder(0, 0, 0, 0.018, 0.018, 0.5, 5, 0xf2f2ee, { cap: false });
  s.box(0, 0.32, 0, 0.12, 0.03, 0.03, 0x1a1a1a);
  for (const x of [-0.05, 0.05]) {
    s.box(x, 0.32, 0.02, 0.035, 0.035, 0.02, 0xff2a2a, { glow: A_GLOW_LIGHT });
    glow(c, x, 0.32, 0.04, 0.35, 0xff3a2a);
  }
  s.box(0, 0.48, 0, 0.06, 0.06, 0.04, 0x1a1a1a);
  for (let i = 0; i < 4; i++) s.box(0.04, 0.5 + i * 0.12, 0, 0.02, 0.12, 0.02, i % 2 ? 0x1a1a1a : 0xffd84a);
}

/** Commuter train, four cars along local x, centred. Built once and moved by the preview. */
export function trainShape(): { solid: Shape; flat: Shape } {
  const s = new Shape();
  const f = new Shape();
  const cars = 4;
  const len = 2.1;
  for (let i = 0; i < cars; i++) {
    const x = (i - (cars - 1) / 2) * (len + 0.06);
    s.box(x, 0.06, 0, len, 0.34, 0.3, 0xe8ecf0, { top: 0xc8ccd2 });
    for (const side of [1, -1]) {
      const face = side > 0 ? 0 : 2;
      faceQuad(f, face, x, side * 0.15, -len / 2, len / 2, 0.1, 0.14, 0x2aa060, 0, 0.004);
      for (let w = 0; w < 5; w++) faceQuad(f, face, x, side * 0.15, -0.85 + w * 0.42, -0.62 + w * 0.42, 0.2, 0.33, COL.glass, A_GLOW_WINDOW_LIT, 0.004);
    }
    s.box(x, 0.4, 0, 0.3, 0.06, 0.12, 0x5a6068);
  }
  const end = ((cars - 1) / 2) * (len + 0.06) + len / 2;
  for (const sx of [1, -1]) {
    faceQuad(f, sx > 0 ? 1 : 3, sx * end, 0, -0.12, 0.12, 0.22, 0.34, 0x2a3440, 0, 0.004);
    s.box(sx * end, 0.12, 0.08, 0.02, 0.03, 0.04, 0xfff4d0, { glow: A_GLOW_LIGHT });
    s.box(sx * end, 0.12, -0.08, 0.02, 0.03, 0.04, 0xfff4d0, { glow: A_GLOW_LIGHT });
  }
  return { solid: s, flat: f };
}
