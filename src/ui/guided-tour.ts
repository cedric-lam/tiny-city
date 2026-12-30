// Guided tour (phase 5, AF): on the first run, before the tutorial checklist, a short walk round the screen. Each
// step rings a part of the interface and says what it is for; Next / Back / Skip by mouse, touch or keyboard
// (Enter or → next, ← back, Esc skip). It can be replayed from Settings or the side panel. Seen once, it stays
// off (localStorage). With reduced motion the ring does not slide.
import { el } from "./hud";
import { onLangChange, t, type StringKey } from "./i18n";
import { keys } from "./keymap";

const KEY = "tiny-city.tour";

interface Step {
  /** Elements to ring (their union); none: a centred note. */
  targets: string[];
  title: StringKey;
  body: StringKey;
}

export const TOUR_STEPS: Step[] = [
  { targets: [], title: "tour.s1.t", body: "tour.s1.b" },
  { targets: ["#title"], title: "tour.s2.t", body: "tour.s2.b" },
  { targets: ["#palette"], title: "tour.s3.t", body: "tour.s3.b" },
  { targets: ["#clock", "#side input[type=range]"], title: "tour.s4.t", body: "tour.s4.b" },
  { targets: ["#extra-row"], title: "tour.s5.t", body: "tour.s5.b" },
  { targets: [], title: "tour.s6.t", body: "tour.s6.b" },
  { targets: ["#overlay"], title: "tour.s7.t", body: "tour.s7.b" },
  { targets: ["#open-settings"], title: "tour.s8.t", body: "tour.s8.b" },
];

export class GuidedTour {
  private ring: HTMLElement;
  private box: HTMLElement;
  private step = -1;
  private then: (() => void) | null = null;
  /** Steps shown since the page loaded (for checks). */
  shown = 0;

  constructor() {
    this.ring = el("div", { id: "tour-ring", "aria-hidden": "true" });
    this.box = el("div", { id: "tour", class: "panel", role: "dialog", "aria-modal": "false", "aria-labelledby": "tour-title", "aria-describedby": "tour-body" });
    document.body.append(this.ring, this.box);
    this.box.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.finish(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); this.go(this.step + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); this.go(this.step - 1); }
    });
    window.addEventListener("resize", () => this.place());
    onLangChange(() => this.render());
  }

  get active(): boolean {
    return this.step >= 0;
  }

  /** True when it has not been seen in this browser. */
  static due(): boolean {
    try {
      return localStorage.getItem(KEY) !== "done";
    } catch {
      return false;
    }
  }

  /** Start from the first step; `then` runs when it ends (finished or skipped). */
  start(then: (() => void) | null = null): void {
    this.then = then;
    this.go(0);
  }

  private go(i: number): void {
    if (i < 0) return;
    if (i >= TOUR_STEPS.length) return this.finish();
    this.step = i;
    this.shown++;
    this.render();
  }

  private finish(): void {
    this.step = -1;
    this.ring.style.display = "none";
    this.box.style.display = "none";
    try {
      localStorage.setItem(KEY, "done");
    } catch {
      // Storage blocked: it may show again next time.
    }
    const then = this.then;
    this.then = null;
    then?.();
  }

  private render(): void {
    if (this.step < 0) return;
    const s = TOUR_STEPS[this.step];
    const k = keys.map;
    const vars = { pan: [k.panUp, k.panLeft, k.panDown, k.panRight].join(" "), turn: `${k.turnLeft} ${k.turnRight}`, zoom: `${k.zoomIn} ${k.zoomOut}`, walk: k.walk, minimap: k.minimap, pause: k.pause, photo: k.photo };
    this.box.replaceChildren();
    this.box.append(el("h2", { id: "tour-title" }, t(s.title)), el("div", { id: "tour-body" }, t(s.body, vars)));
    const row = el("div", { class: "row" });
    row.append(el("span", { class: "count" }, t("tour.count", { n: this.step + 1, of: TOUR_STEPS.length })));
    const skip = el("button", { id: "tour-skip" }, t("tour.skip"));
    skip.addEventListener("click", () => this.finish());
    const back = el("button", { id: "tour-back" }, t("tour.back"));
    back.disabled = this.step === 0;
    back.addEventListener("click", () => this.go(this.step - 1));
    const last = this.step === TOUR_STEPS.length - 1;
    const next = el("button", { id: "tour-next" }, t(last ? "tour.done" : "tour.next"));
    next.addEventListener("click", () => this.go(this.step + 1));
    row.append(skip, back, next);
    this.box.append(row);
    this.box.style.display = "block";
    this.place();
    next.focus();
  }

  /** Ring the step's elements and put the note beside them (inside the window). */
  private place(): void {
    if (this.step < 0) return;
    const s = TOUR_STEPS[this.step];
    const rects = s.targets.map((q) => document.querySelector<HTMLElement>(q)).filter((e): e is HTMLElement => !!e && e.getClientRects().length > 0).map((e) => e.getBoundingClientRect());
    const W = window.innerWidth, H = window.innerHeight;
    const bw = this.box.offsetWidth || 320, bh = this.box.offsetHeight || 160;
    if (!rects.length) {
      this.ring.style.display = "none";
      this.box.style.left = `${Math.round((W - bw) / 2)}px`;
      this.box.style.top = `${Math.round((H - bh) / 2)}px`;
      return;
    }
    const r = { left: Math.min(...rects.map((x) => x.left)) - 4, top: Math.min(...rects.map((x) => x.top)) - 4, right: Math.max(...rects.map((x) => x.right)) + 4, bottom: Math.max(...rects.map((x) => x.bottom)) + 4 };
    Object.assign(this.ring.style, { display: "block", left: `${r.left}px`, top: `${r.top}px`, width: `${r.right - r.left}px`, height: `${Math.min(r.bottom, H - 4) - r.top}px` });
    // Right of the ring if there is room, else left, else below; always inside the window.
    let x = r.right + 12 + bw <= W ? r.right + 12 : r.left - 12 - bw >= 0 ? r.left - 12 - bw : Math.max(8, Math.min(W - bw - 8, r.left));
    let y = r.right + 12 + bw <= W || r.left - 12 - bw >= 0 ? r.top : r.bottom + 12;
    x = Math.max(8, Math.min(W - bw - 8, x));
    y = Math.max(8, Math.min(H - bh - 8, y));
    this.box.style.left = `${Math.round(x)}px`;
    this.box.style.top = `${Math.round(y)}px`;
  }
}
