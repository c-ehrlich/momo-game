import * as THREE from "three";
import { RAPIER, type Physics } from "../engine/physics";
import { damp, disposeTree, mat } from "../engine/kit";
import { wrapAngle } from "../engine/camera";
import type { Avatar } from "./avatar";
import { HandSlot } from "./items";
import type { Feet, Fx, LaunchOpts } from "./context";
import type { Sfx, Surface } from "../engine/audio";
import { Animator, type Layer, type PlayOpts } from "../engine/anim/animator";
import type { Clip } from "../engine/anim/clip";
import { AvatarRig } from "./anim/avatarRig";
import { GET_UP } from "./anim/getUp";

// Movement tuning. These numbers are most of the "feel".
export const RUN_SPEED = 4.3;
const ACCEL = 26;
const DECEL = 20;
const AIR_ACCEL = 9;
const GRAVITY = 26;
const FALL_MULT = 1.55;
const JUMP_HEIGHT = 1.25;
const JUMP_VEL = Math.sqrt(2 * GRAVITY * JUMP_HEIGHT);
const COYOTE = 0.12;
const JUMP_BUFFER = 0.14;
const TURN_RATE = 14;
const STRIDE = 3.6; // leg-swing radians per meter traveled, for Momo's 0.3 m legs
const WADE = 0.55; // speed multiplier in rice paddies
const MANTLE_MAX = 0.8; // ledges up to this far above the feet get a boost while jumping

// Floating capsule: the collision shape hovers STEP above the feet, and rays find the ground below.
// Anything lower than STEP (curbs, stairs, ridges, hills) is simply walked over, and the capsule
// never scrapes the ground, so it can't snag on seams between colliders.
const STEP = 0.4;
const SNAP_DOWN = 0.45; // how far down she follows the ground before she counts as falling
const MOMO_HEIGHT = 1.1;
/** Lying, her hips are this much higher than sitting on the same bed (her body is thicker than her legs). */
const LIE_LIFT = 0.16;
const TWIRL = 0.7; // seconds she spins in new clothes
/** Characters walk through each other (their own group is filtered out); everything else still collides. */
const CHARACTER_GROUPS = (0x0002 << 16) | 0xfffd;

const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();

export type SurfaceFn = (x: number, z: number, y: number) => Surface;

/**
 * Where an interaction wants her: she walks the last steps to `pos` on her own and turns to `yaw`.
 * The stick does nothing meanwhile, except that a firm push (or jump) calls `cancel`. The
 * interaction may keep changing `pos` and `yaw` (its partner moves).
 */
export interface Direction {
  pos?: THREE.Vector3;
  yaw: number;
  cancel?: () => void;
}

/**
 * Where the photo camera looks first from a seat (`Player.sit`). Pitch is up. For a selfie she
 * turns her back to the view and holds the camera up at the pitch `selfie`, looking down over her.
 */
export interface SeatView {
  yaw: number;
  pitch: number;
  selfie: number;
}

export class Player {
  /** Her model. `wear()` swaps it for one in other clothes. */
  avatar: Avatar;
  /** What she carries in her right hand. */
  readonly hand: HandSlot;
  /** Clips (petting, waving…) play here, over the walking and standing below. */
  rig: AvatarRig;
  anim: Animator;
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  grounded = false;
  yaw = 0;
  surface: Surface = "grass";
  /** Top speed multiplier (followers catch up with it). */
  speedScale = 1;
  /**
   * Walls don't stop them, only the ground carries them: someone who walks a way that was laid out
   * for them (`escort.ts`), so they never get stuck on a post.
   */
  ghost = false;
  /**
   * Game code that poses her every frame (the camera mode holds the camera up): runs after clips,
   * before the rig solves, so it can set rig channels (`reachR`, `look`, `smile`…) like a clip does.
   */
  pose: ((rig: AvatarRig) => void) | null = null;

  // Capsule size, from the avatar's height (Momo: radius 0.2, top at 1.24 m).
  private readonly r: number;
  private readonly half: number;
  private readonly centerY: number;
  private readonly probes: [number, number][];
  private readonly stride: number;
  private eyeY: number[];

