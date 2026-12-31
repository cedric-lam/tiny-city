// Council and challenges (phase 4, X): today's challenges with their choices (budget crisis, strike, flu,
// blackout), the coming referendum, petitions, every policy with its trade-offs, challenge mode, the
// regional rankings, the campaign, personal records and New Game Plus. Records and campaign progress are kept
// in this browser (localStorage), across cities.
import type { Game } from "../game/game";
import { CHALLENGE, CAMPAIGN, RANK_CATEGORIES, campaignNext } from "../game/challenge";
import { CAMPAIGN_COST, CRISIS_CHOICES, LOAN, LOAN_DAYS, LOAN_PAY } from "../game/governance";
import { SAMPLE_SCENARIOS } from "../game/scenario";
import { POLICIES } from "../game/sim";
import { el } from "./hud";
import { districtName, kindName, onLangChange, t, translateMessage, type StringKey } from "./i18n";
import { confirmBox } from "./modal";

const fmt = (n: number) => Math.round(n).toLocaleString();
const CAMPAIGN_KEY = "tiny-city.campaign";
const RECORDS_KEY = "tiny-city.records";
export const NGPLUS_KEY = "tiny-city.ngplus";

interface Records {
  population: number;
  happiness: number;
  money: number;
  challenges: number;
  ngPlus: number;
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    return v && typeof v === "object" ? { ...fallback, ...v } : fallback;
  } catch {
    return fallback;
  }
}

