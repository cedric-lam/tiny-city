import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS } from "../../src/game/activities";
import { eventsOn } from "../../src/game/calendar";
import { Game } from "../../src/game/game";
import { MemoryStore, findGrass } from "./helpers";

function town() {
  const g = new Game();
  g.sim.money = 1e6;
  const s = findGrass(g.city, 30, 10);
  g.placeRoad(s.x, s.z + 4, s.x + 28, s.z + 4);
  expect(g.city.place("myhouse", s.x + 2, s.z + 2, 0).ok).toBe(true);
  for (let i = 0; i < 6; i++) g.city.place("house", s.x + 6 + i, s.z + 3, 0);
  g.city.place("bakery", s.x + 14, s.z + 5, 2);
  g.city.place("office", s.x + 18, s.z + 5, 2);
  g.city.place("park", s.x + 22, s.z + 5, 2);
  // An ordinary day (no festival stalls), a weekday.
  let d = 0;
  while (eventsOn(d).some((e) => e.stalls) || d % 7 >= 5) d++;
  g.clock.setDayOfYear(d);
  g.update(0.01);
  return { g, s };
}

describe("player", () => {
  it("starts in front of the house, walks on roads and grass, and is stopped by buildings", () => {
    const { g, s } = town();
    const p = g.player;
    p.enter(0, 0);
    expect(p.active).toBe(true);
    expect(p.walkable(p.x, p.z)).toBe(true);
    // Walk east along the road.
    p.x = s.x + 1.5;
    p.z = s.z + 4.5;
    for (let i = 0; i < 40; i++) p.move(1, 0, 0.05);
    expect(p.x).toBeGreaterThan(s.x + 5);
    expect(p.walked).toBeGreaterThan(3);
    // Walk north into the row of houses: blocked.
    p.x = s.x + 8.5;
    p.z = s.z + 4.5;
    for (let i = 0; i < 40; i++) p.move(0, -1, 0.05);
    expect(p.z).toBeGreaterThan(s.z + 4);
    // Saved and loaded.
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    g2.loadFrom(store);
    expect(g2.player.placed).toBe(true);
    expect(g2.player.x).toBeCloseTo(p.x, 2);
    expect(g2.player.active).toBe(false);
  });
});

describe("activities", () => {
  it("litter, treasure and animals are placed around home each day and can be done once", () => {
    const { g } = town();
    const A = g.activities;
    g.player.enter(0, 0);
    const litter = A.spots.filter((s) => s.kind === "litter");
    expect(litter.length).toBeGreaterThan(0);
    const l = litter[0];
    g.player.x = l.x;
    g.player.z = l.z;
    expect(A.actionAt(l.x, l.z, 12, g.clock.day)?.type).toBe("litter");
    expect(g.interact().ok).toBe(true);
    expect(A.scrap).toBe(1);
    expect(A.spots.filter((x) => x.done).length).toBe(1);
    const t = A.spots.find((s) => s.kind === "treasure");
    if (t) {
      expect(A.treasureHint(t.x + 1, t.z)).toBe("hot");
      const before = g.life.wallet + Object.values(g.life.inventory).reduce((a, b) => a + b, 0);
      g.player.x = t.x;
      g.player.z = t.z;
      expect(g.interact().ok).toBe(true);
      expect(g.life.wallet + Object.values(g.life.inventory).reduce((a, b) => a + b, 0)).toBeGreaterThan(before);
    }
  });

  it("deliveries, photos, gardening, cooking and crafting", () => {
    const { g, s } = town();
    const A = g.activities;
    g.player.enter(0, 0);
    A.spots = []; // keep litter and animals out of the way
    // Delivery from the bakery to a resident's home.
    g.player.x = s.x + 15;
    g.player.z = s.z + 4.6;
    const start = g.interact();
    expect(start.message).toMatch(/Delivery for/);
    const home = g.city.buildings.get(A.delivery!.to)!;
    g.player.x = home.x + 0.5;
    g.player.z = home.z + home.d + 0.4;
    const wallet = g.life.wallet;
    expect(g.interact().message).toMatch(/Delivered/);
    expect(g.life.wallet).toBe(wallet + 150);
    // Photo of the park.
    g.player.x = s.x + 23;
    g.player.z = s.z + 4.6;
    expect(g.interact().message).toMatch(/Photo taken/);
    expect(A.photos.length).toBe(1);
    // Garden: plant, water, wait 12 hours, harvest.
    const [gx, gz] = A.gardenTile()!;
    g.player.x = gx + 0.5;
    g.player.z = gz + 0.5;
    g.clock.setHour(8);
    expect(g.interact().message).toMatch(/planted/);
    expect(g.interact().message).toMatch(/Watered/);
    expect(g.interact().ok).toBe(false);
    g.clock.setHour(21);
    expect(g.interact().message).toMatch(/Harvested/);
    expect(g.life.inventory.turnip).toBe(3);
    // Cook a bento (turnip + dango) and craft a planter from scrap.
    g.life.give("dango");
    expect(A.make("bento").ok).toBe(true);
    expect(g.life.inventory.bento).toBe(1);
    expect(A.make("planter").ok).toBe(false);
    A.scrap = 3;
    expect(A.make("planter").ok).toBe(true);
    expect(A.scrap).toBe(0);
  });

  it("a career's workplace offers a shift first, pays the career rate and counts towards the level (phase 4, T)", () => {
    const { g, s } = town();
    const A = g.activities;
    g.player.enter(0, 0);
    A.spots = [];
    g.clock.setHour(10);
    g.economy.chooseCareer("office");
    g.player.x = s.x + 19;
    g.player.z = s.z + 4.6;
    expect(g.interact().message).toMatch(/Shift started/);
    const w = g.life.wallet;
    g.setClockSpeed(3);
    for (let i = 0; i < 400 && A.shift; i++) g.update(0.05);
    expect(A.shift).toBeNull();
    expect(g.life.wallet - w).toBeGreaterThanOrEqual(g.economy.shiftPay("office", 400));
    expect(g.economy.shiftPay("office", 400)).toBeGreaterThan(400);
    expect(g.economy.shifts.office).toBe(1);
  });

  it("job shifts pay after an in-game hour nearby; achievements unlock once and survive a save", () => {
    const { g, s } = town();
    const A = g.activities;
    g.player.enter(0, 0);
    A.spots = [];
    g.clock.setHour(10);
    g.player.x = s.x + 19;
    g.player.z = s.z + 4.6;
    expect(g.interact().message).toMatch(/Shift started/);
    const w = g.life.wallet;
    g.setClockSpeed(3);
    for (let i = 0; i < 400 && A.shift; i++) g.update(0.05);
    expect(A.shift).toBeNull();
    expect(g.life.wallet).toBeGreaterThanOrEqual(w + 400);
    expect(A.stats.shifts).toBe(1);
    // Walk 50 tiles: first achievement.
    g.player.walked = 60;
    g.update(0.01);
    expect(A.unlocked.firstSteps).toBeDefined();
    expect(A.takeNews()).toContain("firstSteps");
    expect(A.takeNews()).toEqual([]);
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    g2.loadFrom(store);
    expect(g2.activities.unlocked.firstSteps).toBeDefined();
    expect(g2.activities.stats.shifts).toBe(1);
    expect(ACHIEVEMENTS.length).toBeGreaterThan(10);
  });

  it("wildlife log and adopting a pet", () => {
    const { g } = town();
    const A = g.activities;
    expect(A.adopt("cat").ok).toBe(false);
    A.seen.cat = 3;
    expect(A.adopt("cat").ok).toBe(true);
    expect(A.pet).toBe("cat");
    expect(A.adopt("duck").ok).toBe(false);
  });

  it("a damaged activities block loads as defaults", () => {
    const { g } = town();
    const store = new MemoryStore();
    g.saveTo(store);
    const raw = JSON.parse([...store.data.values()][0]);
    raw.ext.activities = { stats: { litter: "lots" }, photos: [{ kind: "rocket" }], pet: "dragon", garden: { planted: "x" } };
    const g2 = new Game();
    expect(g2.importText(JSON.stringify(raw)).ok).toBe(true);
    expect(g2.activities.stats.litter).toBe(0);
    expect(g2.activities.photos).toEqual([]);
    expect(g2.activities.pet).toBeNull();
    expect(g2.activities.garden).toBeNull();
  });
});

