// Cel-shaded material with glowing signs and windows, and the ink-outline shell material.
import * as THREE from "three";
import { OUTLINE, SATURATION, SHADOW_FILTER, TOON_BANDS } from "./config";

/** aGlow values used by the anime models (the Shape glow attribute). */
export const A_GLOW_LIGHT = 4; // always self-lit: signs, lanterns, shop fronts, lamps
export const A_GLOW_WINDOW_LIT = 5; // glass by day, warm light from dusk
export const A_GLOW_WINDOW = 6; // glass that stays dark
/** Phase 5, AD: a real cherry tree's blossom (and the petals under it): pink in the blossom weeks only. */
export const A_GLOW_BLOSSOM = 7;
/** Fallen petals on the ground under a cherry tree: shown in the blossom weeks, sunk out of sight otherwise. */
export const A_GLOW_PETALS = 8;

export const toonUniforms = {
  uGlow: { value: 0 },
  /** 1 = cel shadows: a shadowed surface gets the shade-side band, never darker (day). 0 = plain shadows (dusk, as round 2). */
  uShadowFill: { value: 1 },
  /** Cross-fade between the two sun shadow maps: 0 = the current sun step, 1 = the next one. */
  uShadowBlend: { value: 0 },
  /** How much cast shadow shows: 1 = full; less by day when Cedric switches day shadows off (fallback). */
  uShadowAmount: { value: 1 },
  uWarm: { value: new THREE.Color(0xffc468) },
  /** Seasons and weather (full city only; 0 everywhere else): autumn leaves, winter bareness, lying snow. */
  uAutumn: { value: 0 },
  uWinter: { value: 0 },
  uSnowCover: { value: 0 },
  /**
   * Phase 5, AD. Cherry trees in flower (1) or in leaf (0); fresh spring green on the leaves; wet streets and
   * roofs after rain. The prototype district keeps its blossom (1) and dry streets.
   */
  uBlossom: { value: 1 },
  uFresh: { value: 0 },
  uWet: { value: 0 },
  uSat: { value: SATURATION },
  uSoft: { value: 0 },
  /** Clock for per-building lights (phase 4): hour 0–24 and day of the week (0 Monday). */
  uHour: { value: 12 },
  uDow: { value: 0 },
};

/**
 * Per-building lights (phase 4, L2). `aHours` is (open, close, closed-days mask) for a business, (-1, bedtime,
 * wake-up) for a home, or (0, 0, 0) for always lit (and for geometry without the attribute). Fades take half an
 * in-game hour, so a window never switches at once.
 */
export const HOURS_GLSL = `
float tcLit(vec3 h, float hour, float dow) {
  if (h.y < 0.5) return 1.0;
  if (h.x < -0.5) {
    float t = hour < 5.0 ? hour + 24.0 : hour;
    return t < 12.0 ? smoothstep(h.z - 0.3, h.z + 0.3, t) : 1.0 - smoothstep(h.y - 0.3, h.y + 0.3, t);
  }
  float closed = mod(floor(h.z / exp2(dow) + 0.001), 2.0);
  float open = smoothstep(h.x - 0.25, h.x + 0.25, hour) * (1.0 - smoothstep(h.y - 0.25, h.y + 0.25, hour));
  return max(0.12, (1.0 - closed) * open);
}`;

// three's PCF filter rotates its 5 samples by screen-space noise. That noise reshuffles every time the shadow map
// changes (the sun moves a little each frame), so shadow edges sparkle. This replaces it with a fixed grid of
// hardware-filtered taps (SHADOW_FILTER) with binomial weights: a smooth, noise-free soft edge.
const SHADOW_NOISE_BLOCK = /float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;[\s\S]*?\) \* 0\.2;/;
/** GLSL for an n x n grid of shadow taps `spacing` texels apart, weighted by binomial coefficients per axis. */
function shadowFilterGlsl(n: number, spacing: number): string {
  const w: number[] = [1];
  for (let i = 1; i < n; i++) w.push((w[i - 1] * (n - i)) / i);
  const total = w.reduce((a, b) => a + b, 0) ** 2;
  const lines: string[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const ox = (i - (n - 1) / 2) * spacing, oy = (j - (n - 1) / 2) * spacing;
    lines.push(`${((w[i] * w[j]) / total).toFixed(6)} * texture( shadowMap, vec3( shadowCoord.xy + vec2( ${ox.toFixed(3)}, ${oy.toFixed(3)} ) * texelSize, shadowCoord.z ) )`);
  }
  return `shadow = ${lines.join(" +\n\t\t\t\t\t")};`;
}

