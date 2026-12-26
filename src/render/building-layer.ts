// All buildings, drawn as instanced meshes: one near and one far mesh per kind and variant.
import * as THREE from "three";
import { BUILDING_KINDS, CATALOG, MY_HOUSE_MAX_LEVEL, type BuildingKind } from "../game/catalog";
import type { City } from "../game/city";
import { hash2 } from "../game/rng";
import { LodInstances } from "./lod-instances";
import { buildModel, classicVariant } from "./models";

/** Near and far geometry per model key, built on first use and shared with the placement preview. */
export class ModelCache {
  private cache = new Map<string, { near: THREE.BufferGeometry; far: THREE.BufferGeometry; triangles: [number, number] }>();

  get(kind: BuildingKind, variant: number): { near: THREE.BufferGeometry; far: THREE.BufferGeometry; triangles: [number, number] } {
    variant = classicVariant(kind, variant);
    const key = `${kind}:${variant}`;
    let m = this.cache.get(key);
    if (!m) {
      const near = buildModel(kind, variant, true).toGeometry();
      const far = buildModel(kind, variant, false).toGeometry();
      m = { near, far, triangles: [near.index!.count / 3, far.index!.count / 3] };
      this.cache.set(key, m);
    }
    return m;
  }

  /** Every model key that exists. */
  static keys(): [BuildingKind, number][] {
    const out: [BuildingKind, number][] = [];
    for (const kind of BUILDING_KINDS) {
      if (kind === "myhouse") for (let l = 1; l <= MY_HOUSE_MAX_LEVEL; l++) out.push([kind, l]);
      else for (let v = 0; v < CATALOG[kind].variants; v++) if (classicVariant(kind, v) === v) out.push([kind, v]);
    }
    return out;
  }
}

const tint = new THREE.Color();
const white = new THREE.Color(1, 1, 1);
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const pos = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);
const up = new THREE.Vector3(0, 1, 0);

export class BuildingLayer {
  readonly group = new THREE.Group();
  private sets = new Map<string, LodInstances>();
  private seenRevision = -1;
  private rebuildTimer = 0;
  private lastRefresh = new THREE.Vector3(1e9, 0, 0);
  private lastTarget = new THREE.Vector3(1e9, 0, 0);
  private dirty = true;
  shadows = false;

  constructor(private city: City, private models: ModelCache, private material: THREE.Material) {}

  private set(kind: BuildingKind, variant: number): LodInstances {
    // Phase-4 variants share their classic model's instanced mesh, so the classic look has no extra draw calls.
    variant = classicVariant(kind, variant);
    const key = `${kind}:${variant}`;
    let s = this.sets.get(key);
    if (!s) {
      const g = this.models.get(kind, variant);
      s = new LodInstances(g.near, g.far, this.material);
      s.setShadows(this.shadows);
      this.sets.set(key, s);
      this.group.add(s.near, s.far);
    }
    return s;
  }

  /** Rebuild the instance lists when buildings changed (at most 8 times a second while auto-grow runs). */
  sync(dt: number): void {
    this.rebuildTimer -= dt;
    if (this.city.buildingsRevision === this.seenRevision || this.rebuildTimer > 0) return;
    this.seenRevision = this.city.buildingsRevision;
    this.rebuildTimer = 0.12;
    for (const s of this.sets.values()) s.clear();
    for (const b of this.city.buildings.values()) {
      const variant = b.kind === "myhouse" ? this.city.myHouseLevel : b.variant;
      const s = this.set(b.kind, variant);
      pos.set(b.x + b.w / 2, this.city.levelY(b.x, b.z), b.z + b.d / 2);
      q.setFromAxisAngle(up, (b.rot * Math.PI) / 2);
      m4.compose(pos, q, one);
      if (b.kind === "myhouse") tint.copy(white);
      else tint.setHSL(hash2(b.x, b.z, 3), 0.35, 0.82).lerp(white, 0.45 + hash2(b.z, b.x, 4) * 0.3);
      s.add(m4, tint);
    }
    this.dirty = true;
  }

  /** Re-sort near and far when the camera has moved enough, or after a rebuild. */
  refresh(camera: THREE.Vector3, nearDistance: number, frustum: THREE.Frustum, target: THREE.Vector3): void {
    if (!this.dirty && camera.distanceToSquared(this.lastRefresh) < 1 && target.distanceToSquared(this.lastTarget) < 1) return;
    this.dirty = false;
    this.lastRefresh.copy(camera);
    this.lastTarget.copy(target);
    for (const s of this.sets.values()) s.refresh(camera.x, camera.y, camera.z, nearDistance, frustum);
  }

  forceRefresh(): void {
    this.dirty = true;
  }

  setShadows(on: boolean): void {
    this.shadows = on;
    for (const s of this.sets.values()) s.setShadows(on);
  }
}