  private body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private kcc: RAPIER.KinematicCharacterController;
  private coyote = 0;
  private jumpBuffer = 0;
  private phase = 0;
  private lastStepPhase = 0;
  private squashV = 0;
  private squashX = 0;
  private air = 0;
  private lean = 0;
  private blinkT = 2;
  private idleT = 0;
  private mantleCd = 0;
  private kickCd = new Map<number, number>();
  private seat: { pos: THREE.Vector3; yaw: number; pose: "sit" | "lie"; view?: SeatView } | null = null;
  /** 1 while lying down (on a futon), eased. */
  private lieBlend = 0;
  /**
   * Getting out of bed (`getUp`): the clip, where her hips lay, whether the stick moves her yet
   * (after she lands), and what runs when it's over.
   */
  private rising: {
    layer: Layer;
    hips: THREE.Vector3;
    yaw: number;
    free: boolean;
    landYaw: number;
    walked: boolean;
    done?: () => void;
  } | null = null;
  /** The camera's yaw, from the last `update`. */
  private camYaw = 0;
  private feet: Feet = "shoes";
  /** Seconds left of the twirl she does in new clothes. */
  private twirl = 0;
  private seatBlend = 0;
  private script: Direction | null = null;
  private scriptAge = 0;
  /** Where something carries her (`ride`), or null. */
  private riding: THREE.Vector3 | null = null;
  private spawn: THREE.Vector3;
  private wish = new THREE.Vector3();
  private belt = new THREE.Vector3();
  private carry = 0;
  private time = 0;
  /** Feet height used for drawing: eased so steps and curbs don't pop. */
  private visualY = 0;
  readonly visualPos = new THREE.Vector3();

