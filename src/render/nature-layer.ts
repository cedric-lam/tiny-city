// Nature in the view (phase 4, V):
// - flood water on the tiles a storm floods today: one instanced, see-through plane per tile, hidden (no draw
//   call) on every other day;
// - waterfalls where water meets a high mountain face (one merged mesh: white water down the slope and the
//   cliff, and a foam pool), rebuilt when the terrain changes;
// - an aurora on the rare winter nights the climate says so: a curtain of light around the camera, high in the
//   northern sky, drawn only on those nights.
import * as THREE from "three";
import type { Game } from "../game/game";
import { waterfallSpots, WATER_LEVEL, NEIGHBOURS } from "../game/terrain";
import { Shape } from "./shape";

const MAX_TILES = 600;

const AURORA_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const AURORA_FRAGMENT = `
uniform float uTime;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float x = vUv.x * 40.0;
  float wave = sin(x * 0.7 + uTime * 0.3) * 0.5 + sin(x * 1.9 - uTime * 0.5) * 0.3 + sin(x * 4.3 + uTime * 0.9) * 0.2;
  float rays = pow(0.5 + 0.5 * sin(x * 9.0 + wave * 3.0 + uTime * 0.2), 2.0);
  float base = 0.15 + wave * 0.08;
  float h = vUv.y;
  float band = smoothstep(base, base + 0.12, h) * (1.0 - smoothstep(base + 0.25, 0.95, h));
  float edge = smoothstep(0.0, 0.15, vUv.x) * (1.0 - smoothstep(0.85, 1.0, vUv.x));
  vec3 col = mix(vec3(0.2, 1.0, 0.55), vec3(0.65, 0.35, 0.95), smoothstep(base + 0.1, 0.9, h));
  // Additive: the colour itself carries the strength.
  gl_FragColor = vec4(col * band * (0.35 + rays) * edge * uOpacity, 1.0);
}`;

export class NatureLayer {
  readonly group = new THREE.Group();
  private flood: THREE.InstancedMesh;
  private falls: THREE.Mesh | null = null;
  private fallsKey = -1;
  private aurora: THREE.Mesh;
  private auroraMat: THREE.ShaderMaterial;
  private key = "";
  private m = new THREE.Matrix4();
  private time = 0;

