// Transit sheet (phase 4, S): the route editor (new line per mode, click stops on the map, colour, timetable,
// fare), each line's riders, transfers, vehicles, crowding, delay and money, the station display of a stop, and
// the road policies (bus and tram lanes, congestion charge, emergency priority). All text from i18n.
import type { Game } from "../game/game";
import { COLOURS, HEADWAYS, MODES, MODE_SPEC, PRIORITY_COST, STOP_KIND, type Mode } from "../game/lines";
import { COMMUTE_MODES, FERRY_HEADWAYS } from "../game/mobility";
import { DISTRICTS } from "../game/districts";
import { el } from "./hud";
import { districtName, kindName, onLangChange, t, type StringKey } from "./i18n";
import type { Tool } from "./tools";

const fmt = (n: number) => Math.round(n).toLocaleString();
const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

export class TransitSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private timer = 0;
  /** Line being edited with the route tool. */
  editing = -1;
  /** Stop whose station display is shown. */
  private display = -1;
  /** Set by main. */
  selectTool: (tool: Tool) => void = () => {};
  onOpen: (open: boolean) => void = () => {};

  constructor(private game: Game) {
    this.root = el("div", { id: "transit", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "transit-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("transit.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("transit.title"));
      if (this.open) this.render();
    };
    relabel();
    onLangChange(relabel);
  }

  toggle(on = !this.open): void {
    this.open = on;
    this.root.style.display = on ? "flex" : "none";
    this.onOpen(on);
    if (on) {
      this.game.lines.recompute();
      this.render();
      (this.root.querySelector("#transit-close") as HTMLButtonElement | null)?.focus();
    }
  }

  get isOpen(): boolean {
    return this.open;
  }

  update(dt: number): void {
    if (!this.open) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 2;
    const active = document.activeElement;
    if ((active instanceof HTMLInputElement || active instanceof HTMLSelectElement) && this.root.contains(active)) return;
    this.render();
  }

  refresh(): void {
    if (!this.open) return;
    this.game.lines.recompute();
    this.render();
  }

  private render(): void {
    const L = this.game.lines;
    const b = this.body;
    b.replaceChildren();
    const make = el("section", { id: "transit-new" });
    make.append(el("h2", {}, t("transit.new")), el("div", { class: "note" }, t("transit.note")));
    const row = el("div", { class: "row wrap" });
    for (const m of MODES) {
      const btn = el("button", { id: `transit-new-${m}` }, t(`transit.mode.${m}` as StringKey));
      btn.title = t("transit.needs", { stop: kindName(STOP_KIND[m]) });
      btn.addEventListener("click", () => {
        const l = L.create(m);
        if (!l) return;
        this.editing = l.id;
        this.selectTool({ type: "route", line: l.id });
        this.game.message = { ok: true, message: t("transit.clickStops", { stop: kindName(STOP_KIND[m]), n: l.id }) };
        this.render();
      });
      row.append(btn);
    }
    make.append(row);
    b.append(make);

    const pol = el("section", { id: "transit-policies" });
    pol.append(el("h2", {}, t("transit.policies")));
    for (const [field, key] of [["busLanes", "transit.busLanes"], ["congestionCharge", "transit.charge"], ["emergencyPriority", "transit.priority"]] as const) {
      const lab = el("label", { class: "check" });
      const box = el("input", { type: "checkbox", id: `transit-${field}` }) as HTMLInputElement;
      box.checked = L[field];
      box.addEventListener("change", () => {
        L[field] = box.checked;
        this.game.sim.emergencyPriority = L.emergencyPriority;
        this.refresh();
      });
      lab.append(box, el("span", {}, t(key)));
      pol.append(lab);
    }
    pol.append(el("div", { class: "dim" }, t("transit.total", { riders: fmt(this.game.sim.transitRiders), income: fmt(this.game.sim.transitIncome), cost: fmt(this.game.sim.transitCost), cars: Math.round(this.game.sim.carShare * 100) })));
    b.append(pol);
    b.append(this.mobility());

    const list = el("section", { id: "transit-lines" });
    list.append(el("h2", {}, t("transit.lines")));
    if (!L.lines.length) list.append(el("div", { class: "dim" }, t("transit.none")));
    for (const l of L.lines) {
      const st = L.stats.get(l.id);
      const card = el("div", { class: "line-card" });
      const head = el("div", { class: "row" });
      const swatch = el("span", { class: "swatch" });
      swatch.style.background = hex(l.colour);
      head.append(swatch, el("b", {}, t("transit.line", { n: l.id, mode: t(`transit.mode.${l.mode}` as StringKey), stops: L.validStops(l).length })));
      card.append(head);
      const ctl = el("div", { class: "row wrap" });
      const colour = el("select", { "aria-label": t("transit.colour") }) as HTMLSelectElement;
      COLOURS.forEach((c, i) => colour.append(el("option", { value: String(c) }, t("transit.colourN", { n: i + 1 }))));
      colour.value = String(l.colour);
      colour.addEventListener("change", () => (L.set(l.id, { colour: Number(colour.value) }), this.render()));
      const head2 = el("select", { "aria-label": t("transit.headway") }) as HTMLSelectElement;
      for (const h of HEADWAYS) head2.append(el("option", { value: String(h) }, t("transit.every", { n: h })));
      head2.value = String(l.headway);
      head2.addEventListener("change", () => (L.set(l.id, { headway: Number(head2.value) as (typeof HEADWAYS)[number] }), this.refresh()));
      const fare = el("select", { "aria-label": t("transit.fare") }) as HTMLSelectElement;
      for (const f of [0, 50, 100, 150, 200, 300]) fare.append(el("option", { value: String(f) }, t("transit.fareN", { n: f })));
      fare.value = String([0, 50, 100, 150, 200, 300].includes(l.fare) ? l.fare : 100);
      fare.addEventListener("change", () => (L.set(l.id, { fare: Number(fare.value) }), this.refresh()));
      const edit = el("button", { class: this.editing === l.id ? "on" : "" }, t(this.editing === l.id ? "transit.done" : "transit.edit"));
      edit.addEventListener("click", () => {
        this.editing = this.editing === l.id ? -1 : l.id;
        this.selectTool(this.editing === l.id ? { type: "route", line: l.id } : { type: "none" });
        this.render();
      });
      const del = el("button", { class: "danger" }, t("transit.delete"));
      del.addEventListener("click", () => {
        L.remove(l.id);
        if (this.editing === l.id) this.selectTool({ type: "none" });
        this.refresh();
      });
      ctl.append(colour, head2, fare, edit, del);
      card.append(ctl);
      // Phase 6, AL: bus priority on a road line.
      if (MODE_SPEC[l.mode].road) {
        const lab = el("label", { class: "check" });
        const box = el("input", { type: "checkbox", id: `transit-prio-${l.id}` }) as HTMLInputElement;
        box.checked = !!l.priority;
        box.addEventListener("change", () => {
          L.setPriority(l.id, box.checked);
          this.refresh();
        });
        lab.append(box, el("span", {}, t("transit.linePriority", { cost: PRIORITY_COST })));
        card.append(lab);
      }
      if (st) card.append(el("div", { class: st.crowding > 1 ? "bad" : "dim" }, t("transit.stats", { riders: fmt(st.riders), transfers: fmt(st.transfers), vehicles: st.vehicles, crowd: Math.round(st.crowding * 100), delay: st.delay, net: fmt(st.income - st.cost) })));
      else if (L.validStops(l).length < 2) card.append(el("div", { class: "bad" }, t("transit.needStops", { stop: kindName(STOP_KIND[l.mode]) })));
      // Stops: click one for its station display.
      const stops = el("div", { class: "row wrap" });
      for (const id of L.validStops(l)) {
        const bb = this.game.city.buildingAt(this.game.city.buildings.get(id)!.x, this.game.city.buildings.get(id)!.z)!;
        const s = el("button", { class: this.display === id ? "on" : "" }, districtName(this.game.city.districtName(bb.x, bb.z)));
        s.addEventListener("click", () => ((this.display = this.display === id ? -1 : id), this.render()));
        stops.append(s);
      }
      card.append(stops);
      list.append(card);
    }
    b.append(list);
    if (this.display >= 0 && this.game.city.buildings.has(this.display)) {
      const disp = el("section", { id: "transit-display" });
      const bd = this.game.city.buildings.get(this.display)!;
      disp.append(el("h2", {}, t("transit.display", { place: districtName(this.game.city.districtName(bd.x, bd.z)) })));
      const deps = L.departures(this.display, this.game.clock.hour);
      if (!deps.length || deps.every((d) => !d.minutes.length)) disp.append(el("div", { class: "dim" }, t("transit.noService")));
      for (const d of deps) {
        const r = el("div", { class: "row" });
        const sw = el("span", { class: "swatch" });
        sw.style.background = hex(d.line.colour);
        r.append(sw, el("span", {}, d.minutes.length ? t("transit.departs", { line: d.line.id, mins: d.minutes.join(", ") }) : t("transit.noService")));
        disp.append(r);
      }
      b.append(disp);
    }
  }

  /** Phase 6, AL: cycling, park-and-ride, ferry timetables, deliveries, incidents and roadworks, commutes. */
  private mobility(): HTMLElement {
    const g = this.game, M = g.mobility, R = M.report;
    const sec = el("section", { id: "transit-mobility" });
    sec.style.gridColumn = "1 / -1";
    sec.append(el("h2", {}, t("mob.title")));
    const line = (text: string, cls = "dim") => sec.append(el("div", { class: cls }, text));
    sec.append(el("h3", {}, t("mob.cycling")));
    line(t("mob.cycleLine", { cover: Math.round(R.cycleCoverage * 100), share: Math.round(R.cycleShare * 100), trips: fmt(R.bikeTrips), tiles: R.laneTiles }));
    line(t("mob.cycleHint"), "note");
    sec.append(el("h3", {}, t("mob.parkRide")));
    line(R.parkRide.sites ? t("mob.parkRideLine", { n: R.parkRide.sites, users: fmt(R.parkRide.users) }) : t("mob.parkRideNone"));
    sec.append(el("h3", {}, t("mob.ferries")));
    const lab = el("label", { class: "slider" });
    const sel = el("select", { id: "mob-ferry", "aria-label": t("mob.timetable") }) as HTMLSelectElement;
    for (const h of FERRY_HEADWAYS) sel.append(el("option", { value: String(h) }, h ? t("mob.every", { n: h }) : t("mob.shuttle")));
    sel.value = String(M.ferryHeadway);
    sel.addEventListener("change", () => {
      g.message = M.setFerryHeadway(Number(sel.value));
      this.render();
    });
    lab.append(el("span", {}, t("mob.timetable")), sel);
    sec.append(lab);
    const tt = g.ferries.timetable();
    if (!tt.length) line(t("mob.noFerries"));
    for (const r of tt) {
      const a = g.city.buildings.get(r.from), bb = g.city.buildings.get(r.to);
      const name = (x: typeof a) => (x ? districtName(g.city.districtName(x.x, x.z)) : "?");
      const next = r.next === null ? (M.ferryHeadway ? t("mob.sailing") : t("mob.shuttling")) : t("mob.next", { time: clock(r.next) });
      line(t("mob.route", { a: name(a), b: name(bb), len: r.len, next }), "");
    }
    if (R.ferry.routes) line(t("mob.ferryLine", { riders: fmt(R.ferry.riders), income: fmt(R.ferry.income), cost: fmt(R.ferry.cost) }));
    sec.append(el("h3", {}, t("mob.deliveries")));
    line(!R.vans.target ? t("mob.noShops") : R.vans.depots ? t("mob.vanLine", { vans: R.vans.target, n: fmt(R.vans.deliveries), depots: R.vans.depots }) : t("mob.noDepot", { vans: R.vans.target, n: fmt(R.vans.deliveries) }));
    sec.append(el("h3", {}, t("mob.incidents")));
    if (!M.incidents.length && !M.maintenance.length) line(t("mob.clear"));
    for (const i of M.incidents) line(t("mob.incident", { mishap: t(`mob.mishap.${i.mishap}` as StringKey), place: this.place(i.tile), time: clock(i.until) }), "bad");
    for (const p of new Set(M.maintenance.map((m) => this.place(m.tile)))) line(t("mob.works", { place: p }));
    const nl = el("label", { class: "check" });
    const nb = el("input", { type: "checkbox", id: "mob-night" }) as HTMLInputElement;
    nb.checked = M.nightWorks;
    nb.addEventListener("change", () => {
      g.message = M.setNightWorks(nb.checked);
      this.render();
    });
    nl.append(nb, el("span", {}, t("mob.nightWorks")));
    sec.append(nl);
    sec.append(el("h3", {}, t("mob.commute")));
    const C = R.commute;
    line(C.minutes ? t("mob.commuteLine", { mins: C.minutes }) : t("mob.noCommute"), "");
    const bars = el("div", { class: "mob-split", role: "img", "aria-label": COMMUTE_MODES.map((m) => `${t(`mob.mode.${m}` as StringKey)} ${Math.round(C.split[m] * 100)} %`).join(", ") });
    for (const m of COMMUTE_MODES) {
      if (!C.split[m]) continue;
      const bar = el("span", { class: `mob-bar mob-${m}`, title: `${t(`mob.mode.${m}` as StringKey)} ${Math.round(C.split[m] * 100)} %` }, C.split[m] >= 0.08 ? `${t(`mob.mode.${m}` as StringKey)} ${Math.round(C.split[m] * 100)} %` : "");
      bar.style.flex = String(C.split[m]);
      bars.append(bar);
    }
    sec.append(bars);
    const parts = DISTRICTS.map((d, i) => (C.byDistrict[i] !== null ? `${districtName(d.name)} ${C.byDistrict[i]}` : "")).filter((x) => x);
    if (parts.length) line(t("mob.byDistrict", { list: parts.join(" · ") }));
    const show = el("button", { id: "mob-show" }, t("mob.showMap"));
    show.addEventListener("click", () => {
      const ov = document.getElementById("overlay") as HTMLSelectElement | null;
      if (ov) {
        ov.value = "commute";
        ov.dispatchEvent(new Event("change"));
      }
    });
    sec.append(show);
    return sec;
  }

  private place(tile: number): string {
    const c = this.game.city, x = tile % c.size, z = (tile - x) / c.size;
    return districtName(c.districtName(x, z));
  }

}

export type { Mode };

/** A game minute (absolute) as "06:30". */
function clock(m: number): string {
  const d = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(d / 60)).padStart(2, "0")}:${String(d % 60).padStart(2, "0")}`;
}
