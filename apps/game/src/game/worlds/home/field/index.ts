import * as THREE from "three";
import { geo, mat, part, group, m4 } from "../../../../engine/kit";
import type { GameCtx } from "../../../context";
import { rectBounds } from "../../../scenery";
import { Flow } from "./flow";
import { Jiji } from "./jiji";
import { Harvest } from "./veg";
import { tomatoes } from "./tomato";
import { sweetPotatoes } from "./imo";
import { plantingBed } from "./plant";
import { persimmonTree } from "./persimmon";
import { giantTurnip } from "./turnip";
import { subjectOn } from "../../../snaps";

/**
 * Jiji's vegetable field, west of the house (out through the gap in the garden fence by the front
 * path). Rows along z: tomatoes on stakes, the planting bed, sweet potatoes, cabbages and leeks.
 * Behind them his shed with the harvest crates, a persimmon tree in the corner, and at the front
 * the giant turnip. Jiji hoes his patch at the end of the rows; each game borrows him.
 *
 * The games: pick the red tomatoes (not the green ones), dig up sweet potatoes, plant carrots and
 * water them (they grow while she's away), catch the persimmons he shakes down, and pull the giant
 * turnip, with the whole family lining up to help.
 */

/** Inside the field's low fence. */
export const FIELD = { x0: -16.8, x1: -7.5, z0: -4.75, z1: 11.25 };
/** The gap in the garden's west fence that leads out here. */
export const SIDE_GATE = { z0: 4.2, z1: 5.4 };
const ROWS = { z0: -0.2, z1: 6.7 };
const TOMATO_X = -9.6;
const PLOT_X = -11.0;
const IMO_X = -12.4;
const CABBAGE_X = -13.8;
const SHED = { x: -10.0, z: -3.95 };
const TREE = { x: -15.2, z: -2.3 };
const TURNIP = { x: -10.2, z: 9.1 };
const JIJI_HOME = { pos: new THREE.Vector3(-15.2, 0, 5.9), yaw: -Math.PI / 2 };

export const SOIL = "#9a7353";
const SOIL_DARK = "#86603f";

export function field(ctx: GameCtx, npcBounds?: (p: THREE.Vector3) => void) {
  const flow = new Flow(ctx);
  const bounds = npcBounds ?? rectBounds(FIELD.x0, FIELD.x1, FIELD.z0, FIELD.z1);
  ground(ctx);
  fence(ctx);
  shed(ctx);
  cabbages(ctx);
  const harvest = new Harvest(ctx, { x: SHED.x - 1.1, z: SHED.z + 1.35 });
  const jiji = new Jiji(ctx, flow, JIJI_HOME, bounds);
  subjectOn(ctx, "jiji", jiji.player.avatar.root, 0.55, new THREE.Vector3(0, 0.95, 0));
  const env = { ctx, flow, jiji, harvest };
  tomatoes(env, TOMATO_X, [0.4, 1.5, 2.6, 3.7, 4.8, 5.9]);
  plantingBed(env, PLOT_X, ROWS.z0 + 0.7, ROWS.z1 + 0.35);
  sweetPotatoes(env, IMO_X, [1.1, 3.25, 5.4]);
  persimmonTree(env, TREE.x, TREE.z);
  giantTurnip(env, TURNIP.x, TURNIP.z);
  // For poking from the console and automated checks.
  const w = window as unknown as { __field?: Record<string, unknown> };
  w.__field = { ...w.__field, jiji, harvest };
  return { ctx, jiji, harvest, flow } satisfies FieldEnv;
}

/** What every game in the field gets. */
export interface FieldEnv {
  ctx: GameCtx;
  flow: Flow;
  jiji: Jiji;
  harvest: Harvest;
}

