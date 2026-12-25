// A dark confirmation box (the browser's own confirm() is bright white), and a choice box (phase 4, M).
import { t } from "./i18n";

export function confirmBox(text: string, yes: string): Promise<boolean> {
  let modal = document.getElementById("modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "modal";
    document.body.append(modal);
  }
  const box = document.createElement("div");
  box.className = "box";
  const p = document.createElement("div");
  p.textContent = text;
  const actions = document.createElement("div");
  actions.className = "actions";
  const no = document.createElement("button");
  no.textContent = t("modal.cancel");
  const ok = document.createElement("button");
  ok.textContent = yes;
  ok.className = "danger";
  actions.append(no, ok);
  box.append(p, actions);
  modal.replaceChildren(box);
  modal.style.display = "flex";
  const m = modal;
  return new Promise((resolve) => {
    const done = (v: boolean) => {
      m.style.display = "none";
      window.removeEventListener("keydown", onKey, true);
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        done(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    no.addEventListener("click", () => done(false));
    ok.addEventListener("click", () => done(true));
    no.focus();
  });
}

export interface Choice<T extends string> {
  value: T;
  label: string;
  desc: string;
}

/** A box with a short text, one choice from a list (radio buttons with a line each) and Cancel / OK. */
export function chooseBox<T extends string>(title: string, text: string, choices: Choice<T>[], current: T, yes: string): Promise<T | null> {
  let modal = document.getElementById("modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "modal";
    document.body.append(modal);
  }
  const box = document.createElement("div");
  box.className = "box";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", title);
  const h = document.createElement("h2");
  h.textContent = title;
  const p = document.createElement("div");
  p.textContent = text;
  const list = document.createElement("div");
  list.className = "choices";
  let picked: T = current;
  for (const c of choices) {
    const lab = document.createElement("label");
    lab.className = "choice";
    const r = document.createElement("input");
    r.type = "radio";
    r.name = "choice";
    r.value = c.value;
    r.id = `choice-${c.value}`;
    r.checked = c.value === current;
    r.addEventListener("change", () => (picked = c.value));
    const txt = document.createElement("span");
    const b = document.createElement("b");
    b.textContent = c.label;
    const d = document.createElement("span");
    d.className = "dim";
    d.textContent = c.desc;
    txt.append(b, document.createElement("br"), d);
    lab.append(r, txt);
    list.append(lab);
  }
  const actions = document.createElement("div");
  actions.className = "actions";
  const no = document.createElement("button");
  no.textContent = t("modal.cancel");
  const ok = document.createElement("button");
  ok.textContent = yes;
  ok.className = "danger";
  ok.id = "choice-ok";
  actions.append(no, ok);
  box.append(h, p, list, actions);
  modal.replaceChildren(box);
  modal.style.display = "flex";
  const m = modal;
  return new Promise((resolve) => {
    const done = (v: T | null) => {
      m.style.display = "none";
      window.removeEventListener("keydown", onKey, true);
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        done(null);
      }
    };
    window.addEventListener("keydown", onKey, true);
    no.addEventListener("click", () => done(null));
    ok.addEventListener("click", () => done(picked));
    (list.querySelector("input:checked") as HTMLInputElement | null)?.focus();
  });
}
