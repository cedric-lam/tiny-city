// What the current tool would do: a see-through building, highlighted tiles for roads, a box for bulldozing.
import * as THREE from "three";
import type { BuildingKind } from "../game/catalog";
import type { ModelCache } from "./building-layer";

const OK = new THREE.Color(0x58e08a);
const BAD = new THREE.Color(0xff6060);
const WARN = new THREE.Color(0xffb040);
const MAX_TILES = 4096;

export class Preview {
  readonly group = new THREE.Group();
  private ghost: THREE.Mesh;
  private ghostMaterial: THREE.MeshBasicMaterial;
  private tiles: THREE.InstancedMesh;
  private rect: THREE.Mesh;
  private ghostKey = "";
  /** Ground height at a point (hills, phase 4); the building ghost uses its tile's level. */
  ground: (x: number, z: number) => number = () => 0;
  level: (x: number, z: number) => number = () => 0;

  constructor(private models: ModelCache) {
    this.ghostMaterial = new THREE.MeshBasicMaterial({ color: OK, transparent: true, opacity: 0.45, depthWrite: false });
    this.ghost = new THREE.Mesh(new THREE.BufferGeometry(), this.ghostMaterial);
    this.ghost.renderOrder = 5;
    const tileGeo = new THREE.PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2);
    this.tiles = new THREE.InstancedMesh(tileGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), MAX_TILES);
    this.tiles.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_TILES * 3), 3);
    this.tiles.frustumCulled = false;
    this.tiles.renderOrder = 5;
    this.rect = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5),
      new THREE.MeshBasicMaterial({ color: BAD, transparent: true, opacity: 0.25, depthWrite: false }),
    );
    this.rect.renderOrder = 5;
    this.group.add(this.ghost, this.tiles, this.rect);
    this.hide();
  }

  hide(): void {
    this.ghost.visible = false;
    this.tiles.count = 0;
    this.rect.visible = false;
  }

  /** A see-through building at its footprint centre, green if allowed, red if not. */
  building(kind: BuildingKind, variant: number, x: number, z: number, w: number, d: number, rot: number, ok: boolean): void {
    const key = `${kind}:${variant}`;
    if (key !== this.ghostKey) {
      this.ghostKey = key;
      this.ghost.geometry = this.models.get(kind, variant).near;
    }
    this.ghost.visible = true;
    this.ghost.position.set(x + w / 2, 0.01 + this.level(x, z), z + d / 2);
    this.ghost.rotation.y = (rot * Math.PI) / 2;
    this.ghostMaterial.color.copy(ok ? OK : BAD);
    const cells: [number, number][] = [];
    for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) cells.push([x + dx, z + dz]);
    this.setTiles(cells, ok ? "ok" : "bad");
  }

  setTiles(cells: [number, number][], state: "ok" | "bad" | "warn", y = 0.06): void {
    const m = new THREE.Matrix4();
    const colour = state === "ok" ? OK : state === "bad" ? BAD : WARN;
    const n = Math.min(cells.length, MAX_TILES);
    for (let i = 0; i < n; i++) {
      m.makeTranslation(cells[i][0] + 0.5, y + this.ground(cells[i][0] + 0.5, cells[i][1] + 0.5), cells[i][1] + 0.5);
      this.tiles.setMatrixAt(i, m);
      this.tiles.setColorAt(i, colour);
    }
    this.tiles.count = n;
    this.tiles.instanceMatrix.needsUpdate = true;
    this.tiles.instanceColor!.needsUpdate = true;
  }

  /** Tiles that are each fine or not (blueprint stamps). */
  setCells(cells: [number, number, boolean][], y = 0.08): void {
    const m = new THREE.Matrix4();
    const n = Math.min(cells.length, MAX_TILES);
    for (let i = 0; i < n; i++) {
      m.makeTranslation(cells[i][0] + 0.5, y + this.ground(cells[i][0] + 0.5, cells[i][1] + 0.5), cells[i][1] + 0.5);
      this.tiles.setMatrixAt(i, m);
      this.tiles.setColorAt(i, cells[i][2] ? OK : BAD);
    }
    this.tiles.count = n;
    this.tiles.instanceMatrix.needsUpdate = true;
    this.tiles.instanceColor!.needsUpdate = true;
  }

  /** A see-through box over a rectangle; `warn` colours it amber (selection) instead of red (bulldoze). */
  box(x0: number, z0: number, x1: number, z1: number, height: number, warn = false): void {
    this.rect.visible = true;
    (this.rect.material as THREE.MeshBasicMaterial).color.copy(warn ? WARN : BAD);
    this.rect.position.set(Math.min(x0, x1), this.ground(Math.min(x0, x1) + 0.5, Math.min(z0, z1) + 0.5), Math.min(z0, z1));
    this.rect.scale.set(Math.abs(x1 - x0) + 1, height, Math.abs(z1 - z0) + 1);
  }
}
