import * as THREE from "three";
import { Physics } from "../engine/physics";
import { Instancer, bakeStatic, disposeTree } from "../engine/kit";
import { SightGrid } from "../engine/sightGrid";
import type { Sfx } from "../engine/audio";
import type { CameraStage } from "../engine/camera";
import type { Hud } from "../ui/hud";
import type { DrawingDeskPort } from "./drawing";
import type { DoorTarget, Fx, GameCtx, Interactable, Progress, Trip } from "./context";
import { Player, type Direction } from "./player";
import { buildAvatar, type AvatarConfig } from "./avatar";
import { Cat, PigeonFlock, Butterflies, type CatHome } from "./critters";
import { Scent } from "./scent";
import type { Outfit } from "./family/types";
import type { BuiltWorld, LevelDef, Spot, WorldModule } from "./worlds/types";
import { t } from "../i18n";
import { aimed, ITEMS, NONE, type CarriedKind, type HeldItem, type ItemUse, type UseHandlers } from "./items";
import { captureStatic, subjectOn, SNAPS } from "./snaps";
import type { Story } from "./story";
import type { Talk } from "./talk";
import type { Quests } from "./quests";
import { worldOf } from "./worlds";

/** Something the action button can show. */
export type Action = { icon: string; label: string };

export interface SessionDeps {
  scene: THREE.Scene;
  depthPrepass: boolean;
  fx: Fx;
  sfx: Sfx;
  hud: Hud;
  drawingDesk: DrawingDeskPort;
  avatar: AvatarConfig;
  /** What Momo wears when she comes in. */
  outfit: Outfit;
  /** Opens the outfit picker (`GameCtx.dressUp`). */
  dressUp: (mark?: Direction) => Promise<void>;
  /** Saved progress. */
  progress: {
    hasStamp(id: string): boolean;
    stamp(id: string): boolean;
  };
  travel: (trip: Trip) => void;
  goTo: (door: DoorTarget) => void;
  /** The game camera: walls that cut away (`cutaway.ts`) follow where it is. */
  camera: THREE.Camera;
  /** Frame an interaction (`FollowCamera.stage`). */
  stageCamera: (o: CameraStage | null) => void;
  /** `GameCtx.snapshot`. */
  snapshot: GameCtx["snapshot"];
  /** `GameCtx.story`. */
  story: Story;
  talk: Talk;
  /** `GameCtx.quests`. */
  quests: Quests;
}

/** How she comes into a level: at the spawn, off the city's train (`arriving`), or at a named spot (`entry`: a door, an airport's station or arrival gate). */
export interface SessionStart {
  arriving?: boolean;
  /** Off a plane, at an airport's arrival gate. */
  landed?: boolean;
  entry?: string;
  /** Right here (the level is rebuilt around her, e.g. after a language change). Wins over the others. */
  at?: Spot;
  /** What she carries in from the last level (doors keep it; travel empties her hand). */
  held?: HeldItem;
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
  /** Copies of this world's static photo subjects, by wish id (`captureStatic`). */
  readonly snapModels: Map<string, { model: THREE.Group; view?: number }>;
  /** Who the controls drive. Usually Momo; the dev panel can swap in other characters (`control`). */
  player: Player;
  /** Momo herself, whoever the controls drive. */
  readonly momo: Player;
  /** What Momo is wearing (`wear` changes it). */
  outfit: Outfit;
  cats: Cat[];
  private flocks: PigeonFlock[];
  private butterflies: Butterflies | null;
  private disposed = false;
  private heldItem: HeldItem = NONE;
  /** One stable button per item, so the HUD doesn't pop every frame. */
  private itemActions = new Map<CarriedKind, Action>();
  private handPos = new THREE.Vector3();
  /** The smell of food in her hand. */
  readonly scent: Scent;

  /** Seconds until she gets up, while she is still asleep from the start (`BuiltWorld.wake`). */
  private wakeIn: number | null = null;
  private wakeStaged = false;
  /** The level's own scenery (not her, not the critters), and the grid of what's drawn in it, made when first asked for. */
  private readonly scenery: THREE.Object3D[];
  private sight: SightGrid | null = null;
  /** The title screen is gone and the game has begun (set by `main.ts`): she only wakes up then. */
  begun = false;

