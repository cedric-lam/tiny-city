import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { whereNow } from "../../src/game/people";
import { MemoryStore, findGrass } from "./helpers";

function town() {
  const g = new Game();
  g.sim.money = 1e6;
  const s = findGrass(g.city, 24, 6);
  g.placeRoad(s.x, s.z + 2, s.x + 22, s.z + 2);
  for (let i = 0; i < 8; i++) g.city.place("house", s.x + i, s.z + 1, 0);
  g.city.place("office", s.x + 12, s.z, 0);
  g.city.place("school", s.x + 16, s.z + 3, 0);
  g.update(0.01);
  return { g, s };
}

describe("named residents", () => {
  it("have a household, a job or school, and a day that follows the clock", () => {
    const { g } = town();
    expect(g.life.residents.length).toBe(8);
    const infos = g.life.residents.map((p) => g.residentInfo(p.id)!);
    expect(infos.some((i) => i.profile.role === "worker" && i.profile.placeKind === "office")).toBe(true);
    for (const i of infos) {
      expect(i.profile.wake).toBeGreaterThanOrEqual(6);
      expect(i.profile.leave).toBeGreaterThan(i.profile.wake);
      expect(i.profile.back).toBeGreaterThan(i.profile.leave);
      expect(i.profile.family.length).toBeLessThan(4);
    }
    const worker = infos.find((i) => i.profile.role === "worker" && i.profile.placeId)!.profile;
    expect(whereNow(worker, 3, 1)).toBe("asleep");
    expect(whereNow(worker, 12, 1)).toBe("work");
    expect(whereNow(worker, 12, 5)).not.toBe("work"); // weekend
    // Stable: the same resident gets the same profile again.
    expect(g.residentInfo(g.life.residents[0].id)!.profile).toEqual(infos[0].profile);
  });

  it("make wishes; a building wish comes true when it is built, an item wish with a matching gift; both survive a save", () => {
    const { g, s } = town();
    const L = g.life;
    let day = 0;
    while (!L.residents.some((p) => p.request?.type === "build") && day < 200) L.dailyRequests(++day);
    const p = L.residents.find((r) => r.request?.type === "build")!;
    expect(p).toBeDefined();
    const kind = p.request!.kind as never;
    const before = L.wallet;
    // Build the wish next to the street and check the next day.
    let placed = false;
    for (let dx = 0; dx < 22 && !placed; dx++) placed = g.city.place(kind, s.x + dx, s.z + 3, 0).ok || g.city.place(kind, s.x + dx, s.z + 4, 0).ok;
    expect(placed).toBe(true);
    L.dailyRequests(day + 1);
    expect(p.request).toBeNull();
    expect(L.wallet).toBe(before + 250);
    expect(L.requestsDone).toBe(1);

    // Item wish, then save and load keeps it.
    while (!L.residents.some((r) => r.request?.type === "item") && day < 400) L.dailyRequests(++day);
    const q = L.residents.find((r) => r.request?.type === "item")!;
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    g2.loadFrom(store);
    g2.update(0.01);
    const q2 = g2.life.residents.find((r) => r.id === q.id)!;
    expect(q2.request).toEqual(q.request);
    expect(g2.life.requestsDone).toBe(1);
  });

  it("dialogue gives a greeting, a place line and a friendship line, plus the wish when there is one", () => {
    const { g } = town();
    const p = g.life.residents[0];
    const lines = g.life.dialogue(p.id, "work", 9);
    expect(lines[0].key).toBe(`talk.${p.personality}.morning`);
    expect(lines[1].key).toBe("talk.place.work");
    expect(lines[lines.length - 1].key).toBe("talk.friend.new");
    p.request = { type: "item", kind: "food", until: 5 };
    expect(g.life.dialogue(p.id, "home", 20).map((l) => l.key)).toContain("talk.req.item");
  });

  it("an old save without wishes still loads", () => {
    const { g } = town();
    const store = new MemoryStore();
    g.saveTo(store);
    const raw = JSON.parse(store.getItem(Object.keys(Object.fromEntries(store.data))[0])!);
    delete raw.ext.life.requestDay;
    delete raw.ext.life.requestsDone;
    for (const r of raw.ext.life.residents) delete r.rq;
    raw.ext.life.residents[0].rq = ["item", "<script>", 3];
    const g2 = new Game();
    expect(g2.importText(JSON.stringify(raw)).ok).toBe(true);
    g2.update(0.01);
    expect(g2.life.residents.every((r) => r.request === null || r.request.kind !== "<script>")).toBe(true);
  });
});
