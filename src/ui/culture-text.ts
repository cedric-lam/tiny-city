// Text for culture, sport, tourism and media lines (phase 4, W): team codes, invented titles, genres and
// stars, translated at display time so a language switch changes everything.
import { t, type StringKey } from "./i18n";

/** "us", "t<n>" (a neighbouring town's team) or "x<n>" (another team). */
export function teamName(code: string | number): string {
  const c = String(code);
  if (c === "us") return t("league.us");
  if (c[0] === "t") return t("league.townTeam", { town: t(`region.town.${c.slice(1)}` as StringKey) });
  if (c[0] === "x") return t(`league.extra.${c.slice(1)}` as StringKey);
  return c;
}

export function titleOf(adj: number, noun: number): string {
  return t("title.fmt", { adj: t(`title.adj.${adj}` as StringKey), noun: t(`title.noun.${noun}` as StringKey) });
}

export function stars(n: number): string {
  const k = Math.max(0, Math.min(5, Math.round(n)));
  return "★".repeat(k) + "☆".repeat(5 - k);
}

/** Values in a culture or media line, translated. */
export function cultureVars(vars: Record<string, string | number> = {}): Record<string, string | number> {
  const v = { ...vars };
  if (v.team !== undefined) v.team = teamName(v.team);
  if (typeof v.adj === "number" && typeof v.noun === "number") v.title = titleOf(v.adj, v.noun);
  if (typeof v.genre === "string") v.genre = t(`genre.${v.genre}` as StringKey);
  if (typeof v.stars === "number") v.starsText = stars(v.stars);
  return v;
}
