// Cars (with headlights and beams at night) and walking residents, as instanced meshes updated every frame.
// Only agents within range of the camera target are drawn.
import * as THREE from "three";
import { AGENT_CAPS } from "../game/config";
import { BUS, CAR, CYCLIST, VAN, type Traffic } from "../game/traffic";
import type { TrainCar } from "../game/transit";
import type { Boat } from "../game/ferries";
import { hash2 } from "../game/rng";
import { ROAD_Y } from "./road-layer";
import { GLOW_LIGHT, Shape } from "./shape";
import { beamTexture } from "./textures";

const CAR_COLOURS = [0xd84a3a, 0x3a6ad8, 0xf0f0f0, 0x2a2a2e, 0xe8c040, 0x4aa86a, 0x9aa4b0, 0xe07ab0, 0x6a4ad0, 0xf08a3a];
const OUTFITS = [0xe05a5a, 0x4a8ae0, 0xf0d060, 0x6ac07a, 0xb07ae0, 0xf09a50, 0x50c0c0, 0xe8e8e8, 0x3a3a48, 0xe07ab0];
const SKIN = [0xf1c8a0, 0xe0ac80, 0xc68a60, 0x9a6a48, 0x6e4a32];

function carShape(): Shape {
  const s = new Shape();
  s.box(0, 0.025, 0, 0.17, 0.08, 0.36, 0xffffff);
  s.box(0, 0.105, -0.02, 0.15, 0.065, 0.19, 0x2a3440);
  for (const x of [-0.09, 0.09]) for (const z of [-0.11, 0.11]) s.box(x, 0, z, 0.03, 0.05, 0.07, 0x18181c);
  s.box(-0.055, 0.06, 0.181, 0.04, 0.025, 0.01, 0xfff4d0, { glow: GLOW_LIGHT });
  s.box(0.055, 0.06, 0.181, 0.04, 0.025, 0.01, 0xfff4d0, { glow: GLOW_LIGHT });
  s.box(-0.06, 0.07, -0.181, 0.035, 0.02, 0.01, 0xff2a2a, { glow: GLOW_LIGHT });
  s.box(0.06, 0.07, -0.181, 0.035, 0.02, 0.01, 0xff2a2a, { glow: GLOW_LIGHT });
  return s;
}

/** Far car: body, cabin and one strip each for head and tail lights (wheels and separate lamps dropped). */
function carFarShape(): Shape {
  const s = new Shape();
  s.box(0, 0.025, 0, 0.17, 0.08, 0.36, 0xffffff, { bottom: false });
  s.box(0, 0.105, -0.02, 0.15, 0.065, 0.19, 0x2a3440, { bottom: false });
  s.quad([-0.075, 0.05, 0.181], [0.075, 0.05, 0.181], [0.075, 0.07, 0.181], [-0.075, 0.07, 0.181], 0xfff4d0, GLOW_LIGHT);
  s.quad([0.075, 0.06, -0.181], [-0.075, 0.06, -0.181], [-0.075, 0.08, -0.181], [0.075, 0.08, -0.181], 0xff2a2a, GLOW_LIGHT);
  return s;
}

const BUS_COLOURS = [0x4aa86a, 0x3a7ad8, 0xf09a3a, 0xe8e0c8];
const TRAIN_COLOURS = [0xf0ece0, 0x8ac0e8, 0xe8d070];
const FREIGHT_COLOURS = [0xc8582c, 0x3a6aa8, 0x6a8a3a, 0xb8902c];

function busShape(): Shape {
  const s = new Shape();
  s.box(0, 0.03, 0, 0.21, 0.15, 0.62, 0xffffff);
  s.box(0, 0.18, 0, 0.19, 0.012, 0.58, 0xe8e8e8);
  // Window bands both sides and the front, lit at night.
  for (const x of [-0.106, 0.106]) s.box(x, 0.11, 0.02, 0.004, 0.05, 0.5, 0xbfe0ff, { glow: GLOW_LIGHT });
  s.box(0, 0.1, 0.311, 0.17, 0.06, 0.004, 0xbfe0ff, { glow: GLOW_LIGHT });
  s.box(0, 0.16, 0.312, 0.12, 0.02, 0.004, 0xffb040, { glow: GLOW_LIGHT });
  for (const x of [-0.1, 0.1]) for (const z of [-0.2, 0.2]) s.box(x, 0, z, 0.03, 0.055, 0.08, 0x18181c);
  return s;
}

