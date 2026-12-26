// Shop signs and seasonal decorations (phase 3, F4–F5), near the view target, in both looks, no shadows.
// - After dark, a lit sign board hangs at the front of every shop, café, bank and office that is open now;
//   it goes dark when the place closes (business hours, game/hours.ts).
// - Seasonal: kadomatsu by the doors at New Year, pumpkins at Halloween, wreaths over the doors for the
//   Christmas market, Tanabata bamboo with paper strips at shops in early July, snowmen in parks in winter.
import * as THREE from "three";
import { eventsOn, monthDay, seasonOf } from "../game/calendar";
import { CATALOG, type BuildingKind } from "../game/catalog";
import type { Building, City } from "../game/city";
import { hasHours } from "../game/hours";
import { hoursBasicMaterial, hoursCode } from "./hours-code";
import { DISTRICTS } from "../game/districts";
import { hash2 } from "../game/rng";

const RANGE = 70;
/** Decorations reach further than signs so their edge is far off in the default view. */
const DECOR_RANGE = 120;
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

function inst(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, MAX);
  m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
  m.frustumCulled = false;
  m.castShadow = false;
  m.count = 0;
  return m;
}

type Decor = "kadomatsu" | "pumpkin" | "wreath" | "tanabata" | "snowman";

export class DecorLayer {
  readonly group = new THREE.Group();
  private signs: THREE.InstancedMesh;
  private decor: Record<Decor, THREE.InstancedMesh>;
  private key = "";
  /** Neon blade signs on the shopping streets of Downtown and the Market Quarter (phase 4). */
  private neon: THREE.InstancedMesh;
  private signHours: THREE.InstancedBufferAttribute;
  private neonHours: THREE.InstancedBufferAttribute;
  /** Markers over buildings with a trouble (phase 3, G): orange for fire, blue for water, yellow for power. */
  private markers: THREE.InstancedMesh;
  private markerKey = "";
  /** Counts shown (for checks). */
  shown = { signs: 0, decor: 0 };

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
    };
    this.neon = inst(new THREE.BoxGeometry(0.035, 0.32, 0.12).translate(0, 0.16, 0), hoursBasicMaterial({ color: 0x000000, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.neonHours = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.neon.geometry.setAttribute("aHours", this.neonHours);
    this.markers = inst(new THREE.OctahedronGeometry(0.22).scale(1, 1.6, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.group.add(this.signs, this.neon, ...Object.values(this.decor), this.markers);
  }

  /** Markers for troubles: x, z, height of the roof, kind. */
  setTroubles(list: { x: number; z: number; y: number; kind: string }[]): void {
    const key = list.map((t) => `${t.x},${t.z},${t.kind}`).join("|");
    if (key === this.markerKey) return;
    this.markerKey = key;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    list.forEach((t, i) => {
      m.makeTranslation(t.x, t.y + 0.7, t.z);
      this.markers.setMatrixAt(i, m);
      this.markers.setColorAt(i, c.set(t.kind === "fire" ? 0xff7030 : t.kind === "powerCut" ? 0xffe040 : 0x40a8ff));
    });
    this.markers.count = list.length;
    this.markers.visible = list.length > 0;
    this.markers.instanceMatrix.needsUpdate = true;
    this.markers.instanceColor!.needsUpdate = true;
  }

  update(city: City, target: THREE.Vector3, _hour: number, day: number, dayOfYear: number, night: number): void {
    const styleOf = (b: Building) => DISTRICTS[city.terrain.district[city.index(Math.floor(b.x + b.w / 2), Math.floor(b.z + b.d / 2))]]?.style;
    // Signs fade in with the dusk instead of switching on at once.
    const glow = Math.min(1, Math.max(0, (night - 0.05) * 2.5));
    (this.signs.material as THREE.MeshBasicMaterial).color.setScalar(glow);
    (this.neon.material as THREE.MeshBasicMaterial).color.setScalar(glow * 1.3);
    // Hours fade in the shader, so the layer only rebuilds when the view moves, the day changes or the city does.
    const key = `${Math.round(target.x / 6)}:${Math.round(target.z / 6)}:${day}:${night > 0.05}:${city.buildingsRevision}:${city.relief.revision}`;
    if (key === this.key) return;
    this.key = key;
    const events = eventsOn(dayOfYear).map((e) => e.id);
    const { month, day: md } = monthDay(dayOfYear);
    const season = seasonOf(dayOfYear);
    const theme: Decor | null = events.includes("newYear") ? "kadomatsu" : events.includes("halloween") ? "pumpkin" : events.includes("christmasMarket") ? "wreath" : month === 7 && md <= 7 ? "tanabata" : null;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const v = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    const c = new THREE.Color();
    const counts: Record<Decor, number> = { kadomatsu: 0, pumpkin: 0, wreath: 0, tanabata: 0, snowman: 0 };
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
    const put = (kind: Decor, x: number, z: number, yaw: number) => {
      if (counts[kind] >= MAX) return;
      m.compose(v.set(x, 0.02 + city.surfaceY(x, z), z), q.setFromAxisAngle(up, yaw), one);
      this.decor[kind].setMatrixAt(counts[kind]++, m);
    };
    for (const b of city.buildings.values()) {
      const bx = b.x + b.w / 2, bz = b.z + b.d / 2;
      if (Math.abs(bx - target.x) > DECOR_RANGE || Math.abs(bz - target.z) > DECOR_RANGE) continue;
      const near = Math.abs(bx - target.x) <= RANGE && Math.abs(bz - target.z) <= RANGE;
      const cat = CATALOG[b.kind].category;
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
    for (const k of Object.keys(this.decor) as Decor[]) {
      const mesh = this.decor[k];
      mesh.count = counts[k];
      mesh.visible = counts[k] > 0;
      mesh.instanceMatrix.needsUpdate = true;
      nd += counts[k];
    }
    this.shown = { signs: ns, decor: nd };
  }
}
