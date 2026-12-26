// Places sheet (phase 3): search the map (districts, building kinds, your house, "x, z" coordinates) and
// camera bookmarks kept in this browser.
import { BUILDING_KINDS, type BuildingKind } from "../game/catalog";
import { DISTRICTS, districtCentre } from "../game/districts";
import type { Game } from "../game/game";
import { el } from "./hud";
import { districtName, kindName, onLangChange, t, translateMessage } from "./i18n";
import { decodeShare, parseSharedView } from "../game/share";
import { pasteBox } from "./share-ui";
import { icon } from "./icons";

const KEY = "tiny-city.bookmarks";
export const MAX_BOOKMARKS = 20;

export interface Bookmark {
  name: string;
  target: [number, number, number];
  position: [number, number, number];
}

interface ViewLike {
  getView(): unknown;
  setView(v: unknown): void;
  focus(x: number, z: number, distance?: number): void;
}

export interface SearchHit {
  label: string;
  x: number;
  z: number;
  distance: number;
}

const vec3 = (a: unknown): a is [number, number, number] => Array.isArray(a) && a.length === 3 && a.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) < 1e5);

export function loadBookmarks(): Bookmark[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((b) => b && typeof b.name === "string" && vec3(b.target) && vec3(b.position))
      .slice(0, MAX_BOOKMARKS)
      .map((b) => ({ name: String(b.name).slice(0, 40), target: b.target, position: b.position }));
  } catch {
    return [];
  }
}

function storeBookmarks(list: Bookmark[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage blocked: bookmarks just do not persist.
  }
}

const norm = (s: string) => s.toLocaleLowerCase().normalize("NFKC").replace(/\s+/g, " ").trim();

/** Everything on the map that matches the query, nearest to (fromX, fromZ) first within each kind. */
export function searchMap(game: Game, query: string, fromX: number, fromZ: number): SearchHit[] {
  const q = norm(query);
  if (!q) return [];
  const hits: SearchHit[] = [];
  const coord = /^(\d{1,3})\s*[, ]\s*(\d{1,3})$/.exec(q);
  if (coord) {
    const x = Number(coord[1]), z = Number(coord[2]);
    if (game.city.inBounds(x, z)) hits.push({ label: `${x}, ${z} · ${districtName(game.city.districtName(x, z))}`, x, z, distance: 0 });
  }
  for (const d of DISTRICTS) {
    if (norm(districtName(d.name)).includes(q) || norm(d.name).includes(q)) hits.push({ label: districtName(d.name), x: districtCentre(d.id, game.city.size)[0], z: districtCentre(d.id, game.city.size)[1], distance: 0 });
  }
  const kinds = BUILDING_KINDS.filter((k) => norm(kindName(k)).includes(q) || k.includes(q) || (k === "myhouse" && norm(t("hud.myHouse")).includes(q)));
  for (const kind of kinds) {
    const found: SearchHit[] = [];
    for (const b of game.city.buildings.values()) {
      if (b.kind !== kind) continue;
      const x = b.x + b.w / 2, z = b.z + b.d / 2;
      found.push({ label: `${kindName(kind as BuildingKind)} · ${districtName(game.city.districtName(b.x, b.z))}`, x, z, distance: Math.hypot(x - fromX, z - fromZ) });
    }
    found.sort((a, b) => a.distance - b.distance);
    hits.push(...found.slice(0, 8));
  }
  return hits.slice(0, 40);
}

