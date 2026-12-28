// Nature and climate (phase 4, V): energy mix and climate stress, today's weather spell and tomorrow's
// forecast, flood defences and cooling with their policies, biodiversity and the season's nature notes, and
// past storms and heatwaves. All text from i18n.
import type { Game } from "../game/game";
import { el } from "./hud";
import { onLangChange, t, type StringKey } from "./i18n";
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

    // History.
    const hi = section("climate.history", "climate-history");
    if (!C.records.length) hi.append(el("div", { class: "dim" }, t("climate.noHistory")));
    for (const r of [...C.records].reverse().slice(0, 8)) {
      const line = r.kind === "storm" ? t("climate.rec.storm", { day: r.day + 1, n: r.flooded, saved: r.protectedBy }) : t(`climate.rec.${r.kind}` as StringKey, { day: r.day + 1 });
      hi.append(el("div", { class: "dim" }, line));
    }
    hi.append(el("div", { class: "note" }, t("climate.modelNote")));
  }
}
