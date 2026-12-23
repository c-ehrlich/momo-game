import type { Params } from "../../i18n";
import type { Player } from "../player";
import { CAKE } from "./cake";
import { DAYOFF } from "./dayoff";
import { DINNER } from "./dinner";
import { ESCORT } from "./escort";
import { FESTIVAL } from "./festival";
import { HOME } from "./home";
import { PACKING } from "./packing";
import { POSTCARD } from "./postcard";
import { SCARECROW } from "./scarecrow";
import { SNOW } from "./snow";
import { TRAVEL_WALL } from "./travelWall";
import type { SpeakerId } from "./types";

/**
 * Everything people say, by conversation. Each place has its own file next to this one, with every
 * language of a line side by side; add a new file's conversations here (and to `accept` below).
 */
export const TALKS = {
  ...HOME,
  ...DINNER,
  ...DAYOFF,
  ...POSTCARD,
  ...CAKE,
  ...SNOW,
  ...SCARECROW,
  ...PACKING,
  ...TRAVEL_WALL,
  ...ESCORT,
  ...FESTIVAL,
};

export type TalkId = keyof typeof TALKS;

/** Placeholders a conversation needs besides her name. */
type Needs<K extends TalkId> = Exclude<Params<(typeof TALKS)[K][number]["en"]>, "name">;

export interface TalkCast {
  /** Who is speaking in the world, so their mouths move and they hop along (the hero always is). */
  cast?: Partial<Record<SpeakerId, Player>>;
}

export type TalkArgs<K extends TalkId> = [Needs<K>] extends [never]
  ? [opts?: TalkCast]
  : [opts: TalkCast & { params: Record<Needs<K>, string | number> }];

/**
 * Plays a conversation (`ctx.talk`), or several in a row as one. Resolves when she has tapped
 * through it; never, if the level ends first.
 */
export type Talk = <K extends TalkId>(id: K | readonly K[], ...args: TalkArgs<K>) => Promise<void>;

const listeners = new Set<() => void>();
/** Called when a script was edited while the game runs (dev server only). */
export function onTalksChanged(f: () => void) {
  listeners.add(f);
}

// Saving a script swaps its lines in the running game: no reload, the bubble on screen updates too.
if (import.meta.hot)
  import.meta.hot.accept(
    [
      "./home",
      "./dinner",
      "./dayoff",
      "./postcard",
      "./cake",
      "./snow",
      "./scarecrow",
      "./packing",
      "./travelWall",
      "./escort",
      "./festival",
    ],
    ([home, dinner, dayoff, postcard, cake, snow, scarecrow, packing, travelWall, escort, festival]) => {
      Object.assign(
        TALKS,
        home?.HOME,
        dinner?.DINNER,
        dayoff?.DAYOFF,
        postcard?.POSTCARD,
        cake?.CAKE,
        snow?.SNOW,
        scarecrow?.SCARECROW,
        packing?.PACKING,
        travelWall?.TRAVEL_WALL,
        escort?.ESCORT,
        festival?.FESTIVAL,
      );
      for (const f of listeners) f();
    },
  );
