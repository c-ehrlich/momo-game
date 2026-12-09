import * as THREE from "three";
import { geo, mat, part, group, mergeChildren } from "../../../../engine/kit";
import type { GameCtx } from "../../../context";
import { loadField, writeField, type FieldSave, type Veg } from "./state";

/** Vegetable models (origin at their middle, +y up) and the crates the harvest goes into. */

/**
 * Bake every mesh under `g` into a direct child (in `g`'s space), then merge those per material:
 * a whole model, or a pile of them, costs one draw call per material. Non-mesh children go.
 */
export function flatten(g: THREE.Object3D) {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert();
  const meshes: THREE.Mesh[] = [];
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o.parent !== g) meshes.push(o as THREE.Mesh);
  });
  for (const m of meshes) {
    const n = new THREE.Mesh(m.geometry, m.material);
    n.castShadow = m.castShadow;
    n.receiveShadow = m.receiveShadow;
    inv.clone().multiply(m.matrixWorld).decompose(n.position, n.quaternion, n.scale);
    g.add(n);
  }
  for (const c of [...g.children]) if (!(c as THREE.Mesh).isMesh) c.removeFromParent();
  return mergeChildren(g);
}

const LEAF = "#5f9e4a";
const LEAF_DARK = "#4c8a3e";

/** Tomato colors from unripe to ripe; the field swaps between these cached materials as they ripen. */
export const TOMATO_STAGES = ["#7cb35a", "#b9c44e", "#f0953a", "#e8432f"].map((c) => mat(c, { rough: 0.35 }));

export function tomato(stage = 3) {
  const g = new THREE.Group();
  part(g, geo.sphere(0.055, 14, 10), TOMATO_STAGES[stage], 0, 0, 0, { sy: 0.86, shadow: false });
  for (let i = 0; i < 5; i++)
    part(g, geo.box(0.012, 0.004, 0.04), mat(LEAF_DARK), 0, 0.046, 0, { ry: (i / 5) * Math.PI * 2, shadow: false });
  part(g, geo.cyl(0.005, 0.006, 0.025, 5), mat(LEAF_DARK), 0, 0.058, 0, { shadow: false });
  // The body stays its own mesh: its material changes as it ripens.
  return mergeChildren(g, new Set([g.children[0]]));
}

/** Satsumaimo: a purple-red sweet potato, longer than it's wide. */
export function potato(s = 1) {
  const g = new THREE.Group();
  part(g, geo.sphere(0.05, 12, 8), mat("#a63d5c", { rough: 0.7 }), 0, 0, 0, {
    sx: 0.75 * s,
    sy: 0.72 * s,
    sz: 1.7 * s,
    rx: 0.15,
  });
  return g;
}

export function carrot() {
  const g = new THREE.Group();
  part(g, geo.cone(0.035, 0.17, 10), mat("#f08a2a", { rough: 0.6 }), 0, -0.02, 0, { rx: Math.PI, shadow: false });
  for (let i = 0; i < 3; i++)
    part(g, geo.cyl(0.006, 0.008, 0.12, 4), mat(LEAF), Math.sin(i * 2.1) * 0.015, 0.11, Math.cos(i * 2.1) * 0.015, {
      rz: (i - 1) * 0.3,
      shadow: false,
    });
  return mergeChildren(g);
}

/** Kaki: flattened orange ball with a four-leaf cap. */
export function persimmon() {
  const g = new THREE.Group();
  part(g, geo.sphere(0.06, 14, 10), mat("#f2861e", { rough: 0.4 }), 0, 0, 0, { sy: 0.78, shadow: false });
  part(g, geo.box(0.07, 0.008, 0.03), mat("#5b6b2e"), 0, 0.045, 0, { shadow: false });
  part(g, geo.box(0.03, 0.008, 0.07), mat("#5b6b2e"), 0, 0.045, 0, { shadow: false });
  return mergeChildren(g);
}

/** A turnip (kabu): a white ball with a little root and a tuft of leaves. `s` = its radius in meters. */
export function turnip(s = 0.06) {
  const g = new THREE.Group();
  part(g, geo.sphere(1, 20, 14), mat("#f7f3ea", { rough: 0.55 }), 0, 0, 0, { sx: s, sy: s * 0.9, sz: s });
  part(g, geo.cone(1, 1, 12), mat("#efe9dc", { rough: 0.55 }), 0, -s * 1.05, 0, {
    sx: s * 0.28,
    sy: s * 0.6,
    sz: s * 0.28,
    rx: Math.PI,
  });
  part(g, geo.sphere(1, 12, 8), mat("#d9e6b8", { rough: 0.6 }), 0, s * 0.72, 0, {
    sx: s * 0.45,
    sy: s * 0.25,
    sz: s * 0.45,
  });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const stem = group(g, 0, s * 0.8, 0, a);
    stem.rotation.x = 0.35 + (i % 2) * 0.2;
    part(stem, geo.cyl(0.08, 0.1, 1, 5), mat("#8fbf6a"), 0, s * 0.9, 0, { sx: s, sy: s * 1.8, sz: s });
    part(stem, geo.sphere(1, 10, 8), mat(i % 2 ? LEAF : LEAF_DARK), 0, s * 2.1, 0, {
      sx: s * 0.6,
      sy: s * 1.1,
      sz: s * 0.18,
    });
  }
  return flatten(g);
}

export const VEG_MODEL: Record<Veg, () => THREE.Object3D> = {
  tomato: () => tomato(3),
  potato: () => potato(),
  carrot,
  persimmon,
  turnip: () => turnip(0.07),
};

/**
 * Wooden crates in front of Jiji's shed, one per vegetable, filling up with everything she has
 * picked (saved, so they stay full). `add()` throws a vegetable in from wherever it was picked.
 * The giant turnip, once pulled, sits beside them.
 */
