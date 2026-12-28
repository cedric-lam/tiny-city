// Roads and bridges as one merged mesh per 32x32 chunk (rebuilt only when that chunk changes),
// plus street lamps and their light pools, derived from the road layout.
import { LodInstances } from "./lod-instances";
import * as THREE from "three";
import { BRIDGE, CHUNK, WAY_PATH, WAY_RAIL_BRIDGE, type City } from "../game/city";
import { hash2 } from "../game/rng";
import { NEIGHBOURS, Tile, isWater } from "../game/terrain";
import { LAMP, ROAD_COLOURS as RC } from "./config";
import { GLOW_LIGHT, Shape } from "./shape";
import { glowTexture } from "./textures";
import { StreetProps } from "./street-props";

const SIDE = 0.16;
export const ROAD_Y = 0.016;

/** Tunnel mouths (phase 4, R): where a road inside the mountains meets a road outside, a concrete portal with a
 *  dark opening and a rock face above it. The road and its cars run on underground, hidden by the mountain. */
function tunnelPortals(s: Shape, city: City, x: number, z: number): void {
  for (const [dx, dz] of NEIGHBOURS) {
    const nx = x + dx, nz = z + dz;
    if (!city.inBounds(nx, nz) || !city.roads[city.index(nx, nz)] || city.isTunnel(nx, nz)) continue;
    const ex = x + 0.5 + dx * 0.5, ez = z + 0.5 + dz * 0.5;
    const across = dz !== 0;
    const box = (u: number, y0: number, out: number, su: number, sy: number, so: number, c: number) =>
      s.box(ex + (across ? u : out * dx), y0, ez + (across ? out * dz : u), across ? su : so, sy, across ? so : su, c);
    box(0, ROAD_Y, -0.03, 0.84, 0.36, 0.04, 0x15171a);
    for (const u of [-0.46, 0.46]) box(u, 0, 0.02, 0.1, 0.44, 0.12, 0xbcb8ae);
    box(0, 0.4, 0.02, 1.02, 0.1, 0.12, 0xbcb8ae);
    box(0, 0.5, -0.06, 1.1, 0.5, 0.2, 0x8a8478);
  }
}
const CURB_Y = 0.045;

