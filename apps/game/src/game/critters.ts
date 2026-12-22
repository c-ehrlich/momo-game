import * as THREE from "three";
import { geo, mat, part, group, damp, rand, mergeChildren, disposeTree } from "../engine/kit";
import { buildCat } from "./cats/mochi";
import type { CatParts } from "./cats/types";
import { wrapAngle } from "../engine/camera";
import { Animator } from "../engine/anim/animator";
import { Rig } from "../engine/anim/rig";
import { Spring } from "../engine/anim/ease";
import type { GameCtx, Interactable } from "./context";
import type { Target } from "./items";
import type { Player } from "./player";
import { PET, PetScene, pickPetStyle, type Pettable } from "./anim/petting";
import { PET_STYLES, type PetStyleId, type Spot } from "./anim/petClips";
import { t } from "../i18n";

type CatState = "sit" | "walk" | "curious" | "petted" | "wet" | "hop";

/**
 * Where a cat lives. `r` = how far it wanders. `perch` = sits still at height `y` (on a wall).
 * `nap` = curls up asleep at height `y` (on a motorbike seat) and only wakes up to be petted.
 * `yaw` = which way a perched or napping cat faces. `stay` = sits where it is put (dev tools).
 */
export type CatHome = {
  x: number;
  z: number;
  r: number;
  y?: number;
  perch?: boolean;
  nap?: boolean;
  yaw?: number;
  stay?: boolean;
};

/** Meters from the camera where a cat switches to its coarse skin. */
const FAR = 8;

const clamp01 = (v: number) => THREE.MathUtils.clamp(v, 0, 1);
const mix = THREE.MathUtils.lerp;

/**
 * Wandering cats that come over to say hi and can be petted.
 *
 * Its own animation is procedural (the pose section of `update`). Petting plays a clip over that
 * (`anim/petClips.ts`), which uses these channels on top of the joints (`body`, `head`, `leg0`–`3`,
 * `tail0`–`4`, `ear0`, `ear1`, `eyes`), all 0..1:
 * `happy` (eyes shut in a smile), `earsBack` (folded; negative = pricked), `tailUp` (straight up
 * with a curl, quivering), `purr` (a fast shiver), `knead` (front paws tread; in the air when
 * flopped) and `flop` (rolled onto its back).
 */
export class Cat implements Pettable {
  readonly root = new THREE.Group();
  readonly pos: THREE.Vector3;
  rig!: Rig;
  anim!: Animator;
  /** The petting in progress, if any (the dev panel scrubs its playhead). */
  scene: PetScene | null = null;
  private yaw = rand(0, 6);
  private state: CatState = "sit";
  private timer = rand(1, 4);
  private target = new THREE.Vector3();
  /** The model's joints and the numbers that fit the poses to them (`cats/`). */
  private parts!: CatParts;
  private body!: THREE.Group;
  private head!: THREE.Group;
  private legs!: THREE.Group[];
  private tail!: THREE.Group[];
  private ears!: THREE.Group[];
  private eyes!: THREE.Group;
  private happyEyes!: THREE.Group;
  private phase = 0;
  private sit = 1;
  private meowT = rand(4, 10);
  private interactPos = new THREE.Vector3();
  private item: Interactable;
  /** While petted: which way to turn, and whether to stand up for it. */
  private faceYaw: number | null = null;
  private standing = false;
  /** Dips under a pat, squashes on landing. */
  private dip = new Spring(260, 11);
  private pets = 0;
  private hop: { from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; then: () => void } | null = null;

  constructor(
    private ctx: GameCtx,
    private home: CatHome,
    coatIdx: number,
  ) {
    if (home.nap) home.perch = true;
    if (home.yaw !== undefined) this.yaw = home.yaw;
    this.pos = new THREE.Vector3(home.x, home.y ?? 0, home.z);
    ctx.scene.add(this.root);
    this.build(coatIdx);

    this.item = {
      onUse: { bread: null, tomato: null, squirtGun: null, snowball: null, thing: null },
      pos: () => this.interactPos.copy(this.pos),
      radius: 1.0,
      icon: "🐾",
      label: t("act.pet"),
      // While she pets it the button stays: pressing again pets some more.
      enabled: () => this.state !== "wet" && this.state !== "hop" && (this.state !== "petted" || this.scene !== null),
      act: () => this.pet(),
    };
    ctx.interactables.push(this.item);
  }

