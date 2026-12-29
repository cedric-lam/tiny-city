// Phase 4, U1: ages and birthdays, school and growing up, romance, weddings and babies, clubs, rivals, arcs,
// moving away, gossip and the save.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { DATING_DAYS, GROWN_AGE, LIFE_YEAR_DAYS, RETIRE_AGE, roleOf, type Person } from "../../src/game/folk";
import { advise } from "../../src/game/advice";

function town(seed = 7): Game {
  const g = new Game(seed);
  g.setDifficulty("sandbox");
  g.generateCity(3, { maxBuildings: 500, services: true });
  g.sim.refresh();
  g.update(0.01);
  g.folk.update(g.clock.day);
  return g;
}

function people(g: Game): Person[] {
  return [...g.folk.people.values()];
}

describe("resident life (phase 4, U1)", () => {
  it("every named resident gets a life, the same for the same town, with ages that fit their phase-3 role", () => {
    const a = town(), b = town();
    expect(a.life.residents.length).toBeGreaterThan(20);
    expect(a.folk.people.size).toBe(a.life.residents.length);
    expect(JSON.stringify(a.folk.save())).toBe(JSON.stringify(b.folk.save()));
    for (const p of people(a)) {
      expect(p.age).toBeGreaterThanOrEqual(13);
      expect(p.birthday).toBeLessThan(LIFE_YEAR_DAYS);
      const info = a.residentInfo(p.id)!;
      expect(info.profile.role).toBe(roleOf(p.age));
    }
  }, 60_000);

  it("a birthday adds a year; at 65 a worker retires with a news line, and their schedule follows", () => {
    const g = town();
    const F = g.folk;
    const p = people(g).find((x) => x.age < RETIRE_AGE - 1 && x.age >= 20)!;
    p.age = RETIRE_AGE - 1;
    const d = g.clock.day + F.daysToBirthday(p, g.clock.day + 1) + 1;
    F.daily(d);
    expect(p.age).toBe(RETIRE_AGE);
    expect(F.takeNews().some((n) => n.key === "news.retired")).toBe(true);
    expect(g.residentInfo(p.id)!.profile.role).toBe("retired");
    expect(p.memories.map((m) => m.key)).toContain("mem.retired");
  }, 60_000);

  it("children start school at 6, grow up at 18 and move into the next new home in town", () => {
    const g = town();
    const F = g.folk;
    const p = people(g).find((x) => x.age >= 30 && x.age < 60)!;
    const day = 100;
    p.kids = [{ name: "Aki", born: day - GROWN_AGE * LIFE_YEAR_DAYS }];
    F.daily(day);
    expect(p.kids).toEqual([]);
    expect(F.movers[0].name).toMatch(/^Aki /);
    // Phase 5, AC: the grown-up child remembers their parents and is the next generation.
    expect(F.movers[0].parents[0]).toBe(g.life.residents.find((r) => r.id === p.id)!.name);
    expect(F.movers[0].gen).toBe(p.gen + 1);
    expect(F.takeNews().some((n) => n.key === "news.grownUp")).toBe(true);
    // A new home: the grown-up child takes it.
    const homes = [...g.city.buildings.values()].filter((b) => b.kind === "house" || b.kind === "apartment").length;
    expect(homes).toBeGreaterThan(0);
    const res = g.life.residents[0];
    g.life.residents.splice(0, 1);
    F.sync(day);
    res.friendship = 0;
    res.talked = -1;
    g.life.residents.push(res);
    F.sync(day);
    expect(res.name).toMatch(/^Aki /);
    expect(F.get(res.id)!.age).toBe(GROWN_AGE);
    expect(F.events.some((e) => e.type === "grown")).toBe(true);
    // School age with no school: the advisor says so.
    const q = people(g).find((x) => x.age >= 30 && x !== p)!;
    q.kids = [{ name: "Momo", born: day - 7 * LIFE_YEAR_DAYS }];
    for (const b of [...g.city.buildings.values()]) if (b.kind === "school") g.city.removeBuilding(b.id);
    expect(F.schoolKids(day)).toBeGreaterThan(0);
    while (g.clock.day < day) g.clock.day++;
    expect(advise(g, 30).map((a) => a.key)).toContain("advice.schoolKids");
  }, 60_000);

  it("singles start dating, marry on a weekend after a fortnight, and young couples may have a baby", () => {
    const g = town();
    const F = g.folk;
    let day = 10;
    let dated: Person | undefined;
    for (; day < 200 && !dated; day++) {
      F.daily(day);
      dated = people(g).find((p) => p.partner && p.dating >= 0);
    }
    expect(dated).toBeDefined();
    const partner = F.get(dated!.partner)!;
    expect(partner.partner).toBe(dated!.id);
    const start = dated!.dating;
    for (; day < start + DATING_DAYS + 8; day++) F.daily(day);
    expect(dated!.married).toBeGreaterThanOrEqual(start + DATING_DAYS);
    expect(dated!.married % 7).toBeGreaterThanOrEqual(5);
    expect(F.events.some((e) => e.type === "wedding")).toBe(true);
    // Young married couple: a baby within a few months.
    dated!.age = partner.age = 30;
    dated!.kids = [];
    partner.kids = [];
    for (let k = 0; k < 200 && !dated!.kids.length && !partner.kids.length; k++) F.daily(day++);
    expect(dated!.kids.length + partner.kids.length).toBe(1);
  }, 60_000);

  it("clubs meet weekly at their venue; the player joins up to two and members' friendship grows", () => {
    const g = town();
    const F = g.folk;
    const club = (["garden", "books", "cooking", "football", "music", "photo"] as const).find((c) => F.hasVenue(c) && F.members(c).length > 0)!;
    expect(club).toBeDefined();
    expect(F.joinClub(club).ok).toBe(true);
    expect(F.joinClub(club).ok).toBe(false);
    const other = (["garden", "books", "cooking", "football", "music", "photo"] as const).filter((c) => c !== club && F.hasVenue(c));
    expect(F.joinClub(other[0]).ok).toBe(true);
    if (other[1]) expect(F.joinClub(other[1]).message).toMatch(/^You can be in 2 clubs/);
    const m = F.members(club)[0];
    const r = g.life.residents.find((x) => x.id === m)!;
    const before = r.friendship;
    let d = 50;
    while (d % 7 !== { garden: 5, football: 6, books: 2, music: 4, cooking: 3, photo: 1 }[club]) d++;
    F.daily(d);
    expect(r.friendship).toBe(Math.min(100, before + 1));
    expect(F.get(m)!.memories.at(-1)!.key).toBe("mem.clubWithYou");
    expect(F.clubNights).toBeGreaterThan(0);
    expect(F.leaveClub(club).ok).toBe(true);
    expect(F.leaveClub(club).ok).toBe(false);
  }, 60_000);

  it("a story arc: told, asked, answered, and its ending a day later with the reward", () => {
    const g = town();
    const F = g.folk;
    const p = people(g).find((x) => x.age >= 20 && x.age < 60)!;
    const r = g.life.residents.find((x) => x.id === p.id)!;
    p.arc = { id: "lostcat", step: 0, choice: null, day: -1, other: 0 };
    const day = 30;
    const lines = F.chat(p.id, day, true);
    expect(lines.map((l) => l.key)).toEqual(expect.arrayContaining(["arc.lostcat.intro", "arc.lostcat.ask"]));
    expect(F.choose(p.id, "a", day).ok).toBe(true);
    expect(F.choose(p.id, "a", day).ok).toBe(false);
    expect(F.chat(p.id, day, false).map((l) => l.key)).toContain("talk.arcWait");
    const w = g.life.wallet, f0 = r.friendship;
    const end = F.chat(p.id, day + 1, true);
    expect(end[end.length - 1].key).toBe("arc.lostcat.end.a");
    expect(g.life.wallet).toBe(w + 200);
    expect(r.friendship).toBe(f0 + 6);
    expect(p.arc).toBeNull();
    expect(p.arcsDone).toContain("lostcat");
  }, 60_000);

  it("the letter arc starts a romance; the rivals arc can end a rivalry", () => {
    const g = town();
    const F = g.folk;
    const singles = people(g).filter((x) => x.age >= 20 && x.age < 60 && !x.partner);
    const [a, b, c, d] = singles;
    a.arc = { id: "letter", step: 1, choice: null, day: 1, other: b.id };
    F.choose(a.id, "a", 2);
    expect(F.chat(a.id, 3, true).at(-1)!.key).toBe("arc.letter.end.a");
    expect(a.partner).toBe(b.id);
    expect(b.partner).toBe(a.id);
    c.rival = d.id;
    d.rival = c.id;
    c.arc = { id: "rivals", step: 1, choice: null, day: 1, other: d.id };
    F.choose(c.id, "b", 2);
    expect(F.chat(c.id, 3, true).at(-1)!.key).toBe("arc.rivals.end.b");
    expect(c.rival).toBe(0);
    expect(d.rival).toBe(0);
  }, 60_000);

  it("someone unhappy at home for ten days moves away (not a friend of yours); someone new moves in", () => {
    const g = town();
    const F = g.folk;
    const [p, q] = people(g);
    const rp = g.life.residents.find((x) => x.id === p.id)!, rq = g.life.residents.find((x) => x.id === q.id)!;
    rq.friendship = 40;
    const old = rp.name, oldFriend = rq.name;
    for (const id of [p.id, q.id]) {
      const b = g.city.buildings.get(id)!;
      g.sim.happinessGrid[g.sim.cellIndex(b.x, b.z)] = 0.1;
    }
    const s = g.sim;
    const keep = s.happinessGrid.slice();
    for (let d = 40; d < 52; d++) {
      s.happinessGrid.set(keep);
      F.daily(d);
    }
    expect(rp.name === old && F.get(p.id)!.unhappy < 10).toBe(false);
    expect(F.takeNews().some((n) => n.key === "news.movedAway")).toBe(true);
    expect(rp.friendship).toBe(0);
    expect(F.get(p.id)!.memories.map((m) => m.key)).toContain("mem.newcomer");
    expect(rq.name).toBe(oldFriend);
  }, 60_000);

  it("gossip is about someone else; town events are kept to the last 30", () => {
    const g = town();
    const F = g.folk;
    const [p, q] = people(g);
    F.events = [{ day: 5, type: "wedding", a: "A", b: "B", ids: [p.id, q.id] }];
    expect(F.gossip(p.id, 6)).toBeNull();
    const other = people(g)[2];
    expect(F.gossip(other.id, 6)).toEqual({ key: "gossip.wedding", vars: { a: "A", b: "B" } });
    expect(F.gossip(other.id, 30)).toBeNull();
    for (let d = 0; d < 300; d++) F.daily(d);
    expect(F.events.length).toBeLessThanOrEqual(30);
  }, 60_000);

  it("the first save format (objects, U1) still loads", () => {
    const g = town();
    const id = g.life.residents[0].id;
    g.folk.load({ v: 1, people: [{ id, age: 40, birthday: 3, partner: 0, dating: -1, married: -1, kids: [{ name: "Aki", born: -100 }], club: "books", rival: 0, memories: [{ day: 2, key: "mem.birthday", vars: { age: 40 } }], arc: { id: "cafe", step: 1, choice: null, day: 2, other: 0 }, arcsDone: ["exam"], unhappy: 0 }], events: [{ day: 2, type: "wedding", a: "A", b: "B", ids: [] }], lastDay: 5 });
    const p = g.folk.get(id)!;
    expect(p).toMatchObject({ age: 40, birthday: 3, club: "books", kids: [{ name: "Aki", born: -100 }], arcsDone: ["exam"] });
    expect(p.memories[0]).toEqual({ day: 2, key: "mem.birthday", vars: { age: 40 } });
    expect(p.arc?.id).toBe("cafe");
    expect(g.folk.events[0].type).toBe("wedding");
  }, 60_000);

  it("survives a save (newcomer names too); damaged blocks and old saves load", () => {
    const g = town();
    const F = g.folk;
    for (let d = 1; d < 80; d++) F.daily(d);
    const r = g.life.residents[3];
    F.get(r.id)!.name = "Nami Testa";
    r.name = "Nami Testa";
    F.joinClub((["garden", "books", "cooking", "football", "music", "photo"] as const).find((c) => F.hasVenue(c))!);
    const json = g.exportText();
    const h = new Game(7);
    expect(h.importText(json).ok).toBe(true);
    expect(JSON.stringify(h.folk.save())).toBe(JSON.stringify(F.save()));
    expect(h.life.residents.find((x) => x.id === r.id)!.name).toBe("Nami Testa");
    F.load({ people: [{ id: r.id, age: "x", kids: [{ name: 5 }], memories: [{ key: "<script>" }], arc: { id: "nope" }, partner: 999999 }], clubs: ["garden", "garden", "pirates"], events: [{ type: "boom" }] });
    expect(F.get(r.id)!.age).toBe(30);
    expect(F.get(r.id)!.kids).toEqual([]);
    expect(F.get(r.id)!.memories).toEqual([]);
    expect(F.get(r.id)!.arc).toBeNull();
    expect(F.get(r.id)!.partner).toBe(0);
    expect(F.events).toEqual([]);
    const old = JSON.parse(json);
    delete old.ext.folk;
    const k = new Game(7);
    expect(k.importText(JSON.stringify(old)).ok).toBe(true);
    k.folk.update(k.clock.day);
    expect(k.folk.people.size).toBe(k.life.residents.length);
  }, 60_000);
});
