import type { Params } from "../../i18n";
import type { Person } from "../family/types";

/** Who can talk: Momo (`hero`, shown under the name the player gave her) and her family. */
export type SpeakerId = "hero" | Person["id"];

/** How they feel while they say it: the portrait's face and how it moves (`ui/talk/expressions.ts`). Most lines are `calm`. */
export const MOODS = ["calm", "happy", "wow", "love", "ask"] as const;
export type Mood = (typeof MOODS)[number];

/**
 * One bubble of text, in every language. `{name}` is her name; other `{placeholders}` are passed to
 * `ctx.talk`. Words between *stars* are colored and hop. Japanese is hiragana and katakana only,
 * with spaces between words (lines break there).
 */
export interface Line {
  who: SpeakerId;
  en: string;
  ja: string;
  /** Only for the moments that matter: leave it out and they are calm. The same one twice in a row just goes on. */
  mood?: Mood;
  /** A clip the speaker plays in the world as the line starts. */
  act?: "wave" | "cheer";
  /**
   * A picture in the bubble: what the line asks for (🥐, 🍅, 📷). Every line that asks her to bring
   * or do something has one, so it's clear without reading.
   */
  icon?: string;
}

type SameParams<L> = L extends { en: infer E extends string; ja: infer J extends string }
  ? [Params<E>, Params<J>] extends [Params<J>, Params<E>]
    ? unknown
    : { ja: `needs the same {placeholders} as en: ${Params<E> | Params<J>}` }
  : unknown;

/** A conversation: its lines, checked so every language has the same placeholders. */
export function lines<const L extends readonly Line[]>(...l: L & { [I in keyof L]: SameParams<L[I]> }): L {
  return l;
}
