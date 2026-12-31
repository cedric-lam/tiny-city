// Small pieces of share interface (phase 3, J): a read-only box with a code and a Copy button, and a box to
// paste a code into. The code is plain text; nothing pasted is run, it is decoded and checked first.
import { el } from "./hud";
import { t } from "./i18n";

export function codeBox(code: string): HTMLElement {
  const wrap = el("div", { class: "share-box" });
  const ta = el("textarea", { readonly: "true", rows: "2", "aria-label": t("share.code") }) as HTMLTextAreaElement;
  ta.value = code;
  const copy = el("button", { class: "share-copy" }, t("share.copy"));
  copy.addEventListener("click", async () => {
    ta.select();
    try {
      await navigator.clipboard.writeText(code);
      copy.textContent = t("share.copied");
    } catch {
      copy.textContent = t("share.selectCopy");
    }
  });
  wrap.append(ta, copy, el("div", { class: "dim" }, t("share.size", { n: code.length.toLocaleString() })));
  return wrap;
}

export function pasteBox(onCode: (code: string) => void, id: string): HTMLElement {
  const wrap = el("div", { class: "share-box" });
  const ta = el("textarea", { rows: "2", id, placeholder: t("share.paste"), "aria-label": t("share.paste") }) as HTMLTextAreaElement;
  const go = el("button", { class: "share-open" }, t("share.open"));
  go.addEventListener("click", () => ta.value.trim() && onCode(ta.value.slice(0, 400_000)));
  wrap.append(ta, go);
  return wrap;
}
