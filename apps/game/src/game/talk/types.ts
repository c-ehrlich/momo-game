import type { Params } from "../../i18n";
import type { Person } from "../family/types";

/** Who can talk: Momo (`hero`, shown under the name the player gave her) and her family. */
export type SpeakerId = "hero" | Person["id"];

/** How they look while they say it: the portrait's pose, and the little sign popping up beside it. */
export type Mood = "calm" | "happy" | "wow" | "love" | "ask";

/**
 * One bubble of text, in every language. `{name}` is her name; other `{placeholders}` are passed to
 * `ctx.talk`. Words between *stars* are colored and hop. Japanese is hiragana and katakana only,
 * with spaces between words (lines break there).
 */
export interface Line {
  who: SpeakerId;
  en: string;
  ja: string;
  mood?: Mood;
  /** A picture of what it's about, so she can follow without reading. */
  icon?: string;
  /** A clip the speaker plays in the world as the line starts. */
  act?: "wave" | "cheer";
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
