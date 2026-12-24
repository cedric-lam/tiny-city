// "My life" sheet (E3–E5, E7, D2 partial): wallet and bank, fishing and bug catching, today's shop, the bag,
// home decoration and outfit, museum progress, neighbours with chat and gifts, daily goals. All text from i18n.
import type { Game } from "../game/game";
import { itemSpec, type ItemKind } from "../game/life";
import { el } from "./hud";
import { itemName, onLangChange, t, type StringKey } from "./i18n";

export class LifePanel {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private status = "";
  private open = false;
  private attempts = 0;
  private timer = 0;

  constructor(private game: Game) {
    this.root = el("div", { id: "life", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "life-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("life.title");
      close.textContent = t("dash.close");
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
      this.game.update(0);
      this.render();
      (this.root.querySelector("#life-close") as HTMLButtonElement | null)?.focus();
    }
  }

  update(dt: number): void {
    if (!this.open) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 2;
    if (!this.root.contains(document.activeElement) || document.activeElement === this.root.querySelector("#life-close")) this.render();
  }

  private name(id: string): string {
    const s = itemSpec(id, this.game.life.extraItems);
    return itemName(id, s?.name ?? id);
  }

  /** Run a life action, show a localised status line, redraw. */
  private act(r: { ok: boolean; item?: string }, okKey: StringKey = "life.ok"): void {
    this.status = r.ok ? t(okKey, { item: r.item ? this.name(r.item) : "✔" }) : t("life.no");
    this.render();
  }

  private render(): void {
    const g = this.game, L = g.life, day = g.clock.day;
    const b = this.body;
    b.textContent = "";
    const section = (key: StringKey, vars?: Record<string, string | number>) => {
      const s = el("section");
      s.append(el("h2", {}, t(key, vars)));
      b.append(s);
      return s;
    };
    const button = (parent: HTMLElement, text: string, onClick: () => void, disabled = false) => {
      const x = el("button", {}, text);
      x.disabled = disabled;
      x.addEventListener("click", onClick);
      parent.append(x);
      return x;
    };
    const row = (parent: HTMLElement) => {
      const r = el("div", { class: "row wrap" });
      parent.append(r);
      return r;
    };

    const bank = section("life.wallet");
    if (this.status) bank.append(el("div", { class: "note status", role: "status" }, this.status));
    const kv = (label: string, value: string) => {
      const r = el("div", { class: "kv" });
      r.append(el("span", {}, label), el("b", {}, value));
      bank.append(r);
    };
    kv(t("life.wallet"), `💰 ${L.wallet.toLocaleString()}`);
    kv(t("life.savings"), L.savings.toLocaleString());
    kv(t("life.loan"), L.loan ? `${L.loan.toLocaleString()} (${t("life.perDay", { n: L.instalment })})` : "—");
    const br = row(bank);
    button(br, t("life.deposit"), () => this.act(L.deposit(1000)), L.wallet < 1000);
    button(br, t("life.withdraw"), () => this.act(L.withdraw(1000)), L.savings < 1000);
    button(br, t("life.borrow"), () => this.act(L.borrow(10000)), L.loan > 0);
    button(br, t("life.repay"), () => this.act(L.repay(L.loan)), L.loan <= 0 || L.wallet <= 0);
    bank.append(el("div", { class: "note" }, t("life.bankNote")));

    const act = section("life.activities");
    const ar = row(act);
    const c = g.clock;
    button(ar, t("life.fish"), () => this.act(L.catchOne("fish", day, c.dayOfYear, c.hour, this.attempts++), "life.caught"));
    button(ar, t("life.bugs"), () => this.act(L.catchOne("insect", day, c.dayOfYear, c.hour, this.attempts++), "life.caught"));
    const goals = section("life.goals");
    for (const goal of L.goals) goals.append(el("div", { class: goal.done ? "ms done" : "ms" }, `${goal.done ? "✔" : "○"} ${t(`goal.${goal.id}` as StringKey)} (${goal.progress}/${goal.target})`));

    const shop = section("life.shop");
    for (const it of L.stock(day)) {
      const r = row(shop);
      r.append(el("span", { class: "grow" }, `${this.name(it.id)} · ${it.price.toLocaleString()}`));
      button(r, t("life.buy"), () => this.act(L.buy(it.id, day)), L.wallet < it.price);
    }

    const bag = section("life.inventory");
    const ids = Object.keys(L.inventory);
    if (!ids.length) bag.append(el("div", { class: "note" }, t("life.empty")));
    for (const id of ids) {
      const spec = itemSpec(id, L.extraItems);
      const r = row(bag);
      r.append(el("span", { class: "grow" }, `${this.name(id)} ×${L.inventory[id]}`));
      button(r, t("life.sell"), () => this.act(L.sell(id)));
      if (spec?.museum && !L.donated.includes(id)) button(r, t("life.donate"), () => this.act(L.donate(id)));
      if (spec?.kind === "furniture") button(r, t("life.place"), () => this.act(L.placeAtHome(id)));
      if (spec?.kind === "clothing") button(r, t("life.wear"), () => this.act(L.wear(id)));
    }

    const home = section("life.home", { n: L.decoration });
    home.append(el("div", { class: "note" }, t("life.outfit", { name: L.outfit ? this.name(L.outfit) : t("life.everyday") })));
    L.home.forEach((id, i) => {
      const r = row(home);
      r.append(el("span", { class: "grow" }, this.name(id)));
      button(r, t("life.store"), () => this.act(L.storeFromHome(i)));
    });

    const mus = section("life.museum");
    for (const [k, v] of Object.entries(L.museumProgress())) {
      const r = el("div", { class: "bar" });
      const track = el("span", { class: "track" });
      const fill = el("span", { class: "fill" });
      fill.style.width = `${Math.round(v * 100)}%`;
      track.append(fill);
      r.append(el("span", { class: "lbl" }, t(`life.col.${k}` as StringKey)), track, el("span", { class: "val" }, `${Math.round(v * 100)}%`));
      mus.append(r);
    }

    const ppl = section("life.residents");
    const giftable = ids.find((id) => (L.inventory[id] ?? 0) > 0);
    for (const p of [...L.residents].sort((a, x) => x.friendship - a.friendship).slice(0, 12)) {
      const r = row(ppl);
      const likes = t("life.likes", { kind: t(`ik.${L.likes(p) as ItemKind}` as StringKey) });
      r.append(el("span", { class: "grow" }, `${p.name} · ${t(`pers.${p.personality}` as StringKey)} · ${likes} · ♥ ${p.friendship}`));
      button(r, t("life.talk"), () => this.act(L.talk(p.id, day)), p.talked === day);
      if (giftable) button(r, t("life.gift", { item: this.name(giftable) }), () => this.act(L.gift(p.id, giftable, day)), p.gifted === day);
    }
  }
}
