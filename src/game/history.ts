// Living history (phase 6, AI): the city's story over decades. At the end of every in-game year the year is closed
// into one compact row (numbers from the daily history, moments from the journal), which is kept for up to 300
// years even after the daily history (10 years) and the journal (600 cards) have moved on. From the rows come:
// - eras: runs of years with the same character (founding, village, boom, growth, steady, decline, recovery,
//   golden age, green era);
// - a yearly mayoral election: you against a rival from the town, on the issue the year left most undone. Your
//   share is the year's council votes. Losing changes nothing in the game: the rival is mayor in the history;
// - historical events written from the city's own data (a boom, a stormy year, the first station opening…);
// - museum exhibits: a museum puts the year's best moments on show, and you can add any journal card;
// - "on this day": journal moments from the same date in earlier years.
// Pure (no DOM); the game supplies its data through hooks.
import { hash2 } from "./rng";
import type { GameSystem } from "./game";
import type { JournalEntry, JournalKind } from "./journal";
import { JOURNAL_KINDS, YEAR_DAYS } from "./journal";

export type EraId = "founding" | "village" | "boom" | "growth" | "steady" | "decline" | "recovery" | "golden" | "green";
export const ERA_IDS: readonly EraId[] = ["founding", "village", "boom", "growth", "steady", "decline", "recovery", "golden", "green"];
export type Issue = "parks" | "transport" | "housing" | "jobs" | "taxes" | "air" | "services" | "steady";
export const ISSUES: readonly Issue[] = ["parks", "transport", "housing", "jobs", "taxes", "air", "services", "steady"];
export const HISTORY_YEARS = 300;
export const EXHIBITS_MAX = 60;
const RIVAL_FIRST = ["Akira", "Chika", "Goro", "Hiroko", "Isamu", "Junko", "Kazuo", "Michiko", "Noboru", "Reiko", "Shigeru", "Tomoko"];
const RIVAL_LAST = ["Aoki", "Endo", "Fukuda", "Hayashi", "Inoue", "Kimura", "Matsuda", "Nishimura", "Okada", "Sakamoto", "Ueda", "Yano"];
/** Kinds whose first building is a historical event. */
const LANDMARK_FIRSTS = ["station", "museum", "airport", "stadium", "university", "harbour", "tvtower", "temple", "shrine", "theatre", "hospital", "library", "port", "onsen", "subway", "monorail"];

export interface HistEvent {
  key: string;
  vars: Record<string, string | number>;
}

export interface Mayor {
  /** "you" for the player, else the rival's name. */
  name: string;
  rival: string;
  /** Your share of the vote, per cent. */
  share: number;
  won: boolean;
  issue: Issue;
}

export interface YearRow {
  year: number;
  pop: number;
  peak: number;
  /** Population change over the year, per cent (0 in the first year). */
  growth: number;
  /** 0..100 */
  happy: number;
  money: number;
  buildings: number;
  tourists: number;
  /** 0..100 */
  bio: number;
  era: EraId;
  mayor: Mayor;
  events: HistEvent[];
  /** Storms and floods, festivals, earthquakes that year (so later years compare with the town's own past). */
  counts: [number, number, number];
}

export interface Era {
  id: EraId;
  from: number;
  to: number;
}

export interface Exhibit {
  /** The journal card it shows (copied, so it stays when the journal moves on). */
  day: number;
  kind: JournalKind;
  key: string;
  vars: Record<string, string | number>;
  /** Picked by the museum (auto) or by you. */
  by: "museum" | "you";
}

/** What the year leaves most undone, from the city at the year's end (the mayoral campaign's issue). */
export function issueOf(s: { parks: number; transport: number; demandHomes: number; unemployment: number; taxRate: number; pollution: number; services: number }): Issue {
  const gaps: [Issue, number][] = [
    ["jobs", s.unemployment > 0.1 ? s.unemployment * 4 : 0],
    ["housing", s.demandHomes > 0.5 ? s.demandHomes : 0],
    ["taxes", s.taxRate > 0.11 ? (s.taxRate - 0.09) * 20 : 0],
    ["air", s.pollution > 0.15 ? s.pollution * 3 : 0],
    ["parks", s.parks < 0.5 ? 1 - s.parks : 0],
    ["transport", s.transport < 0.4 ? 1 - s.transport : 0],
    ["services", s.services < 0.5 ? 1 - s.services : 0],
  ];
  const best = gaps.sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0.2 ? best[0] : "steady";
}

