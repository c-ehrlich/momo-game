import * as THREE from "three";
import type { GameCtx } from "../../../context";
import type { Sfx } from "../../../../engine/audio";
import { Player, type Direction } from "../../../player";
import type { Avatar } from "../../../avatar";
import { canvasTexture } from "../bits";

/**
 * Small tools for scripted moments in the field: waiting in game time (so nothing fires after she
 * leaves the level), characters that walk where a script sends them, and picture speech bubbles
 * that follow someone around.
 */

/** Waits run on the world's updaters: when the world is torn down they simply never resolve. */
export class Flow {
  private waits: { left: number; pred?: () => boolean; done: () => void }[] = [];

  constructor(ctx: GameCtx) {
    ctx.updaters.push((dt) => {
      for (let i = this.waits.length - 1; i >= 0; i--) {
        const w = this.waits[i];
        w.left -= dt;
        if (w.pred ? w.pred() || w.left <= 0 : w.left <= 0) {
          this.waits.splice(i, 1);
          w.done();
        }
      }
    });
  }

  /** `seconds` of game time. */
  sleep(seconds: number) {
    return new Promise<void>((done) => this.waits.push({ left: seconds, done }));
  }

  /** Until `pred()` holds (checked every frame), or `timeout` seconds pass. */
  until(pred: () => boolean, timeout = 30) {
    return new Promise<void>((done) => this.waits.push({ left: timeout, pred, done }));
  }
}

/** Footsteps and sighs of characters the script moves would just be noise. */
export const SILENT = new Proxy({}, { get: () => () => {} }) as unknown as Sfx;
const ZERO = new THREE.Vector2();

/**
 * Someone the field's scripts move around: a `Player` with nobody on the controls. `walkTo` sends
 * them (straight there, at a walk), `face` turns them on the spot, `free` lets them stand.
 */
export class Npc {
  readonly player: Player;
  private dir: Direction | null = null;
  private arrive: (() => void) | null = null;
  private tick: (dt: number, t: number) => void;
  private bubble: Bubble | null = null;

  constructor(
    private ctx: GameCtx,
    avatar: Avatar,
    at: THREE.Vector3,
    yaw: number,
    bounds: (p: THREE.Vector3) => void,
  ) {
    // Characters made while the world builds must not be baked into the static scenery.
    avatar.root.userData.dynamic = true;
    this.player = new Player(ctx.physics, ctx.scene, avatar, at, ctx.fx, SILENT, () => "grass");
    this.player.yaw = yaw;
    this.tick = (dt, t) => {
      const p = this.player;
      p.update(dt, ZERO, false, false, 0, bounds);
      p.animate(dt, t);
      const d = this.dir;
      if (d && this.arrive) {
        const far = d.pos ? Math.hypot(d.pos.x - p.pos.x, d.pos.z - p.pos.z) : 0;
        const turn = Math.abs(wrap(d.yaw - p.yaw));
        if (far < 0.08 && turn < 0.15) {
          const a = this.arrive;
          this.arrive = null;
          a();
        }
      }
      this.bubble?.follow(p.visualPos, p.avatar.height + 0.42);
    };
    ctx.updaters.push(this.tick);
  }

  get pos() {
    return this.player.pos;
  }

  /** Walk to `pos` and turn to `yaw`. Resolves on arrival (a later order replaces this one, which then never resolves). */
  walkTo(pos: THREE.Vector3, yaw: number) {
    this.dir = { pos: pos.clone(), yaw };
    this.player.direct(this.dir);
    return new Promise<void>((done) => (this.arrive = done));
  }

  /** Turn on the spot to `yaw`. */
  face(yaw: number) {
    this.dir = { yaw };
    this.player.direct(this.dir);
    return new Promise<void>((done) => (this.arrive = done));
  }

  /** Turn toward a point. */
  faceTo(p: THREE.Vector3) {
    return this.face(Math.atan2(p.x - this.pos.x, p.z - this.pos.z));
  }

  /** Stop directing: they stand where they are. */
  free() {
    this.dir = null;
    this.arrive = null;
    this.player.direct(null);
  }

  /** A picture bubble over their head for `seconds`. */
  say(icons: string[], seconds = 1.8) {
    this.bubble?.dispose();
    this.bubble = new Bubble(this.ctx, icons);
    this.bubble.follow(this.player.visualPos, this.player.avatar.height + 0.42);
    const b = this.bubble;
    this.bubble.life = seconds;
    this.bubble.onGone = () => {
      if (this.bubble === b) this.bubble = null;
    };
  }

