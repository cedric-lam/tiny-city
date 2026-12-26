// QA hardening (phase 4, P1): seeded property and fuzz tests. Every input a player or a file can supply is
// mutated at random; the game must never throw, must refuse cleanly with a message, and must leave the city as it
// was when it refuses. Seeds are fixed, so a failure reproduces; raise ROUNDS locally for a longer run.
import { describe, expect, it } from "vitest";
import { parseBlueprint } from "../../src/game/blueprint";
import { BUILDING_KINDS, CATALOG, footprint } from "../../src/game/catalog";
import { parsePack } from "../../src/game/content-pack";
import { Game } from "../../src/game/game";
import { kit, KIT_IDS } from "../../src/game/kits";
import { Rng } from "../../src/game/rng";
import { parseScenario, SAMPLE_SCENARIOS } from "../../src/game/scenario";
import { POLICIES } from "../../src/game/sim";

const env = (globalThis as unknown as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const ROUNDS = Number(env.FUZZ_ROUNDS) || 60;
const fsName = "node:fs";
const fs = (await import(/* @vite-ignore */ fsName)) as { readFileSync(p: string, enc: string): string };

/** Random structural mutations of a JSON value. */
function mutate(v: unknown, r: Rng, depth = 0): unknown {
  const roll = r.next();
  if (depth > 6 || roll < 0.08) return pick(r, [null, 0, -1, 1e308, "", "x".repeat(r.int(300)), [], {}, true, NaN, "<img src=x onerror=alert(1)>", Number.MAX_SAFE_INTEGER]);
  if (Array.isArray(v)) {
    const a = v.slice();
    if (a.length && r.next() < 0.3) a.splice(r.int(a.length), 1);
    if (r.next() < 0.2) a.push(mutate(a[0], r, depth + 1));
    if (a.length) a[r.int(a.length)] = mutate(a[r.int(a.length)], r, depth + 1);
    return a;
  }
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = { ...(v as Record<string, unknown>) };
    const keys = Object.keys(o);
    if (keys.length && r.next() < 0.25) delete o[pick(r, keys)];
    if (keys.length) {
      const k = pick(r, keys);
      o[k] = mutate(o[k], r, depth + 1);
    }
    if (r.next() < 0.1) o.__proto__extra = { polluted: true };
    return o;
  }
  if (typeof v === "string") return r.next() < 0.5 ? v.slice(0, r.int(v.length + 1)) : v + pick(r, ["\u0000", "\uffff", "😀", "\"", "\\"]);
  if (typeof v === "number") return pick(r, [v + 1, -v, v * 1000, 0.5, -0, Infinity]);
  return mutate(null, r, depth + 1);
}
function pick<T>(r: Rng, a: readonly T[]): T {
  return a[r.int(a.length)];
}
/** Damage a text: cut it, flip a character, or drop a slice. */
function damage(text: string, r: Rng): string {
  const i = r.int(text.length);
  switch (r.int(3)) {
    case 0: return text.slice(0, i);
    case 1: return text.slice(0, i) + String.fromCharCode(32 + r.int(90)) + text.slice(i + 1);
    default: return text.slice(0, i) + text.slice(Math.min(text.length, i + 1 + r.int(200)));
  }
}
function citySignature(g: Game): string {
  return [...g.city.buildings.values()].map((b) => `${b.kind}${b.x},${b.z},${b.rot},${b.variant}`).sort().join("|") + `#${g.city.stats().roads}#${Math.round(g.sim.money)}`;
}
/** Every tile's occupancy points at a building that covers it, and every building's tiles point back. */
function occupancyConsistent(g: Game): boolean {
  const c = g.city;
  for (const b of c.buildings.values()) for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) if (c.occupancy[c.index(b.x + dx, b.z + dz)] !== b.id) return false;
  for (let i = 0; i < c.occupancy.length; i++) {
    const id = c.occupancy[i];
    if (id < 0) continue;
    const b = c.buildings.get(id);
    if (!b) return false;
    const x = i % c.size, z = (i - x) / c.size;
    if (x < b.x || z < b.z || x >= b.x + b.w || z >= b.z + b.d) return false;
  }
  return true;
}

function smallTown(seed = 20261220): Game {
  const g = new Game(seed);
  g.generateCity(77, { maxBuildings: 300, services: true });
  g.setClockSpeed(3);
  for (let i = 0; i < 60; i++) g.update(3);
  return g;
}

