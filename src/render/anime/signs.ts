// Shop signs with Japanese text, drawn once on a canvas atlas with the system font (no font files shipped).
// Each sign is a textured quad on a facade, a hanging board, or painted on the road.
import * as THREE from "three";
import { HOURS_GLSL, toonUniforms } from "./toon";

export interface SignStyle {
  text: string;
  bg: string;
  fg: string;
  vertical?: boolean;
  /** Transparent background (road markings). */
  clear?: boolean;
  border?: string;
}

export const SIGNS = {
  ramen: { text: "ラーメン", bg: "#d8322c", fg: "#fff6e0" },
  ramenV: { text: "らーめん", bg: "#f4e6c4", fg: "#c8241e", vertical: true },
  izakaya: { text: "居酒屋", bg: "#2a1c18", fg: "#ffd27a" },
  izakayaV: { text: "居酒屋", bg: "#f6efe0", fg: "#2a1c18", vertical: true },
  yakitori: { text: "焼き鳥", bg: "#f6efe0", fg: "#b8201a", vertical: true },
  sake: { text: "酒", bg: "#1e2a4a", fg: "#f6efe0" },
  cafe: { text: "喫茶", bg: "#6a4028", fg: "#fbe8c8" },
  cafeV: { text: "珈琲", bg: "#fbe8c8", fg: "#6a4028", vertical: true },
  bakery: { text: "パン", bg: "#fff0c8", fg: "#b05a1e" },
  books: { text: "書店", bg: "#1e3a6a", fg: "#ffffff" },
  booksV: { text: "本", bg: "#ffffff", fg: "#1e3a6a", vertical: true },
  sushi: { text: "寿司", bg: "#f8f4ea", fg: "#1a1a1a" },
  udon: { text: "うどん", bg: "#f8f4ea", fg: "#1e3a8a" },
  pharmacy: { text: "くすり", bg: "#2a7ad8", fg: "#ffffff" },
  pharmacyV: { text: "薬", bg: "#ffffff", fg: "#2a7ad8", vertical: true },
  flowers: { text: "花屋", bg: "#4aa86a", fg: "#ffffff" },
  clothes: { text: "洋服", bg: "#e86a9a", fg: "#ffffff" },
  karaoke: { text: "カラオケ", bg: "#5a2a9a", fg: "#ffe04a", vertical: true },
  konbini: { text: "まちマート", bg: "#ffffff", fg: "#1f7a46", border: "#2f8a56" },
  open24: { text: "24H", bg: "#2f6ad0", fg: "#ffffff" },
  arch: { text: "さくら通り商店街", bg: "#fff2f6", fg: "#d0406a", border: "#e86a9a" },
  station: { text: "さくら台駅", bg: "#ffffff", fg: "#1a3a7a", border: "#2a6ad0" },
  stationEn: { text: "SAKURADAI", bg: "#2a6ad0", fg: "#ffffff" },
  dept: { text: "さくら百貨店", bg: "#fff8ec", fg: "#b8203a", border: "#d8a040" },
  deptV: { text: "百貨店", bg: "#b8203a", fg: "#fff8ec", vertical: true },
  bank: { text: "さくら銀行", bg: "#ffffff", fg: "#c0305a" },
  tower: { text: "TOWER", bg: "#e8432c", fg: "#ffffff" },
  bus: { text: "バス", bg: "#2a8a4a", fg: "#ffffff" },
  stop: { text: "止まれ", bg: "#000000", fg: "#ffffff", clear: true },
  tobidashi: { text: "とびだし注意", bg: "#ffd84a", fg: "#1a1a1a", vertical: true },
  // Tenant signs in upper-floor windows (round 3).
  dentist: { text: "歯科", bg: "#ffffff", fg: "#2a8ac8" },
  eikaiwa: { text: "英会話", bg: "#f4f8ff", fg: "#d0402a" },
  salon: { text: "美容室", bg: "#fdf4f0", fg: "#8a5a6a" },
  juku: { text: "学習塾", bg: "#fffbe8", fg: "#2a5aa8" },
  fudosan: { text: "不動産", bg: "#ffffff", fg: "#2a7a4a" },
  clinic: { text: "内科", bg: "#ffffff", fg: "#3a9a6a" },
  // Full city (phase 2): shop and civic kinds the prototype did not have.
  furniture: { text: "家具", bg: "#8a5a34", fg: "#fff4e0" },
  appliance: { text: "家電", bg: "#e8402c", fg: "#ffffff" },
  supermarket: { text: "スーパー", bg: "#ffffff", fg: "#d8402c", border: "#e8a040" },
  museum: { text: "博物館", bg: "#f4efe4", fg: "#3a3a4a" },
  school: { text: "学校", bg: "#ffffff", fg: "#2a5a9a" },
} satisfies Record<string, SignStyle>;

