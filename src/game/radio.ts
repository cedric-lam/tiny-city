// Town radio (phase 3, H): what the presenter talks about, from the state of the city. Pure: the UI shows
// one line at a time and translates the keys.
import { eventsOn } from "./calendar";
import type { Game } from "./game";

export interface RadioLine {
  key: string;
  vars?: Record<string, string | number>;
}

export function radioLines(g: Game): RadioLine[] {
  const c = g.clock;
  const out: RadioLine[] = [];
  const part = c.hour < 5 ? "night" : c.hour < 11 ? "morning" : c.hour < 17 ? "afternoon" : c.hour < 21 ? "evening" : "night";
  out.push({ key: `radio.hello.${part}`, vars: { time: c.label() } });
  out.push({ key: `radio.weather.${g.calendar.weather(c.day, c.dayOfYear)}` });
  // A line from an installed pack (phase 4, Y1), different every hour.
  const extra = g.creator.radio;
  if (extra.length) out.push({ key: "radio.custom", vars: { text: extra[(c.day * 24 + Math.floor(c.hour)) % extra.length] } });
  for (const e of eventsOn(c.dayOfYear)) out.push({ key: "radio.event", vars: { event: e.id } });
  const jam = g.traffic.congestion();
  out.push({ key: jam > 0.15 ? "radio.traffic.busy" : jam > 0.05 ? "radio.traffic.some" : "radio.traffic.clear" });
  for (const t of g.civics.troubles) out.push({ key: `radio.trouble.${t.kind}`, vars: { place: g.city.districtName(Math.floor(t.x), Math.floor(t.z)) } });
  const days = g.civics.nextElection - c.day;
  if (days <= 7 && g.city.buildings.size >= 20) out.push({ key: "radio.election", vars: { days, pct: Math.round(g.civics.voteShare(c.day) * 100) } });
  if (g.civics.tourists > 50) out.push({ key: "radio.tourists", vars: { n: g.civics.tourists } });
  if (g.story.board.length) out.push({ key: "radio.board", vars: { n: g.story.board.length } });
  const wish = g.life.residents.find((r) => r.request);
  if (wish) out.push({ key: "radio.wish", vars: { name: wish.name } });
  // Phase 4, N3: the night market, shrines and the season.
  const kinds = new Set([...g.city.buildings.values()].map((b) => b.kind));
  if (kinds.has("nightmarket")) out.push({ key: c.hour >= 15 && c.hour < 17 ? "radio.nightmarket.soon" : c.hour >= 17 ? "radio.nightmarket.open" : "radio.nightmarket.tonight" });
  const shrine = [...g.city.buildings.values()].find((b) => b.kind === "shrine");
  if (shrine) out.push({ key: "radio.shrine", vars: { place: g.city.districtName(shrine.x, shrine.z) } });
  out.push({ key: `radio.season.${g.calendar.season(c.dayOfYear)}` });
  // Phase 5, AD: the blossom weeks and the rainy season.
  const look = g.calendar.current;
  if (look.blossom > 0.5) out.push({ key: "radio.blossom" });
  if (look.tsuyu > 0.5) out.push({ key: "radio.tsuyu" });
  out.push({ key: `radio.song.${c.day % 10}` });
  return out;
}