/** Brown soil under the rows, a raised ridge for each row, and Jiji's rough patch where he hoes. */
function ground(ctx: GameCtx) {
  const soil = mat(SOIL, { rough: 1 });
  const dark = mat(SOIL_DARK, { rough: 1 });
  const x0 = CABBAGE_X - 0.75;
  const x1 = TOMATO_X + 0.75;
  part(ctx.scene, geo.box(x1 - x0, 0.02, ROWS.z1 - ROWS.z0 + 0.6), dark, (x0 + x1) / 2, 0.01, (ROWS.z0 + ROWS.z1) / 2, {
    shadow: false,
  });
  for (const x of [TOMATO_X, PLOT_X, IMO_X, CABBAGE_X]) {
    const len = ROWS.z1 - ROWS.z0;
    part(ctx.scene, geo.rbox(0.78, 0.16, len, 0.07), soil, x, 0.04, (ROWS.z0 + ROWS.z1) / 2);
    ctx.physics.box(x, 0.06, (ROWS.z0 + ROWS.z1) / 2, 0.39, 0.06, len / 2);
  }
  // Jiji's patch: freshly turned clods.
  const { pos } = JIJI_HOME;
  part(ctx.scene, geo.box(1.6, 0.02, 2.2), dark, pos.x - 0.9, 0.012, pos.z, { shadow: false });
  for (let i = 0; i < 14; i++)
    part(
      ctx.scene,
      geo.sphere(0.07, 6, 4),
      soil,
      pos.x - 0.3 - ((i * 0.37) % 1.3),
      0.02,
      pos.z - 0.9 + ((i * 0.53) % 1.8),
      { sy: 0.5, shadow: false },
    );
  // Stepping stones from the front path out through the gap in the fence.
  const stone = mat("#a39d93");
  for (let x = -6.3; x > -9.2; x -= 0.8)
    part(ctx.scene, geo.cyl(0.24, 0.27, 0.05, 12), stone, x, 0.03, 4.8 + (Math.round(x) % 2 ? 0.08 : -0.08), {
      sz: 0.75,
      shadow: false,
    });
}

/** A low post-and-rail fence round the field (the camera looks over it). */
function fence(ctx: GameCtx) {
  const wood = mat("#9b7a55", { rough: 0.9 });
  const run = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az);
    const rot = Math.atan2(-(bz - az), bx - ax);
    for (let s = 0; s <= L + 0.01; s += 1.5)
      part(ctx.scene, geo.box(0.08, 0.8, 0.08), wood, ax + ((bx - ax) * s) / L, 0.4, az + ((bz - az) * s) / L);
    for (const y of [0.35, 0.65])
      part(ctx.scene, geo.box(L, 0.05, 0.04), wood, (ax + bx) / 2, y, (az + bz) / 2, { ry: rot, shadow: false });
  };
  const x0 = FIELD.x0 - 0.2;
  const z0 = FIELD.z0 - 0.2;
  const z1 = FIELD.z1 + 0.25;
  run(x0, z0, x0, z1);
  run(x0, z1, -7.5, z1);
  run(x0, z0, -7.0, z0);
}

/**
 * Jiji's tool shed: three board walls under a tin roof, open to the field at the front, so his
 * corkboard on the back wall shows (`travelWall.ts` pins her photos on it). Shelves with pots, tools
 * on hooks, a broom leaning outside. The old bucket by the front is the scarecrow's head
 * (`scarecrow.ts` makes it a pickup).
 */
