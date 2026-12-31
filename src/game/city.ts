// City state and the placement rules: buildings, roads, bridges, trees, Cedric's house.
import { BUILDING_KINDS, CATALOG, MY_HOUSE_LEVELS, MY_HOUSE_MAX_LEVEL, NEAR_MOUNTAIN, NEAR_MOUNTAIN_REACH, TREE_VARIANTS, UNIQUE, WATERFRONT, footprint, type BuildingKind } from "./catalog";
import { DISTRICTS } from "./districts";
import { Rng } from "./rng";
import { Relief } from "./relief";
import { NEIGHBOURS, Tile, generateTerrain, isWater, type MapStyle, type Terrain } from "./terrain";

export interface Building {
  id: number;
  kind: BuildingKind;
  /** Minimum corner of the footprint, in tiles. */
  x: number;
  z: number;
  /** Quarter turns. 0 faces south (+z), 1 east, 2 north, 3 west. */
  rot: number;
  variant: number;
  w: number;
  d: number;
}

export interface CityStats {
  buildings: number;
  roads: number;
  bridges: number;
  trees: number;
  residents: number;
  visitors: number;
}

export interface Result {
  ok: boolean;
  /** Plain-language reason when refused, or a summary when done. */
  message: string;
}

export const ROAD = 1;
/** Longest tunnel through the mountains, in tiles (phase 4, R). */
export const TUNNEL_MAX = 48;
export const BRIDGE = 2;
/** Second tile layer (phase 3): pedestrian paths and railway. Cars never use it. */
export const WAY_PATH = 1;
export const WAY_RAIL = 2;
/** Rail over water (its own bridge). */
export const WAY_RAIL_BRIDGE = 3;
/** Zones (phase 3): land where residents and businesses build by themselves when there is demand. */
export const ZONE_HOME = 1;
export const ZONE_SHOP = 2;
export const ZONE_OFFICE = 3;

/** Roads and trees are tracked in square chunks so the view only rebuilds what changed. */
export const CHUNK = 32;

const TILE_NAMES: Record<number, string> = {
  [Tile.Sea]: "the sea",
  [Tile.River]: "the river",
  [Tile.Beach]: "the beach",
  [Tile.Mountain]: "the mountains",
  [Tile.Grass]: "grass",
};

const TILE_LABELS: Record<number, string> = {
  [Tile.Sea]: "Sea",
  [Tile.River]: "River",
  [Tile.Beach]: "Beach",
  [Tile.Mountain]: "Mountains",
  [Tile.Grass]: "Empty land",
};

export class City {
  readonly terrain: Terrain;
  readonly size: number;
  /** 0 none, 1 road, 2 bridge. */
  readonly roads: Uint8Array;
  /** Tree variant per tile, 0 none. */
  readonly trees: Uint8Array;
  /** Paths and rail per tile (WAY_*), 0 none. A rail tile on a road tile is a level crossing. */
  readonly ways: Uint8Array;
  /** Zone per tile (ZONE_*), 0 none. Buildings may stand on zoned land. */
  readonly zones: Uint8Array;
  waysRevision = 0;
  zonesRevision = 0;
  /** Building id per tile, -1 none. */
  readonly occupancy: Int32Array;
  readonly buildings = new Map<number, Building>();
  myHouseLevel = 1;
  myHouseId: number | null = null;
  rng: Rng;
  private nextId = 1;
  /** The id the next building gets (saved, phase 5 AG). */
  get nextBuildingId(): number {
    return this.nextId;
  }

  /** Bumped on every change. The view compares these to know what to redraw. */
  buildingsRevision = 0;
  roadsRevision = 0;
  treesRevision = 0;
  private statsCache: { key: string; value: CityStats } | null = null;
  readonly roadChunkRevision: Uint32Array;
  readonly treeChunkRevision: Uint32Array;
  readonly chunksPerSide: number;
  /** Hills and retaining walls (phase 4). */
  readonly relief: Relief;

  constructor(readonly seed: number, size?: number, readonly mapStyle: MapStyle = "mainland") {
    this.terrain = generateTerrain(seed, size, mapStyle);
    this.size = this.terrain.size;
    const n = this.size * this.size;
    this.roads = new Uint8Array(n);
    this.ways = new Uint8Array(n);
    this.zones = new Uint8Array(n);
    this.trees = this.terrain.startTrees.slice();
    this.occupancy = new Int32Array(n).fill(-1);
    this.rng = new Rng(seed ^ 0x9e3779b9);
    this.chunksPerSide = Math.ceil(this.size / CHUNK);
    this.roadChunkRevision = new Uint32Array(this.chunksPerSide * this.chunksPerSide);
    this.treeChunkRevision = new Uint32Array(this.chunksPerSide * this.chunksPerSide);
    this.relief = new Relief(this);
  }

