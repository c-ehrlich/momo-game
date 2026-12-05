import type { LevelDef, LevelId, PlaceDef, WorldDef } from "./types";

export type { WorldDef, WorldId, PlaceDef, PlaceId, LevelDef, LevelId, BuiltWorld, WorldModule } from "./types";

/**
 * Every world she can travel to. Each world's module is loaded only when she goes there, so the
 * first load stays small and a world's code doesn't run until it's needed.
 */
export const WORLDS: WorldDef[] = [
  {
    id: "japan",
    name: "こなん",
    icon: "🌾",
    color: "#9fd88a",
    style: "evening-walk",
    stamp: { id: "konan-station", title: "こなん", sub: "えき" },
    load: () => import("./japan"),
  },
  {
    id: "bangkok",
    name: "バンコク",
    icon: "🛺",
    color: "#ffc857",
    style: "bangkok",
    stamp: { id: "bangkok-skytrain", title: "バンコク", sub: "でんしゃ" },
    load: () => import("./bangkok"),
  },
  {
    id: "vienna",
    name: "ウィーン",
    icon: "🎡",
    color: "#ff9a9a",
    style: "vienna",
    stamp: { id: "vienna-tram", title: "ウィーン", sub: "トラム" },
    load: () => import("./vienna"),
  },
  {
    id: "kix",
    name: "くうこう",
    icon: "✈️",
    color: "#8fd0ff",
    style: "kix",
    stamp: { id: "kix-airport", title: "かんさい", sub: "くうこう" },
    load: () => import("./kix"),
  },
];

/** Places inside worlds, entered through doors (`doors.ts`). Not in the travel picker; no stamps. */
export const PLACES: PlaceDef[] = [
  {
    id: "home",
    name: "おうち",
    icon: "🏠",
    style: "home",
    world: "japan",
    load: () => import("./home"),
  },
];

/** Every level: worlds first, then places. */
export const LEVELS: LevelDef[] = [...WORLDS, ...PLACES];

export function worldById(id: string | null | undefined): WorldDef | undefined {
  return WORLDS.find((w) => w.id === id);
}

export function levelById(id: string | null | undefined): LevelDef | undefined {
  return LEVELS.find((w) => w.id === id);
}

/** The world a level is in: itself for a world, the surrounding world for a place. */
export function worldOf(level: LevelDef): WorldDef {
  const p = PLACES.find((x) => x.id === level.id);
  return worldById(p ? p.world : level.id)!;
}

/** Where a new game starts: her bedroom. */
export const DEFAULT_LEVEL: LevelId = "home";
