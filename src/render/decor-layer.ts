// Shop signs and seasonal decorations (phase 3, F4–F5), near the view target, in both looks, no shadows.
// - After dark, a lit sign board hangs at the front of every shop, café, bank and office that is open now;
//   it goes dark when the place closes (business hours, game/hours.ts).
// - Seasonal: kadomatsu by the doors at New Year, pumpkins at Halloween, wreaths over the doors for the
//   Christmas market, Tanabata bamboo with paper strips at shops in early July, snowmen in parks in winter.
// - Phase 5, AD: seasonal shop fronts (noren curtains in the season's colour, nobori flags), strings of paper
//   lanterns over shop fronts and landmarks on festival days, leaf piles in the leaf fall, hydrangeas in the
//   rainy season.
import * as THREE from "three";
import { eventsOn, monthDay, seasonOf, type EventId, type Season } from "../game/calendar";
import { CATALOG, type BuildingKind } from "../game/catalog";
import type { Building, City } from "../game/city";
import { hasHours } from "../game/hours";
import { hoursBasicMaterial, hoursCode } from "./hours-code";
import { DISTRICTS } from "../game/districts";
import { hash2 } from "../game/rng";
import { TROUBLE_COLOURS, hex } from "./palette";

const RANGE = 70;
/** Decorations reach further than signs so their edge is far off in the default view. */
const DECOR_RANGE = 120;
/**
 * Phase 5, AD: the small seasonal pieces (noren, flags, lanterns, leaf piles, hydrangeas) are only a few pixels
 * beyond this, so they stop here; and they are low-poly (12 to 80 triangles each).
 */