function shed(ctx: GameCtx) {
  const g = group(ctx.scene, SHED.x, 0, SHED.z);
  const board = mat("#8a6a4c", { rough: 0.9 });
  const trim = mat("#5e4632", { rough: 0.9 });
  const W = 2.2;
  const D = 1.3;
  // Back wall and the two sides, battened outside.
  part(g, geo.box(W, 1.95, 0.08), board, 0, 0.975, -D / 2 + 0.04);
  for (let i = 0; i < 10; i++)
    part(g, geo.box(0.02, 1.95, 0.02), trim, -1.0 + i * 0.22, 0.975, -D / 2 - 0.01, { shadow: false });
  for (const s of [-1, 1]) {
    part(g, geo.box(0.08, 1.95, D), board, s * (W / 2 - 0.04), 0.975, 0);
    part(g, geo.box(0.1, 2.25, 0.1), trim, s * (W / 2 - 0.04), 1.12, D / 2 - 0.05);
    ctx.physics.box(SHED.x + s * (W / 2 - 0.04), 0.975, SHED.z, 0.04, 0.975, D / 2);
  }
  ctx.physics.box(SHED.x, 0.975, SHED.z - D / 2 + 0.04, W / 2, 0.975, 0.04);
  // Packed earth floor, and the roof: higher at the open front so the back wall shows.
  part(g, geo.box(W - 0.16, 0.02, D - 0.1), mat("#8f7356", { rough: 1 }), 0, 0.01, 0.02, { shadow: false });
  part(g, geo.box(2.5, 0.06, 1.75), mat("#7b8a93", { rough: 0.5 }), 0, 2.12, 0.1, { rx: 0.28 });
  part(g, geo.box(W, 0.1, 0.1), trim, 0, 2.27, D / 2 - 0.05, { shadow: false });
  // A shelf on the west wall with pots and a watering can.
  const shelf = mat("#9b7a55", { rough: 0.85 });
  for (const y of [0.55, 1.05]) part(g, geo.box(0.32, 0.04, 1.0), shelf, -W / 2 + 0.24, y, -0.05, { shadow: false });
  const clay = mat("#c27a52", { rough: 0.8 });
  for (const [y, z] of [
    [0.6, -0.35],
    [0.6, -0.1],
    [1.1, 0.25],
  ])
    part(g, geo.cyl(0.07, 0.05, 0.1, 10), clay, -W / 2 + 0.24, y + 0.05, z, { shadow: false });
  part(g, geo.cyl(0.08, 0.08, 0.14, 10), mat("#5aa86a", { rough: 0.5 }), -W / 2 + 0.24, 1.15, -0.25, { shadow: false });
  // Tools hanging on the east wall: a sickle and a rake.
  const wood = mat("#a57b4f", { rough: 0.7 });
  part(g, geo.cyl(0.015, 0.015, 1.1, 6), wood, W / 2 - 0.12, 1.05, -0.2, { rz: 0.06 });
  part(g, geo.box(0.02, 0.04, 0.3), mat("#8e959c", { rough: 0.4 }), W / 2 - 0.13, 0.5, -0.2);
  part(g, geo.cyl(0.012, 0.012, 0.45, 6), wood, W / 2 - 0.12, 1.25, 0.25);
  part(g, geo.torus(0.07, 0.01, Math.PI), mat("#8e959c", { rough: 0.4 }), W / 2 - 0.12, 1.5, 0.3, { ry: Math.PI / 2 });
  // His corkboard on the back wall, inside.
  part(g, geo.rbox(1.5, 0.75, 0.03, 0.01), mat("#c9955f", { rough: 0.95 }), 0.1, 1.2, -D / 2 + 0.1, { shadow: false });
  part(g, geo.box(1.56, 0.81, 0.02), trim, 0.1, 1.2, -D / 2 + 0.085, { shadow: false });
  // A broom leaning by the front.
  part(g, geo.cyl(0.015, 0.015, 1.3, 6), mat("#a57b4f"), 1.25, 0.65, 0.75, { rz: 0.25 });
  part(g, geo.cone(0.1, 0.3, 8), mat("#d9c27a"), 1.42, 0.12, 0.75, { rz: 0.25 });
}

/** On Jiji's corkboard in his shed: where pictures go (world space, facing +z), left to right. */
export const SHED_BOARD = {
  pos: new THREE.Vector3(SHED.x + 0.1, 1.2, SHED.z - 0.65 + 0.12),
  w: 1.5,
  h: 0.75,
};
/** By the shed's front: his old bucket, and where to stand to take it. */
export const SHED_BUCKET = new THREE.Vector3(SHED.x + 1.45, 0, SHED.z + 0.25);
/** Where Jiji raises the scarecrow, at the south end of his rows. */
export const SCARECROW_POST = new THREE.Vector3(-13.3, 0, 8.7);
/** Over his rows, where the crows come down to peck. */
export const CROW_AREA = { x: -11.8, z: 3.3, r: 2.4 };

/** The last row: round cabbages and a line of leeks, just to look at. */
function cabbages(ctx: GameCtx) {
  const outer = mat("#8cc06a", { rough: 0.8 });
  const inner = mat("#c8e39a", { rough: 0.8 });
  for (let z = ROWS.z0 + 0.4; z < ROWS.z1 - 0.2; z += 0.75) {
    const x = CABBAGE_X + (Math.round(z * 4) % 2 ? 0.15 : -0.15);
    part(ctx.scene, geo.sphere(0.22, 10, 8), outer, x, 0.2, z, { sy: 0.55 });
    part(ctx.scene, geo.sphere(0.14, 10, 8), inner, x, 0.27, z, { sy: 0.8 });
    for (let i = 0; i < 4; i++)
      part(ctx.scene, geo.sphere(0.13, 8, 6), outer, x + Math.cos(i * 1.6) * 0.15, 0.17, z + Math.sin(i * 1.6) * 0.15, {
        sy: 0.35,
        ry: i,
        shadow: false,
      });
  }
  ctx.inst.define("leek", geo.cyl(0.018, 0.022, 0.5, 5), mat("#ffffff", { rough: 0.7 }));
  for (let z = ROWS.z0 + 0.3; z < ROWS.z1; z += 0.22) {
    ctx.inst.add("leek", m4(CABBAGE_X + 0.3, 0.3, z, 0, 1, 1, 1, 0.05, (z * 7) % 0.2), "#7dbb5c");
    ctx.inst.add("leek", m4(CABBAGE_X + 0.3, 0.14, z, 0, 1.05, 0.3, 1.05), "#f2f0e2");
  }
}