describe("fuzz: files and codes (phase 4, P1)", () => {
  it("damaged or mutated saves never throw and never change the city when refused", () => {
    const g = smallTown();
    const good = g.exportText();
    const r = new Rng(11);
    let refused = 0;
    for (let k = 0; k < ROUNDS; k++) {
      const before = citySignature(g);
      const text = k % 2 ? damage(good, r) : JSON.stringify(mutate(JSON.parse(good), r));
      let res: { ok: boolean; message: string } = { ok: false, message: "" };
      expect(() => (res = g.importText(text))).not.toThrow();
      if (!res.ok) {
        refused++;
        expect(res.message.length).toBeGreaterThan(5);
        expect(citySignature(g)).toBe(before);
      } else {
        // A mutation that still loads leaves a consistent city.
        expect(occupancyConsistent(g)).toBe(true);
        expect(Number.isFinite(g.sim.money)).toBe(true);
        expect(() => g.update(0.5)).not.toThrow();
        g.importText(good);
      }
    }
    expect(refused).toBeGreaterThan(ROUNDS / 3);
  }, 120_000);

  it("interrupted imports (cut at every tenth of the file) are refused cleanly", () => {
    const g = smallTown();
    const good = g.exportText();
    const before = citySignature(g);
    for (let f = 0.05; f < 1; f += 0.1) {
      const res = g.importText(good.slice(0, Math.floor(good.length * f)));
      expect(res.ok).toBe(false);
      expect(citySignature(g)).toBe(before);
    }
  });

  it("mutated content packs, blueprints and scenarios never throw; accepted ones are well formed", () => {
    const r = new Rng(23);
    const packs = ["docs/example-pack.json", "docs/packs/autumn-evenings.json", "docs/packs/night-market.json"].map((f) => JSON.parse(fs.readFileSync(f, "utf8")));
    const g = new Game();
    g.setDifficulty("sandbox");
    for (let k = 0; k < ROUNDS * 2; k++) {
      const p = mutate(pick(r, packs), r);
      let res = { ok: false, errors: [] } as ReturnType<typeof parsePack>;
      expect(() => (res = parsePack(JSON.stringify(p)))).not.toThrow();
      if (res.ok) for (const it of res.pack.items) expect(typeof it.name === "string" && it.price >= 0 && Number.isFinite(it.price)).toBe(true);
      else expect(res.errors.length).toBeGreaterThan(0);
      const bp = mutate(kit(pick(r, KIT_IDS)), r);
      let b = { ok: false, message: "" } as ReturnType<typeof parseBlueprint>;
      expect(() => (b = parseBlueprint(bp))).not.toThrow();
      if (b.ok) {
        // A blueprint that parses pastes all or nothing.
        const n = g.city.buildings.size;
        const res2 = g.pasteBlueprint(b.bp, 20 + r.int(200), 20 + r.int(200));
        expect(occupancyConsistent(g)).toBe(true);
        if (!res2.ok) expect(g.city.buildings.size).toBe(n);
        else expect(g.city.buildings.size).toBe(n + b.bp.buildings.length);
      }
      const sc = mutate(pick(r, SAMPLE_SCENARIOS), r);
      expect(() => parseScenario(sc)).not.toThrow();
    }
    // Text never becomes markup: names are kept as plain strings.
    const evil = parsePack(JSON.stringify({ ...packs[0], name: "<script>x</script>" }));
    if (evil.ok) expect(evil.pack.name).toBe("<script>x</script>");
  }, 120_000);
});

