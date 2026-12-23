import type * as THREE from "three";
import type { GameCtx } from "../context";
import type { SurfaceFn } from "../player";
import type { BirdStyle, CatHome } from "../critters";
import type { MsgKey } from "../../i18n";
import type { CameraZone } from "../../engine/cameraZones";

/** Cities she lives in and visits. Each has its own airport, reached by train. */
export type CityId = "japan" | "bangkok" | "vienna";
/** Airports: one per city, all built from the same level with a theme (`worlds/airport`). */
export type AirportId = "kix" | "bkk" | "vie";
export type WorldId = CityId | AirportId;
/** Places inside a world (houses, shops), entered through a door rather than the travel picker. */
export type PlaceId = "home" | "omi";
/** Dev-only levels: kit sheets that lay out a world's art kit for review. Not in the travel picker or the save. */
export type KitId = "kit-bangkok" | "kit-vienna";
/** Anything she can be in: a world (island), a place or a kit sheet. Each is its own scene, loaded on entry. */
export type LevelId = WorldId | PlaceId | KitId;

/** Where she appears and which way the camera looks (she faces away from it). */
export type Spot = { pos: THREE.Vector3; yaw: number };

/** Circle on the ground: where a flock or a wandering animal stays. */
export type Area = { x: number; z: number; r: number };

/**
 * A view for the dev panel's Spots: her feet and facing, plus where the orbit camera sits and looks.
 * Same shape as the panel's own saved spots.
 */
export type DevSpot = {
  name: string;
  x: number;
  z: number;
  yaw: number;
  y?: number;
  cam?: [number, number, number];
  target?: [number, number, number];
};

/** Clamp a point (x and z, in place) so she stays on the island. */
export type Bounds = (p: THREE.Vector3) => void;

/**
 * What every world's `build()` returns. Shared critters (cats, birds, butterflies) are created by
 * the session from these lists; anything world-specific (tuk-tuks, trams, swans) the world builds
 * itself and animates through `ctx.updaters`.
 */
export interface BuiltWorld {
  /** Finalize fixed scenery before the session adds the player and critters. */
  afterBake?(): void;
  /** Combine compatible plain colors during the level's static bake. */
  packScenery?: boolean;
  /** Where she starts when the game opens in this world. */
  spawn: THREE.Vector3;
  /** Camera yaw at the start (she faces the same way). */
  spawnYaw: number;
  /** Where she appears after traveling here: on the platform (or at the stop) she gets off the train at. Defaults to spawn. */
  arrival?: Spot;
  /**
   * Where she appears when she comes in through a door (see `doors.ts`), by name. A door in another
   * level names the spot it leads to: Konan's door to her house leads to the house's "front".
   */
  entries?: Record<string, Spot>;
  /**
   * A day that starts here (at the spawn: not through a door, not by travel) starts with her asleep:
   * lying at `seat` (her hips), feet toward `yaw`. A moment after the game begins she wakes up,
   * stretches and hops out of bed to the spawn (`Player.getUp`).
   */
  wake?: {
    seat: THREE.Vector3;
    yaw: number;
    /** Runs when the day starts with her asleep here (as the level is made). */
    asleep?: () => void;
    /** Runs once she's up (the intro starts from here on a new game). */
    then?: () => void;
  };
  /**
   * Scenes for landing here, by the name of the arrival (`ARRIVALS` in `arrivals.ts`: "train",
   * "gate"…). One runs every time she lands that way, once the ride or the curtain is over and she
   * has the controls: it checks the story itself for whether it should play (and adds a beat when it
   * has), and starts its own cutscene. Not when she continues a saved game here.
   */
  arrive?: Record<string, () => void>;
  /**
   * This world's special event, once she has every photo wish on its list (`story.ts`). `main.ts`
   * puts the camera away and turns the controls off (`story.cutscene`) before `play`, and turns them
   * back on when it resolves; the story then remembers it (`finaleKey`), and the builder can check
   * that to leave the world changed for good. If she completes the list somewhere else (a place,
   * like Jiji at home), it plays the next time she's here.
   */
  finale?: { play(): Promise<void> };
  /**
   * How the camera frames her here. Indoors it sits higher and doesn't bump into walls; the walls
   * between it and her are cut down instead (`cutaway.ts`).
   */
  camera?: CameraFrame;
  /**
   * Boxes that change the camera and the scene while she's inside (`engine/cameraZones.ts`):
   * framing, a view that eases in when she stands still, things that fade in or out, cutaway walls
   * that only work indoors.
   */
  zones?: CameraZone[];
  bounds: Bounds;
  /** Ground type under a point, for footstep sounds and wading. */
  surfaceAt: SurfaceFn;
  cats?: CatHome[];
  birds?: { area: Area; count: number; style?: BirdStyle }[];
  butterflies?: THREE.Vector3[];
  /**
   * Ground that carries her along (moving walkways, carousels). Writes the ground's velocity at a
   * point into `out` and returns true, or returns false where the ground is still.
   */
  conveyor?: (x: number, y: number, z: number, out: THREE.Vector3) => boolean;
  /** Hand-picked views the dev panel lists under Spots (kit sheets use them for 10 m views). */
  devSpots?: { group: string; spots: DevSpot[] }[];
}

/** See `FollowCamera.frame`. */
export interface CameraFrame {
  /** Meters behind her (Momo-sized; default 5). */
  distance?: number;
  /** Starting pitch in radians (default 0.3). */
  pitch?: number;
  /** Pull in when something is between the camera and her (default true). */
  collide?: boolean;
}

export interface WorldModule {
  build(ctx: GameCtx): BuiltWorld;
}

/** A level's entry in the registry: cheap metadata, plus a loader for its (big) module. */
export interface LevelDef {
  id: LevelId;
  /** Short name for the travel picker, signs and the loading curtain (a message key: `t(def.name)`). */
  name: MsgKey;
  /** Emoji for the travel picker and the loading curtain. */
  icon: string;
  /** Default style preset id. */
  style: string;
  load: () => Promise<WorldModule>;
}

/** A world: a city or an airport. */
export interface WorldDef extends LevelDef {
  id: WorldId;
  /** Card color (check-in picker, boarding pass, boards). */
  color: string;
}

/**
 * A city. Its own train (or tram) goes to its airport; from there she flies to the other cities'
 * airports and takes their trains in.
 */
export interface CityDef extends WorldDef {
  id: CityId;
  airport: AirportId;
  /** Its passport stamp, given at its airport's passport control (`title` and `sub` are message keys). */
  stamp: { id: string; title: MsgKey; sub: MsgKey };
}

export interface AirportDef extends WorldDef {
  id: AirportId;
  /** The city its train goes to. */
  city: CityId;
}

/** A dev-only kit sheet: reached from the dev panel or `?world=`, never saved as where she is. */
export interface KitDef extends LevelDef {
  id: KitId;
  /** The world whose kit it shows (the travel picker shows that world as "here"). */
  world: WorldId;
}

/** A place inside a world, reached only through its doors. */
export interface PlaceDef extends LevelDef {
  id: PlaceId;
  /** The world it belongs to (the travel picker shows that world as "here"). */
  world: WorldId;
}
