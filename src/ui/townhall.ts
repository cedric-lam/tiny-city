// Town hall sheet (phase 3, H): the story chapter and its goals, the noticeboard, the mail box and the
// collections. All text from i18n; letters are i18n keys with values.
import { DISTRICTS } from "../game/districts";
import type { Game } from "../game/game";
import { CHAPTERS, STAMP_COUNT, TREAT_SET, type Metric, type Quest } from "../game/story";
import { el } from "./hud";
import { districtName, itemName, kindName, onLangChange, t, translateMessage, type StringKey } from "./i18n";
import { icon } from "./icons";

export class TownHall {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private reading: number | null = null;
  private status = "";
  private timer = 0;

  constructor(private game: Game) {
    this.root = el("div", { id: "townhall", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "townhall-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("hall.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("hall.title"));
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
    if (on) this.render();
  }

  update(dt: number): void {
    if (!this.open) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 2;
    if (!this.root.contains(document.activeElement) || document.activeElement === this.root.querySelector("#townhall-close")) this.render();
  }

  private goal(metric: Metric, target: number): string {
    const kind = metric.startsWith("kind:") ? kindName(metric.slice(5)) : "";
    return t((metric.startsWith("kind:") ? "goal.kind" : `goal.${metric}`) as StringKey, { n: target.toLocaleString(), kind });
  }

  private quest(q: Quest): string {
    return t(`quest.${q.type}` as StringKey, { n: q.target, kind: q.kind ? kindName(q.kind) : "" });
  }

  private from(name: string): string {
    return name === "hall" ? t("hall.fromHall") : name;
  }

  private render(): void {
    const g = this.game;
    const S = g.story;
    const b = this.body;
    b.replaceChildren();
    const section = (key: StringKey, vars?: Record<string, string | number>) => {
      const s = el("section");
      s.append(el("h2", {}, t(key, vars)));
      b.append(s);
      return s;
    };
    const bar = (parent: HTMLElement, label: string, v: number, max: number) => {
      const r = el("div", { class: "bar" });
      const track = el("span", { class: "track" });
      const fill = el("span", { class: "fill" });
      fill.style.width = `${Math.min(100, (v / Math.max(1, max)) * 100)}%`;
      track.append(fill);
      r.append(el("span", { class: "lbl" }, label), track, el("span", { class: "val" }, `${Math.min(v, max).toLocaleString()}/${max.toLocaleString()}`));
      parent.append(r);
    };

    const story = section("hall.story", { n: Math.min(S.chapter + 1, CHAPTERS.length), total: CHAPTERS.length });
    const ch = CHAPTERS[S.chapter];
    if (ch) {
      story.append(el("div", { class: "who" }, t(`story.${ch.id}.title` as StringKey)), el("div", { class: "note" }, t(`story.${ch.id}.intro` as StringKey)));
      for (const gl of ch.goals) bar(story, this.goal(gl.metric, gl.target), S.progress(gl), gl.target);
      story.append(el("div", { class: "dim" }, t("hall.reward", { n: ch.reward.toLocaleString() })));
    } else story.append(el("div", { class: "ok" }, t("hall.storyDone")));
    if (S.chapter > 0) story.append(el("div", { class: "dim" }, CHAPTERS.slice(0, S.chapter).map((c) => icon("✔") + " " + t(`story.${c.id}.title` as StringKey)).join(" · ")));

    const board = section("hall.board");
    if (!S.board.length) board.append(el("div", { class: "note" }, t("hall.boardEmpty")));
    for (const q of S.board) {
      const r = el("div", { class: "row wrap" });
      r.append(el("span", { class: "grow" }, `${this.quest(q)} · ${this.from(q.from)} · ${t("hall.pays", { n: q.reward })}`));
      const go = el("button", { class: "quest-accept" }, t("hall.accept"));
      go.addEventListener("click", () => {
        this.status = translateMessage(S.accept(q.id).message);
        this.render();
      });
      r.append(go);
      board.append(r);
    }
    if (S.active.length) board.append(el("div", { class: "dim" }, t("hall.active")));
    for (const q of S.active) {
      bar(board, `${this.quest(q)} · ${this.from(q.from)}`, S.questProgress(q), q.target);
      const drop = el("button", {}, t("hall.drop"));
      drop.addEventListener("click", () => {
        S.drop(q.id);
        this.render();
      });
      board.append(drop);
    }
    board.append(el("div", { class: "note" }, t("hall.boardNote", { done: S.questsDone })));
    if (this.status) board.append(el("div", { class: "note", role: "status" }, this.status));

    const mail = section("hall.mail", { n: S.unread });
    if (!S.mail.length) mail.append(el("div", { class: "note" }, t("hall.noMail")));
    for (const m of [...S.mail].reverse().slice(0, 15)) {
      const r = el("button", { class: `letter${m.read ? "" : " unread"}` }, `${icon(m.read ? "✉" : "📩")} ${t("dash.dayN", { day: m.day + 1 })} · ${this.from(m.from)}`);
      r.addEventListener("click", () => {
        S.markRead(m.id);
        this.reading = this.reading === m.id ? null : m.id;
        this.render();
      });
      mail.append(r);
      if (this.reading === m.id) mail.append(el("div", { class: "said", role: "status" }, t(m.key as StringKey, m.vars)));
    }

    const col = section("hall.collections");
    col.append(el("div", { class: "dim" }, t("hall.stamps", { n: S.stamps.length, total: STAMP_COUNT })));
    const st = el("div", { class: "ach" });
    for (const d of DISTRICTS) st.append(el("span", { class: S.stamps.includes(d.id) ? "on" : "off" }, `${S.stamps.includes(d.id) ? "◉" : "○"} ${districtName(d.name)}`));
    col.append(st);
    col.append(el("div", { class: "dim" }, t("hall.treats", { n: S.treats.length, total: TREAT_SET.length })));
    const tr = el("div", { class: "ach" });
    for (const id of TREAT_SET) tr.append(el("span", { class: S.treats.includes(id) ? "on" : "off" }, `${icon(S.treats.includes(id) ? "★" : "☆")} ${itemName(id, id)}`));
    col.append(tr);
    col.append(el("div", { class: "note" }, t("hall.collNote", { species: Object.keys(g.activities.seen).length, museum: g.life.donated.length })));
  }
}