function roadTile(s: Shape, city: City, x: number, z: number): void {
  const mask = city.roadMask(x, z);
  const bridge = city.roads[city.index(x, z)] === BRIDGE;
  const x0 = x, x1 = x + 1, z0 = z, z1 = z + 1;
  s.quad([x0, ROAD_Y, z1], [x1, ROAD_Y, z1], [x1, ROAD_Y, z0], [x0, ROAD_Y, z0], bridge ? RC.bridgeDeck : RC.asphalt);
  const walk = bridge ? RC.bridgeDeck : RC.sidewalk;
  // Pavement strips on the sides with no road neighbour: a raised top and the curb face towards the road.
  const strip = (ax: number, az: number, bx: number, bz: number, inner: [number, number, number, number]) => {
    s.quad([ax, CURB_Y, bz], [bx, CURB_Y, bz], [bx, CURB_Y, az], [ax, CURB_Y, az], walk);
    const [cx0, cz0, cx1, cz1] = inner;
    s.quad([cx0, ROAD_Y, cz0], [cx1, ROAD_Y, cz1], [cx1, CURB_Y, cz1], [cx0, CURB_Y, cz0], RC.curb);
  };
  if (!(mask & 1)) strip(x0, z0, x1, z0 + SIDE, [x0, z0 + SIDE, x1, z0 + SIDE]);
  if (!(mask & 4)) strip(x0, z1 - SIDE, x1, z1, [x1, z1 - SIDE, x0, z1 - SIDE]);
  if (!(mask & 2)) strip(x1 - SIDE, z0, x1, z1, [x1 - SIDE, z0 + 0, x1 - SIDE, z1]);
  if (!(mask & 8)) strip(x0, z0, x0 + SIDE, z1, [x0 + SIDE, z1, x0 + SIDE, z0]);
  // Corner islands where two road sides meet.
  const corner = (cx: number, cz: number) => s.quad([cx, CURB_Y, cz + SIDE], [cx + SIDE, CURB_Y, cz + SIDE], [cx + SIDE, CURB_Y, cz], [cx, CURB_Y, cz], walk);
  if (mask & 1 && mask & 8) corner(x0, z0);
  if (mask & 1 && mask & 2) corner(x1 - SIDE, z0);
  if (mask & 4 && mask & 8) corner(x0, z1 - SIDE);
  if (mask & 4 && mask & 2) corner(x1 - SIDE, z1 - SIDE);
  // Centre line on straight pieces.
  const y = ROAD_Y + 0.002;
  if (mask === 5) {
    for (const zz of [z + 0.12, z + 0.62]) s.quad([x + 0.488, y, zz + 0.26], [x + 0.512, y, zz + 0.26], [x + 0.512, y, zz], [x + 0.488, y, zz], RC.dash);
  } else if (mask === 10) {
    for (const xx of [x + 0.12, x + 0.62]) s.quad([xx, y, z + 0.512], [xx + 0.26, y, z + 0.512], [xx + 0.26, y, z + 0.488], [xx, y, z + 0.488], RC.dash);
  } else if (mask === 15 || mask === 7 || mask === 11 || mask === 13 || mask === 14) {
    // Zebra crossings on each connected arm of a junction.
    for (let dir = 0; dir < 4; dir++) {
      if (!(mask & (1 << dir))) continue;
      for (let k = 0; k < 4; k++) {
        const t = 0.24 + k * 0.15;
        const a = t, b = t + 0.08;
        if (dir === 0) s.quad([x + a, y, z + 0.14], [x + b, y, z + 0.14], [x + b, y, z + 0.02], [x + a, y, z + 0.02], RC.dash);
        if (dir === 2) s.quad([x + a, y, z + 0.98], [x + b, y, z + 0.98], [x + b, y, z + 0.86], [x + a, y, z + 0.86], RC.dash);
        if (dir === 1) s.quad([x + 0.86, y, z + b], [x + 0.98, y, z + b], [x + 0.98, y, z + a], [x + 0.86, y, z + a], RC.dash);
        if (dir === 3) s.quad([x + 0.02, y, z + b], [x + 0.14, y, z + b], [x + 0.14, y, z + a], [x + 0.02, y, z + a], RC.dash);
      }
    }
  }
  if (bridge) {
    // Deck edge, railings with small lights, and a pillar on every other tile.
    s.box(x + 0.5, -0.16, z + 0.5, 1, 0.17, 1, RC.pillar);
    for (let dir = 0; dir < 4; dir++) {
      if (mask & (1 << dir)) continue;
      const [dx, dz] = NEIGHBOURS[dir];
      const rx = x + 0.5 + dx * 0.47;
      const rz = z + 0.5 + dz * 0.47;
      s.box(rx, CURB_Y, rz, dx ? 0.04 : 1, 0.1, dz ? 0.04 : 1, RC.bridgeRail);
      if ((x + z) % 2 === 0) s.box(rx, CURB_Y + 0.1, rz, 0.05, 0.04, 0.05, 0xffd890, { glow: GLOW_LIGHT });
    }
    if ((x + z) % 2 === 0 && isWater(city.tile(x, z))) s.cylinder(x + 0.5, -1.7, z + 0.5, 0.11, 0.11, 1.55, 6, RC.pillar, { cap: false });
  }
}

/** Lamps closer than this to the camera use the detailed model. */
const LAMP_NEAR = 45;

const WAY = { gravel: 0xd8c8a0, stone: 0xc0b8a8, ballast: 0x8a847a, sleeper: 0x6a5240, rail: 0x5a6068, deck: 0x7a746c, pillar: 0x8a847a, gate: 0xf4f0e8, gateRed: 0xd83a2a };

