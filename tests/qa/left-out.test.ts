import { expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { packBuildings } from "../../src/game/save";
import { setLang, translateMessage } from "../../src/ui/i18n";
it("a file with off-map or overlapping buildings loads the rest and says how many were left out", () => {
  const d = JSON.parse(new Game().exportText());
  d.packed = packBuildings([["house", 140, 100, 0, 0], ["house", 140, 100, 0, 1], ["house", 300, 300, 0, 0]]);
  const h = new Game();
  const r = h.importText(JSON.stringify(d));
  expect(r.message).toBe("Loaded your city: 1 buildings. 2 could not be placed (damaged or overlapping) and were left out.");
  setLang("ja");
  expect(translateMessage(r.message)).toMatch(/2 件は置けなかった/);
  setLang("en");
});
