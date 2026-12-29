// District-kit editor (phase 5, AE): paint a neighbourhood on a grid (roads, paths, zones, trees) and set
// buildings into it, then save it to the blueprint library, stamp it into the city, download it as a JSON file or
// share it as a code. A kit is an ordinary blueprint (game/kit-editor.ts makes it; parseBlueprint checks it).
// Mouse: click or drag to paint, click to set a building. Keyboard: arrows move the cursor, Space or Enter
// paints or sets, R turns the building, Delete erases.
import { CATALOG, footprint, type BuildingKind } from "../game/catalog";
import { parseBlueprint, type Blueprint } from "../game/blueprint";
import { KIT_BRUSHES, KIT_KINDS, KIT_MAX, KIT_MIN, KitDraft, type KitBrush, type KitResult } from "../game/kit-editor";
import { KIT_IDS, kit } from "../game/kits";
import { encodeShare } from "../game/share";
import { checkText } from "../game/validator";
import { el } from "./hud";
import { kindName, onLangChange, t, type StringKey } from "./i18n";
import { codeBox } from "./share-ui";
import { describeProblem } from "./check-text";

type Brush = KitBrush | "building";
const COLOURS = { road: "#5a5f68", path: "#c8b48a", zone: ["", "#6fbf73", "#5b8def", "#e0a040"], tree: "#2f8a3a", grass: "#24301f", grid: "rgba(255,255,255,0.08)" };
const CATEGORY_COLOUR: Record<string, string> = { homes: "#d8a878", work: "#8aa0c8", shops: "#e07a8a", civic: "#b89ae0", services: "#7ac0c0" };

export class KitEditor {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private title: HTMLElement;
  private open = false;
  private draft = new KitDraft(12, 12, "My kit");
  private brush: Brush = "road";
  private kind: BuildingKind = "house";
  private rot = 0;
  private cursor = { x: 0, z: 0 };
  private hover: { x: number; z: number } | null = null;
  private painting = false;
  private canvas!: HTMLCanvasElement;
  private status!: HTMLElement;
  private counts!: HTMLElement;
  private savedRevision = 0;
  /** Library slot this kit was opened from (saving writes back there). */
  private source: number | null = null;
  /** Set by main: keep in the library (index: replace that entry), stamp into the city. */
  onSave: (bp: Blueprint, index: number | null) => { ok: boolean; message: string; index?: number } = () => ({ ok: false, message: "" });
  onUse: (bp: Blueprint) => void = () => {};

