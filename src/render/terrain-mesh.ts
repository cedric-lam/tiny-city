// Ground mesh for the playable map (one vertex per tile corner) plus a coarse ring of hills and sea around it.
import * as THREE from "three";
import { hash2 } from "../game/rng";
import { Tile, type Terrain } from "../game/terrain";
import { TERRAIN_COLOURS as TC } from "./config";

const tmp = new THREE.Color();
const tmp2 = new THREE.Color();

function tileColour(terrain: Terrain, x: number, z: number, out: THREE.Color): THREE.Color {
  const i = z * terrain.size + x;
  const t = terrain.tiles[i];
  const n = hash2(x, z, 991) * 0.08 - 0.04;
  switch (t) {
    case Tile.Grass: {
      out.set(TC.grass).lerp(tmp2.set(TC.districts[terrain.district[i]]), 0.45);
      if (terrain.startTrees[i]) out.lerp(tmp2.set(TC.grassDark), 0.5);
      break;
    }
    case Tile.Beach:
      out.set(TC.beach);
      break;
    case Tile.River:
      out.set(TC.riverBed);
      break;
    case Tile.Sea:
      out.set(TC.seaBed);
      break;
    default: {
      // Mountains: green low down, rock higher, snow on the peaks.
      const h = (terrain.heights[z * (terrain.size + 1) + x] + terrain.heights[(z + 1) * (terrain.size + 1) + x + 1]) / 2;
      if (h > 17) out.set(TC.snow);
      else if (h > 8) out.set(TC.rock).lerp(tmp2.set(TC.mountainGrass), Math.max(0, (11 - h) / 3) * 0.6);
      else out.set(TC.mountainGrass);
    }
  }
  out.offsetHSL(0, 0, n);
  return out;
}

/** Colour at a tile corner: the average of the (up to) four tiles touching it. */
export function cornerColour(terrain: Terrain, i: number, j: number, out: THREE.Color): THREE.Color {
  const size = terrain.size;
  let r = 0, g = 0, b = 0, n = 0;
  for (let dz = -1; dz <= 0; dz++)
    for (let dx = -1; dx <= 0; dx++) {
      const x = i + dx, z = j + dz;
      if (x < 0 || z < 0 || x >= size || z >= size) continue;
      tileColour(terrain, x, z, tmp);
      r += tmp.r; g += tmp.g; b += tmp.b; n++;
    }
  return out.setRGB(r / n, g / n, b / n);
}

/** `skip(x, z)` leaves a tile out (the hills mesh draws it instead). */
export function buildTerrainMesh(terrain: Terrain, material: THREE.Material, skip?: (x: number, z: number) => boolean): THREE.Mesh {
  const size = terrain.size;
  const w = size + 1;
  const positions = new Float32Array(w * w * 3);
  const colours = new Float32Array(w * w * 3);
  for (let j = 0; j < w; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      positions[k * 3] = i;
      positions[k * 3 + 1] = terrain.heights[k];
      positions[k * 3 + 2] = j;
      // Average the colours of the (up to) four tiles touching this corner.
      let r = 0, g = 0, b = 0, n = 0;
      for (let dz = -1; dz <= 0; dz++) {
        for (let dx = -1; dx <= 0; dx++) {
          const x = i + dx, z = j + dz;
          if (x < 0 || z < 0 || x >= size || z >= size) continue;
          tileColour(terrain, x, z, tmp);
          r += tmp.r; g += tmp.g; b += tmp.b; n++;
        }
      }
      colours[k * 3] = r / n;
      colours[k * 3 + 1] = g / n;
      colours[k * 3 + 2] = b / n;
    }
  }
  const index = new Uint32Array(size * size * 6);
  let p = 0;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      if (skip?.(i, j)) continue;
      const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
      index[p++] = a; index[p++] = c; index[p++] = b;
      index[p++] = b; index[p++] = c; index[p++] = d;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  geo.setAttribute("aGlow", new THREE.BufferAttribute(new Float32Array(w * w), 1));
  geo.setIndex(new THREE.BufferAttribute(p === index.length ? index : index.slice(0, p), 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** Coarse surroundings so the map does not end in a cliff: hills to the north and west, sea floor elsewhere. */
export function buildSurroundings(terrain: Terrain, material: THREE.Material): THREE.Mesh {
  const size = terrain.size;
  const margin = 96;
  const step = 4;
  const min = -margin;
  const n = (size + margin * 2) / step + 1;
  const positions: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  const edgeHeight = (x: number, z: number) => {
    const i = Math.min(Math.max(Math.round(x), 0), size);
    const j = Math.min(Math.max(Math.round(z), 0), size);
    return terrain.heights[j * (size + 1) + i];
  };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = min + i * step;
      const z = min + j * step;
      const cx = Math.min(Math.max(x, 0), size);
      const cz = Math.min(Math.max(z, 0), size);
      const out = Math.hypot(x - cx, z - cz);
      const he = edgeHeight(cx, cz);
      let h: number;
      if (he < -0.3) h = he - out * 0.02;
      else h = Math.max(he, 2) + out * (0.25 + hash2(i, j, 5) * 0.12) + Math.sin(x * 0.07) * Math.cos(z * 0.05) * 4;
      if (out === 0) h = he - 0.05;
      positions.push(x, h, z);
      if (h < -0.3) tmp.set(TC.seaBed);
      else if (h > 18) tmp.set(TC.snow);
      else if (h > 8) tmp.set(TC.rock);
      else tmp.set(TC.mountainGrass);
      colours.push(tmp.r, tmp.g, tmp.b);
    }
  }
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const x = min + i * step;
      const z = min + j * step;
      // Skip quads fully inside the playable map.
      if (x >= 0 && z >= 0 && x + step <= size && z + step <= size) continue;
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  geo.setAttribute("aGlow", new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3), 1));
  geo.setIndex(index);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return new THREE.Mesh(geo, material);
}
