// The anime light, shared by the prototype district and the full city: sun and sky light following the clock,
// the painted sky dome, distant ridgelines, the field plain, fog, halo strength, and the stable sun shadows
// (round 4: two shadow-only lights holding maps for neighbouring clock steps, cross-faded in the shader;
// round 5: held and faded over the after-sunset light swing). One implementation, so shadow fixes and their
// motion measurements apply to both scenes.
import * as THREE from "three";
import { FOG, HALO, LIGHT_KEYS, SHADOW_DUSK_HOLD, SHADOW_HOUR_STEP, SHADOW_RECENTRE, type LightKey } from "./config";
import { HOURS_GLSL, outlineUniforms, syncOutline, toonUniforms, useBlendedSun, useStableShadows } from "./toon";
import { glowTexture } from "../textures";

const COLOUR_KEYS = ["skyTop", "skyHorizon", "cloud", "cloudShade", "fog", "sun", "hemiSky", "hemiGround"] as const;
const NUMBER_KEYS = ["sunIntensity", "hemiIntensity", "glow", "exposure", "elevation", "azimuth", "sat", "soft", "fogNear", "fogFar"] as const;

export type Light = Record<(typeof COLOUR_KEYS)[number], THREE.Color> & Record<(typeof NUMBER_KEYS)[number], number>;

const ca = new THREE.Color();
const cb = new THREE.Color();

export function lightAt(hour: number, out: Light): Light {
  let i = 0;
  while (i < LIGHT_KEYS.length - 2 && LIGHT_KEYS[i + 1].hour <= hour) i++;
  const a: LightKey = LIGHT_KEYS[i];
  const b: LightKey = LIGHT_KEYS[i + 1];
  const t = THREE.MathUtils.clamp((hour - a.hour) / (b.hour - a.hour), 0, 1);
  const s = t * t * (3 - 2 * t);
  for (const k of COLOUR_KEYS) out[k].copy(ca.set(a[k])).lerp(cb.set(b[k]), s);
  for (const k of NUMBER_KEYS) out[k] = a[k] + (b[k] - a[k]) * s;
  return out;
}

const SKY_VERTEX = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Painted sky: deep zenith, bright hazy horizon, a wide warm glow around the sun, and big soft cumulus
// clouds lit from the sun side with cool shaded undersides.
const SKY_FRAGMENT = `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uCloud;
uniform vec3 uCloudShade;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uGlow;
varying vec3 vDir;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return vn(p) * 0.5 + vn(p * 2.03) * 0.27 + vn(p * 4.1) * 0.15 + vn(p * 8.3) * 0.08; }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uTop, pow(smoothstep(-0.02, 0.75, h), 0.7));
  col = mix(col, uHorizon * 0.92, smoothstep(0.02, -0.2, h));
  float s = max(dot(d, uSunDir), 0.0);
  col += uSun * (pow(s, 600.0) * 1.5 + pow(s, 24.0) * 0.35 + pow(s, 4.0) * (0.12 + uGlow * 0.25));
  // Clouds on a curved layer; denser towards the horizon, like towering summer cumulus.
  vec2 p = d.xz / (h + 0.22) * 1.1 + vec2(uTime * 0.006, uTime * 0.002);
  float n = fbm(p);
  // The default camera only sees the lowest part of the sky, so clouds start just above the hills.
  float band = smoothstep(0.0, 0.025, h) * (0.65 + 0.35 * smoothstep(0.6, 0.1, h));
  float dens = smoothstep(0.44 + h * 0.15, 0.6 + h * 0.15, n) * band;
  // A bank of towering cumulus along the horizon in every direction: flat bases, tops thinning with height.
  float az = atan(d.x, d.z);
  float nb = fbm(vec2(az * 5.0 + uTime * 0.004, h * 7.0));
  float bank = smoothstep(0.42, 0.52, nb - h * 1.6) * smoothstep(0.0, 0.015, h);
  dens = max(dens, bank);
  n = max(n, nb);
  vec2 toSun = normalize(uSunDir.xz + 1e-4) * 0.12;
  float lit = clamp((n - fbm(p + toSun)) * 6.0 + 0.55, 0.0, 1.0);
  vec3 cloud = mix(uCloudShade, uCloud, lit);
  cloud += uSun * pow(s, 8.0) * 0.5 * (1.0 - dens);
  col = mix(col, cloud, dens * 0.95);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const HALO_VERTEX = `
