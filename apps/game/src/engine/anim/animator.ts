import { Playhead, sample, type Clip, type ClipEvent } from "./clip";
import type { Rig } from "./rig";

export interface PlayOpts {
  /** Share a playhead with another character's clip (two halves of one interaction). */
  playhead?: Playhead;
  /** How often the loop section repeats (when the clip has one). */
  loops?: number;
  /** Seconds to blend in from the pose underneath, and back out at the end. */
  fadeIn?: number;
  fadeOut?: number;
  /** Play it left-handed. */
  mirror?: boolean;
  onEvent?: (e: ClipEvent) => void;
  onDone?: () => void;
}

/** One clip being played. */
export class Layer {
  weight = 0;
  private stopping = false;
  finished = false;

  constructor(
    readonly clip: Clip,
    readonly head: Playhead,
    readonly opts: PlayOpts,
  ) {}

  /** Blend out from wherever it is. */
  stop(fade = this.opts.fadeOut ?? 0.2) {
    this.stopping = true;
    this.opts.fadeOut = fade;
  }

  get ending() {
    return this.stopping || this.head.done;
  }
}

/**
 * Plays clips on a rig, on top of whatever pose is already there. A clip only touches the channels
 * it has tracks for, so a wave of the arm can play while she walks. Later layers go over earlier
 * ones. Call `update()` after the character's own animation code has posed it.
 */
export class Animator {
  readonly layers: Layer[] = [];

  constructor(readonly rig: Rig) {}

  play(clip: Clip, opts: PlayOpts = {}) {
    const head = opts.playhead ?? new Playhead(clip.length, clip.loop, opts.loops ?? 0);
    const layer = new Layer(clip, head, opts);
    this.layers.push(layer);
    return layer;
  }

  /** True while a clip plays (fading out counts). */
  get busy() {
    return this.layers.length > 0;
  }

  stopAll(fade = 0.2) {
    for (const l of this.layers) l.stop(fade);
  }

  /** `stamp` identifies the frame (the game clock), so shared playheads move once. */
  update(dt: number, stamp: number) {
    for (let i = 0; i < this.layers.length; i++) {
      const l = this.layers[i];
      l.head.advance(dt, stamp);
      if (l.opts.onEvent) {
        for (const [a, b] of l.head.spans) for (const e of l.clip.events) if (e.t > a && e.t <= b) l.opts.onEvent(e);
      }
      const fadeIn = l.opts.fadeIn ?? 0.15;
      const fadeOut = l.opts.fadeOut ?? 0.2;
      if (l.ending) l.weight = fadeOut > 0 ? Math.max(0, l.weight - dt / fadeOut) : 0;
      else l.weight = fadeIn > 0 ? Math.min(1, l.weight + dt / fadeIn) : 1;
      if (l.ending && l.weight <= 0) {
        this.layers.splice(i--, 1);
        l.finished = true;
        l.opts.onDone?.();
        continue;
      }
      const w = l.weight * l.weight * (3 - 2 * l.weight);
      for (const name in l.clip.tracks) {
        const tr = l.clip.tracks[name];
        this.rig.blend(name, sample(tr, l.head.t), w, tr.add, l.opts.mirror);
      }
    }
  }
}
