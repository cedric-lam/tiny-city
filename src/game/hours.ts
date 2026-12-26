// Business hours (phase 3, F4). Days count from a Monday (day 0); days 5 and 6 are the weekend.
import type { BuildingKind } from "./catalog";

export interface Hours {
  open: number;
  close: number;
  /** Closed on Saturday and Sunday. */
  weekdays?: boolean;
  /** Closed on this day of the week (0 Monday). */
  closedDay?: number;
}

const ALWAYS: Hours = { open: 0, close: 24 };

export const HOURS: Partial<Record<BuildingKind, Hours>> = {
  office: { open: 9, close: 18, weekdays: true },
  bank: { open: 9, close: 15, weekdays: true },
  shop_clothing: { open: 10, close: 20 },
  shop_furniture: { open: 10, close: 20 },
  shop_appliance: { open: 10, close: 20 },
  bookshop: { open: 10, close: 20 },
  cafe: { open: 7, close: 21 },
  bakery: { open: 6, close: 18, closedDay: 1 },
  grocery: { open: 8, close: 22 },
  museum: { open: 9, close: 17, closedDay: 0 },
  library: { open: 9, close: 19, closedDay: 0 },
  clinic: { open: 9, close: 18, weekdays: true },
  school: { open: 8, close: 16, weekdays: true },
  station: { open: 5, close: 24 },
  pier: { open: 6, close: 22 },
  tvtower: { open: 10, close: 22 },
  temple: { open: 6, close: 17 },
  nightmarket: { open: 17, close: 24 },
  airport: { open: 5, close: 24 },
  subway: { open: 5, close: 24 },
  monorail: { open: 6, close: 23 },
  cablecar: { open: 8, close: 21 },
};

export function hoursOf(kind: BuildingKind): Hours {
  return HOURS[kind] ?? ALWAYS;
}

export function hasHours(kind: BuildingKind): boolean {
  return HOURS[kind] !== undefined;
}

export function isOpen(kind: BuildingKind, hour: number, day: number): boolean {
  const h = hoursOf(kind);
  const dow = ((day % 7) + 7) % 7;
  if (h.weekdays && dow >= 5) return false;
  if (h.closedDay === dow) return false;
  return hour >= h.open && hour < h.close;
}
