// The city journal (phase 5, AA): a dated record of the town's life, kept as small cards.
// - Milestones, festivals, residents' stories, sport, civic moments and nature come from the news as it is
//   posted (a chosen set of news keys); firsts (the first building of each kind) and the player's achievements
//   are noticed each morning; story endings come from the residents.
// - Every in-game year ends with a "year in review" built from the journal and the daily history.
// Entries are i18n keys with values (the UI translates). Pure logic, saved in `ext.journal`.
import { BUILDING_KINDS, type BuildingKind } from "./catalog";
import type { City } from "./city";
import type { GameSystem } from "./game";
import type { NewsItem } from "./sim";

export type JournalKind = "milestone" | "first" | "festival" | "story" | "achievement" | "sport" | "civic" | "nature" | "life" | "year";
export const JOURNAL_KINDS: readonly JournalKind[] = ["milestone", "first", "festival", "story", "achievement", "sport", "civic", "nature", "life", "year"];
export const JOURNAL_MAX = 600;
export const YEAR_DAYS = 365;

/** News keys (or prefixes ending in ".") that go into the journal, and as what. */
const FROM_NEWS: [string, JournalKind][] = [
  ["news.milestone", "milestone"], ["news.satellite", "milestone"],
  ["news.event.", "festival"], ["news.fest.", "festival"], ["news.marathon", "festival"],
  ["news.wedding", "story"], ["news.weddingQuiet", "story"], ["news.baby", "story"], ["news.grownUp", "story"], ["news.retired", "story"],
  ["news.champions", "sport"], ["news.marathonYou", "sport"], ["news.contestWon", "life"], ["news.promoted", "life"],
  ["news.challengeWon", "civic"], ["news.voteYes.", "civic"], ["news.petitionDone", "civic"], ["news.crisisOver", "civic"],
  ["news.flood", "nature"], ["news.extreme.storm", "nature"], ["news.nature.fireflies", "nature"], ["news.nature.swans", "nature"], ["news.nature.geese", "nature"], ["news.quake", "nature"],
  ["news.season.", "nature"],
  ["news.history.era", "milestone"], ["news.mayor.", "civic"],
  ["news.hood.festival", "festival"], ["news.hood.award", "civic"], ["news.hood.identity", "civic"],
  ["news.riverFlood", "nature"], ["news.riverFloodAid", "nature"], ["news.floodAid", "nature"], ["news.garden.harvest", "nature"], ["news.climate.report", "milestone"],
  ["news.shop.chain", "first"], ["news.shop.revived", "civic"],
  ["news.life2.went", "life"], ["news.life2.retired", "milestone"], ["news.life2.trick", "life"], ["news.life2.skill", "life"], ["news.life2.home", "life"],
];
/** Kinds whose first building is not worth a card (they come in hundreds). */
const ORDINARY = new Set<BuildingKind>(["house", "apartment", "office", "myhouse", "busstop", "floodwall", "carpark"]);

export interface JournalEntry {
  day: number;
  kind: JournalKind;
  key: string;
  vars: Record<string, string | number>;
}

export interface YearReview {
  year: number;
  /** Days from and to (inclusive) that the year covers in this town. */
  from: number;
  to: number;
  popStart: number;
  popEnd: number;
  popPeak: number;
  happyAvg: number;
  buildingsStart: number;
  buildingsEnd: number;
  moneyEnd: number;
  counts: Partial<Record<JournalKind, number>>;
  weddings: number;
  babies: number;
  festivals: number;
  achievements: number;
  /** The year's most important entry, for the summary card. */
  highlight: JournalEntry | null;
}

export class Journal implements GameSystem {
  readonly id = "journal";
  entries: JournalEntry[] = [];
  private seenKinds = new Set<BuildingKind>();
  private seenAch = new Set<string>();
  private lastDay = -1;
  private started = false;
  private seenRevision = -1;
  private news: { key: string; vars: Record<string, string | number> }[] = [];
  /** Set by the game. */
  achievements: () => string[] = () => [];
  history: () => number[][] = () => [];
  population: () => number = () => 0;
  /** Day of the year of day 0 (the clock starts in spring). */
  startDayOfYear = 0;

  constructor(private city: City) {}

  /** Year number (1 = the first year) of a day. */
  yearOf(day: number): number {
    return Math.floor(day / YEAR_DAYS) + 1;
  }

  add(day: number, kind: JournalKind, key: string, vars: Record<string, string | number> = {}): void {
    // The same thing on the same day only once (a news line can be posted twice).
    const last = this.entries[this.entries.length - 1];
    if (last && last.day === day && last.key === key && JSON.stringify(last.vars) === JSON.stringify(vars)) return;
    this.entries.push({ day: Math.max(0, day), kind, key, vars: { ...vars } });
    if (this.entries.length > JOURNAL_MAX) this.entries.splice(0, this.entries.length - JOURNAL_MAX);
  }

  /** Called for every news line the simulation posts. */
  observe(n: NewsItem): void {
    // The weekly night market is not a festival worth a card every Saturday.
    if (n.key === "news.event.nightMarket") return;
    const hit = FROM_NEWS.find(([k]) => (k.endsWith(".") ? n.key.startsWith(k) : n.key === k));
    if (hit) this.add(n.day, hit[1], n.key, n.vars ?? {});
  }

