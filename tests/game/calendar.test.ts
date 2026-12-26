import { describe, expect, it } from "vitest";
import { Calendar, EVENTS, dayOfYearOf, eventsOn, monthDay, seasonOf, weatherOn } from "../../src/game/calendar";
import { Game } from "../../src/game/game";
import { MemoryStore } from "./helpers";

describe("calendar, seasons, weather, events", () => {
  it("month/day round-trips for every day of the year", () => {
    for (let d = 0; d < 365; d++) {
      const { month, day } = monthDay(d);
      expect(dayOfYearOf(month, day)).toBe(d);
    }
    expect(monthDay(90)).toEqual({ month: 4, day: 1 });
  });

  it("seasons follow the months; a new city starts in spring (1 April)", () => {
    expect(seasonOf(dayOfYearOf(4, 1))).toBe("spring");
    expect(seasonOf(dayOfYearOf(8, 1))).toBe("summer");
    expect(seasonOf(dayOfYearOf(10, 1))).toBe("autumn");
    expect(seasonOf(dayOfYearOf(1, 15))).toBe("winter");
    expect(new Game().clock.dayOfYear).toBe(90);
  });

  it("weather is repeatable per day and never snows outside winter", () => {
    expect(weatherOn(1, 5, 100)).toBe(weatherOn(1, 5, 100));
    const cal = new Calendar(7);
    for (let d = 0; d < 365; d++) if (seasonOf(d) !== "winter") expect(cal.weather(d, d)).not.toBe("snow");
    const kinds = new Set(Array.from({ length: 365 }, (_, d) => cal.weather(d, d)));
    expect(kinds.size).toBeGreaterThanOrEqual(3);
  });

  it("every event is found on its dates; jumping to an event sets the date", () => {
    for (const e of EVENTS) expect(eventsOn(dayOfYearOf(...e.from)).some((x) => x.id === e.id), e.id).toBe(true);
    const g = new Game();
    g.jumpToEvent("christmasMarket");
    expect(monthDay(g.clock.dayOfYear)).toEqual({ month: 12, day: 15 });
    g.update(0.016);
    expect(g.sim.eventBoost).toBeGreaterThan(1);
  });

  it("weather eases in and test overrides are saved", () => {
    const g = new Game();
    g.calendar.weatherOverride = "rain";
    const look = g.calendar.update(0.1, 0, 100, 12);
    expect(look.rain).toBeGreaterThan(0);
    expect(look.rain).toBeLessThan(1);
    g.calendar.settle(0, 100, 12);
    expect(g.calendar.current.rain).toBeCloseTo(1, 2);
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    g2.loadFrom(store);
    expect(g2.calendar.weatherOverride).toBe("rain");
  });
});
