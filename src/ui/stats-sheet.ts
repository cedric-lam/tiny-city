// Statistics and exports (phase 4, Y2): long-term charts, the replay map (the town growing, from the build
// log), downloads (statistics CSV, replay file, map picture), a printable town guide, and hot-seat co-op.
// All text from i18n; every name written into the printable guide is set as text, never as HTML.
import type { Game } from "../game/game";
import { CATALOG } from "../game/catalog";
import { SERIES, type Series } from "../game/records";
import { Tile } from "../game/terrain";
import { el } from "./hud";
import { districtName, kindName, onLangChange, t, translateMessage, type StringKey } from "./i18n";
import { ACHIEVEMENTS } from "../game/activities";

const COLOURS = ["#6aa8ff", "#f0c060", "#7ad08a"];
const CAT_COLOUR: Record<string, string> = { homes: "#e8a070", work: "#7a9ad8", shops: "#d86a8a", civic: "#e8d070", services: "#9a8ad8" };
const PLAYER_COLOUR = ["#cccccc", "#6aa8ff", "#f08a5a"];

function download(name: string, blob: Blob): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** The town as a top-down picture: terrain, roads and rail, buildings by kind of use (or by co-op player). */
export function drawMap(game: Game, canvas: HTMLCanvasElement, px: number, buildings?: { kind: string; x: number; z: number; w: number; d: number; player: number }[], byPlayer = false): void {
  const c = game.city, size = c.size;
  canvas.width = size * px;
  canvas.height = size * px;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const tl = c.terrain.tiles[i];
    const col = tl === Tile.Sea ? [70, 120, 170] : tl === Tile.River ? [90, 140, 190] : tl === Tile.Beach ? [225, 210, 160] : tl === Tile.Mountain ? [120, 130, 110] : [130, 175, 100];
    const road = c.roads[i] ? [70, 72, 80] : c.ways[i] ? [150, 140, 120] : null;
    const tree = !road && c.trees[i] ? [80, 130, 70] : null;
    const v = road ?? tree ?? col;
    img.data.set([v[0], v[1], v[2], 255], i * 4);
  }
  const tmp = document.createElement("canvas");
  tmp.width = size;
  tmp.height = size;
  tmp.getContext("2d")!.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tmp, 0, 0, size * px, size * px);
  const list = buildings ?? [...c.buildings.values()].map((b) => ({ kind: b.kind, x: b.x, z: b.z, w: b.w, d: b.d, player: 0 }));
  for (const b of list) {
    ctx.fillStyle = byPlayer ? PLAYER_COLOUR[b.player] ?? "#ccc" : CAT_COLOUR[CATALOG[b.kind as keyof typeof CATALOG]?.category ?? "homes"];
    ctx.fillRect(b.x * px, b.z * px, Math.max(1, b.w * px - (px > 2 ? 1 : 0)), Math.max(1, b.d * px - (px > 2 ? 1 : 0)));
  }
}

