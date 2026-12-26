// Region view (phase 4, R): the city in the middle with its four neighbouring towns around it and their links,
// the flows between them, utilities bought from the region, and the districts (character, heritage,
// gentrification, redevelopment). All text from i18n.
import type { Game } from "../game/game";
import { BUY_CAPACITY, SATELLITE, SIDES, UTILITIES, type Side } from "../game/region";
import { DISTRICTS } from "../game/districts";
import { Tile } from "../game/terrain";
import { el } from "./hud";
import { districtName, onLangChange, t, type StringKey } from "./i18n";

const fmt = (n: number) => Math.round(n).toLocaleString();

export class RegionSheet {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private open = false;
  private timer = 0;

  constructor(private game: Game) {
    this.root = el("div", { id: "region", class: "sheet", role: "dialog" });
    this.root.style.display = "none";
    const head = el("div", { class: "sheet-head" });
    const title = el("h1");
    const close = el("button", { id: "region-close" });
    close.addEventListener("click", () => this.toggle(false));
    head.append(title, close);
    this.body = el("div", { class: "sheet-body" });
    this.root.append(head, this.body);
    document.body.append(this.root);
    const relabel = () => {
      title.textContent = t("region.title");
      close.textContent = t("dash.close");
      this.root.setAttribute("aria-label", t("region.title"));
      if (this.open) this.render();
    };
    relabel();
    onLangChange(relabel);
  }

  toggle(on = !this.open): void {
    this.open = on;
    this.root.style.display = on ? "flex" : "none";
    if (on) {
      this.game.region.computeLinks();
      this.render();
      (this.root.querySelector("#region-close") as HTMLButtonElement | null)?.focus();
    }
  }

