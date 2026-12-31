// Calendar, seasons, weather and the yearly events (phase 2, D1, F1, F2). Pure logic; the view reads it.
// Weather is chosen per day from a seeded hash and the season, so the same city has the same weather on the same
// day. Test controls can force a weather, a season look, or jump to any date.
import { hash2 } from "./rng";

export type Season = "spring" | "summer" | "autumn" | "winter";
export type Weather = "clear" | "cloudy" | "rain" | "snow";
export const WEATHERS: Weather[] = ["clear", "cloudy", "rain", "snow"];
export const SEASONS: Season[] = ["spring", "summer", "autumn", "winter"];

/** Month lengths (no leap years). */
const MONTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Month (1..12) and day (1..31) of a day of the year (0..364). */
export function monthDay(dayOfYear: number): { month: number; day: number } {
  let d = ((Math.floor(dayOfYear) % 365) + 365) % 365;
  for (let m = 0; m < 12; m++) {
    if (d < MONTHS[m]) return { month: m + 1, day: d + 1 };
    d -= MONTHS[m];
  }
  return { month: 12, day: 31 };
}

/** Day of the year (0..364) of a month and day. */
export function dayOfYearOf(month: number, day: number): number {
  let d = 0;
  for (let m = 0; m < month - 1; m++) d += MONTHS[m];
  return d + day - 1;
}

export function seasonOf(dayOfYear: number): Season {
  const { month } = monthDay(dayOfYear);
  return month >= 3 && month <= 5 ? "spring" : month >= 6 && month <= 8 ? "summer" : month >= 9 && month <= 11 ? "autumn" : "winter";
}

export type EventId =
  | "newYear" | "snowFestival" | "hanami" | "summerFestival" | "fireworks" | "schoolFestival" | "halloween" | "autumnMarket"
  | "christmasMarket" | "nightMarket" | "shrineFestival" | "tanabata" | "moonViewing";

export interface CityEvent {
  id: EventId;
  /** Inclusive [month, day] ranges. */
  from: [number, number];
  to: [number, number];
  /** Shop income multiplier while it runs. */
  shops: number;
  /** Fireworks at night. */
  fireworks?: boolean;
  /** Stall-and-lantern decorations. */
  stalls?: boolean;
}

export const EVENTS: CityEvent[] = [
  { id: "newYear", from: [1, 1], to: [1, 3], shops: 1.2, fireworks: true },
  { id: "snowFestival", from: [2, 5], to: [2, 11], shops: 1.15, stalls: true },
  { id: "hanami", from: [3, 25], to: [4, 10], shops: 1.15, stalls: true },
  // Phase 4, N3: a spring shrine festival, the star festival and autumn moon viewing.
  { id: "shrineFestival", from: [5, 3], to: [5, 5], shops: 1.15, stalls: true },
  { id: "tanabata", from: [7, 6], to: [7, 7], shops: 1.1, stalls: true },
  { id: "summerFestival", from: [8, 10], to: [8, 16], shops: 1.25, stalls: true },
  { id: "moonViewing", from: [9, 15], to: [9, 17], shops: 1.1 },
  { id: "fireworks", from: [8, 15], to: [8, 15], shops: 1.1, fireworks: true },
  { id: "schoolFestival", from: [10, 20], to: [10, 22], shops: 1.1, stalls: true },
  { id: "halloween", from: [10, 31], to: [10, 31], shops: 1.15, stalls: true },
  { id: "autumnMarket", from: [11, 1], to: [11, 10], shops: 1.15, stalls: true },
  { id: "christmasMarket", from: [12, 15], to: [12, 25], shops: 1.25, stalls: true },
];

/** The night market runs every Saturday (day of year counted from a Monday, 1 January). */
export const NIGHT_MARKET: CityEvent = { id: "nightMarket", from: [0, 0], to: [0, 0], shops: 1.1, stalls: true };

export function eventsOn(dayOfYear: number): CityEvent[] {
  const d = ((Math.floor(dayOfYear) % 365) + 365) % 365;
  const out = EVENTS.filter((e) => d >= dayOfYearOf(...e.from) && d <= dayOfYearOf(...e.to));
  if (d % 7 === 5) out.push(NIGHT_MARKET);
  return out;
}

/** First day of the year (0..364) of an event, for the "jump to event" test control. */
export function eventStart(id: EventId): number {
  if (id === "nightMarket") return 5;
  const e = EVENTS.find((x) => x.id === id)!;
  return dayOfYearOf(...e.from);
}

/**
 * Phase 5, AD: the rainy season (tsuyu, 5 June to 15 July) and the cherry-blossom weeks (22 March to 14 April).
 * Inclusive [month, day] ranges, like the events.
 */
