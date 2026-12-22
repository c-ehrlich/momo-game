import * as THREE from "three";
import type { GameCtx } from "../../../context";
import type { Sfx } from "../../../../engine/audio";
import { Player, type Direction } from "../../../player";
import type { Avatar } from "../../../avatar";
import { canvasTexture } from "../bits";
import { drawBubble } from "../../../people";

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
 * them (straight there, at a walk), `face` turns them on the spot, `free` lets them stand, and
 * `followLeader` makes them walk (and jump) after another `Player`.
 */
export class Npc {
  readonly player: Player;
  private dir: Direction | null = null;
  private arrive: (() => void) | null = null;
  private leader: {
    target: Player;
    slot: [number, number];
    onStep?: (p: Player) => void;
    stuck: number;
    wasAir: boolean;
    jumpAt: number | null;
    mv: THREE.Vector2;
  } | null = null;
  private tick: (dt: number, t: number) => void;
  private bubble: Bubble | null = null;
  /** The bubble over their head now: its icons, joined by commas (null: none). */
  saying: string | null = null;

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
      const f = this.leader;
      if (f) {
        this.stepFollow(f, dt, t, bounds);
        f.onStep?.(p);
      } else {
        p.speedScale = 1;
        p.update(dt, ZERO, false, false, 0, bounds);
      }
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

  private stepFollow(f: NonNullable<Npc["leader"]>, dt: number, t: number, bounds: (p: THREE.Vector3) => void) {
    const p = this.player;
    const lead = f.target;
    const [sx, sz] = f.slot;
    const fx = Math.sin(lead.yaw);
    const fz = Math.cos(lead.yaw);
    const tx = lead.pos.x + fz * sx + fx * sz;
    const tz = lead.pos.z - fx * sx + fz * sz;
    const dx = tx - p.pos.x;
    const dz = tz - p.pos.z;
    const d = Math.hypot(dx, dz);
    // Way behind or on another level: hop neatly right behind the leader.
    if (d > 11 || Math.abs(lead.pos.y - p.pos.y) > 3.5) {
      const bx = lead.pos.x - fx * 1.05;
      const bz = lead.pos.z - fz * 1.05;
      p.teleport(bx, this.ctx.physics.groundY(bx, bz, lead.pos.y + 2), bz);
      f.stuck = 0;
      return;
    }
    const mag = THREE.MathUtils.clamp((d - 0.35) / 1.1, 0, 1);
    p.speedScale = d > 2.6 ? 1.35 : 1;
    if (mag > 0) f.mv.set((dx / d) * mag, (-dz / d) * mag);
    else f.mv.set(0, 0);
    // Snagged behind a fence post or doorframe: hop behind the leader so she never has to backtrack.
    f.stuck = d > 2.2 && Math.hypot(p.vel.x, p.vel.z) < 0.35 ? f.stuck + dt : 0;
    if (f.stuck > 1.2) {
      const bx = lead.pos.x - fx * 1.05;
      const bz = lead.pos.z - fz * 1.05;
      p.teleport(bx, this.ctx.physics.groundY(bx, bz, lead.pos.y + 2), bz);
      f.stuck = 0;
      return;
    }
    if (!lead.grounded && !f.wasAir && lead.vel.y > 3) f.jumpAt = t + 0.09;
    f.wasAir = !lead.grounded;
    const jump = f.jumpAt !== null && t >= f.jumpAt;
    if (jump) f.jumpAt = null;
    p.update(dt, f.mv, jump, jump || p.vel.y > 0, 0, bounds);
    if (mag === 0) {
      const look = Math.atan2(lead.pos.x - p.pos.x, lead.pos.z - p.pos.z);
      p.yaw += wrap(look - p.yaw) * (1 - Math.exp(-3.5 * dt));
    }
  }

  get pos() {
    return this.player.pos;
  }

  /** Follow `leader` (or pass `null` to stop following). */
  followLeader(leader: Player | null, opts: { slot?: [number, number]; onStep?: (p: Player) => void } = {}) {
    if (!leader) {
      this.leader = null;
      this.player.speedScale = 1;
      return;
    }
    this.free();
    this.leader = {
      target: leader,
      slot: opts.slot ?? [-0.95, -0.55],
      onStep: opts.onStep,
      stuck: 0,
      wasAir: !leader.grounded,
      jumpAt: null,
      mv: new THREE.Vector2(),
    };
  }

  get following() {
    return this.leader !== null;
  }

  /** Walk to `pos` and turn to `yaw`. Resolves on arrival (a later order replaces this one, which then never resolves). */
  walkTo(pos: THREE.Vector3, yaw: number) {
    this.leader = null;
    this.dir = { pos: pos.clone(), yaw };
    this.player.direct(this.dir);
    return new Promise<void>((done) => (this.arrive = done));
  }

  /** Turn on the spot to `yaw`. */
  face(yaw: number) {
    this.leader = null;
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
    this.leader = null;
    this.dir = null;
    this.arrive = null;
    this.player.direct(null);
  }

  /** A picture bubble over their head for `seconds` (pass `Infinity` to keep it up until replaced or `quiet()`). */
  say(icons: string[], seconds = 1.8) {
    this.bubble?.dispose();
    this.bubble = new Bubble(this.ctx, icons);
    this.bubble.follow(this.player.visualPos, this.player.avatar.height + 0.42);
    const b = this.bubble;
    this.bubble.life = seconds;
    this.saying = icons.join(",");
    this.bubble.onGone = () => {
      if (this.bubble !== b) return;
      this.bubble = null;
      this.saying = null;
    };
  }

  /** Dismiss the current speech bubble. */
  quiet() {
    this.bubble?.dispose();
    this.bubble = null;
    this.saying = null;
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
      drawBubble(g, W, H);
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
