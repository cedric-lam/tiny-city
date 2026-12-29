// File checker (phase 5, AE): reads a pack, scenario, blueprint (district kit) or campaign file and explains every
// problem in plain words, with the line it is on and the value found there. It only reads: the same validators the
// game uses decide what is accepted, and nothing in any file is ever run. Pure (no DOM), so it is tested directly.
import { PACK_MAX_BYTES, validatePack } from "./content-pack";
import { BLUEPRINT_FORMAT, parseBlueprint } from "./blueprint";
import { SCENARIO_FORMAT, parseScenario } from "./scenario";

export type CheckKind = "pack" | "scenario" | "blueprint" | "campaign";
const FORMATS: Record<string, CheckKind> = { "tiny-city-pack": "pack", [SCENARIO_FORMAT]: "scenario", [BLUEPRINT_FORMAT]: "blueprint", "tiny-city-campaign": "campaign" };
/** Largest text the checker reads (a scenario may carry a whole city). */
export const CHECK_MAX = 6_000_000;

export interface Problem {
  /** JSON path without the root word ("items[3].price"); "" is the whole file. */
  path: string;
  /** Reason code (translated by the UI as check.r.<code>) and its values. */
  code: string;
  vars: Record<string, string>;
  /** 1-based line of the value (or of the nearest enclosing value that exists). */
  line?: number;
  /** The value found there, shortened. */
  value?: string;
  /** A warning does not stop the file from loading. */
  warning?: boolean;
}

export interface CheckReport {
  kind: CheckKind | null;
  ok: boolean;
  problems: Problem[];
  /** What the file holds when it is fine (counts and names). */
  summary: Record<string, string | number>;
}

// ---- a JSON scanner that records the line of every value -------------------------------------------------

interface Scan {
  lines: Map<string, number>;
  error?: { line: number; column: number };
}

/** Lines of every value by path ("" root, ".a", ".a[0].b"). Stops at the first syntax error and says where. */
export function scanJson(text: string): Scan {
  const lines = new Map<string, number>();
  let i = 0, line = 1, lineStart = 0;
  const n = text.length;
  const fail = (): never => {
    throw { line, column: i - lineStart + 1 };
  };
  const ws = () => {
    while (i < n) {
      const c = text.charCodeAt(i);
      if (c === 10) { line++; i++; lineStart = i; }
      else if (c === 32 || c === 9 || c === 13) i++;
      else break;
    }
  };
  const str = (): string => {
    if (text[i] !== '"') fail();
    i++;
    let out = "";
    while (i < n) {
      const c = text[i];
      if (c === '"') { i++; return out; }
      if (c === "\n" || text.charCodeAt(i) < 32) fail();
      if (c === "\\") {
        const e = text[i + 1];
        if (e === "u") { if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) { i++; fail(); } out += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16)); i += 6; continue; }
        if (!'"\\/bfnrt'.includes(e ?? "x")) { i++; fail(); }
        out += e;
        i += 2;
        continue;
      }
      out += c;
      i++;
    }
    return fail();
  };
  const value = (path: string, depth: number): void => {
    if (depth > 64) fail();
    ws();
    lines.set(path, line);
    const c = text[i];
    if (c === "{") {
      i++;
      ws();
      if (text[i] === "}") { i++; return; }
      for (;;) {
        ws();
        const k = str();
        ws();
        if (text[i] !== ":") fail();
        i++;
        value(`${path}.${k}`, depth + 1);
        ws();
        if (text[i] === ",") { i++; continue; }
        if (text[i] === "}") { i++; return; }
        fail();
      }
    }
    if (c === "[") {
      i++;
      ws();
      if (text[i] === "]") { i++; return; }
      for (let k = 0; ; k++) {
        value(`${path}[${k}]`, depth + 1);
        ws();
        if (text[i] === ",") { i++; continue; }
        if (text[i] === "]") { i++; return; }
        fail();
      }
    }
    if (c === '"') { str(); return; }
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i, i + 40));
    if (m && m[0]) { i += m[0].length; return; }
    for (const w of ["true", "false", "null"]) if (text.startsWith(w, i)) { i += w.length; return; }
    fail();
  };
  try {
    value("", 0);
    ws();
    if (i < n) fail();
    return { lines };
  } catch (e) {
    if (e && typeof e === "object" && "line" in e) return { lines, error: e as { line: number; column: number } };
    return { lines, error: { line, column: i - lineStart + 1 } };
  }
}

