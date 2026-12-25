// Ambient life (phase 3, C3): birds circling over parks in the daytime, flags on civic buildings and laundry
// lines behind some houses, moving in the wind. A handful of instanced meshes; only things near the camera
// target are animated and drawn. Nothing here casts shadows. With reduced motion everything holds still.
import * as THREE from "three";
import type { Building, City } from "../game/city";
import { hash2 } from "../game/rng";
import { NEIGHBOURS, Tile } from "../game/terrain";
import { GLOW_NONE, Shape } from "./shape";

const FLAG_KINDS = new Set(["school", "bank", "museum", "station", "fire", "police", "library", "clinic"]);
const FLAG_COLOURS: Record<string, number> = { school: 0x3a7ad8, bank: 0xe8c040, museum: 0xc04a6a, station: 0x4aa86a, fire: 0xe04030, police: 0x3048a0, library: 0x8a5ad0, clinic: 0xf0f0f0 };
const CLOTH_COLOURS = [0xf4f0e8, 0x8ac0e8, 0xf0a0b0, 0xf0d870, 0xa0d8a0, 0xffffff];
const RANGE = 110;
/** Laundry is tiny: animate and draw it only close to the view target. */
const LAUNDRY_RANGE = 45;
const MAX_FLAGS = 600;
const MAX_LINES = 800;
const MAX_BIRDS = 120;

function mesh(geo: THREE.BufferGeometry, material: THREE.Material, n: number): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, material, n);
  m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
  m.frustumCulled = false;
  m.castShadow = false;
  m.receiveShadow = true;
  m.count = 0;
  return m;
}

interface Flag { x: number; z: number; y: number; h: number; seed: number; colour: number }
interface LaundryLine { x: number; y: number; z: number; alongX: boolean; seed: number }
interface Flock { x: number; y: number; z: number; r: number; seed: number }

export class AmbientLife {
  readonly group = new THREE.Group();
  private poles: THREE.InstancedMesh;
  private flagCloth: THREE.InstancedMesh;
  private linePosts: THREE.InstancedMesh;
  private cloth: THREE.InstancedMesh;
  private birds: THREE.InstancedMesh;
  private flags: Flag[] = [];
  private lines: LaundryLine[] = [];
  private flocks: Flock[] = [];
  private seen = -1;
  private seenRoads = -1;
  private timer = 0;
  private time = 0;
  reducedMotion = false;
  /** Drawn counts (for checks). */
  shown = { flags: 0, laundry: 0, birds: 0 };

  /** Roof height of a building (from the view's models), so flags stand on top. */
  heightOf: (b: Building) => number = () => 0;

  constructor(private city: City, material: THREE.Material) {
    const pole = new Shape().cylinder(0, 0, 0, 0.012, 0.01, 1, 4, 0xd8dce0, { cap: false });
    // Flag cloth hangs from the pole at x = 0 towards +x; 3 strips so the flutter bends it.
    const flag = new Shape();
    for (let k = 0; k < 3; k++) flag.box(0.05 + k * 0.1, -0.16, 0, 0.1, 0.16, 0.006, 0xffffff);
    const posts = new Shape();
    for (const x of [-0.36, 0.36]) posts.cylinder(x, 0, 0, 0.01, 0.01, 0.3, 4, 0xa89070, { cap: false });
    posts.box(0, 0.29, 0, 0.72, 0.006, 0.006, 0xe8e8e8);
    const cloth = new Shape().box(0, -0.12, 0, 0.12, 0.12, 0.005, 0xffffff);
    // A bird: two wings in a shallow V; scaled in y each frame to flap.
    const bird = new Shape();
    bird.tri([0, 0, 0.05], [-0.16, 0.04, -0.02], [0, 0, -0.04], 0x2a2e36, GLOW_NONE);
    bird.tri([0, 0, 0.05], [0, 0, -0.04], [0.16, 0.04, -0.02], 0x2a2e36, GLOW_NONE);
    bird.tri([0, 0, 0.05], [0, 0, -0.04], [-0.16, 0.04, -0.02], 0x2a2e36, GLOW_NONE);
    bird.tri([0, 0, 0.05], [0.16, 0.04, -0.02], [0, 0, -0.04], 0x2a2e36, GLOW_NONE);
    this.poles = mesh(pole.toGeometry(), material, MAX_FLAGS);
    this.flagCloth = mesh(flag.toGeometry(), material, MAX_FLAGS);
    this.linePosts = mesh(posts.toGeometry(), material, MAX_LINES);
    this.cloth = mesh(cloth.toGeometry(), material, MAX_LINES * 3);
    this.birds = mesh(bird.toGeometry(), material, MAX_BIRDS);
    this.group.add(this.poles, this.flagCloth, this.linePosts, this.cloth, this.birds);
  }

