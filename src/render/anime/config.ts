// Tunables for the anime-style prototype district: light by time of day, ink outlines, camera, shadows, colours.
import type { Quality } from "../../game/config";

/** Ink outline: warm dark plum, not black, about one pixel wide. */
export const OUTLINE = { colour: 0x3b2c38, widthPx: 1.1, fadeStart: 50, fadeEnd: 220 };

/** Toon light bands (shadow side, side, lit side), 0..255. */
export const TOON_BANDS = [160, 212, 255];

/** Colour saturation boost applied to every cel-shaded surface (1 = none). */
export const SATURATION = 1.18;

export interface LightKey {
  hour: number;
  skyTop: number;
  skyHorizon: number;
  /** Lit side of the clouds, and their shaded underside. */
  cloud: number;
  cloudShade: number;
  fog: number;
  sun: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  /** 0 = signs and windows only lightly lit (day), 1 = fully glowing (dusk and night). */
  glow: number;
  exposure: number;
  /** Sun (or moon) elevation and azimuth in degrees. Azimuth 0 = from +z (behind the camera), 90 = from +x. */
  elevation: number;
  azimuth: number;
  /** Colour saturation of cel-shaded surfaces (1 = as modelled). */
  sat: number;
  /** 0..1: lift colours towards a soft cream, for the gentle daytime palette. */
  soft: number;
  /** Haze: linear fog start and end distance. */
  fogNear: number;
  fogFar: number;
}

/** Round-2 look (dusk and night): Cedric approved it, keep these values. */
const R2 = { sat: 1.18, soft: 0, fogNear: 70, fogFar: 360 };

const night = { ...R2, skyTop: 0x0c1840, skyHorizon: 0x2e4488, cloud: 0x46549a, cloudShade: 0x1e2850, fog: 0x2a3a70, sun: 0xa8bcff, sunIntensity: 0.75, hemiSky: 0x7484c8, hemiGround: 0x30304a, hemiIntensity: 1.0, glow: 1, exposure: 1.1, elevation: 42, azimuth: 30 };
// Daytime (round 3): softer Shinkai palette. Gentler saturation, colours lifted towards cream, a less
// electric zenith, and a pale haze that starts nearer so the distance melts into the sky.
const day = { sat: 1.0, soft: 1, fogNear: 60, fogFar: 320, skyTop: 0x3d80dc, skyHorizon: 0xd6e8f2, cloud: 0xffffff, cloudShade: 0xb4c4dc, fog: 0xd4e4ee, sun: 0xffe8c4, sunIntensity: 2.3, hemiSky: 0xd8eaff, hemiGround: 0xd0b890, hemiIntensity: 1.3, glow: 0, exposure: 1.0, elevation: 50, azimuth: 35 };

/** Keyframes through the day; light is interpolated between them. */
export const LIGHT_KEYS: LightKey[] = [
  { hour: 0, ...night },
  { hour: 4.8, ...night },
  { hour: 6.0, sat: 1.05, soft: 0.5, fogNear: 50, fogFar: 330, skyTop: 0x4a6ab8, skyHorizon: 0xffbca8, cloud: 0xffd4c8, cloudShade: 0x8a7aa8, fog: 0xe8c4c8, sun: 0xffc0a0, sunIntensity: 1.5, hemiSky: 0xd8d0f0, hemiGround: 0x907c80, hemiIntensity: 1.15, glow: 0.4, exposure: 1.05, elevation: 10, azimuth: 100 },
  { hour: 7.6, ...day, azimuth: 75, elevation: 36 },
  { hour: 12.5, ...day },
  { hour: 15.5, ...day, sun: 0xffe0b0, azimuth: -25, elevation: 40, skyHorizon: 0xdae6ee },
  { hour: 17.2, ...R2, skyTop: 0x2c6ad0, skyHorizon: 0xffd8a4, cloud: 0xfff0d8, cloudShade: 0xc0a8c0, fog: 0xf2d8b8, sun: 0xffc07a, sunIntensity: 2.3, hemiSky: 0xffe0c8, hemiGround: 0xb89070, hemiIntensity: 1.2, glow: 0.25, exposure: 1.02, elevation: 22, azimuth: -55 },
  { hour: 18.2, ...R2, skyTop: 0x283c98, skyHorizon: 0xff8a58, cloud: 0xffb488, cloudShade: 0x8a5a9a, fog: 0xd0a0b8, sun: 0xff9a50, sunIntensity: 1.7, hemiSky: 0xb4a8f0, hemiGround: 0x8c7090, hemiIntensity: 1.2, glow: 1, exposure: 1.08, elevation: 11, azimuth: -60 },
  { hour: 19.6, ...night },
  { hour: 24, ...night },
];

