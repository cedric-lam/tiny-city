// Everything that can be built, with its footprint. Rules read from here; the view picks models by kind.

export type BuildingKind =
  | "house"
  | "apartment"
  | "office"
  | "shop_clothing"
  | "shop_furniture"
  | "shop_appliance"
  | "cafe"
  | "bakery"
  | "grocery"
  | "bookshop"
  | "bank"
  | "museum"
  | "park"
  | "myhouse";

export type Category = "homes" | "work" | "shops" | "civic";

export interface BuildingSpec {
  kind: BuildingKind;
  label: string;
  category: Category;
  /** Footprint in tiles before rotation: w along x, d along z. */
  w: number;
  d: number;
  /** Number of looks. The variant is picked when placed and saved. */
  variants: number;
  /** People living here (drives how many residents walk around). */
  residents: number;
  /** People visiting or working here (also adds walkers). */
  visitors: number;
}

export const CATALOG: Record<BuildingKind, BuildingSpec> = {
  house: { kind: "house", label: "House", category: "homes", w: 1, d: 1, variants: 4, residents: 3, visitors: 0 },
  apartment: { kind: "apartment", label: "Apartments", category: "homes", w: 2, d: 2, variants: 3, residents: 40, visitors: 0 },
  myhouse: { kind: "myhouse", label: "My house", category: "homes", w: 2, d: 2, variants: 1, residents: 1, visitors: 0 },
  office: { kind: "office", label: "Office tower", category: "work", w: 2, d: 2, variants: 4, residents: 0, visitors: 30 },
  shop_clothing: { kind: "shop_clothing", label: "Clothing shop", category: "shops", w: 1, d: 1, variants: 1, residents: 0, visitors: 6 },
  shop_furniture: { kind: "shop_furniture", label: "Furniture shop", category: "shops", w: 2, d: 1, variants: 1, residents: 0, visitors: 6 },
  shop_appliance: { kind: "shop_appliance", label: "Appliance shop", category: "shops", w: 2, d: 1, variants: 1, residents: 0, visitors: 6 },
  cafe: { kind: "cafe", label: "Cafe", category: "shops", w: 1, d: 1, variants: 1, residents: 0, visitors: 8 },
  bakery: { kind: "bakery", label: "Bakery", category: "shops", w: 1, d: 1, variants: 1, residents: 0, visitors: 6 },
  grocery: { kind: "grocery", label: "Grocery", category: "shops", w: 2, d: 2, variants: 1, residents: 0, visitors: 12 },
  bookshop: { kind: "bookshop", label: "Bookshop", category: "shops", w: 1, d: 1, variants: 1, residents: 0, visitors: 5 },
  bank: { kind: "bank", label: "Bank", category: "civic", w: 2, d: 2, variants: 1, residents: 0, visitors: 12 },
  museum: { kind: "museum", label: "Museum", category: "civic", w: 3, d: 3, variants: 1, residents: 0, visitors: 25 },
  park: { kind: "park", label: "Park", category: "civic", w: 2, d: 2, variants: 2, residents: 0, visitors: 10 },
};

export const BUILDING_KINDS = Object.keys(CATALOG) as BuildingKind[];

/** Cedric's own house: footprint side length and name per level. */
export const MY_HOUSE_LEVELS = [
  { size: 2, name: "Cosy cottage" },
  { size: 3, name: "Family home with garden" },
  { size: 4, name: "Villa with pool" },
  { size: 5, name: "Grand manor" },
] as const;

export const MY_HOUSE_MAX_LEVEL = MY_HOUSE_LEVELS.length;

/** Footprint after rotation (rot 0..3, quarter turns). */
export function footprint(kind: BuildingKind, rot: number, myHouseLevel = 1): { w: number; d: number } {
  if (kind === "myhouse") {
    const size = MY_HOUSE_LEVELS[myHouseLevel - 1].size;
    return { w: size, d: size };
  }
  const spec = CATALOG[kind];
  return rot % 2 === 0 ? { w: spec.w, d: spec.d } : { w: spec.d, d: spec.w };
}

/** Tree looks for the tree tool and forests (1-based, 0 means no tree). */
export const TREE_VARIANTS = 4;
