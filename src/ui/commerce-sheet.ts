// High streets sheet (phase 6, AN): the business district health report, help for small businesses, empty
// shops and revival, local brands and chains, and what happens when owners retire.
import { DISTRICTS } from "../game/districts";
import { brandName } from "../game/economy";
import type { Game } from "../game/game";
import { GRANT_CAP, GRANT_PER_SHOP, LOAN_AMOUNT, LOAN_DAYS, LOAN_RATE, POPUP_PER_SHOP, REVIVAL_COST } from "../game/commerce";
import { el } from "./hud";
import { districtName, kindName, onLangChange, t, translateMessage, type StringKey } from "./i18n";

export class CommerceSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private status = "";

  constructor(private game: Game) {
    this.root = el("div", { id: "commerce", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "commerce-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("commerce.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("commerce.title"));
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
      (this.root.querySelector("#commerce-close") as HTMLButtonElement | null)?.focus();
    }
  }

  private render(): void {
    const g = this.game, C = g.commerce, R = C.report, c = g.city;
    const fmt = (n: number) => Math.round(n).toLocaleString(), pct = (v: number) => Math.round(v * 100);
    this.body.replaceChildren();
    const sec = (key: StringKey, id: string, full = false) => {
      const s = el("section", { id });
      if (full) s.style.gridColumn = "1 / -1";
      s.append(el("h2", {}, t(key)));
      this.body.append(s);
      return s;
    };
    const line = (p: HTMLElement, text: string, cls = "dim") => p.append(el("div", { class: cls }, text));
    const place = (x: number, z: number) => districtName(c.districtName(x, z));
    const top = sec("commerce.report", "commerce-report", true);
    line(top, t("commerce.note"), "note");
    if (this.status) line(top, translateMessage(this.status), "note status");
    line(top, t("commerce.summary", { shops: R.shops, vacant: R.vacant, health: pct(R.health) }), "");
    line(top, t("commerce.season", { season: t(`commerce.season.${R.season}` as StringKey), factor: R.factor.toFixed(1), spend: fmt(R.tourismSpend) }));
    for (const d of R.districts) line(top, t("commerce.districtLine", { place: districtName(DISTRICTS[d.id].name), grade: d.grade, shops: d.shops, vacant: d.vacant, health: pct(d.health), chains: d.chains, loans: d.loans }), `hood-line g-${d.grade}`);
    const sch = sec("commerce.schemes", "commerce-schemes");
    const labels: Record<"grants" | "loanFund" | "popups", string> = {
      grants: t("commerce.grants", { per: GRANT_PER_SHOP, cap: GRANT_CAP }),
      loanFund: t("commerce.loanFund", { amount: fmt(LOAN_AMOUNT), days: LOAN_DAYS, rate: Math.round(LOAN_RATE * 100) }),
      popups: t("commerce.popups", { per: POPUP_PER_SHOP }),
    };
    for (const k of ["grants", "loanFund", "popups"] as const) {
      const lab = el("label", { class: "check" });
      const box = el("input", { type: "checkbox", id: `commerce-${k}` }) as HTMLInputElement;
      box.checked = C[k];
      box.addEventListener("change", () => {
        this.status = C.setScheme(k, box.checked).message;
        this.render();
      });
      lab.append(box, el("span", {}, labels[k]));
      sch.append(lab);
    }
    line(sch, t("commerce.loans", { n: R.loans, book: fmt(R.loanBook), grants: fmt(R.grantsToday) }));
    const va = sec("commerce.vacant", "commerce-vacant");
    const empty = C.vacantShops();
    if (!empty.length) line(va, t("commerce.noVacant"));
    const row = el("div", { class: "row wrap" });
    for (const id of empty.slice(0, 10)) {
      const b = c.buildings.get(id)!;
      const btn = el("button", { id: `commerce-revive-${id}` }, t("commerce.revive", { shopKind: kindName(b.kind), place: place(b.x, b.z), cost: fmt(REVIVAL_COST) })) as HTMLButtonElement;
      btn.disabled = !g.sim.free && g.sim.money < REVIVAL_COST;
      btn.addEventListener("click", () => {
        this.status = C.revive(id).message;
        this.render();
      });
      row.append(btn);
    }
    va.append(row);
    const ch = sec("commerce.chains", "commerce-chains");
    if (!R.chains.length) line(ch, t("commerce.noChains"));
    for (const x of R.chains.slice(0, 8)) line(ch, t("commerce.chainLine", { brand: t(`brand.${brandName(x.kind, x.brand)}` as StringKey), shopKind: kindName(x.kind), n: x.shops }), "");
    if (g.sim.policies.shopLocal) line(ch, t("commerce.shopLocal"), "note");
    const su = sec("commerce.succession", "commerce-succession");
    line(su, t("commerce.succLine", { ...R.successions, closures: R.closures, revivals: R.revivals, relets: R.relets }));
  }
}
