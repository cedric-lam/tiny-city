// Local media (phase 4, W3): the town paper's front page, the evening TV guide, a social-feed parody and
// forecasts. Everything is built from the state of the town (news, weather and climate spells, the league,
// shows, reviews, residents' lives); the feed keeps its last posts in `ext.media` so it reads like a timeline.
// Lines are i18n keys with values; the UI translates. Pure logic.
import type { Weather } from "./calendar";
import type { Culture } from "./culture";
import type { Extreme } from "./climate";
import type { GameSystem } from "./game";
import type { Life } from "./life";
import { hash2 } from "./rng";
import type { NewsItem, Simulation } from "./sim";

export interface Line {
  key: string;
  vars?: Record<string, string | number>;
}

export interface ForecastDay {
  day: number;
  weather: Weather;
  spell: Extreme | null;
}

export interface Post {
  day: number;
  author: string;
  key: string;
  vars: Record<string, string | number>;
  likes: number;
}

export interface TvSlot {
  time: string;
  key: string;
  vars?: Record<string, string | number>;
}

/** Important news first on the front page. */
const HEADLINE_ORDER = ["news.flood", "news.champions", "news.overtourism", "news.extreme.", "news.milestone", "news.wedding", "news.matchWon", "news.fest.", "news.marathon", "news.baby", "news.contestWon"];
const POSTS = 24;

export class Media implements GameSystem {
  readonly id = "media";
  feed: Post[] = [];
  private lastDay = -1;
  /** Set by the game. */
  forecastFn: (day: number) => ForecastDay = (day) => ({ day, weather: "clear", spell: null });
  events: () => { type: string; a: string; b: string; day: number }[] = () => [];
  stats: () => { congestion: number; happiness: number; biodiversity: number; clean: number; population: number } = () => ({ congestion: 0, happiness: 0.5, biodiversity: 0.3, clean: 1, population: 0 });

  constructor(private sim: Simulation, private life: Life, private culture: Culture) {}

  forecast(day: number, n = 3): ForecastDay[] {
    return Array.from({ length: n }, (_, i) => this.forecastFn(day + 1 + i));
  }

  /** The front page: a headline (the most important recent news), the forecast, the league, a review. */
  frontPage(day: number): { headline: NewsItem | null; more: NewsItem[]; forecast: ForecastDay[] } {
    const recent = this.sim.news.filter((n) => day - n.day <= 2);
    const rank = (n: NewsItem) => {
      const i = HEADLINE_ORDER.findIndex((k) => n.key.startsWith(k));
      return i < 0 ? 99 : i;
    };
    const sorted = [...recent].sort((a, b) => rank(a) - rank(b) || b.day - a.day);
    return { headline: sorted[0] ?? null, more: sorted.slice(1, 5), forecast: this.forecast(day) };
  }

  /** Tonight's TV: the news, the weather, a quiz, the match or a drama, a nature film. */
  tvGuide(day: number): TvSlot[] {
    const C = this.culture, s = this.stats();
    const sunday = ((day % 7) + 7) % 7 === 6;
    const last = C.results.filter((m) => m.home === 0 || m.away === 0).pop();
    const show = C.show("cinema", day);
    const f = this.forecastFn(day + 1);
    return [
      { time: "18:00", key: "tv.news", vars: { n: this.sim.news.filter((n) => n.day === day).length } },
      { time: "18:30", key: f.spell ? `tv.weather.${f.spell}` : `tv.weather.${f.weather}` },
      { time: "19:00", key: "tv.quiz", vars: { n: 3 + Math.floor(hash2(day, 1, 1701) * 5) } },
      sunday && last && last.day === day ? { time: "20:00", key: "tv.match", vars: { us: last.home === 0 ? last.hg : last.ag, them: last.home === 0 ? last.ag : last.hg, team: C.teamCode(last.home === 0 ? last.away : last.home) } } : { time: "20:00", key: "tv.drama", vars: { genre: show.genre, adj: show.adj, noun: show.noun } },
      { time: "21:30", key: "tv.nature", vars: { pct: Math.round(s.biodiversity * 100) } },
    ];
  }

