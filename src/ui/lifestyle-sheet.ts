// My life sheet (phase 6, AK): work and side jobs, home and renovations, garden and pet, friends and family,
// hobbies, and retirement with the life summary. Everything is optional.
import { CAREERS, LEVEL_SHIFTS } from "../game/economy";
import type { Game } from "../game/game";
import {
  BIGGER_HOME, COMFORT_PAY, CROPS, CROP_LIST, HOBBY_LIST, INVITE_COST, PET_NAMES, RENOVATIONS, RENOVATION_LIST, SIDE_JOBS, SIDE_PAY, SKILL_XP, SOLAR_DAILY, TRICKS,
  pension, sideLevel, skillLevel, type Crop, type LifeSummary, type PetCare, type SideJob,
} from "../game/lifestyle";
import { inviteText } from "./dashboard";
import { el, LEVEL_NAMES } from "./hud";
import { getLang, joinList, onLangChange, t, translateMessage, type StringKey } from "./i18n";
import { dateLabel } from "./settings";

const TABS = ["work", "home", "garden", "people", "hobbies", "retire"] as const;
type Tab = (typeof TABS)[number];

export class LifestyleSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private tabs: HTMLElement;
  private open = false;
  private tab: Tab = "work";
  private status = "";

  constructor(private game: Game) {
    this.root = el("div", { id: "mylife", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "mylife-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.tabs = el("div", { class: "row wrap tabs", role: "tablist" });
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.tabs, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("lifestyle.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("lifestyle.title"));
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
      (this.root.querySelector("#mylife-close") as HTMLButtonElement | null)?.focus();
    }
  }

  private act(r: { ok: boolean; message: string }): void {
    this.status = r.message;
    this.render();
  }

  private render(): void {
    this.tabs.replaceChildren();
    for (const k of TABS) {
      const b = el("button", { role: "tab", "aria-selected": String(k === this.tab), id: `mylife-tab-${k}` }, t(`lifestyle.tab.${k}` as StringKey));
      b.addEventListener("click", () => {
        this.tab = k;
        this.status = "";
        this.render();
      });
      this.tabs.append(b);
    }
    this.body.replaceChildren();
    const sec = el("section", { id: `mylife-${this.tab}` });
    sec.style.gridColumn = "1 / -1";
    this.body.append(sec);
    sec.append(el("div", { class: "note" }, t("lifestyle.note")));
    if (this.status) sec.append(el("div", { class: "note status", role: "status" }, translateMessage(this.status)));
    const line = (text: string, cls = "") => sec.append(el("div", cls ? { class: cls } : {}, text));
    const button = (parent: HTMLElement, text: string, on: () => void, disabled = false, id?: string) => {
      const b = el("button", id ? { id } : {}, text) as HTMLButtonElement;
      b.disabled = disabled;
      b.addEventListener("click", on);
      parent.append(b);
      return b;
    };
    const g = this.game, S = g.lifestyle, day = g.clock.day, money = (n: number) => Math.round(n).toLocaleString();
    if (this.tab === "work") this.work(sec, line);
    else if (this.tab === "home") {
      const lvl = g.city.myHouseLevel, names = LEVEL_NAMES[getLang()];
      sec.append(el("h3", {}, t("lifestyle.homeValue", { name: names[lvl - 1], value: money(S.homeValue()) })));
      line(t("lifestyle.comfortPay", { n: S.comfort(), pct: Math.round(S.comfort() * COMFORT_PAY * 100) }), "dim");
      const r = el("div", { class: "row wrap" });
      sec.append(r);
      if (lvl < BIGGER_HOME.length) button(r, t("lifestyle.bigger", { name: names[lvl], price: money(BIGGER_HOME[lvl]) }), () => this.act(S.buyBiggerHome()), g.life.wallet < BIGGER_HOME[lvl], "mylife-bigger");
      else line(t("lifestyle.biggest"), "dim");
      for (const k of RENOVATION_LIST) {
        const box = el("div", { class: "reno" });
        box.append(el("b", {}, t(`lifestyle.reno.${k}` as StringKey)), el("div", { class: "dim" }, t(`lifestyle.renoDesc.${k}` as StringKey, { money: SOLAR_DAILY })));
        const p = RENOVATIONS[k];
        if (S.renovated.includes(k)) box.append(el("div", { class: "good" }, t("lifestyle.renoDone")));
        else if (S.building?.reno === k) box.append(el("div", { class: "dim" }, t("lifestyle.renoBuilding", { date: dateLabel(g.dayOfYearOn(S.building.until)) })));
        else button(box, t("lifestyle.renoBuy", { price: money(p.price), days: p.days }), () => this.act(S.renovate(k, day)), S.building !== null || g.life.wallet < p.price, `mylife-reno-${k}`);
        sec.append(box);
      }
    } else if (this.tab === "garden") {
      const lab = el("label", { class: "slider" });
      const sel = el("select", { id: "mylife-crop", "aria-label": t("lifestyle.seeds") }) as HTMLSelectElement;
      for (const c of CROP_LIST) sel.append(el("option", { value: c }, t("lifestyle.cropValue", { crop: t(`lifestyle.crop.${c}` as StringKey), value: CROPS[c].value })));
      sel.value = S.crop;
      sel.addEventListener("change", () => this.act(S.chooseCrop(sel.value as Crop)));
      lab.append(el("span", {}, t("lifestyle.seeds")), sel);
      sec.append(lab);
      line(t("lifestyle.inSeason", { crops: joinList(S.inSeason(day).map((c) => t(`lifestyle.crop.${c}` as StringKey))) }), "dim");
      line(t("lifestyle.gardenEarned", { money: money(S.gardenEarned) }), "dim");
      sec.append(el("h3", {}, "🐾"));
      const sp = g.activities.pet;
      if (!sp) line(t("lifestyle.petNone"), "note");
      else {
        line(t("lifestyle.petLine", { name: t(`lifestyle.petName.${S.pet.name}` as StringKey), species: t(`sp.${sp}` as StringKey), bond: S.pet.bond }));
        const nl = el("label", { class: "slider" });
        const ns = el("select", { id: "mylife-petname", "aria-label": t("lifestyle.petName") }) as HTMLSelectElement;
        for (let i = 0; i < PET_NAMES; i++) ns.append(el("option", { value: String(i) }, t(`lifestyle.petName.${i}` as StringKey)));
        ns.value = String(S.pet.name);
        ns.addEventListener("change", () => this.act(S.namePet(Number(ns.value))));
        nl.append(el("span", {}, t("lifestyle.petName")), ns);
        sec.append(nl);
        const r = el("div", { class: "row wrap" });
        for (const c of ["feed", "walk", "play"] as PetCare[]) if (c !== "walk" || sp === "dog") button(r, t(`lifestyle.care.${c}` as StringKey), () => this.act(S.care(c, day)), S.pet.cared[c] === day, `mylife-care-${c}`);
        sec.append(r);
        line(S.pet.tricks ? t("lifestyle.tricks", { list: joinList(TRICKS.slice(0, S.pet.tricks).map((k) => t(`lifestyle.trick.${k}` as StringKey))) }) : t("lifestyle.noTricks"), "dim");
      }
    } else if (this.tab === "people") {
      const rs = g.life.residents;
      const tiers: [string, (f: number) => boolean][] = [["best", (f) => f >= 80], ["close", (f) => f >= 50 && f < 80], ["friend", (f) => f >= 20 && f < 50], ["acq", (f) => f < 20]];
      for (const [k, test] of tiers) {
        const names = rs.filter((r) => test(r.friendship)).map((r) => r.name);
        line(t("lifestyle.tierLine", { tier: t(`lifestyle.tier.${k}` as StringKey), n: names.length, names: joinList(names.slice(0, 12)) || t("lifestyle.nobody") }));
      }
      sec.append(el("h3", {}, t("lifestyle.invites")));
      if (!S.invites.length) line(t("lifestyle.noInvites"), "dim");
      S.invites.forEach((inv, i) => {
        const box = el("div", { class: "invite" });
        box.append(el("div", {}, `💌 ${inviteText(inv.type, { name: inv.name, sister: S.familyName("sister"), niece: S.familyName("niece") })} · ${t("lifestyle.until", { date: dateLabel(g.dayOfYearOn(inv.until)) })}`));
        const r = el("div", { class: "row wrap" });
        const cost = INVITE_COST[inv.type];
        button(r, cost ? t("lifestyle.go", { cost: money(cost) }) : t("lifestyle.goFree"), () => this.act(S.answer(i, true)), g.life.wallet < cost, `mylife-go-${i}`);
        button(r, t("lifestyle.decline"), () => this.act(S.answer(i, false)), false, `mylife-decline-${i}`);
        box.append(r);
        sec.append(box);
      });
      line(t("lifestyle.attended", { n: S.attended }), "dim");
    } else if (this.tab === "hobbies") {
      for (const h of HOBBY_LIST) {
        const xp = S.xp[h], l = skillLevel(xp);
        const r = el("div", { class: "kv" });
        const next = SKILL_XP[l];
        r.append(el("span", {}, t(`lifestyle.hobby.${h}` as StringKey)), el("b", {}, next !== undefined ? t("lifestyle.hobbyLine", { skill: t(`lifestyle.skill.${l}` as StringKey), xp: Math.floor(xp), n: Math.ceil(next - xp) }) : t("lifestyle.hobbyMax", { skill: t(`lifestyle.skill.${l}` as StringKey), xp: Math.floor(xp) })));
        sec.append(r);
      }
    } else {
      const lvl = g.economy.career ? g.economy.level(g.economy.career) : 1;
      if (S.retired >= 0) {
        line(t("lifestyle.retiredOn", { date: dateLabel(g.dayOfYearOn(S.retired)), year: Math.floor(S.retired / 365) + 1, pension: pension(lvl) }));
        const r = el("div", { class: "row wrap" });
        button(r, t("lifestyle.unretire"), () => this.act(S.unretire()), false, "mylife-unretire");
        sec.append(r);
      } else {
        line(t("lifestyle.retireNote", { pension: pension(lvl) }), "note");
        const r = el("div", { class: "row wrap" });
        button(r, t("lifestyle.retire"), () => this.act(S.retire(day)), false, "mylife-retire-btn");
        sec.append(r);
      }
      const sum = S.retired >= 0 && S.summary ? S.summary : S.summarise(day);
      sec.append(el("h3", {}, t(S.retired >= 0 ? "lifestyle.sumTitleRetired" : "lifestyle.sumTitle")));
      const list = el("ul", { id: "mylife-summary" });
      for (const s of this.summaryLines(sum)) list.append(el("li", {}, s));
      sec.append(list);
    }
  }

  private work(sec: HTMLElement, line: (text: string, cls?: string) => void): void {
    const g = this.game, S = g.lifestyle, E = g.economy, money = (n: number) => Math.round(n).toLocaleString();
    if (!E.career) line(t("lifestyle.noCareer"), "note");
    else {
      const lvl = E.level(E.career);
      sec.append(el("h3", {}, this.title(E.career, lvl)));
      const next = LEVEL_SHIFTS[lvl];
      line(next !== undefined ? t("lifestyle.nextPromo", { n: next - E.shifts[E.career], level: t(`lifestyle.level.${lvl + 1}` as StringKey) }) : t("lifestyle.topLevel"), "dim");
    }
    line(t("lifestyle.comfortPay", { n: S.comfort(), pct: Math.round(S.comfort() * COMFORT_PAY * 100) }), "dim");
    const lab = el("label", { class: "slider" });
    const sel = el("select", { id: "mylife-side", "aria-label": t("lifestyle.side") }) as HTMLSelectElement;
    sel.append(el("option", { value: "" }, t("lifestyle.sideNone")));
    for (const j of SIDE_JOBS) sel.append(el("option", { value: j }, t(`lifestyle.side.${j}` as StringKey)));
    sel.value = S.sideJob ?? "";
    sel.addEventListener("change", () => this.act(S.chooseSideJob((sel.value || null) as SideJob | null)));
    lab.append(el("span", {}, t("lifestyle.side")), sel);
    sec.append(lab);
    if (S.sideJob) {
      const j = S.sideJob, l = sideLevel(S.sideUnits[j]);
      line(t(`lifestyle.sideDesc.${j}` as StringKey, { pay: Math.round(SIDE_PAY[j] * (1 + 0.2 * (l - 1))) }));
      line(t("lifestyle.sideStatus", { level: l, n: S.sideUnits[j], money: money(S.sideEarned) }), "dim");
    }
  }

  private title(career: string, level: number): string {
    return t("lifestyle.careerTitle", { level: t(`lifestyle.level.${Math.min(5, level)}` as StringKey), career: CAREERS.includes(career as never) ? t(`career.${career}` as StringKey) : career });
  }

  summaryLines(s: LifeSummary): string[] {
    const money = (n: number) => Math.round(n).toLocaleString();
    const out = [t("lifestyle.sum.years", { years: Math.floor(s.days / 365), days: s.days % 365 })];
    out.push(s.career ? t("lifestyle.sum.career", { title: this.title(s.career, s.level), shifts: s.shifts }) : t("lifestyle.sum.noCareer"));
    out.push(t("lifestyle.sum.side", { n: s.sideUnits, money: money(s.sideEarned) }));
    out.push(t("lifestyle.sum.home", { name: LEVEL_NAMES[getLang()][Math.max(0, s.house - 1)] ?? "", n: s.renovations, value: money(s.homeValue) }));
    out.push(t("lifestyle.sum.garden", { n: s.harvests }));
    out.push(s.pet ? t("lifestyle.sum.pet", { name: t(`lifestyle.petName.${s.petName}` as StringKey), species: t(`sp.${s.pet}` as StringKey), bond: s.bond, tricks: s.tricks }) : t("lifestyle.sum.noPet"));
    out.push(t("lifestyle.sum.friends", { best: s.best, close: s.close, friends: s.friends }));
    out.push(t("lifestyle.sum.events", { n: s.events }));
    out.push(t("lifestyle.sum.hobby", { hobby: t(`lifestyle.hobby.${s.topHobby}` as StringKey), skill: t(`lifestyle.skill.${s.topLevel}` as StringKey) }));
    out.push(t("lifestyle.sum.wallet", { money: money(s.wallet) }));
    out.push(t("lifestyle.sum.town", { pop: s.population.toLocaleString(), eras: s.eras, mayor: s.mayorYears }));
    return out;
  }
}