/** A delivery van (phase 6, AL): a tall box with a cab, livery on the sides. */
function vanShape(): Shape {
  const s = new Shape();
  s.box(0, 0.03, -0.04, 0.17, 0.17, 0.3, 0xffffff);
  s.box(0, 0.03, 0.15, 0.16, 0.11, 0.1, 0xf4f4f0);
  s.box(0, 0.1, 0.201, 0.13, 0.04, 0.004, 0xbfe0ff, { glow: GLOW_LIGHT });
  for (const x of [-0.08, 0.08]) for (const z of [-0.12, 0.13]) s.box(x, 0, z, 0.025, 0.045, 0.06, 0x18181c);
  return s;
}
const VAN_COLOURS = [0xe8e4da, 0xd8a040, 0x4a7ab8, 0xc84a3a];

function trainShape(): Shape {
  const s = new Shape();
  s.box(0, 0.05, 0, 0.28, 0.2, 0.94, 0xffffff);
  s.box(0, 0.25, 0, 0.24, 0.03, 0.9, 0xb8bcc4);
  for (const x of [-0.141, 0.141]) s.box(x, 0.15, 0, 0.004, 0.07, 0.8, 0xbfe0ff, { glow: GLOW_LIGHT });
  s.box(0, 0.08, 0, 0.286, 0.02, 0.94, 0x2e6ab0);
  for (const z of [-0.3, 0.3]) s.box(0, 0, z, 0.22, 0.05, 0.16, 0x303438);
  return s;
}

function ferryShape(): Shape {
  const s = new Shape();
  s.box(0, -0.06, 0, 0.42, 0.14, 1.1, 0xffffff, { top: 0xd8d0c4 });
  s.box(0, -0.06, 0.6, 0.3, 0.14, 0.12, 0xffffff);
  s.box(0, 0.08, -0.08, 0.34, 0.2, 0.62, 0xf4f0e6, { top: 0x3a6a9a });
  for (const x of [-0.171, 0.171]) s.box(x, 0.15, -0.08, 0.004, 0.06, 0.5, 0xbfe0ff, { glow: GLOW_LIGHT });
  s.box(0, 0.28, -0.25, 0.08, 0.12, 0.08, 0xd84a3a);
  s.box(0, -0.02, 0, 0.43, 0.03, 1.11, 0x3a6ad8);
  return s;
}

function bikeShape(): Shape {
  const s = new Shape();
  for (const z of [-0.055, 0.055]) s.cylinder(0, 0.0, z, 0.032, 0.032, 0.006, 6, 0x202228);
  s.box(0, 0.035, 0, 0.012, 0.012, 0.11, 0x4a6ad0);
  s.box(0, 0.035, 0.05, 0.012, 0.05, 0.012, 0x4a6ad0);
  return s;
}

/** Far walker: body and head in one low mesh (4-sided body, 4-sided head). */
function walkerFarShape(): Shape {
  const s = new Shape();
  s.cylinder(0, 0, 0, 0.034, 0.03, 0.135, 4, 0xffffff, { cap: false });
  s.box(0, 0.14, 0, 0.045, 0.05, 0.045, 0xf0c8a8, { bottom: false });
  return s;
}

/** Walkers further than this from the camera use the far model (a 7-pixel figure on a 1000-pixel-high view). */
const WALKER_NEAR = 34;

/** Cars further than this from the camera use the far model. */
const CAR_NEAR = 60;

function bodyShape(): Shape {
  const s = new Shape();
  s.cylinder(0, 0, 0, 0.03, 0.026, 0.07, 5, 0x2e2e36, { cap: false });
  s.cylinder(0, 0.07, 0, 0.038, 0.032, 0.065, 6, 0xffffff);
  return s;
}

