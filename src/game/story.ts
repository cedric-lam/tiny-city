// Story and town life (phase 3, H): an eight-chapter campaign, a noticeboard of daily procedural quests,
// collections (district stamps, festival treats), letters from friends as friendships grow, a mail box, and the
// town radio's lines. All text is i18n keys plus values; the UI translates. Saved in `ext.story`.
import { BUILDING_KINDS, type BuildingKind } from "./catalog";
import type { GameSystem } from "./game";
import { hash2 } from "./rng";

/** Numbers the story reads from the rest of the game (wired by Game). */
export type Metric =
  | "population" | "buildings" | "myhouse" | "houseLevel" | "litter" | "photos" | "deliveries" | "harvests" | "caught"
  | "stalls" | "trees" | "wishes" | "stamps" | "terms" | "tourists" | "friends" | `kind:${BuildingKind}`;

export interface Chapter {
  id: string;
  goals: { metric: Metric; target: number }[];
  reward: number;
}

export const CHAPTERS: Chapter[] = [
  { id: "arrival", goals: [{ metric: "myhouse", target: 1 }, { metric: "kind:house", target: 5 }], reward: 1500 },
  { id: "neighbours", goals: [{ metric: "population", target: 200 }, { metric: "kind:park", target: 1 }, { metric: "friends", target: 1 }], reward: 2500 },
  { id: "mainStreet", goals: [{ metric: "kind:cafe", target: 1 }, { metric: "kind:bakery", target: 1 }, { metric: "deliveries", target: 2 }], reward: 3000 },
  { id: "growingUp", goals: [{ metric: "population", target: 1000 }, { metric: "kind:school", target: 1 }, { metric: "kind:busstop", target: 2 }], reward: 5000 },
  { id: "allAboard", goals: [{ metric: "kind:station", target: 1 }, { metric: "stamps", target: 4 }], reward: 6000 },
  { id: "festival", goals: [{ metric: "stalls", target: 3 }, { metric: "photos", target: 5 }], reward: 6000 },
  { id: "waterfront", goals: [{ metric: "kind:pier", target: 2 }, { metric: "kind:harbour", target: 1 }, { metric: "tourists", target: 300 }], reward: 10000 },
  { id: "hometown", goals: [{ metric: "population", target: 10000 }, { metric: "terms", target: 1 }, { metric: "kind:tvtower", target: 1 }], reward: 25000 },
  // Phase 4, N3: three more chapters after the campaign (saves that finished chapter 8 continue here).
  { id: "shrineDay", goals: [{ metric: "kind:shrine", target: 2 }, { metric: "kind:temple", target: 1 }, { metric: "stamps", target: 7 }], reward: 12000 },
  { id: "nightLights", goals: [{ metric: "kind:nightmarket", target: 2 }, { metric: "stalls", target: 8 }, { metric: "tourists", target: 800 }], reward: 15000 },
  { id: "greenCity", goals: [{ metric: "kind:park", target: 12 }, { metric: "trees", target: 40 }, { metric: "population", target: 20000 }], reward: 30000 },
];

export type QuestType = "litter" | "photos" | "deliveries" | "harvests" | "caught" | "trees" | "build";
export interface Quest {
  id: number;
  type: QuestType;
  target: number;
  kind?: BuildingKind;
  /** Metric value when accepted. */
  base: number;
  reward: number;
  from: string;
  day: number;
}

export interface Letter {
  id: number;
  day: number;
  /** i18n key of the letter body; `from` is a resident's name or a key for the town hall. */
  key: string;
  from: string;
  vars: Record<string, string | number>;
  read: boolean;
}

const QUEST_TEMPLATES: { type: QuestType; targets: number[]; reward: number }[] = [
  { type: "litter", targets: [3, 5, 8], reward: 90 },
  { type: "photos", targets: [1, 2, 3], reward: 160 },
  { type: "deliveries", targets: [1, 2], reward: 220 },
  { type: "harvests", targets: [1], reward: 250 },
  { type: "caught", targets: [1, 2, 3], reward: 120 },
  { type: "trees", targets: [3, 6, 10], reward: 60 },
  { type: "build", targets: [1], reward: 0 },
];
const BUILD_WISHES: BuildingKind[] = ["park", "cafe", "bakery", "library", "busstop", "plaza", "bookshop", "temple", "shrine", "nightmarket"];
export const TREAT_SET = ["dango", "kakigori", "takoyaki", "amazake", "candyapple", "sweetpotato"];
export const STAMP_COUNT = 9;
const MAX_ACTIVE = 3;