  update(dt: number): void {
    if (!this.open) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 3;
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && this.root.contains(active)) return;
    this.render();
  }

  private render(): void {
    const R = this.game.region;
    const b = this.body;
    b.replaceChildren();
    const map = el("section", { id: "region-map" });
    const canvas = el("canvas", { width: "360", height: "300", role: "img", "aria-label": t("region.title") }) as HTMLCanvasElement;
    map.append(canvas, el("div", { class: "note" }, t("region.note")));
    b.append(map);
    this.draw(canvas);

    const towns = el("section", { id: "region-towns" });
    towns.append(el("h2", {}, t("region.title")));
    for (const nb of R.neighbours) {
      const l = R.links[nb.side];
      const kinds = (["road", "rail", "sea", "air"] as const).filter((k) => l[k]).map((k) => t(`region.link.${k}` as StringKey));
      const row = el("div", { class: "ms" });
      row.append(el("b", {}, t("region.town", { town: t(`region.town.${nb.name}` as StringKey), side: t(`region.side.${nb.side}` as StringKey), pop: fmt(nb.population), spec: t(`region.spec.${nb.spec}` as StringKey) }) + (nb.population >= SATELLITE ? ` · ${t("region.satellite")}` : "")));
      row.append(el("div", { class: kinds.length ? "dim" : "bad" }, kinds.length ? t("region.links", { list: kinds.join(", ") }) : t("region.link.none")));
      towns.append(row);
    }
    const f = R.flows;
    towns.append(el("div", { class: "dim", id: "region-flows" }, t("region.flows", { in: fmt(f.commutersIn), out: fmt(f.commutersOut), exp: fmt(f.exports), tour: fmt(f.tourists) })));
    towns.append(el("div", { class: "dim" }, t("region.money", { income: fmt(f.income), fees: fmt(f.fees) })));
    b.append(towns);

    const buy = el("section", { id: "region-buy" });
    buy.append(el("h2", {}, t("region.buy")));
    for (const u of UTILITIES) {
      const lab = el("label", { class: "check" });
      const box = el("input", { type: "checkbox", id: `region-buy-${u}` }) as HTMLInputElement;
      box.checked = R.buying[u];
      box.addEventListener("change", () => {
        R.setBuying(u, box.checked);
        this.render();
      });
      lab.append(box, el("span", {}, t(`region.buy.${u}` as StringKey, { n: fmt(BUY_CAPACITY) })));
      buy.append(lab);
    }
    b.append(buy);

    const dist = el("section", { id: "region-districts" });
    dist.append(el("h2", {}, t("region.districts")), el("div", { class: "note" }, t("region.heritageNote")));
    for (const st of R.districts) {
      const row = el("label", { class: "check" });
      const box = el("input", { type: "checkbox", id: `heritage-${st.id}`, "aria-label": `${t("region.heritage")}: ${districtName(DISTRICTS[st.id].name)}` }) as HTMLInputElement;
      box.checked = st.heritage;
      box.addEventListener("change", () => R.setHeritage(st.id, box.checked));
      const extra = [st.gentrifying ? t("region.gentrifying") : "", st.redeveloped ? t("region.redeveloped", { n: st.redeveloped }) : ""].filter(Boolean).join(" · ");
      row.append(box, el("span", {}, `${t("region.heritage")} · ${t("region.district", { name: districtName(DISTRICTS[st.id].name), character: t(`region.char.${st.character}` as StringKey) })}${extra ? " · " + extra : ""}`));
      dist.append(row);
    }
    b.append(dist);
  }

  /** The map in the middle, neighbours round it, a line per link. */
  private draw(c: HTMLCanvasElement): void {
    const g = c.getContext("2d");
    if (!g) return;
    const R = this.game.region, city = this.game.city;
    const W = c.width, H = c.height, S = 170, ox = (W - S) / 2, oy = (H - S) / 2;
    g.fillStyle = "#0b111c";
    g.fillRect(0, 0, W, H);
    const step = city.size / S;
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const tx = Math.floor(x * step), tz = Math.floor(y * step);
        const i = city.index(tx, tz);
        const tile = city.terrain.tiles[i];
        let col = tile === Tile.Sea || tile === Tile.River ? [46, 96, 150] : tile === Tile.Mountain ? [110, 110, 100] : tile === Tile.Beach ? [200, 190, 140] : [96, 140, 80];
        if (city.roads[i]) col = [60, 60, 66];
        else if (city.occupancy[i] >= 0) col = [220, 206, 180];
        const o = (y * S + x) * 4;
        img.data[o] = col[0];
        img.data[o + 1] = col[1];
        img.data[o + 2] = col[2];
        img.data[o + 3] = 255;
      }
    g.putImageData(img, ox, oy);
    const pos: Record<Side, [number, number]> = { north: [W / 2, oy / 2], south: [W / 2, H - oy / 2], west: [ox / 2, H / 2], east: [W - ox / 2, H / 2] };
    const edge: Record<Side, [number, number]> = { north: [W / 2, oy], south: [W / 2, oy + S], west: [ox, H / 2], east: [ox + S, H / 2] };
    g.font = "12px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const side of SIDES) {
      const nb = R.neighbours.find((n) => n.side === side)!;
      const l = R.links[side];
      const linked = l.road || l.rail || l.sea || l.air;
      g.strokeStyle = l.rail ? "#e6c48a" : l.road ? "#d8dce2" : l.sea ? "#7ab8e8" : l.air ? "#c890f0" : "#3a4658";
      g.lineWidth = linked ? 3 : 1;
      g.setLineDash(linked ? [] : [4, 4]);
      g.beginPath();
      g.moveTo(...edge[side]);
      g.lineTo(...pos[side]);
      g.stroke();
      g.setLineDash([]);
      const [px, py] = pos[side];
      g.fillStyle = nb.population >= SATELLITE ? "#3a5070" : "#1a2434";
      g.fillRect(px - 45, py - 15, 90, 30);
      g.fillStyle = "#e6edf5";
      g.fillText(t(`region.town.${nb.name}` as StringKey), px, py - 5);
      g.fillStyle = "#9aa8ba";
      g.fillText(fmt(nb.population), px, py + 8);
    }
  }
}
