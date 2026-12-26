// Power lines and water pipes (phase 4, L3): wooden poles with wires along power lines, round covers along
// water pipes. Instanced; rebuilt when the lines change (or the hills under them). No shadows.
import * as THREE from "three";
import type { City } from "../game/city";
import { LINE_POWER, LINE_WATER, type Networks } from "../game/networks";

const MAX = 6000;

function inst(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, MAX);
  m.frustumCulled = false;
  m.castShadow = false;
  m.count = 0;
  return m;
}

export class NetworkLayer {
  readonly group = new THREE.Group();
  private poles: THREE.InstancedMesh;
  private wires: THREE.InstancedMesh;
  private covers: THREE.InstancedMesh;
  private seen = "";

  constructor(material: THREE.Material) {
    void material;
    const pole = new THREE.CylinderGeometry(0.018, 0.022, 0.6, 5).translate(0, 0.3, 0);
    const arm = new THREE.BoxGeometry(0.16, 0.015, 0.015).translate(0, 0.56, 0);
    const merged = new THREE.BufferGeometry();
    const parts = [pole.toNonIndexed(), arm.toNonIndexed()];
    const pos: number[] = [], nor: number[] = [];
    for (const p of parts) {
      pos.push(...(p.getAttribute("position").array as Float32Array));
      nor.push(...(p.getAttribute("normal").array as Float32Array));
    }
    merged.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    merged.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    this.poles = inst(merged, new THREE.MeshLambertMaterial({ color: 0x7a5a3e }));
    this.wires = inst(new THREE.BoxGeometry(1, 0.008, 0.008).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0x2a2a30 }));
    this.covers = inst(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 10), new THREE.MeshLambertMaterial({ color: 0x4a6a8a }));
    this.group.add(this.poles, this.wires, this.covers);
  }

  update(city: City, nets: Networks): void {
    const key = `${nets.revision}:${city.relief.revision}:${city.roadsRevision}`;
    if (key === this.seen) return;
    this.seen = key;
    const s = city.size;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const v = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    let np = 0, nw = 0, nc = 0;
    // Poles stand at the side of a road tile, in the middle of other tiles.
    const spot = (x: number, z: number): [number, number] => (city.isRoad(x, z) ? [x + 0.12, z + 0.12] : [x + 0.5, z + 0.5]);
    for (let i = 0; i < nets.lines.length; i++) {
      const bits = nets.lines[i];
      if (!bits) continue;
      const x = i % s, z = (i - x) / s;
      if (bits & LINE_POWER) {
        const [px, pz] = spot(x, z);
        const y = city.surfaceY(px, pz);
        if (np < MAX) {
          m.compose(v.set(px, y, pz), q.identity(), one);
          this.poles.setMatrixAt(np++, m);
        }
        for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
          const nx = x + dx, nz = z + dz;
          if (nx >= s || nz >= s || !(nets.lines[nz * s + nx] & LINE_POWER) || nw >= MAX) continue;
          const [qx, qz] = spot(nx, nz);
          const y2 = city.surfaceY(qx, qz);
          const len = Math.hypot(qx - px, qz - pz, y2 - y);
          const dir = new THREE.Vector3(qx - px, y2 - y, qz - pz).normalize();
          q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
          m.compose(v.set(px, y + 0.56, pz), q, new THREE.Vector3(len, 1, 1));
          this.wires.setMatrixAt(nw++, m);
          q.identity();
        }
      }
      if (bits & LINE_WATER && (x + z) % 3 === 0 && nc < MAX) {
        m.compose(v.set(x + 0.7, city.surfaceY(x + 0.7, z + 0.7) + 0.02, z + 0.7), q.setFromAxisAngle(up, 0), one);
        this.covers.setMatrixAt(nc++, m);
      }
    }
    this.poles.count = np;
    this.wires.count = nw;
    this.covers.count = nc;
    for (const x of [this.poles, this.wires, this.covers]) {
      x.visible = x.count > 0;
      x.instanceMatrix.needsUpdate = true;
    }
  }
}
