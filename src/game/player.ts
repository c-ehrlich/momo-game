import * as THREE from "three";
import { RAPIER, type Physics } from "../engine/physics";
import { damp } from "../engine/kit";
import { wrapAngle } from "../engine/camera";
import { buildAvatar, AVATAR_HIP_Y, type Avatar, type AvatarConfig } from "./avatar";
import type { Fx } from "./context";
import type { Sfx } from "../engine/audio";

// Movement tuning. These numbers are most of the "feel".
const RUN_SPEED = 4.3;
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
const STRIDE = 3.6; // leg-swing radians per meter traveled

const R = 0.22;
const HALF = 0.3;
const CENTER_Y = HALF + R;

export class Player {
  readonly avatar: Avatar;
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  grounded = false;
  yaw = 0;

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
  private spawn: THREE.Vector3;
  private wish = new THREE.Vector3();

  constructor(
    physics: Physics,
    scene: THREE.Scene,
    config: AvatarConfig,
    spawn: THREE.Vector3,
    private fx: Fx,
    private sfx: Sfx,
  ) {
    this.spawn = spawn.clone();
    this.avatar = buildAvatar(config);
    scene.add(this.avatar.root);

    const w = physics.world;
    this.body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y + CENTER_Y, spawn.z));
    this.collider = w.createCollider(RAPIER.ColliderDesc.capsule(HALF, R), this.body);
    this.kcc = w.createCharacterController(0.03);
    this.kcc.setUp({ x: 0, y: 1, z: 0 });
    this.kcc.enableAutostep(0.36, 0.15, false);
    this.kcc.enableSnapToGround(0.35);
    this.kcc.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.kcc.setMinSlopeSlideAngle((55 * Math.PI) / 180);
    this.kcc.setApplyImpulsesToDynamicBodies(true);
    this.kcc.setCharacterMass(30);
    this.pos.copy(spawn);
  }

  get colliderHandle() {
    return this.collider;
  }

  /** Simulate one frame. Call before physics.step(). */
  update(dt: number, move: THREE.Vector2, jumpPressed: boolean, jumpHeld: boolean, camYaw: number, boundsRadius: number) {
    // Camera-relative input.
    const fx = -Math.sin(camYaw);
    const fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw);
    const rz = -Math.sin(camYaw);
    this.wish.set(rx * move.x + fx * move.y, 0, rz * move.x + fz * move.y);
    const mag = Math.min(1, this.wish.length());
    if (mag > 0) this.wish.multiplyScalar((RUN_SPEED * mag) / this.wish.length());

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
    if (this.grounded && this.vel.y < 0) this.vel.y = -2;
    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.vel.y = JUMP_VEL;
      this.jumpBuffer = 0;
      this.coyote = 0;
      this.grounded = false;
      this.squashV -= 6;
      this.sfx.jump();
      this.puff(4, 0.6);
    }
    let g = GRAVITY;
    if (this.vel.y < 0) g *= FALL_MULT;
    else if (!jumpHeld) g *= 2.2; // short hop when the button is tapped
    // Average old and new velocity: exact for constant gravity, so jump height doesn't depend on frame rate.
    const vy0 = this.vel.y;
    this.vel.y = Math.max(-22, this.vel.y - g * dt);

    const desired = { x: this.vel.x * dt, y: ((vy0 + this.vel.y) / 2) * dt, z: this.vel.z * dt };
    this.kcc.computeColliderMovement(this.collider, desired);
    const mv = this.kcc.computedMovement();
    const t = this.body.translation();
    const next = { x: t.x + mv.x, y: t.y + mv.y, z: t.z + mv.z };

    // Soft island boundary.
    const r = Math.hypot(next.x, next.z);
    if (r > boundsRadius) {
      next.x *= boundsRadius / r;
      next.z *= boundsRadius / r;
    }
    if (next.y < -8) {
      next.x = this.spawn.x;
      next.y = this.spawn.y + CENTER_Y + 2;
      next.z = this.spawn.z;
      this.vel.set(0, 0, 0);
    }
    this.body.setNextKinematicTranslation(next);

    const wasGrounded = this.grounded;
    const fallSpeed = -this.vel.y;
    this.grounded = this.kcc.computedGrounded();
    if (this.vel.y > 0 && mv.y < desired.y * 0.5) this.vel.y = 0; // bonked head
    if (dt > 0) {
      // Use the real movement so we slide along walls instead of pushing into them.
      this.vel.x = mv.x / dt;
      this.vel.z = mv.z / dt;
    }
    if (this.grounded && !wasGrounded && fallSpeed > 3) {
      const s = Math.min(1, fallSpeed / 14);
      this.squashV -= 4 + 8 * s;
      this.sfx.land(s);
      this.puff(5 + Math.round(6 * s), 0.8 + s);
    }
  }

  /** Copy physics to visuals and animate. Call after physics.step(). */
  animate(dt: number, time: number) {
    const t = this.body.translation();
    this.pos.set(t.x, t.y - CENTER_Y, t.z);
    const a = this.avatar;
    a.root.position.copy(this.pos);

    const speed = Math.hypot(this.vel.x, this.vel.z);
    const run = Math.min(1, speed / RUN_SPEED);
    if (speed > 0.25) {
      const target = Math.atan2(this.vel.x, this.vel.z);
      this.yaw += wrapAngle(target - this.yaw) * (1 - Math.exp(-TURN_RATE * dt));
    }
    a.root.rotation.y = this.yaw;

    // Walk cycle driven by distance, so feet don't skate.
    const moving = this.grounded && speed > 0.15;
    if (moving) this.phase += speed * dt * STRIDE;
    else this.phase = damp(this.phase, Math.round(this.phase / Math.PI) * Math.PI, 10, dt);
    const amp = (0.35 + 0.55 * run) * Math.min(1, speed / 0.8);
    const swing = Math.sin(this.phase) * amp;

    this.air = damp(this.air, this.grounded ? 0 : 1, this.grounded ? 18 : 10, dt);
    const air = this.air;
    const rising = this.vel.y > 0 ? 1 : 0;

    a.legL.rotation.x = THREE.MathUtils.lerp(swing, -0.5 * rising - 0.1, air);
    a.legR.rotation.x = THREE.MathUtils.lerp(-swing, 0.35, air);
    a.armL.rotation.x = THREE.MathUtils.lerp(-swing * 0.9, -0.4, air);
    a.armR.rotation.x = THREE.MathUtils.lerp(swing * 0.9, -0.4, air);
    a.armL.rotation.z = 0.18 + run * 0.12 + air * 1.6;
    a.armR.rotation.z = -0.18 - run * 0.12 - air * 1.6;

    const bob = moving ? Math.abs(Math.cos(this.phase)) * (0.02 + 0.035 * run) : 0;
    this.idleT = moving || !this.grounded ? 0 : this.idleT + dt;
    const breathe = Math.sin(time * 2.2) * 0.008 * (moving ? 0 : 1);
    a.body.position.y = AVATAR_HIP_Y + bob + breathe;
    this.lean = damp(this.lean, run * 0.2, 8, dt);
    a.body.rotation.x = this.lean;
    a.body.rotation.z = moving ? Math.sin(this.phase) * 0.05 * run : 0;
    a.body.rotation.y = moving ? Math.sin(this.phase) * 0.12 * run : 0;

    // Head looks around a little when standing still.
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
    for (const e of a.eyes) e.scale.y = 1.35 * blink;

    // Footsteps: a sound and a puff of dust every half cycle.
    const stepIdx = Math.floor(this.phase / Math.PI);
    if (moving && stepIdx !== this.lastStepPhase) {
      this.sfx.step(stepIdx % 2 === 0);
      if (run > 0.6 && Math.random() < 0.8) this.puff(1, 0.3);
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
}
