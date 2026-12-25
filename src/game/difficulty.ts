// Difficulty presets (phase 4, M). Normal is the tuned economy (docs/phase4.md, "M Balance"); saves from before
// phase 4 load as normal. No preset has a fail state: the community grant keeps every city going.

export type DifficultyId = "relaxed" | "normal" | "challenging" | "sandbox";
export const DIFFICULTY_IDS: readonly DifficultyId[] = ["relaxed", "normal", "challenging", "sandbox"];

export interface Difficulty {
  id: DifficultyId;
  /** Money a new city starts with. */
  startMoney: number;
  /** The community grant tops the budget up towards this every morning... */
  grantFloor: number;
  /** ...by at most this much a day. */
  grantCap: number;
  /** Multipliers on daily income and upkeep. */
  income: number;
  upkeep: number;
  /** Multiplier on how many buildings grow on zoned land per step. */
  growth: number;
  /** Everything free and unlocked. */
  sandbox: boolean;
}

export const DIFFICULTIES: Record<DifficultyId, Difficulty> = {
  relaxed: { id: "relaxed", startMoney: 150000, grantFloor: 10000, grantCap: 4000, income: 1.15, upkeep: 0.85, growth: 1.25, sandbox: false },
  normal: { id: "normal", startMoney: 100000, grantFloor: 5000, grantCap: 1500, income: 1, upkeep: 1, growth: 1, sandbox: false },
  challenging: { id: "challenging", startMoney: 60000, grantFloor: 2000, grantCap: 600, income: 0.9, upkeep: 1.15, growth: 0.8, sandbox: false },
  sandbox: { id: "sandbox", startMoney: 1000000, grantFloor: 1000000, grantCap: 1000000, income: 1, upkeep: 0, growth: 1.5, sandbox: true },
};

export function isDifficulty(v: unknown): v is DifficultyId {
  return typeof v === "string" && (DIFFICULTY_IDS as readonly string[]).includes(v);
}
