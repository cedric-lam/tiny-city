// Resident life (phase 4, U1). The named residents of Life get an age, a birthday, a partner, children, a club,
// a rival, memories and small branching story arcs. Time is compressed: a life year is LIFE_YEAR_DAYS in-game
// days, so children visibly grow up over a long game. Each morning:
// - birthdays: a resident (and each child) ages a year on their birthday; at 65 a worker retires;
// - children start school at 6 and grow up at 18, when they move into the next new home in town (or away);
// - romance: single adults who share a club or live near each other may start dating; after a fortnight
//   they marry on a weekend; young married couples may have a baby;
// - clubs meet on their weekday at their venue (a park, a library…); the player can join two;
// - rivalries start between club members and end through an arc or with time;
// - a resident who is unhappy at home for ten days and is not your friend moves away; someone new moves in.
// Nobody dies and nobody breaks up: the town stays gentle. Pure logic, saved in `ext.folk`.
import { CATALOG, type BuildingKind } from "./catalog";
import type { City } from "./city";
import type { GameSystem } from "./game";
import { firstName, newcomer, PERSONALITIES, type Life, type Line, type Personality, type Resident } from "./life";
import type { Role } from "./people";
import { hash2 } from "./rng";
import type { Simulation } from "./sim";

export const LIFE_YEAR_DAYS = 28;
export const DATING_DAYS = 14;
export const RETIRE_AGE = 65;
export const SCHOOL_AGE = 6;
export const GROWN_AGE = 18;
const MEMORIES = 5;
const EVENTS = 30;
const UNHAPPY_DAYS = 10;
const MAX_ARCS = 3;
const MAX_KIDS = 3;

export type Stage = "teen" | "adult" | "elder";
export function stageOf(age: number): Stage {
  return age < GROWN_AGE ? "teen" : age < RETIRE_AGE ? "adult" : "elder";
}
export function roleOf(age: number): Role {
  return age < GROWN_AGE ? "student" : age < RETIRE_AGE ? "worker" : "retired";
}

export type ClubId = "garden" | "football" | "books" | "music" | "cooking" | "photo";
export const CLUB_IDS: readonly ClubId[] = ["garden", "football", "books", "music", "cooking", "photo"];
/** Where each club meets (any one is enough), who likes it, and its weekday (day % 7; 5 and 6 are the weekend). */
export const CLUBS: Record<ClubId, { venues: BuildingKind[]; likes: Personality[]; day: number }> = {
  garden: { venues: ["park", "plaza"], likes: ["calm", "foodie"], day: 5 },
  football: { venues: ["park", "school"], likes: ["sporty", "cheerful"], day: 6 },
  books: { venues: ["library", "bookshop"], likes: ["bookish", "calm"], day: 2 },
  music: { venues: ["plaza", "temple", "shrine"], likes: ["artsy", "cheerful"], day: 4 },
  cooking: { venues: ["cafe", "bakery"], likes: ["foodie", "cheerful"], day: 3 },
  photo: { venues: ["museum", "pier"], likes: ["artsy", "sporty"], day: 1 },
};
export const PLAYER_CLUBS = 2;

/** Hobbies (phase 5, AC): each resident has one; some lead to a club. */
export type HobbyId = "gardening" | "fishing" | "painting" | "running" | "baking" | "music" | "games" | "birds" | "photo" | "reading";
export const HOBBIES: readonly HobbyId[] = ["gardening", "fishing", "painting", "running", "baking", "music", "games", "birds", "photo", "reading"];
const HOBBY_CLUB: Partial<Record<HobbyId, ClubId>> = { gardening: "garden", running: "football", reading: "books", music: "music", baking: "cooking", photo: "photo" };
/** Where teens (15–17) find part-time work. */
export const PART_TIME: readonly BuildingKind[] = ["cafe", "bakery", "grocery", "bookshop", "cinema", "nightmarket"];
export const MAX_FRIENDS = 3;
/** Diary lines (keys diary.<kind>.<variant>) a resident may write on an ordinary day. */
export const DIARY_VARIANTS = 3;

export type ArcId = "lostcat" | "letter" | "cafe" | "rivals" | "photo" | "exam";
export const ARC_IDS: readonly ArcId[] = ["lostcat", "letter", "cafe", "rivals", "photo", "exam"];
/** Arc endings: each arc has a and b; letter and photo have a third (c) when things go another way. */
export const ARC_ENDINGS: Record<ArcId, string[]> = { lostcat: ["a", "b"], letter: ["a", "b", "c"], cafe: ["a", "b"], rivals: ["a", "b"], photo: ["a", "b", "c"], exam: ["a", "b"] };

export interface Kid {
  name: string;
  /** Day the child was born (negative for children who were already there). */
  born: number;
}

export interface Memory {
  day: number;
  key: string;
  vars?: Record<string, string | number>;
}

export interface Arc {
  id: ArcId;
  /** 0: told you about it; 1: waiting for your choice; 2: chosen, the ending comes when you next talk. */
  step: number;
  choice: "a" | "b" | null;
  /** The day of the last step (one step a day). */
  day: number;
  /** Someone else in the story (the letter's addressee, the rival). */
  other: number;
}

export interface Person {
  id: number;
  age: number;
  /** Day within the life year (0 … LIFE_YEAR_DAYS-1) of the birthday. */
  birthday: number;
  partner: number;
  /** Day they started dating (-1: not dating) and married (-1: not married). */
  dating: number;
  married: number;
  kids: Kid[];
  club: ClubId | null;
  rival: number;
  memories: Memory[];
  arc: Arc | null;
  arcsDone: ArcId[];
  unhappy: number;
  /** A newcomer's name and personality (the home's first resident uses the seeded ones from Life). */
  name?: string;
  personality?: Personality;
  /** Phase 5, AC. */
  hobby: HobbyId;
  /** Parents' full names (grown-up children of the town), and the generation (1: came from outside). */
  parents: string[];
  gen: number;
  /** Friends among the residents (ids), at most three. */
  friends: number[];
  /** A teen's part-time job (building id, 0: none) and what they have earned. */
  ptJob: number;
  earned: number;
}

