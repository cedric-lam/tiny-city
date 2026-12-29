// Phase 5, AB: balance runs of scenario pack 2. Off by default (minutes); SCENARIO_REPORT=1 runs every
// scenario with three scripted players and writes docs/phase5/scenarios-balance.json.
import { describe, expect, it } from "vitest";
import { runScenario, type ScenarioRun } from "../../src/game/balance";
import { PACK2_SCENARIOS } from "../../src/game/scenario";

const fsName = "node:fs";
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

describe.skipIf(!env.SCENARIO_REPORT)("scenario pack 2 balance report", () => {
  it("runs every scenario with zoner, spender and helper", async () => {
    const { writeFileSync } = (await import(/* @vite-ignore */ fsName)) as { writeFileSync(p: string, s: string): void };
    const out: ScenarioRun[] = [];
    const only = (env.SCENARIO_ONLY ?? "").split(",").filter(Boolean);
    for (const sc of PACK2_SCENARIOS.filter((x) => !only.length || only.includes(x.key!)))
      for (const style of ["zoner", "spender", "helper"] as const) {
        const r = runScenario(sc, style);
        console.log("RUN", JSON.stringify(r));
        out.push(r);
      }
    if (!only.length) writeFileSync("docs/phase5/scenarios-balance.json", JSON.stringify(out, null, 1));
    expect(out.length).toBeGreaterThan(0);
  }, 3_600_000);
});
