// Phase 4, N3: the new chapters, events, items, recipes, wildlife and radio/news/mail lines are wired up and
// translated (keys built at run time are not covered by the literal-key check in hardening.test.ts).
import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, RECIPES, SPECIES } from "../../src/game/activities";
import { MAP_STYLES } from "../../src/game/terrain";
import { EVENTS, SEASONS, eventsOn } from "../../src/game/calendar";
import { BRAND_NAMES, CAREERS, MARKETS, SECTORS, UPGRADES } from "../../src/game/economy";
import { ARC_ENDINGS, ARC_IDS, CLUB_IDS, DIARY_VARIANTS, HOBBIES } from "../../src/game/folk";
import { ROOM_KINDS } from "../../src/game/homeplan";
import { EXTREMES } from "../../src/game/climate";
import { FESTIVALS, GENRES, TITLE_WORDS } from "../../src/game/culture";
import { CRISIS_CHOICES, QUESTIONS, SECTORS as GOV_SECTORS } from "../../src/game/governance";
import { RANK_CATEGORIES } from "../../src/game/challenge";
import { JOURNAL_KINDS } from "../../src/game/journal";
import { OBJECTIVE_TYPES, PACK2_SCENARIOS } from "../../src/game/scenario";
import { POLICIES } from "../../src/game/sim";

// Node's fs, loaded at run time (the project's type settings are for the browser).
const fsName = "node:fs";
const { readFileSync } = (await import(/* @vite-ignore */ fsName)) as { readFileSync(p: string, enc: string): string };
import { Game } from "../../src/game/game";
import { KIT_IDS } from "../../src/game/kits";
import { ITEMS } from "../../src/game/life";
import { radioLines } from "../../src/game/radio";
import { CHAPTERS } from "../../src/game/story";
import { STRINGS, itemName } from "../../src/ui/i18n";
import { findGrass } from "./helpers";

const has = (k: string) => k in STRINGS;
const LANGS = ["en", "zh-Hant", "ja"] as const;

