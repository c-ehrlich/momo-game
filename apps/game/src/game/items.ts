import * as THREE from "three";
import { geo, mat, part } from "../engine/kit";
import type { GameCtx } from "./context";
import type { Aroma } from "./scent";
import type { MsgKey } from "../i18n";
import { thingModel } from "./quests/models";

/**
 * Things she can carry in her hand. One at a time; taking something new replaces what she holds,
 * and traveling to another island empties her hand (no cross-island item play yet).
 *
 * Adding a kind here makes TypeScript list every place that must say what it does with it:
 * `ITEMS` below, every interactable's `onUse`, and every target's `onHit` (for things you can throw
 * or squirt). Doing nothing is fine, but it has to be written down (`null`).
 */
export type HeldItem =
  | { kind: "none" }
  | { kind: "bread"; bites: number }
  | { kind: "tomato" }
  | { kind: "squirtGun" }
  | { kind: "snowball" }
  /** Something a quest has her fetch and carry to someone (`QuestDef` things with `carry`). */
  | { kind: "thing"; quest: string; thing: string };

export type ItemKind = HeldItem["kind"];
/** Kinds she can actually hold. */
export type CarriedKind = Exclude<ItemKind, "none">;
export type ItemOf<K extends ItemKind> = Extract<HeldItem, { kind: K }>;

/**
 * What an interactable does when she presses the action button while holding each item.
 * `null` = nothing special: the interactable's normal action runs.
 */
export type UseHandlers = { [K in CarriedKind]: ((item: ItemOf<K>) => void) | null };

/** Items that fly or spray and can hit things. */
export type Projectile = "squirtGun" | "snowball";
/** What a target does when water or a snowball hits it. `null` = it doesn't react. */
export type HitHandlers = { [K in Projectile]: (() => void) | null };

/** Something water or snowballs can hit: a cat, a wok, a lamp post, the pigeons. */
export interface Target {
  pos(): THREE.Vector3;
  radius: number;
  onHit: HitHandlers;
  /** Snowballs thrown roughly this way fly right at it (someone she's meant to hit). */
  aim?: () => boolean;
}

export const NONE: HeldItem = { kind: "none" };
/** An interactable that does the same whatever she holds. */
export const PLAIN_USE: UseHandlers = { bread: null, tomato: null, squirtGun: null, snowball: null, thing: null };

/** Context an item's own use (no interactable nearby) gets. */
export interface ItemUse {
  ctx: GameCtx;
  /** Her hand, in world space. */
  hand: THREE.Vector3;
  /** Direction she faces (horizontal, unit length). */
  facing: THREE.Vector3;
  /** Replace what she holds. */
  hold: (item: HeldItem) => void;
}

interface ItemBehavior<K extends CarriedKind> {
  /** Action button icon and label (a message key) when there's nothing to use nearby. */
  icon: string;
  label: MsgKey;
  /** The model in her hand (also used by the airport X-ray). Built once per world. */
  model: () => THREE.Object3D;
  /** Food smells: a scent trail rises from it while she carries it (`scent.ts`). `null` = no smell. */
  aroma: Aroma | null;
  use: (item: ItemOf<K>, u: ItemUse) => void;
}

const tmp = new THREE.Vector3();

