// Creator studio (phase 4, Y1): editors for building looks, outfits, furniture, radio lines, quests and
// campaigns, a photo studio, and sharing of everything made here. What you make goes into one content pack,
// "My creations" (format 3, data only, checked by the same validator as any pack), installed in this browser.
// Quests are scenarios; campaigns are lists of them; both travel as share codes.
import type { Game } from "../game/game";
import { GLYPHS, LOOK_BASES, PACK_FORMAT, ROOF_STYLES, parsePack, validatePack } from "../game/content-pack";
import { OBJECTIVE_TYPES, SCENARIO_FORMAT, SERVICE_TYPES, needsFormat2, parseScenario, type Objective, type Scenario } from "../game/scenario";
import { checkerPanel } from "./check-text";
import { BUILDING_KINDS } from "../game/catalog";
import { decodeShare, encodeShare } from "../game/share";
import { el } from "./hud";
import { kindName, onLangChange, t, translateMessage, type StringKey } from "./i18n";
import { codeBox } from "./share-ui";
import { FRAME_KINDS, type FrameKind } from "./photo-frames";
import { applyPacks, installPack } from "./settings";

type Tab = "looks" | "outfits" | "furniture" | "radio" | "quests" | "campaigns" | "kits" | "photo" | "share" | "check";
const TABS: Tab[] = ["looks", "outfits", "furniture", "radio", "quests", "campaigns", "kits", "photo", "share", "check"];
const MY_PACK = "my_creations";
const CREATIONS_KEY = "tiny-city.creations";
export const CAMPAIGNS_KEY = "tiny-city.campaigns";
const WEATHERS = ["", "clear", "cloudy", "rain", "snow"] as const;
const SEASONS = ["", "spring", "summer", "autumn", "winter"] as const;

interface Pack {
  format: string;
  version: 3;
  id: string;
  name: string;
  packVersion: string;
  items: Record<string, unknown>[];
  looks: Record<string, unknown>[];
  radio: string[];
}

export interface Campaign {
  format: "tiny-city-campaign";
  name: string;
  chapters: Scenario[];
}

/** Check a campaign (from storage or a share code): a name and 1–10 valid scenarios. */
export function parseCampaign(d: unknown): Campaign | null {
  const o = d as Record<string, unknown>;
  if (!o || typeof o !== "object" || o.format !== "tiny-city-campaign" || typeof o.name !== "string" || !Array.isArray(o.chapters) || !o.chapters.length || o.chapters.length > 10) return null;
  const chapters: Scenario[] = [];
  for (const c of o.chapters) {
    const r = parseScenario(c);
    if (!r.ok) return null;
    chapters.push(r.scenario);
  }
  return { format: "tiny-city-campaign", name: o.name.replace(/[\u0000-\u001f]/g, " ").slice(0, 60), chapters };
}

function emptyPack(): Pack {
  return { format: PACK_FORMAT, version: 3, id: MY_PACK, name: "My creations", packVersion: "1.0.0", items: [], looks: [], radio: [] };
}

function slug(name: string, taken: string[]): string {
  let base = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 20);
  if (!/^[a-z]/.test(base)) base = `x${base}`.slice(0, 20);
  let id = base || "x", n = 2;
  while (taken.includes(id)) id = `${base}_${n++}`;
  return id;
}

