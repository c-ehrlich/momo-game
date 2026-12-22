import type * as THREE from "three";
import type { GameCtx } from "./context";
import { mergeChildren } from "../engine/kit";

/** Besides her middle, the view is checked to both sides of her, so walls just beside the line go too. */
const SPREAD = 0.45;
/** Seconds to fade out and back in. Back in is slower and waits a moment, so walls don't flicker. */
const FADE_OUT = 0.18;
const FADE_IN = 0.45;
const LINGER = 0.35;

interface Wall {
  obj: THREE.Object3D;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Top of the wall (world y): a view line passing above it isn't blocked. */
  top: number;
  /** 1 = there, 0 = faded away. */
  show: number;
  /** Seconds since it last stood in the way. */
  clear: number;
  /** This wall's own copies of its materials, by the shared material they replace. */
  mats: Map<THREE.Material, THREE.Material>;
  /** Something was added (`touch`): its materials need swapping for this wall's copies. */
  dirty: boolean;
}

/**
 * Walls of a dollhouse-style interior. There are no ceilings, so the camera looks down into the
 * rooms; a wall that stands between the camera and her fades away, and fades back in when the
 * camera has moved on. Walls never move or change shape. Collision is unchanged: a faded wall still
 * blocks her.
 *
 * Build the part of each wall that fades in its own group and `add` it with its two ends. (Leave a
 * low base out of it, so the rooms keep their outline.) The group is kept out of static batching
 * and its parts are merged per material. Each wall gets its own copies of its materials, because
 * the fade is the materials' opacity.
 */
export class Cutaway {
  private walls: Wall[] = [];
  /**
   * While false, every wall stays (or fades back) in. A camera zone switches it on while she's
   * indoors (see `engine/cameraZones.ts`), for interiors that stand in an outdoor level.
   */
  enabled = true;

  constructor(private ctx: GameCtx) {
    ctx.updaters.push((dt) => this.update(dt));
  }

  /** A wall from (ax, az) to (bx, bz) reaching up to `top`, drawn by `obj`. */
  add(obj: THREE.Object3D, ax: number, az: number, bx: number, bz: number, top: number) {
    obj.userData.dynamic = true;
    mergeChildren(obj);
    this.walls.push({ obj, ax, az, bx, bz, top, show: 1, clear: 99, mats: new Map(), dirty: true });
  }

  /** Call after adding something to a wall's group (a window, a clock), so it fades with the wall. */
  touch(obj: THREE.Object3D) {
    const w = this.walls.find((x) => x.obj === obj);
    if (w) w.dirty = true;
  }

  private update(dt: number) {
    const cam = this.ctx.camPos;
    const p = this.ctx.playerPos;
    // The view lines end at her feet (so the floor she walks on shows too), in the middle and to
    // both sides.
    let sx = -(p.z - cam.z);
    let sz = p.x - cam.x;
    const sl = Math.hypot(sx, sz) || 1;
    sx = (sx / sl) * SPREAD;
    sz = (sz / sl) * SPREAD;
    const y = p.y + 0.15;
    for (const w of this.walls) {
      if (w.dirty) this.adopt(w);
      const blocks =
        this.enabled &&
        (hides(cam, p.x, y, p.z, w) || hides(cam, p.x + sx, y, p.z + sz, w) || hides(cam, p.x - sx, y, p.z - sz, w));
      w.clear = blocks ? 0 : w.clear + dt;
      const want = w.clear < LINGER ? 0 : 1;
      if (w.show === want) continue;
      w.show = want ? Math.min(1, w.show + dt / FADE_IN) : Math.max(0, w.show - dt / FADE_OUT);
      // Smoothstep, so it eases at both ends.
      const o = w.show * w.show * (3 - 2 * w.show);
      for (const [base, m] of w.mats) m.opacity = base.opacity * o;
      w.obj.visible = w.show > 0;
    }
  }

  /** Give every mesh of the wall this wall's own (fadeable) copy of its material. */
  private adopt(w: Wall) {
    w.dirty = false;
    const own = new Set(w.mats.values());
    w.obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      // A styled mesh shows a variant of its base material (see `Look`): go by the base.
      const cur = (mesh.userData.baseMat as THREE.Material | undefined) ?? mesh.material;
      if (own.has(cur)) return;
      let m = w.mats.get(cur);
      if (!m) {
        m = cur.clone();
        // Always in the transparent pass (the look copies this flag only once), but still writing
        // depth like its base does, so a wall that is there looks and outlines like any other, and
        // glass hung in it stays clear.
        m.transparent = true;
        w.mats.set(cur, m);
        own.add(m);
      }
      mesh.material = m;
      delete mesh.userData.baseMat;
    });
  }
}

/** Does the wall hide the point (x, y, z) from the camera? */
function hides(cam: THREE.Vector3, x: number, y: number, z: number, w: Wall) {
  const d1 = side(w.ax, w.az, w.bx, w.bz, cam.x, cam.z);
  const d2 = side(w.ax, w.az, w.bx, w.bz, x, z);
  if (d1 * d2 > 0) return false;
  const d3 = side(cam.x, cam.z, x, z, w.ax, w.az);
  const d4 = side(cam.x, cam.z, x, z, w.bx, w.bz);
  if (d3 * d4 > 0) return false;
  // Where along the view line it crosses the wall, and how high the line is there.
  const t = d1 === d2 ? 0 : d1 / (d1 - d2);
  return cam.y + (y - cam.y) * t < w.top;
}

function side(ax: number, az: number, bx: number, bz: number, px: number, pz: number) {
  return (bx - ax) * (pz - az) - (bz - az) * (px - ax);
}
