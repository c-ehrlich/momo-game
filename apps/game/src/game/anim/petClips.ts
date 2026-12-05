import { clip, type Clip } from "../../engine/anim/clip";

/**
 * The petting animations. Each is a pair of clips on one timeline: what she does and what the
 * animal does, sharing a playhead so they stay in step. Intro (she leans in, her hand lands), a
 * loop that repeats for as long as she keeps petting, outro (she stands up, it looks up at her).
 *
 * Her clips move her hand with three numbers the scene turns into a point on the animal:
 * `hand.along` (0..1 along the style's spots), `hand.lift` (meters off the fur) and `hand.side`
 * (meters sideways, for scratching). `reachR` makes the hand go there (played mirrored when her
 * right hand is full). Events: `pat` and `touch` (hand lands), `purr`, `burst`, `meow`, `chirp`,
 * `bounce`.
 *
 * The animal's clips use `happy`, `earsBack`, `tailUp`, `purr`, `knead` and `flop` (0..1, see
 * `Cat`), plus its joints.
 */

export type PetStyleId = "pat" | "stroke" | "chin" | "belly";
/** Named places on an animal that a hand can go to. */
export type Spot = "headTop" | "neck" | "back" | "rump" | "chin" | "belly" | "face";

export interface Knob {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
}

/** Knobs every style has (see `PetStyle.params`). */
const LAYOUT: Knob[] = [
  { key: "turn", label: "cat turns", min: 0, max: 3.14, step: 0.01 },
  { key: "cam", label: "camera angle", min: 0, max: 3.14, step: 0.01 },
];

export interface PetStyle {
  id: PetStyleId;
  /** For the dev panel. */
  name: string;
  about: string;
  /** The animal gets up on all fours for it (otherwise it sits). */
  standing?: boolean;
  /** `hand.along` runs through these spots. */
  path: Spot[];
  /** The pose her hand lands in (body bend and crouch), for picking where she stands, and extra meters to keep. */
  stand: { bend: number; crouch: number; gap?: number };
  /**
   * Numbers the clips are written from, with their ranges (the dev panel's sliders). Every style has:
   * `turn`: which way the animal turns, toward the side of her petting hand. 0 faces her, π has
   * its back to her.
   * `cam`: where the camera goes, as an angle from the way she faces, on the side of her petting
   * hand. 0 looks at her face, π/2 sees her from the side.
   */
  params: Record<string, number>;
  knobs: Knob[];
  build(p: Record<string, number>): { actor: Clip; partner: Clip };
}

/** She stands back up with a little hop; shared by every style. `t` = when her hand lets go. */
function standUp(b: Parameters<Parameters<typeof clip>[1]>[0], t: number, crouch: number, bend: number) {
  b.keys("hand.lift", [t, 0], [t + 0.16, 0.09, "out"]);
  b.keys("reachR", [t + 0.1, 1], [t + 0.42, 0, "inOut"]);
  b.keys("crouch", [t + 0.08, crouch], [t + 0.42, 0, "outBack"]);
  b.keys("tiptoe", [t + 0.3, 0], [t + 0.46, 0.5, "out"], [t + 0.66, 0, "inOut"]);
  b.keys("body.rx", [t + 0.08, bend], [t + 0.42, 0, "outBack"]);
  b.keys("armL.rz", [t + 0.1, 0.4], [t + 0.5, 0]);
  b.keys("armL.rx", [t + 0.1, 0.2], [t + 0.5, 0]);
  b.keys("look", [t + 0.45, 1], [t + 0.72, 0]);
  b.keys("smile", [t + 0.5, 1], [t + 0.72, 0]);
  b.event(t + 0.2, "burst").event(t + 0.44, "bounce", 3);
}

/**
 * She rises a little, then (from `go`) leans in and reaches. Her hand hovers until the style
 * brings it down at `land`.
 */