  constructor() {
    this.root = el("div", { id: "kit-editor", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    this.title = el("h1");
    const close = el("button", { id: "kit-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(this.title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    window.addEventListener("mouseup", () => (this.painting = false));
    const relabel = () => {
      this.title.textContent = t("kit.editor");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("kit.editor"));
      if (this.open) this.render();
    };
    relabel();
    onLangChange(relabel);
  }

  get isOpen(): boolean {
    return this.open;
  }

  /** The kit being edited (for checks). */
  get current(): KitDraft {
    return this.draft;
  }

  toggle(on = !this.open): void {
    this.open = on;
    this.root.style.display = on ? "flex" : "none";
    if (on) {
      this.render();
      this.canvas.focus();
    }
  }

  /** Open a blueprint for editing (null: a new empty kit). `index`: its place in the library. */
  edit(bp: Blueprint | null, index: number | null = null): void {
    this.draft = bp ? KitDraft.fromBlueprint(bp) : new KitDraft(12, 12, t("kit.newName"));
    this.source = index;
    this.savedRevision = this.draft.revision;
    this.cursor = { x: 0, z: 0 };
    this.toggle(true);
  }

  private say(msg: string): void {
    this.status.textContent = msg;
  }

  private reasonText(r: KitResult): string {
    return r.ok ? "" : t(`kit.why.${r.reason}` as StringKey);
  }

  private applyAt(x: number, z: number, drag = false): void {
    const d = this.draft;
    if (this.brush === "building") {
      if (drag) return;
      const r = d.place(this.kind, x, z, this.rot);
      this.say(r.ok ? t("kit.placed", { kind: kindName(this.kind) }) : this.reasonText(r));
    } else {
      const r = d.paint(this.brush, x, z);
      if (!drag || r.ok) this.say(r.ok ? "" : this.reasonText(r));
    }
    this.draw();
  }

  private cellAt(e: MouseEvent): { x: number; z: number } | null {
    const r = this.canvas.getBoundingClientRect();
    const s = this.cell();
    const x = Math.floor(((e.clientX - r.left) * (this.canvas.width / r.width)) / s), z = Math.floor(((e.clientY - r.top) * (this.canvas.height / r.height)) / s);
    return this.draft.inside(x, z) ? { x, z } : null;
  }

  private cell(): number {
    return Math.max(10, Math.min(24, Math.floor(560 / Math.max(this.draft.w, this.draft.d))));
  }

  private describe(x: number, z: number): string {
    const d = this.draft, i = z * d.w + x;
    const b = d.buildingAt(x, z);
    const what = b ? kindName(b.kind) : d.roads[i] ? t("kit.b.road") : d.paths[i] ? t("kit.b.path") : d.zones[i] ? t(`kit.b.${["", "home", "shop", "office"][d.zones[i]]}` as StringKey) : d.trees[i] ? t("kit.b.tree") : t("kit.empty");
    return t("kit.cursor", { x: x + 1, z: z + 1, what });
  }

  private render(): void {
    this.body.replaceChildren();
    // One section spanning the sheet (the sheet body is a grid of cards).
    const b = el("section", { id: "kit-main" });
    b.style.gridColumn = "1 / -1";
    this.body.append(b);
    const d = this.draft;
    b.append(el("div", { class: "note" }, t("kit.note")));
    // Name, size, and what to open.
    const top = el("div", { class: "row wrap" });
    const name = el("input", { type: "text", id: "kit-name", maxlength: "40", value: d.name, "aria-label": t("bp.name") }) as HTMLInputElement;
    name.addEventListener("change", () => { d.name = name.value.replace(/[\u0000-\u001f]/g, "").slice(0, 40); d.revision++; });
    const size = (id: string, label: StringKey, v: number, set: (n: number) => void) => {
      const i = el("input", { type: "number", id, min: String(KIT_MIN), max: String(KIT_MAX), value: String(v), "aria-label": t(label) }) as HTMLInputElement;
      i.addEventListener("change", () => { set(Number(i.value)); this.render(); });
      const l = el("label", { class: "slider" });
      l.append(el("span", {}, t(label)), i);
      return l;
    };
    top.append(name, size("kit-w", "kit.width", d.w, (n) => d.resize(n, d.d)), size("kit-d", "kit.depth", d.d, (n) => d.resize(d.w, n)));
    const openSel = el("select", { id: "kit-open", "aria-label": t("kit.open") }) as HTMLSelectElement;
    openSel.append(el("option", { value: "" }, t("kit.open")), el("option", { value: "new" }, t("kit.new")));
    for (const id of KIT_IDS) openSel.append(el("option", { value: `kit:${id}` }, `${t("kits.title")}: ${t(`kit.${id}` as StringKey)}`));
    openSel.addEventListener("change", () => {
      const v = openSel.value;
      if (v === "new") this.edit(null);
      else if (v.startsWith("kit:")) this.edit({ ...kit(v.slice(4) as (typeof KIT_IDS)[number]), name: t(`kit.${v.slice(4)}` as StringKey) });
    });
    top.append(openSel);
    b.append(top);
    // Brushes.
    const brushes = el("div", { class: "row wrap", role: "toolbar", "aria-label": t("kit.brushes") });
    for (const br of [...KIT_BRUSHES, "building"] as Brush[]) {
      const btn = el("button", { id: `kit-brush-${br}`, "aria-pressed": String(br === this.brush) }, t(`kit.b.${br}` as StringKey));
      btn.addEventListener("click", () => { this.brush = br; this.render(); });
      brushes.append(btn);
    }
    const kindSel = el("select", { id: "kit-kind", "aria-label": t("kit.kind") }) as HTMLSelectElement;
    for (const k of KIT_KINDS) kindSel.append(el("option", { value: k }, `${kindName(k)} (${CATALOG[k].w}×${CATALOG[k].d})`));
    kindSel.value = this.kind;
    kindSel.addEventListener("change", () => { this.kind = kindSel.value as BuildingKind; this.brush = "building"; this.render(); });
    const turn = el("button", { id: "kit-rotate" }, t("kit.rotate", { n: this.rot * 90 }));
    turn.addEventListener("click", () => { this.rot = (this.rot + 1) & 3; this.render(); });
    brushes.append(kindSel, turn);
    b.append(brushes);
    // The grid.
    const s = this.cell();
    this.canvas = el("canvas", { id: "kit-canvas", tabindex: "0", role: "application", "aria-label": t("kit.canvas"), "aria-describedby": "kit-status" }) as HTMLCanvasElement;
    this.canvas.width = d.w * s;
    this.canvas.height = d.d * s;
    this.canvas.style.cssText = `max-width:100%;image-rendering:pixelated;cursor:crosshair;border:1px solid rgba(255,255,255,0.2)`;
    this.canvas.addEventListener("mousedown", (e) => {
      const c = this.cellAt(e);
      if (!c) return;
      this.painting = true;
      this.cursor = c;
      this.applyAt(c.x, c.z);
    });
    this.canvas.addEventListener("mousemove", (e) => {
      const c = this.cellAt(e);
      this.hover = c;
      if (c && this.painting && this.brush !== "building") this.applyAt(c.x, c.z, true);
      else this.draw();
    });
    this.canvas.addEventListener("mouseleave", () => { this.hover = null; this.draw(); });
    this.canvas.addEventListener("keydown", (e) => this.key(e));
    b.append(this.canvas);
    this.status = el("div", { class: "note", id: "kit-status", role: "status", "aria-live": "polite" });
    this.counts = el("div", { class: "dim", id: "kit-counts" });
    b.append(this.status, this.counts);
    // Save, stamp, share.
    const actions = el("div", { class: "row wrap" });
    const save = el("button", { id: "kit-save" }, t("kit.save"));
    save.addEventListener("click", () => {
      const r = this.onSave(d.toBlueprint(), this.source);
      if (r.ok) { this.savedRevision = d.revision; if (r.index !== undefined) this.source = r.index; }
      this.say(r.message);
    });
    const use = el("button", { id: "kit-use" }, t("kit.use"));
    use.addEventListener("click", () => {
      if (!d.counts().roads && !d.counts().buildings && !d.counts().zones && !d.counts().trees && !d.counts().paths) return this.say(t("kit.nothing"));
      this.toggle(false);
      this.onUse(d.toBlueprint());
    });
    const dl = el("button", { id: "kit-download" }, t("bp.download"));
    dl.addEventListener("click", () => {
      const bp = d.toBlueprint();
      const a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify(bp, null, 1)], { type: "application/json" })), download: `${(bp.name || "kit").replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 40)}.blueprint.json` }) as HTMLAnchorElement;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    const out = el("div");
    const share = el("button", { id: "kit-share" }, t("share.make"));
    share.addEventListener("click", async () => out.replaceChildren(codeBox(await encodeShare("blueprint", d.toBlueprint()))));
    const file = el("input", { type: "file", accept: ".json,application/json", id: "kit-file", "aria-label": t("kit.load") }) as HTMLInputElement;
    file.style.display = "none";
    file.addEventListener("change", async () => {
      const f = file.files?.[0];
      file.value = "";
      if (!f) return;
      const text = f.size > 2_000_000 ? "" : await f.text();
      const r = parseBlueprint(text);
      if (r.ok) return this.edit(r.bp);
      // Say exactly what is wrong (line, place in the file, value).
      const rep = checkText(text);
      this.say(rep.problems.length ? describeProblem(rep.problems[0]) : t("kit.notKit"));
    });
    const load = el("button", { id: "kit-load" }, t("kit.load"));
    load.addEventListener("click", () => file.click());
    const clear = el("button", { id: "kit-clear", class: "danger" }, t("kit.clear"));
    clear.addEventListener("click", () => { d.clear(); this.draw(); });
    actions.append(save, use, dl, share, load, file, clear);
    b.append(actions, out, el("div", { class: "note" }, t("kit.keys")));
    this.draw();
  }

