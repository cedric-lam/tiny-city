// Phase 4, U2: floors, rooms and their bonuses, garden beds, furniture on floors, the home and garden contest.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { CONTEST_DAY, CONTEST_EVERY, FLOOR_PRICES, PRIZES, ROOMS } from "../../src/game/homeplan";
import { findGrass } from "./helpers";

/** A town with your house and a few neighbours. */
function home(): Game {
  const g = new Game();
  g.sim.money = 1e6;
  const s = findGrass(g.city, 30, 10);
  g.placeRoad(s.x, s.z + 4, s.x + 28, s.z + 4);
  expect(g.city.place("myhouse", s.x + 2, s.z + 2, 0).ok).toBe(true);
  for (let i = 0; i < 6; i++) g.city.place("house", s.x + 8 + i, s.z + 3, 0);
  g.update(0.01);
  g.life.wallet = 100000;
  return g;
}

describe("home expansion (phase 4, U2)", () => {
  it("floors need a bigger house and money; rooms need free slots and are unique; taking one out refunds half", () => {
    const g = home();
    const H = g.homeplan, L = g.life;
    expect(H.addFloor().message).toMatch(/^Expand your house to level 2/);
    g.city.myHouseLevel = 2;
    L.wallet = FLOOR_PRICES[1] - 1;
    expect(H.addFloor().ok).toBe(false);
    L.wallet = 100000;
    expect(H.addFloor().ok).toBe(true);
    expect(H.floors).toBe(2);
    expect(H.addFloor().message).toMatch(/level 3/);
    expect(H.addRoom(0, "kitchen").ok).toBe(true);
    expect(H.addRoom(1, "kitchen").message).toBe("You already have that room.");
    expect(H.addRoom(0, "bath").ok).toBe(true);
    expect(H.addRoom(0, "study").message).toMatch(/^That floor is full/);
    expect(H.addRoom(2, "study").ok).toBe(false);
    expect(H.addRoom(1, "study").ok).toBe(true);
    const w = L.wallet;
    expect(H.removeRoom(0, 1).ok).toBe(true);
    expect(L.wallet).toBe(w + ROOMS.bath.price / 2);
    expect(H.has("bath")).toBe(false);
  });

  it("a kitchen makes two of each dish; a workshop saves scrap and unlocks its recipes; a study raises shift pay", () => {
    const g = home();
    const H = g.homeplan, A = g.activities, L = g.life;
    L.give("turnip", 4);
    expect(A.make("onigiri").ok).toBe(true);
    expect(L.inventory.onigiri).toBe(1);
    H.addRoom(0, "kitchen");
    A.make("onigiri");
    expect(L.inventory.onigiri).toBe(3);
    A.scrap = 4;
    expect(A.make("stool").message).toMatch(/workshop/);
    H.addRoom(0, "workshop");
    expect(A.make("stool").ok).toBe(true);
    expect(A.scrap).toBe(1);
    expect(L.inventory.stool).toBe(1);
    const base = A.shiftPay("office", 400);
    g.homeplan.reset();
    g.homeplan.floors = 2;
    g.homeplan.rooms = [[], ["study"]];
    expect(A.shiftPay("office", 400)).toBe(Math.round(base * 1.15));
    // Workshop furniture is never in the shop.
    for (let d = 0; d < 60; d++) expect(L.stock(d).some((i) => ["stool", "shelf", "kite"].includes(i.id))).toBe(false);
  });

  it("a tea room brings friends round more often and makes visits count more", () => {
    const g = home();
    const A = g.activities;
    for (const r of g.life.residents) r.friendship = 30;
    const count = () => Array.from({ length: 200 }, (_, d) => A.visitor(d, 19)).filter((v) => v !== null).length;
    const before = count();
    g.homeplan.addRoom(0, "tearoom");
    const after = count();
    expect(after).toBeGreaterThan(before);
    let d = 0;
    while (A.visitor(d, 19) === null) d++;
    const id = A.visitor(d, 19)!;
    const r = g.life.residents.find((x) => x.id === id)!;
    const f = r.friendship;
    expect(A.welcome(d, 19).ok).toBe(true);
    expect(r.friendship).toBeGreaterThanOrEqual(f + 6);
  });

  it("garden beds multiply the harvest", () => {
    const g = home();
    const A = g.activities, H = g.homeplan;
    expect(H.addBed().ok).toBe(true);
    expect(H.addBed().ok).toBe(true);
    expect(H.addBed().ok).toBe(false);
    const [gx, gz] = A.gardenTile()!;
    g.player.enter(0, 0);
    A.spots = [];
    g.player.x = gx + 0.5;
    g.player.z = gz + 0.5;
    g.clock.setHour(8);
    g.interact();
    g.interact();
    g.clock.setHour(21);
    expect(g.interact().message).toBe("Harvested 9 turnips!");
  });

  it("furniture lives on a floor: it moves between floors and only bumps into pieces on its own floor", () => {
    const g = home();
    const A = g.activities, L = g.life, H = g.homeplan;
    g.city.myHouseLevel = 2;
    H.addFloor();
    L.home.push("sofa", "lamp");
    let items = A.syncRoom();
    expect(items.map((p) => p.f)).toEqual([0, 0]);
    expect(A.setFloor(1, 1)).toBe(true);
    items = A.syncRoom();
    expect(items[1].f).toBe(1);
    expect(A.moveFurniture(1, items[0].x, items[0].y)).toBe(true);
    items = A.syncRoom();
    expect(items[0].f).toBe(0);
    expect(items[1]).toMatchObject({ f: 1, x: items[0].x, y: items[0].y });
    const json = g.exportText();
    const h = new Game();
    expect(h.importText(json).ok).toBe(true);
    expect(h.activities.syncRoom()[1].f).toBe(1);
    expect(h.homeplan.floors).toBe(2);
  });

  it("the monthly contest scores your home against four neighbours and pays a prize", () => {
    const g = home();
    const H = g.homeplan, L = g.life;
    const s0 = H.score().total;
    H.addRoom(0, "music");
    expect(H.score().rooms).toBe(ROOMS.music.comfort);
    expect(H.score().total).toBe(s0 + ROOMS.music.comfort);
    expect(H.nextContest(0)).toBe(CONTEST_DAY);
    expect(H.nextContest(CONTEST_DAY + 1)).toBe(CONTEST_DAY + CONTEST_EVERY);
    // A lavish home wins.
    L.home.push(...Array(20).fill("bonsai"));
    const w = L.wallet;
    H.update(0);
    H.update(CONTEST_DAY);
    expect(H.results.length).toBe(1);
    expect(H.results[0].rank).toBe(1);
    expect(L.wallet).toBe(w + PRIZES[0]);
    expect(H.wins).toBe(1);
    expect(H.takeNews()[0].key).toBe("news.contestWon");
    // A bare home on a later contest does worse.
    L.home.length = 0;
    H.rooms = [[]];
    H.update(CONTEST_DAY + CONTEST_EVERY * 6);
    expect(H.results.at(-1)!.rank).toBeGreaterThan(1);
    expect(H.results.at(-1)!.board.length).toBe(5);
  });

  it("saves and loads; damaged blocks and old saves load as a plain one-floor home", () => {
    const g = home();
    const H = g.homeplan;
    g.city.myHouseLevel = 3;
    H.addFloor();
    H.addFloor();
    H.addRoom(2, "tearoom");
    H.addBed();
    const snap = JSON.stringify(H.save());
    H.load(JSON.parse(snap));
    expect(JSON.stringify(H.save())).toBe(snap);
    H.load({ floors: 9, rooms: [["kitchen", "kitchen", "pool"], "x"], beds: -2, results: [{ rank: "a" }] });
    expect(H.floors).toBe(3);
    expect(H.rooms[0]).toEqual(["kitchen"]);
    expect(H.beds).toBe(1);
    expect(H.results[0].rank).toBe(5);
    const old = JSON.parse(g.exportText());
    delete old.ext.homeplan;
    for (const r of old.ext.activities.room ?? []) delete r.f;
    const k = new Game();
    expect(k.importText(JSON.stringify(old)).ok).toBe(true);
    expect(k.homeplan.floors).toBe(1);
  });
});