  constructor(
    readonly def: LevelDef,
    mod: WorldModule,
    private deps: SessionDeps,
    start: SessionStart = {},
  ) {
    this.root.name = `world:${def.id}`;
    this.outfit = deps.outfit;
    deps.scene.add(this.root);
    const progress: Progress = {
      hasStamp: (id) => deps.progress.hasStamp(id),
      stamp: (id) => deps.progress.stamp(id),
    };
    const playerPos = new THREE.Vector3();
    const ctx: GameCtx = {
      scene: this.root,
      physics: this.physics,
      inst: new Instancer(),
      fx: deps.fx,
      sfx: deps.sfx,
      hud: deps.hud,
      drawingDesk: deps.drawingDesk,
      interactables: [],
      updaters: [],
      dynamics: [],
      blocked: [],
      playerPos,
      playerVel: new THREE.Vector3(),
      company: [playerPos],
      progress,
      arriving: !!start.arriving,
      landed: !!start.landed,
      travel: deps.travel,
      goTo: deps.goTo,
      outfit: () => this.outfit.id,
      dressUp: deps.dressUp,
      snapshot: deps.snapshot,
      story: deps.story,
      talk: deps.talk,
      quests: deps.quests,
      camPos: deps.camera.position.clone(),
      firstPerson: false,
      held: () => this.heldItem,
      hold: (item) => this.hold(item),
      targets: [],
      subjects: [],
    };
    this.ctx = ctx;

    const t0 = performance.now();
    const world = mod.build(ctx);
    this.world = world;
    // Whatever was instanced after the level's own flush (or in a level that never flushes: trees).
    ctx.inst.flush(this.root);
    // Pictures of the photo wishes are made from the things themselves; static ones are copied before baking.
    this.snapModels = captureStatic(this.root, ctx.subjects, new Set(SNAPS[worldOf(def).id].map((x) => x.id)));
    const baked = bakeStatic(this.root, deps.depthPrepass, world.packScenery);
    world.afterBake?.();
    this.scenery = [...this.root.children];
    console.info(
      `${def.id}: built in ${Math.round(performance.now() - t0)} ms, static batching ${baked.before} meshes -> ${baked.after}`,
    );

    this.cats = (world.cats ?? []).map((home, i) => new Cat(ctx, home, i));
    this.flocks = (world.birds ?? []).map((b) => new PigeonFlock(ctx, b.area, b.count, b.style));
    this.butterflies = world.butterflies?.length ? new Butterflies(ctx, world.butterflies) : null;
    // Shared critters can be squirted and hit with snowballs.
    for (const c of this.cats)
      ctx.targets.push({
        pos: () => c.pos,
        radius: 0.4,
        onHit: { squirtGun: () => c.drench(), snowball: () => c.drench() },
      });
    for (const f of this.flocks) ctx.targets.push(f.target);
    // Shared critters are photo subjects in every world (only the ones on its list are looked for).
    for (const c of this.cats) subjectOn(ctx, "cat", c.root, 0.3, new THREE.Vector3(0, 0.25, 0));
    for (const f of this.flocks)
      for (const b of f.roots) subjectOn(ctx, "pigeon", b, 0.18, new THREE.Vector3(0, 0.15, 0));
    for (const b of this.butterflies?.roots ?? []) subjectOn(ctx, "butterfly", b, 0.12);

    const at = this.startSpot(start);
    this.momo = this.player = new Player(
      this.physics,
      this.root,
      buildAvatar(deps.avatar, this.outfit),
      at.pos,
      deps.fx,
      deps.sfx,
      world.surfaceAt,
      world.conveyor,
    );
    this.player.yaw = at.yaw + Math.PI;
    ctx.movePlayer = (x, y, z) => this.player.teleport(x, y, z);
    ctx.sitPlayer = (seat, yaw, pose, view) => this.player.sit(seat, yaw, pose, false, view);
    ctx.setFeet = (feet) => this.player.setFeet(feet);
    ctx.isSeated = () => this.player.seated;
    ctx.launchPlayer = (o) => this.player.launch(o);
    ctx.player = () => this.player;
    ctx.stageCamera = deps.stageCamera;
    ctx.playerPos.copy(at.pos);
    this.scent = new Scent(this.root, deps.fx);
    if (start.held && start.held.kind !== "none") this.hold(start.held);
    if (world.wake && !start.arriving && start.entry === undefined && !start.at) {
      this.player.sit(world.wake.seat, world.wake.yaw, "lie", true);
      this.wakeIn = 1.0;
      world.wake.asleep?.();
    }
    // Let physics settle (balls, etc.) before the first frame.
    this.physics.step(1 / 60);
  }

