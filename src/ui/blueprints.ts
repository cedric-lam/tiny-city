// Blueprint library: copied areas kept in this browser, with download and import as plain JSON files.
// Files are untrusted: every one goes through parseBlueprint before it is stored or used.
import { parseBlueprint, type Blueprint } from "../game/blueprint";
import { el } from "./hud";
import { onLangChange, t, translateMessage, type StringKey } from "./i18n";
import { confirmBox } from "./modal";
import { decodeShare, encodeShare } from "../game/share";
import { codeBox, pasteBox } from "./share-ui";
import { KIT_IDS, kit } from "../game/kits";

const KEY = "tiny-city.blueprints";
export const MAX_BLUEPRINTS = 50;

export function loadBlueprints(): Blueprint[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    const out: Blueprint[] = [];
    for (const item of raw.slice(0, MAX_BLUEPRINTS)) {
      const r = parseBlueprint(item);
      if (r.ok) out.push(r.bp);
    }
    return out;
  } catch {
    return [];
  }
}

function storeBlueprints(list: Blueprint[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export class BlueprintLibrary {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private status: HTMLElement;
  private open = false;
  /** Set by main: start stamping the chosen blueprint. */
  onUse: (bp: Blueprint) => void = () => {};
  /** Phase 5, AE: open a blueprint in the district-kit editor (null: a new kit; index: its slot here). */
  onEdit: (bp: Blueprint | null, index: number | null) => void = () => {};

  constructor() {
    this.root = el("div", { id: "blueprints", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "blueprints-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.status = el("div", { class: "note", id: "bp-status", role: "status" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("bp.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("bp.title"));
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
    if (on) {
      this.render();
      (this.root.querySelector("#blueprints-close") as HTMLButtonElement | null)?.focus();
    }
  }

  /** Replace the blueprint in a slot (the kit editor saving back); falls back to adding. */
  put(index: number | null, bp: Blueprint): { ok: boolean; message: string; index?: number } {
    const list = loadBlueprints();
    if (index === null || !list[index]) {
      const r = this.add(bp);
      return { ...r, index: r.ok ? loadBlueprints().length - 1 : undefined };
    }
    list[index] = { ...bp, name: bp.name || list[index].name };
    if (!storeBlueprints(list)) return { ok: false, message: translateMessage("Could not save: the browser refused (storage full or blocked).") };
    if (this.open) this.render();
    return { ok: true, message: t("bp.saved", { name: list[index].name }), index };
  }

  /** Keep a blueprint; returns the message to show. */
  add(bp: Blueprint): { ok: boolean; message: string } {
    const list = loadBlueprints();
    if (list.length >= MAX_BLUEPRINTS) return { ok: false, message: t("bp.full", { max: MAX_BLUEPRINTS }) };
    let name = bp.name || t("bp.title");
    // Keep names unique so the list stays readable.
    for (let n = 2; list.some((b) => b.name === name); n++) name = `${bp.name} (${n})`.slice(0, 40);
    list.push({ ...bp, name });
    if (!storeBlueprints(list)) return { ok: false, message: translateMessage("Could not save: the browser refused (storage full or blocked).") };
    if (this.open) this.render();
    return { ok: true, message: t("bp.saved", { name }) };
  }

  private render(): void {
    const list = loadBlueprints();
    const b = this.body;
    b.replaceChildren();
    // Built-in district kits (phase 4, N2).
    const kits = el("section", { id: "bp-kits" });
    kits.append(el("h2", {}, t("kits.title")), el("div", { class: "note" }, t("kits.note")));
    const fresh = el("button", { id: "bp-new-kit" }, t("kit.new"));
    fresh.addEventListener("click", () => {
      this.toggle(false);
      this.onEdit(null, null);
    });
    kits.append(fresh);
    for (const id of KIT_IDS) {
      const k = kit(id);
      const row = el("div", { class: "bp-row" });
      const use = el("button", { class: "bp-use", id: `kit-${id}` }, t("bp.use"));
      use.addEventListener("click", () => {
        this.toggle(false);
        this.onUse({ ...kit(id), name: t(`kit.${id}` as StringKey) });
      });
      const ed = el("button", { class: "bp-edit", id: `kit-edit-${id}` }, t("kit.editCopy"));
      ed.addEventListener("click", () => {
        this.toggle(false);
        this.onEdit({ ...kit(id), name: t(`kit.${id}` as StringKey) }, null);
      });
      const acts = el("div", { class: "row wrap" });
      acts.append(use, ed);
      row.append(el("b", {}, t(`kit.${id}` as StringKey)), el("div", { class: "dim" }, `${t(`kit.${id}.desc` as StringKey)} · ${t("bp.info", { w: k.w, d: k.d, n: k.buildings.length, roads: k.roads.length })}`), acts);
      kits.append(row);
    }
    b.append(kits);
    const sec = el("section");
    sec.append(el("h2", {}, t("kits.yours")));
    if (!list.length) sec.append(el("div", { class: "note" }, t("bp.empty")));
    list.forEach((bp, i) => {
      const row = el("div", { class: "bp-row" });
      const name = el("input", { type: "text", maxlength: "40", value: bp.name, "aria-label": t("bp.name") }) as HTMLInputElement;
      name.addEventListener("change", () => {
        const all = loadBlueprints();
        if (!all[i]) return;
        all[i].name = name.value.replace(/[\u0000-\u001f]/g, "").slice(0, 40);
        storeBlueprints(all);
      });
      const info = el("div", { class: "dim" }, t("bp.info", { w: bp.w, d: bp.d, n: bp.buildings.length, roads: bp.roads.length }));
      const use = el("button", { class: "bp-use" }, t("bp.use"));
      use.addEventListener("click", () => {
        this.toggle(false);
        this.onUse(loadBlueprints()[i] ?? bp);
      });
      const down = el("button", {}, t("bp.download"));
      down.addEventListener("click", () => {
        const cur = loadBlueprints()[i] ?? bp;
        const blob = new Blob([JSON.stringify(cur)], { type: "application/json" });
        const safe = (cur.name || "blueprint").replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 40);
        const a = el("a", { href: URL.createObjectURL(blob), download: `${safe}.blueprint.json` });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      });
      const del = el("button", { class: "danger" }, t("bp.delete"));
      del.addEventListener("click", async () => {
        if (!(await confirmBox(t("bp.deleteAsk"), t("bp.delete")))) return;
        const all = loadBlueprints();
        all.splice(i, 1);
        storeBlueprints(all);
        this.render();
      });
      const actions = el("div", { class: "row wrap" });
      const share = el("button", { class: "bp-share" }, t("share.make"));
      share.addEventListener("click", async () => {
        const code = await encodeShare("blueprint", loadBlueprints()[i] ?? bp);
        row.append(codeBox(code));
      });
      const ed = el("button", { class: "bp-edit" }, t("kit.edit"));
      ed.addEventListener("click", () => {
        this.toggle(false);
        this.onEdit(loadBlueprints()[i] ?? bp, i);
      });
      actions.append(use, ed, down, share, del);
      row.append(name, info, actions);
      sec.append(row);
    });
    b.append(sec);

    const io = el("section");
    const file = el("input", { type: "file", accept: ".json,application/json", id: "bp-file", "aria-label": t("bp.import") }) as HTMLInputElement;
    file.style.display = "none";
    file.addEventListener("change", async () => {
      const f = file.files?.[0];
      file.value = "";
      if (!f) return;
      if (f.size > 2_000_000) {
        this.status.textContent = translateMessage("That blueprint file is too large.");
        return;
      }
      const r = parseBlueprint(await f.text());
      if (!r.ok) {
        this.status.textContent = translateMessage(r.message);
        return;
      }
      const res = this.add(r.bp);
      this.render();
      this.status.textContent = res.ok ? t("bp.imported", { name: r.bp.name }) : res.message;
    });
    const imp = el("button", { id: "bp-import" }, t("bp.import"));
    imp.addEventListener("click", () => file.click());
    const paste = pasteBox(async (code) => {
      const d = await decodeShare(code);
      if (!d.ok || d.kind !== "blueprint") {
        this.status.textContent = d.ok ? t("share.wrongKind") : translateMessage(d.message);
        return;
      }
      const r = parseBlueprint(d.data);
      if (!r.ok) {
        this.status.textContent = translateMessage(r.message);
        return;
      }
      const res = this.add(r.bp);
      this.render();
      this.status.textContent = res.ok ? t("bp.imported", { name: r.bp.name }) : res.message;
    }, "bp-paste");
    io.append(imp, file, paste, this.status, el("div", { class: "note" }, t("bp.note")));
    b.append(io);
  }
}
