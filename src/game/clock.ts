// Time of day. Driven by dt only.
import { CLOCK } from "./config";

export class Clock {
  hour: number = CLOCK.startHour;
  /** Index into CLOCK.speeds. 0 means the clock is stopped. */
  speedIndex = 1;

  update(dt: number): void {
    const speed = CLOCK.speeds[this.speedIndex];
    this.hour = (this.hour + (dt * speed) / CLOCK.secondsPerHour) % 24;
  }

  setHour(hour: number): void {
    this.hour = ((hour % 24) + 24) % 24;
  }

  /** Sun height from -1 (midnight) to 1 (noon). Sunrise at 6:00, sunset at 18:00. */
  sunHeight(): number {
    return Math.sin(((this.hour - 6) / 12) * Math.PI);
  }

  /** 0 in full day, 1 at night, smooth through dusk and dawn. */
  night(): number {
    const s = this.sunHeight();
    const t = Math.min(Math.max((0.18 - s) / 0.36, 0), 1);
    return t * t * (3 - 2 * t);
  }

  /** Share of windows lit: high in the evening, low in the small hours. */
  litWindows(): number {
    const h = this.hour;
    if (h >= 17 && h < 23) return 0.5;
    if (h >= 23 || h < 1) return 0.38;
    if (h >= 1 && h < 5) return 0.2;
    return 0.32;
  }

  label(): string {
    const h = Math.floor(this.hour);
    const m = Math.floor((this.hour - h) * 60);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
}
