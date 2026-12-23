import type { MsgKey } from "../../i18n";
import type { ItemKind } from "../items";
import type { TalkArgs, TalkId } from "../talk";
import type { SpeakerId } from "../talk/types";
import type { CityId, LevelId, WorldId } from "../worlds/types";
import type { THING_MODELS } from "./models";

/**
 * Quests as data (`QUESTS` in `index.ts`). A quest is someone asking her for something: a few steps
 * in order, each one or more things she can do in any order. The level that runs it builds the
 * people and props, registers its spots and reports what she did (`GameCtx.quests`); the notebook,
 * the viewfinder and the quest marker read these definitions and know nothing else about it.
 */

/**
 * The people and things on quest lists, drawn from the game's own models (`ui/questPictures.ts`;
 * the things of Konan's quests are in `models.ts`).
 */
export type QuestPic =
  | "baba"
  | "jiji"
  | "mama"
  | "bread"
  | "tomato"
  | "stew"
  | "camera"
  | "babaJiji"
  | "family"
  | "jijiScarecrow"
  | keyof typeof THING_MODELS
  | "papa"
  | "papaMomo"
  | "plan"
  | "boat"
  | "pool"
  | "mango"
  | "squirt"
  | "skytrain"
  | "rooftop"
  | "yukata"
  | "everyone"
  | ViennaPic;
type ViennaPic =
  | "tobi"
  | "omi"
  | "papaTobi"
  | "fountain"
  | "arch"
  | "door"
  | "cup"
  | "cake"
  | "coins"
  | "tray"
  | "snowball";

/** A conversation a quest can play: one that needs nothing but her name (`game/talk/`). */
export type QuestTalk = { [K in TalkId]: [] extends TalkArgs<K> ? K : never }[TalkId];

/**
 * A place a quest points to: a spot by name in a level. The level registers where it is while it's
 * loaded (`Quests.spot`); from any other level the marker points at the way out toward it
 * (`route.ts`).
 */
export interface Where {
  level: LevelId;
  /** Leave it out for "anywhere in that level": the marker leads there and rests once she's in it. */
  spot?: string;
}

/** One thing to do. Its story beat is `<quest>.<id>`. */
export interface ThingDef {
  id: string;
  /** Its sticker in the notebook, the viewfinder and the marker. */
  pic: QuestPic;
  name: MsgKey;
  /** The picture over the giver's head while it's missing, and on the lines that ask for it. */
  icon: string;
  /** Where she goes to get it or do it (the bakery, the tomato plants, Jiji). */
  at?: Where;
  /** The item she brings: while it's in her hand the giver takes it, and the marker leads to `StepDef.at`. */
  item?: ItemKind;
  /** It's a photo of any of these subjects (`snaps.ts`): it joins the wishes in the viewfinder. */
  photoOf?: readonly string[];
  /**
   * She fetches it from `at` and carries it to the step's `at` (a `HeldItem` of kind `thing`, drawn
   * from `models.ts` by its `pic`). The level puts it where she gets it with `questPickup`.
   */
  carry?: true;
  /**
   * Any photo she took in this city (or a place in it), her choice: once she has one, the giver
   * takes it from her album (`Quests.pickPhoto`), and it's kept as keepsake `<quest>.<thing>`.
   */
  photoIn?: CityId;
  /** With `photoOf`: only a selfie with all of them counts (the viewfinder points at 🤳 until she flips). */
  selfie?: boolean;
  /** What the giver says when it's done (before the next step's `start`). */
  got?: QuestTalk;
  /** What the giver says about it while it's still missing, when she talks to them again. */
  remind?: QuestTalk;
}

/**
 * A step where she decides (`StepDef.choose`): its `things` are only options. After the step's
 * `start` a tray of cards comes up, she picks `count` of them in the order she wants, and those are
 * what the step is made of from then on, one after the other. Her picks are story beats
 * (`<quest>.pick.<thing>`, in her order).
 */
export interface ChooseDef {
  /** How many she picks. */
  count: number;
  /** The one line on her list until she has picked. */
  pic: QuestPic;
  name: MsgKey;
  /** Over the giver's head until she has picked. */
  bubble: readonly string[];
  /** What the giver says to her plan (then the first thing's `remind`: off they go). */
  picked?: QuestTalk;
}

export interface StepDef {
  /** Where its things go, in the notebook. */
  to: QuestPic;
  /** Where its things go, in the world (the giver, the table). */
  at: Where;
  things: readonly ThingDef[];
  /** She picks some of `things`, and their order. Then `remind` of a thing is also said when its turn comes. */
  choose?: ChooseDef;
  /** Over the giver's head while this step is on (default: the icons of what's to do now). */
  bubble?: readonly string[];
  /** The giver asks for this step. The first step's is the opening conversation, when she first walks up. */
  start: QuestTalk;
  /**
   * Talking to the giver again during this step, followed by the `remind` of each thing still
   * missing. With neither, `start` plays again.
   */
  remind?: QuestTalk;
}

export interface QuestDef {
  /** Also the prefix of its story beats and its keepsake key. Never change it: saves keep it. */
  id: string;
  /** Whose page of the notebook it's on. */
  world: WorldId;
  /** Who asks, where. */
  giver: {
    who: SpeakerId;
    pic: QuestPic;
    at: Required<Where>;
    /** On her action button when she can talk to them. */
    icon: string;
  };
  title: MsgKey;
  /** What's left on the list once it's all done. */
  prize: QuestPic;
  /** Story beats that must have happened before anyone asks. */
  after?: readonly string[];
  steps: readonly StepDef[];
  /** The closing conversation, after the last thing. */
  done: QuestTalk;
  /** Talking to the giver once it's all done. */
  thanks?: QuestTalk;
  /** It ends in a photo she keeps (`Story.keepsake(id)`), shown on its line in the notebook. */
  keepsake?: boolean;
}

/** Helps TypeScript keep a definition's ids as literals, so `ctx.quests` checks them. */
export function defineQuest<const Q extends QuestDef>(q: Q): Q {
  return q;
}

/** How far she is with one quest (`Quests.state`). */
export interface QuestState {
  def: QuestDef;
  /** It can be offered: its `after` beats have happened and she has her notebook. */
  open: boolean;
  /** She has been asked, or has done some of it. */
  asked: boolean;
  /** The step she's on (`steps.length` when it's all done). */
  step: number;
  done: boolean;
  has(thing: string): boolean;
  /** The step she's on is waiting for her to pick (`StepDef.choose`): nothing to do in it yet. */
  choosing: ChooseDef | null;
  /** The things of the step she's on that are still to do (in her order, if she picked them). */
  missing: readonly ThingDef[];
  /** What she can do right now: all of `missing`, or only the next one of a plan she made. */
  now: readonly ThingDef[];
}
