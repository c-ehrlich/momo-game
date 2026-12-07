import { clip, type Clip } from "../../../../engine/anim/clip";

/**
 * Clips for the field. Hands go to `rig.reach.R/L.target`, which the scene that plays the clip
 * sets (a tomato, the turnip's leaves, the person in front). Value channels the scenes read:
 * `can.tilt` (0..1, the watering can pours).
 *
 * Events: `chop` (the hoe hits the soil), `heave` (everyone pulls), `pluck`, `drop` (a seed falls),
 * `pour` / `stop` (water), `shake` (the tree), `no` (a head shake), `bounce`.
 */
export const FIELD_CLIPS = {
  /**
   * Jiji hoes: both hands on the handle in front, up over his head, and down into the soil. Loops.
   * The hoe follows his right hand.
   */
  hoe: clip("hoe", (b) => {
    const L0 = 0.5;
    const P = 1.5;
    const up = { r: -2.55, l: -2.45, bend: -0.06, crouch: 0 };
    const down = { r: -0.55, l: -0.45, bend: 0.4, crouch: 0.3 };
    const pose = (t: number, p: typeof up, ease: "inOut" | "in" | "out" = "inOut") => {
      b.key("armR.rx", t, p.r, ease).key("armL.rx", t, p.l, ease);
      b.key("body.rx", t, p.bend, ease).key("crouch", t, p.crouch, ease);
    };
    b.keys("armR.rz", [0, 0], [L0, 0.42], [L0 + P, 0.42], [L0 + P + 0.5, 0]);
    b.keys("armL.rz", [0, 0], [L0, -0.42], [L0 + P, -0.42], [L0 + P + 0.5, 0]);
    pose(0, { r: 0, l: 0, bend: 0, crouch: 0 });
    pose(L0, down);
    b.loop(L0, L0 + P);
    pose(L0 + 0.15, down);
    pose(L0 + 0.85, up, "out");
    pose(L0 + 1.1, up);
    pose(L0 + P, down, "in");
    b.event(L0 + P, "chop");
    b.keys("head.rx", [L0, 0.2], [L0 + 0.85, -0.05], [L0 + 1.1, -0.05], [L0 + P, 0.2, "in"], [L0 + P + 0.5, 0]);
    pose(L0 + P + 0.5, { r: 0, l: 0, bend: 0, crouch: 0 });
  }),

  /** まだまだ: not yet! A head shake and a wagging finger. */
  shakeHead: clip("shakeHead", (b) => {
    b.additive("head.ry", "body.rz");
    b.keys("armR.rx", [0, 0], [0.25, -1.9, "outBack"], [1.05, -1.9], [1.35, 0]);
    b.keys("armR.rz", [0, 0], [0.25, 0.25]);
    b.wave("armR.rz", 0.25, 1.05, { amp: 0.22, cycles: 3, mid: 0.25 });
    b.keys("armR.rz", [1.05, 0.25], [1.35, 0]);
    b.wave("head.ry", 0.1, 1.1, { amp: 0.32, cycles: 3, fade: true });
    b.keys("body.rz", [0, 0], [0.3, 0.04], [1.0, 0.04], [1.3, 0]);
    b.event(0.15, "no");
  }),

  /** Hands on the trunk and shake: loops until stopped. */
  shakeTree: clip("shakeTree", (b) => {
    b.additive("body.rz", "body.rx");
    b.keys("reachR", [0, 0], [0.35, 1, "outCubic"], [1.15, 1], [1.5, 0]);
    b.keys("reachL", [0, 0], [0.35, 1, "outCubic"], [1.15, 1], [1.5, 0]);
    b.keys("look", [0, 0], [0.3, 1], [1.15, 1], [1.4, 0]);
    b.loop(0.35, 1.15);
    b.wave("body.rz", 0.35, 1.15, { amp: 0.07, cycles: 4 });
    b.wave("body.rx", 0.35, 1.15, { amp: 0.05, cycles: 2 });
    b.event(0.4, "shake").event(0.8, "shake");
  }),

  /**
   * Grab hold (of turnip leaves, a vine, the person in front) with both hands, crouched a little and
   * leaning back. The loop just holds; `heave` goes over it for each pull.
   */
  grab: clip("grab", (b) => {
    const hold = (ch: string, v: number) => b.keys(ch, [0, 0], [0.35, v, "outCubic"], [0.4, v], [1.4, v], [1.8, 0]);
    hold("reachR", 1);
    hold("reachL", 1);
    hold("crouch", 0.35);
    hold("body.rx", -0.1);
    hold("look", 1);
    b.loop(0.4, 1.4);
  }),

  /** One big pull, layered over `grab`: lean back hard, wobble with the strain, ease off. */
  heave: clip("heave", (b) => {
    b.additive("body.rx", "body.rz", "crouch", "head.rx");
    b.keys("body.rx", [0, 0], [0.12, 0.08, "out"], [0.35, -0.38, "outBack"], [0.85, -0.3], [1.2, 0, "inOut"]);
    b.keys("crouch", [0, 0], [0.12, 0.12], [0.35, 0.18], [1.2, 0]);
    b.wave("body.rz", 0.35, 0.85, { amp: 0.06, cycles: 4 });
    b.keys("head.rx", [0, 0], [0.35, -0.25, "out"], [0.85, -0.2], [1.2, 0]);
    b.keys("smile", [0.2, 0], [0.35, 1], [0.9, 1], [1.1, 0]);
    b.event(0.3, "heave");
  }),

  /** Pick something with the right hand: reach, a little tug, and pull it back. `pluck` when it comes off. */
  pluck: clip("pluck", (b) => {
    b.additive("body.rx", "armR.rx");
    b.keys("reachR", [0, 0], [0.35, 1, "outCubic"], [0.5, 1], [0.8, 0, "inOut"]);
    b.keys("look", [0, 0], [0.2, 1], [0.6, 1], [0.95, 0]);
    b.keys("body.rx", [0.35, 0], [0.48, -0.12, "out"], [0.8, 0]);
    b.keys("armR.rx", [0.45, 0], [0.6, 0.4, "out"], [0.9, 0]);
    b.keys("tiptoe", [0.5, 0], [0.62, 0.5, "out"], [0.8, 0]);
    b.keys("smile", [0.5, 0], [0.6, 1], [1.0, 1], [1.2, 0]);
    b.event(0.48, "pluck").event(0.6, "bounce", 3);
  }),

  /**
   * Pull up a carrot with both hands: crouch and grip the leaves, two tugs that won't shift it
   * (`tug`, trembling with the strain), then wind up and yank (`pop`, leaning right back).
   */
  yank: clip("yank", (b) => {
    b.additive("body.rx", "body.rz", "head.rx");
    b.keys("reachR", [0, 0], [0.35, 1, "outCubic"], [1.72, 1], [1.9, 0, "out"]);
    b.keys("reachL", [0, 0], [0.35, 1, "outCubic"], [1.72, 1], [1.9, 0, "out"]);
    b.keys("look", [0, 0], [0.25, 1], [1.72, 1], [2.0, 0]);
    b.keys(
      "crouch",
      [0, 0],
      [0.35, 0.5, "outCubic"],
      [0.6, 0.38],
      [0.8, 0.48],
      [1.15, 0.34],
      [1.35, 0.46],
      [1.55, 0.58, "inOut"],
      [1.75, 0.2, "out"],
      [2.2, 0],
    );
    b.keys(
      "body.rx",
      [0, 0],
      [0.35, 0.18],
      [0.6, -0.14, "out"],
      [0.8, 0.12],
      [1.15, -0.22, "out"],
      [1.35, 0.1],
      [1.55, 0.24, "inOut"],
      [1.75, -0.5, "outBack"],
      [2.2, 0],
    );
    b.wave("body.rz", 0.45, 1.5, { amp: 0.035, cycles: 7 });
    b.keys("head.rx", [0.45, 0], [0.6, -0.2], [1.1, -0.25], [1.5, 0.1], [1.75, -0.35, "out"], [2.2, 0]);
    // Eyes squeezed with the effort.
    b.keys("smile", [0.4, 0], [0.55, 1], [1.8, 1], [2.1, 0]);
    b.event(0.6, "tug").event(1.15, "tug").event(1.72, "pop");
  }),

  /**
   * Hold out what she just pulled, in the right hand, out in front and to the side (above her
   * shoulder her big head would hide it), with a hop and a little shake: look what I got!
   */
  showOff: clip("showOff", (b) => {
    b.keys("armR.rx", [0, 0], [0.3, -1.75, "outBack"], [1.35, -1.75], [1.65, 0, "inOut"]);
    b.keys("armR.rz", [0, -0.18], [0.3, -0.75, "outBack"]);
    b.wave("armR.rz", 0.35, 1.35, { amp: 0.12, cycles: 3, mid: -0.75 });
    b.keys("armR.rz", [1.35, -0.75], [1.65, -0.18, "inOut"]);
    b.keys("armL.rz", [0, 0.18], [0.3, 0.6, "outBack"], [1.35, 0.6], [1.65, 0.18]);
    b.keys("tiptoe", [0, 0], [0.3, 0.6, "out"], [0.55, 0.2], [0.8, 0.6], [1.35, 0.3], [1.65, 0]);
    b.keys("head.rz", [0, 0], [0.3, 0.1, "out"], [1.35, 0.1], [1.65, 0]);
    b.keys("smile", [0, 0], [0.2, 1], [1.4, 1], [1.65, 0]);
    b.event(0.3, "bounce", 4).event(0.8, "bounce", 3);
  }),

  /** A gentle tug at something that won't come: reach, tug tug, let go. */
  tug: clip("tug", (b) => {
    b.additive("body.rx");
    b.keys("reachR", [0, 0], [0.35, 1, "outCubic"], [0.9, 1], [1.15, 0]);
    b.keys("look", [0, 0], [0.2, 1], [1.0, 1], [1.2, 0]);
    b.keys("body.rx", [0.35, 0], [0.45, -0.08], [0.55, 0], [0.65, -0.08], [0.75, 0]);
    b.event(0.45, "tug").event(0.65, "tug");
  }),

  /** Crouch down and drop a seed in the hole. */
  seed: clip("seed", (b) => {
    b.keys("reachR", [0, 0], [0.4, 1, "outCubic"], [0.75, 1], [1.0, 0]);
    b.keys("crouch", [0, 0], [0.4, 0.6, "outBack"], [0.75, 0.6], [1.0, 0, "inOut"]);
    b.keys("look", [0, 0], [0.25, 1], [0.8, 1], [1.0, 0]);
    b.keys("smile", [0.6, 0], [0.7, 1], [1.0, 1], [1.2, 0]);
    b.event(0.55, "drop").event(1.0, "bounce", 2);
  }),

  /** Hold the watering can out and tip it over the plot. */
  water: clip("water", (b) => {
    b.keys("reachR", [0, 0], [0.35, 1, "outCubic"], [1.6, 1], [1.9, 0]);
    b.keys("can.tilt", [0.3, 0], [0.5, 1, "out"], [1.45, 1], [1.65, 0]);
    b.keys("look", [0, 0], [0.25, 1], [1.6, 1], [1.9, 0]);
    b.keys("smile", [0.6, 0], [0.75, 1], [1.6, 1], [1.9, 0]);
    b.event(0.45, "pour").event(1.5, "stop");
  }),
} satisfies Record<string, Clip>;
