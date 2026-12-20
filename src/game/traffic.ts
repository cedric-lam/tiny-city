// Residents walking on the pavements and cars driving on the roads.
// Each agent follows a smooth curve through one road tile at a time and picks a new exit at every tile.
import { AGENT_CAPS, CARS_PER_BUILDING, CAR_LANE_OFFSET, CAR_SPEED, DRIVE_ON_LEFT, PEDESTRIANS_PER_RESIDENT, PEDESTRIAN_SPEED, SIDEWALK_OFFSET, type Quality } from "./config";
import type { City } from "./city";
import { Rng } from "./rng";
import { NEIGHBOURS } from "./terrain";

export const CAR = 0;
export const WALKER = 1;

export interface Agent {
  kind: number;
  /** Current tile. */
  tx: number;
  tz: number;
  /** Direction it entered the tile with and will leave it with (0 N, 1 E, 2 S, 3 W). */
  inDir: number;
  outDir: number;
  /** Progress through the tile, 0 to 1. */
  t: number;
  /** Curve length through this tile, in tiles. */
  len: number;
  speed: number;
  /** Sideways offset (cars: lane side; walkers: which pavement). */
  lane: number;
  /** Stable per-agent number for colours and outfits. */
  look: number;
  /** World position in tiles and heading in radians (0 faces +z). Output for the view. */
  x: number;
  z: number;
  heading: number;
}

function rightOf(dir: number): [number, number] {
  const [dx, dz] = NEIGHBOURS[dir];
  return [-dz, dx];
}

export class Traffic {
  readonly agents: Agent[] = [];
  private rng = new Rng(77);
  private roadTiles: number[] = [];
  private seenRoadsRevision = -1;
  quality: Quality = "balanced";

  constructor(private city: City) {}

  targets(): { cars: number; walkers: number } {
    if (this.roadTiles.length < 2) return { cars: 0, walkers: 0 };
    const s = this.city.stats();
    const caps = AGENT_CAPS[this.quality];
    // A few walkers and cars even in an empty town, so new roads feel alive.
    const walkers = Math.min(caps.pedestrians, Math.round(8 + s.residents * PEDESTRIANS_PER_RESIDENT + s.visitors * 0.2));
    const cars = Math.min(caps.cars, Math.round(4 + s.buildings * CARS_PER_BUILDING), Math.floor(this.roadTiles.length * 0.6));
    return { cars, walkers };
  }

  count(kind: number): number {
    let n = 0;
    for (const a of this.agents) if (a.kind === kind) n++;
    return n;
  }

  update(dt: number): void {
    if (this.city.roadsRevision !== this.seenRoadsRevision) this.onRoadsChanged();
    this.balance();
    for (let i = this.agents.length - 1; i >= 0; i--) {
      if (!this.step(this.agents[i], dt)) this.agents.splice(i, 1);
    }
  }

  private onRoadsChanged(): void {
    this.seenRoadsRevision = this.city.roadsRevision;
    this.roadTiles = [];
    const { roads } = this.city;
    for (let i = 0; i < roads.length; i++) if (roads[i]) this.roadTiles.push(i);
    // Anyone standing on a road that has gone disappears.
    for (let i = this.agents.length - 1; i >= 0; i--) {
      const a = this.agents[i];
      if (!this.city.isRoad(a.tx, a.tz)) this.agents.splice(i, 1);
    }
  }

  private balance(): void {
    const target = this.targets();
    const cars = this.count(CAR);
    const walkers = this.count(WALKER);
    for (let i = 0; i < Math.min(60, target.cars - cars); i++) this.spawn(CAR);
    for (let i = 0; i < Math.min(60, target.walkers - walkers); i++) this.spawn(WALKER);
    let extraCars = cars - target.cars;
    let extraWalkers = walkers - target.walkers;
    for (let i = this.agents.length - 1; i >= 0 && (extraCars > 0 || extraWalkers > 0); i--) {
      const k = this.agents[i].kind;
      if (k === CAR && extraCars > 0) {
        this.agents.splice(i, 1);
        extraCars--;
      } else if (k === WALKER && extraWalkers > 0) {
        this.agents.splice(i, 1);
        extraWalkers--;
      }
    }
  }