  /** Coarse skin past `FAR` m from the camera; a little give either way so it doesn't flicker. */
  private near = true;
  private lod() {
    const d = this.pos.distanceTo(this.ctx.camPos);
    const near = d < (this.near ? FAR + 0.5 : FAR - 0.5);
    if (near !== this.near) this.parts.detail((this.near = near));
  }

  private build(coat: number) {
    const p = buildCat(this.root, coat);
    this.parts = p;
    ({
      body: this.body,
      head: this.head,
      legs: this.legs,
      tail: this.tail,
      ears: this.ears,
      eyes: this.eyes,
      happyEyes: this.happyEyes,
    } = p);
    this.happyEyes.visible = false;
    this.rig = new Rig().joint("body", p.body).joint("head", p.head).joint("eyes", p.eyes);
    p.legs.forEach((l, i) => this.rig.joint(`leg${i}`, l));
    p.tail.forEach((s, i) => this.rig.joint(`tail${i}`, s));
    p.ears.forEach((e, i) => this.rig.joint(`ear${i}`, e));
    this.anim = new Animator(this.rig);
  }

  /**
   * She pets it (or pets it some more). `style` defaults to the game's choice; `by` to whoever the
   * controls drive. `stage: false` leaves the camera and the sounds out of it.
   */
  pet(
    style: PetStyleId | "classic" = pickPetStyle(this.pets),
    by: Player | undefined = this.ctx.player?.(),
    stage = true,
  ) {
    if (this.scene) return this.scene.more();
    if (this.state === "wet" || this.state === "hop") return;
    this.pets++;
    this.state = "petted";
    if (style === "classic" || !by) {
      // The old way: a wobble and a stream of hearts.
      this.timer = 2.6;
      this.ctx.sfx.meow();
      this.ctx.sfx.purr();
      const p = by?.pos ?? this.ctx.playerPos;
      this.yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
      return;
    }
    const start = () => {
      this.state = "petted";
      this.standing = PET_STYLES[style].standing ?? false;
      this.scene = new PetScene(this.ctx, this, by, style, { stage });
    };
    if (stage && PET.sound) this.ctx.sfx.tone(560, 0.16, { type: "triangle", vol: 0.07, slideTo: 940 });
    // Up on a wall, out of her reach: it hops down to her first.
    if (this.pos.y + 0.45 - by.pos.y > by.rig.maxReach) {
      const dx = by.pos.x - this.pos.x;
      const dz = by.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      const x = this.pos.x + (dx / d) * 0.45;
      const z = this.pos.z + (dz / d) * 0.45;
      this.hopTo(new THREE.Vector3(x, this.ctx.physics.groundY(x, z, by.pos.y + 0.6), z), start);
    } else start();
  }

  /** Splashed with water or a snowball: a big cartoon shake-off. */
  drench() {
    if (this.state === "wet" || this.state === "hop") return;
    this.endScene();
    this.state = "wet";
    this.timer = 1.6;
    const s = this.ctx.sfx;
    s.tone(520, 0.12, { type: "triangle", vol: 0.08, slideTo: 380 });
    s.tone(420, 0.25, { type: "triangle", vol: 0.07, slideTo: 300, delay: 0.12 });
    for (let i = 0; i < 6; i++) s.noise(0.07, { vol: 0.06, freq: 1800, q: 0.8, delay: 0.3 + i * 0.09 });
  }

  // --- What petting needs from it (`Pettable`) ---

  spot(name: Spot, out: THREE.Vector3, normal?: THREE.Vector3) {
    const o = this.parts.spots[name];
    o.getWorldPosition(out);
    normal?.set(0, 1, 0).transformDirection(o.matrixWorld);
    return out;
  }

