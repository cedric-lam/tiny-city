// Trains (phase 3): one train per connected railway line, shuttling end to end and stopping at stations.
// A branched network runs its train along its longest line. Trains are not saved; they start again from
// the line's first end after a load. Level crossings in front of a train are reported so cars wait.
import { WAY_RAIL, WAY_RAIL_BRIDGE, type City } from "./city";
import { NEIGHBOURS } from "./terrain";

export interface TrainCar {
  x: number;
  z: number;
  heading: number;
  /** True on a rail bridge (the view lifts it to the deck). */
  bridge: boolean;
  /** A freight wagon (phase 4, S2): lines that reach a container port or harbour run cargo trains. */
  freight?: boolean;
}

interface Line {
  /** Tile indices from one end to the other. */
  tiles: number[];
  /** Positions along `tiles` where a station touches the line. */
  stations: number[];
  /** The line touches a container port or harbour: its train carries cargo. */
  freight: boolean;
}

interface Train {
  /** Trips made (freight lines with stations alternate passenger and cargo trips). */
  trip: number;
  line: Line;
  /** Position along the line in tiles (0 .. tiles.length - 1), at the front car. */
  s: number;
  dir: 1 | -1;
  speed: number;
  wait: number;
  cars: number;
  /** Next stop position (station or end) ahead. */
  stopAt: number;
}

const MAX_SPEED = 2.6;
const ACCEL = 1.2;
const DWELL = 5;
const SPACING = 1.05;
/** Crossing tiles this close to any train car (in tiles) are closed to road traffic. */
const CROSSING_GUARD = 2.6;

export class Transit {
  trains: Train[] = [];
  readonly cars: TrainCar[] = [];
  /** Road tile indices currently closed by a passing train. */
  readonly closed = new Set<number>();
  private seenWays = -1;
  private seenBuildings = -1;
  private crossings: number[] = [];

  constructor(private city: City) {}

  get trainCount(): number {
    return this.trains.length;
  }

  update(dt: number): void {
    const c = this.city;
    if (c.waysRevision !== this.seenWays || c.buildingsRevision !== this.seenBuildings) this.rebuild();
    for (const t of this.trains) this.stepTrain(t, Math.min(dt, 0.1));
    this.cars.length = 0;
    this.closed.clear();
    for (const t of this.trains) {
      for (let k = 0; k < t.cars; k++) {
        const s = Math.max(0, Math.min(t.line.tiles.length - 1, t.s - t.dir * k * SPACING));
        const car = this.sample(t.line, s, t.dir);
        // A cargo train has a locomotive and wagons; a line with stations and a port alternates passenger trips.
        if (t.line.freight && k > 0 && (!t.line.stations.length || t.trip % 2 === 1)) car.freight = true;
        this.cars.push(car);
      }
    }
    if (this.crossings.length && this.cars.length) {
      const size = c.size;
      for (const i of this.crossings) {
        const x = (i % size) + 0.5, z = Math.floor(i / size) + 0.5;
        for (const car of this.cars) {
          if (Math.abs(car.x - x) < CROSSING_GUARD && Math.abs(car.z - z) < CROSSING_GUARD) {
            this.closed.add(i);
            break;
          }
        }
      }
    }
  }

  clear(): void {
    this.trains = [];
    this.cars.length = 0;
    this.closed.clear();
    this.seenWays = -1;
  }

  private rebuild(): void {
    const c = this.city;
    const waysChanged = c.waysRevision !== this.seenWays;
    this.seenWays = c.waysRevision;
    this.seenBuildings = c.buildingsRevision;
    const size = c.size;
    const isRail = (i: number) => c.ways[i] === WAY_RAIL || c.ways[i] === WAY_RAIL_BRIDGE;
    this.crossings = [];
    const seen = new Uint8Array(size * size);
    const lines: Line[] = [];
    for (let i = 0; i < c.ways.length; i++) {
      if (!isRail(i)) continue;
      if (c.roads[i]) this.crossings.push(i);
      if (seen[i]) continue;
      // Component, then its longest line (BFS from any tile to the farthest, then from there again).
      const comp = this.bfs(i, isRail, seen);
      if (comp.order.length < 4) continue;
      const a = comp.order[comp.order.length - 1];
      const second = this.bfs(a, isRail, null);
      const b = second.order[second.order.length - 1];
      const tiles: number[] = [];
      for (let k = b; k !== -1; k = second.parent.get(k) ?? -1) tiles.push(k);
      lines.push({ tiles, stations: this.stationsOn(tiles), freight: this.touchesPort(tiles) });
    }
    // Keep running trains where their line still exists (only buildings changed); otherwise start afresh.
    const old = this.trains;
    this.trains = lines.map((line) => {
      const prev = !waysChanged ? old.find((t) => t.line.tiles[0] === line.tiles[0] && t.line.tiles.length === line.tiles.length) : undefined;
      const cars = Math.max(1, Math.min(3, Math.floor(line.tiles.length / 3)));
      const t: Train = prev ? { ...prev, line } : { line, s: Math.min(line.tiles.length - 1, (cars - 1) * SPACING), dir: 1, speed: 0, wait: 1, cars, stopAt: 0, trip: 0 };
      t.stopAt = this.nextStop(t);
      return t;
    });
  }

