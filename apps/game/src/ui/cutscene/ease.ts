/** Timeline helpers: everything in the flight is a pure function of its clock, so it can be scrubbed. */

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** 0 before `a`, 1 after `b`, linear between. */
export const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
/** 1 at `at`, falling to 0 over `len`. */
export const pulse = (t: number, at: number, len: number) => (t >= at && t < at + len ? 1 - (t - at) / len : 0);
export const E = {
  out: (k: number) => 1 - (1 - k) ** 3,
  inOut: (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2),
  back: (k: number) => 1 + 3.2 * (k - 1) ** 3 + 2.2 * (k - 1) ** 2,
  elastic: (k: number) =>
    k <= 0 ? 0 : k >= 1 ? 1 : 2 ** (-10 * k) * Math.sin((k * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1,
};
