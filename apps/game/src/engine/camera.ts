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
/** Something thin this close to the lens (meters), and this far to its side, is in the way after all. */
const LENS_NEAR = 1.4;
const LENS_SIDE = 0.17;
/** `street`: how far it looks along the street, and how far off her direction a street may run (radians). */
const STREET = 14;
const STREET_OFF = 0.96;
/** `lean`: at most this share of the way from the middle of the picture to its edge. */
const LEAN_MAX = 0.5;
/** `aside`: the same for how far she may be off the middle while she walks across the view. */
const ASIDE_MAX = 0.62;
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
  /** `scout` and `street`: the direction it likes best, and when it looks again. */
  private scoutYaw: number | null = null;
  private scoutIn = 0;
  /** Looking ahead of her, and the extra tilt to look over something. */
  private lead = new THREE.Vector3();
  private climb = 0;
  private climbGoal = 0;
  private climbIn = 0;
  /** `lean`: how far it has slid to its right, and where to. */
  private slid = 0;
  private slideGoal = 0;
  /** `fit`: the share of the distance the place has room for, eased, and when it measures again. */
  private roomy = 1;
  private roomyGoal = 1;
  private roomyIn = 0;
  /** Pitch added by the slope of the ground she's on. */
  private slope = 0;
  /** `behind`: how long she walked, how long she has stood since, and where behind her was. */
  private walkT = 0;
  private restT = 0;
  private back = 0;
  /** What "up" on the stick means (`stickYaw`), and the stick's angle it was last checked at. */
  private stick = { yaw: 0, held: false, ref: 0, away: 0 };
  private o = new THREE.Vector3();
  private d = new THREE.Vector3();
  private slideDir = new THREE.Vector3();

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
    this.climbGoal = this.slideGoal = 0;
    this.roomyGoal = 1;
    this.pitchGoal = this.restPitch();
    this.setSubject(this.subject * 1.1);
  }

  /** Where the camera rests when nobody drags it: the zone's or level's pitch, at least the style's. */
  private restPitch() {
    return Math.max(this.zone?.pitch ?? this.level.pitch, this.st.tilt);
  }

  /** Forget any turn in progress. */
  private still() {
    this.turnV = this.offT = this.side = this.walkT = this.restT = 0;
    this.scoutYaw = null;
    this.stick.held = false;
  }

  snap(target: THREE.Vector3) {
    this.still();
    this.lead.set(0, 0, 0);
    this.climb = this.climbGoal = this.slope = this.slid = this.slideGoal = 0;
    this.roomy = this.roomyGoal = 1;
    this.roomyIn = 0;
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
    if (look.x !== 0 || look.y !== 0) {
      // Dragging lets go of a look hint where it is, so the view doesn't jump.
      if (this.lookW > 0) this.pitch = this.lookPitch();
      this.lookW = 0;
      this.yaw -= look.x * LOOK_SPEED;
      this.stick.yaw -= look.x * LOOK_SPEED;
      this.turnV = this.offT = this.walkT = 0;
      this.scoutYaw = null;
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
    if (this.st.turn !== "swing") this.turn(dt, now, target, vel, ray, see);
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
    if (this.st.fit > 0 || this.roomy < 1) this.fit(dt, vel, see);
    this.distance += (this.want.distance * (st?.zoom ?? 1) * lz * tall * this.roomy - this.distance) * ks;
    this.focus.y += (at.y + this.height - this.focus.y) * ky;

    this.lean(dt, at, ray);
    if (this.st.walls !== "pull") {
      this.avoid(dt, vel, see);
      this.apply();
      return;
    }
    this.climb = this.slid = 0;
    this.offsetDir(this.dir);
    const hit = this.collide ? ray(this.focus, this.dir, this.distance) : null;
    const want = hit === null ? this.distance : Math.max(1.0, hit - 0.3);
    // Pull in instantly so walls never block the view, ease back out.
    this.curDist = want < this.curDist ? want : this.curDist + (want - this.curDist) * (1 - Math.exp(-dt * 3));
    this.apply();
  }

  /** Turn the view by itself, the style's way. */
  private turn(dt: number, now: number, target: THREE.Vector3, vel: THREE.Vector3, ray: RayFn, see: RayFn) {
    const s = this.st;
    const speed = Math.hypot(vel.x, vel.z);
    if (this.staged) {
      this.turnV = 0;
      return;
    }
    const free = now - this.lastManual > s.hold && !(s.stillIndoors && !this.collide);
    if (s.turn !== "scout") {
      this.follow(dt, free, speed, vel, ray, see);
      return;
    }
    if (!free || speed < 0.6) {
      this.offT = 0;
      this.side = 0;
      this.scoutYaw = null;
      this.coast(dt);
      return;
    }
    const behind = Math.atan2(-vel.x, -vel.z);
    if ((this.scoutIn -= dt) <= 0 || this.scoutYaw === null) {
      this.scoutIn = 0.2;
      this.scoutYaw = this.scout(target, vel, behind, see);
    }
    const to = this.scoutYaw;
    const off = Math.abs(wrapAngle(to - this.yaw));
    this.offT = off > s.slack * RAD ? this.offT + dt : 0;
    // Pushed in by a wall (she turned a corner): behind her is free, so go there at once.
    const squeezed = this.curDist < this.distance * 0.7;
    if (this.offT <= (squeezed ? 0 : s.wait)) {
      if (this.offT === 0) this.side = 0;
      this.coast(dt);
      return;
    }
    this.swingTo(dt, to, see, squeezed ? 1.6 : 1);
  }

  /**
   * `behind` and `street`. The stick always means what the screen shows, so while she walks the view may only turn
   * gently: whatever it turns, she turns too. Walking across the view gets less of it, and walking
   * toward the camera none. When she stops there's no stick to confuse, and it swings behind her.
   */
  private follow(dt: number, free: boolean, speed: number, vel: THREE.Vector3, ray: RayFn, see: RayFn) {
    const s = this.st;
    if (!free) {
      this.walkT = 0;
      this.scoutYaw = null;
      this.coast(dt);
      return;
    }
    if (speed < 0.6) {
      this.restT += dt;
      const off = Math.abs(wrapAngle(this.back - this.yaw));
      // Only after a real walk: a nudge to turn her around shouldn't spin the view.
      if (this.walkT > 0.8 && this.restT > 0.2 && s.catchUp > 0 && off > 0.02)
        this.swingTo(dt, this.back, see, 1, s.catchUp);
      else this.coast(dt);
      return;
    }
    if (this.restT > 0) this.walkT = this.restT = this.side = 0;
    this.walkT += dt;
    const behind = Math.atan2(-vel.x, -vel.z);
    this.back = s.turn === "street" ? this.along(dt, behind, ray) : behind;
    const diff = wrapAngle(this.back - this.yaw);
    // How far she walks off to the side of the picture: what the stick says.
    const off = Math.abs(wrapAngle(behind - this.yaw)) / RAD;
    this.offT = Math.abs(diff) > s.slack * RAD ? this.offT + dt : 0;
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

  /**
   * `street`: the direction (as a yaw behind her) of the street she walks down: a long free line ahead
   * near the way she's going, with some room behind her too. On open ground every line is long, so it
   * keeps the one it has until she has clearly turned away from it.
   */
  private along(dt: number, behind: number, ray: RayFn) {
    const had = this.scoutYaw;
    if ((this.scoutIn -= dt) > 0 && had !== null) return had;
    this.scoutIn = 0.2;
    // Stairs and ramps: look along them, not into the steps.
    const rise = this.st.slope > 0 ? Math.tan(-this.slope / this.st.slope) : 0;
    const free = (yaw: number, max: number) => {
      const dir = this.d.set(-Math.sin(yaw), rise * Math.cos(yaw - this.yaw), -Math.cos(yaw)).normalize();
      return (ray(this.focus, dir, max) ?? max) / max;
    };
    const n = 8;
    const step = STREET_OFF / n;
    const open: number[] = [];
    for (let i = -n - 2; i <= n + 2; i++) open.push(free(behind + i * step, STREET));
    let best = 0;
    let top = -Infinity;
    for (let i = -n; i <= n; i++) {
      const k = i + n + 2;
      const yaw = behind + i * step;
      // With its neighbors, so a gap between two parked bikes isn't a street.
      const ahead = (open[k] * 2 + open[k - 1] + open[k + 1]) / 4;
      const kept = had === null ? 0 : Math.max(0, 1 - Math.abs(wrapAngle(yaw - had)) / 0.35) * 0.3;
      const v = ahead + free(yaw + Math.PI, this.distance) * 0.6 - (Math.abs(i) / n) ** 2 * 0.55 + kept;
      if (v > top) {
        top = v;
        best = i;
      }
    }
    // The middle of the free lines around the best one: down the street, not toward its far corner.
    let sum = 0;
    let turn = 0;
    for (let i = best - 2; i <= best + 2; i++) {
      const w = open[i + n + 2] ** 2;
      sum += w;
      turn += w * i;
    }
    const to = behind + (sum > 0 ? turn / sum : best) * step;
    // Small changes ease in, so its steps don't show and a zigzag doesn't wag the view.
    if (had === null || Math.abs(wrapAngle(to - had)) > 0.5) this.scoutYaw = to;
    else this.scoutYaw = had + wrapAngle(to - had) * 0.25;
    return this.scoutYaw;
  }

  /**
   * `fit`: how much room there is around the view behind her, here and where she'll be in a moment.
   * It comes closer before a wall would push it in, and goes back slowly.
   */
  private fit(dt: number, vel: THREE.Vector3, ray: RayFn) {
    if (!this.collide || this.staged) this.roomyGoal = 1;
    else if ((this.roomyIn -= dt) <= 0) {
      this.roomyIn = 0.15;
      const max = this.want.distance;
      const pitch = this.lookPitch() + this.slope;
      const flat = Math.cos(pitch);
      const around = (from: THREE.Vector3) => {
        let sum = 0;
        for (let i = -2; i <= 2; i++) {
          const yaw = this.yaw + i * 0.4;
          const y = Math.sin(pitch - this.slope * (1 - Math.cos(i * 0.4)));
          this.d.set(Math.sin(yaw) * flat, y, Math.cos(yaw) * flat).normalize();
          sum += (ray(from, this.d, max) ?? max) * (3 - Math.abs(i));
        }
        return sum / 9 / max;
      };
      let k = around(this.focus);
      const speed = Math.hypot(vel.x, vel.z);
      if (speed > 0.6) {
        this.d.set(vel.x / speed, 0, vel.z / speed);
        const go = speed * 0.7;
        if (ray(this.focus, this.d, go + 0.4) === null)
          k = Math.min(k, around(this.o.copy(this.focus).addScaledVector(this.d, go)));
      }
      this.roomyGoal = Math.max(1 - this.st.fit, Math.min(1, k * 1.1));
    }
    this.roomy += (this.roomyGoal - this.roomy) * (1 - Math.exp(-dt * (this.roomyGoal < this.roomy ? 3.5 : 0.9)));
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

  /** Meters from the middle of the picture to its edge, as far away as she is. */
  private halfWidth() {
    return Math.tan((this.cam.fov * RAD) / 2) * this.cam.aspect * this.distance;
  }

  /** Move the point it looks at ahead of her while she runs, but never through a wall. */
  private lookAhead(dt: number, vel: THREE.Vector3, ray: RayFn) {
    const speed = Math.hypot(vel.x, vel.z);
    // Close to her (a wall behind the camera) there's no room to look ahead: she'd leave the picture.
    const near = Math.min(1, this.curDist / this.distance) ** 2;
    const toCam = speed > 0.1 ? (vel.x * Math.sin(this.yaw) + vel.z * Math.cos(this.yaw)) / speed : 0;
    let ahead = this.st.lead + this.st.backOff * smooth(THREE.MathUtils.clamp((toCam - 0.2) / 0.6, 0, 1));
    if (this.st.aside > 0) {
      const across = Math.sqrt(Math.max(0, 1 - toCam * toCam));
      ahead += this.st.aside * smooth(across);
      // She stays well inside the picture, also on a narrow screen.
      ahead = Math.min(ahead, (this.halfWidth() * ASIDE_MAX) / Math.max(0.3, across));
    }
    let m = this.staged || ahead === 0 ? 0 : ahead * near * Math.min(1, speed / 4);
    if (m > 0.05) {
      this.d.set(vel.x / speed, 0, vel.z / speed);
      const hit = ray(this.focus, this.d, m + 0.4);
      if (hit !== null) m = Math.max(0, hit - 0.4);
      this.d.multiplyScalar(m);
    } else this.d.set(0, 0, 0);
    // Further off, coming back as fast would be a jerk.
    const back = this.st.aside > 0 ? 2.2 : 4;
    this.lead.lerp(this.d, 1 - Math.exp(-dt * (this.d.lengthSq() < this.lead.lengthSq() ? back : 1.8)));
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

  /** `room` when the camera has slid `slide` meters to its right: from there to her, and behind the point it looks at. */
  private roomAt(dir: THREE.Vector3, slide: number, ray: RayFn) {
    if (Math.abs(slide) < 0.02) return this.room(dir, ray);
    const max = this.distance;
    const x = this.lead.x + Math.cos(this.yaw) * slide;
    const z = this.lead.z - Math.sin(this.yaw) * slide;
    const to = this.slideDir.set(dir.x * max + x, dir.y * max, dir.z * max + z);
    const far = to.length();
    const seen = ((ray(this.focus, to.divideScalar(far), far) ?? far) / far) * max;
    return Math.min(seen, ray(this.o.copy(this.focus).add(this.d.set(x, 0, z)), dir, max) ?? max);
  }

  /**
   * `lean`: how far to slide sideways. Like leaning over to look past something: the view keeps its
   * direction, so the stick does too. Sees her from as far as it can, and the way ahead of her.
   */
  private findSlide(vel: THREE.Vector3, ray: RayFn) {
    // She stays well inside the picture, also on a narrow screen.
    const most = Math.min(this.st.lean, this.halfWidth() * LEAN_MAX);
    const speed = Math.hypot(vel.x, vel.z);
    const dir = this.offsetDir(this.tmp);
    const right = { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) };
    let best = 0;
    let top = -Infinity;
    for (let i = -3; i <= 3; i++) {
      const slide = (i / 3) * most;
      if (i !== 0) {
        // Not through a wall beside her.
        const side = this.d.set(right.x * Math.sign(i), 0, right.z * Math.sign(i));
        if (ray(this.focus, side, Math.abs(slide) + 0.4) !== null) continue;
      }
      const room = this.roomAt(dir, slide, ray);
      let v = room / this.distance - (Math.abs(slide) / this.st.lean) * 0.12;
      if (speed > 0.6) {
        const eye = this.o
          .copy(this.focus)
          .add(this.lead)
          .addScaledVector(dir, Math.max(1, room - 0.3));
        eye.x += right.x * slide;
        eye.z += right.z * slide;
        const to = this.d.copy(this.focus).sub(eye);
        to.x += (vel.x / speed) * 4;
        to.z += (vel.z / speed) * 4;
        const far = to.length();
        if (ray(eye, to.divideScalar(far), far) === null) v += 0.3;
      }
      // The one it has must be clearly beaten, or it would sway.
      if (Math.abs(slide - this.slideGoal) < most / 6) v += 0.12;
      if (v > top) {
        top = v;
        best = slide;
      }
    }
    return best;
  }

  /**
   * `soft` and `climb` walls: first tilt a little (over a garden wall, under the roof of a stairway)
   * and only then come closer.
   */
  private avoid(dt: number, vel: THREE.Vector3, ray: RayFn) {
    if (!this.collide || this.staged) this.climbGoal = this.slideGoal = 0;
    else if ((this.climbIn -= dt) <= 0) {
      this.climbIn = 0.1;
      if (this.st.lean > 0) this.slideGoal = this.findSlide(vel, ray);
      this.climbGoal = this.findTilt(ray);
    }
    // Out of the way quickly, back slowly, so a row of garden walls is one move rather than five.
    const away = Math.abs(this.climbGoal) > Math.abs(this.climb) || this.climbGoal * this.climb < 0;
    this.climb += (this.climbGoal - this.climb) * (1 - Math.exp(-dt * (away ? 6 : 1.4)));

    this.slid += (this.slideGoal - this.slid) * (1 - Math.exp(-dt * 3.5));

    this.offsetDir(this.dir);
    const room = this.collide ? this.roomAt(this.dir, this.slid, ray) : this.distance;
    const free = room >= this.distance ? this.distance : Math.max(1, room - 0.3);
    const want = this.collide ? this.clearLens(free, ray) : free;
    this.curDist += (want - this.curDist) * (1 - Math.exp(-dt * (want < this.curDist ? 14 : 3)));
  }

  /**
   * Thin things don't count for `room`, but a lamp or a post right in front of the lens fills the
   * picture: then the camera goes in front of it. `far` is where it would like to be along `dir`.
   */
  private clearLens(far: number, ray: RayFn) {
    let want = far;
    for (const k of [0, LENS_SIDE, -LENS_SIDE]) {
      const slide = this.slid + k;
      this.o.copy(this.focus).add(this.lead);
      this.o.x += Math.cos(this.yaw) * slide;
      this.o.z -= Math.sin(this.yaw) * slide;
      const hit = ray(this.o, this.dir, far + 0.2);
      if (hit !== null && hit > far - LENS_NEAR) want = Math.min(want, Math.max(1, hit - 0.3));
    }
    return want;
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
      const v = this.roomAt(this.dir, this.slideGoal, ray) / this.distance - (p > 0 ? p * 0.5 : p * -0.3) + same;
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
    this.o.x += Math.cos(this.yaw) * this.slid;
    this.o.z -= Math.sin(this.yaw) * this.slid;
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
