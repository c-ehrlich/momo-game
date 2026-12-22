import type { HeldItem } from "../items";
import type { QuestDef, QuestPic, QuestState, ThingDef } from "./types";

/**
 * Where she is with her quests, worked out from the story beats alone (`<quest>.asked`,
 * `<quest>.<thing>`): one quest (`questState`), or her whole list as the notebook shows it
 * (`questLog`).
 */

const beatOf = (q: QuestDef, x: ThingDef) => `${q.id}.${x.id}`;

/** How far she is with one quest. `open`: its `after` beats are there (the caller adds what else it needs). */
export function questState(def: QuestDef, story: readonly string[], open = true): QuestState {
  const has = (thing: string) => story.includes(`${def.id}.${thing}`);
  const first = def.steps.findIndex((s) => !s.things.every((x) => has(x.id)));
  const step = first < 0 ? def.steps.length : first;
  const asked = story.includes(`${def.id}.asked`) || def.steps.some((s) => s.things.some((x) => has(x.id)));
  return {
    def,
    open: open && (def.after ?? []).every((b) => story.includes(b)),
    asked,
    step,
    done: first < 0,
    has,
    missing: def.steps[step]?.things.filter((x) => !has(x.id)) ?? [],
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
export function questLog(story: readonly string[], held: HeldItem, defs: readonly QuestDef[]): Quest[] {
  const list: { q: Quest; latest: number }[] = [];
  for (const def of defs) {
    const st = questState(def, story);
    if (!st.asked) continue;
    // Beats are in the order they happened.
    const beats = [`${def.id}.asked`, ...def.steps.flatMap((s) => s.things.map((x) => beatOf(def, x)))];
    const latest = Math.max(...beats.map((b) => story.lastIndexOf(b)));
    const steps = def.steps.slice(0, st.step + 1).map((s) =>
      s.things.map((x): QuestLine => {
        const done = st.has(x.id);
        const here = !done && (s.things.length === 1 || (x.item !== undefined && x.item === held.kind));
        return { def: x, beat: beatOf(def, x), done, to: here ? s.to : undefined };
      }),
    );
    list.push({ q: { def, step: st.step, done: st.done, lines: steps.flat(), now: steps[st.step] ?? [] }, latest });
  }
  list.sort((a, b) => +a.q.done - +b.q.done || b.latest - a.latest);
  return list.map((x) => x.q);
}