  face(yaw: number) {
    this.faceYaw = yaw;
  }

  press(strength: number) {
    this.dip.kick(7 * strength);
  }

  /** Take it out of the world (cats the dev panel brought in). */
  dispose() {
    this.endScene();
    const i = this.ctx.interactables.indexOf(this.item);
    if (i >= 0) this.ctx.interactables.splice(i, 1);
    this.root.removeFromParent();
    disposeTree(this.root);
  }

  private endScene() {
    this.scene?.stop();
    this.scene = null;
    this.faceYaw = null;
    this.standing = false;
  }

  /** Jump in an arc to `to` (down from a wall and back up), then `then`. */
  private hopTo(to: THREE.Vector3, then: () => void) {
    const d = this.pos.distanceTo(to);
    this.hop = { from: this.pos.clone(), to, t: 0, dur: THREE.MathUtils.clamp(0.32 + d * 0.14, 0.4, 0.75), then };
    this.state = "hop";
    if (Math.hypot(to.x - this.pos.x, to.z - this.pos.z) > 0.05)
      this.yaw = Math.atan2(to.x - this.pos.x, to.z - this.pos.z);
    this.ctx.sfx.tone(300, 0.12, { vol: 0.05, type: "triangle", slideTo: 520 });
  }

  update(dt: number, t: number) {
    this.rig.restore();
    this.lod();
    const player = this.ctx.playerPos;
    const toPlayer = Math.hypot(player.x - this.pos.x, player.z - this.pos.z);
    this.timer -= dt;

    if (this.hop) {
      const h = this.hop;
      h.t += dt;
      const u = Math.min(1, h.t / h.dur);
      this.pos.lerpVectors(h.from, h.to, u);
      this.pos.y += 4 * u * (1 - u) * (0.22 + Math.max(0, h.to.y - h.from.y) * 0.25);
      if (u >= 1) {
        this.hop = null;
        this.state = "sit";
        this.dip.kick(9);
        this.ctx.sfx.noise(0.07, { vol: 0.05, freq: 380, filter: "lowpass" });
        h.then();
      }
    } else if (this.state === "wet") {
      if (this.timer < 1.3 && Math.random() < dt * 30) {
        const a = Math.random() * Math.PI * 2;
        this.ctx.fx.sparkle.spawn(
          new THREE.Vector3(this.pos.x, this.pos.y + 0.22, this.pos.z),
          new THREE.Vector3(Math.cos(a) * 2, 1 + Math.random(), Math.sin(a) * 2),
          { life: 0.5, size: 0.035, grav: 8, color: "#9fdcff" },
        );
      }
      if (this.timer <= 0) this.toSit();
    } else if (this.state === "petted" && this.scene) {
      if (this.faceYaw !== null) this.yaw += wrapAngle(this.faceYaw - this.yaw) * (1 - Math.exp(-dt * 8));
      if (this.scene.done) {
        const again = this.scene.again;
        this.endScene();
        this.toSit();
        if (again) this.pet();
        // A wall cat goes back up to its spot.
        else if (
          this.home.perch &&
          this.pos.distanceTo(this.target.set(this.home.x, this.home.y ?? 0, this.home.z)) > 0.1
        ) {
          this.hopTo(this.target.clone(), () => {
            if (this.home.yaw !== undefined) this.yaw = this.home.yaw;
          });
        }
      }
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
          new THREE.Vector3(
            this.pos.x + Math.sin(this.yaw) * 0.2,
            this.pos.y + 0.3,
            this.pos.z + Math.cos(this.yaw) * 0.2,
          ),
          new THREE.Vector3(0.1, 0.35, 0),
          { life: 1.4, size: 0.04, color: "#ffffff" },
        );
      }
    } else if (this.home.perch) {
      // Wall cats just sit and watch the world go by.
      this.state = "sit";
      this.yaw = damp(
        this.yaw,
        Math.atan2(player.x - this.pos.x, player.z - this.pos.z) * (toPlayer < 4 ? 1 : 0),
        1,
        dt,
      );
    } else if (this.home.stay) {
      this.state = "sit";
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
    if (!this.home.perch && !this.hop)
      this.pos.y = damp(this.pos.y, this.ctx.physics.groundY(this.pos.x, this.pos.z, this.pos.y + 0.8), 12, dt);

    if (toPlayer < 3 && this.state !== "petted" && !this.home.nap) {
      this.meowT -= dt;
      if (this.meowT < 0) {
        this.ctx.sfx.meow();
        this.meowT = rand(6, 14);
      }
    }

    // Its own pose, then the petting clip over it, then the clip's channels become joints.
    this.pose(dt, t, speed);
    this.anim.update(dt, t);
    this.scene?.react(dt);
    this.solve(dt, t);
    this.scene?.aim();
  }

  private pose(dt: number, t: number, speed: number) {
    this.sit = damp(this.sit, speed > 0 || this.standing || this.hop ? 0 : 1, 6, dt);
    this.phase += speed * dt * 16;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    const P = this.parts.pose;
    const S = P.sit;
    this.body.rotation.x = S.pitch * this.sit;
    this.body.position.y = P.y - S.drop * this.sit + Math.abs(Math.sin(this.phase)) * 0.012;
    this.body.position.z = -S.back * this.sit;
    this.legs.forEach((leg, i) => {
      const s = Math.sin(this.phase + (i === 0 || i === 3 ? 0 : Math.PI)) * P.swing * (1 - this.sit);
      const front = i < 2;
      const side = i % 2 ? -1 : 1;
      leg.rotation.set(s + (front ? S.front : S.hind) * this.sit, 0, front ? 0 : side * S.splay * this.sit);
      leg.scale.set(1, mix(1, front ? S.frontLen : S.hindLen, this.sit), 1);
    });
    // The old petting: no clip, just a wobble.
    const petted = this.state === "petted" && !this.scene;
    this.head.position.set(P.head[0], P.head[1] + S.headShift[0] * this.sit, P.head[2] + S.headShift[1] * this.sit);
    this.head.rotation.x = S.head * this.sit + (petted ? Math.sin(t * 6) * 0.08 - 0.2 : 0);
    this.head.rotation.y = 0;
    this.head.rotation.z = petted ? Math.sin(t * 3) * 0.2 : Math.sin(t * 0.7) * 0.08;
    if (this.hop) {
      // Stretched out in the air: nose up on the way up, down on the way down.
      const u = this.hop.t / this.hop.dur;
      this.body.rotation.x = (u - 0.45) * 1.3;
      this.legs.forEach((leg, i) => (leg.rotation.x = i < 2 ? -0.9 + u * 0.5 : 0.9 - u * 0.5));
    }
    if (this.state === "wet") {
      // Shake from head to tail, faster and faster, then done.
      const k = Math.max(0, this.timer - 0.2);
      this.body.rotation.z = Math.sin(t * 40) * 0.35 * Math.min(1, k);
      this.head.rotation.z = Math.sin(t * 40 + 1) * 0.5 * Math.min(1, k);
      this.body.scale.set(1.12, 0.92, 1);
      return;
    }
    this.body.rotation.z = 0;
    if (this.home.nap && this.state !== "petted") {
      // Cozy cat loaf: plump belly down, front paws tucked neatly under its chin, hind legs folded
      // forward alongside the body, tail curled around its flank, slow breathing.
      const breath = Math.sin(t * 1.6);
      this.body.rotation.x = 0;
      const N = P.nap;
      this.body.position.set(0, N.y + breath * 0.004, 0);
      this.body.scale.set(N.scale[0] + breath * 0.025, N.scale[1] - breath * 0.015, N.scale[2]);
      // Front legs tucked gently forward & inward so white paws peek out beneath its chin, hind legs
      // tucked forward into the loaf so nothing sticks out behind.
      this.legs.forEach((leg, i) => {
        const [rx, roll, len] = i < 2 ? N.front : N.hind;
        leg.rotation.set(rx, 0, i % 2 ? roll : -roll);
        leg.scale.set(1, len, 1);
      });
      // Head resting low and tilted sweetly to the side.
      this.head.position.set(...N.head);
      this.head.rotation.set(N.headTurn[0] + breath * 0.03, N.headTurn[1], N.headTurn[2]);
      // Tail curled snugly around its side onto the cushion, tip twitching softly.
      this.tail.forEach((seg, i) => {
        seg.rotation.y = -N.tail.turn[i] + Math.sin(t * 0.85 - i * 0.5) * 0.025;
        seg.rotation.x = N.tail.pitch[i];
      });
      return;
    }
    this.body.scale.set(1, 1, 1);
    const wag = petted ? 3 : 1;
    this.tail.forEach((seg, i) => {
      const T = P.tail;
      seg.rotation.y = Math.sin(t * 2.2 * wag - i * 0.6) * 0.25 * wag - T.wrap * this.sit;
      seg.rotation.x = i === 0 ? mix(T.stand, T.sit, this.sit) : mix(T.bend, T.sitBend, this.sit);
    });
  }

  /** Turn the clip's channels (see the class comment) into joints. */
  private solve(dt: number, t: number) {
    const r = this.rig;
    const dip = this.dip.step(dt);
    if (Math.abs(dip) > 1e-3) {
      r.set("head.y", r.get("head.y") - 0.022 * dip);
      r.set("head.rx", r.get("head.rx") + 0.16 * dip);
      r.set("body.sy", r.get("body.sy") * (1 - 0.05 * dip));
    }

    const napping = !!this.home.nap && this.state !== "petted" && this.state !== "wet";
    const happy = clamp01(r.get("happy"));
    const asleep = napping && happy <= 0.7;
    const sleepEyes = this.parts.sleepEyes;
    this.happyEyes.visible = happy > 0.7;
    sleepEyes.visible = asleep && !this.happyEyes.visible;
    this.eyes.visible = !this.happyEyes.visible && !asleep;
    // Her notebook's sticker shows hidden parts too: make these too small to see.
    for (const g of [this.eyes, this.happyEyes, sleepEyes]) g.scale.x = g.visible ? 1 : 1e-4;
    if (happy > 0 && this.eyes.visible) r.set("eyes.sy", 1 - happy * 1.15);

    const ears = THREE.MathUtils.clamp(r.get("earsBack"), -1, 1);
    if (ears !== 0) {
      this.ears.forEach((_, i) => {
        r.set(`ear${i}.rx`, -0.75 * ears);
        r.set(`ear${i}.rz`, (i === 0 ? -1 : 1) * 0.4 * Math.max(0, ears));
      });
    }

    const flop = clamp01(r.get("flop"));
    const knead = clamp01(r.get("knead"));
    if (flop > 0) {
      // On its back, belly a little toward +X (where she squats), paws in the air.
      r.set("body.rz", r.get("body.rz") + 2.6 * flop);
      r.set("body.rx", mix(r.get("body.rx"), 0, flop));
      const F = this.parts.pose.flop;
      r.set("body.y", mix(r.get("body.y"), F.y, flop));
      r.set("head.rz", r.get("head.rz") + F.head * flop);
      r.set("head.y", r.get("head.y") - F.headUp * flop);
      r.set("head.rx", mix(r.get("head.rx"), 0.15, flop));
      this.legs.forEach((_, i) => {
        const kick = Math.sin(t * 9 + i * 1.9) * 0.4 * knead;
        r.set(`leg${i}.rx`, mix(r.get(`leg${i}.rx`), (i < 2 ? -F.leg : F.leg) + kick, flop));
        r.set(`leg${i}.sy`, mix(r.get(`leg${i}.sy`), 1, flop));
        r.set(`leg${i}.rz`, mix(r.get(`leg${i}.rz`), 0, flop));
      });
      r.set("tail0.rx", mix(r.get("tail0.rx"), 0.15, flop));
    } else if (knead > 0) {
      // Making biscuits: front paws lift in turn.
      r.set("leg0.rx", r.get("leg0.rx") - Math.max(0, Math.sin(t * 7)) * 0.5 * knead);
      r.set("leg1.rx", r.get("leg1.rx") - Math.max(0, Math.sin(t * 7 + Math.PI)) * 0.5 * knead);
    }

    const up = clamp01(r.get("tailUp")) * (1 - flop);
    if (up > 0) {
      // Straight up with a curl at the tip (a happy cat), and a quiver.
      this.tail.forEach((_, i) => {
        const want = i === 0 ? 1.3 - r.get("body.rx") : i === 4 ? 0.6 : i === 3 ? 0.3 : 0.05;
        r.set(`tail${i}.rx`, mix(r.get(`tail${i}.rx`), want, up));
        r.set(`tail${i}.ry`, mix(r.get(`tail${i}.ry`), Math.sin(t * 34 + i) * 0.03 * i, up));
      });
    }

    const purr = clamp01(r.get("purr"));
    if (purr > 0) r.set("body.sx", r.get("body.sx") * (1 + Math.sin(t * 52) * 0.014 * purr));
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
  /** What it says now and then: pigeons coo (the default), crows caw. */
  voice?: "coo" | "caw" | null;
}

