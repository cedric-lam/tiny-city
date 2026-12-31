// Phase 6, AK: player life 2. Side jobs and hobbies grow from what the player already does; renovations,
// a bigger home bought from the wallet, seasonal seeds, a named pet with tricks, invitations from friends and
// family, and retirement with a summary. All optional, nothing punishes, everything survives a save.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import {
  BIGGER_HOME, CROPS, HOBBY_LIST, INVITE_TYPES, PET_NAMES, RENOVATIONS, RENOVATION_LIST, SIDE_JOBS, SIDE_PAY, SOLAR_DAILY, TRICKS, CROP_LIST,
  pension, sideLevel, skillLevel,
} from "../../src/game/lifestyle";
import { findGrass, MemoryStore } from "./helpers";
import { STRINGS } from "../../src/ui/i18n";
import * as THREE from "three";
import { DecorLayer } from "../../src/render/decor-layer";

function town(): Game {
  const g = new Game(5);
  g.setDifficulty("sandbox");
  g.generateCity(3, { maxBuildings: 300, services: true });
  g.update(0.01);
  return g;
}

describe("player life 2 (phase 6, AK)", () => {
  it("levels: skills, side jobs and the pension", () => {
    expect([0, 4.9, 5, 15, 35, 70, 120, 1e6].map(skillLevel)).toEqual([1, 1, 2, 3, 4, 5, 6, 6]);
    expect([0, 4, 5, 15, 30, 99].map(sideLevel)).toEqual([1, 1, 2, 3, 4, 4]);
    expect([1, 3, 5].map(pension)).toEqual([150, 210, 270]);
  });

  it("hobbies, side jobs and the garden pay for what you already do", () => {
    const g = town(), S = g.lifestyle, L = g.life, A = g.activities;
    const d0 = g.clock.day;
    expect(S.chooseSideJob("dogwalker").ok).toBe(false);
    expect(S.chooseSideJob("courier").ok).toBe(true);
    // Spring seeds in spring: full price.
    const spring = CROP_LIST.find((c) => CROPS[c].seasons.includes("spring"))!;
    S.chooseCrop(spring);
    const doy = g.dayOfYearOn(d0 + 1);
    const inSeason = S.inSeason(d0 + 1).includes(spring);
    const w0 = L.wallet;
    A.stats.photos += 3;
    A.stats.deliveries += 2;
    A.stats.harvests += 1;
    A.stats.cooked += 2;
    L.caught += 6;
    S.update(d0 + 1);
    expect(S.xp.photography).toBe(3);
    expect(S.xp.catching).toBe(6);
    expect(S.xp.gardening).toBe(2);
    expect(S.xp.cooking).toBe(2);
    expect(S.sideUnits.courier).toBe(2);
    expect(S.sideEarned).toBe(2 * SIDE_PAY.courier);
    const crop = Math.round(CROPS[spring].value * Math.max(1, A.gardenBeds()) * (inSeason ? 1 : 0.5));
    expect(S.gardenEarned).toBe(crop);
    expect(L.wallet - w0).toBe(2 * SIDE_PAY.courier + crop);
    const news = S.takeNews();
    expect(news).toContainEqual({ key: "news.life2.skill", vars: { hobby: "catching", skill: 2 } });
    expect(doy).toBeGreaterThanOrEqual(0);
    // Side-job levels raise the pay: the fifth delivery and after pay +20 %.
    A.stats.deliveries += 4;
    S.update(d0 + 2);
    expect(S.sideUnits.courier).toBe(6);
    expect(S.sideEarned).toBe(2 * 60 + 3 * 60 + 72);
    expect(S.takeNews().some((n) => n.key === "news.life2.side" && n.vars.level === 2)).toBe(true);
    // Nothing done, nothing earned; nothing lost either.
    const w1 = L.wallet;
    S.update(d0 + 3);
    expect(L.wallet).toBe(w1);
  }, 60_000);

  it("renovations take days, add comfort to shift pay; solar panels earn; a bigger home is bought from the wallet", () => {
    const g = town(), S = g.lifestyle, L = g.life;
    const d0 = g.clock.day;
    L.wallet = 9000;
    expect(S.renovate("kitchen", d0).ok).toBe(true);
    expect(L.wallet).toBe(9000 - RENOVATIONS.kitchen.price);
    expect(S.renovate("bath", d0).message).toMatch(/already at work/);
    S.update(d0 + RENOVATIONS.kitchen.days - 1);
    expect(S.renovated).toEqual([]);
    S.update(d0 + RENOVATIONS.kitchen.days);
    expect(S.renovated).toEqual(["kitchen"]);
    expect(S.takeNews()).toContainEqual({ key: "news.life2.reno", vars: { reno: "kitchen" } });
    expect(S.comfort()).toBe(2);
    expect(g.economy.shiftPay("cafe", 100)).toBe(104);
    expect(S.renovate("kitchen", d0).ok).toBe(false);
    expect(S.renovate("solar", d0).message).toMatch(/Not enough/);
    L.wallet = 20000;
    S.renovate("solar", g.clock.day);
    const d1 = g.clock.day + RENOVATIONS.solar.days;
    S.update(d1);
    const w = L.wallet;
    S.update(d1 + 1);
    expect(L.wallet - w).toBe(SOLAR_DAILY);
    // A bigger home: no house, not enough money, then bought (and undo cannot take it back).
    expect(S.buyBiggerHome().message).toBe("Place your house first.");
    const spot = findGrass(g.city, 5, 5);
    expect(g.placeBuilding("myhouse", spot.x, spot.z, 0).ok).toBe(true);
    L.wallet = 1000;
    expect(S.buyBiggerHome().message).toMatch(/Not enough/);
    expect(g.city.myHouseLevel).toBe(1);
    L.wallet = 50000;
    const v0 = S.homeValue();
    expect(S.buyBiggerHome().ok).toBe(true);
    expect(g.city.myHouseLevel).toBe(2);
    expect(L.wallet).toBe(50000 - BIGGER_HOME[1]);
    expect(g.canUndo).toBe(false);
    expect(S.homeValue()).toBeGreaterThan(v0);
  }, 60_000);

  it("the pet: a name, daily care, a bond that grows, tricks; a missed day costs a little, never much", () => {
    const g = town(), S = g.lifestyle, A = g.activities;
    const d0 = g.clock.day;
    expect(S.care("feed", d0).ok).toBe(false);
    A.pet = "cat";
    expect(S.care("walk", d0).message).toMatch(/Cats/);
    A.pet = "dog";
    expect(S.namePet(4).ok).toBe(true);
    expect(S.namePet(PET_NAMES).ok).toBe(false);
    expect(S.chooseSideJob("dogwalker").ok).toBe(true);
    let day = d0;
    for (; S.pet.tricks < 1; day++) {
      S.update(day);
      for (const c of ["feed", "walk", "play"] as const) S.care(c, day);
    }
    expect(S.pet.bond).toBeGreaterThanOrEqual(30);
    expect(S.care("feed", day - 1).message).toBe("Already done today.");
    expect(S.takeNews().some((n) => n.key === "news.life2.trick" && n.vars.trick === TRICKS[0] && n.vars.pet === 4)).toBe(true);
    expect(S.sideUnits.dogwalker).toBe(day - d0);
    // Days without care: the bond slips by 3 for each missed day (felt the morning after), never below 10.
    const bond = S.pet.bond;
    S.update(day);
    expect(S.pet.bond).toBe(bond);
    S.update(day + 1);
    expect(S.pet.bond).toBe(bond - 3);
    S.update(day + 2);
    expect(S.pet.bond).toBe(bond - 6);
    S.update(day + 40);
    expect(S.pet.bond).toBeGreaterThanOrEqual(10);
    expect(S.pet.tricks).toBe(1);
  }, 60_000);

  it("invitations: family visits and events on their days, friends' weddings and babies from the town's own events", () => {
    const g = town(), S = g.lifestyle, L = g.life;
    // New Year: Mum and Dad visit (free, and they bring a parcel).
    const ny = g.clock.day + ((366 - g.dayOfYearOn(g.clock.day)) % 365 || 365);
    S.update(ny - 1);
    S.takeNews();
    S.update(ny);
    expect(g.dayOfYearOn(ny)).toBe(1);
    expect(S.invites.map((i) => i.type)).toContain("visitNewYear");
    const w = L.wallet;
    expect(S.answer(S.invites.findIndex((i) => i.type === "visitNewYear"), true).ok).toBe(true);
    expect(L.wallet - w).toBe(300);
    expect(S.attended).toBe(1);
    // The sister's wedding, once, on its day.
    const wd = S.familyDay("siblingWedding");
    expect(wd).toBeGreaterThanOrEqual(365);
    S.update(wd - 1);
    S.update(wd);
    const sis = S.invites.find((i) => i.type === "siblingWedding");
    expect(sis).toBeTruthy();
    expect(S.takeNews().find((n) => n.key === "news.life2.invite" && n.vars.inv === "siblingWedding")?.vars.sister).toBe(S.familyName("sister"));
    expect(S.answer(S.invites.indexOf(sis!), false).ok).toBe(true);
    expect(S.invites.includes(sis!)).toBe(false);
    // A close friend's wedding.
    const f = L.residents[0];
    expect(f).toBeTruthy();
    f.friendship = 60;
    const day = wd + 1;
    g.folk.events.push({ day, type: "wedding", a: f.name, b: "Someone", ids: [f.id, 999999] });
    S.update(day);
    const inv = S.invites.findIndex((i) => i.type === "friendWedding" && i.id === f.id);
    expect(inv).toBeGreaterThanOrEqual(0);
    L.wallet = 1000;
    expect(S.answer(inv, true).ok).toBe(true);
    expect(f.friendship).toBe(70);
    expect(L.wallet).toBe(500);
    // The same event does not invite twice; invitations lapse after a few days without a cost.
    S.update(day + 1);
    expect(S.invites.filter((i) => i.type === "friendWedding")).toHaveLength(0);
    S.update(day + 20);
    expect(S.invites.filter((i) => i.until < day + 20)).toHaveLength(0);
    expect(S.answer(9, true).ok).toBe(false);
  }, 60_000);

  it("retirement: a pension, a summary of the life, and back to work at any time", () => {
    const g = town(), S = g.lifestyle, L = g.life;
    g.economy.chooseCareer("nurse");
    g.economy.shifts.nurse = 9;
    g.activities.pet = "cat";
    S.pet.bond = 40;
    L.residents[0].friendship = 85;
    const day = g.clock.day;
    expect(S.retire(day).ok).toBe(true);
    expect(S.retire(day).ok).toBe(false);
    expect(S.summary).toMatchObject({ career: "nurse", level: 3, shifts: 9, pet: "cat", bond: 40, best: 1 });
    expect(S.takeNews()).toContainEqual({ key: "news.life2.retired", vars: { pension: pension(3) } });
    const w = L.wallet;
    S.update(day + 1);
    expect(L.wallet - w).toBe(pension(3));
    expect(S.unretire().ok).toBe(true);
    const w2 = L.wallet;
    S.update(day + 2);
    expect(L.wallet).toBe(w2);
  }, 60_000);

  it("survives a save; an older save without the block loads; damaged blocks fall back", () => {
    const g = town(), S = g.lifestyle;
    g.activities.pet = "dog";
    S.chooseSideJob("photographer");
    S.chooseCrop("tomato");
    S.xp.cooking = 17.5;
    S.renovated = ["bath"];
    S.building = { reno: "studio", until: g.clock.day + 3 };
    S.pet.name = 2;
    S.pet.bond = 64;
    S.pet.tricks = 2;
    S.invites = [{ type: "friendBaby", name: "Hana Mori", id: 7, until: g.clock.day + 2 }];
    S.retire(g.clock.day);
    const store = new MemoryStore();
    g.saveTo(store);
    const k = new Game(5);
    k.loadFrom(store);
    const T = k.lifestyle;
    expect(T.save()).toEqual(S.save());
    expect(T.summary).toEqual(S.summary);
    // Phase 5 save: no lifestyle block.
    const old = JSON.parse(g.exportText());
    delete old.ext.lifestyle;
    const p = new Game(5);
    expect(p.importText(JSON.stringify(old)).ok).toBe(true);
    expect(p.lifestyle.retired).toBe(-1);
    expect(p.lifestyle.renovated).toEqual([]);
    p.update(0.01);
    // Nothing done before the block existed is paid twice: the first look only notes the counters.
    const w = p.life.wallet;
    p.lifestyle.update(p.clock.day + 1);
    expect(p.life.wallet).toBe(w);
    p.lifestyle.load({ xp: ["x", -5, 1e99], side: 9, units: [1.5, "y"], crop: -1, reno: [0, 0, 99, "a"], building: [0, 5], pet: [99, 500, "a", 1, 2, 9], inv: [[99, "a", 1, 1], [1, 5, 1, 1], "zz"], retired: 3, summary: { day: "x" }, lastDay: "q" });
    const q = p.lifestyle;
    expect(q.xp.catching).toBe(0);
    expect(q.xp.photography).toBe(0);
    expect(q.sideJob).toBeNull();
    expect(q.renovated).toEqual(["kitchen"]);
    expect(q.building).toBeNull();
    expect(q.pet).toMatchObject({ name: 0, bond: 100, tricks: 3 });
    expect(q.invites).toEqual([]);
    expect(q.retired).toBe(3);
    expect(q.summary).toBeNull();
    expect(JSON.stringify(S.save()).length).toBeLessThan(1200);
  }, 120_000);

  it("finished renovations are drawn on the player's house roof", () => {
    const g = town();
    const spot = findGrass(g.city, 5, 5);
    expect(g.placeBuilding("myhouse", spot.x, spot.z, 0).ok).toBe(true);
    const h = g.city.myHouse!;
    const target = new THREE.Vector3(h.x + 1, 0, h.z + 1);
    const d = new DecorLayer();
    const base = { season: "summer" as const, tsuyu: false, leafFall: false, roofY: () => 0.5 };
    d.update(g.city, target, 12, 1, 200, 0, base);
    expect(d.shownBy.reno).toBe(0);
    d.update(g.city, target, 12, 1, 200, 0, { ...base, renovations: ["kitchen", "bath", "studio", "insulation", "solar"] });
    expect(d.shownBy.reno).toBe(4);
    expect(d.shownBy.solar).toBe(1);
  }, 60_000);

  it("every hobby, side job, renovation, crop, invitation and summary line has words in three languages", () => {
    const keys = [
      ...HOBBY_LIST.map((h) => `lifestyle.hobby.${h}`), ...[1, 2, 3, 4, 5, 6].map((l) => `lifestyle.skill.${l}`), ...[1, 2, 3, 4, 5].map((l) => `lifestyle.level.${l}`),
      ...SIDE_JOBS.flatMap((j) => [`lifestyle.side.${j}`, `lifestyle.sideDesc.${j}`]), ...RENOVATION_LIST.flatMap((r) => [`lifestyle.reno.${r}`, `lifestyle.renoDesc.${r}`]),
      ...CROP_LIST.map((c) => `lifestyle.crop.${c}`), ...INVITE_TYPES.map((i) => `lifestyle.inv.${i}`), ...TRICKS.map((k) => `lifestyle.trick.${k}`),
      ...Array.from({ length: PET_NAMES }, (_, i) => `lifestyle.petName.${i}`), ...[0, 1, 2, 3].flatMap((i) => [`lifestyle.sister.${i}`, `lifestyle.niece.${i}`]),
      ...["feed", "walk", "play"].map((c) => `lifestyle.care.${c}`), ...["work", "home", "garden", "people", "hobbies", "retire"].map((k) => `lifestyle.tab.${k}`),
      ...["best", "close", "friend", "acq"].map((k) => `lifestyle.tier.${k}`),
      ...["years", "career", "noCareer", "side", "home", "garden", "pet", "noPet", "friends", "events", "hobby", "wallet", "town"].map((k) => `lifestyle.sum.${k}`),
      ...["skill", "side", "reno", "home", "trick", "invite", "went", "retired"].map((k) => `news.life2.${k}`),
    ];
    for (const k of keys) {
      const e = STRINGS[k as keyof typeof STRINGS];
      expect(e?.en && e["zh-Hant"] && e.ja, k).toBeTruthy();
    }
  });
});
