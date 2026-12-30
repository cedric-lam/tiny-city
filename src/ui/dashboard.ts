// City report (C3, C6): money, population, happiness, demand, service coverage, tax and funding, policies,
// milestones, a 30-day chart, district reports and the news feed. Reads Game, changes it only through the
// simulation's setters. All text from i18n.
import { BUS, CAR, CYCLIST } from "../game/traffic";
import { BUILDING_KINDS, CATALOG, type BuildingKind } from "../game/catalog";
import { brandName, MARKETS, SECTORS } from "../game/economy";
import type { Game } from "../game/game";
import { MILESTONES, POLICIES, SERVICES, type NewsItem } from "../game/sim";
import { advise } from "../game/advice";
import { CITY_GOALS, STAGES, STAGE_REWARD } from "../game/goals";
import { el, LEVEL_NAMES } from "./hud";
import { districtName, getLang, kindName, onLangChange, t, type StringKey } from "./i18n";
import { icon } from "./icons";
import { teamName } from "./culture-text";

const SERVICE_KEYS: Record<string, StringKey> = {
  power: "svc.power", water: "svc.water", waste: "svc.waste", fire: "svc.fire", health: "svc.health", education: "svc.education",
  library: "svc.library", safety: "svc.safety", transport: "svc.transport", parks: "svc.parks", internet: "svc.internet",
};

/** News line in the current language. */
/** An invitation's words (phase 6, AK), with the friend's, the sister's and the niece's names filled in. */
export function inviteText(type: string, v: Record<string, unknown>): string {
  return t(`lifestyle.inv.${type}` as StringKey, { name: String(v.name ?? ""), sister: t(`lifestyle.sister.${v.sister}` as StringKey), niece: t(`lifestyle.niece.${v.niece}` as StringKey) });
}

export function newsText(n: NewsItem): string {
  const v = { ...(n.vars ?? {}) };
  if (n.key === "news.milestone") {
    const list = String(v.unlocks ?? "").split(",").filter(Boolean).map(kindName).join(", ");
    v.unlocks = list ? t("news.unlocks", { list }) : "";
  }
  if (typeof v.place === "string") v.place = districtName(v.place);
  if (typeof v.town === "number") v.town = t(`region.town.${v.town}` as StringKey);
  if (typeof v.career === "string") v.career = t(`career.${v.career}` as StringKey);
  if (typeof v.venue === "string") v.venue = kindName(v.venue);
  if (v.team !== undefined) v.team = teamName(v.team);
  if (typeof v.sector === "string") v.sector = t(`sector.${v.sector}` as StringKey);
  if (typeof v.want === "string") v.want = kindName(v.want);
  if (typeof v.reason === "string") v.reason = t(`challenge.end.${v.reason}` as StringKey);
  // Phase 6, AJ: neighbourhoods.
  if (typeof v.identity === "string") v.identity = t(`hood.id.${v.identity}` as StringKey);
  if (typeof v.fest === "string") v.fest = t(`hood.fest.${v.fest}` as StringKey);
  if (typeof v.other === "string") v.other = districtName(v.other);
  // Phase 6, AK: player life 2.
  if (typeof v.hobby === "string") v.hobby = t(`lifestyle.hobby.${v.hobby}` as StringKey);
  if (typeof v.skill === "number") v.skill = t(`lifestyle.skill.${v.skill}` as StringKey);
  if (typeof v.job === "string") v.job = t(`lifestyle.side.${v.job}` as StringKey);
  if (typeof v.reno === "string") v.reno = t(`lifestyle.reno.${v.reno}` as StringKey);
  if (typeof v.trick === "string") v.trick = t(`lifestyle.trick.${v.trick}` as StringKey);
  if (typeof v.pet === "number") v.pet = t(`lifestyle.petName.${v.pet}` as StringKey);
  if (typeof v.house === "number") v.house = LEVEL_NAMES[getLang()][v.house - 1] ?? "";
  if (typeof v.inv === "string") v.inv = inviteText(v.inv, v);
  // Phase 6, AN: shops (the kind is named shopKind so older news with a "kind" stays as it was).
  if (typeof v.brand === "number" && typeof v.shopKind === "string") v.brand = t(`brand.${brandName(v.shopKind as BuildingKind, v.brand)}` as StringKey);
  if (typeof v.shopKind === "string") v.shopKind = kindName(v.shopKind);
  // Phase 6, AL.
  if (typeof v.mishap === "string") v.mishap = t(`mob.mishap.${v.mishap}` as StringKey);
  const key = n.key as StringKey;
  return t(key, v);
}