attribute float aSize;
attribute vec3 aColor;
attribute vec3 aHours;
uniform float uScale;
uniform float uHour;
uniform float uDow;
varying vec3 vColor;
${HOURS_GLSL}
void main() {
  vColor = aColor * tcLit(aHours, uHour, uDow);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(aSize * uScale / -mv.z, 0.0, 160.0);
  gl_Position = projectionMatrix * mv;
}`;

const HALO_FRAGMENT = `
uniform sampler2D uMap;
uniform float uStrength;
varying vec3 vColor;
void main() {
  float a = texture2D(uMap, gl_PointCoord).a;
  gl_FragColor = vec4(vColor * a * uStrength, 1.0);
}`;


// Distant ridgelines in three layers. Each layer fades further into the haze colour, and the lower part of every
// ridge is mistier than the top, like valley mist in a Shinkai background. Lit by the same sky as the town.
const RIDGE_VERTEX = `
attribute vec3 aCol;
attribute vec2 aHaze;
varying vec3 vCol;
varying vec2 vHaze;
void main() {
  vCol = aCol;
  vHaze = aHaze;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const RIDGE_FRAGMENT = `
uniform vec3 uHaze;
uniform vec3 uLight;
varying vec3 vCol;
varying vec2 vHaze;
void main() {
  // vHaze.x: how far this layer sits in the haze; vHaze.y: 0 at the foot of the ridge, 1 at the crest.
  float mist = mix(0.35, 0.0, smoothstep(0.0, 0.7, vHaze.y));
  vec3 col = mix(vCol * uLight, uHaze, clamp(vHaze.x + mist, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Ridgelines around (cx, cz): layer radius, crest height range, base colour, haze. */
// Kept low (1 to 3 degrees above the horizon from the default camera) so the sky and its cloud bank stay in view.
const RIDGES = [
  { radius: 185, low: 1.5, high: 6, colour: 0x5f8a6a, haze: 0.38, seed: 1.7 },
  { radius: 290, low: 3, high: 11, colour: 0x5e7e84, haze: 0.56, seed: 4.1 },
  { radius: 430, low: 4, high: 21, colour: 0x6a7e9a, haze: 0.72, seed: 8.3 },
];

function ridgeGeometry(cx: number, cz: number, scale = 1): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], haze: number[] = [], idx: number[] = [];
  const c = new THREE.Color();
  const N = 160;
  for (const L of RIDGES) {
    c.set(L.colour);
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      // Smooth, repeatable crest from a few sine waves (no randomness needed).
      // Folded sines give pointed crests and rounded valleys, like a mountain range.
      const fold = (k: number, ph: number) => 1 - Math.abs(Math.sin(a * k + ph));
      const n = 0.15 + 0.5 * fold(2.5, L.seed) ** 2 + 0.25 * fold(6, L.seed * 2.1) ** 1.5 + 0.1 * fold(15, L.seed * 3.7);
      const h = (L.low + (L.high - L.low) * THREE.MathUtils.clamp(n, 0, 1)) * Math.sqrt(scale);
      const x = cx + Math.cos(a) * L.radius * scale, z = cz + Math.sin(a) * L.radius * scale;
      pos.push(x, -6, z, x, h, z);
      col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      haze.push(L.haze, 0, L.haze, 1);
      if (i < N) {
        const k = base + i * 2;
        idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aCol", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aHaze", new THREE.Float32BufferAttribute(haze, 2));
  g.setIndex(idx);
  return g;
}

/** Farm fields on the plain around the town: a patchwork of plots with pale paths between them. It fades to a
 *  single colour in the distance (no shimmering lines), and the haze does the rest. */
export function fieldGround(material: THREE.MeshToonMaterial): void {
  material.onBeforeCompile = (shader) => {
    useStableShadows(shader);
    useBlendedSun(shader);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vField;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvField = (modelMatrix * vec4(position, 1.0)).xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vField;\nfloat fHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
{
  // Plots of 7 x 5 units in a grid turned a little off the town grid; every other row is shifted.
  vec2 q = mat2(0.96, -0.28, 0.28, 0.96) * vField;
  vec2 cell = vec2(7.0, 5.0);
  q.x += step(1.0, mod(floor(q.y / cell.y), 2.0)) * 3.1;
  vec2 id = floor(q / cell);
  vec2 f = fract(q / cell);
  float h = fHash(id);
  vec3 plot = h < 0.35 ? vec3(0.62, 0.72, 0.47) : h < 0.6 ? vec3(0.55, 0.67, 0.44) : h < 0.78 ? vec3(0.7, 0.74, 0.5) : h < 0.9 ? vec3(0.76, 0.72, 0.52) : vec3(0.5, 0.6, 0.42);
  // Furrows inside some plots.
  plot *= 1.0 - 0.05 * step(0.5, fHash(id + 7.0)) * step(0.5, fract(f.x * 9.0));
  // Paths between plots, anti-aliased by screen size and faded out with distance.
  vec2 w = fwidth(q / cell);
  vec2 e = smoothstep(vec2(0.035) + w, vec2(0.035), min(f, 1.0 - f));
  float path = max(e.x, e.y);
  float far = smoothstep(120.0, 320.0, length(vViewPosition));
  vec3 fields = mix(plot, vec3(0.78, 0.76, 0.62), path * 0.8);
  diffuseColor.rgb = mix(fields, vec3(0.6, 0.69, 0.47), far);
}`,
      );
  };
  material.customProgramCacheKey = () => "tiny-city-fields";
}
const ORIGIN = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Soft additive light halos (fake bloom): one point per lamp, sign or lit window. Attributes aSize, aColor. */
export function createHaloMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: glowTexture() }, uScale: { value: 500 }, uStrength: { value: 0 }, uHour: toonUniforms.uHour, uDow: toonUniforms.uDow },
    vertexShader: HALO_VERTEX,
    fragmentShader: HALO_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Halo points from flat x, y, z, size, colour entries. */