export const PIGEON: BirdStyle = {
  body: "#8d96a8",
  head: "#5f6679",
  neck: "#6fa38c",
  beak: "#e8c39e",
  legs: "#e98b8b",
  scale: 1,
  tall: false,
};
export const EGRET: BirdStyle = {
  body: "#fbfbf8",
  head: "#ffffff",
  neck: "#ffffff",
  beak: "#f2c230",
  legs: "#3a3632",
  scale: 1.6,
  tall: true,
};
/** Crows: glossy black and a bit bigger than pigeons (Jiji's field until the scarecrow is up). */
export const CROW: BirdStyle = {
  body: "#34353f",
  head: "#26272f",
  neck: "#3d3f4c",
  beak: "#4a4a52",
  legs: "#4a4448",
  scale: 1.45,
  tall: false,
  voice: "caw",
};
export const GULL: BirdStyle = {
  body: "#f4f6f8",
  head: "#ffffff",
  neck: "#ffffff",
  beak: "#f2b630",
  legs: "#f0a050",
  scale: 1.3,
  tall: false,
};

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
    part(this.head, geo.cone(0.012, st.tall ? 0.09 : 0.04, 6), mat(st.beak), 0, 0.015, st.tall ? 0.1 : 0.075, {
      rx: Math.PI / 2,
    });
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

