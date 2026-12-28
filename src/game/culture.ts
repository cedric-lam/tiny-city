// Culture, sport and tourism (phase 4, W1–W2). Generic and gentle: invented plays, films and teams; town
// festivals that are not tied to any religion or real event.
// - Theatres put on a play a week and cinemas show a film a week (titles built from translated word lists);
//   attendance follows happiness and the town's culture; tickets add a little income.
// - A league of eight teams (the town's own, the four neighbours, three more) plays one round every Sunday,
//   double round robin over fourteen weeks. The town's team is stronger with a stadium and a happy, bigger town;
//   home games at the stadium bring a crowd and income.
// - A town marathon each autumn (with enough roads); the player can sign up and finish it on foot.
// - Three town festivals a year (arts, music, film) when the town has a venue for them.
// - Tourism: hotels and ryokan inns give beds. Visitors who find a bed stay the night and spend more; the
//   rest come for the day. Visitors leave reviews (1–5 stars). Too many visitors for the size of the town
//   (overtourism) cost residents' happiness, unless a visitor cap holds them back; a tourist tax earns from
//   overnight guests and puts a few off.
// Pure logic, saved in `ext.culture`.
import type { BuildingKind } from "./catalog";
import type { City } from "./city";
import type { GameSystem } from "./game";
import { hash2 } from "./rng";
import type { Simulation } from "./sim";

export const GENRES = ["comedy", "drama", "musical", "animation", "mystery", "documentary"] as const;
export type Genre = (typeof GENRES)[number];
/** Word lists for invented titles (i18n keys title.adj.<n>, title.noun.<n>). */
export const TITLE_WORDS = 10;
export const TEAMS = 8;
export const ROUNDS = 14;
/** Day of the year of the marathon (late October), and the road tiles it needs. */
export const MARATHON_DAY = 300;
export const MARATHON_ROADS = 150;
/** Tiles to walk on marathon day to finish. */
export const MARATHON_WALK = 100;
export type FestivalId = "arts" | "music" | "film";
export const FESTIVALS: Record<FestivalId, { from: number; days: number; needs: BuildingKind[] }> = {
  arts: { from: 105, days: 3, needs: ["theatre", "museum"] },
  music: { from: 200, days: 3, needs: ["stadium", "plaza", "park"] },
  film: { from: 275, days: 3, needs: ["cinema"] },
};
export const BEDS: Partial<Record<BuildingKind, number>> = { hotel: 120, ryokan: 40 };
/** Visitors for each resident above which the town feels crowded. */
export const CROWDED = 0.4;
export type ReviewTopic = "onsen" | "food" | "views" | "transport" | "crowds" | "stay" | "culture";
const REVIEWS = 8;

export interface Show {
  genre: Genre;
  adj: number;
  noun: number;
}

export interface TeamRow {
  team: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

export interface Match {
  day: number;
  home: number;
  away: number;
  hg: number;
  ag: number;
}

export interface Review {
  day: number;
  stars: number;
  topic: ReviewTopic;
  good: boolean;
  /** Building kind the review talks about (for the text), if any. */
  place: BuildingKind | "";
}

type News = { key: string; vars: Record<string, string | number> };

export class Culture implements GameSystem {
  readonly id = "culture";
  // Shows.
  audience = 0;
  // League.
  season = 1;
  round = 0;
  table: TeamRow[] = [];
  results: Match[] = [];
  titles = 0;
  crowd = 0;
  // Marathon.
  signedUp = -1;
  private walkedAtStart = -1;
  finished = 0;
  runners = 0;
  // Tourism.
  beds = 0;
  visitors = 0;
  stayers = 0;
  occupancy = 0;
  crowding = 0;
  rating = 3;
  reviews: Review[] = [];
  income = 0;
  festival: FestivalId | null = null;
  private lastDay = -1;
  private lastCrowdNews = -999;
  private news: News[] = [];
  /** Set by the game. */
  dayOfYear: (day: number) => number = (d) => d % 365;
  tourists: () => number = () => 0;
  culture: () => number = () => 0;
  walked: () => number = () => 0;
  onFinish: () => void = () => {};
  /** A team as a code the UI translates: "us", "t<n>" (a neighbouring town, region.town.<n>) or "x<n>". */
  teamCode: (team: number) => string = (team) => (team === 0 ? "us" : `x${team}`);

