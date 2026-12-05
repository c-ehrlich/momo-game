import * as THREE from "three";
import { geo, mat, part, group, damp, rand, mergeChildren } from "../engine/kit";
import { wrapAngle } from "../engine/camera";
import type { GameCtx } from "./context";
import type { Target } from "./items";

const CAT_COATS = [
  { body: "#f2a65a", accent: "#ffffff" },
  { body: "#3b3540", accent: "#ffffff" },
  { body: "#b9b4ae", accent: "#7d7772" },
];

type CatState = "sit" | "walk" | "curious" | "petted" | "wet";

/**
 * Where a cat lives. `r` = how far it wanders. `perch` = sits still at height `y` (on a wall).
 * `nap` = curls up asleep at height `y` (on a motorbike seat) and only wakes up to be petted.
 * `yaw` = which way a perched or napping cat faces.
 */
export type CatHome = { x: number; z: number; r: number; y?: number; perch?: boolean; nap?: boolean; yaw?: number };

/** Wandering cats that come over to say hi and can be petted. */
export class Cat {
  readonly root = new THREE.Group();
  readonly pos: THREE.Vector3;
  private yaw = rand(0, 6);
  private state: CatState = "sit";
  private timer = rand(1, 4);
  private target = new THREE.Vector3();
  private body: THREE.Group;
  private head: THREE.Group;
  private legs: THREE.Group[] = [];
  private tail: THREE.Group[] = [];
  private phase = 0;
  private sit = 1;
  private meowT = rand(4, 10);
  private interactPos = new THREE.Vector3();

  constructor(
    private ctx: GameCtx,
    private home: CatHome,
    coatIdx: number,
  ) {
    if (home.nap) home.perch = true;
    if (home.yaw !== undefined) this.yaw = home.yaw;
    const coat = CAT_COATS[coatIdx % CAT_COATS.length];
    const fur = mat(coat.body, { rough: 0.95 });
    const accent = mat(coat.accent, { rough: 0.95 });
    this.pos = new THREE.Vector3(home.x, home.y ?? 0, home.z);
    ctx.scene.add(this.root);

    this.body = group(this.root, 0, 0.2, 0);
    part(this.body, geo.capsule(0.1, 0.2), fur, 0, 0, 0, { rx: Math.PI / 2 });
    part(this.body, geo.sphere(0.085, 12, 8), accent, 0, -0.03, 0.1, { sx: 0.9, sz: 0.8 });
    for (const [x, z] of [
      [0.06, 0.12],
      [-0.06, 0.12],
      [0.06, -0.12],
      [-0.06, -0.12],
    ]) {
      const leg = group(this.body, x, -0.04, z);
      part(leg, geo.capsule(0.032, 0.1), fur, 0, -0.08, 0);
      part(leg, geo.sphere(0.036, 8, 6), accent, 0, -0.15, 0.01);
      this.legs.push(leg);
    }
    this.head = group(this.body, 0, 0.1, 0.2);
    part(this.head, geo.sphere(0.11, 16, 12), fur, 0, 0, 0, { sx: 1.1, sy: 0.95 });
    part(this.head, geo.sphere(0.06, 10, 8), accent, 0, -0.035, 0.07, { sy: 0.7, sz: 0.6 });
    for (const s of [1, -1]) {
      part(this.head, geo.cone(0.045, 0.09, 4), fur, s * 0.065, 0.1, -0.01, { rz: -s * 0.3, ry: Math.PI / 4 });
      part(this.head, geo.sphere(0.018, 8, 6), mat("#2b1d1b", { rough: 0.3 }), s * 0.045, 0.015, 0.098, { sy: 1.3, shadow: false });
    }
    part(this.head, geo.sphere(0.012, 6, 4), mat("#ff8fa3"), 0, -0.01, 0.115, { shadow: false });
    let parent: THREE.Object3D = group(this.body, 0, 0.04, -0.2);
    for (let i = 0; i < 5; i++) {
      const seg = group(parent, 0, 0, i === 0 ? 0 : -0.055);
      part(seg, geo.sphere(0.03 - i * 0.002, 8, 6), i === 4 ? accent : fur, 0, 0, -0.03, { sz: 1.5 });
      this.tail.push(seg);
      parent = seg;
    }

    mergeChildren(this.head);
    mergeChildren(this.body);

    ctx.interactables.push({
      onUse: { bread: null, squirtGun: null, snowball: null },
      pos: () => this.interactPos.copy(this.pos),
      radius: 1.0,
      icon: "🐾",
      label: "なでる",
      enabled: () => this.state !== "petted",
      act: () => this.pet(),
    });
  }

