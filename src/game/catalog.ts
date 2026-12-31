// Everything that can be built, with its footprint. Rules read from here; the view picks models by kind.

export type BuildingKind =
  | "house"
  | "shrine"
  | "port"
  | "tramstop"
  | "subway"
  | "monorail"
  | "cablecar"
  | "carpark"
  | "airport"
  | "nightmarket"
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
  | "myhouse"
  // Phase 2: services and transport.
  | "school"
  | "clinic"
  | "fire"
  | "police"
  | "library"
  | "power"
  | "water"
  | "recycling"
  | "station"
  | "busstop"
  | "plaza"
  // Phase 3: waterfront and landmarks.
  | "pier"
  | "harbour"
  | "tvtower"
  | "temple"
  | "telecom"
  // Phase 4, V: energy, flood defences and nature.
  | "wind"
  | "gasplant"
  | "floodwall"
  | "onsen"
  | "reserve"
  | "campsite"
  // Phase 4, W: culture, sport and tourism.
  | "university"
  | "theatre"
  | "cinema"
  | "stadium"
  | "hotel"
  | "ryokan";

export type Category = "homes" | "work" | "shops" | "civic" | "services";

/** What a service building covers (simulation, game/sim.ts). */
export type ServiceType = "power" | "water" | "waste" | "fire" | "health" | "education" | "library" | "safety" | "transport" | "parks" | "internet";

export interface BuildingSpec {
  kind: BuildingKind;
  label: string;
  category: Category;
  /** Footprint in tiles before rotation: w along x, d along z. */
  w: number;
  d: number;
  /**
   * Number of looks. The variant is picked when placed and saved. Phase 4, N1 added looks at the end (houses 4 -> 8,
   * apartments 3 -> 5, offices 4 -> 6, parks 2 -> 3, small shops 1 -> 3); older variant numbers are unchanged.
   */
  variants: number;
  /** People living here (drives how many residents walk around). */
  residents: number;
  /** People visiting or working here (also adds walkers). */
  visitors: number;
  /** Price to build by hand (phase 2 budget; private kinds lowered in phase 4, M; zoned growth is free). */
  cost: number;
  /**
   * Running cost to the city per day at 100 % funding. Homes, shops, offices and banks are private: the city
   * only pays for their street cleaning and collection (phase 4, M; they used to cost as much as services).
   */
  upkeep: number;
  /** Jobs offered. */
  jobs: number;
  /** Service it provides and over how many tiles (power and water: capacity in residents instead). */
  service?: { type: ServiceType; radius: number; capacity?: number };
  /** Population needed before it can be built (milestone unlock); 0 = from the start. */
  unlock?: number;
}

