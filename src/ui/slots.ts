// Save slots and recovery section of the Settings sheet (phase 3, I): three manual slots next to the autosave,
// each showing the day, buildings and when it was saved; load asks first. A damaged save that was set aside
// at start-up can be downloaded for a bug report.
import { DAMAGED_KEY, SLOT_KEYS } from "../game/config";
import type { Game } from "../game/game";
import { el } from "./hud";
import { t, translateMessage } from "./i18n";
import { confirmBox } from "./modal";

function summary(text: string | null): { day: number; buildings: number; map: number } | null {
  if (!text) return null;
  try {
    const d = JSON.parse(text);
    return { day: Math.floor(Number(d.day) || 0) + 1, buildings: Number.isInteger(d.count) ? d.count : Array.isArray(d.buildings) ? d.buildings.length : 0, map: Number(d.seed) || 0 };
  } catch {
    return null;
  }
}

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};

export function slotsSection(game: Game, getView: () => unknown, onLoaded: (view: unknown) => void): () => HTMLElement {
  let status = "";
  const build = (): HTMLElement => {
    const sec = el("section", { id: "slots" });
    sec.append(el("h2", {}, t("slot.title")));
    SLOT_KEYS.forEach((key, i) => {
      const text = read(key);
      const info = summary(text);
      const when = Number(read(`${key}.time`)) || 0;
      const row = el("div", { class: "bp-row" });
      row.append(el("div", { class: "who" }, t("slot.name", { n: i + 1 })));
      row.append(el("div", { class: "dim" }, info ? t("slot.info", { day: info.day, buildings: info.buildings.toLocaleString(), when: when ? new Date(when).toLocaleString() : "—" }) + (info.map !== game.city.seed ? " · " + t("slot.otherMap") : "") : t("slot.empty")));
      const r = el("div", { class: "row wrap" });
      const save = el("button", { class: "slot-save" }, t("slot.save"));
      save.addEventListener("click", async () => {
        if (info && !(await confirmBox(t("slot.overwrite", { n: i + 1 }), t("slot.save")))) return;
        try {
          localStorage.setItem(key, game.exportText(getView()));
          localStorage.setItem(`${key}.time`, String(Date.now()));
          status = t("slot.saved", { n: i + 1 });
        } catch {
          status = translateMessage("Could not save: the browser refused (storage full or blocked).");
        }
        refresh();
      });
      const load = el("button", { class: "slot-load" }, t("slot.load"));
      load.disabled = !info || info.map !== game.city.seed;
      load.addEventListener("click", async () => {
        if (!text || !(await confirmBox(t("slot.loadAsk", { n: i + 1 }), t("slot.load")))) return;
        const res = game.importText(text);
        status = translateMessage(res.message);
        if (res.ok) onLoaded(res.view);
        refresh();
      });
      const del = el("button", { class: "danger" }, t("bp.delete"));
      del.disabled = !info;
      del.addEventListener("click", async () => {
        if (!(await confirmBox(t("slot.deleteAsk", { n: i + 1 }), t("bp.delete")))) return;
        try {
          localStorage.removeItem(key);
          localStorage.removeItem(`${key}.time`);
        } catch {
          // Nothing to do.
        }
        refresh();
      });
      r.append(save, load, del);
      row.append(r);
      sec.append(row);
    });
    const damaged = read(DAMAGED_KEY);
    if (damaged) {
      const dl = el("button", { id: "damaged-download" }, t("slot.damaged"));
      dl.addEventListener("click", () => {
        const a = el("a", { href: URL.createObjectURL(new Blob([damaged], { type: "application/json" })), download: "tiny-city-damaged-save.json" });
        document.body.append(a);
        a.click();
        a.remove();
      });
      sec.append(dl);
    }
    if (status) sec.append(el("div", { class: "note", role: "status" }, status));
    sec.append(el("div", { class: "note" }, t("slot.note")));
    return sec;
  };
  let current: HTMLElement | null = null;
  const refresh = () => {
    if (current?.parentElement) {
      const next = build();
      current.replaceWith(next);
      current = next;
    }
  };
  return () => (current = build());
}
