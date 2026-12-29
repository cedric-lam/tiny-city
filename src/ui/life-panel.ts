// "My life" sheet (E3–E5, E7, D2 partial): wallet and bank, fishing and bug catching, today's shop, the bag,
// home decoration and outfit, museum progress, neighbours with chat and gifts, daily goals. All text from i18n.
import type { Game } from "../game/game";
import { itemSpec, type ItemKind } from "../game/life";
import { el } from "./hud";
import { districtName, itemName, kindName, onLangChange, t, translateMessage, type StringKey } from "./i18n";
import { ACHIEVEMENTS, RECIPES, SHIFT_PAY, SPECIES } from "../game/activities";
import { brandName, CAREER_PLACES, CAREERS, LEVEL_SHIFTS, UPGRADES, type Career, type Upgrade } from "../game/economy";
import { CATALOG } from "../game/catalog";
import { CLUB_IDS, CLUBS, PLAYER_CLUBS, clubVenueKinds, stageOf, type Arc } from "../game/folk";
import type { Line } from "../game/life";
import { icon } from "./icons";

export class LifePanel {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private status = "";
  /** Last thing a resident said (shown on their card). */
  private said: { id: number; text: string } | null = null;
  /** Set by main: open the home interior. */
  onOpenHome: () => void = () => {};
  /** Set by main: follow a resident with the camera (phase 5, AC). */
  onFollow: (id: number) => void = () => {};
  /** Which resident's diary or family tree is open (phase 5, AC). */
  private reading: { id: number; what: "diary" | "tree" } | null = null;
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
      this.root.setAttribute("aria-label", t("life.title"));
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
    this.status = r.ok ? t(okKey, { item: r.item ? this.name(r.item) : icon("✔") }) : t("life.no");
    this.render();
  }

  /** A resident's diary for the last week (phase 5, AC). */
  private diaryBox(id: number, text: (ln: Line) => string): HTMLElement {
    const g = this.game;
    const box = el("div", { class: "diary", role: "region", "aria-label": t("folk.diary") });
    const lines = g.folk.diary(id, g.clock.day, (d) => g.climate.extremeOn(d) === "storm" ? "storm" : g.calendar.weather(d, g.dayOfYearOn(d)));
    for (const ln of lines) box.append(el("div", {}, `${t("dash.dayN", { day: ln.day + 1 })} · ${text(ln)}`));
    return box;
  }

  /** A resident's family tree across the generations the town has seen (phase 5, AC). */
  private treeBox(id: number): HTMLElement {
    const T = this.game.folk.tree(id);
    const box = el("div", { class: "diary tree", role: "region", "aria-label": t("folk.tree") });
    if (!T) return box;
    const line = (key: StringKey, list: string[]) => box.append(el("div", {}, t(key, { names: list.length ? list.join(", ") : "—" })));
    const grand = T.parents.flatMap((p) => p.parents);
    if (grand.length) line("folk.tree.grandparents", grand);
    line("folk.tree.parents", T.parents.map((p) => p.name + (p.id ? "" : ` (${t("folk.tree.away")})`)));
    box.append(el("div", { class: "who" }, `${T.name} · ${t("folk.gen", { n: T.gen })}`));
    if (T.partner) line("folk.tree.partner", [T.partner]);
    line("folk.tree.children", T.kids.map((k) => t("folk.kid", { name: k.name, age: k.age })));
    const gk = T.kids.flatMap((k) => k.kids);
    if (gk.length) line("folk.tree.grandchildren", gk);
    if (!T.parents.length) box.append(el("div", { class: "note" }, t("folk.tree.firstGen")));
    return box;
  }

  /** A resident's story (phase 4, U1): what it is about, and the two answers when they are waiting for one. */
  private arcBlock(card: HTMLElement, id: number, arc: Arc, text: (ln: Line) => string): void {
    const g = this.game, F = g.folk;
    const box = el("div", { class: "wish arc" });
    box.dataset.arc = arc.id;
    const vars = F.arcVars(arc);
    if (arc.step === 0) box.append(el("span", {}, t("folk.storyNew")));
    else if (arc.step === 1) {
      box.append(el("span", {}, text({ key: `arc.${arc.id}.ask`, vars })));
      const r = el("div", { class: "row wrap" });
      for (const c of ["a", "b"] as const) {
        const b = el("button", {}, t(`arc.${arc.id}.choice.${c}` as StringKey));
        b.dataset.choice = c;
        b.addEventListener("click", () => this.say(F.choose(id, c, g.clock.day)));
        r.append(b);
      }
      box.append(r);
    } else box.append(el("span", {}, t("folk.storyWait")));
    card.append(box);
  }

  /** Run an economy action and show its message in the current language. */
  private say(r: { ok: boolean; message: string }): void {
    this.status = translateMessage(r.message);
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
    kv(t("life.wallet"), `${icon("💰")} ${L.wallet.toLocaleString()}`);
    kv(t("life.savings"), L.savings.toLocaleString());
    kv(t("life.loan"), L.loan ? `${L.loan.toLocaleString()} (${t("life.perDay", { n: L.instalment })})` : "—");
    const br = row(bank);
    button(br, t("life.deposit"), () => this.act(L.deposit(1000)), L.wallet < 1000);
    button(br, t("life.withdraw"), () => this.act(L.withdraw(1000)), L.savings < 1000);
    button(br, t("life.borrow"), () => this.act(L.borrow(10000)), L.loan > 0);
    button(br, t("life.repay"), () => this.act(L.repay(L.loan)), L.loan <= 0 || L.wallet <= 0);
    bank.append(el("div", { class: "note" }, t("life.bankNote")));

    // Work and business (phase 4, T).
    const E = g.economy;
    const work = section("econ.work");
    work.id = "life-work";
    const pick = el("label", { class: "slider" });
    const sel = el("select", { id: "career-select", "aria-label": t("econ.career") }) as HTMLSelectElement;
    sel.append(el("option", { value: "" }, t("econ.anyJob")));
    for (const c of CAREERS) sel.append(el("option", { value: c }, t(`career.${c}` as StringKey)));
    sel.value = E.career ?? "";
    sel.addEventListener("change", () => {
      E.chooseCareer((sel.value || null) as Career | null);
      sel.blur();
      this.render();
    });
    pick.append(el("span", {}, t("econ.career")), sel);
    work.append(pick);
    if (E.career) {
      const lv = E.level(E.career), n = E.shifts[E.career];
      work.append(el("div", {}, lv >= LEVEL_SHIFTS.length ? t("econ.levelTop", { level: lv, shifts: n }) : t("econ.level", { level: lv, shifts: n, next: LEVEL_SHIFTS[lv] - n })));
      const places = CAREER_PLACES[E.career];
      work.append(el("div", { class: "dim" }, t("econ.where", { places: places.map(kindName).join(", "), pay: E.shiftPay(places[0], SHIFT_PAY) })));
      work.append(el("div", { class: "note" }, t("econ.careerNote")));
    }
    const biz = section("econ.business");
    biz.id = "life-business";
    const where = (id: number) => {
      const bb = g.city.buildings.get(id)!;
      return { kind: kindName(bb.kind), place: districtName(g.city.districtName(bb.x, bb.z)), brand: t(`brand.${brandName(bb.kind, E.brandOf(bb.id, bb.kind))}` as StringKey) };
    };
    const B = E.business;
    if (B && g.city.buildings.has(B.building)) {
      const w = where(B.building);
      biz.append(el("div", {}, `${icon("💼")} ${t("econ.owned", { kind: w.kind, place: w.place, profit: B.profit.toLocaleString(), total: B.total.toLocaleString() })} · ${w.brand}`));
      const ur = row(biz);
      for (const u of Object.keys(UPGRADES) as Upgrade[]) {
        const x = button(ur, `${B[u] ? icon("✔") + " " : ""}${t(`econ.up.${u}` as StringKey, { price: UPGRADES[u].toLocaleString() })}`, () => this.say(E.upgrade(u)), B[u] || L.wallet < UPGRADES[u]);
        x.dataset.upgrade = u;
      }
      button(ur, t("econ.sellFor", { price: Math.round(E.priceOf(B.building) * 0.8).toLocaleString() }), () => this.say(E.sellBusiness()));
    } else {
      const px = g.player.placed ? g.player.x : g.city.size / 2, pz = g.player.placed ? g.player.z : g.city.size / 2;
      const shops = [...g.city.buildings.values()].filter((bb) => CATALOG[bb.kind].category === "shops").sort((a, c) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(c.x - px, c.z - pz)).slice(0, 5);
      biz.append(el("div", { class: "note" }, t(shops.length ? "econ.noBusiness" : "econ.noShops")));
      for (const bb of shops) {
        const w = where(bb.id), price = E.priceOf(bb.id);
        const r = row(biz);
        r.append(el("span", { class: "grow" }, t("econ.shopRow", w)));
        button(r, t("econ.buyFor", { price: price.toLocaleString() }), () => this.say(E.buyBusiness(bb.id)), L.wallet < price).dataset.shop = String(bb.id);
      }
    }
    biz.append(el("div", { class: "note" }, t("econ.businessNote")));

    const act = section("life.activities");
    const ar = row(act);
    const c = g.clock;
    button(ar, t("life.fish"), () => this.act(L.catchOne("fish", day, c.dayOfYear, c.hour, this.attempts++), "life.caught"));
    button(ar, t("life.bugs"), () => this.act(L.catchOne("insect", day, c.dayOfYear, c.hour, this.attempts++), "life.caught"));
    const goals = section("life.goals");
    for (const goal of L.goals) goals.append(el("div", { class: goal.done ? "ms done" : "ms" }, `${icon(goal.done ? "✔" : "○")} ${t(`goal.${goal.id}` as StringKey)} (${goal.progress}/${goal.target})`));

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
      button(r, t("life.store"), () => {
        const res = L.storeFromHome(i);
        if (res.ok) g.activities.room.splice(i, 1);
        this.act(res);
      });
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

    const A = g.activities;
    const foot = section("life.onFoot");
    const homeBtn = el("button", { id: "open-home" }, t("home.open"));
    homeBtn.addEventListener("click", () => this.onOpenHome());
    foot.append(homeBtn);
    foot.append(el("div", { class: "note" }, t("life.walkTip")));
    foot.append(el("div", { class: "note" }, t("life.scrap", { n: A.scrap, litter: A.stats.litter, treasure: A.stats.treasure, deliveries: A.stats.deliveries, shifts: A.stats.shifts, harvests: A.stats.harvests })));
    const mk = row(foot);
    for (const id of Object.keys(RECIPES)) {
      if (RECIPES[id].workshop && !g.homeplan.has("workshop")) continue;
      button(mk, t(`life.make.${id}` as StringKey), () => {
        const r = A.make(id);
        if (r.ok) this.act(r, "life.ok");
        else this.say(r);
      });
    }
    if (A.pet) foot.append(el("div", {}, t("life.pet", { species: t(`sp.${A.pet}` as StringKey) })));

    const wild = section("life.wildlife", { n: Object.keys(A.seen).length, total: SPECIES.length });
    for (const sp of SPECIES) {
      const r = row(wild);
      const n = A.seen[sp] ?? 0;
      r.append(el("span", { class: "grow" }, `${t(`sp.${sp}` as StringKey)} · ${n ? t("life.seenTimes", { n }) : t("life.notSeen")}`));
      if (sp === "cat" || sp === "dog") button(r, t("life.adopt"), () => this.act(A.adopt(sp)), !A.canAdopt(sp));
    }

    const done = ACHIEVEMENTS.filter((a) => A.unlocked[a.id] !== undefined).length;
    const ach = section("life.achievements", { n: done, total: ACHIEVEMENTS.length });
    const list = el("div", { class: "ach" });
    for (const a of ACHIEVEMENTS) {
      const on = A.unlocked[a.id] !== undefined;
      list.append(el("span", { class: on ? "on" : "off", title: `${Math.min(A.stats[a.stat], a.target)} / ${a.target}` }, `${icon(on ? "★" : "☆")} ${t(`ach.${a.id}` as StringKey)}`));
    }
    ach.append(list);

    const album = section("life.album");
    if (!A.photos.length) album.append(el("div", { class: "note" }, t("life.noPhotos")));
    for (const ph of A.photos.slice(-10).reverse()) {
      const hh = `${Math.floor(ph.hour)}:${String(Math.round((ph.hour % 1) * 60)).padStart(2, "0")}`;
      album.append(el("div", { class: "dim" }, t(ph.event ? "life.photoEvent" : "life.photo", { kind: kindName(ph.kind), district: districtName(ph.district), day: ph.day + 1, time: hh })));
    }

    // Neighbourhood life (phase 4, U1): birthdays, recent events and clubs.
    const F = g.folk;
    const lineText = (ln: Line): string => {
      const v = { ...(ln.vars ?? {}) };
      if (typeof v.club === "string") v.club = t(`club.${v.club}` as StringKey);
      if (typeof v.kind === "string") v.kind = kindName(v.kind);
      if (ln.key.startsWith("gossip.")) return t("talk.gossip", { text: t(ln.key as StringKey, v) });
      return t(ln.key as StringKey, v);
    };
    const town = section("folk.title");
    town.id = "life-folk";
    town.append(el("div", { class: "note" }, t("folk.lifeNote")));
    town.append(el("h3", {}, t("folk.birthdays")));
    const soon = L.residents.map((r) => ({ r, f: F.get(r.id) })).filter((x) => x.f && F.daysToBirthday(x.f, day) < 7).sort((a, c) => F.daysToBirthday(a.f!, day) - F.daysToBirthday(c.f!, day)).slice(0, 6);
    if (!soon.length) town.append(el("div", { class: "dim" }, t("folk.noBirthdays")));
    for (const { r, f } of soon) {
      const n = F.daysToBirthday(f!, day);
      town.append(el("div", { class: "dim" }, n === 0 ? `${icon("★")} ${t("folk.bdayToday", { name: r.name, age: f!.age })}` : t(n === 1 ? "folk.bdayTomorrow" : "folk.bdayIn", { name: r.name, n, age: f!.age + 1 })));
    }
    town.append(el("h3", {}, t("folk.recent")));
    const recent = F.events.slice(-5).reverse();
    if (!recent.length) town.append(el("div", { class: "dim" }, t("folk.noEvents")));
    for (const e of recent) town.append(el("div", { class: "dim" }, `${t("dash.dayN", { day: e.day + 1 })} · ${t(`gossip.${e.type}` as StringKey, { a: e.a, b: e.b })}`));
    town.append(el("h3", {}, t("folk.clubs", { n: PLAYER_CLUBS })));
    for (const c of CLUB_IDS) {
      const r = row(town);
      r.dataset.club = c;
      const name = t(`club.${c}` as StringKey);
      if (!F.hasVenue(c)) {
        r.append(el("span", { class: "grow dim" }, t("folk.needs", { club: name, kinds: clubVenueKinds(c).map(kindName).join(" / ") })));
        continue;
      }
      const member = F.playerClubs.includes(c);
      r.append(el("span", { class: "grow" }, `${member ? icon("✔") + " " : ""}${t("folk.clubRow", { club: name, day: t(`folk.wd.${CLUBS[c].day}` as StringKey), n: F.members(c).length })}`));
      if (member) button(r, t("folk.leave"), () => this.say(F.leaveClub(c)));
      else button(r, t("folk.join"), () => this.say(F.joinClub(c)), F.playerClubs.length >= PLAYER_CLUBS);
    }
    town.append(el("div", { class: "note" }, t("folk.clubNote")));

    const ppl = section("life.residents");
    ppl.append(el("div", { class: "note" }, t("life.requestsDone", { n: L.requestsDone })));
    const giftable = ids.find((id) => (L.inventory[id] ?? 0) > 0);
    const hhmm = (h: number) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
    // Residents with a wish first, then by friendship.
    const order = [...L.residents].sort((a, x) => (x.request ? 1 : 0) - (a.request ? 1 : 0) || x.friendship - a.friendship).slice(0, 12);
    for (const p of order) {
      const info = g.residentInfo(p.id);
      const card = el("div", { class: "person" });
      const likes = t("life.likes", { kind: t(`ik.${L.likes(p) as ItemKind}` as StringKey) });
      card.append(el("div", { class: "who" }, `${p.name} · ${t(`pers.${p.personality}` as StringKey)} · ${icon("♥")} ${p.friendship}`));
      if (info) {
        const pr = info.profile;
        const where = pr.placeKind ? kindName(pr.placeKind) : "";
        const job = pr.role === "retired" ? t("life.role.retired") : pr.placeId ? t(pr.role === "student" ? "life.studies" : "life.worksAt", { place: where }) : t(pr.role === "student" ? "life.noSchool" : "life.noJob");
        const fam = pr.family.length ? t("life.family", { n: pr.family.length, names: pr.family.join(", ") }) : t("life.alone");
        card.append(el("div", { class: "dim" }, `${job} · ${fam}`));
        card.append(el("div", { class: "dim" }, `${t(`life.now.${info.now}` as StringKey)} · ${t("life.schedule", { wake: hhmm(pr.wake), leave: hhmm(pr.leave), back: hhmm(pr.back) })} · ${likes}`));
      }
      const f = F.get(p.id);
      if (f) {
        const bits = [t("folk.age", { age: f.age, stage: t(`folk.stage.${stageOf(f.age)}` as StringKey) })];
        if (F.daysToBirthday(f, day) === 0) bits.push(t("folk.birthdayToday"));
        if (f.partner) bits.push(t(f.married >= 0 ? "folk.married" : "folk.dating", { name: F.nameOf(f.partner) }));
        if (f.kids.length) bits.push(t("folk.kids", { list: f.kids.map((k) => t("folk.kid", { name: k.name, age: F.kidAge(k, day) })).join(", ") }));
        if (f.kids.some((k) => F.kidAge(k, day) >= 6) && !F.hasSchool()) bits.push(t("folk.kidsNoSchool"));
        if (f.club) bits.push(t("folk.inClub", { club: t(`club.${f.club}` as StringKey) }));
        if (f.rival) bits.push(t("folk.rival", { name: F.nameOf(f.rival) }));
        // Phase 5, AC: hobby, friends, a teen's part-time job, retirement life.
        bits.push(t(stageOf(f.age) === "elder" ? "folk.retiredLife" : "folk.hobbyIs", { hobby: t(`hobby.${f.hobby}` as StringKey) }));
        if (f.friends.length) bits.push(t("folk.friends", { names: f.friends.map((x) => F.nameOf(x)).join(", ") }));
        if (f.ptJob) bits.push(t("folk.ptJobAt", { kind: kindName(g.city.buildings.get(f.ptJob)?.kind ?? "cafe"), n: f.earned }));
        if (f.gen > 1) bits.push(t("folk.gen", { n: f.gen }));
        card.append(el("div", { class: "dim folk" }, bits.join(" · ")));
        const mem = f.memories[f.memories.length - 1];
        if (mem) card.append(el("div", { class: "dim" }, t("folk.remembers", { text: lineText(mem) })));
        if (f.arc) this.arcBlock(card, p.id, f.arc, lineText);
      }
      if (p.request) {
        const left = Math.max(0, p.request.until - day);
        const what = p.request.type === "item" ? t(`ik.${p.request.kind as ItemKind}` as StringKey) : kindName(p.request.kind);
        card.append(el("div", { class: "wish" }, t(p.request.type === "item" ? "life.wish.item" : "life.wish.build", { kind: what, days: left })));
      }
      if (this.said?.id === p.id) card.append(el("div", { class: "said", role: "status" }, this.said.text));
      const r = row(card);
      button(r, t("life.talk"), () => {
        const res = g.chat(p.id);
        const lines = res.lines.map((ln) => {
          if (ln.key.startsWith("talk.req.") && p.request) return t(ln.key as StringKey, { ...ln.vars, kind: p.request.type === "item" ? t(`ik.${p.request.kind as ItemKind}` as StringKey) : kindName(p.request.kind) });
          return lineText(ln);
        });
        this.said = res.ok ? { id: p.id, text: `“${lines.join(" ")}”` } : null;
        if (!res.ok) this.status = t("life.no");
        this.render();
      }, false);
      if (giftable) button(r, t("life.gift", { item: this.name(giftable) }), () => this.act(L.gift(p.id, giftable, day)), p.gifted === day);
      if (f) {
        const toggle = (what: "diary" | "tree") => {
          this.reading = this.reading?.id === p.id && this.reading.what === what ? null : { id: p.id, what };
          this.render();
        };
        const dbtn = button(r, t("folk.diary"), () => toggle("diary"));
        dbtn.dataset.diary = String(p.id);
        dbtn.setAttribute("aria-expanded", String(this.reading?.id === p.id && this.reading.what === "diary"));
        const tbtn = button(r, t("folk.tree"), () => toggle("tree"));
        tbtn.dataset.tree = String(p.id);
        tbtn.setAttribute("aria-expanded", String(this.reading?.id === p.id && this.reading.what === "tree"));
        button(r, t("folk.follow"), () => this.onFollow(p.id)).dataset.follow = String(p.id);
        if (this.reading?.id === p.id) card.append(this.reading.what === "diary" ? this.diaryBox(p.id, lineText) : this.treeBox(p.id));
      }
      ppl.append(card);
    }
  }
}
