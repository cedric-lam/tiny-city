// Local media (phase 4, W3): the paper's front page, tonight's TV, the town feed (a gentle social-media
// parody) and the forecast. All text from i18n.
import type { Game } from "../game/game";
import { FESTIVALS, type FestivalId } from "../game/culture";
import { el } from "./hud";
import { onLangChange, t, type StringKey } from "./i18n";
import { newsText } from "./dashboard";
import { cultureVars, stars, teamName } from "./culture-text";
import { icon } from "./icons";

type Tab = "paper" | "tv" | "feed" | "forecast";
const TABS: Tab[] = ["paper", "tv", "feed", "forecast"];

export class MediaSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private tabs: HTMLElement;
  private open = false;
  private tab: Tab = "paper";
  private timer = 0;

  constructor(private game: Game) {
    this.root = el("div", { id: "media", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "media-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.tabs = el("div", { class: "row wrap tabs", role: "tablist" });
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.tabs, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("media.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("media.title"));
      if (this.open) this.render();
    };
    relabel();
    onLangChange(relabel);
  }

  toggle(on = !this.open): void {
    this.open = on;
    this.root.style.display = on ? "flex" : "none";
    if (on) {
      this.render();
      (this.root.querySelector("#media-close") as HTMLButtonElement | null)?.focus();
    }
  }

  update(dt: number): void {
    if (!this.open) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 4;
    if (this.root.contains(document.activeElement) && document.activeElement !== this.root.querySelector("#media-close")) return;
    this.render();
  }

  private render(): void {
    this.tabs.replaceChildren();
    for (const k of TABS) {
      const b = el("button", { role: "tab", "aria-selected": String(k === this.tab), id: `media-tab-${k}` }, t(`media.tab.${k}` as StringKey));
      b.addEventListener("click", () => {
        this.tab = k;
        this.render();
      });
      this.tabs.append(b);
    }
    const b = this.body;
    b.replaceChildren();
    const g = this.game, M = g.media, C = g.culture, day = g.clock.day;
    const sec = el("section", { id: `media-${this.tab}` });
    b.append(sec);
    const fc = (d: { day: number; weather: string; spell: string | null }) => `${t("dash.dayN", { day: d.day + 1 })}: ${d.spell ? t(`forecast.${d.spell}` as StringKey) : t(`climate.weather.${d.weather}` as StringKey)}`;
    if (this.tab === "paper") {
      sec.append(el("h2", { class: "masthead" }, t("media.masthead")));
      sec.append(el("div", { class: "dim" }, t("media.edition", { day: day + 1 })));
      const fp = M.frontPage(day);
      sec.append(el("h3", { class: "headline" }, fp.headline ? newsText(fp.headline) : t("media.quietDay")));
      for (const n of fp.more) sec.append(el("div", {}, `• ${newsText(n)}`));
      sec.append(el("h3", {}, t("media.weather")));
      sec.append(el("div", { class: "dim" }, fp.forecast.map(fc).join(" · ")));
      sec.append(el("h3", {}, t("media.sport")));
      const top = C.sortedTable();
      const pos = top.findIndex((r) => r.team === 0) + 1;
      sec.append(el("div", { class: "dim" }, t("media.table", { first: teamName(C.teamCode(top[0].team)), pos, pts: top[pos - 1].points })));
      const rv = C.reviews[C.reviews.length - 1];
      if (rv) {
        sec.append(el("h3", {}, t("media.review")));
        sec.append(el("div", { class: "dim" }, `${stars(rv.stars)} ${t(`review.${rv.topic}.${rv.good ? "good" : "bad"}` as StringKey, { place: rv.place ? t(`kind.${rv.place}` as StringKey) : "" })}`));
      }
      sec.append(el("div", { class: "note" }, t("media.paperNote")));
    } else if (this.tab === "tv") {
      sec.append(el("h2", {}, t("media.tvTitle")));
      for (const slot of M.tvGuide(day)) sec.append(el("div", { class: "kv" }, `${slot.time} · ${t(slot.key as StringKey, cultureVars(slot.vars))}`));
      sec.append(el("div", { class: "note" }, t("media.tvNote")));
    } else if (this.tab === "feed") {
      sec.append(el("h2", {}, t("media.feedTitle")));
      if (!M.feed.length) sec.append(el("div", { class: "dim" }, t("media.feedEmpty")));
      for (const p of [...M.feed].reverse().slice(0, 12)) {
        const card = el("div", { class: "post" });
        card.append(el("div", { class: "who" }, `@${p.author.replace(/\s+/g, "_")} · ${t("dash.dayN", { day: p.day + 1 })}`));
        card.append(el("div", {}, t(p.key as StringKey, cultureVars(p.vars))));
        card.append(el("div", { class: "dim" }, `${icon("♥")} ${p.likes}`));
        sec.append(card);
      }
      sec.append(el("div", { class: "note" }, t("media.feedNote")));
    } else {
      sec.append(el("h2", {}, t("media.forecastTitle")));
      for (const d of M.forecast(day, 5)) sec.append(el("div", { class: d.spell ? "wish" : "" }, fc(d)));
      sec.append(el("h3", {}, t("media.coming")));
      const sun = (6 - (((day % 7) + 7) % 7) + 7) % 7;
      sec.append(el("div", { class: "dim" }, t("media.nextMatch", { n: sun })));
      sec.append(el("div", { class: "dim" }, t("media.nextMarathon", { n: C.nextMarathon(day) })));
      for (const id of Object.keys(FESTIVALS) as FestivalId[]) if (C.canHold(id)) sec.append(el("div", { class: "dim" }, t("media.nextFest", { name: t(`fest.${id}` as StringKey), n: ((FESTIVALS[id].from - g.clock.dayOfYear) % 365 + 365) % 365 })));
      sec.append(el("div", { class: "dim" }, t("media.nextContest", { n: g.homeplan.nextContest(day) - day })));
      sec.append(el("div", { class: "dim" }, t("media.nextElection", { n: Math.max(0, g.civics.nextElection - day) })));
    }
  }
}