export type SignName = keyof typeof SIGNS;
/** Phase 5, AE: slots for the words players put on customised buildings, redrawn when they change. */
export type SignKey = SignName | `custom${number}`;
export const CUSTOM_SIGN_SLOTS = 48;
const SLOT_W = 336, SLOT_H = 72;

const FONT = '"Yu Gothic UI", "Yu Gothic", "Meiryo", "Hiragino Sans", "Noto Sans JP", "Noto Sans CJK JP", sans-serif';
const ATLAS = 2048;

class Atlas {
  readonly texture: THREE.CanvasTexture;
  readonly uv = new Map<SignKey, [number, number, number, number]>();
  private g: CanvasRenderingContext2D;
  private slots: [number, number][] = [];

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = ATLAS;
    const g = canvas.getContext("2d")!;
    let x = 0;
    let y = 0;
    let rowH = 0;
    for (const [name, st] of Object.entries(SIGNS) as [SignName, SignStyle][]) {
      const chars = [...st.text];
      const w = st.vertical ? 72 : Math.max(128, Math.min(480, chars.length * 62 + 40));
      const h = st.vertical ? Math.min(400, chars.length * 66 + 30) : 80;
      if (x + w > ATLAS) {
        x = 0;
        y += rowH + 4;
        rowH = 0;
      }
      if (y + h > ATLAS) console.warn(`[signs] atlas full at ${name}`);
      this.draw(g, st, x, y, w, h);
      this.uv.set(name, [x / ATLAS, 1 - (y + h) / ATLAS, (x + w) / ATLAS, 1 - y / ATLAS]);
      x += w + 4;
      rowH = Math.max(rowH, h);
    }
    // Custom slots on the rows below the fixed signs.
    y += rowH + 8;
    x = 0;
    for (let i = 0; i < CUSTOM_SIGN_SLOTS; i++) {
      if (x + SLOT_W > ATLAS) { x = 0; y += SLOT_H + 4; }
      if (y + SLOT_H > ATLAS) break;
      this.slots.push([x, y]);
      this.uv.set(`custom${i}`, [x / ATLAS, 1 - (y + SLOT_H) / ATLAS, (x + SLOT_W) / ATLAS, 1 - y / ATLAS]);
      x += SLOT_W + 4;
    }
    this.g = g;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  /** Draw the custom words into their slots (empty slots are cleared). */
  setCustom(list: SignStyle[]): number {
    const n = Math.min(list.length, this.slots.length);
    this.slots.forEach(([x, y], i) => {
      this.g.clearRect(x, y, SLOT_W, SLOT_H);
      if (i < n) this.draw(this.g, list[i], x, y, SLOT_W, SLOT_H);
    });
    this.texture.needsUpdate = true;
    return n;
  }

  private draw(g: CanvasRenderingContext2D, st: SignStyle, x: number, y: number, w: number, h: number): void {
    if (!st.clear) {
      g.fillStyle = st.bg;
      g.fillRect(x, y, w, h);
      g.strokeStyle = st.border ?? "rgba(0,0,0,0.25)";
      g.lineWidth = 6;
      g.strokeRect(x + 3, y + 3, w - 6, h - 6);
    }
    g.fillStyle = st.fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const chars = [...st.text];
    if (st.vertical) {
      const step = (h - 24) / chars.length;
      g.font = `bold ${Math.min(56, step * 0.92)}px ${FONT}`;
      chars.forEach((c, i) => g.fillText(c, x + w / 2, y + 12 + step * (i + 0.5)));
    } else {
      let size = 56;
      g.font = `bold ${size}px ${FONT}`;
      const tw = g.measureText(st.text).width;
      if (tw > w - 24) size = (size * (w - 24)) / tw;
      g.font = `bold ${size}px ${FONT}`;
      g.fillText(st.text, x + w / 2, y + h / 2 + 2);
    }
  }
}

let atlas: Atlas | null = null;

