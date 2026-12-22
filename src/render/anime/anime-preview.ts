// The anime-style prototype district as its own scene: cel-shaded town in chunks, ink outlines, a painted gradient sky
// with soft cumulus clouds, warm light that follows the game clock, light halos at dusk, a commuter train and
// falling cherry petals. View only; it never touches the game state.
import * as THREE from "three";
import type { Quality } from "../../game/config";
import { glowTexture } from "../textures";
import { DISTRICT, FOG, HALO, LIGHT_KEYS, PREVIEW_SHADOWS, SUN_STEP_DEG, type LightKey } from "./config";
import { buildDistrict } from "./district";
import { trainShape } from "./landmarks";
import { COL } from "./props";
import { createOutlineMaterial, createToonMaterial, outlineUniforms, syncOutline, toonUniforms, useStableShadows } from "./toon";

const COLOUR_KEYS = ["skyTop", "skyHorizon", "cloud", "cloudShade", "fog", "sun", "hemiSky", "hemiGround"] as const;
const NUMBER_KEYS = ["sunIntensity", "hemiIntensity", "glow", "exposure", "elevation", "azimuth", "sat", "soft", "fogNear", "fogFar"] as const;

type Light = Record<(typeof COLOUR_KEYS)[number], THREE.Color> & Record<(typeof NUMBER_KEYS)[number], number>;

const ca = new THREE.Color();
const cb = new THREE.Color();