  constructor(private city: City, private sim: Simulation) {
    this.newSeason();
  }

  // ---- reading -----------------------------------------------------------------

  roadTiles(): number {
    let n = 0;
    for (const v of this.city.roads) if (v) n++;
    return n;
  }

  count(kind: BuildingKind): number {
    let n = 0;
    for (const b of this.city.buildings.values()) if (b.kind === kind) n++;
    return n;
  }

  /** This week's play (theatre) or film (cinema), the same for everyone, new every Monday. */
  show(kind: "theatre" | "cinema", day: number): Show {
    const w = Math.floor(day / 7), salt = kind === "theatre" ? 1 : 2;
    return { genre: GENRES[Math.floor(hash2(w, salt, 1601) * GENRES.length)], adj: Math.floor(hash2(w, salt, 1602) * TITLE_WORDS), noun: Math.floor(hash2(w, salt, 1603) * TITLE_WORDS) };
  }

  /** Team strength (about 0.8–1.6). Team 0 is the town's. */
  strength(team: number): number {
    if (team !== 0) return 0.8 + hash2(team, this.season, 1611) * 0.8;
    const s = this.sim;
    return 0.75 + (this.count("stadium") ? 0.35 : 0) + s.happiness * 0.35 + Math.min(0.35, s.population / 25000) + (this.count("university") ? 0.05 : 0);
  }

  /** The pairs for a round (circle method; the second half of the season swaps home and away). */
  fixtures(round: number): [number, number][] {
    const n = TEAMS, r = round % (n - 1), second = round >= n - 1;
    const order = [0, ...Array.from({ length: n - 1 }, (_, i) => 1 + ((i + r) % (n - 1)))];
    const out: [number, number][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = order[i], b = order[n - 1 - i];
      const flip = (i + r) % 2 === 1;
      out.push(second !== flip ? [b, a] : [a, b]);
    }
    return out;
  }

  sortedTable(): TeamRow[] {
    return [...this.table].sort((a, b) => b.points - a.points || b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) || b.goalsFor - a.goalsFor || a.team - b.team);
  }

  /** Days to the next marathon and to the next festival (for the sheet and the paper). */
  nextMarathon(day: number): number {
    const doy = this.dayOfYear(day);
    return ((MARATHON_DAY - doy) % 365 + 365) % 365;
  }

  festivalOn(day: number): FestivalId | null {
    const doy = this.dayOfYear(day);
    for (const [id, f] of Object.entries(FESTIVALS) as [FestivalId, (typeof FESTIVALS)[FestivalId]][]) if (doy >= f.from && doy < f.from + f.days) return id;
    return null;
  }

  canHold(id: FestivalId): boolean {
    return FESTIVALS[id].needs.some((k) => this.count(k) > 0);
  }

  // ---- the player --------------------------------------------------------------

  signUp(day: number): { ok: boolean; message: string } {
    const n = this.nextMarathon(day);
    if (this.roadTiles() < MARATHON_ROADS) return { ok: false, message: `The marathon needs a town with ${MARATHON_ROADS} road tiles.` };
    if (n > 14) return { ok: false, message: `Sign-up opens two weeks before the marathon (in ${n} days).` };
    const raceDay = day + n;
    if (this.signedUp === raceDay) return { ok: false, message: "You are already signed up." };
    this.signedUp = raceDay;
    return { ok: true, message: `Signed up. On race day, walk ${MARATHON_WALK} tiles to finish.` };
  }

  // ---- the morning ---------------------------------------------------------------

