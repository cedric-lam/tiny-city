// Building customiser (phase 5, AE): one home, shop or office gets its own wall, roof and trim colours, roof
// style, floors, awning and sign board, and up to 12 characters of words on the sign. Changes show at once (anime
// look; the classic look keeps the usual model). Kept in the save (ext.creator.custom), checked on load.
import { ROOF_STYLES } from "../game/content-pack";
import { SIGN_TEXT_MAX, baseOf, checkCustom, defaultCustom, type BuildingCustom } from "../game/creator";
import type { Game } from "../game/game";
import { el } from "./hud";
import { kindName, onLangChange, t, translateMessage, type StringKey } from "./i18n";

export class Customiser {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private title: HTMLElement;
  private at: { x: number; z: number } | null = null;
  private draft: BuildingCustom | null = null;
  /** Set by main: the panel closed (main puts the customise tool back, so another building can be picked). */
  onClose: () => void = () => {};

  constructor(private game: Game) {
    this.root = el("div", { id: "customiser", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    this.title = el("h1");
    const close = el("button", { id: "customiser-close" });
    close.addEventListener("click", () => this.close());
    head.append(this.title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("cust.title"));
      if (this.at) this.render();
      else this.title.textContent = t("cust.title");
    };
    relabel();
    onLangChange(relabel);
  }

  get isOpen(): boolean {
    return this.at !== null;
  }

  /** Open for the building at a tile; false (with a message) if it cannot be customised. */
  openAt(x: number, z: number): boolean {
    const b = this.game.city.buildingAt(x, z);
    if (!b || !baseOf(b.kind)) {
      this.game.message = { ok: false, message: "Click a home, shop or office to customise it." };
      return false;
    }
    this.at = { x: b.x, z: b.z };
    this.draft = { ...(this.game.creator.customFor(b.x, b.z) ?? defaultCustom(b.kind)) };
    this.root.style.display = "flex";
    this.render();
    (this.root.querySelector("#cust-walls") as HTMLInputElement | null)?.focus();
    return true;
  }

  close(): void {
    if (!this.at) return;
    this.at = null;
    this.draft = null;
    this.root.style.display = "none";
    this.onClose();
  }

  private apply(): void {
    if (!this.at || !this.draft) return;
    const r = this.game.creator.customise(this.at.x, this.at.z, this.draft);
    this.game.message = { ok: r.ok, message: r.message };
  }

  private render(): void {
    const at = this.at, d = this.draft;
    if (!at || !d) return;
    const b = this.game.city.buildingAt(at.x, at.z);
    if (!b) return this.close();
    this.title.textContent = t("cust.titleFor", { kind: kindName(b.kind) });
    this.body.replaceChildren();
    const body = el("section", { id: "cust-main" });
    body.style.gridColumn = "1 / -1";
    this.body.append(body);
    body.append(el("div", { class: "note" }, t("cust.note")));
    const row = (label: string, input: HTMLElement) => {
      const l = el("label", { class: "slider" });
      l.append(el("span", {}, label), input);
      body.append(l);
      return input;
    };
    const colour = (id: string, label: StringKey, value: string, set: (v: string) => void) => {
      const i = row(t(label), el("input", { type: "color", id, value })) as HTMLInputElement;
      i.addEventListener("input", () => { set(i.value); this.apply(); });
    };
    colour("cust-walls", "creator.walls", d.walls, (v) => (d.walls = v));
    colour("cust-roof", "creator.roof", d.roof, (v) => (d.roof = v));
    colour("cust-trim", "creator.trim", d.trim, (v) => (d.trim = v));
    const style = row(t("creator.roofStyle"), el("select", { id: "cust-roofstyle" })) as HTMLSelectElement;
    for (const s of ROOF_STYLES) style.append(el("option", { value: s }, t(`creator.roof.${s}` as StringKey)));
    style.value = d.roofStyle;
    style.addEventListener("change", () => { d.roofStyle = style.value as BuildingCustom["roofStyle"]; this.apply(); });
    const floors = row(t("creator.floors"), el("input", { type: "number", id: "cust-floors", min: "1", max: "8", value: String(d.floors) })) as HTMLInputElement;
    floors.addEventListener("change", () => { d.floors = Math.max(1, Math.min(8, Math.round(Number(floors.value) || 1))); floors.value = String(d.floors); this.apply(); });
    const optional = (id: string, label: StringKey, onLabel: StringKey, value: string | null, fallback: string, set: (v: string | null) => void) => {
      const wrap = el("div", { class: "row wrap" });
      const box = el("input", { type: "checkbox", id: `${id}-on`, "aria-label": t(onLabel) }) as HTMLInputElement;
      box.checked = value !== null;
      const pick = el("input", { type: "color", id, value: value ?? fallback, "aria-label": t(label) }) as HTMLInputElement;
      pick.disabled = value === null;
      const lab = el("label", { class: "slider" });
      lab.append(box, el("span", {}, t(onLabel)));
      wrap.append(lab, pick);
      body.append(wrap);
      const upd = () => { pick.disabled = !box.checked; set(box.checked ? pick.value : null); this.apply(); if (id === "cust-sign") this.render(); };
      box.addEventListener("change", upd);
      pick.addEventListener("input", upd);
    };
    optional("cust-awning", "creator.awning", "creator.useAwning", d.awning, "#d84a3a", (v) => (d.awning = v));
    optional("cust-sign", "creator.sign", "creator.useSign", d.sign, "#ffd070", (v) => (d.sign = v));
    const words = row(t("cust.words"), el("input", { type: "text", id: "cust-text", maxlength: String(SIGN_TEXT_MAX * 2), value: d.text, placeholder: t("cust.wordsHint") })) as HTMLInputElement;
    words.disabled = d.sign === null;
    words.addEventListener("input", () => {
      const c = checkCustom({ ...d, text: words.value });
      d.text = c?.text ?? "";
      this.apply();
    });
    if (d.sign === null) body.append(el("div", { class: "dim" }, t("cust.needsSign")));
    const actions = el("div", { class: "row wrap" });
    const usual = el("button", { id: "cust-usual" }, t("creator.unpaint"));
    usual.addEventListener("click", () => {
      this.game.creator.uncustomise(at.x, at.z);
      this.game.message = { ok: true, message: translateMessage("Back to its usual look.") };
      this.close();
    });
    const done = el("button", { id: "cust-done" }, t("cust.done"));
    done.addEventListener("click", () => { this.apply(); this.close(); });
    actions.append(done, usual);
    body.append(actions, el("div", { class: "note" }, t("creator.animeOnly")));
  }
}