  /** Ground height at a world point (hills included). */
  groundY(x: number, z: number): number {
    return this.relief.groundY(x, z);
  }

  /** Height of roads, rail and walkers at a point (0 on bridges and water). */
  surfaceY(x: number, z: number): number {
    return this.relief.surfaceY(x, z);
  }

  /** Height where a building on this tile stands. */
  levelY(x: number, z: number): number {
    return this.relief.levelY(x, z);
  }

  /** Mark a rectangle as changed for the views (ground, roads, trees): used by the terrain tools. */
  touchArea(x0: number, z0: number, x1: number, z1: number): void {
    const per = this.chunksPerSide;
    for (let cz = Math.max(0, Math.floor(z0 / CHUNK)); cz <= Math.min(per - 1, Math.floor(z1 / CHUNK)); cz++)
      for (let cx = Math.max(0, Math.floor(x0 / CHUNK)); cx <= Math.min(per - 1, Math.floor(x1 / CHUNK)); cx++) {
        this.roadChunkRevision[cz * per + cx]++;
        this.treeChunkRevision[cz * per + cx]++;
      }
    this.terrainRevision++;
    this.roadsRevision++;
    this.treesRevision++;
  }

  // ---- queries -------------------------------------------------------------

  inBounds(x: number, z: number): boolean {
    return x >= 0 && z >= 0 && x < this.size && z < this.size;
  }

  index(x: number, z: number): number {
    return z * this.size + x;
  }

  tile(x: number, z: number): number {
    return this.terrain.tiles[this.index(x, z)];
  }

  isRoad(x: number, z: number): boolean {
    return this.inBounds(x, z) && this.roads[this.index(x, z)] !== 0;
  }

  buildingAt(x: number, z: number): Building | undefined {
    if (!this.inBounds(x, z)) return undefined;
    const id = this.occupancy[this.index(x, z)];
    return id >= 0 ? this.buildings.get(id) : undefined;
  }

  districtName(x: number, z: number): string {
    if (!this.inBounds(x, z)) return "";
    return DISTRICTS[this.terrain.district[this.index(x, z)]].name;
  }

  describeTile(x: number, z: number): string {
    if (!this.inBounds(x, z)) return "Off the map";
    const b = this.buildingAt(x, z);
    if (b) return b.kind === "myhouse" ? `My house: ${MY_HOUSE_LEVELS[this.myHouseLevel - 1].name}` : CATALOG[b.kind].label;
    const r = this.roads[this.index(x, z)];
    if (r === BRIDGE) return "Bridge";
    if (r === ROAD) return "Road";
    if (this.trees[this.index(x, z)]) return "Tree";
    return TILE_LABELS[this.tile(x, z)];
  }

  get myHouse(): Building | undefined {
    return this.myHouseId === null ? undefined : this.buildings.get(this.myHouseId);
  }

  stats(): CityStats {
    const key = `${this.buildingsRevision}/${this.roadsRevision}/${this.treesRevision}`;
    if (this.statsCache?.key === key) return this.statsCache.value;
    let roads = 0;
    let bridges = 0;
    let trees = 0;
    for (let i = 0; i < this.roads.length; i++) {
      if (this.roads[i] === ROAD) roads++;
      else if (this.roads[i] === BRIDGE) bridges++;
      if (this.trees[i]) trees++;
    }
    let residents = 0;
    let visitors = 0;
    for (const b of this.buildings.values()) {
      residents += CATALOG[b.kind].residents;
      visitors += CATALOG[b.kind].visitors;
    }
    const value = { buildings: this.buildings.size, roads, bridges, trees, residents, visitors };
    this.statsCache = { key, value };
    return value;
  }

  /** Footprint anchor so the hovered tile sits in the middle of the building. */
  anchorFor(kind: BuildingKind, hoverX: number, hoverZ: number, rot: number): { x: number; z: number; w: number; d: number } {
    const { w, d } = footprint(kind, rot, this.myHouseLevel);
    return { x: hoverX - Math.floor((w - 1) / 2), z: hoverZ - Math.floor((d - 1) / 2), w, d };
  }

