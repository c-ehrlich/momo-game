import * as THREE from "three";
import { CAMERA_STYLES, DEFAULT_CAMERA, type CameraStyle } from "./cameraStyles";

const LOOK_SPEED = 0.006;
const PITCH_SPEED = 0.004;
const MIN_PITCH = 0.06;
const MAX_PITCH = 1.1;
/** How far up `climb` may tilt to look over something. */
const CLIMB_PITCH = 1.25;
const TILT_STEP = 0.11;
/** Half the width of the view line for `soft` walls: thinner things than this don't count. */
const THICK = 0.3;
/** Pixels of drag that count as one flick. */
const FLICK = 45;
/** `keepHeading`: thumb wobble that is ignored, and how far it may roll away before "right" is the screen's right again. */
const WOBBLE = 0.14;
const ROLL_AWAY = 0.9;
/** Meters in front of and behind her where the ground is measured for `slope`. */
const SLOPE_REACH = 0.9;
const RAD = Math.PI / 180;

export type RayFn = (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) => number | null;

/**
 * Third-person follow camera. Kids shouldn't have to steer the camera, so it turns by itself unless
 * the player has dragged it recently. How it turns, frames her and handles walls is its `style`
 * (`cameraStyles.ts`).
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
  private level = { distance: 5, collide: true, pitch: 0.3 };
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

  // --- What the styles other than `classic` keep track of ---
  private st: CameraStyle = { ...CAMERA_STYLES[DEFAULT_CAMERA] };
  /** How fast it is turning by itself (radians per second). */
  private turnV = 0;
  /** How long she has been walking off to the side of the view. */
  private offT = 0;
  /** Which way round it goes when she walks straight at the camera (0: not decided). */
  private side = 0;
  /** `steps`, `still` and flicks: the direction it is panning to. */
  private goal: number | null = null;
  private flickX = 0;
  /** `scout`: the direction it likes best, and when it looks again. */
  private scoutYaw: number | null = null;
  private scoutIn = 0;
  /** Looking ahead of her, and the extra tilt to look over something. */
  private lead = new THREE.Vector3();
  private climb = 0;
  private climbGoal = 0;
  private climbIn = 0;
  /** Pitch added by the slope of the ground she's on. */
  private slope = 0;
  /** `behind`: how long she walked, how long she has stood since, and where behind her was. */
  private walkT = 0;
  private restT = 0;
  private back = 0;
  private lastAt: THREE.Vector3 | null = null;
  /** What "up" on the stick means (`stickYaw`), and the stick's angle it was last checked at. */
  private stick = { yaw: 0, held: false, ref: 0, away: 0 };
  private o = new THREE.Vector3();
  private d = new THREE.Vector3();

  constructor(readonly cam: THREE.PerspectiveCamera) {}

  get style(): Readonly<CameraStyle> {
    return this.st;
  }

  /** A scripted moment is framing her (`stage`). */
  get isStaged() {
    return this.staged !== null;
  }

  /** Change how it behaves, from the next frame on; framing eases over. */
  setStyle(s: CameraStyle) {
    this.st = { ...s };
    this.still();
    this.lead.set(0, 0, 0);
    this.climbGoal = 0;
    this.pitchGoal = this.restPitch();
    this.setSubject(this.subject * 1.1);
  }

  /** Where the camera rests when nobody drags it: the zone's or level's pitch, at least the style's. */
  private restPitch() {
    return Math.max(this.zone?.pitch ?? this.level.pitch, this.st.tilt);
  }

  /** Forget any turn in progress. */
  private still() {
    this.turnV = this.offT = this.side = this.flickX = this.walkT = this.restT = 0;
    this.goal = this.scoutYaw = null;
    this.lastAt = null;
    this.stick.held = false;
  }

  snap(target: THREE.Vector3) {
    this.still();
    this.lead.set(0, 0, 0);
    this.climb = this.climbGoal = this.slope = 0;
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
    // Closer or further by style only outdoors: rooms are framed to fit.
    this.want.distance = this.base * k ** 0.6 * (this.collide ? this.st.distance : 1);
  }

  /**
   * How this level frames her: `distance` behind (for Momo; taller people get more), the starting
   * `pitch`, and whether walls pull the camera in (`collide`). Indoors the camera looks down from
   * higher up and passes through walls, which cut themselves away (`cutaway.ts`).
   */
  frame(o: { distance?: number; pitch?: number; collide?: boolean } = {}) {
    this.level = { distance: o.distance ?? 5, collide: o.collide ?? true, pitch: o.pitch ?? 0.3 };
    this.base = this.level.distance;
    this.zone = null;
    this.pitch = this.restPitch();
    this.pitchHome = null;
    this.collide = this.level.collide;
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
      if (z.pitch !== undefined && z.pitch !== prev?.pitch) this.pitchGoal = this.restPitch();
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

  /**
   * Copy what the level asks of another camera (framing, zone, staged moment), so a second camera
   * can watch the same walk with a different style (the dev panel's side by side).
   */
  copyScene(from: FollowCamera) {
    if (this.level !== from.level || this.subject !== from.subject) {
      this.level = from.level;
      this.subject = from.subject;
      this.setZone(null);
      this.base = this.level.distance;
      this.collide = this.level.collide;
      this.pitch = this.restPitch();
      this.setSubject(this.subject * 1.1);
    }
    this.setZone(from.zone);
    this.stage(from.staged);
  }

  /** What "up" on the stick means: usually the view's direction, see `CameraStyle.keepHeading`. */
  get stickYaw() {
    return this.stick.held ? this.stick.yaw : this.yaw;
  }

  /**
   * Call every frame with the stick, before she moves. With `keepHeading`, the view may turn while
   * she walks on straight; her thumb is then no longer where the screen says it should be. Rolling
   * it toward where she is really going lets it catch up without changing her direction. Rolling it
   * far the other way, or letting go, makes "right" the screen's right again.
   */
  steer(dt: number, move: THREE.Vector2) {
    const s = this.stick;
    if (!this.st.keepHeading || this.staged || move.lengthSq() < 1e-4) {
      s.held = false;
      return;
    }
    const angle = Math.atan2(-move.x, move.y);
    if (!s.held) {
      Object.assign(s, { held: true, yaw: this.yaw, ref: angle, away: 0 });
      return;
    }
    const off = wrapAngle(s.yaw - this.yaw);
    const roll = wrapAngle(angle - s.ref);
    const by = Math.sign(roll) * Math.max(0, Math.abs(roll) - WOBBLE);
    if (by !== 0) {
      s.ref = wrapAngle(s.ref + by);
      if (Math.sign(by) === Math.sign(off)) s.yaw -= Math.sign(by) * Math.min(Math.abs(by), Math.abs(off));
      else s.away += Math.abs(by);
    }
    if (s.away > ROLL_AWAY) {
      s.yaw -= off * (1 - Math.exp(-dt * 6));
      if (Math.abs(off) < 0.05) s.away = 0;
    }
  }

  /**
   * `ray` finds static colliders. `see` also finds what's only drawn (awnings, tree crowns); the
   * styles that look around things use it to judge what hides her.
   */
  update(
    dt: number,
    now: number,
    target: THREE.Vector3,
    vel: THREE.Vector3,
    look: THREE.Vector2,
    ray: RayFn,
    see: RayFn = ray,
  ) {
    if (this.st.flick) this.flick(look, now);
    else if (look.x !== 0 || look.y !== 0) {
      // Dragging lets go of a look hint where it is, so the view doesn't jump.
      if (this.lookW > 0) this.pitch = this.lookPitch();
      this.lookW = 0;
      this.yaw -= look.x * LOOK_SPEED;
      this.stick.yaw -= look.x * LOOK_SPEED;
      this.turnV = this.offT = this.walkT = 0;
      this.goal = this.scoutYaw = null;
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
    if (this.st.settle && !st && speed > 0.6 && now - this.lastManual > this.st.hold && this.pitchGoal === null)
      this.pitch += (this.restPitch() - this.pitch) * (1 - Math.exp(-dt * 1.5));
    if (this.st.turn !== "swing") this.turn(dt, now, target, vel, see);
    else if (!st && speed > 0.6 && now - this.lastManual > this.st.hold) {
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
    this.lookAhead(dt, vel, ray);
    const ks = 1 - Math.exp(-dt * 3);
    const lh = 1 + ((this.look?.height ?? 1) - 1) * lw;
    const lz = 1 + ((this.look?.zoom ?? 1) - 1) * lw;
    this.height += (this.want.height * (st?.height ?? 1) * lh - this.height) * ks;
    const tall = 1 + this.st.tall * THREE.MathUtils.clamp((1 - this.cam.aspect) * 2, 0, 1);
    this.distance += (this.want.distance * (st?.zoom ?? 1) * lz * tall - this.distance) * ks;
    this.focus.y += (at.y + this.height - this.focus.y) * ky;

    this.lean(dt, at, ray);
    if (this.st.walls !== "pull") {
      this.avoid(dt, see);
      this.apply();
      return;
    }
    this.climb = 0;
    this.offsetDir(this.dir);
    const hit = this.collide ? ray(this.focus, this.dir, this.distance) : null;
    const want = hit === null ? this.distance : Math.max(1.0, hit - 0.3);
    // Pull in instantly so walls never block the view, ease back out.
    this.curDist = want < this.curDist ? want : this.curDist + (want - this.curDist) * (1 - Math.exp(-dt * 3));
    this.apply();
  }

  /** A drag as a flick: every `FLICK` pixels sideways pan one step round. Up and down does nothing. */
  private flick(look: THREE.Vector2, now: number) {
    if (look.x === 0) {
      this.flickX *= 0.9;
      return;
    }
    this.flickX += look.x;
    if (Math.abs(this.flickX) < FLICK) return;
    const dir = -Math.sign(this.flickX);
    this.flickX = 0;
    if (this.lookW > 0) this.pitch = this.lookPitch();
    this.lookW = 0;
    this.lastManual = now;
    this.pitchHome = null;
    const step = this.st.step * RAD;
    this.goal = Math.round(((this.goal ?? this.yaw) + dir * step) / step) * step;
  }

  /** Turn the view by itself, the style's way. */
  private turn(dt: number, now: number, target: THREE.Vector3, vel: THREE.Vector3, ray: RayFn) {
    const s = this.st;
    const speed = Math.hypot(vel.x, vel.z);
    const last = this.lastAt;
    this.lastAt = (last ?? new THREE.Vector3()).copy(target);
    if (this.staged) {
      this.turnV = 0;
      this.goal = null;
      return;
    }
    // A pan (a flick, or a step she caused) always finishes.
    if (this.goal !== null) {
      this.swingTo(dt, this.goal);
      if (Math.abs(wrapAngle(this.goal - this.yaw)) < 0.004 && Math.abs(this.turnV) < 0.02) {
        this.goal = null;
        this.turnV = 0;
      }
      return;
    }
    const free = now - this.lastManual > s.hold && !(s.stillIndoors && !this.collide);
    if (s.turn === "behind") {
      this.follow(dt, free, speed, vel, ray);
      return;
    }
    if (!free || speed < 0.6 || s.turn === "still") {
      this.offT = 0;
      this.side = 0;
      this.scoutYaw = null;
      this.coast(dt);
      return;
    }
    const behind = Math.atan2(-vel.x, -vel.z);

    if (s.turn === "rope") {
      // The camera stays put and only its rope pulls it: she walks, the direction to it changes.
      if (last) {
        const reach = this.distance * Math.cos(this.pitch);
        const k = s.speed / 100;
        const x = Math.sin(this.yaw) * reach - (target.x - last.x) * k;
        const z = Math.cos(this.yaw) * reach - (target.z - last.z) * k;
        // Not across her when she was moved far in one frame.
        if (Math.hypot(target.x - last.x, target.z - last.z) < 1) this.yaw = Math.atan2(x, z);
      }
      return;
    }

    if (s.turn === "steps") {
      const step = s.step * RAD;
      // A little past halfway to the next direction, so walking right between two doesn't flip.
      const off = Math.abs(wrapAngle(behind - this.yaw)) > step * 0.6;
      this.offT = off ? this.offT + dt : 0;
      if (this.offT > s.wait) {
        this.offT = 0;
        this.goal = Math.round(behind / step) * step;
      }
      this.coast(dt);
      return;
    }

    let to = behind;
    if (s.turn === "scout") {
      if ((this.scoutIn -= dt) <= 0 || this.scoutYaw === null) {
        this.scoutIn = 0.2;
        this.scoutYaw = this.scout(target, vel, behind, ray);
      }
      to = this.scoutYaw;
    }
    const off = Math.abs(wrapAngle(to - this.yaw));
    this.offT = off > s.slack * RAD ? this.offT + dt : 0;
    // Pushed in by a wall (she turned a corner): behind her is free, so go there at once.
    const squeezed = this.curDist < this.distance * 0.7;
    if (this.offT <= (squeezed ? 0 : s.wait)) {
      if (this.offT === 0) this.side = 0;
      this.coast(dt);
      return;
    }
    this.swingTo(dt, to, ray, squeezed ? 1.6 : 1);
  }

  /**
   * `behind`. The stick always means what the screen shows, so while she walks the view may only turn
   * gently: whatever it turns, she turns too. Walking across the view gets less of it, and walking
   * toward the camera none. When she stops there's no stick to confuse, and it swings behind her.
   */
  private follow(dt: number, free: boolean, speed: number, vel: THREE.Vector3, ray: RayFn) {
    const s = this.st;
    if (!free) {
      this.walkT = 0;
      this.coast(dt);
      return;
    }
    if (speed < 0.6) {
      this.restT += dt;
      const off = Math.abs(wrapAngle(this.back - this.yaw));
      // Only after a real walk: a nudge to turn her around shouldn't spin the view.
      if (this.walkT > 0.8 && this.restT > 0.2 && s.catchUp > 0 && off > 0.02)
        this.swingTo(dt, this.back, ray, 1, s.catchUp);
      else this.coast(dt);
      return;
    }
    if (this.restT > 0) this.walkT = this.restT = this.side = 0;
    this.walkT += dt;
    this.back = Math.atan2(-vel.x, -vel.z);
    const diff = wrapAngle(this.back - this.yaw);
    const off = Math.abs(diff) / RAD;
    this.offT = off > s.slack ? this.offT + dt : 0;
    // Full speed up to 50° off, `side` of it at 90°, nothing from 135° (toward the camera).
    let k = off < 90 ? 1 + (s.side - 1) * smooth(THREE.MathUtils.clamp((off - 50) / 40, 0, 1)) : s.side;
    k *= 1 - smooth(THREE.MathUtils.clamp((off - 95) / 40, 0, 1));
    // Pushed in by a wall: a bit quicker, the free view is behind her.
    if (this.curDist < this.distance * 0.7) k *= 1.5;
    const want =
      this.offT > s.wait ? Math.sign(diff) * Math.min(Math.abs(diff) * 1.3, Math.max(5, s.speed) * RAD) * k : 0;
    this.turnV += (want - this.turnV) * (1 - Math.exp(-dt * 5));
    this.yaw += this.turnV * dt;
  }

  /** Let a turn run out softly. */
  private coast(dt: number) {
    this.turnV *= Math.exp(-dt * 7);
    if (Math.abs(this.turnV) < 0.01) this.turnV = 0;
    this.yaw += this.turnV * dt;
  }

  /** Turn toward `to` with a soft start and stop. Half a turn away it picks the side with more room, and sticks to it. */
  private swingTo(dt: number, to: number, ray?: RayFn, hurry = 1, speed = this.st.speed) {
    let diff = wrapAngle(to - this.yaw);
    if (Math.abs(diff) > 2.2) {
      if (this.side === 0) this.side = ray ? this.openSide(ray) || Math.sign(diff) : Math.sign(diff) || 1;
      if (Math.sign(diff) !== this.side) diff += this.side * Math.PI * 2;
    } else this.side = 0;
    const max = Math.max(20, speed) * hurry * RAD;
    const want = THREE.MathUtils.clamp(diff * 3.2 * hurry, -max, max);
    this.turnV += (want - this.turnV) * (1 - Math.exp(-dt * 7));
    this.yaw += this.turnV * dt;
  }

  /** The side of her (as a sign of yaw) with more room for the camera to go round, or 0. */
  private openSide(ray: RayFn) {
    if (!this.collide) return 0;
    const room = (side: number) => {
      const y = this.yaw + side * 1.57;
      return ray(this.focus, this.d.set(Math.sin(y) * 0.92, 0.39, Math.cos(y) * 0.92), this.distance) ?? this.distance;
    };
    const d = room(1) - room(-1);
    return Math.abs(d) < 0.5 ? 0 : Math.sign(d);
  }

  /**
   * `scout`: try directions all around. Good ones have room for the camera, see the ground ahead of
   * her, are behind her rather than in front, and aren't far from the current one.
   */
  private scout(target: THREE.Vector3, vel: THREE.Vector3, behind: number, ray: RayFn) {
    const speed = Math.hypot(vel.x, vel.z);
    const pitch = this.restPitch();
    const flat = Math.cos(pitch);
    const ahead = this.tmp.set(
      target.x + (vel.x / speed) * 4,
      target.y + this.height * 0.8,
      target.z + (vel.z / speed) * 4,
    );
    const score = (yaw: number) => {
      const dir = this.d.set(Math.sin(yaw) * flat, Math.sin(pitch), Math.cos(yaw) * flat);
      let room = ray(this.focus, dir, this.distance) ?? this.distance;
      if (room < this.distance * 0.8) {
        // Something over her (an awning, a tree): `avoid` would duck under it, so judge it from there.
        this.o.set(Math.sin(yaw) * 0.98, 0.2, Math.cos(yaw) * 0.98);
        const low = ray(this.focus, this.o, this.distance) ?? this.distance;
        if (low > room) {
          room = low * 0.95;
          dir.copy(this.o);
        }
      }
      const eye = this.o.copy(this.focus).addScaledVector(dir, room - 0.3);
      const to = this.d.copy(ahead).sub(eye);
      const far = to.length();
      const blocked = ray(eye, to.divideScalar(far), far) !== null;
      return (
        (room / this.distance) * 2 +
        (blocked ? 0 : 0.7) +
        Math.cos(yaw - behind) * 0.9 -
        (Math.abs(wrapAngle(yaw - this.yaw)) / Math.PI) * 0.5
      );
    };
    let best = this.scoutYaw ?? this.yaw;
    // The one it has must be clearly beaten, or it would keep changing its mind.
    let top = score(best) + 0.15;
    for (let i = 0; i < 16; i++) {
      const yaw = behind + (i / 16) * Math.PI * 2;
      const v = score(yaw);
      if (v > top) {
        top = v;
        best = yaw;
      }
    }
    return best;
  }

  /** Move the point it looks at ahead of her while she runs, but never through a wall. */
  private lookAhead(dt: number, vel: THREE.Vector3, ray: RayFn) {
    const speed = Math.hypot(vel.x, vel.z);
    // Close to her (a wall behind the camera) there's no room to look ahead: she'd leave the picture.
    const near = Math.min(1, this.curDist / this.distance) ** 2;
    const toCam = speed > 0.1 ? (vel.x * Math.sin(this.yaw) + vel.z * Math.cos(this.yaw)) / speed : 0;
    const ahead = this.st.lead + this.st.backOff * smooth(THREE.MathUtils.clamp((toCam - 0.2) / 0.6, 0, 1));
    let m = this.staged || ahead === 0 ? 0 : ahead * near * Math.min(1, speed / 4);
    if (m > 0.05) {
      this.d.set(vel.x / speed, 0, vel.z / speed);
      const hit = ray(this.focus, this.d, m + 0.4);
      if (hit !== null) m = Math.max(0, hit - 0.4);
      this.d.multiplyScalar(m);
    } else this.d.set(0, 0, 0);
    this.lead.lerp(this.d, 1 - Math.exp(-dt * (this.d.lengthSq() < this.lead.lengthSq() ? 4 : 1.8)));
  }

  /** Tilt with the slope along the view: the ground just in front of her against the ground just behind. */
  private lean(dt: number, at: THREE.Vector3, ray: RayFn) {
    let want = 0;
    if (this.st.slope > 0 && !this.staged) {
      this.d.set(0, -1, 0);
      const ground = (k: number) => {
        this.o.set(at.x - Math.sin(this.yaw) * k, at.y + 1.1, at.z - Math.cos(this.yaw) * k);
        const hit = ray(this.o, this.d, 2.4);
        return hit === null ? null : 1.1 - hit;
      };
      const a = ground(SLOPE_REACH);
      const b = ground(-SLOPE_REACH);
      // Only a real slope: both sides near her height, one up and one down. Not a curb, a wall or a ledge.
      if (a !== null && b !== null && a * b < 0 && Math.min(Math.abs(a), Math.abs(b)) > 0.12)
        want = -Math.atan((a - b) / (2 * SLOPE_REACH)) * this.st.slope;
    }
    this.slope += (want - this.slope) * (1 - Math.exp(-dt * 5));
  }

  /** How far the camera can go from her along `dir`. Things thinner than the view line don't count. */
  private room(dir: THREE.Vector3, ray: RayFn) {
    const max = this.distance;
    const sx = dir.z;
    const sz = -dir.x;
    const l = Math.hypot(sx, sz) || 1;
    const cast = (k: number) =>
      ray(this.o.set(this.focus.x + (sx / l) * k, this.focus.y, this.focus.z + (sz / l) * k), dir, max) ?? max;
    // The middle one of three lines side by side: a pole or a trunk only ever blocks one of them.
    const a = cast(0);
    const b = cast(THICK);
    const c = cast(-THICK);
    const mid = Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
    if (this.lead.lengthSq() < 0.01) return mid;
    // The camera really sits behind the point ahead of her: that line must be free too.
    return Math.min(mid, ray(this.o.copy(this.focus).add(this.lead), dir, max) ?? max);
  }

  /**
   * `soft` and `climb` walls: first tilt a little (over a garden wall, under the roof of a stairway)
   * and only then come closer.
   */
  private avoid(dt: number, ray: RayFn) {
    if (!this.collide || this.staged) this.climbGoal = 0;
    else if ((this.climbIn -= dt) <= 0) {
      this.climbIn = 0.1;
      this.climbGoal = this.findTilt(ray);
    }
    // Out of the way quickly, back slowly, so a row of garden walls is one move rather than five.
    const away = Math.abs(this.climbGoal) > Math.abs(this.climb) || this.climbGoal * this.climb < 0;
    this.climb += (this.climbGoal - this.climb) * (1 - Math.exp(-dt * (away ? 6 : 1.4)));

    this.offsetDir(this.dir);
    const room = this.collide ? this.room(this.dir, ray) : this.distance;
    const want = room >= this.distance ? this.distance : Math.max(1, room - 0.3);
    this.curDist += (want - this.curDist) * (1 - Math.exp(-dt * (want < this.curDist ? 14 : 3)));
  }

  /** The smallest change of pitch that sees her from (nearly) far enough away. */
  private findTilt(ray: RayFn) {
    const base = this.lookPitch() + this.slope;
    const reach = this.st.walls === "climb" ? CLIMB_PITCH : 0.45;
    const high = Math.min(CLIMB_PITCH, this.st.high);
    // Ducking under something is better than climbing over it: from above, roofs and awnings hide her.
    // On stairs it may go below her eyes and look up along them; elsewhere the ground is in the way.
    const low = this.slope < -0.05 ? -0.6 : MIN_PITCH;
    let best = 0;
    let top = -Infinity;
    for (let i = 0; i < 22; i++) {
      // 0, up, down, further up, further down…
      const p = Math.ceil(i / 2) * TILT_STEP * (i % 2 ? 1 : -1);
      if (i > 0 && (Math.abs(p) > reach || (p > 0 && base + p > high) || (p < 0 && base + p < low))) continue;
      const flat = Math.cos(base + p);
      this.dir.set(Math.sin(this.yaw) * flat, Math.sin(base + p), Math.cos(this.yaw) * flat);
      // Staying with the tilt it has is worth a little, so it doesn't waver between two.
      const same = Math.abs(p - this.climbGoal) < TILT_STEP / 2 ? 0.05 : 0;
      const v = this.room(this.dir, ray) / this.distance - (p > 0 ? p * 0.5 : p * -0.3) + same;
      if (v > top + 0.01) {
        top = v;
        best = p;
      }
    }
    return best;
  }

  /** The pitch with the look hint blended in. */
  private lookPitch() {
    const p = this.look?.pitch;
    return p === undefined ? this.pitch : this.pitch + (p - this.pitch) * smooth(this.lookW);
  }

  private offsetDir(out: THREE.Vector3) {
    // When a wall pushes the camera in, tilt up to look over the character instead of into her head
    // (`pull` does it a lot, and ends up looking straight down at the floor in tight places).
    const squeeze = (1 - Math.min(1, this.curDist / this.distance)) * (this.st.walls === "pull" ? 1 : 0.4);
    const pitch = Math.min(MAX_PITCH + 0.2, this.lookPitch() + this.slope + this.climb + squeeze * 0.9);
    const cp = Math.cos(pitch);
    return out.set(Math.sin(this.yaw) * cp, Math.sin(pitch), Math.cos(this.yaw) * cp);
  }

  private apply() {
    this.offsetDir(this.tmp);
    this.o.copy(this.focus).add(this.lead);
    this.cam.position.copy(this.o).addScaledVector(this.tmp, this.curDist);
    this.cam.lookAt(this.o);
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
