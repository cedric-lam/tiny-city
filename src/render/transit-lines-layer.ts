// Transit lines (phase 4, S1) in the view: monorail beams on pillars and cable-car cables on masts (always),
// coloured route ribbons for every line while the Transit sheet is open, and the vehicles of trams, monorails
// and cable cars moving along their routes in the line's colour. Subways run unseen; buses are the traffic
// model's own. Instanced: one draw call per vehicle type and one merged mesh for beams, cables and ribbons.
import * as THREE from "three";
import type { Game } from "../game/game";
import { MODE_SPEC, type Mode, type TransitLine } from "../game/lines";
import { Shape } from "./shape";

const Y: Record<Mode, number> = { bus: 0.05, tram: 0.04, subway: -1, monorail: 1.05, cablecar: 1.7, train: 0.1 };
const MAX_VEHICLES = 96;

export class TransitLinesLayer {
  readonly group = new THREE.Group();
  showRoutes = false;
  private static_: THREE.Mesh | null = null;
  private key = "";
  private time = 0;
  private vehicles: Record<"tram" | "monorail" | "cablecar", THREE.InstancedMesh>;

  constructor(private game: Game, private material: THREE.Material) {
    const box = (sx: number, sy: number, sz: number, c: number) => new Shape().box(0, 0, 0, sx, sy, sz, c).toGeometry();
    const mk = (g: THREE.BufferGeometry) => {
      const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }), MAX_VEHICLES);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_VEHICLES * 3), 3);
      m.count = 0;
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    };
    this.vehicles = { tram: mk(box(0.9, 0.22, 0.26, 0xffffff)), monorail: mk(box(1.1, 0.24, 0.24, 0xffffff)), cablecar: mk(box(0.24, 0.22, 0.24, 0xffffff)) };
  }

  update(dt: number): void {
    this.time += dt;
    const L = this.game.lines;
    const key = `${this.game.streets.revision}|${this.showRoutes}|${this.game.city.roadsRevision}|${this.game.city.buildingsRevision}|${L.lines.map((l) => `${l.id}:${l.mode}:${l.colour}:${l.stops.join(".")}`).join(";")}`;
    if (key !== this.key) {
      this.key = key;
      this.rebuild();
    }
    const counts = { tram: 0, monorail: 0, cablecar: 0 };
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
    for (const l of L.lines) {
      if (l.mode !== "tram" && l.mode !== "monorail" && l.mode !== "cablecar") continue;
      const pts = L.route(l);
      if (pts.length < 2) continue;
      const len = polyLength(pts);
      const n = Math.min(8, L.stats.get(l.id)?.vehicles ?? 1);
      const mesh = this.vehicles[l.mode];
      col.setHex(l.colour);
      for (let k = 0; k < n && counts[l.mode] < MAX_VEHICLES; k++) {
        // Back and forth along the route, evenly spaced.
        const d = (this.time * MODE_SPEC[l.mode].speed * 1.5 + (k * 2 * len) / n) % (2 * len);
        const s = d < len ? d : 2 * len - d;
        const [x, z, h] = along(pts, s);
        q.setFromAxisAngle(up, h);
        const y = Y[l.mode] + (l.mode === "tram" ? this.game.city.surfaceY(x, z) : 0) - (l.mode === "cablecar" ? 0.3 : 0);
        m4.compose(p.set(x, y, z), q, one);
        mesh.setMatrixAt(counts[l.mode], m4);
        mesh.setColorAt(counts[l.mode], col);
        counts[l.mode]++;
      }
    }
    for (const k of ["tram", "monorail", "cablecar"] as const) {
      this.vehicles[k].count = counts[k];
      this.vehicles[k].instanceMatrix.needsUpdate = true;
      if (this.vehicles[k].instanceColor) this.vehicles[k].instanceColor!.needsUpdate = true;
    }
  }

  private rebuild(): void {
    if (this.static_) {
      this.group.remove(this.static_);
      this.static_.geometry.dispose();
      this.static_ = null;
    }
    const s = new Shape();
    const L = this.game.lines;
    for (const l of L.lines) {
      const pts = L.route(l);
      if (pts.length < 2) continue;
      if (l.mode === "monorail") structure(s, pts, 1.0, 0.16, 0.12, 0xd8dcd8, 3, 0xc8ccd4);
      if (l.mode === "cablecar") structure(s, pts, 1.75, 0.03, 0.03, 0x4a4a4a, 8, 0x9a9a9a);
      if (this.showRoutes) ribbon(s, pts, l, this.game);
    }
    streetMarks(s, this.game);
    if (!s.vertexCount) return;
    this.static_ = new THREE.Mesh(s.toGeometry(), this.material);
    this.static_.receiveShadow = true;
    this.group.add(this.static_);
  }
}