  update(day: number): void {
    if (this.lastDay < 0) this.lastDay = day - 1;
    while (this.lastDay < day) {
      this.lastDay++;
      this.daily(this.lastDay);
    }
    // A signed-up runner finishes by walking far enough on race day.
    if (this.signedUp === day && this.walkedAtStart >= 0 && this.walked() - this.walkedAtStart >= MARATHON_WALK) {
      this.signedUp = -1;
      this.walkedAtStart = -1;
      this.finished++;
      this.onFinish();
      this.news.push({ key: "news.marathonYou", vars: {} });
    }
  }

  daily(day: number): void {
    const s = this.sim, doy = this.dayOfYear(day);
    let income = 0, happy = 0;
    // Shows: one evening's audience at each theatre and cinema.
    const theatres = this.count("theatre"), cinemas = this.count("cinema");
    const fill = Math.min(1, 0.2 + s.happiness * 0.5 + this.culture() * 0.3);
    this.audience = Math.round(Math.min(s.population * 0.04, (theatres * 300 + cinemas * 400) * fill));
    income += this.audience * 0.6;
    if (theatres + cinemas) happy += Math.min(0.02, (theatres + cinemas) * 0.005);
    // League: a round on Sundays; a home game at the stadium brings a paying crowd.
    this.crowd = 0;
    if (((day % 7) + 7) % 7 === 6) this.playRound(day);
    income += this.crowd * 1.5;
    // Marathon.
    this.runners = 0;
    if (doy === MARATHON_DAY && this.roadTiles() >= MARATHON_ROADS) {
      this.runners = Math.round(200 + s.population * 0.02 + this.tourists() * 0.05);
      income += this.runners * 2;
      happy += 0.01;
      this.news.push({ key: "news.marathon", vars: { n: this.runners } });
      if (this.signedUp === day) this.walkedAtStart = this.walked();
    }
    if (this.signedUp >= 0 && this.signedUp < day) this.signedUp = -1;
    // Festivals.
    const f = this.festivalOn(day);
    this.festival = f && this.canHold(f) ? f : null;
    if (this.festival) {
      if (doy === FESTIVALS[this.festival].from) this.news.push({ key: `news.fest.${this.festival}`, vars: {} });
      income += 300 + s.population * 0.05;
      happy += 0.02;
    }
    // Tourism.
    this.beds = 0;
    for (const b of this.city.buildings.values()) this.beds += BEDS[b.kind] ?? 0;
    let visitors = this.tourists() + (this.festival ? 300 : 0) + this.runners * 0.5;
    if (s.policies.touristTax) visitors *= 0.9;
    if (s.policies.visitorCap) visitors = Math.min(visitors, Math.max(100, s.population * CROWDED));
    this.visitors = Math.round(visitors);
    this.stayers = Math.round(Math.min(this.beds, this.visitors * 0.6));
    this.occupancy = this.beds ? this.stayers / this.beds : 0;
    const dayTrippers = this.visitors - this.stayers;
    income += (this.stayers * 10 + dayTrippers * 2) * s.taxRate + (s.policies.touristTax ? this.stayers * 2 : 0);
    this.crowding = s.population > 0 ? this.visitors / s.population : 0;
    if (this.crowding > CROWDED) {
      happy -= Math.min(0.05, (this.crowding - CROWDED) * 0.1);
      if (day - this.lastCrowdNews >= 30) {
        this.lastCrowdNews = day;
        this.news.push({ key: "news.overtourism", vars: { n: this.visitors, pct: Math.round(this.crowding * 100) } });
      }
    }
    this.review(day);
    this.income = Math.round(income);
    s.cultureIncome = this.income;
    s.cultureHappiness = Math.round(happy * 1000) / 1000;
  }

