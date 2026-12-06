import * as THREE from "three";
import { geo, group, mergeChildren, part } from "../../../../engine/kit";
import type { GameCtx } from "../../../context";
import { Cutaway } from "../../../cutaway";

/**
 * Walls for the Bangkok interiors (the timber house, the condo's lobby and Papa's floor): straight
 * runs with doorways and windows, each a `Cutaway` piece that fades while it hides her from the
 * camera. A low base stays so rooms keep their outline, and an invisible proxy keeps casting the
 * wall's shadow so the light in a room doesn't change when a wall fades. Colliders are boxes per
 * piece: doorways are open below their head, windows and glass are solid.
 *
 * Glass panes are not part of the fading walls: they are see-through anyway, and they don't write
 * depth, so the ink outlines of what's behind them stay.
 *
 * The cutaway only works while `cut.enabled` (a camera zone switches it on while she's inside).
 */
export interface WallLook {
  /** The wall itself (inside face, and outside too unless `outside` is set). */
  wall: THREE.Material;
  /** Outside face of exterior walls (cladding, weathered teak). */
  outside?: THREE.Material;
  /** Window and door frames. */
  frame: THREE.Material;
  glass: THREE.Material;
  /** Skirting along the base, inside. */
  skirting?: THREE.Material;
}

export type Opening = {
  /** From and to, along the wall. */
  a: number;
  b: number;
  /** `door`: open up to `head`. `window`: glass between `sill` and `head`. `glass`: floor to ceiling. */
  kind: "door" | "window" | "glass";
  sill?: number;
  head?: number;
  /** Leave the glass out (an open window with shutters, a doorway with its own doors). */
  open?: boolean;
};

export interface WallOpts {
  /** Height above the floor. */
  h: number;
  /** Thickness (centered on the line). */
  t?: number;
  openings?: Opening[];
  /** Which side is outside (for `WallLook.outside`): +1 = the +z (or +x) side. */
  out?: 1 | -1;
  look?: Partial<WallLook>;
}

/** Casts a wall's shadow whether the wall is faded or not. Draws nothing. */
const SHADOW = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

export class Walls {
  readonly cut: Cutaway;
  /** Glass panes, and anything else that stays put: add it where it belongs. */
  readonly glass: THREE.Group;
  private shadows: THREE.Group;
  private base: THREE.Group;

  /**
   * `y` is the floor; `baseH` how much of every wall stays when it fades. `root` gets the bases and
   * glass (and the shadow proxies); the fading parts go straight into the scene (they must stay
   * outside groups that fade or batch).
   */
  constructor(
    private ctx: GameCtx,
    root: THREE.Object3D,
    private y: number,
    private lookDef: WallLook,
    private baseH = 0.25,
  ) {
    this.cut = new Cutaway(ctx);
    this.base = group(root);
    this.glass = group(root);
    this.glass.userData.dynamic = true;
    this.shadows = group(root);
    this.shadows.userData.dynamic = true;
  }

