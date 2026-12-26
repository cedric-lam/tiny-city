// Long balance runs for the report (phase 4, M). Skipped unless BALANCE_REPORT is set, e.g.
//   BALANCE_REPORT=before npx vitest run tests/balance
// writes docs/phase4/balance-before.json.
import { describe, it } from "vitest";
import { PLAY_STYLES, runBalance, summarise, type RunSpec } from "../../src/game/balance";
import { DIFFICULTY_IDS } from "../../src/game/difficulty";

const tag = (globalThis as unknown as { process?: { env: Record<string, string | undefined> } }).process?.env.BALANCE_REPORT;
const fsName = "node:fs";

describe.runIf(!!tag)("balance report", () => {
  it("runs the matrix", async () => {
    const fs = (await import(/* @vite-ignore */ fsName)) as { writeFileSync(p: string, s: string): void };
    const seeds = [20261220, 7, 424242];
    const specs: RunSpec[] = [];
    for (const seed of seeds) for (const style of PLAY_STYLES) specs.push({ seed, style, days: 60, difficulty: "normal", scale: "town" });
    // Difficulties and scales on the main seed with the usual play style.
    if (tag !== "before") {
      for (const difficulty of DIFFICULTY_IDS) if (difficulty !== "normal") for (const style of ["zoner", "builder", "spender"] as const) specs.push({ seed: seeds[0], style, days: 60, difficulty, scale: "town" });
      for (const scale of ["village", "city"] as const) specs.push({ seed: seeds[0], style: "zoner", days: 90, difficulty: "normal", scale });
    }
    const out = [];
    for (const spec of specs) {
      const r = runBalance(spec);
      const sum = summarise(r);
      console.log("RUN " + JSON.stringify(sum));
      out.push({ summary: sum, days: r.rows.filter((_, i) => i % 5 === 4 || i === 0) });
    }
    fs.writeFileSync(`docs/phase4/balance-${tag}.json`, JSON.stringify(out, null, 1));
  }, 1_800_000);
});
