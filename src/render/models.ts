// Building models. Each is built around the centre of its footprint at ground level, front facing +z.
// `detail` false gives the far (LOD) version: same silhouette and windows, no small parts.
import type { BuildingKind } from "../game/catalog";
import { GLOW_FLATS, GLOW_HOUSE, GLOW_LIGHT, GLOW_OFFICE, Shape } from "./shape";

const C = {
  lawn: 0x6b9a4e,
  paving: 0x8e8b84,
  plaza: 0xa8a49a,
  path: 0xc9b98e,
  door: 0x5a3a28,
  trunk: 0x6b4a2e,
  leaf: 0x4f8a3a,
  leafDark: 0x3e7030,
  hedge: 0x467a34,
  fence: 0xe8e2d4,
  stone: 0xd9d1c0,
  stoneDark: 0xb8ae9a,
  glassTeal: 0x5f8fa0,
  glassBlue: 0x58779a,
  steel: 0x8a929c,
  shopWindow: 0xffe2a8,
  water: 0x58b8e0,
  red: 0xff4040,
};

function lot(s: Shape, w: number, d: number, colour: number): void {
  s.box(0, 0, 0, w - 0.04, 0.02, d - 0.04, colour);
}

function smallTree(s: Shape, x: number, z: number, scale = 1, leaf = C.leaf): void {
  s.cylinder(x, 0, z, 0.03 * scale, 0.025 * scale, 0.14 * scale, 4, C.trunk, { cap: false });
  s.ball(x, 0.26 * scale, z, 0.15 * scale, leaf, { rings: 3, segments: 5 });
}

function lamp(s: Shape, x: number, z: number): void {
  s.cylinder(x, 0, z, 0.012, 0.012, 0.3, 4, 0x30343a, { cap: false });
  s.box(x, 0.3, z, 0.05, 0.04, 0.05, 0xffd890, { glow: GLOW_LIGHT, top: 0xffd890 });
}

function awning(s: Shape, x: number, z: number, w: number, y: number, depth: number, colour: number): void {
  // Sloped canvas sticking out of the facade at z, sloping down towards +z.
  s.quad([x - w / 2, y - 0.07, z + depth], [x + w / 2, y - 0.07, z + depth], [x + w / 2, y, z], [x - w / 2, y, z], colour);
  s.quad([x - w / 2, y - 0.07, z + depth], [x - w / 2, y - 0.1, z + depth], [x + w / 2, y - 0.1, z + depth], [x + w / 2, y - 0.07, z + depth], colour);
}

function sign(s: Shape, x: number, y: number, z: number, w: number, colour: number): void {
  s.box(x, y, z, w, 0.08, 0.025, colour, { glow: GLOW_LIGHT, top: colour });
}

// ---- homes -------------------------------------------------------------------

const HOUSE_WALLS = [0xeadcc4, 0xd8e0e6, 0xf2f0ea, 0xb86a50];
const HOUSE_ROOFS = [0xb04a3a, 0x4e5f70, 0x6a5a4a, 0x5a3a34];

function house(v: number, detail: boolean): Shape {
  const s = new Shape();
  lot(s, 1, 1, C.lawn);
  const wall = HOUSE_WALLS[v];
  const roof = HOUSE_ROOFS[v];
  if (v === 0) {
    s.box(0, 0.02, -0.06, 0.56, 0.32, 0.46, wall, { glow: GLOW_HOUSE });
    s.gable(0, 0.34, -0.06, 0.64, 0.56, 0.24, roof, false, wall);
    s.box(0.16, 0.4, -0.12, 0.08, 0.2, 0.08, 0x8a5a48);
    s.box(0, 0.02, 0.18, 0.1, 0.18, 0.02, C.door);
  } else if (v === 1) {
    s.box(0, 0.02, -0.04, 0.58, 0.5, 0.54, wall, { glow: GLOW_HOUSE });
    s.pyramid(0, 0.52, -0.04, 0.66, 0.62, 0.26, roof);
    s.box(0, 0.02, 0.24, 0.1, 0.18, 0.02, C.door);
  } else if (v === 2) {
    s.box(-0.04, 0.02, -0.04, 0.64, 0.3, 0.52, wall, { glow: GLOW_HOUSE });
    s.box(0.08, 0.32, -0.1, 0.42, 0.26, 0.38, 0xa07850, { glow: GLOW_HOUSE });
    s.box(0.08, 0.58, -0.1, 0.46, 0.03, 0.42, 0x3a3a3a);
    s.box(-0.04, 0.32, -0.04, 0.66, 0.02, 0.54, 0x50504c);
    s.box(-0.2, 0.02, 0.23, 0.12, 0.2, 0.02, C.door);
  } else {
    s.box(0, 0.02, -0.08, 0.44, 0.62, 0.56, wall, { glow: GLOW_HOUSE });
    s.gable(0, 0.64, -0.08, 0.5, 0.62, 0.3, roof, true, wall);
    s.box(0, 0.02, 0.21, 0.1, 0.2, 0.02, C.door);
  }
  if (detail) {
    s.box(0, 0.02, 0.36, 0.12, 0.005, 0.24, C.path);
    s.box(-0.27, 0.02, 0.46, 0.38, 0.06, 0.02, C.fence);
    s.box(0.27, 0.02, 0.46, 0.38, 0.06, 0.02, C.fence);
    s.ball(0.32, 0.07, 0.3, 0.07, C.hedge, { rings: 3, segments: 5 });
    s.ball(-0.32, 0.07, 0.3, 0.07, C.hedge, { rings: 3, segments: 5 });
    s.box(0.1, 0.2, 0.24 - (v === 0 ? 0.06 : v === 3 ? 0.04 : 0), 0.03, 0.03, 0.03, 0xffd890, { glow: GLOW_LIGHT });
  }
  return s;
}

const FLAT_COLOURS = [0xc0765a, 0xe0d4b8, 0x8c9aa8];

