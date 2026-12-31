// The Three.js view: scene, camera and controls, layers, lighting by time of day, picking and performance numbers.
// It reads the game state and never changes it.
import * as THREE from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import type { Quality } from "../game/config";
import type { Game } from "../game/game";
import type { BuildingKind } from "../game/catalog";
import { AnimeCity } from "./anime/anime-city";
import { AnimePreview } from "./anime/anime-preview";
import { CITY_SHADOWS, PREVIEW_CAMERA, PREVIEW_SHADOWS } from "./anime/config";
import { AdaptiveQuality, type AdaptiveReason } from "./adaptive";
import { MapOverlay } from "./overlay";
import { BuildingLayer, ModelCache } from "./building-layer";
import { CAMERA, QUALITY } from "./config";
import { createNightMaterial, nightUniforms } from "./night-material";
import { Preview } from "./preview";
import { PlayerLayer } from "./player-layer";
import { toonUniforms } from "./anime/toon";
import { ActivityLayer } from "./activity-layer";
import { FestivalLayer } from "./festival-layer";
import { TerrainView } from "./terrain-view";
import { DecorLayer } from "./decor-layer";
import { NetworkLayer } from "./network-layer";
import { BRIDGE } from "../game/city";
import { RoadLayer } from "./road-layer";
import { Sky } from "./sky";
import { buildSurroundings, buildTerrainChunks } from "./terrain-mesh";
import { TrafficLayer } from "./traffic-layer";
import { TreeLayer } from "./tree-layer";
import { TransitLinesLayer } from "./transit-lines-layer";
import { NatureLayer } from "./nature-layer";

export interface ViewState {
  target: [number, number, number];
  position: [number, number, number];
}

export interface PerfNumbers {
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  cars: number;
  walkers: number;
  /** Shadow-map passes drawn this frame (anime city: 0 on most frames, 1 on a sun step, 2 after casters change). */
  shadowPasses: number;
  /** Worst CPU frame time in the last half second. */
  worstMs: number;
  /** Render resolution multiplier from automatic quality (1 = the preset's own). */
  resolution: number;
  adaptive: boolean;
  /** Why the resolution is what it is (phase 4, O). */
  reason?: AdaptiveReason;
}

/** "anime" = the full city in the anime style (phase 2); "classic" = the original look, kept as a fallback. */
export type CityStyle = "anime" | "classic";

