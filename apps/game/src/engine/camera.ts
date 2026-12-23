import * as THREE from "three";

const LOOK_SPEED = 0.006;
const PITCH_SPEED = 0.004;
const MIN_PITCH = 0.06;
const MAX_PITCH = 1.1;
/** It turns to a clearer direction: degrees per second at most, after she has walked `WAIT` seconds more than `SLACK` degrees off it. */
const TURN = 90;
const WAIT = 0.4;
const SLACK = 10;
/** With less than this share of its distance it is pinned to her by a wall. */
const PINNED = 0.35;
/** Seconds a drag stays before the camera takes over again. */
const HOLD = 2.5;
/** Outdoors it stands this much further back than the level says, and up to `TALL` more on a screen taller than wide. */
const FURTHER = 1.2;
const TALL = 0.4;
/** Meters it looks ahead of her while she runs, and how many more when she walks toward the camera. */
const LEAD = 1.2;
const BACK_OFF = 0.8;
/** Lowest resting pitch: levels that look down less than this are raised to it. */
const REST_PITCH = 0.42;
/** To see past something it tilts in these steps, up to this pitch. From higher up, roofs and awnings hide her. */
const TILT_STEP = 0.11;
const HIGH = 0.62;
/** How much of a slope it tilts along with, and how far in front of and behind her the ground is measured. */
const SLOPE = 0.8;
const SLOPE_REACH = 0.9;
/** Half the width of the view line: thinner things than this (poles, trunks) don't count as in the way. */
const THICK = 0.3;
/** Unless they are this close to the lens (meters), and at most this far to its side. */
const LENS_NEAR = 1.4;
const LENS_SIDE = 0.17;
/** The stick while the view turns: thumb wobble that is ignored, and how far it may roll away before "right" is the screen's right again. */
const WOBBLE = 0.14;
const ROLL_AWAY = 0.9;
const RAD = Math.PI / 180;

export type RayFn = (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) => number | null;

