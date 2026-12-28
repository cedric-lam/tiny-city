// Phase 4, X: budget crises, strikes, referendums, petitions, gentle disasters, flu and blackouts; challenge
// mode, rankings, the campaign and New Game Plus.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { LOAN, LOAN_PAY, VOTE_EVERY } from "../../src/game/governance";
import { CAMPAIGN, CHALLENGE, campaignNext } from "../../src/game/challenge";
import { SAMPLE_SCENARIOS } from "../../src/game/scenario";

function town(): Game {
  const g = new Game(7);
  g.setDifficulty("sandbox");
  g.generateCity(3, { maxBuildings: 700, services: true });
  g.sim.refresh();
  g.update(0.01);
  return g;
}

describe("gentle challenges and governance (phase 4, X1)", () => {
  it("a week in the red starts a budget crisis; the loan pays now and later; it ends once the town recovers", () => {
    const g = town();
    const G = g.gov, s = g.sim;
    s.income = 100;
    s.upkeep = 500;
    s.money = 1000;
    for (let d = 1; d <= 7; d++) G.daily(d);
    expect(G.crisis).not.toBeNull();
    expect(G.takeNews().map((n) => n.key)).toContain("news.crisis");
    const m = s.money;
    expect(G.chooseCrisis("loan").ok).toBe(true);
    expect(G.chooseCrisis("tax").ok).toBe(false);
    expect(s.money).toBe(m + LOAN);
    s.money = 2000;
    G.daily(8);
    expect(s.govCost).toBeGreaterThanOrEqual(LOAN_PAY);
    s.income = 900;
    for (let d = 9; d <= 11; d++) G.daily(d);
    expect(G.crisis).toBeNull();
    expect(G.loanLeft).toBeGreaterThan(0);
    // Austerity cuts upkeep and services.
    s.income = 100;
    s.money = 1000;
    for (let d = 12; d <= 19; d++) G.daily(d);
    G.chooseCrisis("austerity");
    G.daily(20);
    expect(s.serviceCut.health).toBe(0.85);
    expect(s.govCost).toBeLessThan(LOAN_PAY);
  }, 60_000);

  it("a strike halves a service; negotiating costs a bonus and ends it the next day", () => {
    const g = town();
    const G = g.gov, s = g.sim;
    let d = 1;
    s.setFunding(0.5);
    while (!G.strike && d < 400) G.daily(d++);
    expect(G.strike).not.toBeNull();
    const sector = G.strike!.sector;
    expect(Object.values(s.serviceCut)).toContain(0.5);
    const m = s.money, cost = G.negotiationCost();
    expect(G.negotiate().ok).toBe(true);
    expect(s.money).toBe(m - cost);
    expect(G.negotiate().ok).toBe(false);
    G.daily(d++);
    G.daily(d++);
    expect(G.strike).toBeNull();
    expect(G.takeNews().map((n) => n.key)).toEqual(expect.arrayContaining(["news.strike", "news.strikeOver"]));
    void sector;
  }, 60_000);

  it("referendums every 40 days: campaigns move the vote; a yes applies itself", () => {
    const g = town();
    const G = g.gov, s = g.sim;
    s.happiness = 0.9;
    let d = 20;
    G.daily(d);
    expect(G.vote).not.toBeNull();
    // Make it a question with a lasting effect we can check.
    G.vote!.question = "mascot";
    expect(G.campaign(1).ok).toBe(true);
    expect(G.campaign(1).ok).toBe(false);
    for (d = 21; d <= 27; d++) G.daily(d);
    expect(G.vote).toBeNull();
    expect(G.results.at(-1)!.passed).toBe(true);
    expect(G.mascot).toBe(true);
    G.daily(28);
    expect(s.govIncome).toBeGreaterThan(0);
    // The next vote never asks the same question again straight away.
    G.daily(20 + VOTE_EVERY);
    expect(G.vote?.question).not.toBe("mascot");
  }, 60_000);

  it("petitions grow with signatures; accepting and building it keeps the promise", () => {
    const g = town();
    const G = g.gov, s = g.sim, c = g.city;
    const rep0 = g.civics.reputation;
    // Remove every library so a library is wanted somewhere.
    for (const b of [...c.buildings.values()]) if (b.kind === "library" || b.kind === "park" || b.kind === "clinic" || b.kind === "busstop") c.buildings.delete(b.id);
    let d = 5;
    G.daily(d);
    expect(G.petitions.length).toBe(1);
    const p = G.petitions[0];
    for (d = 6; p.state === "growing" && d < 80; d++) G.daily(d);
    expect(p.state).toBe("presented");
    expect(G.answer(p.id, true).ok).toBe(true);
    // Build one in that district (straight into the table; the check reads kinds and district names).
    const spot = [...c.buildings.values()].find((b) => c.districtName(b.x, b.z) === p.district)!;
    c.buildings.set(99900, { id: 99900, kind: p.want, x: spot.x, z: spot.z, rot: 0, variant: 0, w: 1, d: 1 });
    G.daily(d);
    expect(p.state).toBe("done");
    expect(g.civics.reputation).toBe(Math.min(100, rep0 + 4));
    void s;
  }, 60_000);

  it("a small earthquake brings repairs; flu has a peak that a vaccination drive shortens; short power means a blackout", () => {
    const g = town();
    const G = g.gov, s = g.sim;
    let d = 0;
    while (!G.quakes && d < 2000) G.daily(d++);
    expect(G.quakes).toBe(1);
    expect(g.civics.troubles.length).toBeGreaterThan(0);
    G.flu = { start: d, end: d + 10, peak: 0.08, vaccinated: false, stayHome: false };
    const mid = G.sickShare(d + 5);
    expect(mid).toBeGreaterThan(G.sickShare(d + 1));
    expect(G.vaccinate().ok).toBe(true);
    expect(G.sickShare(d + 2)).toBeLessThan(mid);
    expect(G.flu!.end).toBeLessThanOrEqual(G["lastDay"] + 4);
    s.serviceShare.power = 0.5;
    g.climate.force("heatwave", d + 30);
    G.daily(d + 30);
    expect(G.blackoutTonight(d + 30)).toBe(true);
    expect(s.govHappiness).toBeLessThan(0);
  }, 60_000);

  it("saves and loads; damaged blocks load as calm", () => {
    const g = town();
    const G = g.gov;
    G.crisis = { since: 3, choice: "tax", good: 1 };
    G.strike = { sector: "health", start: 4, end: 6, negotiated: false };
    G.vote = { question: "twinTown", day: 30, campaign: -1, town: 2 };
    G.mascot = true;
    const snap = JSON.stringify(G.save());
    G.load(JSON.parse(snap));
    expect(JSON.stringify(G.save())).toBe(snap);
    G.load({ crisis: { choice: "bribe" }, strike: { sector: "pirates" }, vote: { question: "x" }, petitions: [{ want: "casino" }], flu: { peak: 9 } });
    expect(G.crisis?.choice).toBeNull();
    expect(G.strike).toBeNull();
    expect(G.vote).toBeNull();
    expect(G.petitions).toEqual([]);
    expect(G.flu!.peak).toBeLessThanOrEqual(0.2);
  }, 60_000);
});

