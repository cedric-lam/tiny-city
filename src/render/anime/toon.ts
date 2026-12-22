// Cel-shaded material with glowing signs and windows, and the ink-outline shell material.
import * as THREE from "three";
import { OUTLINE, SATURATION, TOON_BANDS } from "./config";

/** aGlow values used by the anime models (the Shape glow attribute). */
export const A_GLOW_LIGHT = 4; // always self-lit: signs, lanterns, shop fronts, lamps
export const A_GLOW_WINDOW_LIT = 5; // glass by day, warm light from dusk
export const A_GLOW_WINDOW = 6; // glass that stays dark

export const toonUniforms = {
  uGlow: { value: 0 },
  uWarm: { value: new THREE.Color(0xffc468) },
  uSat: { value: SATURATION },
};

function gradientMap(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(TOON_BANDS), TOON_BANDS.length, 1, THREE.RedFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

export function createToonMaterial(): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap() });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, toonUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aGlow;\nvarying float vGlow;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = aGlow;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGlow;\nuniform float uSat;\nuniform vec3 uWarm;\nvarying float vGlow;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
float aLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
diffuseColor.rgb = max(mix(vec3(aLum), diffuseColor.rgb, uSat), 0.0);
float aSelf = 0.0;
float aWin = 0.0;
if (vGlow > 5.5) { aSelf = 0.18 * (1.0 - uGlow); }
else if (vGlow > 4.5) { aWin = uGlow; diffuseColor.rgb = mix(diffuseColor.rgb, uWarm, uGlow); }
else if (vGlow > 3.5) { aSelf = 1.0; }`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * aSelf * (0.22 + uGlow * 0.9);
totalEmissiveRadiance += uWarm * aWin * 1.9;`,
      );
  };
  m.customProgramCacheKey = () => "tiny-city-toon";
  return m;
}

export const outlineUniforms = {
  uRes: { value: new THREE.Vector2(1, 1) },
  uWidth: { value: OUTLINE.widthPx },
  uColor: { value: new THREE.Color(OUTLINE.colour) },
};

/** Back faces pushed out a fixed number of pixels along the smoothed normal (attribute aOutline). */
export function createOutlineMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uRes: { value: new THREE.Vector2() }, uWidth: { value: 1 }, uColor: { value: new THREE.Color() } }]),
    vertexShader: `
attribute vec3 aOutline;
uniform vec2 uRes;
uniform float uWidth;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vec4 clip = projectionMatrix * mvPosition;
  vec3 n = normalize(normalMatrix * aOutline);
  vec4 clipN = projectionMatrix * vec4(mvPosition.xyz + n * 0.05, 1.0);
  vec2 dir = clipN.xy / clipN.w - clip.xy / clip.w;
  float len = length(dir);
  dir = len > 1e-6 ? dir / len : vec2(0.0);
  float dist = -mvPosition.z;
  float fade = 1.0 - clamp((dist - ${OUTLINE.fadeStart.toFixed(1)}) / ${(OUTLINE.fadeEnd - OUTLINE.fadeStart).toFixed(1)}, 0.0, 0.65);
  clip.xy += dir * uWidth * fade * 2.0 / uRes * clip.w;
  gl_Position = clip;
  #include <fog_vertex>
}`,
    fragmentShader: `
uniform vec3 uColor;
#include <fog_pars_fragment>
void main() {
  gl_FragColor = vec4(uColor, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
    side: THREE.BackSide,
    fog: true,
  });
}

/** Keep the shared outline uniforms in every outline material in sync. */
export function syncOutline(material: THREE.ShaderMaterial): void {
  material.uniforms.uRes.value.copy(outlineUniforms.uRes.value);
  material.uniforms.uWidth.value = outlineUniforms.uWidth.value;
  material.uniforms.uColor.value.copy(outlineUniforms.uColor.value);
}
