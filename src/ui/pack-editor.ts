// Visual content-pack editor (phase 3, J): make a pack without writing JSON. Pack details, the packs it needs
// (with the lowest version), items in a table and chat lines, checked live by the same validator the game
// uses to load packs. Install it in this browser or download the .json file to share.
import { GAME_PACK_API, PACK_FORMAT, validatePack } from "../game/content-pack";
import { el } from "./hud";
import { onLangChange, t, type StringKey } from "./i18n";
import { icon } from "./icons";

const KINDS = ["furniture", "clothing", "food", "fish", "insect", "fossil", "art"] as const;
const SEASONS = ["spring", "summer", "autumn", "winter"] as const;

interface DraftItem {
  id: string;
  kind: string;
  name: string;
  price: number;
  seasons: string[];
  night: boolean;
  museum: boolean;
  deco: number;
}

interface Draft {
  id: string;
  name: string;
  author: string;
  packVersion: string;
  minGame: number;
  requires: { id: string; min: string }[];
  items: DraftItem[];
  dialogue: string;
}

const blank = (): Draft => ({ id: "my_pack", name: "My pack", author: "", packVersion: "1.0.0", minGame: GAME_PACK_API, requires: [], items: [{ id: "lantern", kind: "furniture", name: "Paper lantern", price: 400, seasons: [], night: false, museum: false, deco: 4 }], dialogue: "" });

export class PackEditor {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private d: Draft = blank();
  private status = "";
  /** Set by main: install the JSON text; returns errors (empty when installed). */
  onInstall: (json: string) => string[] = () => [];