  /** A wall along x (at z = `at`, from `a` to `b`) or along z (at x = `at`). */
  add(axis: "x" | "z", at: number, a: number, b: number, o: WallOpts) {
    if (b < a) [a, b] = [b, a];
    const look = { ...this.lookDef, ...o.look };
    const t = o.t ?? 0.15;
    const H = o.h;
    const top = this.y + H;
    const L = b - a;
    const { ctx, y: y0 } = this;
    const frame = (p: THREE.Object3D) => (axis === "x" ? group(p, a, y0, at) : group(p, at, y0, a, -Math.PI / 2));
    // The wall runs along +x of its own frame; for walls along z, local +z points to world -x.
    const g = frame(ctx.scene);
    const base = frame(this.base);
    const shadow = frame(this.shadows);
    const glass = frame(this.glass);
    const outSign = o.out === undefined ? 0 : axis === "x" ? o.out : -o.out;
    const collide = (s0: number, s1: number, h0: number, h1: number) => {
      const s = (s0 + s1) / 2;
      const hx = (s1 - s0) / 2;
      const hy = (h1 - h0) / 2;
      const yc = y0 + (h0 + h1) / 2;
      if (axis === "x") ctx.physics.box(a + s, yc, at, hx, hy, t / 2);
      else ctx.physics.box(at, yc, a + s, t / 2, hy, hx);
    };
    /** A slab of wall from s0 to s1 along it, h0 to h1 above the floor. */
    const slab = (s0: number, s1: number, h0: number, h1: number) => {
      const len = s1 - s0;
      if (len < 0.01 || h1 - h0 < 0.01) return;
      const mid = (s0 + s1) / 2;
      const lo = Math.max(h0, this.baseH);
      if (h0 < this.baseH) {
        const bh = Math.min(h1, this.baseH) - h0;
        part(base, geo.box(len, bh, t), look.wall, mid, h0 + bh / 2, 0);
      }
      if (h1 > lo) {
        const hh = h1 - lo;
        if (look.outside && outSign) {
          // Two skins: the inside wall and the outside cladding.
          part(g, geo.box(len, hh, t / 2), look.wall, mid, lo + hh / 2, (-outSign * t) / 4, { shadow: false });
          part(g, geo.box(len, hh, t / 2), look.outside, mid, lo + hh / 2, (outSign * t) / 4, { shadow: false });
        } else part(g, geo.box(len, hh, t), look.wall, mid, lo + hh / 2, 0, { shadow: false });
        part(shadow, geo.box(len, hh, t), SHADOW, mid, lo + hh / 2, 0);
      }
    };
    const openings = [...(o.openings ?? [])].sort((p, q) => p.a - q.a);
    let s0 = 0;
    for (const op of openings) {
      const p0 = op.a - a;
      const p1 = op.b - a;
      slab(s0, p0, 0, H);
      collide(s0, p0, 0, H);
      s0 = p1;
      const head = op.head ?? (op.kind === "glass" ? H - 0.12 : op.kind === "door" ? 2.1 : 2.2);
      const sill = op.kind === "window" ? (op.sill ?? 0.8) : 0;
      // Above, and below a window.
      slab(p0, p1, head, H);
      collide(p0, p1, head, H);
      if (op.kind === "window") slab(p0, p1, 0, sill);
      if (op.kind !== "door") collide(p0, p1, 0, head);
      else if (sill > 0) collide(p0, p1, 0, sill);
      // Frame round the opening (fades with the wall), and the pane.
      const len = p1 - p0;
      const mid = (p0 + p1) / 2;
      const fw = 0.06;
      const ft = t + 0.03;
      const lo = Math.max(sill, this.baseH);
      part(g, geo.box(len + fw * 2, fw, ft), look.frame, mid, head + fw / 2, 0, { shadow: false });
      for (const s of [p0 - fw / 2, p1 + fw / 2])
        part(g, geo.box(fw, head - lo, ft), look.frame, s, (head + lo) / 2, 0, { shadow: false });
      if (sill > 0) part(g, geo.box(len + fw * 2, fw, ft + 0.04), look.frame, mid, sill - fw / 2, 0, { shadow: false });
      if (op.kind !== "door" && !op.open) {
        part(glass, geo.box(len, head - sill, 0.02), look.glass, mid, (head + sill) / 2, 0, { shadow: false });
        // Mullions every 1.4 m or so on wide panes.
        const n = Math.round(len / 1.4);
        for (let i = 1; i < n; i++)
          part(g, geo.box(0.05, head - lo, t * 0.6), look.frame, p0 + (i * len) / n, (head + lo) / 2, 0, {
            shadow: false,
          });
      }
    }
    slab(s0, L, 0, H);
    collide(s0, L, 0, H);
    if (look.skirting) {
      // Along the inside face(s), broken at doorways and floor-to-ceiling glass.
      const breaks = openings.filter((op) => op.kind !== "window").map((op) => [op.a - a, op.b - a]);
      breaks.push([L, L]);
      for (const side of [-1, 1]) {
        if (outSign && side === outSign) continue;
        let p = 0;
        for (const [q0, q1] of breaks) {
          if (q0 - p > 0.05)
            part(base, geo.box(q0 - p, 0.08, 0.02), look.skirting, (p + q0) / 2, 0.04, (side * (t + 0.02)) / 2, {
              shadow: false,
            });
          p = q1;
        }
      }
    }
    const [ax, az, bx, bz] = axis === "x" ? [a, at, b, at] : [at, a, at, b];
    this.cut.add(g, ax, az, bx, bz, top);
    return g;
  }

  /** Merge the shadow proxies into one mesh (call once every wall is in). */
  finish() {
    const flat = new THREE.Group();
    this.shadows.add(flat);
    this.shadows.updateMatrixWorld(true);
    const casters: THREE.Object3D[] = [];
    this.shadows.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) casters.push(o);
    });
    for (const c of casters) flat.attach(c);
    mergeChildren(flat);
    for (const c of flat.children) (c as THREE.Mesh).castShadow = true;
  }
}
