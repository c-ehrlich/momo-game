import * as THREE from "three";

const LOOK_SPEED = 0.006;
const PITCH_SPEED = 0.004;
const MIN_PITCH = 0.06;
const MAX_PITCH = 1.1;

export type RayFn = (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) => number | null;

/**
 * Third-person follow camera. Kids shouldn't have to steer the camera, so it slowly swings
 * behind the direction of travel unless the player has dragged it recently.
 */
export class FollowCamera {
  yaw = 0;
  pitch = 0.3;
  distance = 5;
  /** How far above the feet it looks (about Momo's face). */
  height = 0.95;
  private curDist = 5;
  private want = { height: 0.95, distance: 5 };
  private focus = new THREE.Vector3();
  private lastManual = -10;
  private staged: CameraStage | null = null;
  /** The pitch from before a stage that set its own, to tilt back to afterwards. */
  private pitchHome: number | null = null;
  private tmp = new THREE.Vector3();
  private dir = new THREE.Vector3();
  /** Size of the subject relative to Momo, and the level's framing (`frame`). */
  private subject = 1;
  private base = 5;
  private collide = true;

  constructor(readonly cam: THREE.PerspectiveCamera) {}

  snap(target: THREE.Vector3) {
    this.height = this.want.height;
    this.distance = this.curDist = this.want.distance;
    this.focus.copy(target).y += this.height;
    this.apply();
  }

  /**
   * Frame a character of this height (Momo = 1.1 m): taller people get a higher focus point and a
   * camera further back. Eases over about a second unless `snap()` follows.
   */
  setSubject(height: number) {
    this.subject = height / 1.1;
    const k = this.subject;
    this.want.height = 0.95 * k;
    this.want.distance = this.base * k ** 0.6;
  }

  /**
   * How this level frames her: `distance` behind (for Momo; taller people get more), the starting
   * `pitch`, and whether walls pull the camera in (`collide`). Indoors the camera looks down from
   * higher up and passes through walls, which cut themselves away (`cutaway.ts`).
   */
  frame(o: { distance?: number; pitch?: number; collide?: boolean } = {}) {
    this.base = o.distance ?? 5;
    this.pitch = o.pitch ?? 0.3;
    this.pitchHome = null;
    this.collide = o.collide ?? true;
    this.setSubject(this.subject * 1.1);
  }

  /**
   * Frame a moment (she pets a cat, she tries on clothes): come closer, swing round to `yaw`, tilt
   * to `pitch`, look at a lower point. Eased; dragging the view still works and wins. `null` goes
   * back to following her, at the pitch it had before.
   */
  stage(o: CameraStage | null) {
    if (o?.pitch !== undefined && this.pitchHome === null) this.pitchHome = this.pitch;
    this.staged = o;
  }

  update(dt: number, now: number, target: THREE.Vector3, vel: THREE.Vector3, look: THREE.Vector2, ray: RayFn) {
    if (look.x !== 0 || look.y !== 0) {
      this.yaw -= look.x * LOOK_SPEED;
      this.pitch = THREE.MathUtils.clamp(this.pitch + look.y * PITCH_SPEED, MIN_PITCH, MAX_PITCH);
      this.lastManual = now;
      this.pitchHome = null;
    }

    const speed = Math.hypot(vel.x, vel.z);
    const st = this.staged;
    const ease = 1 - Math.exp(-dt * 5);
    if (st) {
      if (now - this.lastManual > 1.5) {
        if (st.yaw !== undefined) this.yaw += wrapAngle(st.yaw - this.yaw) * ease;
        if (st.pitch !== undefined) this.pitch += (st.pitch - this.pitch) * ease;
      }
    } else if (this.pitchHome !== null) {
      // The stage is over: tilt back to where it was.
      this.pitch += (this.pitchHome - this.pitch) * ease;
      if (Math.abs(this.pitchHome - this.pitch) < 0.004) this.pitchHome = null;
    }
    if (!st && speed > 0.6 && now - this.lastManual > 1.5) {
      const desired = Math.atan2(-vel.x, -vel.z);
      const diff = wrapAngle(desired - this.yaw);
      // Don't spin around when walking toward the camera.
      if (Math.abs(diff) < 2.3) this.yaw += diff * Math.min(1, dt * 0.9 * Math.min(1, speed / 3));
    }

    // Horizontal follow is tight; vertical lags so jumps feel bouncy instead of jerky.
    const kx = 1 - Math.exp(-dt * 12);
    const ky = 1 - Math.exp(-dt * 5);
    this.focus.x += (target.x - this.focus.x) * kx;
    this.focus.z += (target.z - this.focus.z) * kx;
    const ks = 1 - Math.exp(-dt * 3);
    this.height += (this.want.height * (st?.height ?? 1) - this.height) * ks;
    this.distance += (this.want.distance * (st?.zoom ?? 1) - this.distance) * ks;
    this.focus.y += (target.y + this.height - this.focus.y) * ky;

    this.offsetDir(this.dir);
    const hit = this.collide ? ray(this.focus, this.dir, this.distance) : null;
    const want = hit === null ? this.distance : Math.max(1.0, hit - 0.3);
    // Pull in instantly so walls never block the view, ease back out.
    this.curDist = want < this.curDist ? want : this.curDist + (want - this.curDist) * (1 - Math.exp(-dt * 3));
    this.apply();
  }

  private offsetDir(out: THREE.Vector3) {
    // When a wall pushes the camera in, tilt up to look over the character instead of into her head.
    const squeeze = 1 - Math.min(1, this.curDist / this.distance);
    const pitch = Math.min(MAX_PITCH + 0.2, this.pitch + squeeze * 0.9);
    const cp = Math.cos(pitch);
    return out.set(Math.sin(this.yaw) * cp, Math.sin(pitch), Math.cos(this.yaw) * cp);
  }

  private apply() {
    this.offsetDir(this.tmp);
    this.cam.position.copy(this.focus).addScaledVector(this.tmp, this.curDist);
    this.cam.lookAt(this.focus);
  }
}

/** See `FollowCamera.stage`. `zoom` and `height` multiply the usual distance and focus height. */
export interface CameraStage {
  yaw?: number;
  /** Tilt to this pitch while it lasts. */
  pitch?: number;
  zoom?: number;
  height?: number;
}

export function wrapAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
