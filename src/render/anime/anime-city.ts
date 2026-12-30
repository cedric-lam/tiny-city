// The real, buildable city in the anime style (phase 2, A1–A3). Reads the game state; never changes it.
//
// Buildings are merged per 32 x 32-tile chunk (the city's own chunk size), with a near (detailed, ink-outlined,
// signs) and a far (simple) version per chunk, built lazily and rebuilt only when that chunk's buildings change.
// That keeps draw calls to a few per visible chunk whatever the number of buildings.
//
// Shadows use the shared AnimeAtmosphere (round-4 two-map cross-fade, round-5 dusk hold). The shadow maps are only
// redrawn per sun step, so what they contain must not change between the two maps of a pair, or the cross-fade
// would pop. Casters therefore live on their own layer (1) as separate meshes holding the detailed geometry of every
// chunk near a "caster centre". The caster set changes only when that centre moves (CASTER_STEP tiles) or a caster
// chunk is rebuilt, and then both maps are redrawn on the same frame.
import * as THREE from "three";
import { CATALOG, type BuildingKind } from "../../game/catalog";
import type { Building } from "../../game/city";
import type { Quality } from "../../game/config";
import { DISTRICTS, type DistrictStyle } from "../../game/districts";
import { hoursCode } from "../hours-code";
import type { Game } from "../../game/game";
import { WATER_LEVEL } from "../../game/terrain";
import { QUALITY } from "../config";
import { RoadLayer } from "../road-layer";
import { buildSurroundings, buildTerrainChunks } from "../terrain-mesh";
import { TrafficLayer } from "../traffic-layer";
import { TreeLayer } from "../tree-layer";
import { AmbientLife } from "../ambient";
import { TerrainView } from "../terrain-view";
import { AnimeAtmosphere, haloGeometry, type ShadowBudget } from "./atmosphere";
import { buildAnimeModel, modelKey, setCustomLooks, type AnimeModel } from "./city-models";
import type { BuildingLook } from "../../game/content-pack";
import { CITY_SHADOWS } from "./config";
import { signMaterial } from "./signs";
import { createOutlineMaterial, createToonMaterial, toonUniforms, windUniforms } from "./toon";
import { WeatherFx } from "./weather-fx";

/** Building chunk size in tiles (finer than the city's 32 so LOD and culling are tighter). */
const CHUNK = 16;
/** Shadow casters: every chunk touching this radius around the caster centre, beyond the shadow area's own reach
 *  (its corner, extent x 1.42). The margin covers the centre's step, the shadow re-centre and long dusk shadows. */
const CASTER_MARGIN = 18;
/** The caster centre follows the camera target in steps of this many tiles. */
const CASTER_STEP = 10;
/** Milliseconds per frame spent building chunk geometry at most (one chunk always goes through). */
const BUILD_BUDGET_MS = 6;
/** Detailed chunks only this close to the camera (tiles, to the chunk edge); further out the simple version. */
const NEAR_DISTANCE: Record<Quality, number> = { low: 22, balanced: 34, high: 70 };
/** Extra distance (tiles) within which detailed chunks are built before they are needed. */
const PREFETCH = 24;
/** Tiles beyond the near distance a detailed group keeps its detail. */
const HYSTERESIS = 8;
/** Far groups beyond this (tiles, past the outline fade end and deep in the haze) get no ink outline. */
const OUTLINE_CULL = 230;
/**
 * Phase 5, AG. The outline shader is thinnest (35 % of its width) from about 160 tiles away (OUTLINE.fadeStart +
 * 0.65 × the fade span). At Balanced (pixel ratio at most 1.25) that is 1.1 × 1.25 × 0.35 ≈ 0.48 px, so a far group
 * whose nearest point is past 170 only has sub-half-pixel outlines and their pass is skipped. High (pixel ratio 2,
 * 0.77 px there) keeps the phase 4 distance.
 */
const OUTLINE_CULL_BY_QUALITY: Record<Quality, number> = { low: 0, balanced: 170, high: OUTLINE_CULL };
/** Seconds between checks of the building list while the city changes (auto-grow). */
const SYNC_INTERVAL = 0.3;

/** A model's arrays, ready to be copied into chunk buffers. */
interface Packed {
  pos: Float32Array; nor: Float32Array; col: Float32Array; glow: Float32Array; idx: ArrayLike<number>;
  oPos: Float32Array | null; oNor: Float32Array | null; oIdx: ArrayLike<number> | null;
  sPos: Float32Array | null; sUv: Float32Array | null; sIdx: ArrayLike<number> | null;
  glows: number[];
}