/** Pedestrian path: a gravel strip joining its neighbours, with a few stepping stones. */
function pathTile(s: Shape, city: City, x: number, z: number): void {
  const m = city.wayMask(x, z);
  const y = 0.012, w = 0.22;
  const cx = x + 0.5, cz = z + 0.5;
  s.quad([cx - w, y, cz + w], [cx + w, y, cz + w], [cx + w, y, cz - w], [cx - w, y, cz - w], WAY.gravel);
  if (m & 1) s.quad([cx - w, y, cz - w], [cx + w, y, cz - w], [cx + w, y, z], [cx - w, y, z], WAY.gravel);
  if (m & 4) s.quad([cx - w, y, z + 1], [cx + w, y, z + 1], [cx + w, y, cz + w], [cx - w, y, cz + w], WAY.gravel);
  if (m & 2) s.quad([cx + w, y, cz + w], [x + 1, y, cz + w], [x + 1, y, cz - w], [cx + w, y, cz - w], WAY.gravel);
  if (m & 8) s.quad([x, y, cz + w], [cx - w, y, cz + w], [cx - w, y, cz - w], [x, y, cz - w], WAY.gravel);
  if (hash2(x, z, 77) < 0.5) s.cylinder(cx + (hash2(x, z, 78) - 0.5) * 0.2, y, cz + (hash2(x, z, 79) - 0.5) * 0.2, 0.07, 0.07, 0.008, 6, WAY.stone);
}

/** Railway: ballast bed, sleepers, two rails; over water a deck on pillars; on a road a level crossing. */
function railTile(s: Shape, city: City, x: number, z: number): void {
  const m = city.wayMask(x, z);
  const i = city.index(x, z);
  const bridge = city.ways[i] === WAY_RAIL_BRIDGE;
  const road = city.roads[i] !== 0;
  // Along z when it links north/south (or has no east/west link).
  const alongZ = (m & 5) !== 0 || (m & 10) === 0;
  const cx = x + 0.5, cz = z + 0.5;
  const y0 = bridge ? 0.05 : road ? ROAD_Y + 0.003 : 0.01;
  if (bridge) {
    s.box(cx, -0.12, cz, 1, 0.17, 1, WAY.deck);
    if ((x + z) % 2 === 0 && isWater(city.tile(x, z))) s.cylinder(cx, -1.7, cz, 0.12, 0.12, 1.6, 6, WAY.pillar, { cap: false });
  }
  const box = (ax: number, ay: number, az: number, sx: number, sy: number, sz: number, c: number) => (alongZ ? s.box(cx + ax, ay, cz + az, sx, sy, sz, c) : s.box(cx + az, ay, cz + ax, sz, sy, sx, c));
  if (!road) box(0, y0, 0, 0.62, 0.025, 1, WAY.ballast);
  for (let k = 0; k < 4; k++) box(0, y0 + 0.02, -0.375 + k * 0.25, 0.5, 0.02, 0.07, WAY.sleeper);
  for (const r of [-0.15, 0.15]) box(r, y0 + 0.04, 0, 0.025, 0.025, 1, WAY.rail);
  if (road) {
    // Crossing gates: a post with a striped arm on two corners.
    for (const sgn of [-1, 1]) {
      box(sgn * 0.42, ROAD_Y, sgn * 0.42, 0.04, 0.3, 0.04, WAY.gate);
      box(sgn * 0.42, 0.26, sgn * 0.42 - sgn * 0.05, 0.05, 0.05, 0.03, WAY.gateRed);
    }
  }
}

export class RoadLayer {
  readonly group = new THREE.Group();
  private chunks = new Map<number, THREE.Mesh>();
  private seen: Uint32Array;
  /** Street lamps and their light pools: near/far instances with per-instance frustum culling. */
  private lamps: LodInstances;
  private pools: LodInstances;
  private lampsDirty = true;
  private lastLampCam = new THREE.Vector3(1e9, 0, 0);
  private lampRevision = -1;
  private lampTimer = 0;
  private lampRelief = 0;
  readonly poolMaterial: THREE.MeshBasicMaterial;
  /** District street furniture (phase 3). */
  readonly props: StreetProps;
  private propStamp = -1;
  private propTimer = 0;

