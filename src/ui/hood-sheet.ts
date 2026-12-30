// Neighbourhoods sheet (phase 6, AJ): every district's character and nickname, its report card, its local
// festival, its rival, and the plan for how it may change (with the trade-off spelt out).
import { DISTRICTS } from "../game/districts";
import type { Game } from "../game/game";
import { GRADE_KEYS, HOOD_CHOICES, SCHEME, grade, type HoodChoice } from "../game/neighbourhoods";
import { dateLabel } from "./settings";
import { el } from "./hud";
import { districtName, onLangChange, t, translateMessage, type StringKey } from "./i18n";

export class HoodSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private status = "";

  constructor(private game: Game) {
    this.root = el("div", { id: "hoods", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "hoods-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("hood.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("hood.title"));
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
      (this.root.querySelector("#hoods-close") as HTMLButtonElement | null)?.focus();
    }
  }

  private render(): void {
    const g = this.game, H = g.hoods;
    this.body.replaceChildren();
    const top = el("section", { id: "hoods-top" });
    top.style.gridColumn = "1 / -1";
    top.append(el("div", { class: "note" }, t("hood.note")));
    if (g.sim.hoodCost) top.append(el("div", { class: "dim" }, t("hood.costs", { cost: g.sim.hoodCost })));
    if (this.status) top.append(el("div", { class: "note status", role: "status" }, translateMessage(this.status)));
    this.body.append(top);
    const today = g.clock.dayOfYear;
    const ranked = [...H.hoods].sort((a, b) => H.score(b) - H.score(a));
    for (const h of ranked) {
      const sec = el("section", { class: "hood", id: `hood-${h.id}` });
      const name = districtName(DISTRICTS[h.id].name);
      sec.append(el("h2", {}, name));
      if (h.identity !== "empty") sec.append(el("div", { class: "hood-nick" }, `“${t(`hood.nick.${h.identity}.${H.nickname(h.id)}` as StringKey)}”`));
      sec.append(el("b", {}, t(`hood.id.${h.identity}` as StringKey)), el("div", { class: "dim" }, t(`hood.idDesc.${h.identity}` as StringKey)));
      sec.append(el("div", { class: "dim" }, t("hood.people", { pop: h.population.toLocaleString(), n: h.buildings })));
      if (H.award && H.award.id === h.id && g.clock.day < H.award.until) sec.append(el("div", { class: "good" }, t("hood.awardNow")));
      if (g.region.districts[h.id]?.gentrifying) sec.append(el("div", { class: "bad" }, t("hood.gentrifying")));
      if (h.identity !== "empty") {
        const card = el("table", { class: "hood-card", "aria-label": t("hood.card", { grade: grade(H.score(h)) }) });
        const cap = el("caption", {}, t("hood.card", { grade: grade(H.score(h)) }));
        card.append(cap);
        for (const k of GRADE_KEYS) {
          const tr = el("tr");
          tr.append(el("td", {}, t(`hood.grade.${k}` as StringKey)), el("td", { class: `grade g-${grade(h.grades[k])}` }, grade(h.grades[k])));
          card.append(tr);
        }
        sec.append(card);
        const fd = H.festivalDay(h.id);
        sec.append(el("div", { class: "dim" }, `${t("hood.festival", { fest: t(`hood.fest.${h.identity}` as StringKey), date: dateLabel(fd) })}${fd === today ? ` · ${t("hood.today")}` : ""}`));
        if (h.rival !== null) sec.append(el("div", { class: "dim" }, t("hood.rival", { place: districtName(DISTRICTS[h.rival].name) })));
      }
      const lab = el("label", { class: "slider" });
      const sel = el("select", { id: `hood-plan-${h.id}`, "aria-label": `${t("hood.plan")}: ${name}` }) as HTMLSelectElement;
      for (const c of HOOD_CHOICES) sel.append(el("option", { value: c }, t(`hood.choice.${c}` as StringKey)));
      sel.value = h.choice;
      sel.addEventListener("change", () => {
        this.status = H.setChoice(h.id, sel.value as HoodChoice).message;
        this.render();
      });
      lab.append(el("span", {}, t("hood.plan")), sel);
      sec.append(lab, el("div", { class: "note" }, t(`hood.choiceDesc.${h.choice}` as StringKey, { cost: h.choice === "change" ? 0 : SCHEME[h.choice].cost })));
      this.body.append(sec);
    }
  }
}
