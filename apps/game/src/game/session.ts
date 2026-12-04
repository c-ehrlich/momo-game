import * as THREE from "three";
import { Physics } from "../engine/physics";
import { Instancer, bakeStatic, disposeTree } from "../engine/kit";
import type { Sfx } from "../engine/audio";
import type { Hud } from "../ui/hud";
import type { Fx, GameCtx, GiftInfo, Interactable, Progress } from "./context";
import { Player } from "./player";
import type { AvatarConfig } from "./avatar";
import { Cat, PigeonFlock, Butterflies } from "./critters";
import { Pickup } from "./pickups";
import type { BuiltWorld, WorldDef, WorldModule } from "./worlds/types";

export interface SessionDeps {
  scene: THREE.Scene;
  fx: Fx;
  sfx: Sfx;
  hud: Hud;
  avatar: AvatarConfig;
  /** Saved progress. `onGift` runs after a gift is collected. */
  progress: { hasGift(id: string): boolean; addGift(gift: GiftInfo): void; hasStamp(id: string): boolean; stamp(id: string, title: string, sub: string): boolean };
  travel: () => void;
}

/**
 * One loaded world: its own scene root, physics world, player and critters. `dispose()` tears all
 * of it down (meshes, GPU buffers, physics bodies, per-frame callbacks), so traveling back and forth
 * doesn't leak. Everything that outlives a world (renderer, lights, HUD, input, audio, particles)
 * belongs to the caller.
 */
export class WorldSession {
  readonly root = new THREE.Group();
  readonly physics = new Physics();
  readonly ctx: GameCtx;
  readonly world: BuiltWorld;
  readonly player: Player;
  readonly pickups: Pickup[] = [];
  readonly cats: Cat[];
  private flocks: PigeonFlock[];
  private butterflies: Butterflies | null;
  private disposed = false;

  constructor(
    readonly def: WorldDef,
    mod: WorldModule,
    private deps: SessionDeps,
    arriving: boolean,
  ) {
    this.root.name = `world:${def.id}`;
    deps.scene.add(this.root);
    const progress: Progress = {
      hasGift: (id) => deps.progress.hasGift(id),
      giveGift: (gift) => this.giveGift(gift),
      hasStamp: (id) => deps.progress.hasStamp(id),
      stamp: (id, title, sub) => deps.progress.stamp(id, title, sub),
    };
    const ctx: GameCtx = {
      scene: this.root,
      physics: this.physics,
      inst: new Instancer(),
      fx: deps.fx,
      sfx: deps.sfx,
      hud: deps.hud,
      interactables: [],
      updaters: [],
      dynamics: [],
      blocked: [],
      playerPos: new THREE.Vector3(),
      playerVel: new THREE.Vector3(),
      progress,
      travel: deps.travel,
    };
    this.ctx = ctx;

    const t0 = performance.now();
    const world = mod.build(ctx);
    this.world = world;
    const baked = bakeStatic(this.root);
    console.info(`${def.id}: built in ${Math.round(performance.now() - t0)} ms, static batching ${baked.before} meshes -> ${baked.after}`);

    for (const g of world.gifts) {
      if (!g.pos || deps.progress.hasGift(g.id)) continue;
      this.pickups.push(new Pickup(ctx, g.pos, g, () => deps.progress.addGift(g)));
    }
    this.cats = (world.cats ?? []).map((home, i) => new Cat(ctx, home, i));
    this.flocks = (world.birds ?? []).map((b) => new PigeonFlock(ctx, b.area, b.count, b.style));
    this.butterflies = world.butterflies?.length ? new Butterflies(ctx, world.butterflies) : null;

    const start = arriving && world.arrival ? world.arrival : { pos: world.spawn, yaw: world.spawnYaw };
    this.player = new Player(this.physics, this.root, deps.avatar, start.pos, deps.fx, deps.sfx, world.surfaceAt, world.conveyor);
    this.player.yaw = start.yaw + Math.PI;
    ctx.movePlayer = (x, y, z) => this.player.teleport(x, y, z);
    ctx.sitPlayer = (seat, yaw) => this.player.sit(seat, yaw);
    ctx.isSeated = () => this.player.seated;
    ctx.playerPos.copy(start.pos);
    // Let physics settle (balls, etc.) before the first frame.
    this.physics.step(1 / 60);
  }

  /** Camera yaw she starts with. */
  startYaw(arriving: boolean) {
    return arriving && this.world.arrival ? this.world.arrival.yaw : this.world.spawnYaw;
  }

  /** Gifts on this island she has, and how many there are. */
  giftCount(): [number, number] {
    const g = this.world.gifts;
    return [g.filter((x) => this.deps.progress.hasGift(x.id)).length, g.length];
  }

  private giveGift(gift: GiftInfo) {
    if (this.deps.progress.hasGift(gift.id) || this.pickups.some((p) => p.info.id === gift.id && !p.collected)) return false;
    const p = this.player.pos;
    const v = this.player.vel;
    const sp = Math.hypot(v.x, v.z);
    // Pop up right where she stands (a little ahead if she's moving), so it's collected at once.
    const at = new THREE.Vector3(p.x + (sp > 0.3 ? (v.x / sp) * 0.2 : 0), p.y, p.z + (sp > 0.3 ? (v.z / sp) * 0.2 : 0));
    this.pickups.push(new Pickup(this.ctx, at, gift, () => this.deps.progress.addGift(gift), { appear: true }));
    return true;
  }

  /** Everything in the world except the player and camera, after physics has stepped. */
  update(dt: number, t: number) {
    const ctx = this.ctx;
    ctx.playerPos.copy(this.player.pos);
    ctx.playerVel.copy(this.player.vel);
    for (const d of ctx.dynamics) {
      const tr = d.body.translation();
      const r = d.body.rotation();
      d.mesh.position.set(tr.x, tr.y, tr.z);
      d.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
    for (const c of this.cats) c.update(dt, t);
    for (const f of this.flocks) f.update(dt, t);
    this.butterflies?.update(t);
    for (const p of this.pickups) p.update(dt, t);
    for (const u of ctx.updaters) u(dt, t);
  }

  /** The closest usable thing within reach, if any. */
  nearest(): Interactable | null {
    let best: Interactable | null = null;
    let bestD = Infinity;
    const p = this.player.pos;
    for (const it of this.ctx.interactables) {
      if (!it.enabled()) continue;
      const q = it.pos();
      if (Math.abs(q.y - p.y) > 1.2) continue;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < it.radius && d < bestD) {
        best = it;
        bestD = d;
      }
    }
    return best;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const ctx = this.ctx;
    ctx.updaters.length = 0;
    ctx.interactables.length = 0;
    ctx.dynamics.length = 0;
    this.root.removeFromParent();
    const freed = disposeTree(this.root);
    this.root.clear();
    this.physics.dispose();
    console.info(`${this.def.id}: disposed`, freed);
  }
}
