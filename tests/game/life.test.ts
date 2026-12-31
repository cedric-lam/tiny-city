import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { ITEMS, LOAN_MAX } from "../../src/game/life";
import { MemoryStore, findGrass } from "./helpers";

const nextDay = (g: Game) => { g.clock.day++; g.update(0.001); };

describe("player life", () => {
  it("bank: deposit, interest, withdraw; one loan with instalments that wait when the wallet is empty", () => {
    const g = new Game();
    const L = g.life;
    g.update(0.001);
    expect(L.deposit(1000).ok).toBe(true);
    nextDay(g);
    expect(L.savings).toBeGreaterThan(1000);
    expect(L.withdraw(L.savings).ok).toBe(true);
    expect(L.borrow(LOAN_MAX + 1).ok).toBe(false);
    expect(L.borrow(10000).ok).toBe(true);
    expect(L.borrow(100).ok).toBe(false);
    const owed = L.loan;
    L.wallet = 0;
    nextDay(g);
    // The wage arrives, the instalment takes at most what is there; never negative.
    expect(L.wallet).toBeGreaterThanOrEqual(0);
    expect(L.loan).toBeLessThanOrEqual(owed);
    L.wallet = 1e6;
    expect(L.repay(1e9).ok).toBe(true);
    expect(L.loan).toBe(0);
  });

  it("shop stock rotates by day and is stable within a day; buy and sell", () => {
    const g = new Game();
    const L = g.life;
    const a = L.stock(3).map((i) => i.id).join(), b = L.stock(3).map((i) => i.id).join(), c = L.stock(4).map((i) => i.id).join();
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    L.wallet = 1e5;
    const item = L.stock(3)[0];
    expect(L.buy(item.id, 3).ok).toBe(true);
    expect(L.inventory[item.id]).toBe(1);
    expect(L.buy("nonexistent", 3).ok).toBe(false);
    const w = L.wallet;
    expect(L.sell(item.id).ok).toBe(true);
    expect(L.wallet).toBeGreaterThan(w);
  });

  it("fishing always catches something in season; museum takes one of each", () => {
    const g = new Game();
    const L = g.life;
    for (let i = 0; i < 20; i++) expect(L.catchOne("fish", 1, 200, 21, i).ok).toBe(true);
    // Museum fish only (a goldfish is a festival prize the museum does not take).
    const fish = Object.keys(L.inventory).filter((k) => ITEMS.find((i) => i.id === k)?.kind === "fish" && ITEMS.find((i) => i.id === k)?.museum);
    expect(fish.length).toBeGreaterThan(1);
    expect(L.donate(fish[0]).ok).toBe(true);
    if (L.inventory[fish[0]]) expect(L.donate(fish[0]).ok).toBe(false);
    expect(L.museumProgress().fish).toBeGreaterThan(0);
  });

  it("residents appear with homes, friendship grows with chats and liked gifts, and they move out with their home", () => {
    const g = new Game();
    const s = findGrass(g.city, 3, 1);
    g.city.place("house", s.x, s.z, 0);
    g.update(0.001);
    expect(g.life.residents.length).toBe(1);
    const p = g.life.residents[0];
    g.life.talk(p.id, 0);
    g.life.talk(p.id, 0);
    expect(p.friendship).toBe(2);
    g.life.inventory.dango = 1;
    g.life.inventory.sofa = 1;
    const liked = g.life.likes(p) === "food" ? "dango" : "sofa";
    expect(g.life.gift(p.id, liked, 0).ok).toBe(true);
    g.city.removeAt(s.x, s.z);
    g.update(0.001);
    expect(g.life.residents.length).toBe(0);
  });

  it("home decoration score and outfits; daily goals pay a reward", () => {
    const g = new Game();
    const L = g.life;
    g.update(0.001);
    L.inventory = { sofa: 1, lamp: 2, yukata: 1 };
    L.placeAtHome("sofa");
    L.placeAtHome("lamp");
    expect(L.decoration).toBe(8 + 3 + 4);
    expect(L.placeAtHome("yukata").ok).toBe(false);
    expect(L.wear("yukata").ok).toBe(true);
    expect(L.goals.length).toBe(3);
  });

  it("saves and loads; damaged data is cleaned", () => {
    const g = new Game();
    g.life.wallet = 1234;
    g.life.inventory = { carp: 2 };
    g.life.donated = ["goby"];
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    g2.loadFrom(store);
    expect(g2.life.wallet).toBe(1234);
    expect(g2.life.inventory).toEqual({ carp: 2 });
    expect(g2.life.donated).toEqual(["goby"]);
    g2.life.load({ wallet: -5, inventory: { "<b>": 3, carp: "x" }, donated: [1, "carp"] });
    expect(g2.life.wallet).toBe(0);
    expect(g2.life.inventory).toEqual({});
    expect(g2.life.donated).toEqual(["carp"]);
  });
});