  pet() {
    this.state = "petted";
    this.timer = 2.6;
    this.ctx.sfx.meow();
    this.ctx.sfx.purr();
    const p = this.ctx.playerPos;
    this.yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
  }

  /** Splashed with water or a snowball: a big cartoon shake-off. */
  drench() {
    if (this.state === "wet") return;
    this.state = "wet";
    this.timer = 1.6;
    const s = this.ctx.sfx;
    s.tone(520, 0.12, { type: "triangle", vol: 0.08, slideTo: 380 });
    s.tone(420, 0.25, { type: "triangle", vol: 0.07, slideTo: 300, delay: 0.12 });
    for (let i = 0; i < 6; i++) s.noise(0.07, { vol: 0.06, freq: 1800, q: 0.8, delay: 0.3 + i * 0.09 });
  }

  update(dt: number, t: number) {
    const player = this.ctx.playerPos;
    const toPlayer = Math.hypot(player.x - this.pos.x, player.z - this.pos.z);
    this.timer -= dt;

    if (this.state === "wet") {
      if (this.timer < 1.3 && Math.random() < dt * 30) {
        const a = Math.random() * Math.PI * 2;
        this.ctx.fx.sparkle.spawn(
          new THREE.Vector3(this.pos.x, this.pos.y + 0.22, this.pos.z),
          new THREE.Vector3(Math.cos(a) * 2, 1 + Math.random(), Math.sin(a) * 2),
          { life: 0.5, size: 0.035, grav: 8, color: "#9fdcff" },
        );
      }
      if (this.timer <= 0) this.toSit();
    } else if (this.state === "petted") {
      if (Math.random() < dt * 5) {
        this.ctx.fx.hearts.spawn(
          new THREE.Vector3(this.pos.x + rand(-0.1, 0.1), this.pos.y + 0.45, this.pos.z + rand(-0.1, 0.1)),
          new THREE.Vector3(rand(-0.2, 0.2), 0.9, rand(-0.2, 0.2)),
          { life: 1.1, size: 0.12, color: "#ff7a9c" },
        );
      }
      if (this.timer <= 0) this.toSit();
    } else if (this.home.nap) {
      this.state = "sit";
      if (Math.random() < dt * 0.4) {
        // Zzz: little bubbles rising.
        this.ctx.fx.sparkle.spawn(
          new THREE.Vector3(this.pos.x + Math.sin(this.yaw) * 0.2, this.pos.y + 0.3, this.pos.z + Math.cos(this.yaw) * 0.2),
          new THREE.Vector3(0.1, 0.35, 0),
          { life: 1.4, size: 0.04, color: "#ffffff" },
        );
      }
    } else if (this.home.perch) {
      // Wall cats just sit and watch the world go by.
      this.state = "sit";
      this.yaw = damp(this.yaw, Math.atan2(player.x - this.pos.x, player.z - this.pos.z) * (toPlayer < 4 ? 1 : 0), 1, dt);
    } else if (this.state === "sit" || this.state === "walk") {
      if (toPlayer < 4 && toPlayer > 1.2 && Math.random() < dt * 0.25) this.state = "curious";
      if (this.timer <= 0) {
        if (this.state === "sit") {
          this.state = "walk";
          const a = rand(0, Math.PI * 2);
          const r = Math.sqrt(Math.random()) * this.home.r;
          this.target.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
          this.timer = 8;
        } else this.toSit();
      }
    } else if (this.state === "curious") {
      this.target.set(player.x, 0, player.z);
      if (toPlayer < 0.9 || toPlayer > 6) this.toSit();
    }

    let speed = 0;
    if (this.state === "walk" || this.state === "curious") {
      const dx = this.target.x - this.pos.x;
      const dz = this.target.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.15 && this.state === "walk") this.toSit();
      else {
        const want = Math.atan2(dx, dz);
        this.yaw += wrapAngle(want - this.yaw) * (1 - Math.exp(-dt * 5));
        speed = this.state === "curious" ? 0.9 : 0.55;
        this.pos.x += Math.sin(this.yaw) * speed * dt;
        this.pos.z += Math.cos(this.yaw) * speed * dt;
      }
    }
    if (!this.home.perch) this.pos.y = damp(this.pos.y, this.ctx.physics.groundY(this.pos.x, this.pos.z, this.pos.y + 0.8), 12, dt);