export class Harvest {
  readonly save: FieldSave = loadField();
  private crates = new Map<Veg, { g: THREE.Group; shown: number }>();
  private flying: {
    m: THREE.Object3D;
    from: THREE.Vector3;
    to: THREE.Vector3;
    t: number;
    dur: number;
    h: number;
    kind: Veg;
    spin: THREE.Vector3;
  }[] = [];
  private trophy: THREE.Object3D;

  constructor(
    private ctx: GameCtx,
    at: { x: number; z: number },
  ) {
    const kinds: Veg[] = ["tomato", "carrot", "potato", "persimmon"];
    const wood = mat("#b98b5e", { rough: 0.9 });
    const dark = mat("#8f6a45", { rough: 0.9 });
    kinds.forEach((k, i) => {
      const g = group(ctx.scene, at.x + i * 0.72, 0, at.z);
      // Slatted sides, open top.
      part(g, geo.box(0.58, 0.03, 0.42), dark, 0, 0.05, 0);
      // Low sides, so the pile shows.
      for (const sz of [-0.21, 0.21])
        for (const y of [0.08, 0.16]) part(g, geo.box(0.6, 0.07, 0.025), wood, 0, y, sz, { shadow: y > 0.1 });
      for (const sx of [-0.29, 0.29])
        for (const y of [0.08, 0.16]) part(g, geo.box(0.025, 0.07, 0.44), wood, sx, y, 0, { shadow: false });
      ctx.physics.box(g.position.x, 0.1, g.position.z, 0.31, 0.1, 0.23);
      // What's inside: a holder for the pile (dynamic, it grows).
      const pile = group(g, 0, 0, 0);
      pile.userData.dynamic = true;
      this.crates.set(k, { g: pile, shown: 0 });
      this.fill(k);
    });
    // The giant turnip she pulled, lying on its side next to the crates.
    this.trophy = turnip(0.32);
    this.trophy.position.set(at.x - 0.75, 0.3, at.z + 0.1);
    this.trophy.rotation.set(0.2, 0.6, 1.25);
    this.trophy.userData.dynamic = true;
    this.trophy.visible = this.save.harvest.turnip > 0;
    ctx.scene.add(this.trophy);
    ctx.updaters.push((dt) => this.update(dt));
  }

  /** Show up to two layers of what's been picked. */
  private fill(k: Veg) {
    const c = this.crates.get(k)!;
    const want = Math.min(24, this.save.harvest[k]);
    while (c.shown < want) {
      const i = c.shown++;
      const layer = Math.floor(i / 12);
      const j = i % 12;
      const m = VEG_MODEL[k]();
      const x = ((j % 4) - 1.5) * 0.13 + (layer ? 0.06 : 0);
      const z = (Math.floor(j / 4) - 1) * 0.12 + (layer ? 0.05 : 0);
      m.position.set(x, 0.12 + layer * 0.08, z);
      m.rotation.set((j * 0.7) % 0.6, j * 1.3, (j * 0.4) % 0.5);
      c.g.add(m);
    }
    flatten(c.g);
  }

  /** Where the next one lands. */
  private slot(k: Veg, out: THREE.Vector3) {
    const c = this.crates.get(k);
    if (!c) return out.set(this.trophy.position.x, 0.4, this.trophy.position.z);
    c.g.parent!.getWorldPosition(out);
    out.y = 0.2 + Math.min(1, Math.floor(c.shown / 12)) * 0.09;
    return out;
  }

  /** Throw one vegetable from `from` into its crate (it counts once it lands). */
  add(kind: Veg, from: THREE.Vector3, delay = 0) {
    const m = VEG_MODEL[kind]();
    m.userData.dynamic = true;
    m.position.copy(from);
    m.visible = delay <= 0;
    this.ctx.scene.add(m);
    const to = this.slot(kind, new THREE.Vector3());
    const d = Math.hypot(to.x - from.x, to.z - from.z);
    this.flying.push({
      m,
      from: from.clone(),
      to,
      t: -delay,
      dur: 0.55 + Math.min(0.9, d * 0.08),
      h: 0.8 + d * 0.12,
      kind,
      spin: new THREE.Vector3(Math.random() * 8 - 4, Math.random() * 8 - 4, 0),
    });
  }

  /** The giant turnip came out: count it, and it'll be lying by the crates from now on. */
  addTurnip() {
    this.save.harvest.turnip++;
    writeField(this.save);
  }

  count(kind: Veg) {
    return this.save.harvest[kind];
  }

  private update(dt: number) {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      f.t += dt;
      if (f.t < 0) continue;
      if (!f.m.visible) {
        f.m.visible = true;
        this.ctx.sfx.pop();
      }
      const u = Math.min(1, f.t / f.dur);
      f.m.position.lerpVectors(f.from, f.to, u);
      f.m.position.y += 4 * u * (1 - u) * f.h;
      f.m.rotation.x += f.spin.x * dt;
      f.m.rotation.y += f.spin.y * dt;
      if (u >= 1) {
        this.flying.splice(i, 1);
        f.m.removeFromParent();
        this.save.harvest[f.kind]++;
        writeField(this.save);
        this.fill(f.kind);
        this.ctx.sfx.tone(700 + Math.random() * 200, 0.07, { type: "triangle", vol: 0.05, slideTo: 1100 });
        for (let k = 0; k < 5; k++)
          this.ctx.fx.sparkle.spawn(
            f.to.clone(),
            new THREE.Vector3((Math.random() - 0.5) * 1.2, 1 + Math.random(), (Math.random() - 0.5) * 1.2),
            { life: 0.5, size: 0.04, grav: 5, color: k % 2 ? "#fff3a6" : "#ffffff" },
          );
      }
    }
  }
}
