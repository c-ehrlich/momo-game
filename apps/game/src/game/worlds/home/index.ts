import * as THREE from "three";
import { mat, seeded } from "../../../engine/kit";
import type { Surface } from "../../../engine/audio";
import type { GameCtx } from "../../context";
import { buildClouds, buildMountains, rectBounds } from "../../scenery";
import type { BuiltWorld } from "../types";
import { buildShell, inRect, FLOOR, BATH, BEDROOM, DOMA, DOOR_X, ENGAWA, HOUSE, LIVING } from "./shell";
import { genkan } from "./genkan";
import { kitchen } from "./kitchen";
import { living, CAT_SPOT } from "./living";
import { bedroom, BED } from "./bedroom";
import { bath, TUB } from "./bath";
import { GARDEN, garden, pondD } from "./garden";
import { field, FIELD } from "./field";
import { dinner } from "./dinner";
import { intro } from "./intro";
import { scarecrowQuest } from "./scarecrow";
import { festivalAtHome } from "./festival";
import { travelWall } from "./travelWall";
import { packing } from "./packing";
import { welcomeHome } from "./welcome";
import { packScenery } from "./bits";

/**
 * Momo's house in Konan, entered through its front door on the bakery's street. A traditional
 * Japanese house, bigger inside than out: the genkan where shoes come off, a kitchen, a living
 * room with a kotatsu, her bedroom, the bathroom and toilet, a veranda, a garden with a koi
 * pond, and next door Jiji's vegetable field (`field/`). There are no ceilings: the camera looks down from above and the walls in front of it fade
 * away (`cutaway.ts`).
 */
export function build(ctx: GameCtx): BuiltWorld {
  const rnd = seeded(5);
  const { inst } = ctx;
  inst.define("canopy", new THREE.IcosahedronGeometry(1, 2), mat("#ffffff", { rough: 0.9 }));
  inst.define("rock", new THREE.IcosahedronGeometry(1, 1), mat("#ffffff", { rough: 0.95 }));

  const homeBounds = rectBounds(FIELD.x0, 7.35, -4.85, 11.25);
  const { sandals } = garden(ctx, rnd);
  const shell = buildShell(ctx);
  genkan(ctx, shell, sandals);
  const { table } = kitchen(ctx, shell);
  living(ctx, shell);
  bedroom(ctx, shell);
  bath(ctx, shell);
  const env = field(ctx, homeBounds);
  const { jiji, flow } = env;
  const { baba } = dinner(ctx, shell, table, jiji, flow, homeBounds);
  scarecrowQuest(ctx, env, baba);
  travelWall(ctx, env);
  const mama = packing(ctx, shell, homeBounds);
  const welcome = welcomeHome(ctx, { mama, baba, jiji });
  festivalAtHome(ctx, shell, baba, env.jiji);
  // A new game: Mama comes in with a present once she's up.
  const story = intro(ctx);
  buildClouds(ctx, rnd);
  buildMountains(ctx, rnd);
  inst.flush(ctx.scene);

  const indoors = (x: number, z: number) => inRect(HOUSE, x, z) || inRect(ENGAWA, x, z);
  const surfaceAt = (x: number, z: number, y: number): Surface => {
    if (y < 0 && pondD(x, z) < 0.8) return "paddy";
    if (x > TUB.x0 && x < TUB.x1 && z > TUB.z0 && z < TUB.z1 && y < FLOOR + 0.3) return "paddy";
    if (y > FLOOR - 0.12 && indoors(x, z)) {
      if (inRect(LIVING, x, z) || inRect(BEDROOM, x, z)) return "tatami";
      if (inRect(BATH, x, z)) return "stone";
      return "wood";
    }
    if (inRect(DOMA, x, z)) return "stone";
    if (Math.abs(x - DOOR_X) < 0.75 && z > 3.5) return "stone";
    return "grass";
  };

  return {
    packScenery,
    afterBake() {
      // bakeStatic has placed the scenery in world space. The walls and roof
      // opt out of that bake for visibility changes, but they never move.
      freezeTransforms(ctx.scene);
      for (const obj of shell.fixedRoots) freezeTransforms(obj);
    },
    // The day starts in her bedroom: asleep on the futon, and she gets up next to it.
    spawn: BED.stand,
    spawnYaw: 0,
    wake: { seat: BED.seat, yaw: BED.yaw, ...story },
    // `gate`: just inside the garden gate, facing the house, where she comes in from Konan (and
    // goes back out). `front`: just inside the front door, on the doma, facing into the house.
    entries: {
      gate: { pos: new THREE.Vector3(DOOR_X, 0, GARDEN.z1 - 2.2), yaw: 0 },
      front: { pos: new THREE.Vector3(DOOR_X, 0, 2.45), yaw: 0 },
    },
    // Back from her first flight: everyone welcomes her home.
    arrive: { gate: welcome },
    // The house and garden, plus Jiji's field to the west.
    bounds: homeBounds,
    surfaceAt,
    cats: [
      { x: CAT_SPOT.x, z: CAT_SPOT.z, y: CAT_SPOT.y, r: 0, nap: true, yaw: CAT_SPOT.yaw },
      { x: -3.5, z: 8.2, r: 2.2 },
    ],
    butterflies: [new THREE.Vector3(-3.5, 0, 7.5), new THREE.Vector3(5.5, 0, 10.2)],
    // Higher and a bit further back, looking down into the rooms; walls cut away instead of
    // pushing the camera in.
    camera: { distance: 5.8, pitch: 0.8, collide: false },
  };
}

/** Leave moving branches, including the wall clock, in charge of their own transforms. */
function freezeTransforms(obj: THREE.Object3D) {
  obj.matrixAutoUpdate = false;
  obj.matrixWorldAutoUpdate = false;
  for (const child of obj.children) if (!child.userData.dynamic) freezeTransforms(child);
}
