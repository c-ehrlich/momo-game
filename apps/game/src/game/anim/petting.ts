import * as THREE from "three";
import { Playhead, type ClipEvent } from "../../engine/anim/clip";
import type { Animator, Layer } from "../../engine/anim/animator";
import type { Rig } from "../../engine/anim/rig";
import { rand } from "../../engine/kit";
import type { GameCtx } from "../context";
import type { Direction, Player } from "../player";
import type { Side } from "./avatarRig";
import { PET_ORDER, PET_STYLES, petClips, type PetStyleId, type Spot } from "./petClips";

/** What an animal needs to be petted with these animations. */
export interface Pettable {
  /** Its feet. */
  readonly pos: THREE.Vector3;
  readonly rig: Rig;
  readonly anim: Animator;
  /** A place on its body, in the world, and which way is "off the fur" there. */
  spot(name: Spot, out: THREE.Vector3, normal?: THREE.Vector3): THREE.Vector3;
  /** Turn this way (eased). */
  face(yaw: number): void;
  /** A hand landed: dip and bounce back. */
  press(strength: number): void;
}

/** How petting plays, for every style. The dev panel's Anim tab edits these live. */
export const PET = {
  /** Which style the game uses: one of them, "auto" (a different one each time) or "classic" (the old hearts only). */
  style: "auto" as PetStyleId | "auto" | "classic",
  /** Rounds of the loop per press of the button. More presses add rounds. */
  loops: 2,
  maxLoops: 4,
  speed: 1,
  /** The animal plays its half. */
  react: true,
  /** Springy bits: the dip under her hand, ears folding as it passes. */
  springs: true,
  /** Hearts and sounds on the beats of the animation. */
  hearts: true,
  sound: true,
  /** The camera comes round to the side and closer. */
  camera: true,
  /** How close it comes, and how low it looks (both times the usual). Each style has its own angle. */
  camZoom: 0.5,
  camHeight: 0.55,
  /**
   * She stands with the animal this far (radians) to the side of straight ahead, on the side of
   * the hand that pets. Heads are big and arms short: straight ahead, her own face would be in the way.
   */
  aside: 0.75,
  /** Gap between her palm and the fur, meters (Momo-sized). */
  palm: 0.035,
  /** Extra distance she keeps, meters. */
  dist: 0,
};

/** The style to use the `n`th time an animal is petted. */
export function pickPetStyle(n: number): PetStyleId | "classic" {
  return PET.style === "auto" ? PET_ORDER[n % PET_ORDER.length] : PET.style;
}

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const n = new THREE.Vector3();
const n2 = new THREE.Vector3();
const hand = new THREE.Vector3();

/**
 * One go at petting: she steps to where her hand can reach, both play their halves of the style on
 * one playhead, and the events of the clips become hearts and sounds. The animal calls `react()`
 * and `aim()` every frame; when `done` it carries on with its day.
 */
export class PetScene {
  done = false;
  /** She pressed the button again during the outro: go again when this one ends. */
  again = false;
  readonly head: Playhead;
  /** The hand that pets, and its sign (right = 1): everything sideways is mirrored for the left. */
  private side: Side;
  private s: number;
  /** There is room for the camera where the style wants it. */
  private open: boolean;
  private actor: Layer;
  private partner: Layer | null = null;
  private slot = new THREE.Vector3();
  private yaw = 0;
  private dir: Direction = { yaw: 0, cancel: () => this.stop() };
  private size: number;
  private contact = 0;

  constructor(
    private ctx: GameCtx,
    private pet: Pettable,
    readonly player: Player,
    readonly styleId: PetStyleId,
    /** `stage: false` = no camera move and no sound (the dev panel's side-by-side copies). */
    private o: { stage?: boolean; loops?: number } = {},
  ) {
    const style = PET_STYLES[styleId];
    const clips = petClips(styleId);
    this.size = player.avatar.height / 1.1;
    // She uses the hand on the camera's side, so it can be seen: unless a wall is where the camera
    // would then go, or her right hand is full.
    const toward = Math.atan2(pet.pos.x - player.pos.x, pet.pos.z - player.pos.z);
    const cam = ctx.camPos;
    const camOnRight = (cam.x - player.pos.x) * -Math.cos(toward) + (cam.z - player.pos.z) * Math.sin(toward) > 0;
    const sides = player.hand.current.kind !== "none" ? [-1] : camOnRight ? [1, -1] : [-1, 1];
    this.s = sides.find((c) => this.clear(toward + c * (PET.aside - style.params.cam))) ?? 0;
    this.open = this.s !== 0;
    if (!this.open) this.s = sides[0];
    this.side = this.s > 0 ? "R" : "L";
    pet.face(toward + Math.PI + this.s * style.params.turn);
    this.head = new Playhead(clips.actor.length, clips.actor.loop, (o.loops ?? PET.loops) - 1);
    this.head.rate = PET.speed;
    const onEvent = (e: ClipEvent) => this.event(e);
    this.actor = player.anim.play(clips.actor, {
      playhead: this.head,
      mirror: this.side === "L",
      onEvent,
      fadeIn: 0.12,
      fadeOut: 0.25,
    });
    if (PET.react)
      this.partner = pet.anim.play(clips.partner, { playhead: this.head, onEvent, fadeIn: 0.15, fadeOut: 0.35 });
    this.place();
    player.direct(this.dir);
    this.aim();
    this.camera();
  }