function apartment(v: number, detail: boolean): Shape {
  const s = new Shape();
  lot(s, 2, 2, C.paving);
  const floors = [5, 8, 12][v];
  const fh = 0.27;
  const h = floors * fh;
  const wall = FLAT_COLOURS[v];
  s.box(0, 0.02, -0.05, 1.6, 0.26, 1.5, 0x5a5650);
  s.box(0, 0.06, 0.71, 0.5, 0.18, 0.02, C.shopWindow, { glow: GLOW_LIGHT });
  s.box(0, 0.28, -0.05, 1.56, h, 1.46, wall, { glow: GLOW_FLATS });
  s.box(0, 0.28 + h, -0.05, 1.62, 0.06, 1.52, 0x6a6460);
  if (detail) {
    for (let f = 1; f < floors; f++) {
      const y = 0.28 + f * fh;
      s.box(0, y, 0.72, 1.3, 0.02, 0.1, 0xd8d4cc);
      s.box(0, y + 0.02, 0.765, 1.3, 0.06, 0.01, 0x9aa0a8);
    }
    s.cylinder(0.45, 0.34 + h, -0.4, 0.14, 0.14, 0.24, 6, 0x8a7a68);
    s.cone(0.45, 0.58 + h, -0.4, 0.15, 0.08, 6, 0x5a4a40);
    s.box(-0.4, 0.34 + h, 0.1, 0.24, 0.12, 0.2, 0x9a9a9a);
    smallTree(s, -0.8, 0.85, 0.9);
    smallTree(s, 0.8, 0.85, 0.9);
  }
  return s;
}

function office(v: number, detail: boolean): Shape {
  const s = new Shape();
  lot(s, 2, 2, C.plaza);
  if (v === 0) {
    const h = 5.2;
    s.box(0, 0.02, 0, 1.36, h, 1.36, C.glassTeal, { glow: GLOW_OFFICE });
    s.box(0, 0.02 + h, 0, 1.2, 0.3, 1.2, 0x3a4a54);
    if (detail) {
      s.cylinder(0, 0.32 + h, 0, 0.02, 0.01, 0.9, 4, C.steel);
      s.box(0, 1.2 + h, 0, 0.05, 0.05, 0.05, C.red, { glow: GLOW_LIGHT });
    }
  } else if (v === 1) {
    s.box(0, 0.02, 0, 1.7, 2.2, 1.7, 0xb8b0a0, { glow: GLOW_OFFICE });
    s.box(0, 2.22, 0, 1.3, 2.3, 1.3, C.glassBlue, { glow: GLOW_OFFICE });
    s.box(0, 4.52, 0, 0.9, 2.0, 0.9, C.glassBlue, { glow: GLOW_OFFICE });
    s.pyramid(0, 6.52, 0, 0.9, 0.9, 0.5, 0x8c96a0);
    if (detail) {
      s.cylinder(0, 7.0, 0, 0.03, 0.005, 1.0, 4, C.steel);
      s.box(0, 7.95, 0, 0.05, 0.05, 0.05, C.red, { glow: GLOW_LIGHT });
    }
  } else if (v === 2) {
    s.cylinder(0, 0.02, 0, 0.82, 0.74, 6.0, 8, 0x6e8ea8, { glow: GLOW_OFFICE, top: 0x3a4652 });
    s.cylinder(0, 6.02, 0, 0.5, 0.3, 0.5, 8, 0x9aa4ae);
    if (detail) s.box(0, 6.55, 0, 0.06, 0.06, 0.06, C.red, { glow: GLOW_LIGHT });
  } else {
    s.box(0, 0.02, -0.2, 1.72, 3.8, 1.0, 0x7c8a98, { glow: GLOW_OFFICE });
    s.box(-0.55, 0.02, 0.45, 0.6, 2.2, 0.5, 0xa8a090, { glow: GLOW_OFFICE });
    s.box(0, 3.82, -0.2, 1.5, 0.25, 0.8, 0x50565e);
    if (detail) s.box(0.5, 4.07, -0.2, 0.3, 0.12, 0.3, 0x9a9a9a);
  }
  if (detail) {
    s.box(0.7, 0.02, 0.78, 0.36, 0.015, 0.2, 0x7a8a6a);
    smallTree(s, -0.78, 0.8, 0.8);
    smallTree(s, 0.78, -0.8, 0.8);
  }
  // Lobby lights all round the base.
  s.box(0, 0.04, v === 3 ? 0.31 : 0.7 * (v === 1 ? 1.24 : v === 2 ? 1.18 : 1), 0.6, 0.2, 0.02, C.shopWindow, { glow: GLOW_LIGHT });
  return s;
}

// ---- shops ---------------------------------------------------------------------

interface ShopStyle {
  wall: number;
  roof: number;
  awning: number;
  sign: number;
  window: number;
  floors: number;
  gable?: boolean;
}

const SHOP_STYLES: Record<string, ShopStyle> = {
  shop_clothing: { wall: 0xe6cfd8, roof: 0x7a4a5a, awning: 0xd8578a, sign: 0xff74b4, window: 0xffe6f0, floors: 2 },
  shop_furniture: { wall: 0xa87a54, roof: 0x5a4030, awning: 0xc88a3a, sign: 0xffa448, window: 0xffdcaa, floors: 1 },
  shop_appliance: { wall: 0xd4dee8, roof: 0x4a5a6a, awning: 0x3a88c8, sign: 0x48d4ff, window: 0xcfeeff, floors: 1 },
  cafe: { wall: 0xe8dcc0, roof: 0x3a6a4a, awning: 0x3f9a5a, sign: 0xffc470, window: 0xffe0a8, floors: 1, gable: true },
  bakery: { wall: 0xf2dfb2, roof: 0x8a4a2a, awning: 0xc8463a, sign: 0xffd45a, window: 0xffe8b0, floors: 1, gable: true },
  grocery: { wall: 0xe0e4d8, roof: 0x4a5a48, awning: 0x4aa040, sign: 0x6cf070, window: 0xf0ffe0, floors: 1 },
  bookshop: { wall: 0x3e4c6c, roof: 0x2a3040, awning: 0x7a2a3a, sign: 0xffd27a, window: 0xffe0a0, floors: 2, gable: true },
};

