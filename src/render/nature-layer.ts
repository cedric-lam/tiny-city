// Nature in the view (phase 4, V): flood water on the tiles a storm floods today. One instanced, see-through
// plane per tile; hidden (no draw call) on every other day.
import * as THREE from "three";
import type { Game } from "../game/game";

const MAX_TILES = 600;

export class NatureLayer {
  readonly group = new THREE.Group();
  private flood: THREE.InstancedMesh;
  private key = "";
  private m = new THREE.Matrix4();

  constructor(private game: Game) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0x5a8ab8, transparent: true, opacity: 0.55, depthWrite: false });
    this.flood = new THREE.InstancedMesh(g, mat, MAX_TILES);
    this.flood.count = 0;
    this.flood.visible = false;
    this.flood.frustumCulled = false;
    this.flood.renderOrder = 2;
    this.group.add(this.flood);
  }

  update(): void {
    const tiles = this.game.climate.floodTiles;
    const key = `${tiles.length}:${tiles[0] ?? -1}:${tiles[tiles.length - 1] ?? -1}`;
    if (key === this.key) return;
    this.key = key;
    const c = this.game.city, size = c.size;
    const n = Math.min(MAX_TILES, tiles.length);
    for (let i = 0; i < n; i++) {
      const x = tiles[i] % size, z = (tiles[i] - x) / size;
      this.m.makeTranslation(x + 0.5, c.surfaceY(x + 0.5, z + 0.5) + 0.05, z + 0.5);
      this.flood.setMatrixAt(i, this.m);
    }
    this.flood.count = n;
    this.flood.visible = n > 0;
    this.flood.instanceMatrix.needsUpdate = true;
  }
}