  private key(e: KeyboardEvent): void {
    const d = this.draft, c = this.cursor;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (moves[e.key]) {
      c.x = Math.max(0, Math.min(d.w - 1, c.x + moves[e.key][0]));
      c.z = Math.max(0, Math.min(d.d - 1, c.z + moves[e.key][1]));
      if (e.shiftKey && this.brush !== "building") this.applyAt(c.x, c.z, true);
      this.say(this.describe(c.x, c.z));
      this.draw();
    } else if (e.key === " " || e.key === "Enter") this.applyAt(c.x, c.z);
    else if (e.key === "Delete" || e.key === "Backspace") {
      const r = d.paint("erase", c.x, c.z);
      this.say(r.ok ? this.describe(c.x, c.z) : this.reasonText(r));
      this.draw();
    } else if (e.key === "r" || e.key === "R") {
      this.rot = (this.rot + 1) & 3;
      const btn = this.root.querySelector("#kit-rotate");
      if (btn) btn.textContent = t("kit.rotate", { n: this.rot * 90 });
      this.draw();
    } else if (e.key === "Escape") return;
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  private draw(): void {
    const d = this.draft, s = this.cell();
    const g = this.canvas.getContext("2d");
    if (g) {
      g.fillStyle = COLOURS.grass;
      g.fillRect(0, 0, this.canvas.width, this.canvas.height);
      for (let z = 0; z < d.d; z++)
        for (let x = 0; x < d.w; x++) {
          const i = z * d.w + x, px = x * s, pz = z * s;
          if (d.roads[i]) { g.fillStyle = COLOURS.road; g.fillRect(px, pz, s, s); }
          else if (d.paths[i]) { g.fillStyle = COLOURS.path; g.fillRect(px + s * 0.25, pz + s * 0.25, s * 0.5, s * 0.5); }
          else if (d.zones[i]) { g.fillStyle = COLOURS.zone[d.zones[i]]; g.globalAlpha = 0.55; g.fillRect(px + 1, pz + 1, s - 2, s - 2); g.globalAlpha = 1; }
          if (d.trees[i]) { g.fillStyle = COLOURS.tree; g.beginPath(); g.arc(px + s / 2, pz + s / 2, s * 0.32, 0, Math.PI * 2); g.fill(); }
          g.strokeStyle = COLOURS.grid;
          g.strokeRect(px + 0.5, pz + 0.5, s - 1, s - 1);
        }
      for (const bd of d.buildings) this.drawBuilding(g, bd.kind, bd.x, bd.z, bd.rot, s, CATEGORY_COLOUR[CATALOG[bd.kind].category] ?? "#ccc");
      // The building that would go here, green if it fits.
      const at = this.hover ?? (document.activeElement === this.canvas ? this.cursor : null);
      if (at && this.brush === "building") {
        const ok = d.canPlace(this.kind, at.x, at.z, this.rot).ok;
        g.globalAlpha = 0.5;
        this.drawBuilding(g, this.kind, at.x, at.z, this.rot, s, ok ? "#6fe08a" : "#ff6a5a");
        g.globalAlpha = 1;
      }
      if (document.activeElement === this.canvas) {
        g.strokeStyle = "#ffe066";
        g.lineWidth = 2;
        g.strokeRect(this.cursor.x * s + 1, this.cursor.z * s + 1, s - 2, s - 2);
        g.lineWidth = 1;
      }
    }
    const n = d.counts();
    this.counts.textContent = t("kit.counts", { roads: n.roads, paths: n.paths, zones: n.zones, trees: n.trees, buildings: n.buildings }) + (d.revision !== this.savedRevision ? ` · ${t("kit.unsaved")}` : "");
  }

  private drawBuilding(g: CanvasRenderingContext2D, kind: BuildingKind, x: number, z: number, rot: number, s: number, colour: string): void {
    const f = footprint(kind, rot);
    g.fillStyle = colour;
    g.fillRect(x * s + 2, z * s + 2, f.w * s - 4, f.d * s - 4);
    // The front (rot 0 faces +z, down the grid; 1 +x; 2 -z; 3 -x).
    g.fillStyle = "#1a1a1a";
    const t2 = Math.max(2, s * 0.18);
    if (rot === 0) g.fillRect(x * s + 2, (z + f.d) * s - 2 - t2, f.w * s - 4, t2);
    else if (rot === 1) g.fillRect((x + f.w) * s - 2 - t2, z * s + 2, t2, f.d * s - 4);
    else if (rot === 2) g.fillRect(x * s + 2, z * s + 2, f.w * s - 4, t2);
    else g.fillRect(x * s + 2, z * s + 2, t2, f.d * s - 4);
    if (s >= 14) {
      g.fillStyle = "#101010";
      g.font = `${Math.round(s * 0.5)}px sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(kindName(kind).slice(0, f.w * s > 40 ? 3 : 1), (x + f.w / 2) * s, (z + f.d / 2) * s);
    }
  }
}