  constructor() {
    this.root = el("div", { id: "pack-editor", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "pe-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("pe.title");
      this.root.setAttribute("aria-label", t("pe.title"));
      close.textContent = t("dash.close");
      if (this.open) this.render();
    };
    relabel();
    onLangChange(relabel);
    this.root.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.toggle(false);
    });
  }

  /** Open with an installed pack's JSON (to edit) or empty (a new pack). */
  edit(json: string | null): void {
    this.d = blank();
    this.status = "";
    if (json) {
      try {
        const o = JSON.parse(json);
        this.d = {
          id: String(o.id ?? ""), name: String(o.name ?? ""), author: String(o.author ?? ""), packVersion: String(o.packVersion ?? "1.0.0"),
          minGame: Number(o.minGame ?? 1), requires: Array.isArray(o.requires) ? o.requires.map((r: { id?: string; min?: string }) => ({ id: String(r.id ?? ""), min: String(r.min ?? "1.0.0") })) : [],
          items: Array.isArray(o.items) ? o.items.map((i: Record<string, unknown>) => ({ id: String(i.id ?? ""), kind: String(i.kind ?? "furniture"), name: String(i.name ?? ""), price: Number(i.price ?? 100), seasons: Array.isArray(i.seasons) ? i.seasons.map(String) : [], night: i.night === true, museum: i.museum === true, deco: Number(i.deco ?? 0) })) : [],
          dialogue: Array.isArray(o.dialogue) ? o.dialogue.join("\n") : "",
        };
      } catch {
        // Keep the blank draft.
      }
    }
    this.toggle(true);
  }

  toggle(on = !this.open): void {
    this.open = on;
    this.root.style.display = on ? "flex" : "none";
    if (on) this.render();
  }

  /** The pack as JSON-ready data (only fields that are set). */
  toJson(): Record<string, unknown> {
    const d = this.d;
    return {
      format: PACK_FORMAT, version: 2, id: d.id, name: d.name, ...(d.author ? { author: d.author } : {}), packVersion: d.packVersion, minGame: d.minGame,
      ...(d.requires.length ? { requires: d.requires } : {}),
      items: d.items.map((i) => ({
        id: i.id, kind: i.kind, name: i.name, price: i.price,
        ...(i.seasons.length ? { seasons: i.seasons } : {}), ...(i.night ? { night: true } : {}), ...(i.museum ? { museum: true } : {}), ...(i.kind === "furniture" ? { deco: i.deco } : {}),
      })),
      dialogue: d.dialogue.split("\n").map((l) => l.trim()).filter(Boolean),
    };
  }

  private input(value: string | number, on: (v: string) => void, attrs: Record<string, string> = {}): HTMLInputElement {
    const i = el("input", { type: typeof value === "number" ? "number" : "text", value: String(value), ...attrs }) as HTMLInputElement;
    i.addEventListener("change", () => {
      on(i.value);
      this.render();
    });
    return i;
  }

  private render(): void {
    const d = this.d;
    const b = this.body;
    b.replaceChildren();
    const sec = (key: StringKey) => {
      const s = el("section");
      s.append(el("h2", {}, t(key)));
      b.append(s);
      return s;
    };
    const field = (parent: HTMLElement, key: StringKey, input: HTMLElement) => {
      const l = el("label", { class: "kv" });
      l.append(el("span", {}, t(key)), input);
      parent.append(l);
    };
    const info = sec("pe.details");
    field(info, "pe.id", this.input(d.id, (v) => (d.id = v.trim()), { id: "pe-id", maxlength: "32" }));
    field(info, "pe.name", this.input(d.name, (v) => (d.name = v), { id: "pe-name", maxlength: "60" }));
    field(info, "pe.author", this.input(d.author, (v) => (d.author = v), { maxlength: "60" }));
    field(info, "pe.version", this.input(d.packVersion, (v) => (d.packVersion = v.trim()), { maxlength: "14" }));
    field(info, "pe.minGame", this.input(d.minGame, (v) => (d.minGame = Math.floor(Number(v) || 1)), { min: "1", max: "99" }));
    info.append(el("div", { class: "dim" }, t("pe.requires")));
    d.requires.forEach((r, i) => {
      const row = el("div", { class: "row wrap" });
      row.append(this.input(r.id, (v) => (r.id = v.trim()), { "aria-label": t("pe.id"), maxlength: "32" }), this.input(r.min, (v) => (r.min = v.trim()), { "aria-label": t("pe.version"), maxlength: "14" }));
      const del = el("button", { class: "danger" }, icon("✕"));
      del.addEventListener("click", () => {
        d.requires.splice(i, 1);
        this.render();
      });
      row.append(del);
      info.append(row);
    });
    const addReq = el("button", {}, t("pe.addReq"));
    addReq.addEventListener("click", () => {
      d.requires.push({ id: "", min: "1.0.0" });
      this.render();
    });
    info.append(addReq);

    const items = sec("pe.items");
    d.items.forEach((it, i) => {
      const card = el("div", { class: "bp-row pe-item" });
      const row1 = el("div", { class: "row wrap" });
      row1.append(this.input(it.id, (v) => (it.id = v.trim()), { "aria-label": t("pe.id"), maxlength: "32", size: "10" }));
      const kind = el("select", { "aria-label": t("pe.kind") }) as HTMLSelectElement;
      for (const k of KINDS) kind.append(el("option", { value: k }, t(`ik.${k}` as StringKey)));
      kind.value = it.kind;
      kind.addEventListener("change", () => {
        it.kind = kind.value;
        this.render();
      });
      row1.append(kind, this.input(it.name, (v) => (it.name = v), { "aria-label": t("pe.name"), maxlength: "40" }), this.input(it.price, (v) => (it.price = Math.floor(Number(v) || 0)), { "aria-label": t("pe.price"), min: "1", max: "100000" }));
      const del = el("button", { class: "danger" }, icon("✕"));
      del.setAttribute("aria-label", t("bp.delete"));
      del.addEventListener("click", () => {
        d.items.splice(i, 1);
        this.render();
      });
      row1.append(del);
      const row2 = el("div", { class: "row wrap" });
      for (const sn of SEASONS) {
        const l = el("label", { class: "check" });
        const c = el("input", { type: "checkbox" }) as HTMLInputElement;
        c.checked = it.seasons.includes(sn);
        c.addEventListener("change", () => {
          it.seasons = c.checked ? [...it.seasons, sn] : it.seasons.filter((x) => x !== sn);
          this.render();
        });
        l.append(c, el("span", {}, t(`season.${sn}` as StringKey)));
        row2.append(l);
      }
      for (const [k, key] of [["night", "pe.night"], ["museum", "pe.museum"]] as const) {
        const l = el("label", { class: "check" });
        const c = el("input", { type: "checkbox" }) as HTMLInputElement;
        c.checked = it[k];
        c.addEventListener("change", () => {
          it[k] = c.checked;
          this.render();
        });
        l.append(c, el("span", {}, t(key)));
        row2.append(l);
      }
      if (it.kind === "furniture") row2.append(el("span", { class: "dim" }, t("pe.deco")), this.input(it.deco, (v) => (it.deco = Math.floor(Number(v) || 0)), { min: "0", max: "20", "aria-label": t("pe.deco") }));
      card.append(row1, row2);
      items.append(card);
    });
    const addItem = el("button", { id: "pe-add-item" }, t("pe.addItem"));
    addItem.addEventListener("click", () => {
      d.items.push({ id: `item_${d.items.length + 1}`, kind: "food", name: "New item", price: 100, seasons: [], night: false, museum: false, deco: 0 });
      this.render();
    });
    items.append(addItem);

    const talk = sec("pe.dialogue");
    const ta = el("textarea", { rows: "4", id: "pe-dialogue", "aria-label": t("pe.dialogue") }) as HTMLTextAreaElement;
    ta.value = d.dialogue;
    ta.addEventListener("change", () => {
      d.dialogue = ta.value;
      this.render();
    });
    talk.append(ta, el("div", { class: "note" }, t("pe.dialogueNote")));

    const check = sec("pe.check");
    const json = this.toJson();
    const r = validatePack(json);
    if (r.ok) check.append(el("div", { class: "ok" }, t("pe.valid", { items: r.pack.items.length, lines: r.pack.dialogue.length })));
    else {
      check.append(el("div", { class: "bad", role: "alert" }, t("pe.invalid", { n: r.errors.length })));
      const ul = el("ul", { class: "news", id: "pe-errors" });
      for (const e of r.errors) ul.append(el("li", {}, e));
      check.append(ul);
    }
    const row = el("div", { class: "row wrap" });
    const inst = el("button", { id: "pe-install" }, t("pe.install"));
    inst.disabled = !r.ok;
    inst.addEventListener("click", () => {
      const errs = this.onInstall(JSON.stringify(json));
      this.status = errs.length ? errs.join("; ") : t("pe.installed", { name: d.name });
      this.render();
    });
    const dl = el("button", { id: "pe-download" }, t("pe.download"));
    dl.disabled = !r.ok;
    dl.addEventListener("click", () => {
      const a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify(json, null, 2)], { type: "application/json" })), download: `${d.id || "pack"}.json` });
      document.body.append(a);
      a.click();
      a.remove();
    });
    row.append(inst, dl);
    check.append(row);
    if (this.status) check.append(el("div", { class: "note", role: "status" }, this.status));
    check.append(el("div", { class: "note" }, t("pe.note")));
  }
}
