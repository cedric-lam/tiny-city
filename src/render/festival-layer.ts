// Festival stalls in the city (phase 3, E1): striped-awning stalls with glowing lanterns, a lantern arch at
// Materials are smooth Lambert, not toon: the plain toon gradient has hard bands that would step as the
// dusk light changes (the city's own toon shader eases its bands; these small layers do not need it).
// each photo spot, a vendor behind every stall and a few visitors in front. Shown near the view target on
// event days, in both looks (it lives in the preview group). No shadows.
import * as THREE from "three";
import type { Stall } from "../game/festival";
import { hash2 } from "../game/rng";
import { NEIGHBOURS } from "../game/terrain";

const AWNINGS = [0xe04050, 0x3a7ad8, 0xf0a030, 0x40a060, 0xe070b0];
const CLOTHES = [0xe05a5a, 0x4a8ae0, 0xf0d060, 0x6ac07a, 0xb07ae0, 0xf09a50, 0x50c0c0, 0x2c3e78];
const MAX = 64;

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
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
  m.castShadow = false;
  m.count = 0;
  return m;
}

export class FestivalLayer {
  readonly group = new THREE.Group();
  private counters: THREE.InstancedMesh;
  private awnings: THREE.InstancedMesh;
  private lanterns: THREE.InstancedMesh;
  private arches: THREE.InstancedMesh;
  private people: THREE.InstancedMesh;
  private heads: THREE.InstancedMesh;
  private lanternMat: THREE.MeshBasicMaterial;
  private lastKey = "";
  /** Ground height (hills, phase 4). */
  ground: (x: number, z: number) => number = () => 0;

  constructor() {
    const wood = new THREE.MeshLambertMaterial({ color: 0xffffff });
    // Counter and four posts, model faces +z (the street).
    const counter = merge([
      new THREE.BoxGeometry(0.62, 0.16, 0.26).translate(0, 0.08, 0.04),
      ...[-0.29, 0.29].flatMap((x) => [-0.12, 0.17].map((z) => new THREE.BoxGeometry(0.03, 0.42, 0.03).translate(x, 0.21, z))),
    ]);
    const awning = new THREE.BoxGeometry(0.7, 0.03, 0.4).rotateX(-0.25).translate(0, 0.44, 0.06);
    this.counters = inst(counter, wood, MAX);
    this.awnings = inst(awning, new THREE.MeshLambertMaterial({ color: 0xffffff }), MAX);
    this.lanternMat = new THREE.MeshBasicMaterial({ color: 0xffb050 });
    this.lanterns = inst(merge([-0.22, 0, 0.22].map((x) => new THREE.SphereGeometry(0.035, 8, 6).translate(x, 0.4, 0.27))), this.lanternMat, MAX);
    // Lantern arch: two red posts and a beam.
    const arch = merge([
      new THREE.BoxGeometry(0.04, 0.8, 0.04).translate(-0.36, 0.4, 0),
      new THREE.BoxGeometry(0.04, 0.8, 0.04).translate(0.36, 0.4, 0),
      new THREE.BoxGeometry(0.86, 0.05, 0.05).translate(0, 0.8, 0),
      new THREE.BoxGeometry(0.78, 0.03, 0.03).translate(0, 0.7, 0),
    ]);
    this.arches = inst(arch, new THREE.MeshLambertMaterial({ color: 0xd8402c }), MAX);
    this.people = inst(new THREE.CylinderGeometry(0.035, 0.04, 0.13, 6).translate(0, 0.065, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), MAX * 4);
    this.heads = inst(new THREE.SphereGeometry(0.032, 8, 6).translate(0, 0.165, 0), new THREE.MeshLambertMaterial({ color: 0xf1c8a0 }), MAX * 4);
    this.group.add(this.counters, this.awnings, this.lanterns, this.arches, this.people, this.heads);
  }

  update(stalls: Stall[], _target: THREE.Vector3, hour: number): void {
    const night = hour >= 12 ? THREE.MathUtils.clamp((hour - 17) / 2.5, 0, 1) : THREE.MathUtils.clamp((7 - hour) / 2, 0, 1);
    // Lanterns brighten slowly through the evening (over 2.5 hours, so no frame shows a visible step).
    const k = THREE.MathUtils.smoothstep(night, 0, 1);
    this.lanternMat.color.setRGB(1, 0.62 + 0.25 * k, 0.25 + 0.2 * k);
    // At most 30 stalls in a city: draw them all, so panning never makes stalls or people pop in or out.
    const key = `${stalls.length}:${stalls[0]?.x ?? 0}:${stalls[stalls.length - 1]?.z ?? 0}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const v = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    const c = new THREE.Color();
    let ns = 0, na = 0, np = 0;
    const person = (x: number, z: number, yaw: number, seed: number) => {
      if (np >= MAX * 4) return;
      m.compose(v.set(x, 0.02 + this.ground(x, z), z), q.setFromAxisAngle(up, yaw), one);
      this.people.setMatrixAt(np, m);
      this.heads.setMatrixAt(np, m);
      this.people.setColorAt(np, c.set(CLOTHES[Math.floor(seed * CLOTHES.length) % CLOTHES.length]));
      np++;
    };
    for (const s of stalls) {
      const [fx, fz] = NEIGHBOURS[s.face];
      const yaw = Math.atan2(fx, fz);
      if (s.kind === "photo") {
        if (na >= MAX) continue;
        // The arch spans across the pavement, facing the street.
        m.compose(v.set(s.x, this.ground(s.x, s.z), s.z), q.setFromAxisAngle(up, yaw), one);
        this.arches.setMatrixAt(na++, m);
        person(s.x + fx * 0.25, s.z + fz * 0.25, yaw + Math.PI, hash2(s.x, s.z, 1));
        continue;
      }
      if (ns >= MAX) continue;
      m.compose(v.set(s.x, this.ground(s.x, s.z), s.z), q.setFromAxisAngle(up, yaw), one);
      this.counters.setMatrixAt(ns, m);
      this.awnings.setMatrixAt(ns, m);
      this.lanterns.setMatrixAt(ns, m);
      this.counters.setColorAt(ns, c.set(0xb08860));
      this.awnings.setColorAt(ns, c.set(AWNINGS[Math.floor(hash2(s.x, s.z, 2) * AWNINGS.length)]));
      ns++;
      // Vendor behind the counter, two or three visitors in front.
      person(s.x - fx * 0.12, s.z - fz * 0.12, yaw, hash2(s.x, s.z, 3));
      const visitors = 2 + Math.floor(hash2(s.z, s.x, 4) * 2);
      for (let k = 0; k < visitors; k++) {
        const side = (k - (visitors - 1) / 2) * 0.18;
        person(s.x + fx * 0.32 + fz * side, s.z + fz * 0.32 - fx * side, yaw + Math.PI, hash2(s.x + k, s.z, 5));
      }
    }
    this.counters.count = ns;
    this.awnings.count = ns;
    this.lanterns.count = ns;
    this.arches.count = na;
    this.people.count = np;
    this.heads.count = np;
    for (const x of [this.counters, this.awnings, this.lanterns, this.arches, this.people, this.heads]) {
      x.visible = x.count > 0;
      x.instanceMatrix.needsUpdate = true;
      if (x.instanceColor) x.instanceColor.needsUpdate = true;
    }
  }
}
