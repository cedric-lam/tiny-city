// Festival stalls (phase 3, E1): on event days with stalls (hanami, summer festival, night market, …) food and
// game stalls line the streets around the parks and plazas nearest Downtown and your house, with a lantern
// arch photo spot at each site, a vendor at every stall and a small crowd. Placed with fixed hashes per day.
import type { EventId } from "./calendar";
import type { City } from "./city";
import { districtCentre } from "./districts";
import { hash2 } from "./rng";
import { NEIGHBOURS } from "./terrain";

export type StallKind = "food" | "game" | "photo";

export interface Stall {
  x: number;
  z: number;
  /** Direction index (NEIGHBOURS) from the stall towards the street it faces. */
  face: number;
  kind: StallKind;
  event: EventId;
}

/** What each event's food stall sells. */
export const EVENT_FOOD: Partial<Record<EventId, string>> = {
  hanami: "dango", summerFestival: "kakigori", nightMarket: "takoyaki", snowFestival: "amazake", schoolFestival: "takoyaki",
  halloween: "candyapple", autumnMarket: "sweetpotato", christmasMarket: "amazake",
  shrineFestival: "dango", tanabata: "kakigori",
};
export const FOOD_PRICE = 150;
export const GAME_PRICE = 100;
/** Game stall prizes (item ids). */
export const PRIZES = ["goldfish", "daruma", "mask", "goldfish", "dango"];
const MAX_SITES = 6;
const PER_SITE = 5;

export function festivalStalls(city: City, events: EventId[]): Stall[] {
  if (!events.length) return [];
  const event = events[0];
  const centres: [number, number][] = [districtCentre(0, city.size)];
  const h = city.myHouse;
  if (h) centres.push([h.x, h.z]);
  const sites = [...city.buildings.values()]
    .filter((b) => b.kind === "park" || b.kind === "plaza")
    .map((b) => ({ b, d: Math.min(...centres.map(([x, z]) => Math.hypot(b.x - x, b.z - z))) }))
    .sort((a, b) => a.d - b.d || a.b.id - b.b.id)
    .slice(0, MAX_SITES);
  const out: Stall[] = [];
  const used = new Set<number>();
  for (const { b } of sites) {
    let n = 0;
    // Road tiles touching the site's footprint, walked around the edge.
    for (let z = b.z - 1; z <= b.z + b.d && n < PER_SITE; z++) {
      for (let x = b.x - 1; x <= b.x + b.w && n < PER_SITE; x++) {
        const edge = x < b.x || x >= b.x + b.w || z < b.z || z >= b.z + b.d;
        const corner = (x < b.x || x >= b.x + b.w) && (z < b.z || z >= b.z + b.d);
        if (!edge || corner || !city.isRoad(x, z)) continue;
        const i = city.index(x, z);
        if (used.has(i)) continue;
        used.add(i);
        // Face away from the site, i.e. stand on the site's side of the road.
        const toSite = NEIGHBOURS.findIndex(([dx, dz]) => {
          const tx = x + dx, tz = z + dz;
          return tx >= b.x && tx < b.x + b.w && tz >= b.z && tz < b.z + b.d;
        });
        if (toSite < 0) continue;
        const [sx, sz] = NEIGHBOURS[toSite];
        const kind: StallKind = n === 0 ? "photo" : hash2(x, z, 601) < 0.6 ? "food" : "game";
        out.push({ x: x + 0.5 + sx * 0.36, z: z + 0.5 + sz * 0.36, face: (toSite + 2) % 4, kind, event });
        n++;
      }
    }
  }
  return out;
}
