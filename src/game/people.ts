// Who the named residents are (phase 3, C2): household, job or school, daily schedule and where they are now.
// Everything here is derived from the resident's id and the city with fixed hashes, so it needs no save and
// stays the same between visits; it changes only when the city does (a new workplace, a closed school).
import { CATALOG, type BuildingKind } from "./catalog";
import type { City } from "./city";
import type { Personality, Resident } from "./life";
import { hash2 } from "./rng";

export type Role = "worker" | "student" | "retired";
export type Place = "home" | "work" | "school" | "commute" | "out" | "asleep";

export interface Profile {
  role: Role;
  /** Workplace or school building id, 0 if none (looking for work, or no school yet). */
  placeId: number;
  placeKind: BuildingKind | null;
  /** Other people at home (first names; same family name). */
  family: string[];
  wake: number;
  leave: number;
  back: number;
  sleep: number;
  /** Where they like to go in their free time. */
  leisure: BuildingKind;
}

const FIRST = ["Haru", "Yui", "Sora", "Ren", "Mio", "Kaito", "Aoi", "Hina", "Yuto", "Sakura", "Riku", "Nana", "Taro", "Emi", "Kenji", "Mei", "Shun", "Rin", "Daichi", "Koharu", "Mana", "Sota"];
const LEISURE: Record<Personality, BuildingKind[]> = {
  cheerful: ["shop_clothing", "cafe"],
  calm: ["park", "library"],
  sporty: ["park", "plaza"],
  bookish: ["library", "bookshop"],
  artsy: ["museum", "cafe"],
  foodie: ["cafe", "bakery"],
};

const h = (id: number, salt: number) => hash2(id, salt, 911);

/** Cached list of workplaces (buildings with jobs) and schools, rebuilt when buildings change. */
export class Workplaces {
  private seen = -1;
  jobs: { id: number; x: number; z: number; kind: BuildingKind }[] = [];
  schools: { id: number; x: number; z: number }[] = [];

  constructor(private city: City) {}

  refresh(): void {
    if (this.city.buildingsRevision === this.seen) return;
    this.seen = this.city.buildingsRevision;
    this.jobs = [];
    this.schools = [];
    for (const b of this.city.buildings.values()) {
      if (b.kind === "school") this.schools.push({ id: b.id, x: b.x, z: b.z });
      if (b.kind !== "myhouse" && CATALOG[b.kind].jobs > 0) this.jobs.push({ id: b.id, x: b.x, z: b.z, kind: b.kind });
    }
  }
}

function nearestPick<T extends { x: number; z: number }>(list: T[], x: number, z: number, r: number): T | null {
  if (!list.length) return null;
  // Of the five nearest, pick one by hash (so neighbours do not all work in the same building).
  const best = list
    .map((p) => ({ p, d: Math.abs(p.x - x) + Math.abs(p.z - z) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 5);
  return best[Math.floor(r * best.length)].p;
}

/** The role a resident's id gives them (phase 3); phase 4 (U1) replaces it with one from their age. */
export function hashedRole(id: number): Role {
  const r = h(id, 1);
  return r < 0.14 ? "student" : r < 0.3 ? "retired" : "worker";
}

export function profile(city: City, places: Workplaces, p: Resident, forced?: Role): Profile {
  places.refresh();
  const home = city.buildings.get(p.home);
  const hx = home?.x ?? 0, hz = home?.z ?? 0;
  const role: Role = forced ?? hashedRole(p.id);
  let placeId = 0;
  let placeKind: BuildingKind | null = null;
  if (role === "worker") {
    const w = nearestPick(places.jobs, hx, hz, h(p.id, 2));
    if (w) {
      placeId = w.id;
      placeKind = w.kind;
    }
  } else if (role === "student") {
    const s = nearestPick(places.schools, hx, hz, h(p.id, 2));
    if (s) {
      placeId = s.id;
      placeKind = "school";
    }
  }
  const size = home?.kind === "apartment" ? 1 + Math.floor(h(p.id, 3) * 3) : 1 + Math.floor(h(p.id, 3) * 4);
  const family: string[] = [];
  for (let k = 1; k < size; k++) family.push(FIRST[Math.floor(h(p.id, 10 + k) * FIRST.length)]);
  const wake = 6 + Math.round(h(p.id, 4) * 8) / 4; // 6:00 – 8:00
  const leave = role === "retired" ? wake + 3 : wake + 0.75 + Math.round(h(p.id, 5) * 3) / 4;
  const back = role === "student" ? 15.5 + Math.round(h(p.id, 6) * 4) / 4 : role === "retired" ? 15 : 17 + Math.round(h(p.id, 6) * 8) / 4;
  const sleep = 22 + Math.round(h(p.id, 7) * 6) / 4;
  const options = LEISURE[p.personality];
  return { role, placeId, placeKind, family, wake, leave, back, sleep, leisure: options[Math.floor(h(p.id, 8) * options.length)] };
}

/** Where someone is at `hour` on `day` (weekends: no work or school). */
export function whereNow(pr: Profile, hour: number, day: number): Place {
  const weekend = day % 7 >= 5;
  if (hour < pr.wake || hour >= pr.sleep) return "asleep";
  if (weekend || pr.role === "retired" || !pr.placeId) {
    // A free day: out in the afternoon, home otherwise.
    return hour >= 13 && hour < 17 ? "out" : hour >= 19 && hour < 20.5 && pr.role !== "retired" ? "out" : "home";
  }
  if (hour >= pr.leave && hour < pr.leave + 0.5) return "commute";
  if (hour >= pr.leave + 0.5 && hour < pr.back) return pr.role === "student" ? "school" : "work";
  if (hour >= pr.back && hour < pr.back + 0.5) return "commute";
  if (hour >= pr.back + 1.5 && hour < pr.back + 3) return "out";
  return "home";
}
