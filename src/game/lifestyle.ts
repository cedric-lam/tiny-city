// Player life 2 (phase 6, AK). Everything here is optional; the city stays the core. It builds on what the
// player already does (shifts, deliveries, photos, the garden, fishing, the pet, friends) rather than adding
// new chores:
// - careers: level titles and the next promotion (levels are the economy's); one side job (courier,
//   photographer, stall keeper, dog walker) that pays for things you already do, with its own levels;
// - home: buy a bigger home from your wallet, renovations that take a few days (comfort raises shift pay,
//   solar panels earn a little, a kitchen and a studio speed up hobbies), and a home value;
// - garden and pet: seeds by season (in-season harvests pay); a named pet with a bond, daily care and tricks;
// - friends and family: friend tiers; invitations to friends' weddings and babies (from the town's own events)
//   and to family events (parents' visits, a sister's wedding, a niece, grandma's 88th birthday);
// - hobbies: seven skills levelled by doing them;
// - retirement: when you like, a pension and a summary of your life in town; back to work at any time.
// Nothing here punishes: declining an invitation or skipping the pet costs nothing but the moment.
// Pure logic, saved in ext.lifestyle.
import { seasonOf, type Season } from "./calendar";
import type { GameSystem } from "./game";
import { hash2 } from "./rng";

export type Hobby = "catching" | "photography" | "gardening" | "cooking" | "crafting" | "running" | "stargazing";
export const HOBBY_LIST: readonly Hobby[] = ["catching", "photography", "gardening", "cooking", "crafting", "running", "stargazing"];
/** XP for skill levels 1..6. */
export const SKILL_XP = [0, 5, 15, 35, 70, 120];
export function skillLevel(xp: number): number {
  let l = 1;
  for (let i = 1; i < SKILL_XP.length; i++) if (xp >= SKILL_XP[i]) l = i + 1;
  return l;
}

export type SideJob = "courier" | "photographer" | "stall" | "dogwalker";
export const SIDE_JOBS: readonly SideJob[] = ["courier", "photographer", "stall", "dogwalker"];
/** Pay per task at level 1 (+20 % a level), and tasks for levels 2..4. */
export const SIDE_PAY: Record<SideJob, number> = { courier: 60, photographer: 40, stall: 70, dogwalker: 50 };
export const SIDE_LEVELS = [0, 5, 15, 30];
export function sideLevel(units: number): number {
  let l = 1;
  for (let i = 1; i < SIDE_LEVELS.length; i++) if (units >= SIDE_LEVELS[i]) l = i + 1;
  return l;
}

export type Renovation = "kitchen" | "bath" | "insulation" | "solar" | "studio";
export const RENOVATION_LIST: readonly Renovation[] = ["kitchen", "bath", "insulation", "solar", "studio"];
export const RENOVATIONS: Record<Renovation, { price: number; days: number; comfort: number }> = {
  kitchen: { price: 4000, days: 3, comfort: 2 },
  bath: { price: 3000, days: 2, comfort: 2 },
  insulation: { price: 5000, days: 4, comfort: 1 },
  solar: { price: 8000, days: 5, comfort: 1 },
  studio: { price: 6000, days: 4, comfort: 1 },
};
/** Shift pay rises 2 % a comfort point; solar panels earn this a day. */
export const COMFORT_PAY = 0.02;
export const SOLAR_DAILY = 30;
/** Price to move up from house level i (index) to i + 1, and the value of each level. */
export const BIGGER_HOME = [0, 12000, 30000, 60000];
export const HOME_VALUE = [20000, 45000, 90000, 160000];

export type Crop = "radish" | "strawberry" | "tomato" | "cucumber" | "sweetpotato" | "cabbage";
export const CROP_LIST: readonly Crop[] = ["radish", "strawberry", "tomato", "cucumber", "sweetpotato", "cabbage"];
export const CROPS: Record<Crop, { seasons: Season[]; value: number }> = {
  radish: { seasons: ["spring", "autumn"], value: 40 },
  strawberry: { seasons: ["spring"], value: 90 },
  tomato: { seasons: ["summer"], value: 70 },
  cucumber: { seasons: ["summer"], value: 50 },
  sweetpotato: { seasons: ["autumn"], value: 80 },
  cabbage: { seasons: ["winter", "autumn"], value: 60 },
};

