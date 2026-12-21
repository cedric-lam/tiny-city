// The anime-style prototype district as its own scene: cel-shaded town, ink outlines, gradient sky with clouds,
// light that follows the game clock, and falling cherry petals. View only; it never touches the game state.
import * as THREE from "three";
import { DISTRICT, FOG, LIGHT_KEYS, type LightKey } from "./config";
import { buildDistrict } from "./district";
import { COL } from "./props";
import { createOutlineMaterial, createToonMaterial, outlineUniforms, syncOutline, toonUniforms } from "./toon";

const COLOUR_KEYS = ["skyTop", "skyHorizon", "cloud", "fog", "sun", "hemiSky", "hemiGround"] as const;
const NUMBER_KEYS = ["sunIntensity", "hemiIntensity", "glow", "exposure", "elevation", "azimuth"] as const;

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

const SKY_FRAGMENT = `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uCloud;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uTime;
varying vec3 vDir;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return vn(p) * 0.55 + vn(p * 2.1) * 0.28 + vn(p * 4.3) * 0.17; }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.6, h));
  col = mix(col, uHorizon, smoothstep(0.02, -0.15, h));
  float s = max(dot(d, uSunDir), 0.0);
  col += uSun * (pow(s, 40.0) * 0.8 + pow(s, 5.0) * 0.18);
  vec2 p = d.xz / (h + 0.28) * 1.6 + vec2(uTime * 0.004, 0.0);
  float n = fbm(p);
  // Cel-style clouds: two flat tones with a crisp edge.
  float c = smoothstep(0.56, 0.6, n) * smoothstep(0.02, 0.2, h);
  float c2 = smoothstep(0.66, 0.7, n) * smoothstep(0.02, 0.2, h);
  col = mix(col, uCloud * 0.9 + uSun * 0.05, c * 0.85);
  col = mix(col, uCloud, c2 * 0.9);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const PETALS = 700;

export class AnimePreview {
  readonly scene = new THREE.Scene();
  readonly centre = new THREE.Vector3(24, 0, 18);
  readonly bounds = { x0: DISTRICT.x0 - 6, x1: DISTRICT.x1 + 6, z0: DISTRICT.z0 - 6, z1: DISTRICT.z1 + 6 };
  readonly hemi = new THREE.HemisphereLight();
  readonly sun = new THREE.DirectionalLight();
  private skyMaterial: THREE.ShaderMaterial;
  private sky: THREE.Mesh;
  private outlines: THREE.ShaderMaterial[] = [];
  private signs: THREE.Mesh;
  private light: Light;
  private petals: THREE.Points;
  private petalSeed: Float32Array;
  private sakura: [number, number][];
  private time = 0;
  readonly info: { lots: number; triangles: number };
  exposure = 1;

  constructor() {
    const t0 = performance.now();
    const built = buildDistrict();
    const toon = createToonMaterial();
    const core = new THREE.Mesh(built.solidCore, toon);
    core.castShadow = true;
    core.receiveShadow = true;
    const outer = new THREE.Mesh(built.solidOuter, toon);
    outer.receiveShadow = true;
    const flatMesh = new THREE.Mesh(built.flat, toon);
    flatMesh.receiveShadow = true;
    this.scene.add(core, outer, flatMesh);
    for (const geo of [built.solidCore, built.solidOuter]) {
      const m = createOutlineMaterial();
      this.outlines.push(m);
      const o = new THREE.Mesh(geo, m);
      o.renderOrder = 1;
      this.scene.add(o);
    }
    this.signs = built.signs;
    this.scene.add(this.signs);
    this.scene.add(new THREE.LineSegments(built.wires, new THREE.LineBasicMaterial({ color: COL.wire, fog: true, transparent: true, opacity: 0.7 })));

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ color: 0x96bc72 }));
    ground.position.set(24, -0.002, 18);
    ground.receiveShadow = true;
    this.scene.add(ground);

    this.skyMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color() },
        uHorizon: { value: new THREE.Color() },
        uCloud: { value: new THREE.Color() },
        uSun: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uTime: { value: 0 },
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

    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -36; sc.right = 36; sc.top = 36; sc.bottom = -36; sc.near = 1; sc.far = 300;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.sun.target.position.copy(this.centre);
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
      this.petalSeed.set([x, z, Math.random() * 10, 0.6 + Math.random() * 0.8], i * 4);
      pos.set([x, Math.random() * 0.6, z], i * 3);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.petals = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffc4d4, size: 0.05, sizeAttenuation: true, fog: true }));
    this.petals.frustumCulled = false;
    this.scene.add(this.petals);

    const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : 0) / 3;
    this.info = { lots: built.lots, triangles: tris(built.solidCore) + tris(built.solidOuter) + tris(built.flat) };
    console.info(`[anime preview] built ${built.lots} lots, ${Math.round(this.info.triangles / 1000)}k triangles in ${Math.round(performance.now() - t0)} ms`);
  }

  setShadows(on: boolean): void {
    this.sun.castShadow = on;
  }

  update(hour: number, dt: number, camera: THREE.Camera, renderer: THREE.WebGLRenderer): void {
    this.time += dt;
    const L = lightAt(hour, this.light);
    const el = THREE.MathUtils.degToRad(L.elevation);
    const az = THREE.MathUtils.degToRad(L.azimuth);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    this.sun.position.copy(this.centre).addScaledVector(dir, 120);
    this.sun.color.copy(L.sun);
    this.sun.intensity = L.sunIntensity;
    this.hemi.color.copy(L.hemiSky);
    this.hemi.groundColor.copy(L.hemiGround);
    this.hemi.intensity = L.hemiIntensity;
    (this.scene.fog as THREE.Fog).color.copy(L.fog);
    this.scene.background = (this.scene.fog as THREE.Fog).color;
    toonUniforms.uGlow.value = L.glow;
    this.exposure = L.exposure;
    (this.signs.material as THREE.MeshBasicMaterial).color.setScalar(0.92 + L.glow * 0.45);

    const u = this.skyMaterial.uniforms;
    u.uTop.value.copy(L.skyTop);
    u.uHorizon.value.copy(L.skyHorizon);
    u.uCloud.value.copy(L.cloud);
    u.uSun.value.copy(L.sun);
    u.uSunDir.value.copy(dir);
    u.uTime.value = this.time;
    this.sky.position.copy(camera.position);

    renderer.getDrawingBufferSize(outlineUniforms.uRes.value);
    outlineUniforms.uWidth.value = 1.15 * renderer.getPixelRatio();
    for (const m of this.outlines) {
      syncOutline(m);
      m.uniforms.fogColor.value.copy(L.fog);
      m.uniforms.fogNear.value = FOG.near;
      m.uniforms.fogFar.value = FOG.far;
    }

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
        sd[k] = x + ((i * 0.37) % 1 - 0.5) * 0.5;
        sd[k + 1] = z + ((i * 0.61) % 1 - 0.5) * 0.5;
      }
      const ph = this.time * sd[k + 3] + sd[k + 2];
      arr[i * 3] = sd[k] + Math.sin(ph) * 0.12 + (0.45 - y) * 0.3;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = sd[k + 1] + Math.cos(ph * 0.7) * 0.1;
    }
    p.needsUpdate = true;
  }
}
