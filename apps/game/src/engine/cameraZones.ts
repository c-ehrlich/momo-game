import type * as THREE from "three";
import type { FollowCamera, ZoneFrame } from "./camera";

/**
 * Camera zones: boxes in a level that change how the camera and the scene behave while she is
 * inside one. A level lists them in `BuiltWorld.zones`; `main.ts` runs a `CameraZones` for the
 * level and calls `update` every frame.
 *
 * - Framing: `distance`, `pitch`, `collide` and `minPitch` replace the level's own framing
 *   (`FollowCamera.frame`) and ease in; leaving restores what was there before.
 * - `look`: a view that eases in when she stands still (look north from the bridge, out of a
 *   window) and lets go when she moves or the view is dragged.
 * - `show` / `hide`: objects that fade in or out while she's in the zone (an interior that only
 *   draws while she's in or near it; the floors above her). An object listed under some zone's
 *   `show` is hidden everywhere else.
 * - `switches`: things that are only on inside the zone (a `Cutaway`'s walls only cut away while
 *   she's indoors).
 *
 * Zones can overlap or nest: every zone she is in counts, and where two set the same thing the one
 * with the higher `priority` wins (the apartment over the tower around it, the window over the
 * apartment). A zone with no framing fields at all just shows, hides or switches things.
 */
export interface CameraZone {
  /** For debugging and the dev panel. */
  name: string;
  /** The box, in world coordinates. */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  /** Higher wins where zones overlap (default 0). */
  priority?: number;
  /** Camera framing while inside (see `ZoneFrame`). */
  frame?: ZoneFrame;
  show?: THREE.Object3D[];
  hide?: THREE.Object3D[];
  switches?: Switch[];
}

/** Something a zone turns on while she's in it (and off when she leaves). */
export interface Switch {
  enabled: boolean;
}

/** Once in, she counts as inside until she's this far out, so standing on an edge doesn't flicker. */
const MARGIN = 0.3;
/** Seconds to fade an object in or out. */
const FADE = 0.35;

export class CameraZones {
  private inside = new Set<CameraZone>();
  private fades = new Map<THREE.Object3D, Fade>();
  private switches = new Set<Switch>();
  private frameKey = "";
  private sorted: CameraZone[];

  constructor(
    private cam: FollowCamera,
    zones: readonly CameraZone[],
  ) {
    this.sorted = [...zones].sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
    for (const z of zones) {
      for (const o of z.show ?? []) this.fadeOf(o).home = 0;
      for (const o of z.hide ?? []) this.fadeOf(o);
      for (const s of z.switches ?? []) this.switches.add(s);
    }
    for (const f of this.fades.values()) f.snap(f.home);
    for (const s of this.switches) s.enabled = false;
  }

  /** The zones she's in now, lowest priority first. */
  get active(): CameraZone[] {
    return this.sorted.filter((z) => this.inside.has(z));
  }

  /**
   * Call every frame with her feet position. `snap` jumps straight to the end of every fade (when
   * she was just put somewhere, so nothing fades in around her).
   */
  update(dt: number, p: THREE.Vector3, snap = false) {
    let changed = false;
    for (const z of this.sorted) {
      const m = this.inside.has(z) ? MARGIN : 0;
      const isIn =
        p.x > z.x0 - m && p.x < z.x1 + m && p.y > z.y0 - m && p.y < z.y1 + m && p.z > z.z0 - m && p.z < z.z1 + m;
      if (isIn === this.inside.has(z)) continue;
      changed = true;
      if (isIn) this.inside.add(z);
      else this.inside.delete(z);
    }
    if (changed || snap) this.apply();
    for (const f of this.fades.values()) {
      if (snap) f.snap(f.want);
      else f.update(dt);
    }
  }

  private apply() {
    const active = this.active;
    // Framing: higher priority overrides field by field. Only tell the camera when it changed, so
    // a re-merge doesn't count as entering again.
    let frame: ZoneFrame | undefined;
    for (const z of active) if (z.frame) frame = { ...frame, ...z.frame };
    const key = frame ? JSON.stringify(frame) : "";
    if (key !== this.frameKey) {
      this.frameKey = key;
      this.cam.setZone(frame ?? null);
    }
    for (const f of this.fades.values()) f.want = f.home;
    for (const z of active) {
      for (const o of z.show ?? []) this.fades.get(o)!.want = 1;
    }
    // Hiding wins over showing (the floors above her stay hidden in the lift lobby too).
    for (const z of active) {
      for (const o of z.hide ?? []) this.fades.get(o)!.want = 0;
    }
    const on = new Set<Switch>();
    for (const z of active) for (const s of z.switches ?? []) on.add(s);
    for (const s of this.switches) s.enabled = on.has(s);
  }

  private fadeOf(o: THREE.Object3D) {
    let f = this.fades.get(o);
    if (!f) this.fades.set(o, (f = new Fade(o)));
    return f;
  }

  /** Put every faded object back on its own materials (the level is going away). */
  dispose() {
    for (const f of this.fades.values()) f.dispose();
    this.fades.clear();
    this.cam.setZone(null);
  }
}

/**
 * Fades one object in and out through its materials' opacity. While it fades, its meshes wear
 * transparent copies of their materials; fully in, they get their own materials back (so it
 * batches, sorts and outlines as before); fully out, the object isn't drawn at all.
 */
class Fade {
  /** Where it rests when no zone says otherwise: 1 = shown. */
  home = 1;
  want = 1;
  private cur = 1;
  private copies = new Map<THREE.Material, THREE.Material>();
  private originals = new Map<THREE.Mesh, THREE.Material>();
  private opacity = new Map<THREE.Material, number>();

  constructor(private obj: THREE.Object3D) {}

  snap(v: number) {
    this.want = v;
    this.cur = v;
    this.restore();
    this.obj.visible = v > 0;
  }

  update(dt: number) {
    if (this.cur === this.want) return;
    if (this.originals.size === 0) this.adopt();
    this.cur =
      this.want > this.cur ? Math.min(this.want, this.cur + dt / FADE) : Math.max(this.want, this.cur - dt / FADE);
    this.obj.visible = this.cur > 0;
    if (this.cur === 1 || this.cur === 0) {
      this.restore();
      return;
    }
    const o = this.cur * this.cur * (3 - 2 * this.cur);
    for (const [m, base] of this.opacity) m.opacity = base * o;
  }

  /** Swap every mesh onto a transparent copy of its material. */
  private adopt() {
    this.obj.traverse((x) => {
      const mesh = x as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      // A styled mesh shows a variant of its base material (see `Look`): go by the base.
      const cur = (mesh.userData.baseMat as THREE.Material | undefined) ?? mesh.material;
      let m = this.copies.get(cur);
      if (!m) {
        m = cur.clone();
        m.transparent = true;
        this.copies.set(cur, m);
        this.opacity.set(m, cur.opacity);
      }
      this.originals.set(mesh, cur);
      mesh.material = m;
      delete mesh.userData.baseMat;
    });
  }

  private restore() {
    for (const [mesh, m] of this.originals) {
      mesh.material = m;
      delete mesh.userData.baseMat;
    }
    this.originals.clear();
  }

  dispose() {
    this.restore();
    for (const m of this.copies.values()) m.dispose();
    this.copies.clear();
  }
}