export function haloGeometry(glows: number[], hours?: number[]): THREE.BufferGeometry {
  const n = glows.length / 5;
  const hp = new Float32Array(n * 3);
  const hs = new Float32Array(n);
  const hc = new Float32Array(n * 3);
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    hp.set([glows[i * 5], glows[i * 5 + 1], glows[i * 5 + 2]], i * 3);
    hs[i] = glows[i * 5 + 3];
    col.set(glows[i * 5 + 4]);
    hc.set([col.r, col.g, col.b], i * 3);
  }
  const hg = new THREE.BufferGeometry();
  hg.setAttribute("position", new THREE.BufferAttribute(hp, 3));
  hg.setAttribute("aSize", new THREE.BufferAttribute(hs, 1));
  hg.setAttribute("aColor", new THREE.BufferAttribute(hc, 3));
  if (hours && hours.length === n * 3) hg.setAttribute("aHours", new THREE.BufferAttribute(new Float32Array(hours), 3));
  return hg;
}

export interface ShadowBudget {
  mapSize: number;
  /** Half-width of the shadow area around the camera target. */
  extent: number;
  /** Camera distance beyond which nothing casts. */
  maxDistance: number;
}

/** Weather and season amounts the full city passes in (game/calendar.ts WorldLook). */
export interface WeatherLook {
  cloud: number;
  rain: number;
  snow: number;
  autumn: number;
  winter: number;
  snowCover: number;
  /** Phase 4, V1: storm (darker sky, lightning) and heatwave (warm haze); missing means none. */
  storm?: number;
  heat?: number;
  aurora?: number;
  /** Phase 5, AD: blossom weeks, rainy season, wet streets, summer and leaf fall; missing means none. */
  blossom?: number;
  tsuyu?: number;
  wet?: number;
  summer?: number;
  leafFall?: number;
}