  /** Take them out of the world. */
  dispose() {
    this.bubble?.dispose();
    const i = this.ctx.updaters.indexOf(this.tick);
    if (i >= 0) this.ctx.updaters.splice(i, 1);
    this.player.dispose();
  }
}

const wrap = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

/** A picture speech bubble that pops in, follows someone's head, and pops out after `life` seconds. */
export class Bubble {
  readonly sprite: THREE.Sprite;
  life = 2;
  onGone: (() => void) | null = null;
  private age = 0;
  private tick: (dt: number, t: number) => void;
  private w: number;

  constructor(
    private ctx: GameCtx,
    icons: string[],
  ) {
    const W = 140 + icons.length * 110;
    const H = 256;
    const tex = canvasTexture(W, H, (g) => {
      g.fillStyle = "#fffaf0";
      g.strokeStyle = "#4a3b36";
      g.lineWidth = 10;
      g.beginPath();
      g.roundRect(14, 14, W - 28, H - 70, 60);
      g.moveTo(W / 2 - 26, H - 58);
      g.lineTo(W / 2, H - 16);
      g.lineTo(W / 2 + 26, H - 58);
      g.fill();
      g.stroke();
      g.fillRect(W / 2 - 22, H - 66, 44, 14);
      g.font = `110px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      icons.forEach((ic, i) => g.fillText(ic, W / 2 + (i - (icons.length - 1) / 2) * 120, (H - 56) / 2 + 12));
    });
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, alphaTest: 0.5 }));
    this.w = W / H;
    this.sprite.scale.set(0.001, 0.001, 1);
    this.sprite.userData.dynamic = true;
    ctx.scene.add(this.sprite);
    this.tick = (dt, t) => {
      this.age += dt;
      // Pop in with an overshoot, bob, shrink away at the end.
      const k =
        this.age < 0.25 ? overshoot(this.age / 0.25) : this.age > this.life ? 1 - (this.age - this.life) / 0.2 : 1;
      if (k <= 0) return this.dispose();
      const s = 0.62 * k;
      this.sprite.scale.set(s * this.w, s, 1);
      this.sprite.position.y += Math.sin(t * 3) * 0.002;
    };
    ctx.updaters.push(this.tick);
  }

  follow(p: THREE.Vector3, up: number) {
    this.sprite.position.set(p.x, p.y + up, p.z);
  }

  dispose() {
    const i = this.ctx.updaters.indexOf(this.tick);
    if (i >= 0) this.ctx.updaters.splice(i, 1);
    this.sprite.removeFromParent();
    (this.sprite.material as THREE.SpriteMaterial).map?.dispose();
    this.sprite.material.dispose();
    this.onGone?.();
    this.onGone = null;
  }
}

function overshoot(u: number) {
  const s = 2.2;
  const x = u - 1;
  return 1 + x * x * ((s + 1) * x + s);
}

/**
 * Walks her (whoever the controls drive) to a spot for a scripted moment and keeps her there until
 * `release()`. A firm push on the stick walks her off: `canceled` turns true and `onCancel` runs.
 */
export class Hold {
  canceled = false;
  readonly dir: Direction;

  constructor(
    readonly player: Player,
    pos: THREE.Vector3,
    yaw: number,
    onCancel?: () => void,
  ) {
    this.dir = {
      pos: pos.clone(),
      yaw,
      cancel: () => {
        this.canceled = true;
        onCancel?.();
      },
    };
    player.direct(this.dir);
  }

  /** She's on her mark (or walked off). */
  get there() {
    const p = this.player;
    const to = this.dir.pos!;
    return (
      this.canceled || (Math.hypot(to.x - p.pos.x, to.z - p.pos.z) < 0.07 && Math.abs(wrap(this.dir.yaw - p.yaw)) < 0.2)
    );
  }

  release() {
    if (!this.canceled && this.player.directed) this.player.direct(null);
    this.canceled = true;
  }
}

/** Where to stand to reach `target` with the right hand: `dist` away from it on her side, turned so the hand is in front of it. */
export function reachSpot(from: THREE.Vector3, target: THREE.Vector3, dist: number, aside = 0.45) {
  const dx = from.x - target.x;
  const dz = from.z - target.z;
  const d = Math.hypot(dx, dz) || 1;
  const pos = new THREE.Vector3(target.x + (dx / d) * dist, from.y, target.z + (dz / d) * dist);
  return { pos, yaw: Math.atan2(-dx, -dz) + aside };
}