  /** Hand the controls (and what critters react to) to another character in this world. Empties her hand. */
  control(p: Player) {
    if (p === this.player) return;
    this.hold(NONE);
    this.player = p;
  }

  /** Momo changes into `outfit` on the spot, with a twirl and a puff of sparkles. */
  wear(outfit: Outfit) {
    if (outfit.id === this.outfit.id) return;
    this.outfit = outfit;
    const p = this.momo;
    p.wear(buildAvatar(this.deps.avatar, outfit));
    const { fx, sfx } = this.deps;
    const cols = [outfit.top.color, outfit.layer.kind === "none" ? outfit.accent : outfit.layer.color, "#fff2a0"];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      fx.sparkle.spawn(
        new THREE.Vector3(
          p.pos.x + Math.cos(a) * 0.25,
          p.pos.y + 0.25 + Math.random() * 0.6,
          p.pos.z + Math.sin(a) * 0.25,
        ),
        new THREE.Vector3(Math.cos(a) * 1.3, 0.8 + Math.random() * 1.2, Math.sin(a) * 1.3),
        { life: 0.7, size: 0.05 + Math.random() * 0.04, grav: 3, drag: 2.5, color: cols[i % cols.length] },
      );
    }
    // Swish, then two notes up.
    sfx.noise(0.25, { vol: 0.06, freq: 2400, q: 0.8 });
    sfx.tone(784, 0.14, { vol: 0.07, type: "triangle", delay: 0.06 });
    sfx.tone(1175, 0.22, { vol: 0.07, type: "triangle", delay: 0.16 });
  }

  /** She starts the day asleep; a moment after the game begins she wakes up and gets out of bed (sooner if the stick got her up). */
  private wakeUp(dt: number) {
    // Close up on her while she sleeps and wakes (from the first frame: `main.ts` resets the camera after building).
    if (!this.wakeStaged) {
      this.wakeStaged = true;
      this.deps.stageCamera({ zoom: 0.6 });
    }
    if (this.player.seated && (!this.begun || (this.wakeIn! -= dt) > 0)) return;
    this.wakeIn = null;
    const then = this.world.wake?.then;
    const up = () => {
      this.deps.stageCamera(null);
      then?.();
    };
    if (this.player.seated) this.player.getUp(true, up);
    else up();
  }

  /** One more cat (the dev panel's animation lab brings its own). */
  addCat(home: CatHome, coat = this.cats.length) {
    const c = new Cat(this.ctx, home, coat);
    this.cats.push(c);
    return c;
  }

  removeCat(c: Cat) {
    this.cats = this.cats.filter((x) => x !== c);
    c.dispose();
  }

  /** Where she starts, and the camera yaw. Unknown entries fall back to the arrival or spawn. */
  startSpot(start: SessionStart): Spot {
    if (start.at) return start.at;
    const w = this.world;
    const door = start.entry !== undefined ? w.entries?.[start.entry] : undefined;
    if (door) return door;
    if (start.entry !== undefined) console.warn(`${this.def.id}: no entry "${start.entry}"`);
    return (start.arriving || start.entry !== undefined) && w.arrival ? w.arrival : { pos: w.spawn, yaw: w.spawnYaw };
  }

  get held() {
    return this.heldItem;
  }

  private hold(item: HeldItem) {
    this.heldItem = item;
    this.player.hand.set(item);
  }

  /** What the action button should show: the nearest interactable, else her item's own use. */
  action(it: Interactable | null): Action | null {
    if (it) return it;
    const h = this.heldItem;
    if (h.kind === "none") return null;
    let a = this.itemActions.get(h.kind);
    if (!a) {
      a = { icon: ITEMS[h.kind].icon, label: t(ITEMS[h.kind].label) };
      this.itemActions.set(h.kind, a);
    }
    return a;
  }

  /** The action button: use the interactable (with her item if it cares), or use the item. */
  press(it: Interactable | null) {
    const h = this.heldItem;
    if (it) {
      if (h.kind === "none" || !useWith(it.onUse, h)) it.act();
      return;
    }
    if (h.kind === "none") return;
    const p = this.player;
    p.avatar.armR.updateWorldMatrix(true, false);
    p.hand.root.getWorldPosition(this.handPos);
    const facing = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    useItem(h, { ctx: this.ctx, hand: this.handPos.clone(), facing, hold: (i) => this.hold(i) });
  }

  /** Distance to the first thing that hides what's behind it: a static collider, or anything solid that is drawn. */
  castView(o: THREE.Vector3, dir: THREE.Vector3, max: number): number | null {
    if (!this.sight) {
      const t0 = performance.now();
      this.sight = new SightGrid(this.scenery, this.world.spawn);
      console.info(`${this.def.id}: sight grid in ${Math.round(performance.now() - t0)} ms`);
    }
    const hit = this.physics.castStatic(o, dir, max);
    return this.sight.cast(o, dir, hit ?? max) ?? hit;
  }

  /** Everything in the world except the player and camera, after physics has stepped. */
  update(dt: number, t: number) {
    const ctx = this.ctx;
    ctx.playerPos.copy(this.player.pos);
    ctx.camPos.copy(this.deps.camera.position);
    if (this.wakeIn !== null) this.wakeUp(dt);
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
    for (const u of ctx.updaters) u(dt, t);
    const h = this.heldItem;
    this.player.hand.root.getWorldPosition(this.handPos);
    this.scent.update(dt, t, this.handPos, h.kind === "none" ? null : ITEMS[h.kind].aroma);
  }

  /** The closest usable thing within reach, if any. */
  nearest(): Interactable | null {
    let best: Interactable | null = null;
    let bestD = Infinity;
    let bestLast = true;
    let bestP = -Infinity;
    const p = this.player.pos;
    const throwing = this.throwing();
    for (const it of this.ctx.interactables) {
      if (!it.enabled() || (throwing && !it.onUse.snowball)) continue;
      const q = it.pos();
      if (Math.abs(q.y - p.y) > 1.2) continue;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      const last = it.last?.() ?? false;
      const pr = it.priority ?? 0;
      // Not the last resort first, then the higher priority, then the nearer.
      const better = last !== bestLast ? bestLast : pr !== bestP ? pr > bestP : d < bestD;
      if (d < it.radius && better) {
        best = it;
        bestD = d;
        bestLast = last;
        bestP = pr;
      }
    }
    return best;
  }

  /** A snowball in her hand and someone to throw it at in front of her: a cat at her feet can wait. */
  private throwing() {
    if (this.heldItem.kind !== "snowball") return false;
    const yaw = this.player.yaw;
    const facing = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    return aimed({ ctx: this.ctx, hand: this.player.pos, facing }) !== null;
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

type Carried = Exclude<HeldItem, { kind: "none" }>;

/** Run the handler for what she holds. Returns false if the interactable has none for it. */
function useWith(handlers: UseHandlers, item: Carried) {
  const fn = handlers[item.kind] as ((i: Carried) => void) | null;
  if (!fn) return false;
  fn(item);
  return true;
}

function useItem(item: Carried, u: ItemUse) {
  (ITEMS[item.kind].use as (i: Carried, u: ItemUse) => void)(item, u);
}