export class Story implements GameSystem {
  readonly id = "story";
  chapter = 0;
  board: Quest[] = [];
  boardDay = -1;
  active: Quest[] = [];
  questsDone = 0;
  mail: Letter[] = [];
  stamps: number[] = [];
  treats: string[] = [];
  /** Friendship letters already sent: `${residentId}:${threshold}`. */
  arcs: string[] = [];
  private nextId = 1;
  /** Set by Game. */
  read: (m: Metric) => number = () => 0;
  pay: (amount: number, wallet: boolean) => void = () => {};
  residents: () => { id: number; name: string; friendship: number; personality: string }[] = () => [];
  /** Newly finished things for the message bar. */
  private news: { key: string; vars: Record<string, string | number> }[] = [];

  get unread(): number {
    return this.mail.filter((m) => !m.read).length;
  }

  progress(goal: { metric: Metric; target: number }): number {
    return Math.min(goal.target, this.read(goal.metric));
  }

  private send(day: number, key: string, from: string, vars: Record<string, string | number> = {}): void {
    this.mail.push({ id: this.nextId++, day, key, from, vars, read: false });
    if (this.mail.length > 60) this.mail.splice(0, this.mail.length - 60);
  }

  /** Season of the last update, for the town hall's seasonal letter (phase 4, N3). */
  private lastSeason = "";

  update(day: number, season = ""): void {
    if (!this.mail.length && this.chapter === 0) this.send(day, "mail.welcome", "hall");
    if (season && this.lastSeason && season !== this.lastSeason) this.send(day, `mail.season.${season}`, "hall");
    if (season) this.lastSeason = season;
    // Campaign.
    const ch = CHAPTERS[this.chapter];
    if (ch && ch.goals.every((g) => this.read(g.metric) >= g.target)) {
      this.pay(ch.reward, false);
      this.send(day, `story.${ch.id}.done`, "hall", { reward: ch.reward });
      this.news.push({ key: "story.chapterDone", vars: { n: this.chapter + 1 } });
      this.chapter++;
    }
    // Noticeboard: three new quests each morning.
    if (this.boardDay !== day) this.makeBoard(day);
    // Quests finish when their count is reached.
    for (const q of [...this.active]) {
      if (this.questProgress(q) < q.target) continue;
      this.active = this.active.filter((x) => x !== q);
      this.questsDone++;
      this.pay(q.reward, true);
      this.send(day, "mail.thanks", q.from, { reward: q.reward });
      this.news.push({ key: "quest.done", vars: { reward: q.reward } });
    }
    // Relationship arcs: a letter at friendship 20, 50 and 80.
    for (const r of this.residents()) {
      for (const th of [20, 50, 80]) {
        const key = `${r.id}:${th}`;
        if (r.friendship < th || this.arcs.includes(key)) continue;
        this.arcs.push(key);
        // A save from before the story existed: friendships already made get no flood of letters.
        if (!this.seeded) this.send(day, `arc.${r.personality}.${th}`, r.name);
      }
    }
    if (this.arcs.length > 600) this.arcs.splice(0, this.arcs.length - 600);
    this.seeded = false;
  }

  /** True for the first update after loading a save without a story block. */
  private seeded = false;

  questMetric(q: Quest): number {
    if (q.type === "build") return this.read(`kind:${q.kind!}`);
    return this.read(q.type);
  }

  questProgress(q: Quest): number {
    return Math.max(0, this.questMetric(q) - q.base);
  }

  private makeBoard(day: number): void {
    this.boardDay = day;
    const people = this.residents();
    this.board = [];
    const pool = [...QUEST_TEMPLATES];
    for (let k = 0; k < 3; k++) {
      // Three different kinds of job each day.
      const tpl = pool.splice(Math.floor(hash2(day, k, 971) * pool.length), 1)[0];
      const target = tpl.targets[Math.floor(hash2(k, day, 972) * tpl.targets.length)];
      const from = people.length ? people[Math.floor(hash2(day, k, 973) * people.length)].name : "hall";
      const q: Quest = { id: this.nextId++, type: tpl.type, target, base: 0, reward: tpl.reward * target, from, day };
      if (tpl.type === "build") {
        q.kind = BUILD_WISHES[Math.floor(hash2(day, k, 974) * BUILD_WISHES.length)];
        q.reward = 800;
      }
      this.board.push(q);
    }
  }

  accept(id: number): { ok: boolean; message: string } {
    const q = this.board.find((x) => x.id === id);
    if (!q) return { ok: false, message: "That notice has been taken down." };
    if (this.active.length >= MAX_ACTIVE) return { ok: false, message: "You already have three jobs from the noticeboard." };
    this.board = this.board.filter((x) => x !== q);
    q.base = this.questMetric(q);
    this.active.push(q);
    return { ok: true, message: "Noticeboard job accepted." };
  }

