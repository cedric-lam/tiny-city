// Phase 4, N4: sample content packs parse, the built-in scenarios are valid and translated.
import { describe, expect, it } from "vitest";
import { parsePack } from "../../src/game/content-pack";
import { SAMPLE_SCENARIOS, parseScenario } from "../../src/game/scenario";
import { STRINGS } from "../../src/ui/i18n";

const fsName = "node:fs";
const fs = (await import(/* @vite-ignore */ fsName)) as { readFileSync(p: string, enc: string): string; readdirSync(p: string): string[] };

describe("samples (phase 4, N4)", () => {
  it("every sample pack in docs/packs parses (and the old example still does)", () => {
    const files = ["docs/example-pack.json", ...fs.readdirSync("docs/packs").filter((f) => f.endsWith(".json")).map((f) => `docs/packs/${f}`)];
    expect(files.length).toBeGreaterThanOrEqual(4);
    for (const f of files) {
      const r = parsePack(fs.readFileSync(f, "utf8"));
      expect(r.ok, `${f}: ${r.ok ? "" : r.errors.join("; ")}`).toBe(true);
    }
  });

  it("seven built-in scenarios, each valid and with translated text", () => {
    expect(SAMPLE_SCENARIOS.length).toBe(7);
    for (const sc of SAMPLE_SCENARIOS) {
      const { key, ...plain } = sc;
      expect(parseScenario(JSON.stringify(plain)).ok, sc.name).toBe(true);
      expect(`scn.${key}.name` in STRINGS && `scn.${key}.desc` in STRINGS, sc.name).toBe(true);
    }
  });

  it("a built-in scenario in progress keeps its translated name after save and load", async () => {
    const { Game } = await import("../../src/game/game");
    const g = new Game();
    g.startScenario(SAMPLE_SCENARIOS[3]);
    const h = new Game();
    expect(h.importText(g.exportText()).ok).toBe(true);
    expect(h.scenario.active?.scenario.key).toBe(SAMPLE_SCENARIOS[3].key);
    // A made-up key is not kept.
    expect(parseScenario({ ...SAMPLE_SCENARIOS[0], key: "nope" }).ok && (parseScenario({ ...SAMPLE_SCENARIOS[0], key: "nope" }) as { scenario: { key?: string } }).scenario.key).toBe(undefined);
  });
});
