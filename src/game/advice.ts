// The town advisor (phase 4, M): short, specific tips from the state of the city, most useful first. Each tip
// is an i18n key (advice.*) with values; the UI shows the first one as the tip line and all of them in the
// Report. Pure logic.
import type { BuildingKind } from "./catalog";
import { ZONE_HOME, ZONE_OFFICE, ZONE_SHOP } from "./city";
import type { Game } from "./game";

export interface Advice {
  key: string;
  vars?: Record<string, string | number>;
  /** Lower is more urgent. */
  priority: number;
}

function count(g: Game, kinds: BuildingKind[]): number {
  let n = 0;
  for (const b of g.city.buildings.values()) if (kinds.includes(b.kind)) n++;
  return n;
}

/** Tips for the city right now, most urgent first (at most `max`). */
export function advise(g: Game, max = 4): Advice[] {
  const s = g.sim, c = g.city;
  const out: Advice[] = [];
  const add = (priority: number, key: string, vars?: Record<string, string | number>) => out.push({ priority, key, vars });
  const st = c.stats();
  const zones = g.land.zoneStats();
  const zoned = (z: number) => zones.find((x) => x.zone === z)?.tiles ?? 0;
  const homesByHand = count(g, ["house", "apartment"]);
  const pop = s.population;

  // Getting started.
  if (st.roads === 0) {
    add(0, "advice.firstRoad");
    return out;
  }
  if (!zoned(ZONE_HOME) && homesByHand === 0) add(1, "advice.zoneHomes");
  // Jobs and homes.
  const unemployed = s.workers ? Math.max(0, (s.workers - s.jobs) / s.workers) : 0;
  // Phase 4, U1: children of school age and no school.
  const kids = g.folk.schoolKids(g.clock.day);
  if (kids > 0 && count(g, ["school"]) === 0) add(4, "advice.schoolKids", { n: kids });
  if (pop >= 40 && unemployed > 0.3 && s.demand.o > 0.2 && g.land.room(ZONE_OFFICE, 2) < 2) add(2, "advice.jobs", { pct: Math.round(unemployed * 100) });
  if (s.demand.r > 0.2 && zoned(ZONE_HOME) > 0 && g.land.room(ZONE_HOME, 5) < 5) add(3, "advice.moreHomes");
  if (pop >= 60 && s.demand.c > 0.3 && g.land.room(ZONE_SHOP, 3) < 3) add(3, "advice.shops");
  if (pop >= 100 && s.demand.o > 0.3 && zoned(ZONE_OFFICE) > 0 && g.land.room(ZONE_OFFICE, 2) < 2 && !out.some((a) => a.key === "advice.jobs")) add(4, "advice.offices");
  // Happiness and services, in the order a town usually needs them.
  if (pop >= 100 && count(g, ["park", "plaza", "temple"]) === 0) add(5, "advice.park");
  if (pop >= 500 && count(g, ["clinic"]) === 0) add(5, "advice.clinic");
  if (pop >= 700 && count(g, ["school"]) === 0) add(6, "advice.school");
  if (pop >= 900 && count(g, ["police"]) === 0) add(7, "advice.police");
  if (pop >= 1200 && count(g, ["fire"]) === 0) add(7, "advice.fire");
  if (pop >= 600 && count(g, ["busstop", "station", "pier"]) === 0) add(8, "advice.bus");
  if (pop >= 3000 && Math.min(s.serviceShare.power, s.serviceShare.water, s.serviceShare.waste) < 0.75) add(6, "advice.utilities");
  // Money (not in sandbox).
  if (!s.diff.sandbox) {
    const days = s.history.slice(-3);
    const losing = s.income < s.upkeep && days.length === 3 && days[2].money < days[0].money;
    if (losing) add(2, "advice.budget", { loss: Math.round(s.upkeep - s.income) });
    if (s.money < s.diff.grantFloor && homesByHand > 20 && zoned(ZONE_HOME) === 0) add(2, "advice.zonesFree");
    else if (s.money < s.diff.grantFloor) add(4, "advice.grant", { cap: s.diff.grantCap });
    if (s.taxRate >= 0.14 && s.happiness < 0.5) add(5, "advice.taxHigh");
  }
  if (pop >= 300 && s.happiness < 0.42 && !out.some((a) => a.key.startsWith("advice.park") || a.key === "advice.clinic")) add(6, "advice.unhappy");
  out.sort((a, b) => a.priority - b.priority);
  return out.slice(0, max);
}
