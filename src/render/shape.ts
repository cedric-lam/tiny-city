// Shape: builds one vertex-coloured geometry out of simple parts.
// Every vertex also carries `aGlow`, which the night shader reads (see night-material.ts).
import * as THREE from "three";

export const GLOW_NONE = 0;
/** Facade with house-sized windows. */
export const GLOW_HOUSE = 1;
/** Facade with flat-sized windows. */
export const GLOW_FLATS = 2;
/** Office glass: dense windows. */
export const GLOW_OFFICE = 3;
/** Shines with its own vertex colour at night (shop windows, signs, lamps, headlights). */
export const GLOW_LIGHT = 4;

type Colour = number | THREE.Color;

const tmpColor = new THREE.Color();

export class Shape {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private glow: number[] = [];
  private idx: number[] = [];

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: THREE.Color, g: number): number {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.col.push(c.r, c.g, c.b);
    this.glow.push(g);
    return this.vertexCount - 1;
  }

  /** A flat quad from four corners (counter-clockwise seen from the front). */
  quad(a: number[], b: number[], c: number[], d: number[], colour: Colour, glow = GLOW_NONE): this {
    const col = tmpColor.set(colour);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const i0 = this.vertex(a[0], a[1], a[2], nx, ny, nz, col, glow);
    this.vertex(b[0], b[1], b[2], nx, ny, nz, col, glow);
    this.vertex(c[0], c[1], c[2], nx, ny, nz, col, glow);
    this.vertex(d[0], d[1], d[2], nx, ny, nz, col, glow);
    this.idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    return this;
  }

  tri(a: number[], b: number[], c: number[], colour: Colour, glow = GLOW_NONE): this {
    const col = tmpColor.set(colour);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const i0 = this.vertex(a[0], a[1], a[2], nx, ny, nz, col, glow);
    this.vertex(b[0], b[1], b[2], nx, ny, nz, col, glow);
    this.vertex(c[0], c[1], c[2], nx, ny, nz, col, glow);
    this.idx.push(i0, i0 + 1, i0 + 2);
    return this;
  }

  /**
   * Axis-aligned box from its bottom centre. `sides` glow applies to the four walls; the top uses `top` colour if given.
   * The bottom face is skipped because nothing is ever seen from below.
   */
  box(cx: number, y0: number, cz: number, sx: number, sy: number, sz: number, colour: Colour, opts: { glow?: number; top?: Colour; bottom?: boolean } = {}): this {
    const x0 = cx - sx / 2, x1 = cx + sx / 2;
    const z0 = cz - sz / 2, z1 = cz + sz / 2;
    const y1 = y0 + sy;
    const g = opts.glow ?? GLOW_NONE;
    const top = opts.top ?? colour;
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], colour, g); // +z
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], colour, g); // -z
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], colour, g); // +x
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], colour, g); // -x
    if (opts.bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], colour);
    return this;
  }

  /** Gable roof: ridge along x (or along z when `alongZ`). Sits on y0, peak at y0 + h. */
  gable(cx: number, y0: number, cz: number, sx: number, sz: number, h: number, colour: Colour, alongZ = false, gableColour?: Colour): this {
    const end = gableColour ?? colour;
    if (!alongZ) {
      const x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2, yt = y0 + h;
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, yt, cz], [x0, yt, cz], colour);
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, yt, cz], [x1, yt, cz], colour);
      this.tri([x1, y0, z1], [x1, y0, z0], [x1, yt, cz], end);
      this.tri([x0, y0, z0], [x0, y0, z1], [x0, yt, cz], end);
    } else {
      const x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2, yt = y0 + h;
      this.quad([x1, y0, z1], [x1, y0, z0], [cx, yt, z0], [cx, yt, z1], colour);
      this.quad([x0, y0, z0], [x0, y0, z1], [cx, yt, z1], [cx, yt, z0], colour);
      this.tri([x0, y0, z1], [x1, y0, z1], [cx, yt, z1], end);
      this.tri([x1, y0, z0], [x0, y0, z0], [cx, yt, z0], end);
    }
    return this;
  }

  /** Four-sided pyramid roof. */
  pyramid(cx: number, y0: number, cz: number, sx: number, sz: number, h: number, colour: Colour): this {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    const top = [cx, y0 + h, cz];
    this.tri([x0, y0, z1], [x1, y0, z1], top, colour);
    this.tri([x1, y0, z1], [x1, y0, z0], top, colour);
    this.tri([x1, y0, z0], [x0, y0, z0], top, colour);
    this.tri([x0, y0, z0], [x0, y0, z1], top, colour);
    return this;
  }

  /** Upright prism (cylinder) with `n` sides. Top cap included. `r1` is the top radius. `glow` is the sides' glow; the cap takes `capGlow` (none by default). */
  cylinder(cx: number, y0: number, cz: number, r0: number, r1: number, h: number, n: number, colour: Colour, opts: { glow?: number; top?: Colour; cap?: boolean; capGlow?: number } = {}): this {
    const g = opts.glow ?? GLOW_NONE;
    const y1 = y0 + h;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      const s0 = Math.sin(a0), c0 = Math.cos(a0), s1 = Math.sin(a1), c1 = Math.cos(a1);
      this.quad([cx + s0 * r0, y0, cz + c0 * r0], [cx + s1 * r0, y0, cz + c1 * r0], [cx + s1 * r1, y1, cz + c1 * r1], [cx + s0 * r1, y1, cz + c0 * r1], colour, g);
      if (opts.cap !== false && r1 > 0) this.tri([cx + s0 * r1, y1, cz + c0 * r1], [cx + s1 * r1, y1, cz + c1 * r1], [cx, y1, cz], opts.top ?? colour, opts.capGlow ?? GLOW_NONE);
    }
    return this;
  }

  /** Cone with `n` sides (no base). */
  cone(cx: number, y0: number, cz: number, r: number, h: number, n: number, colour: Colour, glow = GLOW_NONE): this {
    const top = [cx, y0 + h, cz];
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      this.tri([cx + Math.sin(a0) * r, y0, cz + Math.cos(a0) * r], [cx + Math.sin(a1) * r, y0, cz + Math.cos(a1) * r], top, colour, glow);
    }
    return this;
  }

  /** Low-poly ball (latitude rings), squashable with `sy`. */
  ball(cx: number, cy: number, cz: number, r: number, colour: Colour, opts: { rings?: number; segments?: number; sy?: number; glow?: number; half?: boolean } = {}): this {
    const rings = opts.rings ?? 4;
    const segs = opts.segments ?? 6;
    const sy = opts.sy ?? 1;
    const g = opts.glow ?? GLOW_NONE;
    const start = opts.half ? Math.floor(rings / 2) : 0;
    const p = (ri: number, si: number) => {
      const phi = (ri / rings) * Math.PI;
      const th = (si / segs) * Math.PI * 2;
      return [cx + Math.sin(phi) * Math.sin(th) * r, cy + Math.cos(phi) * r * sy, cz + Math.sin(phi) * Math.cos(th) * r];
    };
    for (let ri = 0; ri < rings - start; ri++) {
      for (let si = 0; si < segs; si++) {
        const a = p(ri, si), b = p(ri + 1, si), c = p(ri + 1, si + 1), d = p(ri, si + 1);
        if (ri === 0) this.tri(a, b, c, colour, g);
        else if (ri === rings - 1) this.tri(a, b, d, colour, g);
        else this.quad(a, b, c, d, colour, g);
      }
    }
    return this;
  }

  /** Append another shape, moved and turned a number of quarter turns around y. */
  add(other: Shape, dx = 0, dy = 0, dz = 0, quarterTurns = 0): this {
    const base = this.vertexCount;
    const q = ((quarterTurns % 4) + 4) % 4;
    for (let i = 0; i < other.pos.length; i += 3) {
      let x = other.pos[i], z = other.pos[i + 2];
      let nx = other.nor[i], nz = other.nor[i + 2];
      for (let k = 0; k < q; k++) {
        [x, z] = [z, -x];
        [nx, nz] = [nz, -nx];
      }
      this.pos.push(x + dx, other.pos[i + 1] + dy, z + dz);
      this.nor.push(nx, other.nor[i + 1], nz);
    }
    this.col.push(...other.col);
    this.glow.push(...other.glow);
    for (const i of other.idx) this.idx.push(i + base);
    return this;
  }

  /** Scale every vertex about the origin (normals corrected for the non-uniform scale). */
  scale(sx: number, sy: number, sz: number): this {
    for (let i = 0; i < this.pos.length; i += 3) {
      this.pos[i] *= sx;
      this.pos[i + 1] *= sy;
      this.pos[i + 2] *= sz;
      const nx = this.nor[i] / sx, ny = this.nor[i + 1] / sy, nz = this.nor[i + 2] / sz;
      const len = Math.hypot(nx, ny, nz) || 1;
      this.nor[i] = nx / len;
      this.nor[i + 1] = ny / len;
      this.nor[i + 2] = nz / len;
    }
    return this;
  }

  /** Triangle count. */
  /** Raise vertices [start, end) by `lift(x, z)` (phase 4: roads and paths follow hills and ramps). */
  lift(start: number, end: number, lift: (x: number, z: number) => number): void {
    for (let v = start; v < end; v++) this.pos[v * 3 + 1] += lift(this.pos[v * 3], this.pos[v * 3 + 2]);
  }

  get triangles(): number {
    return this.idx.length / 3;
  }

  /**
   * `outline` adds `aOutline`: the normal averaged over every vertex at the same position.
   * The ink-outline shell is pushed out along it, so box corners stay closed.
   */
  toGeometry(outline = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    if (outline) {
      const sums = new Map<number, number[]>();
      const keys = new Float64Array(this.vertexCount);
      for (let i = 0; i < this.vertexCount; i++) {
        const k =
          Math.round(this.pos[i * 3] * 512) * 73856093 +
          Math.round(this.pos[i * 3 + 1] * 512) * 19349663 +
          Math.round(this.pos[i * 3 + 2] * 512) * 83492791;
        keys[i] = k;
        let acc = sums.get(k);
        if (!acc) sums.set(k, (acc = [0, 0, 0]));
        acc[0] += this.nor[i * 3];
        acc[1] += this.nor[i * 3 + 1];
        acc[2] += this.nor[i * 3 + 2];
      }
      const out = new Float32Array(this.vertexCount * 3);
      for (let i = 0; i < this.vertexCount; i++) {
        const a = sums.get(keys[i])!;
        const len = Math.hypot(a[0], a[1], a[2]) || 1;
        out[i * 3] = a[0] / len;
        out[i * 3 + 1] = a[1] / len;
        out[i * 3 + 2] = a[2] / len;
      }
      g.setAttribute("aOutline", new THREE.BufferAttribute(out, 3));
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("aGlow", new THREE.Float32BufferAttribute(this.glow, 1));
    g.setIndex(this.vertexCount > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}