/** Every carried item: its button, its model and what using it on its own does. */
export const ITEMS: { [K in CarriedKind]: ItemBehavior<K> } = {
  bread: {
    icon: "🥐",
    label: "item.eat",
    model: croissant,
    aroma: { near: "#ffdc9a", far: "#fff8ea" },
    use: (item, u) => {
      // Chomp! Crumbs and hearts; three bites and it's gone.
      u.ctx.sfx.yum();
      for (let i = 0; i < 10; i++) {
        u.ctx.fx.dust.spawn(
          u.hand.clone(),
          new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.6 + Math.random(), (Math.random() - 0.5) * 1.6),
          {
            life: 0.6,
            size: 0.025,
            grav: 6,
            color: "#e9b36a",
          },
        );
      }
      for (let i = 0; i < 3; i++) {
        u.ctx.fx.hearts.spawn(
          tmp
            .copy(u.hand)
            .add(new THREE.Vector3(0, 0.35, 0))
            .clone(),
          new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.9, (Math.random() - 0.5) * 0.4),
          {
            life: 1.0,
            size: 0.1,
            color: "#ff7a9c",
          },
        );
      }
      u.hold(item.bites > 1 ? { kind: "bread", bites: item.bites - 1 } : NONE);
    },
  },
  tomato: {
    icon: "🍅",
    label: "item.eat",
    model: tomatoItem,
    aroma: { near: "#ff8c7a", far: "#fff5ea" },
    use: (_item, u) => {
      u.ctx.sfx.yum();
      for (let i = 0; i < 10; i++) {
        u.ctx.fx.dust.spawn(
          u.hand.clone(),
          new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 0.9, (Math.random() - 0.5) * 1.4),
          {
            life: 0.55,
            size: 0.025,
            grav: 6,
            color: i % 2 ? "#e2473b" : "#ffe082",
          },
        );
      }
      for (let i = 0; i < 3; i++) {
        u.ctx.fx.hearts.spawn(
          tmp
            .copy(u.hand)
            .add(new THREE.Vector3(0, 0.35, 0))
            .clone(),
          new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.9, (Math.random() - 0.5) * 0.4),
          {
            life: 1.0,
            size: 0.1,
            color: "#ff7a9c",
          },
        );
      }
      u.hold(NONE);
    },
  },
  squirtGun: {
    icon: "💦",
    label: "item.squirt",
    model: squirtGun,
    aroma: null,
    use: (_item, u) => {
      // A stream of droplets; anything in front of her within a few meters gets wet.
      u.ctx.sfx.noise(0.35, { vol: 0.12, freq: 2200, q: 0.7, slideTo: 1200 });
      for (let i = 0; i < 26; i++) {
        const sp = 5 + Math.random() * 2.5;
        u.ctx.fx.sparkle.spawn(
          u.hand.clone().addScaledVector(u.facing, 0.15),
          new THREE.Vector3(
            u.facing.x * sp + (Math.random() - 0.5) * 0.6,
            1.6 + Math.random() * 0.8,
            u.facing.z * sp + (Math.random() - 0.5) * 0.6,
          ),
          { life: 0.7, size: 0.045, grav: 9, drag: 0.4, color: i % 3 ? "#8fd8ff" : "#ffffff" },
        );
      }
      hitInCone(u, 4.5, "squirtGun");
    },
  },
  snowball: {
    icon: "❄️",
    label: "item.throw",
    model: snowball,
    aroma: null,
    use: (_item, u) => {
      u.ctx.sfx.tone(300, 0.15, { vol: 0.08, slideTo: 600, type: "triangle" });
      throwSnowball(u);
      u.hold(NONE);
    },
  },
  thing: {
    icon: "✨",
    label: "item.show",
    model: () => new THREE.Group(),
    aroma: null,
    use: (_item, u) => {
      // Show it off: a little sparkle over it.
      u.ctx.sfx.pop();
      for (let i = 0; i < 8; i++)
        u.ctx.fx.sparkle.spawn(
          u.hand.clone().add(new THREE.Vector3(0, 0.1, 0)),
          new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.8 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2),
          { life: 0.7, size: 0.04, grav: 2, color: i % 2 ? "#ffd166" : "#ffffff" },
        );
    },
  },
};

/** The model of what she holds: quest things have their own (`quests/models.ts`). */
function itemModel(item: Carried) {
  return item.kind === "thing" ? thingModel(item.quest, item.thing) : ITEMS[item.kind].model();
}
type Carried = Exclude<HeldItem, { kind: "none" }>;
const modelKey = (item: Carried) => (item.kind === "thing" ? `thing:${item.quest}.${item.thing}` : item.kind);

/** Run `kind`'s hit handler on every target in front of her within `range`. */
function hitInCone(u: ItemUse, range: number, kind: Projectile) {
  const p = u.hand;
  for (const t of u.ctx.targets) {
    const handler = t.onHit[kind];
    if (!handler) continue;
    const q = t.pos();
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > range + t.radius || Math.abs(q.y - p.y) > 2.5) continue;
    // Within ~35° of where she faces, or right next to her.
    if (d > 0.6 && (dx * u.facing.x + dz * u.facing.z) / d < 0.8 - Math.min(0.4, t.radius / Math.max(d, 0.1))) continue;
    // A moment later, when the water gets there.
    window.setTimeout(handler, (d / 6) * 1000);
  }
}

/** How far a helped throw reaches, and how far off her aim may be (cosine: about 55° either way). */
const AIM_RANGE = 9;
const AIM_COS = 0.57;

/** The throw that lands on the nearest `aim` target in front of her, if there is one. */
export function aimed(u: Pick<ItemUse, "ctx" | "hand" | "facing">): THREE.Vector3 | null {
  let best: THREE.Vector3 | null = null;
  let dist = AIM_RANGE;
  for (const t of u.ctx.targets) {
    if (!t.onHit.snowball || !t.aim?.()) continue;
    const to = t.pos().clone().sub(u.hand);
    const d = Math.hypot(to.x, to.z);
    if (d > dist || (d > 0.8 && (to.x * u.facing.x + to.z * u.facing.z) / d < AIM_COS)) continue;
    dist = d;
    best = to;
  }
  if (!best) return null;
  const time = Math.max(0.25, dist / 8);
  return new THREE.Vector3(best.x / time, best.y / time + 7 * time, best.z / time);
}

