import type * as THREE from "three";
import { SNAPS, snapKey } from "./snaps";
import type { WorldId } from "./worlds/types";

/**
 * The story, as light as it gets:
 *
 * 1. A new save slot asks her name (the title screen, `hero.ts`), then she wakes up at home and Mama
 *    comes in with a present: her own camera (`worlds/home/intro.ts`). Until then there's no 📷 button.
 * 2. Every world has a few photo wishes (`snaps.ts`).
 * 3. When she has all of a world's wishes, the notebook celebrates, and the world's finale plays
 *    (`BuiltWorld.finale`): a special event in that world, once. Finales are still to be written;
 *    a world without one only gets the celebration.
 *
 * What has happened is a list of beats in the save (`save.story`).
 */

/** Mama gave her the camera. */
export const CAMERA = "camera";
/** This world's finale has played. */
export const finaleKey = (world: WorldId) => `finale.${world}`;

/** What world code can ask about (and add to) the story. */
export interface Story {
  /** Her name (`heroName()`). */
  readonly name: string;
  has(beat: string): boolean;
  /**
   * Something happened (saved at once). "camera" also brings out the 📷 button: a camera flies into
   * it from `at` (where the camera is in the world). Resolves when that's done.
   */
  add(beat: string, at?: THREE.Vector3): Promise<void>;
  /**
   * A scripted moment starts (true) or ends (false): while it runs the controls are off, the HUD
   * steps aside and the camera can't come out.
   */
  cutscene(on: boolean): void;
}

/** Every wish on this world's list is in the album. */
export function allWishes(world: WorldId, snaps: readonly string[]) {
  return SNAPS[world].every((s) => snaps.includes(snapKey(world, s.id)));
}