export type TownEventType = "dating" | "wedding" | "baby" | "retired" | "moved" | "grown" | "rival" | "newcomer" | "school" | "friends";
export interface TownEvent {
  day: number;
  type: TownEventType;
  /** Names at the time (so gossip still works after someone moves away). */
  a: string;
  b: string;
  ids: number[];
}

type News = { key: string; vars: Record<string, string | number> };
type Result = { ok: boolean; message: string };

export class Folk implements GameSystem {
  readonly id = "folk";
  people = new Map<number, Person>();
  events: TownEvent[] = [];
  playerClubs: ClubId[] = [];
  /** Grown-up children waiting for a home of their own in town, with their parents and generation. */
  movers: { name: string; parents: string[]; gen: number }[] = [];
  clubNights = 0;
  arcsFinished = 0;
  private lastDay = -1;
  private news: News[] = [];
  /** Set by the game: the town a resident moves away to (a neighbour name index). */
  townFor: (id: number) => number = () => 0;
  /** Set by the game (phase 5, AA): a resident's story ended. */
  onArcEnd: (day: number, name: string, arc: string, ending: string) => void = () => {};
  /** Set by the game: an old photo given to the museum raises the town's reputation. */
  onMuseumPhoto: () => boolean = () => false;

  constructor(private city: City, private sim: Simulation, private life: Life) {}

  // ---- reading --------------------------------------------------------------------

  get(id: number): Person | undefined {
    return this.people.get(id);
  }

  resident(id: number): Resident | undefined {
    return this.life.residents.find((r) => r.id === id);
  }

  nameOf(id: number): string {
    return this.resident(id)?.name ?? "";
  }

  family(id: number): string {
    const n = this.nameOf(id);
    const i = n.lastIndexOf(" ");
    return i >= 0 ? n.slice(i + 1) : n;
  }

  kidAge(k: Kid, day: number): number {
    return Math.max(0, Math.floor((day - k.born) / LIFE_YEAR_DAYS));
  }

  /** Days until a resident's next birthday (0 = today). */
  daysToBirthday(p: Person, day: number): number {
    return (((p.birthday - day) % LIFE_YEAR_DAYS) + LIFE_YEAR_DAYS) % LIFE_YEAR_DAYS;
  }

  hasVenue(c: ClubId): boolean {
    const v = CLUBS[c].venues;
    for (const b of this.city.buildings.values()) if (v.includes(b.kind)) return true;
    return false;
  }

  members(c: ClubId): number[] {
    return [...this.people.values()].filter((p) => p.club === c).map((p) => p.id);
  }

  /** Children of school age in town, and whether there is a school for them. */
  schoolKids(day: number): number {
    let n = 0;
    for (const p of this.people.values()) for (const k of p.kids) if (this.kidAge(k, day) >= SCHOOL_AGE && this.kidAge(k, day) < GROWN_AGE) n++;
    return n;
  }

  hasSchool(): boolean {
    for (const b of this.city.buildings.values()) if (b.kind === "school") return true;
    return false;
  }

  // ---- the morning ----------------------------------------------------------------

  update(day: number): void {
    if (this.lastDay < 0) {
      this.sync(day, false);
      this.lastDay = day;
    }
    while (this.lastDay < day) {
      this.lastDay++;
      this.daily(this.lastDay);
    }
    // A home was built or removed during the day.
    if (this.people.size !== this.life.residents.length) this.sync(day);
  }

  /** New residents get a life; residents who left lose theirs. */
  sync(day: number, live = true): void {
    const here = new Set(this.life.residents.map((r) => r.id));
    for (const id of [...this.people.keys()]) {
      if (here.has(id)) continue;
      this.people.delete(id);
      for (const p of this.people.values()) {
        if (p.partner === id) {
          p.partner = 0;
          p.dating = -1;
          p.married = -1;
        }
        if (p.rival === id) p.rival = 0;
        if (p.arc?.other === id) p.arc = null;
        p.friends = p.friends.filter((f) => f !== id);
      }
    }
    for (const r of this.life.residents) {
      if (this.people.has(r.id)) continue;
      const p = this.born(r.id, day);
      this.people.set(r.id, p);
      // A grown-up child of the town moves into a new home.
      if (live && this.movers.length && r.friendship === 0 && r.talked < 0) {
        const m = this.movers.shift()!;
        const name = m.name;
        p.name = name;
        p.age = GROWN_AGE;
        p.kids = [];
        p.parents = m.parents.slice(0, 2);
        p.gen = m.gen;
        r.name = name;
        this.remember(p, day, "mem.ownHome");
        this.log(day, "grown", name, "", [r.id]);
      }
    }
  }

  /** A fresh life for a resident, seeded by their id. */
  private born(id: number, day: number): Person {
    const h = (s: number) => hash2(id, s, 1291);
    const r = this.resident(id);
    // The phase-3 role sets the starting age: students are teens, retired people are over 65.
    const role0 = h(1);
    const base = hash2(id, 1, 911);
    const age = base < 0.14 ? 13 + Math.floor(role0 * 5) : base < 0.3 ? 65 + Math.floor(role0 * 18) : 20 + Math.floor(role0 * 44);
    const p: Person = { id, age, birthday: Math.floor(h(2) * LIFE_YEAR_DAYS), partner: 0, dating: -1, married: -1, kids: [], club: null, rival: 0, memories: [], arc: null, arcsDone: [], unhappy: 0, hobby: HOBBIES[Math.floor(h(11) * HOBBIES.length)], parents: [], gen: 1, friends: [], ptJob: 0, earned: 0 };
    // Some adults already have children (born before the game started).
    if (age >= 26 && age < 60 && h(3) < 0.4) {
      const n = 1 + Math.floor(h(4) * 2);
      for (let k = 0; k < n; k++) p.kids.push({ name: firstName(id, 20 + k), born: day - Math.floor((1 + h(5 + k) * Math.min(16, age - 22)) * LIFE_YEAR_DAYS) });
    }
    // Clubs by personality, if the town has the venue.
    const pers = r?.personality;
    // A hobby with a club leads there first (phase 5, AC); otherwise by personality.
    const hc = HOBBY_CLUB[p.hobby];
    if (hc && this.hasVenue(hc) && h(12) < 0.6) p.club = hc;
    else if (pers && h(9) < 0.55) {
      const likes = CLUB_IDS.filter((c) => CLUBS[c].likes.includes(pers) && this.hasVenue(c));
      if (likes.length) p.club = likes[Math.floor(h(10) * likes.length)];
    }
    return p;
  }