  constructor(private city: City, private material: THREE.Material) {
    this.seen = new Uint32Array(city.roadChunkRevision.length).fill(0xffffffff);
    const lamp = new Shape();
    lamp.cylinder(0, 0, 0, 0.016, 0.014, LAMP.height, 4, RC.lampPole, { cap: false });
    lamp.box(0.05, LAMP.height - 0.02, 0, 0.12, 0.02, 0.03, RC.lampPole);
    lamp.box(0.1, LAMP.height - 0.05, 0, 0.06, 0.03, 0.05, RC.lampLight, { glow: GLOW_LIGHT });
    // Far lamp: three-sided pole and the light, no arm (12 triangles instead of 28).
    const lampFar = new Shape();
    lampFar.cylinder(0.02, 0, 0, 0.016, 0.014, LAMP.height, 3, RC.lampPole, { cap: false });
    lampFar.box(0.1, LAMP.height - 0.05, 0, 0.06, 0.03, 0.05, RC.lampLight, { glow: GLOW_LIGHT });
    this.lamps = new LodInstances(lamp.toGeometry(), lampFar.toGeometry(), material, false);
    const poolGeo = new THREE.PlaneGeometry(LAMP.poolRadius * 2, LAMP.poolRadius * 2).rotateX(-Math.PI / 2);
    poolGeo.computeBoundingSphere();
    this.poolMaterial = new THREE.MeshBasicMaterial({ map: glowTexture(), color: RC.lampLight, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: LAMP.poolOpacity });
    this.pools = new LodInstances(poolGeo, poolGeo, this.poolMaterial, false);
    for (const m of [this.pools.near, this.pools.far]) {
      m.renderOrder = 2;
      m.receiveShadow = false;
    }
    this.group.add(this.lamps.near, this.lamps.far, this.pools.near, this.pools.far);
    this.props = new StreetProps(city, material);
    this.group.add(this.props.group);
  }

  /** Rebuild chunks whose revision changed. Lamps at most four times a second. */
  sync(dt: number): void {
    const city = this.city;
    const per = city.chunksPerSide;
    for (let c = 0; c < city.roadChunkRevision.length; c++) {
      if (city.roadChunkRevision[c] === this.seen[c]) continue;
      this.seen[c] = city.roadChunkRevision[c];
      this.buildChunk(c % per, Math.floor(c / per));
    }
    this.lampTimer -= dt;
    if ((city.roadsRevision !== this.lampRevision || city.relief.revision !== this.lampRelief) && this.lampTimer <= 0) {
      this.lampRelief = city.relief.revision;
      this.lampRevision = city.roadsRevision;
      this.lampTimer = 0.25;
      this.buildLamps();
    }
    // Props also depend on buildings (shrines and fences need an open plot).
    const stamp = city.roadsRevision * 31 + city.buildingsRevision + city.waysRevision * 7 + city.relief.revision * 13;
    this.propTimer -= dt;
    if (stamp !== this.propStamp && this.propTimer <= 0) {
      this.propStamp = stamp;
      this.propTimer = 0.5;
      this.props.rebuild();
    }
  }