describe("challenge mode, rankings, campaign, New Game Plus (phase 4, X2)", () => {
  it("challenge mode is won by reaching the goal and lost by a long unhappy spell; the city carries on", () => {
    const g = town();
    const C = g.challenge;
    expect(C.start(0).ok).toBe(true);
    expect(C.start(0).ok).toBe(false);
    g.challenge.read = () => ({ population: CHALLENGE.population, happiness: 0.6, crisisDays: 0, reputation: 50, biodiversity: 0.3, culture: 0.2 });
    C.daily(1);
    expect(C.state!.end).toBe("won");
    expect(C.won).toBe(1);
    C.start(2);
    g.challenge.read = () => ({ population: 2000, happiness: 0.2, crisisDays: 0, reputation: 50, biodiversity: 0.3, culture: 0.2 });
    for (let d = 3; d < 3 + CHALLENGE.sadDays; d++) C.daily(d);
    expect(C.state!.end).toBe("sad");
    expect(C.lost).toBe(1);
    expect(C.takeNews().map((n) => n.key)).toEqual(expect.arrayContaining(["news.challengeWon", "news.challengeLost"]));
    C.start(40);
    expect(C.giveUp(41).ok).toBe(true);
    expect(C.lost).toBe(2);
  }, 60_000);

  it("rankings list the town and its four neighbours, best first", () => {
    const g = town();
    g.region.computeLinks();
    for (const cat of ["population", "happiness", "nature", "culture"] as const) {
      const rows = g.challenge.ranking(cat, 50);
      expect(rows.length).toBe(5);
      expect(rows.filter((r) => r.town === -1).length).toBe(1);
      for (let i = 1; i < rows.length; i++) expect(rows[i - 1].value).toBeGreaterThanOrEqual(rows[i].value);
    }
  }, 60_000);

  it("the campaign is five built-in scenarios in order", () => {
    for (const k of CAMPAIGN) expect(SAMPLE_SCENARIOS.some((s) => s.key === k)).toBe(true);
    expect(campaignNext(0)).toBe(0);
    expect(campaignNext(3)).toBe(3);
    expect(campaignNext(CAMPAIGN.length)).toBeNull();
  });

  it("New Game Plus carries your own life into a fresh town and gives it a head start", () => {
    const g = town();
    g.life.wallet = 10000;
    g.life.give("bonsai", 2);
    g.life.home.push("sofa");
    g.activities.unlocked.firstSteps = 3;
    g.economy.chooseCareer("chef");
    for (let i = 0; i < 5; i++) g.economy.shiftDone("cafe");
    g.homeplan.floors = 2;
    g.homeplan.rooms = [["kitchen"], ["study"]];
    const carry = JSON.parse(JSON.stringify(g.carryOver()));
    const h = new Game(99);
    const money = h.sim.money;
    expect(h.applyCarry(carry)).toBe(true);
    expect(h.life.wallet).toBe(5000);
    expect(h.life.inventory.bonsai).toBe(2);
    expect(h.life.home).toEqual(["sofa"]);
    expect(h.activities.unlocked.firstSteps).toBe(3);
    expect(h.economy.career).toBe("chef");
    expect(h.economy.level("chef")).toBe(2);
    expect(h.homeplan.has("study")).toBe(true);
    expect(h.challenge.ngPlus).toBe(1);
    expect(h.sim.money).toBe(Math.round(money * 1.2));
    expect(h.city.buildings.size).toBe(0);
    expect(new Game(5).applyCarry({ v: 2 })).toBe(false);
    expect(new Game(5).applyCarry("nope")).toBe(false);
  }, 60_000);
});
