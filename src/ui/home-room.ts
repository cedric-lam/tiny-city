// Inside my home (phase 3, D4): a top-down room drawn on a canvas. Drag furniture to move it, click to select,
// R or the button to turn it. In the evening a friend may visit; Welcome them for friendship.
// Furniture comes from My life (Place at home). The layout is saved with the activities.
import type { Game } from "../game/game";
import { itemSpec } from "../game/life";
import { BED_PRICES, FLOOR_LEVELS, FLOOR_PRICES, MAX_BEDS, MAX_FLOORS, ROOMS, ROOM_KINDS, type RoomKind } from "../game/homeplan";
import { el } from "./hud";
import { itemName, onLangChange, t, translateMessage, type StringKey } from "./i18n";
import { EMOJI_FONTS, badgeText, useBadge } from "./icons";

const ICONS: Record<string, string> = {
  stool: "🪑", shelf: "🗄", kite: "🪁", sofa: "🛋", lamp: "🏮", kotatsu: "🍵", bookcase: "📚", plant: "🪴", fridge: "🧊", tv: "📺", futon: "🛏", planter: "🌱", birdhouse: "🐦", tatami: "🟩", screen: "🖼", aquarium: "🐠", bonsai: "🌳", records: "🎵", ricecooker: "🍚", daruma: "🎎",
};
const CELL = 56;

export class HomeRoom {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private canvas: HTMLCanvasElement;
  private open = false;
  private selected = -1;
  private drag: { index: number; ox: number; oy: number } | null = null;
  private status = "";
  private timer = 0;
  /** The floor shown (phase 4, U2), and the selection the side panel was drawn for. */
  private floor = 0;
  private sideSelected = -1;

  constructor(private game: Game) {
    this.root = el("div", { id: "home-room", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "home-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "room-body" });
    this.canvas = el("canvas", { id: "room-canvas", tabindex: "0" }) as HTMLCanvasElement;
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("home.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("home.title"));
      if (this.open) this.render();
    };
    relabel();
    onLangChange(relabel);
    this.root.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.toggle(false);
      else if (e.key.toLowerCase() === "r" && this.selected >= 0) {
        this.game.activities.rotateFurniture(this.selected);
        this.draw();
      } else if (this.selected >= 0 && e.key.startsWith("Arrow")) {
        // Keyboard placement: arrows move the selected piece.
        e.preventDefault();
        const p = this.game.activities.room[this.selected];
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
        this.game.activities.moveFurniture(this.selected, p.x + d[0], p.y + d[1]);
        this.draw();
      }
    });
    this.canvas.addEventListener("pointerdown", (e) => {
      const { x, y } = this.cellAt(e);
      const items = this.game.activities.syncRoom();
      const i = items.findIndex((p) => p.f === this.floor && p.x === x && p.y === y);
      this.selected = i;
      if (i >= 0) {
        this.drag = { index: i, ox: x, oy: y };
        this.canvas.setPointerCapture(e.pointerId);
      }
      this.draw();
    });
    this.canvas.addEventListener("pointermove", (e) => {
      if (!this.drag) return;
      const { x, y } = this.cellAt(e);
      if (x !== this.drag.ox || y !== this.drag.oy) {
        this.game.activities.moveFurniture(this.drag.index, x, y);
        this.drag.ox = x;
        this.drag.oy = y;
        this.draw();
      }
    });
    this.canvas.addEventListener("pointerup", () => {
      this.drag = null;
      // The side panel shows "To floor N" for the selected piece.
      if (this.selected !== this.sideSelected && this.game.homeplan.floors > 1) this.render();
    });
  }

  toggle(on = !this.open): void {
    this.open = on;
    this.root.style.display = on ? "flex" : "none";
    if (on) {
      this.render();
      this.canvas.focus();
    }
  }

  update(dt: number): void {
    if (!this.open) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 2;
    this.draw();
  }

  private cellAt(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    const sx = this.canvas.width / r.width;
    return { x: Math.floor(((e.clientX - r.left) * sx) / CELL), y: Math.floor(((e.clientY - r.top) * sx) / CELL) };
  }