const SMALL_RANGE = 40;
const MAX = 1200;
const SIGN_COLOURS: Partial<Record<BuildingKind, number>> = {
  cafe: 0xffb060, bakery: 0xffd080, grocery: 0x80f0a0, bookshop: 0xa0c8ff, shop_clothing: 0xff90c0, shop_furniture: 0xffc890,
  shop_appliance: 0x90e0ff, bank: 0xfff0a0, office: 0xd0e8ff, station: 0xe0f0ff, pier: 0x90c8ff, tvtower: 0xff8080, temple: 0xffd090, nightmarket: 0xff9a60, shrine: 0xffd090, airport: 0xe0f0ff,
};

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  for (const p of parts) {
    const g = p.index ? p.toNonIndexed() : p;
    pos.push(...(g.getAttribute("position").array as Float32Array));
    nor.push(...(g.getAttribute("normal").array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

/** Like merge, with a vertex colour per part (the instance colour then tints it). */
function mergeColoured(parts: [THREE.BufferGeometry, number][]): THREE.BufferGeometry {
  const out = merge(parts.map((p) => p[0]));
  const col: number[] = [];
  const c = new THREE.Color();
  for (const [p, hex] of parts) {
    c.set(hex);
    const n = (p.index ? p.index.count : p.getAttribute("position").count);
    for (let i = 0; i < n; i++) col.push(c.r, c.g, c.b);
  }
  out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return out;
}

/** What the season looks like for the decorations (phase 5, AD); from the calendar's eased look. */
export interface DecorSeason {
  season: Season;
  tsuyu: boolean;
  leafFall: boolean;
  /** Phase 6, AJ: districts holding their own festival today (lanterns over their shops). */
  hoodFestivals?: number[];
  /** Phase 6 polish: empty shops (drawn shuttered) and chain shops (a brand-coloured sign), from the commerce. */
  /** Final batch: districts with a community garden (beds in their parks), rooftop solar on houses, roofs. */
  gardens?: number[];
  rooftop?: boolean;
  /** Micro batch: renovations finished on the player's house (drawn on its roof). */
  renovations?: string[];
  roofY?: (x: number, z: number) => number;
  shops?: { rev: number; vacant: (id: number) => boolean; chain: (id: number, kind: BuildingKind) => number | null };
}

/** Noren and nobori colours by season (the rainy season has its own). */
export const SHOPFRONT_COLOURS: Record<Season | "tsuyu", { noren: number; flag: number }> = {
  spring: { noren: 0xf2a6c0, flag: 0xf6b8cc },
  tsuyu: { noren: 0x3a5a9a, flag: 0x8a90e0 },
  summer: { noren: 0xd8ecff, flag: 0x5aa8f0 },
  autumn: { noren: 0xc0582a, flag: 0xe08a30 },
  winter: { noren: 0xa02a2a, flag: 0xd83a30 },
};
/** Festival days with lantern strings, and the two lantern colours of each. */
export const LANTERN_EVENTS: Partial<Record<EventId, [number, number]>> = {
  hanami: [0xffc8d8, 0xfff6f0],
  shrineFestival: [0xe8402c, 0xfff0d8],
  tanabata: [0xffd040, 0x7ab8ff],
  summerFestival: [0xe8402c, 0xfff0d8],
  autumnMarket: [0xf08a30, 0xfff0d8],
};
/** A neighbourhood's own festival (phase 6, AJ): red and gold lanterns. */
const LOCAL_LANTERNS: [number, number] = [0xd8342c, 0xffd060];
/** Chain sign colours, one per brand of a shop kind. */
export const CHAIN_COLOURS = [0xe8452c, 0x2a7ad8, 0x3aa860];
const LEAF_COLOURS = [0xe05a28, 0xf08a30, 0xc8402a, 0xd8a040, 0xa8642a];
const HYDRANGEA = [0x6a8ae8, 0x9a7ae0, 0xe890c0, 0x80b0f0];
const LANDMARKS = new Set<BuildingKind>(["shrine", "temple", "station", "museum", "library", "nightmarket", "ryokan", "theatre"]);

function inst(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, MAX);
  m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
  m.frustumCulled = false;
  m.castShadow = false;
  m.count = 0;
  return m;
}

type Decor = "kadomatsu" | "pumpkin" | "wreath" | "tanabata" | "snowman" | "noren" | "nobori" | "lanterns" | "leaves" | "hydrangea" | "shutter" | "chainSign" | "beds" | "solar" | "reno";
const DECORS: Decor[] = ["kadomatsu", "pumpkin", "wreath", "tanabata", "snowman", "noren", "nobori", "lanterns", "leaves", "hydrangea", "shutter", "chainSign", "beds", "solar", "reno"];

export class DecorLayer {
  readonly group = new THREE.Group();
  private signs: THREE.InstancedMesh;
  private decor: Record<Decor, THREE.InstancedMesh>;
  private key = "";
  /** Neon blade signs on the shopping streets of Downtown and the Market Quarter (phase 4). */
  private neon: THREE.InstancedMesh;
  private signHours: THREE.InstancedBufferAttribute;
  private neonHours: THREE.InstancedBufferAttribute;
  /**
   * Markers over buildings with a trouble (phase 3, G). Phase 5, AF: a shape each as well as a colour (safe for
   * colour vision): a flame (upright cone) for fire, a drop (ball with a point) for water, a diamond for power.
   */
  private markers: Record<"fire" | "water" | "powerCut", THREE.InstancedMesh>;
  private markerKey = "";
  /** Counts shown (for checks). */
  shown = { signs: 0, decor: 0 };
  /** Shown per decoration (phase 5, AD; for checks). */
  shownBy: Record<string, number> = {};

  constructor() {
    // Additive, so a sign at zero brightness is invisible (it fades in with the dusk instead of popping in dark).
    this.signs = inst(new THREE.BoxGeometry(0.22, 0.09, 0.02), hoursBasicMaterial({ color: 0x000000, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.signHours = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.signs.geometry.setAttribute("aHours", this.signHours);
    const toon = (c: number) => new THREE.MeshLambertMaterial({ color: c });
    this.decor = {
      kadomatsu: inst(merge([-0.05, 0, 0.05].map((x, i) => new THREE.CylinderGeometry(0.02, 0.02, 0.22 + i * 0.03, 6).translate(x, 0.11, 0)).concat([new THREE.CylinderGeometry(0.07, 0.07, 0.06, 8).translate(0, 0.03, 0)])), toon(0x4aa04a)),
      pumpkin: inst(new THREE.SphereGeometry(0.06, 8, 6).scale(1.2, 0.85, 1.2).translate(0, 0.05, 0), new THREE.MeshBasicMaterial({ color: 0xf08a20 })),
      wreath: inst(new THREE.TorusGeometry(0.06, 0.02, 6, 12).translate(0, 0.32, 0), toon(0x2a8a3a)),
      tanabata: inst(merge([new THREE.CylinderGeometry(0.012, 0.016, 0.6, 5).translate(0, 0.3, 0), ...[0.35, 0.45, 0.52].map((y, i) => new THREE.BoxGeometry(0.03, 0.07, 0.005).translate(i % 2 ? 0.04 : -0.04, y, 0))]), toon(0x60b050)),
      snowman: inst(merge([new THREE.SphereGeometry(0.09, 8, 6).translate(0, 0.09, 0), new THREE.SphereGeometry(0.06, 8, 6).translate(0, 0.22, 0)]), toon(0xf4f8ff)),
      // Phase 5, AD. A noren: three cloth panels on a rod across the door (local x along the shop front). 18 tris.
      noren: inst(mergeColoured([[new THREE.BoxGeometry(0.32, 0.012, 0.012).translate(0, 0.335, 0), 0x6a5040], ...[-0.105, 0, 0.105].map((x) => [new THREE.PlaneGeometry(0.098, 0.13).translate(x, 0.265, 0), 0xffffff] as [THREE.BufferGeometry, number])]), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })),
      // A nobori flag on its pole, with a darker band at the top. 12 tris.
      nobori: inst(mergeColoured([[new THREE.CylinderGeometry(0.006, 0.006, 0.44, 4, 1, true).translate(0, 0.22, 0), 0x8a8a84], [new THREE.PlaneGeometry(0.075, 0.2).translate(0.042, 0.25, 0), 0xffffff], [new THREE.PlaneGeometry(0.075, 0.03).translate(0.042, 0.365, 0.001), 0x707070]]), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })),
      // A string of five paper lanterns, one tile long; unlit so they read as glowing paper at night. 72 tris.
      lanterns: inst(mergeColoured([[new THREE.BoxGeometry(1.0, 0.007, 0.007).translate(0, 0.575, 0), 0x3a3028], ...[-0.4, -0.2, 0, 0.2, 0.4].map((x) => [new THREE.CylinderGeometry(0.03, 0.03, 0.075, 6, 1, true).translate(x, 0.53, 0), 0xffffff] as [THREE.BufferGeometry, number])]), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })),
      // A low mound of fallen leaves. 20 tris.
      leaves: inst(new THREE.IcosahedronGeometry(0.08, 0).scale(1.4, 0.3, 1.05), new THREE.MeshLambertMaterial({ color: 0xffffff })),
      // A hydrangea bush: green leaves under three flower heads. 80 tris.
      // Phase 6 polish: a roller shutter down over an empty shop's front (one tile wide, scaled to the
      // frontage), grey with darker slats. 48 tris.
      shutter: inst(mergeColoured([[new THREE.BoxGeometry(1, 0.27, 0.02).translate(0, 0.135, 0), 0xa8acb2], ...[0.05, 0.11, 0.17, 0.23].map((y) => [new THREE.BoxGeometry(0.98, 0.012, 0.006).translate(0, y, 0.012), 0x6a6e76] as [THREE.BufferGeometry, number])]), new THREE.MeshLambertMaterial({ vertexColors: true })),
      // A chain shop's sign board above the door, in the brand's colour with a pale band. 24 tris.
      chainSign: inst(mergeColoured([[new THREE.BoxGeometry(0.28, 0.075, 0.02).translate(0, 0.4, 0), 0xffffff], [new THREE.BoxGeometry(0.28, 0.012, 0.022).translate(0, 0.43, 0), 0xf8f8f0]]), new THREE.MeshLambertMaterial({ vertexColors: true })),
      // Final batch: three raised vegetable beds (brown frames, green tops) for a community garden. 36 tris.
      beds: inst(mergeColoured([-0.32, 0, 0.32].flatMap((x) => [[new THREE.BoxGeometry(0.24, 0.06, 0.7).translate(x, 0.03, 0), 0x8a5a34], [new THREE.BoxGeometry(0.2, 0.02, 0.64).translate(x, 0.065, 0), 0x5aa040]] as [THREE.BufferGeometry, number][])), new THREE.MeshLambertMaterial({ vertexColors: true })),
      // Rooftop solar: a dark blue panel with a light frame line, tilted to the sun. 24 tris.
      solar: inst(mergeColoured([[new THREE.BoxGeometry(0.5, 0.015, 0.34).rotateX(-0.35).translate(0, 0.05, 0), 0x1e3a6e], [new THREE.BoxGeometry(0.5, 0.017, 0.01).rotateX(-0.35).translate(0, 0.05, 0), 0xc8d0dc]]), new THREE.MeshLambertMaterial({ vertexColors: true })),
      // A small roof piece for a renovation (chimney, water heater, skylight, insulation trim), tinted. 12 tris.
      reno: inst(new THREE.BoxGeometry(0.1, 0.14, 0.1).translate(0, 0.07, 0), new THREE.MeshLambertMaterial({ color: 0xffffff })),
      hydrangea: inst(mergeColoured([[new THREE.IcosahedronGeometry(0.06, 0).scale(1.4, 0.7, 1.2).translate(0, 0.04, 0), 0x8ab08a], ...([[-0.04, 0.09, 0.0], [0.045, 0.085, 0.02], [0.0, 0.11, -0.03]] as const).map(([x, y, z]) => [new THREE.IcosahedronGeometry(0.045, 0).translate(x, y, z), 0xffffff] as [THREE.BufferGeometry, number])]), new THREE.MeshLambertMaterial({ vertexColors: true })),
    };
    this.neon = inst(new THREE.BoxGeometry(0.035, 0.32, 0.12).translate(0, 0.16, 0), hoursBasicMaterial({ color: 0x000000, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.neonHours = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.neon.geometry.setAttribute("aHours", this.neonHours);
    const mark = (g: THREE.BufferGeometry, c: number) => inst(g, new THREE.MeshBasicMaterial({ color: c }));
    this.markers = {
      fire: mark(new THREE.ConeGeometry(0.2, 0.55, 6).translate(0, 0.1, 0), hex(TROUBLE_COLOURS.fire)),
      water: mark(merge([new THREE.SphereGeometry(0.18, 10, 8), new THREE.ConeGeometry(0.13, 0.26, 10).translate(0, 0.25, 0)]), hex(TROUBLE_COLOURS.water)),
      powerCut: mark(new THREE.OctahedronGeometry(0.22).scale(0.7, 1.6, 0.7), hex(TROUBLE_COLOURS.powerCut)),
    };
    this.group.add(this.signs, this.neon, ...Object.values(this.decor), ...Object.values(this.markers));
  }

  /** Markers for troubles: x, z, height of the roof, kind. */
  setTroubles(list: { x: number; z: number; y: number; kind: string }[]): void {
    const key = list.map((t) => `${t.x},${t.z},${t.kind}`).join("|");
    if (key === this.markerKey) return;
    this.markerKey = key;
    const m = new THREE.Matrix4();
    const n = { fire: 0, water: 0, powerCut: 0 };
    for (const t of list) {
      const k = t.kind === "fire" ? "fire" : t.kind === "powerCut" ? "powerCut" : "water";
      m.makeTranslation(t.x, t.y + 0.7, t.z);
      this.markers[k].setMatrixAt(n[k]++, m);
    }
    for (const k of ["fire", "water", "powerCut"] as const) {
      const mk = this.markers[k];
      mk.count = n[k];
      mk.visible = n[k] > 0;
      mk.instanceMatrix.needsUpdate = true;
    }
  }

  update(city: City, target: THREE.Vector3, _hour: number, day: number, dayOfYear: number, night: number, look?: DecorSeason): void {
    const styleOf = (b: Building) => DISTRICTS[city.terrain.district[city.index(Math.floor(b.x + b.w / 2), Math.floor(b.z + b.d / 2))]]?.style;
    // Signs fade in with the dusk instead of switching on at once.
    const glow = Math.min(1, Math.max(0, (night - 0.05) * 2.5));
    (this.signs.material as THREE.MeshBasicMaterial).color.setScalar(glow);
    (this.neon.material as THREE.MeshBasicMaterial).color.setScalar(glow * 1.3);
    (this.decor.lanterns.material as THREE.MeshBasicMaterial).color.setScalar(0.78 + glow * 0.6);
    const season = look?.season ?? seasonOf(dayOfYear);
    const tsuyu = look?.tsuyu ?? false, leafFall = look?.leafFall ?? false;
    // Hours fade in the shader, so the layer only rebuilds when the view moves, the day changes or the city does.
    const hoodFest = look?.hoodFestivals ?? [];
    const shops = look?.shops;
    const gardens = look?.gardens ?? [], rooftop = !!look?.rooftop, roofY = look?.roofY, renos = look?.renovations ?? [];
    const key = `${Math.round(target.x / 6)}:${Math.round(target.z / 6)}:${day}:${night > 0.05}:${city.buildingsRevision}:${city.relief.revision}:${season}:${tsuyu}:${leafFall}:${hoodFest.join(",")}:${shops?.rev ?? 0}:${gardens.join(",")}:${rooftop}:${renos.join(",")}`;
    if (key === this.key) return;
    this.key = key;
    const events = eventsOn(dayOfYear).map((e) => e.id);
    const { month, day: md } = monthDay(dayOfYear);
    const theme: Decor | null = events.includes("newYear") ? "kadomatsu" : events.includes("halloween") ? "pumpkin" : events.includes("christmasMarket") ? "wreath" : month === 7 && md <= 7 ? "tanabata" : null;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const v = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    const c = new THREE.Color();
    const counts = Object.fromEntries(DECORS.map((k) => [k, 0])) as Record<Decor, number>;
    const front2 = SHOPFRONT_COLOURS[tsuyu ? "tsuyu" : season];
    const lanternEvent = events.find((e) => LANTERN_EVENTS[e]);
    const lanternCols = lanternEvent ? LANTERN_EVENTS[lanternEvent]! : null;
    const tint = (kind: Decor, hex: number) => this.decor[kind].setColorAt(counts[kind] - 1, c.set(hex));
    let ns = 0;
    let nn = 0;
    const NEON = [0xff4fa8, 0x4fe0ff, 0xb6ff5a, 0xffb43a, 0xa98bff];
    const front = (b: Building, off: number): [number, number, number] => {
      // rot 0 faces +z (south), 1 +x, 2 -z, 3 -x.
      const cx = b.x + b.w / 2, cz = b.z + b.d / 2;
      const dirs: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];
      const [dx, dz] = dirs[b.rot & 3];
      const half = (dz !== 0 ? b.d : b.w) / 2 + off;
      return [cx + dx * half, cz + dz * half, Math.atan2(dx, dz)];
    };
    const sc = new THREE.Vector3();
    const put = (kind: Decor, x: number, z: number, yaw: number, sx = 1) => {
      if (counts[kind] >= MAX) return;
      m.compose(v.set(x, 0.02 + city.surfaceY(x, z), z), q.setFromAxisAngle(up, yaw), sx === 1 ? one : sc.set(sx, 1, 1));
      this.decor[kind].setMatrixAt(counts[kind]++, m);
    };
    for (const b of city.buildings.values()) {
      const bx = b.x + b.w / 2, bz = b.z + b.d / 2;
      if (Math.abs(bx - target.x) > DECOR_RANGE || Math.abs(bz - target.z) > DECOR_RANGE) continue;
      const near = Math.abs(bx - target.x) <= RANGE && Math.abs(bz - target.z) <= RANGE;
      const close = Math.abs(bx - target.x) <= SMALL_RANGE && Math.abs(bz - target.z) <= SMALL_RANGE;
      const cat = CATALOG[b.kind].category;
      // An empty shop has its shutter down: no lit sign, no noren, flags or lanterns.
      const vacant = cat === "shops" && !!shops?.vacant(b.id);
      if (vacant) {
        if (near) {
          const [x, z, yaw] = front(b, 0.015);
          put("shutter", x, z, yaw, Math.max(0.5, (b.rot % 2 ? b.d : b.w) - 0.16));
        }
        continue;
      }
      // A community garden's beds in each park of its district; solar panels on house roofs.
      if (close && gardens.length && (b.kind === "park" || b.kind === "plaza") && gardens.includes(city.terrain.district[city.index(Math.floor(bx), Math.floor(bz))])) put("beds", b.x + b.w / 2 - 0.45, b.z + b.d / 2 + 0.35, 0);
      if (close && rooftop && roofY && (b.kind === "house" || b.kind === "myhouse") && counts.solar < MAX) {
        m.compose(v.set(bx, roofY(Math.floor(bx), Math.floor(bz)) + 0.01, bz), q.setFromAxisAngle(up, b.rot * Math.PI / 2), one);
        this.decor.solar.setMatrixAt(counts.solar++, m);
      }
      // Renovations on your own house: kitchen chimney, bath water heater, studio skylight, insulation trim,
      // and the solar renovation's panel.
      if (near && b.kind === "myhouse" && renos.length && roofY) {
        const ry = roofY(Math.floor(bx), Math.floor(bz)) + 0.005;
        const spots: Record<string, [number, number, number, number]> = { kitchen: [-0.3, -0.25, 0xa0483a, 1.4], bath: [0.3, -0.25, 0xd8e8f0, 1], studio: [0, 0.3, 0xf4e8a0, 0.5], insulation: [0.3, 0.3, 0xf0f0ea, 0.4] };
        for (const r of renos) {
          if (r === "solar") {
            if (counts.solar >= MAX) continue;
            m.compose(v.set(bx - 0.15, ry + 0.01, bz), q.setFromAxisAngle(up, b.rot * Math.PI / 2), one);
            this.decor.solar.setMatrixAt(counts.solar++, m);
            continue;
          }
          const sp = spots[r];
          if (!sp || counts.reno >= MAX) continue;
          m.compose(v.set(bx + sp[0] * b.w * 0.5, ry, bz + sp[1] * b.d * 0.5), q.setFromAxisAngle(up, 0), sc.set(1, sp[3], 1));
          this.decor.reno.setMatrixAt(counts.reno++, m);
          this.decor.reno.setColorAt(counts.reno - 1, c.set(sp[2]));
        }
      }
      if (close && cat === "shops" && shops) {
        const brand = shops.chain(b.id, b.kind);
        if (brand !== null) {
          const [x, z, yaw] = front(b, 0.03);
          put("chainSign", x, z, yaw);
          tint("chainSign", CHAIN_COLOURS[brand % CHAIN_COLOURS.length]);
        }
      }
      if (near && night > 0.05 && hasHours(b.kind) && SIGN_COLOURS[b.kind] && ns < MAX) {
        const hc = hoursCode(b.kind, b.id, b.x, b.z);
        const [x, z, yaw] = front(b, 0.03);
        m.compose(v.set(x, (b.kind === "office" ? 0.55 : 0.36) + city.levelY(b.x, b.z), z), q.setFromAxisAngle(up, yaw), one);
        this.signs.setMatrixAt(ns, m);
        this.signs.setColorAt(ns, c.set(SIGN_COLOURS[b.kind]!));
        this.signHours.setXYZ(ns, hc[0], hc[1], hc[2]);
        ns++;
        const style = styleOf(b);
        if (cat === "shops" && (style === "downtown" || style === "market") && nn < MAX) {
          // A blade sign standing out from the corner of the shop front, one colour per shop.
          const side = hash2(b.x, b.z, 815) < 0.5 ? -1 : 1;
          const half = (b.rot % 2 ? b.d : b.w) / 2 - 0.06;
          const ox = Math.cos(yaw) * half * side, oz = -Math.sin(yaw) * half * side;
          m.compose(v.set(x + ox, 0.42 + city.levelY(b.x, b.z), z + oz), q.setFromAxisAngle(up, yaw), one);
          this.neon.setMatrixAt(nn, m);
          this.neon.setColorAt(nn, c.set(NEON[Math.floor(hash2(b.z, b.x, 816) * NEON.length)]));
          this.neonHours.setXYZ(nn, hc[0], hc[1], hc[2]);
          nn++;
        }
      }
      if (theme === "tanabata" && cat === "shops") {
        const [x, z, yaw] = front(b, 0.12);
        put("tanabata", x + 0.3, z, yaw);
      } else if (theme && theme !== "tanabata" && (b.kind === "house" || b.kind === "myhouse" || cat === "shops") && hash2(b.x, b.z, 811) < 0.7) {
        const [x, z, yaw] = front(b, 0.08);
        if (theme === "kadomatsu") {
          put("kadomatsu", x - 0.22 * Math.cos(yaw), z + 0.22 * Math.sin(yaw), yaw);
          put("kadomatsu", x + 0.22 * Math.cos(yaw), z - 0.22 * Math.sin(yaw), yaw);
        } else put(theme, x, z, yaw);
      }
      if (season === "winter" && (b.kind === "park" || b.kind === "plaza") && hash2(b.x, b.z, 812) < 0.8) put("snowman", b.x + 0.5, b.z + 0.5, hash2(b.x, b.z, 813) * 6);
      // Phase 5, AD: seasonal shop fronts near the view.
      if (close && cat === "shops") {
        const [x, z, yaw] = front(b, 0.03);
        put("noren", x, z, yaw);
        tint("noren", front2.noren);
        if (hash2(b.x, b.z, 830) < (season === "winter" && !tsuyu ? 0.3 : 0.5)) {
          const along = (b.rot % 2 ? b.d : b.w) / 2 - 0.12;
          const [fx, fz] = front(b, 0.14);
          put("nobori", fx + Math.cos(yaw) * along, fz - Math.sin(yaw) * along, yaw);
          tint("nobori", front2.flag);
        }
      }
      // Lantern strings over shop fronts and landmarks on festival days, one per tile of frontage.
      const localFest = hoodFest.length > 0 && cat === "shops" && hoodFest.includes(city.terrain.district[city.index(Math.floor(bx), Math.floor(bz))]);
      const cols = lanternCols ?? (localFest ? LOCAL_LANTERNS : null);
      if (cols && close && (cat === "shops" || LANDMARKS.has(b.kind)) && (lanternCols || localFest)) {
        const [x, z, yaw] = front(b, 0.1);
        const width = Math.max(1, Math.round(b.rot % 2 ? b.d : b.w));
        for (let i = 0; i < width; i++) {
          const o = i - (width - 1) / 2;
          put("lanterns", x + Math.cos(yaw) * o, z - Math.sin(yaw) * o, yaw);
          tint("lanterns", cols[(i + Math.floor(hash2(b.x, b.z, 831) * 2)) % 2]);
        }
      }
      // Leaf piles in parks, at shrines and temples, and by some houses; hydrangeas in the rainy season.
      const garden = b.kind === "park" || b.kind === "plaza" || b.kind === "shrine" || b.kind === "temple";
      const home = b.kind === "house" || b.kind === "myhouse";
      if (leafFall && close && (garden || (home && hash2(b.x, b.z, 832) < 0.4))) {
        const n = garden ? 3 : 1;
        for (let i = 0; i < n; i++) {
          const px = b.x + 0.15 + hash2(b.x + i, b.z, 833) * (b.w - 0.3), pz = b.z + 0.15 + hash2(b.x, b.z + i, 834) * (b.d - 0.3);
          put("leaves", home ? b.x + b.w - 0.14 : px, home ? b.z + 0.14 : pz, hash2(b.x, b.z, 835 + i) * 6);
          tint("leaves", LEAF_COLOURS[Math.floor(hash2(b.z, b.x + i, 836) * LEAF_COLOURS.length)]);
        }
      }
      if (tsuyu && close && (garden || (home && hash2(b.x, b.z, 837) < 0.55))) {
        const n = b.kind === "shrine" || b.kind === "temple" ? 4 : garden ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const [hx, hz, yaw] = front(b, 0.1);
          const side = (i % 2 ? 1 : -1) * ((b.rot % 2 ? b.d : b.w) / 2 - 0.12 - Math.floor(i / 2) * 0.16);
          put("hydrangea", hx + Math.cos(yaw) * side, hz - Math.sin(yaw) * side, yaw + i);
          tint("hydrangea", HYDRANGEA[Math.floor(hash2(b.x + i, b.z, 838) * HYDRANGEA.length)]);
        }
      }
    }
    this.signs.count = ns;
    this.signs.visible = ns > 0;
    this.neon.count = nn;
    this.neon.visible = nn > 0;
    this.neon.instanceMatrix.needsUpdate = true;
    this.neon.instanceColor!.needsUpdate = true;
    this.signHours.needsUpdate = true;
    this.neonHours.needsUpdate = true;
    this.signs.instanceMatrix.needsUpdate = true;
    this.signs.instanceColor!.needsUpdate = true;
    let nd = 0;
    for (const k of DECORS) {
      const mesh = this.decor[k];
      mesh.count = counts[k];
      mesh.visible = counts[k] > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      nd += counts[k];
    }
    this.shown = { signs: ns, decor: nd };
    this.shownBy = { ...counts };
  }
}
