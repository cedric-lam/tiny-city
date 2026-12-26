import { describe, expect, it } from "vitest";
import { parseBlueprint } from "../../src/game/blueprint";
import { CATALOG } from "../../src/game/catalog";
import { Game } from "../../src/game/game";
import { isOpen } from "../../src/game/hours";
import { KIT_IDS, SHORE_KITS, kit, type KitId } from "../../src/game/kits";
import { Tile, isWater } from "../../src/game/terrain";

/** Top-left of a w x d all-grass area with no buildings, roads or paths (trees allowed). */
function site(g: Game, w: number, d: number, _shore: boolean): { x: number; z: number } | null {
  const c = g.city;
  for (let z = 4; z < c.size - d - 4; z++)
    for (let x = 4; x < c.size - w - 4; x++) {
      let ok = true;
      for (let dz = 0; dz < d && ok; dz++) {
        for (let dx = 0; dx < w && ok; dx++) ok = c.tile(x + dx, z + dz) === Tile.Grass && !c.buildingAt(x + dx, z + dz) && !c.isRoad(x + dx, z + dz) && !c.ways[c.index(x + dx, z + dz)];
      }
      if (ok) return { x, z };
    }
  return null;
}

describe("district kits (phase 4, N2)", () => {
  it("there are ten, each a valid blueprint with buildings, roads and its own name", () => {
    expect(KIT_IDS.length).toBe(10);
    for (const id of KIT_IDS) {
      const bp = kit(id);
      expect(parseBlueprint(JSON.stringify(bp)).ok, id).toBe(true);
      expect(bp.buildings.length, id).toBeGreaterThan(3);
      expect(bp.roads.length, id).toBeGreaterThan(5);
    }
    // A fresh copy each time.
    const a = kit("parkland");
    a.buildings.length = 0;
    expect(kit("parkland").buildings.length).toBeGreaterThan(0);
  });

  it("every kit pastes whole on open land (shore kits on a shore) with one undo step", () => {
    const g = new Game();
    g.setDifficulty("sandbox");
    for (const id of KIT_IDS as KitId[]) {
      const bp = kit(id);
      const shore = SHORE_KITS.has(id);
      // Shore kits: a site with room for a two-tile canal along its east edge, dug first (as a player could).
      const at = site(g, bp.w + (shore ? 2 : 0), bp.d, false);
      expect(at, `site for ${id}`).not.toBeNull();
      if (shore) {
        expect(g.terraformArea("dig", at!.x + bp.w, at!.z - 1, at!.x + bp.w + 1, at!.z + bp.d).ok, `canal for ${id}`).toBe(true);
        expect(isWater(g.city.tile(at!.x + bp.w, at!.z + 3))).toBe(true);
      }
      const before = g.city.buildings.size;
      const check = g.checkPaste(bp, at!.x, at!.z);
      expect(check.ok, `${id}: ${check.message}`).toBe(true);
      expect(g.pasteBlueprint(bp, at!.x, at!.z).ok, id).toBe(true);
      expect(g.city.buildings.size - before, id).toBe(bp.buildings.length);
    }
    const n = g.city.buildings.size;
    g.undo();
    expect(g.city.buildings.size).toBeLessThan(n);
  });

  it("the new landmarks: a shrine adds park calm, a night market opens in the evening", () => {
    expect(CATALOG.shrine.service?.type).toBe("parks");
    expect(isOpen("nightmarket", 20, 2)).toBe(true);
    expect(isOpen("nightmarket", 12, 2)).toBe(false);
  });
});
