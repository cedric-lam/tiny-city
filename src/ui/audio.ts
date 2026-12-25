// Procedural sound (phase 3, I), made with Web Audio, no sound files: wind, rain, traffic hum, birdsong by
// day, crickets at night, festival drums on stall evenings, and a soft chime when something is built.
// Off until the player turns it on (browsers also wait for a click). Captions name what is playing.
import type { Game } from "../game/game";

export interface SoundState {
  on: boolean;
  volume: number;
  captions: boolean;
}

const KEY = "tiny-city.sound";

export function loadSound(): SoundState {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { on: d.on === true, volume: typeof d.volume === "number" ? Math.min(1, Math.max(0, d.volume)) : 0.6, captions: d.captions === true };
  } catch {
    return { on: false, volume: 0.6, captions: false };
  }
}

export class Soundscape {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private beds: Record<"wind" | "rain" | "traffic", GainNode> | null = null;
  private nextBird = 0;
  private nextCricket = 0;
  private nextDrum = 0;
  private lastMessage = "";
  private caption: HTMLElement;
  private captionEvent = "";
  private captionTimer = 0;
  /** What is audible now, for captions (i18n keys). */
  playing: string[] = [];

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
    this.state.on = on;
    this.save();
    if (on) this.ensure();
    if (this.master) this.master.gain.value = on ? this.state.volume * 0.5 : 0;
  }

  private ensure(): void {
    if (this.ctx) return;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.state.on ? this.state.volume * 0.5 : 0;
    this.master.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const bed = (type: BiquadFilterType, freq: number): GainNode => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.master!);
      src.start();
      return g;
    };
    this.beds = { wind: bed("lowpass", 380), rain: bed("highpass", 1400), traffic: bed("lowpass", 160) };
  }

  private blip(freq0: number, freq1: number, dur: number, vol: number, type: OscillatorType = "sine"): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    const t0 = ctx.currentTime;
    o.frequency.setValueAtTime(freq0, t0);
    o.frequency.exponentialRampToValueAtTime(freq1, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master!);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  update(dt: number, viewDistance: number, walking: boolean): void {
    const g = this.game;
    const c = g.clock;
    const night = c.night();
    const weather = g.calendar.weather(c.day, c.dayOfYear);
    const near = Math.max(0, Math.min(1, 1 - (viewDistance - 10) / 120)) || (walking ? 1 : 0);
    const stalls = g.activities.stalls.length > 0 && c.hour >= 17;
    const cars = Math.min(1, g.traffic.agents.length / 800) * (0.4 + g.traffic.congestion() * 3);
    const playing: string[] = [];
    if (weather === "rain") playing.push("cap.rain");
    playing.push("cap.wind");
    if (cars > 0.05) playing.push("cap.traffic");
    if (night < 0.4 && weather !== "rain") playing.push("cap.birds");
    if (night > 0.6 && weather !== "snow") playing.push("cap.crickets");
    if (stalls) playing.push("cap.drums");
    this.playing = playing;
    if (this.state.on && this.ctx && this.beds && this.ctx.state === "running") {
      const set = (n: GainNode, v: number) => n.gain.setTargetAtTime(v, this.ctx!.currentTime, 0.8);
      set(this.beds.wind, 0.05 + (weather === "snow" ? 0.03 : 0));
      set(this.beds.rain, weather === "rain" ? 0.12 : 0);
      set(this.beds.traffic, cars * near * 0.18);
      const now = this.ctx.currentTime;
      if (playing.includes("cap.birds") && now > this.nextBird) {
        this.nextBird = now + 1 + Math.random() * 3;
        const f = 2400 + Math.random() * 1600;
        for (let k = 0; k < 1 + Math.floor(Math.random() * 3); k++) setTimeout(() => this.ctx && this.blip(f, f * 1.35, 0.09, 0.05 * near + 0.01), k * 120);
      }
      if (playing.includes("cap.crickets") && now > this.nextCricket) {
        this.nextCricket = now + 0.6 + Math.random() * 0.8;
        for (let k = 0; k < 3; k++) setTimeout(() => this.ctx && this.blip(4300, 4200, 0.04, 0.012, "square"), k * 70);
      }
      if (stalls && now > this.nextDrum) {
        this.nextDrum = now + 0.75;
        this.blip(90, 50, 0.35, 0.18 * near);
      }
      if (g.message.ok && g.message.message && g.message.message !== this.lastMessage && / built in |laid\.|placed|planted|Dug|Filled/.test(g.message.message)) {
        this.blip(880, 1320, 0.25, 0.05);
        this.captionEvent = "cap.chime";
        this.captionTimer = 2;
      }
    }
    this.lastMessage = g.message.message;
    this.captionTimer -= dt;
    const show = this.state.captions && this.state.on;
    this.caption.style.display = show ? "block" : "none";
    if (show) {
      const parts = playing.map((k) => this.labels(k));
      if (this.captionTimer > 0) parts.push(this.labels(this.captionEvent));
      const text = parts.map((p) => `[${p}]`).join(" ");
      if (this.caption.textContent !== text) this.caption.textContent = text;
    }
  }
}