  /** The rotation whose front side touches the most road; `preferred` wins ties. */
  bestFacing(kind: BuildingKind, hoverX: number, hoverZ: number, preferred: number): number {
    let best = preferred;
    let bestScore = 0;
    for (let k = 0; k < 4; k++) {
      const rot = (preferred + k) % 4;
      const a = this.anchorFor(kind, hoverX, hoverZ, rot);
      const score = this.frontRoadCount(a.x, a.z, a.w, a.d, rot);
      if (score > bestScore) {
        bestScore = score;
        best = rot;
      }
    }
    return best;
  }

  private frontRoadCount(x: number, z: number, w: number, d: number, rot: number): number {
    let count = 0;
    if (rot === 0) for (let i = 0; i < w; i++) count += this.isRoad(x + i, z + d) ? 1 : 0;
    if (rot === 2) for (let i = 0; i < w; i++) count += this.isRoad(x + i, z - 1) ? 1 : 0;
    if (rot === 1) for (let i = 0; i < d; i++) count += this.isRoad(x + w, z + i) ? 1 : 0;
    if (rot === 3) for (let i = 0; i < d; i++) count += this.isRoad(x - 1, z + i) ? 1 : 0;
    return count;
  }

  // ---- buildings -----------------------------------------------------------

  checkArea(x: number, z: number, w: number, d: number, ignoreId = -1): Result {
    const lv = this.relief.level(x, z);
    for (let dz = 0; dz < d; dz++) {
      for (let dx = 0; dx < w; dx++) {
        const tx = x + dx;
        const tz = z + dz;
        if (!this.inBounds(tx, tz)) return { ok: false, message: "That spot runs off the edge of the map." };
        const i = this.index(tx, tz);
        const t = this.terrain.tiles[i];
        if (t !== Tile.Grass) return { ok: false, message: `Can't build on ${TILE_NAMES[t]}.` };
        if (this.roads[i]) return { ok: false, message: "A road is in the way. Remove it first or pick another spot." };
        if (this.ways[i]) return { ok: false, message: this.ways[i] === WAY_PATH ? "A path is in the way." : "The railway is in the way." };
        if (this.relief.elev[i] !== lv) return { ok: false, message: "The ground is not level there. Level it with the terrain tools first." };
        const id = this.occupancy[i];
        if (id >= 0 && id !== ignoreId) {
          const other = this.buildings.get(id)!;
          return { ok: false, message: `${other.kind === "myhouse" ? "Your house" : CATALOG[other.kind].label} is in the way.` };
        }
      }
    }
    return { ok: true, message: "" };
  }

  canPlace(kind: BuildingKind, x: number, z: number, rot: number): Result {
    if (kind === "myhouse" && this.myHouseId !== null) {
      return { ok: false, message: "You already have a house. Use Expand to make it bigger, or remove it to move it." };
    }
    const { w, d } = footprint(kind, rot, this.myHouseLevel);
    const area = this.checkArea(x, z, w, d);
    if (!area.ok) return area;
    if (UNIQUE.has(kind) && [...this.buildings.values()].some((b) => b.kind === kind)) return { ok: false, message: `The city already has a ${CATALOG[kind].label}.` };
    if (WATERFRONT.has(kind)) {
      let shore = false;
      for (let dz = -1; dz <= d && !shore; dz++)
        for (let dx = -1; dx <= w && !shore; dx++) {
          const edge = dx < 0 || dx >= w || dz < 0 || dz >= d;
          if (edge && this.inBounds(x + dx, z + dz) && isWater(this.tile(x + dx, z + dz))) shore = true;
        }
      if (!shore) return { ok: false, message: `A ${CATALOG[kind].label} has to stand by the water.` };
    }
    if (NEAR_MOUNTAIN.has(kind)) {
      const r = NEAR_MOUNTAIN_REACH;
      let hills = false;
      for (let dz = -r; dz < d + r && !hills; dz++) for (let dx = -r; dx < w + r && !hills; dx++) if (this.inBounds(x + dx, z + dz) && this.tile(x + dx, z + dz) === Tile.Mountain) hills = true;
      if (!hills) return { ok: false, message: `A ${CATALOG[kind].label} has to be near the mountains.` };
    }
    return area;
  }

