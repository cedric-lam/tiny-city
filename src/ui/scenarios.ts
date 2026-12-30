// Scenarios sheet (phase 3, E3): the active scenario's goals and days left, examples to start, an editor for
// your own (name, description, days, starting money, up to 10 goals, optionally this city as the start), and
// scenario files to export and import. Files are validated by parseScenario before anything uses them.
import { BUILDING_KINDS, type BuildingKind, type ServiceType } from "../game/catalog";
import type { Game } from "../game/game";
import { OBJECTIVE_TYPES, PACK2_SCENARIOS, PCT_OBJECTIVES, SAMPLE_SCENARIOS, SCENARIO_FORMAT, SERVICE_TYPES, SETUPS, needsFormat2, parseScenario, type Objective, type ObjectiveType, type Scenario, type ScenarioSetup } from "../game/scenario";
import { MAP_SIZES, MAP_STYLES, type MapStyle } from "../game/terrain";
import { explainError } from "../game/validator";
import { describeProblem } from "./check-text";
import { el } from "./hud";
import { STRINGS, kindName, onLangChange, t, translateMessage, type StringKey } from "./i18n";
import { confirmBox } from "./modal";
import { decodeShare, encodeShare } from "../game/share";
import { codeBox, pasteBox } from "./share-ui";
import { icon } from "./icons";

/** Built-in scenarios are translated; player-made ones show their own text (phase 4, N4). */
function scenarioName(sc: Scenario): string {
  return sc.key && `scn.${sc.key}.name` in STRINGS ? t(`scn.${sc.key}.name` as StringKey) : sc.name;
}
function scenarioDesc(sc: Scenario): string {
  return sc.key && `scn.${sc.key}.desc` in STRINGS ? t(`scn.${sc.key}.desc` as StringKey) : sc.description;
}

const PCT: Set<ObjectiveType> = PCT_OBJECTIVES;

/** The Journeys campaign (phase 5, AB): pack 2 in order of difficulty (from the balance report), each win
 *  opening the next and giving a keepsake. Gentle: a chapter lost twice can be skipped. Kept in this browser. */
export const JOURNEYS = ["greenCity", "boomBust", "ageingTown", "mountainTown", "sisterCity", "transitFirst", "festivalCity", "islandStart"] as const;
const JOURNEY_GIFTS = ["bonsai", "daruma", "kimono", "aquarium", "records", "screen", "vase", "happi"];
export const JOURNEYS_KEY = "tiny-city.journeys";
export const PENDING_SCENARIO_KEY = "tiny-city.pending-scenario";
export interface Journeys {
  done: number;
  stars: Record<string, number>;
  best: Record<string, number>;
  losses: Record<string, number>;
}
export function readJourneys(): Journeys {
  try {
    const d = JSON.parse(localStorage.getItem(JOURNEYS_KEY) ?? "null");
    if (d && typeof d === "object" && Number.isInteger(d.done)) return { done: Math.min(JOURNEYS.length, Math.max(0, d.done)), stars: d.stars ?? {}, best: d.best ?? {}, losses: d.losses ?? {} };
  } catch {
    // Fall through.
  }
  return { done: 0, stars: {}, best: {}, losses: {} };
}
function writeJourneys(j: Journeys): void {
  try {
    localStorage.setItem(JOURNEYS_KEY, JSON.stringify(j));
  } catch {
    // Not kept; the game goes on.
  }
}
/** A scenario ended: record stars and score; a win (or a skip) on the current chapter opens the next. Returns
 *  the keepsake item given, if any. */
export function journeysResult(key: string | undefined, won: boolean, stars: number, score: number, skip = false): string | null {
  const j = readJourneys();
  const i = JOURNEYS.indexOf(key as (typeof JOURNEYS)[number]);
  if (i < 0) return null;
  j.stars[key!] = Math.max(j.stars[key!] ?? 0, won ? stars : 0);
  j.best[key!] = Math.max(j.best[key!] ?? 0, score);
  if (!won && !skip) j.losses[key!] = (j.losses[key!] ?? 0) + 1;
  let gift: string | null = null;
  if ((won || skip) && i === j.done) {
    j.done++;
    if (won) gift = JOURNEY_GIFTS[i];
  }
  writeJourneys(j);
  return gift;
}