function leanIn(b: Parameters<Parameters<typeof clip>[1]>[0], land: number, crouch: number, bend: number, go = 0.1) {
  const t = land - 0.1;
  b.additive("body.rx", "body.rz", "body.ry", "head.rz", "armL.rx", "armL.rz", "armR.rx");
  b.keys("tiptoe", [0, 0], [0.12, 0.45, "out"], [0.3, 0, "inOut"]);
  b.keys("armR.rx", [0, 0], [0.12, 0.3, "out"], [0.3, 0]);
  b.keys("crouch", [go, 0], [t, crouch, "outBack"]);
  b.keys("body.rx", [0, 0], [0.12, -0.06, "out"], [go, -0.03], [t, bend, "outBack"]);
  b.keys("reachR", [go, 0], [t - 0.04, 1, "outCubic"]);
  b.keys("look", [0.04, 0], [0.26, 1]);
  b.keys("smile", [t - 0.15, 0], [land, 1]);
  b.keys("armL.rz", [go, 0], [t, 0.4, "outBack"]);
  b.keys("armL.rx", [go, 0], [t, 0.2, "outBack"]);
  b.keys("hand.lift", [0, 0.12], [t - 0.04, 0.1], [land, 0, "in"]);
}

/** ぽんぽん: a few light pats on the head. */
const pat: PetStyle = {
  id: "pat",
  name: "Pat",
  about: "Light pats on the head; the cat ducks under each one and bounces back.",
  path: ["headTop"],
  stand: { bend: 0.12, crouch: 0.2 },
  params: { turn: 2.7, cam: 1.0, beat: 0.3, lift: 0.07, crouch: 0.2, lean: 0.12, sway: 0.14 },
  knobs: [
    ...LAYOUT,
    { key: "beat", label: "seconds per pat", min: 0.16, max: 0.6, step: 0.01 },
    { key: "lift", label: "hand lift", min: 0.02, max: 0.15, step: 0.005 },
    { key: "crouch", label: "crouch", min: 0, max: 1, step: 0.01 },
    { key: "lean", label: "lean in", min: 0, max: 0.8, step: 0.01 },
    { key: "sway", label: "head sway", min: 0, max: 0.4, step: 0.01 },
  ],
  build(p) {
    const L0 = 0.5;
    const L1 = L0 + 2 * p.beat;
    const actor = clip("pet.pat", (b) => {
      leanIn(b, L0, p.crouch, p.lean);
      b.event(L0, "pat");
      b.loop(L0, L1);
      for (let i = 0; i < 2; i++) {
        const t = L0 + i * p.beat;
        b.keys("hand.lift", [t + p.beat * 0.5, p.lift, "out"], [t + p.beat, 0, "in"]);
        // She dips a little with each pat.
        b.keys("crouch", [t + p.beat * 0.5, p.crouch, "inOut"], [t + p.beat, p.crouch + 0.07, "in"]);
        b.event(t + p.beat, "pat");
      }
      b.key("crouch", L0, p.crouch + 0.07, "in");
      b.keys("head.rz", [L0 - 0.2, 0], [L0, p.sway], [L0 + p.beat, -p.sway * 0.7], [L1, p.sway], [L1 + 0.4, 0]);
      b.keys("body.rz", [L0 - 0.2, 0], [L0, 0.04], [L0 + p.beat, -0.04], [L1, 0.04], [L1 + 0.4, 0]);
      b.event(L0 + 0.05, "purr", 2 * p.beat);
      standUp(b, L1, p.crouch + 0.07, p.lean);
    });
    const partner = clip("cat.pat", (b) => {
      b.loop(L0, L1);
      b.additive("head.rx", "head.rz", "body.rx", "body.y");
      // Looks up at her, sees the hand coming, shuts its eyes.
      b.keys(
        "head.rx",
        [0, 0],
        [0.25, -0.35, "out"],
        [0.42, -0.15],
        [L0, 0.06, "in"],
        [L1, 0.06],
        [L1 + 0.35, -0.3, "outBack"],
        [L1 + 0.95, 0],
      );
      b.keys(
        "earsBack",
        [0, 0],
        [0.22, -0.5, "out"],
        [0.4, -0.2],
        [L0, 0.9, "in"],
        [L1, 0.9],
        [L1 + 0.3, 0, "outBack"],
      );
      b.keys("happy", [0.3, 0], [0.42, 0.4], [L0, 1, "in"], [L1 + 0.22, 1], [L1 + 0.45, 0]);
      b.keys("tailUp", [0.2, 0], [L0, 1, "outBack"], [L1 + 0.6, 1], [L1 + 0.95, 0.5]);
      b.keys("purr", [L0 - 0.1, 0], [L0, 1], [L1 + 0.3, 1], [L1 + 0.6, 0]);
      b.keys(
        "head.rz",
        [L0 - 0.15, 0],
        [L0, -0.1],
        [L0 + p.beat, 0.16],
        [L1, -0.1],
        [L1 + 0.4, 0.26, "outBack"],
        [L1 + 0.95, 0],
      );
      b.event(L1 + 0.32, "meow");
      b.length(actor.length);
    });
    return { actor, partner };
  },
};