  /** Where flags, laundry and flocks are; rebuilt when buildings or roads change (at most twice a second). */
  private rebuild(): void {
    const c = this.city;
    this.flags = [];
    this.lines = [];
    this.flocks = [];
    for (const b of c.buildings.values()) {
      if (FLAG_KINDS.has(b.kind) && this.flags.length < MAX_FLAGS * 2) {
        this.flags.push({ x: b.x + 0.2, z: b.z + 0.2, y: this.heightOf(b) + c.levelY(b.x, b.z), h: 0.5, seed: hash2(b.x, b.z, 71), colour: FLAG_COLOURS[b.kind] ?? 0xffffff });
      } else if (b.kind === "house" && hash2(b.x, b.z, 72) < 0.35) {
        // The open plot behind the house (away from the road it faces).
        const back = (b.rot + 2) % 4;
        const [dx, dz] = NEIGHBOURS[[2, 1, 0, 3][back]];
        const tx = b.x + dx, tz = b.z + dz;
        if (!c.inBounds(tx, tz) || c.tile(tx, tz) !== Tile.Grass || c.buildingAt(tx, tz) || c.roads[c.index(tx, tz)] || c.ways[c.index(tx, tz)]) continue;
        this.lines.push({ x: tx + 0.5, y: c.surfaceY(tx + 0.5, tz + 0.5), z: tz + 0.5, alongX: dz !== 0, seed: hash2(b.x, b.z, 73) });
      } else if ((b.kind === "park" || b.kind === "plaza") && this.flocks.length < MAX_BIRDS / 6) {
        if (hash2(b.x, b.z, 74) < 0.5) this.flocks.push({ x: b.x + b.w / 2, y: c.levelY(b.x, b.z), z: b.z + b.d / 2, r: 2.5 + hash2(b.x, b.z, 75) * 3, seed: hash2(b.x, b.z, 76) });
      }
    }
  }

