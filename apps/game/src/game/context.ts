import type * as THREE from "three";
import type { RAPIER, Physics } from "../engine/physics";
import type { Instancer } from "../engine/kit";
import type { Particles } from "../engine/particles";
import type { Sfx } from "../engine/audio";
import type { Hud } from "../ui/hud";

/** Something the player can walk up to and use with the action button. */
export interface Interactable {
  pos(): THREE.Vector3;
  radius: number;
  icon: string;
  label: string;
  enabled(): boolean;
  act(): void;
}

export interface Fx {
  dust: Particles;
  sparkle: Particles;
  hearts: Particles;
}

/** Axis-aligned area to keep clear of grass and flowers. */
export type Rect = { x0: number; z0: number; x1: number; z1: number };

export interface GameCtx {
  scene: THREE.Scene;
  physics: Physics;
  inst: Instancer;
  fx: Fx;
  sfx: Sfx;
  hud: Hud;
  interactables: Interactable[];
  /** Per-frame callbacks for animated props. */
  updaters: ((dt: number, t: number) => void)[];
  /** Dynamic physics bodies whose meshes follow the simulation. */
  dynamics: { body: RAPIER.RigidBody; mesh: THREE.Object3D }[];
  blocked: Rect[];
  /** Feet position of the player, updated every frame. */
  playerPos: THREE.Vector3;
  playerVel: THREE.Vector3;
  /** Set once the player exists. */
  movePlayer?: (x: number, y: number, z: number) => void;
  sitPlayer?: (seat: THREE.Vector3, yaw: number) => void;
  isSeated?: () => boolean;
}