  daily(day: number): void {
    this.sync(day);
    const ppl = [...this.people.values()];
    // Birthdays, school, growing up, retirement.
    for (const p of ppl) {
      const r = this.resident(p.id);
      if (!r) continue;
      if (this.daysToBirthday(p, day) === 0) {
        p.age = Math.min(99, p.age + 1);
        this.remember(p, day, "mem.birthday", { age: p.age });
        if (r.friendship >= 20) this.news.push({ key: "news.birthday", vars: { name: r.name, age: p.age } });
        if (p.age === RETIRE_AGE) {
          this.remember(p, day, "mem.retired");
          this.log(day, "retired", r.name, "", [p.id]);
          this.news.push({ key: "news.retired", vars: { name: r.name } });
        }
      }
      for (const k of [...p.kids]) {
        if ((day - k.born) % LIFE_YEAR_DAYS !== 0 || day === k.born) continue;
        const age = this.kidAge(k, day);
        if (age === SCHOOL_AGE) {
          this.remember(p, day, this.hasSchool() ? "mem.kidSchool" : "mem.kidNoSchool", { kid: k.name });
          this.log(day, "school", k.name, r.name, [p.id]);
        }
        if (age >= GROWN_AGE) {
          p.kids.splice(p.kids.indexOf(k), 1);
          const full = `${k.name} ${this.family(p.id)}`;
          this.remember(p, day, "mem.kidGrown", { kid: k.name });
          // They take the next new home in town; with no new home within a month they move away.
          const partnerName = p.partner ? this.nameOf(p.partner) : "";
          this.movers.push({ name: full, parents: [r.name, ...(partnerName ? [partnerName] : [])], gen: p.gen + 1 });
          if (this.movers.length > 4) this.movers.shift();
          this.news.push({ key: "news.grownUp", vars: { name: full, parent: r.name } });
        }
      }
    }
    // Clubs: new members, meetings, rivalries.
    for (const p of ppl) {
      if (p.club && !this.hasVenue(p.club)) p.club = null;
      const pers = this.resident(p.id)?.personality;
      if (!p.club && pers && hash2(p.id, day, 1301) < 0.02) {
        const likes = CLUB_IDS.filter((c) => CLUBS[c].likes.includes(pers) && this.hasVenue(c));
        if (likes.length) p.club = likes[Math.floor(hash2(day, p.id, 1302) * likes.length)];
      }
    }
    for (const c of CLUB_IDS) {
      if (day % 7 !== CLUBS[c].day || !this.hasVenue(c)) continue;
      const ids = this.members(c);
      const withYou = this.playerClubs.includes(c);
      for (const id of ids) {
        const p = this.people.get(id)!;
        this.remember(p, day, withYou ? "mem.clubWithYou" : "mem.club", { club: c });
        if (withYou) {
          const r = this.resident(id);
          if (r) r.friendship = Math.min(100, r.friendship + 1);
        }
      }
      if (withYou) this.clubNights++;
      // Two members of a club may become rivals (one rivalry at a time each).
      if (ids.length >= 2 && hash2(day, ids.length, 1303) < 0.1) {
        const a = ids[Math.floor(hash2(day, 1, 1304) * ids.length)], b = ids[Math.floor(hash2(day, 2, 1304) * ids.length)];
        const pa = this.people.get(a)!, pb = this.people.get(b)!;
        if (a !== b && !pa.rival && !pb.rival && pa.partner !== b) {
          pa.rival = b;
          pb.rival = a;
          this.remember(pa, day, "mem.rival", { name: this.nameOf(b) });
          this.remember(pb, day, "mem.rival", { name: this.nameOf(a) });
          this.log(day, "rival", this.nameOf(a), this.nameOf(b), [a, b]);
        }
      }
    }
    // Rivalries fade after a while.
    for (const p of ppl) if (p.rival && hash2(p.id, day, 1305) < 0.02) this.endRivalry(p, day);
    // Romance: dating, weddings, babies.
    const singles = ppl.filter((p) => !p.partner && p.age >= 20 && p.age < 60);
    if (singles.length >= 2 && hash2(day, singles.length, 1311) < 0.12) {
      const a = singles[Math.floor(hash2(day, 3, 1312) * singles.length)];
      const near = singles.filter((b) => b !== a && Math.abs(b.age - a.age) <= 12 && (b.club === a.club && a.club !== null || this.homeDistance(a.id, b.id) < 24));
      if (near.length) this.startDating(a, near[Math.floor(hash2(day, 4, 1312) * near.length)], day);
    }
    const weekend = day % 7 >= 5;
    // One wedding a day; other couples wait for the next weekend day.
    let wedded = false;
    for (const p of ppl) {
      const q = p.partner ? this.people.get(p.partner) : undefined;
      if (!q || p.id > q.id) continue;
      if (p.married < 0 && p.dating >= 0 && weekend && day - p.dating >= DATING_DAYS) {
        if (wedded) continue;
        wedded = true;
        p.married = q.married = day;
        p.dating = q.dating = -1;
        const venue = this.weddingVenue();
        this.remember(p, day, "mem.wedding", { name: this.nameOf(q.id) });
        this.remember(q, day, "mem.wedding", { name: this.nameOf(p.id) });
        this.log(day, "wedding", this.nameOf(p.id), this.nameOf(q.id), [p.id, q.id]);
        this.news.push({ key: venue ? "news.wedding" : "news.weddingQuiet", vars: { a: this.nameOf(p.id), b: this.nameOf(q.id), ...(venue ? { venue } : {}) } });
      } else if (p.married >= 0 && day - p.married > 7 && p.age < 43 && q.age < 43) {
        const home = p.kids.length <= q.kids.length ? p : q;
        if (p.kids.length + q.kids.length < MAX_KIDS && hash2(p.id, day, 1313) < 0.03) {
          const kid: Kid = { name: firstName(p.id + day, q.id), born: day };
          home.kids.push(kid);
          this.remember(p, day, "mem.baby", { kid: kid.name });
          this.remember(q, day, "mem.baby", { kid: kid.name });
          this.log(day, "baby", this.nameOf(p.id), this.nameOf(q.id), [p.id, q.id]);
          this.news.push({ key: "news.baby", vars: { a: this.nameOf(p.id), b: this.nameOf(q.id), kid: kid.name } });
        }
      }
    }
    // Moving away: unhappy at home for ten days and not your friend. Someone new moves in.
    const s = this.sim;
    for (const p of ppl) {
      const r = this.resident(p.id);
      const b = this.city.buildings.get(r?.home ?? 0);
      if (!r || !b) continue;
      const h = s.happinessGrid[s.cellIndex(b.x, b.z)] ?? 0.5;
      p.unhappy = h < 0.3 && s.population > 0 ? p.unhappy + 1 : 0;
      if (p.unhappy >= UNHAPPY_DAYS && r.friendship < 20) this.moveAway(p, r, day);
    }
    // Phase 5, AC: friendships between residents, teens' part-time jobs, retirement life. Bounded: a few
    // people a day, and a home-position table built once a morning.
    this.dailyLife(day, ppl);
    // Story arcs: a friend may tell you about something going on in their life.
    let active = ppl.filter((p) => p.arc).length;
    for (const p of ppl) {
      if (active >= MAX_ARCS) break;
      const r = this.resident(p.id);
      if (!r || p.arc || r.friendship < 10 || hash2(p.id, day, 1321) > 0.06) continue;
      const arc = this.pickArc(p, day);
      if (arc) {
        p.arc = arc;
        active++;
      }
    }
    if (this.movers.length && hash2(day, 9, 1331) < 0.04) {
      // A grown-up child found nothing in town for a while: they move to a neighbouring town.
      const name = this.movers.shift()!.name;
      this.news.push({ key: "news.movedOn", vars: { name, town: this.townFor(day) } });
    }
  }