function shop(kind: BuildingKind, detail: boolean): Shape {
  const st = SHOP_STYLES[kind];
  const s = new Shape();
  const w = kind === "shop_furniture" || kind === "shop_appliance" || kind === "grocery" ? 2 : 1;
  const d = kind === "grocery" ? 2 : 1;
  lot(s, w, d, C.paving);
  const bw = w - 0.2;
  const bd = kind === "grocery" ? 1.1 : 0.66;
  const bz = d / 2 - 0.16 - bd / 2;
  const fh = kind === "grocery" ? 0.5 : 0.32;
  const h = fh * st.floors;
  const front = bz + bd / 2;
  s.box(0, 0.02, bz, bw, h, bd, st.wall, { glow: st.floors > 1 ? GLOW_HOUSE : undefined });
  // Big shop window on the front.
  s.box(0, 0.04, front + 0.005, bw * 0.8, fh * 0.6, 0.02, st.window, { glow: GLOW_LIGHT });
  if (st.gable) s.gable(0, 0.02 + h, bz, bw + 0.06, bd + 0.08, 0.2, st.roof, false, st.wall);
  else s.box(0, 0.02 + h, bz, bw + 0.04, 0.04, bd + 0.04, st.roof);
  sign(s, 0, fh * 0.78, front + 0.02, Math.min(bw * 0.7, 1.2), st.sign);
  if (detail) {
    awning(s, 0, front, bw * 0.9, fh * 0.7, 0.14, st.awning);
    if (kind === "cafe") {
      for (const x of [-0.28, 0.28]) {
        s.cylinder(x, 0.02, 0.38, 0.06, 0.06, 0.08, 6, 0xe8e0d0);
        s.cylinder(x, 0.02, 0.38, 0.008, 0.008, 0.2, 3, 0x777777, { cap: false });
        s.cone(x, 0.2, 0.38, 0.14, 0.06, 6, 0xf0f0e8);
      }
    }
    if (kind === "bakery") s.box(0.22, 0.02 + h, bz - 0.1, 0.08, 0.26, 0.08, 0x9a6a4a);
    if (kind === "shop_appliance") {
      s.box(-0.5, 0.06 + h, bz, 0.22, 0.12, 0.2, 0xb0b8c0);
      s.box(0.4, 0.06 + h, bz - 0.1, 0.22, 0.12, 0.2, 0xb0b8c0);
    }
    if (kind === "grocery") {
      for (let i = -3; i <= 3; i++) s.box(i * 0.24, 0.02, 0.72, 0.015, 0.004, 0.34, 0xe8e8e8);
      s.box(0.7, 0.02, 0.5, 0.3, 0.12, 0.08, 0x8a929c);
      lamp(s, -0.85, 0.85);
      lamp(s, 0.85, 0.85);
    }
    if (kind === "shop_furniture") {
      s.box(-0.5, 0.04, front + 0.08, 0.3, 0.08, 0.12, 0x6a4a8a);
    }
    if (kind === "bookshop") s.box(0, 0.36, front + 0.04, 0.4, 0.16, 0.06, st.window, { glow: GLOW_LIGHT });
  }
  return s;
}

// ---- civic -----------------------------------------------------------------------

function columns(s: Shape, x0: number, x1: number, n: number, z: number, y: number, h: number, r: number): void {
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * i) / (n - 1);
    s.cylinder(x, y, z, r, r * 0.9, h, 6, C.stone, { cap: false });
  }
}

function bank(detail: boolean): Shape {
  const s = new Shape();
  lot(s, 2, 2, C.plaza);
  s.box(0, 0.02, 0.2, 1.7, 0.06, 1.5, C.stoneDark);
  s.box(0, 0.08, -0.1, 1.5, 0.72, 1.1, C.stone, { glow: GLOW_HOUSE });
  s.box(0, 0.8, -0.1, 1.58, 0.08, 1.18, C.stoneDark);
  // Portico.
  s.box(0, 0.08, 0.62, 1.4, 0.04, 0.36, C.stoneDark);
  if (detail) columns(s, -0.6, 0.6, 6, 0.7, 0.12, 0.6, 0.05);
  else s.box(0, 0.12, 0.7, 1.3, 0.6, 0.08, C.stone);
  s.box(0, 0.72, 0.62, 1.46, 0.08, 0.42, C.stone);
  s.gable(0, 0.8, 0.62, 1.46, 0.42, 0.26, C.stone, false, C.stone);
  s.gable(0, 0.88, -0.1, 1.58, 1.18, 0.2, 0x8c9488);
  sign(s, 0, 0.62, 0.86, 0.6, 0xffd060);
  s.box(0, 0.12, 0.47, 0.24, 0.36, 0.02, C.shopWindow, { glow: GLOW_LIGHT });
  if (detail) {
    s.box(0, 0.02, 0.9, 1.0, 0.04, 0.16, C.stoneDark);
    lamp(s, -0.85, 0.85);
    lamp(s, 0.85, 0.85);
  }
  return s;
}

function museum(detail: boolean): Shape {
  const s = new Shape();
  lot(s, 3, 3, C.plaza);
  s.box(0, 0.02, -0.15, 2.5, 0.08, 2.1, C.stoneDark);
  s.box(0, 0.1, -0.25, 2.3, 0.9, 1.6, C.stone, { glow: GLOW_HOUSE });
  s.box(0, 1.0, -0.25, 2.38, 0.1, 1.68, C.stoneDark);
  s.cylinder(0, 1.1, -0.25, 0.62, 0.62, 0.32, 10, C.stone, { glow: GLOW_HOUSE });
  s.ball(0, 1.42, -0.25, 0.62, 0x6fa090, { rings: 6, segments: 10, half: true });
  s.cylinder(0, 2.02, -0.25, 0.05, 0.02, 0.2, 4, 0xd8c070);
  // Portico with pediment.
  s.box(0, 0.1, 0.84, 1.6, 0.06, 0.6, C.stoneDark);
  if (detail) columns(s, -0.7, 0.7, 8, 0.98, 0.16, 0.76, 0.06);
  else s.box(0, 0.16, 0.98, 1.5, 0.76, 0.1, C.stone);
  s.box(0, 0.92, 0.84, 1.66, 0.1, 0.62, C.stone);
  s.gable(0, 1.02, 0.84, 1.66, 0.62, 0.32, C.stone, false, C.stoneDark);
  s.box(0, 0.16, 0.56, 0.4, 0.5, 0.02, C.shopWindow, { glow: GLOW_LIGHT });
  sign(s, 0, 0.86, 1.16, 0.8, 0xffe0a0);
  if (detail) {
    // Banners, steps, lawns and lamps.
    s.box(-0.9, 0.3, 0.57, 0.14, 0.5, 0.02, 0xc0303a, { glow: GLOW_LIGHT });
    s.box(0.9, 0.3, 0.57, 0.14, 0.5, 0.02, 0x3050c0, { glow: GLOW_LIGHT });
    s.box(0, 0.02, 1.25, 1.2, 0.06, 0.2, C.stoneDark);
    s.box(-1.05, 0.02, 1.15, 0.6, 0.02, 0.5, C.lawn);
    s.box(1.05, 0.02, 1.15, 0.6, 0.02, 0.5, C.lawn);
    smallTree(s, -1.25, 1.2);
    smallTree(s, 1.25, 1.2);
    lamp(s, -0.68, 1.3);
    lamp(s, 0.68, 1.3);
  }
  return s;
}

