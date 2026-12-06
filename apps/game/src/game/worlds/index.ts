import type {
  AirportDef,
  AirportId,
  CityDef,
  CityId,
  KitDef,
  LevelDef,
  LevelId,
  PlaceDef,
  WorldDef,
  WorldModule,
} from "./types";
import type { AirportThemeId } from "./airport/themes";

export type {
  WorldDef,
  WorldId,
  CityDef,
  CityId,
  AirportDef,
  AirportId,
  PlaceDef,
  PlaceId,
  KitDef,
  KitId,
  LevelDef,
  LevelId,
  BuiltWorld,
  WorldModule,
  DevSpot,
} from "./types";

/**
 * The cities. Each city's travel point is the train to its own airport. Each world's module is
 * loaded only when she goes there, so the first load stays small and a world's code doesn't run
 * until it's needed.
 */
export const CITIES: CityDef[] = [
  {
    id: "japan",
    name: "level.japan",
    icon: "🌾",
    color: "#9fd88a",
    style: "evening-walk",
    airport: "kix",
    stamp: { id: "konan-station", title: "stamp.konan.title", sub: "stamp.konan.sub" },
    load: () => import("./japan"),
  },
  {
    id: "bangkok",
    name: "level.bangkok",
    icon: "🛺",
    color: "#ffc857",
    style: "bangkok",
    airport: "bkk",
    stamp: { id: "bangkok-skytrain", title: "stamp.bangkok.title", sub: "stamp.bangkok.sub" },
    load: () => import("./bangkok"),
  },
  {
    id: "vienna",
    name: "level.vienna",
    icon: "🎡",
    color: "#ff9a9a",
    style: "vienna",
    airport: "vie",
    stamp: { id: "vienna-tram", title: "stamp.vienna.title", sub: "stamp.vienna.sub" },
    load: () => import("./vienna"),
  },
];

/** One airport level, dressed for each city (`airport/themes.ts`). */
const airport = (theme: AirportThemeId) => async (): Promise<WorldModule> => {
  const m = await import("./airport");
  return { build: (ctx) => m.build(ctx, theme) };
};

/** The airports: the in-between levels. Check in, go up through security, board at a gate. */
export const AIRPORTS: AirportDef[] = [
  {
    id: "kix",
    name: "level.kix",
    icon: "✈️",
    color: "#8fd0ff",
    style: "kix",
    city: "japan",
    stamp: { id: "kix-airport", title: "stamp.kix.title", sub: "stamp.kix.sub" },
    load: airport("kix"),
  },
  {
    id: "bkk",
    name: "level.bkk",
    icon: "✈️",
    color: "#f2c45a",
    style: "airport-bkk",
    city: "bangkok",
    stamp: { id: "bkk-airport", title: "stamp.bkk.title", sub: "stamp.bkk.sub" },
    load: airport("bkk"),
  },
  {
    id: "vie",
    name: "level.vie",
    icon: "✈️",
    color: "#ff8f8f",
    style: "airport-vie",
    city: "vienna",
    stamp: { id: "vie-airport", title: "stamp.vie.title", sub: "stamp.vie.sub" },
    load: airport("vie"),
  },
];

/** Every world (each has a passport stamp): cities, then airports. */
export const WORLDS: WorldDef[] = [...CITIES, ...AIRPORTS];

/** Places inside worlds, entered through doors (`doors.ts`). Not in the check-in picker; no stamps. */
export const PLACES: PlaceDef[] = [
  {
    id: "home",
    name: "level.home",
    icon: "🏠",
    style: "home",
    world: "japan",
    load: () => import("./home"),
  },
  // Grey-box layout spike for a new Bangkok (plain boxes, no art yet). Only the dev panel's Travel
  // row and `?world=bangkok-block` lead here; the old Bangkok stays as it is for comparison.
  {
    id: "bangkok-block",
    name: "level.bangkokBlock",
    icon: "🚝",
    style: "bangkok",
    world: "bangkok",
    load: () => import("./bangkok-block"),
  },
];

/**
 * Dev-only kit sheets: every piece of a world's art kit laid out with names and triangle counts.
 * Listed in the dev panel's Travel, opened with `?world=<id>`; never in the travel picker or the save.
 */
export const KITS: KitDef[] = [
  {
    id: "kit-bangkok",
    name: "level.kitBangkok",
    icon: "🧰",
    style: "bangkok",
    world: "bangkok",
    load: () => import("./kit-bangkok"),
  },
  {
    id: "kit-vienna",
    name: "level.kitVienna",
    icon: "🧰",
    style: "vienna",
    world: "vienna",
    load: () => import("./kit-vienna"),
  },
];

/** Every level: worlds first, then places, then kit sheets. */
export const LEVELS: LevelDef[] = [...WORLDS, ...PLACES, ...KITS];

/** Kit sheets are for development only: no saving where she is. */
export function isKit(level: LevelDef) {
  return KITS.some((k) => k.id === level.id);
}

export function worldById(id: string | null | undefined): WorldDef | undefined {
  return WORLDS.find((w) => w.id === id);
}

export function levelById(id: string | null | undefined): LevelDef | undefined {
  return LEVELS.find((w) => w.id === id);
}

export function cityById(id: CityId): CityDef {
  return CITIES.find((c) => c.id === id)!;
}

export function airportById(id: AirportId): AirportDef {
  return AIRPORTS.find((a) => a.id === id)!;
}

export function isAirport(id: string): id is AirportId {
  return AIRPORTS.some((a) => a.id === id);
}

/** Where planes from an airport go: every other city (her own city is right there by train). */
export function flightsFrom(id: AirportId): CityDef[] {
  const home = airportById(id).city;
  return CITIES.filter((c) => c.id !== home);
}

/** The world a level is in: itself for a world, the surrounding world for a place. */
export function worldOf(level: LevelDef): WorldDef {
  const p = [...PLACES, ...KITS].find((x) => x.id === level.id);
  return worldById(p ? p.world : level.id)!;
}

/** Where a new game starts: her bedroom. */
export const DEFAULT_LEVEL: LevelId = "home";