  constructor(
    private physics: Physics,
    scene: THREE.Object3D,
    avatar: Avatar,
    spawn: THREE.Vector3,
    private fx: Fx,
    /** Swappable, so characters that just follow along can be quiet. */
    public sfx: Sfx,
    private surfaceAt: SurfaceFn,
    private conveyor?: (x: number, y: number, z: number, out: THREE.Vector3) => boolean,
  ) {
    this.spawn = spawn.clone();
    this.avatar = avatar;
    this.hand = new HandSlot(avatar.armR, avatar.handY);
    this.rig = new AvatarRig(avatar);
    this.anim = new Animator(this.rig);
    scene.add(avatar.root);
    const scale = avatar.height / MOMO_HEIGHT;
    this.r = 0.2 * THREE.MathUtils.clamp(scale, 1, 1.2);
    this.half = Math.max(0.22, (avatar.height + 0.14 - STEP - 2 * this.r) / 2);
    this.centerY = STEP + this.half + this.r;
    const o = 0.13 * (this.r / 0.2);
    this.probes = [
      [0, 0],
      [o, 0],
      [-o, 0],
      [0, o],
      [0, -o],
    ];
    // Longer legs swing slower for the same speed, so feet don't skate.
    this.stride = STRIDE * Math.min(1, 0.3 / Math.max(0.3, avatar.hipY * 0.85));
    this.eyeY = avatar.eyes.map((e) => e.scale.y);

    const w = physics.world;
    this.body = w.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y + this.centerY, spawn.z),
    );
    this.collider = w.createCollider(
      RAPIER.ColliderDesc.capsule(this.half, this.r).setCollisionGroups(CHARACTER_GROUPS),
      this.body,
    );
    this.kcc = w.createCharacterController(0.03);
    this.kcc.setUp({ x: 0, y: 1, z: 0 });
    this.kcc.setSlideEnabled(true);
    this.kcc.setApplyImpulsesToDynamicBodies(true);
    this.kcc.setCharacterMass(30);
    this.pos.copy(spawn);
    this.visualY = spawn.y;
    this.visualPos.copy(spawn);
  }

  /** Highest static surface under the feet within [fromY - dist, fromY], checked at a few points so edges hold. */
  private probe(x: number, z: number, fromY: number, dist: number): number | null {
    let best: number | null = null;
    for (const [ox, oz] of this.probes) {
      const y = this.physics.castDown(x + ox, fromY, z + oz, dist);
      if (y !== null && (best === null || y > best)) best = y;
    }
    return best;
  }

  /** Remove her from the physics world and free the model (for swapping a character's look). */
  dispose() {
    const w = this.physics.world;
    w.removeCharacterController(this.kcc);
    w.removeRigidBody(this.body);
    this.avatar.root.removeFromParent();
    disposeTree(this.avatar.root);
  }

  get seated() {
    return this.seat !== null;
  }

  /** The seat she's on, if it's one she takes photos from without getting up. */
  get photoSeat(): { yaw: number; view: SeatView } | null {
    const s = this.seat;
    return s?.view ? { yaw: s.yaw, view: s.view } : null;
  }

  teleport(x: number, y: number, z: number) {
    const p = { x, y: y + this.centerY, z };
    this.body.setTranslation(p, true);
    this.body.setNextKinematicTranslation(p);
    this.vel.set(0, 0, 0);
    this.pos.set(x, y, z);
    this.visualY = y;
  }

  /**
   * Carry her (a lift cabin): she stands at `at` (her feet), the stick and jump do nothing, and
   * physics leaves her alone. Call every frame while it moves, after the physics step (from an
   * updater): her model and `visualPos` follow at once, so she never lags behind the cabin. `null`
   * puts her down where she is.
   */
  ride(at: THREE.Vector3 | null) {
    if (!at) {
      if (this.riding) this.teleport(this.riding.x, this.riding.y, this.riding.z);
      this.riding = null;
      return;
    }
    this.seat = null;
    this.stopRising();
    this.riding = (this.riding ?? new THREE.Vector3()).copy(at);
    this.teleport(at.x, at.y, at.z);
    this.grounded = true;
    this.visualPos.copy(at);
    this.avatar.root.position.copy(at);
  }

  get carried() {
    return this.riding !== null;
  }

  /** Bounce her straight up (a fountain jet, a trampoline). */
  launch({ vy }: LaunchOpts) {
    this.seat = null;
    this.stopRising();
    this.vel.y = Math.max(this.vel.y, vy);
    this.grounded = false;
    this.coyote = 0;
    this.mantleCd = 0.3; // full-height arc even without the jump button held
    this.squashV -= 6;
    this.sfx.boing();
  }

  /**
   * Sit on `seat` (where her hips go), facing `yaw`. `lie` lays her on her back with her hips at
   * `seat` and her feet toward `yaw`. Her body stays where it was, so she stands up there again.
   * With a `view` she stays seated when the photo camera comes up, and it looks that way first.
   */
  sit(seat: THREE.Vector3, yaw: number, pose: "sit" | "lie" = "sit", quiet = false, view?: SeatView) {
    this.stopRising();
    this.seat = { pos: seat.clone(), yaw, pose, view };
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    if (!quiet) this.sfx.sit();
  }

  /** What she sits on moves (a chair scooting back): she goes with it, and turns with it unless something poses her. */
  moveSeat(seat: THREE.Vector3, yaw: number) {
    const s = this.seat;
    if (!s) return;
    s.pos.copy(seat);
    s.yaw = yaw;
    if (!this.pose) this.yaw = yaw;
  }

  /** Up at once from where she sits or lies (or from getting out of bed). */
  stand() {
    this.stopRising();
    if (!this.seat) return;
    this.seat = null;
    this.squashV += 4;
  }

  /**
   * Get out of bed with an animation (`GET_UP`): sit up and hop out to where her body is, beside the
   * bed. `morning` takes its time: eyes open, a stretch and a yawn, rubbing her eyes, and a cheer
   * to the camera at the end. Sitting, she just stands up. `done` runs once, when it ends or is cut short.
   */
  getUp(morning = false, done?: () => void) {
    const s = this.seat;
    if (this.rising || !s) return;
    if (s.pose !== "lie") {
      this.stand();
      return done?.();
    }
    this.seat = null;
    this.seatBlend = 0;
    this.lieBlend = 0;
    const layer = this.play(morning ? GET_UP.morning : GET_UP.quick, {
      fadeIn: 0,
      fadeOut: 0,
      onEvent: (e) => {
        const r = this.rising;
        if (e.name === "cheer") this.sfx.morning();
        else if (e.name === "yawn") this.sfx.yawn();
        else if (e.name === "hop") {
          this.sfx.jump();
          this.squashV -= 5;
        } else if (e.name === "land") {
          this.sfx.land(0.15);
          this.puff(4, 0.5);
          this.squashV -= 6;
          if (r) {
            r.free = true;
            r.landYaw = this.yaw;
          }
        }
      },
      onDone: () => {
        if (this.rising?.layer !== layer) return;
        this.rising = null;
        done?.();
      },
    });
    this.rising = { layer, hips: s.pos.clone(), yaw: s.yaw, free: false, landYaw: s.yaw, walked: false, done };
  }

  private stopRising() {
    const r = this.rising;
    if (!r) return;
    this.rising = null;
    r.layer.stop(0);
    r.done?.();
  }

  /** While she gets out of bed: place her body from the clip's `bed.*` channels (see `GET_UP`). */
  private risingPose() {
    const r = this.rising;
    if (!r) return;
    const rig = this.rig;
    const a = this.avatar;
    const lie = rig.get("bed.lie");
    const legs = rig.get("bed.legs");
    const hop = rig.get("bed.hop");
    // Hips: on the bed, then along the hop to over her feet.
    const feet = this.visualPos;
    const hips = tmpV
      .set(r.hips.x, r.hips.y - LIE_LIFT * (1 - lie), r.hips.z)
      .lerp(tmpV2.set(feet.x, feet.y + a.hipY, feet.z), hop);
    a.root.position.set(hips.x, hips.y + rig.get("bed.lift") - a.hipY, hips.z);
    a.squash.rotation.x = 0;
    a.body.rotation.x -= (lie * Math.PI) / 2;
    a.legL.rotation.x = THREE.MathUtils.lerp(a.legL.rotation.x, -Math.PI / 2, legs);
    a.legR.rotation.x = THREE.MathUtils.lerp(a.legR.rotation.x, -Math.PI / 2, legs);
    if (!r.free) {
      // Turn toward where she hops (unless that is right where she lies).
      const dx = feet.x - r.hips.x;
      const dz = feet.z - r.hips.z;
      const turn = Math.hypot(dx, dz) > 0.3 ? THREE.MathUtils.smoothstep(hop, 0, 0.6) : 0;
      this.yaw = r.yaw + wrapAngle(Math.atan2(dx, dz) - r.yaw) * turn;
      a.root.rotation.y = this.yaw;
    } else if (!r.walked) {
      // Landed: turn to face the camera, until she walks off.
      if (Math.hypot(this.vel.x, this.vel.z) > 0.25) r.walked = true;
      else {
        this.yaw = r.landYaw + wrapAngle(this.camYaw - r.landYaw) * rig.get("bed.face");
        a.root.rotation.y = this.yaw;
      }
    }
    const open = THREE.MathUtils.lerp(0.1, 1, THREE.MathUtils.clamp(rig.get("bed.eyes"), 0, 1));
    for (const e of a.eyes) e.scale.y *= open;
  }

  /** An interaction takes over her feet (see `Direction`); `null` gives them back. Stands her up if she sat. */
  direct(d: Direction | null) {
    this.script = d;
    this.scriptAge = 0;
    if (d) {
      this.seat = null;
      this.stopRising();
    }
  }

  get directed() {
    return this.script !== null;
  }

  /** Play a clip on her (a wave, a cheer), over whatever she is doing. Its `bounce` events squash and stretch her. */
  play(clip: Clip, opts: PlayOpts = {}) {
    return this.anim.play(clip, {
      ...opts,
      onEvent: (e) => {
        if (e.name === "bounce") this.bounce(e.value);
        opts.onEvent?.(e);
      },
    });
  }

  /** A little squash and stretch (negative squashes first), for clips that land or hop. */
  bounce(v: number) {
    this.squashV += v;
  }

  /** Shoes, socks (indoors) or garden sandals: swaps the material of her shoes. */
  setFeet(feet: Feet) {
    if (feet === this.feet) return;
    this.feet = feet;
    this.applyFeet();
  }

  private applyFeet() {
    const shoes = this.avatar.shoes;
    const feet = this.feet;
    if (!shoes) return;
    const m =
      feet === "shoes"
        ? shoes.mat
        : feet === "socks"
          ? mat("#ffe3ea", { rough: 0.95 })
          : mat("#a8713f", { rough: 0.7 });
    for (const s of shoes.meshes) {
      s.material = m;
      // The look adopts a new base material on its next pass; forget the old one so it does.
      delete s.userData.baseMat;
      s.scale.y = feet === "socks" ? shoes.sy * 0.75 : feet === "sandals" ? Math.min(shoes.sy, 0.6) : shoes.sy;
    }
    // Soles, straps and boot legs come off with the shoes.
    for (const e of shoes.extras) e.visible = feet === "shoes";
  }

  /**
   * Change clothes: swap her model for `next` (the same person, so the same size) right where she
   * stands, keeping what she holds and whether her shoes are off. She twirls to show it off.
   */
  wear(next: Avatar) {
    this.stopRising();
    const old = this.avatar;
    next.root.position.copy(old.root.position);
    next.root.rotation.copy(old.root.rotation);
    old.root.parent?.add(next.root);
    next.armR.add(this.hand.root);
    old.root.removeFromParent();
    disposeTree(old.root);
    this.avatar = next;
    // Clips play on the new model's joints (changing clothes ends any that were playing).
    this.rig = new AvatarRig(next);
    this.anim = new Animator(this.rig);
    this.eyeY = next.eyes.map((e) => e.scale.y);
    this.applyFeet();
    this.twirl = TWIRL;
    this.squashV -= 5;
  }

  /** Simulate one frame. Call before physics.step(). */
  update(
    dt: number,
    move: THREE.Vector2,
    jumpPressed: boolean,
    jumpHeld: boolean,
    camYaw: number,
    bounds: (p: THREE.Vector3) => void,
  ) {
    if (!(dt > 0)) return;
    this.camYaw = camYaw;
    this.time += dt;
    this.mantleCd -= dt;
    const t = this.body.translation();
    this.surface = this.surfaceAt(t.x, t.z, t.y - this.centerY);

    if (this.riding) {
      const r = this.riding;
      this.vel.set(0, 0, 0);
      this.grounded = true;
      this.body.setNextKinematicTranslation({ x: r.x, y: r.y + this.centerY, z: r.z });
      return;
    }
    if (this.seat) {
      // Any push on the stick (or jump) stands her back up (out of bed, with a hop).
      if (move.lengthSq() > 0.06 || jumpPressed) {
        if (this.seat.pose === "lie") this.getUp();
        else this.stand();
      }
      if (this.seat) {
        this.body.setNextKinematicTranslation(t);
        return;
      }
    }
    const rising = this.rising;
    if (rising && !rising.free) {
      // She is still getting out of bed; pushing the stick hurries her along.
      if (move.lengthSq() > 0.06 || jumpPressed) rising.layer.head.rate = 2.5;
      this.body.setNextKinematicTranslation(t);
      return;
    }

    const sc = this.script;
    if (sc) {
      this.scriptAge += dt;
      if (sc.cancel && this.scriptAge > 0.4 && (move.lengthSq() > 0.3 || jumpPressed)) {
        this.script = null;
        sc.cancel();
      } else jumpPressed = false;
    }

    // Camera-relative input.
    const fx = -Math.sin(camYaw);
    const fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw);
    const rz = -Math.sin(camYaw);
    this.wish.set(rx * move.x + fx * move.y, 0, rz * move.x + fz * move.y);
    const mag = Math.min(1, this.wish.length());
    const top = RUN_SPEED * this.speedScale * (this.surface === "paddy" && this.grounded ? WADE : 1);
    if (mag > 0) this.wish.multiplyScalar((top * mag) / this.wish.length());
    if (this.script) {
      // Walk the last steps to her mark, slowing down as she gets there.
      this.wish.set(0, 0, 0);
      const to = this.script.pos;
      if (to) {
        const d = Math.hypot(to.x - t.x, to.z - t.z);
        if (d > 0.02) this.wish.set(to.x - t.x, 0, to.z - t.z).multiplyScalar(Math.min(2.2, d * 7) / d);
      }
    }

    // Move horizontal velocity toward the wish velocity.
    const dx = this.wish.x - this.vel.x;
    const dz = this.wish.z - this.vel.z;
    const dl = Math.hypot(dx, dz);
    const speeding = this.wish.lengthSq() > this.vel.x * this.vel.x + this.vel.z * this.vel.z;
    const a = (this.grounded ? (speeding ? ACCEL : DECEL) : AIR_ACCEL) * dt;
    if (dl <= a) {
      this.vel.x = this.wish.x;
      this.vel.z = this.wish.z;
    } else {
      this.vel.x += (dx / dl) * a;
      this.vel.z += (dz / dl) * a;
    }

    // Jumping with coyote time and an input buffer, so near-misses still work.
    this.coyote = this.grounded ? COYOTE : this.coyote - dt;
    this.jumpBuffer = jumpPressed ? JUMP_BUFFER : this.jumpBuffer - dt;
    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.vel.y = JUMP_VEL;
      this.jumpBuffer = 0;
      this.coyote = 0;
      this.grounded = false;
      this.squashV -= 6;
      this.sfx.jump();
      if (this.surface === "paddy") this.splash(8, 1);
      else this.puff(4, 0.6);
    }

    // Ledge assist: if she's in the air pushing toward a ledge that's just a bit too high, lift her onto it.
    if (!this.grounded && this.mantleCd <= 0 && mag > 0.3 && this.vel.y < 4) {
      const len = Math.hypot(this.wish.x, this.wish.z);
      const feet = t.y - this.centerY;
      const px = t.x + (this.wish.x / len) * (this.r + 0.28);
      const pz = t.z + (this.wish.z / len) * (this.r + 0.28);
      const ledge = this.physics.castDown(px, feet + MANTLE_MAX + 0.1, pz, MANTLE_MAX + 0.1);
      if (ledge !== null && ledge > feet + 0.08 && ledge < feet + MANTLE_MAX) {
        const need = ledge - feet + 0.18;
        this.vel.y = Math.max(this.vel.y, Math.sqrt(2 * GRAVITY * need));
        this.mantleCd = 0.4;
      }
    }

    let g = GRAVITY;
    if (this.vel.y < 0) g *= FALL_MULT;
    else if (!jumpHeld && this.mantleCd <= 0) g *= 2.2; // short hop when the button is tapped
    let dy = 0;
    if (!this.grounded) {
      // Average old and new velocity: exact for constant gravity, so jump height doesn't depend on frame rate.
      const vy0 = this.vel.y;
      this.vel.y = Math.max(-22, this.vel.y - g * dt);
      dy = ((vy0 + this.vel.y) / 2) * dt;
    }

    const desired = { x: this.vel.x * dt, y: dy, z: this.vel.z * dt };
    // Moving walkways and carousels carry her along while she stands on them.
    let cx = 0;
    let cz = 0;
    if (this.grounded && this.conveyor?.(t.x, t.y - this.centerY, t.z, this.belt)) {
      cx = this.belt.x * dt;
      cz = this.belt.z * dt;
    }
    const want = Math.hypot(desired.x, desired.z);
    desired.x += cx;
    desired.z += cz;
    let mv: { x: number; y: number; z: number } = desired;
    if (!this.ghost) {
      this.kcc.computeColliderMovement(this.collider, desired, undefined, CHARACTER_GROUPS);
      mv = this.kcc.computedMovement();
      this.kickThings();
    }
    const feet0 = t.y - this.centerY;
    let feet = feet0 + mv.y;
    let nx = t.x + mv.x;
    let nz = t.z + mv.z;
    if (this.vel.y > 0 && mv.y < dy * 0.5) this.vel.y = 0; // bonked head

    // Only replace velocity when something actually blocked us (slide along walls); otherwise keep it,
    // so tiny solver corrections don't make the speed wobble.
    const got = Math.hypot(mv.x - cx, mv.z - cz);
    if (want > 1e-5 && got < want * 0.9) {
      this.vel.x = (mv.x - cx) / dt;
      this.vel.z = (mv.z - cz) / dt;
    }

    // Soft island boundary.
    this.belt.set(nx, 0, nz);
    bounds(this.belt);
    nx = this.belt.x;
    nz = this.belt.z;

    // Ground.
    const wasGrounded = this.grounded;
    const fallSpeed = -this.vel.y;
    if (this.grounded) {
      const ground = this.probe(nx, nz, feet + STEP, STEP + SNAP_DOWN);
      if (ground !== null) feet = ground;
      else {
        this.grounded = false; // walked off an edge
        this.vel.y = 0;
      }
    } else if (this.vel.y <= 0) {
      // Search the whole distance fallen this frame, plus STEP above it: landing just below a ledge pops her up onto it.
      const from = Math.max(feet0, feet) + STEP;
      const ground = this.probe(nx, nz, from, from - feet + 0.02);
      if (ground !== null && ground >= feet - 0.02) {
        feet = ground;
        this.grounded = true;
        this.vel.y = 0;
      }
    }

    if (feet < -8) {
      nx = this.spawn.x;
      feet = this.spawn.y + 2;
      nz = this.spawn.z;
      this.vel.set(0, 0, 0);
      this.grounded = false;
    }
    this.body.setNextKinematicTranslation({ x: nx, y: feet + this.centerY, z: nz });

    if (this.grounded && !wasGrounded && fallSpeed > 3) {
      const s = Math.min(1, fallSpeed / 14);
      this.squashV -= 4 + 8 * s;
      if (this.surface === "paddy") {
        this.sfx.splash(0.6 + s);
        this.splash(8 + Math.round(10 * s), 1 + s);
      } else {
        this.sfx.land(s);
        this.puff(5 + Math.round(6 * s), 0.8 + s);
      }
    }
  }

  /** Running into a ball gives it a proper kick, not just a nudge. */
  private kickThings() {
    const sp = Math.hypot(this.vel.x, this.vel.z);
    for (let i = 0; i < this.kcc.numComputedCollisions(); i++) {
      const c = this.kcc.computedCollision(i);
      const body = c?.collider?.parent();
      if (!body || !body.isDynamic() || sp < 1) continue;
      const until = this.kickCd.get(body.handle) ?? 0;
      if (this.time < until) continue;
      this.kickCd.set(body.handle, this.time + 0.35);
      const m = body.mass();
      const k = 0.55 + sp * 0.2;
      body.applyImpulse(
        { x: (this.vel.x / sp) * sp * k * m, y: (1.5 + sp * 0.35) * m, z: (this.vel.z / sp) * sp * k * m },
        true,
      );
      this.sfx.boing();
    }
  }

  /** Copy physics to visuals and animate. Call after physics.step(). */
  animate(dt: number, time: number) {
    this.rig.restore();
    const t = this.body.translation();
    this.pos.set(t.x, t.y - this.centerY, t.z);
    // Ease up/down steps while walking; follow exactly in the air.
    this.visualY = this.grounded && !this.riding ? damp(this.visualY, this.pos.y, 20, dt) : this.pos.y;
    if (Math.abs(this.visualY - this.pos.y) > 0.6) this.visualY = this.pos.y;
    this.visualPos.set(this.pos.x, this.visualY, this.pos.z);
    const a = this.avatar;
    this.seatBlend = damp(this.seatBlend, this.seat ? 1 : 0, 12, dt);
    this.lieBlend = damp(this.lieBlend, this.seat?.pose === "lie" ? 1 : 0, 8, dt);
    if (this.seat) {
      const s = this.seat.pos;
      // Lying: tipped back around her feet, so her feet go a hip-length ahead of the seat.
      const lie = this.seat.pose === "lie";
      const to = lie
        ? tmpV.set(s.x + Math.sin(this.seat.yaw) * a.hipY, s.y, s.z + Math.cos(this.seat.yaw) * a.hipY)
        : tmpV.set(s.x, s.y - a.hipY, s.z);
      a.root.position.lerpVectors(this.visualPos, to, this.seatBlend);
    } else {
      a.root.position.copy(this.visualPos);
    }
    a.squash.rotation.x = -this.lieBlend * Math.PI * 0.5;

    const speed = Math.hypot(this.vel.x, this.vel.z);
    const run = Math.min(1, speed / RUN_SPEED);
    if (this.script) this.yaw += wrapAngle(this.script.yaw - this.yaw) * (1 - Math.exp(-10 * dt));
    else if (speed > 0.25) {
      const target = Math.atan2(this.vel.x, this.vel.z);
      this.yaw += wrapAngle(target - this.yaw) * (1 - Math.exp(-TURN_RATE * dt));
    }
    // New clothes: one quick turn on the spot, easing out.
    this.twirl = Math.max(0, this.twirl - dt);
    a.root.rotation.y = this.yaw + (1 - (this.twirl / TWIRL) ** 3) * Math.PI * 2;

    // Walk cycle driven by distance, so feet don't skate.
    const moving = this.grounded && speed > 0.15;
    const wading = this.surface === "paddy" && moving;
    if (moving) this.phase += speed * dt * this.stride * (wading ? 1.5 : 1);
    else this.phase = damp(this.phase, Math.round(this.phase / Math.PI) * Math.PI, 10, dt);
    const amp = (0.35 + 0.55 * run) * Math.min(1, speed / 0.8) * (wading ? 1.4 : 1);
    const swing = Math.sin(this.phase) * amp;

    this.air = damp(this.air, this.grounded || this.seat ? 0 : 1, this.grounded ? 18 : 10, dt);
    const air = this.air;
    const rising = this.vel.y > 0 ? 1 : 0;
    const sit = this.seatBlend;
    const kick = Math.sin(time * 2.5) * 0.18;

    // Lying down, her legs stay straight (with a lazy little kick).
    const lie = this.lieBlend;
    a.legL.rotation.x = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(swing, -0.5 * rising - 0.1, air), -1.35 + kick, sit),
      kick * 0.3,
      lie,
    );
    a.legR.rotation.x = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(THREE.MathUtils.lerp(-swing, 0.35, air), -1.35 - kick, sit),
      -kick * 0.3,
      lie,
    );
    a.armL.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-swing * 0.9, -0.4, air), -0.35, sit);
    a.armR.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(swing * 0.9, -0.4, air), -0.35, sit);
    a.armL.rotation.z = THREE.MathUtils.lerp(0.18 + run * 0.12 + air * 1.6 + (wading ? 0.5 : 0), 0.1, sit);
    a.armR.rotation.z = THREE.MathUtils.lerp(-0.18 - run * 0.12 - air * 1.6 - (wading ? 0.5 : 0), -0.1, sit);
    // Carrying something: hold it out in front, and keep it level while the arm bobs.
    this.carry = damp(this.carry, this.hand.current.kind === "none" ? 0 : 1, 10, dt);
    if (this.carry > 0.001) {
      a.armR.rotation.x = THREE.MathUtils.lerp(a.armR.rotation.x, -1.05 + swing * 0.12, this.carry);
      a.armR.rotation.z = THREE.MathUtils.lerp(a.armR.rotation.z, -0.12, this.carry);
    }

    const bob = moving ? Math.abs(Math.cos(this.phase)) * (0.02 + 0.035 * run) : 0;
    this.idleT = moving || !this.grounded || this.anim.busy ? 0 : this.idleT + dt;
    const breathe = Math.sin(time * 2.2) * 0.008 * (moving ? 0 : 1);
    a.body.position.y = a.hipY + bob + breathe;
    this.lean = damp(this.lean, run * 0.2, 8, dt);
    a.body.rotation.x = this.lean * (1 - sit);
    a.body.rotation.z = moving ? Math.sin(this.phase) * 0.05 * run : 0;
    a.body.rotation.y = moving ? Math.sin(this.phase) * 0.12 * run : 0;

    // Head looks around a little when standing (or sitting) still.
    const look = this.idleT > 2 ? Math.sin(time * 0.6) * 0.5 * Math.min(1, (this.idleT - 2) * 0.5) : 0;
    a.head.rotation.y = damp(a.head.rotation.y, look, 4, dt);
    a.head.rotation.x = -this.lean * 0.6 + Math.sin(time * 1.3) * 0.02;
    for (const [i, tail] of a.tails.entries()) {
      tail.rotation.x = damp(tail.rotation.x, -this.vel.y * 0.04 + bob * 4 + this.lean, 10, dt);
      tail.rotation.z = Math.sin(this.phase + i) * 0.15 * run;
    }

    // Squash & stretch spring.
    const stretch = air * THREE.MathUtils.clamp(this.vel.y * 0.015, -0.06, 0.1);
    this.squashV += (-this.squashX * 220 - this.squashV * 14) * dt;
    this.squashX += this.squashV * dt;
    const sy = 1 + this.squashX * 0.12 + stretch;
    a.squash.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));

    this.blinkT -= dt;
    const blink = this.blinkT < 0.12 ? 0.1 : 1;
    if (this.blinkT < 0) this.blinkT = 2 + Math.random() * 3;
    // Lying down, her eyes close.
    const shut = THREE.MathUtils.lerp(1, 0.1, this.lieBlend);
    a.eyes.forEach((e, i) => (e.scale.y = this.eyeY[i] * blink * shut));

    // Clips go over all of the above; then what she carries is kept level.
    this.anim.update(dt, time);
    this.risingPose();
    this.pose?.(this.rig);
    this.rig.solve();
    this.hand.root.rotation.set(-a.armR.rotation.x, 0, -a.armR.rotation.z);

    // Footsteps: a sound (depending on the ground) and dust or water every half cycle.
    const stepIdx = Math.floor(this.phase / Math.PI);
    if (moving && stepIdx !== this.lastStepPhase) {
      this.sfx.step(stepIdx % 2 === 0, this.surface);
      if (wading) this.splash(3, 0.6);
      else if (run > 0.6 && this.surface !== "stone" && Math.random() < 0.8) this.puff(1, 0.3);
    }
    this.lastStepPhase = stepIdx;
  }

  private puff(n: number, strength: number) {
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = (0.4 + Math.random() * 0.8) * strength;
      this.fx.dust.spawn(
        new THREE.Vector3(this.pos.x + Math.cos(ang) * 0.15, this.pos.y + 0.05, this.pos.z + Math.sin(ang) * 0.15),
        new THREE.Vector3(Math.cos(ang) * sp, 0.4 + Math.random() * 0.5, Math.sin(ang) * sp),
        { life: 0.35 + Math.random() * 0.25, size: 0.035 + Math.random() * 0.035, drag: 4, color: "#f3eadb" },
      );
    }
  }

  private splash(n: number, strength: number) {
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = (0.5 + Math.random()) * strength;
      this.fx.dust.spawn(
        new THREE.Vector3(this.pos.x + Math.cos(ang) * 0.12, this.pos.y + 0.05, this.pos.z + Math.sin(ang) * 0.12),
        new THREE.Vector3(Math.cos(ang) * sp * 0.8, 1.6 + Math.random() * 1.6 * strength, Math.sin(ang) * sp * 0.8),
        { life: 0.5, size: 0.03 + Math.random() * 0.03, grav: 12, color: "#d6f0f7" },
      );
    }
  }
}
