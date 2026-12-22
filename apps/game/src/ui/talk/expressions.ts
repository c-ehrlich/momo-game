import { geo, group, mat, part } from "../../engine/kit";
import type { Vowel } from "../../engine/voice";
import type { Avatar } from "../../game/avatar";
import type { PersonLook } from "../../game/family/types";
import { setMouth } from "../../game/mouth";
import type { Mood } from "../../game/talk/types";

/** How a mood looks on anyone's face. */
interface Expression {
  /**
   * `own`: as they always are. `open`: also for people who usually smile with their eyes. `wide`: also
   * for sleepy ones. `arc`: laughing (∩). `bliss`: softly shut (∪).
   */
  eyes: "own" | "open" | "wide" | "arc" | "bliss";
  /** Size of open eyes. */
  size: number;
  /** How far the brows go up, in eye radii: the one on the bubble's side, then the other. */
  brows: [near: number, far: number];
  /** Extra blush over the cheeks (0 = none). */
  blush: number;
  /** The mouth once they have finished talking: width and height of an open one, or their own smile. */
  rest: [w: number, h: number] | null;
  /** How the head is held: up, toward the bubble, tilted. */
  pitch: number;
  yaw: number;
  roll: number;
}

export const EXPRESSIONS: Record<Mood, Expression> = {
  calm: { eyes: "own", size: 1, brows: [0, 0], blush: 0, rest: null, pitch: 0.03, yaw: 0.26, roll: 0 },
  happy: { eyes: "arc", size: 1, brows: [0.3, 0.3], blush: 1.1, rest: [1.35, 1], pitch: -0.05, yaw: 0.22, roll: 0.05 },
  wow: { eyes: "wide", size: 1.25, brows: [0.75, 0.75], blush: 0, rest: [0.95, 1.4], pitch: -0.1, yaw: 0.16, roll: 0 },
  love: { eyes: "bliss", size: 1, brows: [0.25, 0.25], blush: 1.4, rest: null, pitch: 0.04, yaw: 0.2, roll: 0.1 },
  ask: { eyes: "open", size: 1.08, brows: [0.85, -0.1], blush: 0, rest: null, pitch: 0, yaw: 0.28, roll: -0.1 },
};

/** Eyes that are already shut don't blink. */
export const blinks = (mood: Mood) => !["arc", "bliss"].includes(EXPRESSIONS[mood].eyes);

export interface Pose {
  mouth: "rest" | Vowel | null;
  blink: boolean;
}

/**
 * Puts a mood on someone's face, once per model (`side`: 1 when the bubble is on their left hand).
 * Returns a function that shapes the mouth and shuts the eyes.
 */
