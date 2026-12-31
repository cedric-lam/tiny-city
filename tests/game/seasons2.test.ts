// Phase 5, AD: seasonal art and atmosphere 2. The calendar's new look fields, the rainy season's weather, the
// season news, the seasonal grading of the light, the photo frames and the seasonal decorations.
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  BLOSSOM_WEEKS, Calendar, LEAF_FALL, RAINY_SEASON, SEASON_NEWS, dayOfYearOf, isBlossomTime, isLeafFall, isRainySeason, weatherOn,
} from "../../src/game/calendar";
import { Game } from "../../src/game/game";
import { seasonGrade, lightAt, type Light } from "../../src/render/anime/atmosphere";
import { DecorLayer, LANTERN_EVENTS, SHOPFRONT_COLOURS } from "../../src/render/decor-layer";
import { FESTIVAL_FRAME_EVENTS, FRAME_KINDS, drawFrame, frameFor, type FrameCtx } from "../../src/ui/photo-frames";

const KEYS = ["skyTop", "skyHorizon", "cloud", "cloudShade", "fog", "sun", "hemiSky", "hemiGround"] as const;
function light(hour: number): Light {
  const L = {} as Light;
  for (const k of KEYS) L[k] = new THREE.Color();
  return lightAt(hour, L);
}
const dry = { cloud: 0, rain: 0, snow: 0, autumn: 0, winter: 0, snowCover: 0 };

