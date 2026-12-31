// Rain, snow, festival fireworks and (phase 5, AD) drifting cherry petals or autumn leaves for the anime city. Everything moves in the vertex shader (no per-frame CPU
// work): the particles live in a box that follows the camera target, snapped so nothing visibly jumps.
import * as THREE from "three";

const RAIN = 5000;
const SNOW = 4000;
/** Phase 5, AD: petals in the blossom weeks, leaves in the leaf fall; one draw call while shown. */
const DRIFT = 1400;
const BURSTS = 6;
const SPARKS = 90;
const BOX = { w: 70, h: 26 };

function seeded(n: number): () => number {
  let s = n;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const PRECIP_VERTEX = `
attribute float aEnd;
uniform float uTime;
uniform float uSpeed;
uniform float uSway;
uniform vec3 uOrigin;
uniform float uSize;
varying float vFade;
void main() {
  vec3 p = position;
  float h = ${BOX.h.toFixed(1)};
  // Fall and wrap inside the box; each particle starts at its own height.
  p.y = mod(p.y - uTime * uSpeed, h);
  p.x += sin(uTime * 0.7 + position.z) * uSway;
  p.z += cos(uTime * 0.6 + position.x) * uSway;
  // Wrap the box around the (snapped) camera target.
  vec3 w = vec3(mod(p.x - uOrigin.x, ${BOX.w.toFixed(1)}) + uOrigin.x - ${(BOX.w / 2).toFixed(1)}, p.y, mod(p.z - uOrigin.z, ${BOX.w.toFixed(1)}) + uOrigin.z - ${(BOX.w / 2).toFixed(1)});
  // Rain streaks: the second vertex of each pair trails above the first.
  w.y += aEnd * 0.35;
  vFade = smoothstep(0.0, 2.0, w.y) * (1.0 - smoothstep(h - 4.0, h, w.y));
  vec4 mv = modelViewMatrix * vec4(w, 1.0);
  gl_PointSize = uSize * 60.0 / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const PRECIP_FRAGMENT = `
uniform vec3 uColor;
uniform float uAmount;
uniform float uRound;
varying float vFade;
void main() {
  float a = uAmount * vFade;
  if (uRound > 0.5) { vec2 c = gl_PointCoord - 0.5; a *= smoothstep(0.25, 0.1, length(c)); }
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, a);
}`;

const FIRE_VERTEX = `
attribute vec3 aDir;
attribute float aBurst;
uniform float uTime;
uniform vec3 uCentre;
uniform float uRate;
varying vec3 vCol;
varying float vA;
float h(float n) { return fract(sin(n * 91.7) * 43758.5453); }
void main() {
  // Each burst repeats every 3 s with its own phase; its position and colour change every round.
  float period = 3.0;
  float t = uTime * uRate + aBurst * 0.53;
  float round = floor(t / period);
  float k = fract(t / period) * period;
  float seed = aBurst * 13.0 + round * 7.0;
  vec3 c = uCentre + vec3((h(seed) - 0.5) * 40.0, 7.0 + h(seed + 1.0) * 6.0, (h(seed + 2.0) - 0.5) * 40.0);
  vec3 p = c + aDir * k * 2.6 - vec3(0.0, 1.0, 0.0) * k * k * 0.5;
  vCol = vec3(0.6 + 0.4 * h(seed + 3.0), 0.45 + 0.5 * h(seed + 4.0), 0.5 + 0.5 * h(seed + 5.0));
  vA = (1.0 - smoothstep(0.4, 2.4, k)) * step(0.05, k);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = 70.0 / -mv.z * 2.4;
  gl_Position = projectionMatrix * mv;
}`;

const FIRE_FRAGMENT = `
uniform float uStrength;
varying vec3 vCol;
varying float vA;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.0, length(c)) * vA * uStrength;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vCol * a, 1.0);
}`;

function precip(n: number, streaks: boolean, seed: number): THREE.BufferGeometry {
  const r = seeded(seed);
  const verts = streaks ? n * 2 : n;
  const pos = new Float32Array(verts * 3);
  const end = new Float32Array(verts);
  for (let i = 0; i < n; i++) {
    const x = r() * BOX.w, y = r() * BOX.h, z = r() * BOX.w;
    if (streaks) {
      pos.set([x, y, z, x, y, z], i * 6);
      end[i * 2 + 1] = 1;
    } else pos.set([x, y, z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
  return g;
}

function precipMaterial(colour: number, round: boolean, size: number, speed: number, sway: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uSpeed: { value: speed }, uSway: { value: sway }, uOrigin: { value: new THREE.Vector3() }, uSize: { value: size },
      uColor: { value: new THREE.Color(colour) }, uAmount: { value: 0 }, uRound: { value: round ? 1 : 0 },
    },
    vertexShader: PRECIP_VERTEX,
    fragmentShader: PRECIP_FRAGMENT,
    transparent: true,
    depthWrite: false,
  });
}

export class WeatherFx {
  readonly group = new THREE.Group();
  private rain: THREE.LineSegments;
  private snow: THREE.Points;
  private fire: THREE.Points;
  private rainMat = precipMaterial(0xb8c8dc, false, 1, 22, 0);
  private snowMat = precipMaterial(0xffffff, true, 2.2, 1.6, 0.6);
  private drift: THREE.Points;
  private driftMat = precipMaterial(0xffc4d4, true, 1.6, 0.9, 1.4);
  /** What drifts now (for checks): "petals", "leaves" or "". */
  drifting = "";
  private fireMat: THREE.ShaderMaterial;
  private time = 0;
  /** Fewer, dimmer fireworks (reduce flashing setting). */
  gentle = false;

  constructor() {
    this.rain = new THREE.LineSegments(precip(RAIN, true, 11), this.rainMat);
    this.snow = new THREE.Points(precip(SNOW, false, 23), this.snowMat);
    this.drift = new THREE.Points(precip(DRIFT, false, 31), this.driftMat);
    const dir = new Float32Array(BURSTS * SPARKS * 3);
    const burst = new Float32Array(BURSTS * SPARKS);
    const r = seeded(5);
    for (let b = 0; b < BURSTS; b++) for (let i = 0; i < SPARKS; i++) {
      const u = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      dir.set([Math.cos(th) * s, u, Math.sin(th) * s], (b * SPARKS + i) * 3);
      burst[b * SPARKS + i] = b;
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BURSTS * SPARKS * 3), 3));
    fg.setAttribute("aDir", new THREE.BufferAttribute(dir, 3));
    fg.setAttribute("aBurst", new THREE.BufferAttribute(burst, 1));
    this.fireMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uCentre: { value: new THREE.Vector3() }, uRate: { value: 1 }, uStrength: { value: 1 } },
      vertexShader: FIRE_VERTEX,
      fragmentShader: FIRE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.fire = new THREE.Points(fg, this.fireMat);
    for (const o of [this.rain, this.snow, this.drift, this.fire]) {
      o.frustumCulled = false;
      o.visible = false;
      o.renderOrder = 5;
      this.group.add(o);
    }
  }

  update(dt: number, target: THREE.Vector3, rain: number, snow: number, fireworks: boolean, light: THREE.Color, season: { petals?: number; leaves?: number } = {}): void {
    this.time += dt;
    // Snap the box origin so wrapping never moves particles that are on screen.
    const ox = Math.round(target.x / 8) * 8, oz = Math.round(target.z / 8) * 8;
    for (const m of [this.rainMat, this.snowMat, this.driftMat]) {
      m.uniforms.uTime.value = this.time;
      m.uniforms.uOrigin.value.set(ox, 0, oz);
    }
    this.rainMat.uniforms.uAmount.value = rain * 0.45;
    this.rainMat.uniforms.uColor.value.copy(light).lerp(new THREE.Color(0xb8c8dc), 0.6);
    this.snowMat.uniforms.uAmount.value = snow * 0.9;
    // Petals and leaves blow about in dry weather; rain knocks them down.
    const petals = (season.petals ?? 0) * (1 - rain), leaves = (season.leaves ?? 0) * (1 - rain) * (1 - snow);
    const amount = Math.max(petals, leaves);
    this.drifting = amount > 0.02 ? (petals >= leaves ? "petals" : "leaves") : "";
    this.drift.visible = amount > 0.02;
    if (this.drift.visible) {
      this.driftMat.uniforms.uAmount.value = amount * 0.85;
      this.driftMat.uniforms.uColor.value.set(petals >= leaves ? 0xffc4d4 : 0xe0782a).lerp(light, 0.15);
    }
    this.rain.visible = rain > 0.02;
    this.snow.visible = snow > 0.02;
    this.fire.visible = fireworks;
    this.fireMat.uniforms.uTime.value = this.time;
    this.fireMat.uniforms.uCentre.value.copy(target);
    this.fireMat.uniforms.uRate.value = this.gentle ? 0.6 : 1;
    this.fireMat.uniforms.uStrength.value = this.gentle ? 0.45 : 1;
  }
}
