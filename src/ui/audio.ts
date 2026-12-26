// Procedural sound (phase 3, I; mixer in phase 4, L5), made with Web Audio, no sound files: wind, rain,
// traffic hum, birdsong by day, crickets at night, festival drums on stall evenings, and a soft chime when
// something is built. Off until the player turns it on (browsers also wait for a click), then fades in.
// Levels, categories, ducking and caption timing come from `mixer.ts`; a limiter guards the output.
// The same voice graph renders offline (`renderOffline`) so levels and clipping are measured by scripts.
// Untested by ear: nobody has listened to this mix.
import type { Game } from "../game/game";
import { CaptionTimer, DUCK_DEPTH, DUCK_RECOVER, FADE_IN, SAFE_DEFAULTS, audible, bedNorm, loopNoise, masterGain, mixFor, type Category, type Mix, type MixSettings, type Scene } from "./mixer";

export interface SoundState {
  on: boolean;
  /** Master volume 0..1. */
  volume: number;
  captions: boolean;
  /** Category volumes 0..1. */
  ambience: number;
  nature: number;
  events: number;
  interface: number;
}

const KEY = "tiny-city.sound";

/** Saved sound settings; phase-3 saves (on, volume, captions) get the default category volumes. */
export function loadSound(): SoundState {
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return {
      on: d.on === true,
      volume: num(d.volume, SAFE_DEFAULTS.master),
      captions: d.captions === true,
      ambience: num(d.ambience, SAFE_DEFAULTS.ambience),
      nature: num(d.nature, SAFE_DEFAULTS.nature),
      events: num(d.events, SAFE_DEFAULTS.events),
      interface: num(d.interface, SAFE_DEFAULTS.interface),
    };
  } catch {
    return { on: false, volume: SAFE_DEFAULTS.master, captions: false, ambience: SAFE_DEFAULTS.ambience, nature: SAFE_DEFAULTS.nature, events: SAFE_DEFAULTS.events, interface: SAFE_DEFAULTS.interface };
  }
}

export function mixSettings(s: SoundState): MixSettings {
  return { master: s.volume, ambience: s.ambience, nature: s.nature, events: s.events, interface: s.interface };
}

/** Small seeded random numbers for call timing (the same in live and offline renders). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The voice graph: three noise beds through a ducking gain, and short calls (birds, crickets, drums, chime). */
class Voices {
  readonly beds: Record<"wind" | "rain" | "traffic", GainNode>;
  readonly windFilter: BiquadFilterNode;
  readonly duck: GainNode;
  private nextBird = 0;
  private nextCricket = 0;
  private nextDrum = 0;
  private rnd: () => number;

