// A dark confirmation box (the browser's own confirm() is bright white).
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
  no.textContent = "Cancel";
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
