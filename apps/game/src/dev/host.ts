import type { ArrivalLevel } from "../game/arrivals";
import type { AirportId, CityId } from "../game/worlds/types";
import type { Progress } from "./arrivals";
import type * as THREE from "three";
import type { Input } from "../engine/input";
import type { FollowCamera } from "../engine/camera";
import type { Sfx } from "../engine/audio";
import type { Hud } from "../ui/hud";
import type { TalkBox } from "../ui/talk/box";
import type { Fx } from "../game/context";
import type { WorldSession } from "../game/session";
import type { LevelDef } from "../game/worlds";
import type { Look } from "../style/look";
import type { DynamicResolution } from "../engine/dynres";
import type { StyleRenderer } from "../style/render";
import type { Style } from "../style/types";

/** What the game (`main.ts`) lends the dev panel. Getters always return the current world's objects. */
export interface DevHost {
  readonly session: WorldSession;
  readonly look: Look;
  /** Every level (worlds, then places such as her house). */
  readonly worlds: LevelDef[];
  /** `?hour=` from the URL, or null. */
  readonly urlHour: number | null;
  canvas: HTMLCanvasElement;
  /** The HUD's root element. It covers exactly the canvas, so overlays drawn on the game go here. */
  hudRoot: HTMLElement;
  camera: THREE.PerspectiveCamera;
  cam: FollowCamera;
  input: Input;
  hud: Hud;
  /** The dialogue box: the Talk tab plays conversations in it. */
  talkBox: TalkBox;
  sfx: Sfx;
  fx: Fx;
  renderer: THREE.WebGLRenderer;
  styler: StyleRenderer;
  /** Render quality that follows the frame rate; the Look tab can hold one rung. */
  dynres: DynamicResolution;
  /** Swap the current world's look for one with this style. */
  setStyle(style: Style): void;
  /** Hold the clock at this hour, or (null) let the level have it back. */
  holdHour(hour: number | null): void;
  /** The style this world would use now (URL, dev choice, world default). */
  activeStyle(): Style;
  /** Build the current level again around her (same spot, same held item). */
  rebuild(): Promise<void>;
  /** Go to a world right away (no picker). */
  travel(id: string): Promise<void>;
  /**
   * Land in a level the way the game does (a name from `ARRIVALS`), without the ride: its scene for
   * that arrival plays (`BuiltWorld.arrive`). With `first`, the save starts over from there.
   */
  arrive(level: ArrivalLevel, how: string, first?: Progress): Promise<void>;
  /** Forget every stamp, photo and wish, and reload the current world. */
  resetProgress(): Promise<void>;
  /** Momo changes into this outfit (an id from `MOMO_OUTFITS`), as her closet does; the save remembers it. */
  wear(id: string): void;
  /** Play the passport stamp moment with her next stamp, without saving it. */
  previewPassport(): void;
  /** Play a train ride (a city and its airport, either way) or a flight over the game, without traveling. */
  previewTrip(trip: TripPreview): Promise<void>;
  /** The story (`game/story.ts`): her name, Mama's camera, each world's finale. */
  story: {
    readonly name: string;
    /** This world has a finale, and whether it has played. */
    readonly finale: { exists: boolean; played: boolean };
    rename(name: string): Promise<void>;
    /** Start the first day at home again: she wakes up and Mama brings it. */
    replayIntro(): Promise<void>;
    /** Tick off every photo wish of this world (the celebration and the finale follow). */
    finishWishes(): void;
    /** Forget that this world's finale played, and play it (if she has all its wishes). */
    replayFinale(): void;
  };
  /** Her quests (`game/quests/`). Jumping and resetting rebuild the level around her. */
  quests: {
    list(): {
      id: string;
      title: string;
      icon: string;
      steps: number;
      /** The step she's on (`steps`: all done). */
      step: number;
      asked: boolean;
      done: boolean;
      /** Things of the step she's on still to do. */
      missing: string[];
    }[];
    /**
     * Start a quest over at `step` (everything before it done; `steps`: all done; -1: never asked).
     * With a `place` she's put there, and the quests before this one are done even at -1, so she's
     * asked next.
     */
    jump(id: string, step: number, place?: DevPlace): Promise<void>;
    /** Forget a quest (and its keepsake). */
    reset(id: string): Promise<void>;
    /** The quest marker is on (saved in this browser). */
    marker: boolean;
  };
  /** The game calls these every frame while the dev panel is loaded. */
  dev: DevHooks | null;
}

/** Somewhere in a level, looking along `yaw`. Without `y`: on the ground there. */
export interface DevPlace {
  level: ArrivalLevel;
  x: number;
  y?: number;
  z: number;
  yaw: number;
}

export type TripPreview =
  | { by: "train"; city: CityId; toAirport: boolean }
  | { by: "plane"; from: AirportId; to: CityId };

export interface DevHooks {
  /** True while the panel moves the camera itself (orbit camera, face close-ups). Her controls pause. */
  readonly ownsCamera: boolean;
  /** After the controlled character's `update()`, before the physics step. */
  beforePhysics(dt: number, t: number): void;
  /** After the physics step and her `animate()`. */
  afterPhysics(dt: number, t: number): void;
  /** Called instead of the follow camera while `ownsCamera`. */
  camera(dt: number, t: number): void;
  /** Return true if the panel drew the frame itself (split views). */
  render(look: Look): boolean;
  /** A world was (re)built: everything the panel put in the old one is gone. */
  entered(): void;
}