  drop(id: number): void {
    this.active = this.active.filter((x) => x.id !== id);
  }

  /** A district stamp (walk mode, first visit). Returns true when it is new. */
  stamp(district: number): boolean {
    if (this.stamps.includes(district) || district < 0 || district >= STAMP_COUNT) return false;
    this.stamps.push(district);
    this.news.push({ key: "stamp.new", vars: { n: this.stamps.length, total: STAMP_COUNT } });
    return true;
  }

  /** A festival treat for the collection (bought at a stall). */
  treat(id: string): void {
    if (!TREAT_SET.includes(id) || this.treats.includes(id)) return;
    this.treats.push(id);
    this.news.push({ key: "treat.new", vars: { n: this.treats.length, total: TREAT_SET.length } });
  }

  markRead(id: number): void {
    const m = this.mail.find((x) => x.id === id);
    if (m) m.read = true;
  }

  takeNews(): { key: string; vars: Record<string, string | number> }[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  save(): unknown {
    return {
      chapter: this.chapter, board: this.board, boardDay: this.boardDay, active: this.active, done: this.questsDone,
      mail: this.mail, stamps: this.stamps, treats: this.treats, arcs: this.arcs, nextId: this.nextId,
    };
  }

  load(data: unknown): void {
    this.reset();
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") {
      this.seeded = true;
      return;
    }
    const n = (v: unknown, lo: number, hi: number, def = lo) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : def);
    const str = (v: unknown, max = 40) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, "").slice(0, max) : "");
    const key = (v: unknown) => (typeof v === "string" && /^[a-zA-Z0-9.]{1,40}$/.test(v) ? v : null);
    this.chapter = n(d.chapter, 0, CHAPTERS.length);
    this.boardDay = n(d.boardDay, -1, 1e7, -1);
    this.questsDone = n(d.done, 0, 1e9);
    this.nextId = n(d.nextId, 1, 1e9, 1);
    const quest = (q: Record<string, unknown>): Quest | null => {
      const t = QUEST_TEMPLATES.find((x) => x.type === q?.type);
      if (!t) return null;
      const kind = q.kind as BuildingKind;
      if (t.type === "build" && !BUILD_WISHES.includes(kind)) return null;
      return { id: n(q.id, 1, 1e9), type: t.type, target: n(q.target, 1, 50), base: n(q.base, 0, 1e9), reward: n(q.reward, 0, 10000), from: str(q.from) || "hall", day: n(q.day, 0, 1e7), ...(t.type === "build" ? { kind } : {}) };
    };
    if (Array.isArray(d.board)) this.board = d.board.slice(0, 3).map((q) => quest(q as Record<string, unknown>)).filter((q): q is Quest => !!q);
    if (Array.isArray(d.active)) this.active = d.active.slice(0, MAX_ACTIVE).map((q) => quest(q as Record<string, unknown>)).filter((q): q is Quest => !!q);
    if (Array.isArray(d.mail)) {
      for (const m of d.mail.slice(-60) as Record<string, unknown>[]) {
        const k = key(m?.key);
        if (!k) continue;
        const vars: Record<string, string | number> = {};
        if (m.vars && typeof m.vars === "object") for (const [a, b] of Object.entries(m.vars as Record<string, unknown>).slice(0, 6)) if (/^\w{1,12}$/.test(a) && (typeof b === "number" || typeof b === "string")) vars[a] = typeof b === "string" ? str(b) : b;
        this.mail.push({ id: n(m.id, 1, 1e9), day: n(m.day, 0, 1e7), key: k, from: str(m.from) || "hall", vars, read: m.read === true });
      }
    }
    if (Array.isArray(d.stamps)) this.stamps = [...new Set(d.stamps.filter((x): x is number => Number.isInteger(x) && x >= 0 && x < STAMP_COUNT))];
    if (Array.isArray(d.treats)) this.treats = [...new Set(d.treats.filter((x): x is string => typeof x === "string" && TREAT_SET.includes(x)))];
    if (Array.isArray(d.arcs)) this.arcs = d.arcs.filter((x): x is string => typeof x === "string" && /^\d+:(20|50|80)$/.test(x)).slice(-600);
  }

  reset(): void {
    this.chapter = 0;
    this.board = [];
    this.boardDay = -1;
    this.active = [];
    this.questsDone = 0;
    this.mail = [];
    this.stamps = [];
    this.treats = [];
    this.arcs = [];
    this.nextId = 1;
    this.news = [];
  }
}

/** Kinds a "build" quest may ask for (for tests and the UI). */
export const QUEST_KINDS = BUILD_WISHES.filter((k) => BUILDING_KINDS.includes(k));
