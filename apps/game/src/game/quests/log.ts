import type { HeldItem } from "../items";
import type { QuestDef, QuestPic, QuestState, StepDef, ThingDef } from "./types";

/**
 * Where she is with her quests, worked out from the story beats alone (`<quest>.asked`,
 * `<quest>.<thing>`, `<quest>.pick.<thing>`): one quest (`questState`), or her whole list as the
 * notebook shows it (`questLog`).
 */

const beatOf = (q: QuestDef, x: ThingDef) => `${q.id}.${x.id}`;
/** The story beat of picking a thing in a step where she chooses. */
export const pickBeat = (q: QuestDef, thing: ThingDef | string) =>
  `${q.id}.pick.${typeof thing === "string" ? thing : thing.id}`;

/**
 * What a step is made of: its things, or the ones she picked, in her order (null: she hasn't picked
 * yet). Beats are in the order they happened, so the order of her picks is the plan.
 */
export function stepThings(def: QuestDef, step: StepDef, story: readonly string[]): readonly ThingDef[] | null {
  if (!step.choose) return step.things;
  const picks = step.things
    .map((x) => ({ x, at: story.indexOf(pickBeat(def, x)) }))
    .filter((p) => p.at >= 0)
    .sort((a, b) => a.at - b.at);
  return picks.length >= step.choose.count ? picks.slice(0, step.choose.count).map((p) => p.x) : null;
}

/** How far she is with one quest. `open`: its `after` beats are there (the caller adds what else it needs). */
export function questState(def: QuestDef, story: readonly string[], open = true): QuestState {
  const has = (thing: string) => story.includes(`${def.id}.${thing}`);
  const things = def.steps.map((s) => stepThings(def, s, story));
  const first = things.findIndex((list) => !list?.every((x) => has(x.id)));
  const step = first < 0 ? def.steps.length : first;
  const missing = things[step]?.filter((x) => !has(x.id)) ?? [];
  const asked = story.includes(`${def.id}.asked`) || def.steps.some((s) => s.things.some((x) => has(x.id)));
  return {
    def,
    open: open && (def.after ?? []).every((b) => story.includes(b)),
    asked,
    step,
    done: first < 0,
    has,
    choosing: (first >= 0 && !things[step] && def.steps[step].choose) || null,
    missing,
    now: def.steps[step]?.choose ? missing.slice(0, 1) : missing,
  };
}

/** One thing to do, as a line in the notebook. */
export interface QuestLine {
  def: ThingDef;
  /** Its story beat (the line's key). */
  beat: string;
  done: boolean;
  /** Where it goes, when that's the next thing to know: she has it in her hand, or it's all that's left to do. */
  to?: QuestPic;
  /** Its place in the plan she made (1, 2, 3…). */
  nr?: number;
}

/** A quest she's on, or has finished. */
export interface Quest {
  def: QuestDef;
  /** The step she's on (`steps.length`: all done). */
  step: number;
  done: boolean;
  /** Everything up to the step she's on. */
  lines: QuestLine[];
  /** Only the step she's on (of a plan she made, what's done and the next thing). */
  now: QuestLine[];
}

/** Her quests: the unfinished ones first, and the one she last got further with before the others. */
export function questLog(story: readonly string[], held: HeldItem, defs: readonly QuestDef[]): Quest[] {
  const list: { q: Quest; latest: number }[] = [];
  for (const def of defs) {
    const st = questState(def, story);
    if (!st.asked) continue;
    // Beats are in the order they happened.
    const beats = [
      `${def.id}.asked`,
      ...def.steps.flatMap((s) => s.things.flatMap((x) => [pickBeat(def, x), beatOf(def, x)])),
    ];
    const latest = Math.max(...beats.map((b) => story.lastIndexOf(b)));
    const steps = def.steps.slice(0, st.step + 1).map((s): QuestLine[] => {
      const things = stepThings(def, s, story);
      if (!things) {
        const { pic, name, bubble } = s.choose!;
        return [{ def: { id: "pick", pic, name, icon: bubble[0] }, beat: `${def.id}.pick`, done: false }];
      }
      return things.map((x, i): QuestLine => {
        const done = st.has(x.id);
        const alone = s.things.length === 1;
        const here = !done && (alone || (x.item !== undefined && x.item === held.kind));
        return { def: x, beat: beatOf(def, x), done, to: here ? s.to : undefined, nr: s.choose && i + 1 };
      });
    });
    const now = (steps[st.step] ?? []).filter((l) => l.done || st.choosing || st.now.includes(l.def));
    list.push({ q: { def, step: st.step, done: st.done, lines: steps.flat(), now }, latest });
  }
  list.sort((a, b) => +a.q.done - +b.q.done || b.latest - a.latest);
  return list.map((x) => x.q);
}