  /** One more round (she pressed again). */
  more() {
    if (this.head.section === "outro") this.again = true;
    else this.head.loops = Math.min(this.head.loops + 1, PET.maxLoops - 1);
  }

  /**
   * Where she should stand: an arm's reach from the middle of the style's path, on her side of it,
   * turned so it is `PET.aside` to the side of her petting hand.
   */
  private place() {
    const style = PET_STYLES[this.styleId];
    const p = this.player;
    this.pathPoint(0.5, a);
    const dx = p.pos.x - a.x;
    const dz = p.pos.z - a.z;
    const d = Math.hypot(dx, dz) || 1;
    const off =
      p.rig.standOff(a.y + PET.palm * this.size - p.pos.y, PET.aside, style.stand.bend, style.stand.crouch) +
      PET.dist +
      (style.stand.gap ?? 0) * this.size;
    this.slot.set(a.x + (dx / d) * off, p.pos.y, a.z + (dz / d) * off);
    this.yaw = Math.atan2(-dx, -dz) + this.s * PET.aside;
    this.dir.pos = this.slot;
    this.dir.yaw = this.yaw;
  }

  /** A point `u` (0..1) along the style's spots, and the direction off the fur there. */
  private pathPoint(u: number, out: THREE.Vector3, normal?: THREE.Vector3) {
    const path = PET_STYLES[this.styleId].path;
    const x = THREE.MathUtils.clamp(u, 0, 1) * (path.length - 1);
    const i = Math.min(path.length - 2, Math.floor(x));
    if (path.length === 1) return this.pet.spot(path[0], out, normal);
    this.pet.spot(path[i], out, normal);
    this.pet.spot(path[i + 1], b, normal ? n2 : undefined);
    if (normal) normal.lerp(n2, x - i).normalize();
    return out.lerp(b, x - i);
  }

  /** Before the animal's solvers: things that follow her hand. */
  react(dt: number) {
    if (this.done) return;
    const rig = this.player.rig;
    const lift = rig.get("hand.lift");
    const reach = rig.get(this.side === "R" ? "reachR" : "reachL");
    // 1 while her hand is on the fur.
    const on = reach > 0.9 && lift < 0.015 ? 1 : 0;
    this.contact += (on - this.contact) * (1 - Math.exp(-dt * 14));
    if (PET.springs && PET.react && PET_STYLES[this.styleId].path[0] === "headTop") {
      // Ears fold while the hand is on the head, and come back up as it moves on down the back.
      const onHead = this.contact * (1 - THREE.MathUtils.smoothstep(rig.get("hand.along"), 0.15, 0.5));
      this.pet.rig.set("earsBack", Math.max(this.pet.rig.get("earsBack"), onHead));
    }
  }

  /** After the animal is posed: where her hand and eyes go next frame. */
  aim() {
    if (this.done) return;
    const p = this.player;
    const rig = p.rig;
    // Until her hand lands she may still shuffle (the animal turns under it); then she stays put.
    if (this.head.section === "intro") this.place();
    this.pathPoint(rig.get("hand.along"), a, n);
    const t = rig.reach[this.side].target;
    t.copy(a).addScaledVector(n, (PET.palm + rig.get("hand.lift")) * this.size);
    // Sideways = across the way she faces.
    const side = rig.get("hand.side") * this.size;
    t.x += Math.cos(p.yaw) * -side;
    t.z += Math.sin(p.yaw) * side;
    this.pet.spot("face", rig.lookAt);
    if (this.actor.finished) this.end();
  }