  private buildChunk(cx: number, cz: number): void {
    const key = cz * 1000 + cx;
    const old = this.chunks.get(key);
    if (old) {
      this.group.remove(old);
      old.geometry.dispose();
      this.chunks.delete(key);
    }
    const s = new Shape();
    const city = this.city;
    const relief = city.relief;
    for (let z = cz * CHUNK; z < Math.min(city.size, (cz + 1) * CHUNK); z++)
      for (let x = cx * CHUNK; x < Math.min(city.size, (cx + 1) * CHUNK); x++) {
        const i = city.index(x, z);
        const v0 = s.vertexCount;
        if (city.roads[i]) roadTile(s, city, x, z);
        if (city.roads[i] && city.isTunnel(x, z)) tunnelPortals(s, city, x, z);
        if (city.ways[i] === WAY_PATH) pathTile(s, city, x, z);
        else if (city.ways[i]) railTile(s, city, x, z);
        // Hills (phase 4): the tile's geometry follows its ground, so a road over a step becomes a ramp.
        if (city.ways[i] === WAY_PATH && !city.roads[i] && city.terrain.tiles[i] === Tile.Mountain) {
          // A hiking trail (phase 4, V2) lies on the mountain itself.
          s.lift(v0, s.vertexCount, (px, pz) => city.groundY(Math.min(x + 0.999, Math.max(x, px)), Math.min(z + 0.999, Math.max(z, pz))) + 0.03);
        } else if (relief.hasRelief && s.vertexCount > v0 && relief.inBox(x, z)) s.lift(v0, s.vertexCount, (px, pz) => relief.surfaceIn(x, z, px - x, pz - z));
      }
    if (!s.vertexCount) return;
    const mesh = new THREE.Mesh(s.toGeometry(), this.material);
    mesh.receiveShadow = true;
    this.chunks.set(key, mesh);
    this.group.add(mesh);
  }

  private buildLamps(): void {
    const city = this.city;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    const p = new THREE.Vector3();
    const white = new THREE.Color(1, 1, 1);
    this.lamps.clear();
    this.pools.clear();
    let n = 0;
    for (let z = 0; z < city.size && n < 8192; z++) {
      for (let x = 0; x < city.size && n < 8192; x++) {
        const r = city.roads[city.index(x, z)];
        if (!r || city.isTunnel(x, z)) continue;
        if (hash2(x, z, 404) > 1 / LAMP.every) continue;
        const mask = city.roadMask(x, z);
        // Stand on a side with no road; the arm points over the road.
        let dir = -1;
        for (const d of [2, 1, 0, 3]) if (!(mask & (1 << d))) { dir = d; break; }
        if (dir < 0) continue;
        const [dx, dz] = NEIGHBOURS[dir];
        const y = r === BRIDGE ? 0.15 : CURB_Y;
        p.set(x + 0.5 + dx * 0.42, y + city.relief.surfaceIn(x, z, 0.5 + dx * 0.42, 0.5 + dz * 0.42), z + 0.5 + dz * 0.42);
        // Lamp arm points along +x in the model; turn it to face the road centre.
        q.setFromAxisAngle(up, Math.atan2(dz, -dx));
        m.compose(p, q, one);
        this.lamps.add(m, white);
        n++;
        p.set(x + 0.5 + dx * 0.2, ROAD_Y + 0.01 + city.relief.surfaceIn(x, z, 0.5 + dx * 0.2, 0.5 + dz * 0.2), z + 0.5 + dz * 0.2);
        m.makeTranslation(p.x, p.y, p.z);
        this.pools.add(m, white);
      }
    }
    this.lampsDirty = true;
  }

  /** Cull lamps to the view and pick near or far lamps (when the camera moved a tile, or after a rebuild). */
  refresh(camera: THREE.Vector3, frustum: THREE.Frustum): void {
    if (!this.lampsDirty && camera.distanceToSquared(this.lastLampCam) < 1) return;
    this.lampsDirty = false;
    this.lastLampCam.copy(camera);
    this.lamps.refresh(camera.x, camera.y, camera.z, LAMP_NEAR, frustum);
    this.pools.refresh(camera.x, camera.y, camera.z, Infinity, frustum);
  }

  /** Props are cheap to cull, so they refresh on their own (every tile of camera movement). */
  refreshProps(camera: THREE.Vector3, frustum: THREE.Frustum): void {
    this.props.refresh(camera, frustum);
  }

  /** Total lamps (for checks). */
  get lampCount(): number {
    return this.lamps.size;
  }

  setNight(night: number): void {
    this.poolMaterial.opacity = LAMP.poolOpacity * night;
    this.pools.near.visible = night > 0.03;
    this.pools.far.visible = false;
  }

  get chunkCount(): number {
    return this.chunks.size;
  }
}