    if (toPlayer < 3 && this.state !== "petted" && !this.home.nap) {
      this.meowT -= dt;
      if (this.meowT < 0) {
        this.ctx.sfx.meow();
        this.meowT = rand(6, 14);
      }
    }

    // Pose.
    this.sit = damp(this.sit, speed > 0 ? 0 : 1, 6, dt);
    this.phase += speed * dt * 16;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.body.rotation.x = -0.45 * this.sit;
    this.body.position.y = 0.2 - 0.03 * this.sit + Math.abs(Math.sin(this.phase)) * 0.012;
    this.legs.forEach((leg, i) => {
      const s = Math.sin(this.phase + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.6 * (1 - this.sit);
      leg.rotation.x = s + (i < 2 ? 0.45 * this.sit : -0.2 * this.sit);
    });
    const petted = this.state === "petted";
    this.head.rotation.x = 0.45 * this.sit + (petted ? Math.sin(t * 6) * 0.08 - 0.2 : 0);
    this.head.rotation.z = petted ? Math.sin(t * 3) * 0.2 : Math.sin(t * 0.7) * 0.08;
    if (this.state === "wet") {
      // Shake from head to tail, faster and faster, then done.
      const k = Math.max(0, this.timer - 0.2);
      this.body.rotation.z = Math.sin(t * 40) * 0.35 * Math.min(1, k);
      this.head.rotation.z = Math.sin(t * 40 + 1) * 0.5 * Math.min(1, k);
      this.body.scale.set(1.12, 0.92, 1);
      return;
    }
    this.body.rotation.z = 0;
    if (this.home.nap && !petted) {
      // Curled up asleep: belly down, legs tucked, chin on the paws, slow breathing.
      this.body.rotation.x = 0;
      this.body.position.y = 0.11 + Math.sin(t * 1.6) * 0.006;
      this.body.scale.set(1 + Math.sin(t * 1.6) * 0.02, 1, 1);
      for (const leg of this.legs) leg.rotation.x = Math.PI / 2;
      this.head.rotation.x = 0.35;
      this.head.rotation.z = 0.25;
      this.tail.forEach((seg, i) => {
        seg.rotation.y = 0.55 + Math.sin(t * 0.8 - i) * 0.05;
        seg.rotation.x = 0.1;
      });
      return;
    }
    this.body.scale.set(1, 1, 1);
    const wag = petted ? 3 : 1;
    this.tail.forEach((seg, i) => {
      seg.rotation.y = Math.sin(t * 2.2 * wag - i * 0.6) * 0.25 * wag;
      seg.rotation.x = i === 0 ? -0.9 + this.sit * 0.4 : 0.2;
    });
  }

  private toSit() {
    this.state = "sit";
    this.timer = rand(2, 6);
  }
}

type BirdState = "ground" | "fly" | "land";

export interface BirdStyle {
  body: string;
  head: string;
  neck: string;
  beak: string;
  legs: string;
  scale: number;
  /** Egrets have long necks and legs. */
  tall: boolean;
}

export const PIGEON: BirdStyle = { body: "#8d96a8", head: "#5f6679", neck: "#6fa38c", beak: "#e8c39e", legs: "#e98b8b", scale: 1, tall: false };
export const EGRET: BirdStyle = { body: "#fbfbf8", head: "#ffffff", neck: "#ffffff", beak: "#f2c230", legs: "#3a3632", scale: 1.6, tall: true };
export const GULL: BirdStyle = { body: "#f4f6f8", head: "#ffffff", neck: "#ffffff", beak: "#f2b630", legs: "#f0a050", scale: 1.3, tall: false };

class Pigeon {
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  state: BirdState = "ground";
  yaw = rand(0, 6);
  timer = rand(0.5, 3);
  target = new THREE.Vector3();
  hop = 0;
  private head: THREE.Group;
  private wings: THREE.Group[] = [];
  private flapPhase = rand(0, 6);

