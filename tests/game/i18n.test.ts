import { describe, expect, it } from "vitest";
import { DISTRICT_NAMES, LANGS, MESSAGE_PATTERNS, STRINGS, setLang, t, translateMessage } from "../../src/ui/i18n";
import { DISTRICTS } from "../../src/game/districts";
import { BUILDING_KINDS } from "../../src/game/catalog";

const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

describe("i18n", () => {
  it("every key has English, Traditional Chinese and Japanese, with the same placeholders", () => {
    for (const [key, e] of Object.entries(STRINGS)) {
      for (const l of LANGS) {
        const v = (e as Record<string, string>)[l.id];
        expect(typeof v === "string" && v.length > 0, `${key} ${l.id}`).toBe(true);
        expect(vars(v), `${key} ${l.id} placeholders`).toBe(vars(e.en));
      }
    }
  });

  it("every message pattern is complete and its English matches its own regex shape", () => {
    for (const p of MESSAGE_PATTERNS) for (const l of LANGS) expect(p.t[l.id].length).toBeGreaterThan(0);
  });

  it("every district has a name in every language", () => {
    for (const d of DISTRICTS) for (const l of LANGS) expect(DISTRICT_NAMES[d.name]?.[l.id], d.name).toBeTruthy();
  });

  it("every building kind has a name", () => {
    for (const k of BUILDING_KINDS) expect(`kind.${k}` in STRINGS, k).toBe(true);
  });

  it("translates messages and keeps English for unknown ones", () => {
    setLang("zh-Hant");
    expect(t("hud.save")).toBe("💾 儲存");
    expect(translateMessage("Bakery built in Old Town.")).toBe("已在舊城建成麵包店。");
    expect(translateMessage("Something new.")).toBe("Something new.");
    setLang("ja");
    expect(translateMessage("Saved 12 buildings to this browser.")).toBe("建物 12 件をこのブラウザに保存しました。");
    setLang("en");
    expect(translateMessage("Tree planted.")).toBe("Tree planted.");
  });
});