/**
 * A flock shares one build recipe. Draw each matching part across the flock in one call,
 * keeping the original rigs for animation and individual photo subjects.
 */
class PigeonInstances {
  private parts: { mesh: THREE.InstancedMesh; sources: THREE.Mesh[] }[] = [];
  private photographing = false;

  constructor(
    private ctx: GameCtx,
    private birds: Pigeon[],
    style: BirdStyle,
  ) {
    for (const bird of birds) {
      // Detached rigs calculate their matrices in the same space as the batches under scene.
      bird.root.removeFromParent();
      let slot = 0;
      bird.root.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        if (!this.parts[slot]) {
          const mesh = new THREE.InstancedMesh(o.geometry, o.material, birds.length);
          mesh.castShadow = o.castShadow;
          mesh.receiveShadow = o.receiveShadow;
          mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          ctx.scene.add(mesh);
          this.parts.push({ mesh, sources: [] });
        }
        const batch = this.parts[slot++];
        // Each rig builds its own merged eyes and legs. Share those buffers so scene
        // disposal reaches them even when the photo rigs are detached.
        o.geometry = batch.mesh.geometry;
        batch.sources.push(o);
      });
    }
    // Egrets spread far enough apart that the flock sphere can fill an empty view.
    // Test the original parts so both the camera and the sun can skip the whole draw.
    if (style === EGRET) {
      for (const { mesh, sources } of this.parts) {
        mesh.intersectsFrustum = (frustum) => {
          for (const source of sources) if (source.intersectsFrustum(frustum)) return true;
          return false;
        };
      }
    }
    this.sync();
  }

  sync() {
    // Instancing rounds the world transform before projection. Use the original draw path
    // throughout eye and selfie mode so even close-up ink matches the unbatched picture.
    if (this.photographing !== this.ctx.firstPerson) {
      this.photographing = this.ctx.firstPerson;
      for (const { mesh } of this.parts) mesh.visible = !this.photographing;
      for (const bird of this.birds) {
        if (this.photographing) this.ctx.scene.add(bird.root);
        else bird.root.removeFromParent();
      }
    }
    if (this.photographing) return;
    for (const bird of this.birds) bird.root.updateMatrixWorld();
    for (const { mesh, sources } of this.parts) {
      for (let i = 0; i < sources.length; i++) mesh.setMatrixAt(i, sources[i].matrixWorld);
      mesh.instanceMatrix.needsUpdate = true;
      // Three uses the center for sorting even when we cull against individual parts.
      mesh.computeBoundingSphere();
    }
  }
}