function headShape(): Shape {
  const s = new Shape();
  s.ball(0, 0.165, 0, 0.028, 0xffffff, { rings: 3, segments: 5 });
  return s;
}

export class TrafficLayer {
  readonly group = new THREE.Group();
  private cars: THREE.InstancedMesh;
  private carsFar: THREE.InstancedMesh;
  private walkersFar: THREE.InstancedMesh;
  private beams: THREE.InstancedMesh;
  private bodies: THREE.InstancedMesh;
  private heads: THREE.InstancedMesh;
  private buses: THREE.InstancedMesh;
  private vans: THREE.InstancedMesh;
  private trains: THREE.InstancedMesh;
  private bikes: THREE.InstancedMesh;
  private ferryMesh: THREE.InstancedMesh;
  private beamMaterial: THREE.MeshBasicMaterial;
  private time = 0;
  carRange = 140;
  walkerRange = 70;
  /** Ground height at a point (hills, phase 4); flat ground is 0. */
  groundY: (x: number, z: number) => number = () => 0;
  drawnCars = 0;
  drawnWalkers = 0;

  constructor(material: THREE.Material) {
    const maxCars = AGENT_CAPS.high.cars;
    const maxWalkers = AGENT_CAPS.high.pedestrians;
    this.cars = this.mesh(carShape().toGeometry(), material, maxCars);
    this.carsFar = this.mesh(carFarShape().toGeometry(), material, maxCars);
    this.bodies = this.mesh(bodyShape().toGeometry(), material, maxWalkers);
    this.heads = this.mesh(headShape().toGeometry(), material, maxWalkers);
    this.walkersFar = this.mesh(walkerFarShape().toGeometry(), material, maxWalkers);
    this.buses = this.mesh(busShape().toGeometry(), material, 64);
    this.vans = this.mesh(vanShape().toGeometry(), material, 64);
    this.trains = this.mesh(trainShape().toGeometry(), material, 192);
    this.bikes = this.mesh(bikeShape().toGeometry(), material, maxWalkers);
    this.ferryMesh = this.mesh(ferryShape().toGeometry(), material, 16);
    const beamGeo = new THREE.PlaneGeometry(0.42, 1.1).rotateX(-Math.PI / 2).translate(0, 0, 0.18 + 0.55);
    // Flip v so the bright end of the texture sits at the car.
    const uv = beamGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    this.beamMaterial = new THREE.MeshBasicMaterial({ map: beamTexture(), color: 0xffe8b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 });
    this.beams = new THREE.InstancedMesh(beamGeo, this.beamMaterial, maxCars);
    this.beams.frustumCulled = false;
    this.beams.count = 0;
    this.beams.renderOrder = 3;
    this.group.add(this.cars, this.carsFar, this.bodies, this.heads, this.walkersFar, this.beams, this.buses, this.vans, this.trains, this.bikes, this.ferryMesh);
  }

  private mesh(geo: THREE.BufferGeometry, material: THREE.Material, n: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(geo, material, n);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    m.frustumCulled = false;
    m.count = 0;
    return m;
  }