  private dailyLife(day: number, ppl: Person[]): void {
    if (!ppl.length) return;
    // New friendships: three people a day look among club-mates and near neighbours.
    for (let k = 0; k < 3; k++) {
      const p = ppl[Math.floor(hash2(day, 100 + k, 1401) * ppl.length)];
      if (p.friends.length >= MAX_FRIENDS) continue;
      const cands = ppl.filter((q) => q !== p && q.friends.length < MAX_FRIENDS && !p.friends.includes(q.id) && p.rival !== q.id && ((p.club && q.club === p.club) || this.homeDistance(p.id, q.id) < 16));
      if (!cands.length) continue;
      const q = cands[Math.floor(hash2(day, 200 + k, 1402) * cands.length)];
      p.friends.push(q.id);
      q.friends.push(p.id);
      this.remember(p, day, "mem.newFriend", { name: this.nameOf(q.id) });
      this.remember(q, day, "mem.newFriend", { name: this.nameOf(p.id) });
      this.log(day, "friends", this.nameOf(p.id), this.nameOf(q.id), [p.id, q.id]);
    }
    // Teens find part-time work at 15 and earn on Saturdays; it ends at 18.
    const sat = ((day % 7) + 7) % 7 === 5;
    for (const p of ppl) {
      if (p.age >= GROWN_AGE) {
        p.ptJob = 0;
        continue;
      }
      if (p.age < 15) continue;
      if (p.ptJob && !this.city.buildings.has(p.ptJob)) p.ptJob = 0;
      if (!p.ptJob && hash2(p.id, day, 1403) < 0.15) {
        const home = this.city.buildings.get(this.resident(p.id)?.home ?? 0);
        let best = 0, bd = 30;
        if (home) for (const b of this.city.buildings.values()) {
          if (!PART_TIME.includes(b.kind)) continue;
          const d = Math.abs(b.x - home.x) + Math.abs(b.z - home.z);
          if (d < bd) (bd = d), (best = b.id);
        }
        if (best) {
          p.ptJob = best;
          this.remember(p, day, "mem.ptJob", { kind: this.city.buildings.get(best)!.kind });
        }
      }
      if (p.ptJob && sat) p.earned += 30 + Math.floor(hash2(p.id, day, 1404) * 30);
    }
  }

  /** A resident's family tree: grandparents, parents, partner, children (at home and grown up in town) and
   *  grandchildren, as names with whether they live in town (id) and ages where known. */
  tree(id: number): { name: string; gen: number; parents: { name: string; id: number; parents: string[] }[]; partner: string; kids: { name: string; age: number; id: number; kids: string[] }[] } | null {
    const p = this.people.get(id);
    if (!p) return null;
    const day = this.lastDay < 0 ? 0 : this.lastDay;
    const byName = (n: string) => [...this.people.values()].find((q) => this.nameOf(q.id) === n);
    const name = this.nameOf(id);
    const parents = p.parents.map((n) => {
      const q = byName(n);
      return { name: n, id: q?.id ?? 0, parents: q?.parents ?? [] };
    });
    const grown = [...this.people.values()].filter((q) => q.parents.includes(name)).map((q) => ({ name: this.nameOf(q.id), age: q.age, id: q.id, kids: q.kids.map((k) => k.name) }));
    const home = p.kids.map((k) => ({ name: k.name, age: this.kidAge(k, day), id: 0, kids: [] as string[] }));
    return { name, gen: p.gen, parents, partner: p.partner ? this.nameOf(p.partner) : "", kids: [...home, ...grown] };
  }