/** A snowball flies in an arc and bursts on the first target or the ground. */
function throwSnowball(u: ItemUse) {
  const { ctx } = u;
  const ball = new THREE.Mesh(geo.sphere(0.09, 10, 8), mat("#ffffff", { rough: 0.9 }));
  ball.userData.dynamic = true;
  ball.position.copy(u.hand);
  ctx.scene.add(ball);
  const vel = aimed(u) ?? new THREE.Vector3(u.facing.x * 8, 4.2, u.facing.z * 8);
  let life = 2.5;
  const step = (dt: number) => {
    if (life <= 0) return;
    life -= dt;
    vel.y -= 14 * dt;
    ball.position.addScaledVector(vel, dt);
    let hit: Target | null = null;
    for (const t of ctx.targets) {
      if (!t.onHit.snowball) continue;
      if (ball.position.distanceTo(t.pos()) < t.radius + 0.15) {
        hit = t;
        break;
      }
    }
    const ground = ctx.physics.groundY(ball.position.x, ball.position.z, ball.position.y + 0.2);
    if (hit || ball.position.y <= ground + 0.05 || life <= 0) {
      life = 0;
      hit?.onHit.snowball?.();
      ctx.sfx.noise(0.15, { vol: 0.15, freq: 900, filter: "lowpass" });
      for (let i = 0; i < 14; i++) {
        ctx.fx.dust.spawn(
          ball.position.clone(),
          new THREE.Vector3((Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3),
          {
            life: 0.6,
            size: 0.05,
            grav: 8,
            color: "#ffffff",
          },
        );
      }
      ball.removeFromParent();
      const i = ctx.updaters.indexOf(step);
      if (i >= 0) ctx.updaters.splice(i, 1);
    }
  };
  ctx.updaters.push(step);
}

// --- Models (in her hand, held out in front; +z is forward) ---

function croissant() {
  const g = new THREE.Group();
  const crust = mat("#e3a04f", { rough: 0.7 });
  part(g, geo.torus(0.07, 0.04, Math.PI * 1.25), crust, 0, 0, 0, {
    rx: Math.PI / 2,
    rz: -Math.PI * 0.12,
    shadow: false,
  });
  part(g, geo.sphere(0.05, 10, 8), mat("#f0b865", { rough: 0.7 }), 0, 0.005, 0.065, {
    sx: 1.4,
    sy: 0.85,
    shadow: false,
  });
  return g;
}

function tomatoItem() {
  const g = new THREE.Group();
  part(g, geo.sphere(0.075, 12, 10), mat("#e2473b", { rough: 0.35 }), 0, 0.02, 0.02, { sy: 0.88, shadow: false });
  const leaf = mat("#4e8e3e", { rough: 0.7 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    part(g, geo.cone(0.014, 0.045, 4), leaf, Math.cos(a) * 0.02, 0.085, 0.02 + Math.sin(a) * 0.02, {
      rx: Math.PI / 2,
      rz: -a + Math.PI / 2,
      shadow: false,
    });
  }
  return g;
}

function squirtGun() {
  const g = new THREE.Group();
  const body = mat("#2fb4ff", { rough: 0.35 });
  part(g, geo.rbox(0.07, 0.08, 0.2, 0.03), body, 0, 0.02, 0.06, { shadow: false });
  part(g, geo.cyl(0.018, 0.018, 0.12, 8), mat("#ffd23f", { rough: 0.35 }), 0, 0.03, 0.2, {
    rx: Math.PI / 2,
    shadow: false,
  });
  part(g, geo.sphere(0.065, 12, 10), mat("#ff6fa8", { rough: 0.3 }), 0, 0.1, 0.02, { shadow: false });
  part(g, geo.rbox(0.05, 0.1, 0.05, 0.02), body, 0, -0.04, -0.01, { rx: 0.3, shadow: false });
  return g;
}

function snowball() {
  const g = new THREE.Group();
  part(g, geo.sphere(0.08, 12, 10), mat("#ffffff", { rough: 0.9 }), 0, 0.02, 0.02, { shadow: false });
  return g;
}

/**
 * Shows what she holds in her right hand. `set()` swaps the model; the player raises her arm while
 * she carries something.
 */
export class HandSlot {
  readonly root = new THREE.Group();
  private models = new Map<string, THREE.Object3D>();
  current: HeldItem = NONE;

  constructor(hand: THREE.Object3D, handY = -0.24) {
    // The hand sits at the end of the arm; items are held just in front of it. The player keeps
    // this level while the arm swings.
    this.root.position.set(0, handY, 0.03);
    this.root.userData.dynamic = true;
    hand.add(this.root);
  }

  set(item: HeldItem) {
    this.current = item;
    for (const m of this.models.values()) m.visible = false;
    if (item.kind === "none") return;
    const key = modelKey(item);
    let m = this.models.get(key);
    if (!m) {
      m = itemModel(item);
      this.models.set(key, m);
      this.root.add(m);
    }
    m.visible = true;
    // Bread gets smaller with each bite.
    m.scale.setScalar(item.kind === "bread" ? 0.55 + 0.15 * item.bites : 1);
  }
}

/** A model of what she's holding, for things that show it elsewhere (the airport X-ray). */
export function heldModel(item: HeldItem): THREE.Object3D | null {
  return item.kind === "none" ? null : itemModel(item);
}