  constructor(scene: THREE.Object3D, x: number, z: number, st: BirdStyle) {
    this.pos.set(x, 0, z);
    scene.add(this.root);
    const grey = mat(st.body, { rough: 0.9 });
    const dark = mat(st.head, { rough: 0.9 });
    const leg = st.tall ? 0.16 : 0;
    const scaled = group(this.root);
    scaled.scale.setScalar(st.scale);
    const bodyG = group(scaled, 0, 0.12 + leg, 0);
    part(bodyG, geo.sphere(0.09, 12, 8), grey, 0, 0, 0, { sx: 0.9, sz: 1.35 });
    part(bodyG, geo.rbox(0.1, 0.03, 0.12, 0.01), dark, 0, 0.01, -0.15, { rx: -0.3 });
    if (st.tall) part(bodyG, geo.capsule(0.025, 0.12), grey, 0, 0.1, 0.1, { rx: 0.5 });
    this.head = group(bodyG, 0, st.tall ? 0.19 : 0.07, st.tall ? 0.15 : 0.09);
    part(this.head, geo.sphere(0.05, 10, 8), dark, 0, 0.02, 0.02);
    part(this.head, geo.sphere(0.045, 10, 8), mat(st.neck, { rough: 0.5 }), 0, -0.03, 0.0, { sy: 0.6 });
    part(this.head, geo.cone(0.012, st.tall ? 0.09 : 0.04, 6), mat(st.beak), 0, 0.015, st.tall ? 0.1 : 0.075, { rx: Math.PI / 2 });
    for (const s of [1, -1]) {
      part(this.head, geo.sphere(0.009, 6, 4), mat("#ff8a3c"), s * 0.03, 0.035, 0.05, { shadow: false });
      const w = group(bodyG, s * 0.07, 0.03, 0.01);
      part(w, geo.sphere(0.07, 10, 6), grey, s * 0.06, 0, -0.02, { sx: 1.2, sy: 0.25, sz: 1.1 });
      this.wings.push(w);
      part(scaled, geo.cyl(0.008, 0.008, 0.06 + leg, 4), mat(st.legs), s * 0.03, 0.03 + leg / 2, 0);
    }
    for (const g of [this.head, bodyG, scaled]) mergeChildren(g);
  }

  animate(dt: number, t: number) {
    this.root.position.copy(this.pos);
    this.root.position.y += Math.abs(Math.sin(this.hop * Math.PI)) * 0.05;
    this.root.rotation.y = this.yaw;
    const flying = this.state !== "ground";
    this.flapPhase += dt * (flying ? 28 : 0);
    const flap = flying ? Math.sin(this.flapPhase) * 1.0 : 0;
    // Folded wings hang along the body's sides.
    this.wings[0].rotation.z = flying ? flap + 0.2 : -1.35;
    this.wings[1].rotation.z = flying ? -flap - 0.2 : 1.35;
    this.root.rotation.x = flying ? -THREE.MathUtils.clamp(this.vel.y * 0.08, -0.4, 0.4) : 0;
    // Pecking and head bobbing.
    this.head.rotation.x = flying ? -0.2 : Math.max(0, Math.sin(t * 3 + this.yaw * 5)) ** 8 * 1.1;
    this.head.position.z = 0.09 + (flying ? 0 : Math.sin(t * 7 + this.yaw) * 0.01);
  }
}

/** A flock of pigeons that pecks around and bursts into the air when you run at it. */
export class PigeonFlock {
  private birds: Pigeon[] = [];
  private flapCooldown = 0;
  private scareAt: THREE.Vector3 | null = null;
  private center: THREE.Vector3;
  /** Water and snowballs landing in the flock's area send the nearby birds flying. */
  readonly target: Target;