  private playRound(day: number): void {
    const fx = this.fixtures(this.round);
    for (const [h, a] of fx) {
      const sh = this.strength(h) * 1.1, sa = this.strength(a);
      const goals = (k: number, salt: number) => {
        let g = 0;
        for (let i = 0; i < 6; i++) if (hash2(day * 13 + salt, i + this.season * 7, 1621) < (k / (sh + sa)) * 0.42) g++;
        return g;
      };
      const hg = goals(sh, h * 2 + 1), ag = goals(sa, a * 2 + 2);
      const m: Match = { day, home: h, away: a, hg, ag };
      this.results.push(m);
      for (const [t, gf, ga] of [[h, hg, ag], [a, ag, hg]] as const) {
        const row = this.table.find((r) => r.team === t)!;
        row.played++;
        row.goalsFor += gf;
        row.goalsAgainst += ga;
        if (gf > ga) (row.won++, (row.points += 3));
        else if (gf === ga) (row.drawn++, row.points++);
        else row.lost++;
      }
      if (h === 0 || a === 0) {
        const home = h === 0;
        const us = home ? hg : ag, them = home ? ag : hg;
        this.news.push({ key: us > them ? "news.matchWon" : us === them ? "news.matchDrawn" : "news.matchLost", vars: { us, them, team: this.teamCode(home ? a : h) } });
        this.crowd = home && this.count("stadium") ? Math.round(Math.min(8000 * this.count("stadium"), this.sim.population * 0.05 + this.tourists() * 0.1)) : 0;
      }
    }
    if (this.results.length > 40) this.results.splice(0, this.results.length - 40);
    this.round++;
    if (this.round >= ROUNDS) {
      const champ = this.sortedTable()[0];
      if (champ.team === 0) this.titles++;
      this.news.push({ key: champ.team === 0 ? "news.champions" : "news.seasonEnd", vars: { team: this.teamCode(champ.team), pos: this.sortedTable().findIndex((r) => r.team === 0) + 1 } });
      this.season++;
      this.newSeason();
    }
  }

  private newSeason(): void {
    this.round = 0;
    this.table = Array.from({ length: TEAMS }, (_, team) => ({ team, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0 }));
  }

  /** Today's visitor review: what they liked or did not. */
  private review(day: number): void {
    if (this.visitors < 20) return;
    const s = this.sim;
    const attractions = ["onsen", "museum", "temple", "shrine", "theatre", "cinema", "stadium", "reserve", "tvtower", "nightmarket"].reduce((a, k) => a + this.count(k as BuildingKind), 0);
    const r = 2.4 + Math.min(1, attractions * 0.15) + s.serviceShare.transport * 0.5 + s.happiness * 0.8 - Math.max(0, this.crowding - CROWDED) * 2 - (this.beds ? 0 : 0.3) + (this.occupancy > 0.95 ? -0.3 : 0);
    const stars = Math.max(1, Math.min(5, Math.round(r + (hash2(day, 3, 1631) - 0.5))));
    this.rating = Math.round((this.rating * 0.8 + stars * 0.2) * 10) / 10;
    const topics: ReviewTopic[] = [];
    if (this.count("onsen")) topics.push("onsen");
    if (this.count("cafe") + this.count("bakery") + this.count("nightmarket")) topics.push("food");
    if (this.count("park") + this.count("temple") + this.count("reserve")) topics.push("views");
    if (this.count("theatre") + this.count("cinema") + this.count("museum")) topics.push("culture");
    topics.push("transport", "stay");
    if (this.crowding > CROWDED) topics.push("crowds", "crowds");
    const topic = topics[Math.floor(hash2(day, 4, 1632) * topics.length)];
    const good = topic === "crowds" ? false : topic === "stay" ? this.beds > 0 && this.occupancy < 0.95 : topic === "transport" ? s.serviceShare.transport > 0.4 : stars >= 3;
    const place: BuildingKind | "" = topic === "onsen" ? "onsen" : topic === "stay" ? (this.count("ryokan") ? "ryokan" : this.count("hotel") ? "hotel" : "") : "";
    this.reviews.push({ day, stars, topic, good, place });
    if (this.reviews.length > REVIEWS) this.reviews.shift();
  }