  update(day: number): void {
    if (!this.started) {
      // Start quietly: what is already in town (a loaded or generated city) is not a "first".
      this.started = true;
      for (const b of this.city.buildings.values()) this.seenKinds.add(b.kind);
      for (const a of this.achievements()) this.seenAch.add(a);
      if (!this.entries.some((e) => e.key === "journal.began")) this.entries.unshift({ day: Math.max(0, day), kind: "life", key: "journal.began", vars: { pop: this.population(), buildings: this.city.buildings.size } });
    }
    // Firsts and achievements are checked often (cheap), so they keep the day they happened.
    if (this.city.buildingsRevision !== this.seenRevision) {
      this.seenRevision = this.city.buildingsRevision;
      const fresh: BuildingKind[] = [];
      for (const b of this.city.buildings.values()) if (!this.seenKinds.has(b.kind) && !fresh.includes(b.kind)) fresh.push(b.kind);
      for (const k of fresh) this.seenKinds.add(k);
      const cards = fresh.filter((k) => !ORDINARY.has(k));
      // A whole town grown at once gets one card, not dozens.
      if (cards.length > 6) this.add(day, "milestone", "journal.grew", { n: this.city.buildings.size, kinds: cards.length });
      else for (const k of cards) this.add(day, "first", "journal.first", { kind: k });
    }
    for (const a of this.achievements()) {
      if (this.seenAch.has(a)) continue;
      this.seenAch.add(a);
      this.add(day, "achievement", "journal.achievement", { ach: a });
    }
    if (this.lastDay < 0) this.lastDay = day;
    while (this.lastDay < day) {
      this.lastDay++;
      if (this.lastDay > 0 && this.lastDay % YEAR_DAYS === 0) {
        const y = this.yearOf(this.lastDay - 1);
        const r = this.review(y);
        this.add(this.lastDay, "year", "journal.yearEnd", { year: y, pop: r.popEnd, built: r.buildingsEnd - r.buildingsStart });
        this.news.push({ key: "news.yearReview", vars: { year: y } });
      }
    }
  }

  takeNews(): { key: string; vars: Record<string, string | number> }[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  /** A resident's story came to an end (from the residents). */
  storyEnded(day: number, name: string, arc: string, ending: string): void {
    this.add(day, "story", "journal.arc", { name, arc, ending });
  }

  /** The year in review: numbers from the daily history, moments from the journal. */
  review(year: number): YearReview {
    const from = (year - 1) * YEAR_DAYS, to = year * YEAR_DAYS - 1;
    const rows = this.history().filter((r) => r[0] >= from && r[0] <= to);
    const pop = rows.map((r) => r[1]);
    const es = this.entries.filter((e) => e.day >= from && e.day <= to && e.kind !== "year");
    const counts: Partial<Record<JournalKind, number>> = {};
    for (const e of es) counts[e.kind] = (counts[e.kind] ?? 0) + 1;
    const order: JournalKind[] = ["milestone", "sport", "civic", "festival", "story", "first", "achievement", "nature", "life"];
    const highlight = [...es].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || b.day - a.day)[0] ?? null;
    return {
      year, from, to,
      popStart: pop[0] ?? 0, popEnd: pop[pop.length - 1] ?? this.population(), popPeak: pop.length ? Math.max(...pop) : this.population(),
      happyAvg: rows.length ? Math.round((rows.reduce((a, r) => a + r[3], 0) / rows.length) * 100) / 100 : 0,
      buildingsStart: rows[0]?.[7] ?? 0, buildingsEnd: rows[rows.length - 1]?.[7] ?? this.city.buildings.size, moneyEnd: rows[rows.length - 1]?.[2] ?? 0,
      counts, weddings: es.filter((e) => e.key.startsWith("news.wedding")).length, babies: es.filter((e) => e.key === "news.baby").length,
      festivals: counts.festival ?? 0, achievements: counts.achievement ?? 0, highlight,
    };
  }

  /** Years that have entries or history, newest first. */
  years(today: number): number[] {
    const last = this.yearOf(today);
    return Array.from({ length: last }, (_, i) => last - i);
  }

  save(): unknown {
    return { e: this.entries.map((x) => [x.day, JOURNAL_KINDS.indexOf(x.kind), x.key, x.vars]), kinds: [...this.seenKinds], ach: [...this.seenAch], lastDay: this.lastDay };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    if (Array.isArray(d.e))
      for (const r of (d.e as unknown[]).slice(-JOURNAL_MAX)) {
        if (!Array.isArray(r) || typeof r[0] !== "number" || !Number.isFinite(r[0]) || typeof r[2] !== "string" || !/^(news|journal)\.[a-zA-Z.]{1,40}$/.test(r[2])) continue;
        const kind = JOURNAL_KINDS[r[1] as number];
        if (!kind) continue;
        const vars: Record<string, string | number> = {};
        if (r[3] && typeof r[3] === "object") for (const [k, v] of Object.entries(r[3] as Record<string, unknown>).slice(0, 8)) if (/^[a-zA-Z]{1,12}$/.test(k) && (typeof v === "number" ? Number.isFinite(v) : typeof v === "string" && v.length <= 80)) vars[k] = v as string | number;
        this.entries.push({ day: Math.max(0, Math.round(r[0])), kind, key: r[2], vars });
      }
    if (Array.isArray(d.kinds)) for (const k of d.kinds) if (BUILDING_KINDS.includes(k as BuildingKind)) this.seenKinds.add(k as BuildingKind);
    if (Array.isArray(d.ach)) for (const a of d.ach) if (typeof a === "string" && a.length <= 40) this.seenAch.add(a);
    this.lastDay = typeof d.lastDay === "number" && Number.isFinite(d.lastDay) ? Math.round(d.lastDay) : -1;
    // A saved journal has already looked at the town.
    this.started = Array.isArray(d.kinds);
  }

  reset(): void {
    this.entries = [];
    this.seenKinds.clear();
    this.seenAch.clear();
    this.lastDay = -1;
    this.started = false;
  }
}