  private event(e: ClipEvent) {
    const sfx = this.ctx.sfx;
    const quiet = !PET.sound || this.o.stage === false;
    switch (e.name) {
      case "pat":
      case "touch": {
        const soft = e.name === "touch";
        if (PET.springs) this.pet.press(soft ? 0.45 : 1);
        if (PET.hearts) this.hearts(1, this.player.rig.hand(this.side, hand));
        if (!quiet) {
          sfx.noise(0.06, { vol: soft ? 0.03 : 0.06, freq: 420, filter: "lowpass" });
          if (!soft) sfx.tone(520 + Math.random() * 60, 0.05, { vol: 0.025, type: "triangle", slideTo: 700 });
        }
        break;
      }
      case "heart":
        if (PET.hearts) this.hearts(1, this.pet.spot("face", hand));
        break;
      case "burst":
        if (PET.hearts) this.hearts(4, this.pet.spot("face", hand), 0.9);
        if (!quiet) sfx.twinkle(2);
        break;
      case "purr": {
        // Purring swells with the stroke.
        if (quiet) break;
        const beats = Math.max(2, Math.round((e.value / PET.speed) * 9));
        for (let i = 0; i < beats; i++)
          sfx.noise(0.09, {
            vol: 0.05 + 0.05 * Math.sin((i / beats) * Math.PI),
            freq: 150,
            filter: "lowpass",
            delay: i * 0.11,
          });
        break;
      }
      case "meow":
        if (!quiet) sfx.meow();
        break;
      case "chirp":
        // Mrrp?
        if (!quiet) sfx.tone(560, 0.16, { type: "triangle", vol: 0.07, slideTo: 940 });
        break;
      case "flop":
        if (!quiet) sfx.noise(0.12, { vol: 0.08, freq: 300, filter: "lowpass" });
        this.pet.spot("back", hand);
        for (let i = 0; i < 4; i++) {
          const ang = Math.random() * Math.PI * 2;
          this.ctx.fx.dust.spawn(
            new THREE.Vector3(hand.x, this.pet.pos.y + 0.04, hand.z),
            new THREE.Vector3(Math.cos(ang) * 0.7, 0.4, Math.sin(ang) * 0.7),
            { life: 0.4, size: 0.04, drag: 4, color: "#f3eadb" },
          );
        }
        break;
      case "bounce":
        this.player.bounce(e.value);
        break;
    }
  }

  private hearts(count: number, at: THREE.Vector3, spread = 0.25) {
    for (let i = 0; i < count; i++) {
      this.ctx.fx.hearts.spawn(
        new THREE.Vector3(at.x + rand(-0.06, 0.06), at.y + 0.08, at.z + rand(-0.06, 0.06)),
        new THREE.Vector3(rand(-spread, spread), rand(0.7, 1.1), rand(-spread, spread)),
        { life: 1.1, size: count > 1 ? 0.1 : 0.12, color: i % 2 ? "#ffa3bd" : "#ff7a9c" },
      );
    }
  }

  /** Where the style wants the camera (the direction from the two of them to it). */
  get camYaw() {
    return this.yaw - this.s * PET_STYLES[this.styleId].params.cam;
  }

  private camera() {
    if (!PET.camera || this.o.stage === false) return;
    // Boxed in by walls: it stays where it is and only comes a little closer.
    if (this.open) this.ctx.stageCamera?.({ yaw: this.camYaw, zoom: PET.camZoom, height: PET.camHeight });
    else this.ctx.stageCamera?.({ zoom: (1 + PET.camZoom) / 2 });
  }

  /** Nothing solid between the two of them and a camera in direction `yaw`. */
  private clear(yaw: number) {
    const p = this.player.pos;
    a.copy(p).add(this.pet.pos).multiplyScalar(0.5);
    a.y = p.y + 0.55 * this.size;
    b.set(Math.sin(yaw) * 0.95, 0.3, Math.cos(yaw) * 0.95);
    return this.ctx.physics.castStatic(a, b, 5 * this.size ** 0.6 * PET.camZoom) === null;
  }

  /** Stop right away (she walked off, or the animal got splashed). */
  stop() {
    if (this.done) return;
    this.actor.stop(0.2);
    this.partner?.stop(0.25);
    this.end();
  }

  private end() {
    if (this.done) return;
    this.done = true;
    this.player.direct(null);
    if (this.o.stage !== false) this.ctx.stageCamera?.(null);
  }
}
