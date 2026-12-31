// Phase 5, AF: accessibility and comfort, the parts that can be checked without a browser: key bindings
// (remapping, swaps, reserved keys, storage repair) and the overlay colours under simulated colour-vision
// deficiencies (Machado et al. 2009, full severity), compared with the phase 4 colours.
import { describe, expect, it } from "vitest";
import { DEFAULT_KEYS, HELD_ACTIONS, KEY_ACTIONS, actionFor, assign, comboOf, conflicts, heldKey, keyName, parseKeys, validCombo } from "../../src/ui/keymap";
import { NETWORK_STATES, RAMP, TROUBLE_COLOURS, ZONE_COLOURS, type RGB } from "../../src/render/palette";
import { TOUR_STEPS } from "../../src/ui/guided-tour";
import { STRINGS } from "../../src/ui/i18n";

describe("key bindings (phase 5, AF)", () => {
  it("every action has a default key, and no two share one", () => {
    for (const a of KEY_ACTIONS) expect(DEFAULT_KEYS[a], a).toBeTruthy();
    expect(conflicts(DEFAULT_KEYS)).toEqual([]);
    expect(KEY_ACTIONS.length).toBeGreaterThan(30);
    // The phase 4 keys are the defaults.
    expect(DEFAULT_KEYS).toMatchObject({ panUp: "W", turnLeft: "Q", walk: "G", photo: "Shift+P", minimap: "N", places: "F", rotate: "R", "tool:road": "1", "tool:library": "K", "tool:select": "V" });
  });

  it("reads keys the same on any layout position: digits by position, Space by name, Ctrl and Alt left alone", () => {
    expect(keyName({ key: "!", code: "Digit1", shiftKey: true })).toBe("1");
    expect(comboOf({ key: "P", code: "KeyP", shiftKey: true })).toBe("Shift+P");
    expect(comboOf({ key: " ", code: "Space", shiftKey: true })).toBe("Space");
    expect(comboOf({ key: "z", code: "KeyZ", ctrlKey: true })).toBeNull();
    expect(comboOf({ key: "1", code: "Digit1", altKey: true })).toBeNull();
    expect(comboOf({ key: "Shift", code: "ShiftLeft", shiftKey: true })).toBeNull();
    expect(actionFor(DEFAULT_KEYS, comboOf({ key: "g", code: "KeyG" }))).toBe("walk");
    expect(actionFor(DEFAULT_KEYS, comboOf({ key: "3", code: "Digit3" }))).toBe("tool:house");
  });

  it("assigning a used key swaps the two; fixed keys and Shift on camera keys are refused", () => {
    const r = assign(DEFAULT_KEYS, "walk", "N");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.map.walk).toBe("N");
    expect(r.map.minimap).toBe("G");
    expect(r.swapped).toBe("minimap");
    expect(conflicts(r.map)).toEqual([]);
    for (const k of ["Escape", "Tab", "Enter", "ArrowUp", "Delete", "Shift+Escape"]) expect(assign(DEFAULT_KEYS, "walk", k)).toEqual({ ok: false, reason: "reserved" });
    expect(assign(DEFAULT_KEYS, "panUp", "Shift+I")).toEqual({ ok: false, reason: "shift" });
    // A camera key that takes a tool key whose old key had Shift: the tool keeps a key it may have.
    const p = assign(DEFAULT_KEYS, "panUp", "1");
    expect(p.ok && p.map["tool:road"]).toBe("W");
    const q = assign(DEFAULT_KEYS, "photo", "W");
    expect(q.ok && q.map.panUp).toBe("");
    expect(heldKey("Space")).toBe(" ");
    expect(heldKey("=")).toBe("=");
    for (const a of HELD_ACTIONS) expect(validCombo(DEFAULT_KEYS[a], a)).toBe(true);
  });

  it("stored bindings are repaired: unknown actions dropped, bad keys back to default", () => {
    const m = parseKeys({ walk: "T", minimap: "Escape", photo: 5, nonsense: "Q", panUp: "Shift+W", "tool:road": "F12" });
    expect(m.walk).toBe("T");
    expect(m.minimap).toBe("N");
    expect(m.photo).toBe("Shift+P");
    expect(m.panUp).toBe("W");
    expect(m["tool:road"]).toBe("F12");
    expect("nonsense" in m).toBe(false);
    expect(parseKeys("x")).toEqual(DEFAULT_KEYS);
    expect(parseKeys(null)).toEqual(DEFAULT_KEYS);
  });
});

// ---- colour vision -----------------------------------------------------------------------------------------

