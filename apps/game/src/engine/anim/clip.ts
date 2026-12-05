import { EASE, type EaseName } from "./ease";

/** At `t` seconds the channel is `v`. `ease` shapes the way into this key from the one before. */
export type Key = { t: number; v: number; ease: EaseName };

export interface Track {
  keys: Key[];
  /** Added to the pose under it instead of replacing it (so breathing and bobbing show through). */
  add: boolean;
}

/** Something that happens at a moment of the clip: a sound, hearts, a squash. The player of the clip decides what. */
export interface ClipEvent {
  t: number;
  name: string;
  value: number;
}

/**
 * A short animation as data: one track of keys per channel (`armR.rx`, `crouch`, `hand.lift`…),
 * plus events. Channels are whatever the rig that plays it understands; channels it doesn't know
 * become plain numbers on the rig that game code can read (the hand's path over a cat, say).
 *
 * `loop` is the section that repeats while the clip is held: what comes before is the intro, what
 * comes after the outro.
 */
export interface Clip {
  name: string;
  length: number;
  loop: [number, number] | null;
  tracks: Record<string, Track>;
  events: ClipEvent[];
}

export function sample(track: Track, t: number) {
  const k = track.keys;
  if (t <= k[0].t) return k[0].v;
  for (let i = 1; i < k.length; i++) {
    const b = k[i];
    if (t > b.t) continue;
    const a = k[i - 1];
    const span = b.t - a.t;
    return span <= 0 ? b.v : a.v + (b.v - a.v) * EASE[b.ease]((t - a.t) / span);
  }
  return k[k.length - 1].v;
}

/** Channel values at one moment. */
export type Pose = Record<string, number>;

/**
 * Write a clip pose to pose, the way an animator blocks it out: `pose(t, {...})` keys several
 * channels at once, `key()` one channel (to offset its timing from the rest, for overlap).
 */
export class ClipBuilder {
  private tracks: Record<string, Track> = {};
  private events: ClipEvent[] = [];
  private loopAt: [number, number] | null = null;
  private end = 0;
  private adds = new Set<string>();

  key(channel: string, t: number, v: number, ease: EaseName = "inOut") {
    (this.tracks[channel] ??= { keys: [], add: false }).keys.push({ t, v, ease });
    this.end = Math.max(this.end, t);
    return this;
  }

  /** Several keys on one channel: `keys("hand.lift", [0.5, 0], [0.65, 0.07, "out"], …)`. */
  keys(channel: string, ...ks: [t: number, v: number, ease?: EaseName][]) {
    for (const [t, v, ease] of ks) this.key(channel, t, v, ease);
    return this;
  }

  pose(t: number, values: Pose, ease: EaseName = "inOut") {
    for (const [ch, v] of Object.entries(values)) this.key(ch, t, v, ease);
    return this;
  }

  /** A wiggle between `t0` and `t1`: `cycles` whole sine waves of size `amp` around `mid`. */
  wave(channel: string, t0: number, t1: number, o: { amp: number; cycles: number; mid?: number; fade?: boolean }) {
    const n = Math.max(1, Math.round(o.cycles)) * 4;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      // Whole cycles, so it ends where it began (and loops cleanly).
      const edge = o.fade ? Math.sin(u * Math.PI) : 1;
      this.key(
        channel,
        t0 + (t1 - t0) * u,
        (o.mid ?? 0) + Math.sin(u * o.cycles * Math.PI * 2) * o.amp * edge,
        "inOut",
      );
    }
    return this;
  }

  /** These channels add to the pose under them instead of replacing it. */
  additive(...channels: string[]) {
    for (const c of channels) this.adds.add(c);
    return this;
  }

  loop(t0: number, t1: number) {
    this.loopAt = [t0, t1];
    return this;
  }

  event(t: number, name: string, value = 1) {
    this.events.push({ t, name, value });
    this.end = Math.max(this.end, t);
    return this;
  }

  /** The clip lasts at least this long (otherwise: until its last key). */
  length(t: number) {
    this.end = Math.max(this.end, t);
    return this;
  }

  build(name: string): Clip {
    for (const [ch, tr] of Object.entries(this.tracks)) {
      tr.keys.sort((a, b) => a.t - b.t);
      tr.add = this.adds.has(ch);
    }
    this.events.sort((a, b) => a.t - b.t);
    const c: Clip = { name, length: this.end, loop: this.loopAt, tracks: this.tracks, events: this.events };
    if (c.loop && import.meta.env.DEV) {
      // A loop must end in the pose it starts in, or it pops when it wraps.
      for (const [ch, tr] of Object.entries(c.tracks)) {
        const d = Math.abs(sample(tr, c.loop[0]) - sample(tr, c.loop[1]));
        if (d > 1e-3) console.warn(`clip ${name}: ${ch} jumps by ${d.toFixed(3)} where the loop wraps`);
      }
    }
    return c;
  }
}

export function clip(name: string, write: (b: ClipBuilder) => void): Clip {
  const b = new ClipBuilder();
  write(b);
  return b.build(name);
}

/**
 * Where a clip is in time. Two characters playing two halves of one interaction share a playhead,
 * so they can't drift apart; whoever updates first in a frame moves it.
 */
export class Playhead {
  t = 0;
  rate = 1;
  paused = false;
  done = false;
  /** How many more times the loop section repeats before the outro. */
  loops: number;
  /** The stretches of clip time covered this frame (two when the loop wrapped), for events. */
  readonly spans: [number, number][] = [];
  private stamp = NaN;
  private started = false;

  constructor(
    readonly length: number,
    readonly loop: [number, number] | null = null,
    loops = 0,
  ) {
    this.loops = loop ? loops : 0;
  }

  /** Move on by `dt`. `stamp` identifies the frame (the game clock): a second call with the same stamp does nothing. */
  advance(dt: number, stamp: number) {
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    this.spans.length = 0;
    if (this.done || this.paused) return;
    // Events at t = 0 fire on the first frame.
    const from = this.started ? this.t : -1e-6;
    this.started = true;
    let to = this.t + dt * this.rate;
    if (this.loop && this.loops > 0 && this.t <= this.loop[1] && to >= this.loop[1]) {
      this.spans.push([from, this.loop[1]]);
      to = this.loop[0] + (to - this.loop[1]);
      this.loops--;
      this.spans.push([this.loop[0], to]);
    } else {
      if (to >= this.length) {
        to = this.length;
        this.done = true;
      }
      this.spans.push([from, to]);
    }
    this.t = to;
  }

  /** Jump to a time (scrubbing). No events fire. */
  seek(t: number) {
    this.t = Math.max(0, Math.min(this.length, t));
    this.done = false;
    this.started = true;
    this.spans.length = 0;
  }

  /** Skip the remaining loops and go on to the outro when the current pass ends. */
  finish() {
    this.loops = 0;
  }

  get section(): "intro" | "loop" | "outro" {
    if (!this.loop || this.t < this.loop[0]) return "intro";
    return this.t < this.loop[1] || this.loops > 0 ? "loop" : "outro";
  }
}