/** A beam or cable along the route with pillars or masts every `every` tiles. */
function structure(s: Shape, pts: [number, number][], y: number, w: number, h: number, colour: number, every: number, post: number): void {
  let since = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 1e-3) continue;
    segment(s, ax, az, bx, bz, y, w, h, colour);
    for (let t = 0; t < len; t += 1) {
      since += 1;
      if (since < every) continue;
      since = 0;
      const k = t / len;
      s.box(ax + (bx - ax) * k, 0, az + (bz - az) * k, 0.12, y, 0.12, post);
    }
  }
}

/** A thin box from a to b at height y. */
function segment(s: Shape, ax: number, az: number, bx: number, bz: number, y: number, w: number, h: number, colour: number): void {
  const len = Math.hypot(bx - ax, bz - az);
  const nx = -(bz - az) / len * (w / 2), nz = (bx - ax) / len * (w / 2);
  const p = (x: number, yy: number, z: number): [number, number, number] => [x, yy, z];
  // Top and two sides (enough for a beam or cable seen from above).
  s.quad(p(ax - nx, y + h, az - nz), p(bx - nx, y + h, bz - nz), p(bx + nx, y + h, bz + nz), p(ax + nx, y + h, az + nz), colour);
  s.quad(p(ax + nx, y, az + nz), p(ax + nx, y + h, az + nz), p(bx + nx, y + h, bz + nz), p(bx + nx, y, bz + nz), colour);
  s.quad(p(bx - nx, y, bz - nz), p(bx - nx, y + h, bz - nz), p(ax - nx, y + h, az - nz), p(ax - nx, y, az - nz), colour);
}

/** The route drawn as a coloured ribbon (while the Transit sheet is open). */
function ribbon(s: Shape, pts: [number, number][], l: TransitLine, game: Game): void {
  const y = l.mode === "monorail" ? 1.18 : l.mode === "cablecar" ? 1.8 : 0.07;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    if (Math.hypot(bx - ax, bz - az) < 1e-3) continue;
    const ga = l.mode === "tram" || l.mode === "bus" ? game.city.surfaceY(ax, az) : 0;
    segment(s, ax, az, bx, bz, y + ga, 0.22, 0.01, l.colour);
  }
}

function polyLength(pts: [number, number][]): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return n;
}

/** Point and heading at distance s along the polyline. */
function along(pts: [number, number][], s: number): [number, number, number] {
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const len = Math.hypot(bx - ax, bz - az);
    if (s <= len || i === pts.length - 1) {
      const k = len ? Math.min(1, s / len) : 0;
      return [ax + (bx - ax) * k, az + (bz - az) * k, Math.atan2(bx - ax, bz - az) - Math.PI / 2];
    }
    s -= len;
  }
  return [pts[0][0], pts[0][1], 0];
}

