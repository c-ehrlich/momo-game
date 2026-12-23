import * as THREE from "three";
import { Rig } from "../../engine/anim/rig";
import type { Avatar } from "../avatar";

export type Side = "R" | "L";
/** How a character without knees gets lower: shorter legs, legs out to the sides, or one forward and one back. */
export type CrouchStyle = "squash" | "frog" | "kneel";

/** Knobs of the solvers below, shared by everyone (the dev panel's Anim tab edits them). */
export const RIG_TUNING = {
  crouch: "squash" as CrouchStyle,
  /** Hands reach for their targets. Off: only what the clip keyed. */
  ik: true,
  /** The head turns to its target. */
  look: true,
  /**
   * Arms are short and heads are big: a reaching arm grows to `reach` times its length (so her hand
   * gets past her own face), and up to `stretch` times for something just out of reach.
   */
  reach: 1.45,
  stretch: 1.6,
  /** How much of the leg length a full crouch takes away. */
  drop: 0.6,
};

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const tmp = new THREE.Vector3();

/**
 * Names for the joints of an `Avatar` (Momo and the family share them), plus the things a clip can
 * ask for without knowing who plays it:
 *
 * - `crouch` (0..1) and `tiptoe` (0..1): hips down or up, feet staying on the ground.
 * - `reachR` / `reachL` (0..1): that hand goes to `reach.R.target` (a point in the world). The arm
 *   aims at it, and the body bends and crouches as much as it takes, starting from the clip's pose.
 *   So one petting clip fits Momo and Papa, and a cat on the ground or on a wall.
 * - `look` (0..1): the head turns to `lookAt`.
 * - `smile` (0..1): happy, half-closed eyes.
 */
export class AvatarRig extends Rig {
  readonly reach: Record<Side, { target: THREE.Vector3; gap: number }> = {
    R: { target: new THREE.Vector3(), gap: 0 },
    L: { target: new THREE.Vector3(), gap: 0 },
  };
  readonly lookAt = new THREE.Vector3();
  /** Shoulder height above the hips, arm length to the palm. */
  readonly shoulder: number;
  readonly arm: number;
  private shoeBase: number[];

  constructor(readonly avatar: Avatar) {
    super();
    const a = avatar;
    this.joint("body", a.body)
      .joint("head", a.head)
      .joint("armR", a.armR)
      .joint("armL", a.armL)
      .joint("legR", a.legR)
      .joint("legL", a.legL);
    a.eyes.forEach((e, i) => this.joint(`eye${i}`, e));
    a.tails.forEach((t, i) => this.joint(`tail${i}`, t));
    const shoes = a.shoes?.meshes ?? [];
    shoes.forEach((s, i) => this.joint(`shoe${i}`, s));
    this.shoeBase = shoes.map((s) => s.position.y);
    this.pair("armR", "armL").pair("legR", "legL").pair("reachR", "reachL").sideways("hand.side");
    this.shoulder = a.armR.position.y;
    this.arm = Math.abs(a.handY);
  }

  /** The highest a hand gets, above the feet: on tiptoe, arm straight up. */
  get maxReach() {
    return this.avatar.hipY * 1.1 + this.shoulder + this.arm * RIG_TUNING.stretch * 0.9;
  }

  /**
   * How far from something she should stand to touch it in a given pose: target `y` above her
   * feet, `aside` radians to the side of straight ahead (the side of the hand that reaches), body
   * bent forward by `bend`, crouched by `crouch`.
   */
  standOff(y: number, aside: number, bend: number, crouch: number) {
    const hip = this.avatar.hipY;
    const arm = this.arm * RIG_TUNING.reach;
    const top = hip * (1 - RIG_TUNING.drop * crouch) + this.shoulder * Math.cos(bend);
    const rise = Math.min(arm * 0.95, Math.abs(top - y));
    // Seen from above: the shoulder is `sx` to the side and `sz` ahead of her middle; the target lies `reach` from it.
    const sx = Math.abs(this.avatar.armR.position.x);
    const sz = this.shoulder * Math.sin(bend);
    const b = sx * Math.sin(aside) + sz * Math.cos(aside);
    return b + Math.sqrt(Math.max(0, b * b - (sx * sx + sz * sz) + arm * arm - rise * rise));
  }

  /** The palm of a hand, in the world. */
  hand(side: Side, out: THREE.Vector3) {
    const arm = side === "R" ? this.avatar.armR : this.avatar.armL;
    arm.updateWorldMatrix(true, false);
    return arm.localToWorld(out.set(0, -this.arm, 0));
  }

