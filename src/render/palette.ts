// Overlay and marker colours (phase 5, AF), chosen to stay apart for the common colour-vision differences
// (Okabe–Ito palette), and each paired with a pattern or a shape so nothing depends on colour alone.
// Pure numbers (sRGB 0..1): the overlay shader and the trouble markers use them, and a test simulates protanopia,
// deuteranopia and tritanopia on them.
export type RGB = [number, number, number];

export const OKABE_ITO: Record<string, RGB> = {
  orange: [0.902, 0.624, 0.0],
  sky: [0.337, 0.706, 0.914],
  green: [0.0, 0.62, 0.451],
  yellow: [0.941, 0.894, 0.259],
  blue: [0.0, 0.447, 0.698],
  vermillion: [0.835, 0.369, 0.0],
  purple: [0.8, 0.475, 0.655],
  grey: [0.62, 0.62, 0.66],
};
const O = OKABE_ITO;

/**
 * Utility networks, by overlay value: 1 line working, 2 line strained, 3 line without a plant, 4 building served,
 * 5 partly served, 6 not served. Patterns: lines solid / dashed / sparse; buildings solid / dotted / cross-hatched.
 */
export const NETWORK_STATES: { name: string; colour: RGB; pattern: "solid" | "dashed" | "sparse" | "dots" | "hatch" }[] = [
  { name: "line ok", colour: O.sky, pattern: "solid" },
  { name: "line strained", colour: O.orange, pattern: "dashed" },
  { name: "line without plant", colour: O.grey, pattern: "sparse" },
  { name: "served", colour: O.green, pattern: "solid" },
  { name: "partly served", colour: O.yellow, pattern: "dots" },
  { name: "not served", colour: O.vermillion, pattern: "hatch" },
];

/** Zones: homes, shops, offices (with dots, stripes and checks). */
export const ZONE_COLOURS: RGB[] = [O.green, O.blue, O.orange];

/** Trouble markers: fire, water, power cut (also different shapes: flame cone, drop, bolt diamond). */
export const TROUBLE_COLOURS: Record<"fire" | "water" | "powerCut", RGB> = { fire: O.vermillion, water: O.blue, powerCut: O.yellow };

/** Value layers: dark blue to teal to yellow (a perceptual ramp that reads the same with any colour vision). */
export const RAMP: RGB[] = [[0.15, 0.2, 0.55], [0.15, 0.62, 0.6], [0.98, 0.88, 0.3]];

export const glsl = (c: RGB): string => `vec3(${c.map((v) => v.toFixed(3)).join(", ")})`;
export const hex = (c: RGB): number => (Math.round(c[0] * 255) << 16) | (Math.round(c[1] * 255) << 8) | Math.round(c[2] * 255);
