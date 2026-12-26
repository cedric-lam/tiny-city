// What walk mode shows (phase 3, D2–D3): litter on the streets, animals in their habitats, the garden plot,
// an arrow over the delivery address, a sparkle when treasure is close, and the pet trotting after the player.
// Drawn only while walking, near the player. Nothing casts shadows.
import * as THREE from "three";
import type { Activities, Species } from "../game/activities";
import type { City } from "../game/city";
import type { Player } from "../game/player";

const COLOURS: Record<Species, number> = {
  cat: 0xe8a050, dog: 0xc89060, tanuki: 0x6a5a48, squirrel: 0xb06a3a, frog: 0x5aa04a,
  duck: 0xf0f0e8, heron: 0xc8ccd4, sparrow: 0x9a7a5a, crow: 0x2a2a30, fox: 0xd8743a, owl: 0x8a7258,
};
const BIRDS = new Set<Species>(["duck", "heron", "sparrow", "crow", "owl"]);
const SIZES: Partial<Record<Species, number>> = { dog: 1.25, tanuki: 1.15, squirrel: 0.7, frog: 0.55, heron: 1.4, sparrow: 0.6, crow: 0.85, fox: 1.1, owl: 0.8 };
const RANGE = 40;

function four(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(0.16, 0.07, 0.07).translate(0, 0.07, 0);
  const head = new THREE.BoxGeometry(0.06, 0.06, 0.06).translate(0.1, 0.11, 0);
  const tail = new THREE.BoxGeometry(0.07, 0.02, 0.02).translate(-0.11, 0.1, 0);
  const legs = [-0.05, 0.05].flatMap((x) => [-0.025, 0.025].map((z) => new THREE.BoxGeometry(0.02, 0.04, 0.02).translate(x, 0.02, z)));
  return merge([g, head, tail, ...legs]);
}

