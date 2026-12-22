import type * as THREE from "three";
import type { Spot } from "../anim/petClips";

/** The cat models to choose from (a spike: see `index.ts`). `classic` is the game's cat. */
export type CatModelId = "classic" | "mochi" | "alley" | "fluff";

type V3 = [number, number, number];

/**
 * Where a model's joints go in each pose. The motion itself lives in `Cat.pose()` and `Cat.solve()`;
 * these are the numbers that fit it to a model's proportions. Angles are joint rotations; a leg
 * hangs down (negative x swings it forward), the tail points back (positive x lifts it).
 */
export interface CatPose {
  /** Height of the body joint, standing. */
  y: number;
  /** Rest position of the head joint, on the body. */
  head: V3;
  /** Legs' swing when walking, radians. */
  swing: number;
  sit: {
    /** How far the body sinks and shifts back, and its nose-up pitch (negative). */
    drop: number;
    back: number;
    pitch: number;
    /** Leg angle and length, front and hind. `splay` turns the hind feet out. */
    front: number;
    frontLen: number;
    hind: number;
    hindLen: number;
    splay: number;
    /** Extra head pitch (undoes the body's), and the head joint's shift down/forward on the body. */
    head: number;
    headShift: [number, number];
  };
  /** Tail: pitch of its root standing and sitting, bend per joint, and how far it wraps sideways when sitting. */
  tail: { stand: number; sit: number; bend: number; sitBend: number; wrap: number };
  /** Curled up like a loaf. Legs are `[pitch, roll toward the middle, length]`. */
  nap: {
    y: number;
    scale: V3;
    front: V3;
    hind: V3;
    head: V3;
    headTurn: V3;
    /** Per joint, root to tip: how far it turns to the side, and its pitch (down off the rump, then flat). */
    tail: { turn: number[]; pitch: number[] };
  };
  /** Rolled onto its back: height of the body joint, leg angles, roll of the head and how far it lifts off the ground. */
  flop: { y: number; leg: number; head: number; headUp: number };
}

/** A built cat: the joints `Cat` animates. */
export interface CatParts {
  body: THREE.Group;
  head: THREE.Group;
  /** Front left, front right, hind left, hind right. */
  legs: THREE.Group[];
  /** Five joints, root to tip, each a child of the one before. */
  tail: THREE.Group[];
  ears: THREE.Group[];
  eyes: THREE.Group;
  happyEyes: THREE.Group;
  /** Shut in sleep. Without them, the happy eyes turn upside down. */
  sleepEyes?: THREE.Group;
  /** Places a hand can go; each one's +Y points off the fur. */
  spots: Record<Spot, THREE.Object3D>;
  pose: CatPose;
}

export interface CatModel {
  id: CatModelId;
  /** For the dev panel. */
  name: string;
  about: string;
  build(root: THREE.Group, coat: number): CatParts;
}