// ---- reasons --------------------------------------------------------------------------------------------

/** The validators' English reasons, as codes the UI translates (check.r.<code>). Order matters. */
const REASONS: [RegExp, string, string[]][] = [
  [/^unknown field$/, "unknownField", []],
  [/^must be text$|^not text$/, "text", []],
  [/^must be (\d+) to (\d+) characters$/, "textLength", ["a", "b"]],
  [/^contains control characters$/, "control", []],
  [/^must be a list(?: of text)?$/, "list", []],
  [/^must be (?:a JSON|an) object$/, "object", []],
  [/^at most (\d+)$/, "atMost", ["a"]],
  [/^list of at most (\d+) building kinds/, "kinds", ["a"]],
  [/^list of at most (\d+)(?: lines)?$/, "listAtMost", ["a"]],
  [/^list of 1 to (\d+)$/, "listRange", ["a"]],
  [/^lower-case letters, digits and _/, "id", []],
  [/^duplicate "(.*)"$/, "duplicate", ["a"]],
  [/^style one of (.+); size one of (.+); seed whole number 0 to (\d+)$/, "map", ["a", "b", "c"]],
  [/^one of the furniture glyphs, furniture only$/, "glyph", []],
  [/^one of (.+)$/, "oneOf", ["a"]],
  [/^whole number (-?\d+) to (\d+)$/, "whole", ["a", "b"]],
  [/^number (\d+) to (\d+)$/, "number", ["a", "b"]],
  [/^a colour like (#[0-9a-fA-F]{6})$/, "colour", ["a"]],
  [/^a colour or null$/, "colourOrNull", []],
  [/^like (#[0-9a-fA-F]{6}), clothing only$/, "colourClothing", ["a"]],
  [/^true or false$/, "bool", []],
  [/^like (\d+\.\d+\.\d+)$/, "semver", ["a"]],
  [/^needs version (\d+)$/, "needsVersion", ["a"]],
  [/^colour and glyph need version 3$/, "needsVersion3", []],
  [/^must be "(.+)"$/, "mustBe", ["a"]],
  [/^made for a newer Tiny City \(format (\d+)\)$/, "newer", ["a"]],
  [/^must be 1, 2 or 3$/, "version", []],
  [/^not valid JSON$/, "json", []],
  [/^larger than (\d+) bytes$/, "tooBig", ["a"]],
  [/^a pack cannot require itself$/, "selfRequire", []],
  [/^only for furniture$/, "furnitureOnly", []],
  [/^list of (.+)$/, "listOf", ["a"]],
  [/^a pack id$/, "packId", []],
  [/^a building kind \(not your house\)$/, "kind", []],
  [/^a city file as text$/, "cityText", []],
  [/^type \(not kind\) and weight 0 to 1000$/, "bonus", []],
  [/^\[x, z, value\]: x 0 to (\d+), z 0 to (\d+), value 1 to (\d+)$/, "cell", ["a", "b", "c"]],
  [/^\[kind, x, z, turn, look\]$/, "bpBuilding", []],
  [/^must fit inside the (\d+) x (\d+) area$/, "fit", ["a", "b"]],
  [/^storage full$/, "storage", []],
];

export function reasonCode(reason: string): { code: string; vars: Record<string, string> } {
  for (const [re, code, names] of REASONS) {
    const m = re.exec(reason);
    if (m) return { code, vars: Object.fromEntries(names.map((k, i) => [k, m[i + 1]])) };
  }
  return { code: "other", vars: { a: reason } };
}

/** Field names that look like attempts to put code in a file; called out as such (they are refused anyway). */
const CODE_FIELDS = /^(script|scripts|code|eval|js|javascript|html|function|onload|onclick|on[a-z]+|exec|import|require_js|worker)$/i;
const CODE_TEXT = /<\s*script|javascript:|on[a-z]+\s*=|<\s*iframe|<\s*img[^>]*\bsrc/i;
/** Top-level fields each kind reads; scenarios, blueprints and campaigns skip any others (said as a warning). */
const KNOWN: Record<Exclude<CheckKind, "pack">, string[]> = {
  scenario: ["format", "v", "name", "description", "days", "startMoney", "objectives", "city", "key", "map", "setup", "setupSize", "constraints", "bonus"],
  blueprint: ["format", "v", "name", "w", "d", "roads", "ways", "zones", "trees", "buildings"],
  campaign: ["format", "name", "chapters", "done", "playing"],
};

// ---- the checker ----------------------------------------------------------------------------------------

/** Value at a path, shortened for display. */
function valueAt(root: unknown, path: string): string | undefined {
  let v: unknown = root;
  for (const part of path.match(/\.[^.[\]]+|\[\d+\]/g) ?? []) {
    if (v === null || typeof v !== "object") return undefined;
    v = part.startsWith("[") ? (v as unknown[])[Number(part.slice(1, -1))] : (v as Record<string, unknown>)[part.slice(1)];
  }
  if (v === undefined) return undefined;
  const s = typeof v === "string" ? JSON.stringify(v) : Array.isArray(v) ? `[${v.length}]` : v && typeof v === "object" ? "{…}" : String(v);
  return s.length > 48 ? s.slice(0, 45) + "…" : s;
}

/** Line of a path, or of its nearest enclosing value. */
function lineOf(lines: Map<string, number>, path: string): number | undefined {
  let p = path;
  for (;;) {
    const l = lines.get(p);
    if (l !== undefined) return l;
    if (!p) return undefined;
    const cut = Math.max(p.lastIndexOf("."), p.lastIndexOf("["));
    p = cut <= 0 ? "" : p.slice(0, cut);
  }
}

/** "pack.items[3].price" -> "items[3].price"; "pack" -> "". */
const stripRoot = (p: string) => p.replace(/^[a-z]+/, "").replace(/^\./, "");

function problem(lines: Map<string, number>, root: unknown, path: string, reason: string, prefix = ""): Problem {
  const rel = prefix + stripRoot(path);
  const dotted = rel ? (rel.startsWith("[") ? rel : "." + rel) : "";
  const { code, vars } = reasonCode(reason);
  const field = /\.([^.[\]]+)$/.exec(dotted)?.[1] ?? "";
  const out: Problem = { path: rel, code: code === "unknownField" && CODE_FIELDS.test(field) ? "codeField" : code, vars, line: lineOf(lines, dotted), value: valueAt(root, dotted) };
  if (out.value === undefined) delete out.value;
  if (out.line === undefined) delete out.line;
  return out;
}

/** Text that looks like HTML or script: allowed (it is shown as plain text), but worth a word. */
function codeLikeText(root: unknown, lines: Map<string, number>): Problem[] {
  const out: Problem[] = [];
  const walk = (v: unknown, path: string) => {
    if (out.length >= 5) return;
    if (typeof v === "string" && v.length < 100_000 && CODE_TEXT.test(v)) out.push({ path: path.replace(/^\./, ""), code: "codeText", vars: {}, line: lineOf(lines, path), value: valueAt(root, path), warning: true });
    else if (Array.isArray(v)) v.slice(0, 5000).forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (k !== "city") walk(x, `${path}.${k}`);
  };
  walk(root, "");
  return out;
}

/** Check a file's text. Never throws. */
export function checkText(text: string): CheckReport {
  const report: CheckReport = { kind: null, ok: false, problems: [], summary: {} };
  if (typeof text !== "string" || !text.trim()) {
    report.problems.push({ path: "", code: "empty", vars: {} });
    return report;
  }
  if (text.length > CHECK_MAX) {
    report.problems.push({ path: "", code: "tooBig", vars: { a: String(CHECK_MAX) } });
    return report;
  }
  const scan = scanJson(text);
  if (scan.error) {
    report.problems.push({ path: "", code: "syntax", vars: { line: String(scan.error.line), column: String(scan.error.column) }, line: scan.error.line });
    return report;
  }
  const raw = JSON.parse(text) as unknown;
  const L = scan.lines;
  const fmt = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>).format : undefined;
  const kind = typeof fmt === "string" ? FORMATS[fmt] : undefined;
  if (!kind) {
    report.problems.push({ path: "format", code: "format", vars: { a: Object.keys(FORMATS).join(", ") }, line: lineOf(L, ".format") ?? 1, ...(fmt !== undefined ? { value: valueAt(raw, ".format") } : {}) });
    return report;
  }
  report.kind = kind;
  const o = raw as Record<string, unknown>;
  if (kind === "pack") {
    if (text.length > PACK_MAX_BYTES) report.problems.push({ path: "", code: "tooBig", vars: { a: String(PACK_MAX_BYTES) } });
    const r = validatePack(raw);
    if (r.ok) {
      const p = r.pack;
      report.summary = { id: p.id, name: p.name, version: p.packVersion, items: p.items.length, looks: p.looks.length, radio: p.radio.length, dialogue: p.dialogue.length };
    } else
      for (const e of r.errors) {
        const cut = e.indexOf(": ");
        report.problems.push(problem(L, raw, cut < 0 ? "pack" : e.slice(0, cut), cut < 0 ? e : e.slice(cut + 2)));
      }
  } else if (kind === "scenario") {
    const r = parseScenario(raw);
    if (r.ok) report.summary = { name: r.scenario.name, format: r.scenario.v, objectives: r.scenario.objectives.length, days: r.scenario.days, ownMap: r.scenario.map ? 1 : 0 };
    else report.problems.push(r.problem ? problem(L, raw, r.problem.path, r.problem.reason) : { path: "v", code: "newerFile", vars: {}, line: lineOf(L, ".v") });
  } else if (kind === "blueprint") {
    const r = parseBlueprint(raw);
    if (r.ok) report.summary = { name: r.bp.name, size: `${r.bp.w} × ${r.bp.d}`, buildings: r.bp.buildings.length, roads: r.bp.roads.length, trees: r.bp.trees.length };
    else report.problems.push(r.problem ? problem(L, raw, r.problem.path, r.problem.reason) : { path: "v", code: "newerFile", vars: {}, line: lineOf(L, ".v") });
  } else {
    if (typeof o.name !== "string" || !o.name.trim()) report.problems.push(problem(L, raw, "campaign.name", "must be 1 to 60 characters"));
    if (!Array.isArray(o.chapters) || !o.chapters.length || o.chapters.length > 10) report.problems.push(problem(L, raw, "campaign.chapters", "list of 1 to 10"));
    else
      o.chapters.forEach((c, i) => {
        const r = parseScenario(c);
        if (!r.ok) report.problems.push(r.problem ? problem(L, raw, r.problem.path, r.problem.reason, `chapters[${i}].`) : problem(L, raw, `campaign.chapters[${i}]`, "must be an object"));
      });
    if (!report.problems.length) report.summary = { name: String(o.name), chapters: (o.chapters as unknown[]).length };
  }
  // Fields named like code get their own explanation; text that looks like HTML or script is only a warning.
  if (kind !== "pack")
    for (const k of Object.keys(o)) if (!KNOWN[kind].includes(k)) report.problems.push({ path: k, code: CODE_FIELDS.test(k) ? "codeIgnored" : "ignored", vars: {}, line: lineOf(L, `.${k}`), warning: true });
  report.problems.push(...codeLikeText(raw, L));
  // In file order, so they can be fixed from the top down.
  report.problems.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  report.ok = !report.problems.some((p) => !p.warning);
  if (!report.ok) report.summary = {};
  return report;
}

/** "path: reason" as the settings sheet receives pack errors, for the same explanation. */
export function explainError(err: string): Problem {
  const cut = err.indexOf(": ");
  const { code, vars } = reasonCode(cut < 0 ? err : err.slice(cut + 2));
  const path = cut < 0 ? "" : stripRoot(err.slice(0, cut));
  const field = /([^.[\]]+)$/.exec(path)?.[1] ?? "";
  return { path, code: code === "unknownField" && CODE_FIELDS.test(field) ? "codeField" : code, vars };
}
