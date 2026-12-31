// Small textures drawn on a canvas at start-up (no image files).
import * as THREE from "three";

let glow: THREE.Texture | null = null;
let beam: THREE.Texture | null = null;

/** Soft round spot: bright centre fading to nothing. */
export function glowTexture(): THREE.Texture {
  if (glow) return glow;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  glow = new THREE.CanvasTexture(c);
  glow.colorSpace = THREE.SRGBColorSpace;
  return glow;
}

/** Headlight beam: bright at the near end (v = 0), fading forward and to the sides. */
export function beamTexture(): THREE.Texture {
  if (beam) return beam;
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 64;
  const g = c.getContext("2d")!;
  const img = g.createImageData(32, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 32; x++) {
      const along = y / 63;
      const across = Math.abs(x - 15.5) / 15.5;
      const widen = 0.35 + along * 0.65;
      const side = Math.max(0, 1 - across / widen);
      const a = Math.pow(1 - along, 1.4) * side * side;
      const k = (y * 32 + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  beam = new THREE.CanvasTexture(c);
  beam.colorSpace = THREE.SRGBColorSpace;
  return beam;
}
