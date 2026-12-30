// History sheet (phase 6, AI): the timeline of eras and years with a population chart over decades, the mayors,
// the museum's exhibits (journal cards on show), and "on this day". Text is set with textContent only.
import type { Game } from "../game/game";
import { EXHIBITS_MAX, type YearRow } from "../game/history";
import { YEAR_DAYS } from "../game/journal";
import { el } from "./hud";
import { kindName, onLangChange, t, translateMessage, type StringKey } from "./i18n";
import type { JournalSheet } from "./journal-sheet";

type Tab = "timeline" | "mayors" | "museum" | "today";
const TABS: Tab[] = ["timeline", "mayors", "museum", "today"];
const SVG = "http://www.w3.org/2000/svg";

export class HistorySheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private tabs: HTMLElement;
  private open = false;
  private tab: Tab = "timeline";
  private status = "";

  constructor(private game: Game, private journal: JournalSheet) {
    this.root = el("div", { id: "history", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "history-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.tabs = el("div", { class: "row wrap tabs", role: "tablist" });
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.tabs, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("history.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("history.title"));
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
      (this.root.querySelector("#history-close") as HTMLButtonElement | null)?.focus();
    }
  }

  /** An event's text, with building kinds in the current language. */
  eventText(e: { key: string; vars: Record<string, string | number> }): string {
    const v = { ...e.vars };
    if (typeof v.kind === "string") v.kind = kindName(v.kind);
    for (const k of ["n", "pct"]) if (typeof v[k] === "number") v[k] = (v[k] as number).toLocaleString();
    return t(e.key as StringKey, v);
  }

  /** "On this day" line for the message bar and the radio. */
  memoryText(today: number): string | null {
    const m = this.game.history.onThisDay(today)[0];
    if (!m) return null;
    return t("history.memory", { when: this.ago(m.years), text: this.journal.entryText(m) });
  }

  private render(): void {
    this.tabs.replaceChildren();
    for (const k of TABS) {
      const b = el("button", { role: "tab", "aria-selected": String(k === this.tab), id: `history-tab-${k}` }, t(`history.tab.${k}` as StringKey));
      b.addEventListener("click", () => {
        this.tab = k;
        this.status = "";
        this.render();
      });
      this.tabs.append(b);
    }
    this.body.replaceChildren();
    const sec = el("section", { id: `history-${this.tab}` });
    sec.style.gridColumn = "1 / -1";
    this.body.append(sec);
    if (this.status) sec.append(el("div", { class: "note status", role: "status" }, this.status));
    const H = this.game.history;
    if (this.tab === "timeline") {
      if (!H.rows.length) {
        sec.append(el("div", { class: "note" }, t("history.empty")));
        return;
      }
      sec.append(el("h3", {}, t("history.chart")), this.chart(H.rows));
      for (const era of [...H.eras()].reverse()) {
        const box = el("div", { class: `era era-${era.id}` });
        box.append(el("h3", {}, t(era.from === era.to ? "history.eraOne" : "history.eraRange", { era: t(`history.era.${era.id}` as StringKey), from: era.from, to: era.to })));
        for (const r of H.rows.filter((x) => x.year >= era.from && x.year <= era.to).reverse()) box.append(this.yearBlock(r));
        sec.append(box);
      }
    } else if (this.tab === "mayors") {
      sec.append(el("div", { class: "note" }, t("history.termsNote")));
      if (!H.rows.length) sec.append(el("div", { class: "dim" }, t("history.empty")));
      for (const term of [...H.terms()].reverse())
        sec.append(el("div", { class: "row wrap" }, term.name === "you" ? t("history.termYou", { from: term.from, to: term.to, n: term.elections }) : t("history.termRival", { name: term.name, from: term.from, to: term.to })));
    } else if (this.tab === "museum") {
      if (!H.exhibits.length && !this.game.history.hasMuseum()) sec.append(el("div", { class: "note" }, t("history.museumNone")));
      else sec.append(el("div", { class: "note" }, t("history.museumCount", { n: H.exhibits.length })));
      const grid = el("div", { class: "jcards", id: "museum-exhibits" });
      H.exhibits.forEach((x, i) => {
        const card = this.journal.card(document, x, i);
        card.append(el("div", { class: "dim" }, t(x.by === "you" ? "history.byYou" : "history.byMuseum")));
        const rm = el("button", { class: "museum-remove" }, t("history.remove"));
        rm.addEventListener("click", () => {
          H.unexhibit(i);
          this.render();
        });
        card.append(rm);
        grid.append(card);
      });
      sec.append(grid);
      if (this.game.history.hasMuseum()) {
        sec.append(el("h3", {}, t("history.pickFrom")));
        const list = el("div", { class: "jcards", id: "museum-candidates" });
        const shown = new Set(H.exhibits.map((x) => `${x.day}|${x.key}|${JSON.stringify(x.vars)}`));
        const picks = this.game.journal.entries.filter((e) => e.kind !== "year" && e.key !== "journal.began" && !shown.has(`${e.day}|${e.key}|${JSON.stringify(e.vars)}`)).slice(-24).reverse();
        picks.forEach((e, i) => {
          const card = this.journal.card(document, e, i);
          const add = el("button", { class: "museum-add" }, t("history.addExhibit"));
          add.disabled = H.exhibits.length >= EXHIBITS_MAX && !H.exhibits.some((x) => x.by === "museum");
          add.addEventListener("click", () => {
            this.status = translateMessage(H.exhibit(e).message);
            this.render();
          });
          card.append(add);
          list.append(card);
        });
        sec.append(list);
      }
    } else {
      const today = this.game.clock.day;
      const ms = H.onThisDay(today);
      sec.append(el("div", { class: "dim" }, this.journal.dateText(today)));
      if (!ms.length) sec.append(el("div", { class: "note" }, t("history.todayNone")));
      const grid = el("div", { class: "jcards", id: "history-today-cards" });
      ms.forEach((m, i) => {
        const card = this.journal.card(document, m, i);
        card.prepend(el("div", { class: "jcard-tag" }, this.ago(m.years)));
        grid.append(card);
      });
      sec.append(grid);
    }
  }

  private ago(n: number): string {
    return n === 1 ? t("history.yearAgo") : t("history.yearsAgo", { n });
  }

  private yearBlock(r: YearRow): HTMLElement {
    const b = el("div", { class: "hyear" });
    const growth = r.year === 1 || r.growth === 0 ? "±0%" : `${r.growth > 0 ? "+" : ""}${r.growth}%`;
    b.append(el("b", {}, t("history.yearRow", { year: r.year, pop: r.pop.toLocaleString(), growth, happy: r.happy })));
    const issue = t(`history.issue.${r.mayor.issue}` as StringKey);
    b.append(el("div", { class: "dim" }, r.mayor.won ? t("history.mayorYou", { next: r.year + 1, pct: r.mayor.share, issue }) : t("history.mayorRival", { next: r.year + 1, name: r.mayor.name, pct: r.mayor.share, issue })));
    const ul = el("ul", { class: "news" });
    for (const e of r.events) ul.append(el("li", {}, this.eventText(e)));
    b.append(ul);
    return b;
  }

  /** Population by year as a small line chart (any number of years). */
  private chart(rows: YearRow[]): SVGSVGElement {
    const w = 640, h = 140, pad = 24;
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", t("history.chart"));
    svg.style.width = "100%";
    svg.style.maxWidth = `${w}px`;
    const max = Math.max(1, ...rows.map((r) => r.peak));
    const x = (i: number) => pad + (rows.length === 1 ? (w - 2 * pad) / 2 : (i * (w - 2 * pad)) / (rows.length - 1));
    const y = (v: number) => h - pad - (v / max) * (h - 2 * pad);
    // Era bands behind the line.
    const colours: Record<string, string> = { founding: "#3a4a5a", village: "#3a5a4a", boom: "#6a5a2a", growth: "#4a6a3a", steady: "#3a4a6a", decline: "#6a3a3a", recovery: "#3a6a6a", golden: "#7a6a2a", green: "#2a6a3a" };
    rows.forEach((r, i) => {
      const band = document.createElementNS(SVG, "rect");
      const half = rows.length === 1 ? (w - 2 * pad) / 2 : (w - 2 * pad) / (rows.length - 1) / 2;
      band.setAttribute("x", String(x(i) - half));
      band.setAttribute("y", String(pad / 2));
      band.setAttribute("width", String(half * 2));
      band.setAttribute("height", String(h - pad * 1.5));
      band.setAttribute("fill", colours[r.era] ?? "#333");
      band.setAttribute("opacity", "0.5");
      svg.append(band);
    });
    const line = document.createElementNS(SVG, "polyline");
    line.setAttribute("points", rows.map((r, i) => `${x(i).toFixed(1)},${y(r.pop).toFixed(1)}`).join(" "));
    line.setAttribute("fill", "none");
    line.setAttribute("stroke", "#e6c48a");
    line.setAttribute("stroke-width", "2");
    svg.append(line);
    for (const [i, label] of [[0, `1`], [rows.length - 1, String(rows.at(-1)!.year)]] as [number, string][]) {
      const tx = document.createElementNS(SVG, "text");
      tx.setAttribute("x", String(x(i)));
      tx.setAttribute("y", String(h - 6));
      tx.setAttribute("fill", "#9aa8b8");
      tx.setAttribute("font-size", "11");
      tx.setAttribute("text-anchor", "middle");
      tx.textContent = label;
      svg.append(tx);
    }
    const top = document.createElementNS(SVG, "text");
    top.setAttribute("x", String(pad));
    top.setAttribute("y", "12");
    top.setAttribute("fill", "#9aa8b8");
    top.setAttribute("font-size", "11");
    top.textContent = max.toLocaleString();
    svg.append(top);
    void YEAR_DAYS;
    return svg;
  }
}