export class StatsSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private picked: Series[] = ["population", "money", "happiness"];
  private replayTime = -1;
  private playing = 0;
  private status = "";

  constructor(private game: Game) {
    this.root = el("div", { id: "stats", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "stats-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("stats.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("stats.title"));
      if (this.open) this.render();
    };
    relabel();
    onLangChange(relabel);
  }

  toggle(on = !this.open): void {
    this.open = on;
    this.root.style.display = on ? "flex" : "none";
    if (!on) cancelAnimationFrame(this.playing);
    if (on) {
      this.game.records.daily(this.game.clock.day);
      this.render();
      (this.root.querySelector("#stats-close") as HTMLButtonElement | null)?.focus();
    }
  }

  private render(): void {
    const g = this.game, R = g.records;
    const b = this.body;
    b.replaceChildren();
    const section = (key: StringKey, id: string) => {
      const s = el("section", { id });
      s.append(el("h2", {}, t(key)));
      b.append(s);
      return s;
    };
    // Charts.
    const ch = section("stats.charts", "stats-charts");
    if (this.status) ch.append(el("div", { class: "note status", role: "status" }, this.status));
    const picks = el("div", { class: "row wrap" });
    for (const s of SERIES) {
      const lab = el("label", { class: "check" });
      const box = el("input", { type: "checkbox" }) as HTMLInputElement;
      box.checked = this.picked.includes(s);
      box.dataset.series = s;
      box.addEventListener("change", () => {
        this.picked = box.checked ? [...this.picked.filter((x) => x !== s), s].slice(-3) : this.picked.filter((x) => x !== s);
        this.render();
      });
      lab.append(box, el("span", {}, t(`stats.s.${s}` as StringKey)));
      picks.append(lab);
    }
    ch.append(picks);
    const canvas = el("canvas", { width: "640", height: "220", role: "img", "aria-label": t("stats.charts"), id: "stats-chart" }) as HTMLCanvasElement;
    canvas.style.maxWidth = "100%";
    ch.append(canvas);
    const legend = el("div", { class: "dim" });
    ch.append(legend);
    this.chart(canvas, legend);
    ch.append(el("div", { class: "note" }, t("stats.days", { n: R.history.length })));

    // Replay map.
    const rp = section("stats.replay", "stats-replay");
    const map = el("canvas", { role: "img", "aria-label": t("stats.replay"), id: "stats-replay-map" }) as HTMLCanvasElement;
    map.style.width = "100%";
    map.style.maxWidth = "384px";
    map.style.imageRendering = "pixelated";
    const last = R.log.length ? R.log[R.log.length - 1][0] : 0;
    const now = Math.max(last, Math.round((g.clock.day * 24 + g.clock.hour) * 10));
    if (this.replayTime < 0 || this.replayTime > now) this.replayTime = now;
    const slider = el("input", { type: "range", "aria-label": t("stats.when"), id: "stats-replay-time" }) as HTMLInputElement;
    // The range first, then the value (a value set before the maximum is clamped to the default 100).
    slider.min = "0";
    slider.max = String(now);
    slider.step = "1";
    slider.value = String(this.replayTime);
    const when = el("div", { class: "dim" });
    const draw = () => {
      const tm = Number(slider.value);
      this.replayTime = tm;
      drawMap(g, map, 1, R.standingAt(tm), !!R.coop);
      when.textContent = t("stats.replayAt", { day: Math.floor(tm / 240) + 1, n: R.standingAt(tm).length });
    };
    slider.addEventListener("input", draw);
    const play = el("button", { id: "stats-replay-play" }, t("stats.play"));
    play.addEventListener("click", () => {
      cancelAnimationFrame(this.playing);
      let v = 0;
      const step = Math.max(1, Math.round(now / 240));
      const tick = () => {
        v = Math.min(now, v + step);
        slider.value = String(v);
        draw();
        if (v < now && this.open) this.playing = requestAnimationFrame(tick);
      };
      tick();
    });
    rp.append(map, slider, when, play, el("div", { class: "note" }, t("stats.replayNote", { n: R.log.length })));
    draw();

    // Downloads and the printable guide.
    const ex = section("stats.export", "stats-export");
    const btn = (key: StringKey, id: string, fn: () => void) => {
      const x = el("button", { id }, t(key));
      x.addEventListener("click", fn);
      ex.append(x);
    };
    btn("stats.csv", "stats-csv", () => download("tiny-city-stats.csv", new Blob([R.csv()], { type: "text/csv" })));
    btn("stats.replayFile", "stats-replay-file", () => download("tiny-city-replay.json", new Blob([JSON.stringify(R.replay())], { type: "application/json" })));
    btn("stats.mapPng", "stats-map", () => {
      const cv = document.createElement("canvas");
      drawMap(g, cv, 4);
      cv.toBlob((blob) => blob && download("tiny-city-map.png", blob), "image/png");
    });
    btn("stats.guide", "stats-guide", () => this.guide());
    ex.append(el("div", { class: "note" }, t("stats.exportNote")));

    // Hot-seat co-op.
    const co = section("stats.coop", "stats-coop");
    const C = R.coop;
    const run = (r: { ok: boolean; message: string }) => {
      this.status = translateMessage(r.message);
      this.render();
    };
    if (C) {
      co.append(el("div", { class: "wish" }, t("stats.coopTurn", { name: C.names[C.turn], days: Math.max(0, C.turnStart + C.turnDays - g.clock.day) })));
      co.append(el("div", { class: "dim" }, t("stats.coopBuilt", { a: C.names[0], na: C.built[0], b: C.names[1], nb: C.built[1] })));
      const r = el("div", { class: "row wrap" });
      const end = el("button", { id: "coop-end-turn" }, t("stats.endTurn"));
      end.addEventListener("click", () => run(R.endTurn(g.clock.day)));
      const stop = el("button", {}, t("stats.stopCoop"));
      stop.addEventListener("click", () => run(R.stopCoop()));
      r.append(end, stop);
      co.append(r);
    } else {
      const a = el("input", { type: "text", value: "Player 1", maxlength: "20", "aria-label": t("stats.player1"), id: "coop-a" }) as HTMLInputElement;
      const bb = el("input", { type: "text", value: "Player 2", maxlength: "20", "aria-label": t("stats.player2"), id: "coop-b" }) as HTMLInputElement;
      const days = el("input", { type: "number", value: "7", min: "1", max: "30", "aria-label": t("stats.turnDays") }) as HTMLInputElement;
      const go = el("button", { id: "coop-start" }, t("stats.startCoop"));
      go.addEventListener("click", () => run(R.startCoop(a.value, bb.value, Number(days.value) || 7, g.clock.day)));
      const r = el("div", { class: "row wrap" });
      r.append(a, bb, days, go);
      co.append(r);
    }
    co.append(el("div", { class: "note" }, t("stats.coopNote")));
  }

  private chart(canvas: HTMLCanvasElement, legend: HTMLElement): void {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = canvas.width, H = canvas.height, pad = 24;
    ctx.fillStyle = "#121722";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(160,180,210,0.15)";
    for (let i = 0; i <= 4; i++) {
      const y = pad + ((H - 2 * pad) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(W - pad, y);
      ctx.stroke();
    }
    const parts: string[] = [];
    this.picked.forEach((name, k) => {
      const pts = this.game.records.series(name);
      if (pts.length < 1) return;
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      // Each line on its own scale (the legend gives the range), with a little room above and below.
      const lo = Math.min(...ys), hi = Math.max(...ys), m = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1;
      const x0 = Math.min(...xs), x1 = Math.max(...xs, x0 + 1), y0 = lo - m, y1 = hi + m;
      ctx.strokeStyle = COLOURS[k];
      ctx.lineWidth = 2;
      ctx.setLineDash(k === 1 ? [6, 3] : k === 2 ? [2, 3] : []);
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        const px = pad + ((x - x0) / (x1 - x0)) * (W - 2 * pad), py = H - pad - ((y - y0) / (y1 - y0)) * (H - 2 * pad);
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      const fmt = (v: number) => (name === "happiness" || name === "biodiversity" ? `${Math.round(v * 100)}%` : Math.round(v).toLocaleString());
      parts.push(t("stats.legend", { line: ["—", "- -", "···"][k], name: t(`stats.s.${name}` as StringKey), min: fmt(Math.min(...ys)), max: fmt(Math.max(...ys)), now: fmt(ys[ys.length - 1]) }));
    });
    legend.textContent = parts.join(" · ");
  }

  /** A printable guide in a new window: the map, the numbers, districts, residents, achievements. */
  private guide(): void {
    const g = this.game, s = g.sim;
    const w = window.open("", "_blank");
    if (!w) {
      this.status = t("stats.popupBlocked");
      this.render();
      return;
    }
    const d = w.document;
    d.title = t("stats.guideTitle");
    const style = d.createElement("style");
    style.textContent = "body{font-family:system-ui,sans-serif;margin:24px;color:#222}h1{margin:0 0 4px}h2{margin:18px 0 6px;font-size:16px;border-bottom:1px solid #ccc}table{border-collapse:collapse}td,th{padding:2px 8px;border-bottom:1px solid #eee;text-align:left}img{max-width:100%;image-rendering:pixelated;border:1px solid #999}.cols{columns:2}@media print{button{display:none}}";
    d.head.append(style);
    const add = (tag: string, text: string, parent: HTMLElement = d.body) => {
      const e = d.createElement(tag);
      e.textContent = text;
      parent.append(e);
      return e;
    };
    add("h1", t("stats.guideTitle"));
    add("div", t("stats.guideSub", { day: g.clock.day + 1, pop: s.population.toLocaleString(), happy: Math.round(s.happiness * 100) }));
    const cv = document.createElement("canvas");
    drawMap(g, cv, 2);
    const img = d.createElement("img");
    img.src = cv.toDataURL("image/png");
    img.alt = t("stats.mapPng");
    d.body.append(img);
    // Key numbers.
    add("h2", t("stats.guideNumbers"));
    const tbl = d.createElement("table");
    const row = (k: string, v: string) => {
      const tr = d.createElement("tr");
      add("th", k, tr);
      add("td", v, tr);
      tbl.append(tr);
    };
    row(t("dash.population"), s.population.toLocaleString());
    row(t("dash.jobs"), s.jobs.toLocaleString());
    row(t("dash.money"), Math.round(s.money).toLocaleString());
    row(t("dash.income"), Math.round(s.income).toLocaleString());
    row(t("dash.upkeep"), Math.round(s.upkeep).toLocaleString());
    row(t("dash.happiness"), `${Math.round(s.happiness * 100)}%`);
    row(t("climate.biodiversity"), `${Math.round(g.climate.biodiversity * 100)}%`);
    row(t("climate.clean"), `${Math.round(g.climate.cleanShare * 100)}%`);
    row(t("stats.buildings"), g.city.buildings.size.toLocaleString());
    d.body.append(tbl);
    // Districts.
    add("h2", t("dash.districts"));
    const dl = d.createElement("table");
    for (const r of s.districts) {
      const tr = d.createElement("tr");
      add("th", districtName(r.name), tr);
      add("td", t("stats.districtRow", { pop: r.population.toLocaleString(), happy: Math.round(r.happiness * 100), n: r.buildings }), tr);
      dl.append(tr);
    }
    d.body.append(dl);
    // Landmarks: one line per kind of civic building.
    add("h2", t("stats.guideSights"));
    const sights = new Map<string, number>();
    for (const b of g.city.buildings.values()) if (CATALOG[b.kind].category === "civic") sights.set(b.kind, (sights.get(b.kind) ?? 0) + 1);
    const ul = d.createElement("ul");
    ul.className = "cols";
    for (const [k, n] of sights) add("li", `${kindName(k)} × ${n}`, ul);
    d.body.append(ul);
    // Neighbours and achievements.
    add("h2", t("life.residents"));
    const people = d.createElement("ul");
    people.className = "cols";
    for (const p of [...g.life.residents].sort((a, b) => b.friendship - a.friendship).slice(0, 12)) add("li", `${p.name} · ♥ ${p.friendship}`, people);
    d.body.append(people);
    const done = ACHIEVEMENTS.filter((a) => g.activities.unlocked[a.id] !== undefined);
    add("h2", t("life.achievements", { n: done.length, total: ACHIEVEMENTS.length }));
    add("div", done.map((a) => t(`ach.${a.id}` as StringKey)).join(" · ") || "—");
    const pr = add("button", t("stats.print"));
    pr.addEventListener("click", () => w.print());
  }
}
