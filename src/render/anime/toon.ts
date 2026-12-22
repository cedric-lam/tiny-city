// Cel-shaded material with glowing signs and windows, and the ink-outline shell material.
import * as THREE from "three";
import { OUTLINE, SATURATION, TOON_BANDS } from "./config";

/** aGlow values used by the anime models (the Shape glow attribute). */
export const A_GLOW_LIGHT = 4; // always self-lit: signs, lanterns, shop fronts, lamps
export const A_GLOW_WINDOW_LIT = 5; // glass by day, warm light from dusk
export const A_GLOW_WINDOW = 6; // glass that stays dark

export const toonUniforms = {
  uGlow: { value: 0 },
  /** 1 = cel shadows: a shadowed surface gets the shade-side band, never darker (day). 0 = plain shadows (dusk, as round 2). */
  uShadowFill: { value: 1 },
  uWarm: { value: new THREE.Color(0xffc468) },
  uSat: { value: SATURATION },
  uSoft: { value: 0 },
};

// three's PCF filter rotates its 5 samples by screen-space noise. That noise reshuffles every time the shadow map
// changes (the sun moves a little each frame), so shadow edges sparkle. This replaces it with a fixed 2x2 grid of
// hardware-filtered taps: a smooth tent filter with no noise, so edges glide instead of shimmering.
const SHADOW_NOISE_BLOCK = /float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;[\s\S]*?\) \* 0\.2;/;
const STABLE_PCF_CHUNK = (() => {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (!SHADOW_NOISE_BLOCK.test(chunk)) {
    console.warn("[anime preview] three's shadow filter changed; stable shadow filter not applied");
    return chunk;
  }
  return chunk.replace(
    SHADOW_NOISE_BLOCK,
    `vec2 aOff = radius * 0.5;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vec2( -aOff.x, -aOff.y ), shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vec2( aOff.x, -aOff.y ), shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vec2( -aOff.x, aOff.y ), shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vec2( aOff.x, aOff.y ), shadowCoord.z ) )
				) * 0.25;`,
  );
})();

// The sun's shadow is kept in its own variable instead of being multiplied into the light colour, so the
// toon lighting below can combine it with the light band.
const DIR_SHADOW_MULTIPLY = "directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap";
const LIGHTS_BEGIN = THREE.ShaderChunk.lights_fragment_begin.includes(DIR_SHADOW_MULTIPLY)
  ? THREE.ShaderChunk.lights_fragment_begin.replace(DIR_SHADOW_MULTIPLY, "aSunShadow = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap")
  : null;
if (!LIGHTS_BEGIN) console.warn("[anime preview] three's light chunk changed; cel shadows not applied");
const SHADE_BAND = (TOON_BANDS[0] / 255).toFixed(4);
const TOON_LIGHT = `
varying vec3 vViewPosition;
uniform float uShadowFill;
float aSunShadow = 1.0;
struct ToonMaterial { vec3 diffuseColor; };
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  vec3 band = getGradientIrradiance( geometryNormal, directLight.direction );
  // A face turned away from the sun is in its own shadow: say so, instead of reading the shadow map, which
  // at a low sun gives a dotted, flickering pattern on those walls.
  float facing = step( 0.0, dot( geometryNormal, directLight.direction ) );
  vec3 plain = band * aSunShadow * facing;
  // Cel shadow: in shadow, a lit face drops to the shade-side band; a face already on the shade side is not
  // touched, so it cannot pick up acne from its own depth in the shadow map.
  vec3 cel = max( plain, min( band, vec3( ${SHADE_BAND} ) ) );
  vec3 lit = mix( plain, cel, uShadowFill );
  // By day the shade side leans cool blue (Shinkai), the sunlit side stays warm.
  float shade = clamp( ( 1.0 - lit.r ) * 2.2, 0.0, 1.0 ) * uSoft;
  reflectedLight.directDiffuse += lit * directLight.color * BRDF_Lambert( material.diffuseColor );
  reflectedLight.directDiffuse *= mix( vec3( 1.0 ), vec3( 0.9, 0.95, 1.07 ), shade );
  aSunShadow = 1.0;
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Toon
#define RE_IndirectDiffuse RE_IndirectDiffuse_Toon
`;

/** Use the noise-free shadow filter in a material's shader (call from onBeforeCompile). */
export function useStableShadows(shader: { fragmentShader: string }): void {
  shader.fragmentShader = shader.fragmentShader.replace("#include <shadowmap_pars_fragment>", STABLE_PCF_CHUNK);
}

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
    useStableShadows(shader);
    if (LIGHTS_BEGIN) {
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <lights_toon_pars_fragment>", TOON_LIGHT)
        .replace("#include <lights_fragment_begin>", LIGHTS_BEGIN);
    }
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aGlow;\nvarying float vGlow;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = aGlow;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGlow;\nuniform float uSoft;\nuniform float uSat;\nuniform vec3 uWarm;\nvarying float vGlow;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
float aLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
diffuseColor.rgb = max(mix(vec3(aLum), diffuseColor.rgb, uSat), 0.0);
// Daytime softening: calm the strongest colours (pale walls are left alone), then lift towards a warm cream.
float aChroma = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(aLum), uSoft * 0.18 * smoothstep(0.2, 0.6, aChroma));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 0.95, 0.9), uSoft * 0.1 * (1.0 - aLum * 0.5));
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