  /**
   * A resident's diary for the last `n` days, newest first. Days with something in their memories use that;
   * other days get a line from their life (stage, hobby, part-time job, club day, a friend, the weather).
   * Derived on reading, so it costs nothing in the save or the daily loop.
   */
  diary(id: number, today: number, weatherOf: (day: number) => string, n = 7): { day: number; key: string; vars: Record<string, string | number> }[] {
    const p = this.people.get(id);
    if (!p) return [];
    const out: { day: number; key: string; vars: Record<string, string | number> }[] = [];
    for (let d = today; d > today - n && d >= 0; d--) {
      const mem = [...p.memories].reverse().find((m) => m.day === d);
      if (mem) {
        out.push({ day: d, key: mem.key, vars: { ...(mem.vars ?? {}) } });
        continue;
      }
      const r = hash2(id, d, 1411), v = Math.floor(hash2(d, id, 1412) * DIARY_VARIANTS);
      const st = stageOf(p.age), w = weatherOf(d);
      const club = p.club && ((d % 7) + 7) % 7 === CLUBS[p.club].day;
      const friend = p.friends.length ? this.nameOf(p.friends[Math.floor(r * p.friends.length)]) : "";
      if (club) out.push({ day: d, key: "diary.club", vars: { club: p.club! } });
      else if (w === "rain" || w === "snow" || w === "storm") out.push({ day: d, key: `diary.weather.${w === "storm" ? "rain" : w}.${v}`, vars: {} });
      else if (friend && r < 0.3) out.push({ day: d, key: `diary.friend.${v}`, vars: { name: friend } });
      else if (p.ptJob && ((d % 7) + 7) % 7 === 5) out.push({ day: d, key: "diary.ptJob", vars: { kind: this.city.buildings.get(p.ptJob)?.kind ?? "cafe" } });
      else if (st === "elder" && r < 0.6) out.push({ day: d, key: `diary.retired.${p.hobby}`, vars: {} });
      else if (r < 0.7) out.push({ day: d, key: `diary.hobby.${p.hobby}.${v}`, vars: {} });
      else out.push({ day: d, key: `diary.${st}.${v}`, vars: {} });
    }
    return out;
  }

  private homeDistance(a: number, b: number): number {
    const ra = this.resident(a), rb = this.resident(b);
    const ba = this.city.buildings.get(ra?.home ?? 0), bb = this.city.buildings.get(rb?.home ?? 0);
    return ba && bb ? Math.abs(ba.x - bb.x) + Math.abs(ba.z - bb.z) : 1e9;
  }

  private weddingVenue(): BuildingKind | null {
    for (const k of ["shrine", "temple", "park", "plaza"] as BuildingKind[]) for (const b of this.city.buildings.values()) if (b.kind === k) return k;
    return null;
  }

  private startDating(a: Person, b: Person, day: number): void {
    if (a.partner || b.partner || a === b) return;
    a.partner = b.id;
    b.partner = a.id;
    a.dating = b.dating = day;
    if (a.rival === b.id) this.endRivalry(a, day);
    this.remember(a, day, "mem.dating", { name: this.nameOf(b.id) });
    this.remember(b, day, "mem.dating", { name: this.nameOf(a.id) });
    this.log(day, "dating", this.nameOf(a.id), this.nameOf(b.id), [a.id, b.id]);
  }

  private endRivalry(p: Person, day: number): void {
    const q = this.people.get(p.rival);
    if (q && q.rival === p.id) {
      q.rival = 0;
      this.remember(q, day, "mem.madeUp", { name: this.nameOf(p.id) });
    }
    if (p.rival) this.remember(p, day, "mem.madeUp", { name: this.nameOf(p.rival) });
    p.rival = 0;
  }

  private moveAway(p: Person, r: Resident, day: number): void {
    const town = this.townFor(p.id);
    const old = r.name;
    this.news.push({ key: "news.movedAway", vars: { name: old, town } });
    this.log(day, "moved", old, "", [p.id]);
    // Their partner moves with them.
    if (p.partner) {
      const q = this.people.get(p.partner);
      if (q) {
        q.partner = 0;
        q.dating = q.married = -1;
        this.remember(q, day, "mem.partnerLeft", { name: old });
      }
    }
    for (const o of this.people.values()) {
      if (o.rival === p.id) o.rival = 0;
      if (o.arc?.other === p.id) o.arc = null;
      o.friends = o.friends.filter((f) => f !== p.id);
    }
    const nc = newcomer(r.home + day, day * 7 + 1);
    r.name = nc.name;
    r.personality = nc.personality;
    r.friendship = 0;
    r.talked = -1;
    r.gifted = -1;
    r.request = null;
    const fresh = this.born(p.id + day * 7919, day);
    fresh.id = p.id;
    fresh.name = nc.name;
    fresh.personality = nc.personality;
    fresh.age = 20 + Math.floor(hash2(p.id, day, 1341) * 30);
    this.people.set(p.id, fresh);
    this.remember(fresh, day, "mem.newcomer");
    this.log(day, "newcomer", nc.name, "", [p.id]);
  }

