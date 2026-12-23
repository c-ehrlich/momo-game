import type { Sfx } from "../../engine/audio";

/** Sixteenths in a bar. */
export const BAR = 16;

/** A beat the level can move to: whoever plays the drum hits it. */
export type Beat = "big" | "small" | null;

/** A piece of music: a loop of sixteenths, synthesized note by note on the `music` bus. */
export interface Track {
  name: string;
  icon: string;
  /** Quarter notes a minute. */
  bpm: number;
  /** How many bars until it starts over. */
  bars: number;
  /** Its instruments; each asks `vol(layer)` how loud it is. */
  layers: readonly string[];
  /** Sound what starts on this sixteenth. */
  play(o: {
    sfx: Sfx;
    /** 0 … bars × 16 − 1. */
    step: number;
    /** Seconds a sixteenth lasts now. */
    sixteenth: number;
    vol: (layer: string) => number;
  }): Beat;
}