/** The character of a year, from its numbers and the year before. */
export function classify(cur: Omit<YearRow, "era" | "mayor" | "events" | "counts">, prev: YearRow | null): EraId {
  if (!prev || cur.peak < 300) return "founding";
  if (cur.growth >= 40) return "boom";
  if (cur.growth <= -10) return "decline";
  if (prev.era === "decline" && cur.growth > 0) return "recovery";
  if (cur.happy >= 70 && cur.pop >= 5000) return "golden";
  if (cur.bio >= 60 && cur.pop >= 2000) return "green";
  if (cur.pop < 1500) return "village";
  if (cur.growth >= 10) return "growth";
  return "steady";
}

/** Runs of years with the same era. */
export function erasOf(rows: YearRow[]): Era[] {
  const out: Era[] = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    if (last && last.id === r.era && last.to === r.year - 1) last.to = r.year;
    else out.push({ id: r.era, from: r.year, to: r.year });
  }
  return out;
}

export class History implements GameSystem {
  readonly id = "history";
  rows: YearRow[] = [];
  exhibits: Exhibit[] = [];
  /** Council election shares (per cent) this year, as they happen. */
  private votes: number[] = [];
  private lastDay = -1;
  private news: HistEvent[] = [];
  /** Set by the game. */
  daily: () => number[][] = () => [];
  journal: () => JournalEntry[] = () => [];
  voteShare: () => number = () => 0.5;
  issue: () => Issue = () => "steady";
  hasMuseum: () => boolean = () => false;
  seed = 1;

  /** Called for every news line (council election results). */
  observe(key: string, vars: Record<string, string | number> | undefined): void {
    if ((key === "news.election.won" || key === "news.election.lost") && typeof vars?.pct === "number") this.votes.push(vars.pct);
  }

  update(day: number): void {
    if (this.lastDay < 0) {
      this.lastDay = day;
      // A city from before phase 6: write the history of the years it has already lived (as far as the daily
      // history and the journal remember them).
      for (let y = (this.rows.at(-1)?.year ?? 0) + 1; y * YEAR_DAYS <= day; y++) this.closeYear(y, true);
    }
    while (this.lastDay < day) {
      this.lastDay++;
      if (this.lastDay > 0 && this.lastDay % YEAR_DAYS === 0) this.closeYear(this.lastDay / YEAR_DAYS, false);
    }
  }

