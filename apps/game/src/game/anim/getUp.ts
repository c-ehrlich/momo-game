import { clip, type Clip, type ClipBuilder } from "../../engine/anim/clip";

/** Arms as the player poses them sitting or lying: [rx, rz] of the left arm (the right mirrors it). */
const REST: [number, number] = [-0.35, 0.1];
const STAND: [number, number] = [0, 0.18];

/**
 * Getting out of bed, played by `Player.getUp`. Besides arms and head, the clip keys a few plain
 * channels that the player turns into her body's placement (it alone knows where the bed and her
 * feet are):
 *
 * - `bed.lie` (1..0): lying flat on her back, tipped about the hips, to sitting up with her legs out.
 * - `bed.legs` (1..0): legs straight out in front, to straight down.
 * - `bed.hop` (0..1): hips over the bed, to standing where her body is (beside the bed).
 * - `bed.lift`: meters added to the hips (the arc of the hop).
 * - `bed.eyes` (0..1): eyes shut, to open.
 * - `bed.face` (0..1): after landing, turn from where she hopped to face the camera.
 *
 * Every channel ends where standing is, so when the clip ends nothing pops. Events: `yawn`,
 * `hop`, `land`, `cheer`.
 */
export const GET_UP = {
  /** The morning: eyes open, a big stretch and a yawn, sit up, rub her eyes, hop out of bed. */
  morning: clip("getUp", (b) => {
    b.keys("bed.eyes", [0.5, 0], [0.6, 0.55, "out"], [0.7, 0.1], [0.82, 0.1], [0.95, 1, "out"]);

    // Stretch, lying down: arms out wide and long (straight over her head they'd hide behind it), a wriggle.
    b.event(1.0, "yawn");
    arms(b, 0.9, REST);
    arms(b, 1.4, [0.1, 1.95], "outBack");
    arms(b, 1.9, [0.0, 1.8]);
    reach(b, [0.9, 1], [1.4, 1.3, "out"], [1.9, 1.25], [2.3, 1]);
    b.keys("body.rz", [0.9, 0], [1.25, 0.06], [1.55, -0.06], [1.9, 0]);
    b.keys("head.rz", [0.9, 0], [1.25, -0.1], [1.55, 0.1], [1.9, 0]);
    b.keys("smile", [0.95, 0], [1.2, 1], [1.85, 1], [2.1, 0]);
    b.event(1.35, "bounce", 3);

    // Sit up, swinging a little past upright; arms come down to her lap.
    b.keys("bed.lie", [2.0, 1], [2.65, 0, "inOut"]);
    b.keys("body.rx", [2.0, 0], [2.65, 0.22, "out"], [2.95, 0, "inOut"]);
    arms(b, 2.55, REST, "out");

    // Rub her eyes with both fists, head wobbling along.
    arms(b, 3.0, REST);
    arms(b, 3.3, [-2.3, -0.5], "out");
    b.wave("armR.rz", 3.3, 3.9, { amp: 0.12, cycles: 3, mid: 0.5 });
    b.wave("armL.rz", 3.3, 3.9, { amp: -0.12, cycles: 3, mid: -0.5 });
    arms(b, 3.9, [-2.3, -0.5]);
    arms(b, 4.15, REST);
    reach(b, [3.0, 1], [3.3, 1.25, "out"], [3.9, 1.25], [4.15, 1]);
    b.keys("head.rz", [3.0, 0], [3.35, -0.1, "out"], [3.6, 0.1], [3.9, -0.05], [4.15, 0]);
    b.keys("bed.eyes", [3.25, 1], [3.35, 0.2], [4.0, 0.2], [4.1, 1]);

    hop(b, 4.25, true);
  }),

  /** Up at once (she pushed the stick while lying down): sit up and hop out. */
  quick: clip("getUpQuick", (b) => {
    b.keys("bed.eyes", [0, 0], [0.15, 1, "out"]);
    arms(b, 0, REST);
    b.keys("bed.lie", [0, 1], [0.4, 0, "out"]);
    hop(b, 0.3);
  }),
} satisfies Record<string, Clip>;

function arms(
  b: ClipBuilder,
  t: number,
  [rx, rz]: [number, number],
  ease: Parameters<ClipBuilder["key"]>[3] = "inOut",
) {
  b.key("armL.rx", t, rx, ease).key("armR.rx", t, rx, ease);
  b.key("armL.rz", t, rz, ease).key("armR.rz", t, -rz, ease);
}

/** Both arms longer (as the rig stretches them to reach). */
function reach(b: ClipBuilder, ...ks: [t: number, v: number, ease?: Parameters<ClipBuilder["key"]>[3]][]) {
  b.keys("armL.sy", ...ks).keys("armR.sy", ...ks);
}

/**
 * Lean in, arms back, and hop from the bed to where she stands. Starts at `t`, lasts about a
 * second; with `cheer`, she then turns to the camera and throws her arms up (good morning!).
 */
function hop(b: ClipBuilder, t: number, cheer = false) {
  b.keys(
    "body.rx",
    [t, 0],
    [t + 0.25, 0.35, "inOut"],
    [t + 0.45, -0.1, "out"],
    [t + 0.75, 0.12, "out"],
    [t + 1.0, 0, "inOut"],
  );
  arms(b, t + 0.25, [0.6, 0.25]);
  b.key("bed.hop", t + 0.3, 0).key("bed.hop", t + 0.72, 1, "inOut");
  b.keys("bed.lift", [t + 0.3, 0], [t + 0.5, 0.24, "out"], [t + 0.72, 0, "in"]);
  b.keys("bed.legs", [t + 0.25, 1], [t + 0.55, 0, "out"]);
  arms(b, t + 0.5, [-0.4, 0.9], "out");
  b.event(t + 0.3, "hop").event(t + 0.72, "land");
  if (!cheer) {
    arms(b, t + 1.05, STAND, "inOut");
    b.keys("smile", [t + 0.6, 0], [t + 0.75, 1], [t + 1.3, 1], [t + 1.6, 0]);
    return;
  }
  b.keys("bed.face", [t + 0.75, 0], [t + 1.15, 1, "inOut"]);
  arms(b, t + 1.0, STAND, "inOut");
  arms(b, t + 1.35, [0, 2.5], "outBack");
  arms(b, t + 1.85, [0, 2.4]);
  arms(b, t + 2.25, STAND, "inOut");
  b.keys("body.rx", [t + 1.15, 0], [t + 1.3, 0.12, "out"], [t + 1.5, -0.1, "outBack"], [t + 2.1, 0]);
  b.keys("smile", [t + 0.6, 0], [t + 0.75, 1], [t + 2.0, 1], [t + 2.35, 0]);
  b.event(t + 1.3, "bounce", -5).event(t + 1.3, "cheer");
}
