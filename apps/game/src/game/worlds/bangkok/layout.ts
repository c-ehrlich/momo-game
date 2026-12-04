import * as THREE from "three";
import { bakeStatic } from "../../../engine/kit";

/** Bangkok layout (meters). +x = east, −z = north. The road runs along x; the canal along x in the south. */
export const R = 36;
export const ROAD = 4.5; // road: z in [-ROAD, ROAD]
export const WALK = 2.0; // sidewalk width on both sides
export const CURB = 0.15;
export const CANAL_N = 16; // canal walls
export const CANAL_S = 22;
export const WATER_Y = -0.38;
export const CANAL_BED = -0.75;

/** Skytrain: single track on a viaduct over the road, station platform on the south side. */
export const TRACK_Z = 1.0;
export const DECK_TOP = 7.4;
export const PLAT = { x0: -4, x1: 16.2, z0: 2.6, z1: 8.4, y: 8.1 };
export const STAIRS = { x0: 16.2, x1: 28.4, z0: 6.5, z1: 8.3, steps: 27 };

export const SHOP_FRONT = -6.5;
export const SHOP_BACK = -13.5;
export const SOI = { x0: -6, x1: -2 };
export const TEMPLE = { x0: -15, x1: 9, z0: -31, z1: -17 };
export const HALL = { x: -4, z: -24, w: 8, d: 10 };
export const STORE = { x0: -27, x1: -17, z0: 8.6, z1: 14.6, h: 3.6 };
export const PIER = { x0: -2.2, x1: 2.2, z0: 15.6, z1: 18.8, y: -0.12 };
export const GHAT = { x0: 8, x1: 11 }; // steps down into the canal
export const BOAT_Z = 19.9;
export const LIZARD_Z = 17.6;

/** Shophouse fronts carry geckos; the temple and store add a few more. */
export type WallSpot = { x: number; y: number; z: number; n?: number };

/**
 * Merge a detached model (a vehicle, an animal) into one mesh per material, so a moving thing
 * costs a few draw calls instead of dozens. Children marked `userData.dynamic` stay separate
 * (spinning wheels). Marks the group dynamic so the world bake leaves it alone.
 */
export function bakeModel(g: THREE.Group) {
  const parent = g.parent;
  const p = g.position.clone();
  const r = g.rotation.clone();
  g.removeFromParent();
  g.position.set(0, 0, 0);
  g.rotation.set(0, 0, 0);
  bakeStatic(g);
  g.position.copy(p);
  g.rotation.copy(r);
  g.userData.dynamic = true;
  parent?.add(g);
  return g;
}

/** Matrix for an instance that is tilted by `rx` first, then turned by `ry` (leaves, fronds). */
const q = new THREE.Quaternion();
const e = new THREE.Euler();
export function m4yx(x: number, y: number, z: number, ry: number, rx: number, sx = 1, sy = sx, sz = sx, rz = 0) {
  q.setFromEuler(e.set(rx, ry, rz, "YXZ"));
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
}
