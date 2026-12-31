// First-time tutorial (phase 3, I): seven short steps that tick themselves off as the player does them.
// Shown on a fresh start (no save); Skip ends it, and Settings can start it again. Progress is remembered.
import type { Game } from "../game/game";
import { el } from "./hud";
import { onLangChange, t, type StringKey } from "./i18n";

const KEY = "tiny-city.tutorial";

export class Tutorial {
  private root: HTMLElement;
  private step = -1;
  /** Set by main when the Report or the Town hall opens. */
  opened = new Set<string>();
  private checks: (() => boolean)[];

  constructor(private game: Game) {
    this.root = el("div", { id: "tutorial", class: "panel", role: "status", "aria-live": "polite" });
    this.root.style.display = "none";
    document.body.append(this.root);
    const g = game;
    this.checks = [
      () => g.city.roadsRevision > 0 && g.city.stats().roads > 0,
      () => [...g.city.buildings.values()].some((b) => b.kind === "house" || b.kind === "apartment"),
      () => g.city.zones.some((z) => z > 0),
      () => g.clock.speedIndex >= 2,
      () => g.player.active,
      () => this.opened.has("report"),
      () => this.opened.has("hall"),
    ];
    try {
      const v = localStorage.getItem(KEY);
      this.step = v === "done" ? -1 : v === null ? -2 : Math.max(0, Math.min(this.checks.length, Number(v) || 0));
    } catch {
      this.step = -1;
    }
    onLangChange(() => this.render());
  }

  /** True for a player who has never seen it (phase 5, AF: the guided tour comes first for them). */
  get isNew(): boolean {
    return this.step === -2;
  }

  /** Start for a new player (called when there was no save) or again from Settings. */
  start(force = false): void {
    if (this.step === -2 || force) {
      this.step = 0;
      this.store();
      this.render();
    } else if (this.step >= 0) this.render();
  }

  private store(): void {
    try {
      localStorage.setItem(KEY, this.step < 0 ? "done" : String(this.step));
    } catch {
      // Not important.
    }
  }

  private finish(): void {
    this.step = -1;
    this.store();
    this.render();
  }

  update(): void {
    if (this.step < 0 || this.step >= this.checks.length) return;
    if (this.checks[this.step]()) {
      this.step++;
      this.store();
      if (this.step >= this.checks.length) {
        this.game.message = { ok: true, message: "" };
        this.root.dataset.done = "1";
      }
      this.render();
    }
  }

  get active(): boolean {
    return this.step >= 0;
  }

  private render(): void {
    if (this.step < 0) {
      this.root.style.display = "none";
      return;
    }
    this.root.replaceChildren();
    const done = this.step >= this.checks.length;
    this.root.append(el("div", { class: "who" }, done ? t("tut.doneTitle") : t("tut.title", { n: this.step + 1, total: this.checks.length })));
    this.root.append(el("div", {}, t((done ? "tut.done" : `tut.${this.step}`) as StringKey)));
    const row = el("div", { class: "row" });
    const skip = el("button", { id: "tut-skip" }, t(done ? "tut.close" : "tut.skip"));
    skip.addEventListener("click", () => this.finish());
    row.append(skip);
    this.root.append(row);
    this.root.style.display = "block";
  }
}