const STABLE_PCF_CHUNK = (() => {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (!SHADOW_NOISE_BLOCK.test(chunk)) {
    console.warn("[anime preview] three's shadow filter changed; stable shadow filter not applied");
    return chunk;
  }
  return chunk.replace(SHADOW_NOISE_BLOCK, shadowFilterGlsl(SHADOW_FILTER.taps, SHADOW_FILTER.spacing));
})();

// The preview lights the scene with one sun (the last directional light, no shadow map) and takes its shadow from
// two unlit shadow-only lights: one holds the shadow map for the current sun step, the other for the next step. Their shadows are cross-faded, so a shadow edge slides over smoothly
// instead of jumping a texel when the sun steps (round 4: the remaining tick). The shadow is then either kept in
// aSunShadow for the cel lighting below (A_CEL_SHADOW) or multiplied into the light as three normally does.
const DIR_BLOCK = /#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\n#endif/;
const SHADOW_ARGS = (i: number) =>
  `directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, directionalLightShadows[ ${i} ].shadowIntensity, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ]`;
const BLENDED_DIR_LIGHT = `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	getDirectionalLightInfo( directionalLights[ NUM_DIR_LIGHTS - 1 ], directLight );
	float aDirShadow = 1.0;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	if ( receiveShadow ) {
		aDirShadow = getShadow( ${SHADOW_ARGS(0)} );
		#if NUM_DIR_LIGHT_SHADOWS > 1
		aDirShadow = mix( aDirShadow, getShadow( ${SHADOW_ARGS(1)} ), uShadowBlend );
		#endif
		aDirShadow = mix( 1.0, aDirShadow, uShadowAmount );
	}
	#endif
	#ifdef A_CEL_SHADOW
	aSunShadow = aDirShadow;
	#else
	directLight.color *= aDirShadow;
	#endif
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`;
const LIGHTS_BEGIN = DIR_BLOCK.test(THREE.ShaderChunk.lights_fragment_begin)
  ? THREE.ShaderChunk.lights_fragment_begin.replace(DIR_BLOCK, BLENDED_DIR_LIGHT)
  : null;
if (!LIGHTS_BEGIN) console.warn("[anime preview] three's light chunk changed; blended cel shadows not applied");