/** なでなで: long strokes from the head down the back, the cat side-on. */
const stroke: PetStyle = {
  id: "stroke",
  name: "Stroke",
  about: "She squats and strokes from head to tail; the cat stands side-on, raises its rump and tail, kneads.",
  standing: true,
  path: ["headTop", "neck", "back", "rump"],
  stand: { bend: 0.2, crouch: 0.55 },
  params: { turn: 1.57, cam: 1.0, stroke: 0.8, back: 0.45, lift: 0.07, crouch: 0.55, lean: 0.2, arch: 0.2 },
  knobs: [
    ...LAYOUT,
    { key: "stroke", label: "stroke seconds", min: 0.3, max: 1.6, step: 0.01 },
    { key: "back", label: "return seconds", min: 0.2, max: 1, step: 0.01 },
    { key: "lift", label: "hand lift", min: 0.02, max: 0.15, step: 0.005 },
    { key: "crouch", label: "crouch", min: 0, max: 1, step: 0.01 },
    { key: "lean", label: "lean in", min: 0, max: 0.8, step: 0.01 },
    { key: "arch", label: "cat rump lift", min: 0, max: 0.5, step: 0.01 },
  ],
  build(p) {
    const L0 = 0.65;
    const S = L0 + p.stroke;
    const L1 = S + p.back;
    const actor = clip("pet.stroke", (b) => {
      leanIn(b, L0, p.crouch, p.lean);
      b.event(L0, "touch");
      b.loop(L0, L1);
      // Down the back on the fur, back through the air.
      b.keys("hand.along", [L0, 0], [S, 1, "inOut"], [S + p.back * 0.15, 1], [S + p.back * 0.85, 0, "inOut"], [L1, 0]);
      b.keys(
        "hand.lift",
        [S - p.stroke * 0.12, 0],
        [S + p.back * 0.35, p.lift, "out"],
        [S + p.back * 0.6, p.lift],
        [L1, 0, "in"],
      );
      b.keys("body.ry", [L0 - 0.3, 0], [L0, 0.1], [S, -0.14], [L1, 0.1], [L1 + 0.4, 0]);
      b.keys("head.rz", [L0 - 0.2, 0], [L0, 0.1], [S, -0.1], [L1, 0.1], [L1 + 0.4, 0]);
      b.event(L0 + 0.08, "purr", p.stroke)
        .event(L0 + p.stroke * 0.5, "heart")
        .event(L1, "touch");
      standUp(b, L1, p.crouch, p.lean);
    });
    const partner = clip("cat.stroke", (b) => {
      b.loop(L0, L1);
      b.additive("head.rx", "head.ry", "head.rz", "body.rx", "body.y");
      // Head turned to her; pushes forward into the stroke, then the rump goes up.
      b.keys(
        "head.ry",
        [0, 0],
        [0.3, 0.9, "out"],
        [L0, 0.8],
        [L0 + p.stroke * 0.5, 0.25],
        [L1, 0.8],
        [L1 + 0.35, 1.05, "outBack"],
        [L1 + 0.95, 0.3],
      );
      b.keys(
        "head.rx",
        [0, 0],
        [0.3, -0.25, "out"],
        [L0, 0.05, "in"],
        [L0 + p.stroke * 0.5, -0.3],
        [L1, 0.05],
        [L1 + 0.35, -0.3, "outBack"],
        [L1 + 0.95, 0],
      );
      b.keys("happy", [0.35, 0], [L0, 1, "in"], [L1 + 0.25, 1], [L1 + 0.5, 0]);
      b.keys("body.rx", [L0, 0], [S, p.arch, "inOut"], [L1, 0, "inOut"]);
      b.keys("body.y", [L0, 0], [S, 0.025], [L1, 0]);
      b.keys("tailUp", [0.3, 0], [L0, 0.5], [S, 1, "outBack"], [L1, 0.5], [L1 + 0.6, 1, "outBack"], [L1 + 0.95, 0.5]);
      b.keys("knead", [L0 - 0.25, 0], [L0, 1], [L1 + 0.1, 1], [L1 + 0.35, 0]);
      b.keys("purr", [L0 - 0.1, 0], [L0, 1], [L1 + 0.3, 1], [L1 + 0.6, 0]);
      b.keys("head.rz", [L1, 0], [L1 + 0.4, 0.25, "outBack"], [L1 + 0.95, 0]);
      b.event(L1 + 0.32, "meow");
      b.length(actor.length);
    });
    return { actor, partner };
  },
};