export const CATALOG: Record<BuildingKind, BuildingSpec> = {
  house: { kind: "house", label: "House", category: "homes", w: 1, d: 1, variants: 8, residents: 3, visitors: 0, cost: 400, upkeep: 0.2, jobs: 0 },
  apartment: { kind: "apartment", label: "Apartments", category: "homes", w: 2, d: 2, variants: 5, residents: 40, visitors: 0, cost: 3500, upkeep: 2, jobs: 0 },
  myhouse: { kind: "myhouse", label: "My house", category: "homes", w: 2, d: 2, variants: 1, residents: 1, visitors: 0, cost: 0, upkeep: 0, jobs: 0 },
  office: { kind: "office", label: "Office tower", category: "work", w: 2, d: 2, variants: 6, residents: 0, visitors: 30, cost: 6000, upkeep: 4, jobs: 60 },
  shop_clothing: { kind: "shop_clothing", label: "Clothing shop", category: "shops", w: 1, d: 1, variants: 3, residents: 0, visitors: 6, cost: 1500, upkeep: 1, jobs: 8 },
  shop_furniture: { kind: "shop_furniture", label: "Furniture shop", category: "shops", w: 2, d: 1, variants: 1, residents: 0, visitors: 6, cost: 2500, upkeep: 1.5, jobs: 10 },
  shop_appliance: { kind: "shop_appliance", label: "Appliance shop", category: "shops", w: 2, d: 1, variants: 1, residents: 0, visitors: 6, cost: 2500, upkeep: 1.5, jobs: 10 },
  cafe: { kind: "cafe", label: "Cafe", category: "shops", w: 1, d: 1, variants: 3, residents: 0, visitors: 8, cost: 1200, upkeep: 1, jobs: 6 },
  bakery: { kind: "bakery", label: "Bakery", category: "shops", w: 1, d: 1, variants: 3, residents: 0, visitors: 6, cost: 1200, upkeep: 1, jobs: 6 },
  grocery: { kind: "grocery", label: "Grocery", category: "shops", w: 2, d: 2, variants: 1, residents: 0, visitors: 12, cost: 3000, upkeep: 2, jobs: 14 },
  bookshop: { kind: "bookshop", label: "Bookshop", category: "shops", w: 1, d: 1, variants: 3, residents: 0, visitors: 5, cost: 1300, upkeep: 1, jobs: 5 },
  bank: { kind: "bank", label: "Bank", category: "civic", w: 2, d: 2, variants: 1, residents: 0, visitors: 12, cost: 9000, upkeep: 4, jobs: 30 },
  museum: { kind: "museum", label: "Museum", category: "civic", w: 3, d: 3, variants: 1, residents: 0, visitors: 25, cost: 20000, upkeep: 40, jobs: 25, service: { type: "library", radius: 30 } },
  park: { kind: "park", label: "Park", category: "civic", w: 2, d: 2, variants: 3, residents: 0, visitors: 10, cost: 1500, upkeep: 6, jobs: 2, service: { type: "parks", radius: 10 } },
  school: { kind: "school", label: "School", category: "services", w: 3, d: 2, variants: 1, residents: 0, visitors: 30, cost: 15000, upkeep: 40, jobs: 30, service: { type: "education", radius: 28 } },
  clinic: { kind: "clinic", label: "Clinic", category: "services", w: 2, d: 2, variants: 1, residents: 0, visitors: 12, cost: 10000, upkeep: 30, jobs: 20, service: { type: "health", radius: 26 } },
  fire: { kind: "fire", label: "Fire station", category: "services", w: 2, d: 2, variants: 1, residents: 0, visitors: 4, cost: 9000, upkeep: 25, jobs: 15, service: { type: "fire", radius: 30 } },
  police: { kind: "police", label: "Police box", category: "services", w: 1, d: 1, variants: 1, residents: 0, visitors: 2, cost: 3000, upkeep: 10, jobs: 4, service: { type: "safety", radius: 20 } },
  library: { kind: "library", label: "Library", category: "services", w: 2, d: 1, variants: 1, residents: 0, visitors: 10, cost: 7000, upkeep: 18, jobs: 8, service: { type: "library", radius: 24 } },
  power: { kind: "power", label: "Solar farm", category: "services", w: 3, d: 3, variants: 1, residents: 0, visitors: 0, cost: 14000, upkeep: 20, jobs: 6, service: { type: "power", radius: 0, capacity: 6000 } },
  water: { kind: "water", label: "Water works", category: "services", w: 2, d: 2, variants: 1, residents: 0, visitors: 0, cost: 12000, upkeep: 20, jobs: 8, service: { type: "water", radius: 0, capacity: 7000 } },
  recycling: { kind: "recycling", label: "Recycling centre", category: "services", w: 2, d: 2, variants: 1, residents: 0, visitors: 2, cost: 8000, upkeep: 22, jobs: 12, service: { type: "waste", radius: 0, capacity: 8000 } },
  station: { kind: "station", label: "Train station", category: "services", w: 4, d: 2, variants: 1, residents: 0, visitors: 40, cost: 25000, upkeep: 50, jobs: 20, service: { type: "transport", radius: 34 }, unlock: 1000 },
  busstop: { kind: "busstop", label: "Bus stop", category: "services", w: 1, d: 1, variants: 1, residents: 0, visitors: 3, cost: 600, upkeep: 2, jobs: 0, service: { type: "transport", radius: 12 } },
  pier: { kind: "pier", label: "Ferry pier", category: "services", w: 2, d: 1, variants: 1, residents: 0, visitors: 10, cost: 4000, upkeep: 12, jobs: 4, service: { type: "transport", radius: 18 }, unlock: 300 },
  harbour: { kind: "harbour", label: "Harbour", category: "work", w: 3, d: 2, variants: 1, residents: 0, visitors: 10, cost: 15000, upkeep: 30, jobs: 60, unlock: 800 },
  tvtower: { kind: "tvtower", label: "TV tower", category: "civic", w: 3, d: 3, variants: 1, residents: 0, visitors: 80, cost: 40000, upkeep: 60, jobs: 12, unlock: 2000 },
  temple: { kind: "temple", label: "Temple", category: "civic", w: 3, d: 3, variants: 1, residents: 0, visitors: 40, cost: 12000, upkeep: 15, jobs: 3, service: { type: "parks", radius: 10 }, unlock: 500 },
  telecom: { kind: "telecom", label: "Internet hub", category: "services", w: 1, d: 1, variants: 1, residents: 0, visitors: 0, cost: 5000, upkeep: 14, jobs: 3, service: { type: "internet", radius: 24 }, unlock: 300 },
  // Phase 4, R: regional connections. The port trades by sea, the airport brings visitors and links neighbours.
  port: { kind: "port", label: "Container port", category: "work", w: 4, d: 3, variants: 1, residents: 0, visitors: 6, cost: 30000, upkeep: 40, jobs: 90, unlock: 3000 },
  airport: { kind: "airport", label: "Airport", category: "services", w: 6, d: 4, variants: 1, residents: 0, visitors: 120, cost: 80000, upkeep: 120, jobs: 150, service: { type: "transport", radius: 40 }, unlock: 8000 },
  // Phase 4, S: stops for the new transit modes, and car parks (park and ride beside a station).
  tramstop: { kind: "tramstop", label: "Tram stop", category: "services", w: 1, d: 1, variants: 1, residents: 0, visitors: 4, cost: 900, upkeep: 3, jobs: 0, service: { type: "transport", radius: 14 }, unlock: 800 },
  subway: { kind: "subway", label: "Subway station", category: "services", w: 2, d: 2, variants: 1, residents: 0, visitors: 30, cost: 20000, upkeep: 30, jobs: 10, service: { type: "transport", radius: 26 }, unlock: 3000 },
  monorail: { kind: "monorail", label: "Monorail station", category: "services", w: 2, d: 2, variants: 1, residents: 0, visitors: 20, cost: 16000, upkeep: 25, jobs: 8, service: { type: "transport", radius: 22 }, unlock: 2500 },
  cablecar: { kind: "cablecar", label: "Cable-car station", category: "services", w: 2, d: 2, variants: 1, residents: 0, visitors: 20, cost: 9000, upkeep: 12, jobs: 4, service: { type: "transport", radius: 16 }, unlock: 1000 },
  carpark: { kind: "carpark", label: "Car park", category: "services", w: 2, d: 2, variants: 1, residents: 0, visitors: 6, cost: 2500, upkeep: 3, jobs: 1 },
  // Phase 4, N2.
  shrine: { kind: "shrine", label: "Neighbourhood shrine", category: "civic", w: 2, d: 2, variants: 1, residents: 0, visitors: 12, cost: 4000, upkeep: 5, jobs: 1, service: { type: "parks", radius: 9 }, unlock: 200 },
  nightmarket: { kind: "nightmarket", label: "Night market", category: "shops", w: 3, d: 2, variants: 1, residents: 0, visitors: 30, cost: 7000, upkeep: 3, jobs: 16, unlock: 600 },
  plaza: { kind: "plaza", label: "Plaza", category: "civic", w: 2, d: 2, variants: 1, residents: 0, visitors: 14, cost: 3000, upkeep: 6, jobs: 2, service: { type: "parks", radius: 12 }, unlock: 500 },
  // Phase 4, V1: clean and cheap power, and flood walls by the water.
  wind: { kind: "wind", label: "Wind turbine", category: "services", w: 1, d: 1, variants: 1, residents: 0, visitors: 0, cost: 5000, upkeep: 6, jobs: 1, service: { type: "power", radius: 0, capacity: 2200 } },
  gasplant: { kind: "gasplant", label: "Gas power station", category: "services", w: 3, d: 3, variants: 1, residents: 0, visitors: 0, cost: 8000, upkeep: 26, jobs: 15, service: { type: "power", radius: 0, capacity: 20000 } },
  floodwall: { kind: "floodwall", label: "Flood wall", category: "services", w: 1, d: 1, variants: 1, residents: 0, visitors: 0, cost: 400, upkeep: 1, jobs: 0 },
  // Phase 4, V2: nature places. The hot spring stands near the mountains.
  onsen: { kind: "onsen", label: "Hot spring", category: "civic", w: 2, d: 2, variants: 1, residents: 0, visitors: 25, cost: 9000, upkeep: 10, jobs: 6, service: { type: "parks", radius: 8 }, unlock: 300 },
  reserve: { kind: "reserve", label: "Nature reserve", category: "civic", w: 4, d: 4, variants: 1, residents: 0, visitors: 15, cost: 6000, upkeep: 6, jobs: 2, service: { type: "parks", radius: 14 }, unlock: 200 },
  campsite: { kind: "campsite", label: "Campsite", category: "civic", w: 2, d: 2, variants: 1, residents: 0, visitors: 12, cost: 2500, upkeep: 3, jobs: 1 },
  // Phase 4, W: culture, sport and places to stay.
  university: { kind: "university", label: "University", category: "services", w: 4, d: 3, variants: 1, residents: 0, visitors: 30, cost: 30000, upkeep: 45, jobs: 60, service: { type: "education", radius: 40 }, unlock: 2000 },
  theatre: { kind: "theatre", label: "Theatre", category: "civic", w: 2, d: 2, variants: 1, residents: 0, visitors: 30, cost: 9000, upkeep: 12, jobs: 10, unlock: 500 },
  cinema: { kind: "cinema", label: "Cinema", category: "civic", w: 2, d: 2, variants: 1, residents: 0, visitors: 35, cost: 7000, upkeep: 8, jobs: 8, unlock: 300 },
  stadium: { kind: "stadium", label: "Stadium", category: "civic", w: 5, d: 4, variants: 1, residents: 0, visitors: 120, cost: 35000, upkeep: 50, jobs: 40, unlock: 3000 },
  hotel: { kind: "hotel", label: "Hotel", category: "civic", w: 2, d: 2, variants: 1, residents: 0, visitors: 20, cost: 12000, upkeep: 10, jobs: 25, unlock: 800 },
  ryokan: { kind: "ryokan", label: "Ryokan inn", category: "civic", w: 3, d: 2, variants: 1, residents: 0, visitors: 15, cost: 10000, upkeep: 8, jobs: 12, unlock: 500 },
};

export const BUILDING_KINDS = Object.keys(CATALOG) as BuildingKind[];

/** Kinds that must stand on the shore: at least one tile beside the footprint is water. */
export const WATERFRONT = new Set<BuildingKind>(["pier", "harbour", "port", "floodwall"]);
/** Kinds that need a mountain tile within NEAR_MOUNTAIN_REACH of the footprint (phase 4, V2). */
export const NEAR_MOUNTAIN = new Set<BuildingKind>(["onsen"]);
export const NEAR_MOUNTAIN_REACH = 3;
/** Landmarks: one of each per city. */
export const UNIQUE = new Set<BuildingKind>(["tvtower", "airport"]);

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
