/**
 * Dynamic resolution: steps render quality down when frames come late and back up when they have
 * been on time for a while.
 *
 * Each rung is a canvas pixel ratio plus MSAA samples for the post pass's buffer. Lowering the
 * pixel ratio makes the browser scale the canvas up, so the scene, the MSAA resolve and the post
 * pass all get cheaper together. Measured on a laptop iGPU with an iPad-sized canvas (Dec 2026),
 * GPU ms per frame in Vienna: 2×/4x 19.4, 2×/2x 12.3, 1.5×/2x 10.1, 1.25×/2x 7.5, 1×/2x 5.3.
 * MSAA goes first because at a 2× pixel ratio the ink outlines already hide most edge aliasing;
 * at 1× the outlines turn visibly steppy, so that is the last resort.
 *
 * The only signal is the time between frames, which works everywhere (Safari has no GPU timer
 * queries). A vsync-locked frame can't show headroom, so going up is a probe: try the next rung
 * after a calm spell, and if frames come late soon after, go back and wait twice as long before
 * trying that rung again.
 */

export interface Quality {
  /** Canvas pixels per CSS pixel (capped by the screen's own). */
  pixelRatio: number;
  /** MSAA samples of the offscreen buffer when the style has post-processing. */
  samples: number;
}

/** Best first. */
export const QUALITY_LADDER: readonly Quality[] = [
  { pixelRatio: 2, samples: 4 },
  { pixelRatio: 2, samples: 2 },
  { pixelRatio: 1.5, samples: 2 },
  { pixelRatio: 1.25, samples: 2 },
  { pixelRatio: 1, samples: 2 },
];

/** Seconds of frames judged together. */
const WINDOW = 0.75;
/** A frame is late when it took this many refresh intervals or more. */
const LATE = 1.4;
/** Share of a window's time lost to late frames that steps quality down (about 54 fps). */
const TOO_SLOW = 0.1;
/** Share of time lost that still counts as calm. */
const CALM = 0.02;
/** Seconds of calm before trying a better rung, at first and at most. */
const WAIT_FIRST = 4;
const WAIT_MAX = 120;
/** Dropping from a rung this soon (seconds) after stepping up to it counts as a failed try. */
const TRIAL = 20;
/** Seconds ignored after a change: reallocating the buffers hitches a frame or two. */
const SETTLE = 0.5;
/** The rung last settled on, so the next visit starts there instead of stuttering down to it. */
const STORE_KEY = "momo.quality.v1";

/** Never chase more than 60 fps: a 120 Hz screen still only needs 60 here. */
const MIN_INTERVAL = 1 / 60;

export class DynamicResolution {
  readonly levels: Quality[];
  /** Index into `levels` currently applied. */
  level = 0;
  /** A rung index to hold (dev panel, `?quality=`), or null to adapt. */
  pinned: number | null = null;
  /** Stop judging frames (loading, travel curtains): their hitches say nothing about the GPU. */
  paused = false;
  /** Called after every change, for the dev panel and the debug line. */
  onChange: ((level: number) => void) | null = null;

  private frames = 0;
  private late = 0;
  private t = 0;
  private dts: number[] = [];
  private calm = 0;
  /** Seconds since the last step up. */
  private sinceUp = Infinity;
  private settle = 0;
  private wait: number[];
  /** Shortest steady frame interval seen: the screen's refresh (or 1/60 if faster). */
  private interval = MIN_INTERVAL;
  private stuck = 0;

  constructor(
    private apply: (q: Quality) => void,
    screenRatio = window.devicePixelRatio || 1,
    ladder: readonly Quality[] = QUALITY_LADDER,
  ) {
    // A 1× screen can't show 2× or 1.5×: keep one rung for each distinct result.
    const seen = new Set<string>();
    this.levels = [];
    for (const q of ladder) {
      const eff = { pixelRatio: Math.min(q.pixelRatio, screenRatio), samples: q.samples };
      const key = `${eff.pixelRatio}/${eff.samples}`;
      if (seen.has(key)) continue;
      seen.add(key);
      this.levels.push(eff);
    }
    this.wait = this.levels.map(() => WAIT_FIRST);
    let saved = 0;
    try {
      saved = Number(localStorage.getItem(STORE_KEY)) || 0;
    } catch {
      // Storage blocked: start at the top.
    }
    this.set(Math.max(0, Math.min(this.levels.length - 1, saved)));
  }