export const PET_NAMES = 6;
export const TRICKS = ["sit", "paw", "spin"] as const;
export const TRICK_BOND = [30, 60, 90];
export type PetCare = "feed" | "walk" | "play";
const CARE: Record<PetCare, number> = { feed: 5, walk: 8, play: 5 };

export type InviteType = "friendWedding" | "friendBaby" | "visitNewYear" | "visitObon" | "siblingWedding" | "niece" | "beiju";
export const INVITE_TYPES: readonly InviteType[] = ["friendWedding", "friendBaby", "visitNewYear", "visitObon", "siblingWedding", "niece", "beiju"];
/** What going costs (a gift, a train ticket) and what it gives (a visit from your parents brings a parcel). */
export const INVITE_COST: Record<InviteType, number> = { friendWedding: 500, friendBaby: 300, visitNewYear: 0, visitObon: 0, siblingWedding: 800, niece: 300, beiju: 400 };
const INVITE_GIFT: Partial<Record<InviteType, number>> = { visitNewYear: 300, visitObon: 300 };
const INVITE_DAYS = 3;
export interface Invite { type: InviteType; name: string; id: number; until: number }

/** Pension a day: a base and a share for every career level reached. */
export function pension(level: number): number {
  return 150 + 30 * Math.max(0, level - 1);
}

/** Counters from the other systems, read each morning (the deltas earn XP and pay). */
export interface LifeStats {
  caught: number; photos: number; harvests: number; cooked: number; crafted: number; walked: number;
  marathons: number; stars: number; auroras: number; deliveries: number; stalls: number; shifts: number;
}
const STAT_KEYS: (keyof LifeStats)[] = ["caught", "photos", "harvests", "cooked", "crafted", "walked", "marathons", "stars", "auroras", "deliveries", "stalls", "shifts"];

export interface LifeSummary {
  day: number; days: number; career: string | null; level: number; shifts: number; sideUnits: number; sideEarned: number;
  house: number; renovations: number; homeValue: number; harvests: number; pet: string | null; petName: number; bond: number; tricks: number;
  best: number; close: number; friends: number; events: number; topHobby: Hobby; topLevel: number; wallet: number;
  population: number; eras: number; mayorYears: number;
}

type Result = { ok: boolean; message: string };
type News = { key: string; vars: Record<string, string | number> };
/** Most mornings replayed at once after a gap. */
const CATCH_UP = 28;

export class Lifestyle implements GameSystem {
  readonly id = "lifestyle";
  xp: Record<Hobby, number> = blankXp();
  sideJob: SideJob | null = null;
  sideUnits: Record<SideJob, number> = { courier: 0, photographer: 0, stall: 0, dogwalker: 0 };
  sideEarned = 0;
  crop: Crop = "radish";
  gardenEarned = 0;
  renovated: Renovation[] = [];
  building: { reno: Renovation; until: number } | null = null;
  pet = { name: 0, bond: 0, cared: { feed: -1, walk: -1, play: -1 } as Record<PetCare, number>, tricks: 0 };
  invites: Invite[] = [];
  attended = 0;
  retired = -1;
  summary: LifeSummary | null = null;
  private snap: LifeStats | null = null;
  private lastDay = -1;
  private news: News[] = [];
  private seen = new Set<string>();

