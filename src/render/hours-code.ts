// Per-building light schedule shared by the shaders (phase 4, L2; the GLSL side is HOURS_GLSL in anime/toon.ts).
import * as THREE from "three";
import type { BuildingKind } from "../game/catalog";
import { hasHours, hoursOf } from "../game/hours";
import { hash2 } from "../game/rng";
import { HOURS_GLSL, toonUniforms } from "./anime/toon";

/** Per-building light schedule for the shaders (see HOURS_GLSL in toon.ts). */
export function hoursCode(kind: BuildingKind, id: number, x: number, z: number): [number, number, number] {
  if (kind === "house" || kind === "apartment" || kind === "myhouse") {
    const h = hash2(x, z, 731), w = hash2(z, x, 732);
    return [-1, 22 + h * 3, 5.5 + w * 2];
  }
  if (!hasHours(kind)) return [0, 0, 0];
  const hr = hoursOf(kind);
  let mask = hr.weekdays ? 32 + 64 : 0;
  if (hr.closedDay !== undefined) mask |= 1 << hr.closedDay;
  void id;
  return [hr.open, Math.min(23.9, hr.close), mask];
}

/** An unlit material whose instances fade with their building's hours (instance attribute `aHours`). */
export function hoursBasicMaterial(params: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial(params);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uHour = toonUniforms.uHour;
    shader.uniforms.uDow = toonUniforms.uDow;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aHours;\nuniform float uHour;\nuniform float uDow;\nvarying float vHoursLit;" + HOURS_GLSL)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHoursLit = tcLit(aHours, uHour, uDow);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vHoursLit;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= vHoursLit;");
  };
  m.customProgramCacheKey = () => "tiny-city-hours-basic";
  return m;
}