  update(dt: number, target: THREE.Vector3, hour: number, windTime: number): void {
    const c = this.city;
    this.timer -= dt;
    if ((c.buildingsRevision !== this.seen || c.roadsRevision !== this.seenRoads) && this.timer <= 0) {
      this.seen = c.buildingsRevision;
      this.seenRoads = c.roadsRevision;
      this.timer = 0.5;
      this.rebuild();
    }
    if (!this.reducedMotion) this.time += dt;
    const t = this.time;
    const wt = this.reducedMotion ? 0 : windTime;
    const r2 = RANGE * RANGE;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const col = new THREE.Color();
    const near = (x: number, z: number) => (x - target.x) ** 2 + (z - target.z) ** 2 < r2;

    let nf = 0;
    for (const f of this.flags) {
      if (nf >= MAX_FLAGS || !near(f.x, f.z)) continue;
      p.set(f.x, f.y, f.z);
      sc.set(1, f.h, 1);
      m.compose(p, q.identity(), sc);
      this.poles.setMatrixAt(nf, m);
      // Wind from the west: the flag points east and swings and flutters.
      const swing = this.reducedMotion ? 0 : 0.35 * Math.sin(wt * 1.6 + f.seed * 20) + 0.12 * Math.sin(wt * 4.3 + f.seed * 7);
      e.set(0, swing, 0);
      p.set(f.x, f.y + f.h, f.z);
      sc.set(1 + (this.reducedMotion ? 0 : 0.08 * Math.sin(wt * 6 + f.seed * 11)), 1, 1);
      m.compose(p, q.setFromEuler(e), sc);
      this.flagCloth.setMatrixAt(nf, m);
      col.set(f.colour);
      this.flagCloth.setColorAt(nf, col);
      nf++;
    }

    let nl = 0;
    let nc = 0;
    for (const l of this.lines) {
      if (nl >= MAX_LINES || (l.x - target.x) ** 2 + (l.z - target.z) ** 2 > LAUNDRY_RANGE * LAUNDRY_RANGE) continue;
      e.set(0, l.alongX ? 0 : Math.PI / 2, 0);
      p.set(l.x, l.y, l.z);
      m.compose(p, q.setFromEuler(e), sc.set(1, 1, 1));
      this.linePosts.setMatrixAt(nl, m);
      for (let k = 0; k < 3; k++) {
        const off = -0.22 + k * 0.22;
        const sway = this.reducedMotion ? 0 : 0.25 * Math.sin(wt * 2.1 + l.seed * 13 + k * 0.9);
        const cx = l.alongX ? l.x + off : l.x;
        const cz = l.alongX ? l.z : l.z + off;
        e.set(sway, l.alongX ? 0 : Math.PI / 2, 0, "YXZ");
        p.set(cx, 0.29 + l.y, cz);
        m.compose(p, q.setFromEuler(e), sc.set(1, 1, 1));
        this.cloth.setMatrixAt(nc, m);
        col.set(CLOTH_COLOURS[Math.floor(hash2(l.seed * 1000, k, 77) * CLOTH_COLOURS.length)]);
        this.cloth.setColorAt(nc, col);
        nc++;
      }
      nl++;
    }

    let nb = 0;
    // Birds settle for the night: they shrink away over 17:30–18:30 and come back over 06:00–07:00 (no pop).
    const presence = THREE.MathUtils.smoothstep(hour, 6, 7) * (1 - THREE.MathUtils.smoothstep(hour, 17.5, 18.5));
    if (presence > 0.01) {
      for (const fl of this.flocks) {
        if (!near(fl.x, fl.z)) continue;
        for (let k = 0; k < 6 && nb < MAX_BIRDS; k++) {
          const a = (this.reducedMotion ? fl.seed * 10 : t * (0.35 + fl.seed * 0.2)) + k * 0.45 + fl.seed * 6;
          const rr = fl.r + Math.sin(k * 1.7 + fl.seed) * 0.6;
          const y = 1.6 + fl.seed * 1.0 + Math.sin(a * 2 + k) * 0.2;
          p.set(fl.x + Math.cos(a) * rr, y + fl.y, fl.z + Math.sin(a) * rr);
          // Fly along the circle (tangent), wings flapping.
          e.set(0, -a, 0);
          const flap = this.reducedMotion ? 1 : 0.4 + 0.8 * Math.abs(Math.sin(t * 9 + k * 1.3 + fl.seed * 5));
          m.compose(p, q.setFromEuler(e), sc.set(1.4 * presence, flap * 1.4 * presence, 1.4 * presence));
          this.birds.setMatrixAt(nb, m);
          nb++;
        }
      }
    }

    this.poles.count = nf;
    this.flagCloth.count = nf;
    this.linePosts.count = nl;
    this.cloth.count = nc;
    this.birds.count = nb;
    this.shown = { flags: nf, laundry: nl, birds: nb };
    for (const x of [this.poles, this.flagCloth, this.linePosts, this.cloth, this.birds]) {
      x.visible = x.count > 0;
      x.instanceMatrix.needsUpdate = true;
      if (x.instanceColor) x.instanceColor.needsUpdate = true;
    }
  }
}
