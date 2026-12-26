// Street furniture that suits each district: vending machines, shrines, fences, street trees, signposts,
// benches and postboxes. Placed from the road layout with a fixed hash (the same city always gets the same
// props), instanced one draw call per kind, frustum-culled and drawn only within a quality-set distance.
// Props never cast shadows, so they cannot disturb the shadow maps.
import * as THREE from "three";
import { BRIDGE, type City } from "../game/city";
import { DISTRICTS, nearestDistrict, type DistrictStyle } from "../game/districts";
import { hash2 } from "../game/rng";
import { NEIGHBOURS, Tile } from "../game/terrain";
import { LAMP } from "./config";
import { LodInstances } from "./lod-instances";
import { GLOW_LIGHT, Shape } from "./shape";

export type PropKind = "vending" | "shrine" | "fence" | "tree" | "sign" | "bench" | "postbox";
export const PROP_KINDS: PropKind[] = ["vending", "shrine", "fence", "tree", "sign", "bench", "postbox"];

/** Relative chance of each prop by district look. */
const MIX: Record<DistrictStyle, Partial<Record<PropKind, number>>> = {
  downtown: { vending: 3, sign: 3, bench: 1, postbox: 1, tree: 1 },
  oldtown: { shrine: 2, vending: 2, fence: 2, postbox: 1, tree: 1 },
  riverside: { tree: 3, bench: 2, fence: 1, vending: 1 },
  harbour: { vending: 2, sign: 2, fence: 2, bench: 1 },
  suburb: { fence: 4, tree: 3, postbox: 1, shrine: 0.4 },
  market: { vending: 3, sign: 3, bench: 1, postbox: 1 },
  parkside: { tree: 4, bench: 3, fence: 1, shrine: 0.5 },
  seaside: { bench: 3, fence: 2, vending: 1, tree: 1 },
};
/** Share of road tiles (without a lamp) that get a prop. */
const DENSITY = 0.3;
/** Props are modelled small; this brings them to a readable size next to the buildings. */
const SCALE = 1.7;
const MAX_PROPS = 12000;
const CURB_Y = 0.05;

function model(kind: PropKind): THREE.BufferGeometry {
  const s = new Shape();
  switch (kind) {
    case "vending": {
      s.box(0, 0, 0, 0.16, 0.3, 0.12, 0xd8dce4);
      s.box(0, 0.12, 0.061, 0.12, 0.14, 0.004, 0xbfe4ff, { glow: GLOW_LIGHT });
      s.box(0, 0.03, 0.061, 0.1, 0.04, 0.004, 0x30343c);
      break;
    }
    case "shrine": {
      // A tiny roadside shrine: red torii and a stone box with a roof.
      for (const x of [-0.09, 0.09]) s.cylinder(x, 0, 0.08, 0.012, 0.012, 0.22, 5, 0xd04030, { cap: false });
      s.box(0, 0.21, 0.08, 0.26, 0.022, 0.03, 0xd04030);
      s.box(0, 0.17, 0.08, 0.2, 0.014, 0.022, 0xd04030);
      s.box(0, 0, -0.04, 0.12, 0.1, 0.1, 0xb8b2a4);
      s.gable(0, 0.1, -0.04, 0.16, 0.14, 0.06, 0x4a4038);
      break;
    }
    case "fence": {
      for (const x of [-0.27, -0.09, 0.09, 0.27]) s.box(x, 0, 0, 0.018, 0.08, 0.018, 0xe8e0cc);
      s.box(0, 0.032, 0, 0.57, 0.012, 0.008, 0xe8e0cc);
      s.box(0, 0.062, 0, 0.57, 0.012, 0.008, 0xe8e0cc);
      break;
    }
    case "tree": {
      s.cylinder(0, 0, 0, 0.02, 0.016, 0.16, 5, 0x6a4a34, { cap: false });
      s.ball(0, 0.24, 0, 0.11, 0x5d9a4a, { rings: 3, segments: 6 });
      break;
    }
    case "sign": {
      s.cylinder(0, 0, 0, 0.012, 0.012, 0.32, 4, 0x8a929c, { cap: false });
      s.box(0, 0.24, 0, 0.14, 0.07, 0.01, 0x2e6ab0, { glow: GLOW_LIGHT });
      break;
    }
    case "bench": {
      s.box(0, 0.05, 0, 0.26, 0.018, 0.08, 0x9a6a44);
      s.box(0, 0.08, -0.035, 0.26, 0.05, 0.012, 0x9a6a44);
      for (const x of [-0.1, 0.1]) s.box(x, 0, 0, 0.018, 0.05, 0.07, 0x50545c);
      break;
    }
    case "postbox": {
      s.cylinder(0, 0, 0, 0.035, 0.035, 0.16, 6, 0xd03a30);
      s.box(0, 0.16, 0, 0.08, 0.02, 0.08, 0xb03028);
      break;
    }
  }
  const g = s.toGeometry();
  g.computeBoundingSphere();
  return g;
}

