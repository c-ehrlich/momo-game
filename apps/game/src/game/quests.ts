import type { MsgKey } from "../i18n";
import type { HeldItem, ItemKind } from "./items";
import { DINNER_ASKED, DINNER_BREAD, DINNER_PHOTO, DINNER_SEATED, DINNER_TOMATO } from "./story";
import type { WorldId } from "./worlds/types";

/**
 * Quests: things people ask her to do. The places run them (`worlds/home/dinner.ts`) and record what
 * happened as story beats; here they're described as data, so the notebook
 * (`ui/notebook.ts`) and the camera can show them without knowing any of them.
 *
 * A quest is a few steps in order, and a step is one or more things she can do in any order. It's on
 * her list from the moment she's asked, and a step only once she has got that far.
 */

/** The people and things on quest lists, drawn from the game's own models (`ui/questPictures.ts`). */
export type QuestPic = "baba" | "jiji" | "bread" | "tomato" | "stew" | "camera" | "babaJiji";

export interface QuestThingDef {
  /** The story beat that ticks it off. */
  beat: string;
  pic: QuestPic;
  name: MsgKey;
  /** The item to bring: while she carries it, its line points to where it goes. */
  item?: ItemKind;
  /** It's a photo of any of these subjects (`snaps.ts`): it joins the wishes in the viewfinder. */
  photoOf?: readonly string[];
}

export interface QuestStepDef {
  /** Where its things go. */
  to: QuestPic;
  things: readonly QuestThingDef[];
}

export interface QuestDef {
  id: string;
  /** Whose page of the notebook it's on. */
  world: WorldId;
  /** Who asks. */
  who: QuestPic;
  title: MsgKey;
  /** What's left on the list once it's all done. */
  prize: QuestPic;
  /** She has been asked. Doing any of it counts too. */
  asked: string;
  steps: readonly QuestStepDef[];
  /** Where the save keeps the photo it ended in (a PhotoStore id), if it did. */
  keepsake?: "dinnerPhoto";
}

export const QUESTS: readonly QuestDef[] = [
  {
    id: "dinner",
    world: "japan",
    who: "baba",
    title: "quest.dinner",
    prize: "stew",
    asked: DINNER_ASKED,
    keepsake: "dinnerPhoto",
    steps: [
      {
        to: "baba",
        things: [
          { beat: DINNER_BREAD, pic: "bread", name: "quest.bread", item: "bread" },
          { beat: DINNER_TOMATO, pic: "tomato", name: "quest.tomato", item: "tomato" },
        ],
      },
      { to: "stew", things: [{ beat: DINNER_SEATED, pic: "jiji", name: "who.jiji" }] },
      {
        to: "babaJiji",
        things: [{ beat: DINNER_PHOTO, pic: "camera", name: "quest.photo", photoOf: ["baba", "jiji"] }],
      },
    ],
  },
];

const thingsOf = (q: QuestDef) => q.steps.flatMap((s) => s.things);

/** Every beat of a quest, being asked first. */
export const questBeats = (q: QuestDef) => [q.asked, ...thingsOf(q).map((x) => x.beat)];

/** Every beat of every quest (starting over forgets them). */
export const QUEST_BEATS: ReadonlySet<string> = new Set(QUESTS.flatMap(questBeats));

/** One thing to do. */
export interface QuestLine {
  def: QuestThingDef;
  done: boolean;
  /** Where it goes, when that's the next thing to know: she has it in her hand, or it's all that's left to do. */
  to?: QuestPic;
}

/** A quest she's on, or has finished. */
export interface Quest {
  def: QuestDef;
  /** The step she's on (`steps.length`: all done). */
  step: number;
  done: boolean;
  /** Everything up to the step she's on. */
  lines: QuestLine[];
  /** Only the step she's on. */
  now: QuestLine[];
}

/** Her quests: the unfinished ones first, and the one she last got further with before the others. */
export function questLog(story: readonly string[], held: HeldItem, defs: readonly QuestDef[] = QUESTS): Quest[] {
  const list: { q: Quest; latest: number }[] = [];
  for (const def of defs) {
    // Beats are in the order they happened.
    const latest = Math.max(...questBeats(def).map((b) => story.lastIndexOf(b)));
    if (latest < 0) continue;
    const has = (x: QuestThingDef) => story.includes(x.beat);
    const open = def.steps.findIndex((s) => !s.things.every(has));
    const step = open < 0 ? def.steps.length : open;
    const steps = def.steps.slice(0, step + 1).map((s) =>
      s.things.map((x): QuestLine => {
        const done = has(x);
        const here = !done && (s.things.length === 1 || (x.item !== undefined && x.item === held.kind));
        return { def: x, done, to: here ? s.to : undefined };
      }),
    );
    list.push({ q: { def, step, done: open < 0, lines: steps.flat(), now: steps[step] ?? [] }, latest });
  }
  list.sort((a, b) => +a.q.done - +b.q.done || b.latest - a.latest);
  return list.map((x) => x.q);
}
