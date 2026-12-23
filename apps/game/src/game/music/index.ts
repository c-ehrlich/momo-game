import type { Sfx } from "../../engine/audio";
import { FESTIVAL } from "./festival";
import { BAR, type Beat, type Track } from "./types";

/** Every piece of music in the game. */
export const TRACKS = { festival: FESTIVAL } satisfies Record<string, Track>;
export type TrackId = keyof typeof TRACKS;

/** What the dev panel's Sound tab can change while music plays. */
export const MUSIC = {
  /** Tempo: 1 is as written. */
  speed: 1,
  /** Instruments that are off, as `<track>.<layer>`. */
  off: new Set<string>(),
  /** The panel is playing something itself, so the level's own music waits. */
  preview: null as TrackId | null,
};

/** Too quiet to bother. */
const SILENT = 0.02;

/** Plays one track in a loop while it's loud enough to hear. Give it time with `update`. */
export class Music {
  private clock = 0;
  private eased = 0;
  /** The next sixteenth. */
  private step = 0;

  constructor(
    private sfx: Sfx,
    readonly id: TrackId,
    private o: { onBeat?: (beat: "big" | "small") => void; preview?: boolean } = {},
  ) {}

  /** The bar that's playing, from 0. */
  get bar() {
    const { bars } = TRACKS[this.id];
    return Math.floor((this.step + bars * BAR - 1) / BAR) % bars;
  }
  seek(bar: number) {
    this.step = bar * BAR;
    this.clock = 0;
  }

  /** `volume` is where the loudness eases to (0: fades out and pauses there). */
  update(dt: number, volume: number) {
    this.eased += (volume - this.eased) * (1 - Math.exp(-2.5 * dt));
    if (this.eased < SILENT || (MUSIC.preview && !this.o.preview)) return;
    const track: Track = TRACKS[this.id];
    const sixteenth = 60 / track.bpm / 4 / MUSIC.speed;
    this.clock += dt;
    while (this.clock >= sixteenth) {
      this.clock -= sixteenth;
      const beat: Beat = track.play({
        sfx: this.sfx,
        step: this.step,
        sixteenth,
        vol: (layer) => (MUSIC.off.has(`${this.id}.${layer}`) ? 0 : this.eased),
      });
      if (beat) this.o.onBeat?.(beat);
      this.step = (this.step + 1) % (track.bars * BAR);
    }
  }
}
