// The city journal (phase 5, AA): the town's memories as small illustrated cards, filtered by kind and year;
// the year in review; and a printable / PDF-friendly page to print or download. Card pictures are SVG drawn
// from fixed shapes (no images, no outside files); every piece of text is set as text, never as HTML.
import type { Game } from "../game/game";
import { JOURNAL_KINDS, YEAR_DAYS, type JournalEntry, type JournalKind, type YearReview } from "../game/journal";
import { seasonOf, type Season } from "../game/calendar";
import { el } from "./hud";
import { kindName, onLangChange, t, type StringKey } from "./i18n";
import { newsText } from "./dashboard";

const SVG = "http://www.w3.org/2000/svg";
const SKY: Record<Season, [string, string]> = { spring: ["#f7d6e0", "#fdf2f5"], summer: ["#8ccfee", "#e6f6fd"], autumn: ["#f2b27a", "#fbe7d3"], winter: ["#c9d9ea", "#f1f5fa"] };
const GROUND: Record<Season, string> = { spring: "#9fcf86", summer: "#6fb565", autumn: "#c4935a", winter: "#e9eef3" };
const INK: Record<JournalKind, string> = { milestone: "#3a5a8a", first: "#8a4a3a", festival: "#c0306a", story: "#c8405a", achievement: "#c89a20", sport: "#2a7a4a", civic: "#5a4a8a", nature: "#2a6a7a", life: "#7a5a3a", year: "#4a4a5a" };

/** A small picture for a journal card: a sky and ground in the season's colours and a motif for its kind. */
export function cardPicture(doc: Document, kind: JournalKind, season: Season, seed: number): SVGSVGElement {
  const svg = doc.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 120 72");
  svg.setAttribute("class", "jcard-pic");
  svg.setAttribute("aria-hidden", "true");
  const add = (tag: string, attrs: Record<string, string | number>) => {
    const e = doc.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    svg.append(e);
    return e;
  };
  const defs = doc.createElementNS(SVG, "defs");
  const grad = doc.createElementNS(SVG, "linearGradient");
  const gid = `jg${seed}`;
  grad.setAttribute("id", gid);
  grad.setAttribute("x1", "0");
  grad.setAttribute("y1", "0");
  grad.setAttribute("x2", "0");
  grad.setAttribute("y2", "1");
  for (const [o, c] of [["0", SKY[season][0]], ["1", SKY[season][1]]]) {
    const s = doc.createElementNS(SVG, "stop");
    s.setAttribute("offset", o);
    s.setAttribute("stop-color", c);
    grad.append(s);
  }
  defs.append(grad);
  svg.append(defs);
  add("rect", { x: 0, y: 0, width: 120, height: 72, fill: `url(#${gid})` });
  add("rect", { x: 0, y: 56, width: 120, height: 16, fill: GROUND[season] });
  const ink = INK[kind];
  const r = (n: number) => ((seed * 9301 + n * 49297) % 233280) / 233280;
  switch (kind) {
    case "milestone":
      for (let i = 0; i < 6; i++) {
        const h = 14 + r(i) * 30;
        add("rect", { x: 18 + i * 14, y: 56 - h, width: 11, height: h, fill: ink, opacity: 0.75 + r(i + 9) * 0.25 });
      }
      break;
    case "first":
    case "life":
      add("rect", { x: 46, y: 36, width: 28, height: 20, fill: ink });
      add("polygon", { points: "42,37 60,22 78,37", fill: "#5a3a2a" });
      add("rect", { x: 56, y: 44, width: 8, height: 12, fill: "#f4e6c4" });
      if (kind === "life") add("rect", { x: 49, y: 40, width: 5, height: 5, fill: "#ffd070" });
      break;
    case "festival":
      for (let i = 0; i < 3; i++) {
        const cx = 28 + i * 32, cy = 18 + r(i) * 10, col = ["#ff6a8a", "#ffd070", "#7ad0ff"][i];
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          add("line", { x1: cx, y1: cy, x2: cx + Math.cos(a) * 9, y2: cy + Math.sin(a) * 9, stroke: col, "stroke-width": 1.6, "stroke-linecap": "round" });
        }
      }
      for (let i = 0; i < 5; i++) add("rect", { x: 14 + i * 20, y: 48, width: 12, height: 8, fill: ink, rx: 1 });
      break;
    case "story":
      add("path", { d: "M60 50 C40 36 44 20 56 24 C58 25 60 28 60 30 C60 28 62 25 64 24 C76 20 80 36 60 50 Z", fill: ink });
      add("circle", { cx: 34, cy: 46, r: 4, fill: "#5a3a2a" });
      add("circle", { cx: 86, cy: 46, r: 4, fill: "#5a3a2a" });
      break;
    case "achievement": {
      const pts: string[] = [];
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? 7 : 17;
        pts.push(`${(60 + Math.cos(a) * rr).toFixed(1)},${(34 + Math.sin(a) * rr).toFixed(1)}`);
      }
      add("polygon", { points: pts.join(" "), fill: ink });
      break;
    }
    case "sport":
      add("rect", { x: 20, y: 44, width: 80, height: 12, fill: "#4a9a4a" });
      add("line", { x1: 60, y1: 44, x2: 60, y2: 56, stroke: "#fff", "stroke-width": 1 });
      add("circle", { cx: 60, cy: 32, r: 9, fill: "#fff", stroke: ink, "stroke-width": 2 });
      add("polygon", { points: "60,27 64,30 62.5,35 57.5,35 56,30", fill: ink });
      break;
    case "civic":
      add("polygon", { points: "36,30 60,16 84,30", fill: ink });
      for (let i = 0; i < 5; i++) add("rect", { x: 39 + i * 9.5, y: 31, width: 4, height: 22, fill: "#f4f0e8" });
      add("rect", { x: 36, y: 53, width: 48, height: 3, fill: ink });
      break;
    case "nature":
      add("polygon", { points: "8,56 38,22 62,56", fill: ink, opacity: 0.8 });
      add("polygon", { points: "44,56 74,28 106,56", fill: ink });
      add("path", { d: "M0 62 Q15 58 30 62 T60 62 T90 62 T120 62 V72 H0 Z", fill: "#5a9ac8" });
      break;
    case "year":
      add("rect", { x: 36, y: 18, width: 48, height: 36, rx: 4, fill: "#fff", stroke: ink, "stroke-width": 2 });
      add("rect", { x: 36, y: 18, width: 48, height: 9, rx: 3, fill: ink });
      for (let i = 0; i < 12; i++) add("rect", { x: 40 + (i % 4) * 11, y: 30 + Math.floor(i / 4) * 7, width: 7, height: 4, fill: i === 11 ? ink : "#d8d8e0" });
      break;
  }
  return svg;
}

