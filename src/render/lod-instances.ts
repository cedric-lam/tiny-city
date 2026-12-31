// Two InstancedMeshes (near detail and far simple) sharing one list of items.
// Each refresh sorts items into near or far by distance from the camera: one draw call per level, any number of items.
import * as THREE from "three";

export class LodInstances {
  near: THREE.InstancedMesh;
  far: THREE.InstancedMesh;
  private matrices = new Float32Array(16 * 64);
  private colours = new Float32Array(3 * 64);
  private count = 0;
  private capacity = 0;

  constructor(nearGeometry: THREE.BufferGeometry, farGeometry: THREE.BufferGeometry, material: THREE.Material, private readonly castShadow = true) {
    this.near = this.makeMesh(nearGeometry, material, 64);
    this.far = this.makeMesh(farGeometry, material, 64);
    this.capacity = 64;
  }

  private makeMesh(geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(geometry, material, capacity);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
    m.count = 0;
    m.castShadow = this.castShadow;
    m.receiveShadow = true;
    // Instances are spread over the whole map; the per-mesh bounding sphere would be wrong, so never frustum-cull.
    m.frustumCulled = false;
    return m;
  }

  get size(): number {
    return this.count;
  }

  clear(): void {
    this.count = 0;
  }

  add(matrix: THREE.Matrix4, colour: THREE.Color): void {
    if (this.count >= this.capacity) this.grow(this.capacity * 2);
    matrix.toArray(this.matrices, this.count * 16);
    colour.toArray(this.colours, this.count * 3);
    this.count++;
  }

  private grow(capacity: number): void {
    const m = new Float32Array(capacity * 16);
    m.set(this.matrices);
    this.matrices = m;
    const c = new Float32Array(capacity * 3);
    c.set(this.colours);
    this.colours = c;
    this.near = this.replaceMesh(this.near, capacity);
    this.far = this.replaceMesh(this.far, capacity);
    this.capacity = capacity;
  }

  private replaceMesh(old: THREE.InstancedMesh, capacity: number): THREE.InstancedMesh {
    const mesh = this.makeMesh(old.geometry, old.material as THREE.Material, capacity);
    mesh.castShadow = old.castShadow;
    mesh.receiveShadow = old.receiveShadow;
    mesh.renderOrder = old.renderOrder;
    mesh.visible = old.visible;
    mesh.layers.mask = old.layers.mask;
    old.parent?.add(mesh);
    old.parent?.remove(old);
    old.dispose();
    return mesh;
  }

  /** Put every item within `nearDistance` of (cx, cz) in the near mesh, the rest up to `maxDistance` in the far mesh. */
  refresh(cx: number, cy: number, cz: number, nearDistance: number, frustum?: THREE.Frustum, maxDistance = Infinity): void {
    const near2 = nearDistance * nearDistance;
    const max2 = maxDistance * maxDistance;
    const radius = (this.far.geometry.boundingSphere?.radius ?? 2) * 1.6 + 0.5;
    const planes = frustum?.planes;
    const nm = this.near.instanceMatrix.array as Float32Array;
    const fm = this.far.instanceMatrix.array as Float32Array;
    const nc = this.near.instanceColor!.array as Float32Array;
    const fc = this.far.instanceColor!.array as Float32Array;
    let n = 0;
    let f = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * 16;
      const dx = this.matrices[o + 12] - cx;
      const dy = this.matrices[o + 13] - cy;
      const dz = this.matrices[o + 14] - cz;
      if (planes) {
        const x = this.matrices[o + 12], y = this.matrices[o + 13], z = this.matrices[o + 14];
        let inside = true;
        for (let k = 0; k < 6; k++) {
          const pl = planes[k];
          if (pl.normal.x * x + pl.normal.y * y + pl.normal.z * z + pl.constant < -radius) {
            inside = false;
            break;
          }
        }
        if (!inside) continue;
      }
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > max2) continue;
      if (d2 < near2) {
        nm.set(this.matrices.subarray(o, o + 16), n * 16);
        nc.set(this.colours.subarray(i * 3, i * 3 + 3), n * 3);
        n++;
      } else {
        fm.set(this.matrices.subarray(o, o + 16), f * 16);
        fc.set(this.colours.subarray(i * 3, i * 3 + 3), f * 3);
        f++;
      }
    }
    this.near.count = n;
    this.far.count = f;
    this.near.instanceMatrix.clearUpdateRanges();
    this.near.instanceMatrix.addUpdateRange(0, n * 16);
    this.near.instanceMatrix.needsUpdate = true;
    this.far.instanceMatrix.clearUpdateRanges();
    this.far.instanceMatrix.addUpdateRange(0, f * 16);
    this.far.instanceMatrix.needsUpdate = true;
    this.near.instanceColor!.clearUpdateRanges();
    this.near.instanceColor!.addUpdateRange(0, n * 3);
    this.near.instanceColor!.needsUpdate = true;
    this.far.instanceColor!.clearUpdateRanges();
    this.far.instanceColor!.addUpdateRange(0, f * 3);
    this.far.instanceColor!.needsUpdate = true;
  }

  setShadows(on: boolean): void {
    this.near.castShadow = on && this.castShadow;
    this.far.castShadow = on && this.castShadow;
  }
}
