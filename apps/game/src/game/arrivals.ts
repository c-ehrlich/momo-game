import type { SessionStart } from "./session";
import type { KitId, LevelId } from "./worlds/types";

/** The train from the city, or off a plane at the arrivals gate (where the officer stamps her passport). */
const AIRPORT = { station: { entry: "station" }, gate: { entry: "gate", landed: true } } satisfies Ways;

type Ways = Record<string, SessionStart>;

/**
 * Every way the game lands her in a level, by name. Rides look theirs up here (`openTravel` in
 * `main.ts`), a door's name is the entry it leads to (`DoorTarget.entry`), and the dev panel's
 * Arrive buttons use the same ones. A level can play a scene for each of them (`BuiltWorld.arrive`).
 */
export const ARRIVALS = {
  // Waking up is the start of a new game; its scene is `BuiltWorld.wake`.
  home: { bed: {}, gate: { entry: "gate" } },
  japan: { home: { entry: "home" }, train: { arriving: true } },
  bangkok: { train: { arriving: true } },
  vienna: { train: { arriving: true }, omi: { entry: "omi" } },
  omi: { front: { entry: "front" } },
  kix: AIRPORT,
  bkk: AIRPORT,
  vie: AIRPORT,
} satisfies Record<Exclude<LevelId, KitId>, Ways>;

export type ArrivalLevel = keyof typeof ARRIVALS;
/** The names of a level's arrivals. */
export type ArrivalOf<L extends ArrivalLevel> = keyof (typeof ARRIVALS)[L] & string;

export function arrivalStart(level: ArrivalLevel, how: string): SessionStart {
  const start = (ARRIVALS[level] as Ways)[how];
  if (!start) throw new Error(`${level}: no arrival "${how}"`);
  return start;
}
