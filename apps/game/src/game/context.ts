import type * as THREE from "three";
import type { RAPIER, Physics } from "../engine/physics";
import type { Instancer } from "../engine/kit";
import type { Particles } from "../engine/particles";
import type { Sfx } from "../engine/audio";
import type { Hud } from "../ui/hud";
import type { DrawingDeskPort } from "./drawing";
import type { Subject } from "./snaps";
import type { Story } from "./story";
import type { Talk } from "./talk";
import type { Quests } from "./quests";
import type { HeldItem, Target, UseHandlers } from "./items";
import type { Direction, Player, SeatView } from "./player";
import type { LevelId, WorldId } from "./worlds/types";
import type { EscortId } from "./escort";
import type { CameraStage } from "../engine/camera";

/** A door: the level it leads to and the named spot there (`BuiltWorld.entries`). */
export interface DoorTarget {
  to: LevelId;
  entry: string;
  /** Shown on the loading curtain and as a toast when she comes out the other side. */
  icon: string;
  label: string;
  /** Within one level only: runs while the curtain is down, to change the scene (day to festival night). */
  during?: () => void;
}

/**
 * A ride to another world: the train between a city and its airport, or a plane between airports
 * (she lands at the arrival gate).
 */
export interface Trip {
  to: WorldId;
  by: "train" | "plane";
  /** Who rides along with her (`escort.ts`): they sit beside her in the train. */
  with?: EscortId;
}

/** The boarding pass she got at check-in: the city it flies to. Shown in the HUD until she boards. */
export interface BoardingPass {
  icon: string;
  name: string;
  color: string;
}

/** How she wears her feet: indoors she takes her shoes off; garden sandals wait by the veranda. */
export type Feet = "shoes" | "socks" | "sandals";

/** Options for `ctx.launchPlayer`. An object so more can be added later (sideways push, spin…). */
export interface LaunchOpts {
  vy: number;
}

/** Something the player can walk up to and use with the action button. */
export interface Interactable {
  pos(): THREE.Vector3;
  radius: number;
  icon: string;
  label: string;
  enabled(): boolean;
  /** Only offered while nothing else is in reach (saying hello to someone who walks along with her). */
  last?(): boolean;
  /** Pressing the action button with empty hands (and when `onUse` has nothing for what she holds). */
  act(): void;
  /** What it does when she holds an item. Every item kind must be listed (`null` = just `act()`). */
  onUse: UseHandlers;
  /** Among the buttons in reach, a higher one wins over a nearer one (default 0). */
  priority?: number;
}

export interface Fx {
  dust: Particles;
  sparkle: Particles;
  hearts: Particles;
}

/** Axis-aligned area to keep clear of grass and flowers. */
export type Rect = { x0: number; z0: number; x1: number; z1: number };

/** Progress shared by every world: passport stamps. */
export interface Progress {
  hasStamp(id: string): boolean;
  /** Stamp her passport with a stamp from the registry (`CityDef.stamp`). Returns false if she already has it. */
  stamp(id: string): boolean;
}

export interface GameCtx {
  /** Root of the current world. Everything a world builds goes under it, so it can be torn down in one go. */
  scene: THREE.Object3D;
  physics: Physics;
  inst: Instancer;
  fx: Fx;
  sfx: Sfx;
  hud: Hud;
  drawingDesk: DrawingDeskPort;
  interactables: Interactable[];
  /** Per-frame callbacks for animated props. */
  updaters: ((dt: number, t: number) => void)[];
  /** Dynamic physics bodies whose meshes follow the simulation. */
  dynamics: { body: RAPIER.RigidBody; mesh: THREE.Object3D }[];
  blocked: Rect[];
  /** Feet position of the player, updated every frame. */
  playerPos: THREE.Vector3;
  playerVel: THREE.Vector3;
  /**
   * Feet of everyone out walking: hers, and whoever leads or follows her adds theirs. Automatic
   * doors open for all of them and the traffic stops for them.
   */
  company: THREE.Vector3[];
  progress: Progress;
  /** What she has in her hand. */
  held: () => HeldItem;
  /** Put something in her hand (replacing what she held), or empty it with `{ kind: "none" }`. */
  hold: (item: HeldItem) => void;
  /** Things water and snowballs can hit. */
  targets: Target[];
  /** Things she might want a photo of (`snaps.ts`). */
  subjects: Subject[];
  /** She came in by train: the city's train (or tram) stands at the stop as if she just got off. */
  arriving: boolean;
  /** She came in by plane: passport control stamps her passport. */
  landed: boolean;
  /** Ride a train or a plane to another world (trains, via `Boarding`, and gates call this). */
  travel: (trip: Trip) => void;
  /** Go through a door: to a spot in another level (or in this one). She keeps what she holds. */
  goTo: (door: DoorTarget) => void;
  /** What Momo is wearing: the id of one of `MOMO_OUTFITS`. */
  outfit: () => string;
  /**
   * Open the outfit picker (her closet does). She steps onto `mark` and turns the way it says, the
   * camera comes round to her front, and each outfit she taps is on her at once. Resolves when she
   * closes it.
   */
  dressUp: (mark?: Direction) => Promise<void>;
  /** Momo changes into one of `MOMO_OUTFITS` right where she stands (saved, like the closet does). */
  wear: (id: string) => void;
  /**
   * The time of day in this level. `set(h)` shows it at another hour (0..24), `null` as its style
   * has it. Forgotten when the level is left; `?hour=` in the URL wins.
   */
  clock: { readonly hour: number; set: (hour: number | null) => void };
  /**
   * Render `scene` into a canvas with the game's renderer (transparent background): pictures that
   * hang in a world, made from the characters themselves (Papa's photo of him and Momo).
   */
  snapshot: (scene: THREE.Scene, cam: THREE.Camera, w: number, h: number) => HTMLCanvasElement;
  /** Her name and what has happened in the story (`story.ts`); scripted moments start cutscenes here. */
  story: Story;
  /** Have people talk (`talk/`): plays a conversation in the talk box while her controls wait. */
  talk: Talk;
  /** Her quests (`quests/`): where she is with each, what she just did, and this level's spots and exits. */
  quests: Quests;
  /** Where the camera was last frame (for walls that cut away in front of it). */
  camPos: THREE.Vector3;
  /** The photo camera is up (or on its way up or down): roofs that only show in camera mode (`PhotoRoof`). */
  firstPerson: boolean;
  /** Set once the player exists. */
  movePlayer?: (x: number, y: number, z: number) => void;
  /**
   * Sit her down (`pose: "lie"` lays her on her back, feet toward `yaw`). Any stick push stands her
   * up, and so does the photo camera, unless the seat has a `view` to take photos of.
   */
  sitPlayer?: (seat: THREE.Vector3, yaw: number, pose?: "sit" | "lie", view?: SeatView) => void;
  setFeet?: (feet: Feet) => void;
  isSeated?: () => boolean;
  /** Whoever the controls drive now (for interactions that animate her: petting, handing things over). */
  player?: () => Player;
  /** Frame an interaction with the game camera, or `null` to follow her again. */
  stageCamera?: (o: CameraStage | null) => void;
  /** Bounce her up (fountain jets, trampolines). `vy` = upward speed in m/s (10 ≈ a normal jump). */
  launchPlayer?: (o: LaunchOpts) => void;
}
