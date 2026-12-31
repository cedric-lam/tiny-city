// Map overlays (phase 3, B1): zones and simulation layers drawn as one textured plane just above the ground.
// Zones use colour and a pattern each (homes dots, shops stripes, offices checks) so they read without colour;
// value layers use a dark-blue to yellow ramp (readable with the common colour-vision differences).
import * as THREE from "three";
import type { ServiceType } from "../game/catalog";
import type { Game } from "../game/game";
import { CATALOG } from "../game/catalog";
import { NETWORK_STATES, RAMP, ZONE_COLOURS, glsl } from "./palette";

const N = NETWORK_STATES.map((s) => glsl(s.colour));

export type OverlayMode = "none" | "zones" | "traffic" | "commute" | "heat" | "net:power" | "net:water" | "net:waste" | "landValue" | "pollution" | "noise" | "happiness" | `cov:${ServiceType}`;

const FRAGMENT = `
uniform sampler2D uMap;
uniform float uZones;
uniform float uNet;
uniform float uSize;
varying vec2 vUv;
varying vec2 vTile;
vec3 ramp(float t) {
  // Dark blue -> teal -> yellow.
  return mix(mix(${glsl(RAMP[0])}, ${glsl(RAMP[1])}, smoothstep(0.0, 0.5, t)), ${glsl(RAMP[2])}, smoothstep(0.5, 1.0, t));
}
void main() {
  vec4 m = texture2D(uMap, vUv);
  if (uNet > 0.5) {
    // Networks (phase 4): 1 line ok, 2 line strained, 3 line without a plant, 4 building served,
    // 5 building partly served, 6 building not served. Phase 5, AF: Okabe-Ito colours (palette.ts), and a
    // pattern for every state so none depends on colour: lines solid, dashed or sparse; buildings solid, dotted
    // or cross-hatched.
    float v = floor(m.r * 255.0 + 0.5);
    if (v < 0.5) discard;
    vec2 f = fract(vTile);
    vec3 col = v < 1.5 ? ${N[0]} : v < 2.5 ? ${N[1]} : v < 3.5 ? ${N[2]} : v < 4.5 ? ${N[3]} : v < 5.5 ? ${N[4]} : ${N[5]};
    float stripe = fract((f.x - f.y) * 3.0);
    float pat = v < 1.5 ? 1.0 : v < 2.5 ? step(0.5, stripe) : v < 3.5 ? step(0.8, stripe) : v < 4.5 ? 1.0
      : v < 5.5 ? step(length(fract(vTile * 2.0) - 0.5), 0.22) : max(step(0.75, fract((f.x - f.y) * 3.0)), step(0.75, fract((f.x + f.y) * 3.0)));
    gl_FragColor = vec4(col, 0.35 + 0.5 * pat);
    return;
  }
  if (uZones > 0.5) {
    float z = floor(m.r * 255.0 + 0.5);
    if (z < 0.5) discard;
    vec2 f = fract(vTile);
    float pat = 1.0;
    vec3 col = ${glsl(ZONE_COLOURS[0])};
    if (z < 1.5) { pat = step(length(f - 0.5), 0.18); }
    else if (z < 2.5) { col = ${glsl(ZONE_COLOURS[1])}; pat = step(0.5, fract((f.x + f.y) * 2.0)); }
    else { col = ${glsl(ZONE_COLOURS[2])}; pat = step(0.5, fract(f.x * 2.0)) == step(0.5, fract(f.y * 2.0)) ? 1.0 : 0.0; }
    // Tile border so zoned land reads as a block of tiles.
    float edge = step(0.92, max(abs(f.x - 0.5), abs(f.y - 0.5)) * 2.0);
    gl_FragColor = vec4(col, 0.28 + 0.3 * pat + 0.25 * edge);
    return;
  }
  if (m.a < 0.5) discard;
  gl_FragColor = vec4(ramp(m.r), 0.55);
}`;