export class CityRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: MapControls;
  readonly models = new ModelCache();
  readonly preview: Preview;
  /** The walking player (phase 3, D1). */
  readonly playerLayer = new PlayerLayer();
  readonly activityLayer = new ActivityLayer();
  private terrainView: TerrainView;
  readonly festivalLayer = new FestivalLayer();
  readonly decorLayer = new DecorLayer();
  readonly networkLayer = new NetworkLayer(new THREE.MeshLambertMaterial());
  /** Transit lines: beams, cables, route ribbons and vehicles (phase 4, S). */
  transitLayer!: TransitLinesLayer;
  natureLayer!: NatureLayer;
  private walkSaved: { left: number; min: number; max: number; view: ViewState } | null = null;
  private sky: Sky;
  private buildings: BuildingLayer;
  private trees: TreeLayer;
  private roads: RoadLayer;
  private traffic: TrafficLayer;
  private material = createNightMaterial();
  private quality: Quality = "balanced";
  private raycaster = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private keys = new Set<string>();
  /** Held camera keys (phase 5, AF: set from Settings → Keys), as lower-case KeyboardEvent.key values. */
  heldKeys = { panUp: "w", panDown: "s", panLeft: "a", panRight: "d", turnLeft: "q", turnRight: "e", zoomIn: "=", zoomOut: "-" };
  private frustum = new THREE.Frustum();
  private projScreen = new THREE.Matrix4();
  readonly perf: PerfNumbers = { fps: 0, frameMs: 0, drawCalls: 0, triangles: 0, cars: 0, walkers: 0, shadowPasses: 0, worstMs: 0, resolution: 1, adaptive: true };
  private worstAccum = 0;
  private frames = 0;
  private fpsTime = 0;
  private cpuAccum = 0;
  /** Anime-style prototype district (art-direction gate). Built the first time it is opened. */
  private anime: AnimePreview | null = null;
  private animeDayShadows = true;
  /** Full city in the anime style. Built the first time the anime style is used. */
  private animeCity: AnimeCity | null = null;
  style: CityStyle = "anime";
  /** Automatic quality: lowers only the render resolution when the frame rate drops (phase 3). */
  readonly adaptive = new AdaptiveQuality();
  readonly overlay: MapOverlay;
  /** Accessibility: no cloud drift or water ripples, no camera glide. */
  reducedMotion = false;
  /** Accessibility: gentler fireworks. */
  reduceFlashing = false;
  previewOn = false;
  private savedView: ViewState | null = null;

  constructor(private container: HTMLElement, private game: Game) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, container.clientWidth / container.clientHeight, CAMERA.near, CAMERA.far);
    const [tx, ty, tz] = CAMERA.start.target;
    const [ox, oy, oz] = CAMERA.start.offset;
    this.camera.position.set(tx + ox, ty + oy, tz + oz);

    this.controls = new MapControls(this.camera, this.renderer.domElement);
    this.controls.target.set(tx, ty, tz);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.zoomToCursor = true;
    this.controls.minDistance = CAMERA.minDistance;
    this.controls.maxDistance = CAMERA.maxDistance;
    this.controls.minPolarAngle = CAMERA.minPolar;
    this.controls.maxPolarAngle = CAMERA.maxPolar;
    this.controls.screenSpacePanning = false;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    this.controls.update();

    const city = game.city;
    const ground = buildTerrainChunks(city.terrain, this.material);
    this.scene.add(ground);
    this.scene.add(buildSurroundings(city.terrain, this.material));
    this.sky = new Sky(this.scene);
    this.terrainView = new TerrainView(city, ground, this.material, this.sky.water.material as THREE.Material);
    this.scene.add(this.terrainView.ponds, this.terrainView.hills);
    this.roads = new RoadLayer(city, this.material);
    this.buildings = new BuildingLayer(city, this.models, this.material);
    this.trees = new TreeLayer(city, this.material);
    this.traffic = new TrafficLayer(this.material);
    this.traffic.groundY = (x, z) => city.surfaceY(x, z);
    this.preview = new Preview(this.models);
    this.preview.ground = (x, z) => city.surfaceY(x, z);
    this.preview.level = (x, z) => city.levelY(x, z);
    this.festivalLayer.ground = (x, z) => city.surfaceY(x, z);
    this.overlay = new MapOverlay(game);
    // The overlay travels with the placement ghost between the classic and anime scenes.
    this.preview.group.add(this.overlay.mesh, this.playerLayer.group, this.activityLayer.group, this.festivalLayer.group, this.decorLayer.group, this.networkLayer.group);
    this.transitLayer = new TransitLinesLayer(game, new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.preview.group.add(this.transitLayer.group);
    this.natureLayer = new NatureLayer(game);
    this.preview.group.add(this.natureLayer.group);
    this.scene.add(this.roads.group, this.buildings.group, this.trees.group, this.traffic.group, this.preview.group);
    this.setQuality("balanced");

    window.addEventListener("resize", () => this.resize());
    window.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      this.keys.add(e.key.toLowerCase());
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener("blur", () => this.keys.clear());
  }

  setQuality(q: Quality): void {
    this.quality = q;
    const cfg = QUALITY[q];
    this.applyPixelRatio();
    this.renderer.shadowMap.enabled = cfg.shadows;
    this.sky.sun.castShadow = cfg.shadows;
    this.buildings.setShadows(cfg.shadows);
    this.trees.setShadows(cfg.shadows);
    this.traffic.setShadows(cfg.shadows);
    this.traffic.carRange = cfg.carRange;
    this.traffic.walkerRange = cfg.walkerRange;
    this.roads.props.distance = cfg.propRange;
    this.buildings.forceRefresh();
    this.trees.forceRefresh();
    // Materials must recompile when shadows are switched.
    this.material.needsUpdate = true;
    if (this.previewOn) this.applyPreviewRendering();
    else if (this.style === "anime") this.applyAnimeCityRendering();
    this.resize();
  }

  setAccessibility(reducedMotion: boolean, reduceFlashing: boolean): void {
    this.reducedMotion = reducedMotion;
    this.reduceFlashing = reduceFlashing;
    this.controls.enableDamping = !reducedMotion;
  }

  /** Switch the whole city between the anime style and the classic look (fallback). The game is not touched. */
  setStyle(style: CityStyle): void {
    if (style === this.style) return;
    this.style = style;
    if (this.previewOn) return;
    if (style === "anime") this.applyAnimeCityRendering();
    else {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.scene.add(this.preview.group);
      this.setQuality(this.quality);
    }
  }

  /** The anime city scene, built on first use. */
  get anime3d(): AnimeCity {
    return (this.animeCity ??= new AnimeCity(this.game));
  }

  private applyAnimeCityRendering(): void {
    const a = this.anime3d;
    a.setDayShadows(this.animeDayShadows);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = !!CITY_SHADOWS[this.quality];
    a.setQuality(this.quality);
    // The placement ghost follows the scene that is drawn.
    a.scene.add(this.preview.group);
    a.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) m.needsUpdate = true;
    });
  }

  private applyPixelRatio(): void {
    const cfg = QUALITY[this.quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.pixelRatio) * this.adaptive.scale);
  }

  /** Resolution used when automatic quality is off (0.5..1). */
  setManualScale(s: number): void {
    this.adaptive.manual = Math.min(1, Math.max(0.5, Number.isFinite(s) ? s : 1));
    this.applyPixelRatio();
    this.resize();
  }

  setAdaptive(on: boolean): void {
    this.adaptive.enabled = on;
    if (!on) this.adaptive.reset();
    this.applyPixelRatio();
    this.resize();
  }

  private resize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  /** Keyboard camera: WASD / arrows pan, Q and E turn. */
  private keyboardCamera(dt: number): void {
    if (!this.keys.size) return;
    const c = this.controls;
    const dist = this.camera.position.distanceTo(c.target);
    const forward = new THREE.Vector3().subVectors(c.target, this.camera.position).setY(0).normalize();
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    const move = new THREE.Vector3();
    const k = this.keys, h = this.heldKeys;
    // Shift + arrows moves the keyboard map cursor instead (board-input.ts).
    const arrows = !k.has("shift");
    if (k.has(h.panUp) || (arrows && k.has("arrowup"))) move.add(forward);
    if (k.has(h.panDown) || (arrows && k.has("arrowdown"))) move.sub(forward);
    if (k.has(h.panRight) || (arrows && k.has("arrowright"))) move.add(right);
    if (k.has(h.panLeft) || (arrows && k.has("arrowleft"))) move.sub(right);
    if (move.lengthSq() > 0 && !this.walkSaved) {
      move.normalize().multiplyScalar(CAMERA.keyPan * (dist / 100) * dt * 1.6 + dt * 4);
      this.camera.position.add(move);
      c.target.add(move);
    }
    // Phase 5, AF: zoom keys (held), as the mouse wheel does.
    const zoom = (k.has(h.zoomOut) ? 1 : 0) - (k.has(h.zoomIn) ? 1 : 0);
    if (zoom && !this.walkSaved) this.zoomBy(1 + zoom * Math.min(0.1, dt * 1.4));
    const turn = (k.has(h.turnLeft) ? 1 : 0) - (k.has(h.turnRight) ? 1 : 0);
    if (turn) {
      const offset = new THREE.Vector3().subVectors(this.camera.position, c.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn * CAMERA.keyRotate * dt);
      this.camera.position.copy(c.target).add(offset);
    }
  }

  /** Keep the camera over the map. */
  private clampTarget(): void {
    const c = this.controls;
    const size = this.game.city.size;
    const before = c.target.clone();
    c.target.x = THREE.MathUtils.clamp(c.target.x, -10, size + 10);
    c.target.z = THREE.MathUtils.clamp(c.target.z, -10, size + 10);
    c.target.y = 0;
    this.camera.position.add(c.target.clone().sub(before));
  }

  /** Switch between the city and the anime-style prototype district. The city and its save are not touched. */
  setPreview(on: boolean): void {
    if (on === this.previewOn) return;
    if (on) {
      this.anime ??= new AnimePreview();
      this.anime.setDayShadows(this.animeDayShadows);
      this.savedView = this.getView();
      this.previewOn = true;
      // Close enough that shop signs read straight away.
      const [tx, ty, tz] = PREVIEW_CAMERA.target;
      const [ox, oy, oz] = PREVIEW_CAMERA.offset;
      this.controls.target.set(tx, ty, tz);
      this.camera.position.set(tx + ox, ty + oy, tz + oz);
      this.controls.update();
      this.applyPreviewRendering();
    } else {
      this.previewOn = false;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.setQuality(this.quality);
      if (this.savedView) this.setView(this.savedView);
    }
  }

  /** Anime preview: daytime cast shadows on or off (dusk is unchanged either way). */
  setPreviewDayShadows(on: boolean): void {
    this.animeDayShadows = on;
    this.anime?.setDayShadows(on);
    this.animeCity?.setDayShadows(on);
  }

  private applyPreviewRendering(): void {
    if (!this.anime) return;
    // Neutral tone mapping keeps the anime colours saturated (ACES washes them towards grey).
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    // The preview has its own shadow budget: Balanced gets a smaller map that follows the camera.
    this.renderer.shadowMap.enabled = !!PREVIEW_SHADOWS[this.quality];
    this.anime.setQuality(this.quality);
    this.anime.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) m.needsUpdate = true;
    });
  }

  /** Walk mode: the camera follows the player at a short distance; left-drag turns instead of panning. */
  setWalking(on: boolean): void {
    const c = this.controls;
    if (on && !this.walkSaved) {
      this.walkSaved = { left: c.mouseButtons.LEFT ?? THREE.MOUSE.PAN, min: c.minDistance, max: c.maxDistance, view: this.getView() };
      c.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
      c.minDistance = 1.2;
      this.walkDist = 7;
      this.walkSet = 7;
      c.maxDistance = 16;
      const p = this.game.player;
      const az = Math.atan2(this.camera.position.x - c.target.x, this.camera.position.z - c.target.z);
      const polar = THREE.MathUtils.degToRad(62);
      c.target.set(p.x, 0.3, p.z);
      this.camera.position.set(p.x + Math.sin(polar) * Math.sin(az) * 7, 0.3 + Math.cos(polar) * 7, p.z + Math.sin(polar) * Math.cos(az) * 7);
      c.update();
    } else if (!on && this.walkSaved) {
      c.mouseButtons.LEFT = this.walkSaved.left as THREE.MOUSE;
      c.minDistance = this.walkSaved.min;
      c.maxDistance = this.walkSaved.max;
      // Back to the map view, centred where the walk ended.
      const v = this.walkSaved.view;
      const p = this.game.player;
      const dx = p.x - v.target[0], dz = p.z - v.target[2];
      this.setView({ target: [v.target[0] + dx, v.target[1], v.target[2] + dz], position: [v.position[0] + dx, v.position[1], v.position[2] + dz] });
      this.walkSaved = null;
    }
  }

  get walking(): boolean {
    return this.walkSaved !== null;
  }

  /** WASD / arrows as a world direction relative to the camera, and Shift to run. */
  walkInput(): { x: number; z: number; run: boolean } {
    const k = this.keys, h = this.heldKeys;
    const f = (k.has(h.panUp) || k.has("arrowup") ? 1 : 0) - (k.has(h.panDown) || k.has("arrowdown") ? 1 : 0);
    const r = (k.has(h.panRight) || k.has("arrowright") ? 1 : 0) - (k.has(h.panLeft) || k.has("arrowleft") ? 1 : 0);
    const fw = new THREE.Vector3().subVectors(this.controls.target, this.camera.position).setY(0).normalize();
    return { x: fw.x * f - fw.z * r, z: fw.z * f + fw.x * r, run: k.has("shift") };
  }

  private walkDist = 7;
  private walkSet = 0;
  private roofCache = new Map<string, number>();

  /** Roof height of the building on a tile (0 if none), from the models of the look in use. */
  private roofAt(x: number, z: number): number {
    const b = this.game.city.buildingAt(x, z);
    if (!b) return 0;
    if (this.style === "anime") return this.anime3d.ambient.heightOf(b);
    const key = `${b.kind}:${b.variant}`;
    let h = this.roofCache.get(key);
    if (h === undefined) {
      const g = this.models.get(b.kind, b.variant).near;
      g.computeBoundingBox();
      h = g.boundingBox?.max.y ?? 1;
      this.roofCache.set(key, h);
    }
    return h;
  }

  /**
   * Height of the top of whatever stands on a world point: a roof (on its ground level) or the ground. The
   * building on `skipTile` (if any) counts as ground, so a tour can look at the foot of a tower.
   */
  obstacleAt(x: number, z: number, skipId = -1): number {
    const tx = Math.floor(x), tz = Math.floor(z);
    const c = this.game.city;
    if (!c.inBounds(tx, tz)) return 0;
    const b = c.buildingAt(tx, tz);
    const ground = c.surfaceY(x, z);
    if (!b || b.id === skipId) return ground;
    return this.roofAt(tx, tz) + c.levelY(b.x, b.z);
  }

  /** Keep the walking player in view: pull the camera in front of any building between it and the player. */
  private unblockCamera(): void {
    const t = this.controls.target;
    const off = new THREE.Vector3().subVectors(this.camera.position, t);
    const len = off.length();
    if (Math.abs(len - this.walkSet) > 0.05) this.walkDist = len; // the player zoomed
    off.normalize();
    let allowed = this.walkDist;
    for (let d = 0.6; d < this.walkDist; d += 0.2) {
      const x = t.x + off.x * d, y = 0.35 + off.y * d, z = t.z + off.z * d;
      if (this.roofAt(Math.floor(x), Math.floor(z)) > y) {
        allowed = Math.max(1.2, d - 0.35);
        break;
      }
    }
    this.camera.position.copy(t).addScaledVector(off, allowed);
    this.walkSet = allowed;
  }

  /** Phase 5, AC: a point the camera keeps centred on (a resident being followed); null when not following. */
  followTarget: (() => { x: number; z: number } | null) | null = null;

  private followPoint(dt: number): void {
    if (!this.followTarget || this.game.player.active) return;
    const p = this.followTarget();
    if (!p) return;
    const t = this.controls.target;
    const k = 1 - Math.exp(-8 * Math.min(dt, 0.1));
    const dx = (p.x - t.x) * k, dz = (p.z - t.z) * k;
    t.x += dx;
    t.z += dz;
    this.camera.position.x += dx;
    this.camera.position.z += dz;
  }

  private followPlayer(dt: number): void {
    const p = this.game.player;
    const c = this.game.city;
    const i = c.inBounds(Math.floor(p.x), Math.floor(p.z)) ? c.index(Math.floor(p.x), Math.floor(p.z)) : -1;
    const ground = (i < 0 ? 0 : c.roads[i] === BRIDGE ? 0.16 : c.roads[i] ? 0.03 : 0) + c.surfaceY(p.x, p.z);
    const out = this.game.life.outfit;
    this.playerLayer.update(p, out, dt, ground, out ? this.game.life.extraItems.find((i) => i.id === out)?.colour : undefined, this.game.activities.pet);
    this.activityLayer.reducedMotion = this.reducedMotion;
    this.activityLayer.update(c, this.game.activities, p, dt);
    if (!this.walkSaved) return;
    const t = this.controls.target;
    const k = 1 - Math.exp(-12 * dt);
    const dx = (p.x - t.x) * k, dz = (p.z - t.z) * k;
    t.x += dx;
    t.z += dz;
    this.camera.position.x += dx;
    this.camera.position.z += dz;
    this.unblockCamera();
  }

  /** Empty shops and chain shops for the decor layer (phase 6 polish); one object, rebuilt when commerce changes. */
  private shopLookCache: { rev: number; vacant: (id: number) => boolean; chain: (id: number, kind: BuildingKind) => number | null } | null = null;
  private shopLook(game: Game) {
    const C = game.commerce;
    if (!this.shopLookCache || this.shopLookCache.rev !== C.revision) this.shopLookCache = { rev: C.revision, vacant: (id) => C.isVacant(id), chain: (id, kind) => C.chainOf(id, kind) };
    return this.shopLookCache;
  }

  render(dt: number): void {
    if (this.adaptive.frame(dt)) {
      this.applyPixelRatio();
      this.resize();
    }
    const t0 = performance.now();
    const game = this.game;
    this.followPlayer(dt);
    this.followPoint(dt);
    // Per-building lights (phase 4) read the clock in the shaders, in both looks.
    // A blackout (phase 4, X) puts the lights out: windows behave as at 4:00 for the night.
    toonUniforms.uHour.value = game.gov.lightHour(game.clock.hour, game.clock.day);
    toonUniforms.uDow.value = ((game.clock.day % 7) + 7) % 7;
    this.festivalLayer.update(game.activities.stalls, this.controls.target, game.clock.hour);
    this.networkLayer.update(game.city, game.networks);
    this.transitLayer.update(dt);
    this.natureLayer.update(dt, this.camera);
    this.decorLayer.setTroubles(game.civics.troubles.map((t) => ({ x: t.x, z: t.z, kind: t.kind, y: this.roofAt(Math.floor(t.x), Math.floor(t.z)) })));
    const look = game.calendar.current;
    this.decorLayer.update(game.city, this.controls.target, game.clock.hour, game.clock.day, game.clock.dayOfYear, game.clock.night(), { season: look.season, tsuyu: look.tsuyu > 0.5, leafFall: look.leafFall > 0.5, hoodFestivals: game.hoods.festivalsToday, shops: this.shopLook(game), gardens: [...game.ecology.gardens], rooftop: game.ecology.energy.rooftop, renovations: game.lifestyle.renovated, roofY: (x, z) => this.roofAt(x, z) });
    this.overlay.update(dt);
    this.keyboardCamera(dt);
    this.controls.update();
    if (this.previewOn && this.anime) {
      this.anime.atmosphere.timeScale = this.reducedMotion ? 0 : 1;
      this.clampTo(this.anime.bounds);
      this.anime.update(game.clock.hour, dt, this.camera, this.controls.target, this.renderer);
      this.renderer.toneMappingExposure = this.anime.exposure;
      this.renderer.info.reset();
      this.renderer.render(this.anime.scene, this.camera);
      this.perf.cars = 0;
      this.perf.walkers = 0;
      this.perf.shadowPasses = this.anime.atmosphere.shadowPasses;
      this.trackPerf(performance.now() - t0, dt, true);
      return;
    }
    this.clampTarget();

    if (this.style === "anime") {
      const a = this.anime3d;
      a.atmosphere.timeScale = this.reducedMotion ? 0 : 1;
      a.fx.gentle = this.reduceFlashing;
      a.update(dt, this.camera, this.controls.target, this.renderer);
      this.renderer.toneMappingExposure = a.exposure;
      this.renderer.info.reset();
      this.renderer.render(a.scene, this.camera);
      this.perf.cars = a.drawnCars;
      this.perf.walkers = a.drawnWalkers;
      this.perf.shadowPasses = a.stats.shadowPasses;
      this.trackPerf(performance.now() - t0, dt, true);
      return;
    }

    const night = game.clock.night();
    nightUniforms.uNight.value = night;
    nightUniforms.uLit.value = game.clock.litWindows();
    this.sky.update(game.clock.hour, game.clock.sunHeight(), night, this.controls.target, this.camera.position, dt);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.0, 1.25, night);
    this.roads.setNight(night);

    const cfg = QUALITY[this.quality];
    this.terrainView.update(dt, game.terraform.edits);
    this.roads.sync(dt);
    this.buildings.sync(dt);
    this.trees.sync(dt);
    this.camera.updateMatrixWorld();
    this.projScreen.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projScreen);
    this.buildings.refresh(this.camera.position, cfg.nearBuildings, this.frustum, this.controls.target);
    this.roads.refresh(this.camera.position, this.frustum);
    this.roads.refreshProps(this.camera.position, this.frustum);
    this.trees.refresh(this.camera.position, cfg.nearTrees, this.frustum, this.controls.target);
    this.traffic.update(game.traffic, this.controls.target, night, dt, this.camera.position, game.transit.cars, game.ferries.boats);

    this.renderer.info.reset();
    this.renderer.render(this.scene, this.camera);
    this.trackPerf(performance.now() - t0, dt);
  }

  private clampTo(b: { x0: number; x1: number; z0: number; z1: number }): void {
    const c = this.controls;
    const before = c.target.clone();
    c.target.x = THREE.MathUtils.clamp(c.target.x, b.x0, b.x1);
    c.target.z = THREE.MathUtils.clamp(c.target.z, b.z0, b.z1);
    c.target.y = 0;
    this.camera.position.add(c.target.clone().sub(before));
  }

  private trackPerf(cpuMs: number, dt: number, preview = false): void {
    this.frames++;
    this.fpsTime += dt;
    this.cpuAccum += cpuMs;
    this.worstAccum = Math.max(this.worstAccum, cpuMs);
    const info = this.renderer.info.render;
    this.perf.drawCalls = info.calls;
    this.perf.triangles = info.triangles;
    if (!preview) {
      this.perf.cars = this.traffic.drawnCars;
      this.perf.walkers = this.traffic.drawnWalkers;
    }
    if (this.fpsTime >= 0.5) {
      this.perf.fps = this.frames / this.fpsTime;
      this.perf.frameMs = this.cpuAccum / this.frames;
      this.perf.worstMs = this.worstAccum;
      this.perf.resolution = this.adaptive.scale;
      this.perf.adaptive = this.adaptive.enabled;
      this.perf.reason = this.adaptive.explain();
      this.worstAccum = 0;
      this.frames = 0;
      this.fpsTime = 0;
      this.cpuAccum = 0;
    }
  }

  /** Tile under a screen point, or null if off the map. */
  pick(clientX: number, clientY: number): { x: number; z: number } | null {
    // The preview district is not part of the city: nothing can be built there.
    if (this.previewOn) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.plane, hit)) return null;
    // Hills (phase 4): walk the ray to the ground, from the camera, so a slope in front of a lower tile wins.
    const city = this.game.city;
    if (city.relief.hasRelief) {
      const ray = this.raycaster.ray;
      const far = ray.origin.distanceTo(hit);
      const step = 0.15;
      const p = new THREE.Vector3();
      for (let d = Math.max(0, far - 120); d <= far + 2; d += step) {
        ray.at(d, p);
        if (p.y <= city.surfaceY(p.x, p.z) + 0.02) {
          hit.copy(p);
          break;
        }
      }
    }
    const x = Math.floor(hit.x);
    const z = Math.floor(hit.z);
    if (!this.game.city.inBounds(x, z)) return null;
    return { x, z };
  }

  /** Screen point of a world position (for labels and for scripted checks). */
  toScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height, visible: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 };
  }

  /** Move the view by a screen-relative amount (right, forward) in tiles (gamepad, tours). */
  panBy(right: number, forward: number): void {
    const c = this.controls;
    const fw = new THREE.Vector3().subVectors(c.target, this.camera.position).setY(0).normalize();
    const rt = new THREE.Vector3(-fw.z, 0, fw.x);
    const move = fw.multiplyScalar(forward).add(rt.multiplyScalar(right));
    c.target.add(move);
    this.camera.position.add(move);
    c.update();
  }

  /** Turn around the target (radians) and tilt (radians, clamped by the controls). */
  rotateBy(yaw: number, pitch = 0): void {
    const c = this.controls;
    const off = new THREE.Vector3().subVectors(this.camera.position, c.target);
    const sph = new THREE.Spherical().setFromVector3(off);
    sph.theta += yaw;
    sph.phi = THREE.MathUtils.clamp(sph.phi + pitch, c.minPolarAngle + 0.05, c.maxPolarAngle - 0.01);
    off.setFromSpherical(sph);
    this.camera.position.copy(c.target).add(off);
    c.update();
  }

  /** Zoom by a factor (below 1 moves closer). */
  zoomBy(f: number): void {
    const c = this.controls;
    const off = new THREE.Vector3().subVectors(this.camera.position, c.target);
    off.setLength(THREE.MathUtils.clamp(off.length() * f, c.minDistance, c.maxDistance));
    this.camera.position.copy(c.target).add(off);
    c.update();
  }

  /** Distance from the camera to its target. */
  get viewDistance(): number {
    return this.camera.position.distanceTo(this.controls.target);
  }

  focus(x: number, z: number, distance = 28): void {
    if (this.previewOn) return;
    const offset = new THREE.Vector3().subVectors(this.camera.position, this.controls.target).setLength(distance);
    this.controls.target.set(x, 0, z);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  getView(): ViewState {
    if (this.previewOn && this.savedView) return this.savedView;
    const t = this.controls.target;
    const p = this.camera.position;
    return { target: [t.x, t.y, t.z], position: [p.x, p.y, p.z] };
  }

  setView(v: unknown): void {
    const view = v as ViewState | undefined;
    const ok = (a: unknown) => Array.isArray(a) && a.length === 3 && a.every((n) => Number.isFinite(n));
    if (!view || !ok(view.target) || !ok(view.position)) return;
    this.controls.target.set(...view.target);
    this.camera.position.set(...view.position);
    this.controls.update();
  }

  /** Triangle counts per model, for the performance report. */
  modelTriangles(): Record<string, [number, number]> {
    const out: Record<string, [number, number]> = {};
    for (const [kind, v] of ModelCache.keys()) out[`${kind}:${v}`] = this.models.get(kind, v).triangles;
    this.trees.triangles.forEach((t, i) => (out[`tree:${i + 1}`] = t));
    return out;
  }

  get treeCount(): number {
    return this.trees.count;
  }

  get roadChunks(): number {
    return this.roads.chunkCount;
  }
}