  private spawn(kind: number): void {
    if (!this.roadTiles.length) return;
    const size = this.city.size;
    const idx = this.roadTiles[this.rng.int(this.roadTiles.length)];
    const tx = idx % size;
    const tz = (idx - tx) / size;
    const mask = this.city.roadMask(tx, tz);
    const dirs = [0, 1, 2, 3].filter((d) => mask & (1 << d));
    const dir = dirs.length ? this.rng.pick(dirs) : this.rng.int(4);
    const side = DRIVE_ON_LEFT ? -1 : 1;
    const a: Agent = {
      kind,
      tx,
      tz,
      inDir: dir,
      outDir: dir,
      t: this.rng.next(),
      len: 1,
      speed: kind === CAR ? this.rng.range(CAR_SPEED[0], CAR_SPEED[1]) : this.rng.range(PEDESTRIAN_SPEED[0], PEDESTRIAN_SPEED[1]),
      lane: kind === CAR ? CAR_LANE_OFFSET * side : SIDEWALK_OFFSET * (this.rng.next() < 0.5 ? -1 : 1),
      look: this.rng.int(1 << 20),
      x: 0,
      z: 0,
      heading: 0,
    };
    a.outDir = this.chooseExit(a);
    a.len = this.curveLength(a);
    this.place(a);
    this.agents.push(a);
  }

  /** Any connected exit except straight back, unless it is a dead end. Going straight is twice as likely. */
  private chooseExit(a: Agent): number {
    const mask = this.city.roadMask(a.tx, a.tz);
    const back = (a.inDir + 2) % 4;
    const options: { d: number; w: number }[] = [];
    for (let d = 0; d < 4; d++) {
      if (d === back || !(mask & (1 << d))) continue;
      options.push({ d, w: d === a.inDir ? 2 : 1 });
    }
    if (!options.length) return back;
    let total = 0;
    for (const o of options) total += o.w;
    let r = this.rng.next() * total;
    for (const o of options) {
      r -= o.w;
      if (r < 0) return o.d;
    }
    return options[0].d;
  }

  private controlPoints(a: Agent): [number, number, number, number, number, number] {
    const cx = a.tx + 0.5;
    const cz = a.tz + 0.5;
    const [ix, iz] = NEIGHBOURS[a.inDir];
    const [ox, oz] = NEIGHBOURS[a.outDir];
    const [irx, irz] = rightOf(a.inDir);
    const [orx, orz] = rightOf(a.outDir);
    const l = a.lane;
    const p0x = cx - ix * 0.5 + irx * l;
    const p0z = cz - iz * 0.5 + irz * l;
    const p2x = cx + ox * 0.5 + orx * l;
    const p2z = cz + oz * 0.5 + orz * l;
    let p1x: number;
    let p1z: number;
    if (a.inDir === a.outDir) {
      p1x = (p0x + p2x) / 2;
      p1z = (p0z + p2z) / 2;
    } else if ((a.inDir + 2) % 4 === a.outDir) {
      p1x = cx + ix * 0.35;
      p1z = cz + iz * 0.35;
    } else {
      p1x = cx + (irx + orx) * l;
      p1z = cz + (irz + orz) * l;
    }
    return [p0x, p0z, p1x, p1z, p2x, p2z];
  }

  private curveLength(a: Agent): number {
    const [p0x, p0z, p1x, p1z, p2x, p2z] = this.controlPoints(a);
    const chord = Math.hypot(p2x - p0x, p2z - p0z);
    const poly = Math.hypot(p1x - p0x, p1z - p0z) + Math.hypot(p2x - p1x, p2z - p1z);
    return Math.max(0.2, (chord + poly) / 2);
  }

  private place(a: Agent): void {
    const [p0x, p0z, p1x, p1z, p2x, p2z] = this.controlPoints(a);
    const t = a.t;
    const u = 1 - t;
    a.x = u * u * p0x + 2 * u * t * p1x + t * t * p2x;
    a.z = u * u * p0z + 2 * u * t * p1z + t * t * p2z;
    const dx = 2 * u * (p1x - p0x) + 2 * t * (p2x - p1x);
    const dz = 2 * u * (p1z - p0z) + 2 * t * (p2z - p1z);
    if (dx * dx + dz * dz > 1e-8) a.heading = Math.atan2(dx, dz);
  }

  /** Advance one agent. Returns false if it should disappear. */
  private step(a: Agent, dt: number): boolean {
    a.t += (a.speed * dt) / a.len;
    let guard = 0;
    while (a.t >= 1 && guard++ < 8) {
      const over = (a.t - 1) * a.len;
      const [dx, dz] = NEIGHBOURS[a.outDir];
      a.tx += dx;
      a.tz += dz;
      if (!this.city.isRoad(a.tx, a.tz)) return false;
      a.inDir = a.outDir;
      a.outDir = this.chooseExit(a);
      a.len = this.curveLength(a);
      a.t = over / a.len;
    }
    this.place(a);
    return true;
  }

  clear(): void {
    this.agents.length = 0;
    this.seenRoadsRevision = -1;
  }
}