  constructor(
    private ctx: GameCtx,
    private area: { x: number; z: number; r: number },
    count: number,
    private style: BirdStyle = PIGEON,
  ) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const r = Math.sqrt(Math.random()) * area.r;
      this.birds.push(new Pigeon(ctx.scene, area.x + Math.cos(a) * r, area.z + Math.sin(a) * r, style));
    }
    this.center = new THREE.Vector3(area.x, 0, area.z);
    const scare = () => (this.scareAt = this.center.clone());
    this.target = {
      pos: () => {
        // Follow the flock: the average of the birds on the ground.
        let n = 0;
        this.center.set(0, 0, 0);
        for (const b of this.birds) if (b.state === "ground") (this.center.add(b.pos), n++);
        if (n) this.center.multiplyScalar(1 / n);
        else this.center.set(this.area.x, 0, this.area.z);
        return this.center;
      },
      radius: area.r * 0.6,
      onHit: { squirtGun: scare, snowball: scare },
    };
  }

  /** Startle every bird on the ground near `at` (a tram bell, a splash). */
  scare(at: THREE.Vector3 = this.center) {
    this.scareAt = at.clone();
  }

  update(dt: number, t: number) {
    const p = this.ctx.playerPos;
    const pv = this.ctx.playerVel;
    const pSpeed = Math.hypot(pv.x, pv.z);
    this.flapCooldown -= dt;
    let scared = false;

    // Holding bread: the birds forget to be scared and waddle after her in a little parade.
    const bread = this.ctx.held().kind === "bread";
    const scareAt = this.scareAt;
    this.scareAt = null;
    let rank = 0;
    for (const b of this.birds) {
      const dx = b.pos.x - p.x;
      const dz = b.pos.z - p.z;
      const d = Math.hypot(dx, dz);
      b.timer -= dt;

      if (b.state === "ground" && bread && d < 10 && !scareAt) {
        // Line up behind her, one after another.
        const back = Math.atan2(-pv.x, -pv.z);
        const speedNow = Math.hypot(pv.x, pv.z);
        const spot = 0.7 + rank * 0.42;
        const side = (rank % 2 ? 1 : -1) * 0.25;
        const yawBack = speedNow > 0.3 ? back : Math.atan2(b.pos.x - p.x, b.pos.z - p.z);
        const tx = p.x + Math.sin(yawBack) * spot + Math.cos(yawBack) * side;
        const tz = p.z + Math.cos(yawBack) * spot - Math.sin(yawBack) * side;
        rank++;
        const ex = tx - b.pos.x;
        const ez = tz - b.pos.z;
        const ed = Math.hypot(ex, ez);
        if (ed > 0.12) {
          b.yaw = Math.atan2(ex, ez);
          const sp = Math.min(3.5, ed * 2.2);
          b.pos.x += (ex / ed) * sp * dt;
          b.pos.z += (ez / ed) * sp * dt;
          b.hop = (b.hop + dt * 5) % 1; // waddle
        } else {
          b.yaw = Math.atan2(p.x - b.pos.x, p.z - b.pos.z);
          b.hop = 0;
        }
        b.pos.y = this.ctx.physics.groundY(b.pos.x, b.pos.z, b.pos.y + 0.5);
        b.animate(dt, t);
        continue;
      }

      if (b.state === "ground") {
        const startled = scareAt !== null && Math.hypot(b.pos.x - scareAt.x, b.pos.z - scareAt.z) < this.area.r + 2;
        const threat = (d < 2.2 && pSpeed > 1.2) || d < 0.8 || startled;
        if (threat) {
          b.state = "fly";
          b.timer = rand(2.5, 4.5);
          const away = Math.atan2(dx, dz) + rand(-0.6, 0.6);
          b.vel.set(Math.sin(away) * rand(2.5, 4), rand(4, 6), Math.cos(away) * rand(2.5, 4));
          scared = true;
        } else {
          if (b.hop > 0) {
            b.hop = Math.max(0, b.hop - dt * 4);
            b.pos.x += Math.sin(b.yaw) * dt * 0.9;
            b.pos.z += Math.cos(b.yaw) * dt * 0.9;
          } else if (b.timer < 0) {
            b.yaw += rand(-1.5, 1.5);
            // Stay roughly within the flock area.
            if (Math.hypot(b.pos.x - this.area.x, b.pos.z - this.area.z) > this.area.r)
              b.yaw = Math.atan2(this.area.x - b.pos.x, this.area.z - b.pos.z);
            b.hop = 1;
            b.timer = rand(0.6, 2.5);
          }
          b.pos.y = this.ctx.physics.groundY(b.pos.x, b.pos.z, b.pos.y + 0.5);
        }
      } else if (b.state === "fly") {
        b.vel.y = damp(b.vel.y, (6 - b.pos.y) * 0.8, 2, dt);
        b.yaw = Math.atan2(b.vel.x, b.vel.z);
        b.pos.addScaledVector(b.vel, dt);
        if (b.timer < 0) {
          // Pick a landing spot away from the player.
          for (let k = 0; k < 8; k++) {
            const a = rand(0, Math.PI * 2);
            const r = Math.sqrt(Math.random()) * this.area.r;
            b.target.set(this.area.x + Math.cos(a) * r, 0, this.area.z + Math.sin(a) * r);
            if (b.target.distanceTo(p) > 5) break;
          }
          b.state = "land";
        }
      } else {
        const to = b.target.clone().sub(b.pos);
        const horiz = Math.hypot(to.x, to.z);
        const want = new THREE.Vector3(to.x, 0, to.z).normalize().multiplyScalar(Math.min(4, horiz * 1.2 + 0.5));
        want.y = THREE.MathUtils.clamp(-b.pos.y * (horiz < 3 ? 1.5 : 0.3), -3, 1);
        b.vel.lerp(want, 1 - Math.exp(-dt * 2.5));
        b.pos.addScaledVector(b.vel, dt);
        if (Math.abs(b.vel.x) + Math.abs(b.vel.z) > 0.2) b.yaw = Math.atan2(b.vel.x, b.vel.z);
        const gy = this.ctx.physics.groundY(b.pos.x, b.pos.z, b.pos.y + 0.5);
        if (b.pos.y <= gy + 0.02 || (horiz < 0.3 && b.pos.y < gy + 0.4)) {
          b.pos.y = gy;
          b.vel.set(0, 0, 0);
          b.state = "ground";
          b.timer = rand(0.5, 2);
        }
      }
      b.animate(dt, t);
    }

    if (scared && this.flapCooldown <= 0) {
      this.ctx.sfx.flap();
      this.flapCooldown = 0.4;
    }
    if (Math.random() < dt * 0.15) {
      const near = this.birds.some((b) => b.state === "ground" && b.pos.distanceTo(p) < 6);
      if (near && !this.style.tall) this.ctx.sfx.coo();
    }
  }
}