function park(v: number, detail: boolean): Shape {
  const s = new Shape();
  s.box(0, 0, 0, 1.98, 0.025, 1.98, 0x6aa850);
  if (v === 0) {
    s.box(0, 0.025, 0, 1.98, 0.004, 0.2, C.path);
    s.box(0, 0.025, 0, 0.2, 0.004, 1.98, C.path);
    s.cylinder(0, 0.025, 0, 0.3, 0.3, 0.06, 10, C.stone);
    s.cylinder(0, 0.03, 0, 0.26, 0.26, 0.06, 10, C.water, { glow: GLOW_LIGHT });
    s.cylinder(0, 0.08, 0, 0.04, 0.03, 0.16, 6, C.stone);
    if (detail) {
      s.ball(0, 0.26, 0, 0.06, 0xbfe8ff, { rings: 3, segments: 6, glow: GLOW_LIGHT });
      for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) smallTree(s, x, z, 1.3);
      for (const [x, z] of [[-0.18, -0.6], [0.18, 0.6]]) s.box(x, 0.025, z, 0.04, 0.05, 0.2, 0x8a6040);
      lamp(s, 0.2, -0.2);
      lamp(s, -0.2, 0.2);
      for (const [x, z] of [[-0.85, -0.2], [0.85, 0.2], [-0.2, 0.85], [0.2, -0.85]]) s.ball(x, 0.05, z, 0.07, 0xd86a9a, { rings: 3, segments: 5 });
    } else {
      for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) s.cone(x, 0.03, z, 0.22, 0.45, 5, C.leaf);
    }
  } else {
    s.cylinder(-0.25, 0.026, -0.2, 0.55, 0.55, 0.004, 10, 0x3f7fa0, { glow: GLOW_LIGHT });
    s.cylinder(0.55, 0.025, 0.5, 0.26, 0.26, 0.04, 6, C.stone);
    columns(s, 0.4, 0.7, 2, 0.5, 0.06, 0.24, 0.02);
    s.cone(0.55, 0.3, 0.5, 0.34, 0.2, 6, 0x9a4a3a);
    if (detail) {
      for (const [x, z] of [[0.6, -0.6], [-0.7, 0.6], [0.0, 0.75], [0.75, -0.1]]) smallTree(s, x, z, 1.2, C.leafDark);
      s.box(-0.25, 0.026, 0.55, 0.9, 0.004, 0.12, C.path);
      lamp(s, -0.25, 0.75);
      s.box(0.55, 0.1, 0.5, 0.06, 0.06, 0.06, 0xffd890, { glow: GLOW_LIGHT });
    } else {
      for (const [x, z] of [[0.6, -0.6], [-0.7, 0.6], [0.0, 0.75]]) s.cone(x, 0.03, z, 0.22, 0.45, 5, C.leafDark);
    }
  }
  return s;
}

// ---- Cedric's house ----------------------------------------------------------------

const MY = { wall: 0xf4dca6, roof: 0x2f8f8a, trim: 0xffffff, accent: 0xd86a4a };