  takeNews(): HistEvent[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  /** Close year `year` (1-based) into a row: numbers, era, mayoral election, events, exhibits. */
  closeYear(year: number, quiet: boolean): YearRow | null {
    if (this.rows.some((r) => r.year === year)) return null;
    const from = (year - 1) * YEAR_DAYS, to = year * YEAR_DAYS - 1;
    const days = this.daily().filter((r) => r[0] >= from && r[0] <= to);
    const prev = this.rows.at(-1) ?? null;
    const last = days.at(-1);
    const pop = last?.[1] ?? prev?.pop ?? 0;
    const peak = days.length ? Math.max(...days.map((r) => r[1])) : pop;
    const start = days[0]?.[1] ?? prev?.pop ?? 0;
    const base: Omit<YearRow, "era" | "mayor" | "events" | "counts"> = {
      year, pop, peak,
      growth: prev && start > 0 ? Math.round(((pop - (prev.pop || start)) / Math.max(1, prev.pop || start)) * 100) : 0,
      happy: days.length ? Math.round((days.reduce((a, r) => a + r[3], 0) / days.length) * 100) : (prev?.happy ?? 50),
      money: last?.[2] ?? prev?.money ?? 0,
      buildings: last?.[7] ?? prev?.buildings ?? 0,
      tourists: days.length ? Math.round(days.reduce((a, r) => a + (r[8] ?? 0), 0) / days.length) : 0,
      bio: days.length ? Math.round((days.reduce((a, r) => a + (r[9] ?? 0), 0) / days.length) * 100) : (prev?.bio ?? 0),
    };
    const era = classify(base, prev);
    const entries = this.journal().filter((e) => e.day >= from && e.day <= to);
    const counts: [number, number, number] = [entries.filter((e) => e.key === "news.extreme.storm" || e.key === "news.flood").length, entries.filter((e) => e.kind === "festival").length, entries.filter((e) => e.key === "news.quake").length];
    const row: YearRow = { ...base, era, mayor: this.elect(year, quiet), events: this.eventsOf(base, prev, entries, days, counts), counts };
    this.rows.push(row);
    if (this.rows.length > HISTORY_YEARS) this.rows.splice(0, this.rows.length - HISTORY_YEARS);
    if (this.hasMuseum()) for (const e of this.museumPicks(entries)) this.exhibit(e, "museum");
    if (!quiet) {
      if (!prev || prev.era !== era) this.news.push({ key: "news.history.era", vars: { era, year: year + 1 } });
      this.news.push({ key: row.mayor.won ? "news.mayor.won" : "news.mayor.lost", vars: { pct: row.mayor.share, rival: row.mayor.rival, year: year + 1 } });
    }
    this.votes = [];
    return row;
  }

  /** The yearly mayoral election: your share is the year's council votes (or today's standing). */
  private elect(year: number, quiet: boolean): Mayor {
    const share = this.votes.length ? Math.round(this.votes.reduce((a, b) => a + b, 0) / this.votes.length) : Math.round(this.voteShare() * 100);
    const rival = `${RIVAL_FIRST[Math.floor(hash2(year, this.seed & 0xffff, 611) * RIVAL_FIRST.length)]} ${RIVAL_LAST[Math.floor(hash2(this.seed & 0xffff, year, 612) * RIVAL_LAST.length)]}`;
    // Old years written after the fact (quiet) have no council votes left to count: they go to you.
    const won = quiet && !this.votes.length ? true : share >= 50;
    return { name: won ? "you" : rival, rival, share: Math.max(0, Math.min(100, share)), won, issue: this.issue() };
  }

  /** Up to three events, from the numbers and the journal, most remarkable first. */
  private eventsOf(cur: Omit<YearRow, "era" | "mayor" | "events" | "counts">, prev: YearRow | null, es: JournalEntry[], days: number[][], counts: [number, number, number]): HistEvent[] {
    const c: [number, HistEvent][] = [];
    const best = (f: (r: YearRow) => number) => Math.max(-Infinity, ...this.rows.map(f));
    if (prev && cur.growth >= 40) c.push([9, { key: "history.ev.boom", vars: { pct: cur.growth } }]);
    else if (prev && cur.growth >= 15) c.push([5, { key: "history.ev.grew", vars: { pct: cur.growth } }]);
    if (prev && cur.growth <= -10) c.push([8, { key: "history.ev.shrank", vars: { pct: -cur.growth } }]);
    for (const m of [100000, 50000, 20000, 10000, 5000, 1000]) if (cur.peak >= m && (prev?.peak ?? 0) < m) { c.push([10, { key: "history.ev.passed", vars: { n: m } }]); break; }
    // Storms, festivals and earthquakes come every year: only a year beyond the town's own record is history
    // (a first year needs a lot).
    const [storms, fests, quakes] = counts;
    const most = (i: number) => Math.max(0, ...this.rows.map((r) => r.counts[i]));
    if (storms >= (this.rows.length ? most(0) + 2 : 20) && storms >= 6) c.push([6 + storms * 0.1, { key: "history.ev.stormy", vars: { n: storms } }]);
    if (fests >= (this.rows.length ? most(1) + 3 : 22) && fests >= 8) c.push([4 + fests * 0.05, { key: "history.ev.festivals", vars: { n: fests } }]);
    if (quakes >= 1 && this.rows.every((r) => r.counts[2] === 0)) c.push([8, { key: "history.ev.quake", vars: {} }]);
    else if (quakes >= 3) c.push([7, { key: "history.ev.quakes", vars: { n: quakes } }]);
    if (this.rows.length >= 2 && cur.happy > best((r) => r.happy) && cur.happy >= 60) c.push([7, { key: "history.ev.happiest", vars: { pct: cur.happy } }]);
    if (this.rows.length >= 2 && cur.tourists > best((r) => r.tourists) && cur.tourists >= 50) c.push([5, { key: "history.ev.visitors", vars: { n: cur.tourists } }]);
    if (prev && cur.bio - prev.bio >= 10) c.push([6, { key: "history.ev.nature", vars: { pct: cur.bio } }]);
    if (days.some((r) => r[2] < 0)) c.push([6, { key: "history.ev.hardTimes", vars: {} }]);
    const weddings = es.filter((e) => e.key.startsWith("news.wedding")).length, babies = es.filter((e) => e.key === "news.baby").length;
    if (weddings + babies >= 4) c.push([3 + (weddings + babies) * 0.1, { key: "history.ev.families", vars: { weddings, babies } }]);
    const firsts = es.filter((e) => e.key === "journal.first" && LANDMARK_FIRSTS.includes(String(e.vars.kind)));
    for (const f of firsts.slice(0, 2)) c.push([7.5, { key: "history.ev.opened", vars: { kind: String(f.vars.kind) } }]);
    if (!c.length) c.push([0, { key: prev ? "history.ev.quiet" : "history.ev.founded", vars: { n: cur.buildings } }]);
    return c.sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => x[1]);
  }