export class CreatorSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private tabs: HTMLElement;
  private open = false;
  private tab: Tab = "looks";
  private status = "";
  private quest: { name: string; description: string; days: number; startMoney: number; objectives: Objective[] } = { name: "My quest", description: "", days: 30, startMoney: 0, objectives: [{ type: "population", target: 1000 }] };
  private campaignText = "";
  private campaignName = "My campaign";
  /** Set by main: paint a look onto buildings (null: back to the usual look); open photo mode. */
  onPaint: (look: string | null) => void = () => {};
  onPhoto: (caption: string, frame: FrameKind) => void = () => {};
  /** Phase 5, AE: pick a building to customise; open the district-kit editor (null: a new kit). */
  onCustomise: () => void = () => {};
  onKitEditor: () => void = () => {};

  constructor(private game: Game) {
    this.root = el("div", { id: "creator", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "creator-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.tabs = el("div", { class: "row wrap tabs", role: "tablist" });
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.tabs, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("creator.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("creator.title"));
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
      (this.root.querySelector("#creator-close") as HTMLButtonElement | null)?.focus();
    }
  }

  // ---- the creations pack --------------------------------------------------------

  private pack(): Pack {
    try {
      const raw = localStorage.getItem(CREATIONS_KEY);
      const d = raw ? JSON.parse(raw) : null;
      if (d && validatePack(d).ok) return { ...emptyPack(), ...d, version: 3 };
    } catch {
      // Fall through to an empty pack.
    }
    return emptyPack();
  }

  /** Validate, keep and install the pack; returns the first error, if any. */
  private savePack(p: Pack): string | null {
    const text = JSON.stringify(p);
    const r = parsePack(text);
    if (!r.ok) return r.errors[0];
    try {
      localStorage.setItem(CREATIONS_KEY, text);
    } catch {
      return "storage full";
    }
    const errs = installPack(text);
    if (errs.length) return errs[0];
    applyPacks(this.game);
    return null;
  }

  private done(err: string | null, okKey: StringKey): void {
    this.status = err ? t("creator.invalid", { error: err }) : t(okKey);
    this.render();
  }

  // ---- rendering --------------------------------------------------------------

  private render(): void {
    this.tabs.replaceChildren();
    for (const k of TABS) {
      const b = el("button", { role: "tab", "aria-selected": String(k === this.tab), id: `creator-tab-${k}` }, t(`creator.tab.${k}` as StringKey));
      b.addEventListener("click", () => {
        this.tab = k;
        this.status = "";
        this.render();
      });
      this.tabs.append(b);
    }
    const b = this.body;
    b.replaceChildren();
    const sec = el("section", { id: `creator-${this.tab}` });
    b.append(sec);
    if (this.status) sec.append(el("div", { class: "note status", role: "status" }, this.status));
    const field = (label: string, input: HTMLElement) => {
      const l = el("label", { class: "slider" });
      l.append(el("span", {}, label), input);
      sec.append(l);
      return input;
    };
    const input = (type: string, value: string, attrs: Record<string, string> = {}) => el("input", { type, value, ...attrs }) as HTMLInputElement;
    const select = (options: [string, string][], value: string) => {
      const s = el("select") as HTMLSelectElement;
      for (const [v, label] of options) s.append(el("option", { value: v }, label));
      s.value = value;
      return s;
    };
    const P = this.pack();
    switch (this.tab) {
      case "looks": {
        sec.append(el("div", { class: "note" }, t("creator.looksNote")));
        const name = field(t("creator.name"), input("text", "My look", { maxlength: "40" })) as HTMLInputElement;
        const base = field(t("creator.base"), select(LOOK_BASES.map((x) => [x, t(`creator.base.${x}` as StringKey)]), "shop")) as HTMLSelectElement;
        const floors = field(t("creator.floors"), input("number", "2", { min: "1", max: "8" })) as HTMLInputElement;
        const walls = field(t("creator.walls"), input("color", "#e8dcc8")) as HTMLInputElement;
        const roof = field(t("creator.roof"), input("color", "#4a5262")) as HTMLInputElement;
        const trim = field(t("creator.trim"), input("color", "#f4f0e8")) as HTMLInputElement;
        const style = field(t("creator.roofStyle"), select(ROOF_STYLES.map((x) => [x, t(`creator.roof.${x}` as StringKey)]), "gable")) as HTMLSelectElement;
        const awning = field(t("creator.awning"), input("color", "#d84a3a")) as HTMLInputElement;
        const useAwning = field(t("creator.useAwning"), input("checkbox", "", { checked: "" })) as HTMLInputElement;
        const sign = field(t("creator.sign"), input("color", "#ffd070")) as HTMLInputElement;
        const useSign = field(t("creator.useSign"), input("checkbox", "")) as HTMLInputElement;
        useAwning.checked = true;
        const save = el("button", { id: "creator-save-look" }, t("creator.saveLook"));
        save.addEventListener("click", () => {
          const p = this.pack();
          p.looks.push({ id: slug(name.value, p.looks.map((l) => String(l.id))), name: name.value.trim() || "Look", base: base.value, floors: Math.max(1, Math.min(8, Math.round(Number(floors.value) || 1))), walls: walls.value, roof: roof.value, trim: trim.value, roofStyle: style.value, awning: useAwning.checked ? awning.value : null, sign: useSign.checked ? sign.value : null });
          this.done(this.savePack(p), "creator.saved");
        });
        sec.append(save);
        sec.append(el("h3", {}, t("creator.installedLooks")));
        if (!this.game.creator.looks.length) sec.append(el("div", { class: "dim" }, t("creator.noLooks")));
        for (const l of this.game.creator.looks) {
          const r = el("div", { class: "row wrap" });
          const sw = el("span", { class: "swatch", "aria-hidden": "true" });
          sw.style.background = `linear-gradient(90deg, ${l.walls} 0 50%, ${l.roof} 50% 75%, ${l.trim} 75%)`;
          r.append(sw, el("span", { class: "grow" }, `${l.name} · ${t(`creator.base.${l.base}` as StringKey)} · ${t("creator.floorsN", { n: l.floors })}`));
          const paint = el("button", {}, t("creator.paint"));
          paint.dataset.look = l.id;
          paint.addEventListener("click", () => {
            this.onPaint(l.id);
            this.toggle(false);
          });
          r.append(paint);
          sec.append(r);
        }
        const clear = el("button", {}, t("creator.unpaint"));
        clear.addEventListener("click", () => {
          this.onPaint(null);
          this.toggle(false);
        });
        sec.append(clear);
        // Phase 5, AE: one building's own colours and sign words.
        sec.append(el("h3", {}, t("cust.title")), el("div", { class: "dim" }, t("cust.how")));
        const cust = el("button", { id: "creator-customise" }, t("cust.pick"));
        cust.addEventListener("click", () => {
          this.onCustomise();
          this.toggle(false);
        });
        sec.append(cust, el("div", { class: "note" }, t("creator.animeOnly")));
        break;
      }
      case "kits": {
        sec.append(el("div", { class: "note" }, t("kit.studioNote")));
        const go = el("button", { id: "creator-open-kits" }, t("kit.editor"));
        go.addEventListener("click", () => {
          this.toggle(false);
          this.onKitEditor();
        });
        sec.append(go);
        break;
      }
      case "check": {
        sec.append(checkerPanel("check"));
        break;
      }
      case "outfits":
      case "furniture": {
        const furniture = this.tab === "furniture";
        sec.append(el("div", { class: "note" }, t(furniture ? "creator.furnitureNote" : "creator.outfitNote")));
        const name = field(t("creator.name"), input("text", furniture ? "My chair" : "My jacket", { maxlength: "40" })) as HTMLInputElement;
        const price = field(t("creator.price"), input("number", "500", { min: "1", max: "100000" })) as HTMLInputElement;
        const colour = furniture ? null : (field(t("creator.colour"), input("color", "#3a6ad8")) as HTMLInputElement);
        const deco = furniture ? (field(t("creator.deco"), input("number", "4", { min: "0", max: "20" })) as HTMLInputElement) : null;
        const glyph = furniture ? (field(t("creator.glyph"), select(GLYPHS.map((g) => [g, g]), GLYPHS[0])) as HTMLSelectElement) : null;
        const save = el("button", { id: `creator-save-${this.tab}` }, t("creator.saveItem"));
        save.addEventListener("click", () => {
          const p = this.pack();
          const item: Record<string, unknown> = { id: slug(name.value, p.items.map((i) => String(i.id))), kind: furniture ? "furniture" : "clothing", name: name.value.trim() || "Item", price: Math.max(1, Math.min(100000, Math.round(Number(price.value) || 1))) };
          if (colour) item.colour = colour.value;
          if (deco) item.deco = Math.max(0, Math.min(20, Math.round(Number(deco.value) || 0)));
          if (glyph) item.glyph = glyph.value;
          p.items.push(item);
          const err = this.savePack(p);
          // Made things go straight into your bag.
          if (!err) this.game.life.give(`${MY_PACK}.${item.id}`);
          this.done(err, "creator.savedItem");
        });
        sec.append(save);
        sec.append(el("h3", {}, t("creator.made")));
        for (const it of P.items.filter((i) => i.kind === (furniture ? "furniture" : "clothing"))) sec.append(el("div", { class: "dim" }, `${it.glyph ?? ""} ${String(it.name)} · ${String(it.price)}`));
        break;
      }
      case "radio": {
        sec.append(el("div", { class: "note" }, t("creator.radioNote")));
        const ta = el("textarea", { rows: "8", "aria-label": t("creator.tab.radio"), id: "creator-radio-text" }) as HTMLTextAreaElement;
        ta.value = P.radio.join("\n");
        sec.append(ta);
        const save = el("button", { id: "creator-save-radio" }, t("creator.saveRadio"));
        save.addEventListener("click", () => {
          const p = this.pack();
          p.radio = ta.value.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 100).map((l) => l.slice(0, 140));
          this.done(this.savePack(p), "creator.saved");
        });
        sec.append(save);
        break;
      }
      case "quests": {
        sec.append(el("div", { class: "note" }, t("creator.questNote")));
        const Q = this.quest;
        const name = field(t("creator.name"), input("text", Q.name, { maxlength: "60" })) as HTMLInputElement;
        const desc = field(t("creator.description"), input("text", Q.description, { maxlength: "200" })) as HTMLInputElement;
        const days = field(t("creator.days"), input("number", String(Q.days), { min: "0", max: "3650" })) as HTMLInputElement;
        const money = field(t("creator.startMoney"), input("number", String(Q.startMoney), { min: "0", max: "10000000" })) as HTMLInputElement;
        const sync = () => {
          Q.name = name.value;
          Q.description = desc.value;
          Q.days = Math.max(0, Math.round(Number(days.value) || 0));
          Q.startMoney = Math.max(0, Math.round(Number(money.value) || 0));
        };
        for (const x of [name, desc, days, money]) x.addEventListener("change", sync);
        Q.objectives.forEach((o, i) => {
          const r = el("div", { class: "row wrap" });
          const type = select(OBJECTIVE_TYPES.map((x) => [x, t(`creator.obj.${x}` as StringKey)]), o.type);
          const target = input("number", String(o.target), { min: "1", "aria-label": t("creator.target") });
          const kind = select(BUILDING_KINDS.filter((k) => k !== "myhouse").map((k) => [k, kindName(k)]), o.kind ?? "cafe");
          const service = select(SERVICE_TYPES.map((s) => [s, t(`creator.svc.${s}` as StringKey)]), o.service ?? "parks");
          kind.style.display = o.type === "kind" ? "" : "none";
          service.style.display = o.type === "coverage" ? "" : "none";
          const upd = () => {
            sync();
            Q.objectives[i] = { type: type.value as Objective["type"], target: Math.max(1, Math.round(Number(target.value) || 1)), ...(type.value === "kind" ? { kind: kind.value as Objective["kind"] } : {}), ...(type.value === "coverage" ? { service: service.value as Objective["service"] } : {}) };
            this.render();
          };
          for (const x of [type, target, kind, service]) x.addEventListener("change", upd);
          const del = el("button", {}, t("creator.remove"));
          del.addEventListener("click", () => {
            sync();
            Q.objectives.splice(i, 1);
            this.render();
          });
          r.append(type, target, kind, service, del);
          sec.append(r);
        });
        const add = el("button", {}, t("creator.addObjective"));
        add.disabled = Q.objectives.length >= 10;
        add.addEventListener("click", () => {
          sync();
          Q.objectives.push({ type: "happiness", target: 60 });
          this.render();
        });
        const build = (): Scenario | string => {
          sync();
          const sc = { format: SCENARIO_FORMAT, v: needsFormat2({ objectives: Q.objectives }) ? 2 : 1, name: Q.name.trim() || "Quest", description: Q.description, days: Q.days, ...(Q.startMoney ? { startMoney: Q.startMoney } : {}), objectives: Q.objectives };
          const r = parseScenario(sc);
          return r.ok ? r.scenario : r.message;
        };
        const play = el("button", { id: "creator-play-quest" }, t("creator.playQuest"));
        play.addEventListener("click", () => {
          const sc = build();
          this.status = typeof sc === "string" ? t("creator.invalid", { error: sc }) : translateMessage(this.game.startScenario(sc).message);
          this.render();
        });
        const share = el("button", {}, t("creator.shareQuest"));
        const out = el("div");
        share.addEventListener("click", async () => {
          const sc = build();
          if (typeof sc === "string") return this.done(sc, "creator.saved");
          out.replaceChildren(codeBox(await encodeShare("scenario", sc)));
        });
        sec.append(add, play, share, out);
        break;
      }
      case "campaigns": {
        sec.append(el("div", { class: "note" }, t("creator.campaignNote")));
        const name = field(t("creator.name"), input("text", this.campaignName, { maxlength: "60" })) as HTMLInputElement;
        const ta = el("textarea", { rows: "6", "aria-label": t("creator.chapters"), id: "creator-campaign-codes" }) as HTMLTextAreaElement;
        ta.value = this.campaignText;
        sec.append(el("div", { class: "dim" }, t("creator.chapters")), ta);
        const out = el("div");
        const make = el("button", { id: "creator-make-campaign" }, t("creator.makeCampaign"));
        make.addEventListener("click", async () => {
          this.campaignText = ta.value;
          this.campaignName = name.value;
          const chapters: Scenario[] = [];
          for (const line of ta.value.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 10)) {
            const d = await decodeShare(line);
            const r = d.ok && d.kind === "scenario" ? parseScenario(d.data) : null;
            if (!r || !r.ok) return this.done(t("creator.badChapter", { n: chapters.length + 1 }), "creator.saved");
            chapters.push(r.scenario);
          }
          const camp = parseCampaign({ format: "tiny-city-campaign", name: name.value.trim() || "Campaign", chapters });
          if (!camp) return this.done(t("creator.emptyCampaign"), "creator.saved");
          try {
            const list = JSON.parse(localStorage.getItem(CAMPAIGNS_KEY) ?? "[]");
            localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify([...(Array.isArray(list) ? list : []).slice(-9), { ...camp, done: 0 }]));
          } catch {
            // Not kept, but the code still works.
          }
          out.replaceChildren(codeBox(await encodeShare("campaign", camp)));
          this.status = t("creator.campaignMade", { n: chapters.length });
          sec.prepend(el("div", { class: "note status", role: "status" }, this.status));
        });
        sec.append(make, out);
        // Your campaigns: play the next chapter.
        let list: (Campaign & { done: number })[] = [];
        try {
          const raw = JSON.parse(localStorage.getItem(CAMPAIGNS_KEY) ?? "[]");
          if (Array.isArray(raw)) list = raw.map((c) => ({ c: parseCampaign(c), done: Number.isInteger(c?.done) ? c.done : 0 })).filter((x) => x.c).map((x) => ({ ...x.c!, done: x.done }));
        } catch {
          list = [];
        }
        if (list.length) sec.append(el("h3", {}, t("creator.myCampaigns")));
        list.forEach((c, i) => {
          const r = el("div", { class: "row wrap" });
          r.append(el("span", { class: "grow" }, t("creator.campaignRow", { name: c.name, done: Math.min(c.done, c.chapters.length), n: c.chapters.length })));
          if (c.done < c.chapters.length) {
            const go = el("button", {}, t("campaign.play"));
            go.addEventListener("click", () => {
              this.status = translateMessage(this.game.startScenario(c.chapters[c.done]).message);
              try {
                const all = JSON.parse(localStorage.getItem(CAMPAIGNS_KEY) ?? "[]");
                if (all[i]) all[i].playing = c.done;
                localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify(all));
              } catch {
                // Ignore.
              }
              this.render();
            });
            r.append(go);
          }
          sec.append(r);
        });
        break;
      }
      case "photo": {
        sec.append(el("div", { class: "note" }, t("creator.photoNote")));
        const g = this.game;
        const hour = field(t("creator.hour"), input("range", String(Math.round(g.clock.hour)), { min: "0", max: "23", step: "1" })) as HTMLInputElement;
        const weather = field(t("creator.weather"), select(WEATHERS.map((w) => [w, w ? t(`climate.weather.${w}` as StringKey) : t("creator.asCalendar")]), g.calendar.weatherOverride ?? "")) as HTMLSelectElement;
        const season = field(t("creator.season"), select(SEASONS.map((s) => [s, s ? t(`season.${s}` as StringKey) : t("creator.asCalendar")]), g.calendar.seasonOverride ?? "")) as HTMLSelectElement;
        const caption = field(t("creator.caption"), input("text", "", { maxlength: "60" })) as HTMLInputElement;
        // Phase 5, AD: a seasonal frame for the photo.
        const frame = field(t("photo.frame"), select(FRAME_KINDS.map((k) => [k, t(`photo.fr.${k}` as StringKey)]), "season")) as HTMLSelectElement;
        frame.id = "creator-photo-frame";
        const applyLook = () => {
          g.clock.setHour(Number(hour.value));
          g.calendar.weatherOverride = (weather.value || null) as typeof g.calendar.weatherOverride;
          g.calendar.seasonOverride = (season.value || null) as typeof g.calendar.seasonOverride;
          g.calendar.settle(g.clock.day, g.clock.dayOfYear, g.clock.hour);
        };
        for (const x of [hour, weather, season]) x.addEventListener("change", applyLook);
        const go = el("button", { id: "creator-open-photo" }, t("creator.openPhoto"));
        go.addEventListener("click", () => {
          applyLook();
          g.setClockSpeed(0);
          this.toggle(false);
          this.onPhoto(caption.value.trim(), frame.value as FrameKind);
        });
        sec.append(go);
        break;
      }
      case "share": {
        sec.append(el("div", { class: "note" }, t("creator.shareNote", { looks: P.looks.length, items: P.items.length, radio: P.radio.length })));
        const out = el("div");
        const code = el("button", { id: "creator-share-code" }, t("creator.packCode"));
        code.addEventListener("click", async () => out.replaceChildren(codeBox(await encodeShare("pack", P))));
        const dl = el("button", {}, t("creator.download"));
        dl.addEventListener("click", () => {
          const a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify(P, null, 2)], { type: "application/json" })), download: "my-creations.tiny-city-pack.json" }) as HTMLAnchorElement;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        });
        sec.append(code, dl, out);
        sec.append(el("h3", {}, t("creator.pasteCode")));
        const ta = el("textarea", { rows: "3", "aria-label": t("creator.pasteCode"), id: "creator-paste" }) as HTMLTextAreaElement;
        const add = el("button", { id: "creator-install-code" }, t("creator.installCode"));
        add.addEventListener("click", async () => {
          const d = await decodeShare(ta.value);
          if (!d.ok) return this.done(translateMessage(d.message), "creator.saved");
          if (d.kind === "pack") {
            const errs = installPack(JSON.stringify(d.data));
            if (!errs.length) applyPacks(this.game);
            return this.done(errs[0] ?? null, "creator.installed");
          }
          if (d.kind === "campaign") {
            const c = parseCampaign(d.data);
            if (!c) return this.done(t("creator.emptyCampaign"), "creator.saved");
            try {
              const list = JSON.parse(localStorage.getItem(CAMPAIGNS_KEY) ?? "[]");
              localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify([...(Array.isArray(list) ? list : []).slice(-9), { ...c, done: 0 }]));
            } catch {
              // Ignore.
            }
            return this.done(null, "creator.installed");
          }
          this.done(t("creator.wrongCode"), "creator.saved");
        });
        sec.append(ta, add);
        break;
      }
    }
  }

  /** A campaign chapter was won: the next one opens (called by main when a scenario is won). */
  static chapterWon(): void {
    try {
      const all = JSON.parse(localStorage.getItem(CAMPAIGNS_KEY) ?? "[]");
      if (!Array.isArray(all)) return;
      for (const c of all) if (Number.isInteger(c?.playing) && c.playing === c.done) {
        c.done++;
        delete c.playing;
      }
      localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify(all));
    } catch {
      // Ignore.
    }
  }
}
