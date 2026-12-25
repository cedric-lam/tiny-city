// Keeps the ground mesh in step with the terrain tools (phase 3, F1): rebuilds it when tiles change (at most
// four times a second) and draws dug water as flat water tiles just under the grass line, so even a one-tile
// pond shows water. Used by both looks with their own ground and water materials.
import * as THREE from "three";
import type { City } from "../game/city";
import { isWater } from "../game/terrain";
import { buildTerrainMesh } from "./terrain-mesh";

export class TerrainView {
  readonly ponds: THREE.Mesh;
  private seen: number;
  private timer = 0;

  constructor(private city: City, private ground: THREE.Mesh, private material: THREE.Material, waterMaterial: THREE.Material) {
    this.seen = city.terrainRevision;
    this.ponds = new THREE.Mesh(new THREE.BufferGeometry(), waterMaterial);
    this.ponds.renderOrder = 1;
    this.ponds.frustumCulled = false;
    this.ponds.visible = false;
    if (this.seen !== 0) this.rebuild();
  }

  update(dt: number, edited: ReadonlyMap<number, number>): void {
    this.timer -= dt;
    if (this.city.terrainRevision === this.seen || this.timer > 0) return;
    this.timer = 0.25;
    this.seen = this.city.terrainRevision;
    this.rebuild(edited);
  }

  private rebuild(edited?: ReadonlyMap<number, number>): void {
    const fresh = buildTerrainMesh(this.city.terrain, this.material);
    this.ground.geometry.dispose();
    this.ground.geometry = fresh.geometry;
    const pos: number[] = [];
    const size = this.city.size;
    const y = -0.07;
    for (const [i] of edited ?? []) {
      if (!isWater(this.city.terrain.tiles[i])) continue;
      const x = i % size, z = (i - x) / size;
      pos.push(x, y, z, x, y, z + 1, x + 1, y, z, x + 1, y, z, x, y, z + 1, x + 1, y, z + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
    this.ponds.geometry.dispose();
    this.ponds.geometry = g;
    this.ponds.visible = pos.length > 0;
  }
}
