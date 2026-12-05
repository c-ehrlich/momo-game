import { clip, type Clip } from "../../engine/anim/clip";

/**
 * Clips she plays on her own. Each only keys the parts it needs, so it layers over walking and
 * standing: she can wave while she runs.
 */
export const CLIPS: Record<string, Clip> = {
  /** バイバイ: right arm up, hand waving. Loops while held. */
  wave: clip("wave", (b) => {
    b.additive("head.rz", "body.rz");
    b.keys("armR.rx", [0, 0], [0.25, 0]);
    b.keys("armR.rz", [0, -0.18], [0.1, 0.05, "out"], [0.32, -2.5, "outBack"]);
    b.loop(0.32, 0.92);
    b.wave("armR.rz", 0.32, 0.92, { amp: 0.32, cycles: 2, mid: -2.5 });
    b.keys("armR.rz", [0.92, -2.5], [1.3, -0.18, "inOut"]);
    b.keys("head.rz", [0, 0], [0.3, -0.12, "out"], [0.92, -0.12], [1.3, 0]);
    b.keys("body.rz", [0, 0], [0.3, -0.04], [0.92, -0.04], [1.3, 0]);
    b.keys("smile", [0.1, 0], [0.3, 1], [0.95, 1], [1.3, 0]);
  }),
  /** やったー: a little crouch, then both arms up and a hop. */
  cheer: clip("cheer", (b) => {
    b.additive("body.rx", "head.rx");
    b.keys("crouch", [0, 0], [0.16, 0.45, "out"], [0.3, 0, "outBack"]);
    b.keys("tiptoe", [0.2, 0], [0.34, 1, "out"], [0.6, 0.3], [0.75, 1, "out"], [1.0, 0, "inOut"]);
    b.keys("body.rx", [0, 0], [0.16, 0.18, "out"], [0.34, -0.12, "outBack"], [1.0, 0]);
    b.keys("head.rx", [0.16, 0], [0.34, -0.25, "outBack"], [0.85, -0.25], [1.05, 0]);
    for (const [arm, s] of [
      ["armR", -1],
      ["armL", 1],
    ] as const) {
      b.keys(`${arm}.rx`, [0, 0], [0.3, 0]);
      b.keys(
        `${arm}.rz`,
        [0, s * 0.18],
        [0.16, s * 0.5, "out"],
        [0.36, s * 2.75, "outBack"],
        [0.55, s * 2.45],
        [0.75, s * 2.75, "out"],
        [0.9, s * 2.6],
        [1.15, s * 0.18, "inOut"],
      );
    }
    b.keys("smile", [0.2, 0], [0.34, 1], [0.95, 1], [1.15, 0]);
    b.event(0.3, "bounce", -5).event(0.72, "bounce", -4);
  }),
};