function myHouse(level: number, detail: boolean): Shape {
  const s = new Shape();
  const size = level + 1;
  lot(s, size, size, 0x74a858);
  const half = size / 2;
  const fence = () => {
    if (!detail) return;
    const e = half - 0.06;
    s.box(0, 0.02, -e, size - 0.14, 0.08, 0.02, C.fence);
    s.box(-e, 0.02, 0, 0.02, 0.08, size - 0.14, C.fence);
    s.box(e, 0.02, 0, 0.02, 0.08, size - 0.14, C.fence);
    s.box(-(half + 0.3) / 2, 0.02, e, half - 0.36, 0.08, 0.02, C.fence);
    s.box((half + 0.3) / 2, 0.02, e, half - 0.36, 0.08, 0.02, C.fence);
    s.box(0.42, 0.02, e + 0.02, 0.04, 0.18, 0.04, 0x5a4a3a);
    s.box(0.42, 0.2, e + 0.02, 0.08, 0.06, 0.1, MY.accent);
    s.box(0, 0.02, half / 2, 0.22, 0.006, half - 0.1, C.path);
  };
  if (level === 1) {
    s.box(0, 0.02, -0.15, 1.1, 0.46, 0.8, MY.wall, { glow: GLOW_HOUSE });
    s.gable(0, 0.48, -0.15, 1.22, 0.96, 0.4, MY.roof, false, MY.wall);
    s.box(0.32, 0.6, -0.3, 0.12, 0.32, 0.12, 0xa86a50);
    s.box(0, 0.02, 0.255, 0.16, 0.26, 0.02, MY.accent);
    s.box(-0.3, 0.3, 0.27, 0.05, 0.05, 0.05, 0xffd890, { glow: GLOW_LIGHT });
    if (detail) {
      s.box(0, 0.02, 0.34, 0.6, 0.04, 0.18, 0xb89a70);
      for (const x of [-0.6, -0.45, 0.5, 0.65]) s.ball(x, 0.06, 0.5, 0.07, x < 0 ? 0xe86a8a : 0xf0c040, { rings: 3, segments: 5 });
      smallTree(s, -0.7, -0.7, 1.2);
    }
  } else if (level === 2) {
    s.box(-0.25, 0.02, -0.3, 1.4, 0.52, 0.9, MY.wall, { glow: GLOW_HOUSE });
    s.gable(-0.25, 0.54, -0.3, 1.52, 1.06, 0.42, MY.roof, false, MY.wall);
    s.box(0.75, 0.02, -0.15, 0.6, 0.42, 0.7, MY.wall, { glow: GLOW_HOUSE });
    s.gable(0.75, 0.44, -0.15, 0.7, 0.8, 0.3, MY.roof, true, MY.wall);
    s.box(-0.25, 0.02, 0.155, 0.18, 0.28, 0.02, MY.accent);
    s.box(-0.6, 0.32, 0.17, 0.05, 0.05, 0.05, 0xffd890, { glow: GLOW_LIGHT });
    if (detail) {
      s.box(-0.25, 0.02, 0.28, 0.9, 0.04, 0.22, 0xb89a70);
      s.box(0.9, 0.02, 0.85, 0.5, 0.03, 0.4, 0x6a4a30);
      for (let i = 0; i < 3; i++) s.box(0.9, 0.05, 0.72 + i * 0.13, 0.4, 0.03, 0.05, 0x5aa040);
      smallTree(s, -1.1, 0.9, 1.3);
      smallTree(s, -1.1, -1.1, 1.4);
      smallTree(s, 1.1, -1.1, 1.2, 0xd86a9a);
    }
  } else if (level === 3) {
    s.box(-0.3, 0.02, -0.5, 2.0, 0.5, 1.2, MY.wall, { glow: GLOW_HOUSE });
    s.box(-0.6, 0.52, -0.6, 1.3, 0.46, 1.0, MY.wall, { glow: GLOW_HOUSE });
    s.box(-0.6, 0.98, -0.6, 1.4, 0.05, 1.1, MY.roof);
    s.box(-0.3, 0.52, -0.5, 2.06, 0.03, 1.26, 0xd8d0c0);
    s.box(0.55, 0.55, -0.3, 0.5, 0.08, 0.02, 0xffffff);
    s.box(-0.3, 0.02, 0.105, 0.2, 0.3, 0.02, MY.accent);
    // Pool and deck.
    s.box(0.7, 0.02, 0.95, 1.6, 0.03, 1.0, 0xc8b08a);
    s.box(0.7, 0.03, 0.95, 1.3, 0.025, 0.7, 0x3ac0e8, { glow: GLOW_LIGHT });
    s.box(-0.3, 0.3, 0.12, 0.05, 0.05, 0.05, 0xffd890, { glow: GLOW_LIGHT });
    if (detail) {
      for (const x of [0.2, 0.45]) s.box(x, 0.05, 1.42, 0.12, 0.03, 0.26, 0xffffff);
      s.cylinder(-1.2, 0.02, 1.0, 0.03, 0.025, 0.5, 4, C.trunk, { cap: false });
      s.cone(-1.2, 0.48, 1.0, 0.35, 0.12, 6, 0x4a9a3a);
      for (let i = 0; i < 5; i++) s.box(-1.75, 0.02, -1.4 + i * 0.6, 0.18, 0.18, 0.5, C.hedge);
      smallTree(s, 1.5, -1.5, 1.4);
      smallTree(s, 1.5, -0.7, 1.2, 0xd86a9a);
    }
  } else {
    s.box(0, 0.02, -0.7, 2.4, 0.95, 1.4, MY.wall, { glow: GLOW_HOUSE });
    s.gable(0, 0.97, -0.7, 2.5, 1.5, 0.5, MY.roof, false, MY.wall);
    for (const x of [-1.6, 1.6]) {
      s.box(x, 0.02, -0.5, 0.8, 0.7, 1.0, MY.wall, { glow: GLOW_HOUSE });
      s.gable(x, 0.72, -0.5, 0.9, 1.1, 0.34, MY.roof, true, MY.wall);
      s.cylinder(x, 0.02, -1.3, 0.3, 0.3, 1.3, 8, MY.wall, { glow: GLOW_HOUSE });
      s.cone(x, 1.32, -1.3, 0.36, 0.5, 8, MY.roof);
    }
    s.box(0, 0.02, 0.005, 0.3, 0.42, 0.02, MY.accent);
    s.box(0, 0.5, 0.06, 0.9, 0.04, 0.14, 0xd8d0c0);
    for (const x of [-0.4, 0.4]) s.box(x, 0.4, 0.02, 0.06, 0.06, 0.06, 0xffd890, { glow: GLOW_LIGHT });
    // Fountain on the front lawn.
    s.cylinder(0, 0.02, 1.2, 0.42, 0.42, 0.08, 10, C.stone);
    s.cylinder(0, 0.03, 1.2, 0.36, 0.36, 0.08, 10, C.water, { glow: GLOW_LIGHT });
    s.cylinder(0, 0.1, 1.2, 0.05, 0.04, 0.26, 6, C.stone);
    if (detail) {
      s.ball(0, 0.4, 1.2, 0.08, 0xbfe8ff, { rings: 3, segments: 6, glow: GLOW_LIGHT });
      s.box(-1.4, 0.02, 1.2, 1.2, 0.006, 0.12, C.path);
      s.box(1.4, 0.02, 1.2, 1.2, 0.006, 0.12, C.path);
      for (let i = 0; i < 4; i++) {
        s.box(-1.4, 0.02, 0.5 + i * 0.5, 0.9, 0.14, 0.12, C.hedge);
        s.box(1.4, 0.02, 0.5 + i * 0.5, 0.9, 0.14, 0.12, C.hedge);
      }
      for (const [x, z] of [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.0], [2.1, 2.0]]) smallTree(s, x, z, 1.5);
      lamp(s, -0.5, 1.9);
      lamp(s, 0.5, 1.9);
    }
  }
  fence();
  return s;
}