describe("content (phase 4, N3)", () => {
  it("every dynamic text key exists in all three languages", () => {
    const keys: string[] = [];
    for (const c of CHAPTERS) keys.push(`story.${c.id}.title`, `story.${c.id}.intro`, `story.${c.id}.done`);
    for (const e of EVENTS) keys.push(`event.${e.id}`, `news.event.${e.id}`);
    for (const s of SPECIES) keys.push(`sp.${s}`);
    for (const s of SEASONS) keys.push(`radio.season.${s}`, `mail.season.${s}`);
    for (let i = 0; i < 10; i++) keys.push(`radio.song.${i}`);
    for (let i = 0; i < 6; i++) keys.push(`news.feature.${i}`);
    for (const k of KIT_IDS) keys.push(`kit.${k}`, `kit.${k}.desc`);
    for (const r of Object.keys(RECIPES)) keys.push(`life.make.${r}`);
    // Phase 4, T: careers, sectors, markets, upgrades and brand names.
    for (const c of CAREERS) keys.push(`career.${c}`);
    for (const s of SECTORS) keys.push(`econ.sector.${s}`);
    for (const m of MARKETS) keys.push(`econ.market.${m}`);
    for (const u of Object.keys(UPGRADES)) keys.push(`econ.up.${u}`);
    for (let i = 0; i < BRAND_NAMES; i++) keys.push(`brand.${i}`);
    // Phase 4, U1: memories (every "mem.*" key written in folk.ts), gossip, arcs, clubs, stages, weekdays.
    const folk = readFileSync("src/game/folk.ts", "utf8");
    for (const m of folk.matchAll(/"(mem\.[a-zA-Z]+)"/g)) keys.push(m[1]);
    for (const a of ARC_IDS) {
      keys.push(`mem.arc.${a}`, `arc.${a}.intro`, `arc.${a}.ask`, `arc.${a}.choice.a`, `arc.${a}.choice.b`);
      for (const e of ARC_ENDINGS[a]) keys.push(`arc.${a}.end.${e}`);
    }
    for (const ty of ["dating", "wedding", "baby", "retired", "moved", "grown", "rival", "newcomer", "school", "friends"]) keys.push(`gossip.${ty}`);
    // Phase 5, AC: hobbies and every diary line.
    for (const h of HOBBIES) {
      keys.push(`hobby.${h}`, `diary.retired.${h}`);
      for (let i = 0; i < DIARY_VARIANTS; i++) keys.push(`diary.hobby.${h}.${i}`);
    }
    for (let i = 0; i < DIARY_VARIANTS; i++) keys.push(`diary.weather.rain.${i}`, `diary.weather.snow.${i}`, `diary.friend.${i}`, `diary.teen.${i}`, `diary.adult.${i}`, `diary.elder.${i}`);
    keys.push("diary.club", "diary.ptJob");
    for (const c of CLUB_IDS) keys.push(`club.${c}`);
    for (const s of ["teen", "adult", "elder"]) keys.push(`folk.stage.${s}`);
    for (let i = 0; i < 7; i++) keys.push(`folk.wd.${i}`);
    // Phase 4, U2: rooms and what they do.
    for (const k of ROOM_KINDS) keys.push(`room.${k}`, `room.fx.${k}`);
    // Phase 4, V1: spells, weather, nature notes.
    for (const e of EXTREMES) keys.push(`climate.spell.${e}`, `climate.name.${e}`, `climate.rec.${e}`, `news.extreme.${e}`);
    for (const w of ["clear", "cloudy", "rain", "snow"]) keys.push(`climate.weather.${w}`);
    for (const n of ["blossom", "fireflies", "geese", "leaves", "swans", "quiet"]) keys.push(`climate.note.${n}`, `news.nature.${n}`);
    for (const k of ["wind", "gasplant", "floodwall", "onsen", "reserve", "campsite"]) keys.push(`kind.${k}`);
    // Phase 4, V2: map styles, walk actions, achievements.
    for (const m of MAP_STYLES) keys.push(`gen.mapStyle.${m}`);
    keys.push("act.onsen", "act.camp");
    for (const a of ACHIEVEMENTS) keys.push(`ach.${a.id}`);
    // Phase 4, W: culture, sport, tourism and media.
    for (const k of ["university", "theatre", "cinema", "stadium", "hotel", "ryokan"]) keys.push(`kind.${k}`);
    for (const g of GENRES) keys.push(`genre.${g}`);
    for (let i = 0; i < TITLE_WORDS; i++) keys.push(`title.adj.${i}`, `title.noun.${i}`);
    for (let i = 0; i < 3; i++) keys.push(`league.extra.${i}`);
    for (const f of Object.keys(FESTIVALS)) keys.push(`fest.${f}`, `news.fest.${f}`, `feed.fest.${f}`);
    for (const tp of ["onsen", "food", "views", "transport", "crowds", "stay", "culture"]) keys.push(`review.${tp}.good`, `review.${tp}.bad`);
    for (const w of ["clear", "cloudy", "rain", "snow", ...EXTREMES]) keys.push(`tv.weather.${w}`);
    for (const e of EXTREMES) keys.push(`feed.${e}`, `forecast.${e}`);
    for (const w of ["clear", "cloudy", "rain", "snow"]) keys.push(`feed.weather.${w}`);
    const media = readFileSync("src/game/media.ts", "utf8");
    for (const m of media.matchAll(/"((?:feed|tv)\.[a-zA-Z]+)"/g)) keys.push(m[1]);
    for (const ty of ["wedding", "baby", "dating", "newcomer"]) keys.push(`feed.${ty}`);
    for (const tab of ["paper", "tv", "feed", "forecast"]) keys.push(`media.tab.${tab}`);
    // Phase 4, X: governance and challenges.
    for (const q of QUESTIONS) keys.push(`vote.q.${q}`, `vote.fx.${q}`, `vote.short.${q}`, `news.vote.${q}`, `news.voteYes.${q}`, `news.voteNo.${q}`);
    for (const k of GOV_SECTORS) keys.push(`sector.${k}`);
    for (const c of CRISIS_CHOICES) keys.push(`council.crisis.${c}`, `council.crisis.${c}.fx`);
    for (const e of ["won", "crisis", "sad", "reputation", "time", "gaveUp"]) keys.push(`challenge.end.${e}`);
    for (const r of RANK_CATEGORIES) keys.push(`rank.${r}`);
    for (const st of ["growing", "presented", "accepted", "declined", "done", "failed"]) keys.push(`petition.${st}`);
    // Phase 5, AB: every goal type in the scenario editor, the creator and the score bonus text; pack-2 names.
    for (const ty of OBJECTIVE_TYPES) keys.push(`sc.type.${ty}`, `sc.goal.${ty}`, `creator.obj.${ty}`, ...(ty === "kind" ? [] : [`sc.metric.${ty}`]));
    for (const sc of PACK2_SCENARIOS) keys.push(`scn.${sc.key}.name`, `scn.${sc.key}.desc`);
    for (const st of ["grown", "ageing", "bust"]) keys.push(`sc.setup.${st}`);
    // Phase 5, AA: journal kinds and story names.
    for (const k of JOURNAL_KINDS) keys.push(`journal.kind.${k}`);
    for (const a of ARC_IDS) keys.push(`journal.arcName.${a}`);
    for (const p of POLICIES) {
      keys.push(`pol.${p === "freeBuilding" ? "greenRoofs" : p}`);
      if (p !== "freeBuilding") keys.push(`pol.short.${p}`, `pol.pro.${p}`, `pol.con.${p}`);
    }
    for (const k of keys) {
      expect(has(k), k).toBe(true);
      for (const l of LANGS) expect((STRINGS as Record<string, Record<string, string>>)[k][l], `${k} ${l}`).toBeTruthy();
    }
    expect(CHAPTERS.length).toBe(11);
  });

  it("new items have names in every language; recipes use real items", () => {
    const ids = new Set(ITEMS.map((i) => i.id));
    for (const id of ["tatami", "screen", "aquarium", "bonsai", "records", "ricecooker", "happi", "strawhat", "sneakers", "kimono", "onigiri", "mochi", "ramenbowl", "fan", "vase", "eel", "cricket"]) {
      expect(ids.has(id), id).toBe(true);
      expect(itemName(id, "?")).not.toBe("?");
    }
    for (const [out, r] of Object.entries(RECIPES)) {
      expect(ids.has(out), out).toBe(true);
      for (const need of Object.keys(r.needs)) expect(ids.has(need), `${out} needs ${need}`).toBe(true);
    }
  });

  it("the new festivals fall on their dates", () => {
    // Day of year from 1 January (0): 5 May = 124, 7 July = 187, 16 September = 258.
    expect(eventsOn(124).map((e) => e.id)).toContain("shrineFestival");
    expect(eventsOn(187).map((e) => e.id)).toContain("tanabata");
    expect(eventsOn(258).map((e) => e.id)).toContain("moonViewing");
  });

  it("foxes live by shrines; the radio talks about the night market and the season; seasonal letters arrive", () => {
    const g = new Game();
    g.setDifficulty("sandbox");
    const s = findGrass(g.city, 6, 6);
    expect(g.city.place("shrine", s.x, s.z, 0).ok).toBe(true);
    const n = findGrass(g.city, 5, 4, s.x + 8, s.z);
    expect(g.city.place("nightmarket", n.x, n.z, 0).ok).toBe(true);
    const habitat = (g.activities as unknown as { habitat(x: number, z: number, night: boolean, r: number): string | null }).habitat.bind(g.activities);
    expect(habitat(s.x - 1, s.z + 1, false, 0.1)).toBe("fox");
    const keys = radioLines(g).map((l) => l.key);
    expect(keys.some((k) => k.startsWith("radio.nightmarket."))).toBe(true);
    expect(keys).toContain("radio.shrine");
    expect(keys.some((k) => k.startsWith("radio.season."))).toBe(true);
    g.story.update(1, "spring");
    g.story.update(2, "summer");
    expect(g.story.mail.some((m) => m.key === "mail.season.summer")).toBe(true);
  });
});