function pack(m: AnimeModel): Packed {
  const a = (g: THREE.BufferGeometry, n: string) => g.getAttribute(n).array as Float32Array;
  return {
    pos: a(m.body, "position"), nor: a(m.body, "normal"), col: a(m.body, "color"), glow: a(m.body, "aGlow"), idx: m.body.getIndex()!.array,
    oPos: m.outline ? a(m.outline, "position") : null, oNor: m.outline ? a(m.outline, "aOutline") : null, oIdx: m.outline ? m.outline.getIndex()!.array : null,
    sPos: m.signs ? a(m.signs, "position") : null, sUv: m.signs ? a(m.signs, "uv") : null, sIdx: m.signs ? m.signs.getIndex()!.array : null,
    glows: m.glows,
  };
}

/** Rotate (x, z) by quarter turns (+z towards +x, as Shape.add and the building layer). */
function turn(x: number, z: number, rot: number): [number, number] {
  switch (rot & 3) {
    case 1: return [z, -x];
    case 2: return [-x, -z];
    case 3: return [-z, x];
    default: return [x, z];
  }
}

interface Placed { model: Packed; x: number; y: number; z: number; rot: number; hours: [number, number, number] }

/** Quarter-turn rotation as (c, s): x' = c x + s z, z' = c z - s x (the same turns as `turn`, without arrays). */
const ROT_C = [1, 0, -1, 0], ROT_S = [0, 1, 0, -1];

/** Copy positions (and optionally normals) of one model into chunk arrays, turned and moved; phase 4, O: no
 *  allocation per vertex (the old code made two small arrays per vertex). */
function place(src: Float32Array, dst: Float32Array, at: number, it: Placed, offset: boolean): void {
  const c = ROT_C[it.rot & 3], s = ROT_S[it.rot & 3];
  const ox = offset ? it.x : 0, oy = offset ? it.y : 0, oz = offset ? it.z : 0;
  for (let k = 0, o = at * 3; k < src.length; k += 3, o += 3) {
    const x = src[k], z = src[k + 2];
    dst[o] = c * x + s * z + ox;
    dst[o + 1] = src[k + 1] + oy;
    dst[o + 2] = c * z - s * x + oz;
  }
}

function fillHours(dst: Float32Array, at: number, n: number, h: [number, number, number]): void {
  for (let k = 0, o = at * 3; k < n; k++, o += 3) {
    dst[o] = h[0];
    dst[o + 1] = h[1];
    dst[o + 2] = h[2];
  }
}



/** A worn look in a chunk signature: its number and its content (a customised building can change colours). */
function lookSig(l: { look: BuildingLook; index: number } | null): string {
  if (!l) return "";
  const k = l.look;
  return `${l.index}:${k.walls}${k.roof}${k.trim}${k.floors}${k.roofStyle}${k.awning ?? ""}${k.sign ?? ""}${k.text ?? ""}`;
}