/** A flock of pigeons that pecks around and bursts into the air when you run at it. */
export class PigeonFlock {
  private birds: Pigeon[] = [];
  private instances?: PigeonInstances;
  /** Each bird's model (photo subjects). */
  get roots(): readonly THREE.Object3D[] {
    return this.birds.map((b) => b.root);
  }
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
    if (count > 1 && (style === PIGEON || style === EGRET || style === CROW))
      this.instances = new PigeonInstances(ctx, this.birds, style);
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

  /** They all take off, fly away over `away` (a direction) and don't come back. */
  leave(away = new THREE.Vector3(0, 0, -1)) {
    this.away = away.clone().setY(0).normalize();
    this.scareAt = this.center.clone();
  }
  private away: THREE.Vector3 | null = null;
  /** Gone for good (`leave`), and out of sight. */
  get gone() {
    return this.away !== null && this.birds.every((b) => b.state !== "ground" && b.pos.y > 14);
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

      if (this.away && b.state !== "fly") {
        b.state = "fly";
        b.vel.set(this.away.x * 3 + rand(-1, 1), rand(4, 6), this.away.z * 3 + rand(-1, 1));
        scared = true;
      }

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
      } else if (b.state === "fly" && this.away) {
        // Off over the fields, climbing, never to land again.
        b.vel.x = damp(b.vel.x, this.away.x * 5, 1, dt);
        b.vel.z = damp(b.vel.z, this.away.z * 5, 1, dt);
        b.vel.y = damp(b.vel.y, 1.6, 1, dt);
        b.yaw = Math.atan2(b.vel.x, b.vel.z);
        b.pos.addScaledVector(b.vel, dt);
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

    this.instances?.sync();
    if (scared && this.flapCooldown <= 0) {
      this.ctx.sfx.flap();
      this.flapCooldown = 0.4;
    }
    if (Math.random() < dt * 0.15) {
      const near = this.birds.some((b) => b.state === "ground" && b.pos.distanceTo(p) < 6);
      const voice = this.style.voice ?? (this.style.tall ? null : "coo");
      if (near && voice) this.ctx.sfx[voice]();
    }
  }
}

/** Butterflies fluttering around a spot. Pure decoration. */
export class Butterflies {
  private items: { root: THREE.Group; wings: THREE.Mesh[]; home: THREE.Vector3; seed: number }[] = [];
  /** Each butterfly (photo subjects). */
  get roots(): readonly THREE.Object3D[] {
    return this.items.map((b) => b.root);
  }

  constructor(ctx: GameCtx, homes: THREE.Vector3[]) {
    const wingGeo = new THREE.CircleGeometry(0.07, 10);
    wingGeo.translate(0.06, 0, 0);
    const cols = ["#ffd166", "#ffffff", "#ff9fc0", "#9fd3ff"];
    homes.forEach((home, hi) => {
      for (let i = 0; i < 3; i++) {
        const root = new THREE.Group();
        const m = new THREE.MeshStandardMaterial({
          color: cols[(hi + i) % cols.length],
          side: THREE.DoubleSide,
          roughness: 0.8,
        });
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