/** A new material for sign quads (each scene tints its own by time of day). */
export function signMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ map: getAtlas().texture, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // Phase 4: at night a closed shop's sign dims and an open one glows a touch brighter, fading with the hours.
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uHour = toonUniforms.uHour;
    shader.uniforms.uDow = toonUniforms.uDow;
    shader.uniforms.uGlow = toonUniforms.uGlow;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aHours;\nuniform float uHour;\nuniform float uDow;\nvarying float vSignLit;" + HOURS_GLSL)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSignLit = tcLit(aHours, uHour, uDow);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGlow;\nvarying float vSignLit;")
      .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb *= mix(1.0, mix(0.45, 1.15, vSignLit), uGlow);");
  };
  m.customProgramCacheKey = () => "tiny-city-sign-hours";
  return m;
}
function getAtlas(): Atlas {
  return (atlas ??= new Atlas());
}

/** Phase 5, AE: the words on customised buildings, one slot each (as many as fit; returns how many). */
export function setCustomSignTexts(list: SignStyle[]): number {
  return getAtlas().setCustom(list);
}

/** Directions of the four faces in quarter-turn order: +z, +x, -z, -x (Shape.add turns +z towards +x). */
const FACE: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];

interface SignQuad {
  name: SignKey;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  face: number;
  flat: boolean;
}

/** Signs in a model's local space; `addTo` moves them with the same quarter turns as Shape.add. */
export class SignList {
  readonly items: SignQuad[] = [];

  /** A sign on a wall facing `face` (0 +z, 1 +x, 2 -z, 3 -x), centred at (x, y, z). */
  wall(name: SignKey, x: number, y: number, z: number, w: number, h: number, face = 0): this {
    this.items.push({ name, x, y, z, w, h, face, flat: false });
    return this;
  }

  /** Painted on the ground, readable for someone standing on the `face` side. */
  ground(name: SignName, x: number, z: number, w: number, h: number, face = 0): this {
    this.items.push({ name, x, y: 0.02, z, w, h, face, flat: true });
    return this;
  }

  /** Scale positions and sizes about the origin (models squeezed to a game footprint). */
  scale(sx: number, sy: number, sz: number): this {
    for (const it of this.items) {
      it.x *= sx;
      it.y = it.flat ? it.y : it.y * sy;
      it.z *= sz;
      const along = it.face % 2 === 0 ? sx : sz;
      it.w *= along;
      it.h *= it.flat ? (it.face % 2 === 0 ? sz : sx) : sy;
    }
    return this;
  }

  addTo(out: SignList, dx: number, dz: number, quarterTurns: number): void {
    const q = ((quarterTurns % 4) + 4) % 4;
    for (const it of this.items) {
      let x = it.x;
      let z = it.z;
      for (let k = 0; k < q; k++) [x, z] = [z, -x];
      out.items.push({ ...it, x: x + dx, z: z + dz, face: (it.face + q) % 4 });
    }
  }

  toMesh(): THREE.Mesh {
    return new THREE.Mesh(this.toGeometry(), signMaterial());
  }

  /** Sign quads with atlas UVs (empty geometry if there are no signs). */
  toGeometry(): THREE.BufferGeometry {
    const a = getAtlas();
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (const it of this.items) {
      const [nx, nz] = FACE[it.face];
      // Right-hand direction when looking at the sign from the front.
      const rx = nz;
      const rz = -nx;
      const uvs = a.uv.get(it.name);
      if (!uvs) continue;
      const [u0, v0, u1, v1] = uvs;
      const base = pos.length / 3;
      // Fit the sign inside the given box without stretching the text.
      const aspect = (u1 - u0) / (v1 - v0);
      let w = it.w;
      let h = it.h;
      if (w / h > aspect) w = h * aspect;
      else h = w / aspect;
      const hw = w / 2;
      const hh = h / 2;
      if (it.flat) {
        // Text top points away from the reader.
        const cx = it.x, cz = it.z, y = it.y;
        pos.push(cx - rx * hw + nx * hh, y, cz - rz * hw + nz * hh);
        pos.push(cx + rx * hw + nx * hh, y, cz + rz * hw + nz * hh);
        pos.push(cx + rx * hw - nx * hh, y, cz + rz * hw - nz * hh);
        pos.push(cx - rx * hw - nx * hh, y, cz - rz * hw - nz * hh);
      } else {
        const cx = it.x + nx * 0.006, cz = it.z + nz * 0.006;
        pos.push(cx - rx * hw, it.y - hh, cz - rz * hw);
        pos.push(cx + rx * hw, it.y - hh, cz + rz * hw);
        pos.push(cx + rx * hw, it.y + hh, cz + rz * hw);
        pos.push(cx - rx * hw, it.y + hh, cz - rz * hw);
      }
      uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }
}
