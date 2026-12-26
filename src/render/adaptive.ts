// Automatic quality (phase 3, A): keeps the frame rate up by lowering only the render resolution, in small steps.
// Resolution is the one knob that never pops buildings, swaps detail or changes shadows. Rules against
// oscillation: a step down needs 4 s averaging under `low` fps; a step up needs 12 s over `high` fps, at least
// 20 s after the last step down; after two downs followed by an up within a minute, stepping up is frozen for
// 2 minutes, then 4, 8, 16. No DOM, no Three.js: unit-tested.

export const ADAPTIVE_SCALES = [1, 0.9, 0.8, 0.7, 0.6] as const;

export interface AdaptiveOptions {
  low: number;
  high: number;
}

/** Why the resolution is what it is (phase 4, O): shown in the profiler. */
export type AdaptiveReason = { key: "full" } | { key: "down" | "up"; fps: number } | { key: "frozen"; seconds: number } | { key: "manual"; pct: number };

export class AdaptiveQuality {
  enabled = true;
  /** Resolution when automatic quality is off (Settings → Resolution; 1 = the preset's full resolution). */
  manual = 1;
  /** The last change and its cause. */
  reason: AdaptiveReason = { key: "full" };
  /** Index into ADAPTIVE_SCALES (0 = full resolution of the quality preset). */
  level = 0;
  private window: number[] = [];
  private windowTime = 0;
  private sinceChange = 0;
  private sinceDown = Infinity;
  private freeze = 0;
  /** Each new oscillation freezes stepping up twice as long (2, 4, 8, 16 minutes). */
  private nextFreeze = 120;
  private history: { t: number; dir: number }[] = [];
  private clock = 0;

  constructor(private opts: AdaptiveOptions = { low: 46, high: 57 }) {}

  get scale(): number {
    return this.enabled ? ADAPTIVE_SCALES[this.level] : this.manual;
  }

  /** The reason to show now (a freeze counts down). */
  explain(): AdaptiveReason {
    if (!this.enabled) return { key: "manual", pct: Math.round(this.manual * 100) };
    if (this.freeze > 0 && this.level > 0) return { key: "frozen", seconds: Math.ceil(this.freeze) };
    return this.level === 0 && this.reason.key !== "up" ? { key: "full" } : this.reason;
  }

  /** Feed one frame (seconds). Returns true when the scale changed. */
  frame(dt: number): boolean {
    if (!this.enabled || !(dt > 0) || dt > 1) return false;
    this.clock += dt;
    this.sinceChange += dt;
    this.sinceDown += dt;
    this.freeze = Math.max(0, this.freeze - dt);
    this.window.push(dt);
    this.windowTime += dt;
    while (this.windowTime > 12 && this.window.length > 1) this.windowTime -= this.window.shift()!;
    const avgFps = (seconds: number) => {
      let t = 0, n = 0;
      for (let i = this.window.length - 1; i >= 0 && t < seconds; i--) {
        t += this.window[i];
        n++;
      }
      return t >= seconds * 0.98 ? n / t : NaN;
    };
    if (this.sinceChange < 2) return false;
    const short = avgFps(4);
    if (short < this.opts.low && this.level < ADAPTIVE_SCALES.length - 1) {
      this.reason = { key: "down", fps: Math.round(short) };
      return this.step(1);
    }
    const long = avgFps(12);
    if (long > this.opts.high && this.level > 0 && this.sinceDown > 20 && this.freeze === 0) {
      this.reason = { key: "up", fps: Math.round(long) };
      return this.step(-1);
    }
    return false;
  }

  private step(dir: number): boolean {
    this.level += dir;
    this.sinceChange = 0;
    this.window = [];
    this.windowTime = 0;
    if (dir > 0) this.sinceDown = 0;
    this.history.push({ t: this.clock, dir });
    this.history = this.history.filter((h) => this.clock - h.t < 60);
    // Down, up, down within a minute: the frame rate sits on the edge; stop going up for a while.
    const dirs = this.history.map((h) => h.dir).join(",");
    if (dirs.endsWith("1,-1,1")) {
      this.freeze = this.nextFreeze;
      this.nextFreeze = Math.min(this.nextFreeze * 2, 960);
    }
    return true;
  }

  reset(): void {
    this.level = 0;
    this.reason = { key: "full" };
    this.window = [];
    this.windowTime = 0;
    this.sinceChange = 0;
    this.sinceDown = Infinity;
    this.freeze = 0;
    this.nextFreeze = 120;
    this.history = [];
  }
}