  constructor(private ctx: BaseAudioContext, private out: AudioNode, seed = 7) {
    this.rnd = rng(seed);
    this.duck = ctx.createGain();
    this.duck.connect(out);
    const len = Math.floor(ctx.sampleRate * 2);
    const noise = ctx.createBuffer(1, len, ctx.sampleRate);
    noise.copyToChannel(loopNoise(len, seed) as Float32Array<ArrayBuffer>, 0);
    const bed = (type: BiquadFilterType, freq: number): [GainNode, BiquadFilterNode] => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.duck);
      // Each bed starts at a different point of the loop, so they do not repeat together.
      src.start(0, (freq % 97) / 97 * 1.9);
      return [g, f];
    };
    const [wind, wf] = bed("lowpass", 380);
    this.windFilter = wf;
    this.beds = { wind, rain: bed("highpass", 1400)[0], traffic: bed("lowpass", 160)[0] };
  }

  /** Move the beds towards a mix (smoothly live; at once with smooth = 0). Bed levels are RMS. */
  apply(m: Mix, at: number, smooth = 0.8): void {
    const set = (p: AudioParam, v: number) => (smooth > 0 ? p.setTargetAtTime(v, at, smooth) : p.setValueAtTime(v, at));
    const sr = this.ctx.sampleRate;
    set(this.beds.wind.gain, m.wind * bedNorm("lowpass", m.windHz, sr));
    set(this.beds.rain.gain, m.rain * bedNorm("highpass", 1400, sr));
    set(this.beds.traffic.gain, m.traffic * bedNorm("lowpass", 160, sr));
    set(this.windFilter.frequency, m.windHz);
  }

  /** Dip the beds under a one-off sound. */
  duckAt(t: number): void {
    const g = this.duck.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(DUCK_DEPTH, t);
    g.linearRampToValueAtTime(1, t + DUCK_RECOVER);
  }

  blip(t0: number, freq0: number, freq1: number, dur: number, vol: number, type: OscillatorType = "sine"): void {
    if (vol <= 0) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq0, t0);
    o.frequency.exponentialRampToValueAtTime(freq1, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.out);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  chime(t: number, m: Mix): void {
    this.blip(t, 880, 1320, 0.25, m.chime);
    if (m.chime > 0) this.duckAt(t);
  }

  /** Schedule the calls that start before `until` (seconds on the audio clock). */
  schedule(m: Mix, now: number, until: number): void {
    const r = this.rnd;
    if (m.birds > 0) {
      if (this.nextBird < now) this.nextBird = now + r() * m.birdGap;
      while (this.nextBird < until) {
        const t = this.nextBird, f = 2400 + r() * 1600;
        const n = 1 + Math.floor(r() * 3);
        for (let k = 0; k < n; k++) this.blip(t + k * 0.12, f, f * 1.35, 0.09, m.birds);
        this.nextBird = t + (1 + r() * 3) * (m.birdGap / 3);
      }
    } else this.nextBird = 0;
    if (m.crickets > 0) {
      if (this.nextCricket < now) this.nextCricket = now + r() * m.cricketGap;
      while (this.nextCricket < until) {
        const t = this.nextCricket;
        for (let k = 0; k < 3; k++) this.blip(t + k * 0.07, 4300, 4200, 0.04, m.crickets, "square");
        this.nextCricket = t + (0.6 + r() * 0.8) * m.cricketGap;
      }
    } else this.nextCricket = 0;
    if (m.drums > 0) {
      if (this.nextDrum < now) this.nextDrum = now;
      while (this.nextDrum < until) {
        this.blip(this.nextDrum, 90, 50, 0.35, m.drums);
        this.nextDrum += 0.75;
      }
    } else this.nextDrum = 0;
  }
}

/** Output chain: master gain, then a limiter that only acts if the mix maths were ever wrong. */
function outputChain(ctx: BaseAudioContext): { master: GainNode; limiter: DynamicsCompressorNode } {
  const master = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;
  master.connect(limiter).connect(ctx.destination);
  return { master, limiter };
}

export interface LevelReport {
  peakDb: number;
  rmsDb: number;
  clipped: number;
  captions: string[];
}

/**
 * Render a scene offline (no speakers) and measure it: peak and RMS in dBFS, samples at or over full scale,
 * and the captions that would show. `chimes` are times (s) of build chimes. Browser only.
 */
export async function renderOffline(scene: Scene, s: MixSettings, seconds = 8, chimes: number[] = [], rate = 22050): Promise<LevelReport> {
  const ctx = new OfflineAudioContext(1, Math.floor(rate * seconds), rate);
  const { master } = outputChain(ctx);
  master.gain.value = masterGain(s.master);
  const v = new Voices(ctx, master);
  const m = mixFor(scene, s);
  v.apply(m, 0, 0);
  v.schedule(m, 0, seconds);
  for (const t of chimes) v.chime(t, m);
  const buf = await ctx.startRendering();
  const d = buf.getChannelData(0);
  let peak = 0, sum = 0, clipped = 0;
  // Skip the first half second (filters settling).
  const from = Math.floor(rate * 0.5);
  for (let i = from; i < d.length; i++) {
    const a = Math.abs(d[i]);
    peak = Math.max(peak, a);
    sum += d[i] * d[i];
    if (a >= 1) clipped++;
  }
  const rms = Math.sqrt(sum / (d.length - from));
  const caps = new CaptionTimer();
  let shown: string[] = [];
  for (let t = 0; t < 2; t += 0.1) shown = caps.update(0.1, audible(m));
  return { peakDb: 20 * Math.log10(peak || 1e-9), rmsDb: 20 * Math.log10(rms || 1e-9), clipped, captions: shown };
}