  // ---- set by the game --------------------------------------------------------------------------------------
  stats: () => LifeStats = () => blankStats();
  wallet: () => number = () => 0;
  pay: (amount: number) => void = () => {};
  petSpecies: () => string | null = () => null;
  gardenBeds: () => number = () => 1;
  floors: () => number = () => 1;
  houseLevel: () => number = () => 1;
  expandHouse: () => Result = () => ({ ok: false, message: "No house." });
  residents: () => { id: number; name: string; friendship: number }[] = () => [];
  befriend: (id: number, amount: number) => void = () => {};
  townEvents: () => { day: number; type: string; a: string; b: string; ids: number[] }[] = () => [];
  career: () => { career: string | null; level: number; shifts: number } = () => ({ career: null, level: 1, shifts: 0 });
  dayOfYear: (day: number) => number = (d) => d % 365;
  seed = 1;
  town: () => { population: number; eras: number; mayorYears: number } = () => ({ population: 0, eras: 0, mayorYears: 0 });

  /** Comfort from finished renovations (shift pay rises COMFORT_PAY a point). */
  comfort(): number {
    return this.renovated.reduce((a, r) => a + RENOVATIONS[r].comfort, 0);
  }

  /** Multiplier on shift pay (the economy asks). */
  payBonus(): number {
    return 1 + this.comfort() * COMFORT_PAY;
  }

  homeValue(): number {
    const lvl = Math.min(HOME_VALUE.length, Math.max(1, this.houseLevel()));
    return HOME_VALUE[lvl - 1] + Math.max(0, this.floors() - 1) * 15000 + Math.round(this.renovated.reduce((a, r) => a + RENOVATIONS[r].price, 0) * 1.2) + Math.max(0, this.gardenBeds() - 1) * 1000;
  }

  /** The family's names (fixed for the map): the sister, and the niece once she is born. */
  familyName(who: "sister" | "niece"): number {
    return Math.floor(hash2(this.seed & 0xffff, who === "sister" ? 1 : 2, 951) * 4);
  }

  /** Day (absolute) of each once-in-a-life family event. */
  familyDay(type: "siblingWedding" | "niece" | "beiju"): number {
    const year = type === "siblingWedding" ? 1 : type === "niece" ? 2 : 3;
    return year * 365 + 30 + Math.floor(hash2(this.seed & 0xffff, year, 952) * 300);
  }

  update(day: number): void {
    if (this.lastDay > day) this.lastDay = day - 1;
    else if (this.lastDay >= 0 && day - this.lastDay > CATCH_UP) this.lastDay = day - CATCH_UP;
    if (this.lastDay < 0) {
      this.lastDay = day;
      this.snap = this.snap ?? this.stats();
      return;
    }
    if (this.lastDay >= day) return;
    this.tally();
    while (this.lastDay < day) {
      this.lastDay++;
      this.morning(this.lastDay);
    }
  }