export function express(av: Avatar, mood: Mood, side: 1 | -1, usual: PersonLook["eyes"]["style"]) {
  const x = EXPRESSIONS[mood];
  const { eyeR: s, brows, cheeks, cheekR } = av.face;
  av.head.rotation.set(x.pitch, x.yaw * side * 0.6, x.roll * side);
  av.root.rotation.y = x.yaw * side * 0.6;

  const dark = mat("#2b1d1b", { rough: 0.3 });
  const white = mat("#ffffff", { rough: 0.3 });
  const flat = { shadow: false };
  // Drawn again where they were, unless theirs already look like that.
  const fits: Record<Expression["eyes"], boolean> = {
    own: true,
    open: usual !== "smile",
    wide: usual !== "smile" && usual !== "sleepy",
    arc: usual === "smile",
    bliss: false,
  };
  const opened = x.eyes === "open" || x.eyes === "wide";
  const eyes = av.eyes.map((eye) => {
    if (fits[x.eyes]) return eye;
    eye.visible = false;
    const g = group(av.head);
    g.position.copy(eye.position);
    g.quaternion.copy(eye.quaternion);
    if (opened) {
      part(g, geo.sphere(1, 20, 14), dark, 0, 0, 0, { ...flat, sx: s, sy: s * 1.3, sz: s * 0.55 });
      part(g, geo.sphere(1, 10, 8), white, s * 0.32, s * 0.45, s * 0.42, {
        ...flat,
        sx: s * 0.3,
        sy: s * 0.3,
        sz: s * 0.2,
      });
    } else {
      const up = x.eyes === "arc";
      part(g, geo.torus(1, 0.22, Math.PI), dark, 0, s * (up ? -0.35 : 0.3), s * 0.35, {
        ...flat,
        sx: s * 1.05,
        sy: s * 0.9 * (up ? 1 : 0.8),
        sz: s,
        rz: up ? 0 : Math.PI,
      });
    }
    return g;
  });
  if (opened)
    for (const e of eyes) {
      e.scale.multiplyScalar(x.size);
      // They grow downward, away from the fringe.
      e.position.y -= s * (x.size - 1) * 1.6;
    }

  // The first of each pair is on their left hand (+x).
  brows.forEach((b, i) => (b.position.y += s * x.brows[(i === 0) === side > 0 ? 0 : 1]));
  if (x.blush) {
    const r = cheekR * x.blush;
    for (const c of cheeks)
      part(c, geo.sphere(1, 18, 12), mat("#ff93a6", { rough: 0.9 }), 0, 0, 0, {
        ...flat,
        sx: r,
        sy: r * 0.78,
        sz: r * 0.36,
      });
  }

  const open = eyes.map((e) => e.scale.y);
  return ({ mouth, blink }: Pose) => {
    if (mouth === "rest") {
      setMouth(av, x.rest ? "a" : null);
      if (x.rest) av.mouth.open.scale.set(x.rest[0], x.rest[1], 1);
    } else setMouth(av, mouth);
    eyes.forEach((e, i) => (e.scale.y = open[i] * (blink ? 0.1 : 1)));
  };
}

/** What a mood does to the puppet, as time goes by. Angles in radians, lengths in portrait heights. */
export interface Motion {
  /** Taller (and thinner) or squashed. */
  stretch: number;
  /** The shoulders sway: sideways per height. */
  lean: number;
  /** The head on its neck. Clockwise, for someone on the left. */
  tilt: number;
  /** The head goes up. */
  lift: number;
}

const ease = (k: number) => k * k * (3 - 2 * k);

/** `t`: seconds since the line began. */
export const MOTIONS: Record<Mood, (t: number) => Motion> = {
  /** Just breathing. */
  calm: (t) => ({
    stretch: 0.007 * Math.sin(t * 2.1),
    lean: 0,
    tilt: 0.014 * Math.sin(t * 1.1),
    lift: 0.003 * Math.sin(t * 2.1),
  }),
  /** Bopping from side to side. */
  happy: (t) => {
    const beat = t * Math.PI * 1.7;
    const up = Math.abs(Math.sin(beat));
    return { stretch: 0.045 * up - 0.02, lean: 0.045 * Math.sin(beat), tilt: 0.075 * Math.sin(beat), lift: 0.022 * up };
  },
  /** Jumps, shakes, then stays on tiptoe. */
  wow: (t) => {
    const jump = Math.exp(-t * 4.2) * Math.sin(t * 13);
    return {
      stretch: 0.2 * jump + 0.02 * Math.min(1, t * 4),
      lean: 0,
      tilt: 0.022 * Math.exp(-t * 1.6) * Math.sin(t * 42),
      lift: 0.1 * jump + 0.012 * Math.min(1, t * 4) + 0.004 * Math.sin(t * 5),
    };
  },
  /** Swaying dreamily. */
  love: (t) => ({
    stretch: 0.01 * Math.sin(t * 3.6),
    lean: 0.055 * Math.sin(t * 1.8),
    tilt: 0.085 * Math.sin(t * 1.8 - 0.5),
    lift: 0.004 * Math.sin(t * 3.6),
  }),
  /** Tilts the head one way, thinks, then the other way. */
  ask: (t) => {
    const each = 1.5;
    const n = Math.floor(t / each);
    const at = (i: number) => (i < 0 ? 0 : i % 2 ? 0.02 : -0.13);
    const k = ease(Math.min(1, (t - n * each) / 0.35));
    const tilt = at(n - 1) + (at(n) - at(n - 1)) * k;
    return { stretch: 0.007 * Math.sin(t * 2.1), lean: tilt * 0.25, tilt, lift: 0 };
  },
};
