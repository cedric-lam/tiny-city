import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { radioLines } from "../../src/game/radio";
import { STRINGS } from "../../src/ui/i18n";
import { CHAPTERS } from "../../src/game/story";
import { MemoryStore, findGrass } from "./helpers";

function town() {
  const g = new Game();
  g.sim.money = 1e6;
  const s = findGrass(g.city, 20, 6);
  g.placeRoad(s.x, s.z + 3, s.x + 18, s.z + 3);
  return { g, s };
}

describe("story, noticeboard and mail", () => {
  it("chapter one completes when the house and five homes exist, pays and sends a letter", () => {
    const { g, s } = town();
    g.update(0.01);
    expect(g.story.mail.length).toBe(1); // welcome letter
    expect(g.story.chapter).toBe(0);
    g.city.place("myhouse", s.x, s.z + 1, 0);
    for (let i = 0; i < 5; i++) g.city.place("house", s.x + 3 + i, s.z + 2, 0);
    const money = g.sim.money;
    g.update(0.01);
    expect(g.story.chapter).toBe(1);
    expect(g.sim.money).toBe(money + CHAPTERS[0].reward);
    expect(g.story.mail.at(-1)?.key).toBe("story.arrival.done");
    expect(g.story.takeNews()[0].key).toBe("story.chapterDone");
  });

  it("noticeboard jobs count only what happens after accepting them", () => {
    const { g, s } = town();
    g.update(0.01);
    expect(g.story.board.length).toBe(3);
    // Force a known quest: plant trees.
    g.story.board[0] = { ...g.story.board[0], type: "trees", target: 2, reward: 120 };
    g.placeTree(s.x, s.z);
    expect(g.story.accept(g.story.board[0].id).ok).toBe(true);
    expect(g.story.questProgress(g.story.active[0])).toBe(0);
    g.placeTree(s.x + 1, s.z);
    g.placeTree(s.x + 2, s.z);
    const w = g.life.wallet;
    g.update(0.01);
    expect(g.story.active.length).toBe(0);
    expect(g.life.wallet).toBe(w + 120);
    expect(g.story.questsDone).toBe(1);
  });

  it("friendship letters, stamps and treats; everything survives a save; old saves get no letter flood", () => {
    const { g, s } = town();
    g.city.place("house", s.x + 4, s.z + 2, 0);
    g.update(0.01);
    const p = g.life.residents[0];
    p.friendship = 55;
    g.update(0.01);
    expect(g.story.mail.filter((m) => m.key.startsWith("arc.")).length).toBe(2);
    expect(g.story.stamp(3)).toBe(true);
    expect(g.story.stamp(3)).toBe(false);
    g.story.treat("takoyaki");
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    g2.loadFrom(store);
    expect(g2.story.stamps).toEqual([3]);
    expect(g2.story.treats).toEqual(["takoyaki"]);
    expect(g2.story.mail.length).toBe(g.story.mail.length);
    const raw = JSON.parse([...store.data.values()][0]);
    delete raw.ext.story;
    const g3 = new Game();
    g3.importText(JSON.stringify(raw));
    g3.update(0.01);
    expect(g3.story.mail.filter((m) => m.key.startsWith("arc.")).length).toBe(0);
  });

  it("radio lines and every story key exist in all three languages", () => {
    const { g } = town();
    g.update(0.01);
    const lines = radioLines(g);
    expect(lines.length).toBeGreaterThan(3);
    const keys = Object.keys(STRINGS);
    for (const l of lines) expect(keys).toContain(l.key);
    for (const c of CHAPTERS) for (const part of ["title", "intro", "done"]) expect(keys).toContain(`story.${c.id}.${part}`);
    for (const p of ["cheerful", "calm", "sporty", "bookish", "artsy", "foodie"]) for (const th of [20, 50, 80]) expect(keys).toContain(`arc.${p}.${th}`);
  });
});
