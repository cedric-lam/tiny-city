// One shared Lambert material for buildings, roads, cars and lamps, patched so that at night:
// - facades marked GLOW_HOUSE / GLOW_FLATS / GLOW_OFFICE draw a grid of windows, a share of them lit warm;
// - parts marked GLOW_LIGHT shine with their own colour.
// The window grid is computed in the fragment shader from object-space position, so windows cost no triangles.
import * as THREE from "three";
import { WINDOWS } from "./config";

export const nightUniforms = {
  uNight: { value: 1 },
  uLit: { value: 0.7 },
  uWarm: { value: new THREE.Color(WINDOWS.warm) },
  uGlass: { value: new THREE.Color(WINDOWS.glassDay) },
};

function patch(material: THREE.Material): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, nightUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float aGlow;
varying float vGlow;
varying vec3 vObjPos;
varying vec3 vObjNormal;
varying vec2 vSeed;
varying vec3 vRaw;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vGlow = aGlow;
vObjPos = position;
vObjNormal = normal;
#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
vRaw = vec3(color.rgb);
#else
vRaw = vec3(1.0);
#endif
#ifdef USE_INSTANCING
vSeed = instanceMatrix[3].xz;
#else
vSeed = vec2(0.0);
#endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uNight;
uniform float uLit;
uniform vec3 uWarm;
uniform vec3 uGlass;
varying float vGlow;
varying vec3 vObjPos;
varying vec3 vObjNormal;
varying vec2 vSeed;
varying vec3 vRaw;
float tcHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
float tcWinLit = 0.0;
float tcSelf = 0.0;
// Moonlight: everything turns cooler and bluer at night.
diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.74, 1.08), uNight);
if (vGlow > 3.5) {
  tcSelf = 1.0;
  diffuseColor.rgb = vRaw;
} else if (vGlow > 0.5 && abs(vObjNormal.y) < 0.5) {
  vec2 cellSize = vGlow < 1.5 ? vec2(${WINDOWS.house[0].toFixed(3)}, ${WINDOWS.house[1].toFixed(3)}) : vGlow < 2.5 ? vec2(${WINDOWS.flats[0].toFixed(3)}, ${WINDOWS.flats[1].toFixed(3)}) : vec2(${WINDOWS.office[0].toFixed(3)}, ${WINDOWS.office[1].toFixed(3)});
  float u = abs(vObjNormal.x) > 0.5 ? vObjPos.z : vObjPos.x;
  vec2 cell = vec2(u, vObjPos.y - 0.04) / cellSize;
  vec2 f = fract(cell);
  float wx = vGlow > 2.5 ? 0.16 : 0.26;
  float wy = vGlow > 2.5 ? 0.22 : 0.28;
  float inWin = step(wx, f.x) * step(f.x, 1.0 - wx) * step(wy, f.y) * step(f.y, 1.0 - wy * 0.7);
  float side = vObjNormal.x * 3.0 + vObjNormal.z * 7.0;
  float h = tcHash(floor(cell) + vSeed * 1.37 + side);
  // Offices empty out at night: fewer of their windows are lit.
  float lit = vGlow > 2.5 ? uLit * 0.55 : uLit;
  tcWinLit = inWin * step(1.0 - lit, h);
  // Glass by day, a darker pane at night when the light is off.
  vec3 glass = mix(uGlass, vec3(0.05, 0.07, 0.1), uNight);
  diffuseColor.rgb = mix(diffuseColor.rgb, glass, inWin * 0.85);
  tcWinLit *= 0.75 + 0.5 * tcHash(floor(cell) * 1.7 + vSeed);
}`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
totalEmissiveRadiance += uWarm * tcWinLit * uNight * 0.95;
totalEmissiveRadiance += diffuseColor.rgb * tcSelf * (0.12 + uNight * 1.6);`,
      );
  };
  material.customProgramCacheKey = () => "tiny-city-night";
}

export function createNightMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  patch(m);
  return m;
}
