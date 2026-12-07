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
  /** The level's own framing (`frame`), which a zone's framing replaces while she's in it. */
  private level = { distance: 5, collide: true };
  private minPitch = MIN_PITCH;
  /** The current camera zone's framing (`setZone`), and the pitch she had before she entered any. */
  private zone: ZoneFrame | null = null;
  private pitchOut: number | null = null;
  /** A pitch to tilt to once (a zone was entered or left); dragging cancels it. */
  private pitchGoal: number | null = null;
  /** The zone's look hint: how much of it is in (0..1, eased) and how long she has stood still. */
  private lookW = 0;
  private stillT = 0;
  private look: CameraLook | null = null;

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
    this.level = { distance: o.distance ?? 5, collide: o.collide ?? true };
    this.base = this.level.distance;
    this.pitch = o.pitch ?? 0.3;
    this.pitchHome = null;
    this.collide = this.level.collide;
    this.zone = null;
    this.pitchOut = null;
    this.pitchGoal = null;
    this.minPitch = MIN_PITCH;
    this.look = null;
    this.lookW = 0;
    this.setSubject(this.subject * 1.1);
  }

  /**
   * A camera zone's framing (see `engine/cameraZones.ts`), replacing the level's while she's in the
   * zone; `null` when she has left every zone. Distance eases, a new `pitch` is tilted to once
   * (dragging still works), and leaving every zone tilts back to the pitch from before. The `look`
   * hint eases in while she stands still and lets go when she moves or the view is dragged.
   */
  setZone(z: ZoneFrame | null) {
    const prev = this.zone;
    if (z === prev) return;
    if (!prev && z) this.pitchOut = this.pitch;
    this.zone = z;
    this.base = z?.distance ?? this.level.distance;
    this.collide = z?.collide ?? this.level.collide;
    this.minPitch = z?.minPitch ?? MIN_PITCH;
    if (z) {
      if (z.pitch !== undefined && z.pitch !== prev?.pitch) this.pitchGoal = z.pitch;
    } else {
      if (this.pitchOut !== null) this.pitchGoal = this.pitchOut;
      this.pitchOut = null;
    }
    if ((this.pitchGoal ?? this.pitch) < this.minPitch) this.pitchGoal = this.minPitch;
    // A new hint takes over at once; with none, the last one fades out.
    if (z?.look) this.look = z.look;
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
      // Dragging lets go of a look hint where it is, so the view doesn't jump.
      if (this.lookW > 0) this.pitch = this.lookPitch();
      this.lookW = 0;
      this.yaw -= look.x * LOOK_SPEED;
      this.pitch = THREE.MathUtils.clamp(this.pitch + look.y * PITCH_SPEED, this.minPitch, MAX_PITCH);
      this.lastManual = now;
      this.pitchHome = null;
      this.pitchGoal = null;
    }

    const speed = Math.hypot(vel.x, vel.z);
    const st = this.staged;
    const ease = 1 - Math.exp(-dt * 5);

    // The zone's look hint: in after she has stood still a moment, out quickly when she moves.
    this.stillT = speed > 0.3 ? 0 : this.stillT + dt;
    const lk = this.zone?.look;
    const lookIn = !!lk && !st && this.stillT > (lk.after ?? 0.7) && now - this.lastManual > 2.5;
    this.lookW = lookIn ? Math.min(1, this.lookW + dt / 1.6) : Math.max(0, this.lookW - dt / 0.45);
    if (this.lookW === 0 && !lk) this.look = null;
    const lw = smooth(this.lookW);
    if (this.look?.yaw !== undefined && lw > 0)
      this.yaw += wrapAngle(this.look.yaw - this.yaw) * (1 - Math.exp(-dt * 2.2 * lw));

    if (this.pitchGoal !== null && !st && now - this.lastManual > 1.5) {
      // A zone was entered or left: tilt to its pitch (or back to the one from before).
      this.pitch += (this.pitchGoal - this.pitch) * (1 - Math.exp(-dt * 2.5));
      if (Math.abs(this.pitchGoal - this.pitch) < 0.004) this.pitchGoal = null;
    }
    if (st) {
      if (st.at || now - this.lastManual > 1.5) {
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
    const at = st?.at ?? target;
    this.focus.x += (at.x - this.focus.x) * kx;
    this.focus.z += (at.z - this.focus.z) * kx;
    const ks = 1 - Math.exp(-dt * 3);
    const lh = 1 + ((this.look?.height ?? 1) - 1) * lw;
    const lz = 1 + ((this.look?.zoom ?? 1) - 1) * lw;
    this.height += (this.want.height * (st?.height ?? 1) * lh - this.height) * ks;
    this.distance += (this.want.distance * (st?.zoom ?? 1) * lz - this.distance) * ks;
    this.focus.y += (at.y + this.height - this.focus.y) * ky;

    this.offsetDir(this.dir);
    const hit = this.collide ? ray(this.focus, this.dir, this.distance) : null;
    const want = hit === null ? this.distance : Math.max(1.0, hit - 0.3);
    // Pull in instantly so walls never block the view, ease back out.
    this.curDist = want < this.curDist ? want : this.curDist + (want - this.curDist) * (1 - Math.exp(-dt * 3));
    this.apply();
  }

  /** The pitch with the look hint blended in. */
  private lookPitch() {
    const p = this.look?.pitch;
    return p === undefined ? this.pitch : this.pitch + (p - this.pitch) * smooth(this.lookW);
  }

  private offsetDir(out: THREE.Vector3) {
    // When a wall pushes the camera in, tilt up to look over the character instead of into her head.
    const squeeze = 1 - Math.min(1, this.curDist / this.distance);
    const pitch = Math.min(MAX_PITCH + 0.2, this.lookPitch() + squeeze * 0.9);
    const cp = Math.cos(pitch);
    return out.set(Math.sin(this.yaw) * cp, Math.sin(pitch), Math.cos(this.yaw) * cp);
  }

  private apply() {
    this.offsetDir(this.tmp);
    this.cam.position.copy(this.focus).addScaledVector(this.tmp, this.curDist);
    this.cam.lookAt(this.focus);
  }
}

/** A camera zone's framing (`FollowCamera.setZone`). Unset fields keep the level's. */
export interface ZoneFrame {
  /** Meters behind her (Momo-sized). */
  distance?: number;
  /** Pitch to tilt to when she comes in (dragging still works). */
  pitch?: number;
  /** Pull in when something is between the camera and her. */
  collide?: boolean;
  /** Lowest pitch dragging may reach here (negative = from below, looking up). */
  minPitch?: number;
  /** A view that eases in while she stands still. */
  look?: CameraLook;
}

/**
 * A view a zone suggests: swing round to `yaw`, tilt to `pitch` (may be below the usual lowest,
 * to look up), raise the point it looks at (`height` multiplies the usual) and come closer or
 * further (`zoom`). It eases in once she has stood still for `after` seconds (default 0.7) and the
 * view hasn't been dragged for a while, and lets go when she moves.
 */
export interface CameraLook {
  yaw?: number;
  pitch?: number;
  height?: number;
  zoom?: number;
  after?: number;
}

function smooth(x: number) {
  return x * x * (3 - 2 * x);
}

/** See `FollowCamera.stage`. `zoom` and `height` multiply the usual distance and focus height. */
export interface CameraStage {
  /** Look at this world-space point instead of following her. */
  at?: THREE.Vector3;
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
