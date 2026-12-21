// Tunables for the anime-style prototype district: light by time of day, ink outlines, colours.

/** Ink outline: warm dark plum, not black, about one pixel wide. */
export const OUTLINE = { colour: 0x3b2c38, widthPx: 1.15, fadeStart: 70, fadeEnd: 260 };

/** Toon light bands (shadow side, side, lit side), 0..255. */
export const TOON_BANDS = [150, 205, 255];

export interface LightKey {
  hour: number;
  skyTop: number;
  skyHorizon: number;
  cloud: number;
  fog: number;
  sun: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  /** 0 = signs and windows only lightly lit (day), 1 = fully glowing (night). */
  glow: number;
  exposure: number;
  /** Sun (or moon) elevation and azimuth in degrees. Azimuth 0 = from +z (south, behind the camera), 90 = from +x. */
  elevation: number;
  azimuth: number;
}

const night = { skyTop: 0x101a3e, skyHorizon: 0x34437a, cloud: 0x3e4c80, fog: 0x2a3462, sun: 0xa8bcff, sunIntensity: 0.7, hemiSky: 0x7484c4, hemiGround: 0x30304a, hemiIntensity: 1.0, glow: 1, exposure: 1.1, elevation: 42, azimuth: 30 };
const day = { skyTop: 0x3f95ea, skyHorizon: 0xc4e6f6, cloud: 0xffffff, fog: 0xd2e8f2, sun: 0xfff3e0, sunIntensity: 2.1, hemiSky: 0xe4f2ff, hemiGround: 0xc8b48e, hemiIntensity: 1.35, glow: 0, exposure: 1.0, elevation: 52, azimuth: 25 };

/** Keyframes through the day; light is interpolated between them. */
export const LIGHT_KEYS: LightKey[] = [
  { hour: 0, ...night },
  { hour: 4.8, ...night },
  { hour: 6.0, skyTop: 0x5470b0, skyHorizon: 0xffc6b4, cloud: 0xffd8d0, fog: 0xe8c8c8, sun: 0xffc8a8, sunIntensity: 1.4, hemiSky: 0xd8d0f0, hemiGround: 0x907c80, hemiIntensity: 1.15, glow: 0.35, exposure: 1.05, elevation: 10, azimuth: 100 },
  { hour: 7.6, ...day, azimuth: 70, elevation: 38 },
  { hour: 12.5, ...day },
  { hour: 16.2, ...day, azimuth: -20, elevation: 36 },
  { hour: 17.3, skyTop: 0x5a8ad0, skyHorizon: 0xffd2a0, cloud: 0xffe4c4, fog: 0xf2d4b4, sun: 0xffc488, sunIntensity: 2.0, hemiSky: 0xffe2cc, hemiGround: 0xb09070, hemiIntensity: 1.2, glow: 0.15, exposure: 1.0, elevation: 20, azimuth: -55 },
  { hour: 18.3, skyTop: 0x4a4c94, skyHorizon: 0xff9c7c, cloud: 0xffb0a4, fog: 0xc8a0b8, sun: 0xffa060, sunIntensity: 1.45, hemiSky: 0xb8b0ee, hemiGround: 0x8c7890, hemiIntensity: 1.2, glow: 0.85, exposure: 1.08, elevation: 10, azimuth: -60 },
  { hour: 19.6, ...night },
  { hour: 24, ...night },
];

export const FOG = { near: 110, far: 420 };

/** Size of the prototype district in tiles. The detailed core sits inside a simpler surrounding town. */
export const DISTRICT = { x0: -10, x1: 58, z0: -10, z1: 46, coreX0: 0, coreX1: 47, coreZ0: 0, coreZ1: 35, seed: 4242 };
