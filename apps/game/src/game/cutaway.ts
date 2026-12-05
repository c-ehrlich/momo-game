import type * as THREE from "three";
import { damp, mergeChildren } from "../engine/kit";
import type { GameCtx } from "./context";

/** How tall a cut-down wall stays by default (fraction of its height): enough to show the room's outline. */
const STUB = 0.1;
/** She is checked from the camera at her middle and at both shoulders, so walls just beside the line go too. */
const SPREAD = 0.45;

interface Wall {
  obj: THREE.Object3D;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  stub: number;
  cut: number;
}

/**
 * Walls of a dollhouse-style interior: every wall standing between the camera and her is cut down
 * to a stub (like a doll's house with the front open), and grows back when the camera moves on.
 * There are no ceilings, so the camera can look down into a room from anywhere. Collision is
 * unchanged: a cut wall still blocks her.
 *
 * Build each wall segment in its own group (bottom at the floor) and `add` it with its two ends.
 * The group is kept out of static batching and its parts are merged per material, so a wall costs
 * one draw call per material.
 */
export class Cutaway {
  private walls: Wall[] = [];

  constructor(private ctx: GameCtx) {
    ctx.updaters.push((dt) => this.update(dt));
  }

  /** A wall from (ax, az) to (bx, bz), drawn by `obj`. Cut down, it keeps `stub` of its height. */
  add(obj: THREE.Object3D, ax: number, az: number, bx: number, bz: number, stub = STUB) {
    obj.userData.dynamic = true;
    mergeChildren(obj);
    this.walls.push({ obj, ax, az, bx, bz, stub, cut: 0 });
  }

  private update(dt: number) {
    const cam = this.ctx.camPos;
    const p = this.ctx.playerPos;
    // Sideways direction (in the ground plane) for the shoulder checks.
    let sx = -(p.z - cam.z);
    let sz = p.x - cam.x;
    const sl = Math.hypot(sx, sz) || 1;
    sx = (sx / sl) * SPREAD;
    sz = (sz / sl) * SPREAD;
    for (const w of this.walls) {
      const blocks =
        crosses(cam.x, cam.z, p.x, p.z, w) || crosses(cam.x, cam.z, p.x + sx, p.z + sz, w) || crosses(cam.x, cam.z, p.x - sx, p.z - sz, w);
      w.cut = damp(w.cut, blocks ? 1 : 0, blocks ? 14 : 5, dt);
      w.obj.scale.y = 1 - w.cut * (1 - w.stub);
    }
  }
}

/** Does the segment (x0, z0)–(x1, z1) cross the wall (in the ground plane)? */
function crosses(x0: number, z0: number, x1: number, z1: number, w: Wall) {
  const d1 = side(w.ax, w.az, w.bx, w.bz, x0, z0);
  const d2 = side(w.ax, w.az, w.bx, w.bz, x1, z1);
  if (d1 * d2 > 0) return false;
  const d3 = side(x0, z0, x1, z1, w.ax, w.az);
  const d4 = side(x0, z0, x1, z1, w.bx, w.bz);
  return d3 * d4 <= 0;
}

function side(ax: number, az: number, bx: number, bz: number, px: number, pz: number) {
  return (bx - ax) * (pz - az) - (bz - az) * (px - ax);
}