  place(kind: BuildingKind, x: number, z: number, rot: number, variant?: number): Result & { id?: number } {
    const check = this.canPlace(kind, x, z, rot);
    if (!check.ok) return check;
    const { w, d } = footprint(kind, rot, this.myHouseLevel);
    const v = variant ?? this.rng.int(CATALOG[kind].variants);
    const id = this.nextId++;
    const b: Building = { id, kind, x, z, rot: rot & 3, variant: v, w, d };
    this.buildings.set(id, b);
    this.fillArea(b, id);
    if (kind === "myhouse") this.myHouseId = id;
    this.buildingsRevision++;
    const label = kind === "myhouse" ? "Your house" : CATALOG[kind].label;
    return { ok: true, message: `${label} built in ${this.districtName(x, z)}.`, id };
  }

  private fillArea(b: Building, id: number): void {
    for (let dz = 0; dz < b.d; dz++) {
      for (let dx = 0; dx < b.w; dx++) {
        const i = this.index(b.x + dx, b.z + dz);
        this.occupancy[i] = id;
        if (id >= 0 && this.trees[i]) {
          this.trees[i] = 0;
          this.touchTrees(b.x + dx, b.z + dz);
        }
      }
    }
  }

  removeBuilding(id: number): Building | undefined {
    const b = this.buildings.get(id);
    if (!b) return undefined;
    this.fillArea(b, -1);
    this.buildings.delete(id);
    if (id === this.myHouseId) this.myHouseId = null;
    this.buildingsRevision++;
    return b;
  }

  /** Grow Cedric's house one level. It grows from its top-left corner, so the space right and below must be free. */
  expandMyHouse(): Result {
    if (this.myHouseLevel >= MY_HOUSE_MAX_LEVEL) return { ok: false, message: "Your house is already at its biggest." };
    const next = MY_HOUSE_LEVELS[this.myHouseLevel];
    const house = this.myHouse;
    if (!house) {
      this.myHouseLevel++;
      return { ok: true, message: `Plans upgraded to "${next.name}". Place your house to see it.` };
    }
    const check = this.checkArea(house.x, house.z, next.size, next.size, house.id);
    if (!check.ok) return { ok: false, message: `No room to grow to ${next.size}x${next.size} tiles. ${check.message}` };
    this.myHouseLevel++;
    house.w = next.size;
    house.d = next.size;
    this.fillArea(house, house.id);
    this.buildingsRevision++;
    return { ok: true, message: `Your house is now a ${next.name.toLowerCase()}.` };
  }

  // ---- roads and bridges ---------------------------------------------------

  /** An L-shaped path from a to b: along the longer axis first. */
  planRoad(ax: number, az: number, bx: number, bz: number): [number, number][] {
    const path: [number, number][] = [];
    const sx = Math.sign(bx - ax);
    const sz = Math.sign(bz - az);
    if (Math.abs(bx - ax) >= Math.abs(bz - az)) {
      for (let x = ax; ; x += sx) {
        path.push([x, az]);
        if (x === bx) break;
      }
      for (let z = az + sz; sz !== 0 && z !== bz + sz; z += sz) path.push([bx, z]);
    } else {
      for (let z = az; ; z += sz) {
        path.push([ax, z]);
        if (z === bz) break;
      }
      for (let x = ax + sx; sx !== 0 && x !== bx + sx; x += sx) path.push([x, bz]);
    }
    return path;
  }

  /** A straight line from a towards b along the longer axis. */
  planBridge(ax: number, az: number, bx: number, bz: number): [number, number][] {
    const path: [number, number][] = [];
    if (Math.abs(bx - ax) >= Math.abs(bz - az)) {
      const s = Math.sign(bx - ax) || 1;
      for (let x = ax; x !== bx + s; x += s) path.push([x, az]);
    } else {
      const s = Math.sign(bz - az) || 1;
      for (let z = az; z !== bz + s; z += s) path.push([ax, z]);
    }
    return path;
  }

  /** Neighbouring tiles of a road, path or railway may differ by one level at most (a ramp). */
  private tooSteep(path: [number, number][]): [number, number] | null {
    for (let k = 1; k < path.length; k++) {
      const [ax, az] = path[k - 1], [bx, bz] = path[k];
      if (!this.inBounds(ax, az) || !this.inBounds(bx, bz)) continue;
      if (Math.abs(this.relief.level(ax, az) - this.relief.level(bx, bz)) > 1) return [bx, bz];
    }
    return null;
  }