describe("seasonal look (phase 5, AD)", () => {
  it("the blossom weeks, the rainy season and the leaf fall sit on their dates", () => {
    expect(isBlossomTime(dayOfYearOf(...BLOSSOM_WEEKS.from))).toBe(true);
    expect(isBlossomTime(dayOfYearOf(4, 1))).toBe(true);
    expect(isBlossomTime(dayOfYearOf(5, 1))).toBe(false);
    expect(isRainySeason(dayOfYearOf(6, 20))).toBe(true);
    expect(isRainySeason(dayOfYearOf(...RAINY_SEASON.to) + 1)).toBe(false);
    expect(isLeafFall(dayOfYearOf(11, 1))).toBe(true);
    expect(isLeafFall(dayOfYearOf(...LEAF_FALL.from) - 1)).toBe(false);
  });

  it("the rainy season has about twice the wet days of the summer after it", () => {
    let tsuyu = 0, tsuyuDays = 0, summer = 0, summerDays = 0;
    for (let seed = 1; seed <= 20; seed++) {
      for (let d = dayOfYearOf(6, 5); d <= dayOfYearOf(7, 15); d++) { tsuyuDays++; if (weatherOn(seed, d, d) === "rain") tsuyu++; }
      for (let d = dayOfYearOf(7, 16); d <= dayOfYearOf(8, 31); d++) { summerDays++; if (weatherOn(seed, d, d) === "rain") summer++; }
    }
    expect(tsuyu / tsuyuDays).toBeGreaterThan(0.36);
    expect(tsuyu / tsuyuDays).toBeGreaterThan(1.7 * (summer / summerDays));
  });

  it("the eased look blooms in spring, closes in for tsuyu, drips after rain and dries out", () => {
    const cal = new Calendar(3);
    const L = cal.settle(0, dayOfYearOf(4, 2), 12);
    expect(L.blossom).toBeGreaterThan(0.99);
    expect(L.tsuyu).toBeLessThan(0.01);
    cal.settle(0, dayOfYearOf(6, 20), 12);
    expect(L.blossom).toBeLessThan(0.01);
    expect(L.tsuyu).toBeGreaterThan(0.99);
    expect(L.summer).toBeLessThan(0.01);
    cal.settle(0, dayOfYearOf(8, 1), 12);
    expect(L.summer).toBeGreaterThan(0.99);
    cal.settle(0, dayOfYearOf(11, 1), 12);
    expect(L.leafFall).toBeGreaterThan(0.99);
    // Rain wets the streets within the hour; dry weather dries them over hours, not at once.
    cal.weatherOverride = "rain";
    cal.update(1, 0, 300, 12);
    expect(L.wet).toBeGreaterThan(0.9);
    cal.weatherOverride = "clear";
    cal.update(1, 0, 300, 12);
    expect(L.wet).toBeGreaterThan(0.75);
    for (let h = 0; h < 30; h++) cal.update(1, 0, 300, 12);
    expect(L.wet).toBeLessThan(0.05);
    // A season forced in the photo studio wins: spring blooms in November, autumn drops its leaves in April.
    cal.seasonOverride = "spring";
    cal.settle(0, dayOfYearOf(11, 1), 12);
    expect(L.blossom).toBeGreaterThan(0.99);
    expect(L.leafFall).toBeLessThan(0.01);
    cal.seasonOverride = "autumn";
    cal.settle(0, dayOfYearOf(4, 2), 12);
    expect(L.blossom).toBeLessThan(0.01);
    expect(L.leafFall).toBeGreaterThan(0.99);
  });

  it("the town hears about the turns of the year, and the journal keeps them as nature cards", () => {
    const g = new Game(5);
    g.update(0.01);
    // A jump of months posts a daily line for every skipped day, so listen rather than read the last 40.
    const heard: string[] = [];
    const journal = g.sim.onNews;
    g.sim.onNews = (n) => { heard.push(n.key); journal(n); };
    for (const [m, d, key] of SEASON_NEWS) {
      g.clock.setDayOfYear(dayOfYearOf(m, d));
      g.update(0.01);
      expect(heard, key).toContain(key);
      expect(g.journal.entries.some((e) => e.key === key && e.kind === "nature"), key).toBe(true);
    }
  });

  it("the light is graded by season by day and much less at night", () => {
    const base = light(12);
    const fogOf = (w: Parameters<typeof seasonGrade>[1], day: number) => {
      const L = light(12);
      seasonGrade(L, w, day);
      return L;
    };
    const pink = fogOf({ ...dry, blossom: 1 }, 1);
    expect(pink.fog.r - pink.fog.b).toBeGreaterThan(base.fog.r - base.fog.b);
    const rainy = fogOf({ ...dry, tsuyu: 1 }, 1);
    expect(rainy.fogNear).toBeLessThan(base.fogNear);
    expect(rainy.sunIntensity).toBeLessThan(base.sunIntensity);
    const gold = fogOf({ ...dry, autumn: 1 }, 1);
    expect(gold.sun.r - gold.sun.g).toBeGreaterThan(base.sun.r - base.sun.g);
    const cold = fogOf({ ...dry, winter: 1 }, 1);
    expect(cold.sat).toBeLessThan(base.sat);
    const night = fogOf({ ...dry, blossom: 1 }, 0);
    expect(night.fog.getHex()).toBe(base.fog.getHex());
  });

  it("every frame draws inside its picture, the same way every time; 'none' draws nothing", () => {
    for (const kind of FRAME_KINDS) {
      const calls: string[] = [];
      const pts: [number, number][] = [];
      let tx = 0, ty = 0;
      const stack: [number, number][] = [];
      const ctx = new Proxy({} as FrameCtx, {
        get: (_o, p: string) => {
          if (["fillStyle", "strokeStyle", "lineWidth", "globalAlpha"].includes(p)) return 0;
          return (...a: number[]) => {
            calls.push(p);
            if (p === "save") stack.push([tx, ty]);
            if (p === "restore") [tx, ty] = stack.pop() ?? [0, 0];
            if (p === "translate") { tx += a[0]; ty += a[1]; }
            if (p === "arc" || p === "moveTo" || p === "lineTo" || p === "ellipse") if (stack.length <= 1) pts.push([a[0] + tx, a[1] + ty]);
          };
        },
        set: () => true,
      });
      const n = drawFrame(ctx, kind === "season" ? frameFor("winter", false, false) : kind, 40, 30, 800, 500, 3);
      if (kind === "none") {
        expect(n).toBe(0);
        expect(calls).toHaveLength(0);
        continue;
      }
      expect(n, kind).toBeGreaterThan(20);
      expect(calls.filter((c) => c === "save").length).toBe(calls.filter((c) => c === "restore").length);
      for (const [x, y] of pts) {
        expect(x, kind).toBeGreaterThanOrEqual(40 - 30);
        expect(x, kind).toBeLessThanOrEqual(840 + 30);
        expect(y, kind).toBeGreaterThanOrEqual(30 - 30);
        expect(y, kind).toBeLessThanOrEqual(530 + 30);
      }
      const again: string[] = [];
      const ctx2 = new Proxy({} as FrameCtx, { get: (_o, p: string) => (["fillStyle", "strokeStyle", "lineWidth", "globalAlpha"].includes(p) ? 0 : () => again.push(p)), set: () => true });
      drawFrame(ctx2, kind === "season" ? "snow" : kind, 40, 30, 800, 500, 3);
      expect(again).toEqual(calls);
    }
  });

  it("today's frame follows the festival, the rainy season, then the season", () => {
    expect(frameFor("summer", false, true)).toBe("festival");
    expect(frameFor("summer", true, false)).toBe("tsuyu");
    expect(frameFor("spring", false, false)).toBe("sakura");
    expect(frameFor("autumn", false, false)).toBe("leaves");
    expect(frameFor("winter", false, false)).toBe("snow");
    expect(FESTIVAL_FRAME_EVENTS).not.toContain("hanami");
  });

  it("shop fronts change with the season; lanterns, leaf piles and hydrangeas come and go", () => {
    const g = new Game(7);
    g.update(0.01);
    g.toggleAutoGrow();
    for (let i = 0; i < 6000 && g.autoGrowing; i++) g.update(0.05);
    const d = new DecorLayer();
    const shops = [...g.city.buildings.values()].filter((b) => b.kind === "cafe" || b.kind === "bakery" || b.kind === "grocery" || b.kind.startsWith("shop_") || b.kind === "bookshop");
    expect(shops.length).toBeGreaterThan(3);
    const b = shops[0];
    const target = new THREE.Vector3(b.x, 0, b.z);
    const colourOf = (kind: string) => {
      const mesh = (d as unknown as { decor: Record<string, THREE.InstancedMesh> }).decor[kind];
      const c = new THREE.Color();
      mesh.getColorAt(0, c);
      return c.getHex();
    };
    // A plain June day in the rainy season: indigo noren, hydrangeas, no lanterns or leaves.
    d.update(g.city, target, 12, 1, dayOfYearOf(6, 20), 0, { season: "summer", tsuyu: true, leafFall: false });
    expect(d.shownBy.noren).toBeGreaterThan(0);
    expect(colourOf("noren")).toBe(new THREE.Color(SHOPFRONT_COLOURS.tsuyu.noren).getHex());
    expect(d.shownBy.hydrangea).toBeGreaterThan(0);
    expect(d.shownBy.lanterns).toBe(0);
    expect(d.shownBy.leaves).toBe(0);
    // The summer festival: lanterns over the shop fronts, summer noren.
    d.update(g.city, target, 12, 2, dayOfYearOf(8, 12), 0, { season: "summer", tsuyu: false, leafFall: false });
    expect(LANTERN_EVENTS.summerFestival).toBeDefined();
    expect(d.shownBy.lanterns).toBeGreaterThanOrEqual(shops.length > 0 ? 1 : 0);
    expect(d.shownBy.hydrangea).toBe(0);
    expect(colourOf("noren")).toBe(new THREE.Color(SHOPFRONT_COLOURS.summer.noren).getHex());
    // November: leaf piles, autumn noren, no lanterns.
    d.update(g.city, target, 12, 3, dayOfYearOf(11, 15), 0, { season: "autumn", tsuyu: false, leafFall: true });
    expect(d.shownBy.leaves).toBeGreaterThan(0);
    expect(d.shownBy.lanterns).toBe(0);
    expect(colourOf("noren")).toBe(new THREE.Color(SHOPFRONT_COLOURS.autumn.noren).getHex());
    // Never more than the layer holds.
    for (const n of Object.values(d.shownBy)) expect(n).toBeLessThanOrEqual(1200);
  }, 60_000);
});