  takeNews(): News[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  /** What was done since the last look: hobby XP, side-job tasks and pay, in-season harvests. */
  private tally(): void {
    const now = this.stats(), was = this.snap ?? now;
    const d = Object.fromEntries(STAT_KEYS.map((k) => [k, Math.max(0, (now[k] ?? 0) - (was[k] ?? 0))])) as unknown as LifeStats;
    this.snap = now;
    const kitchen = this.renovated.includes("kitchen") ? 1.5 : 1, studio = this.renovated.includes("studio") ? 1.5 : 1;
    const gain: Record<Hobby, number> = {
      catching: d.caught, photography: d.photos * studio, gardening: d.harvests * 2, cooking: d.cooked * kitchen, crafting: d.crafted * studio,
      running: d.walked / 500 + d.marathons * 5, stargazing: d.stars + d.auroras * 3,
    };
    for (const h of HOBBY_LIST) {
      if (!gain[h]) continue;
      const before = skillLevel(this.xp[h]);
      this.xp[h] = Math.min(1e7, +(this.xp[h] + gain[h]).toFixed(3));
      const after = skillLevel(this.xp[h]);
      if (after > before) this.news.push({ key: "news.life2.skill", vars: { hobby: h, skill: after } });
    }
    if (this.sideJob) {
      const units = this.sideJob === "courier" ? d.deliveries : this.sideJob === "photographer" ? d.photos : this.sideJob === "stall" ? d.stalls : 0;
      if (units) this.sideWork(units);
    }
    if (d.harvests) {
      const season = seasonOf(this.dayOfYear(this.lastDay + 1));
      const c = CROPS[this.crop];
      const money = Math.round(d.harvests * c.value * Math.max(1, this.gardenBeds()) * (c.seasons.includes(season) ? 1 : 0.5));
      this.pay(money);
      this.gardenEarned += money;
    }
  }

  private sideWork(units: number): void {
    const job = this.sideJob;
    if (!job) return;
    const before = sideLevel(this.sideUnits[job]);
    let money = 0;
    for (let i = 0; i < units; i++) {
      money += Math.round(SIDE_PAY[job] * (1 + 0.2 * (sideLevel(this.sideUnits[job]) - 1)));
      this.sideUnits[job]++;
    }
    this.pay(money);
    this.sideEarned += money;
    const after = sideLevel(this.sideUnits[job]);
    if (after > before) this.news.push({ key: "news.life2.side", vars: { job, level: after } });
  }

  private morning(day: number): void {
    if (this.building && day >= this.building.until) {
      this.renovated.push(this.building.reno);
      this.news.push({ key: "news.life2.reno", vars: { reno: this.building.reno } });
      this.building = null;
    }
    if (this.renovated.includes("solar")) this.pay(SOLAR_DAILY);
    if (this.retired >= 0) this.pay(pension(this.career().level));
    // The pet misses a day without care (gently: never below 10).
    if (this.petSpecies()) {
      const cared = Object.values(this.pet.cared).some((d) => d >= day - 1);
      if (!cared && this.pet.bond > 10) this.pet.bond = Math.max(10, this.pet.bond - 3);
    }
    this.invites = this.invites.filter((i) => i.until >= day);
    // Family events.
    const doy = this.dayOfYear(day);
    if (doy === 1) this.invite({ type: "visitNewYear", name: "", id: 0, until: day + INVITE_DAYS }, `ny${day}`);
    if (doy === 226) this.invite({ type: "visitObon", name: "", id: 0, until: day + INVITE_DAYS }, `ob${day}`);
    for (const type of ["siblingWedding", "niece", "beiju"] as const) if (this.familyDay(type) === day) this.invite({ type, name: "", id: 0, until: day + INVITE_DAYS + 4 }, type);
    // Friends' weddings and babies, from the town's own events.
    const friends = new Map(this.residents().filter((r) => r.friendship >= 50).map((r) => [r.id, r]));
    for (const e of this.townEvents()) {
      if (e.day !== day - 1 && e.day !== day) continue;
      if (e.type !== "wedding" && e.type !== "baby") continue;
      const f = e.ids.map((id) => friends.get(id)).find((r) => r);
      if (f) this.invite({ type: e.type === "wedding" ? "friendWedding" : "friendBaby", name: f.name, id: f.id, until: day + INVITE_DAYS }, `${e.type}${e.day}:${f.id}`);
    }
  }

  private invite(inv: Invite, key: string): void {
    if (this.seen.has(key)) return;
    this.seen.add(key);
    if (this.seen.size > 200) this.seen = new Set([...this.seen].slice(-100));
    this.invites.push(inv);
    if (this.invites.length > 6) this.invites.shift();
    this.news.push({ key: "news.life2.invite", vars: { inv: inv.type, name: inv.name, sister: this.familyName("sister"), niece: this.familyName("niece") } });
  }

  // ---- player actions --------------------------------------------------------------------------------------

  chooseSideJob(job: SideJob | null): Result {
    if (job !== null && !SIDE_JOBS.includes(job)) return { ok: false, message: "No such side job." };
    if (job === "dogwalker" && this.petSpecies() !== "dog") return { ok: false, message: "Dog walking needs a dog of your own first." };
    this.sideJob = job;
    return { ok: true, message: job ? "Side job chosen." : "Side job given up." };
  }

  chooseCrop(c: Crop): Result {
    if (!CROP_LIST.includes(c)) return { ok: false, message: "No such seeds." };
    this.crop = c;
    return { ok: true, message: "Seeds chosen." };
  }

  /** The crops in season today. */
  inSeason(day: number): Crop[] {
    const s = seasonOf(this.dayOfYear(day));
    return CROP_LIST.filter((c) => CROPS[c].seasons.includes(s));
  }

  renovate(r: Renovation, day: number): Result {
    if (!RENOVATION_LIST.includes(r)) return { ok: false, message: "No such renovation." };
    if (this.renovated.includes(r)) return { ok: false, message: "That is already done." };
    if (this.building) return { ok: false, message: "The builders are already at work." };
    const p = RENOVATIONS[r].price;
    if (this.wallet() < p) return { ok: false, message: "Not enough money in your wallet." };
    this.pay(-p);
    this.building = { reno: r, until: day + RENOVATIONS[r].days };
    return { ok: true, message: "Renovation started." };
  }

  buyBiggerHome(): Result {
    const lvl = this.houseLevel();
    if (lvl >= BIGGER_HOME.length) return { ok: false, message: "Your home is already the biggest there is." };
    const p = BIGGER_HOME[lvl];
    if (this.wallet() < p) return { ok: false, message: "Not enough money in your wallet." };
    const r = this.expandHouse();
    if (!r.ok) return r;
    this.pay(-p);
    this.news.push({ key: "news.life2.home", vars: { house: lvl + 1 } });
    return { ok: true, message: "You moved up to a bigger home." };
  }

  care(what: PetCare, day: number): Result {
    if (!this.petSpecies()) return { ok: false, message: "No pet to look after yet." };
    if (!(what in CARE)) return { ok: false, message: "No pet to look after yet." };
    if (what === "walk" && this.petSpecies() !== "dog") return { ok: false, message: "Cats go for walks on their own." };
    if (this.pet.cared[what] === day) return { ok: false, message: "Already done today." };
    this.pet.cared[what] = day;
    const before = this.pet.bond;
    this.pet.bond = Math.min(100, this.pet.bond + CARE[what]);
    const tricks = TRICK_BOND.filter((b) => this.pet.bond >= b).length;
    if (tricks > this.pet.tricks) {
      this.pet.tricks = tricks;
      this.news.push({ key: "news.life2.trick", vars: { pet: this.pet.name, trick: TRICKS[tricks - 1] } });
    }
    if (what === "walk" && this.sideJob === "dogwalker" && this.petSpecies() === "dog") this.sideWork(1);
    return { ok: true, message: this.pet.bond > before ? "Your pet loves it!" : "Your pet is as happy as can be." };
  }

  namePet(n: number): Result {
    if (!Number.isInteger(n) || n < 0 || n >= PET_NAMES) return { ok: false, message: "No such name." };
    this.pet.name = n;
    return { ok: true, message: "Name chosen." };
  }

  answer(index: number, go: boolean): Result {
    const inv = this.invites[index];
    if (!inv) return { ok: false, message: "No such invitation." };
    if (!go) {
      this.invites.splice(index, 1);
      return { ok: true, message: "Invitation declined." };
    }
    const cost = INVITE_COST[inv.type];
    if (this.wallet() < cost) return { ok: false, message: "Not enough money in your wallet." };
    this.pay(INVITE_GIFT[inv.type] ?? 0);
    this.pay(-cost);
    if (inv.id) this.befriend(inv.id, 10);
    this.attended++;
    this.invites.splice(index, 1);
    this.news.push({ key: "news.life2.went", vars: { inv: inv.type, name: inv.name, sister: this.familyName("sister"), niece: this.familyName("niece") } });
    return { ok: true, message: "Invitation accepted." };
  }

  retire(day: number): Result {
    if (this.retired >= 0) return { ok: false, message: "You are already retired." };
    this.retired = day;
    this.summary = this.summarise(day);
    this.news.push({ key: "news.life2.retired", vars: { pension: pension(this.career().level) } });
    return { ok: true, message: "Retired. Enjoy it!" };
  }

  unretire(): Result {
    if (this.retired < 0) return { ok: false, message: "You are not retired." };
    this.retired = -1;
    return { ok: true, message: "Back to work." };
  }

  /** The life so far (shown at retirement, and live in the sheet). */
  summarise(day: number): LifeSummary {
    const c = this.career(), rs = this.residents(), t = this.town();
    const top = HOBBY_LIST.reduce((a, h) => (this.xp[h] > this.xp[a] ? h : a), HOBBY_LIST[0]);
    return {
      day, days: day, career: c.career, level: c.level, shifts: c.shifts,
      sideUnits: SIDE_JOBS.reduce((a, j) => a + this.sideUnits[j], 0), sideEarned: this.sideEarned,
      house: this.houseLevel(), renovations: this.renovated.length, homeValue: this.homeValue(), harvests: this.stats().harvests,
      pet: this.petSpecies(), petName: this.pet.name, bond: this.pet.bond, tricks: this.pet.tricks,
      best: rs.filter((r) => r.friendship >= 80).length, close: rs.filter((r) => r.friendship >= 50 && r.friendship < 80).length, friends: rs.filter((r) => r.friendship >= 20 && r.friendship < 50).length,
      events: this.attended, topHobby: top, topLevel: skillLevel(this.xp[top]), wallet: Math.round(this.wallet()),
      population: t.population, eras: t.eras, mayorYears: t.mayorYears,
    };
  }

  save(): unknown {
    return {
      xp: HOBBY_LIST.map((h) => this.xp[h]),
      side: this.sideJob ? SIDE_JOBS.indexOf(this.sideJob) : -1, units: SIDE_JOBS.map((j) => this.sideUnits[j]), sideEarned: this.sideEarned,
      crop: CROP_LIST.indexOf(this.crop), gardenEarned: this.gardenEarned,
      reno: this.renovated.map((r) => RENOVATION_LIST.indexOf(r)), building: this.building ? [RENOVATION_LIST.indexOf(this.building.reno), this.building.until] : null,
      pet: [this.pet.name, this.pet.bond, this.pet.cared.feed, this.pet.cared.walk, this.pet.cared.play, this.pet.tricks],
      inv: this.invites.map((i) => [INVITE_TYPES.indexOf(i.type), i.name, i.id, i.until]), attended: this.attended, seen: [...this.seen].slice(-60),
      retired: this.retired, summary: this.summary, snap: this.snap ? STAT_KEYS.map((k) => this.snap![k]) : null, lastDay: this.lastDay,
    };
  }

  load(data: unknown): void {
    this.reset();
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") return;
    const n = (v: unknown, lo: number, hi: number, fb: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fb);
    const int = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
    if (Array.isArray(d.xp)) HOBBY_LIST.forEach((h, i) => (this.xp[h] = n((d.xp as unknown[])[i], 0, 1e7, 0)));
    if (int(d.side, 0, SIDE_JOBS.length - 1)) this.sideJob = SIDE_JOBS[d.side as number];
    if (Array.isArray(d.units)) SIDE_JOBS.forEach((j, i) => (this.sideUnits[j] = Math.round(n((d.units as unknown[])[i], 0, 1e7, 0))));
    this.sideEarned = Math.round(n(d.sideEarned, 0, 1e12, 0));
    if (int(d.crop, 0, CROP_LIST.length - 1)) this.crop = CROP_LIST[d.crop as number];
    this.gardenEarned = Math.round(n(d.gardenEarned, 0, 1e12, 0));
    if (Array.isArray(d.reno)) for (const r of d.reno) if (int(r, 0, RENOVATION_LIST.length - 1) && !this.renovated.includes(RENOVATION_LIST[r as number])) this.renovated.push(RENOVATION_LIST[r as number]);
    const b = d.building;
    if (Array.isArray(b) && int(b[0], 0, RENOVATION_LIST.length - 1) && int(b[1], 0, 1e7) && !this.renovated.includes(RENOVATION_LIST[b[0] as number])) this.building = { reno: RENOVATION_LIST[b[0] as number], until: b[1] as number };
    if (Array.isArray(d.pet)) {
      const p = d.pet as unknown[];
      this.pet.name = int(p[0], 0, PET_NAMES - 1) ? (p[0] as number) : 0;
      this.pet.bond = Math.round(n(p[1], 0, 100, 0));
      this.pet.cared = { feed: Math.round(n(p[2], -1, 1e7, -1)), walk: Math.round(n(p[3], -1, 1e7, -1)), play: Math.round(n(p[4], -1, 1e7, -1)) };
      this.pet.tricks = Math.min(TRICK_BOND.filter((x) => this.pet.bond >= x).length, Math.round(n(p[5], 0, TRICKS.length, 0)));
    }
    if (Array.isArray(d.inv))
      for (const r of (d.inv as unknown[]).slice(0, 6)) {
        if (!Array.isArray(r) || !int(r[0], 0, INVITE_TYPES.length - 1) || typeof r[1] !== "string" || !int(r[2], 0, 1e9) || !int(r[3], 0, 1e7)) continue;
        this.invites.push({ type: INVITE_TYPES[r[0] as number], name: (r[1] as string).slice(0, 40), id: r[2] as number, until: r[3] as number });
      }
    this.attended = Math.round(n(d.attended, 0, 1e6, 0));
    if (Array.isArray(d.seen)) for (const s of (d.seen as unknown[]).slice(-60)) if (typeof s === "string" && s.length < 40) this.seen.add(s);
    this.retired = int(d.retired, -1, 1e7) ? (d.retired as number) : -1;
    this.summary = this.retired >= 0 ? readSummary(d.summary) : null;
    if (Array.isArray(d.snap)) {
      const s = blankStats();
      STAT_KEYS.forEach((k, i) => (s[k] = n((d.snap as unknown[])[i], 0, 1e12, 0)));
      this.snap = s;
    }
    this.lastDay = int(d.lastDay, -1, 1e7) ? (d.lastDay as number) : -1;
  }

  reset(): void {
    this.xp = blankXp();
    this.sideJob = null;
    this.sideUnits = { courier: 0, photographer: 0, stall: 0, dogwalker: 0 };
    this.sideEarned = this.gardenEarned = 0;
    this.crop = "radish";
    this.renovated = [];
    this.building = null;
    this.pet = { name: 0, bond: 0, cared: { feed: -1, walk: -1, play: -1 }, tricks: 0 };
    this.invites = [];
    this.attended = 0;
    this.retired = -1;
    this.summary = null;
    this.snap = null;
    this.lastDay = -1;
    this.news = [];
    this.seen = new Set();
  }
}

function blankXp(): Record<Hobby, number> {
  return Object.fromEntries(HOBBY_LIST.map((h) => [h, 0])) as Record<Hobby, number>;
}

function blankStats(): LifeStats {
  return Object.fromEntries(STAT_KEYS.map((k) => [k, 0])) as unknown as LifeStats;
}

/** A retirement summary from a save: numbers only, known hobbies; anything else is dropped. */
function readSummary(v: unknown): LifeSummary | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const out = {} as Record<string, unknown>;
  const nums = ["day", "days", "level", "shifts", "sideUnits", "sideEarned", "house", "renovations", "homeValue", "harvests", "petName", "bond", "tricks", "best", "close", "friends", "events", "topLevel", "wallet", "population", "eras", "mayorYears"];
  for (const k of nums) {
    if (typeof o[k] !== "number" || !Number.isFinite(o[k] as number) || Math.abs(o[k] as number) > 1e12) return null;
    out[k] = o[k];
  }
  out.career = typeof o.career === "string" && o.career.length < 20 ? o.career : null;
  out.pet = o.pet === "cat" || o.pet === "dog" ? o.pet : null;
  out.topHobby = HOBBY_LIST.includes(o.topHobby as Hobby) ? o.topHobby : "catching";
  return out as unknown as LifeSummary;
}