  checkRoad(path: [number, number][]): Result {
    const steep = this.tooSteep(path);
    if (steep) return { ok: false, message: `Too steep at ${steep[0]}, ${steep[1]}: roads climb one level per tile at most.` };
    // Tunnels (phase 4, R): a road may run through the mountains if it comes out on the other side, at most
    // TUNNEL_MAX tiles underground.
    let run = 0;
    for (let k = 0; k < path.length; k++) {
      const [x, z] = path[k];
      const mountain = this.inBounds(x, z) && this.terrain.tiles[this.index(x, z)] === Tile.Mountain;
      if (!mountain) {
        run = 0;
        continue;
      }
      // A tunnel may also run out to the edge of the map: the road goes on to the neighbouring town.
      const edge = x === 0 || z === 0 || x === this.size - 1 || z === this.size - 1;
      if ((k === 0 || k === path.length - 1) && !edge) return { ok: false, message: "A tunnel has to come out on the other side: end the road beyond the mountain." };
      if (++run > TUNNEL_MAX) return { ok: false, message: `That tunnel would be longer than ${TUNNEL_MAX} tiles.` };
    }
    for (const [x, z] of path) {
      if (!this.inBounds(x, z)) return { ok: false, message: "The road runs off the edge of the map." };
      const i = this.index(x, z);
      if (this.roads[i]) continue;
      const t = this.terrain.tiles[i];
      if (isWater(t)) return { ok: false, message: "The road crosses water. Use the Bridge tool for that part." };
      if (t !== Tile.Grass && t !== Tile.Mountain) return { ok: false, message: `Can't lay a road on ${TILE_NAMES[t]}.` };
      const b = this.buildingAt(x, z);
      if (b) return { ok: false, message: `${b.kind === "myhouse" ? "Your house" : CATALOG[b.kind].label} is in the way at ${x}, ${z}.` };
    }
    return { ok: true, message: "" };
  }

  /** True for a road tile inside the mountains (a tunnel). */
  isTunnel(x: number, z: number): boolean {
    return this.inBounds(x, z) && !!this.roads[this.index(x, z)] && this.terrain.tiles[this.index(x, z)] === Tile.Mountain;
  }

  placeRoad(path: [number, number][]): Result {
    const check = this.checkRoad(path);
    if (!check.ok) return check;
    let added = 0;
    for (const [x, z] of path) if (this.setRoad(x, z, ROAD)) added++;
    return { ok: true, message: added ? `${added} road tile${added === 1 ? "" : "s"} laid.` : "That road is already there." };
  }

  checkBridge(path: [number, number][]): Result {
    let water = 0;
    for (const [x, z] of path) {
      if (!this.inBounds(x, z)) return { ok: false, message: "The bridge runs off the edge of the map." };
      const i = this.index(x, z);
      const t = this.terrain.tiles[i];
      if (isWater(t)) water++;
      if (this.roads[i]) continue;
      if (t === Tile.Mountain) return { ok: false, message: "Can't build a bridge into the mountains." };
      if (this.relief.elev[i]) return { ok: false, message: "Bridges start from low ground. Lower the land at the ends first." };
      const b = this.buildingAt(x, z);
      if (b) return { ok: false, message: `${b.kind === "myhouse" ? "Your house" : CATALOG[b.kind].label} is in the way at ${x}, ${z}.` };
    }
    if (!water) return { ok: false, message: "A bridge has to cross water. Use the Road tool on land." };
    return { ok: true, message: "" };
  }

  placeBridge(path: [number, number][]): Result {
    const check = this.checkBridge(path);
    if (!check.ok) return check;
    let added = 0;
    for (const [x, z] of path) {
      const t = this.tile(x, z);
      if (this.setRoad(x, z, t === Tile.Grass ? ROAD : BRIDGE)) added++;
    }
    return { ok: true, message: added ? `Bridge built (${path.length} tiles).` : "That bridge is already there." };
  }

  private setRoad(x: number, z: number, value: number): boolean {
    const i = this.index(x, z);
    if (this.roads[i] === value) return false;
    this.roads[i] = value;
    if (value && this.ways[i] === WAY_PATH) this.setWay(x, z, 0);
    if (value && this.trees[i]) {
      this.trees[i] = 0;
      this.touchTrees(x, z);
    }
    this.roadsRevision++;
    this.touchRoads(x, z);
    return true;
  }