  /** `eye` (camera position) picks near or far models; `target` decides which agents are shown at all. */
  update(traffic: Traffic, target: THREE.Vector3, night: number, dt: number, eye: THREE.Vector3 = target, trainCars: readonly TrainCar[] = [], boats: readonly Boat[] = []): void {
    this.time += dt;
    const carM = this.cars.instanceMatrix.array as Float32Array;
    const carC = this.cars.instanceColor!.array as Float32Array;
    const farM = this.carsFar.instanceMatrix.array as Float32Array;
    const farC = this.carsFar.instanceColor!.array as Float32Array;
    const near2 = CAR_NEAR * CAR_NEAR;
    let nf = 0;
    const wfM = this.walkersFar.instanceMatrix.array as Float32Array;
    const wfC = this.walkersFar.instanceColor!.array as Float32Array;
    const wn2 = WALKER_NEAR * WALKER_NEAR;
    let nwf = 0;
    const beamM = this.beams.instanceMatrix.array as Float32Array;
    const bodyM = this.bodies.instanceMatrix.array as Float32Array;
    const bodyC = this.bodies.instanceColor!.array as Float32Array;
    const headM = this.heads.instanceMatrix.array as Float32Array;
    const headC = this.heads.instanceColor!.array as Float32Array;
    const cr2 = this.carRange * this.carRange;
    const wr2 = this.walkerRange * this.walkerRange;
    const c = new THREE.Color();
    let nc = 0;
    let nw = 0;
    const maxCars = this.cars.instanceMatrix.count;
    const maxWalkers = this.bodies.instanceMatrix.count;
    const busM = this.buses.instanceMatrix.array as Float32Array;
    const busC = this.buses.instanceColor!.array as Float32Array;
    const vanM = this.vans.instanceMatrix.array as Float32Array;
    const vanC = this.vans.instanceColor!.array as Float32Array;
    let nv = 0;
    const bikeM = this.bikes.instanceMatrix.array as Float32Array;
    let nb = 0;
    let nbk = 0;
    for (const a of traffic.agents) {
      const gy = this.groundY(a.x, a.z);
      const dx = a.x - target.x;
      const dz = a.z - target.z;
      const d2 = dx * dx + dz * dz;
      const ex = a.x - eye.x, ey = eye.y, ez = a.z - eye.z;
      const e2 = ex * ex + ey * ey + ez * ez;
      const cos = Math.cos(a.heading);
      const sin = Math.sin(a.heading);
      if (a.kind === BUS) {
        if (d2 > cr2 || nb >= 64) continue;
        writeMatrix(busM, nb * 16, cos, sin, a.x, ROAD_Y + 0.005 + gy, a.z, 1);
        c.set(BUS_COLOURS[a.look % BUS_COLOURS.length]);
        c.toArray(busC, nb * 3);
        nb++;
        continue;
      }
      if (a.kind === VAN) {
        if (d2 > cr2 || nv >= 64) continue;
        writeMatrix(vanM, nv * 16, cos, sin, a.x, ROAD_Y + 0.005 + gy, a.z, 1);
        c.set(VAN_COLOURS[a.look % VAN_COLOURS.length]);
        c.toArray(vanC, nv * 3);
        nv++;
        continue;
      }
      if (a.kind === CYCLIST) {
        if (d2 > wr2 || nw >= maxWalkers || e2 > wn2 * 4) continue;
        const o = nw * 16;
        writeMatrix(bikeM, nbk * 16, cos, sin, a.x, ROAD_Y + 0.03 + gy, a.z, 1.2);
        nbk++;
        writeMatrix(bodyM, o, cos, sin, a.x, 0.075 + gy, a.z, 0.85);
        headM.set(bodyM.subarray(o, o + 16), o);
        c.set(OUTFITS[a.look % OUTFITS.length]);
        c.toArray(bodyC, nw * 3);
        c.set(SKIN[(a.look >> 4) % SKIN.length]);
        c.toArray(headC, nw * 3);
        nw++;
        continue;
      }
      if (a.kind === CAR) {
        if (d2 > cr2 || nc + nf >= maxCars) continue;
        const beamO = (nc + nf) * 16;
        c.set(CAR_COLOURS[a.look % CAR_COLOURS.length]);
        if (e2 < near2) {
          const o = nc * 16;
          writeMatrix(carM, o, cos, sin, a.x, ROAD_Y + 0.005 + gy, a.z, 1);
          beamM.set(carM.subarray(o, o + 16), beamO);
          c.toArray(carC, nc * 3);
          nc++;
        } else {
          const o = nf * 16;
          writeMatrix(farM, o, cos, sin, a.x, ROAD_Y + 0.005 + gy, a.z, 1);
          beamM.set(farM.subarray(o, o + 16), beamO);
          c.toArray(farC, nf * 3);
          nf++;
        }
      } else {
        if (d2 > wr2 || nw + nwf >= maxWalkers) continue;
        const bob = Math.abs(Math.sin(this.time * 9 * a.speed + a.look)) * 0.012;
        const s = 0.9 + hash2(a.look, 1, 2) * 0.25;
        if (e2 > wn2) {
          const o = nwf * 16;
          writeMatrix(wfM, o, cos, sin, a.x, 0.045 + bob + gy, a.z, s);
          c.set(OUTFITS[a.look % OUTFITS.length]);
          c.toArray(wfC, nwf * 3);
          nwf++;
          continue;
        }
        const o = nw * 16;
        writeMatrix(bodyM, o, cos, sin, a.x, 0.045 + bob + gy, a.z, s);
        headM.set(bodyM.subarray(o, o + 16), o);
        c.set(OUTFITS[a.look % OUTFITS.length]);
        c.toArray(bodyC, nw * 3);
        c.set(SKIN[(a.look >> 4) % SKIN.length]);
        c.toArray(headC, nw * 3);
        nw++;
      }
    }
    const trM = this.trains.instanceMatrix.array as Float32Array;
    const trC = this.trains.instanceColor!.array as Float32Array;
    let nt = 0;
    trainCars.forEach((t, i) => {
      if (nt >= 192) return;
      const dx = t.x - target.x, dz = t.z - target.z;
      if (dx * dx + dz * dz > cr2 * 1.5) return;
      writeMatrix(trM, nt * 16, Math.cos(t.heading), Math.sin(t.heading), t.x, (t.bridge ? 0.115 : 0.075) + this.groundY(t.x, t.z), t.z, 1);
      // Freight wagons (phase 4, S2) in container colours; passenger cars in the line livery.
      c.set(t.freight ? FREIGHT_COLOURS[i % FREIGHT_COLOURS.length] : TRAIN_COLOURS[Math.floor(i / 3) % TRAIN_COLOURS.length]);
      c.toArray(trC, nt * 3);
      nt++;
    });
    const fm = this.ferryMesh.instanceMatrix.array as Float32Array;
    let nfe = 0;
    for (const b of boats) {
      if (nfe >= 16) break;
      writeMatrix(fm, nfe * 16, Math.cos(b.heading), Math.sin(b.heading), b.x, -0.3, b.z, 1.4);
      nfe++;
    }
    this.ferryMesh.count = nfe;
    this.buses.count = nb;
    this.vans.count = nv;
    this.bikes.count = nbk;
    this.trains.count = nt;
    this.drawnCars = nc + nf + nb + nv + nt;
    this.drawnWalkers = nw + nwf;
    this.walkersFar.count = nwf;
    this.cars.count = nc;
    this.carsFar.count = nf;
    this.beams.count = night > 0.05 ? nc + nf : 0;
    this.bodies.count = nw;
    this.heads.count = nw;
    for (const m of [this.buses, this.vans, this.bikes, this.trains, this.ferryMesh]) m.visible = m.count > 0;
    for (const m of [this.cars, this.carsFar, this.beams, this.bodies, this.heads, this.walkersFar, this.buses, this.vans, this.bikes, this.trains, this.ferryMesh]) {
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, m.count * 16);
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) {
        m.instanceColor.clearUpdateRanges();
        m.instanceColor.addUpdateRange(0, m.count * 3);
        m.instanceColor.needsUpdate = true;
      }
    }
    this.beamMaterial.opacity = 0.65 * night;
  }

  setShadows(on: boolean): void {
    this.cars.castShadow = on;
    this.carsFar.castShadow = on;
  }
}

/** Rotation about y by `heading` (0 faces +z), uniform scale, translation. Column-major like THREE.Matrix4. */
function writeMatrix(out: Float32Array, o: number, cos: number, sin: number, x: number, y: number, z: number, s: number): void {
  out[o] = cos * s; out[o + 1] = 0; out[o + 2] = -sin * s; out[o + 3] = 0;
  out[o + 4] = 0; out[o + 5] = s; out[o + 6] = 0; out[o + 7] = 0;
  out[o + 8] = sin * s; out[o + 9] = 0; out[o + 10] = cos * s; out[o + 11] = 0;
  out[o + 12] = x; out[o + 13] = y; out[o + 14] = z; out[o + 15] = 1;
}