  get quality() {
    return this.levels[this.level];
  }

  /** Hold one rung (or null to adapt again). */
  pin(level: number | null) {
    this.pinned = level === null ? null : Math.max(0, Math.min(this.levels.length - 1, level));
    if (this.pinned !== null) this.set(this.pinned);
    this.reset();
  }

  /** Feed the real time since the last frame, in seconds (before any clamping). */
  update(dt: number) {
    if (this.pinned !== null || this.paused || document.hidden) {
      this.reset();
      return;
    }
    // A gap over a second is a tab switch or a debugger, not the GPU.
    if (!(dt > 0) || dt > 1) return;
    this.sinceUp += dt;
    if (this.settle > 0) {
      this.settle -= dt;
      return;
    }
    this.frames++;
    this.t += dt;
    this.dts.push(dt);
    // Time lost: a frame that missed its refresh cost everything past one interval.
    if (dt > LATE * this.interval) this.late += dt - this.interval;
    if (this.t < WINDOW || this.frames < 10) return;

    const share = this.late / this.t;
    this.dts.sort((a, b) => a - b);
    const steady = this.dts[Math.floor(this.dts.length * 0.1)];
    const typical = this.dts[this.dts.length >> 1];
    // If even the second slowest frame was on time, one hitch explains the whole slowdown.
    // Discard that window without lowering quality or counting it toward a step up.
    const isolatedStall = share > TOO_SLOW && this.dts[this.frames - 2] <= LATE * this.interval;
    this.reset();
    if (isolatedStall) return;

    // Learn the refresh interval from the fastest steady frames. If even the cheapest rung keeps
    // missing it for a while, the screen is probably capped lower now (Low Power Mode runs Safari
    // at 30 fps), so take the current pace as the new interval.
    this.interval = Math.max(MIN_INTERVAL, Math.min(this.interval, steady));
    const last = this.levels.length - 1;
    if (this.level === last && share > TOO_SLOW) {
      if (++this.stuck >= 5) {
        this.interval = Math.max(MIN_INTERVAL, steady);
        this.stuck = 0;
      }
    } else this.stuck = 0;

    if (share > TOO_SLOW) {
      // A rung that didn't last after a step up waits twice as long before the next try.
      if (this.sinceUp < TRIAL) this.wait[this.level] = Math.min(WAIT_MAX, this.wait[this.level] * 2);
      this.calm = 0;
      // Far too slow (most frames take two refreshes or more): skip a rung.
      const step = typical > 2.5 * this.interval ? 2 : 1;
      if (this.level < last) this.set(Math.min(last, this.level + step));
      return;
    }
    this.calm = share <= CALM ? this.calm + WINDOW : 0;
    if (this.level > 0 && this.calm >= this.wait[this.level - 1]) {
      this.calm = 0;
      this.set(this.level - 1);
    }
  }

  private set(level: number) {
    if (level < this.level) this.sinceUp = 0;
    else if (level > this.level) this.sinceUp = Infinity;
    this.settle = SETTLE;
    this.level = level;
    this.apply(this.levels[level]);
    if (this.pinned === null)
      try {
        localStorage.setItem(STORE_KEY, String(level));
      } catch {
        // Not remembered; fine.
      }
    this.onChange?.(level);
  }

  private reset() {
    this.frames = 0;
    this.late = 0;
    this.t = 0;
    this.dts.length = 0;
  }
}

/** "2× · 4x MSAA" */
export function qualityLabel(q: Quality) {
  return `${q.pixelRatio}× · ${q.samples ? `${q.samples}x MSAA` : "no MSAA"}`;
}
