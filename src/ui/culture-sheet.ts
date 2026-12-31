// Culture and tourism (phase 4, W1–W2): tonight's shows, the town festivals, the league table and results,
// the marathon with sign-up, and tourism (visitors, beds, crowding, reviews and the two tourism policies).
import type { Game } from "../game/game";
import { FESTIVALS, MARATHON_ROADS, ROUNDS, type FestivalId } from "../game/culture";
import type { PolicyId } from "../game/sim";
import { el } from "./hud";
import { kindName, onLangChange, t, translateMessage, type StringKey } from "./i18n";
import { cultureVars, stars, teamName, titleOf } from "./culture-text";

const fmt = (n: number) => Math.round(n).toLocaleString();

export class CultureSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private timer = 0;
  private status = "";

  constructor(private game: Game) {
    this.root = el("div", { id: "culture", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "culture-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("culture.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("culture.title"));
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
      (this.root.querySelector("#culture-close") as HTMLButtonElement | null)?.focus();
    }
  }

  update(dt: number): void {
    if (!this.open) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 3;
    if (this.root.contains(document.activeElement) && document.activeElement !== this.root.querySelector("#culture-close")) return;
    this.render();
  }

  private render(): void {
    const g = this.game, C = g.culture, s = g.sim, day = g.clock.day;
    const b = this.body;
    b.replaceChildren();
    const section = (key: StringKey, id: string) => {
      const sec = el("section", { id });
      sec.append(el("h2", {}, t(key)));
      b.append(sec);
      return sec;
    };
    const bar = (parent: HTMLElement, label: string, v: number, low: boolean) => {
      const row = el("div", { class: "bar" });
      const track = el("span", { class: "track", role: "meter", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(v * 100)), "aria-label": label });
      const fill = el("span", { class: low ? "fill low" : "fill" });
      fill.style.width = `${Math.min(100, Math.round(v * 100))}%`;
      track.append(fill);
      row.append(el("span", { class: "lbl" }, label), track, el("span", { class: "val" }, `${Math.round(v * 100)}%`));
      parent.append(row);
    };
    if (this.status) b.append(el("div", { class: "note status", role: "status" }, this.status));

    // Shows and festivals.
    const sh = section("culture.shows", "culture-shows");
    const th = C.count("theatre"), ci = C.count("cinema");
    if (th) {
      const p = C.show("theatre", day);
      sh.append(el("div", {}, t("culture.play", { title: titleOf(p.adj, p.noun), genre: t(`genre.${p.genre}` as StringKey) })));
    }
    if (ci) {
      const f = C.show("cinema", day);
      sh.append(el("div", {}, t("culture.film", { title: titleOf(f.adj, f.noun), genre: t(`genre.${f.genre}` as StringKey) })));
    }
    if (!th && !ci) sh.append(el("div", { class: "dim" }, t("culture.noVenues")));
    else sh.append(el("div", { class: "dim" }, t("culture.audience", { n: fmt(C.audience) })));
    for (const id of Object.keys(FESTIVALS) as FestivalId[]) {
      const fdef = FESTIVALS[id];
      const doy = g.clock.dayOfYear;
      const inDays = ((fdef.from - doy) % 365 + 365) % 365;
      const name = t(`fest.${id}` as StringKey);
      const line = C.festival === id ? t("culture.festNow", { name }) : C.canHold(id) ? t("culture.festIn", { name, n: inDays }) : t("culture.festNeeds", { name, kinds: fdef.needs.map(kindName).join(" / ") });
      sh.append(el("div", { class: C.festival === id ? "wish" : "dim" }, line));
    }

    // League.
    const lg = section("culture.league", "culture-league");
    lg.append(el("div", { class: "dim" }, t("culture.season", { season: C.season, round: C.round, rounds: ROUNDS, titles: C.titles })));
    const table = el("table", { class: "league" });
    const hr = el("tr");
    for (const k of ["league.pos", "league.team", "league.p", "league.w", "league.d", "league.l", "league.gd", "league.pts"] as StringKey[]) hr.append(el("th", {}, t(k)));
    table.append(hr);
    C.sortedTable().forEach((r, i) => {
      const tr = el("tr", { class: r.team === 0 ? "us" : "" });
      for (const v of [i + 1, teamName(g.culture.teamCode(r.team)), r.played, r.won, r.drawn, r.lost, r.goalsFor - r.goalsAgainst, r.points]) tr.append(el("td", {}, String(v)));
      table.append(tr);
    });
    lg.append(table);
    const ours = C.results.filter((m) => m.home === 0 || m.away === 0).slice(-3).reverse();
    for (const m of ours) {
      const home = m.home === 0;
      lg.append(el("div", { class: "dim" }, t("culture.result", { day: m.day + 1, us: home ? m.hg : m.ag, them: home ? m.ag : m.hg, team: teamName(g.culture.teamCode(home ? m.away : m.home)), where: t(home ? "culture.home" : "culture.away") })));
    }
    lg.append(el("div", { class: "note" }, t(C.count("stadium") ? "culture.stadiumNote" : "culture.noStadium")));

    // Marathon.
    const mr = section("culture.marathon", "culture-marathon");
    const n = C.nextMarathon(day);
    const roadsOk = C.roadTiles() >= MARATHON_ROADS;
    mr.append(el("div", {}, roadsOk ? (n === 0 ? t("culture.marathonToday") : t("culture.marathonIn", { n })) : t("culture.marathonRoads", { n: MARATHON_ROADS })));
    if (C.signedUp >= 0) mr.append(el("div", { class: "wish" }, t("culture.signedUp")));
    else if (roadsOk) {
      const btn = el("button", { id: "marathon-signup" }, t("culture.signUp"));
      btn.addEventListener("click", () => {
        this.status = translateMessage(C.signUp(day).message);
        this.render();
      });
      btn.disabled = n > 14;
      mr.append(btn);
    }
    if (C.finished) mr.append(el("div", { class: "dim" }, t("culture.finished", { n: C.finished })));

    // Tourism.
    const to = section("culture.tourism", "culture-tourism");
    to.append(el("div", {}, t("culture.visitors", { n: fmt(C.visitors), stay: fmt(C.stayers), beds: fmt(C.beds) })));
    bar(to, t("culture.occupancy"), C.occupancy, false);
    bar(to, t("culture.crowding"), Math.min(1, C.crowding / 0.8), C.crowding > 0.4);
    to.append(el("div", { class: C.crowding > 0.4 ? "bad" : "dim" }, t(C.crowding > 0.4 ? "culture.overtourism" : "culture.notCrowded", { pct: Math.round(C.crowding * 100) })));
    to.append(el("div", {}, t("culture.rating", { stars: stars(C.rating), n: C.rating.toFixed(1) })));
    for (const r of [...C.reviews].reverse().slice(0, 4)) {
      to.append(el("div", { class: "dim" }, `${stars(r.stars)} ${t(`review.${r.topic}.${r.good ? "good" : "bad"}` as StringKey, cultureVars({ place: r.place ? kindName(r.place) : "" }))}`));
    }
    for (const p of ["touristTax", "visitorCap"] as PolicyId[]) {
      const lab = el("label", { class: "check" });
      const box = el("input", { type: "checkbox" }) as HTMLInputElement;
      box.checked = s.policies[p];
      box.dataset.policy = p;
      box.addEventListener("change", () => {
        s.setPolicy(p, box.checked);
        this.render();
      });
      lab.append(box, el("span", {}, t(`pol.${p}` as StringKey)));
      to.append(lab);
    }
    to.append(el("div", { class: "note" }, t("culture.income", { n: fmt(C.income) })));
  }
}