/** Services and transport (phase 2): simple, readable shapes in the classic style. */
function service(kind: BuildingKind, detail: boolean): Shape {
  const s = new Shape();
  const box = (w: number, d: number, h: number, wall: number, roof: number, glow = GLOW_HOUSE) => {
    s.box(0, 0.02, -0.05, w, h, d, wall, { glow, top: roof });
  };
  switch (kind) {
    case "school":
      lot(s, 3, 2, C.path);
      box(2.6, 0.9, 0.62, 0xf0e6d0, 0x8a5a48, GLOW_FLATS);
      s.box(1.0, 0.64, -0.05, 0.3, 0.3, 0.3, 0xf0e6d0);
      s.cylinder(1.0, 0.8, 0.12, 0.09, 0.09, 0.02, 10, 0xffffff, { glow: GLOW_LIGHT });
      if (detail) for (const x of [-1.2, 1.2]) smallTree(s, x, 0.75);
      break;
    case "clinic":
      lot(s, 2, 2, C.paving);
      box(1.6, 1.4, 0.7, 0xf4f6f4, 0xc8d0d0, GLOW_FLATS);
      s.box(0, 0.74, 0.66, 0.3, 0.1, 0.02, 0x3aa86a, { glow: GLOW_LIGHT });
      s.box(0, 0.7, 0.66, 0.1, 0.3, 0.02, 0x3aa86a, { glow: GLOW_LIGHT });
      break;
    case "fire":
      lot(s, 2, 2, C.paving);
      box(1.7, 1.3, 0.55, 0xd84a3a, 0x8a2a24);
      for (const x of [-0.45, 0.45]) s.box(x, 0.02, 0.61, 0.6, 0.38, 0.02, 0xe8e0d0);
      s.box(0.6, 0.57, -0.4, 0.3, 0.5, 0.3, 0xd84a3a);
      break;
    case "police":
      lot(s, 1, 1, C.paving);
      box(0.6, 0.55, 0.36, 0xe8e4dc, 0x3a4a6a);
      s.box(0, 0.4, 0.24, 0.08, 0.06, 0.08, C.red, { glow: GLOW_LIGHT });
      break;
    case "library":
      lot(s, 2, 1, C.path);
      box(1.8, 0.7, 0.42, 0xd9d1c0, 0x5a6a7a, GLOW_FLATS);
      columns(s, -0.7, 0.7, 5, 0.34, 0.02, 0.36, 0.03);
      break;
    case "power":
      lot(s, 3, 3, C.lawn);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) s.quad([-1.2 + c * 1.3, 0.12, -1.1 + r * 0.6], [-0.1 + c * 1.3, 0.12, -1.1 + r * 0.6], [-0.1 + c * 1.3, 0.3, -1.3 + r * 0.6], [-1.2 + c * 1.3, 0.3, -1.3 + r * 0.6], 0x2a4a7a);
      break;
    case "water":
      lot(s, 2, 2, C.paving);
      for (const [x, z] of [[-0.45, -0.4], [0.45, -0.4], [0, 0.45]]) s.cylinder(x, 0.02, z, 0.32, 0.32, 0.4, 12, 0xc8d4dc, { top: 0x6aa8c8 });
      break;
    case "recycling":
      lot(s, 2, 2, C.paving);
      box(1.7, 1.1, 0.45, 0x6a9a5a, 0x4a6a40);
      s.gable(0, 0.47, -0.05, 1.7, 1.1, 0.2, 0x4a6a40);
      break;
    case "station":
      lot(s, 4, 2, C.plaza);
      box(3.2, 0.9, 0.5, 0xf4efe4, 0x3a5a8a, GLOW_FLATS);
      s.box(0, 0.02, -0.75, 3.9, 0.1, 0.4, 0xb8b2a6);
      s.box(0, 0.6, 0.45, 1.2, 0.12, 0.02, 0xffffff, { glow: GLOW_LIGHT });
      break;
    case "busstop":
      lot(s, 1, 1, C.paving);
      s.box(0, 0.02, -0.25, 0.7, 0.3, 0.04, 0xa8c8d8);
      s.box(0, 0.32, -0.12, 0.76, 0.03, 0.32, 0x3a8a4a);
      s.cylinder(0.38, 0.02, 0.3, 0.015, 0.015, 0.34, 4, 0x30343a, { cap: false });
      s.box(0.38, 0.32, 0.3, 0.1, 0.1, 0.02, 0x2a8a4a, { glow: GLOW_LIGHT });
      break;
    case "pier":
      lot(s, 2, 1, C.paving);
      s.box(0, -0.05, -0.85, 1.4, 0.08, 0.9, 0x9a7a58);
      for (const x of [-0.6, 0, 0.6]) s.cylinder(x, -0.6, -1.25, 0.04, 0.04, 0.6, 6, 0x6a5a48, { cap: false });
      s.box(-0.55, 0.02, 0.1, 0.6, 0.3, 0.4, 0xe8e4dc, { glow: GLOW_HOUSE, top: 0x3a6a9a });
      s.box(0.5, 0.32, 0.25, 0.12, 0.12, 0.02, 0x3a7ad8, { glow: GLOW_LIGHT });
      break;
    case "harbour":
      lot(s, 3, 2, C.paving);
      s.box(-0.7, 0.02, 0.2, 1.4, 0.5, 1.0, 0x9aa4b0, { glow: GLOW_HOUSE, top: 0x6a7480 });
      for (const [x, z, c] of [[0.6, 0.4, 0xd84a3a], [1.0, 0.4, 0x3a7ad8], [0.6, -0.1, 0xe8c040]] as const) s.box(x, 0.02, z, 0.36, 0.2, 0.4, c);
      s.box(0.9, 0.02, -0.75, 0.06, 1.2, 0.06, 0xe8a030);
      s.box(0.9, 1.2, -0.55, 0.08, 0.08, 1.1, 0xe8a030);
      break;
    case "tvtower":
      lot(s, 3, 3, C.paving);
      for (let i = 0; i < 8; i++) s.cylinder(0, i * 0.7, 0, 0.6 - i * 0.065, 0.6 - (i + 1) * 0.065, 0.7, 6, i % 2 ? 0xf6f2ec : 0xe8432c, { cap: false });
      s.box(0, 3.2, 0, 0.9, 0.3, 0.9, 0xf6f2ec, { glow: GLOW_FLATS });
      s.cylinder(0, 5.6, 0, 0.04, 0.015, 1.4, 4, 0xe8432c, { cap: false });
      s.box(0, 6.95, 0, 0.07, 0.07, 0.07, 0xff3030, { glow: GLOW_LIGHT });
      break;
    case "temple":
      lot(s, 3, 3, 0xd8d0b8);
      s.box(0, 0.02, -0.4, 1.8, 0.5, 1.2, 0xa8542c, { glow: GLOW_HOUSE });
      s.gable(0, 0.52, -0.4, 2.3, 1.6, 0.5, 0x3a3a40);
      for (const x of [-0.45, 0.45]) s.box(x, 0.02, 1.2, 0.07, 0.7, 0.07, 0xd8402c);
      s.box(0, 0.7, 1.2, 1.2, 0.07, 0.1, 0xd8402c);
      s.box(0, 0.58, 1.2, 1.0, 0.05, 0.06, 0xd8402c);
      if (detail) for (const x of [-1.2, 1.2]) smallTree(s, x, 1.0);
      break;
    case "tramstop":
      lot(s, 1, 1, C.paving);
      s.box(0, 0.02, 0.1, 0.7, 0.03, 0.3, 0x9aa0a8);
      s.box(0, 0.25, 0.1, 0.74, 0.03, 0.34, 0x3a9a5a, { glow: GLOW_LIGHT });
      for (const x of [-0.3, 0.3]) s.box(x, 0.02, 0.1, 0.03, 0.23, 0.03, 0x6a6a6a);
      break;
    case "subway":
      lot(s, 2, 2, C.paving);
      s.box(0, 0.02, 0, 0.9, 0.3, 0.6, 0xe8e8ec, { glow: GLOW_LIGHT });
      s.box(0, 0.32, 0, 1.0, 0.04, 0.7, 0x2a64c8);
      break;
    case "monorail":
      lot(s, 2, 2, C.paving);
      for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) s.box(x, 0.02, z, 0.12, 0.9, 0.12, 0xd8dcd8);
      s.box(0, 0.9, 0, 1.6, 0.25, 1.4, 0xe8ecf0, { glow: GLOW_FLATS });
      break;
    case "cablecar":
      lot(s, 2, 2, C.paving);
      s.box(0, 0.02, 0, 1.2, 0.5, 1.0, 0x8a6a4a, { glow: GLOW_HOUSE });
      s.gable(0, 0.52, 0, 1.4, 1.2, 0.3, 0x3a3a40);
      s.box(0, 0.02, 0.8, 0.1, 1.4, 0.1, 0x8a8a8a);
      break;
    case "wind": {
      // Phase 4, V1: tower, nacelle and three blades (quads, both faces).
      lot(s, 1, 1, C.paving);
      s.box(0, 0.02, 0, 0.14, 2.9, 0.14, 0xf0f0ee);
      s.box(0, 2.9, -0.05, 0.16, 0.16, 0.4, 0xe4e4e2);
      for (let k = 0; k < 3; k++) {
        const a = Math.PI / 2 + (k * Math.PI * 2) / 3, dx = Math.cos(a), dy = Math.sin(a);
        const p0 = [-dy * 0.06, 2.98 + dx * 0.06, 0.18], p1 = [dy * 0.06, 2.98 - dx * 0.06, 0.18];
        const p2 = [dx - dy * 0.02, 2.98 + dy + dx * 0.02, 0.18], p3 = [dx + dy * 0.02, 2.98 + dy - dx * 0.02, 0.18];
        s.quad(p1, p3, p2, p0, 0xf4f4f2);
        s.quad(p0, p2, p3, p1, 0xf4f4f2);
      }
      break;
    }
    case "gasplant":
      lot(s, 3, 3, C.paving);
      s.box(-0.35, 0.02, -0.2, 1.8, 0.8, 1.6, 0xb8bcc0, { glow: GLOW_FLATS, top: 0x6a7078 });
      for (const x of [0.95, 1.25]) s.box(x, 0.02, -0.8, 0.22, 2.3, 0.22, 0xd8d8d4, { top: 0xd84a3a });
      s.box(0.9, 0.02, 0.75, 0.6, 0.5, 0.6, 0xc8c8c0);
      break;
    case "university":
      lot(s, 4, 3, C.paving);
      s.box(0, 0.02, -0.95, 2.6, 0.9, 0.9, 0xc87a5a, { glow: GLOW_FLATS, top: 0x5a4a4a });
      s.box(0, 0.92, -0.95, 0.5, 0.9, 0.5, 0xc87a5a);
      for (const x of [-1.6, 1.6]) s.box(x, 0.02, 0.3, 0.7, 0.6, 1.9, 0xd8c8b0, { glow: GLOW_FLATS, top: 0x5a4a4a });
      s.box(0, 0.02, 0.5, 1.8, 0.02, 1.3, 0x7aa860);
      break;
    case "theatre":
      lot(s, 2, 2, C.paving);
      s.box(0, 0.02, -0.15, 1.8, 0.95, 1.5, 0xe8dcc8, { glow: GLOW_HOUSE, top: 0x6a5a5a });
      s.gable(0, 0.97, -0.15, 1.9, 1.6, 0.3, 0x8a3a3a);
      s.box(0, 0.62, 0.72, 1.7, 0.18, 0.2, 0xffd070, { glow: GLOW_LIGHT });
      break;
    case "cinema":
      lot(s, 2, 2, C.paving);
      s.box(0, 0.02, -0.1, 1.8, 0.85, 1.6, 0x3a3e4a, { top: 0x2a2e36 });
      s.box(0, 0.87, 0.6, 1.2, 0.35, 0.08, 0xff6a8a, { glow: GLOW_LIGHT });
      break;
    case "stadium":
      lot(s, 5, 4, C.paving);
      s.box(0, 0.02, 0, 3.4, 0.02, 2.4, 0x4a9a4a);
      for (const [x, z, w, d] of [[0, -1.6, 4.6, 0.7], [0, 1.6, 4.6, 0.7], [-2.15, 0, 0.6, 2.5], [2.15, 0, 0.6, 2.5]] as const) s.box(x, 0.02, z, w, 0.5, d, 0xd8dce0, { top: 0x5a7ab8 });
      break;
    case "hotel":
      lot(s, 2, 2, C.paving);
      s.box(0, 0.02, -0.1, 1.5, 2.6, 1.3, 0xe8e4dc, { glow: GLOW_FLATS, top: 0x8a8a8a });
      break;
    case "ryokan":
      lot(s, 3, 2, C.paving);
      s.box(-0.3, 0.02, -0.25, 2.2, 0.55, 1.2, 0x8a6a4a, { glow: GLOW_HOUSE });
      s.gable(-0.3, 0.57, -0.25, 2.4, 1.4, 0.35, 0x4a4e5a);
      break;
    case "onsen":
      lot(s, 2, 2, C.paving);
      s.box(-0.45, 0.02, -0.35, 0.95, 0.55, 1.2, 0x8a6a4a, { glow: GLOW_HOUSE });
      s.gable(-0.45, 0.57, -0.35, 1.15, 1.4, 0.3, 0x4a4e5a, true);
      s.box(0.5, 0.02, -0.05, 0.7, 0.05, 1.1, 0x6ac0c8);
      break;
    case "reserve":
      lot(s, 4, 4, 0x7aa860);
      s.box(0.6, 0.02, 0.4, 1.6, 0.02, 1.4, 0x4a8ab8);
      if (detail) for (const [x, z] of [[-1.3, -1.2], [-0.8, -1.5], [-1.5, -0.4], [-1.1, 0.6], [0.4, -1.4], [1.3, -1.1]] as const) smallTree(s, x, z);
      s.box(-0.6, 0.02, 0.9, 0.5, 0.35, 0.4, 0x8a6a4a);
      break;
    case "campsite":
      lot(s, 2, 2, 0x86a86a);
      for (const [x, z, col] of [[-0.5, -0.5, 0xe86a3a], [0.5, -0.45, 0x3a8ad8], [-0.45, 0.45, 0xf0c030]] as const) s.pyramid(x, 0.02, z, 0.6, 0.55, 0.45, col);
      s.box(0.35, 0.02, 0.35, 0.2, 0.12, 0.2, 0xffa040, { glow: GLOW_LIGHT });
      break;
    case "floodwall":
      lot(s, 1, 1, C.paving);
      s.box(0, 0.02, -0.15, 0.98, 0.42, 0.22, 0xc8c8c0, { top: 0xd8d8d0 });
      break;
    case "carpark":
      lot(s, 2, 2, 0x5a5e64);
      for (const x of [-0.55, -0.2, 0.15, 0.5]) s.box(x, 0.025, 0.3, 0.02, 0.005, 0.5, 0xf4f4f0);
      if (detail) for (const [x, c] of [[-0.38, 0xd84a3a], [0.33, 0x2a64c8]] as [number, number][]) s.box(x, 0.03, 0.3, 0.22, 0.12, 0.4, c);
      break;
    case "port":
      lot(s, 4, 3, C.paving);
      for (const [x, z, c] of [[-1.2, 0.4, 0xd84a3a], [-0.6, 0.4, 0x3a7ad8], [0, 0.4, 0xf0c030], [-1.2, -0.4, 0x3a9a5a], [-0.6, -0.4, 0xd84a3a]] as [number, number, number][]) s.box(x, 0.02, z, 0.5, 0.25, 0.25, c);
      for (const x of [0.8, 1.4]) {
        s.box(x, 0.02, 1.0, 0.08, 1.1, 0.08, 0xe8a030);
        s.box(x, 1.1, 0.4, 0.1, 0.1, 1.6, 0xe8a030);
      }
      break;
    case "airport":
      lot(s, 6, 4, 0x8a9a7a);
      s.box(0, 0.02, 0.8, 5.8, 0.02, 0.9, 0x4a4e54);
      s.box(-1.6, 0.02, -1.0, 2.2, 0.5, 1.2, 0xdfe6ea, { glow: GLOW_FLATS });
      s.box(1.8, 0.02, -1.2, 0.4, 1.4, 0.4, 0xe8e8e8);
      s.box(1.8, 1.42, -1.2, 0.6, 0.3, 0.6, 0x6a9ac8, { glow: GLOW_LIGHT });
      break;
    case "shrine":
      lot(s, 2, 2, 0xd8d0b8);
      s.box(0, 0.02, -0.3, 0.8, 0.32, 0.6, 0xf2ead8, { glow: GLOW_HOUSE });
      s.gable(0, 0.34, -0.3, 1.0, 0.8, 0.24, 0x3a3a40);
      for (const x of [-0.3, 0.3]) s.box(x, 0.02, 0.6, 0.06, 0.5, 0.06, 0xd8402c);
      s.box(0, 0.52, 0.6, 0.8, 0.06, 0.08, 0xd8402c);
      if (detail) smallTree(s, 0.7, 0.6);
      break;
    case "nightmarket":
      lot(s, 3, 2, C.paving);
      for (const x of [-1, 0, 1]) {
        s.box(x, 0.02, -0.1, 0.8, 0.3, 0.6, [0xd8402c, 0xf0c030, 0x3a7ad8][x + 1], { glow: GLOW_LIGHT });
        s.gable(x, 0.32, -0.1, 0.9, 0.8, 0.14, 0xf6efe0);
      }
      break;
    case "telecom":
      lot(s, 1, 1, C.paving);
      s.box(0, 0.02, 0.2, 0.4, 0.25, 0.3, 0xd8dce2, { glow: GLOW_HOUSE, top: 0x8a929c });
      s.cylinder(0, 0.02, -0.15, 0.05, 0.025, 1.2, 4, 0xc8ccd4, { cap: false });
      s.box(0, 1.0, -0.15, 0.18, 0.06, 0.06, 0xe8ecf0);
      s.box(0, 1.22, -0.15, 0.05, 0.05, 0.05, 0xff3030, { glow: GLOW_LIGHT });
      break;
    default: // plaza
      lot(s, 2, 2, C.plaza);
      s.cylinder(0, 0.02, 0, 0.35, 0.35, 0.06, 12, C.stone, { top: C.water });
      if (detail) for (const [x, z] of [[-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7]]) smallTree(s, x, z);
      lamp(s, 0.5, 0);
  }
  return s;
}

