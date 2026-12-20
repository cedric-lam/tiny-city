// Trees: four looks, each an instanced near/far pair. Rebuilt when any tree changes (throttled).
import * as THREE from "three";
import { TREE_VARIANTS } from "../game/catalog";
import type { City } from "../game/city";
import { hash2 } from "../game/rng";
import { Tile, groundHeight } from "../game/terrain";
import { LodInstances } from "./lod-instances";
import { Shape } from "./shape";

const TRUNK = 0x6b4a2e;

function treeShape(variant: number, detail: boolean): Shape {
  const s = new Shape();
  const seg = detail ? 6 : 5;
  if (detail) s.cylinder(0, 0, 0, 0.035, 0.03, 0.2, 4, TRUNK, { cap: false });
  if (variant === 1) {
    if (detail) {
      s.ball(0, 0.38, 0, 0.22, 0x4f8a3a, { rings: 4, segments: seg });
      s.ball(0.08, 0.5, 0.04, 0.14, 0x5a9a42, { rings: 3, segments: 5 });
    } else s.cone(0, 0.12, 0, 0.24, 0.5, seg, 0x4f8a3a);
  } else if (variant === 2) {
    s.cone(0, detail ? 0.1 : 0.05, 0, 0.22, 0.38, seg, 0x2f5f34);
    s.cone(0, 0.32, 0, 0.16, 0.34, seg, 0x356a3a);
  } else if (variant === 3) {
    if (detail) s.ball(0, 0.46, 0, 0.13, 0x5f8f3a, { rings: 4, segments: seg, sy: 2.2 });
    else s.cone(0, 0.1, 0, 0.15, 0.75, seg, 0x5f8f3a);
  } else {
    if (detail) {
      s.ball(0, 0.36, 0, 0.21, 0xd88a3a, { rings: 4, segments: seg });
      s.ball(-0.07, 0.48, -0.03, 0.13, 0xe0a048, { rings: 3, segments: 5 });
    } else s.cone(0, 0.12, 0, 0.23, 0.48, seg, 0xd88a3a);
  }
  return s;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const pos = new THREE.Vector3();
const scl = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const colour = new THREE.Color();

export class TreeLayer {
  readonly group = new THREE.Group();
  private sets: LodInstances[] = [];
  private seenRevision = -1;
  private timer = 0;
  private dirty = true;
  private lastRefresh = new THREE.Vector3(1e9, 0, 0);
  private lastTarget = new THREE.Vector3(1e9, 0, 0);
  readonly triangles: [number, number][] = [];

  constructor(private city: City, material: THREE.Material) {
    for (let v = 1; v <= TREE_VARIANTS; v++) {
      const near = treeShape(v, true).toGeometry();
      const far = treeShape(v, false).toGeometry();
      this.triangles.push([near.index!.count / 3, far.index!.count / 3]);
      const set = new LodInstances(near, far, material);
      set.setShadows(false);
      this.sets.push(set);
      this.group.add(set.near, set.far);
    }
  }

  sync(dt: number): void {
    this.timer -= dt;
    if (this.city.treesRevision === this.seenRevision || this.timer > 0) return;
    this.seenRevision = this.city.treesRevision;
    this.timer = 0.2;
    for (const s of this.sets) s.clear();
    const { size, trees, terrain } = this.city;
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        const v = trees[z * size + x];
        if (!v) continue;
        const mountain = terrain.tiles[z * size + x] === Tile.Mountain;
        // Forest tiles get two trees, others one.
        const count = mountain || hash2(x, z, 8) < 0.35 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const px = x + 0.25 + hash2(x, z, 10 + k) * 0.5;
          const pz = z + 0.25 + hash2(z, x, 12 + k) * 0.5;
          const s = (mountain ? 1.5 : 1) * (0.8 + hash2(x + k, z, 14) * 0.6);
          pos.set(px, groundHeight(terrain, px, pz), pz);
          q.setFromAxisAngle(up, hash2(x, z + k, 16) * Math.PI * 2);
          scl.set(s, s * (0.9 + hash2(x, z, 18) * 0.3), s);
          m4.compose(pos, q, scl);
          colour.setRGB(1, 1, 1).offsetHSL(0, 0, hash2(x, z, 20 + k) * 0.16 - 0.08);
          const variant = k === 0 ? v : 1 + Math.floor(hash2(x, z, 22) * TREE_VARIANTS);
          this.sets[(mountain && variant === 4 ? 2 : variant) - 1].add(m4, colour);
        }
      }
    }
    this.dirty = true;
  }

  refresh(camera: THREE.Vector3, nearDistance: number, frustum: THREE.Frustum, target: THREE.Vector3): void {
    if (!this.dirty && camera.distanceToSquared(this.lastRefresh) < 1 && target.distanceToSquared(this.lastTarget) < 1) return;
    this.dirty = false;
    this.lastRefresh.copy(camera);
    this.lastTarget.copy(target);
    for (const s of this.sets) s.refresh(camera.x, camera.y, camera.z, nearDistance, frustum);
  }

  forceRefresh(): void {
    this.dirty = true;
  }

  setShadows(on: boolean): void {
    for (const s of this.sets) s.setShadows(on);
  }

  get count(): number {
    let n = 0;
    for (const s of this.sets) n += s.size;
    return n;
  }
}
