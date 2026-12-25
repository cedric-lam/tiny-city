// Photo mode (phase 3, I): hides the interface, offers looks (filters) and saves a PNG of the view.
// The capture is taken straight after a frame is drawn (the renderer keeps no drawing buffer).
import { el } from "./hud";
import { t } from "./i18n";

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

  constructor(private canvas: HTMLCanvasElement) {
    this.bar = el("div", { id: "photo-bar", class: "panel", role: "toolbar" });
    this.bar.style.display = "none";
    document.body.append(this.bar);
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
    const shot = el("button", { id: "photo-shot" }, t("photo.shot"));
    shot.addEventListener("click", () => (this.wantShot = true));
    const exit = el("button", { id: "photo-exit" }, t("photo.exit"));
    exit.addEventListener("click", () => this.toggle(false));
    this.bar.append(el("span", { class: "dim" }, t("photo.hint")), sel, shot, exit);
  }

  toggle(on = !this.active): void {
    this.active = on;
    document.body.classList.toggle("photo-mode", on);
    this.bar.style.display = on ? "flex" : "none";
    this.canvas.style.filter = on ? FILTERS[this.filter] : "none";
    if (on) this.render();
  }

  /** Call right after the frame is drawn. */
  afterRender(): void {
    if (!this.wantShot) return;
    this.wantShot = false;
    const out = document.createElement("canvas");
    out.width = this.canvas.width;
    out.height = this.canvas.height;
    const ctx = out.getContext("2d")!;
    ctx.filter = FILTERS[this.filter];
    ctx.drawImage(this.canvas, 0, 0);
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
}