export class CouncilSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private timer = 0;
  private status = "";

  constructor(private game: Game) {
    this.root = el("div", { id: "council", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "council-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("council.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("council.title"));
      if (this.open) this.render();
    };
    relabel();
    onLangChange(relabel);
  }

  toggle(on = !this.open): void {
    this.open = on;
    this.root.style.display = on ? "flex" : "none";
    if (on) {
      this.status = "";
      this.render();
      (this.root.querySelector("#council-close") as HTMLButtonElement | null)?.focus();
    }
  }

  /** Called every frame: keeps records and campaign progress, redraws now and then while open. */
  update(dt: number): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 3;
    this.keepRecords();
    if (!this.open) return;
    if (this.root.contains(document.activeElement) && document.activeElement !== this.root.querySelector("#council-close")) return;
    this.render();
  }

  private keepRecords(): void {
    const g = this.game, s = g.sim;
    try {
      const r = readJSON<Records>(RECORDS_KEY, { population: 0, happiness: 0, money: 0, challenges: 0, ngPlus: 0 });
      const next: Records = { population: Math.max(r.population, s.population), happiness: Math.max(r.happiness, s.population >= 500 ? Math.round(s.happiness * 100) : 0), money: Math.max(r.money, Math.round(s.money)), challenges: Math.max(r.challenges, g.challenge.won), ngPlus: Math.max(r.ngPlus, g.challenge.ngPlus) };
      if (JSON.stringify(next) !== JSON.stringify(r)) localStorage.setItem(RECORDS_KEY, JSON.stringify(next));
      // A won campaign chapter unlocks the next one.
      const a = g.scenario.active;
      const done = this.campaignDone();
      if (a && a.status === "won" && a.scenario.key === CAMPAIGN[done]) localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({ done: done + 1 }));
    } catch {
      // Storage blocked: records simply are not kept.
    }
  }

  private campaignDone(): number {
    const v = readJSON<{ done: number }>(CAMPAIGN_KEY, { done: 0 }).done;
    return Number.isInteger(v) && v >= 0 ? Math.min(CAMPAIGN.length, v) : 0;
  }

  private render(): void {
    const g = this.game, G = g.gov, Ch = g.challenge, s = g.sim, day = g.clock.day;
    const b = this.body;
    b.replaceChildren();
    const section = (key: StringKey, id: string) => {
      const sec = el("section", { id });
      sec.append(el("h2", {}, t(key)));
      b.append(sec);
      return sec;
    };
    const button = (parent: HTMLElement, text: string, fn: () => { ok: boolean; message: string }, disabled = false) => {
      const x = el("button", {}, text);
      x.disabled = disabled;
      x.addEventListener("click", () => {
        this.status = translateMessage(fn().message);
        this.render();
      });
      parent.append(x);
      return x;
    };
    // Today's challenges (with the last action's result on top).
    const now = section("council.now", "council-now");
    if (this.status) now.append(el("div", { class: "note status", role: "status" }, this.status));
    let any = false;
    if (G.crisis) {
      any = true;
      now.append(el("div", { class: "bad" }, t("council.crisis", { days: day - G.crisis.since })));
      if (!G.crisis.choice) {
        for (const c of CRISIS_CHOICES) {
          const r = el("div", { class: "row wrap" });
          r.append(el("span", { class: "grow dim" }, t(`council.crisis.${c}.fx` as StringKey, { loan: fmt(LOAN), pay: LOAN_PAY, days: LOAN_DAYS })));
          button(r, t(`council.crisis.${c}` as StringKey), () => G.chooseCrisis(c)).dataset.crisis = c;
          now.append(r);
        }
      } else now.append(el("div", { class: "dim" }, t("council.crisisChosen", { choice: t(`council.crisis.${G.crisis.choice}` as StringKey) })));
    }
    if (G.loanLeft) now.append(el("div", { class: "dim" }, t("council.loan", { pay: LOAN_PAY, days: G.loanLeft })));
    if (G.strike) {
      any = true;
      now.append(el("div", { class: "bad" }, t("council.strike", { sector: t(`sector.${G.strike.sector}` as StringKey), days: Math.max(0, G.strike.end - day + 1) })));
      if (!G.strike.negotiated) {
        const r = el("div", { class: "row wrap" });
        button(r, t("council.negotiate", { cost: fmt(G.negotiationCost()) }), () => G.negotiate()).id = "council-negotiate";
        r.append(el("span", { class: "dim" }, t("council.waitFx")));
        now.append(r);
      }
    }
    if (G.flu) {
      any = true;
      now.append(el("div", { class: "bad" }, t("council.flu", { pct: Math.round(G.sickShare(day) * 100) })));
      const r = el("div", { class: "row wrap" });
      button(r, t("council.vaccinate", { cost: fmt(3000 + s.population * 0.2) }), () => G.vaccinate(), G.flu.vaccinated);
      button(r, t("council.stayHome"), () => G.stayHome(), G.flu.stayHome);
      now.append(r);
    }
    if (G.blackoutTonight(day)) {
      any = true;
      now.append(el("div", { class: "bad" }, t("council.blackout")));
    }
    if (!any) now.append(el("div", { class: "dim" }, t("council.calm")));
    now.append(el("div", { class: "note" }, t("council.gentle")));

    // Referendum.
    const vt = section("council.vote", "council-vote");
    const V = G.vote;
    if (V) {
      const town = t(`region.town.${V.town}` as StringKey);
      vt.append(el("div", { class: "wish" }, t(`vote.q.${V.question}` as StringKey, { town })));
      vt.append(el("div", { class: "dim" }, t("council.voteIn", { days: Math.max(0, V.day - day), pct: Math.round(G.yesShare(V.question) * 100) })));
      vt.append(el("div", { class: "dim" }, t(`vote.fx.${V.question}` as StringKey, { town })));
      const r = el("div", { class: "row wrap" });
      button(r, t("council.campaignYes", { cost: fmt(CAMPAIGN_COST) }), () => G.campaign(1), V.campaign === 1).dataset.campaign = "yes";
      button(r, t("council.campaignNo", { cost: fmt(CAMPAIGN_COST) }), () => G.campaign(-1), V.campaign === -1).dataset.campaign = "no";
      button(r, t("council.neutral"), () => G.campaign(0), V.campaign === 0);
      vt.append(r);
    } else {
      // Twinning on request (phase 5, AB) with a linked neighbour.
      const tr = el("div", { class: "row wrap" });
      for (const town of G.linkedTowns()) if (!G.twinTowns.includes(town)) button(tr, t("council.proposeTwin", { town: t(`region.town.${town}` as StringKey) }), () => G.proposeTwin(town)).dataset.twin = String(town);
      if (tr.childElementCount) vt.append(tr);
    }
    if (!V) vt.append(el("div", { class: "dim" }, t("council.noVote", { days: ((20 - (day % 40)) % 40 + 40) % 40 })));
    for (const res of [...G.results].reverse().slice(0, 3)) vt.append(el("div", { class: "dim" }, t(res.passed ? "council.resultYes" : "council.resultNo", { q: t(`vote.short.${res.question}` as StringKey, { town: t(`region.town.${res.town}` as StringKey) }), pct: res.yes, day: res.day + 1 })));

    // Petitions.
    const pe = section("council.petitions", "council-petitions");
    const shown = [...G.petitions].reverse().slice(0, 5);
    if (!shown.length) pe.append(el("div", { class: "dim" }, t("council.noPetitions")));
    for (const p of shown) {
      const r = el("div", { class: "row wrap" });
      r.dataset.petition = String(p.id);
      const what = kindName(p.want), place = districtName(p.district);
      r.append(el("span", { class: "grow" }, t(`petition.${p.state}` as StringKey, { what, place, n: p.signatures, needed: p.needed, days: Math.max(0, p.deadline - day) })));
      if (p.state === "presented") {
        button(r, t("council.accept"), () => G.answer(p.id, true));
        button(r, t("council.decline"), () => G.answer(p.id, false));
      }
      pe.append(r);
    }

    // Policies and their trade-offs.
    const po = section("council.policies", "council-policies");
    for (const p of POLICIES) {
      if (p === "freeBuilding") continue;
      const lab = el("label", { class: "check" });
      const box = el("input", { type: "checkbox" }) as HTMLInputElement;
      box.checked = s.policies[p];
      box.dataset.policy = p;
      box.addEventListener("change", () => {
        s.setPolicy(p, box.checked);
        s.refresh();
        this.render();
      });
      lab.append(box, el("span", {}, t(`pol.short.${p}` as StringKey)));
      po.append(lab);
      po.append(el("div", { class: "dim tradeoff" }, `＋ ${t(`pol.pro.${p}` as StringKey)} · － ${t(`pol.con.${p}` as StringKey)}`));
    }

    // Challenge mode.
    const cm = section("council.challenge", "council-challenge");
    const st = Ch.state;
    cm.append(el("div", { class: "note" }, t("council.challengeRules", { pop: fmt(CHALLENGE.population), happy: Math.round(CHALLENGE.happiness * 100), days: CHALLENGE.days, crisis: CHALLENGE.crisisDays, sad: CHALLENGE.sadDays })));
    if (st && !st.end) {
      cm.append(el("div", { class: "wish" }, t("council.challengeOn", { days: Ch.daysLeft(day), pop: fmt(s.population), happy: Math.round(s.happiness * 100) })));
      button(cm, t("council.giveUp"), () => Ch.giveUp(day));
    } else {
      if (st?.end) cm.append(el("div", { class: st.end === "won" ? "wish" : "bad" }, t(`challenge.end.${st.end}` as StringKey)));
      const go = el("button", { id: "challenge-start" }, t("council.startChallenge"));
      go.addEventListener("click", async () => {
        if (!(await confirmBox(t("council.startConfirm"), t("council.startChallenge")))) return;
        this.status = translateMessage(Ch.start(g.clock.day).message);
        this.render();
      });
      cm.append(go);
    }
    cm.append(el("div", { class: "dim" }, t("council.challengeCount", { won: Ch.won, lost: Ch.lost })));

    // Rankings.
    const rk = section("council.rankings", "council-rankings");
    for (const cat of RANK_CATEGORIES) {
      const rows = Ch.ranking(cat, day);
      const pos = rows.findIndex((r) => r.town === -1) + 1;
      const leader = rows[0].town === -1 ? t("council.us") : t(`region.town.${rows[0].town}` as StringKey);
      rk.append(el("div", {}, t("council.rank", { cat: t(`rank.${cat}` as StringKey), pos, n: rows.length, leader })));
    }

    // Campaign.
    const cp = section("council.campaign", "council-campaign");
    const done = this.campaignDone();
    const next = campaignNext(done);
    CAMPAIGN.forEach((key, i) => {
      const sc = SAMPLE_SCENARIOS.find((x) => x.key === key);
      if (!sc) return;
      const r = el("div", { class: "row wrap" });
      const name = t(`scn.${key}.name` as StringKey);
      r.append(el("span", { class: "grow" + (i > done ? " dim" : "") }, t(i < done ? "campaign.done" : i === next ? "campaign.next" : "campaign.locked", { n: i + 1, name })));
      if (i === next) button(r, t("campaign.play"), () => g.startScenario(sc)).dataset.chapter = String(i);
      cp.append(r);
    });
    if (next === null) cp.append(el("div", { class: "wish" }, t("campaign.complete")));
    cp.append(el("div", { class: "note" }, t("campaign.note")));

    // Records and New Game Plus.
    const rc = section("council.records", "council-records");
    const rec = readJSON<Records>(RECORDS_KEY, { population: 0, happiness: 0, money: 0, challenges: 0, ngPlus: 0 });
    rc.append(el("div", { class: "dim" }, t("council.recordsRow", { pop: fmt(rec.population), happy: rec.happiness, money: fmt(rec.money), won: rec.challenges, ng: rec.ngPlus })));
    rc.append(el("div", {}, Ch.ngPlus ? t("council.ngRound", { n: Ch.ngPlus }) : t("council.ngFirst")));
    const ng = el("button", { id: "ngplus" }, t("council.ngStart"));
    ng.addEventListener("click", async () => {
      if (!(await confirmBox(t("council.ngConfirm"), t("council.ngStart")))) return;
      try {
        const map = Math.floor(Math.random() * 2 ** 30);
        localStorage.setItem(NGPLUS_KEY, JSON.stringify({ map, size: g.city.size, style: g.city.mapStyle, carry: g.carryOver() }));
        location.reload();
      } catch {
        this.status = t("council.ngBlocked");
        this.render();
      }
    });
    rc.append(ng);
    rc.append(el("div", { class: "note" }, t("council.ngNote")));
  }
}