export const RAINY_SEASON: { from: [number, number]; to: [number, number] } = { from: [6, 5], to: [7, 15] };
export const BLOSSOM_WEEKS: { from: [number, number]; to: [number, number] } = { from: [3, 22], to: [4, 14] };
/** Autumn colours peak and the leaves come down (20 October to 30 November): leaf piles and falling leaves. */
export const LEAF_FALL: { from: [number, number]; to: [number, number] } = { from: [10, 20], to: [11, 30] };

function inRange(dayOfYear: number, r: { from: [number, number]; to: [number, number] }): boolean {
  const d = ((Math.floor(dayOfYear) % 365) + 365) % 365;
  return d >= dayOfYearOf(...r.from) && d <= dayOfYearOf(...r.to);
}
export const isRainySeason = (dayOfYear: number): boolean => inRange(dayOfYear, RAINY_SEASON);
export const isBlossomTime = (dayOfYear: number): boolean => inRange(dayOfYear, BLOSSOM_WEEKS);
export const isLeafFall = (dayOfYear: number): boolean => inRange(dayOfYear, LEAF_FALL);
/** News on the first day of each (month, day, key). */
export const SEASON_NEWS: [number, number, string][] = [
  [BLOSSOM_WEEKS.from[0], BLOSSOM_WEEKS.from[1], "news.season.blossom"],
  [RAINY_SEASON.from[0], RAINY_SEASON.from[1], "news.season.tsuyuStart"],
  [RAINY_SEASON.to[0], RAINY_SEASON.to[1] + 1, "news.season.tsuyuEnd"],
  [LEAF_FALL.from[0], LEAF_FALL.from[1], "news.season.leaves"],
];

/** Chance of each weather by season: clear, cloudy, rain, snow. */
const CHANCES: Record<Season, [number, number, number, number]> = {
  spring: [0.5, 0.3, 0.2, 0],
  summer: [0.6, 0.2, 0.2, 0],
  autumn: [0.45, 0.35, 0.2, 0],
  winter: [0.35, 0.3, 0.1, 0.25],
};
/** In the rainy season close to half the days are wet (phase 5, AD). */
const TSUYU: [number, number, number, number] = [0.25, 0.32, 0.43, 0];

export function weatherOn(seed: number, day: number, dayOfYear: number): Weather {
  const c = isRainySeason(dayOfYear) ? TSUYU : CHANCES[seasonOf(dayOfYear)];
  let r = hash2(day, seed & 0xffff, 77);
  for (let i = 0; i < 4; i++) {
    if (r < c[i]) return WEATHERS[i];
    r -= c[i];
  }
  return "clear";
}

/** What the view needs, all 0..1, eased over the day so weather never switches in one frame. */
export interface WorldLook {
  season: Season;
  weather: Weather;
  /** Overcast amount (rain and snow are overcast too). */
  cloud: number;
  rain: number;
  snow: number;
  /** Autumn leaf colour, winter bareness, spring blossom. */
  autumn: number;
  winter: number;
  /** Snow lying on roofs and ground. */
  snowCover: number;
  fireworks: boolean;
  stalls: boolean;
  /** Phase 4, V1: a storm (darker, wilder rain) and a heatwave (warm haze), eased like the rest. */
  storm: number;
  heat: number;
  /** Phase 4, V2: an aurora in the night sky. */
  aurora: number;
  /**
   * Phase 5, AD. Cherry blossom on the cherry trees (and falling petals); the rainy season's cool, close air;
   * wet streets (darker, drying over the hours after rain); summer's deep sky; falling autumn leaves.
   */
  blossom: number;
  tsuyu: number;
  wet: number;
  summer: number;
  leafFall: number;
}

const TARGET: Record<Weather, [number, number, number]> = { clear: [0, 0, 0], cloudy: [0.6, 0, 0], rain: [0.9, 1, 0], snow: [0.8, 0, 1] };

export class Calendar {
  readonly id = "cal";
  /** Test controls (saved): force a weather or a season look; null = follow the calendar. */
  weatherOverride: Weather | null = null;
  seasonOverride: Season | null = null;
  private look: WorldLook = { season: "spring", weather: "clear", cloud: 0, rain: 0, snow: 0, autumn: 0, winter: 0, snowCover: 0, fireworks: false, stalls: false, storm: 0, heat: 0, aurora: 0, blossom: 0, tsuyu: 0, wet: 0, summer: 0, leafFall: 0 };
  /** Set by the game (phase 4, V2): an aurora on the night that starts on a day. */
  auroraOn: (day: number) => boolean = () => false;
  /** Set by the game (phase 4, V1): the climate's spells change the day's weather. */
  spellOn: (day: number) => "storm" | "heatwave" | "coldsnap" | null = () => null;