/** Butterflies fluttering around a spot. Pure decoration. */
export class Butterflies {
  private items: { root: THREE.Group; wings: THREE.Mesh[]; home: THREE.Vector3; seed: number }[] = [];

  constructor(ctx: GameCtx, homes: THREE.Vector3[]) {
    const wingGeo = new THREE.CircleGeometry(0.07, 10);
    wingGeo.translate(0.06, 0, 0);
    const cols = ["#ffd166", "#ffffff", "#ff9fc0", "#9fd3ff"];
    homes.forEach((home, hi) => {
      for (let i = 0; i < 3; i++) {
        const root = new THREE.Group();
        const m = new THREE.MeshStandardMaterial({ color: cols[(hi + i) % cols.length], side: THREE.DoubleSide, roughness: 0.8 });
        const wings = [1, -1].map((s) => {
          const w = new THREE.Mesh(wingGeo, m);
          w.scale.x = s;
          w.rotation.x = -Math.PI / 2;
          const pivot = new THREE.Group();
          pivot.add(w);
          root.add(pivot);
          return w;
        });
        ctx.scene.add(root);
        this.items.push({ root, wings, home, seed: Math.random() * 100 });
      }
    });
  }

  update(t: number) {
    for (const b of this.items) {
      const s = b.seed;
      const tt = t * 0.6 + s;
      b.root.position.set(
        b.home.x + Math.sin(tt * 1.1) * 1.6 + Math.sin(tt * 2.7) * 0.4,
        b.home.y + 0.6 + Math.sin(tt * 1.7) * 0.3 + Math.sin(tt * 5) * 0.08,
        b.home.z + Math.cos(tt * 0.9) * 1.6 + Math.cos(tt * 3.1) * 0.4,
      );
      b.root.rotation.y = Math.atan2(Math.cos(tt * 1.1), -Math.sin(tt * 0.9)) + Math.PI / 2;
      const flap = Math.sin(t * 22 + s) * 1.1;
      (b.wings[0].parent as THREE.Group).rotation.z = flap;
      (b.wings[1].parent as THREE.Group).rotation.z = -flap;
    }
  }
}
