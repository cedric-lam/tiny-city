// Colours, sizes, distances and quality presets for the view.
import type { Quality } from "../game/config";

export const WINDOWS = {
  warm: 0xffb45a,
  glassDay: 0x6f8fa8,
  /** Window cell size in world units: [width, floor height]. */
  house: [0.2, 0.24] as [number, number],
  flats: [0.18, 0.22] as [number, number],
  office: [0.14, 0.2] as [number, number],
};

export const QUALITY: Record<Quality, { pixelRatio: number; shadows: boolean; nearBuildings: number; nearTrees: number; walkerRange: number; carRange: number; propRange: number }> = {
  low: { pixelRatio: 1, shadows: false, nearBuildings: 40, nearTrees: 28, walkerRange: 45, carRange: 90, propRange: 60 },
  balanced: { pixelRatio: 1.25, shadows: false, nearBuildings: 55, nearTrees: 40, walkerRange: 50, carRange: 110, propRange: 85 },
  high: { pixelRatio: 2, shadows: true, nearBuildings: 110, nearTrees: 70, walkerRange: 100, carRange: 200, propRange: 140 },
};

export const CAMERA = {
  fov: 45,
  near: 0.2,
  far: 1600,
  minDistance: 3,
  maxDistance: 320,
  start: { target: [150, 0, 112] as [number, number, number], offset: [38, 46, 58] as [number, number, number] },
  minPolar: 0.12,
  maxPolar: 1.32,
  /** Keyboard pan speed in world units per second at distance 100. */
  keyPan: 60,
  keyRotate: 1.6,
};

/** Sky, fog and light colours at noon and at midnight. Night is deep and blue, never black. */
export const SKY = {
  day: { sky: 0x8fb8d8, fog: 0xa8c4d8, hemiSky: 0xcfe6ff, hemiGround: 0x5a6b48, hemi: 1.1, sun: 2.4, sunColor: 0xfff1d6 },
  dusk: { sky: 0x3a3a5e, fog: 0x4a4560, hemiSky: 0x8a7aa8, hemiGround: 0x3a3040, hemi: 0.6, sun: 0.9, sunColor: 0xffa070 },
  night: { sky: 0x0a1020, fog: 0x0c1426, hemiSky: 0x3a4f80, hemiGround: 0x1a2030, hemi: 0.75, sun: 0.45, sunColor: 0x9db6ff },
  fogNear: 140,
  fogFar: 620,
};

export const TERRAIN_COLOURS = {
  grass: 0x5a9a48,
  grassDark: 0x467d3a,
  beach: 0xd8c690,
  wetSand: 0xa89a70,
  riverBed: 0x3b4a3a,
  seaBed: 0x2a3d4a,
  rock: 0x7a7468,
  mountainGrass: 0x4f6e3e,
  snow: 0xe8edf2,
  /** Ground tint per district, mixed in lightly so districts read on the map. */
  districts: [0x5f9450, 0x6f9650, 0x55985c, 0x649460, 0x4e9446, 0x6c9658, 0x529a50, 0x649c4c, 0x5a985e],
};

export const WATER = { day: 0x2f6f8f, night: 0x0d2235, opacity: 0.88 };

export const ROAD_COLOURS = {
  asphalt: 0x3a3e45,
  sidewalk: 0x9a9890,
  curb: 0xb5b2a8,
  line: 0xe8d070,
  dash: 0xdedede,
  bridgeDeck: 0x6a6660,
  bridgeRail: 0x8c8a84,
  pillar: 0x7a766e,
  lampPole: 0x30343a,
  lampLight: 0xffd28a,
};

export const LAMP = { every: 3, poolRadius: 0.9, poolOpacity: 0.5, height: 0.42 };