  /** A building's look changed in place (redevelopment, phase 4 R): redraw it. */
  touchBuildings(): void {
    this.buildingsRevision++;
  }

  private touchRoads(x: number, z: number): void {
    // Neighbours change shape too (a new junction), so mark their chunks as well.
    for (const [dx, dz] of [[0, 0], ...NEIGHBOURS]) {
      const tx = x + dx;
      const tz = z + dz;
      if (!this.inBounds(tx, tz)) continue;
      this.roadChunkRevision[Math.floor(tz / CHUNK) * this.chunksPerSide + Math.floor(tx / CHUNK)]++;
    }
  }

  /** Terrain tiles changed (phase 3 terrain tools): views rebuild the ground; trees there are gone. */
  terrainRevision = 0;
  touchTerrain(tiles: number[]): void {
    this.terrainRevision++;
    for (const i of tiles) {
      const x = i % this.size, z = (i - x) / this.size;
      this.touchTrees(x, z);
      this.touchRoads(x, z);
    }
    this.zonesRevision++;
  }

  private touchTrees(x: number, z: number): void {
    this.treesRevision++;
    this.treeChunkRevision[Math.floor(z / CHUNK) * this.chunksPerSide + Math.floor(x / CHUNK)]++;
  }

  /** Bitmask of road neighbours: 1 north, 2 east, 4 south, 8 west. */
  roadMask(x: number, z: number): number {
    let m = 0;
    for (let dir = 0; dir < 4; dir++) {
      const [dx, dz] = NEIGHBOURS[dir];
      if (this.isRoad(x + dx, z + dz)) m |= 1 << dir;
    }
    return m;
  }

  // ---- paths, rail and zones (phase 3) ---------------------------------------

  isPath(x: number, z: number): boolean {
    return this.inBounds(x, z) && this.ways[this.index(x, z)] === WAY_PATH;
  }

  isRail(x: number, z: number): boolean {
    return this.inBounds(x, z) && this.ways[this.index(x, z)] >= WAY_RAIL;
  }

  /** Neighbour mask of the same way kind (path, or rail of either kind): 1 north, 2 east, 4 south, 8 west. */
  wayMask(x: number, z: number): number {
    const rail = this.isRail(x, z);
    let m = 0;
    for (let dir = 0; dir < 4; dir++) {
      const [dx, dz] = NEIGHBOURS[dir];
      if (rail ? this.isRail(x + dx, z + dz) : this.isPath(x + dx, z + dz)) m |= 1 << dir;
    }
    return m;
  }

  /** Paths: grass only, not on roads. Rail: grass or water (rail bridge), may cross roads (level crossing) but not road bridges. */
  checkWay(kind: number, path: [number, number][]): Result {
    const name = kind === WAY_PATH ? "path" : "railway";
    const steep = this.tooSteep(path);
    if (steep) return { ok: false, message: `Too steep at ${steep[0]}, ${steep[1]}: a ${name} climbs one level per tile at most.` };
    for (const [x, z] of path) {
      if (!this.inBounds(x, z)) return { ok: false, message: `The ${name} runs off the edge of the map.` };
      const i = this.index(x, z);
      if (kind === WAY_PATH ? this.ways[i] === WAY_PATH : this.ways[i] >= WAY_RAIL) continue;
      const t = this.terrain.tiles[i];
      if (kind === WAY_PATH) {
        // Phase 4, V2: footpaths also climb the mountains as hiking trails.
        if (t !== Tile.Grass && t !== Tile.Mountain) return { ok: false, message: `Can't lay a path on ${TILE_NAMES[t]}.` };
        if (this.roads[i]) return { ok: false, message: "A road is in the way at " + x + ", " + z + "." };
        if (this.ways[i]) return { ok: false, message: "The railway is in the way at " + x + ", " + z + "." };
      } else {
        if (t === Tile.Mountain) return { ok: false, message: "Can't lay rail into the mountains." };
        if (this.roads[i] === BRIDGE) return { ok: false, message: "Rail can't cross a road bridge." };
      }
      const b = this.buildingAt(x, z);
      if (b) return { ok: false, message: `${b.kind === "myhouse" ? "Your house" : CATALOG[b.kind].label} is in the way at ${x}, ${z}.` };
    }
    return { ok: true, message: "" };
  }