/** Sun lighting with the two cross-faded shadow maps, for any lit preview material (call from onBeforeCompile). */
export function useBlendedSun(shader: { fragmentShader: string; uniforms: Record<string, THREE.IUniform> }): void {
  if (!LIGHTS_BEGIN) return;
  shader.uniforms.uShadowBlend = toonUniforms.uShadowBlend;
  shader.uniforms.uShadowAmount = toonUniforms.uShadowAmount;
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform float uShadowBlend;\nuniform float uShadowAmount;")
    .replace("#include <lights_fragment_begin>", LIGHTS_BEGIN);
}
const SHADE_BAND = (TOON_BANDS[0] / 255).toFixed(4);
const BAND_EASE = "0.04";
// Band thresholds of a NearestFilter gradient map with n texels sit at uv i/n, i.e. dot(N,L) = 2i/n - 1.
const TOON_BAND_GLSL = (() => {
  const b = TOON_BANDS.map((v) => v / 255), n = b.length, h = Number(BAND_EASE) / 2;
  let e = `float aToonBand( float d ) {\n  float t = ${b[0].toFixed(4)};\n`;
  for (let i = 1; i < n; i++) { const th = (2 * i) / n - 1; e += `  t += ${(b[i] - b[i - 1]).toFixed(4)} * smoothstep( ${(th - h).toFixed(4)}, ${(th + h).toFixed(4)}, d );\n`; }
  return e + "  return t;\n}\n";
})();
const TOON_LIGHT = `
${TOON_BAND_GLSL}varying vec3 vViewPosition;
uniform float uShadowFill;
float aSunShadow = 1.0;
struct ToonMaterial { vec3 diffuseColor; };
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  // Toon bands, as three's gradient map gives them, but each step eased over a sliver of sun angle
  // (BAND_EASE of dot(N, L)). A flat face still gets one flat tone; when the moving sun carries it across a
  // band it now fades over a few seconds instead of popping in one frame (the round-4 16:30 tick).
  float dotNL = dot( geometryNormal, directLight.direction );
  vec3 band = vec3( aToonBand( dotNL ) );
  // A face turned away from the sun is in its own shadow: say so, instead of reading the shadow map, which
  // at a low sun gives a dotted, flickering pattern on those walls. Eased for the same reason.
  float facing = smoothstep( 0.0, ${BAND_EASE}, dotNL );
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

/**
 * `lift` (0..1) brightens every colour towards white before lighting: the classic city's terrain, roads, trees and
 * cars were coloured for the old renderer and read too dark and saturated in the anime palette.
 */
/**
 * Wind for ambient motion (phase 3): trees built with `sway` bend a little at the crown. Only the colour pass
 * moves; shadow maps use the plain depth material, so shadows stay perfectly still (no flicker). uSway is 0
 * with reduced motion.
 */
export const windUniforms = { uWindTime: { value: 0 }, uSway: { value: 0.016 } };

/**
 * `road` (phase 5, AD): streets are ploughed and trodden, so lying snow stays thin and slushy on them (the street
 * plan still reads in winter), and they look wetter than roofs after rain.
 */
export function createToonMaterial(opts: { lift?: number; sway?: boolean; road?: boolean } = {}): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap() });
  const lift = opts.lift ?? 0;
  const sway = opts.sway === true;
  const road = opts.road === true;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, toonUniforms);
    if (sway) {
      Object.assign(shader.uniforms, windUniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uWindTime;\nuniform float uSway;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
#ifdef USE_INSTANCING
{
  vec4 aW = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float aBend = smoothstep(0.1, 0.45, position.y) * uSway;
  transformed.x += aBend * sin(uWindTime * 1.3 + aW.x * 0.37 + aW.z * 0.21);
  transformed.z += aBend * 0.6 * cos(uWindTime * 1.05 + aW.z * 0.29 - aW.x * 0.13);
}
#endif`,
        );
    }
    if (lift > 0) shader.fragmentShader = "#define A_LIFT " + lift.toFixed(3) + "\n" + shader.fragmentShader;
    if (road) shader.fragmentShader = "#define A_ROAD\n" + shader.fragmentShader;
    useStableShadows(shader);
    if (LIGHTS_BEGIN) {
      shader.fragmentShader = shader.fragmentShader.replace("#include <lights_toon_pars_fragment>", "#define A_CEL_SHADOW\n" + TOON_LIGHT);
      useBlendedSun(shader);
    }
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aGlow;\nattribute vec3 aHours;\nuniform float uHour;\nuniform float uDow;\nuniform float uBlossom;\nvarying float vGlow;\nvarying float vHeight;\nvarying float vLit;" + HOURS_GLSL)
      // Fallen petals (A_GLOW_PETALS) sink out of sight when the trees are in leaf.
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = aGlow;\nvHeight = position.y;\nvLit = tcLit(aHours, uHour, uDow);\nif (aGlow > 7.5) transformed.y -= (1.0 - uBlossom) * 0.06;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGlow;\nuniform float uSoft;\nuniform float uSat;\nuniform vec3 uWarm;\nuniform float uAutumn;\nuniform float uWinter;\nuniform float uSnowCover;\nuniform float uBlossom;\nuniform float uFresh;\nuniform float uWet;\nvarying float vGlow;\nvarying float vHeight;\nvarying float vLit;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
#ifdef A_LIFT
diffuseColor.rgb = 1.0 - (1.0 - diffuseColor.rgb) * (1.0 - A_LIFT);
#endif
float aLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
diffuseColor.rgb = max(mix(vec3(aLum), diffuseColor.rgb, uSat), 0.0);
// Daytime softening: calm the strongest colours (pale walls are left alone), then lift towards a warm cream.
float aChroma = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(aLum), uSoft * 0.18 * smoothstep(0.2, 0.6, aChroma));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 0.95, 0.9), uSoft * 0.1 * (1.0 - aLum * 0.5));
// Phase 5, AD. A cherry tree out of flower is a green tree, so the seasons below then turn it like any other.
// (The fallen petals under it sink into the ground in the vertex shader.)
float aBloom = step(6.5, vGlow) * step(vGlow, 7.5);
vec3 aInLeaf = mix(vec3(0.36, 0.56, 0.3), vec3(0.42, 0.66, 0.3), fract(aLum * 23.0)) * (0.8 + aLum * 0.3);
diffuseColor.rgb = mix(diffuseColor.rgb, aInLeaf, aBloom * (1.0 - uBlossom));
// Seasons: green that stands above the ground (leaves, hedges; not lawns) turns gold and red in autumn and
// pale and bare in winter; in spring it is a lighter, fresher green.
float aLeaf = smoothstep(0.03, 0.12, diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) * smoothstep(0.06, 0.16, vHeight);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.08, 1.1, 0.82) + vec3(0.04, 0.05, 0.0), uFresh * aLeaf * 0.6);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.5, 0.2) * (0.6 + aLum * 0.7), uAutumn * aLeaf * 0.85);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.58, 0.54) * (0.7 + aLum * 0.5), uWinter * aLeaf * 0.7);
float aSelf = 0.0;
float aWin = 0.0;
if (vGlow > 6.5) { }
else if (vGlow > 5.5) { aSelf = 0.18 * (1.0 - uGlow); }
else if (vGlow > 4.5) { aWin = uGlow * vLit; diffuseColor.rgb = mix(diffuseColor.rgb, uWarm, uGlow * vLit); }
else if (vGlow > 3.5) { aSelf = 1.0; }`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
// Lying snow on everything that faces up (not on glowing signs and windows).
float aUp = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
float aPlain = max(step(vGlow, 3.5), step(6.5, vGlow));
#ifdef A_ROAD
float aSnowK = 0.38;
#else
float aSnowK = 1.0;
#endif
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.94, 0.96, 1.0), uSnowCover * aSnowK * smoothstep(0.55, 0.85, aUp) * aPlain);
// Phase 5, AD: wet after rain. Up-facing surfaces darken, grey ones (roads, paving, slate) most, with a cool sheen.
float aGrey = 1.0 - smoothstep(0.06, 0.22, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));
float aDamp = uWet * smoothstep(0.35, 0.9, aUp) * aPlain * (1.0 - uSnowCover * aSnowK);
#ifdef A_ROAD
aDamp *= 1.25;
#endif
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.7, 0.74, 0.82), aDamp * (0.35 + 0.45 * aGrey));`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * aSelf * (0.22 + uGlow * 0.9);
totalEmissiveRadiance += uWarm * aWin * 1.9;`,
      );
  };
  m.customProgramCacheKey = () => (lift > 0 ? `tiny-city-toon-lift-${lift}` : "tiny-city-toon") + (sway ? "-sway" : "") + (road ? "-road" : "");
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
  vec4 local = vec4(position, 1.0);
  vec3 on = aOutline;
  #ifdef USE_INSTANCING
  local = instanceMatrix * local;
  on = mat3(instanceMatrix) * on;
  #endif
  vec4 mvPosition = modelViewMatrix * local;
  vec4 clip = projectionMatrix * mvPosition;
  vec3 n = normalize(normalMatrix * on);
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