  private pickArc(p: Person, day: number): Arc | null {
    const st = stageOf(p.age);
    const options: { id: ArcId; other: number }[] = [];
    const add = (id: ArcId, other = 0) => {
      if (!p.arcsDone.includes(id)) options.push({ id, other });
    };
    if (st === "teen") add("exam");
    if (st !== "teen") add("lostcat");
    if (st === "adult") add("cafe");
    if (st === "elder") add("photo");
    if (p.rival) add("rivals", p.rival);
    if (st === "adult" && !p.partner) {
      const crush = [...this.people.values()].find((q) => q !== p && !q.partner && q.age >= 20 && q.age < 60 && Math.abs(q.age - p.age) <= 12 && hash2(p.id, q.id, 1322) < 0.5);
      if (crush) add("letter", crush.id);
    }
    if (!options.length) return null;
    const o = options[Math.floor(hash2(p.id, day, 1323) * options.length)];
    return { id: o.id, step: 0, choice: null, day: -1, other: o.other };
  }

  // ---- the player ---------------------------------------------------------------

  /**
   * You chatted with a resident (the first chat of the day). Birthdays count more; an arc moves on.
   * Returns extra lines for what they say.
   */
  chat(id: number, day: number, first: boolean): Line[] {
    const p = this.people.get(id), r = this.resident(id);
    if (!p || !r) return [];
    const lines: Line[] = [];
    if (this.daysToBirthday(p, day) === 0) {
      lines.push({ key: "talk.birthday", vars: { age: p.age } });
      if (first) r.friendship = Math.min(100, r.friendship + 3);
    }
    const A = p.arc;
    if (A && first && A.day < day) {
      if (A.step === 0) {
        lines.push({ key: `arc.${A.id}.intro`, vars: this.arcVars(A) });
        A.step = 1;
        A.day = day;
      } else if (A.step === 2 && A.choice) {
        lines.push(this.finishArc(p, r, day));
        return lines;
      }
    }
    if (A?.step === 1) lines.push({ key: `arc.${A.id}.ask`, vars: this.arcVars(A) });
    else if (A?.step === 2) lines.push({ key: "talk.arcWait" });
    // Their latest memory, or a bit of gossip about somebody else.
    const mem = p.memories[p.memories.length - 1];
    const g = this.gossip(id, day);
    if (g && (hash2(id, day, 1351) < 0.5 || !mem)) lines.push(g);
    else if (mem && day - mem.day <= 3) lines.push({ key: `talk.${mem.key}`, vars: mem.vars });
    if (p.rival && !A) lines.push({ key: "talk.rival", vars: { name: this.nameOf(p.rival) } });
    return lines;
  }

  arcVars(A: Arc): Record<string, string | number> {
    return A.other ? { name: this.nameOf(A.other) } : {};
  }

  /** Answer a resident's question in their story. */
  choose(id: number, choice: "a" | "b", day: number): Result {
    const p = this.people.get(id);
    if (!p?.arc || p.arc.step !== 1) return { ok: false, message: "There is nothing to answer." };
    p.arc.choice = choice;
    p.arc.step = 2;
    p.arc.day = day;
    return { ok: true, message: "You gave your answer. See what happens tomorrow." };
  }

  private finishArc(p: Person, r: Resident, day: number): Line {
    const A = p.arc!;
    const other = A.other ? this.people.get(A.other) : undefined;
    const otherR = A.other ? this.resident(A.other) : undefined;
    let end: string = A.choice!;
    const vars = this.arcVars(A);
    const friend = (n: number) => (r.friendship = Math.max(0, Math.min(100, r.friendship + n)));
    switch (A.id) {
      case "lostcat":
        if (end === "a") {
          friend(6);
          this.life.wallet += 200;
        } else {
          friend(3);
          // A neighbour found the cat thanks to your posters.
          const finder = [...this.people.values()].find((q) => q.id !== p.id);
          if (finder) {
            vars.name = this.nameOf(finder.id);
            this.remember(finder, day, "mem.foundCat", { name: r.name });
          }
        }
        break;
      case "letter":
        // Delivered (a) always works; speaking up themselves (b) works more often than not; otherwise (c)
        // they stay good friends.
        if (other && otherR && !other.partner && !p.partner && (end === "a" || hash2(p.id, day, 1361) < 0.6)) this.startDating(p, other, day);
        else end = "c";
        friend(5);
        break;
      case "cafe":
        if (end === "a") {
          friend(8);
          this.life.give("mochi", 2);
        } else {
          friend(4);
          this.life.wallet += 300;
        }
        break;
      case "rivals":
        if (end === "a") {
          friend(8);
          if (otherR) otherR.friendship = Math.max(0, otherR.friendship - 5);
        } else {
          friend(4);
          if (otherR) otherR.friendship = Math.min(100, otherR.friendship + 4);
          this.endRivalry(p, day);
        }
        break;
      case "photo":
        if (end === "a") {
          if (!this.onMuseumPhoto()) end = "c";
          friend(5);
        } else friend(8);
        break;
      case "exam":
        friend(end === "a" ? 6 : 4);
        break;
    }
    this.remember(p, day, `mem.arc.${A.id}`);
    this.onArcEnd(day, r.name, A.id, end);
    p.arcsDone.push(A.id);
    p.arc = null;
    this.arcsFinished++;
    return { key: `arc.${A.id}.end.${end}`, vars };
  }

  joinClub(c: ClubId): Result {
    if (!CLUB_IDS.includes(c)) return { ok: false, message: "There is no such club." };
    if (this.playerClubs.includes(c)) return { ok: false, message: "You are already a member." };
    if (!this.hasVenue(c)) return { ok: false, message: "This club needs a place to meet first." };
    if (this.playerClubs.length >= PLAYER_CLUBS) return { ok: false, message: `You can be in ${PLAYER_CLUBS} clubs at a time. Leave one first.` };
    this.playerClubs.push(c);
    return { ok: true, message: "You joined the club. It meets once a week." };
  }

  leaveClub(c: ClubId): Result {
    if (!this.playerClubs.includes(c)) return { ok: false, message: "You are not a member." };
    this.playerClubs = this.playerClubs.filter((x) => x !== c);
    return { ok: true, message: "You left the club." };
  }