function bird(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(0.05, 8, 6).scale(1.4, 0.9, 1).translate(0, 0.07, 0);
  const head = new THREE.SphereGeometry(0.03, 8, 6).translate(0.07, 0.11, 0);
  const beak = new THREE.ConeGeometry(0.012, 0.04, 5).rotateZ(-Math.PI / 2).translate(0.11, 0.11, 0);
  const legs = new THREE.BoxGeometry(0.01, 0.04, 0.03).translate(0, 0.02, 0);
  return merge([body, head, beak, legs]);
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Small merge without the addons package: non-indexed position + normal.
  const pos: number[] = [];
  const nor: number[] = [];
  for (const p of parts) {
    const g = p.index ? p.toNonIndexed() : p;
    pos.push(...(g.getAttribute("position").array as Float32Array));
    nor.push(...(g.getAttribute("normal").array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

function inst(geo: THREE.BufferGeometry, mat: THREE.Material, n: number): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
  m.frustumCulled = false;
  m.count = 0;
  return m;
}

export class ActivityLayer {
  readonly group = new THREE.Group();
  private litter: THREE.InstancedMesh;
  private beasts: THREE.InstancedMesh;
  private birds: THREE.InstancedMesh;
  private arrow: THREE.Mesh;
  private sparkle: THREE.Mesh;
  private soil: THREE.Mesh;
  private sprouts: THREE.Mesh;
  private pet: THREE.Mesh;
  private petPos = new THREE.Vector3();
  private time = 0;
  reducedMotion = false;

  constructor() {
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.litter = inst(new THREE.IcosahedronGeometry(0.035, 0).translate(0, 0.035, 0), new THREE.MeshLambertMaterial({ color: 0xe8e4dc }), 32);
    this.beasts = inst(four(), mat, 32);
    this.birds = inst(bird(), mat, 32);
    this.arrow = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xffc040 }));
    this.sparkle = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.85 }));
    this.soil = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.03, 0.8).translate(0.5, 0.015, 0.5), new THREE.MeshLambertMaterial({ color: 0x6a4a30 }));
    this.sprouts = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 5).translate(0.5, 0.09, 0.5), new THREE.MeshLambertMaterial({ color: 0x5ab04a }));
    this.pet = new THREE.Mesh(four(), new THREE.MeshLambertMaterial({ color: 0xe8a050 }));
    this.pet.scale.setScalar(1.3);
    for (const m of [this.litter, this.beasts, this.birds, this.arrow, this.sparkle, this.soil, this.sprouts, this.pet]) {
      m.castShadow = false;
      this.group.add(m);
    }
    this.group.visible = false;
  }

  update(city: City, a: Activities, p: Player, dt: number): void {
    this.group.visible = p.active;
    if (!p.active) return;
    if (!this.reducedMotion) this.time += dt;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    const col = new THREE.Color();
    let nl = 0, nb = 0, nf = 0;
    for (const sp of a.spots) {
      if (sp.done || Math.hypot(sp.x - p.x, sp.z - p.z) > RANGE) continue;
      const seed = (sp.x * 7.1 + sp.z * 3.3) % 6.28;
      if (sp.kind === "litter" && nl < 32) {
        m.compose(v.set(sp.x, 0.03 + city.surfaceY(sp.x, sp.z), sp.z), q.setFromAxisAngle(up, seed), s.set(1, 1, 1));
        this.litter.setMatrixAt(nl++, m);
      } else if (sp.kind === "animal" && sp.species) {
        const sc = SIZES[sp.species] ?? 1;
        // Idle: turn slowly, birds peck.
        const yaw = seed + (this.reducedMotion ? 0 : Math.sin(this.time * 0.6 + seed) * 0.8);
        const target = BIRDS.has(sp.species) ? this.birds : this.beasts;
        const n = BIRDS.has(sp.species) ? nf : nb;
        if (n >= 32) continue;
        m.compose(v.set(sp.x, city.surfaceY(sp.x, sp.z), sp.z), q.setFromAxisAngle(up, yaw), s.set(sc, sc, sc));
        target.setMatrixAt(n, m);
        target.setColorAt(n, col.set(COLOURS[sp.species]));
        if (BIRDS.has(sp.species)) nf++;
        else nb++;
      }
    }
    this.litter.count = nl;
    this.beasts.count = nb;
    this.birds.count = nf;
    for (const x of [this.litter, this.beasts, this.birds]) {
      x.instanceMatrix.needsUpdate = true;
      if (x.instanceColor) x.instanceColor.needsUpdate = true;
    }
    // Delivery arrow over the address.
    const d = a.delivery && city.buildings.get(a.delivery.to);
    this.arrow.visible = !!d;
    if (d) this.arrow.position.set(d.x + d.w / 2, 1.6 + city.levelY(d.x, d.z) + (this.reducedMotion ? 0 : Math.sin(this.time * 3) * 0.1), d.z + d.d / 2);
    // Treasure sparkle when hot.
    const hint = a.treasureHint(p.x, p.z);
    this.sparkle.visible = hint === "hot";
    if (hint === "hot") {
      let best = a.spots[0];
      let bd = Infinity;
      for (const sp of a.spots) if (sp.kind === "treasure" && !sp.done && Math.hypot(sp.x - p.x, sp.z - p.z) < bd) { bd = Math.hypot(sp.x - p.x, sp.z - p.z); best = sp; }
      this.sparkle.position.set(best.x, 0.15 + city.surfaceY(best.x, best.z) + (this.reducedMotion ? 0 : Math.abs(Math.sin(this.time * 4)) * 0.1), best.z);
      this.sparkle.rotation.y = this.time * 2;
    }
    // Garden plot.
    const gt = a.gardenTile();
    this.soil.visible = !!gt;
    this.sprouts.visible = !!gt && !!a.garden;
    if (gt) {
      const gy = city.surfaceY(gt[0] + 0.5, gt[1] + 0.5);
      this.soil.position.set(gt[0], gy, gt[1]);
      this.sprouts.position.set(gt[0], gy, gt[1]);
      const g = a.garden;
      this.sprouts.scale.setScalar(g ? (g.watered ? 1.6 : 0.8) : 1);
    }
    // Pet: follows a little behind the player.
    this.pet.visible = !!a.pet;
    if (a.pet) {
      (this.pet.material as THREE.MeshLambertMaterial).color.set(COLOURS[a.pet]);
      const behind = v.set(p.x - Math.sin(p.heading) * 0.55, 0, p.z - Math.cos(p.heading) * 0.55);
      if (this.petPos.lengthSq() === 0 || this.petPos.distanceTo(behind) > 6) this.petPos.copy(behind);
      const k = 1 - Math.exp(-4 * dt);
      const dx = (behind.x - this.petPos.x) * k, dz = (behind.z - this.petPos.z) * k;
      this.petPos.x += dx;
      this.petPos.z += dz;
      this.pet.position.set(this.petPos.x, city.surfaceY(this.petPos.x, this.petPos.z), this.petPos.z);
      if (Math.hypot(dx, dz) > 1e-4) this.pet.rotation.y = Math.atan2(dz, dx) * -1;
    }
  }
}