export class PlacesSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private query = "";

  constructor(private game: Game, private view: ViewLike) {
    this.root = el("div", { id: "places", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "places-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("places.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("places.title"));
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
      (this.root.querySelector("#places-search") as HTMLInputElement | null)?.focus();
    }
  }

  get isOpen(): boolean {
    return this.open;
  }

  private target(): [number, number] {
    const v = this.view.getView() as { target?: number[] } | undefined;
    return v?.target ? [v.target[0], v.target[2]] : [this.game.city.size / 2, this.game.city.size / 2];
  }

  private render(): void {
    const b = this.body;
    b.replaceChildren();
    const find = el("section");
    find.append(el("h2", {}, t("places.search")));
    const input = el("input", { type: "search", id: "places-search", value: this.query, placeholder: t("places.placeholder"), "aria-label": t("places.search") }) as HTMLInputElement;
    const list = el("div", { id: "places-results", role: "list" });
    const fill = () => {
      this.query = input.value.slice(0, 60);
      list.replaceChildren();
      if (!this.query.trim()) return;
      const [tx, tz] = this.target();
      const hits = searchMap(this.game, this.query, tx, tz);
      if (!hits.length) list.append(el("div", { class: "note" }, t("places.none")));
      for (const h of hits) {
        const btn = el("button", { class: "place-hit", role: "listitem" }, h.label);
        btn.addEventListener("click", () => {
          this.view.focus(h.x, h.z);
          this.toggle(false);
        });
        list.append(btn);
      }
    };
    input.addEventListener("input", fill);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") (list.querySelector("button") as HTMLButtonElement | null)?.click();
    });
    find.append(input, list, el("div", { class: "note" }, t("places.hint")));
    fill();
    b.append(find);

    const marks = el("section");
    marks.append(el("h2", {}, t("places.bookmarks")));
    const all = loadBookmarks();
    const add = el("button", { id: "bm-add" }, t("places.add"));
    add.disabled = all.length >= MAX_BOOKMARKS;
    add.addEventListener("click", () => {
      const v = this.view.getView() as { target: [number, number, number]; position: [number, number, number] };
      const list2 = loadBookmarks();
      const [x, z] = [Math.round(v.target[0]), Math.round(v.target[2])];
      list2.push({ name: `${districtName(this.game.city.districtName(x, z))} (${x}, ${z})`, target: v.target, position: v.position });
      storeBookmarks(list2.slice(0, MAX_BOOKMARKS));
      this.render();
    });
    marks.append(add);
    if (!all.length) marks.append(el("div", { class: "note" }, t("places.noMarks")));
    all.forEach((m, i) => {
      const row = el("div", { class: "bm-row row" });
      const name = el("input", { type: "text", maxlength: "40", value: m.name, "aria-label": t("bp.name") }) as HTMLInputElement;
      name.addEventListener("change", () => {
        const l = loadBookmarks();
        if (!l[i]) return;
        l[i].name = name.value.replace(/[\u0000-\u001f]/g, "").slice(0, 40);
        storeBookmarks(l);
      });
      const go = el("button", { class: "bm-go" }, t("places.go"));
      go.addEventListener("click", () => {
        this.view.setView(m);
        this.toggle(false);
      });
      const del = el("button", { class: "danger" }, icon("✕"));
      del.setAttribute("aria-label", t("bp.delete"));
      del.addEventListener("click", () => {
        const l = loadBookmarks();
        l.splice(i, 1);
        storeBookmarks(l);
        this.render();
      });
      row.append(name, go, del);
      marks.append(row);
    });
    marks.append(el("div", { class: "note" }, t("places.keys")));
    b.append(marks);

    const visit = el("section");
    visit.append(el("h2", {}, t("share.visit")));
    const note = el("div", { class: "note", role: "status" });
    visit.append(pasteBox(async (code) => {
      const d = await decodeShare(code);
      const v = d.ok && d.kind === "view" ? parseSharedView(d.data) : null;
      if (!v) {
        note.textContent = d.ok ? t("share.wrongKind") : translateMessage(d.message);
        return;
      }
      if (v.map !== this.game.city.seed) {
        note.textContent = t("share.otherMap", { map: v.map });
        return;
      }
      this.view.setView({ target: v.target, position: v.position });
      this.game.clock.setHour(v.hour);
      this.game.message = { ok: true, message: v.message ? t("share.postcardSays", { message: v.message }) : t("share.arrived") };
      this.toggle(false);
    }, "view-paste"), note, el("div", { class: "note" }, t("share.visitNote")));
    b.append(visit);
  }

  /** Number keys 1–9 with Alt jump to bookmarks. */
  jump(index: number): boolean {
    const m = loadBookmarks()[index];
    if (!m) return false;
    this.view.setView(m);
    return true;
  }
}
