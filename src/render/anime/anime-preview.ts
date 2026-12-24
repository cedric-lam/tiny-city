// The anime-style prototype district as its own scene: cel-shaded town in chunks, ink outlines, a commuter train
// and falling cherry petals, lit by the shared anime atmosphere (sky, ridges, fields, sun and stable shadows).
// View only; it never touches the game state.
import * as THREE from "three";
import type { Quality } from "../../game/config";
import { AnimeAtmosphere, haloGeometry } from "./atmosphere";
import { DISTRICT, PREVIEW_SHADOWS } from "./config";
import { buildDistrict } from "./district";
import { trainShape } from "./landmarks";
import { COL } from "./props";
import { createOutlineMaterial, createToonMaterial } from "./toon";

const PETALS = 700;

export class AnimePreview {
  readonly scene = new THREE.Scene();
  readonly centre = new THREE.Vector3(24, 0, 18);
  readonly bounds = { x0: DISTRICT.x0 - 6, x1: DISTRICT.x1 + 6, z0: DISTRICT.z0 - 6, z1: DISTRICT.z1 + 6 };
  /** Sun, sky, fog and the stable two-map shadows (shared with the full city). */
  readonly atmosphere: AnimeAtmosphere;
  private solids: THREE.Mesh[] = [];
  /** Meshes that cast shadows when the camera is close enough. */
  private casters: THREE.Mesh[] = [];
  private signs: THREE.Mesh;
  private halos: THREE.Points;
  private trains: THREE.Group[] = [];
  private petals: THREE.Points;
  private petalSeed: Float32Array;
  private sakura: [number, number][];
  private time = 0;
  readonly info: { lots: number; triangles: number; chunks: number };
  exposure = 1;

  // Pass-throughs kept for the measuring scripts (tick.mjs, dusk.mjs) and the HUD switch.
  get dayShadows(): boolean { return this.atmosphere.dayShadows; }
  get hourStep(): number { return this.atmosphere.hourStep; }
  set hourStep(v: number) { this.atmosphere.hourStep = v; }
  get held(): number[] { return this.atmosphere.held; }
  set held(v: number[]) { this.atmosphere.held = v; }
  get shadowFar(): number { return this.atmosphere.shadowFar; }
  set shadowFar(v: number) { this.atmosphere.shadowFar = v; }
  get castersOn(): boolean { return this.atmosphere.castersOn; }
  get sun(): THREE.DirectionalLight { return this.atmosphere.sun; }
  get shadowLights(): THREE.DirectionalLight[] { return this.atmosphere.shadowLights; }
  get light() { return this.atmosphere.light; }
  shadowClock(hour: number): [number, number] { return this.atmosphere.shadowClock(hour); }
  sunDirAt(hour: number, out: THREE.Vector3): THREE.Vector3 { return this.atmosphere.sunDirAt(hour, out); }

  constructor() {
    const t0 = performance.now();
    const built = buildDistrict();
    this.atmosphere = new AnimeAtmosphere(this.scene, { centre: [24, 18], ridgeScale: 1, fieldPlain: true });
    this.atmosphere.onCasters = (on) => {
      for (const m of this.casters) m.castShadow = on;
    };
    const toon = createToonMaterial();
    const outlineMat = createOutlineMaterial();
    this.atmosphere.outlines.push(outlineMat);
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

    // Two commuter trains, one on each track, running in opposite directions.
    const t = trainShape();
    const tSolid = t.solid.toGeometry(true);
    const tFlat = t.flat.toGeometry(false);
    for (const z of built.tracks) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(tSolid, toon);
      // No train shadow: the shadow maps are only redrawn when the sun steps, so a moving shadow would lag.
      const ol = new THREE.Mesh(tSolid, outlineMat);
      ol.renderOrder = 1;
      g.add(body, ol, new THREE.Mesh(tFlat, toon));
      g.position.set(0, 0.04, z);
      this.trains.push(g);
      this.scene.add(g);
    }

    // Light halos (fake bloom): one point per lantern, lamp, sign or lit window.
    const n = built.glows.length / 5;
    this.halos = new THREE.Points(haloGeometry(built.glows), this.atmosphere.haloMaterial);
    this.halos.frustumCulled = false;
    this.halos.renderOrder = 4;
    this.scene.add(this.halos);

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
    this.atmosphere.setShadowBudget(PREVIEW_SHADOWS[q]);
  }

  /** Cedric's fallback switch: cast shadows by day on or off (dusk always has them). */
  setDayShadows(on: boolean): void {
    this.atmosphere.setDayShadows(on);
  }

  update(hour: number, dt: number, camera: THREE.PerspectiveCamera, target: THREE.Vector3, renderer: THREE.WebGLRenderer): void {
    this.time += dt;
    const L = this.atmosphere.update(hour, dt, camera, target, renderer);
    this.exposure = this.atmosphere.exposure;
    (this.signs.material as THREE.MeshBasicMaterial).color.setScalar(0.95 + L.glow * 0.5);
    this.halos.visible = this.atmosphere.halosOn;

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