/** One-way arrows, roundabouts, signal posts and roadworks cones (phase 4, S2). */
function streetMarks(s: Shape, game: Game): void {
  const c = game.city, st = game.streets, n = c.size;
  const y = (x: number, z: number) => 0.022 + c.surfaceY(x + 0.5, z + 0.5);
  for (let i = 0; i < st.oneWay.length; i++) {
    const ow = st.oneWay[i], j = st.junction[i];
    if (!ow && !j) continue;
    const x = i % n, z = (i - x) / n, cx = x + 0.5, cz = z + 0.5, yy = y(x, z);
    if (ow) {
      // A white arrow pointing the way traffic goes.
      const [dx, dz] = [[0, -1], [1, 0], [0, 1], [-1, 0]][ow - 1];
      const px = -dz, pz = dx;
      s.quad([cx - dx * 0.3 - px * 0.04, yy, cz - dz * 0.3 - pz * 0.04], [cx - dx * 0.3 + px * 0.04, yy, cz - dz * 0.3 + pz * 0.04], [cx + dx * 0.1 + px * 0.04, yy, cz + dz * 0.1 + pz * 0.04], [cx + dx * 0.1 - px * 0.04, yy, cz + dz * 0.1 - pz * 0.04], 0xf4f4f0);
      s.tri([cx + dx * 0.1 - px * 0.12, yy, cz + dz * 0.1 - pz * 0.12], [cx + dx * 0.1 + px * 0.12, yy, cz + dz * 0.1 + pz * 0.12], [cx + dx * 0.32, yy, cz + dz * 0.32], 0xf4f4f0);
    }
    if (j === 2) {
      s.cylinder(cx, yy - 0.01, cz, 0.24, 0.24, 0.05, 12, 0xc8c4b8, { top: 0x6a9a4a });
      s.cylinder(cx, yy + 0.04, cz, 0.06, 0.05, 0.12, 6, 0x5a8a3a);
    } else if (j === 1) {
      for (const [ox, oz] of [[-0.42, -0.42], [0.42, 0.42]] as const) {
        s.box(cx + ox, yy, cz + oz, 0.03, 0.34, 0.03, 0x4a4e54);
        s.box(cx + ox, yy + 0.3, cz + oz, 0.05, 0.12, 0.05, 0x2a2a2a);
      }
    }
  }
  // Phase 6, AL: green cycle lanes along both kerbs of straight roads (a green square on junctions).
  for (let i = 0; i < st.cycle.length; i++) {
    if (!st.cycle[i] || !c.roads[i]) continue;
    const x = i % n, z = (i - x) / n, cx = x + 0.5, cz = z + 0.5, yy = y(x, z) + 0.001;
    const m = c.roadMask(x, z), ns = (m & 1) || (m & 4), ew = (m & 2) || (m & 8);
    const g = 0x3aa860;
    // Same winding as the one-way arrows (facing up).
    if (ew && !ns) for (const o of [-0.36, 0.36]) s.quad([x, yy, cz + o - 0.05], [x, yy, cz + o + 0.05], [x + 1, yy, cz + o + 0.05], [x + 1, yy, cz + o - 0.05], g);
    else if (ns && !ew) for (const o of [-0.36, 0.36]) s.quad([cx + o + 0.05, yy, z], [cx + o - 0.05, yy, z], [cx + o - 0.05, yy, z + 1], [cx + o + 0.05, yy, z + 1], g);
    else s.quad([cx - 0.12, yy, cz - 0.12], [cx - 0.12, yy, cz + 0.12], [cx + 0.12, yy, cz + 0.12], [cx + 0.12, yy, cz - 0.12], g);
  }
  // Incidents: a red warning triangle and cones; planned maintenance: cones and a barrier like roadworks.
  for (const i of st.incidents) {
    const x = i % n, z = (i - x) / n, yy = y(x, z);
    s.box(x + 0.36, yy, z + 0.5, 0.13, 0.13, 0.015, 0xe83a2a);
    s.box(x + 0.6, yy, z + 0.5, 0.2, 0.08, 0.32, 0x8a8e96);
    for (const [ox, oz] of [[-0.3, -0.3], [0.3, 0.3]] as const) s.cylinder(x + 0.5 + ox, yy, z + 0.5 + oz, 0.005, 0.05, 0.12, 6, 0xf06a20);
  }
  for (const i of [...st.works, ...st.maintenance]) {
    const x = i % n, z = (i - x) / n, yy = y(x, z);
    for (const [ox, oz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3], [0, 0]] as const) {
      s.cylinder(x + 0.5 + ox, yy, z + 0.5 + oz, 0.005, 0.05, 0.12, 6, 0xf06a20);
    }
    s.box(x + 0.5, yy, z + 0.5, 0.5, 0.02, 0.06, 0xf0c030);
  }
}
