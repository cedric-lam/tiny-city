// Nature and climate (phase 4, V): energy mix and climate stress, today's weather spell and tomorrow's
// forecast, flood defences and cooling with their policies, biodiversity and the season's nature notes, and
// past storms and heatwaves. All text from i18n.
import type { Game } from "../game/game";
import { el } from "./hud";
import { districtName, joinList, onLangChange, t, type StringKey } from "./i18n";
import { DISTRICTS } from "../game/districts";
import { BATTERY_COST, DRAINAGE_COST, ENERGY_CHOICES, GARDEN_COST, GARDEN_UPKEEP, HEATPUMP_COST, PROGRAMME_TREES, ROOFTOP_COST, SORTING, TREE_COST, type Sorting } from "../game/ecology";
import type { PolicyId } from "../game/sim";

const fmt = (n: number) => Math.round(n).toLocaleString();
const pct = (n: number) => `${Math.round(n * 100)}%`;

export class ClimateSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private timer = 0;
  /** Extra content from later checkpoints (V2 nature places). */
  extra: ((body: HTMLElement) => void)[] = [];

  constructor(private game: Game) {
    this.root = el("div", { id: "climate", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "climate-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("climate.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("climate.title"));
      if (this.open) this.render();
    };
    relabel();
    onLangChange(relabel);
  }

  toggle(on = !this.open): void {
    this.open = on;
    this.root.style.display = on ? "flex" : "none";
    if (on) {
      this.render();
      (this.root.querySelector("#climate-close") as HTMLButtonElement | null)?.focus();
    }
  }

  update(dt: number): void {
    if (!this.open) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 3;
    if (this.root.contains(document.activeElement) && document.activeElement !== this.root.querySelector("#climate-close")) return;
    this.render();
  }

  private render(): void {
    const g = this.game, C = g.climate, s = g.sim, day = g.clock.day;
    const b = this.body;
    b.replaceChildren();
    const section = (key: StringKey, id: string) => {
      const sec = el("section", { id });
      sec.append(el("h2", {}, t(key)));
      b.append(sec);
      return sec;
    };
    const bar = (parent: HTMLElement, label: string, v: number, low = false) => {
      const row = el("div", { class: "bar" });
      const track = el("span", { class: "track", role: "meter", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(v * 100)), "aria-label": label });
      const fill = el("span", { class: low ? "fill low" : "fill" });
      fill.style.width = `${Math.min(100, Math.round(v * 100))}%`;
      track.append(fill);
      row.append(el("span", { class: "lbl" }, label), track, el("span", { class: "val" }, pct(v)));
      parent.append(row);
    };
    const policy = (parent: HTMLElement, p: PolicyId) => {
      const lab = el("label", { class: "check" });
      const box = el("input", { type: "checkbox" }) as HTMLInputElement;
      box.checked = s.policies[p];
      box.dataset.policy = p;
      box.addEventListener("change", () => {
        s.setPolicy(p, box.checked);
        s.refresh();
        this.render();
      });
      lab.append(box, el("span", {}, t(`pol.${p}` as StringKey)));
      parent.append(lab);
    };

    // Today and tomorrow.
    const now = section("climate.today", "climate-today");
    const today = C.extremeOn(day), tomorrow = C.extremeOn(day + 1);
    now.append(el("div", { class: today ? "wish" : "" }, today ? t(`climate.spell.${today}` as StringKey) : t(`climate.weather.${g.calendar.weather(day, g.clock.dayOfYear)}` as StringKey)));
    now.append(el("div", { class: "dim" }, tomorrow && tomorrow !== today ? t("climate.forecast", { spell: t(`climate.name.${tomorrow}` as StringKey) }) : t("climate.forecastCalm")));
    if (today === "storm") now.append(el("div", {}, t("climate.floodToday", { n: C.flooded.length, saved: C.saved, cost: fmt(s.climateCost) })));
    if (today === "heatwave") now.append(el("div", {}, t("climate.heatToday", { pct: Math.round(C.cooling * 100) })));
    if (today === "coldsnap") now.append(el("div", {}, t("climate.coldToday", { cost: fmt(s.climateCost) })));

    // Energy and climate stress.
    const en = section("climate.energy", "climate-energy");
    bar(en, t("climate.clean"), C.cleanShare, C.cleanShare < 0.5);
    en.append(el("div", { class: "dim" }, t("climate.mix", { clean: fmt(C.cleanCapacity), gas: fmt(C.gasCapacity), demand: fmt(C.powerDemand) })));
    en.append(el("div", {}, t("climate.emissions", { n: C.emissions.toFixed(1) })));
    bar(en, t("climate.stress"), C.stress, C.stress > 0.5);
    en.append(el("div", { class: "note" }, t("climate.energyNote")));

    // Adaptation.
    const ad = section("climate.adapt", "climate-adapt");
    const walls = [...g.city.buildings.values()].filter((x) => x.kind === "floodwall").length;
    ad.append(el("div", {}, t("climate.walls", { n: walls })));
    policy(ad, "stormDrains");
    policy(ad, "greenRoofs");
    policy(ad, "coolingCentres");
    if (s.policies.coolingCentres && ![...g.city.buildings.values()].some((x) => x.kind === "library")) ad.append(el("div", { class: "bad" }, t("climate.needLibrary")));
    ad.append(el("div", { class: "note" }, t("climate.adaptNote")));

    // Nature.
    const na = section("climate.nature", "climate-nature");
    bar(na, t("climate.biodiversity"), C.biodiversity, C.biodiversity < 0.25);
    const seen = (Object.keys(C.notes) as string[]).filter((k) => C.notes[k as keyof typeof C.notes] === Math.floor(day / 365));
    na.append(el("div", { class: "dim" }, seen.length ? t("climate.seenThisYear", { list: seen.map((k) => t(`climate.note.${k}` as StringKey)).join(", ") }) : t("climate.seenNone")));
    na.append(el("div", { class: "note" }, t("climate.natureNote")));

    // Nature places (phase 4, V2).
    const pl = section("climate.places", "climate-places");
    pl.append(el("div", {}, t("climate.placesRow", { ...C.places, trails: C.trails })));
    pl.append(el("div", { class: "dim" }, t("climate.visitors", { n: fmt(C.natureVisitors) })));
    const tonight = g.clock.hour < 12 ? day - 1 : day;
    pl.append(el("div", {}, t("climate.tonight", { sky: t(C.auroraOn(tonight) ? "climate.sky.aurora" : C.clearNight(tonight) ? "climate.sky.clear" : "climate.sky.cloudy") })));
    pl.append(el("div", { class: "note" }, t("climate.placesNote")));

    for (const f of this.extra) f(b);
    this.ecology(section, bar);

    // History.
    const hi = section("climate.history", "climate-history");
    if (!C.records.length) hi.append(el("div", { class: "dim" }, t("climate.noHistory")));
    for (const r of [...C.records].reverse().slice(0, 8)) {
      const line = r.kind === "storm" ? t("climate.rec.storm", { day: r.day + 1, n: r.flooded, saved: r.protectedBy }) : t(`climate.rec.${r.kind}` as StringKey, { day: r.day + 1 });
      hi.append(el("div", { class: "dim" }, line));
    }
    hi.append(el("div", { class: "note" }, t("climate.modelNote")));
  }

  /** Phase 6, AM: the climate report, water and floods, heat and trees, corridors, gardens, waste, energy. */
  private ecology(section: (key: StringKey, id: string) => HTMLElement, bar: (parent: HTMLElement, label: string, v: number, low?: boolean) => void): void {
    const g = this.game, E = g.ecology, R = E.report, C = g.climate, s = g.sim;
    const act = (r: { ok: boolean; message: string }) => {
      g.message = r;
      this.render();
    };
    const button = (parent: HTMLElement, id: string, label: string, on: () => void, disabled = false) => {
      const x = el("button", { id }, label) as HTMLButtonElement;
      x.disabled = disabled;
      x.addEventListener("click", on);
      parent.append(x);
    };
    const check = (parent: HTMLElement, id: string, label: string, value: boolean, on: (v: boolean) => void) => {
      const lab = el("label", { class: "check" });
      const box = el("input", { type: "checkbox", id }) as HTMLInputElement;
      box.checked = value;
      box.addEventListener("change", () => on(box.checked));
      lab.append(box, el("span", {}, label));
      parent.append(lab);
    };
    const name = (d: number) => districtName(DISTRICTS[d].name);
    const rep = section("eco.report", "eco-report");
    rep.append(el("div", {}, R.good.length ? t("eco.goingWell", { list: joinList(R.good.map((k) => t(`eco.good.${k}` as StringKey))) }) : t("eco.goingWellNone")));
    if (R.tip) rep.append(el("div", { class: "wish" }, t("eco.tryThis", { tip: t(`eco.tip.${R.tip}` as StringKey) })));
    rep.append(el("div", { class: "note" }, t("eco.gentle")));

    const wa = section("eco.water", "eco-water");
    bar(wa, t("eco.river"), R.riverLevel, R.riverLevel >= 0.6);
    if (E.riverFlooded.length) wa.append(el("div", { class: "bad" }, t("eco.riverToday", { n: E.riverFlooded.length })));
    const prone = E.floodProne();
    wa.append(el("div", { class: "dim" }, E.drained.size ? t("eco.drained", { list: joinList([...E.drained].map(name)) }) : t("eco.noDrainage")));
    const r1 = el("div", { class: "row wrap" });
    for (const d of prone) button(r1, `eco-drain-${d}`, t("eco.drain", { place: name(d), cost: fmt(DRAINAGE_COST) }), () => act(E.buildDrainage(d)), !s.free && s.money < DRAINAGE_COST);
    wa.append(r1, el("div", { class: "note" }, t("eco.waterNote")));

    const he = section("eco.heat", "eco-heat");
    bar(he, t("eco.heatLevel"), R.heat, R.heat >= 0.5);
    if (R.hottest !== null) he.append(el("div", { class: "dim" }, t("eco.hottest", { place: name(R.hottest) })));
    const r2 = el("div", { class: "row wrap" });
    button(r2, "eco-plant", t("eco.plant", { n: 20, cost: fmt(20 * TREE_COST) }), () => {
      const n = E.plantTrees(20);
      g.message = { ok: n > 0, message: n ? `Planted ${n} street trees in the hottest streets.` : "No free ground for trees in the hottest streets." };
      this.render();
    });
    button(r2, "eco-heatmap", t("eco.showHeat"), () => {
      const ov = document.getElementById("overlay") as HTMLSelectElement | null;
      if (ov) {
        ov.value = "heat";
        ov.dispatchEvent(new Event("change"));
      }
    });
    he.append(r2);
    check(he, "eco-programme", t("eco.programme", { n: PROGRAMME_TREES }), E.programme, (v) => act(E.setProgramme(v)));
    he.append(el("div", { class: "dim" }, t("eco.planted", { n: fmt(E.treesPlanted) })));

    const co = section("eco.corridors", "eco-corridors");
    bar(co, t("eco.connected"), R.corridor, R.corridor < 0.3);
    co.append(el("div", { class: "dim" }, t("eco.patches", { n: R.patches, tiles: fmt(R.greenTiles) })));
    const r3 = el("div", { class: "row wrap" });
    button(r3, "eco-corridor", t("eco.plantCorridor", { cost: TREE_COST }), () => {
      const r = E.plantCorridor();
      g.message = { ok: r.planted > 0, message: r.planted ? `Planted a wildlife corridor of ${r.planted} trees.` : "No gap to plant between the green patches." };
      this.render();
    }, R.patches < 2);
    co.append(r3, el("div", { class: "note" }, t("eco.corridorNote")));

    const ga = section("eco.gardens", "eco-gardens");
    ga.append(el("div", { class: "dim" }, E.gardens.size ? t("eco.gardenList", { list: joinList([...E.gardens].map(name)) }) : t("eco.noGardens")));
    const r4 = el("div", { class: "row wrap" });
    const c = g.city;
    for (const d of DISTRICTS.map((x) => x.id)) {
      if (E.gardens.has(d) || ![...c.buildings.values()].some((b) => (b.kind === "park" || b.kind === "plaza") && c.terrain.district[c.index(b.x, b.z)] === d)) continue;
      button(r4, `eco-garden-${d}`, t("eco.startGarden", { place: name(d), cost: fmt(GARDEN_COST) }), () => act(E.startGarden(d)), !s.free && s.money < GARDEN_COST);
    }
    ga.append(r4, el("div", { class: "note" }, t("eco.gardenNote", { upkeep: GARDEN_UPKEEP })));

    const ws = section("eco.waste", "eco-waste");
    const lab = el("label", { class: "slider" });
    const sel = el("select", { id: "eco-sorting", "aria-label": t("eco.sorting") }) as HTMLSelectElement;
    for (const v of SORTING) sel.append(el("option", { value: v }, t(`eco.sort.${v}` as StringKey)));
    sel.value = E.sorting;
    sel.addEventListener("change", () => act(E.setSorting(sel.value as Sorting)));
    lab.append(el("span", {}, t("eco.sorting")), sel);
    ws.append(lab, el("div", { class: "dim" }, t("eco.wasteLine", { waste: fmt(R.waste), recycled: fmt(R.recycled), pct: R.waste ? Math.round((R.recycled / R.waste) * 100) : 0, income: fmt(s.ecologyIncome) })));
    if (![...c.buildings.values()].some((b) => b.kind === "recycling")) ws.append(el("div", { class: "bad" }, t("eco.needRecycling")));

    const en = section("eco.energy", "eco-energy");
    for (const k of ENERGY_CHOICES) check(en, `eco-energy-${k}`, t(`eco.energy.${k}` as StringKey, { cost: fmt(k === "batteries" ? BATTERY_COST : k === "rooftop" ? ROOFTOP_COST : HEATPUMP_COST) }), E.energy[k], (v) => act(E.setEnergy(k, v)));
    en.append(el("div", { class: "dim" }, t("climate.clean") + " " + pct(C.cleanShare)));
  }

}