function pick(style: DistrictStyle, r: number): PropKind {
  const mix = MIX[style];
  let total = 0;
  for (const k of PROP_KINDS) total += mix[k] ?? 0;
  let acc = 0;
  for (const k of PROP_KINDS) {
    acc += (mix[k] ?? 0) / total;
    if (r < acc) return k;
  }
  return "bench";
}

export class StreetProps {
  readonly group = new THREE.Group();
  private sets = new Map<PropKind, LodInstances>();
  /** Props further than this from the camera are not drawn (set from the quality preset). */
  distance = 70;
  private dirty = true;
  private lastCam = new THREE.Vector3(1e9, 0, 0);
  private lastDistance = -1;

  constructor(private city: City, material: THREE.Material) {
    for (const k of PROP_KINDS) {
      const g = model(k);
      const set = new LodInstances(g, g, material, false);
      set.near.visible = false;
      set.far.visible = false;
      this.sets.set(k, set);
      this.group.add(set.near, set.far);
    }
  }

  get count(): number {
    let n = 0;
    for (const s of this.sets.values()) n += s.size;
    return n;
  }

  /** Count by kind (for checks and the report). */
  counts(): Record<PropKind, number> {
    const out = {} as Record<PropKind, number>;
    for (const [k, s] of this.sets) out[k] = s.size;
    return out;
  }

  rebuild(): void {
    const city = this.city;
    for (const s of this.sets.values()) s.clear();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(SCALE, SCALE, SCALE);
    const p = new THREE.Vector3();
    const white = new THREE.Color(1, 1, 1);
    const styleOf = DISTRICTS.map((d) => d.style);
    let n = 0;
    for (let z = 0; z < city.size && n < MAX_PROPS; z++) {
      for (let x = 0; x < city.size && n < MAX_PROPS; x++) {
        const r = city.roads[city.index(x, z)];
        if (!r || r === BRIDGE || city.isTunnel(x, z)) continue;
        // Lamps use hash 404; keep those tiles clear.
        if (hash2(x, z, 404) <= 1 / LAMP.every) continue;
        if (hash2(x, z, 505) > DENSITY) continue;
        const mask = city.roadMask(x, z);
        // A side with no road, preferring the one away from where lamps stand (they try south first).
        let dir = -1;
        for (const d of [0, 3, 1, 2]) if (!(mask & (1 << d))) { dir = d; break; }
        if (dir < 0) continue;
        const [dx, dz] = NEIGHBOURS[dir];
        const nx = x + dx, nz = z + dz;
        const kind = pick(styleOf[nearestDistrict(x, z)], hash2(x, z, 506));
        const beyondFree = city.inBounds(nx, nz) && city.tile(nx, nz) === Tile.Grass && !city.buildingAt(nx, nz) && !city.ways[city.index(nx, nz)];
        // Shrines and fences stand on the open plot next to the road; the rest on the pavement edge.
        if ((kind === "shrine" || kind === "fence") && !beyondFree) continue;
        const off = kind === "shrine" ? 0.95 : kind === "fence" ? 0.54 : 0.38;
        const y = kind === "shrine" || kind === "fence" ? 0 : CURB_Y;
        p.set(x + 0.5 + dx * off, y + (kind === "shrine" || kind === "fence" ? city.surfaceY(x + 0.5 + dx * off, z + 0.5 + dz * off) : city.relief.surfaceIn(x, z, 0.5 + dx * off, 0.5 + dz * off)), z + 0.5 + dz * off);
        // Models face +z; turn them to face the road (fences run along it).
        q.setFromAxisAngle(up, Math.atan2(-dx, -dz));
        m.compose(p, q, one);
        this.sets.get(kind)!.add(m, white);
        n++;
      }
    }
    this.dirty = true;
  }

  refresh(camera: THREE.Vector3, frustum: THREE.Frustum): void {
    if (!this.dirty && this.lastDistance === this.distance && camera.distanceToSquared(this.lastCam) < 1) return;
    this.dirty = false;
    this.lastDistance = this.distance;
    this.lastCam.copy(camera);
    for (const s of this.sets.values()) {
      s.refresh(camera.x, camera.y, camera.z, this.distance, frustum, this.distance);
      s.near.visible = s.near.count > 0;
      s.far.visible = false;
    }
  }
}
