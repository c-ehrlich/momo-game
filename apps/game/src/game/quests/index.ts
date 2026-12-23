import type * as THREE from "three";
import type { HeldItem } from "../items";
import type { CityId, LevelId } from "../worlds/types";
import { CAKE } from "./cake";
import { DAYOFF } from "./dayoff";
import { DINNER } from "./dinner";
import { FESTIVAL } from "./festival";
import { pickBeat } from "./log";
import { PACKING } from "./packing";
import { POSTCARD } from "./postcard";
import { SCARECROW } from "./scarecrow";
import { SNOW } from "./snow";
import { TRAVEL_WALL } from "./travelWall";
import type { QuestDef, QuestPic, QuestState, ThingDef } from "./types";

/**
 * Quests: what people ask her to do (see "Quests" in CLAUDE.md). Each one is a definition (data,
 * one file per quest next to this one) plus the level code that runs it on top of `QuestGiver`
 * (`giver.ts`). Progress is story beats, `<quest>.asked`, `<quest>.<thing>` and what she picked
 * (`<quest>.pick.<thing>`), in the order they happened.
 */
export const QUESTS = [DINNER, SCARECROW, PACKING, TRAVEL_WALL, FESTIVAL, DAYOFF, POSTCARD, CAKE, SNOW] as const;

export type QuestId = (typeof QUESTS)[number]["id"];
type DefOf<K extends QuestId> = Extract<(typeof QUESTS)[number], { id: K }>;
/** The ids of a quest's things. */
export type ThingOf<K extends QuestId> = DefOf<K>["steps"][number]["things"][number]["id"];

export type { ChooseDef, QuestDef, QuestPic, QuestState, QuestTalk, StepDef, ThingDef, Where } from "./types";
export { pickBeat, questLog, questState, stepThings, type Quest, type QuestLine } from "./log";

export function questById(id: string): QuestDef | undefined {
  return QUESTS.find((q) => q.id === id);
}

/** The story beat of being asked. */
export const askedBeat = (q: QuestDef) => `${q.id}.asked`;
/** The story beat of one thing. */
export const thingBeat = (q: QuestDef, thing: ThingDef | string) =>
  `${q.id}.${typeof thing === "string" ? thing : thing.id}`;
/** Every beat of a quest, being asked first. */
export const questBeats = (q: QuestDef) => [
  askedBeat(q),
  ...q.steps.flatMap((s) => [
    ...(s.choose ? s.things.map((x) => pickBeat(q, x)) : []),
    ...s.things.map((x) => thingBeat(q, x)),
  ]),
];
/** Every beat of every quest (starting over forgets them). */
export const QUEST_BEATS: ReadonlySet<string> = new Set(QUESTS.flatMap(questBeats));

/** What she holds while she carries a `carry` thing. */
export const carried = (q: QuestDef | string, thing: ThingDef | string): HeldItem => ({
  kind: "thing",
  quest: typeof q === "string" ? q : q.id,
  thing: typeof thing === "string" ? thing : thing.id,
});

/** She has `thing` in her hand: its item, or the thing itself (`carry`). */
export function holds(held: HeldItem, q: QuestDef, thing: ThingDef) {
  if (thing.carry) return held.kind === "thing" && held.quest === q.id && held.thing === thing.id;
  return thing.item !== undefined && held.kind === thing.item;
}

/** What she brings to quests without it being a thing in a level: what's in her hand, and her photos. */
export interface Carrying {
  held: HeldItem;
  /** Cities she has photos of (`ThingDef.photoIn`). */
  photos: ReadonlySet<CityId>;
}

/** She has what `thing` needs with her: in her hand, or a photo of its city. */
export function brings(c: Carrying, q: QuestDef, thing: ThingDef) {
  return holds(c.held, q, thing) || (thing.photoIn !== undefined && c.photos.has(thing.photoIn));
}

/** A thing by its beat, with the step it's in. */
export function thingByBeat(beat: string) {
  for (const quest of QUESTS)
    for (const step of quest.steps)
      for (const thing of step.things) if (thingBeat(quest, thing) === beat) return { quest, step, thing };
  return undefined;
}

/**
 * What world code uses (`ctx.quests`). Progress is saved at once; spots, exits and `bringing` belong
 * to the level and are forgotten when it's left.
 */
export interface Quests {
  state(id: QuestId): QuestState;
  /** She has been asked: the quest is on her list from now on. */
  ask(id: QuestId): void;
  /** She did a thing. Saved at once, and the notebook hops. False if it was done already. */
  done<K extends QuestId>(id: K, thing: ThingOf<K>): boolean;
  /**
   * The step she's on lets her choose (`StepDef.choose`): bring up the cards. Resolves once she has
   * picked (saved at once: true) or closed them (false). `QuestGiver` does this after asking.
   */
  choose(id: QuestId): Promise<boolean>;
  /**
   * She's taking a thing to where it goes without it being in her hand (Jiji following her): the
   * marker leads to the step's `at` instead of the thing's.
   */
  bringing<K extends QuestId>(id: K, thing: ThingOf<K>, on: boolean): void;
  /**
   * A place in this level that quests point to (`Where.spot`). `pos` returns where it is on the
   * ground (null: not there right now); the marker floats `lift` meters above that.
   */
  spot(name: string, pos: () => THREE.Vector3 | null, lift?: number): void;
  /** A way out of this level to another one (doors and trains register theirs). */
  exit(to: LevelId, pos: () => THREE.Vector3): void;
  /**
   * Someone is taking her somewhere (`escort.ts`): the marker shows only where to go for that
   * (`pos` null: nowhere right now), whatever quests she's on. `null` ends it.
   */
  guide(to: { pic: QuestPic; pos: () => THREE.Vector3 | null; lift?: number } | null): void;
  /** Called whenever any quest gets further, while this level is loaded. */
  onChange(cb: () => void): void;
  /** She has a photo she took in `city` (or a place in it). */
  hasPhotoIn(city: CityId): boolean;
  /**
   * Her album opens on the photos she took in `city`: tapping one picks it (its PhotoStore id),
   * ✕ picks nothing (null).
   */
  pickPhoto(city: CityId): Promise<string | null>;
  /** What she chose for a quest (a face, what goes in the suitcase), saved with her progress. */
  remembered(id: QuestId, key: string): string | undefined;
  remember(id: QuestId, key: string, value: string): void;
  /**
   * A row of pictures to choose from (the scarecrow's faces), pictures only: resolves with the id
   * she tapped.
   */
  pickPicture(options: readonly { id: string; pic: QuestPic }[]): Promise<string>;
}