export class Soundscape {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private voices: Voices | null = null;
  private lastMessage = "";
  private caption: HTMLElement;
  private captions = new CaptionTimer();
  /** What is audible now, for captions (i18n keys). */
  playing: string[] = [];
  /** The current mix (for the profiler and checks). */
  mix: Mix | null = null;

  constructor(private game: Game, public state: SoundState, private labels: (key: string) => string) {
    this.caption = document.createElement("div");
    this.caption.id = "captions";
    this.caption.setAttribute("aria-live", "polite");
    document.body.append(this.caption);
    const wake = () => {
      if (this.state.on) this.ensure();
      void this.ctx?.resume();
    };
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
  }

  save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
    } catch {
      // Not important.
    }
  }

  setOn(on: boolean): void {
    const was = this.state.on;
    this.state.on = on;
    this.save();
    if (on) this.ensure();
    if (this.master && this.ctx) {
      const g = this.master.gain, t = this.ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      if (on && !was) g.linearRampToValueAtTime(masterGain(this.state.volume), t + FADE_IN);
      else g.setTargetAtTime(on ? masterGain(this.state.volume) : 0, t, 0.08);
    }
  }

  setCategory(c: Category, v: number): void {
    this.state[c] = Math.min(1, Math.max(0, v));
    this.save();
  }

  private ensure(): void {
    if (this.ctx) return;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    const { master } = outputChain(ctx);
    this.master = master;
    master.gain.setValueAtTime(0, ctx.currentTime);
    if (this.state.on) master.gain.linearRampToValueAtTime(masterGain(this.state.volume), ctx.currentTime + FADE_IN);
    this.voices = new Voices(ctx, master, 7);
  }

  /** The scene for the mixer from the game state. */
  scene(viewDistance: number, walking: boolean): Scene {
    const g = this.game, c = g.clock;
    return {
      night: c.night(),
      weather: g.calendar.weather(c.day, c.dayOfYear),
      near: walking ? 1 : Math.max(0, Math.min(1, 1 - (viewDistance - 10) / 120)),
      cars: Math.min(1, g.traffic.agents.length / 800) * (0.4 + g.traffic.congestion() * 3),
      festival: g.activities.stalls.length > 0 && c.hour >= 17,
    };
  }

  update(dt: number, viewDistance: number, walking: boolean): void {
    const g = this.game;
    const m = mixFor(this.scene(viewDistance, walking), mixSettings(this.state));
    this.mix = m;
    const events: string[] = [];
    const built = g.message.ok && g.message.message && g.message.message !== this.lastMessage && / built in |laid\.|placed|planted|Dug|Filled/.test(g.message.message);
    if (this.state.on && this.ctx && this.voices && this.ctx.state === "running") {
      const now = this.ctx.currentTime;
      this.voices.apply(m, now);
      // Calls are scheduled a quarter second ahead on the audio clock, so frame hitches do not bunch them.
      this.voices.schedule(m, now, now + 0.25);
      if (built && m.chime > 0) {
        this.voices.chime(now + 0.01, m);
        events.push("cap.chime");
      }
    }
    this.lastMessage = g.message.message;
    const on = this.state.on && this.state.volume > 0;
    this.playing = this.captions.update(dt, on ? audible(m) : [], events);
    const show = this.state.captions && on;
    this.caption.style.display = show ? "block" : "none";
    if (show) {
      const text = this.playing.map((k) => `[${this.labels(k)}]`).join(" ");
      if (this.caption.textContent !== text) this.caption.textContent = text;
    }
  }
}