export class JournalSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private filter: JournalKind | "all" = "all";
  private year = 0;
  private status = "";

  constructor(private game: Game) {
    this.root = el("div", { id: "journal", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "journal-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("journal.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("journal.title"));
      if (this.open) this.render();
    };
    relabel();
    onLangChange(relabel);
  }

  toggle(on = !this.open): void {
    this.open = on;
    this.root.style.display = on ? "flex" : "none";
    if (on) {
      this.game.update(0);
      this.year = this.year || this.game.journal.yearOf(this.game.clock.day);
      this.render();
      (this.root.querySelector("#journal-close") as HTMLButtonElement | null)?.focus();
    }
  }

  /** The text of an entry in the current language. */
  entryText(e: JournalEntry): string {
    if (e.key.startsWith("news.")) return newsText({ day: e.day, hour: 0, key: e.key, vars: e.vars });
    const v = { ...e.vars };
    for (const k of ["pop", "buildings", "n", "built"]) if (typeof v[k] === "number") v[k] = (v[k] as number).toLocaleString();
    if (typeof v.kind === "string") v.kind = kindName(v.kind);
    if (typeof v.ach === "string") v.ach = t(`ach.${v.ach}` as StringKey);
    if (typeof v.arc === "string") v.arc = t(`journal.arcName.${v.arc}` as StringKey);
    return t(e.key as StringKey, v);
  }

  dateText(day: number): string {
    const doy = this.game.dayOfYearOn(day);
    return t("journal.date", { year: this.game.journal.yearOf(day), season: t(`season.${seasonOf(doy)}` as StringKey), day: day + 1 });
  }

  /** One card, in any document (the sheet or the printable page). */
  card(doc: Document, e: JournalEntry, i: number): HTMLElement {
    const c = doc.createElement("article");
    c.className = `jcard jk-${e.kind}`;
    c.append(cardPicture(doc, e.kind, seasonOf(this.game.dayOfYearOn(e.day)), e.day * 31 + i));
    const tag = doc.createElement("div");
    tag.className = "jcard-tag";
    tag.textContent = `${t(`journal.kind.${e.kind}` as StringKey)} · ${this.dateText(e.day)}`;
    const txt = doc.createElement("div");
    txt.className = "jcard-text";
    txt.textContent = this.entryText(e);
    c.append(tag, txt);
    return c;
  }

  reviewBlock(doc: Document, r: YearReview): HTMLElement {
    const box = doc.createElement("section");
    box.className = "jreview";
    const h = doc.createElement("h3");
    h.textContent = t("journal.reviewTitle", { year: r.year });
    box.append(h);
    const lines: string[] = [
      t("journal.reviewPop", { start: r.popStart.toLocaleString(), end: r.popEnd.toLocaleString(), peak: r.popPeak.toLocaleString() }),
      t("journal.reviewBuilt", { n: Math.max(0, r.buildingsEnd - r.buildingsStart).toLocaleString(), total: r.buildingsEnd.toLocaleString() }),
      t("journal.reviewHappy", { pct: Math.round(r.happyAvg * 100) }),
      t("journal.reviewMoments", { festivals: r.festivals, weddings: r.weddings, babies: r.babies, ach: r.achievements, firsts: r.counts.first ?? 0 }),
    ];
    for (const l of lines) {
      const d = doc.createElement("div");
      d.textContent = l;
      box.append(d);
    }
    if (r.highlight) {
      const d = doc.createElement("div");
      d.className = "jhighlight";
      d.textContent = t("journal.highlight", { text: this.entryText(r.highlight) });
      box.append(d);
    }
    return box;
  }

  private render(): void {
    const g = this.game, J = g.journal, day = g.clock.day;
    const b = this.body;
    b.replaceChildren();
    const top = el("section", { id: "journal-top" });
    b.append(top);
    if (this.status) top.append(el("div", { class: "note status", role: "status" }, this.status));
    const row = el("div", { class: "row wrap" });
    const years = J.years(day);
    const ysel = el("select", { id: "journal-year", "aria-label": t("journal.year") }) as HTMLSelectElement;
    for (const y of years) ysel.append(el("option", { value: String(y) }, t("journal.yearN", { year: y })));
    ysel.value = String(this.year);
    ysel.addEventListener("change", () => {
      this.year = Number(ysel.value);
      this.render();
    });
    const ksel = el("select", { id: "journal-kind", "aria-label": t("journal.show") }) as HTMLSelectElement;
    ksel.append(el("option", { value: "all" }, t("journal.all")));
    for (const k of JOURNAL_KINDS) ksel.append(el("option", { value: k }, t(`journal.kind.${k}` as StringKey)));
    ksel.value = this.filter;
    ksel.addEventListener("change", () => {
      this.filter = ksel.value as JournalKind | "all";
      this.render();
    });
    const print = el("button", { id: "journal-print" }, t("journal.print"));
    print.addEventListener("click", () => this.print());
    const dl = el("button", { id: "journal-download" }, t("journal.download"));
    dl.addEventListener("click", () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([this.exportHtml()], { type: "text/html" }));
      a.download = "tiny-city-journal.html";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    row.append(ysel, ksel, print, dl);
    top.append(row);
    top.append(this.reviewBlock(document, J.review(this.year)));
    if (day < this.year * YEAR_DAYS - 1) top.append(el("div", { class: "note" }, t("journal.yearSoFar")));
    const list = el("section", { id: "journal-cards", class: "jcards" });
    const es = J.entries.map((e, i) => ({ e, i })).filter(({ e }) => J.yearOf(e.day) === this.year && (this.filter === "all" || e.kind === this.filter)).reverse();
    if (!es.length) list.append(el("div", { class: "dim" }, t("journal.empty")));
    for (const { e, i } of es.slice(0, 120)) list.append(this.card(document, e, i));
    b.append(list);
  }

  /** The whole journal as a printable, PDF-friendly page (every year, oldest first). */
  exportHtml(): string {
    const doc = document.implementation.createHTMLDocument(t("journal.exportTitle"));
    const meta = doc.createElement("meta");
    meta.setAttribute("charset", "utf-8");
    doc.head.prepend(meta);
    const style = doc.createElement("style");
    style.textContent = [
      "body{font-family:system-ui,'Noto Sans JP','Noto Sans TC',sans-serif;margin:24px;color:#222;background:#fff}",
      "h1{margin:0 0 4px}h2{margin:22px 0 8px;border-bottom:2px solid #ccc;page-break-after:avoid}",
      ".jcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}",
      ".jcard{border:1px solid #ccc;border-radius:8px;overflow:hidden;page-break-inside:avoid;break-inside:avoid}",
      ".jcard-pic{display:block;width:100%;height:auto}.jcard-tag{font-size:11px;color:#666;padding:4px 8px 0}.jcard-text{font-size:13px;padding:2px 8px 8px}",
      ".jreview{border:1px solid #ddd;border-radius:8px;padding:8px 12px;margin:8px 0;page-break-inside:avoid}.jhighlight{font-style:italic;margin-top:4px}",
      "#print{margin:8px 0}@media print{#print{display:none}body{margin:12mm}}",
    ].join("");
    doc.head.append(style);
    const h1 = doc.createElement("h1");
    h1.textContent = t("journal.exportTitle");
    doc.body.append(h1);
    const sub = doc.createElement("div");
    sub.textContent = t("journal.exportSub", { day: this.game.clock.day + 1, n: this.game.journal.entries.length });
    doc.body.append(sub);
    const btn = doc.createElement("button");
    btn.id = "print";
    btn.textContent = t("stats.print");
    doc.body.append(btn);
    const J = this.game.journal;
    for (const y of [...J.years(this.game.clock.day)].reverse()) {
      const h2 = doc.createElement("h2");
      h2.textContent = t("journal.yearN", { year: y });
      doc.body.append(h2, this.reviewBlock(doc, J.review(y)));
      const grid = doc.createElement("div");
      grid.className = "jcards";
      J.entries.forEach((e, i) => {
        if (J.yearOf(e.day) === y) grid.append(this.card(doc, e, i));
      });
      doc.body.append(grid);
    }
    return "<!doctype html>\n" + doc.documentElement.outerHTML;
  }

  private print(): void {
    const w = window.open("", "_blank");
    if (!w) {
      this.status = t("stats.popupBlocked");
      this.render();
      return;
    }
    w.document.open();
    w.document.write(this.exportHtml());
    w.document.close();
    w.document.getElementById("print")?.addEventListener("click", () => w.print());
  }
}
