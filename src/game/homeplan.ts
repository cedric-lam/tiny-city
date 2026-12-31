// Home expansion (phase 4, U2): extra floors, rooms with small bonuses, garden beds, and a monthly home and
// garden contest against neighbours. Bought with the player's own wallet. Floors need a bigger house
// (my-house level 2 for a second floor, 3 for a third). Furniture is placed per floor in the home sheet
// (activities.room entries carry a floor). Pure logic, saved in `ext.homeplan`.
import type { City } from "./city";
import type { GameSystem } from "./game";
import { itemSpec, type Life } from "./life";
import { hash2 } from "./rng";

export type RoomKind = "bedroom" | "kitchen" | "study" | "bath" | "workshop" | "tearoom" | "music";
export const ROOM_KINDS: readonly RoomKind[] = ["bedroom", "kitchen", "study", "bath", "workshop", "tearoom", "music"];
/** Price, comfort points for the contest. The bonuses are applied by the game (see `has`). */
export const ROOMS: Record<RoomKind, { price: number; comfort: number }> = {
  bedroom: { price: 1500, comfort: 3 },
  kitchen: { price: 2500, comfort: 2 },
  study: { price: 3000, comfort: 2 },
  bath: { price: 2000, comfort: 4 },
  workshop: { price: 3500, comfort: 1 },
  tearoom: { price: 3000, comfort: 3 },
  music: { price: 2500, comfort: 4 },
};
export const MAX_FLOORS = 3;
/** Price of floor 2 and floor 3 (floor 1 comes with the house). */
export const FLOOR_PRICES = [0, 6000, 12000];
/** My-house level each floor needs. */
export const FLOOR_LEVELS = [1, 2, 3];
/** Room slots on each floor (the living room on floor 1 is not counted). */
export const ROOM_SLOTS = [2, 3, 3];
export const MAX_BEDS = 3;
export const BED_PRICES = [0, 2000, 4000];
export const CONTEST_EVERY = 28;
/** The contest is held on this day of each 28-day cycle. */
export const CONTEST_DAY = 21;
export const PRIZES = [3000, 1500, 700];
const RESULTS = 5;

export interface ContestResult {
  day: number;
  /** 1 = first. */
  rank: number;
  score: number;
  prize: number;
  winner: string;
  /** Everyone's scores, best first (you are ""). */
  board: { name: string; score: number }[];
}

export interface ScoreParts {
  deco: number;
  rooms: number;
  floors: number;
  garden: number;
  variety: number;
  total: number;
}

type Result = { ok: boolean; message: string };

export class HomePlan implements GameSystem {
  readonly id = "homeplan";
  floors = 1;
  rooms: RoomKind[][] = [[]];
  beds = 1;
  results: ContestResult[] = [];
  wins = 0;
  private lastDay = -1;
  private news: { key: string; vars: Record<string, string | number> }[] = [];
  /** Set by the game: whether the garden has a crop in it now (a little contest bonus). */
  growing: () => boolean = () => false;

  constructor(private city: City, private life: Life) {}

  has(kind: RoomKind): boolean {
    return this.rooms.some((f) => f.includes(kind));
  }

  freeSlots(floor: number): number {
    return floor < this.floors ? ROOM_SLOTS[floor] - this.rooms[floor].length : 0;
  }

  addFloor(): Result {
    if (!this.city.myHouse) return { ok: false, message: "Place your house first." };
    if (this.floors >= MAX_FLOORS) return { ok: false, message: "Your house has all its floors." };
    const need = FLOOR_LEVELS[this.floors];
    if (this.city.myHouseLevel < need) return { ok: false, message: `Expand your house to level ${need} first.` };
    const price = FLOOR_PRICES[this.floors];
    if (this.life.wallet < price) return { ok: false, message: `Not enough in your wallet: that costs ${price}.` };
    this.life.wallet -= price;
    this.floors++;
    this.rooms.push([]);
    return { ok: true, message: `Floor ${this.floors} built.` };
  }

  addRoom(floor: number, kind: RoomKind): Result {
    if (!this.city.myHouse) return { ok: false, message: "Place your house first." };
    if (!ROOM_KINDS.includes(kind) || floor < 0 || floor >= this.floors) return { ok: false, message: "You can't build that there." };
    if (this.freeSlots(floor) <= 0) return { ok: false, message: "That floor is full. Build another floor or remove a room." };
    if (this.has(kind)) return { ok: false, message: "You already have that room." };
    const price = ROOMS[kind].price;
    if (this.life.wallet < price) return { ok: false, message: `Not enough in your wallet: that costs ${price}.` };
    this.life.wallet -= price;
    this.rooms[floor].push(kind);
    return { ok: true, message: "Room added." };
  }

  /** Take a room out (half its price back). */
  removeRoom(floor: number, index: number): Result {
    const list = this.rooms[floor];
    if (!list || !list[index]) return { ok: false, message: "You can't build that there." };
    const kind = list.splice(index, 1)[0];
    const back = Math.round(ROOMS[kind].price / 2);
    this.life.wallet += back;
    return { ok: true, message: `Room taken out: ${back} back.` };
  }