  private render(): void {
    const g = this.game;
    const A = g.activities;
    this.body.replaceChildren();
    if (!g.city.myHouse) {
      this.body.append(el("div", { class: "note" }, t("home.noHouse")));
      return;
    }
    const { w, h } = A.roomSize();
    this.canvas.width = w * CELL;
    this.canvas.height = h * CELL;
    this.canvas.setAttribute("aria-label", t("home.help"));
    const side = el("div", { class: "room-side" });
    side.append(el("div", { class: "note" }, t("home.help")));
    const rot = el("button", { id: "room-rotate" }, t("home.rotate"));
    rot.addEventListener("click", () => {
      if (this.selected >= 0) A.rotateFurniture(this.selected);
      this.draw();
    });
    side.append(rot);
    const vid = A.visitor(g.clock.day, g.clock.hour);
    const v = vid === null ? undefined : g.life.residents.find((r) => r.id === vid);
    if (v) {
      side.append(el("div", { class: "wish" }, t("home.visitor", { name: v.name })));
      const wb = el("button", { id: "room-welcome" }, t("home.welcome"));
      wb.addEventListener("click", () => {
        this.status = translateMessage(A.welcome(g.clock.day, g.clock.hour).message);
        this.render();
      });
      side.append(wb);
    } else side.append(el("div", { class: "note" }, t("home.noVisitor")));
    if (!g.life.home.length) side.append(el("div", { class: "note" }, t("home.empty")));
    if (this.status) side.append(el("div", { class: "note", role: "status" }, this.status));
    this.body.append(this.canvas, side, this.plan());
    this.draw();
  }

  /** Floors, rooms, garden beds and the contest (phase 4, U2). */
  private plan(): HTMLElement {
    const g = this.game, H = g.homeplan, L = g.life, day = g.clock.day;
    if (this.floor >= H.floors) this.floor = 0;
    this.sideSelected = this.selected;
    const box = el("div", { class: "room-side", id: "home-plan" });
    const run = (r: { ok: boolean; message: string }) => {
      this.status = translateMessage(r.message);
      this.render();
    };
    const btn = (parent: HTMLElement, text: string, onClick: () => void, disabled = false) => {
      const b = el("button", {}, text);
      b.disabled = disabled;
      b.addEventListener("click", onClick);
      parent.append(b);
      return b;
    };
    box.append(el("h2", {}, t("plan.title")));
    // Floor tabs and the next floor.
    const tabs = el("div", { class: "row wrap", role: "group", "aria-label": t("plan.title") });
    for (let f = 0; f < H.floors; f++) {
      const b = btn(tabs, t("plan.floor", { n: f + 1 }), () => {
        this.floor = f;
        this.selected = -1;
        this.render();
      });
      b.setAttribute("aria-pressed", String(f === this.floor));
      b.dataset.floor = String(f);
    }
    box.append(tabs);
    if (H.floors < MAX_FLOORS) {
      const need = FLOOR_LEVELS[H.floors];
      if (g.city.myHouseLevel < need) box.append(el("div", { class: "note" }, t("plan.floorNeeds", { n: H.floors + 1, level: need })));
      else btn(box, t("plan.addFloor", { n: H.floors + 1, price: FLOOR_PRICES[H.floors].toLocaleString() }), () => run(H.addFloor()), L.wallet < FLOOR_PRICES[H.floors]).id = "plan-add-floor";
    } else box.append(el("div", { class: "dim" }, t("plan.allFloors", { n: MAX_FLOORS })));
    // Move the selected piece to another floor.
    if (this.selected >= 0 && H.floors > 1) {
      const mv = el("div", { class: "row wrap" });
      for (let f = 0; f < H.floors; f++) if (f !== this.floor) btn(mv, t("plan.moveTo", { n: f + 1 }), () => {
        if (g.activities.setFloor(this.selected, f)) {
          this.floor = f;
          this.render();
        }
      });
      box.append(mv);
    }
    // Rooms on this floor.
    box.append(el("h3", {}, t("plan.rooms", { n: this.floor + 1, free: H.freeSlots(this.floor) })));
    if (this.floor === 0) box.append(el("div", { class: "dim" }, t("plan.living")));
    H.rooms[this.floor].forEach((k, i) => {
      const r = el("div", { class: "row wrap" });
      r.append(el("span", { class: "grow", title: t(`room.fx.${k}` as StringKey) }, `${t(`room.${k}` as StringKey)} · ${t(`room.fx.${k}` as StringKey)}`));
      btn(r, t("plan.remove"), () => run(H.removeRoom(this.floor, i)));
      box.append(r);
    });
    if (H.freeSlots(this.floor) > 0) {
      const r = el("div", { class: "row wrap" });
      const sel = el("select", { id: "plan-room", "aria-label": t("plan.roomKind") }) as HTMLSelectElement;
      for (const k of ROOM_KINDS) if (!H.has(k)) sel.append(el("option", { value: k }, t("plan.roomOption", { room: t(`room.${k}` as StringKey), price: ROOMS[k].price.toLocaleString(), fx: t(`room.fx.${k}` as StringKey) })));
      if (sel.options.length) {
        r.append(sel);
        btn(r, t("plan.addRoom"), () => run(H.addRoom(this.floor, sel.value as RoomKind))).id = "plan-add-room";
        box.append(r);
      }
    }
    // Garden.
    box.append(el("div", {}, t("plan.garden", { n: H.beds, max: MAX_BEDS, turnips: 3 * H.beds })));
    if (H.beds < MAX_BEDS) btn(box, t("plan.addBed", { price: BED_PRICES[H.beds].toLocaleString() }), () => run(H.addBed()), L.wallet < BED_PRICES[H.beds]).id = "plan-add-bed";
    // The contest.
    box.append(el("h3", {}, t("plan.contest")));
    const sc = H.score();
    const next = H.nextContest(day);
    if (L.residents.length < 4) box.append(el("div", { class: "note" }, t("plan.needNeighbours")));
    box.append(el("div", { id: "plan-score" }, t("plan.nextContest", { day: next + 1, n: next - day, total: sc.total })));
    box.append(el("div", { class: "dim" }, t("plan.parts", { ...sc })));
    const last = H.results[H.results.length - 1];
    if (last) {
      box.append(el("div", {}, t("plan.result", { day: last.day + 1, rank: last.rank, n: last.board.length, score: last.score, prize: last.prize.toLocaleString() })));
      box.append(el("div", { class: "dim" }, t("plan.board", { list: last.board.map((b) => `${b.name || t("plan.you")} ${b.score}`).join(" · ") })));
    }
    if (H.wins) box.append(el("div", { class: "dim" }, t("plan.wins", { n: H.wins })));
    box.append(el("div", { class: "note" }, t("plan.note")));
    return box;
  }

