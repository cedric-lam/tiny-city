// Phase 5, AC: hobbies, friendships between residents, part-time jobs, family trees across generations,
// diaries, the resident's position for the follow camera, and the save.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { DIARY_VARIANTS, GROWN_AGE, HOBBIES, LIFE_YEAR_DAYS, MAX_FRIENDS } from "../../src/game/folk";

function town(): Game {
  const g = new Game(7);
  g.setDifficulty("sandbox");
  g.generateCity(3, { maxBuildings: 700, services: true });
  g.sim.refresh();
  g.update(0.01);
  g.folk.update(g.clock.day);
  return g;
}

describe("resident depth 2 (phase 5, AC)", () => {
  it("everyone has a hobby; friendships form, both ways, at most three each, never with a rival", () => {
    const g = town();
    const F = g.folk;
    const ppl = [...F.people.values()];
    expect(ppl.every((p) => HOBBIES.includes(p.hobby))).toBe(true);
    expect(new Set(ppl.map((p) => p.hobby)).size).toBeGreaterThan(4);
    for (let d = 1; d < 60; d++) F.daily(d);
    const withFriends = ppl.filter((p) => p.friends.length);
    expect(withFriends.length).toBeGreaterThan(10);
    for (const p of ppl) {
      expect(p.friends.length).toBeLessThanOrEqual(MAX_FRIENDS);
      for (const f of p.friends) {
        expect(F.get(f)!.friends).toContain(p.id);
        expect(f).not.toBe(p.rival);
      }
    }
    expect(F.events.some((e) => e.type === "friends")).toBe(true);
  }, 60_000);

  it("teens of 15–17 find a part-time job near home and earn on Saturdays; it ends at 18", () => {
    const g = town();
    const F = g.folk;
    const p = [...F.people.values()][0];
    p.age = 16;
    p.birthday = 27;
    let d = 1;
    while (!p.ptJob && d < 200) F.daily(d++);
    expect(p.ptJob).toBeGreaterThan(0);
    expect(["cafe", "bakery", "grocery", "bookshop", "cinema", "nightmarket"]).toContain(g.city.buildings.get(p.ptJob)!.kind);
    const e0 = p.earned;
    for (let k = 0; k < 14; k++) F.daily(d++);
    expect(p.earned).toBeGreaterThan(e0);
    p.age = GROWN_AGE;
    F.daily(d++);
    expect(p.ptJob).toBe(0);
  }, 60_000);

  it("family trees run across generations: a grown-up child keeps their parents and the next generation", () => {
    const g = town();
    const F = g.folk;
    const parent = [...F.people.values()].find((p) => p.age >= 30 && p.age < 55)!;
    const parentName = F.nameOf(parent.id);
    parent.kids = [{ name: "Aki", born: 100 - GROWN_AGE * LIFE_YEAR_DAYS }];
    F.daily(100);
    expect(F.movers[0]).toMatchObject({ parents: [parentName], gen: parent.gen + 1 });
    // A new home in town: the grown-up child moves in.
    const res = g.life.residents[5];
    g.life.residents.splice(5, 1);
    F.sync(100);
    res.friendship = 0;
    res.talked = -1;
    g.life.residents.push(res);
    F.sync(100);
    const child = F.get(res.id)!;
    expect(child.parents).toEqual([parentName]);
    expect(child.gen).toBe(parent.gen + 1);
    // Their own child: the grandparent sees a grandchild.
    child.kids = [{ name: "Hana", born: 90 }];
    const tree = F.tree(parent.id)!;
    expect(tree.kids.some((k) => k.id === res.id)).toBe(true);
    expect(tree.kids.flatMap((k) => k.kids)).toContain("Hana");
    const up = F.tree(res.id)!;
    expect(up.parents[0]).toMatchObject({ name: parentName, id: parent.id });
    // Saved and loaded.
    const h = new Game(7);
    h.importText(g.exportText());
    expect(h.folk.get(res.id)!.parents).toEqual([parentName]);
    expect(h.folk.get(res.id)!.gen).toBe(parent.gen + 1);
  }, 60_000);

  it("diaries: a week of lines, memories on their day, the same when read twice, and nothing saved for them", () => {
    const g = town();
    const F = g.folk;
    for (let d = 1; d < 30; d++) F.daily(d);
    const p = [...F.people.values()].find((x) => x.memories.length)!;
    const weather = (d: number) => g.calendar.weather(d, g.dayOfYearOn(d));
    const a = F.diary(p.id, 29, weather), b = F.diary(p.id, 29, weather);
    expect(a.length).toBe(7);
    expect(a).toEqual(b);
    expect(a[0].day).toBe(29);
    for (const ln of a) expect(ln.key).toMatch(/^(mem|diary)\./);
    const m = p.memories.find((x) => x.day > 22);
    if (m) expect(a.find((ln) => ln.day === m.day)?.key.startsWith("mem.")).toBe(true);
    expect(JSON.stringify(F.save())).not.toContain("diary.");
    expect(DIARY_VARIANTS).toBe(3);
  }, 60_000);

  it("a resident's position follows their day: home at night, at work in the day, on the way between", () => {
    const g = town();
    const r = g.life.residents.find((x) => {
      const i = g.residentInfo(x.id);
      return i && i.profile.role === "worker" && i.profile.placeId;
    })!;
    const pr = g.residentInfo(r.id)!.profile;
    let d = g.clock.day;
    while (d % 7 >= 5) d++;
    g.clock.day = d;
    const home = g.city.buildings.get(r.home)!;
    g.clock.setHour(3);
    const night = g.residentPosition(r.id)!;
    expect(night.now).toBe("asleep");
    expect(night.x).toBeCloseTo(home.x + home.w / 2, 5);
    g.clock.setHour(pr.leave + 1);
    expect(g.residentPosition(r.id)!.now).toBe("work");
    g.clock.setHour(pr.leave + 0.25);
    const mid = g.residentPosition(r.id)!;
    expect(mid.now).toBe("commute");
  }, 60_000);
});
