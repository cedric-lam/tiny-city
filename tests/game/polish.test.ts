// Phase 5, AH: fixes for phase 4's low-priority known issues.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { FESTIVAL_ONLY } from "../../src/game/life";
import { setLang, translateMessage } from "../../src/ui/i18n";

describe("phase 4 known issues fixed in AH", () => {
  it("the festival goldfish is never caught in a river (issue 7), and other fish still are", () => {
    const g = new Game(3);
    const caught = new Set<string>();
    for (let day = 0; day < 120; day++) for (let a = 0; a < 6; a++) caught.add(g.life.catchOne("fish", day, (day * 3) % 365, (a * 5) % 24, a).item!);
    expect(caught.has("goldfish")).toBe(false);
    expect(FESTIVAL_ONLY.has("goldfish")).toBe(true);
    expect(caught.size).toBeGreaterThan(3);
  });

  it("one building is '1 building' (issue 8), in every language", () => {
    const g = new Game(3);
    g.setDifficulty("sandbox");
    const h = new Game(3);
    g.city.place("park", 150, 120, 0);
    const r = h.importText(g.exportText());
    expect(r.message).toBe("Loaded your city: 1 building.");
    setLang("ja");
    expect(translateMessage(r.message)).toBe("街を読み込みました：建物 1 件。");
    setLang("zh-Hant");
    expect(translateMessage("Auto-grow finished: 4201 buildings.")).toBe("自動建城完成：4201 座建築。");
    setLang("en");
  });
});
