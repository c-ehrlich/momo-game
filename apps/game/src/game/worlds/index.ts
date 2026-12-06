import type { KitDef, LevelDef, LevelId, PlaceDef, WorldDef } from "./types";

export type {
  WorldDef,
  WorldId,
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
 * Every world she can travel to. Each world's module is loaded only when she goes there, so the
 * first load stays small and a world's code doesn't run until it's needed.
 */
export const WORLDS: WorldDef[] = [
  {
    id: "japan",
    name: "level.japan",
    icon: "🌾",
    color: "#9fd88a",
    style: "evening-walk",
    stamp: { id: "konan-station", title: "stamp.konan.title", sub: "stamp.konan.sub" },
    load: () => import("./japan"),
  },
  {
    id: "bangkok",
    name: "level.bangkok",
    icon: "🛺",
    color: "#ffc857",
    style: "bangkok",
    stamp: { id: "bangkok-skytrain", title: "stamp.bangkok.title", sub: "stamp.bangkok.sub" },
    load: () => import("./bangkok"),
  },
  {
    id: "vienna",
    name: "level.vienna",
    icon: "🎡",
    color: "#ff9a9a",
    style: "vienna",
    stamp: { id: "vienna-tram", title: "stamp.vienna.title", sub: "stamp.vienna.sub" },
    load: () => import("./vienna"),
  },
  {
    id: "kix",
    name: "level.kix",
    icon: "✈️",
    color: "#8fd0ff",
    style: "kix",
    stamp: { id: "kix-airport", title: "stamp.kix.title", sub: "stamp.kix.sub" },
    load: () => import("./kix"),
  },
];

/** Places inside worlds, entered through doors (`doors.ts`). Not in the travel picker; no stamps. */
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

/** The world a level is in: itself for a world, the surrounding world for a place. */
export function worldOf(level: LevelDef): WorldDef {
  const p = [...PLACES, ...KITS].find((x) => x.id === level.id);
  return worldById(p ? p.world : level.id)!;
}

/** Where a new game starts: her bedroom. */
export const DEFAULT_LEVEL: LevelId = "home";