  constructor(private game: Game) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0x5a8ab8, transparent: true, opacity: 0.55, depthWrite: false });
    this.flood = new THREE.InstancedMesh(g, mat, MAX_TILES);
    this.flood.count = 0;
    this.flood.visible = false;
    this.flood.frustumCulled = false;
    this.flood.renderOrder = 2;
    this.group.add(this.flood);
    // The aurora: an open arc of a cylinder over the northern half of the sky (towards -z).
    this.auroraMat = new THREE.ShaderMaterial({
      // Not "transparent": it stays in the opaque list, drawn after the sky dome (renderOrder -1) and before the
      // distant ridges (-0.5) and the town, so hills and buildings always stand in front of it.
      vertexShader: AURORA_VERTEX, fragmentShader: AURORA_FRAGMENT, transparent: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
    });
    const arc = new THREE.CylinderGeometry(500, 500, 300, 64, 1, true, Math.PI * 0.6, Math.PI * 0.8);
    this.aurora = new THREE.Mesh(arc, this.auroraMat);
    this.aurora.frustumCulled = false;
    this.aurora.visible = false;
    this.aurora.renderOrder = -0.75;
    // In the group (it travels between the classic and anime scenes); it follows the camera every frame.
    this.group.add(this.aurora);
  }

  update(dt: number, camera: THREE.Camera): void {
    this.time += dt;
    this.updateFlood();
    this.updateFalls();
    // Aurora: tonight's, faded in with the dark.
    const g = this.game, c = g.clock;
    this.auroraMat.uniforms.uOpacity.value = g.calendar.current.aurora * c.night();
    this.auroraMat.uniforms.uTime.value = this.time;
    this.aurora.visible = this.auroraMat.uniforms.uOpacity.value > 0.01;
    if (this.aurora.visible) this.aurora.position.set(camera.position.x, camera.position.y + 130, camera.position.z);
  }

  private updateFlood(): void {
    // Storm floods (phase 4) and river floods (phase 6, AM).
    const eco = this.game.ecology.floodTiles;
    const tiles = eco.length ? [...this.game.climate.floodTiles, ...eco] : this.game.climate.floodTiles;
    const key = `${tiles.length}:${tiles[0] ?? -1}:${tiles[tiles.length - 1] ?? -1}`;
    if (key === this.key) return;
    this.key = key;
    const c = this.game.city, size = c.size;
    const n = Math.min(MAX_TILES, tiles.length);
    for (let i = 0; i < n; i++) {
      const x = tiles[i] % size, z = (tiles[i] - x) / size;
      this.m.makeTranslation(x + 0.5, c.surfaceY(x + 0.5, z + 0.5) + 0.05, z + 0.5);
      this.flood.setMatrixAt(i, this.m);
    }
    this.flood.count = n;
    this.flood.visible = n > 0;
    this.flood.instanceMatrix.needsUpdate = true;
  }

  private updateFalls(): void {
    const c = this.game.city;
    if (this.fallsKey === c.terrainRevision) return;
    this.fallsKey = c.terrainRevision;
    if (this.falls) {
      this.group.remove(this.falls);
      this.falls.geometry.dispose();
      this.falls = null;
    }
    const s = new Shape();
    const size = c.size;
    const corner = (i: number, j: number) => c.terrain.heights[j * (size + 1) + i];
    for (const w of waterfallSpots(c.terrain)) {
      const [dx, dz] = NEIGHBOURS[w.dir];
      const mx = w.x + dx, mz = w.z + dz;
      // The mountain tile's surface, bilinear from its corners; the fall runs down its middle 40 %.
      const h = (u: number, v: number) => {
        const a = corner(mx, mz), b = corner(mx + 1, mz), cc = corner(mx, mz + 1), d = corner(mx + 1, mz + 1);
        return a * (1 - u) * (1 - v) + b * u * (1 - v) + cc * (1 - u) * v + d * u * v + 0.07;
      };
      // Local axis: from the far side of the mountain tile (t = 1) to the water edge (t = 0); across (q).
      const at = (t: number, q: number): [number, number] => {
        // dir 0: mountain to the north (dz -1): water edge at v = 1, far at v = 0.
        if (w.dir === 0) return [0.5 + q, 1 - t];
        if (w.dir === 2) return [0.5 + q, t];
        if (w.dir === 1) return [t, 0.5 + q];
        return [1 - t, 0.5 + q];
      };
      const pt = (t: number, q: number): number[] => {
        const [u, v] = at(t, q);
        return [mx + u, h(u, v), mz + v];
      };
      const white = 0xcfe6f4, foam = 0xffffff;
      for (const [t0, t1] of [[1, 0.5], [0.5, 0]]) {
        const a = pt(t0, -0.3), b = pt(t0, 0.3), cc = pt(t1, 0.3), d = pt(t1, -0.3);
        s.quad(a, b, cc, d, white);
        s.quad(d, cc, b, a, white);
      }
      // Down the face into the water.
      const e0 = pt(0, -0.3), e1 = pt(0, 0.3);
      const b0 = [e0[0], WATER_LEVEL, e0[2]], b1 = [e1[0], WATER_LEVEL, e1[2]];
      s.quad(e0, e1, b1, b0, white);
      s.quad(b0, b1, e1, e0, white);
      // A foam pool where it lands.
      const fx = w.x + 0.5 - dx * 0.2, fz = w.z + 0.5 - dz * 0.2;
      s.cylinder(fx, WATER_LEVEL - 0.02, fz, 0.45, 0.45, 0.05, 10, foam);
    }
    if (!s.vertexCount) return;
    this.falls = new THREE.Mesh(s.toGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x1a2430 }));
    this.group.add(this.falls);
  }
}
