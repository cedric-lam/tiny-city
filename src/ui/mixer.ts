// The sound mix as pure functions (phase 4, L5), so levels, headroom, ducking, loops and caption timing are
// checked by tests without speakers. `audio.ts` turns these numbers into Web Audio gains.
// Nobody has listened to this mix yet: the numbers are measured, the sound is unheard.
import type { Weather } from "../game/calendar";

export type Category = "ambience" | "nature" | "events" | "interface";
export const CATEGORIES: readonly Category[] = ["ambience", "nature", "events", "interface"];

export interface MixSettings {
  /** 0..1 */
  master: number;
  ambience: number;
  nature: number;
  events: number;
  interface: number;
}

/** Defaults: master at 70 % gives about -35 dBFS RMS on a quiet day and about -28 dBFS in rain (measured offline). */
export const SAFE_DEFAULTS: MixSettings = { master: 0.7, ambience: 0.8, nature: 0.8, events: 0.7, interface: 0.6 };

/**
 * Filtered noise peaks at up to this many times its RMS (measured offline: 3.1 for the rain bed, 3.6 to 4.3 for
 * the low-passed beds at 22 and 48 kHz), so the worst case counts bed RMS levels times this.
 */
export const BED_CREST = 4.5;
/** RMS of the loop noise after each filter at unit gain, measured offline; beds are scaled by their inverse. */
export const LOWPASS_RMS = 0.56;
export const HIGHPASS_RMS = 0.425;

/** Gain that brings a filtered noise bed to RMS 1: low-pass power scales with cutoff over Nyquist. */
export function bedNorm(type: "lowpass" | "highpass", cutoff: number, sampleRate: number): number {
  return type === "lowpass" ? Math.sqrt(sampleRate / 2 / cutoff) / LOWPASS_RMS : 1 / HIGHPASS_RMS;
}
/** Seconds to fade in when sound is turned on, so it never starts loud. */
export const FADE_IN = 2;

/** What the city is doing, as far as sound cares. */
export interface Scene {
  /** 0 by day .. 1 at night. */
  night: number;
  weather: Weather;
  /** 0 far away .. 1 close or walking. */
  near: number;
  /** Traffic amount 0..1. */
  cars: number;
  festival: boolean;
}

/** Target levels of every voice (before the master), and the wind filter. */
export interface Mix {
  /** RMS level of each noise bed. */
  wind: number;
  rain: number;
  traffic: number;
  /** Peak gain of one bird chirp, one cricket chirp, one drum beat and the chime. */
  birds: number;
  crickets: number;
  drums: number;
  chime: number;
  /** Wind low-pass frequency (Hz): lower in snow, a muffled mix. */
  windHz: number;
  /** Mean seconds between bird and cricket calls. */
  birdGap: number;
  cricketGap: number;
}

/** Mix for a scene: weather and night change the balance; categories scale their voices. */
export function mixFor(scene: Scene, s: MixSettings): Mix {
  const day = 1 - scene.night;
  const rain = scene.weather === "rain";
  const snow = scene.weather === "snow";
  const amb = clamp01(s.ambience), nat = clamp01(s.nature), ev = clamp01(s.events), ui = clamp01(s.interface);
  // Night: traffic falls to a third, wind settles a little; rain: wind and rain beds rise, nature hides.
  const traffic = scene.cars * (0.25 + 0.75 * scene.near) * 0.07 * (0.35 + 0.65 * day) * (rain ? 0.8 : 1) * (snow ? 0.6 : 1);
  return {
    wind: amb * (0.042 + (snow ? 0.012 : 0) + (rain ? 0.012 : 0) - 0.008 * scene.night),
    rain: amb * (rain ? 0.08 : 0),
    traffic: amb * traffic,
    birds: nat * (rain || scene.night > 0.4 ? 0 : (0.09 * scene.near + 0.03) * Math.min(1, day * 1.6)),
    crickets: nat * (snow || scene.night < 0.6 ? 0 : rain ? 0.012 : 0.024),
    drums: ev * (scene.festival ? 0.12 + 0.18 * scene.near : 0),
    chime: ui * 0.12,
    windHz: snow ? 260 : rain ? 460 : 380,
    birdGap: 3,
    cricketGap: 1.0,
  };
}

/**
 * Worst case: every voice at its peak at once (bed peaks at BED_CREST times their RMS; bird calls overlap up
 * to three, crickets up to two). Times the master this must stay under 1 (0 dBFS).
 */
export function peakSum(m: Mix): number {
  return BED_CREST * (m.wind + m.rain + m.traffic) + 3 * m.birds + 2 * m.crickets + m.drums + m.chime;
}

