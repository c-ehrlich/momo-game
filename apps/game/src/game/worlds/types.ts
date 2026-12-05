import type * as THREE from "three";
import type { GameCtx, GiftInfo } from "../context";
import type { SurfaceFn } from "../player";
import type { BirdStyle, CatHome } from "../critters";

export type WorldId = "japan" | "bangkok" | "vienna" | "kix";

/** Circle on the ground: where a flock or a wandering animal stays. */
export type Area = { x: number; z: number; r: number };

/** Clamp a point (x and z, in place) so she stays on the island. */
export type Bounds = (p: THREE.Vector3) => void;

/**
 * What every world's `build()` returns. Shared critters (cats, birds, butterflies) and floating
 * gifts are created by the session from these lists; anything world-specific (tuk-tuks, trams,
 * swans) the world builds itself and animates through `ctx.updaters`.
 */
export interface BuiltWorld {
  /** Where she starts when the game opens in this world. */
  spawn: THREE.Vector3;
  /** Camera yaw at the start (she faces the same way). */
  spawnYaw: number;
  /** Where she appears after traveling here: next to this world's travel point. Defaults to spawn. */
  arrival?: { pos: THREE.Vector3; yaw: number };
  bounds: Bounds;
  /** Ground type under a point, for footstep sounds and wading. */
  surfaceAt: SurfaceFn;
  /**
   * Every gift on this island. Gifts with `pos` float there until she walks into them; the rest are
   * handed out by places or characters through `ctx.progress.giveGift`.
   */
  gifts: (GiftInfo & { pos?: THREE.Vector3 })[];
  cats?: CatHome[];
  birds?: { area: Area; count: number; style?: BirdStyle }[];
  butterflies?: THREE.Vector3[];
  /**
   * Ground that carries her along (moving walkways, carousels). Writes the ground's velocity at a
   * point into `out` and returns true, or returns false where the ground is still.
   */
  conveyor?: (x: number, y: number, z: number, out: THREE.Vector3) => boolean;
}

export interface WorldModule {
  build(ctx: GameCtx): BuiltWorld;
}

/** A world's entry in the registry: cheap metadata, plus a loader for its (big) module. */
export interface WorldDef {
  id: WorldId;
  /** Short kana name for the travel picker and signs. */
  name: string;
  /** Emoji for the travel picker. */
  icon: string;
  /** Card color in the travel picker. */
  color: string;
  /** Default style preset id. */
  style: string;
  /** The passport stamp of this world. */
  stamp: { id: string; title: string; sub: string };
  load: () => Promise<WorldModule>;
}