const fmt = (n: number) => Math.round(n).toLocaleString();
const pct = (n: number) => `${Math.round(n * 100)}%`;

export class Dashboard {
  /** Set by main: move the camera to a place. */
  onGo: (x: number, z: number) => void = () => {};
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private timer = 0;

  constructor(private game: Game) {
    this.root = el("div", { id: "dashboard", class: "sheet", role: "dialog", "aria-modal": "false" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "dash-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("dash.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("dash.title"));
      if (this.open) this.render();
    };
    relabel();
    onLangChange(relabel);
    this.root.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.toggle(false);
    });
  }

  toggle(on = !this.open): void {
    this.open = on;
    this.root.style.display = on ? "flex" : "none";
    if (on) {
      this.game.sim.refresh();
      this.render();
      (this.root.querySelector("#dash-close") as HTMLButtonElement | null)?.focus();
    }
  }

  get isOpen(): boolean {
    return this.open;
  }

  /** Called every frame; redraws twice a second while open (not while the player drags a slider). */
  update(dt: number): void {
    if (!this.open) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.5;
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && this.root.contains(active)) return;
    this.render();
  }

  private render(): void {
    const sim = this.game.sim;
    const b = this.body;
    b.textContent = "";
    const section = (key: StringKey) => {
      const s = el("section");
      s.append(el("h2", {}, t(key)));
      b.append(s);
      return s;
    };
    const kv = (parent: HTMLElement, key: StringKey, value: string) => {
      const row = el("div", { class: "kv" });
      row.append(el("span", {}, t(key)), el("b", {}, value));
      parent.append(row);
    };
    /** A bar with its value written next to it (never colour alone). */
    const bar = (parent: HTMLElement, label: string, v: number, signed = false) => {
      const row = el("div", { class: "bar" });
      const track = el("span", { class: "track", role: "meter", "aria-valuemin": signed ? "-100" : "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(v * 100)), "aria-label": label });
      const fill = el("span", { class: signed ? (v >= 0 ? "fill pos" : "fill neg") : v < 0.35 ? "fill low" : "fill" });
      fill.style.width = `${Math.min(100, Math.abs(v) * (signed ? 50 : 100))}%`;
      if (signed) fill.style.left = v >= 0 ? "50%" : `${50 - Math.min(50, Math.abs(v) * 50)}%`;
      track.append(fill);
      row.append(el("span", { class: "lbl" }, label), track, el("span", { class: "val" }, signed ? `${v >= 0 ? "+" : ""}${Math.round(v * 100)}` : pct(v)));
      parent.append(row);
    };

    // Advice first (phase 4, M): what the city needs now, in plain words.
    const adv = section("advice.title");
    adv.id = "dash-advice";
    const tips = advise(this.game, 4);
    if (!tips.length) adv.append(el("div", { class: "dim" }, t("advice.none")));
    for (const a of tips) adv.append(el("div", { class: "tip" }, `${icon("○")} ${t(a.key as StringKey, a.vars)}`));

    const money = section("dash.money");
    kv(money, "dash.money", fmt(sim.money));
    kv(money, "dash.income", `+${fmt(sim.income)}`);
    kv(money, "dash.upkeep", `-${fmt(sim.upkeep)}`);
    const tax = el("label", { class: "slider" });
    const taxIn = el("input", { type: "range", min: "0", max: "20", step: "1", value: String(Math.round(sim.taxRate * 100)) });
    const taxVal = el("b", {}, `${Math.round(sim.taxRate * 100)}%`);
    taxIn.addEventListener("input", () => {
      sim.setTax(Number(taxIn.value) / 100);
      taxVal.textContent = `${taxIn.value}%`;
    });
    taxIn.addEventListener("change", () => (taxIn.blur(), sim.refresh(), this.render()));
    tax.append(el("span", {}, t("dash.tax")), taxIn, taxVal);
    const fundLbl = el("label", { class: "slider" });
    const fundIn = el("input", { type: "range", min: "50", max: "150", step: "5", value: String(Math.round(sim.funding * 100)) });
    const fundVal = el("b", {}, `${Math.round(sim.funding * 100)}%`);
    fundIn.addEventListener("input", () => {
      sim.setFunding(Number(fundIn.value) / 100);
      fundVal.textContent = `${fundIn.value}%`;
    });
    fundIn.addEventListener("change", () => (fundIn.blur(), sim.refresh(), this.render()));
    fundLbl.append(el("span", {}, t("dash.funding")), fundIn, fundVal);
    money.append(tax, fundLbl);

    const people = section("dash.population");
    kv(people, "dash.population", `${fmt(sim.population)} / ${fmt(sim.capacity)}`);
    kv(people, "dash.jobs", `${fmt(sim.jobs)}`);
    bar(people, t("dash.happiness"), sim.happiness);
    bar(people, t("dash.landValue"), sim.avgLandValue);
    bar(people, t("dash.pollution"), sim.avgPollution);
    bar(people, t("dash.noise"), sim.avgNoise);
    people.append(el("div", { class: "note" }, t("dash.demand", { r: Math.round(sim.demand.r * 100), c: Math.round(sim.demand.c * 100), o: Math.round(sim.demand.o * 100) })));
    people.append(el("div", { class: "note" }, sim.incident ? t(`news.incident.${sim.incident}` as StringKey) : t("dash.incidentNone")));

    const tr = section("dash.transport");
    const traffic = this.game.traffic;
    let buses = 0, bikes = 0, cars = 0;
    for (const a of traffic.agents) {
      if (a.kind === BUS) buses++;
      else if (a.kind === CYCLIST) bikes++;
      else if (a.kind === CAR) cars++;
    }
    kv(tr, "dash.cars", fmt(cars));
    kv(tr, "dash.buses", `${fmt(buses)} · ${t("dash.stops", { n: traffic.busStops })}`);
    kv(tr, "dash.trains", fmt(this.game.transit.trainCount));
    kv(tr, "dash.bikes", fmt(bikes));
    bar(tr, t("dash.congestion"), traffic.congestion());

    const civ = this.game.civics;
    const life = section("dash.cityLife");
    bar(life, t("dash.educated"), civ.educated);
    bar(life, t("dash.health"), civ.health);
    kv(life, "dash.sick", fmt(civ.sick));
    bar(life, t("dash.strain"), civ.networkStrain);
    bar(life, t("dash.goods"), civ.goodsSupply);
    kv(life, "dash.tourists", `${fmt(civ.tourists)} · +${fmt(civ.tourismIncome)}`);
    bar(life, t("dash.culture"), civ.culture);
    bar(life, t("dash.reputation"), civ.reputation / 100);
    kv(life, "dash.election", t("dash.electionIn", { days: Math.max(0, civ.nextElection - this.game.clock.day), pct: Math.round(civ.voteShare(this.game.clock.day) * 100) }));
    if (civ.lastVote !== null) life.append(el("div", { class: "note" }, t("dash.lastVote", { pct: civ.lastVote, terms: civ.terms })));
    life.append(el("div", { class: "note" }, t("dash.extra", { amount: (sim.extraIncome >= 0 ? "+" : "") + fmt(sim.extraIncome) })));
    if (!civ.troubles.length) life.append(el("div", { class: "note" }, t("dash.noTrouble")));
    civ.troubles.forEach((tr, i) => {
      const row = el("div", { class: "row wrap" });
      row.append(el("span", { class: "grow" }, t(`trouble.${tr.kind}` as StringKey, { place: districtName(this.game.city.districtName(Math.floor(tr.x), Math.floor(tr.z))) })));
      const fix = el("button", {}, t("dash.fix"));
      fix.addEventListener("click", () => {
        civ.fixNow(i);
        this.render();
      });
      const go = el("button", {}, t("places.go"));
      go.addEventListener("click", () => this.onGo(tr.x, tr.z));
      row.append(fix, go);
      life.append(row);
    });

    // Economy (phase 4, T): sectors, jobs and wages, unemployment, rent, trade, market prices and brands.
    const E = this.game.economy;
    const eco = section("econ.title");
    eco.id = "dash-economy";
    for (const k of SECTORS) {
      const st = E.sectors[k];
      if (st.jobs) eco.append(el("div", { class: "dim" }, t("econ.sectorRow", { sector: t(`econ.sector.${k}` as StringKey), filled: fmt(st.filled), jobs: fmt(st.jobs), wage: fmt(st.wage) })));
    }
    bar(eco, t("econ.unemployment"), E.unemployment);
    eco.append(el("div", {}, t("econ.rent", { rent: fmt(E.rent), pct: Math.round(E.rentShare * 100) })));
    eco.append(el("div", {}, t("econ.trade", { imports: fmt(E.imports), exports: fmt(E.exports) })));
    eco.append(el("div", { class: "note" }, t("econ.tradeNote")));
    eco.append(el("div", { class: "note" }, t("econ.effect", { amount: (sim.economyIncome >= 0 ? "+" : "") + fmt(sim.economyIncome) })));
    eco.append(el("h3", {}, t("econ.markets")));
    eco.append(el("div", { class: "dim" }, MARKETS.map((m) => t("econ.price", { market: t(`econ.market.${m}` as StringKey), n: Math.round(E.prices[m] * 100) })).join(" · ")));
    eco.append(el("h3", {}, t("econ.brands")));
    const shares = Object.entries(E.brandShares()) as [BuildingKind, number[]][];
    if (!shares.length) eco.append(el("div", { class: "dim" }, t("econ.noBrands")));
    for (const [kind, arr] of shares) {
      const list = arr.map((n, i) => [n, i] as const).filter(([n]) => n > 0).sort((a, c) => c[0] - a[0]).map(([n, i]) => `${t(`brand.${brandName(kind, i)}` as StringKey)} ${n}`).join(" · ");
      eco.append(el("div", { class: "dim" }, t("econ.brandRow", { kind: kindName(kind), list })));
    }

    const net = section("net.title");
    const nets = this.game.networks;
    net.append(el("div", { class: "note" }, t(nets.mode === "detailed" ? "net.detailed" : "net.simple")));
    if (nets.mode === "detailed") {
      if (!nets.stats.length) net.append(el("div", { class: "note" }, t("net.none")));
      for (const st of nets.stats.slice(0, 8)) net.append(el("div", { class: st.served < 0.95 ? "bad" : "dim" }, t("net.stat", { kind: t(`net.kind.${st.kind}` as StringKey), buildings: st.buildings, load: fmt(st.load), cap: fmt(st.capacity), pct: Math.round(st.served * 100) })));
    }

    const cov = section("dash.coverage");
    for (const s of SERVICES) bar(cov, t(SERVICE_KEYS[s]), sim.serviceShare[s]);

    const pol = section("dash.policies");
    for (const p of POLICIES) {
      const lab = el("label", { class: "check" });
      const box = el("input", { type: "checkbox" });
      box.checked = sim.policies[p];
      box.addEventListener("change", () => {
        sim.setPolicy(p, box.checked);
        sim.refresh();
        this.render();
      });
      lab.append(box, el("span", {}, p === "freeBuilding" ? t("dash.free") : t(`pol.${p}` as StringKey)));
      pol.append(lab);
    }

    const ms = section("dash.milestones");
    for (const m of MILESTONES) {
      const reached = sim.milestonesReached.includes(m);
      const unlocks = BUILDING_KINDS.filter((k) => (CATALOG[k].unlock ?? 0) === m).map(kindName);
      ms.append(el("div", { class: reached ? "ms done" : "ms" }, `${icon(reached ? "✔" : "○")} ${fmt(m)}${unlocks.length ? " · " + unlocks.join(", ") : ""}`));
    }

    const hist = section("dash.history");
    const canvas = el("canvas", { width: "320", height: "110", role: "img", "aria-label": t("dash.history") });
    if (sim.history.length < 2) hist.append(el("div", { class: "dim", id: "dash-history-empty" }, t("dash.historyEmpty")));
    else {
      hist.append(canvas);
      this.chart(canvas);
    }

    const dist = section("dash.districts");
    const table = el("table");
    for (const d of sim.districts) {
      if (!d.buildings) continue;
      const tr = el("tr");
      tr.append(el("td", {}, districtName(d.name)), el("td", {}, fmt(d.population)), el("td", {}, `${icon("☺")} ${pct(d.happiness)}`), el("td", {}, `${icon("◆")} ${pct(d.landValue)}`));
      table.append(tr);
    }
    dist.append(table);

    // Goals by stage (phase 4, M).
    const goals = section("goals.title");
    goals.id = "dash-goals";
    const G = this.game.goals;
    const cur = G.current();
    if (!cur) goals.append(el("div", { class: "dim" }, t("goals.allDone")));
    for (const st of STAGES) {
      const done = G.stageDone(st);
      if (st !== cur && !done) continue;
      const head = el("div", { class: done ? "ms done" : "ms" });
      head.append(el("b", {}, t(`goals.${st}` as StringKey)), " · ", t(done ? "goals.paid" : "goals.reward", { reward: fmt(sim.diff.sandbox ? 0 : STAGE_REWARD[st]) }));
      goals.append(head);
      if (st !== cur) continue;
      for (const goal of CITY_GOALS.filter((x) => x.stage === st)) goals.append(el("div", { class: G.done.has(goal.id) ? "ms done" : "ms" }, `${icon(G.done.has(goal.id) ? "✔" : "○")} ${t(`cgoal.${goal.id}` as StringKey)}`));
    }

    const news = section("dash.news");
    const list = el("ul", { class: "news" });
    for (const n of [...sim.news].reverse().slice(0, 12)) list.append(el("li", {}, `${t("dash.dayN", { day: n.day + 1 })} · ${newsText(n)}`));
    news.append(sim.news.length ? list : el("div", { class: "dim" }, t("dash.newsEmpty")));
  }

  /** Population (solid) and money (dashed) over the last 30 days, each scaled to its own range. */
  private chart(c: HTMLCanvasElement): void {
    const g = c.getContext("2d");
    if (!g) return;
    const h = this.game.sim.history;
    g.fillStyle = "#0a0f1a";
    g.fillRect(0, 0, c.width, c.height);
    if (h.length < 2) {
      g.fillStyle = "#7f8ba0";
      g.font = "12px sans-serif";
      g.fillText("…", 10, 20);
      return;
    }
    const line = (vals: number[], colour: string, dash: number[]) => {
      const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
      g.strokeStyle = colour;
      g.setLineDash(dash);
      g.lineWidth = 2;
      g.beginPath();
      vals.forEach((v, i) => {
        const x = 8 + (i / (vals.length - 1)) * (c.width - 16);
        const y = c.height - 10 - ((v - lo) / span) * (c.height - 24);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.stroke();
    };
    line(h.map((d) => d.population), "#e6c48a", []);
    line(h.map((d) => d.money), "#7ab8e8", [5, 4]);
    g.setLineDash([]);
    g.fillStyle = "#e6c48a";
    g.font = "11px sans-serif";
    g.fillText(`— ${t("dash.population")}`, 8, 12);
    g.fillStyle = "#7ab8e8";
    g.fillText(`- - ${t("dash.money")}`, 150, 12);
  }
}
