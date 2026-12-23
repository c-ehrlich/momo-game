import * as THREE from "three";
import { geo, mat, part } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { escortStage } from "../../escort";
import { QuestGiver } from "../../quests/giver";
import { keepsakePicture } from "../../quests/keepsake";
import { SHED_BOARD, type FieldEnv } from "./field";

/**
 * Jiji's Travel Wall, at home (the quest is `game/quests/travelWall.ts`, the lines
 * `game/talk/travelWall.ts`). Jiji asks on Konan's platform before her first trip; back in his
 * field, he takes a photo of Vienna and one of Bangkok, each picked from her album, and they go up
 * on the corkboard in his shed for good, next to the scarecrow photo.
 */
export function travelWall(ctx: GameCtx, env: FieldEnv) {
  const { jiji } = env;
  const state = () => ctx.quests.state("travelWall");
  new QuestGiver(ctx, "travelWall", jiji, {
    priority: 1,
    // A game has him, or he's off with her; once it's done he's her walking buddy again (`🤝`).
    busy: () => jiji.busy || jiji.following || state().done,
    // Her first flight home: he's in the kitchen to welcome her (`welcome.ts`).
    away: () => escortStage(ctx.story, "japan") === "city",
    near: () => Math.hypot(ctx.playerPos.x - jiji.pos.x, ctx.playerPos.z - jiji.pos.z) < 3 && ctx.playerPos.x < -7.6,
  });
  // Pinned on his corkboard, a little crooked, each with a red pin.
  for (const [i, city] of (["vienna", "bangkok"] as const).entries()) {
    const frame = new THREE.Group();
    frame.position.copy(SHED_BOARD.pos).add(new THREE.Vector3(i * 0.42 - 0.02, 0.0, 0.012));
    frame.rotation.z = i ? 0.06 : -0.04;
    part(frame, geo.box(0.36, 0.27, 0.01), mat("#ffffff", { rough: 0.8 }), 0, 0, 0, { shadow: false });
    part(frame, geo.sphere(0.02, 8, 6), mat("#d6453d"), 0, 0.12, 0.012, { shadow: false });
    ctx.scene.add(frame);
    keepsakePicture(ctx, `travelWall.${city}`, frame, { w: 0.32, h: 0.213, z: 0.007 });
  }
}
