// Sky colour, fog, sun and moon light, stars, and the water surface. Everything follows the clock.
import * as THREE from "three";
import { WATER_LEVEL } from "../game/terrain";
import { SKY, WATER } from "./config";

const cA = new THREE.Color();
const cB = new THREE.Color();

function mix3(day: number, dusk: number, night: number, n: number, duskAmount: number, out: THREE.Color): THREE.Color {
  out.set(day).lerp(cB.set(night), n);
  return out.lerp(cA.set(dusk), duskAmount);
}

export class Sky {
  readonly hemi: THREE.HemisphereLight;
  readonly sun: THREE.DirectionalLight;
  readonly water: THREE.Mesh;
  private stars: THREE.Points;
  private moon: THREE.Mesh;
  private waterMaterial: THREE.MeshPhongMaterial;
  private waterTime = { value: 0 };
  private background = new THREE.Color();

  constructor(private scene: THREE.Scene) {
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 400;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    scene.add(this.hemi, this.sun, this.sun.target);
    scene.background = this.background;
    scene.fog = new THREE.Fog(0x000000, SKY.fogNear, SKY.fogFar);

    // Stars on a dome that follows the camera.
    const n = 1800;
    const p = new Float32Array(n * 3);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const th = rnd() * Math.PI * 2;
      const y = 0.08 + rnd() * 0.92;
      const r = Math.sqrt(1 - y * y);
      p.set([Math.cos(th) * r * 900, y * 900, Math.sin(th) * r * 900], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(p, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.6, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
    this.stars.frustumCulled = false;
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 12), new THREE.MeshBasicMaterial({ color: 0xf2eedc, fog: false, transparent: true }));
    scene.add(this.stars, this.moon);

    this.waterMaterial = new THREE.MeshPhongMaterial({ color: WATER.night, specular: 0x8aa0c0, shininess: 90, transparent: true, opacity: WATER.opacity, depthWrite: false });
    this.waterMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.waterTime;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWorldPos2;")
        .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWorldPos2 = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nvarying vec3 vWorldPos2;")
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
vec2 wp = vWorldPos2.xz;
float r1 = sin(wp.x * 1.7 + uTime * 1.1) + sin(wp.y * 2.3 - uTime * 0.9);
float r2 = sin((wp.x + wp.y) * 3.1 + uTime * 1.7) * 0.5;
vec3 rip = vec3(cos(wp.x * 1.7 + uTime * 1.1) * 0.06 + r2 * 0.04, 0.0, cos(wp.y * 2.3 - uTime * 0.9) * 0.06 + r1 * 0.01);
normal = normalize(normal + (viewMatrix * vec4(rip, 0.0)).xyz);`,
        );
    };
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), this.waterMaterial);
    this.water.position.set(128, WATER_LEVEL, 128);
    this.water.renderOrder = 1;
    scene.add(this.water);
  }

  /** `sunHeight` is -1..1, `night` 0..1; `target` is what the camera looks at. */
  update(hour: number, sunHeight: number, night: number, target: THREE.Vector3, cameraPos: THREE.Vector3, dt: number): void {
    this.waterTime.value += dt;
    const dusk = Math.max(0, 1 - Math.abs(sunHeight) / 0.25) * 0.8;
    mix3(SKY.day.sky, SKY.dusk.sky, SKY.night.sky, night, dusk, this.background);
    const fog = this.scene.fog as THREE.Fog;
    mix3(SKY.day.fog, SKY.dusk.fog, SKY.night.fog, night, dusk, fog.color);
    mix3(SKY.day.hemiSky, SKY.dusk.hemiSky, SKY.night.hemiSky, night, dusk, this.hemi.color);
    mix3(SKY.day.hemiGround, SKY.dusk.hemiGround, SKY.night.hemiGround, night, dusk, this.hemi.groundColor);
    this.hemi.intensity = THREE.MathUtils.lerp(SKY.day.hemi, SKY.night.hemi, night);

    // Sun by day, moon by night (opposite side of the sky).
    const angle = ((hour - 6) / 24) * Math.PI * 2;
    const isNight = sunHeight < 0;
    const dir = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0.45).normalize();
    if (isNight) dir.set(-dir.x, -dir.y, 0.6).normalize();
    dir.y = Math.max(dir.y, 0.25);
    dir.normalize();
    this.sun.color.copy(mix3(SKY.day.sunColor, SKY.dusk.sunColor, SKY.night.sunColor, night, dusk, cA));
    this.sun.intensity = isNight ? SKY.night.sun : THREE.MathUtils.lerp(SKY.dusk.sun, SKY.day.sun, Math.min(1, sunHeight / 0.3));
    this.sun.position.copy(target).addScaledVector(dir, 150);
    this.sun.target.position.copy(target);

    this.stars.position.copy(cameraPos);
    (this.stars.material as THREE.PointsMaterial).opacity = night * 0.9;
    this.stars.visible = night > 0.02;
    this.moon.position.copy(cameraPos).addScaledVector(dir, 800);
    (this.moon.material as THREE.MeshBasicMaterial).opacity = night;
    this.moon.visible = isNight && night > 0.05;

    this.waterMaterial.color.set(WATER.day).lerp(cA.set(WATER.night), night);
  }
}