function lightAt(hour: number, out: Light): Light {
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
uniform float uScale;
varying vec3 vColor;
void main() {
  vColor = aColor;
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

const PETALS = 700;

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

function ridgeGeometry(cx: number, cz: number): THREE.BufferGeometry {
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
      const h = L.low + (L.high - L.low) * THREE.MathUtils.clamp(n, 0, 1);
      const x = cx + Math.cos(a) * L.radius, z = cz + Math.sin(a) * L.radius;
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
function fieldGround(material: THREE.MeshToonMaterial): void {
  material.onBeforeCompile = (shader) => {
    useStableShadows(shader);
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

export class AnimePreview {
  readonly scene = new THREE.Scene();
  readonly centre = new THREE.Vector3(24, 0, 18);
  readonly bounds = { x0: DISTRICT.x0 - 6, x1: DISTRICT.x1 + 6, z0: DISTRICT.z0 - 6, z1: DISTRICT.z1 + 6 };
  readonly hemi = new THREE.HemisphereLight();
  readonly sun = new THREE.DirectionalLight();
  private skyMaterial: THREE.ShaderMaterial;
  private ridgeMaterial: THREE.ShaderMaterial;
  private sky: THREE.Mesh;
  private outlines: THREE.ShaderMaterial[] = [];
  private solids: THREE.Mesh[] = [];
  /** Meshes that cast shadows when the camera is close enough. */
  private casters: THREE.Mesh[] = [];
  private shadowFar = Infinity;
  private snapBasis = new THREE.Matrix4();
  private snapRight = new THREE.Vector3();
  private snapUp = new THREE.Vector3();
  private snapFocus = new THREE.Vector3();
  private castersOn = true;
  private signs: THREE.Mesh;
  private halos: THREE.Points;
  private haloMaterial: THREE.ShaderMaterial;
  private trains: THREE.Group[] = [];
  private light: Light;
  private petals: THREE.Points;
  private petalSeed: Float32Array;
  private sakura: [number, number][];
  private time = 0;
  readonly info: { lots: number; triangles: number; chunks: number };
  exposure = 1;

  constructor() {
    const t0 = performance.now();
    const built = buildDistrict();
    const toon = createToonMaterial();
    const outlineMat = createOutlineMaterial();
    this.outlines.push(outlineMat);
    let triangles = 0;
    const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : 0) / 3;
    for (const ch of built.chunks) {
      const solid = new THREE.Mesh(ch.solid, toon);
      solid.castShadow = ch.core;
      if (ch.core) this.casters.push(solid);
      solid.receiveShadow = true;
      const outline = new THREE.Mesh(ch.solid, outlineMat);
      outline.renderOrder = 1;
      const flatMesh = new THREE.Mesh(ch.flat, toon);
      flatMesh.receiveShadow = true;
      this.solids.push(solid);
      this.scene.add(solid, outline, flatMesh);
      triangles += tris(ch.solid) + tris(ch.flat);
    }
    const surround = new THREE.Mesh(built.surroundFlat, toon);
    surround.receiveShadow = true;
    const hills = new THREE.Mesh(built.hills, toon);
    this.scene.add(surround, hills);
    triangles += tris(built.surroundFlat) + tris(built.hills);
    this.signs = built.signs;
    this.scene.add(this.signs);
    this.scene.add(new THREE.LineSegments(built.wires, new THREE.LineBasicMaterial({ color: COL.wire, fog: true, transparent: true, opacity: 0.75 })));

    const groundMat = new THREE.MeshToonMaterial({ color: 0xffffff });
    fieldGround(groundMat);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), groundMat);
    ground.position.set(24, -0.002, 18);
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.ridgeMaterial = new THREE.ShaderMaterial({
      uniforms: { uHaze: { value: new THREE.Color() }, uLight: { value: new THREE.Color() } },
      vertexShader: RIDGE_VERTEX,
      fragmentShader: RIDGE_FRAGMENT,
      fog: false,
    });
    const ridges = new THREE.Mesh(ridgeGeometry(24, 18), this.ridgeMaterial);
    ridges.renderOrder = -0.5;
    this.scene.add(ridges);

    // Two commuter trains, one on each track, running in opposite directions.
    const t = trainShape();
    const tSolid = t.solid.toGeometry(true);
    const tFlat = t.flat.toGeometry(false);
    for (const z of built.tracks) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(tSolid, toon);
      body.castShadow = true;
      this.casters.push(body);
      const ol = new THREE.Mesh(tSolid, outlineMat);
      ol.renderOrder = 1;
      g.add(body, ol, new THREE.Mesh(tFlat, toon));
      g.position.set(0, 0.04, z);
      this.trains.push(g);
      this.scene.add(g);
    }

    // Light halos (fake bloom): one point per lantern, lamp, sign or lit window.
    const n = built.glows.length / 5;
    const hp = new Float32Array(n * 3);
    const hs = new Float32Array(n);
    const hc = new Float32Array(n * 3);
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      hp.set([built.glows[i * 5], built.glows[i * 5 + 1], built.glows[i * 5 + 2]], i * 3);
      hs[i] = built.glows[i * 5 + 3];
      col.set(built.glows[i * 5 + 4]);
      hc.set([col.r, col.g, col.b], i * 3);
    }
    const hg = new THREE.BufferGeometry();
    hg.setAttribute("position", new THREE.BufferAttribute(hp, 3));
    hg.setAttribute("aSize", new THREE.BufferAttribute(hs, 1));
    hg.setAttribute("aColor", new THREE.BufferAttribute(hc, 3));
    this.haloMaterial = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: glowTexture() }, uScale: { value: 500 }, uStrength: { value: 0 } },
      vertexShader: HALO_VERTEX,
      fragmentShader: HALO_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.halos = new THREE.Points(hg, this.haloMaterial);
    this.halos.frustumCulled = false;
    this.halos.renderOrder = 4;
    this.scene.add(this.halos);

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
    this.scene.add(this.sky);

    // Push the lookup out along the surface normal by about two shadow texels (Balanced: 0.025 per texel),
    // so walls and roofs never shadow themselves when the sun is low. Less than that left striped acne
    // on roofs in the afternoon that changed with every sun step.
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.scene.fog = new THREE.Fog(0xffffff, FOG.near, FOG.far);

    this.light = {} as Light;
    for (const k of COLOUR_KEYS) this.light[k] = new THREE.Color();

    // Falling petals around the cherry trees.
    this.sakura = built.sakura.length ? built.sakura : [[24, 18]];
    const pos = new Float32Array(PETALS * 3);
    this.petalSeed = new Float32Array(PETALS * 4);
    for (let i = 0; i < PETALS; i++) {
      const [x, z] = this.sakura[i % this.sakura.length];
      this.petalSeed.set([x, z, (i * 0.618) % 10, 0.6 + ((i * 0.37) % 0.8)], i * 4);
      pos.set([x, ((i * 0.13) % 1) * 0.6, z], i * 3);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.petals = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffc4d4, size: 0.05, sizeAttenuation: true, fog: true }));
    this.petals.frustumCulled = false;
    this.scene.add(this.petals);

    this.info = { lots: built.lots, triangles, chunks: built.chunks.length };
    console.info(`[anime preview] ${built.lots} lots, ${built.chunks.length} chunks, ${Math.round(triangles / 1000)}k triangles, ${n} halos in ${Math.round(performance.now() - t0)} ms`);
  }

  setQuality(q: Quality): void {
    const cfg = PREVIEW_SHADOWS[q];
    this.sun.castShadow = !!cfg;
    if (!cfg) return;
    this.shadowFar = cfg.maxDistance;
    if (this.sun.shadow.mapSize.x !== cfg.mapSize) {
      this.sun.shadow.mapSize.set(cfg.mapSize, cfg.mapSize);
      this.sun.shadow.map?.dispose();
      (this.sun.shadow as unknown as { map: null }).map = null;
    }
    const sc = this.sun.shadow.camera;
    sc.left = -cfg.extent; sc.right = cfg.extent; sc.top = cfg.extent; sc.bottom = -cfg.extent; sc.near = 1; sc.far = 300;
    sc.updateProjectionMatrix();
  }

  /**
   * Centre of the shadow area: the camera target, snapped to whole shadow-map texels in the light's own axes.
   * Panning then moves the shadow map by whole texels, so every shadow edge lands on the same texels as before
   * and nothing shimmers. (Snapping to whole tiles, as before, shifted the map by a fraction of a texel.)
   */
  private shadowFocus(target: THREE.Vector3, dir: THREE.Vector3): THREE.Vector3 {
    const sc = this.sun.shadow.camera;
    const texel = (sc.right - sc.left) / this.sun.shadow.mapSize.x;
    // The same axes three gives the shadow camera: it looks along -dir with world up.
    const m = this.snapBasis.lookAt(dir, ORIGIN, UP);
    const right = this.snapRight.setFromMatrixColumn(m, 0);
    const up = this.snapUp.setFromMatrixColumn(m, 1);
    const p = this.snapFocus.set(target.x, 0, target.z);
    const a = p.dot(right), b = p.dot(up);
    return p.addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b);
  }

  update(hour: number, dt: number, camera: THREE.PerspectiveCamera, target: THREE.Vector3, renderer: THREE.WebGLRenderer): void {
    this.time += dt;
    const L = lightAt(hour, this.light);
    const el = THREE.MathUtils.degToRad(L.elevation);
    const az = THREE.MathUtils.degToRad(L.azimuth);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    // Light and shadows use the sun direction rounded to small steps. A sun that turns a little every frame
    // redraws the shadow map at a new angle each frame and every shadow edge shimmers; this way the map is
    // the same frame after frame and edges move one texel at a time. The sky keeps the smooth direction.
    const step = SUN_STEP_DEG;
    const qel = THREE.MathUtils.degToRad(step > 0 ? Math.round(L.elevation / step) * step : L.elevation);
    const qaz = THREE.MathUtils.degToRad(step > 0 ? Math.round(L.azimuth / step) * step : L.azimuth);
    const lightDir = new THREE.Vector3(Math.sin(qaz) * Math.cos(qel), Math.sin(qel), Math.cos(qaz) * Math.cos(qel));
    const focus = this.shadowFocus(target, lightDir);
    // Zoomed far out, stop casting instead of switching the light off, so no shaders recompile.
    const castersOn = camera.position.distanceTo(target) < this.shadowFar;
    if (castersOn !== this.castersOn) {
      this.castersOn = castersOn;
      for (const m of this.casters) m.castShadow = castersOn;
    }
    this.sun.position.copy(focus).addScaledVector(lightDir, 120);
    this.sun.target.position.copy(focus);
    this.sun.color.copy(L.sun);
    this.sun.intensity = L.sunIntensity;
    this.hemi.color.copy(L.hemiSky);
    this.hemi.groundColor.copy(L.hemiGround);
    this.hemi.intensity = L.hemiIntensity;
    (this.scene.fog as THREE.Fog).color.copy(L.fog);
    this.scene.background = (this.scene.fog as THREE.Fog).color;
    toonUniforms.uGlow.value = L.glow;
    toonUniforms.uSat.value = L.sat;
    toonUniforms.uSoft.value = L.soft;
    const fog = this.scene.fog as THREE.Fog;
    fog.near = L.fogNear;
    fog.far = L.fogFar;
    // Cel shadows by day; from dusk the plain shadows of round 2 (Cedric: keep dusk as it is).
    toonUniforms.uShadowFill.value = 1 - L.glow;
    this.exposure = L.exposure;
    (this.signs.material as THREE.MeshBasicMaterial).color.setScalar(0.95 + L.glow * 0.5);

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
    this.halos.visible = L.glow > 0.12;

    // Trains: about 40 s across the town, then round again.
    const span = DISTRICT.x1 - DISTRICT.x0 + 80;
    this.trains.forEach((g, i) => {
      const t = ((this.time / 40 + i * 0.45) % 1) * span;
      g.position.x = i === 0 ? DISTRICT.x0 - 40 + t : DISTRICT.x1 + 40 - t;
    });

    // Petals drift down with a little sway, and start again at the top of their tree.
    const p = this.petals.geometry.attributes.position as THREE.BufferAttribute;
    const arr = p.array as Float32Array;
    for (let i = 0; i < PETALS; i++) {
      const sd = this.petalSeed;
      const k = i * 4;
      let y = arr[i * 3 + 1] - dt * 0.05 * sd[k + 3];
      if (y < 0.03) {
        y = 0.45 + (i % 7) * 0.03;
        const [x, z] = this.sakura[(i * 7 + Math.floor(this.time)) % this.sakura.length];
        sd[k] = x + (((i * 0.37) % 1) - 0.5) * 0.5;
        sd[k + 1] = z + (((i * 0.61) % 1) - 0.5) * 0.5;
      }
      const ph = this.time * sd[k + 3] + sd[k + 2];
      arr[i * 3] = sd[k] + Math.sin(ph) * 0.12 + (0.45 - y) * 0.3;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = sd[k + 1] + Math.cos(ph * 0.7) * 0.1;
    }
    p.needsUpdate = true;
  }
}