export const FOG = { near: 70, far: 360 };

/** Size of the prototype district in tiles. The detailed core sits inside a simpler surrounding town. */
export const DISTRICT = { x0: -10, x1: 58, z0: -10, z1: 46, coreX0: 0, coreX1: 47, coreZ0: -8, coreZ1: 35, seed: 4242 };

/** Where the preview opens: the shopping street meets the avenue, close enough for the shop signs to read.
 *  About 15 degrees above the ground, so the top fifth of the screen is sky. */
export const PREVIEW_CAMERA = { target: [26.5, 0, 14] as [number, number, number], offset: [8, 4.3, 13.5] as [number, number, number] };

/** Sun shadows are drawn for clock times this many hours apart (0.0125 h: about 0.25 degrees of sun, 0.75 s at 1x)
 *  and cross-faded in between, so edges slide instead of jumping. Each shadow map is redrawn once per step. */
export const SHADOW_HOUR_STEP = 0.0125;

/** Round 5: after sunset the light swings about 90 degrees across the sky (sunset 18.2 h to the night light at
 *  19.6 h), so long shadows swept across the town several texels per step and the cross-fade showed them in two
 *  places at once: the dusk flicker. Over that swing the cast shadows stay where they were at sunset and fade out
 *  (from `from` over `fade` hours), then fade back in already pointing the night way (ending at `to`).
 *  The light itself (colours, wall shading, sky, windows) is not changed. */
export const SHADOW_DUSK_HOLD = { from: 18.2, to: 19.6, fade: 0.25 };

/** The shadow area is re-centred on the camera target once the target is this far from its centre. */
export const SHADOW_RECENTRE = 4;

/** Shadow edge filter: a taps x taps grid of hardware-filtered lookups, `spacing` shadow texels apart.
 *  Round 3: 2 taps, 1 texel (a hard edge about 2 texels wide). */
export const SHADOW_FILTER = { taps: 2, spacing: 1 };

/** Sun shadows per quality: map size, half-width of the area around the camera target that gets shadows,
 *  and the camera distance beyond which nothing casts (zoomed out the shadow pass would cost about 220k triangles). */
export const PREVIEW_SHADOWS: Record<Quality, { mapSize: number; extent: number; maxDistance: number } | null> = {
  low: null,
  balanced: { mapSize: 2048, extent: 26, maxDistance: 30 },
  high: { mapSize: 4096, extent: 40, maxDistance: Infinity },
};

/** Full anime city (phase 2): the same stable shadows over a wider area, so the default city view (camera about
 *  85 tiles from its target) still gets them. Texels are 0.039 tiles on Balanced (prototype: 0.025). */
export const CITY_SHADOWS: Record<Quality, { mapSize: number; extent: number; maxDistance: number } | null> = {
  low: null,
  balanced: { mapSize: 2048, extent: 40, maxDistance: 140 },
  high: { mapSize: 4096, extent: 60, maxDistance: Infinity },
};

/** Fake bloom: halo size multiplier and strength at full glow. */
export const HALO = { strength: 0.85 };