/**
 * The master gain for a volume 0..1: full volume is the gain at which the worst-case peak of the loudest
 * possible mix reaches 0.95 (-0.4 dBFS), so no setting can clip.
 */
export function masterGain(volume: number): number {
  return clamp01(volume) * (0.95 / peakSum(LOUDEST));
}

/** The loudest mix the game can ask for (all categories full, rain, festival, close up, heavy traffic, dusk). */
export const LOUDEST: Mix = mixFor({ night: 0, weather: "rain", near: 1, cars: 1, festival: true }, { master: 1, ambience: 1, nature: 1, events: 1, interface: 1 });

/** Ducking: the beds dip under a chime or a drum beat and recover. 1 = no duck. */
export const DUCK_DEPTH = 0.55;
export const DUCK_RECOVER = 0.8;
export function duckLevel(sinceEvent: number): number {
  if (sinceEvent < 0) return 1;
  if (sinceEvent >= DUCK_RECOVER) return 1;
  return DUCK_DEPTH + (1 - DUCK_DEPTH) * (sinceEvent / DUCK_RECOVER);
}

/** Gain below which a voice is not captioned (about -46 dBFS before the master). */
export const AUDIBLE = 0.005;

/** Caption keys for what is audible in a mix. */
export function audible(m: Mix): string[] {
  const out: string[] = [];
  if (m.rain > AUDIBLE) out.push("cap.rain");
  if (m.wind > AUDIBLE) out.push("cap.wind");
  if (m.traffic > AUDIBLE) out.push("cap.traffic");
  if (m.birds > AUDIBLE) out.push("cap.birds");
  if (m.crickets > AUDIBLE) out.push("cap.crickets");
  if (m.drums > AUDIBLE) out.push("cap.drums");
  return out;
}

/** A sound must be audible this long before its caption appears, and stays captioned this long after. */
export const CAPTION_ON = 0.5;
export const CAPTION_OFF = 1.5;
/** One-off sounds (the chime) stay captioned for at least this long. */
export const EVENT_HOLD = 2.5;

/**
 * Caption timing: a steady sound is captioned after CAPTION_ON seconds and stays CAPTION_OFF seconds after it
 * stops, so captions do not flicker; one-off events stay EVENT_HOLD seconds.
 */
export class CaptionTimer {
  private on = new Map<string, number>();
  private off = new Map<string, number>();
  private shown = new Set<string>();
  private events = new Map<string, number>();

  /** Advance by dt with the sounds audible now; returns the captions to show, steady sounds first. */
  update(dt: number, now: readonly string[], events: readonly string[] = []): string[] {
    const live = new Set(now);
    for (const k of new Set([...live, ...this.shown, ...this.on.keys()])) {
      if (live.has(k)) {
        this.off.delete(k);
        const t = (this.on.get(k) ?? 0) + dt;
        this.on.set(k, t);
        if (t >= CAPTION_ON) this.shown.add(k);
      } else {
        this.on.delete(k);
        if (!this.shown.has(k)) continue;
        const t = (this.off.get(k) ?? 0) + dt;
        this.off.set(k, t);
        if (t >= CAPTION_OFF) {
          this.shown.delete(k);
          this.off.delete(k);
        }
      }
    }
    for (const e of events) this.events.set(e, EVENT_HOLD);
    for (const [e, t] of this.events) {
      if (t - dt <= 0) this.events.delete(e);
      else this.events.set(e, t - dt);
    }
    return [...[...this.shown].sort(), ...this.events.keys()];
  }
}

/** Seeded noise that loops without a click: the last `fade` samples are cross-faded into the start. */
export function loopNoise(length: number, seed: number, fade = Math.floor(length / 40)): Float32Array {
  let a = seed >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const total = length + fade;
  const raw = new Float32Array(total);
  for (let i = 0; i < total; i++) raw[i] = rnd() * 2 - 1;
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = raw[i];
  // The tail beyond `length` fades into the head, so sample length-1 runs on into sample 0. Equal-power
  // fades keep the level steady through the seam.
  for (let i = 0; i < fade; i++) {
    const k = (i + 0.5) / fade;
    out[i] = raw[i] * Math.sin((k * Math.PI) / 2) + raw[length + i] * Math.cos((k * Math.PI) / 2);
  }
  // Keep the peak at 0.98 at most.
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak > 0.98) for (let i = 0; i < length; i++) out[i] *= 0.98 / peak;
  return out;
}

/** dBFS of a linear level. */
export function db(x: number): number {
  return x > 0 ? 20 * Math.log10(x) : -Infinity;
}

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}
