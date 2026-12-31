import { describe, expect, it } from "vitest";
import { PLAIN, badgeText, chooseIcon } from "../../src/ui/icons";

// Node's fs, loaded at run time (the project's type settings are for the browser).
const fsName = "node:fs";
const { readFileSync, readdirSync } = (await import(/* @vite-ignore */ fsName)) as { readFileSync(p: string, enc: string): string; readdirSync(p: string): string[] };

// Characters in the WGL4 set (on every Windows, macOS and Linux text font) plus Latin-1.
const WGL4 = new Set([..."¤☻☺♦√○◊♥×≡♪□■?•▲►▼◄●◘◙◦▪▫▬←↑→↓↔↕"]);

describe("icons without an emoji font (phase 4, L4)", () => {
  it("every plain stand-in is a WGL4 or Latin-1 character", () => {
    for (const [emoji, plain] of Object.entries(PLAIN)) expect(WGL4.has(plain), `${emoji} -> ${plain}`).toBe(true);
  });

  it("every inline icon() call in the UI has a plain stand-in", () => {
    const dir = "src/ui";
    const files = [...readdirSync(dir).map((f: string) => `${dir}/${f}`), "src/main.ts"].filter((f) => f.endsWith(".ts"));
    const used = new Set<string>();
    for (const f of files) for (const m of readFileSync(f, "utf8").matchAll(/icon\((?:[^"()]*\? )?"([^"]+)"(?: : "([^"]+)")?\)/g)) for (const ch of [m[1], m[2]]) if (ch) used.add(ch);
    expect(used.size).toBeGreaterThan(10);
    for (const ch of used) expect(PLAIN[ch], ch).toBeDefined();
  });

  it("auto uses the emoji only where it can be drawn; letters never does", () => {
    expect(chooseIcon("💰", "auto", () => true)).toBe("💰");
    expect(chooseIcon("💰", "auto", () => false)).toBe("¤");
    expect(chooseIcon("💰", "letters", () => true)).toBe("¤");
    expect(chooseIcon("💰", "emoji", () => false)).toBe("💰");
    // Where even the plain character is missing, ASCII.
    expect(chooseIcon("☺", "auto", () => false)).toBe(":)");
    expect(chooseIcon("👥", "auto", (c) => c !== "👥")).toBe("☻");
    expect(chooseIcon("👥", "auto", () => false)).toBe("#");
  });

  it("letter badges come from the button label in every language", () => {
    expect(badgeText("Road")).toBe("Ro");
    expect(badgeText("Zone homes")).toBe("ZH");
    expect(badgeText("Internet hub")).toBe("IH");
    expect(badgeText("道路")).toBe("道");
    expect(badgeText("フェリー乗り場")).toBe("フ");
    expect(badgeText("")).toBe("?");
  });
});

describe("emoji in translated labels", () => {
  it("are kept with emoji on, and dropped or made plain with letters", async () => {
    const m = await import("../../src/ui/icons");
    m.setIconStyle("letters");
    expect(m.plainText("🔊 Sound")).toBe("Sound");
    expect(m.plainText("💰 100")).toBe("¤ 100");
    expect(m.plainText("Road")).toBe("Road");
    m.setIconStyle("emoji");
    expect(m.plainText("🔊 Sound")).toBe("🔊 Sound");
    m.setIconStyle("auto");
  });
});
