// The file checker's words (phase 5, AE): one sentence per problem, in the player's language, and a panel that
// checks pasted text or an opened file (pack, scenario, blueprint or district kit, campaign). It only reads.
import { checkText, type CheckReport, type Problem } from "../game/validator";
import { el } from "./hud";
import { t, type StringKey } from "./i18n";

/** "Line 12 · items[3].price: must be a whole number from 1 to 100000 (it is 0)." */
export function describeProblem(p: Problem): string {
  const where = [p.line ? t("check.line", { n: p.line }) : "", p.path ? p.path : ""].filter(Boolean).join(" · ");
  const key = `check.r.${p.code}` as StringKey;
  let why = t(key, p.vars);
  if (why === key) why = t("check.r.other", { a: p.code });
  // The value goes inside the sentence: "… 1 to 100000 (it is 0)."
  if (p.value !== undefined) {
    const end = /[.。]$/.exec(why)?.[0] ?? "";
    const v = t("check.value", { v: p.value });
    why = `${why.slice(0, why.length - end.length)}${v.startsWith("（") ? "" : " "}${v}${end}`;
  }
  return `${where ? where + ": " : ""}${why}`;
}

/** A checker: paste or open a file, see whether it would load and what exactly is wrong. */
export function checkerPanel(idPrefix = "check"): HTMLElement {
  const sec = el("section", { id: `${idPrefix}-panel` });
  sec.append(el("div", { class: "note" }, t("check.note")));
  const ta = el("textarea", { rows: "8", id: `${idPrefix}-text`, "aria-label": t("check.paste"), placeholder: t("check.paste"), spellcheck: "false" }) as HTMLTextAreaElement;
  const out = el("div", { id: `${idPrefix}-result`, role: "status", "aria-live": "polite" });
  const run = () => show(out, checkText(ta.value));
  const go = el("button", { id: `${idPrefix}-run` }, t("check.run"));
  go.addEventListener("click", run);
  const file = el("input", { type: "file", accept: ".json,application/json", id: `${idPrefix}-file`, "aria-label": t("check.open") }) as HTMLInputElement;
  file.style.display = "none";
  file.addEventListener("change", async () => {
    const f = file.files?.[0];
    file.value = "";
    if (!f) return;
    ta.value = f.size > 6_000_000 ? "" : await f.text();
    if (f.size > 6_000_000) show(out, { kind: null, ok: false, problems: [{ path: "", code: "tooBig", vars: { a: "6000000" } }], summary: {} });
    else run();
  });
  const open = el("button", { id: `${idPrefix}-open` }, t("check.open"));
  open.addEventListener("click", () => file.click());
  const row = el("div", { class: "row wrap" });
  row.append(go, open, file);
  sec.append(ta, row, out);
  return sec;
}

function show(out: HTMLElement, r: CheckReport): void {
  out.replaceChildren();
  const kind = r.kind ? t(`check.kind.${r.kind}` as StringKey) : t("check.kind.unknown");
  const errors = r.problems.filter((p) => !p.warning), warnings = r.problems.filter((p) => p.warning);
  out.append(el("div", { class: r.ok ? "note good" : "note bad", id: "check-verdict" }, r.ok ? t("check.ok", { kind }) : t("check.bad", { kind, n: errors.length })));
  if (r.ok) {
    const parts = Object.entries(r.summary).map(([k, v]) => `${t(`check.s.${k}` as StringKey)}: ${v}`);
    out.append(el("div", { class: "dim", id: "check-summary" }, parts.join(" · ")));
  }
  if (errors.length) {
    const ul = el("ul", { class: "news", id: "check-errors" });
    for (const p of errors) ul.append(el("li", {}, describeProblem(p)));
    out.append(ul);
  }
  if (warnings.length) {
    out.append(el("div", { class: "dim" }, t("check.warnings")));
    const ul = el("ul", { class: "news", id: "check-warnings" });
    for (const p of warnings) ul.append(el("li", {}, describeProblem(p)));
    out.append(ul);
  }
  out.append(el("div", { class: "dim" }, t("check.safe")));
}