  update(day: number): void {
    if (this.lastDay < 0) this.lastDay = day - 1;
    while (this.lastDay < day) {
      this.lastDay++;
      this.daily(this.lastDay);
    }
  }

  /** The feed: two to four posts a morning, from named residents, about what is going on. */
  daily(day: number): void {
    const people = this.life.residents;
    if (!people.length) return;
    const C = this.culture, s = this.stats();
    const options: { key: string; vars: Record<string, string | number>; weight: number }[] = [];
    const add = (key: string, weight: number, vars: Record<string, string | number> = {}) => options.push({ key, vars, weight });
    const f = this.forecastFn(day);
    if (f.spell) add(`feed.${f.spell}`, 4);
    else add(`feed.weather.${f.weather}`, 1);
    if (s.congestion > 0.4) add("feed.traffic", 2 + s.congestion * 3);
    if (C.crowding > 0.4) add("feed.crowds", 3);
    if (C.festival) add(`feed.fest.${C.festival}`, 4);
    const last = C.results.filter((m) => (m.home === 0 || m.away === 0) && day - m.day <= 1).pop();
    if (last) {
      const us = last.home === 0 ? last.hg : last.ag, them = last.home === 0 ? last.ag : last.hg;
      add(us > them ? "feed.won" : us === them ? "feed.drew" : "feed.lost", 3, { us, them });
    }
    if (C.count("cinema")) {
      const sh = C.show("cinema", day);
      add("feed.film", 1, { genre: sh.genre, adj: sh.adj, noun: sh.noun });
    }
    const rv = C.reviews[C.reviews.length - 1];
    if (rv && rv.day === day - 1) add("feed.review", 1, { stars: rv.stars });
    for (const e of this.events().filter((x) => day - x.day <= 1)) if (["wedding", "baby", "dating", "newcomer"].includes(e.type)) add(`feed.${e.type}`, 2, { a: e.a, b: e.b });
    if (s.clean >= 0.99 && s.population > 1000) add("feed.clean", 0.5);
    if (s.happiness > 0.7) add("feed.happy", 1);
    else if (s.happiness < 0.35) add("feed.grumpy", 1.5);
    add("feed.cat", 0.6);
    add("feed.lunch", 0.6);
    const n = 2 + Math.floor(hash2(day, 2, 1711) * 3);
    const total = options.reduce((a, o) => a + o.weight, 0);
    const used = new Set<string>();
    for (let i = 0; i < n; i++) {
      let r = hash2(day, 10 + i, 1712) * total;
      const o = options.find((x) => (r -= x.weight) < 0) ?? options[0];
      if (used.has(o.key)) continue;
      used.add(o.key);
      const who = people[Math.floor(hash2(day, 20 + i, 1713) * people.length)];
      this.feed.push({ day, author: who.name, key: o.key, vars: o.vars, likes: Math.floor(hash2(day, 30 + i, 1714) * 40 * (1 + o.weight)) });
    }
    if (this.feed.length > POSTS) this.feed.splice(0, this.feed.length - POSTS);
  }

  save(): unknown {
    return { feed: this.feed.map((p) => [p.day, p.author, p.key, p.vars, p.likes]), lastDay: this.lastDay };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : def);
    if (Array.isArray(d.feed))
      for (const p of (d.feed as unknown[]).slice(-POSTS)) {
        if (!Array.isArray(p) || typeof p[1] !== "string" || typeof p[2] !== "string" || !/^feed\.[a-zA-Z.]{1,30}$/.test(p[2])) continue;
        const vars: Record<string, string | number> = {};
        if (p[3] && typeof p[3] === "object") for (const [k, v] of Object.entries(p[3] as Record<string, unknown>).slice(0, 4)) if (/^[a-z]{1,8}$/.test(k) && (typeof v === "number" ? Number.isFinite(v) : typeof v === "string" && v.length <= 60)) vars[k] = v as string | number;
        this.feed.push({ day: num(p[0], 0, 1e7, 0), author: p[1].slice(0, 40), key: p[2], vars, likes: num(p[4], 0, 1e6, 0) });
      }
    this.lastDay = num(d.lastDay, -1, 1e7, -1);
  }

  reset(): void {
    this.feed = [];
    this.lastDay = -1;
  }
}
