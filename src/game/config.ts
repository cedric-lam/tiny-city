// Tunable numbers for the city logic. No DOM, no Three.js.

/** The map is MAP_SIZE x MAP_SIZE tiles. One tile is roughly 10 m. */
export const MAP_SIZE = 256;

/** Seed for terrain, rivers, forests and districts. Same seed, same map. */
export const WORLD_SEED = 20261220;

/** Time of day, in hours (0 to 24). */
export const CLOCK = {
  /** A new city starts in the afternoon (Cedric, 2026-12-21; the brief said night). */
  startHour: 14,
  /** A new city starts on 1 April (day 90 of the year): cherry blossom. */
  startDayOfYear: 90,
  /** Real seconds per in-game hour at speed 1 (24 min per full day). */
  secondsPerHour: 60,
  speeds: [0, 1, 4, 20] as const,
};

/** Hard caps for walking residents and cars, per quality level. */
export const AGENT_CAPS = {
  low: { pedestrians: 400, cars: 250 },
  balanced: { pedestrians: 1200, cars: 600 },
  high: { pedestrians: 2000, cars: 900 },
} as const;

export type Quality = keyof typeof AGENT_CAPS;

/** How many residents are seen walking per resident living in the city. */
export const PEDESTRIANS_PER_RESIDENT = 0.18;
/** Cars on the road per building. */
export const CARS_PER_BUILDING = 0.3;
/** Speeds in tiles per second. */
export const PEDESTRIAN_SPEED = [0.35, 0.6] as const;
export const CAR_SPEED = [1.6, 2.8] as const;
/** Sideways offset from the road centre line, in tiles. */
export const CAR_LANE_OFFSET = 0.17;
export const SIDEWALK_OFFSET = 0.4;
/** Cars keep left, as in Hong Kong. */
export const DRIVE_ON_LEFT = true;

/** Auto-grow: road lattice spacing and how far it may reach per press. */
export const AUTOGROW = {
  blockSpacing: 7,
  maxBuildings: 4200,
  /** Longest river crossing auto-grow will bridge, in tiles. */
  maxBridge: 12,
};

export const SAVE_KEY = "tiny-city.save";
/** The save before the last one, a generator backup, and a damaged save set aside (phase 3 I). */
export const PREV_KEY = "tiny-city.save.prev";
export const BACKUP_KEY = "tiny-city.save.backup";
export const DAMAGED_KEY = "tiny-city.save.damaged";
/** Manual save slots. */
export const SLOT_KEYS = ["tiny-city.slot.1", "tiny-city.slot.2", "tiny-city.slot.3"] as const;
/**
 * 1: round 1 to 5. 2: phase 2 (day counter, extension blocks for simulation, life, calendar). 3: phase 4, O
 * (buildings packed into one base64 string, about a quarter of the size; v1 and v2 saves still load).
 */
export const SAVE_VERSION = 3;