const VERTEX = `
uniform float uSize;
varying vec2 vUv;
varying vec2 vTile;
void main() {
  vUv = uv;
  vTile = uv * uSize;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export class MapOverlay {
  readonly mesh: THREE.Mesh;
  mode: OverlayMode = "none";
  private zoneTex: THREE.DataTexture;
  private gridTex: THREE.DataTexture;
  private trafficTex: THREE.DataTexture;
  private mat: THREE.ShaderMaterial;
  private seenZones = -1;
  /** Hills (phase 4): the overlay over raised ground, rebuilt when the hills change. */
  private hills: THREE.Mesh;
  private seenRelief = -1;
  private timer = 0;

  constructor(private game: Game) {
    const size = game.city.size;
    this.zoneTex = new THREE.DataTexture(new Uint8Array(size * size * 4), size, size, THREE.RGBAFormat);
    this.zoneTex.magFilter = THREE.NearestFilter;
    this.zoneTex.minFilter = THREE.NearestFilter;
    this.trafficTex = new THREE.DataTexture(new Uint8Array(size * size * 4), size, size, THREE.RGBAFormat);
    this.trafficTex.magFilter = THREE.NearestFilter;
    this.trafficTex.minFilter = THREE.NearestFilter;
    const w = game.sim.w;
    this.gridTex = new THREE.DataTexture(new Uint8Array(w * w * 4), w, w, THREE.RGBAFormat);
    this.gridTex.magFilter = THREE.LinearFilter;
    this.gridTex.minFilter = THREE.LinearFilter;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: this.zoneTex }, uZones: { value: 1 }, uNet: { value: 0 }, uSize: { value: size } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    // Plane over the map; uv (0,0) at tile (0,0). Rows of the texture run along z.
    const g = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.position.set(size / 2, 0.05, size / 2);
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.hills = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.hills.renderOrder = 3;
    this.hills.frustumCulled = false;
    // The parent plane sits at the map centre; the hills piece uses world tile coordinates.
    this.hills.position.set(-size / 2, -0.05, -size / 2);
    this.mesh.add(this.hills);
  }

  private rebuildHills(): void {
    const c = this.game.city;
    const R = c.relief;
    this.seenRelief = R.revision;
    const pos: number[] = [], uv: number[] = [];
    const t = [0, 0, 0, 0];
    const s = c.size;
    R.forEachInBox((x, z) => {
      R.tileCorners(x, z, t);
      if (Math.max(...t) < 0.01) return;
      const y = 0.07;
      const v = (px: number, h: number, pz: number) => {
        pos.push(px, h + y, pz);
        uv.push(px / s, pz / s);
      };
      v(x, t[0], z); v(x, t[3], z + 1); v(x + 1, t[1], z);
      v(x + 1, t[1], z); v(x, t[3], z + 1); v(x + 1, t[2], z + 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    this.hills.geometry.dispose();
    this.hills.geometry = g;
  }

  /** Network overlay codes per tile (see the shader). */
  private fillNetwork(kind: "power" | "water" | "waste"): void {
    const g = this.game;
    const c = g.city;
    const N = g.networks;
    const d = this.zoneTex.image.data as Uint8Array;
    d.fill(0);
    const detailed = N.mode === "detailed";
    if (detailed && kind !== "waste") {
      const comp = N.component[kind];
      const served = N.componentServed[kind];
      const bit = kind === "power" ? 1 : 2;
      for (let i = 0; i < N.lines.length; i++) {
        if (!(N.lines[i] & bit)) continue;
        const k = comp[i];
        const sv = k >= 0 ? served[k] ?? 0 : 0;
        d[i * 4] = sv >= 0.95 ? 1 : sv > 0 ? 2 : 3;
      }
    } else if (detailed) for (let i = 0; i < N.routes.length; i++) if (N.routes[i]) d[i * 4] = 1;
    for (const b of c.buildings.values()) {
      const spec = CATALOG[b.kind];
      const plant = b.kind === "power" || b.kind === "water" || b.kind === "recycling";
      if (!plant && spec.residents + spec.jobs === 0) continue;
      let sv: number;
      if (detailed) sv = N.served[kind].get(b.id) ?? (b.kind === "power" || b.kind === "water" || b.kind === "recycling" ? 1 : 0);
      else sv = g.sim.coverage[kind][g.sim.cellIndex(b.x, b.z)];
      const code = sv >= 0.95 ? 4 : sv > 0.5 ? 5 : 6;
      for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) d[c.index(b.x + dx, b.z + dz) * 4] = code;
    }
    this.zoneTex.needsUpdate = true;
  }

  setMode(mode: OverlayMode): void {
    this.mode = mode;
    this.seenZones = -1;
    this.timer = 0;
  }

  update(dt: number): void {
    const on = this.mode !== "none";
    this.mesh.visible = on;
    if (!on) return;
    const city = this.game.city;
    if (city.relief.revision !== this.seenRelief) this.rebuildHills();
    this.mat.uniforms.uNet.value = this.mode.startsWith("net:") ? 1 : 0;
    if (this.mode.startsWith("net:")) {
      this.mat.uniforms.uZones.value = 0;
      this.mat.uniforms.uMap.value = this.zoneTex;
      this.timer -= dt;
      if (this.timer > 0) return;
      this.timer = 0.5;
      this.seenZones = -1;
      this.fillNetwork(this.mode.slice(4) as "power" | "water" | "waste");
      return;
    }
    if (this.mode === "zones") {
      this.mat.uniforms.uZones.value = 1;
      this.mat.uniforms.uMap.value = this.zoneTex;
      if (city.zonesRevision === this.seenZones) return;
      this.seenZones = city.zonesRevision;
      const d = this.zoneTex.image.data as Uint8Array;
      for (let i = 0; i < city.zones.length; i++) d[i * 4] = city.zones[i];
      this.zoneTex.needsUpdate = true;
      return;
    }
    this.mat.uniforms.uZones.value = 0;
    this.mat.uniforms.uMap.value = this.mode === "traffic" ? this.trafficTex : this.gridTex;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = this.mode === "traffic" ? 0.5 : 1;
    if (this.mode === "traffic") {
      // Road tiles only: 0 cars dark blue, 3 or more yellow.
      const d = this.trafficTex.image.data as Uint8Array;
      const dens = this.game.traffic.density;
      for (let i = 0; i < city.roads.length; i++) {
        d[i * 4] = city.roads[i] ? Math.min(255, Math.round((dens[i] / 90) * 255)) : 0;
        d[i * 4 + 3] = city.roads[i] ? 255 : 0;
      }
      this.trafficTex.needsUpdate = true;
      return;
    }
    const sim = this.game.sim;
    const src =
      this.mode === "commute" ? this.game.mobility.commuteGrid : this.mode === "heat" ? this.game.ecology.heatGrid : this.mode === "landValue" ? sim.landValue : this.mode === "pollution" ? sim.pollution : this.mode === "noise" ? sim.noise : this.mode === "happiness" ? sim.happinessGrid : sim.coverage[this.mode.slice(4) as ServiceType];
    const d = this.gridTex.image.data as Uint8Array;
    for (let i = 0; i < src.length; i++) {
      d[i * 4] = Math.round(Math.min(1, Math.max(0, src[i])) * 255);
      d[i * 4 + 3] = 255;
    }
    this.gridTex.needsUpdate = true;
  }
}