  /** A piece of town gossip a resident tells you (not about themselves), from the last ten days. */
  gossip(id: number, day: number): Line | null {
    const recent = this.events.filter((e) => day - e.day <= 10 && !e.ids.includes(id));
    if (!recent.length) return null;
    const e = recent[Math.floor(hash2(id, day, 1371) * recent.length)];
    return { key: `gossip.${e.type}`, vars: { a: e.a, b: e.b } };
  }

  /** Scenario setup (phase 5, AB "ageing town"): most residents are 62–84 with grown-up families; a few
   *  young adults remain, single, with no children yet. */
  ageTown(share: number): void {
    const ppl = [...this.people.values()].sort((a, b) => a.id - b.id);
    ppl.forEach((p, i) => {
      if (hash2(p.id, 77, 1391) < share) {
        p.age = 62 + Math.floor(hash2(p.id, 78, 1391) * 23);
        p.kids = [];
      } else {
        p.age = 24 + Math.floor(hash2(p.id, 79, 1391) * 14);
        p.kids = [];
        p.partner = 0;
        p.dating = p.married = -1;
      }
      void i;
    });
    for (const p of ppl) if (p.partner && !this.people.get(p.partner)?.partner) (p.partner = 0), (p.dating = p.married = -1);
  }

  /** Children (under 18) in town. */
  childCount(): number {
    let n = 0;
    for (const p of this.people.values()) n += p.kids.length;
    return n;
  }

  // ---- helpers ----------------------------------------------------------------------

  private remember(p: Person, day: number, key: string, vars?: Record<string, string | number>): void {
    // Weekly club nights replace the last club night instead of pushing older memories out.
    const last = p.memories[p.memories.length - 1];
    if (last && (key === "mem.club" || key === "mem.clubWithYou") && (last.key === "mem.club" || last.key === "mem.clubWithYou")) p.memories.pop();
    p.memories.push(vars ? { day, key, vars } : { day, key });
    if (p.memories.length > MEMORIES) p.memories.splice(0, p.memories.length - MEMORIES);
  }

  private log(day: number, type: TownEventType, a: string, b: string, ids: number[]): void {
    this.events.push({ day, type, a, b, ids });
    if (this.events.length > EVENTS) this.events.splice(0, this.events.length - EVENTS);
  }