/** こちょこちょ: a scratch under the chin. */
const chin: PetStyle = {
  id: "chin",
  name: "Chin",
  about: "A scratch under the chin; the cat stretches its neck up and leans into it.",
  path: ["chin"],
  stand: { bend: 0.2, crouch: 0.4, gap: 0.1 },
  params: { turn: 0.35, cam: 1.75, time: 1, wiggles: 5, wiggle: 0.014, crouch: 0.4, lean: 0.2, stretch: 0.7 },
  knobs: [
    ...LAYOUT,
    { key: "time", label: "loop seconds", min: 0.5, max: 2, step: 0.01 },
    { key: "wiggles", label: "scratches per loop", min: 2, max: 10, step: 1 },
    { key: "wiggle", label: "scratch size", min: 0, max: 0.04, step: 0.001 },
    { key: "crouch", label: "crouch", min: 0, max: 1, step: 0.01 },
    { key: "lean", label: "lean in", min: 0, max: 0.8, step: 0.01 },
    { key: "stretch", label: "cat chin up", min: 0.2, max: 1, step: 0.01 },
  ],
  build(p) {
    const L0 = 0.6;
    const L1 = L0 + p.time;
    const actor = clip("pet.chin", (b) => {
      leanIn(b, L0, p.crouch, p.lean);
      b.event(L0, "touch");
      b.loop(L0, L1);
      b.wave("hand.side", L0, L1, { amp: p.wiggle, cycles: p.wiggles });
      b.wave("hand.lift", L0, L1, { amp: 0.004, cycles: p.wiggles * 2 });
      b.wave("body.rz", L0, L1, { amp: 0.05, cycles: 1 });
      b.keys("head.rz", [L0 - 0.2, 0], [L0, 0.16], [L0 + p.time * 0.5, -0.1], [L1, 0.16], [L1 + 0.4, 0]);
      b.event(L0 + 0.05, "purr", p.time)
        .event(L0 + p.time * 0.5, "touch")
        .event(L1, "touch");
      standUp(b, L1, p.crouch, p.lean);
    });
    const partner = clip("cat.chin", (b) => {
      b.loop(L0, L1);
      b.additive("head.rx", "head.rz", "body.rx", "body.y");
      b.keys(
        "head.rx",
        [0, 0],
        [0.3, -0.25, "out"],
        [L0, -p.stretch, "out"],
        [L1 + 0.1, -p.stretch],
        [L1 + 0.45, 0.05, "outBack"],
        [L1 + 0.95, 0],
      );
      b.keys("body.rx", [0.3, 0], [L0, -0.12], [L1 + 0.1, -0.12], [L1 + 0.5, 0]);
      b.keys("body.y", [0.3, 0], [L0, 0.015], [L1 + 0.1, 0.015], [L1 + 0.5, 0]);
      b.keys("happy", [0.35, 0], [L0, 1, "in"], [L1 + 0.3, 1], [L1 + 0.55, 0]);
      b.keys("earsBack", [0.3, 0], [L0, 0.5], [L1, 0.5], [L1 + 0.4, 0, "outBack"]);
      b.keys("tailUp", [0.2, 0], [L0, 0.7, "outBack"], [L1 + 0.5, 0.7], [L1 + 0.95, 0.5]);
      b.keys("purr", [L0 - 0.1, 0], [L0, 1], [L1 + 0.3, 1], [L1 + 0.6, 0]);
      // Leans into the scratching, one side then the other; a little head shake after.
      b.wave("head.rz", L0, L1, { amp: 0.22, cycles: 1 });
      b.wave("head.rz", L1 + 0.45, L1 + 0.95, { amp: 0.22, cycles: 2, fade: true });
      b.event(L1 + 0.4, "meow");
      b.length(actor.length);
    });
    return { actor, partner };
  },
};