describe("home interior", () => {
  it("lays out placed furniture, moves and turns it, keeps it in the save, and friends visit", () => {
    const { g } = town();
    const A = g.activities;
    g.life.home = ["sofa", "lamp", "tv"];
    const items = A.syncRoom();
    expect(items.length).toBe(3);
    expect(new Set(items.map((p) => `${p.x},${p.y}`)).size).toBe(3);
    expect(A.moveFurniture(0, 3, 2)).toBe(true);
    expect(A.moveFurniture(0, 99, 0)).toBe(false);
    A.rotateFurniture(0);
    // Moving onto another piece swaps them.
    A.moveFurniture(1, 3, 2);
    expect(A.room[1]).toMatchObject({ x: 3, y: 2 });
    expect(A.room[0]).not.toMatchObject({ x: 3, y: 2 });
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    g2.loadFrom(store);
    expect(g2.activities.room).toEqual(A.room);
    // Visitors: none without friends; a friend comes some evenings.
    expect(A.visitor(0, 19)).toBeNull();
    for (const r of g.life.residents) r.friendship = 30;
    let day = 0;
    while (A.visitor(day, 19) === null && day < 50) day++;
    expect(A.visitor(day, 19)).not.toBeNull();
    expect(A.visitor(day, 10)).toBeNull();
    expect(A.welcome(day, 19).ok).toBe(true);
    expect(A.welcome(day, 19).ok).toBe(false);
  });
});

describe("festival stalls", () => {
  it("appear around parks on stall days, sell treats and run games, and count photos", () => {
    const { g, s } = town();
    const A = g.activities;
    g.update(0.01);
    expect(A.stalls.length).toBe(0); // ordinary day
    g.jumpToEvent("hanami");
    g.update(0.01);
    expect(A.stalls.length).toBeGreaterThan(0);
    expect(A.stalls.some((x) => x.kind === "photo")).toBe(true);
    g.player.enter(0, 0);
    A.spots = [];
    const food = A.stalls.find((x) => x.kind === "food") ?? A.stalls.find((x) => x.kind === "game")!;
    g.player.x = food.x;
    g.player.z = food.z;
    const w = g.life.wallet;
    const r = g.interact();
    expect(r.ok).toBe(true);
    expect(g.life.wallet).toBeLessThan(w);
    const photo = A.stalls.find((x) => x.kind === "photo")!;
    g.player.x = photo.x;
    g.player.z = photo.z;
    expect(g.interact().message).toBe("Festival photo taken.");
    expect(A.photos.at(-1)?.event).toBe("hanami");
    void s;
  });
});