const SERVICE_KINDS = new Set<BuildingKind>(["school", "clinic", "fire", "police", "library", "power", "water", "recycling", "station", "busstop", "plaza", "pier", "harbour", "tvtower", "temple", "telecom", "shrine", "nightmarket", "port", "airport", "tramstop", "subway", "monorail", "cablecar", "carpark", "wind", "gasplant", "floodwall", "onsen", "reserve", "campsite", "university", "theatre", "cinema", "stadium", "hotel", "ryokan"]);

/** Build the model for one kind and variant. For "myhouse" the variant is the level (1 to 4). */
/** Looks the classic models have per kind; newer variants (phase 4, N1, anime look only) reuse these. */
const CLASSIC_VARIANTS: Partial<Record<BuildingKind, number>> = { house: 4, apartment: 3, office: 4, park: 2 };

/** The classic model a variant uses (the same number, or an older look for phase-4 variants; shops have one). */
export function classicVariant(kind: BuildingKind, variant: number): number {
  if (kind === "myhouse") return variant;
  const n = CLASSIC_VARIANTS[kind];
  return n ? variant % n : 0;
}

export function buildModel(kind: BuildingKind, variant: number, detail: boolean): Shape {
  variant = classicVariant(kind, variant);
  switch (kind) {
    case "house":
      return house(variant, detail);
    case "apartment":
      return apartment(variant, detail);
    case "office":
      return office(variant, detail);
    case "bank":
      return bank(detail);
    case "museum":
      return museum(detail);
    case "park":
      return park(variant, detail);
    case "myhouse":
      return myHouse(variant, detail);
    default:
      return SERVICE_KINDS.has(kind) ? service(kind, detail) : shop(kind, detail);
  }
}