/**
 * Third-person follow camera. Kids shouldn't have to steer the camera, so it turns by itself unless
 * the player has dragged it recently: it keeps looking for the direction with the clearest view of
 * her and of the way ahead (`scout`), and ducks under or tilts over what hides her before it comes
 * closer (`avoid`).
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

  /** How fast it is turning by itself (radians per second). */
  private turnV = 0;
  /** How long she has been walking off to the side of the view. */
  private offT = 0;
  /** Which way round it goes when she walks straight at the camera (0: not decided). */
  private side = 0;
  /** Behind her, the way she last walked. */
  private behind = 0;
  /** The direction it likes best, and when it looks again. */
  private scoutYaw: number | null = null;
  private scoutIn = 0;
  /** Looking ahead of her, and the extra tilt to look over something. */
  private lead = new THREE.Vector3();
  private climb = 0;
  private climbGoal = 0;
  private climbIn = 0;
  /** Pitch added by the slope of the ground she's on. */
  private slope = 0;
  /** What "up" on the stick means (`stickYaw`), and the stick's angle it was last checked at. */
  private stick = { yaw: 0, held: false, ref: 0, away: 0 };
  private o = new THREE.Vector3();
  private d = new THREE.Vector3();

  constructor(readonly cam: THREE.PerspectiveCamera) {}

  /** Where the camera rests when nobody drags it: the zone's or level's pitch, at least `REST_PITCH`. */
  private restPitch() {
    return Math.max(this.zone?.pitch ?? this.level.pitch, REST_PITCH);
  }

  /** Forget any turn in progress. */
  private still() {
    this.turnV = this.offT = this.side = 0;
    this.scoutYaw = null;
    this.behind = this.yaw;
    this.stick.held = false;
  }

  snap(target: THREE.Vector3) {
    this.still();
    this.lead.set(0, 0, 0);
    this.climb = this.climbGoal = this.slope = 0;
    this.height = this.want.height;
    this.distance = this.curDist = this.want.distance * this.further();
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

  /** What "up" on the stick means: the view's direction, unless the view has turned while she walks (`steer`). */
  get stickYaw() {
    return this.stick.held ? this.stick.yaw : this.yaw;
  }

  /**
   * Call every frame with the stick, before she moves. The view may turn while
   * she walks on straight: without that, "right" would turn along and walk her in a circle. Her thumb is then no longer where the screen says it should be. Rolling
   * it toward where she is really going lets it catch up without changing her direction. Rolling it
   * far the other way, or letting go, makes "right" the screen's right again.
   */
  steer(dt: number, move: THREE.Vector2) {
    const s = this.stick;
    if (this.staged || move.lengthSq() < 1e-4) {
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
   * `ray` finds static colliders. `see` also finds what's only drawn (awnings, tree crowns) and
   * tells what hides her.
   */
  update(
    dt: number,
    now: number,
    target: THREE.Vector3,
    vel: THREE.Vector3,
    look: THREE.Vector2,
    ray: RayFn,
    see: RayFn,
  ) {
    if (look.x !== 0 || look.y !== 0) {
      // Dragging lets go of a look hint where it is, so the view doesn't jump.
      if (this.lookW > 0) this.pitch = this.lookPitch();
      this.lookW = 0;
      this.yaw -= look.x * LOOK_SPEED;
      this.stick.yaw -= look.x * LOOK_SPEED;
      this.turnV = this.offT = 0;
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
    // After a drag, tilt back to the resting pitch once she walks.
    if (!st && speed > 0.6 && now - this.lastManual > HOLD && this.pitchGoal === null)
      this.pitch += (this.restPitch() - this.pitch) * (1 - Math.exp(-dt * 1.5));
    this.turn(dt, now, target, vel, see);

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
    // Staged moments and look hints are framed for the level's own distance.
    const further = st ? 1 : 1 + (this.further() - 1) * (1 - lw);
    this.distance += (this.want.distance * (st?.zoom ?? 1) * lz * further - this.distance) * ks;
    this.focus.y += (at.y + this.height - this.focus.y) * ky;

    this.lean(dt, at, ray);
    // Staged moments are framed by hand: only walls may change them.
    this.avoid(dt, st ? ray : see);
    this.apply();
  }

  /** How much further back it stands than the level says. Only outdoors: rooms are framed to fit. */
  private further() {
    const tall = 1 + TALL * THREE.MathUtils.clamp((1 - this.cam.aspect) * 2, 0, 1);
    return this.collide ? FURTHER * tall : tall;
  }

  /** Turn the view by itself, toward the direction `scout` likes best. Not where walls cut away: a room is like a dollhouse. */
  private turn(dt: number, now: number, target: THREE.Vector3, vel: THREE.Vector3, see: RayFn) {
    const speed = Math.hypot(vel.x, vel.z);
    if (this.staged) {
      this.turnV = 0;
      return;
    }
    // Pinned between her and a wall it sees nothing: then it looks for a free side even while she stands.
    const pinned = this.curDist < this.distance * PINNED;
    if (!this.collide || (speed < 0.6 && !pinned) || now - this.lastManual <= HOLD) {
      this.offT = 0;
      this.side = 0;
      this.scoutYaw = null;
      this.coast(dt);
      return;
    }
    if (speed >= 0.6) this.behind = Math.atan2(-vel.x, -vel.z);
    if ((this.scoutIn -= dt) <= 0 || this.scoutYaw === null) {
      this.scoutIn = 0.2;
      this.scoutYaw = this.scout(target, see);
    }
    const to = this.scoutYaw;
    const off = Math.abs(wrapAngle(to - this.yaw));
    this.offT = off > SLACK * RAD ? this.offT + dt : 0;
    // Pushed in by a wall (she turned a corner): behind her is free, so go there at once.
    const squeezed = this.curDist < this.distance * 0.7;
    if (this.offT <= (squeezed ? 0 : WAIT)) {
      if (this.offT === 0) this.side = 0;
      this.coast(dt);
      return;
    }
    this.swingTo(dt, to, see, squeezed ? 1.6 : 1);
  }

  /** Let a turn run out softly. */
  private coast(dt: number) {
    this.turnV *= Math.exp(-dt * 7);
    if (Math.abs(this.turnV) < 0.01) this.turnV = 0;
    this.yaw += this.turnV * dt;
  }

  /** Turn toward `to` with a soft start and stop. Half a turn away it picks the side with more room, and sticks to it. */
  private swingTo(dt: number, to: number, ray: RayFn, hurry: number) {
    let diff = wrapAngle(to - this.yaw);
    if (Math.abs(diff) > 2.2) {
      if (this.side === 0) this.side = this.openSide(ray) || Math.sign(diff);
      if (Math.sign(diff) !== this.side) diff += this.side * Math.PI * 2;
    } else this.side = 0;
    const max = TURN * hurry * RAD;
    const want = THREE.MathUtils.clamp(diff * 3.2 * hurry, -max, max);
    this.turnV += (want - this.turnV) * (1 - Math.exp(-dt * 7));
    this.yaw += this.turnV * dt;
  }

  /** The side of her (as a sign of yaw) with more room for the camera to go round, or 0. */
  private openSide(ray: RayFn) {
    // All the way round, not just beside her: she may be right at a wall.
    const room = (side: number) => {
      let sum = 0;
      for (const turn of [0.8, 1.57, 2.35]) {
        const y = this.yaw + side * turn;
        this.d.set(Math.sin(y) * 0.92, 0.39, Math.cos(y) * 0.92);
        sum += ray(this.focus, this.d, this.distance) ?? this.distance;
      }
      return sum / 3;
    };
    const d = room(1) - room(-1);
    return Math.abs(d) < 0.5 ? 0 : Math.sign(d);
  }

  /**
   * Try directions all around. Good ones have room for the camera, see the ground ahead of
   * her, are behind her rather than in front, and aren't far from the current one.
   */
  private scout(target: THREE.Vector3, ray: RayFn) {
    const behind = this.behind;
    const pitch = this.restPitch();
    const flat = Math.cos(pitch);
    const ahead = this.tmp.set(
      target.x - Math.sin(behind) * 4,
      target.y + this.height * 0.8,
      target.z - Math.cos(behind) * 4,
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
    const ahead = LEAD + BACK_OFF * smooth(THREE.MathUtils.clamp((toCam - 0.2) / 0.6, 0, 1));
    let m = this.staged ? 0 : ahead * near * Math.min(1, speed / 4);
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
    if (!this.staged) {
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
        want = -Math.atan((a - b) / (2 * SLOPE_REACH)) * SLOPE;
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
   * When something hides her: first tilt (under an awning or the roof of a stairway, over a garden
   * wall) and only then come closer.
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
      this.o.copy(this.focus).add(this.lead);
      this.o.x += Math.cos(this.yaw) * k;
      this.o.z -= Math.sin(this.yaw) * k;
      const hit = ray(this.o, this.dir, far + 0.2);
      if (hit !== null && hit > far - LENS_NEAR) want = Math.min(want, Math.max(1, hit - 0.3));
    }
    return want;
  }

  /** The smallest change of pitch that sees her from (nearly) far enough away. */
  private findTilt(ray: RayFn) {
    const base = this.lookPitch() + this.slope;
    // Ducking under something is better than climbing over it: from above, roofs and awnings hide her.
    // On stairs it may go below her eyes and look up along them; elsewhere the ground is in the way.
    const low = this.slope < -0.05 ? -0.6 : MIN_PITCH;
    let best = 0;
    let top = -Infinity;
    for (let i = 0; i < 22; i++) {
      // 0, up, down, further up, further down…
      const p = Math.ceil(i / 2) * TILT_STEP * (i % 2 ? 1 : -1);
      if (i > 0 && ((p > 0 && base + p > HIGH) || (p < 0 && base + p < low))) continue;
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
    // When a wall pushes the camera in, tilt up to look over the character instead of into her head.
    const squeeze = (1 - Math.min(1, this.curDist / this.distance)) * 0.36;
    const pitch = Math.min(MAX_PITCH + 0.2, this.lookPitch() + this.slope + this.climb + squeeze);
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