  addBed(): Result {
    if (!this.city.myHouse) return { ok: false, message: "Place your house first." };
    if (this.beds >= MAX_BEDS) return { ok: false, message: "Your garden is as big as it gets." };
    const price = BED_PRICES[this.beds];
    if (this.life.wallet < price) return { ok: false, message: `Not enough in your wallet: that costs ${price}.` };
    this.life.wallet -= price;
    this.beds++;
    return { ok: true, message: "New garden bed dug: each harvest gives more turnips." };
  }

  /** Your entry in the contest now. */
  score(): ScoreParts {
    const deco = this.life.decoration;
    const rooms = this.rooms.flat().reduce((s, k) => s + ROOMS[k].comfort, 0);
    const floors = (this.floors - 1) * 6;
    const garden = this.beds * 4 + (this.growing() ? 3 : 0);
    const variety = new Set(this.life.home.filter((id) => itemSpec(id, this.life.extraItems)?.kind === "furniture")).size;
    return { deco, rooms, floors, garden, variety, total: deco + rooms + floors + garden + variety };
  }

  nextContest(day: number): number {
    const d = ((CONTEST_DAY - (day % CONTEST_EVERY)) % CONTEST_EVERY + CONTEST_EVERY) % CONTEST_EVERY;
    return day + d;
  }

  /** Four neighbours enter too; their homes get better from contest to contest. */
  rivals(day: number): { name: string; score: number }[] {
    const n = Math.floor(day / CONTEST_EVERY);
    const res = [...this.life.residents].sort((a, b) => hash2(a.id, n, 1401) - hash2(b.id, n, 1401)).slice(0, 4);
    return res.map((r, i) => ({ name: r.name, score: Math.round(12 + Math.min(45, n * 3) + hash2(r.id, n, 1402) * 22 + i) }));
  }

  update(day: number): void {
    if (this.lastDay < 0) this.lastDay = day;
    while (this.lastDay < day) {
      this.lastDay++;
      if (this.lastDay % CONTEST_EVERY === CONTEST_DAY) this.contest(this.lastDay);
    }
  }

  contest(day: number): ContestResult | null {
    if (!this.city.myHouse || this.life.residents.length < 4) return null;
    const mine = this.score().total;
    const board = [...this.rivals(day), { name: "", score: mine }].sort((a, b) => b.score - a.score || (a.name === "" ? -1 : b.name === "" ? 1 : 0));
    const rank = board.findIndex((e) => e.name === "") + 1;
    const prize = PRIZES[rank - 1] ?? 0;
    this.life.wallet += prize;
    if (rank === 1) this.wins++;
    const r: ContestResult = { day, rank, score: mine, prize, winner: board[0].name, board };
    this.results.push(r);
    if (this.results.length > RESULTS) this.results.shift();
    this.news.push(rank === 1 ? { key: "news.contestWon", vars: { score: mine, prize } } : { key: prize ? "news.contest" : "news.contestLost", vars: { rank, winner: board[0].name, score: mine, prize } });
    return r;
  }

  takeNews(): { key: string; vars: Record<string, string | number> }[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  save(): unknown {
    return { floors: this.floors, rooms: this.rooms.map((f) => f.slice()), beds: this.beds, results: this.results.map((r) => ({ ...r, board: r.board.map((b) => ({ ...b })) })), wins: this.wins, lastDay: this.lastDay };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : def);
    this.floors = num(d.floors, 1, MAX_FLOORS, 1);
    this.rooms = Array.from({ length: this.floors }, () => [] as RoomKind[]);
    const seen = new Set<RoomKind>();
    if (Array.isArray(d.rooms))
      (d.rooms as unknown[]).slice(0, this.floors).forEach((f, i) => {
        if (!Array.isArray(f)) return;
        for (const k of f) if (ROOM_KINDS.includes(k as RoomKind) && !seen.has(k as RoomKind) && this.rooms[i].length < ROOM_SLOTS[i]) {
          seen.add(k as RoomKind);
          this.rooms[i].push(k as RoomKind);
        }
      });
    this.beds = num(d.beds, 1, MAX_BEDS, 1);
    if (Array.isArray(d.results))
      this.results = (d.results as Record<string, unknown>[]).slice(-RESULTS).filter((r) => r && typeof r === "object").map((r) => ({
        day: num(r.day, 0, 1e7, 0), rank: num(r.rank, 1, 9, 5), score: num(r.score, 0, 1e5, 0), prize: num(r.prize, 0, 1e5, 0),
        winner: typeof r.winner === "string" ? r.winner.slice(0, 40) : "",
        board: Array.isArray(r.board) ? (r.board as Record<string, unknown>[]).slice(0, 6).filter((b) => b && typeof b === "object").map((b) => ({ name: typeof b.name === "string" ? b.name.slice(0, 40) : "", score: num(b.score, 0, 1e5, 0) })) : [],
      }));
    this.wins = num(d.wins, 0, 1e6, 0);
    this.lastDay = num(d.lastDay, -1, 1e7, -1);
  }

  reset(): void {
    this.floors = 1;
    this.rooms = [[]];
    this.beds = 1;
    this.results = [];
    this.wins = 0;
    this.lastDay = -1;
    this.news = [];
  }
}
