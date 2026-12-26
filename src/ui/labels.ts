// Floating labels: district names (fade out when zoomed in close) and a tag over your own house.
import { districtName, onLangChange, t } from "./i18n";
import { DISTRICTS, districtCentre } from "../game/districts";
import type { Game } from "../game/game";
import type { CityRenderer } from "../render/city-renderer";
import { icon, onIconChange } from "./icons";

export class Labels {
  private districts: HTMLElement[] = [];
  private home: HTMLElement;

  constructor(root: HTMLElement, private game: Game, private view: CityRenderer) {
    for (const d of DISTRICTS) {
      const e = document.createElement("div");
      e.className = "label";
      e.textContent = districtName(d.name);
      onLangChange(() => (e.textContent = districtName(d.name)));
      root.append(e);
      this.districts.push(e);
    }
    this.home = document.createElement("div");
    this.home.className = "label home";
    const homeText = () => (this.home.textContent = icon("⭐") + " " + t("kind.myhouse"));
    homeText();
    onLangChange(homeText);
    onIconChange(homeText);
    root.append(this.home);
  }

  update(): void {
    if (this.view.previewOn) {
      for (const e of this.districts) e.style.display = "none";
      this.home.style.display = "none";
      return;
    }
    const dist = this.view.camera.position.distanceTo(this.view.controls.target);
    const fade = Math.min(1, Math.max(0, (dist - 30) / 40));
    DISTRICTS.forEach((d, i) => {
      const e = this.districts[i];
      const [cx, cz] = districtCentre(d.id, this.game.city.size);
      const p = this.view.toScreen(cx, 2, cz);
      e.style.display = p.visible && fade > 0 ? "block" : "none";
      e.style.left = `${p.x}px`;
      e.style.top = `${p.y}px`;
      e.style.opacity = String(fade);
    });
    const h = this.game.city.myHouse;
    if (!h) {
      this.home.style.display = "none";
      return;
    }
    const p = this.view.toScreen(h.x + h.w / 2, 1.6 + h.w * 0.25, h.z + h.d / 2);
    this.home.style.display = p.visible ? "block" : "none";
    this.home.style.left = `${p.x}px`;
    this.home.style.top = `${p.y}px`;
  }
}