/**
 * Phase 5, AD: seasonal grading of a light, by day (`day` 1) fading out at night (0). Pink-cream haze in the blossom
 * weeks; the rainy season cool, green-grey and close; summer a deeper sky and stronger colour; autumn a golden sun
 * and warm haze; winter cool and a little paler, with snow lifting the light from below. Pure (for tests).
 */
export function seasonGrade(L: Light, w: WeatherLook, day: number, tmp = new THREE.Color()): void {
  const b = (w.blossom ?? 0) * day, ts = w.tsuyu ?? 0, su = (w.summer ?? 0) * day * (1 - w.cloud), au = w.autumn * day, wi = w.winter * day;
  if (b > 0.01) {
    tmp.setRGB(1.0, 0.88, 0.9);
    L.fog.lerp(tmp, b * 0.14);
    L.skyHorizon.lerp(tmp, b * 0.12);
    L.sat *= 1 + 0.04 * b;
  }
  if (ts > 0.01) {
    tmp.setRGB(0.6, 0.68, 0.68).multiplyScalar(0.55 + 0.45 * day);
    L.fog.lerp(tmp, ts * 0.22);
    L.skyHorizon.lerp(tmp, ts * 0.15);
    L.sun.lerp(tmp.setRGB(0.86, 0.92, 1.0), ts * 0.2);
    L.sunIntensity *= 1 - 0.1 * ts;
    L.fogNear *= 1 - 0.15 * ts;
    L.fogFar *= 1 - 0.1 * ts;
  }
  if (su > 0.01) {
    L.skyTop.lerp(tmp.setRGB(0.28, 0.52, 0.9), su * 0.12);
    L.sat *= 1 + 0.05 * su;
  }
  if (au > 0.01) {
    L.sun.lerp(tmp.setRGB(1.0, 0.8, 0.58), au * 0.14);
    L.fog.lerp(tmp.setRGB(0.95, 0.87, 0.78), au * 0.08);
  }
  if (wi > 0.01) {
    tmp.setRGB(0.8, 0.87, 0.97);
    L.skyTop.lerp(tmp, wi * 0.1);
    L.fog.lerp(tmp, wi * 0.12);
    L.sun.lerp(tmp.setRGB(0.96, 0.97, 1.0), wi * 0.12);
    L.sat *= 1 - 0.08 * wi;
  }
  if (w.snowCover > 0.01) L.hemiGround.lerp(tmp.setRGB(0.92, 0.94, 1.0), w.snowCover * 0.45 * (0.4 + 0.6 * day));
}

export interface AtmosphereOptions {
  /** Centre of the ridgelines and the field plain. */
  centre: [number, number];
  /** Ridgeline radius multiplier (1 = prototype district). */
  ridgeScale: number;
  /** Field plain under everything (the prototype has no terrain of its own). */
  fieldPlain: boolean;
  /** Shadow cameras only see this layer (the full city keeps its casters on their own layer). */
  casterLayer?: number;
}

export class AnimeAtmosphere {
  readonly hemi = new THREE.HemisphereLight();
  /** Lights the scene; no shadow map of its own. */
  readonly sun = new THREE.DirectionalLight();
  /** Shadow-only lights (intensity 0): shadow maps for two neighbouring sun steps, cross-faded in the shader. */
  readonly shadowLights = [new THREE.DirectionalLight(0xffffff, 0), new THREE.DirectionalLight(0xffffff, 0)];
  /** Sun step each shadow light currently holds, and its shadow-area centre. */
  held = [NaN, NaN];
  readonly focus = [new THREE.Vector3(), new THREE.Vector3()];
  /** Day shadows (Cedric's fallback switch): false = no cast shadows by day, cel shade tones only; dusk unchanged. */
  dayShadows = true;
  /** Hours between shadow steps (a field so checks can compare without a rebuild). */
  hourStep = SHADOW_HOUR_STEP;
  /** Camera distance beyond which nothing casts (from the quality's shadow budget). */
  shadowFar = Infinity;
  castersOn = true;
  /** Called when casting switches on or off (zoomed out, or day shadows off). */
  onCasters: (on: boolean) => void = () => {};
  readonly light: Light;
  readonly outlines: THREE.ShaderMaterial[] = [];
  readonly haloMaterial = createHaloMaterial();
  exposure = 1;
  time = 0;
  /** 0 freezes cloud drift and water ripples (reduce motion setting). */
  timeScale = 1;
  /** Number of shadow-map passes requested on the last update (0, 1 or 2): the shadow cost of that frame. */
  shadowPasses = 0;
  private lightScratch: Light;
  private skyMaterial: THREE.ShaderMaterial;
  private ridgeMaterial: THREE.ShaderMaterial;
  private sky: THREE.Mesh;
  private snapBasis = new THREE.Matrix4();
  private snapRight = new THREE.Vector3();
  private snapUp = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();
  private dir = new THREE.Vector3();

