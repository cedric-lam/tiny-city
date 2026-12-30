// Keyboard bindings (phase 5, AF): every game key can be changed in Settings → Keys. Pure functions over plain
// event-like objects, so tests drive them without a browser; the bindings are kept in localStorage.
// Fixed keys (not remappable): arrows pan, Shift+arrows move the map cursor, Enter clicks there, Esc cancels or
// closes, Tab moves focus, Ctrl+Z / Ctrl+Y undo and redo, Ctrl+C copies a selection, Delete clears it,
// Alt+1–9 jump to places.
import { PALETTE } from "./tools";

export type KeyAction =
  | "panUp" | "panDown" | "panLeft" | "panRight" | "turnLeft" | "turnRight" | "zoomIn" | "zoomOut"
  | "walk" | "pause" | "photo" | "minimap" | "places" | "rotate"
  | `tool:${string}`;

/** Camera keys are held down (read every frame), so they take a plain key without Shift. */
export const HELD_ACTIONS: readonly KeyAction[] = ["panUp", "panDown", "panLeft", "panRight", "turnLeft", "turnRight", "zoomIn", "zoomOut"];
const BASE: [KeyAction, string][] = [
  ["panUp", "W"], ["panDown", "S"], ["panLeft", "A"], ["panRight", "D"], ["turnLeft", "Q"], ["turnRight", "E"], ["zoomIn", "="], ["zoomOut", "-"],
  ["walk", "G"], ["pause", "Space"], ["photo", "Shift+P"], ["minimap", "N"], ["places", "F"], ["rotate", "R"],
];
/** Tool keys come from the tool palette (each button that has a key). */
const TOOLS: [KeyAction, string][] = PALETTE.flatMap((g) => g.buttons.filter((b) => b.key).map((b): [KeyAction, string] => [`tool:${b.id}`, b.key!.toUpperCase()]));
export const KEY_ACTIONS: readonly KeyAction[] = [...BASE, ...TOOLS].map(([a]) => a);
export type KeyBindings = Record<KeyAction, string>;
export const DEFAULT_KEYS: KeyBindings = Object.fromEntries([...BASE, ...TOOLS]) as KeyBindings;

/** Keys that keep their fixed meaning (or are modifiers) and cannot be bound. */
export const RESERVED = new Set(["Escape", "Tab", "Enter", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Shift", "Control", "Alt", "Meta", "AltGraph", "CapsLock", "Backspace", "Delete", "ContextMenu", "OS", "Dead", "Unidentified", "Process"]);

export interface KeyLike {
  key: string;
  code?: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
}

/** The name of a key as bindings store it: "W", "7", "=", "Space", "F2". Digits by position, so Shift+1 is "1". */
export function keyName(e: KeyLike): string {
  if (e.key === " " || e.code === "Space") return "Space";
  if (e.code && /^Digit\d$/.test(e.code)) return e.code.slice(5);
  if (e.code && /^Numpad\d$/.test(e.code)) return e.code.slice(6);
  return e.key.length === 1 ? e.key.toUpperCase() : e.key;
}

/** "Shift+P", "G", … or null when Ctrl, Alt or Meta is held (those stay with the browser and the fixed keys). */
export function comboOf(e: KeyLike): string | null {
  if (e.ctrlKey || e.altKey || e.metaKey) return null;
  const k = keyName(e);
  if (k === "Shift") return null;
  return (e.shiftKey && k !== "Space" ? "Shift+" : "") + k;
}

/** A combo that may be bound to `action`. "" (no key) is allowed. */
export function validCombo(combo: string, action?: KeyAction): boolean {
  if (combo === "") return true;
  const m = /^(Shift\+)?(.+)$/.exec(combo);
  if (!m) return false;
  const k = m[2];
  if (RESERVED.has(k)) return false;
  if (!(k.length === 1 || k === "Space" || /^F([1-9]|1[0-2])$/.test(k) || /^(Home|End|PageUp|PageDown|Insert)$/.test(k))) return false;
  if (k.length === 1 && !/^[A-Z0-9`\-=[\]\\;',./]$/.test(k)) return false;
  if (m[1] && action && HELD_ACTIONS.includes(action)) return false;
  return true;
}

/** Bindings from storage, repaired: unknown actions get their default, bad keys their default. */
export function parseKeys(raw: unknown): KeyBindings {
  const r = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_KEYS };
  for (const a of KEY_ACTIONS) {
    const v = r[a];
    if (typeof v === "string" && validCombo(v, a)) out[a] = v;
  }
  return out;
}

/** Groups of actions that share a key (each group has two or more). */
export function conflicts(map: KeyBindings): KeyAction[][] {
  const by = new Map<string, KeyAction[]>();
  for (const a of KEY_ACTIONS) if (map[a]) by.set(map[a], [...(by.get(map[a]) ?? []), a]);
  return [...by.values()].filter((g) => g.length > 1);
}

/** The action bound to a combo. */
export function actionFor(map: KeyBindings, combo: string | null): KeyAction | null {
  if (!combo) return null;
  for (const a of KEY_ACTIONS) if (map[a] === combo) return a;
  return null;
}

/**
 * Bind a combo to an action. If another action had it, the two swap keys (so nothing is ever bound twice).
 * Returns the new bindings and the action that moved, or an error for a key that cannot be used.
 */
export function assign(map: KeyBindings, action: KeyAction, combo: string): { ok: true; map: KeyBindings; swapped: KeyAction | null } | { ok: false; reason: "reserved" | "shift" } {
  if (!validCombo(combo, action)) return { ok: false, reason: /^Shift\+/.test(combo) && validCombo(combo.slice(6), action) ? "shift" : "reserved" };
  const out = { ...map };
  const other = actionFor(map, combo);
  if (other && other !== action) {
    // The other action takes this one's old key, if it may have it; otherwise it is left without a key.
    out[other] = validCombo(map[action], other) ? map[action] : "";
  }
  out[action] = combo;
  return { ok: true, map: out, swapped: other && other !== action ? other : null };
}

/** The lower-case `KeyboardEvent.key` a held binding matches ("Space" -> " "). */
export function heldKey(combo: string): string {
  return combo === "Space" ? " " : combo.toLowerCase();
}

const STORE = "tiny-city.keys";

export function loadKeys(): KeyBindings {
  try {
    return parseKeys(JSON.parse(localStorage.getItem(STORE) ?? "{}"));
  } catch {
    return { ...DEFAULT_KEYS };
  }
}

export function saveKeys(map: KeyBindings): void {
  try {
    // Only what differs from the defaults, so new actions in later versions get their default key.
    const diff = Object.fromEntries(KEY_ACTIONS.filter((a) => map[a] !== DEFAULT_KEYS[a]).map((a) => [a, map[a]]));
    localStorage.setItem(STORE, JSON.stringify(diff));
  } catch {
    // Storage blocked: the keys last for this visit.
  }
}

/** The live bindings (read by the renderer, the board input, the HUD and main). */
export const keys: { map: KeyBindings; listeners: (() => void)[] } = { map: { ...DEFAULT_KEYS }, listeners: [] };

export function setKeys(map: KeyBindings): void {
  keys.map = map;
  for (const f of keys.listeners) f();
}

/** Shown on buttons and in help: "Shift+P" stays, "Space" is a word, the rest as is. */
export function keyLabel(combo: string): string {
  return combo;
}