  takeNews(): News[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  // ---- save -----------------------------------------------------------------------

  save(): unknown {
    return {
      season: this.season, round: this.round, table: this.table.map((r) => [r.team, r.played, r.won, r.drawn, r.lost, r.goalsFor, r.goalsAgainst, r.points]),
      results: this.results.map((m) => [m.day, m.home, m.away, m.hg, m.ag]), titles: this.titles, signedUp: this.signedUp, walkedAtStart: this.walkedAtStart, finished: this.finished,
      rating: this.rating, reviews: this.reviews.map((r) => [r.day, r.stars, r.topic, r.good ? 1 : 0, r.place]), lastCrowdNews: this.lastCrowdNews, lastDay: this.lastDay,
    };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : def);
    this.season = num(d.season, 1, 1e6, 1);
    this.round = num(d.round, 0, ROUNDS - 1, 0);
    if (Array.isArray(d.table) && d.table.length === TEAMS) {
      const rows = (d.table as unknown[]).map((r) => (Array.isArray(r) ? r : []));
      if (rows.every((r, i) => r[0] === i)) this.table = rows.map((r, team) => ({ team, played: num(r[1], 0, 99, 0), won: num(r[2], 0, 99, 0), drawn: num(r[3], 0, 99, 0), lost: num(r[4], 0, 99, 0), goalsFor: num(r[5], 0, 999, 0), goalsAgainst: num(r[6], 0, 999, 0), points: num(r[7], 0, 999, 0) }));
    }
    if (Array.isArray(d.results)) this.results = (d.results as unknown[]).filter(Array.isArray).slice(-40).map((m) => ({ day: num((m as unknown[])[0], 0, 1e7, 0), home: num((m as unknown[])[1], 0, TEAMS - 1, 0), away: num((m as unknown[])[2], 0, TEAMS - 1, 1), hg: num((m as unknown[])[3], 0, 20, 0), ag: num((m as unknown[])[4], 0, 20, 0) }));
    this.titles = num(d.titles, 0, 1e6, 0);
    this.signedUp = num(d.signedUp, -1, 1e7, -1);
    this.walkedAtStart = num(d.walkedAtStart, -1, 1e9, -1);
    this.finished = num(d.finished, 0, 1e6, 0);
    this.rating = typeof d.rating === "number" && Number.isFinite(d.rating) ? Math.min(5, Math.max(1, d.rating)) : 3;
    const topics: ReviewTopic[] = ["onsen", "food", "views", "transport", "crowds", "stay", "culture"];
    if (Array.isArray(d.reviews))
      this.reviews = (d.reviews as unknown[]).filter((r): r is unknown[] => Array.isArray(r) && topics.includes(r[2] as ReviewTopic)).slice(-REVIEWS).map((r) => ({ day: num(r[0], 0, 1e7, 0), stars: num(r[1], 1, 5, 3), topic: r[2] as ReviewTopic, good: r[3] === 1, place: r[4] === "onsen" || r[4] === "hotel" || r[4] === "ryokan" ? r[4] : "" }));
    this.lastCrowdNews = num(d.lastCrowdNews, -999, 1e7, -999);
    this.lastDay = num(d.lastDay, -1, 1e7, -1);
  }

  reset(): void {
    this.audience = 0;
    this.season = 1;
    this.newSeason();
    this.results = [];
    this.titles = 0;
    this.crowd = 0;
    this.signedUp = -1;
    this.walkedAtStart = -1;
    this.finished = 0;
    this.runners = 0;
    this.beds = this.visitors = this.stayers = this.occupancy = this.crowding = 0;
    this.rating = 3;
    this.reviews = [];
    this.income = 0;
    this.festival = null;
    this.lastDay = -1;
    this.lastCrowdNews = -999;
    this.news = [];
    if (this.sim) this.sim.cultureIncome = this.sim.cultureHappiness = 0;
  }
}
