// Scenarios sheet (phase 3, E3): the active scenario's goals and days left, examples to start, an editor for
// your own (name, description, days, starting money, up to 10 goals, optionally this city as the start), and
// scenario files to export and import. Files are validated by parseScenario before anything uses them.
import { BUILDING_KINDS, type BuildingKind, type ServiceType } from "../game/catalog";
import type { Game } from "../game/game";
import { OBJECTIVE_TYPES, SAMPLE_SCENARIOS, SCENARIO_FORMAT, SERVICE_TYPES, parseScenario, type Objective, type ObjectiveType, type Scenario } from "../game/scenario";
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

const PCT = new Set<ObjectiveType>(["happiness", "coverage", "landValue"]);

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

  private start(sc: Scenario): void {
    const r = this.game.startScenario(sc);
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

    const ex = section("sc.examples");
    for (const sc of SAMPLE_SCENARIOS) {
      const r = el("div", { class: "bp-row" });
      r.append(el("div", { class: "who" }, scenarioName(sc)), el("div", { class: "dim" }, `${scenarioDesc(sc)} · ${sc.objectives.map((o) => this.goalText(o)).join(" · ")}`));
      const row = el("div", { class: "row wrap" });
      const go = el("button", {}, t("sc.start"));
      go.addEventListener("click", () => this.start(sc));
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
      const type = el("select") as HTMLSelectElement;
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
        const k = el("select") as HTMLSelectElement;
        for (const kind of BUILDING_KINDS) if (kind !== "myhouse") k.append(el("option", { value: kind }, kindName(kind)));
        k.value = o.kind ?? "park";
        k.addEventListener("change", () => (o.kind = k.value as BuildingKind));
        r.append(k);
      }
      if (o.type === "coverage") {
        const sv = el("select") as HTMLSelectElement;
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

    const build = (): Scenario | null => {
      const sc: Scenario = { ...d, name: d.name || t("sc.untitled"), objectives: d.objectives.map((o) => ({ ...o })) };
      if (this.includeCity) sc.city = g.exportText();
      else delete sc.city;
      const r = parseScenario(sc);
      if (!r.ok) {
        this.status = translateMessage(r.message);
        this.render();
        return null;
      }
      return r.scenario;
    };
    const row = el("div", { class: "row wrap" });
    const startBtn = el("button", { id: "sc-start" }, t("sc.startMine"));
    startBtn.addEventListener("click", () => {
      const sc = build();
      if (sc) this.start(sc);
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
      this.start(r.scenario);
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
}