  private bfs(start: number, ok: (i: number) => boolean, mark: Uint8Array | null): { order: number[]; parent: Map<number, number> } {
    const size = this.city.size;
    const order = [start];
    const parent = new Map<number, number>([[start, -1]]);
    if (mark) mark[start] = 1;
    for (let h = 0; h < order.length; h++) {
      const i = order[h];
      const x = i % size, z = (i - x) / size;
      for (const [dx, dz] of NEIGHBOURS) {
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= size || nz >= size) continue;
        const j = nz * size + nx;
        if (parent.has(j) || !ok(j)) continue;
        parent.set(j, i);
        if (mark) mark[j] = 1;
        order.push(j);
      }
    }
    return { order, parent };
  }

  private touchesPort(tiles: number[]): boolean {
    const c = this.city, size = c.size;
    return tiles.some((i) => {
      const x = i % size, z = (i - x) / size;
      return NEIGHBOURS.some(([dx, dz]) => {
        const k = c.buildingAt(x + dx, z + dz)?.kind;
        return k === "port" || k === "harbour";
      });
    });
  }

  private stationsOn(tiles: number[]): number[] {
    const c = this.city;
    const size = c.size;
    const out: number[] = [];
    tiles.forEach((i, k) => {
      const x = i % size, z = (i - x) / size;
      for (const [dx, dz] of NEIGHBOURS) {
        if (c.buildingAt(x + dx, z + dz)?.kind === "station") {
          // One stop per station: skip the neighbour tiles of a stop already found.
          if (!out.length || k - out[out.length - 1] > 2) out.push(k);
          return;
        }
      }
    });
    return out;
  }

  private nextStop(t: Train): number {
    const end = t.dir > 0 ? t.line.tiles.length - 1 : 0;
    let best = end;
    for (const st of t.line.stations) {
      // A stop counts when the front car (s) reaches it; skip the one we are standing at.
      if (t.dir > 0 ? st > t.s + 0.01 && st < best : st < t.s - 0.01 && st > best) best = st;
    }
    return best;
  }

  private stepTrain(t: Train, dt: number): void {
    if (t.wait > 0) {
      t.wait -= dt;
      if (t.wait > 0) return;
      const end = t.dir > 0 ? t.line.tiles.length - 1 : 0;
      if (Math.abs(t.s - end) < 0.01) {
        // Reverse: the last car becomes the front.
        t.s = Math.max(0, Math.min(t.line.tiles.length - 1, t.s - t.dir * (t.cars - 1) * SPACING));
        t.dir = t.dir > 0 ? -1 : 1;
        t.trip++;
      }
      t.stopAt = this.nextStop(t);
    }
    const left = Math.abs(t.stopAt - t.s);
    const brake = Math.sqrt(2 * ACCEL * left);
    t.speed = Math.min(MAX_SPEED, t.speed + ACCEL * dt, Math.max(0.25, brake));
    const move = t.speed * dt;
    if (move >= left) {
      t.s = t.stopAt;
      t.speed = 0;
      t.wait = DWELL;
    } else t.s += t.dir * move;
  }

  private sample(line: Line, s: number, dir: number): TrainCar {
    const size = this.city.size;
    const n = line.tiles.length;
    const at = (q: number): [number, number] => {
      const k = Math.max(0, Math.min(n - 1, q));
      const i0 = Math.floor(k), i1 = Math.min(n - 1, i0 + 1), f = k - i0;
      const a = line.tiles[i0], b = line.tiles[i1];
      const ax = (a % size) + 0.5, az = Math.floor(a / size) + 0.5;
      const bx = (b % size) + 0.5, bz = Math.floor(b / size) + 0.5;
      return [ax + (bx - ax) * f, az + (bz - az) * f];
    };
    const [x, z] = at(s);
    // Heading from a short chord around the car, so corners turn smoothly.
    const [fx, fz] = at(s + dir * 0.45);
    const [bx, bz] = at(s - dir * 0.45);
    const tile = line.tiles[Math.round(Math.max(0, Math.min(n - 1, s)))];
    return { x, z, heading: Math.atan2(fx - bx, fz - bz), bridge: this.city.ways[tile] === WAY_RAIL_BRIDGE };
  }
}
