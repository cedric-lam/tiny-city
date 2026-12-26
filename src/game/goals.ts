// City goals in three stages (phase 4, M): early, mid and late game, four goals each. They tick themselves
// off from the city's state; finishing a stage pays a reward (none in sandbox). Saved. Pure logic.
import type { BuildingKind } from "./catalog";
import { ZONE_HOME, ZONE_OFFICE, ZONE_SHOP } from "./city";
import type { Game } from "./game";

export type Stage = "early" | "mid" | "late";
export const STAGES: readonly Stage[] = ["early", "mid", "late"];
export const STAGE_REWARD: Record<Stage, number> = { early: 2000, mid: 6000, late: 15000 };

export interface CityGoal {
  /** i18n key cgoal.<id>. */
  id: string;
  stage: Stage;
  check: (g: Game) => boolean;
}

const has = (g: Game, kinds: BuildingKind[]) => [...g.city.buildings.values()].some((b) => kinds.includes(b.kind));

export const CITY_GOALS: readonly CityGoal[] = [
  { id: "road", stage: "early", check: (g) => g.city.stats().roads >= 10 },
  { id: "zones", stage: "early", check: (g) => [ZONE_HOME, ZONE_SHOP, ZONE_OFFICE].every((z) => g.city.zones.includes(z)) },
  { id: "pop200", stage: "early", check: (g) => g.sim.population >= 200 },
  { id: "park", stage: "early", check: (g) => has(g, ["park", "plaza"]) },
  { id: "pop1500", stage: "mid", check: (g) => g.sim.population >= 1500 },
  { id: "care", stage: "mid", check: (g) => has(g, ["clinic"]) && has(g, ["school"]) },
  { id: "surplus", stage: "mid", check: (g) => g.sim.history.length >= 3 && g.sim.history.slice(-3).every((d, i, a) => i === 0 || d.money > a[i - 1].money) && g.sim.income > g.sim.upkeep },
  { id: "transit", stage: "mid", check: (g) => has(g, ["busstop", "station", "pier"]) },
  { id: "pop10000", stage: "late", check: (g) => g.sim.population >= 10000 },
  { id: "utilities", stage: "late", check: (g) => has(g, ["power"]) && has(g, ["water"]) && has(g, ["recycling"]) },
  { id: "landmark", stage: "late", check: (g) => has(g, ["tvtower", "temple", "museum"]) },
  { id: "happy", stage: "late", check: (g) => g.sim.population >= 5000 && g.sim.happiness >= 0.7 },
];

export class Goals {
  readonly id = "goals";
  done = new Set<string>();
  paid = new Set<Stage>();
  private timer = 0;
  /** A save from before phase 4: the first check ticks off what the city already has, without rewards. */
  private quiet = false;

  /** Check the goals about once an in-game hour. Returns stages finished (and rewarded) just now. */
  update(g: Game, hours: number): Stage[] {
    this.timer += hours;
    if (this.timer < 1) return [];
    this.timer = 0;
    for (const goal of CITY_GOALS) if (!this.done.has(goal.id) && goal.check(g)) this.done.add(goal.id);
    const finished: Stage[] = [];
    const quiet = this.quiet;
    this.quiet = false;
    for (const st of STAGES) {
      if (this.paid.has(st) || !this.stageDone(st)) continue;
      this.paid.add(st);
      if (quiet) continue;
      finished.push(st);
      const reward = g.sim.diff.sandbox ? 0 : STAGE_REWARD[st];
      g.sim.money += reward;
      g.sim.post(`news.goalStage.${st}`, { reward });
    }
    return finished;
  }

  stageDone(st: Stage): boolean {
    return CITY_GOALS.filter((x) => x.stage === st).every((x) => this.done.has(x.id));
  }

  /** The stage being worked on (the first not finished), or null when all are. */
  current(): Stage | null {
    return STAGES.find((st) => !this.stageDone(st)) ?? null;
  }

  save(): unknown {
    return { done: [...this.done], paid: [...this.paid] };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") {
      this.quiet = true;
      return;
    }
    const d = data as { done?: unknown; paid?: unknown };
    const ids = new Set(CITY_GOALS.map((x) => x.id));
    if (Array.isArray(d.done)) for (const x of d.done) if (typeof x === "string" && ids.has(x)) this.done.add(x);
    if (Array.isArray(d.paid)) for (const x of d.paid) if ((STAGES as readonly unknown[]).includes(x)) this.paid.add(x as Stage);
  }

  reset(): void {
    this.done.clear();
    this.paid.clear();
    this.timer = 0;
    this.quiet = false;
  }
}