const MACHADO: Record<string, number[][]> = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
};
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function lab(rgb: RGB, vision: string): [number, number, number] {
  const l = rgb.map(lin);
  const M = MACHADO[vision];
  const s = M.map((row) => Math.min(1, Math.max(0, row[0] * l[0] + row[1] * l[1] + row[2] * l[2])));
  const X = 0.4124 * s[0] + 0.3576 * s[1] + 0.1805 * s[2], Y = 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2], Z = 0.0193 * s[0] + 0.1192 * s[1] + 0.9505 * s[2];
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(X / 0.95047), fy = f(Y), fz = f(Z / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
const dE = (a: RGB, b: RGB, v: string) => {
  const p = lab(a, v), q = lab(b, v);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};
/** Smallest difference between any two colours of a set, under one kind of colour vision. */
const minPair = (set: RGB[], v: string) => {
  let m = Infinity;
  for (let i = 0; i < set.length; i++) for (let j = i + 1; j < set.length; j++) m = Math.min(m, dE(set[i], set[j], v));
  return m;
};
const VISIONS = ["normal", "protanopia", "deuteranopia", "tritanopia"];
/** The phase 4 colours (before AF), for comparison. */
const OLD_BUILDINGS: RGB[] = [[0.35, 0.85, 0.4], [1.0, 0.72, 0.25], [0.95, 0.3, 0.3]];
const OLD_TROUBLES: RGB[] = [[1, 0.439, 0.188], [0.251, 0.659, 1], [1, 0.878, 0.251]];

describe("overlay colours for every colour vision (phase 5, AF)", () => {
  const buildings = NETWORK_STATES.slice(3).map((s) => s.colour);
  const lines = NETWORK_STATES.slice(0, 3).map((s) => s.colour);
  const report: Record<string, Record<string, number>> = {};

  it("served, partly served and not served stay apart, more than with the old colours", () => {
    for (const v of VISIONS) {
      const now = minPair(buildings, v), old = minPair(OLD_BUILDINGS, v);
      report[v] = { buildingsNow: Math.round(now), buildingsOld: Math.round(old), linesNow: Math.round(minPair(lines, v)), zones: Math.round(minPair(ZONE_COLOURS, v)), troublesNow: Math.round(minPair(Object.values(TROUBLE_COLOURS), v)), troublesOld: Math.round(minPair(OLD_TROUBLES, v)) };
      expect(now, v).toBeGreaterThan(20);
      expect(minPair(lines, v), v).toBeGreaterThan(15);
      expect(minPair(ZONE_COLOURS, v), v).toBeGreaterThan(15);
      expect(minPair(Object.values(TROUBLE_COLOURS), v), v).toBeGreaterThan(20);
    }
    // The worst case got better: the old served / not-served pair nearly merged for red-green colour vision.
    const worst = (set: RGB[]) => Math.min(...VISIONS.map((v) => minPair(set, v)));
    expect(worst(buildings)).toBeGreaterThan(worst(OLD_BUILDINGS) * 1.5);
    expect(worst(Object.values(TROUBLE_COLOURS))).toBeGreaterThan(worst(OLD_TROUBLES));
    // Printed for docs/phase5.md.
    console.log("colour-vision ΔE (min pair):", JSON.stringify(report));
  });

  it("nothing depends on colour alone: every state has its own pattern, the value ramp rises in lightness", () => {
    const pats = (xs: typeof NETWORK_STATES) => new Set(xs.map((s) => s.pattern)).size;
    expect(pats(NETWORK_STATES.slice(0, 3))).toBe(3);
    expect(pats(NETWORK_STATES.slice(3))).toBe(3);
    for (const v of VISIONS) {
      const L = RAMP.map((c) => lab(c, v)[0]);
      expect(L[0] < L[1] && L[1] < L[2], v).toBe(true);
    }
  });
});

describe("guided tour (phase 5, AF)", () => {
  it("every step has words in three languages, and the keys it names are filled in", () => {
    expect(TOUR_STEPS.length).toBeGreaterThanOrEqual(6);
    for (const s of TOUR_STEPS) for (const k of [s.title, s.body]) {
      const e = STRINGS[k];
      expect(e?.en && e["zh-Hant"] && e.ja, k).toBeTruthy();
      for (const lang of ["en", "zh-Hant", "ja"] as const) {
        const vars = [...e[lang].matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
        for (const v of vars) expect(["pan", "turn", "zoom", "walk", "minimap", "pause", "photo"], `${k} ${lang} {${v}}`).toContain(v);
      }
    }
  });
});
