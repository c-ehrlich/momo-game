/** Easing curves for keys: each maps 0..1 to 0..1 (some overshoot on the way). */
export const EASE = {
  linear: (t: number) => t,
  /** Slow start. */
  in: (t: number) => t * t,
  /** Slow end. */
  out: (t: number) => 1 - (1 - t) * (1 - t),
  /** Slow start and end: the default for moving between poses. */
  inOut: (t: number) => t * t * (3 - 2 * t),
  inCubic: (t: number) => t * t * t,
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  /** Pulls back a little before it goes (anticipation). */
  inBack: (t: number) => 2.70158 * t * t * t - 1.70158 * t * t,
  /** Shoots past the pose and settles (follow-through). */
  outBack: (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  /** Wobbles into place. */
  outElastic: (t: number) =>
    t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1,
  /** Stays at the old value, then jumps. */
  hold: (t: number) => (t < 1 ? 0 : 1),
} as const;

export type EaseName = keyof typeof EASE;

/**
 * A damped spring around a target, for motion that reacts instead of being keyed: a head that dips
 * under a pat and bounces back, ears, tails. `kick()` gives it a shove.
 */
export class Spring {
  x = 0;
  v = 0;

  constructor(
    public stiffness = 220,
    public damping = 14,
  ) {}

  kick(v: number) {
    this.v += v;
  }

  step(dt: number, target = 0) {
    // Two half steps: stays stable at 30 fps with stiff springs.
    const h = Math.min(dt, 1 / 30) / 2;
    for (let i = 0; i < 2; i++) {
      this.v += ((target - this.x) * this.stiffness - this.v * this.damping) * h;
      this.x += this.v * h;
    }
    if (!Number.isFinite(this.x)) this.x = this.v = 0;
    return this.x;
  }
}