  constructor(readonly scene: THREE.Scene, opts: AtmosphereOptions) {
    const [cx, cz] = opts.centre;
    if (opts.fieldPlain) {
      const groundMat = new THREE.MeshToonMaterial({ color: 0xffffff });
      fieldGround(groundMat);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), groundMat);
      ground.position.set(cx, -0.002, cz);
      ground.receiveShadow = true;
      scene.add(ground);
    }
    this.ridgeMaterial = new THREE.ShaderMaterial({
      uniforms: { uHaze: { value: new THREE.Color() }, uLight: { value: new THREE.Color() } },
      vertexShader: RIDGE_VERTEX,
      fragmentShader: RIDGE_FRAGMENT,
      fog: false,
    });
    const ridges = new THREE.Mesh(ridgeGeometry(cx, cz, opts.ridgeScale), this.ridgeMaterial);
    ridges.renderOrder = -0.5;
    ridges.frustumCulled = false;
    scene.add(ridges);

    this.skyMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color() },
        uHorizon: { value: new THREE.Color() },
        uCloud: { value: new THREE.Color() },
        uCloudShade: { value: new THREE.Color() },
        uSun: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uTime: { value: 0 },
        uGlow: { value: 0 },
      },
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), this.skyMaterial);
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    scene.add(this.sky);

    // Push the lookup out along the surface normal by about two shadow texels (Balanced: 0.025 per texel),
    // so walls and roofs never shadow themselves when the sun is low. Less than that left striped acne
    // on roofs in the afternoon that changed with every sun step.
    for (const l of this.shadowLights) {
      l.shadow.bias = -0.0002;
      l.shadow.normalBias = 0.05;
      l.shadow.autoUpdate = false;
      if (opts.casterLayer !== undefined) l.shadow.camera.layers.set(opts.casterLayer);
      scene.add(l, l.target);
    }
    // Added after the shadow lights: three lists shadow-casting lights first, so the sun is the last one.
    scene.add(this.hemi, this.sun, this.sun.target);
    scene.fog = new THREE.Fog(0xffffff, FOG.near, FOG.far);

    this.light = {} as Light;
    for (const k of COLOUR_KEYS) this.light[k] = new THREE.Color();
    this.lightScratch = {} as Light;
    for (const k of COLOUR_KEYS) this.lightScratch[k] = new THREE.Color();
  }

  setShadowBudget(cfg: ShadowBudget | null): void {
    for (const l of this.shadowLights) l.castShadow = !!cfg;
    this.held = [NaN, NaN];
    if (!cfg) return;
    this.shadowFar = cfg.maxDistance;
    for (const l of this.shadowLights) {
      if (l.shadow.mapSize.x !== cfg.mapSize) {
        l.shadow.mapSize.set(cfg.mapSize, cfg.mapSize);
        l.shadow.map?.dispose();
        (l.shadow as unknown as { map: null }).map = null;
      }
      const sc = l.shadow.camera;
      sc.left = -cfg.extent; sc.right = cfg.extent; sc.top = cfg.extent; sc.bottom = -cfg.extent; sc.near = 1; sc.far = 300;
      sc.updateProjectionMatrix();
    }
  }

  /** Cedric's fallback switch: cast shadows by day on or off (dusk always has them). */
  setDayShadows(on: boolean): void {
    this.dayShadows = on;
    this.held = [NaN, NaN];
  }

  /** Redraw both maps on the next update (the casters changed). */
  invalidateShadows(): void {
    this.held = [NaN, NaN];
  }

  /**
   * Clock time the cast shadows are drawn for, and how strongly they show (SHADOW_DUSK_HOLD): the real time,
   * except during the after-sunset swing, where the shadows hold the sunset (first half) or night (second half)
   * direction and fade out and back in, so they never sweep.
   */
  shadowClock(hour: number): [number, number] {
    const { from, to, fade } = SHADOW_DUSK_HOLD;
    const h = ((hour % 24) + 24) % 24, day = hour - h;
    if (h <= from || h >= to) return [hour, 1];
    const s = (x: number) => x * x * (3 - 2 * x);
    if (h < (from + to) / 2) return [day + from, 1 - s(Math.min(1, (h - from) / fade))];
    return [day + to, s(Math.max(0, 1 - (to - h) / fade))];
  }

  /** Sun direction (towards the sun) at a clock time. */
  sunDirAt(hour: number, out: THREE.Vector3): THREE.Vector3 {
    const L = lightAt(hour, this.lightScratch);
    const el = THREE.MathUtils.degToRad(L.elevation), az = THREE.MathUtils.degToRad(L.azimuth);
    return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  }

  /**
   * Keep the two shadow maps ready for the sun steps either side of `hour`, and return the cross-fade weight of
   * map 1. A map is redrawn only when the step it must hold changes, or when its area is re-centred.
   */
  private updateShadowMaps(hour: number, target: THREE.Vector3, castersOn: boolean): number {
    const hs = this.hourStep;
    const k = Math.floor(hour / hs);
    const t = hour / hs - k;
    this.shadowPasses = 0;
    // A re-centre can wait a frame (the old area still covers the view), so at most one map is redrawn for it
    // per frame and the two passes don't land on the same frame. A map that is empty or holds the wrong step
    // is always redrawn.
    let recentres = this.held.some((h, i) => h !== k + (i === (k & 1) ? 0 : 1)) ? 0 : 1;
    for (const j of [k, k + 1]) {
      const i = j & 1;
      const light = this.shadowLights[i];
      const dir = this.sunDirAt(j * hs, this.tmpDir);
      const f = this.focus[i];
      let dirty = this.held[i] !== j;
      if (Number.isNaN(this.held[i])) f.set(target.x, 0, target.z);
      else if ((dirty || recentres > 0) && Math.hypot(target.x - f.x, target.z - f.z) > SHADOW_RECENTRE) {
        this.moveFocus(f, target, dir, light);
        if (!dirty) recentres--;
        dirty = true;
      }
      if (!dirty) continue;
      this.held[i] = j;
      light.position.copy(f).addScaledVector(dir, 120);
      light.target.position.copy(f);
      light.target.updateMatrixWorld();
      light.updateMatrixWorld();
      light.shadow.needsUpdate = castersOn;
      if (castersOn && light.castShadow) this.shadowPasses++;
      if (!castersOn) this.held[i] = NaN;
    }
    return k & 1 ? 1 - t : t;
  }

  /**
   * Move a shadow area's centre towards the camera target by whole shadow-map texels along that light's own axes,
   * so the texel grid lands where it was and edges don't re-quantise.
   */
  private moveFocus(f: THREE.Vector3, target: THREE.Vector3, dir: THREE.Vector3, light: THREE.DirectionalLight): void {
    const sc = light.shadow.camera;
    const texel = (sc.right - sc.left) / light.shadow.mapSize.x;
    // The same axes three gives the shadow camera: it looks along -dir with world up.
    const m = this.snapBasis.lookAt(dir, ORIGIN, UP);
    const right = this.snapRight.setFromMatrixColumn(m, 0);
    const up = this.snapUp.setFromMatrixColumn(m, 1);
    const dx = target.x - f.x, dz = target.z - f.z;
    const a = dx * right.x + dz * right.z, b = dx * up.x + dz * up.z;
    f.addScaledVector(right, Math.round(a / texel) * texel).addScaledVector(up, Math.round(b / texel) * texel);
    // Back down to the ground along the light direction itself: that leaves the texel grid where it is
    // (setting y = 0 directly shifted it by a fraction of a texel, so every edge jumped on a re-centre).
    f.addScaledVector(dir, -f.y / dir.y);
  }

  /**
   * Follow the clock. `extraFade` multiplies cast-shadow strength (1 = normal). `weather` (full city only) dims
   * the sun and greys the sky with cloud, pulls the haze in with rain and snow, and sets the season colours.
   * Returns the light of this hour.
   */
  /** Lightning flash left (seconds), phase 4 V1. */
  private flash = 0;
  /** 1 on a blackout night (phase 4, X): window and lamp glow drop to a sixth. */
  lightsOut = 0;

  update(hour: number, dt: number, camera: THREE.PerspectiveCamera, target: THREE.Vector3, renderer: THREE.WebGLRenderer, extraFade = 1, weather?: WeatherLook): Light {
    this.time += dt * this.timeScale;
    const L = lightAt(hour, this.light);
    if (weather) {
      const c = weather.cloud;
      const grey = ca.setRGB(0.62, 0.66, 0.72).multiplyScalar(0.55 + 0.45 * (1 - L.glow));
      L.skyTop.lerp(grey, c * 0.7);
      L.skyHorizon.lerp(grey, c * 0.5);
      L.cloud.lerp(L.cloudShade, c * 0.5);
      L.fog.lerp(grey, c * 0.45);
      L.sunIntensity *= 1 - 0.55 * c;
      L.hemiIntensity *= 1 + 0.12 * c;
      L.sat *= 1 - 0.2 * c;
      L.fogNear *= 1 - 0.4 * weather.rain - 0.3 * weather.snow;
      L.fogFar *= 1 - 0.35 * weather.rain - 0.3 * weather.snow;
      extraFade *= 1 - 0.85 * c;
      // Phase 4, V1. A storm darkens the sky further and flashes now and then; a heatwave warms the haze.
      const st = weather.storm ?? 0, ht = weather.heat ?? 0;
      if (st > 0.01) {
        const dark = ca.setRGB(0.3, 0.33, 0.4);
        L.skyTop.lerp(dark, st * 0.45);
        L.skyHorizon.lerp(dark, st * 0.35);
        L.fog.lerp(dark, st * 0.3);
        L.sunIntensity *= 1 - 0.3 * st;
        L.fogNear *= 1 - 0.2 * st;
        if (st > 0.6 && this.flash <= 0 && Math.random() < dt * 0.25) this.flash = 0.25;
      }
      if (this.flash > 0) {
        this.flash = Math.max(0, this.flash - dt);
        L.hemiIntensity *= 1 + this.flash * 4;
      }
      if (ht > 0.01) {
        const warm = ca.setRGB(1.0, 0.88, 0.72);
        L.fog.lerp(warm, ht * 0.28);
        L.skyHorizon.lerp(warm, ht * 0.2);
        L.fogFar *= 1 - 0.15 * ht;
      }
      // Phase 4, V2: an aurora tints the night sky and the far haze green.
      const au = weather.aurora ?? 0;
      if (au > 0.01) {
        const green = ca.setRGB(0.25, 0.75, 0.5);
        L.skyHorizon.lerp(green, au * 0.12);
        L.fog.lerp(green, au * 0.05);
      }
      seasonGrade(L, weather, 1 - L.glow * 0.85, ca);
      toonUniforms.uAutumn.value = weather.autumn;
      toonUniforms.uWinter.value = weather.winter;
      toonUniforms.uSnowCover.value = weather.snowCover;
      toonUniforms.uBlossom.value = weather.blossom ?? 0;
      toonUniforms.uWet.value = weather.wet ?? 0;
      // Fresh green from the blossom weeks until the rainy season (spring only).
      toonUniforms.uFresh.value = Math.max(0, 1 - weather.autumn - weather.winter - (weather.summer ?? 0) - (weather.tsuyu ?? 0));
    } else {
      toonUniforms.uAutumn.value = 0;
      toonUniforms.uWinter.value = 0;
      toonUniforms.uSnowCover.value = 0;
      toonUniforms.uBlossom.value = 1;
      toonUniforms.uWet.value = 0;
      toonUniforms.uFresh.value = 0;
    }
    const el = THREE.MathUtils.degToRad(L.elevation);
    const az = THREE.MathUtils.degToRad(L.azimuth);
    const dir = this.dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    // Shadows: two maps for neighbouring sun steps, cross-faded (see updateShadowMaps). By day they can be switched
    // off (Cedric's fallback); they fade in with the dusk glow either way, so dusk is unchanged.
    const [shadowHour, shadowFade] = this.shadowClock(hour);
    const amount = (this.dayShadows ? 1 : L.glow) * shadowFade * extraFade;
    toonUniforms.uShadowAmount.value = amount;
    // Zoomed far out (Balanced) or with day shadows off, nothing casts: the maps are simply not redrawn.
    const castersOn = camera.position.distanceTo(target) < this.shadowFar && amount > 0.001;
    if (castersOn !== this.castersOn) {
      this.castersOn = castersOn;
      this.onCasters(castersOn);
      this.held = [NaN, NaN];
    }
    if (!castersOn) toonUniforms.uShadowAmount.value = 0;
    toonUniforms.uShadowBlend.value = this.updateShadowMaps(shadowHour, target, castersOn);
    // The sun lights the town from its smooth direction.
    this.sun.position.copy(target).addScaledVector(dir, 120);
    this.sun.target.position.copy(target);
    this.sun.color.copy(L.sun);
    this.sun.intensity = L.sunIntensity;
    this.hemi.color.copy(L.hemiSky);
    this.hemi.groundColor.copy(L.hemiGround);
    this.hemi.intensity = L.hemiIntensity;
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(L.fog);
    this.scene.background = fog.color;
    toonUniforms.uGlow.value = L.glow * (1 - 0.85 * this.lightsOut);
    toonUniforms.uSat.value = L.sat;
    toonUniforms.uSoft.value = L.soft;
    fog.near = L.fogNear;
    fog.far = L.fogFar;
    // Cel shadows by day; from dusk the plain shadows of round 2 (Cedric: keep dusk as it is).
    toonUniforms.uShadowFill.value = 1 - L.glow;
    this.exposure = L.exposure;

    // Ridges take the haze colour, and are lit like the town (sky light plus a little sun).
    const ru = this.ridgeMaterial.uniforms;
    ru.uHaze.value.copy(L.fog).lerp(L.skyHorizon, 0.5);
    ru.uLight.value.copy(L.hemiSky).multiplyScalar(L.hemiIntensity * 0.55).add(ca.copy(L.sun).multiplyScalar(L.sunIntensity * 0.2));
    const u = this.skyMaterial.uniforms;
    u.uTop.value.copy(L.skyTop);
    u.uHorizon.value.copy(L.skyHorizon);
    u.uCloud.value.copy(L.cloud);
    u.uCloudShade.value.copy(L.cloudShade);
    u.uSun.value.copy(L.sun);
    u.uSunDir.value.copy(dir);
    u.uTime.value = this.time;
    u.uGlow.value = L.glow;
    this.sky.position.copy(camera.position);

    const size = renderer.getDrawingBufferSize(outlineUniforms.uRes.value);
    outlineUniforms.uWidth.value = 1.1 * renderer.getPixelRatio();
    for (const m of this.outlines) {
      syncOutline(m);
      m.uniforms.fogColor.value.copy(L.fog);
      m.uniforms.fogNear.value = L.fogNear;
      m.uniforms.fogFar.value = L.fogFar;
    }

    // Halos fade in from late afternoon; the size scale turns world units into pixels.
    this.haloMaterial.uniforms.uScale.value = (size.y * camera.projectionMatrix.elements[5]) / 2;
    this.haloMaterial.uniforms.uStrength.value = HALO.strength * Math.max(0, (L.glow - 0.1) / 0.9);
    return L;
  }

  /** Halos are worth drawing (from late afternoon). */
  get halosOn(): boolean {
    return this.light.glow > 0.12;
  }
}
