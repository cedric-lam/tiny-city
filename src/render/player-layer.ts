// The player figure (phase 3, D1): a little taller than the walkers, dressed in the outfit worn in My life,
// with a soft ring underneath so it is easy to find. Shown only in walk mode. Lives in the preview group, so
// it travels between the anime and classic scenes with the placement ghost.
import * as THREE from "three";
import type { Player } from "../game/player";

/** Outfit id -> body colour, and extras. Unknown outfits (packs) get the default. */
const OUTFITS: Record<string, { body: number; legs?: number; hat?: number; scarf?: number; long?: boolean }> = {
  default: { body: 0x4a8ae0, legs: 0x2e3440 },
  yukata: { body: 0x2c3e78, legs: 0x2c3e78, long: true },
  raincoat: { body: 0xf0d040, legs: 0x2e3440, hat: 0xf0d040 },
  scarf: { body: 0x6a7a8a, legs: 0x2e3440, scarf: 0xd04040 },
  cap: { body: 0xf0f0f0, legs: 0x3a5a8a, hat: 0x2a5ad0 },
};

const toon = (c: number) => new THREE.MeshLambertMaterial({ color: c });

export class PlayerLayer {
  readonly group = new THREE.Group();
  private figure = new THREE.Group();
  private body: THREE.Mesh;
  private legs: THREE.Mesh;
  private head: THREE.Mesh;
  private hair: THREE.Mesh;
  private hat: THREE.Mesh;
  private scarf: THREE.Mesh;
  private ring: THREE.Mesh;
  private outfit = "";
  private time = 0;

  constructor() {
    this.legs = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.12, 8).translate(0, 0.06, 0), toon(0x2e3440));
    this.body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.13, 10).translate(0, 0.18, 0), toon(0x4a8ae0));
    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8).translate(0, 0.29, 0), toon(0xf1c8a0));
    this.hair = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(0, 0.3, -0.004), toon(0x2a2020));
    this.hat = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.052, 0.025, 12).translate(0, 0.335, 0), toon(0x2a5ad0));
    this.scarf = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.014, 6, 12).rotateX(Math.PI / 2).translate(0, 0.245, 0), toon(0xd04040));
    for (const m of [this.legs, this.body, this.head, this.hair, this.hat, this.scarf]) {
      m.castShadow = false;
      this.figure.add(m);
    }
    this.figure.scale.setScalar(1.25);
    const ringGeo = new THREE.RingGeometry(0.16, 0.22, 24).rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.6, depthWrite: false }));
    this.ring.renderOrder = 4;
    this.group.add(this.figure, this.ring);
    this.group.visible = false;
  }

  /** `colour`: a pack outfit's colour (phase 4, Y1), used when the outfit is not a built-in one. */
  update(p: Player, outfit: string | null, dt: number, ground: number, colour?: string): void {
    this.group.visible = p.active;
    if (!p.active) return;
    const key = (outfit ?? "default") + (colour ?? "");
    if (key !== this.outfit) {
      this.outfit = key;
      const o = OUTFITS[outfit ?? "default"] ?? (colour ? { body: parseInt(colour.slice(1), 16), legs: 0x2e3440 } : OUTFITS.default);
      (this.body.material as THREE.MeshLambertMaterial).color.set(o.body);
      (this.legs.material as THREE.MeshLambertMaterial).color.set(o.legs ?? o.body);
      this.body.scale.set(1, o.long ? 1.73 : 1, 1);
      this.body.position.y = o.long ? -0.18 : 0;
      this.hat.visible = o.hat !== undefined;
      if (o.hat !== undefined) (this.hat.material as THREE.MeshLambertMaterial).color.set(o.hat);
      this.scarf.visible = o.scarf !== undefined;
      if (o.scarf !== undefined) (this.scarf.material as THREE.MeshLambertMaterial).color.set(o.scarf);
    }
    if (p.moving > 0) this.time += dt;
    const bob = p.moving > 0 ? Math.abs(Math.sin(this.time * 11)) * 0.02 : 0;
    this.figure.position.set(p.x, ground + bob, p.z);
    this.figure.rotation.y = p.heading;
    this.ring.position.set(p.x, ground + 0.02, p.z);
  }
}