export class ScenarioSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private status = "";
  private timer = 0;
  private draft: Scenario = { format: SCENARIO_FORMAT, v: 1, name: "", description: "", days: 14, objectives: [{ type: "population", target: 1000 }] };
  private includeCity = false;
  /** Set by main: after a scenario with its own city starts (move the camera, save). */
  onStarted: () => void = () => {};

  constructor(private game: Game) {
    this.root = el("div", { id: "scenarios", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "scenarios-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("sc.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("sc.title"));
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
    if (on) this.render();
  }

  update(dt: number): void {
    if (!this.open) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 1.5;
    const prog = this.root.querySelector("#sc-progress");
    if (prog && !this.root.contains(document.activeElement)) this.render();
  }

  private goalText(o: Objective): string {
    const what = o.type === "kind" ? kindName(o.kind!) : o.type === "coverage" ? t(`svc.${o.service}` as StringKey) : "";
    return t(`sc.goal.${o.type}` as StringKey, { n: o.target.toLocaleString(), what });
  }

  /** The rules of a format-2 scenario as lines of text. */
  private rulesText(sc: Scenario): string[] {
    const out: string[] = [];
    const c = sc.constraints;
    if (c?.banned?.length) out.push(t("sc.rule.banned", { kinds: c.banned.map(kindName).join(", ") }));
    if (c?.maxRoads !== undefined) out.push(t("sc.rule.maxRoads", { n: c.maxRoads.toLocaleString() }));
    if (c?.maxTax !== undefined) out.push(t("sc.rule.maxTax", { n: c.maxTax }));
    if (sc.map) out.push(t("sc.rule.map", { style: t(`gen.mapStyle.${sc.map.style}` as StringKey) }));
    if (sc.setup && sc.setup !== "empty") out.push(t(`sc.setup.${sc.setup}` as StringKey));
    if (sc.bonus) out.push(t("sc.rule.bonus", { what: t(`sc.metric.${sc.bonus.type}` as StringKey) }));
    return out;
  }

  private async start(sc: Scenario): Promise<void> {
    // Format 2 setups replace the town; a scenario with its own map restarts the page on it.
    if ((sc.setup || sc.map) && !(await confirmBox(t("sc.replaceTown"), t("sc.start")))) return;
    const r = this.game.startScenario(sc);
    if (r.needsMap) {
      try {
        localStorage.setItem(PENDING_SCENARIO_KEY, JSON.stringify({ key: sc.key }));
        location.reload();
      } catch {
        this.status = t("sc.storageBlocked");
        this.render();
      }
      return;
    }
    this.status = translateMessage(r.message);
    if (r.ok) this.onStarted();
    this.render();
  }

  private render(): void {
    const g = this.game;
    const S = g.scenario;
    const b = this.body;
    b.replaceChildren();
    const section = (key: StringKey) => {
      const s = el("section");
      s.append(el("h2", {}, t(key)));
      b.append(s);
      return s;
    };

    const now = section("sc.active");
    now.id = "sc-progress";
    const a = S.active;
    if (!a) now.append(el("div", { class: "note" }, t("sc.none")));
    else {
      now.append(el("div", { class: "who" }, scenarioName(a.scenario)), el("div", { class: "note" }, scenarioDesc(a.scenario)));
      const left = S.daysLeft(g.clock.day);
      now.append(el("div", { class: a.status === "won" ? "ok" : a.status === "lost" ? "bad" : "dim" }, t(`sc.status.${a.status}` as StringKey, { days: left ?? "∞" })));
      // Format 2: rules, score and stars.
      for (const line of this.rulesText(a.scenario)) now.append(el("div", { class: "dim" }, line));
      const res = a.result ?? S.score(g.clock.day, false);
      now.append(el("div", { id: "sc-score" }, t(a.result ? "sc.finalScore" : "sc.scoreNow", { score: res.score.toLocaleString(), stars: "★".repeat(res.stars) + "☆".repeat(3 - res.stars) })));
      for (const o of a.scenario.objectives) {
        const v = S.value(o);
        const r = el("div", { class: "bar" });
        const track = el("span", { class: "track" });
        const fill = el("span", { class: "fill" });
        fill.style.width = `${Math.min(100, o.target ? (v / o.target) * 100 : 100)}%`;
        track.append(fill);
        r.append(el("span", { class: "lbl" }, this.goalText(o)), track, el("span", { class: "val" }, `${v.toLocaleString()}${PCT.has(o.type) ? "%" : ""}`));
        now.append(r);
      }
      const stop = el("button", {}, t("sc.abandon"));
      stop.addEventListener("click", () => {
        S.abandon();
        this.render();
      });
      now.append(stop);
    }
    if (this.status) now.append(el("div", { class: "note", role: "status" }, this.status));

    // Scenario pack 2 and the Journeys campaign (phase 5, AB).
    const jr = section("sc.journeys");
    jr.id = "sc-journeys";
    jr.append(el("div", { class: "note" }, t("sc.journeysNote")));
    const J = readJourneys();
    JOURNEYS.forEach((key, i) => {
      const sc = PACK2_SCENARIOS.find((x) => x.key === key)!;
      const r = el("div", { class: "bp-row" });
      r.dataset.chapter = key;
      const st = J.stars[key] ?? 0;
      const state = i < J.done ? `${"★".repeat(st)}${"☆".repeat(3 - st)}` : i === J.done ? t("sc.next") : t("sc.locked");
      r.append(el("div", { class: "who" }, `${i + 1}. ${scenarioName(sc)} · ${state}`), el("div", { class: "dim" }, `${scenarioDesc(sc)} · ${sc.objectives.map((o) => this.goalText(o)).join(" · ")}`));
      for (const line of this.rulesText(sc)) r.append(el("div", { class: "dim" }, line));
      if (J.best[key]) r.append(el("div", { class: "dim" }, t("sc.best", { score: J.best[key].toLocaleString() })));
      const row = el("div", { class: "row wrap" });
      if (i <= J.done) {
        const go = el("button", {}, t("sc.start"));
        go.addEventListener("click", () => void this.start(sc));
        row.append(go);
      }
      if (i === J.done && (J.losses[key] ?? 0) >= 2) {
        const skip = el("button", {}, t("sc.skip"));
        skip.addEventListener("click", () => {
          journeysResult(key, false, 0, 0, true);
          this.render();
        });
        row.append(skip);
      }
      r.append(row);
      jr.append(r);
    });
    if (J.done >= JOURNEYS.length) jr.append(el("div", { class: "wish" }, t("sc.journeysDone")));

    const ex = section("sc.examples");
    for (const sc of SAMPLE_SCENARIOS) {
      const r = el("div", { class: "bp-row" });
      r.append(el("div", { class: "who" }, scenarioName(sc)), el("div", { class: "dim" }, `${scenarioDesc(sc)} · ${sc.objectives.map((o) => this.goalText(o)).join(" · ")}`));
      const row = el("div", { class: "row wrap" });
      const go = el("button", {}, t("sc.start"));
      go.addEventListener("click", () => void this.start(sc));
      const edit = el("button", {}, t("sc.edit"));
      edit.addEventListener("click", () => {
        this.draft = JSON.parse(JSON.stringify(sc));
        this.render();
      });
      row.append(go, edit);
      r.append(row);
      ex.append(r);
    }

    const ed = section("sc.editor");
    const d = this.draft;
    const field = (label: string, input: HTMLElement) => {
      const l = el("label", { class: "kv" });
      l.append(el("span", {}, label), input);
      ed.append(l);
    };
    const name = el("input", { type: "text", maxlength: "60", value: d.name, id: "sc-name" }) as HTMLInputElement;
    name.addEventListener("change", () => (d.name = name.value.slice(0, 60)));
    field(t("sc.name"), name);
    const desc = el("textarea", { maxlength: "400", rows: "2", id: "sc-desc" }) as HTMLTextAreaElement;
    desc.value = d.description;
    desc.addEventListener("change", () => (d.description = desc.value.slice(0, 400)));
    field(t("sc.description"), desc);
    const days = el("input", { type: "number", min: "0", max: "3650", value: String(d.days) }) as HTMLInputElement;
    days.addEventListener("change", () => (d.days = Math.max(0, Math.min(3650, Math.floor(Number(days.value) || 0)))));
    field(t("sc.days"), days);
    const money = el("input", { type: "number", min: "0", max: "1000000000", value: d.startMoney === undefined ? "" : String(d.startMoney), placeholder: t("sc.keepMoney") }) as HTMLInputElement;
    money.addEventListener("change", () => (d.startMoney = money.value === "" ? undefined : Math.max(0, Math.min(1e9, Math.floor(Number(money.value) || 0)))));
    field(t("sc.money"), money);
    d.objectives.forEach((o, i) => {
      const r = el("div", { class: "row wrap goal" });
      const type = el("select", { "aria-label": t("sc.goalType", { n: i + 1 }) }) as HTMLSelectElement;
      for (const ty of OBJECTIVE_TYPES) type.append(el("option", { value: ty }, t(`sc.type.${ty}` as StringKey)));
      type.value = o.type;
      type.addEventListener("change", () => {
        o.type = type.value as ObjectiveType;
        if (o.type === "kind") o.kind ??= "park";
        if (o.type === "coverage") o.service ??= "parks";
        if (PCT.has(o.type)) o.target = Math.min(o.target, 100);
        this.render();
      });
      r.append(type);
      if (o.type === "kind") {
        const k = el("select", { "aria-label": t("kit.kind") }) as HTMLSelectElement;
        for (const kind of BUILDING_KINDS) if (kind !== "myhouse") k.append(el("option", { value: kind }, kindName(kind)));
        k.value = o.kind ?? "park";
        k.addEventListener("change", () => (o.kind = k.value as BuildingKind));
        r.append(k);
      }
      if (o.type === "coverage") {
        const sv = el("select", { "aria-label": t("sc.type.coverage") }) as HTMLSelectElement;
        for (const s of SERVICE_TYPES) sv.append(el("option", { value: s }, t(`svc.${s}` as StringKey)));
        sv.value = o.service ?? "parks";
        sv.addEventListener("change", () => (o.service = sv.value as ServiceType));
        r.append(sv);
      }
      const target = el("input", { type: "number", min: "0", max: PCT.has(o.type) ? "100" : "1000000000", value: String(o.target), "aria-label": t("sc.target") }) as HTMLInputElement;
      target.addEventListener("change", () => (o.target = Math.max(0, Math.min(PCT.has(o.type) ? 100 : 1e9, Math.floor(Number(target.value) || 0)))));
      r.append(target);
      const del = el("button", { class: "danger" }, icon("✕"));
      del.setAttribute("aria-label", t("bp.delete"));
      del.disabled = d.objectives.length <= 1;
      del.addEventListener("click", () => {
        d.objectives.splice(i, 1);
        this.render();
      });
      r.append(del);
      ed.append(r);
    });
    const add = el("button", { id: "sc-add" }, t("sc.addGoal"));
    add.disabled = d.objectives.length >= 10;
    add.addEventListener("click", () => {
      d.objectives.push({ type: "buildings", target: 100 });
      this.render();
    });
    const inc = el("label", { class: "check" });
    const incBox = el("input", { type: "checkbox" }) as HTMLInputElement;
    incBox.checked = this.includeCity;
    incBox.addEventListener("change", () => (this.includeCity = incBox.checked));
    inc.append(incBox, el("span", {}, t("sc.includeCity")));
    ed.append(add, inc);
    this.renderFormat2(ed, d);

    const build = (): Scenario | null => {
      const sc: Scenario = { ...d, name: d.name || t("sc.untitled"), objectives: d.objectives.map((o) => ({ ...o })) };
      if (this.includeCity) sc.city = g.exportText();
      else delete sc.city;
      // Format 2 when anything needs it (phase 5, AE), so every goal type in the list can be used.
      sc.v = needsFormat2(sc) ? 2 : 1;
      const r = parseScenario(sc);
      if (!r.ok) {
        this.status = r.problem ? describeProblem(explainError(`${r.problem.path}: ${r.problem.reason}`)) : translateMessage(r.message);
        this.render();
        return null;
      }
      return r.scenario;
    };
    const row = el("div", { class: "row wrap" });
    const startBtn = el("button", { id: "sc-start" }, t("sc.startMine"));
    startBtn.addEventListener("click", () => {
      const sc = build();
      if (sc) void this.start(sc);
    });
    const exp = el("button", { id: "sc-export" }, t("sc.export"));
    exp.addEventListener("click", () => {
      const sc = build();
      if (!sc) return;
      const blob = new Blob([JSON.stringify(sc)], { type: "application/json" });
      const safe = (sc.name || "scenario").replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 40);
      const link = el("a", { href: URL.createObjectURL(blob), download: `${safe}.scenario.json` });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    });
    const file = el("input", { type: "file", accept: ".json,application/json", "aria-label": t("sc.import") }) as HTMLInputElement;
    file.style.display = "none";
    file.addEventListener("change", async () => {
      const f = file.files?.[0];
      file.value = "";
      if (!f) return;
      if (f.size > 6_000_000) {
        this.status = translateMessage("That scenario file is too large.");
        return this.render();
      }
      const r = parseScenario(await f.text());
      if (!r.ok) {
        this.status = translateMessage(r.message);
        return this.render();
      }
      if (r.scenario.city && !(await confirmBox(t("sc.replaceCity"), t("sc.start")))) {
        this.draft = { ...r.scenario, city: undefined };
        return this.render();
      }
      this.draft = { ...r.scenario, city: undefined };
      void this.start(r.scenario);
    });
    const imp = el("button", { id: "sc-import" }, t("sc.import"));
    imp.addEventListener("click", () => file.click());
    const share = el("button", { id: "sc-share" }, t("share.make"));
    share.addEventListener("click", async () => {
      const sc = build();
      if (!sc) return;
      ed.append(codeBox(await encodeShare("scenario", sc)));
    });
    row.append(startBtn, exp, imp, share, file);
    const paste = pasteBox(async (code) => {
      const d = await decodeShare(code);
      if (!d.ok || d.kind !== "scenario") {
        this.status = d.ok ? t("share.wrongKind") : translateMessage(d.message);
        return this.render();
      }
      const r = parseScenario(d.data);
      if (!r.ok) {
        this.status = translateMessage(r.message);
        return this.render();
      }
      this.draft = { ...r.scenario, city: undefined };
      this.status = t("share.loadedDraft");
      this.render();
    }, "sc-paste");
    ed.append(row, paste, el("div", { class: "note" }, t("sc.note")));
  }

  /** Format 2 options (phase 5, AE): a map of its own, how the town starts, rules, and a score bonus. */
  private renderFormat2(ed: HTMLElement, d: Scenario): void {
    const box = el("fieldset", { id: "sc-v2", class: "box" });
    box.style.cssText = "min-width:0;max-width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,0.15);border-radius:6px;padding:6px 10px";
    box.append(el("legend", {}, t("sc.v2.title")), el("div", { class: "dim", id: "sc-format" }, t("sc.v2.format", { v: needsFormat2(d) ? 2 : 1 })));
    const line = (label: string, ...inputs: HTMLElement[]) => {
      const l = el("div", { class: "row wrap" });
      const lab = el("span", { class: "grow" }, label);
      // The first control is named by the line's words.
      const first = inputs[0];
      if (first && !first.getAttribute("aria-label")) first.setAttribute("aria-label", label);
      for (const i of inputs) i.style.maxWidth = "100%";
      l.append(lab, ...inputs);
      box.append(l);
    };
    const num = (id: string, value: number | undefined, min: number, max: number, placeholder: string, set: (n: number | undefined) => void) => {
      const i = el("input", { type: "number", id, min: String(min), max: String(max), value: value === undefined ? "" : String(value), placeholder }) as HTMLInputElement;
      i.addEventListener("change", () => { set(i.value === "" ? undefined : Math.max(min, Math.min(max, Math.round(Number(i.value) || 0)))); this.render(); });
      return i;
    };
    // A map of its own.
    const own = el("input", { type: "checkbox", id: "sc-ownmap" }) as HTMLInputElement;
    own.checked = !!d.map;
    own.addEventListener("change", () => { d.map = own.checked ? { style: "mainland", size: 256, seed: Math.floor(Math.random() * 100000) } : undefined; this.render(); });
    line(t("sc.v2.ownMap"), own);
    if (d.map) {
      const m = d.map;
      const style = el("select", { id: "sc-map-style" }) as HTMLSelectElement;
      for (const s of MAP_STYLES) style.append(el("option", { value: s }, t(`gen.mapStyle.${s}` as StringKey)));
      style.value = m.style;
      style.addEventListener("change", () => (m.style = style.value as MapStyle));
      const size = el("select", { id: "sc-map-size" }) as HTMLSelectElement;
      for (const s of MAP_SIZES) size.append(el("option", { value: String(s) }, `${s} × ${s}`));
      size.value = String(m.size);
      size.addEventListener("change", () => (m.size = Number(size.value)));
      line(t("sc.v2.map"), style, size, num("sc-map-seed", m.seed, 0, 2147483647, "", (n) => (m.seed = n ?? 0)));
    }
    // How the town starts.
    const setup = el("select", { id: "sc-setup" }) as HTMLSelectElement;
    setup.append(el("option", { value: "" }, t("sc.v2.asItIs")));
    for (const s of SETUPS) setup.append(el("option", { value: s }, t(`sc.setup.${s}` as StringKey)));
    setup.value = d.setup ?? "";
    setup.addEventListener("change", () => { d.setup = (setup.value || undefined) as ScenarioSetup | undefined; if (!d.setup || d.setup === "empty") delete d.setupSize; this.render(); });
    line(t("sc.v2.setup"), setup);
    if (d.setup && d.setup !== "empty") line(t("sc.v2.setupSize"), num("sc-setup-size", d.setupSize, 50, 4500, "1500", (n) => (d.setupSize = n)));
    // Rules.
    // Rules live on the draft only while one is set (an empty rules object would make the file format 2).
    const C = () => (d.constraints ??= {});
    const c = d.constraints ?? {};
    const tidy = () => { const x = d.constraints; if (!x) return; if (!x.banned?.length) delete x.banned; if (!Object.keys(x).length) delete d.constraints; };
    const ban = el("select", { id: "sc-ban-add", "aria-label": t("sc.v2.ban") }) as HTMLSelectElement;
    ban.append(el("option", { value: "" }, t("sc.v2.ban")));
    for (const k of BUILDING_KINDS) if (k !== "myhouse" && !c.banned?.includes(k)) ban.append(el("option", { value: k }, kindName(k)));
    ban.addEventListener("change", () => { if (ban.value) (C().banned ??= []).push(ban.value as BuildingKind); tidy(); this.render(); });
    const chips = el("span", { id: "sc-banned" });
    for (const k of c.banned ?? []) {
      const chip = el("button", { class: "chip", "aria-label": t("sc.v2.unban", { kind: kindName(k) }) }, `${kindName(k)} ✕`);
      chip.addEventListener("click", () => { C().banned = (C().banned ?? []).filter((x) => x !== k); tidy(); this.render(); });
      chips.append(chip);
    }
    line(t("sc.v2.banned"), ban, chips);
    line(t("sc.v2.maxRoads"), num("sc-maxroads", c.maxRoads, 10, 100000, t("sc.v2.noLimit"), (n) => { if (n === undefined) delete C().maxRoads; else C().maxRoads = n; tidy(); }));
    line(t("sc.v2.maxTax"), num("sc-maxtax", c.maxTax, 0, 20, t("sc.v2.noLimit"), (n) => { if (n === undefined) delete C().maxTax; else C().maxTax = n; tidy(); }));
    // Score bonus.
    const bt = el("select", { id: "sc-bonus-type" }) as HTMLSelectElement;
    bt.append(el("option", { value: "" }, t("sc.v2.noBonus")));
    for (const ty of OBJECTIVE_TYPES) if (ty !== "kind") bt.append(el("option", { value: ty }, t(`sc.type.${ty}` as StringKey)));
    bt.value = d.bonus?.type ?? "";
    bt.addEventListener("change", () => { d.bonus = bt.value ? { type: bt.value as ObjectiveType, weight: d.bonus?.weight ?? 100, ...(bt.value === "coverage" ? { service: "parks" as ServiceType } : {}) } : undefined; this.render(); });
    const inputs: HTMLElement[] = [bt];
    if (d.bonus) {
      const b = d.bonus;
      if (b.type === "coverage") {
        const sv = el("select", { id: "sc-bonus-service" }) as HTMLSelectElement;
        for (const s of SERVICE_TYPES) sv.append(el("option", { value: s }, t(`svc.${s}` as StringKey)));
        sv.value = b.service ?? "parks";
        sv.addEventListener("change", () => (b.service = sv.value as ServiceType));
        inputs.push(sv);
      }
      inputs.push(num("sc-bonus-weight", b.weight, 0, 1000, "100", (n) => (b.weight = n ?? 0)));
    }
    line(t("sc.v2.bonus"), ...inputs);
    box.append(el("div", { class: "note" }, t("sc.v2.note")));
    ed.append(box);
  }
}