describe("properties: city, networks, economy, residents (phase 4, P1)", () => {
  it("random building, road, zone, bulldoze and undo sequences keep the city consistent", () => {
    const g = new Game();
    g.setDifficulty("sandbox");
    const r = new Rng(5);
    const kinds = BUILDING_KINDS.filter((k) => k !== "myhouse");
    for (let k = 0; k < ROUNDS * 4; k++) {
      const x = 100 + r.int(80), z = 70 + r.int(80);
      const op = r.int(8);
      expect(() => {
        if (op === 0) g.placeRoad(x, z, x + r.int(12) - 6, z + r.int(12) - 6);
        else if (op === 1) g.placeBuilding(pick(r, kinds), x, z, r.int(4));
        else if (op === 2) g.zone(1 + r.int(3), x, z, x + r.int(6), z + r.int(6));
        else if (op === 3) g.bulldoze(x, z, x + r.int(5), z + r.int(5));
        else if (op === 4) g.undo();
        else if (op === 5) g.redo();
        else if (op === 6) g.terraformArea(pick(r, ["raise", "lower", "level", "smooth", "wall", "dig", "fill"] as const), x, z, x + r.int(3), z + r.int(3));
        else g.update(0.5);
      }).not.toThrow();
      if (k % 20 === 0) expect(occupancyConsistent(g), `step ${k}`).toBe(true);
    }
    expect(occupancyConsistent(g)).toBe(true);
    for (const b of g.city.buildings.values()) {
      const f = footprint(b.kind, b.rot, g.city.myHouseLevel);
      expect([b.w, b.d]).toEqual([f.w, f.d]);
    }
    // And it saves and loads to the same city.
    const g2 = new Game();
    expect(g2.importText(g.exportText()).ok).toBe(true);
    expect(citySignature(g2).split("#")[0]).toBe(citySignature(g).split("#")[0]);
  }, 120_000);

  it("random lines and pipes in detailed mode: every share between 0 and 1, budgets finite", () => {
    const g = smallTown();
    g.setDifficulty("sandbox");
    g.setNetworkMode("detailed");
    const r = new Rng(9);
    for (let k = 0; k < ROUNDS; k++) {
      const x = 60 + r.int(140), z = 60 + r.int(140);
      if (r.next() < 0.7) g.placeLine(r.next() < 0.5 ? "power" : "water", x, z, x + r.int(30) - 15, z + r.int(30) - 15);
      else g.clearLines(x, z, x + r.int(8), z + r.int(8));
      g.sim.refresh();
      for (const s of ["power", "water", "waste"] as const) {
        const v = g.sim.serviceShare[s];
        expect(v >= 0 && v <= 1, `${s} ${v}`).toBe(true);
      }
    }
    for (const b of g.city.buildings.values()) for (const s of ["power", "water", "waste"] as const) {
      const v = g.networks.share(s, b.id);
      expect(v >= 0 && v <= 1).toBe(true);
    }
  }, 120_000);

  it("random taxes, funding, policies and money never make the economy go non-finite or out of range", () => {
    const g = smallTown();
    const r = new Rng(13);
    for (let k = 0; k < ROUNDS; k++) {
      g.sim.setTax(pick(r, [-1, 0, 0.05, 0.2, 5, NaN, Infinity]));
      g.sim.setFunding(pick(r, [-3, 0.5, 1, 1.5, 9, NaN]));
      g.sim.setPolicy(pick(r, POLICIES), r.next() < 0.5);
      if (r.next() < 0.2) g.sim.money = pick(r, [0, -50000, 1e9]);
      g.update(3);
      const s = g.sim;
      expect(Number.isFinite(s.money) && Number.isFinite(s.income) && Number.isFinite(s.upkeep)).toBe(true);
      expect(s.taxRate >= 0 && s.taxRate <= 0.2 && s.funding >= 0.5 && s.funding <= 1.5).toBe(true);
      expect(s.happiness >= 0 && s.happiness <= 1).toBe(true);
      expect(s.income).toBeGreaterThanOrEqual(0);
      for (const d of Object.values(s.demand)) expect(d >= -1 && d <= 1).toBe(true);
    }
    // Deep debt is never a dead end: the grant tops up every morning.
    g.sim.money = -50000;
    const m0 = g.sim.money;
    for (let i = 0; i < 24; i++) g.update(3);
    expect(g.sim.money).toBeGreaterThan(m0);
  }, 120_000);

  it("random resident actions keep wallets, loans and friendships in range", () => {
    const g = smallTown();
    const L = g.life;
    const r = new Rng(17);
    expect(L.residents.length).toBeGreaterThan(0);
    for (let k = 0; k < ROUNDS * 3; k++) {
      const p = pick(r, L.residents);
      const day = g.clock.day;
      const op = r.int(9);
      expect(() => {
        if (op === 0) L.talk(p.id, day + r.int(3));
        else if (op === 1) L.gift(p.id, pick(r, ["dango", "sofa", "nothing", "carp"]), day);
        else if (op === 2) L.buy(pick(r, L.stock(day)).id, day);
        else if (op === 3) L.sell(pick(r, Object.keys(L.inventory).concat("ghost")));
        else if (op === 4) L.deposit(pick(r, [-5, 0, 100, 1e9]));
        else if (op === 5) L.withdraw(pick(r, [-5, 0, 100, 1e9]));
        else if (op === 6) L.borrow(pick(r, [-5, 100, 1e9]));
        else if (op === 7) L.repay(pick(r, [-5, 100, 1e9]));
        else g.update(3);
      }).not.toThrow();
      expect(Number.isFinite(L.wallet) && L.wallet >= 0).toBe(true);
      for (const q of L.residents) expect(q.friendship >= 0 && q.friendship <= 100).toBe(true);
      for (const n of Object.values(L.inventory)) expect(Number.isInteger(n) && n >= 0).toBe(true);
    }
  }, 120_000);

  it("the same seed and the same actions give the same city, byte for byte", () => {
    const play = () => {
      const g = new Game(424242);
      g.generateCity(99, { maxBuildings: 200 });
      g.setClockSpeed(3);
      for (let i = 0; i < 48; i++) g.update(3);
      return g.exportText();
    };
    expect(play()).toBe(play());
  }, 120_000);

  it("every kind can be priced, unlocked or refused with a message, with no money at all", () => {
    const g = new Game();
    g.sim.money = 0;
    const s = { x: 140, z: 100 };
    for (const k of BUILDING_KINDS) {
      if (k === "myhouse") continue;
      const res = g.placeBuilding(k, s.x, s.z, 0);
      if (CATALOG[k].cost > 0) expect(res.ok, k).toBe(false);
      expect(res.message.length).toBeGreaterThan(5);
    }
  });
});