/** おなか: the cat flops over and gets its belly rubbed. */
const belly: PetStyle = {
  id: "belly",
  name: "Belly",
  about: "The cat flops onto its back, paws in the air, and she rubs its belly.",
  path: ["belly"],
  stand: { bend: 0.25, crouch: 0.85 },
  params: { turn: 1.57, cam: 1.0, time: 1.2, rubs: 3, rub: 0.04, crouch: 0.85, lean: 0.25, wriggle: 0.16 },
  knobs: [
    ...LAYOUT,
    { key: "time", label: "loop seconds", min: 0.5, max: 2.4, step: 0.01 },
    { key: "rubs", label: "rubs per loop", min: 1, max: 8, step: 1 },
    { key: "rub", label: "rub size", min: 0, max: 0.1, step: 0.002 },
    { key: "crouch", label: "crouch", min: 0, max: 1, step: 0.01 },
    { key: "lean", label: "lean in", min: 0, max: 0.8, step: 0.01 },
    { key: "wriggle", label: "cat wriggle", min: 0, max: 0.4, step: 0.01 },
  ],
  build(p) {
    const L0 = 1.0;
    const L1 = L0 + p.time;
    const actor = clip("pet.belly", (b) => {
      // She waits (on her toes) while the cat flops over, then squats down to it.
      leanIn(b, L0, p.crouch, p.lean, 0.6);
      b.keys("tiptoe", [0.35, 0], [0.5, 0.6, "out"], [0.72, 0, "inOut"]);
      b.event(0.5, "bounce", 2).event(L0, "touch");
      b.loop(L0, L1);
      b.wave("hand.side", L0, L1, { amp: p.rub, cycles: p.rubs });
      b.wave("body.rz", L0, L1, { amp: 0.06, cycles: 1 });
      b.wave("body.ry", L0, L1, { amp: 0.08, cycles: p.rubs });
      b.keys("head.rz", [L0 - 0.2, 0], [L0, -0.14], [L0 + p.time * 0.5, 0.14], [L1, -0.14], [L1 + 0.4, 0]);
      b.event(L0 + 0.05, "purr", p.time)
        .event(L0 + p.time * 0.5, "heart")
        .event(L1, "touch");
      standUp(b, L1, p.crouch, p.lean);
      b.length(L1 + 1.15);
    });
    const partner = clip("cat.belly", (b) => {
      b.loop(L0, L1);
      b.additive("head.rx", "head.ry", "head.rz", "body.ry", "body.y");
      b.keys(
        "head.rx",
        [0, 0],
        [0.18, -0.3, "out"],
        [0.5, 0],
        [L1 + 0.5, 0],
        [L1 + 0.8, -0.3, "outBack"],
        [L1 + 1.15, 0],
      );
      b.keys("body.y", [0, 0], [0.16, -0.02, "out"], [0.3, 0.03, "out"], [0.6, 0, "in"]);
      b.keys("flop", [0.16, 0], [0.62, 1, "inOut"], [L1 + 0.12, 1], [L1 + 0.62, 0, "inOut"]);
      b.keys("happy", [0.4, 0], [0.7, 1], [L1 + 0.4, 1], [L1 + 0.65, 0]);
      b.keys("knead", [0.6, 0], [L0, 1], [L1 + 0.05, 1], [L1 + 0.3, 0]);
      b.keys("purr", [L0 - 0.1, 0], [L0, 1], [L1 + 0.2, 1], [L1 + 0.5, 0]);
      b.keys("head.ry", [0.5, 0], [0.8, 0.5], [L1 + 0.2, 0.5], [L1 + 0.7, 0.9, "out"], [L1 + 1.15, 0.2]);
      b.wave("body.ry", L0, L1, { amp: p.wriggle, cycles: 2 });
      b.wave("head.rz", L0, L1, { amp: 0.2, cycles: 1 });
      // Back on its feet: a shake.
      b.wave("head.rz", L1 + 0.65, L1 + 1.1, { amp: 0.25, cycles: 2, fade: true });
      b.event(0.16, "chirp")
        .event(0.62, "flop")
        .event(L1 + 0.7, "meow");
      b.length(actor.length);
    });
    return { actor, partner };
  },
};

export const PET_STYLES: Record<PetStyleId, PetStyle> = { pat, stroke, chin, belly };
export const PET_ORDER: PetStyleId[] = ["pat", "stroke", "chin", "belly"];

const built = new Map<PetStyleId, { actor: Clip; partner: Clip }>();
/** The style's clips, built from its current params. */
export function petClips(id: PetStyleId) {
  let c = built.get(id);
  if (!c) built.set(id, (c = PET_STYLES[id].build(PET_STYLES[id].params)));
  return c;
}
/** A param changed: write the clips again on next use. */
export function petClipsChanged(id?: PetStyleId) {
  if (id) built.delete(id);
  else built.clear();
}
