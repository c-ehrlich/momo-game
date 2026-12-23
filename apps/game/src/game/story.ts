import type * as THREE from "three";
import { SNAPS, snapKey } from "./snaps";
import type { WorldId } from "./worlds/types";

/**
 * The story, as light as it gets:
 *
 * 1. A new save slot asks her name (the title screen, `hero.ts`), then she wakes up at home and Mama
 *    comes in with a present: her own camera (`worlds/home/intro.ts`). She taps the action button
 *    to unwrap it, then Mama stays in the room for a quick two-shot camera lesson: a photo of Mama
 *    and a selfie together (framed on her bedroom wall).
 * 2. Mama walks to the living room and waves her over (teaching movement); stepping out of the
 *    bedroom reveals her notebook with Konan's photo wishes (`snaps.ts`), right beside the napping cat.
 * 3. When she has all of a world's wishes, the notebook celebrates, and the world's finale plays
 *    (`BuiltWorld.finale`): a special event in that world, once. Finales are still to be written;
 *    a world without one only gets the celebration.
 *
 * What has happened is a list of beats in the save (`save.story`).
 */

/**
 * The first morning has played: Mama gave her the camera and she took her two photos. Only waking up
 * at home asks for it (without it, the intro plays). She always has her camera, except during the
 * intro (`Story.intro`): never check this to know whether she has it.
 */
export const INTRO_DONE = "camera";
/** Bedroom camera lesson is done; waiting for her to step into the living room to reveal the notebook. */
export const INTRO_LIVING = "intro.living";
/** She has opened her notebook at least once (clears the first-time pointer on it). */
export const NOTEBOOK_OPENED = "notebook.opened";
/** She has dragged to aim in eye-view camera mode at least once. */
export const CAMERA_DRAGGED = "camera.dragged";
/** This world's finale has played. */
export const finaleKey = (world: WorldId) => `finale.${world}`;

/** Info delivered to `Story.onPhoto` listeners whenever she takes a photo outside the intro lesson. */
export interface PhotoTaken {
  view: "eye" | "selfie";
  id: string;
  canvas: HTMLCanvasElement;
  /** Subject ids (from the listener's requested set) framed in this shot. */
  subjects: ReadonlySet<string>;
}

/** Guided camera-lesson stages in her bedroom (`worlds/home/intro.ts`). */
export type CameraLessonStep = "open" | "shoot" | "flip" | "selfie" | "close";

/** Info delivered to the active camera lesson when she takes a photo. */
export interface LessonShot {
  view: "eye" | "selfie";
  /** PhotoStore id of the saved picture. */
  id: string;
  /** The cropped photo canvas (ready to paint onto a wall frame immediately). */
  canvas: HTMLCanvasElement;
  /** Whether the lesson's target subject was framed in the shot. */
  hit: boolean;
}

export interface CameraLessonOpts {
  /** 3D object to render as the viewfinder's target chip (Mama's avatar). */
  chipObject: THREE.Object3D;
  /** Tooltip/label for the chip. */
  chipName: string;
  /** Fallback emoji for the chip. */
  chipIcon: string;
  /** Target subject sphere checked each frame and on shutter (returns null when not checking). */
  target: () => { center: THREE.Vector3; r: number } | null;
  onOpen?: () => void;
  onFlip?: (view: "eye" | "selfie") => void;
  onShot?: (shot: LessonShot) => void;
  onClose?: () => void;
}

export interface CameraLessonHandle {
  setStep(step: CameraLessonStep): void;
  /** Gently aim the eye-view camera (e.g. if she looked away into a wall during the lesson). */
  aimEye(yaw: number, pitch?: number): void;
  /** Gently swing the selfie camera back so both faces are framed. */
  aimSelfieYaw(yaw: number): void;
  /** Current world position of the active photo camera (so Mama can look right into the selfie lens). */
  readonly lensPos: THREE.Vector3;
  /** Current camera yaw in eye or selfie mode. */
  readonly yaw: number;
  /** Close the lesson and restore the normal viewfinder and HUD. */
  end(): void;
}

/** What world code can ask about (and add to) the story. */
export interface Story {
  /** Her name (`heroName()`). */
  readonly name: string;
  /**
   * Nothing else is going on: she's playing (not on the title screen, traveling, in a cutscene, a
   * conversation, camera mode, the notebook or the passport). A good moment for someone to talk.
   */
  readonly free: boolean;
  has(beat: string): boolean;
  /**
   * The first morning is on, until she has her camera: no camera, no notebook, nobody asks her for
   * anything. It starts only when she wakes up in a new game, and any other way into a level ends it.
   */
  readonly intro: boolean;
  /**
   * Something happened (saved at once). `INTRO_DONE` ends the intro, and with `at` brings out the 📷 button: a camera flies into
   * it from `at` (where the camera is in the world). Resolves when that's done.
   */
  add(beat: string, at?: THREE.Vector3): Promise<void>;
  /** Remove a transient beat (such as `INTRO_LIVING` once she enters the living room). */
  remove(beat: string): void;
  /**
   * A scripted moment starts (true) or ends (false): while it runs the controls are off, the HUD
   * steps aside and the camera can't come out.
   */
  cutscene(on: boolean): void;
  /**
   * Reveal the 📷 button by flying it from a world position into the top-right corner, without
   * ending the intro yet (used before the guided bedroom lesson).
   */
  revealCamera(at: THREE.Vector3): Promise<void>;
  /**
   * Pause inside a cutscene until she taps the big action button (or presses E / Enter / Space).
   * Teaches the action button on her very first interaction (unwrapping Mama's present).
   */
  promptAction(icon: string, label: string): Promise<void>;
  /** Start the guided camera lesson (locks movement, reveals viewfinder buttons one step at a time). */
  cameraLesson(opts: CameraLessonOpts): CameraLessonHandle;
  /**
   * A photo the story keeps, by name (`quests/keepsake.ts`): `intro` (her selfie with Mama), or the
   * id of the quest it ended. The PhotoStore id, if she has taken it.
   */
  keepsake(key: string): string | undefined;
  /** Keep a photo under `key` (replacing the one before). Frames in this level show it at once. */
  setKeepsake(key: string, id: string, canvas?: HTMLCanvasElement): void;
  /** Called when keepsake `key` changes while this level is loaded. */
  onKeepsake(key: string, cb: (id: string, canvas?: HTMLCanvasElement) => void): void;
  /**
   * If she's in camera mode, let the last print land and put the camera down; resolves once it's
   * down (at once if it wasn't up). For someone who reacts to a photo by talking.
   */
  putCameraAway(): Promise<void>;
  /** Listen for photos taken during this level, checking visibility for `subjects`. */
  onPhoto(subjects: readonly string[], cb: (shot: PhotoTaken) => void): () => void;
  /** Show or hide the gentle idle joystick-slide hint until she first walks. */
  setMoveHint(on: boolean): void;
  /** Pop in the top-left notebook (after she steps out of the bedroom). */
  revealNotebook(): void;
}

/** Every wish on this world's list is in the album. */
export function allWishes(world: WorldId, snaps: readonly string[]) {
  return SNAPS[world].every((s) => snaps.includes(snapKey(world, s.id)));
}