  private museumPicks(es: JournalEntry[]): JournalEntry[] {
    const order: JournalKind[] = ["milestone", "first", "sport", "civic", "story", "festival", "nature"];
    return es.filter((e) => order.includes(e.kind) && e.key !== "journal.began").sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.day - b.day).slice(0, 2);
  }

  /** Put a journal card on show (once). */
  exhibit(e: JournalEntry, by: Exhibit["by"] = "you"): { ok: boolean; message: string } {
    if (this.exhibits.some((x) => x.day === e.day && x.key === e.key && JSON.stringify(x.vars) === JSON.stringify(e.vars))) return { ok: false, message: "That is already on show." };
    if (by === "you" && !this.hasMuseum()) return { ok: false, message: "Build a museum to put the city's history on show." };
    this.exhibits.push({ day: e.day, kind: e.kind, key: e.key, vars: { ...e.vars }, by });
    if (this.exhibits.length > EXHIBITS_MAX) {
      // The museum's own picks make room first; yours stay.
      const i = this.exhibits.findIndex((x) => x.by === "museum");
      this.exhibits.splice(i >= 0 ? i : 0, 1);
    }
    return { ok: true, message: "Now on show at the museum." };
  }

  unexhibit(i: number): void {
    if (i >= 0 && i < this.exhibits.length) this.exhibits.splice(i, 1);
  }

  /** Journal moments from today's date in earlier years, newest first. */
  onThisDay(today: number): (JournalEntry & { years: number })[] {
    const d = ((today % YEAR_DAYS) + YEAR_DAYS) % YEAR_DAYS;
    return this.journal().filter((e) => e.day < today - YEAR_DAYS / 2 && e.day % YEAR_DAYS === d && e.key !== "journal.yearEnd").map((e) => ({ ...e, years: Math.round((today - e.day) / YEAR_DAYS) })).reverse().slice(0, 5);
  }

  eras(): Era[] {
    return erasOf(this.rows);
  }

  /** Mayors in order: who held the office for which years. */
  terms(): { name: string; from: number; to: number; elections: number }[] {
    const out: { name: string; from: number; to: number; elections: number }[] = [];
    for (const r of this.rows) {
      const last = out[out.length - 1];
      if (last && last.name === r.mayor.name && last.to === r.year) {
        last.to = r.year + 1;
        last.elections++;
      } else out.push({ name: r.mayor.name, from: r.year + 1, to: r.year + 1, elections: 1 });
    }
    return out;
  }

  save(): unknown {
    return {
      v: 1,
      rows: this.rows.map((r) => [r.year, r.pop, r.peak, r.growth, r.happy, Math.round(r.money), r.buildings, r.tourists, r.bio, ERA_IDS.indexOf(r.era), r.mayor.won ? 1 : 0, r.mayor.share, r.mayor.rival, ISSUES.indexOf(r.mayor.issue), r.events.map((e) => [e.key, e.vars]), r.counts]),
      ex: this.exhibits.map((x) => [x.day, JOURNAL_KINDS.indexOf(x.kind), x.key, x.vars, x.by === "you" ? 1 : 0]),
      votes: this.votes,
      lastDay: this.lastDay,
    };
  }

  load(data: unknown): void {
    this.reset();
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") return;
    const fin = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
    const vars = (v: unknown): Record<string, string | number> => {
      const out: Record<string, string | number> = {};
      if (v && typeof v === "object") for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 8)) if (/^[a-zA-Z]{1,12}$/.test(k) && (typeof x === "number" ? Number.isFinite(x) : typeof x === "string" && x.length <= 80)) out[k] = x as string | number;
      return out;
    };
    if (Array.isArray(d.rows))
      for (const r of (d.rows as unknown[]).slice(-HISTORY_YEARS)) {
        if (!Array.isArray(r) || r.length < 15 || !fin(r[0], 1, 1e5) || ![1, 2, 3, 4, 5, 6, 7, 8].every((i) => fin(r[i], -1e12, 1e12))) continue;
        const era = ERA_IDS[r[9] as number], issue = ISSUES[r[13] as number];
        if (!era || !issue || typeof r[12] !== "string" || r[12].length > 40 || !Array.isArray(r[14])) continue;
        const events = (r[14] as unknown[]).filter((e): e is [string, unknown] => Array.isArray(e) && typeof e[0] === "string" && /^history\.ev\.[a-zA-Z]{1,20}$/.test(e[0])).slice(0, 3).map((e) => ({ key: e[0], vars: vars(e[1]) }));
        const won = r[10] === 1;
        const cnt = Array.isArray(r[15]) && r[15].length === 3 && r[15].every((v: unknown) => fin(v, 0, 1e5)) ? (r[15] as [number, number, number]) : ([0, 0, 0] as [number, number, number]);
        this.rows.push({ counts: cnt, year: r[0] as number, pop: r[1] as number, peak: r[2] as number, growth: r[3] as number, happy: r[4] as number, money: r[5] as number, buildings: r[6] as number, tourists: r[7] as number, bio: r[8] as number, era, mayor: { name: won ? "you" : r[12], rival: r[12], share: Math.max(0, Math.min(100, Math.round(Number(r[11]) || 0))), won, issue }, events });
      }
    this.rows.sort((a, b) => a.year - b.year);
    if (Array.isArray(d.ex))
      for (const x of (d.ex as unknown[]).slice(-EXHIBITS_MAX)) {
        if (!Array.isArray(x) || !fin(x[0], 0, 1e8) || typeof x[2] !== "string" || !/^(news|journal)\.[a-zA-Z.]{1,40}$/.test(x[2])) continue;
        const kind = JOURNAL_KINDS[x[1] as number];
        if (kind) this.exhibits.push({ day: Math.round(x[0] as number), kind, key: x[2], vars: vars(x[3]), by: x[4] === 1 ? "you" : "museum" });
      }
    if (Array.isArray(d.votes)) this.votes = (d.votes as unknown[]).filter((v): v is number => fin(v, 0, 100)).slice(-40);
    this.lastDay = fin(d.lastDay, -1, 1e8) ? Math.round(d.lastDay as number) : -1;
  }

  reset(): void {
    this.rows = [];
    this.exhibits = [];
    this.votes = [];
    this.lastDay = -1;
    this.news = [];
  }
}