  /** Turn the clip's high-level channels into joints, and lay her skirt over her legs. Call after the animator. */
  solve() {
    const a = this.avatar;
    const T = RIG_TUNING;
    const hip = a.hipY;
    let h = hip * (1 - T.drop * clamp(this.get("crouch"), 0, 1) + 0.1 * clamp(this.get("tiptoe"), 0, 1));
    let bend = a.body.rotation.x;
    const wR = T.ik ? clamp(this.get("reachR"), 0, 1) : 0;
    const wL = T.ik ? clamp(this.get("reachL"), 0, 1) : 0;
    const w = Math.max(wR, wL);

    if (w > 0.001) {
      // The body: bend and crouch until the shoulder is an arm's length from the target.
      const side: Side = wR >= wL ? "R" : "L";
      const arm = side === "R" ? a.armR : a.armL;
      a.root.updateWorldMatrix(true, false);
      const t = a.root.worldToLocal(tmp.copy(this.reach[side].target));
      const lat = t.x - arm.position.x;
      const full = this.arm * T.reach;
      const len = Math.sqrt(Math.max(full * full - lat * lat, (full * 0.3) ** 2));
      const sol = fitShoulder(t.y, t.z - a.body.position.z, len, this.shoulder, bend, h / hip, hip, 1 - T.drop);
      bend = lerp(bend, sol.bend, w);
      h = lerp(h, sol.u * hip, w);
    }

    const k = h / hip;
    if (Math.abs(k - 1) > 1e-4) {
      this.set("body.y", a.body.position.y + h - hip);
      const style = k > 1 ? "squash" : T.crouch;
      if (style === "squash") {
        this.set("legL.sy", k);
        this.set("legR.sy", k);
        // Shoes keep their size and stay on the ground.
        this.shoeBase.forEach((y0, i) => {
          this.set(`shoe${i}.sy`, this.get(`shoe${i}.sy`) / k);
          this.set(`shoe${i}.y`, -hip + (y0 + hip) / k);
        });
      } else {
        const th = Math.acos(clamp(k, 0, 1));
        if (style === "frog") {
          this.set("legL.rz", th);
          this.set("legR.rz", -th);
        } else {
          this.set("legL.rx", -th);
          this.set("legR.rx", th);
        }
      }
    }
    if (w > 0.001) this.set("body.rx", bend);

    if (w > 0.001) {
      a.body.updateWorldMatrix(true, false);
      for (const side of ["R", "L"] as Side[]) {
        const ws = side === "R" ? wR : wL;
        if (ws <= 0.001) continue;
        const name = side === "R" ? "armR" : "armL";
        const arm = side === "R" ? a.armR : a.armL;
        const d = a.body.worldToLocal(tmp.copy(this.reach[side].target)).sub(arm.position);
        const dist = Math.max(1e-4, d.length());
        d.multiplyScalar(1 / dist);
        // The arm hangs along -Y; with rotation order XYZ these two angles point it along `d`.
        this.set(`${name}.rx`, lerpAngle(this.get(`${name}.rx`), Math.atan2(-d.z, -d.y), ws));
        this.set(`${name}.rz`, lerp(this.get(`${name}.rz`), Math.asin(clamp(d.x, -1, 1)), ws));
        const stretch = clamp(dist / this.arm, 0.8, T.stretch);
        this.set(`${name}.sy`, lerp(1, stretch, ws));
        this.reach[side].gap = dist - this.arm * stretch;
      }
    }

    const look = T.look ? clamp(this.get("look"), 0, 1) : 0;
    if (look > 0.001) {
      a.body.updateWorldMatrix(true, false);
      const d = a.body.worldToLocal(tmp.copy(this.lookAt)).sub(a.head.position);
      d.y -= a.headCenter.position.y;
      const yaw = clamp(Math.atan2(d.x, d.z), -1.1, 1.1);
      const pitch = clamp(Math.atan2(-d.y, Math.hypot(d.x, d.z)), -0.6, 0.45);
      this.set("head.ry", lerp(this.get("head.ry"), yaw, look));
      this.set("head.rx", lerp(this.get("head.rx"), pitch, look));
    }

    const smile = clamp(this.get("smile"), 0, 1);
    if (smile > 0.001) a.eyes.forEach((_, i) => this.set(`eye${i}.sy`, this.get(`eye${i}.sy`) * (1 - 0.72 * smile)));
    a.skirt?.update();
  }
}

function lerpAngle(a: number, b: number, t: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/**
 * Seen from the side: the hips are `u * hip` above the feet, the body (length `s`, hips to
 * shoulder) leans forward by `bend`. Find the bend and hip height nearest the given ones that put
 * the shoulder `len` away from the target at (`ty` up, `tz` ahead). A few damped Gauss-Newton
 * steps from the clip's pose every frame: no memory, so scrubbing a clip gives the same pose.
 */
function fitShoulder(
  ty: number,
  tz: number,
  len: number,
  s: number,
  bend0: number,
  u0: number,
  hip: number,
  uMin: number,
) {
  let bend = bend0;
  let u = u0;
  // How strongly it holds on to the clip's pose (small: touching matters more). Bending over
  // swings her big head forward, so she would rather crouch.
  const holdBend = 0.03;
  const hold = 0.004;
  for (let i = 0; i < 12; i++) {
    const dy = ty - (u * hip + s * Math.cos(bend));
    const dz = tz - s * Math.sin(bend);
    const d = Math.max(1e-5, Math.hypot(dy, dz));
    const r = d - len;
    const dBend = (dy * s * Math.sin(bend) - dz * s * Math.cos(bend)) / d;
    const dU = (-dy * hip) / d;
    bend -= (0.6 * (r * dBend + holdBend * (bend - bend0))) / (dBend * dBend + holdBend);
    u -= (0.6 * (r * dU + hold * (u - u0))) / (dU * dU + hold);
    bend = clamp(bend, -0.25, 1.2);
    u = clamp(u, uMin, 1.1);
  }
  return { bend, u };
}