function mergeBodies(items: Placed[]): THREE.BufferGeometry {
  let nv = 0, ni = 0;
  for (const it of items) { nv += it.model.pos.length / 3; ni += it.model.idx.length; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), glow = new Float32Array(nv), hrs = new Float32Array(nv * 3);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, i = 0;
  for (const it of items) {
    const m = it.model, n = m.pos.length / 3;
    fillHours(hrs, v, n, it.hours);
    place(m.pos, pos, v, it, true);
    place(m.nor, nor, v, it, false);
    col.set(m.col, v * 3);
    glow.set(m.glow, v);
    for (let k = 0; k < m.idx.length; k++) idx[i + k] = m.idx[k] + v;
    v += n; i += m.idx.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aGlow", new THREE.BufferAttribute(glow, 1));
  g.setAttribute("aHours", new THREE.BufferAttribute(hrs, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

function mergeOutlines(items: Placed[]): THREE.BufferGeometry | null {
  let nv = 0, ni = 0;
  for (const it of items) if (it.model.oPos) { nv += it.model.oPos.length / 3; ni += it.model.oIdx!.length; }
  if (!nv) return null;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, i = 0;
  for (const it of items) {
    const m = it.model;
    if (!m.oPos) continue;
    const n = m.oPos.length / 3;
    place(m.oPos, pos, v, it, true);
    place(m.oNor!, nor, v, it, false);
    const oi = m.oIdx!;
    for (let k = 0; k < oi.length; k++) idx[i + k] = oi[k] + v;
    v += n; i += oi.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aOutline", new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

function mergeSigns(items: Placed[]): THREE.BufferGeometry | null {
  let nv = 0, ni = 0;
  for (const it of items) if (it.model.sPos) { nv += it.model.sPos.length / 3; ni += it.model.sIdx!.length; }
  if (!nv) return null;
  const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), hrs = new Float32Array(nv * 3);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, i = 0;
  for (const it of items) {
    const m = it.model;
    if (!m.sPos) continue;
    const n = m.sPos.length / 3;
    fillHours(hrs, v, n, it.hours);
    place(m.sPos, pos, v, it, true);
    uv.set(m.sUv!, v * 2);
    const si = m.sIdx!;
    for (let k = 0; k < si.length; k++) idx[i + k] = si[k] + v;
    v += n; i += si.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("aHours", new THREE.BufferAttribute(hrs, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

type MeshSet = { body: THREE.Mesh; outline: THREE.Mesh | null; signs: THREE.Mesh | null; triangles: number };

/** 16 x 16 tiles: detailed version near the camera. */
interface BuildingChunk {
  centre: THREE.Vector3;
  radius: number;
  sphere: THREE.Sphere;
  /** Changes whenever the chunk's buildings change. */
  signature: string;
  items: { kind: BuildingKind; variant: number; style: DistrictStyle; x: number; y: number; z: number; rot: number; hours: [number, number, number] }[];
  near: MeshSet | null;
}

/** 32 x 32 tiles (four chunks): simple version, shadow caster and halo points, so far-away and shadow draw calls
 *  stay few. */
interface ChunkGroup {
  centre: THREE.Vector3;
  radius: number;
  sphere: THREE.Sphere;
  children: BuildingChunk[];
  signature: string;
  far: MeshSet | null;
  caster: THREE.Mesh | null;
  /** aHours per halo point (three numbers each). */
  glowHours: number[];
  glows: number[];
  /** Shown detailed last frame (LOD hysteresis). */
  wasNear: boolean;
  /** This group's sign quads in the city-wide sign mesh (start index, count), when shown far. */
  signRange: [number, number];
}

/** Anime water: hazy sky-coloured surface with a soft depth tint (no reflection pass). */
function createWater(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { uDeep: { value: new THREE.Color(0x2e6aa8) }, uSky: { value: new THREE.Color(0xa8d0ee) }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 } },
    ]),
    vertexShader: `
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `
uniform vec3 uDeep;
uniform vec3 uSky;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uTime;
varying vec3 vWorld;
#include <fog_pars_fragment>
void main() {
  vec3 v = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(v.y, 0.0), 3.0);
  // Gentle ripples: two slow sine fields, only used to break up the sun glint.
  float rip = sin(vWorld.x * 1.7 + uTime * 0.6) * sin(vWorld.z * 1.3 - uTime * 0.5);
  vec3 col = mix(uDeep, uSky, 0.35 + fres * 0.55);
  vec3 h = normalize(v + uSunDir);
  float glint = pow(max(h.y + rip * 0.02, 0.0), 180.0);
  col += uSun * glint * 0.8;
  gl_FragColor = vec4(col, 0.92);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
}

export class AnimeCity {
  readonly scene = new THREE.Scene();
  readonly atmosphere: AnimeAtmosphere;
  private toon = createToonMaterial();
  /** Classic geometry (terrain, roads, trees, cars, walkers) in toon shading, colours lifted to the anime palette. */
  private toonLift = createToonMaterial({ lift: 0.28 });
  /** Trees get their own copy that bends in the wind (colour pass only). */
  private toonTrees = createToonMaterial({ lift: 0.28, sway: true });
  /** Phase 5, AD: the streets' own material (thin slushy snow, wetter after rain). */
  private toonRoads = createToonMaterial({ lift: 0.28, road: true });
  /** Birds, flags and laundry (phase 3). */
  readonly ambient: AmbientLife;
  private terrainView: TerrainView;
  private outlineMat = createOutlineMaterial();
  private signMat = signMaterial();
  private models = new Map<string, Packed>();
  private chunks: BuildingChunk[] = [];
  private groups: ChunkGroup[] = [];
  private roads: RoadLayer;
  private trees: TreeLayer;
  private traffic: TrafficLayer;
  private waterMat = createWater();
  private halos: THREE.Points;
  /** Signs of every simple (far) group in one mesh; its index lists only the groups shown far (one draw call). */
  private farSigns: THREE.Mesh;
  private farSignIndex: Uint32Array = new Uint32Array(0);
  private farSignKey = "";
  private farSignsDirty = true;
  private group = new THREE.Group();
  readonly fx = new WeatherFx();
  private casterGroup = new THREE.Group();
  private seenRevision = -1;
  private seenLooks = -1;
  private seenHouseLevel = -1;
  private syncTimer = 0;
  private casterCentre = new THREE.Vector3(1e9, 0, 1e9);
  private castersDirty = true;
  private quality: Quality = "balanced";
  private frustum = new THREE.Frustum();
  private projScreen = new THREE.Matrix4();
  exposure = 1;
  /** Last frame's numbers for the profiler. */
  readonly stats = { nearChunks: 0, farChunks: 0, built: 0, buildMs: 0, casterChunks: 0, casterTriangles: 0, shadowPasses: 0, groundChunks: 0 };
  /** The ground in chunks (phase 5, AG): chunks wholly inside the haze are not drawn. */
  private ground!: THREE.Group;
  private groundSphere = new THREE.Sphere();

  constructor(private game: Game) {
    const city = game.city;
    const size = city.size;
    this.atmosphere = new AnimeAtmosphere(this.scene, { centre: [size / 2, size / 2], ridgeScale: 1.9, fieldPlain: false, casterLayer: 1 });
    this.atmosphere.outlines.push(this.outlineMat);
    this.atmosphere.onCasters = (on) => {
      this.casterGroup.visible = on;
    };
    const terrain = buildTerrainChunks(city.terrain, this.toonLift);
    terrain.name = "ground";
    this.ground = terrain;
    const around = buildSurroundings(city.terrain, this.toonLift);
    around.receiveShadow = true;
    this.scene.add(terrain, around);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), this.waterMat);
    water.position.set(size / 2, WATER_LEVEL, size / 2);
    water.renderOrder = 1;
    this.scene.add(water);
    this.terrainView = new TerrainView(city, terrain, this.toonLift, this.waterMat);
    this.scene.add(this.terrainView.ponds, this.terrainView.hills);
    this.roads = new RoadLayer(city, this.toonRoads);
    this.trees = new TreeLayer(city, this.toonTrees);
    this.ambient = new AmbientLife(city, this.toonLift);
    const roofs = new Map<string, number>();
    this.ambient.heightOf = (b) => {
      const style = DISTRICTS[city.terrain.district[city.index(Math.floor(b.x + b.w / 2), Math.floor(b.z + b.d / 2))]]?.style ?? "suburb";
      const key = modelKey(b.kind, b.variant, style);
      let h = roofs.get(key);
      if (h === undefined) {
        const pos = this.model(b.kind, b.variant, style, false).pos;
        h = 0;
        for (let i = 1; i < pos.length; i += 3) h = Math.max(h, pos[i]);
        roofs.set(key, h);
      }
      return h;
    };
    this.traffic = new TrafficLayer(this.toonLift);
    this.traffic.groundY = (x, z) => city.surfaceY(x, z);
    this.traffic.setShadows(false);
    this.scene.add(this.roads.group, this.trees.group, this.traffic.group, this.group, this.casterGroup, this.ambient.group);
    this.halos = new THREE.Points(new THREE.BufferGeometry(), this.atmosphere.haloMaterial);
    this.halos.frustumCulled = false;
    this.halos.renderOrder = 4;
    this.farSigns = new THREE.Mesh(new THREE.BufferGeometry(), this.signMat);
    this.farSigns.frustumCulled = false;
    this.scene.add(this.halos, this.fx.group, this.farSigns);

    const per = Math.ceil(size / CHUNK);
    const sphereOf = (c: THREE.Vector3, r: number) => new THREE.Sphere(c, r + 4);
    for (let cz = 0; cz < per; cz++) {
      for (let cx = 0; cx < per; cx++) {
        const centre = new THREE.Vector3((cx + 0.5) * CHUNK, 2, (cz + 0.5) * CHUNK);
        const radius = CHUNK * 0.72 + 2;
        this.chunks.push({ centre, radius, sphere: sphereOf(centre, radius), signature: "", items: [], near: null });
      }
    }
    const gper = Math.ceil(per / 2);
    for (let gz = 0; gz < gper; gz++) {
      for (let gx = 0; gx < gper; gx++) {
        const children: BuildingChunk[] = [];
        for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const cx = gx * 2 + dx, cz = gz * 2 + dz;
          if (cx < per && cz < per) children.push(this.chunks[cz * per + cx]);
        }
        const centre = new THREE.Vector3((gx + 0.5) * CHUNK * 2, 2, (gz + 0.5) * CHUNK * 2);
        const radius = CHUNK * 1.42 + 2;
        this.groups.push({ centre, radius, sphere: sphereOf(centre, radius), children, signature: "", far: null, caster: null, glows: [], glowHours: [], wasNear: false, signRange: [0, 0] });
      }
    }
  }

  setQuality(q: Quality): void {
    this.quality = q;
    this.atmosphere.setShadowBudget(CITY_SHADOWS[q] as ShadowBudget | null);
    this.traffic.carRange = QUALITY[q].carRange;
    this.traffic.walkerRange = QUALITY[q].walkerRange;
    this.roads.props.distance = QUALITY[q].propRange;
    this.trees.forceRefresh();
    this.castersDirty = true;
  }

  setDayShadows(on: boolean): void {
    this.atmosphere.setDayShadows(on);
  }

  private model(kind: BuildingKind, variant: number, style: DistrictStyle, detail: boolean): Packed {
    const key = `${modelKey(kind, variant, style)}:${detail ? "n" : "f"}`;
    let m = this.models.get(key);
    if (!m) this.models.set(key, (m = pack(buildAnimeModel(kind, variant, style, detail))));
    return m;
  }

  /** Re-bucket the buildings into chunks; chunks whose contents changed drop their meshes. */
  private syncBuildings(): void {
    const city = this.game.city;
    const per = Math.ceil(city.size / CHUNK);
    const lists: Building[][] = this.chunks.map(() => []);
    for (const b of city.buildings.values()) {
      const cx = Math.min(per - 1, Math.floor((b.x + b.w / 2) / CHUNK));
      const cz = Math.min(per - 1, Math.floor((b.z + b.d / 2) / CHUNK));
      lists[cz * per + cx].push(b);
    }
    let changed = false;
    this.chunks.forEach((ch, i) => {
      const list = lists[i];
      list.sort((a, b) => a.id - b.id);
      const level = city.myHouseLevel;
      const looks = this.game.creator;
      const sig = list.map((b) => `${b.id}.${b.kind}.${b.x}.${b.z}.${b.rot}.${b.variant}.${city.relief.level(b.x, b.z)}${b.kind === "myhouse" ? "." + level : ""}${looks.any ? "." + lookSig(looks.lookFor(b)) : ""}`).join("|");
      if (sig === ch.signature) return;
      ch.signature = sig;
      ch.items = list.map((b) => {
        const t = city.terrain.district[city.index(Math.floor(b.x + b.w / 2), Math.floor(b.z + b.d / 2))];
        const style = DISTRICTS[t]?.style ?? "suburb";
        const custom = looks.any ? looks.lookFor(b) : null;
        const variant = custom ? 1000 + custom.index : b.kind === "myhouse" ? level : b.variant % Math.max(1, CATALOG[b.kind].variants);
        return { kind: b.kind, variant, style, x: b.x + b.w / 2, y: city.levelY(b.x, b.z), z: b.z + b.d / 2, rot: b.rot, hours: hoursCode(b.kind, b.id, b.x, b.z) };
      });
      this.dropSet(ch.near);
      ch.near = null;
      changed = true;
    });
    for (const g of this.groups) {
      const sig = g.children.map((c) => c.signature).join("/");
      if (sig === g.signature) continue;
      g.signature = sig;
      this.dropSet(g.far);
      g.far = null;
      this.farSignsDirty = true;
      if (g.caster) g.caster.parent?.remove(g.caster);
      g.caster = null;
      g.glows = [];
      g.glowHours = [];
    }
    // Simple versions of every changed group straight away (a few ms each), so nothing pops in piece by piece
    // while the camera looks on; detailed versions follow lazily and swap in a whole group at a time.
    for (const g of this.groups) if (!g.far && g.children.some((c) => c.items.length)) this.buildFar(g);
    if (changed) {
      this.castersDirty = true;
      this.rebuildHalos();
      this.rebuildHalosLater = false;
    }
  }

  private dropSet(set: MeshSet | null): void {
    if (!set) return;
    for (const m of [set.body, set.outline, set.signs]) {
      if (!m) continue;
      m.parent?.remove(m);
      m.geometry.dispose();
    }
  }

  private placed(chunks: BuildingChunk[], detail: boolean): Placed[] {
    const out: Placed[] = [];
    for (const ch of chunks) for (const it of ch.items) out.push({ model: this.model(it.kind, it.variant, it.style, detail), x: it.x, y: it.y, z: it.z, rot: it.rot, hours: it.hours });
    return out;
  }

  private buildSet(items: Placed[]): NonNullable<BuildingChunk["near"]> {
    const bodyGeo = mergeBodies(items);
    const body = new THREE.Mesh(bodyGeo, this.toon);
    body.receiveShadow = true;
    const og = mergeOutlines(items);
    const outline = og ? new THREE.Mesh(og, this.outlineMat) : null;
    if (outline) outline.renderOrder = 1;
    const sg = mergeSigns(items);
    const signs = sg ? new THREE.Mesh(sg, this.signMat) : null;
    return { body, outline, signs, triangles: (bodyGeo.index!.count + (og?.index?.count ?? 0)) / 3 };
  }

  private buildNear(ch: BuildingChunk): void {
    ch.near = this.buildSet(this.placed([ch], true));
  }

  /** The simple version of a group, and its halo points (from the simple models, so they do not change with LOD). */
  private buildFar(g: ChunkGroup): void {
    const items = this.placed(g.children, false);
    g.far = this.buildSet(items);
    const glows: number[] = [];
    const hours: number[] = [];
    for (const it of items) {
      const gl = it.model.glows;
      for (let i = 0; i < gl.length; i += 5) {
        const [x, z] = turn(gl[i], gl[i + 2], it.rot);
        glows.push(x + it.x, gl[i + 1] + it.y, z + it.z, gl[i + 3], gl[i + 4]);
        hours.push(...it.hours);
      }
    }
    g.glows = glows;
    g.glowHours = hours;
    this.rebuildHalosLater = true;
    this.farSignsDirty = true;
  }

  /** Rebuild the city-wide far-sign geometry from every group's simple signs. */
  private rebuildFarSigns(): void {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], hrs: number[] = [];
    for (const g of this.groups) {
      const sg = g.far?.signs?.geometry;
      const start = idx.length;
      if (sg) {
        const base = pos.length / 3;
        const p = sg.getAttribute("position").array as Float32Array, u = sg.getAttribute("uv").array as Float32Array, ix = sg.getIndex()!.array;
        const hh = sg.getAttribute("aHours")?.array as Float32Array | undefined;
        for (let i = 0; i < p.length; i++) pos.push(p[i]);
        for (let i = 0; i < u.length; i++) uv.push(u[i]);
        if (hh) for (let i = 0; i < hh.length; i++) hrs.push(hh[i]);
        else for (let i = 0; i < p.length; i++) hrs.push(0);
        for (let i = 0; i < ix.length; i++) idx.push(ix[i] + base);
      }
      g.signRange = [start, idx.length - start];
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute("aHours", new THREE.Float32BufferAttribute(hrs, 3));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx.length), 1));
    this.farSigns.geometry.dispose();
    this.farSigns.geometry = geo;
    this.farSignIndex = Uint32Array.from(idx);
    this.farSignKey = "";
    this.farSignsDirty = false;
  }

  /** Point the far-sign index at the groups shown far and near enough to read (only when that set changes). */
  private selectFarSigns(shown: ChunkGroup[]): void {
    const key = shown.map((g) => this.groups.indexOf(g)).join(",");
    if (key === this.farSignKey) return;
    this.farSignKey = key;
    const index = this.farSigns.geometry.getIndex() as THREE.BufferAttribute;
    const arr = index.array as Uint32Array;
    let n = 0;
    for (const g of shown) {
      const [a, c] = g.signRange;
      arr.set(this.farSignIndex.subarray(a, a + c), n);
      n += c;
    }
    index.needsUpdate = true;
    this.farSigns.geometry.setDrawRange(0, n);
  }

  private rebuildHalos(): void {
    const all: number[] = [];
    const hours: number[] = [];
    for (const g of this.groups) {
      for (const v of g.glows) all.push(v);
      for (const v of g.glowHours) hours.push(v);
    }
    this.halos.geometry.dispose();
    this.halos.geometry = haloGeometry(all, hours);
  }

  /** Decide the caster chunks around the caster centre; give each a layer-1 mesh with its simple geometry (the
   *  same silhouettes; small details cast hardly any shadow and would triple the shadow pass). */
  private updateCasters(target: THREE.Vector3, deadline: number): void {
    const moved = Math.hypot(target.x - this.casterCentre.x, target.z - this.casterCentre.z) > CASTER_STEP;
    if (!moved && !this.castersDirty) return;
    if (moved) this.casterCentre.set(Math.round(target.x), 0, Math.round(target.z));
    this.castersDirty = false;
    let tris = 0, count = 0, missing = false;
    const budget = CITY_SHADOWS[this.quality];
    for (const g of this.groups) {
      const half = CHUNK;
      const dx = Math.max(Math.abs(this.casterCentre.x - g.centre.x) - half, 0);
      const dz = Math.max(Math.abs(this.casterCentre.z - g.centre.z) - half, 0);
      const hasItems = g.children.some((c) => c.items.length > 0);
      const want = !!budget && hasItems && Math.hypot(dx, dz) < budget.extent * 1.42 + CASTER_MARGIN;
      if (want && !g.far) {
        if (performance.now() > deadline && missing) { this.castersDirty = true; continue; }
        this.buildFar(g);
        missing = true;
      }
      if (want && g.far) {
        if (!g.caster) {
          // Solid parts only (the outline geometry): window panes, lot plates and other flat parts lie on walls
          // or the ground and cast nothing visible, but were half of the shadow pass.
          g.caster = new THREE.Mesh(g.far.outline?.geometry ?? g.far.body.geometry, this.toon);
          g.caster.castShadow = true;
          g.caster.layers.set(1);
          this.casterGroup.add(g.caster);
        }
        tris += (g.far.outline?.geometry ?? g.far.body.geometry).index!.count / 3;
        count++;
      } else if (g.caster) {
        this.casterGroup.remove(g.caster);
        g.caster = null;
      }
    }
    this.stats.casterChunks = count;
    this.stats.casterTriangles = tris;
    // The casters changed: both maps must be redrawn together (never one old, one new).
    this.atmosphere.invalidateShadows();
  }
  private rebuildHalosLater = false;

  update(dt: number, camera: THREE.PerspectiveCamera, target: THREE.Vector3, renderer: THREE.WebGLRenderer): void {
    const game = this.game;
    const t0 = performance.now();
    this.syncTimer -= dt;
    // Pack building looks (phase 4, Y1): new looks rebuild their models; painted buildings resync their chunks.
    if (game.creator.revision !== this.seenLooks) {
      this.seenLooks = game.creator.revision;
      setCustomLooks(game.creator.allLooks());
      for (const k of [...this.models.keys()]) if (/^[a-z_]+:1\d{3}:/.test(k)) this.models.delete(k);
      this.seenRevision = -1;
      this.syncTimer = 0;
    }
    if ((game.city.buildingsRevision !== this.seenRevision || game.city.myHouseLevel !== this.seenHouseLevel) && this.syncTimer <= 0) {
      this.seenRevision = game.city.buildingsRevision;
      this.seenHouseLevel = game.city.myHouseLevel;
      this.syncTimer = SYNC_INTERVAL;
      this.syncBuildings();
    }
    const deadline = t0 + BUILD_BUDGET_MS;
    this.updateCasters(target, deadline);

    // Chunk LOD and culling.
    camera.updateMatrixWorld();
    this.projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projScreen);
    const nearDist = NEAR_DISTANCE[this.quality];
    // Low: shorter draw distance (the haze hides the cut) and no ink outlines on far groups.
    const fogFar = Math.min(this.atmosphere.light.fogFar || 360, this.quality === "low" ? 190 : Infinity);
    // Ground chunks wholly beyond the haze would draw only fog colour over the fog-coloured sky: skip them.
    let groundN = 0;
    for (const c of this.ground.children as THREE.Mesh[]) {
      const s = c.geometry.boundingSphere;
      if (!s) continue;
      // The true haze distance (not Low's shorter building range), so no hole ever opens in visible ground.
      c.visible = camera.position.distanceTo(this.groundSphere.copy(s).center) - s.radius < (this.atmosphere.light.fogFar || 360);
      if (c.visible) groundN++;
    }
    this.stats.groundChunks = groundN;
    const farOutlines = this.quality !== "low";
    let nearN = 0, farN = 0, built = 0;
    const farSignGroups: ChunkGroup[] = [];
    const canBuild = () => built === 0 || performance.now() < deadline;
    for (const g of this.groups) {
      if (!g.children.some((c) => c.items.length)) continue;
      const gDist = Math.max(0, camera.position.distanceTo(g.centre) - g.radius);
      const gVisible = gDist < fogFar && this.frustum.intersectsSphere(g.sphere);
      // Near if any chunk of the group is close; then every chunk of the group is shown detailed.
      let anyNear = false, soonNear = false;
      for (const ch of g.children) {
        if (!ch.items.length) continue;
        const d = Math.max(0, camera.position.distanceTo(ch.centre) - ch.radius);
        // Hysteresis: a detailed group stays detailed until it is clearly further away, so it cannot flip back and
        // forth while the camera hovers at the boundary.
        if (d < nearDist + (g.wasNear ? HYSTERESIS : 0)) anyNear = true;
        if (d < nearDist + PREFETCH) soonNear = true;
      }
      // Detailed versions are built a little ahead of need, so they are ready when the camera gets there.
      if (gVisible && soonNear && !anyNear) {
        for (const ch of g.children) if (ch.items.length && !ch.near && canBuild()) { this.buildNear(ch); built++; }
      }
      const wantNear = gVisible && anyNear;
      if (gVisible && !g.far && canBuild()) {
        this.buildFar(g);
        built++;
      }
      let allNear = wantNear;
      if (wantNear) {
        for (const ch of g.children) {
          if (!ch.items.length || ch.near) continue;
          if (canBuild()) { this.buildNear(ch); built++; }
          else allNear = false;
        }
      }
      const useNear = wantNear && (allNear || !g.far);
      g.wasNear = useNear;
      for (const ch of g.children) {
        const on = useNear && gVisible && this.frustum.intersectsSphere(ch.sphere);
        this.show(ch.near?.body, on);
        this.show(ch.near?.outline ?? undefined, on);
        this.show(ch.near?.signs ?? undefined, on);
        if (on) nearN++;
      }
      const useFar = gVisible && !useNear && !!g.far;
      this.show(g.far?.body, useFar);
      // Ink outlines are drawn a fixed number of pixels wide but the shader thins them with distance; past
      // OUTLINE_CULL they are under about half a pixel, so the pass is skipped.
      this.show(g.far?.outline ?? undefined, useFar && farOutlines && gDist < OUTLINE_CULL_BY_QUALITY[this.quality]);
      if (useFar && gDist < 140) farSignGroups.push(g);
      if (useFar) farN++;
    }
    if (this.farSignsDirty) this.rebuildFarSigns();
    this.selectFarSigns(farSignGroups);
    if (this.rebuildHalosLater) {
      this.rebuildHalosLater = false;
      this.rebuildHalos();
    }
    this.stats.nearChunks = nearN;
    this.stats.farChunks = farN;
    this.stats.built = built;
    this.stats.buildMs = performance.now() - t0;

    const hour = game.clock.hour;
    // Per-building lights read this hour; a blackout night (phase 4, X) shows them as at 4:00 (all out).
    toonUniforms.uHour.value = game.gov.lightHour(hour, game.clock.day);
    this.atmosphere.lightsOut = toonUniforms.uHour.value === 4 && hour !== 4 ? 1 : 0;
    toonUniforms.uDow.value = ((game.clock.day % 7) + 7) % 7;
    const look = game.calendar.current;
    const L = this.atmosphere.update(hour, dt, camera, target, renderer, 1, look);
    // With reduced motion the drifting petals and leaves are not shown (they would hang still in the air).
    const drift = this.atmosphere.timeScale > 0 ? 1 : 0;
    this.fx.update(dt * this.atmosphere.timeScale, target, look.rain, look.snow, look.fireworks, L.fog, { petals: look.blossom * drift, leaves: look.leafFall * 0.8 * drift });
    this.stats.shadowPasses = this.atmosphere.shadowPasses;
    this.exposure = this.atmosphere.exposure;
    this.signMat.color.setScalar(0.95 + L.glow * 0.5);
    this.halos.visible = this.atmosphere.halosOn;
    const wu = this.waterMat.uniforms;
    wu.uSky.value.copy(L.skyHorizon).lerp(L.skyTop, 0.35);
    wu.uDeep.value.copy(L.skyTop).multiplyScalar(0.55).lerp(L.fog, 0.15);
    wu.uSun.value.copy(L.sun).multiplyScalar(L.sunIntensity * 0.4);
    wu.uSunDir.value.copy(this.atmosphere.sun.position).sub(this.atmosphere.sun.target.position).normalize();
    wu.uTime.value = this.atmosphere.time;
    wu.fogColor.value.copy(L.fog);
    wu.fogNear.value = L.fogNear;
    wu.fogFar.value = L.fogFar;

    // Classic layers, drawn with the toon material.
    const night = game.clock.night();
    const cfg = QUALITY[this.quality];
    this.roads.setNight(Math.max(night, L.glow * 0.8));
    this.terrainView.update(dt, game.terraform.edits);
    this.roads.sync(dt);
    this.roads.refresh(camera.position, this.frustum);
    this.roads.refreshProps(camera.position, this.frustum);
    this.trees.sync(dt);
    this.trees.refresh(camera.position, cfg.nearTrees, this.frustum, target);
    this.traffic.update(game.traffic, target, Math.max(night, L.glow * 0.7), dt, camera.position, game.transit.cars, game.ferries.boats);
    const still = this.atmosphere.timeScale === 0;
    windUniforms.uWindTime.value = this.atmosphere.time;
    windUniforms.uSway.value = still ? 0 : 0.016;
    this.ambient.reducedMotion = still;
    this.ambient.update(dt, target, hour, this.atmosphere.time);
  }

  private show(m: THREE.Mesh | undefined, on: boolean): void {
    if (!m) return;
    if (on && !m.parent) this.group.add(m);
    else if (!on && m.parent) this.group.remove(m);
  }

  get drawnCars(): number {
    return this.traffic.drawnCars;
  }

  get drawnWalkers(): number {
    return this.traffic.drawnWalkers;
  }

  /** Triangles in the detailed geometry of every chunk built so far (for the profiler). */
  get builtTriangles(): number {
    let n = 0;
    for (const ch of this.chunks) n += ch.near?.triangles ?? 0;
    for (const g of this.groups) n += g.far?.triangles ?? 0;
    return n;
  }
}