  placeWay(kind: number, path: [number, number][]): Result {
    const check = this.checkWay(kind, path);
    if (!check.ok) return check;
    let added = 0;
    for (const [x, z] of path) {
      const i = this.index(x, z);
      const v = kind === WAY_PATH ? WAY_PATH : isWater(this.terrain.tiles[i]) ? WAY_RAIL_BRIDGE : WAY_RAIL;
      if (kind !== WAY_PATH && this.ways[i] >= WAY_RAIL) continue;
      if (this.setWay(x, z, v)) added++;
    }
    const name = kind === WAY_PATH ? "path" : "rail";
    return { ok: true, message: added ? `${added} ${name} tile${added === 1 ? "" : "s"} laid.` : `That ${name} is already there.` };
  }

  setWay(x: number, z: number, value: number): boolean {
    const i = this.index(x, z);
    if (this.ways[i] === value) return false;
    this.ways[i] = value;
    if (value && this.trees[i]) {
      this.trees[i] = 0;
      this.touchTrees(x, z);
    }
    if (value) this.zones[i] = 0;
    this.waysRevision++;
    // Rail crossings change the road look, so road chunks redraw too.
    this.touchRoads(x, z);
    return true;
  }

  /** Zone (or de-zone with 0) a rectangle. Roads, ways and water are skipped; buildings stay. */
  zoneArea(zone: number, ax: number, az: number, bx: number, bz: number): Result & { tiles: number } {
    const x0 = Math.max(0, Math.min(ax, bx)), x1 = Math.min(this.size - 1, Math.max(ax, bx));
    const z0 = Math.max(0, Math.min(az, bz)), z1 = Math.min(this.size - 1, Math.max(az, bz));
    let tiles = 0;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const i = this.index(x, z);
        if (this.terrain.tiles[i] !== Tile.Grass || this.roads[i] || this.ways[i]) continue;
        if (this.zones[i] === zone) continue;
        this.zones[i] = zone;
        tiles++;
      }
    }
    if (tiles) this.zonesRevision++;
    const names = ["De-zoned", "Zoned for homes:", "Zoned for shops:", "Zoned for offices:"];
    return { ok: tiles > 0, message: tiles ? `${names[zone]} ${tiles} tile${tiles === 1 ? "" : "s"}.` : "Nothing to zone there.", tiles };
  }

  // ---- trees ---------------------------------------------------------------

  checkTree(x: number, z: number): Result {
    if (!this.inBounds(x, z)) return { ok: false, message: "Off the map." };
    const i = this.index(x, z);
    const t = this.terrain.tiles[i];
    if (t !== Tile.Grass) return { ok: false, message: `Trees don't grow on ${TILE_NAMES[t]}.` };
    if (this.roads[i]) return { ok: false, message: "That's a road." };
    if (this.ways[i]) return { ok: false, message: "That's a path or railway." };
    if (this.occupancy[i] >= 0) return { ok: false, message: "A building is there." };
    if (this.trees[i]) return { ok: false, message: "There's already a tree there." };
    return { ok: true, message: "" };
  }

  placeTree(x: number, z: number, variant?: number): Result {
    const check = this.checkTree(x, z);
    if (!check.ok) return check;
    const i = this.index(x, z);
    this.trees[i] = variant ?? 1 + this.rng.int(TREE_VARIANTS);
    this.touchTrees(x, z);
    return { ok: true, message: "Tree planted." };
  }

  // ---- removal -------------------------------------------------------------

  /** Remove the top thing on a tile: building, then road or bridge, then tree. */
  removeAt(x: number, z: number): Result {
    if (!this.inBounds(x, z)) return { ok: false, message: "Off the map." };
    const b = this.buildingAt(x, z);
    if (b) {
      this.removeBuilding(b.id);
      return { ok: true, message: `${b.kind === "myhouse" ? "Your house was" : CATALOG[b.kind].label + " was"} removed.` };
    }
    const i = this.index(x, z);
    if (this.ways[i]) {
      const was = this.ways[i];
      this.setWay(x, z, 0);
      return { ok: true, message: was === WAY_PATH ? "Path removed." : "Rail removed." };
    }
    if (this.roads[i]) {
      const wasBridge = this.roads[i] === BRIDGE;
      this.setRoad(x, z, 0);
      return { ok: true, message: wasBridge ? "Bridge section removed." : "Road removed." };
    }
    if (this.trees[i]) {
      this.trees[i] = 0;
      this.touchTrees(x, z);
      return { ok: true, message: "Tree removed." };
    }
    return { ok: false, message: "Nothing to remove here." };
  }

  /** Clear a rectangle (inclusive corners). Your own house is never bulldozed; use Remove for that. */
  bulldoze(ax: number, az: number, bx: number, bz: number): Result & { removed: number } {
    const x0 = Math.max(0, Math.min(ax, bx));
    const x1 = Math.min(this.size - 1, Math.max(ax, bx));
    const z0 = Math.max(0, Math.min(az, bz));
    const z1 = Math.min(this.size - 1, Math.max(az, bz));
    let buildings = 0;
    let roads = 0;
    let trees = 0;
    let keptHouse = false;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const b = this.buildingAt(x, z);
        if (b) {
          if (b.kind === "myhouse") keptHouse = true;
          else {
            this.removeBuilding(b.id);
            buildings++;
          }
        }
        const i = this.index(x, z);
        if (this.roads[i]) {
          this.setRoad(x, z, 0);
          roads++;
        }
        if (this.ways[i]) {
          this.setWay(x, z, 0);
          roads++;
        }
        if (this.trees[i]) {
          this.trees[i] = 0;
          this.touchTrees(x, z);
          trees++;
        }
      }
    }
    const removed = buildings + roads + trees;
    const parts: string[] = [];
    if (buildings) parts.push(`${buildings} building${buildings === 1 ? "" : "s"}`);
    if (roads) parts.push(`${roads} road tile${roads === 1 ? "" : "s"}`);
    if (trees) parts.push(`${trees} tree${trees === 1 ? "" : "s"}`);
    let message = removed ? `Cleared ${parts.join(", ")}.` : "Nothing to clear there.";
    if (keptHouse) message += " Your house was left standing.";
    return { ok: removed > 0, message, removed };
  }

  /** Remove everything the player built and bring back the original forests. */
  clearAll(): void {
    for (const id of [...this.buildings.keys()]) this.removeBuilding(id);
    this.roads.fill(0);
    this.ways.fill(0);
    this.zones.fill(0);
    this.waysRevision++;
    this.zonesRevision++;
    this.trees.set(this.terrain.startTrees);
    this.myHouseLevel = 1;
    this.roadsRevision++;
    this.treesRevision++;
    for (let i = 0; i < this.roadChunkRevision.length; i++) {
      this.roadChunkRevision[i]++;
      this.treeChunkRevision[i]++;
    }
  }

  // ---- save support --------------------------------------------------------

  /** Restore saved layers in one go (used by load). */
  /**
   * `ids` (phase 5, AG): each building's id as saved, so links by id survive; without them, or if they do not fit,
   * buildings are numbered from 1 as before. `nextId`: the next id to give (never below the highest + 1).
   */
  restore(roads: Uint8Array, trees: Uint8Array, buildings: { kind: BuildingKind; x: number; z: number; rot: number; variant: number }[], myHouseLevel: number, rngState: number, ways?: Uint8Array, zones?: Uint8Array, ids?: number[] | null, nextId?: number): void {
    this.clearAll();
    this.roads.set(roads);
    this.trees.set(trees);
    if (ways) this.ways.set(ways);
    if (zones) this.zones.set(zones);
    this.myHouseLevel = Math.min(Math.max(1, myHouseLevel | 0), MY_HOUSE_MAX_LEVEL);
    const keep = ids && ids.length === buildings.length && new Set(ids).size === ids.length ? ids : null;
    let top = 0;
    buildings.forEach((b, k) => {
      if (!BUILDING_KINDS.includes(b.kind)) return;
      const variant = Math.min(Math.max(0, b.variant | 0), CATALOG[b.kind].variants - 1);
      if (keep) this.nextId = keep[k];
      const r = this.place(b.kind, b.x, b.z, b.rot & 3, variant);
      if (r.ok && r.id) top = Math.max(top, r.id);
    });
    this.nextId = Math.max(top + 1, keep && Number.isInteger(nextId) ? (nextId as number) : 1, keep ? 1 : this.nextId);
    this.rng.state = rngState >>> 0;
    this.roadsRevision++;
    this.treesRevision++;
    for (let i = 0; i < this.roadChunkRevision.length; i++) {
      this.roadChunkRevision[i]++;
      this.treeChunkRevision[i]++;
    }
  }
}