  private draw(): void {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    const A = this.game.activities;
    const { w, h } = A.roomSize();
    // Tatami floor.
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        ctx.fillStyle = (x + y) % 2 ? "#c9b47a" : "#d2bf86";
        ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
        ctx.strokeStyle = "#8a7a4a";
        ctx.strokeRect(x * CELL + 0.5, y * CELL + 0.5, CELL - 1, CELL - 1);
      }
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#5a4630";
    ctx.strokeRect(2, 2, w * CELL - 4, h * CELL - 4);
    ctx.lineWidth = 1;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const items = A.syncRoom();
    items.forEach((p, i) => {
      if (p.f !== this.floor) return;
      const cx = p.x * CELL + CELL / 2, cy = p.y * CELL + CELL / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((p.r * Math.PI) / 2);
      ctx.fillStyle = i === this.selected ? "#f0d8a0" : "#efe6d2";
      ctx.fillRect(-CELL * 0.4, -CELL * 0.4, CELL * 0.8, CELL * 0.8);
      ctx.fillStyle = "#5a4630";
      ctx.fillRect(-CELL * 0.4, -CELL * 0.4, CELL * 0.8, 5); // back edge shows which way it faces
      const glyph = ICONS[p.id] ?? itemSpec(p.id, this.game.life.extraItems)?.glyph ?? "◼";
      const name = itemName(p.id, itemSpec(p.id, this.game.life.extraItems)?.name ?? p.id);
      if (useBadge(glyph)) {
        // No emoji font: the item's initial on a coloured tile.
        ctx.fillStyle = "#c9b48a";
        ctx.fillRect(-CELL * 0.22, -CELL * 0.2, CELL * 0.44, CELL * 0.4);
        ctx.fillStyle = "#2a2418";
        ctx.font = `bold ${Math.round(CELL * 0.26)}px sans-serif`;
        ctx.fillText(badgeText(name), 0, 1);
      } else {
        ctx.font = `${Math.round(CELL * 0.45)}px ${EMOJI_FONTS}`;
        ctx.fillText(glyph, 0, 3);
      }
      ctx.restore();
      ctx.fillStyle = "#2a2418";
      ctx.font = "10px sans-serif";
      ctx.fillText(itemName(p.id, itemSpec(p.id, this.game.life.extraItems)?.name ?? p.id).slice(0, 10), cx, p.y * CELL + CELL - 6);
    });
    // The visitor sits by the door (bottom middle).
    const vid = A.visitor(this.game.clock.day, this.game.clock.hour);
    const v = vid === null ? undefined : this.game.life.residents.find((r) => r.id === vid);
    if (v && this.floor === 0) {
      const vx = (w / 2) * CELL, vy = h * CELL - CELL * 0.45;
      ctx.fillStyle = "#4a8ae0";
      ctx.beginPath();
      ctx.arc(vx, vy, CELL * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "bold 11px sans-serif";
      ctx.fillText(v.name.split(" ")[0], vx, vy - CELL * 0.35);
    }
  }
}
