// Cars (with headlights and beams at night) and walking residents, as instanced meshes updated every frame.
// Only agents within range of the camera target are drawn.
import * as THREE from "three";
import { AGENT_CAPS } from "../game/config";
import { CAR, type Traffic } from "../game/traffic";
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
  private beamMaterial: THREE.MeshBasicMaterial;
  private time = 0;
  carRange = 140;
  walkerRange = 70;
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
    const beamGeo = new THREE.PlaneGeometry(0.42, 1.1).rotateX(-Math.PI / 2).translate(0, 0, 0.18 + 0.55);
    // Flip v so the bright end of the texture sits at the car.
    const uv = beamGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    this.beamMaterial = new THREE.MeshBasicMaterial({ map: beamTexture(), color: 0xffe8b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 });
    this.beams = new THREE.InstancedMesh(beamGeo, this.beamMaterial, maxCars);
    this.beams.frustumCulled = false;
    this.beams.count = 0;
    this.beams.renderOrder = 3;
    this.group.add(this.cars, this.carsFar, this.bodies, this.heads, this.walkersFar, this.beams);
  }

  private mesh(geo: THREE.BufferGeometry, material: THREE.Material, n: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(geo, material, n);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    m.frustumCulled = false;
    m.count = 0;
    return m;
  }

  /** `eye` (camera position) picks near or far models; `target` decides which agents are shown at all. */
  update(traffic: Traffic, target: THREE.Vector3, night: number, dt: number, eye: THREE.Vector3 = target): void {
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
    for (const a of traffic.agents) {
      const dx = a.x - target.x;
      const dz = a.z - target.z;
      const d2 = dx * dx + dz * dz;
      const ex = a.x - eye.x, ey = eye.y, ez = a.z - eye.z;
      const e2 = ex * ex + ey * ey + ez * ez;
      const cos = Math.cos(a.heading);
      const sin = Math.sin(a.heading);
      if (a.kind === CAR) {
        if (d2 > cr2 || nc + nf >= maxCars) continue;
        const beamO = (nc + nf) * 16;
        c.set(CAR_COLOURS[a.look % CAR_COLOURS.length]);
        if (e2 < near2) {
          const o = nc * 16;
          writeMatrix(carM, o, cos, sin, a.x, ROAD_Y + 0.005, a.z, 1);
          beamM.set(carM.subarray(o, o + 16), beamO);
          c.toArray(carC, nc * 3);
          nc++;
        } else {
          const o = nf * 16;
          writeMatrix(farM, o, cos, sin, a.x, ROAD_Y + 0.005, a.z, 1);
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
          writeMatrix(wfM, o, cos, sin, a.x, 0.045 + bob, a.z, s);
          c.set(OUTFITS[a.look % OUTFITS.length]);
          c.toArray(wfC, nwf * 3);
          nwf++;
          continue;
        }
        const o = nw * 16;
        writeMatrix(bodyM, o, cos, sin, a.x, 0.045 + bob, a.z, s);
        headM.set(bodyM.subarray(o, o + 16), o);
        c.set(OUTFITS[a.look % OUTFITS.length]);
        c.toArray(bodyC, nw * 3);
        c.set(SKIN[(a.look >> 4) % SKIN.length]);
        c.toArray(headC, nw * 3);
        nw++;
      }
    }
    this.drawnCars = nc + nf;
    this.drawnWalkers = nw + nwf;
    this.walkersFar.count = nwf;
    this.cars.count = nc;
    this.carsFar.count = nf;
    this.beams.count = night > 0.05 ? nc + nf : 0;
    this.bodies.count = nw;
    this.heads.count = nw;
    for (const m of [this.cars, this.carsFar, this.beams, this.bodies, this.heads, this.walkersFar]) {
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
