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

/**
 * Phase 5, AG: tiles of open sea (sea all round, the floor flat) lie under the water surface, which lets only 8 %
 * through, so their per-tile colour speckle cannot be seen. They are drawn as a few large flat rectangles instead of
 * two triangles each. Their edges run along flat corners, so the join to the per-tile floor stays level (no gaps).
 * Returns the merged rectangles [x0, z0, x1, z1] (exclusive ends) and the mask of merged tiles.
 */
export function openSeaRects(terrain: Terrain, skip?: (x: number, z: number) => boolean): { rects: [number, number, number, number][]; mask: Uint8Array } {
  const size = terrain.size, w = size + 1, H = terrain.heights, T = terrain.tiles;
  const mask = new Uint8Array(size * size);
  for (let z = 1; z < size - 1; z++)
    for (let x = 1; x < size - 1; x++) {
      if (T[z * size + x] !== Tile.Sea || skip?.(x, z)) continue;
      const h = H[z * w + x];
      if (H[z * w + x + 1] !== h || H[(z + 1) * w + x] !== h || H[(z + 1) * w + x + 1] !== h) continue;
      let sea = true;
      for (let dz = -1; dz <= 1 && sea; dz++) for (let dx = -1; dx <= 1 && sea; dx++) sea = T[(z + dz) * size + x + dx] === Tile.Sea;
      if (sea) mask[z * size + x] = 1;
    }
  // Greedy rectangles: widest run first, then as many rows as share it, all at one height.
  const used = new Uint8Array(size * size), rects: [number, number, number, number][] = [];
  for (let z = 0; z < size; z++)
    for (let x = 0; x < size; x++) {
      const i = z * size + x;
      if (!mask[i] || used[i]) continue;
      const h = H[z * w + x];
      let x1 = x + 1;
      while (x1 < size && mask[z * size + x1] && !used[z * size + x1] && H[z * w + x1] === h) x1++;
      let z1 = z + 1;
      for (; z1 < size; z1++) {
        let ok = true;
        for (let k = x; k < x1 && ok; k++) ok = !!mask[z1 * size + k] && !used[z1 * size + k] && H[z1 * w + k] === h;
        if (!ok) break;
      }
      for (let zz = z; zz < z1; zz++) used.fill(1, zz * size + x, zz * size + x1);
      rects.push([x, z, x1, z1]);
    }
  return { rects, mask };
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
  const { rects, mask } = openSeaRects(terrain, skip);
  const index = new Uint32Array(size * size * 6);
  let p = 0;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      if (skip?.(i, j) || mask[j * size + i]) continue;
      const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
      index[p++] = a; index[p++] = c; index[p++] = b;
      index[p++] = b; index[p++] = c; index[p++] = d;
    }
  }
  // The open-sea rectangles reuse the corner vertices (same positions and colours), so nothing new is stored.
  for (const [x0, z0, x1, z1] of rects) {
    const a = z0 * w + x0, b = z0 * w + x1, c = z1 * w + x0, d = z1 * w + x1;
    index[p++] = a; index[p++] = c; index[p++] = b;
    index[p++] = b; index[p++] = c; index[p++] = d;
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

/** Tiles a side of a ground chunk (phase 5, AG). */
export const GROUND_CHUNK = 64;
/** Dev measurement only: a chunk size to try (localStorage tiny-city.ground-chunk). */
function chunkOverride(): number | null {
  try {
    const v = Number(globalThis.localStorage?.getItem("tiny-city.ground-chunk"));
    return Number.isInteger(v) && v >= 16 && v <= 512 ? v : null;
  } catch {
    return null;
  }
}

/**
 * Phase 5, AG: the ground as square chunks that share one vertex buffer (positions, colours and normals are
 * stored once; each chunk has its own triangle list and bounds), so the parts off screen are culled. On the large
 * map the single 211k-triangle mesh was always drawn whole. The look is the same: same vertices, same material.
 */
export function buildTerrainChunks(terrain: Terrain, material: THREE.Material, skip?: (x: number, z: number) => boolean, chunk = chunkOverride() ?? GROUND_CHUNK): THREE.Group {
  const whole = buildTerrainMesh(terrain, material, skip);
  const g = whole.geometry;
  const idx = g.getIndex()!.array as Uint32Array;
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const w = terrain.size + 1;
  const per = Math.ceil(terrain.size / chunk);
  const lists: number[][] = Array.from({ length: per * per }, () => []);
  for (let t = 0; t < idx.length; t += 3) {
    // A triangle belongs to the chunk of its first corner's tile (sea rectangles: their top-left tile).
    const a = Math.min(idx[t], idx[t + 1], idx[t + 2]);
    const x = Math.min(terrain.size - 1, a % w), z = Math.min(terrain.size - 1, Math.floor(a / w));
    lists[Math.floor(z / chunk) * per + Math.floor(x / chunk)].push(idx[t], idx[t + 1], idx[t + 2]);
  }
  const group = new THREE.Group();
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (const list of lists) {
    if (!list.length) continue;
    const cg = new THREE.BufferGeometry();
    for (const name of ["position", "color", "aGlow", "normal"]) cg.setAttribute(name, g.getAttribute(name));
    cg.setIndex(new THREE.BufferAttribute(Uint32Array.from(list), 1));
    box.makeEmpty();
    for (const k of list) box.expandByPoint(v.fromBufferAttribute(pos, k));
    cg.boundingBox = box.clone();
    cg.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(cg, material);
    m.receiveShadow = true;
    group.add(m);
  }
  group.userData.triangles = idx.length / 3;
  return group;
}

/** Free a ground group's buffers (disposing any chunk frees the shared vertex buffers; each has its own index). */
export function disposeTerrainChunks(group: THREE.Group): void {
  for (const c of group.children as THREE.Mesh[]) c.geometry.dispose();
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
