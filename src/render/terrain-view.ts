// Keeps the ground in step with the terrain tools. Phase 3: rebuilds the ground mesh when tiles change (at most
// four times a second) and draws dug water as flat water tiles just under the grass line, so even a one-tile pond
// shows water. Phase 4: tiles inside the hills box are left out of the shared ground mesh and drawn by the hills
// mesh instead (own corners per tile, retaining walls and banks). Used by both looks with their own materials.
import * as THREE from "three";
import type { City } from "../game/city";
import { isWater } from "../game/terrain";
import { buildReliefGeometry } from "./relief-mesh";
import { buildTerrainChunks, disposeTerrainChunks } from "./terrain-mesh";

export class TerrainView {
  readonly ponds: THREE.Mesh;
  /** Hills inside the relief box (empty when the map is flat). */
  readonly hills: THREE.Mesh;
  private seenGround = "";
  private seenHills = "";
  private timer = 0;

  /** `ground`: the chunked ground (phase 5, AG); its chunks are replaced when the tiles change. */
  constructor(private city: City, private ground: THREE.Group, private material: THREE.Material, waterMaterial: THREE.Material) {
    this.ponds = new THREE.Mesh(new THREE.BufferGeometry(), waterMaterial);
    this.ponds.renderOrder = 1;
    this.ponds.frustumCulled = false;
    this.ponds.visible = false;
    this.hills = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.hills.receiveShadow = true;
    this.hills.visible = false;
    this.seenGround = this.groundKey();
    this.seenHills = this.hillsKey();
    // A loaded city with edits: rebuild on the first frame (with the dug-water list from the game).
    if (city.terrainRevision !== 0 || city.relief.hasRelief) this.seenGround = this.seenHills = "";
  }

  private groundKey(): string {
    return `${this.city.terrainRevision}:${this.city.relief.box.join(",")}`;
  }

  private hillsKey(): string {
    const c = this.city;
    return c.relief.hasRelief ? `${c.relief.revision}:${c.terrainRevision}:${c.buildingsRevision}:${c.roadsRevision}:${c.waysRevision}` : "flat";
  }

  update(dt: number, edited: ReadonlyMap<number, number>): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    const g = this.groundKey();
    const h = this.hillsKey();
    if (g === this.seenGround && h === this.seenHills) return;
    this.timer = 0.25;
    if (g !== this.seenGround) {
      this.seenGround = g;
      this.rebuildGround(edited);
    }
    if (h !== this.seenHills) {
      this.seenHills = h;
      this.rebuildHills();
    }
  }

  private rebuildGround(edited: ReadonlyMap<number, number>): void {
    const R = this.city.relief;
    const fresh = buildTerrainChunks(this.city.terrain, this.material, R.hasRelief ? (x, z) => R.inBox(x, z) : undefined);
    disposeTerrainChunks(this.ground);
    this.ground.clear();
    this.ground.add(...fresh.children);
    this.ground.userData.triangles = fresh.userData.triangles;
    const pos: number[] = [];
    const size = this.city.size;
    const y = -0.07;
    for (const [i] of edited) {
      if (!isWater(this.city.terrain.tiles[i])) continue;
      const x = i % size, z = (i - x) / size;
      pos.push(x, y, z, x, y, z + 1, x + 1, y, z, x + 1, y, z, x, y, z + 1, x + 1, y, z + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
    this.ponds.geometry.dispose();
    this.ponds.geometry = geo;
    this.ponds.visible = pos.length > 0;
  }

  private rebuildHills(): void {
    const geo = buildReliefGeometry(this.city);
    this.hills.geometry.dispose();
    this.hills.geometry = geo ?? new THREE.BufferGeometry();
    this.hills.visible = !!geo;
  }
}
