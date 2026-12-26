// Named districts. Every tile belongs to the district whose centre is nearest.
import type { BuildingKind } from "./catalog";

/** How a district looks in the anime city: palettes and building archetypes (render/anime/city-models.ts). */
export type DistrictStyle = "downtown" | "oldtown" | "riverside" | "harbour" | "suburb" | "market" | "parkside" | "seaside";

export interface District {
  id: number;
  name: string;
  style: DistrictStyle;
  /** Centre in tile coordinates. */
  x: number;
  z: number;
  /** What auto-grow likes to build here. Weights are relative. */
  theme: Partial<Record<BuildingKind, number>>;
}

export const DISTRICTS: readonly District[] = [
  {
    id: 0, name: "Downtown", style: "downtown", x: 150, z: 104,
    theme: { office: 10, apartment: 6, bank: 0.6, shop_clothing: 1.5, cafe: 1.2, bookshop: 0.6, shop_appliance: 0.8, park: 0.5 },
  },
  {
    id: 1, name: "Old Town", style: "oldtown", x: 84, z: 116,
    theme: { house: 6, shop_clothing: 1.2, bakery: 1.4, cafe: 1.4, bookshop: 1.2, museum: 0.3, apartment: 1.5, park: 0.6, grocery: 0.8 },
  },
  {
    id: 2, name: "Riverside", style: "riverside", x: 126, z: 162,
    theme: { apartment: 5, house: 4, cafe: 1, grocery: 1, park: 1.2, shop_furniture: 0.6 },
  },
  {
    id: 3, name: "Harbour", style: "harbour", x: 186, z: 178,
    theme: { shop_furniture: 1.5, shop_appliance: 1.5, grocery: 1.2, cafe: 1.4, apartment: 3, house: 2, office: 1 },
  },
  {
    id: 4, name: "Greenhill", style: "suburb", x: 100, z: 44,
    theme: { house: 10, park: 1.2, bakery: 0.5, grocery: 0.5, cafe: 0.4 },
  },
  {
    id: 5, name: "Market Quarter", style: "market", x: 182, z: 62,
    theme: { shop_clothing: 2, shop_furniture: 2, shop_appliance: 2, grocery: 2, bakery: 1.4, cafe: 1.4, bookshop: 1, apartment: 3, bank: 0.4 },
  },
  {
    id: 6, name: "Parkside", style: "parkside", x: 78, z: 192,
    theme: { house: 8, park: 2, apartment: 1.5, cafe: 0.5, grocery: 0.5 },
  },
  {
    id: 7, name: "Maple Fields", style: "suburb", x: 38, z: 150,
    theme: { house: 10, park: 1, bakery: 0.4, grocery: 0.4 },
  },
  {
    id: 8, name: "Bayview", style: "seaside", x: 158, z: 214,
    theme: { house: 5, apartment: 3, cafe: 1, park: 1, bookshop: 0.4 },
  },
];

/** A district's centre on a map of `size` tiles (centres are given for 256; phase 4, R: maps come in 3 sizes). */
export function districtCentre(id: number, size: number): [number, number] {
  const d = DISTRICTS[id] ?? DISTRICTS[0];
  return [Math.round((d.x * size) / 256), Math.round((d.z * size) / 256)];
}

export function nearestDistrict(x: number, z: number): number {
  let best = 0;
  let bestD = Infinity;
  for (const d of DISTRICTS) {
    const dx = x - d.x;
    const dz = z - d.z;
    const dist = dx * dx + dz * dz;
    if (dist < bestD) {
      bestD = dist;
      best = d.id;
    }
  }
  return best;
}
