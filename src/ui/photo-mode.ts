// Photo mode (phase 3, I): hides the interface, offers looks (filters) and saves a PNG of the view.
// The capture is taken straight after a frame is drawn (the renderer keeps no drawing buffer).
// Phase 5, AD: seasonal frames (photo-frames.ts), shown live on an overlay and drawn onto photos and postcards.
import { el } from "./hud";
import { t } from "./i18n";
import { FRAME_KINDS, drawFrame, type FrameKind } from "./photo-frames";
import { codeBox } from "./share-ui";

export const FILTERS: Record<string, string> = {
  none: "none",
  warm: "sepia(0.22) saturate(1.2) brightness(1.03)",
  film: "contrast(1.08) saturate(0.85) sepia(0.15)",
  mono: "grayscale(1) contrast(1.1)",
  dreamy: "brightness(1.08) saturate(1.3) contrast(0.95)",
};

export class PhotoMode {
  private bar: HTMLElement;
  private filter = "none";
  active = false;
  private wantShot = false;
  /** Set by main: count photos for the album. */
  onShot: () => void = () => {};
  /** Set by main: the postcard caption and a share code for the view with a message. */
  caption: () => string = () => "Tiny City";
  viewCode: (message: string) => Promise<string> = async () => "";
  private wantCard = false;
  private message = "";
  /** The chosen frame; "season" follows the day (set by main through seasonFrame). */
  frame: FrameKind = "none";
  /** Set by main: today's frame for "season". */
  seasonFrame: () => Exclude<FrameKind, "none" | "season"> = () => "sakura";
  private overlay: HTMLCanvasElement;
  private overlayKey = "";

  constructor(private canvas: HTMLCanvasElement) {
    this.bar = el("div", { id: "photo-bar", class: "panel", role: "toolbar" });
    this.bar.style.display = "none";
    this.overlay = el("canvas", { id: "photo-frame", "aria-hidden": "true" }) as HTMLCanvasElement;
    this.overlay.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:5;display:none";
    document.body.append(this.overlay, this.bar);
  }

  /** The frame drawn now ("season" resolved). */
  get frameNow(): FrameKind {
    return this.frame === "season" ? this.seasonFrame() : this.frame;
  }

  setFrame(kind: FrameKind): void {
    this.frame = FRAME_KINDS.includes(kind) ? kind : "none";
    this.overlayKey = "";
    this.drawOverlay();
    const sel = this.bar.querySelector<HTMLSelectElement>("#photo-frame-select");
    if (sel) sel.value = this.frame;
  }

  /** Redraw the live frame when it or the window size changes. */
  private drawOverlay(): void {
    const kind = this.active ? this.frameNow : "none";
    const w = window.innerWidth, h = window.innerHeight;
    const key = `${kind}:${w}x${h}`;
    if (key === this.overlayKey) return;
    this.overlayKey = key;
    this.overlay.style.display = kind === "none" ? "none" : "block";
    if (kind === "none") return;
    this.overlay.width = w;
    this.overlay.height = h;
    const ctx = this.overlay.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    drawFrame(ctx, kind, 0, 0, w, h);
  }

  private render(): void {
    this.bar.replaceChildren();
    const sel = el("select", { id: "photo-filter", "aria-label": t("photo.filter") }) as HTMLSelectElement;
    for (const k of Object.keys(FILTERS)) sel.append(el("option", { value: k }, t(`photo.f.${k}` as never)));
    sel.value = this.filter;
    sel.addEventListener("change", () => {
      this.filter = sel.value;
      this.canvas.style.filter = FILTERS[this.filter];
    });
    const fr = el("select", { id: "photo-frame-select", "aria-label": t("photo.frame") }) as HTMLSelectElement;
    for (const k of FRAME_KINDS) fr.append(el("option", { value: k }, t(`photo.fr.${k}` as never)));
    fr.value = this.frame;
    fr.addEventListener("change", () => this.setFrame(fr.value as FrameKind));
    const shot = el("button", { id: "photo-shot" }, t("photo.shot"));
    shot.addEventListener("click", () => (this.wantShot = true));
    const msg = el("input", { type: "text", id: "postcard-message", maxlength: "120", placeholder: t("photo.message"), "aria-label": t("photo.message"), value: this.message }) as HTMLInputElement;
    msg.addEventListener("input", () => (this.message = msg.value.slice(0, 120)));
    const card = el("button", { id: "photo-postcard" }, t("photo.postcard"));
    card.addEventListener("click", () => (this.wantCard = true));
    const exit = el("button", { id: "photo-exit" }, t("photo.exit"));
    exit.addEventListener("click", () => this.toggle(false));
    this.bar.append(el("span", { class: "dim" }, t("photo.hint")), sel, fr, shot, msg, card, exit);
  }

  toggle(on = !this.active): void {
    this.active = on;
    document.body.classList.toggle("photo-mode", on);
    this.bar.style.display = on ? "flex" : "none";
    this.canvas.style.filter = on ? FILTERS[this.filter] : "none";
    if (on) this.render();
    this.overlayKey = "";
    this.drawOverlay();
  }

  /** Call right after the frame is drawn. */
  afterRender(): void {
    if (this.active) this.drawOverlay();
    if (this.wantCard) {
      this.wantCard = false;
      this.postcard();
    }
    if (!this.wantShot) return;
    this.wantShot = false;
    const out = document.createElement("canvas");
    out.width = this.canvas.width;
    out.height = this.canvas.height;
    const ctx = out.getContext("2d")!;
    ctx.filter = FILTERS[this.filter];
    ctx.drawImage(this.canvas, 0, 0);
    ctx.filter = "none";
    drawFrame(ctx, this.frameNow, 0, 0, out.width, out.height);
    out.toBlob((blob) => {
      if (!blob) return;
      const a = el("a", { href: URL.createObjectURL(blob), download: `tiny-city-photo-${Date.now()}.png` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, "image/png");
    this.onShot();
  }

  /** A postcard: the view in a cream frame with a caption and the message, as a PNG, plus a code for the view. */
  private postcard(): void {
    const src = this.canvas;
    const w = 1200, ph = Math.round((w - 80) * (src.height / src.width));
    const out = document.createElement("canvas");
    out.width = w;
    out.height = ph + 150;
    const ctx = out.getContext("2d")!;
    ctx.fillStyle = "#f6efe0";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.filter = FILTERS[this.filter];
    ctx.drawImage(src, 40, 40, w - 80, ph);
    ctx.filter = "none";
    drawFrame(ctx, this.frameNow, 40, 40, w - 80, ph);
    ctx.fillStyle = "#3a2e22";
    ctx.font = "600 34px sans-serif";
    ctx.fillText(this.caption(), 40, ph + 88);
    ctx.font = "26px sans-serif";
    ctx.fillStyle = "#5a4a3a";
    if (this.message) ctx.fillText(this.message, 40, ph + 126);
    out.toBlob((blob) => {
      if (!blob) return;
      const a = el("a", { href: URL.createObjectURL(blob), download: `tiny-city-postcard-${Date.now()}.png` });
      document.body.append(a);
      a.click();
      a.remove();
    }, "image/png");
    void this.viewCode(this.message).then((code) => {
      this.bar.querySelector(".share-box")?.remove();
      if (code) this.bar.append(codeBox(code));
    });
    this.onShot();
  }
}
