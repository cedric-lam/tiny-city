// Time of day. Driven by dt only.
import { CLOCK } from "./config";

export class Clock {
  hour: number = CLOCK.startHour;
  /** Days since the city was founded. Day 0 is CLOCK.startDayOfYear (cherry-blossom time). */
  day = 0;
  /** Index into CLOCK.speeds. 0 means the clock is stopped. */
  speedIndex = 1;

  /** Advance; returns the in-game hours that passed (for the simulation). */
  update(dt: number): number {
    const speed = CLOCK.speeds[this.speedIndex];
    const hours = (dt * speed) / CLOCK.secondsPerHour;
    const next = this.hour + hours;
    if (next >= 24) this.day += Math.floor(next / 24);
    this.hour = next % 24;
    return hours;
  }

  /** Day of the year, 0..364 (no leap years in Tiny City). */
  get dayOfYear(): number {
    return (((this.day + CLOCK.startDayOfYear) % 365) + 365) % 365;
  }

  /** Jump to a day of the year (test control): keeps the year, moves forward to the next such day. */
  setDayOfYear(d: number): void {
    const target = ((Math.round(d) % 365) + 365) % 365;
    this.day += (target - this.dayOfYear + 365) % 365;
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