  takeNews(): News[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  // ---- save ------------------------------------------------------------------------

  save(): unknown {
    // Compact rows (v2): [id, age, birthday, partner, dating, married, kids, club, rival, memories, arc, arcsDone,
    // unhappy, name, personality]; memories are [day, key without "mem.", vars]. Version 1 (objects) still loads.
    const mem = (m: Memory) => (m.vars ? [m.day, m.key.slice(4), m.vars] : [m.day, m.key.slice(4)]);
    return {
      v: 2,
      people: [...this.people.values()].map((p) => [p.id, p.age, p.birthday, p.partner, p.dating, p.married, p.kids.map((k) => [k.name, k.born]), p.club ?? 0, p.rival, p.memories.map(mem), p.arc ? [p.arc.id, p.arc.step, p.arc.choice ?? 0, p.arc.day, p.arc.other] : 0, p.arcsDone.join(","), p.unhappy, p.name ?? 0, p.personality ?? 0, HOBBIES.indexOf(p.hobby), p.parents.length ? p.parents : 0, p.gen, p.friends, p.ptJob, p.earned]),
      events: this.events.map((e) => [e.day, e.type, e.a, e.b, e.ids]),
      clubs: this.playerClubs.slice(),
      movers: this.movers.map((m) => ({ ...m, parents: m.parents.slice() })),
      nights: this.clubNights,
      arcs: this.arcsFinished,
      lastDay: this.lastDay,
    };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : def);
    const str = (v: unknown, max = 60) => (typeof v === "string" && v.length <= max ? v : "");
    const vars = (v: unknown): Record<string, string | number> | undefined => {
      if (!v || typeof v !== "object") return undefined;
      const o: Record<string, string | number> = {};
      for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 4)) if (/^[a-z]{1,8}$/.test(k) && (typeof x === "number" ? Number.isFinite(x) : typeof x === "string" && x.length <= 60)) o[k] = x as string | number;
      return o;
    };
    const here = new Set(this.life.residents.map((r) => r.id));
    // Version 2 rows back to the object form version 1 used.
    const fromRow = (r: unknown): unknown => {
      if (!Array.isArray(r)) return r;
      const a = r[10];
      return {
        id: r[0], age: r[1], birthday: r[2], partner: r[3], dating: r[4], married: r[5],
        kids: Array.isArray(r[6]) ? (r[6] as unknown[]).map((k) => (Array.isArray(k) ? { name: k[0], born: k[1] } : null)) : [],
        club: r[7], rival: r[8],
        memories: Array.isArray(r[9]) ? (r[9] as unknown[]).map((m) => (Array.isArray(m) ? { day: m[0], key: typeof m[1] === "string" ? `mem.${m[1]}` : "", vars: m[2] } : null)) : [],
        arc: Array.isArray(a) ? { id: a[0], step: a[1], choice: a[2], day: a[3], other: a[4] } : null,
        arcsDone: typeof r[11] === "string" ? r[11].split(",") : [],
        unhappy: r[12], name: r[13], personality: r[14],
        // Phase 5, AC (older rows end at 14 and get the defaults).
        hobby: typeof r[15] === "number" ? HOBBIES[r[15]] : undefined, parents: r[16], gen: r[17], friends: r[18], ptJob: r[19], earned: r[20],
      };
    };
    if (Array.isArray(d.people)) {
      for (const raw of d.people.slice(0, 200).map(fromRow) as Record<string, unknown>[]) {
        if (!raw || typeof raw !== "object" || !Number.isInteger(raw.id) || !here.has(raw.id as number)) continue;
        const id = raw.id as number;
        const p: Person = {
          id,
          age: num(raw.age, 13, 99, 30),
          birthday: num(raw.birthday, 0, LIFE_YEAR_DAYS - 1, 0),
          partner: num(raw.partner, 0, 1e9, 0),
          dating: num(raw.dating, -1, 1e7, -1),
          married: num(raw.married, -1, 1e7, -1),
          kids: Array.isArray(raw.kids) ? (raw.kids as Record<string, unknown>[]).slice(0, MAX_KIDS + 2).filter((k) => k && str(k.name, 24)).map((k) => ({ name: str(k.name, 24), born: num(k.born, -1e7, 1e7, 0) })) : [],
          club: CLUB_IDS.includes(raw.club as ClubId) ? (raw.club as ClubId) : null,
          rival: num(raw.rival, 0, 1e9, 0),
          memories: Array.isArray(raw.memories) ? (raw.memories as Record<string, unknown>[]).slice(-MEMORIES).filter((m) => m && /^mem\.[a-zA-Z.]{1,30}$/.test(str(m.key))).map((m) => ({ day: num(m.day, 0, 1e7, 0), key: str(m.key), ...(vars(m.vars) ? { vars: vars(m.vars) } : {}) })) : [],
          arc: null,
          arcsDone: Array.isArray(raw.arcsDone) ? (raw.arcsDone as unknown[]).filter((a): a is ArcId => ARC_IDS.includes(a as ArcId)) : [],
          unhappy: num(raw.unhappy, 0, 1000, 0),
          hobby: HOBBIES.includes(raw.hobby as HobbyId) ? (raw.hobby as HobbyId) : HOBBIES[Math.floor(hash2(id, 11, 1291) * HOBBIES.length)],
          parents: Array.isArray(raw.parents) ? (raw.parents as unknown[]).map((x) => str(x, 40)).filter(Boolean).slice(0, 2) : [],
          gen: num(raw.gen, 1, 99, 1),
          friends: Array.isArray(raw.friends) ? [...new Set((raw.friends as unknown[]).filter((x): x is number => Number.isInteger(x) && here.has(x as number) && x !== id))].slice(0, MAX_FRIENDS) : [],
          ptJob: num(raw.ptJob, 0, 1e9, 0),
          earned: num(raw.earned, 0, 1e9, 0),
        };
        const a = raw.arc as Record<string, unknown> | null;
        if (a && typeof a === "object" && ARC_IDS.includes(a.id as ArcId)) p.arc = { id: a.id as ArcId, step: num(a.step, 0, 2, 0), choice: a.choice === "a" || a.choice === "b" ? a.choice : null, day: num(a.day, -1, 1e7, -1), other: num(a.other, 0, 1e9, 0) };
        if (p.arc?.step === 2 && !p.arc.choice) p.arc.step = 1;
        const name = str(raw.name, 40);
        if (name) p.name = name;
        if (PERSONALITIES.includes(raw.personality as Personality)) p.personality = raw.personality as Personality;
        this.people.set(id, p);
      }
      // Links to people who are not here any more are dropped.
      for (const p of this.people.values()) {
        if (p.partner && this.people.get(p.partner)?.partner !== p.id) {
          p.partner = 0;
          p.dating = p.married = -1;
        }
        if (p.rival && !this.people.has(p.rival)) p.rival = 0;
        if (p.arc?.other && !this.people.has(p.arc.other)) p.arc = null;
        // A newcomer's name and personality replace the seeded ones in Life.
        const r = this.resident(p.id);
        if (r && p.name) r.name = p.name;
        if (r && p.personality) r.personality = p.personality;
      }
    }
    const types: TownEventType[] = ["dating", "wedding", "baby", "retired", "moved", "grown", "rival", "newcomer", "school", "friends"];
    if (Array.isArray(d.events)) this.events = (d.events as unknown[]).map((e) => (Array.isArray(e) ? { day: e[0], type: e[1], a: e[2], b: e[3], ids: e[4] } : e) as Record<string, unknown>).slice(-EVENTS).filter((e) => e && types.includes(e.type as TownEventType)).map((e) => ({ day: num(e.day, 0, 1e7, 0), type: e.type as TownEventType, a: str(e.a), b: str(e.b), ids: Array.isArray(e.ids) ? (e.ids as unknown[]).filter((x): x is number => Number.isInteger(x)).slice(0, 2) : [] }));
    if (Array.isArray(d.clubs)) this.playerClubs = [...new Set((d.clubs as unknown[]).filter((c): c is ClubId => CLUB_IDS.includes(c as ClubId)))].slice(0, PLAYER_CLUBS);
    // Movers were names (U1); since AC they carry their parents and generation.
    if (Array.isArray(d.movers))
      this.movers = (d.movers as unknown[])
        .map((m) => (typeof m === "string" ? { name: str(m, 40), parents: [], gen: 2 } : m && typeof m === "object" ? { name: str((m as Record<string, unknown>).name, 40), parents: Array.isArray((m as Record<string, unknown>).parents) ? ((m as Record<string, unknown>).parents as unknown[]).map((x) => str(x, 40)).filter(Boolean).slice(0, 2) : [], gen: num((m as Record<string, unknown>).gen, 1, 99, 2) } : { name: "", parents: [], gen: 2 }))
        .filter((m) => m.name)
        .slice(0, 4);
    this.clubNights = num(d.nights, 0, 1e7, 0);
    this.arcsFinished = num(d.arcs, 0, 1e7, 0);
    this.lastDay = num(d.lastDay, -1, 1e7, -1);
    // Residents without a saved life (an older save) get a seeded one.
    if (this.lastDay >= 0) this.sync(this.lastDay, false);
  }

  reset(): void {
    this.people.clear();
    this.events = [];
    this.playerClubs = [];
    this.movers = [];
    this.clubNights = 0;
    this.arcsFinished = 0;
    this.lastDay = -1;
    this.news = [];
  }
}

/** Building kinds a club can meet at, for the UI's "needs a …" note. */
export function clubVenueKinds(c: ClubId): BuildingKind[] {
  return CLUBS[c].venues.filter((k) => k in CATALOG);
}
