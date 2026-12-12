import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { m4 } from "../../engine/kit";
import { groveOf } from "./grove";
import type { GameCtx } from "../context";
import { VARIANTS, growTree, type GrowOpts, type TreeKind, type TreeModel } from "./species";

export { TREE_KINDS, VARIANTS, KAKI_SIZE, addKaki, type TreeKind, type TreeModel } from "./species";

/**
 * Trees for every level. `plantTree` puts one in the world: each tree is a single geometry with
 * vertex colors and one shared material, and the world's trees of a kind and variant are drawn
 * instanced (see `Grove`), so a forest costs a few draw calls. Their crowns sway a little in the wind, in the
 * vertex shader. `treeObject` gives one as plain meshes, for a tree the level animates.
 */

const models = new Map<string, TreeModel>();
const merged = new Map<string, THREE.BufferGeometry>();

/** Variant `v` of a kind (grown once, then cached). */
export function treeModel(kind: TreeKind, v = 0, o: GrowOpts = {}) {
  const key = `${kind}:${v % VARIANTS}:${o.fruit === false ? "bare" : ""}:${o.lite ? "lite" : ""}:${o.seeThrough ? "see" : ""}`;
  let m = models.get(key);
  if (!m) {
    m = growTree(kind, v % VARIANTS, o);
    models.set(key, m);
  }
  return m;
}

/** Wood and crown in one geometry, for instancing. */
export function treeGeometry(kind: TreeKind, v: number, lite = false) {
  const key = `${kind}:${v}:${lite}`;
  let g = merged.get(key);
  if (!g) {
    const m = treeModel(kind, v, { lite });
    g = mergeGeometries([m.wood, m.crown])!;
    g.computeBoundingSphere();
    merged.set(key, g);
  }
  return g;
}

const uTime = { value: 0 };
let shared: THREE.MeshStandardMaterial | null = null;
const timed = new WeakSet<object>();

/** Keep the wind going in this world (once per world). Planting does it; call it for trees built without a ctx. */
export function treeWind(ctx: GameCtx) {
  if (timed.has(ctx.updaters)) return;
  timed.add(ctx.updaters);
  ctx.updaters.push((_dt, t) => (uTime.value = t));
}

/**
 * The material trees are drawn with: vertex colors, and wind in the vertex shader. Each vertex
 * moves by its `sway` (0 at the foot of the trunk, 1 at the top of the crown), so trunk, limbs and
 * leaves bend together and nothing comes apart. The phase comes from where the tree stands.
 */
export function treeMaterial(o: { transparent?: boolean } = {}) {
  if (!o.transparent && shared) return shared;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  if (o.transparent) m.transparent = true;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTreeTime = uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTreeTime;\nattribute float sway;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          #ifdef USE_INSTANCING
            vec2 at = instanceMatrix[3].xz;
          #else
            vec2 at = modelMatrix[3].xz;
          #endif
          float ph = at.x * 0.31 + at.y * 0.17;
          float t = uTreeTime;
          float gust = 0.75 + 0.25 * sin(t * 0.23 + ph * 0.5);
          float w = sway * gust;
          transformed.x += w * (sin(t * 0.9 + ph) * 0.055 + sin(t * 2.1 + ph * 1.7) * 0.015);
          transformed.z += w * (sin(t * 0.7 + ph * 1.3) * 0.04);
          // Leaves shiver a little on their own.
          transformed += normal * sway * sin(t * 4.3 + dot(position, vec3(3.1, 2.3, 2.7))) * 0.012;
        }`,
      );
  };
  m.customProgramCacheKey = () => "tree-wind-1";
  if (!o.transparent) shared = m;
  return m;
}
export interface PlantOpts {
  /** Scale (1 = the kind's natural size). */
  s?: number;
  /** Ground height. */
  y?: number;
  /** Facing; random when there's a `rnd`. */
  ry?: number;
  /** Which variant; random when there's a `rnd`, else 0. */
  variant?: number;
  rnd?: () => number;
  /** Give it a trunk collider (default). */
  solid?: boolean;
  /** Keep grass off its foot (default). */
  block?: boolean;
  /** Tint, multiplied over its colors (a little variety between trees of one variant). */
  tint?: THREE.ColorRepresentation;
  /** The lighter build, for trees only seen from afar. */
  lite?: boolean;
}

const BUILDS = {
  full: (kind: TreeKind, v: number) => treeGeometry(kind, v),
  lite: (kind: TreeKind, v: number) => treeGeometry(kind, v, true),
  material: () => treeMaterial(),
};

/**
 * Plant a tree at (x, z), with a trunk collider. It's drawn by the world's `Grove` (instanced, full
 * build near the camera, lite build farther out and for its shadow) when `ctx.inst` is flushed,
 * which the session does after `build`.
 */
export function plantTree(ctx: GameCtx, kind: TreeKind, x: number, z: number, o: PlantOpts = {}) {
  const rnd = o.rnd;
  const v = o.variant ?? (rnd ? Math.floor(rnd() * VARIANTS) : 0);
  const s = o.s ?? 1;
  const y = o.y ?? 0;
  const ry = o.ry ?? (rnd ? rnd() * Math.PI * 2 : 0);
  let tint = o.tint;
  if (tint === undefined && rnd) {
    const k = 0.94 + rnd() * 0.08;
    tint = new THREE.Color(k, k * (0.98 + rnd() * 0.04), k * (0.96 + rnd() * 0.04));
  }
  groveOf(ctx, BUILDS).add(kind, v, m4(x, y, z, ry, s), tint === undefined ? null : new THREE.Color(tint), !!o.lite);
  const m = treeModel(kind, v, { lite: o.lite });
  if (o.solid ?? true) ctx.physics.cylinder(x, y + (m.trunk.h * s) / 2, z, (m.trunk.h * s) / 2, m.trunk.r * s);
  if (o.block ?? true) {
    const r = m.trunk.r * s + 0.3;
    ctx.blocked.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r });
  }
  treeWind(ctx);
  return m;
}

/**
 * One tree as plain meshes (wood, crown) in a group at the origin, for a tree the level moves or
 * fades. The group is marked dynamic so static batching leaves it alone (it would drop the sway).
 */
export function treeObject(
  ctx: GameCtx | null,
  kind: TreeKind,
  v = 0,
  o: GrowOpts & { transparentCrown?: boolean } = {},
) {
  const m = treeModel(kind, v, { ...o, seeThrough: o.seeThrough ?? o.transparentCrown });
  const g = new THREE.Group();
  g.userData.dynamic = true;
  const wood = new THREE.Mesh(m.wood, treeMaterial());
  const crown = new THREE.Mesh(m.crown, treeMaterial({ transparent: o.transparentCrown }));
  for (const mesh of [wood, crown]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  if (ctx) treeWind(ctx);
  return { group: g, wood, crown, model: m };
}

/** Every kind's name, for pickers. */
export const TREE_NAMES: Record<TreeKind, string> = {
  keyaki: "Keyaki (shade tree)",
  sakura: "Sakura (cherry)",
  kaki: "Kaki (persimmon)",
  momiji: "Momiji (maple)",
  matsu: "Matsu (garden pine)",
  linden: "Linden (Vienna street)",
  raintree: "Rain tree (Bangkok)",
};