  constructor(private seed: number) {}

  season(dayOfYear: number): Season {
    return this.seasonOverride ?? seasonOf(dayOfYear);
  }

  /** The day's weather before any climate spell (phase 3 rules). */
  baseWeather(day: number, dayOfYear: number): Weather {
    const w = weatherOn(this.seed, day, dayOfYear);
    return w === "snow" && this.season(dayOfYear) !== "winter" ? "rain" : w;
  }

  weather(day: number, dayOfYear: number): Weather {
    if (!this.weatherOverride) {
      const e = this.spellOn(day);
      if (e) return e === "storm" ? "rain" : e === "heatwave" ? "clear" : "snow";
    }
    const w = this.weatherOverride ?? weatherOn(this.seed, day, dayOfYear);
    // No snow outside winter unless forced.
    return w === "snow" && this.season(dayOfYear) !== "winter" && !this.weatherOverride ? "rain" : w;
  }

  /** Advance the eased look by `hours` of game time. */
  update(hours: number, day: number, dayOfYear: number, hour: number): WorldLook {
    const L = this.look;
    const season = this.season(dayOfYear);
    const weather = this.weather(day, dayOfYear);
    const [c, r, s] = TARGET[weather];
    // About 40 game minutes to change weather; snow cover builds over a few hours and melts slowly.
    const k = Math.min(1, hours * 1.5);
    L.cloud += (c - L.cloud) * k;
    L.rain += (r - L.rain) * k;
    L.snow += (s - L.snow) * k;
    const spell = this.weatherOverride ? null : this.spellOn(day);
    L.storm += ((spell === "storm" ? 1 : 0) - L.storm) * k;
    L.heat += ((spell === "heatwave" && hour > 9 && hour < 19 ? 1 : 0) - L.heat) * Math.min(1, hours * 0.6);
    const aurora = (hour >= 20 || hour < 4.5) && L.cloud < 0.5 && this.auroraOn(hour < 12 ? day - 1 : day);
    L.aurora += ((aurora ? 1 : 0) - L.aurora) * Math.min(1, hours * 1.2);
    const coverTarget = season === "winter" && (weather === "snow" || L.snowCover > 0.3) ? 1 : weather === "snow" ? 1 : 0;
    L.snowCover += (coverTarget - L.snowCover) * Math.min(1, hours * (coverTarget > L.snowCover ? 0.4 : 0.15));
    const ak = Math.min(1, hours * 0.5);
    L.autumn += ((season === "autumn" ? 1 : 0) - L.autumn) * ak;
    L.winter += ((season === "winter" ? 1 : 0) - L.winter) * ak;
    // Phase 5, AD. A season forced in the photo studio wins over the date: spring blooms, the others don't.
    const forced = this.seasonOverride;
    const bloom = forced ? forced === "spring" : isBlossomTime(dayOfYear);
    const tsuyu = !forced && isRainySeason(dayOfYear);
    const leaves = forced ? forced === "autumn" : isLeafFall(dayOfYear);
    L.blossom += ((bloom ? 1 : 0) - L.blossom) * ak;
    L.tsuyu += ((tsuyu ? 1 : 0) - L.tsuyu) * ak;
    L.summer += ((season === "summer" && !tsuyu ? 1 : 0) - L.summer) * ak;
    L.leafFall += ((leaves ? 1 : 0) - L.leafFall) * ak;
    // Streets wet within the hour of rain (or melting snow); they dry over about eight hours, slower in tsuyu.
    const wetTarget = weather === "rain" || (weather === "snow" && season !== "winter") ? 1 : 0;
    L.wet += (wetTarget - L.wet) * Math.min(1, hours * (wetTarget > L.wet ? 1.2 : tsuyu ? 0.07 : 0.13));
    L.season = season;
    L.weather = weather;
    const ev = eventsOn(dayOfYear);
    L.fireworks = ev.some((e) => e.fireworks) && (hour >= 19.5 || hour < 0.5);
    L.stalls = ev.some((e) => e.stalls);
    return L;
  }

  /** Jump the eased values straight to their targets (after a test-control change or a load). */
  settle(day: number, dayOfYear: number, hour: number): WorldLook {
    for (let i = 0; i < 40; i++) this.update(1, day, dayOfYear, hour);
    return this.look;
  }

  get current(): WorldLook {
    return this.look;
  }

  save(): unknown {
    return { weather: this.weatherOverride, season: this.seasonOverride };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    if (WEATHERS.includes(d.weather as Weather)) this.weatherOverride = d.weather as Weather;
    if (SEASONS.includes(d.season as Season)) this.seasonOverride = d.season as Season;
  }

  reset(): void {
    this.weatherOverride = null;
    this.seasonOverride = null;
  }
}
