import * as THREE from "three";
import { group } from "../../../engine/kit";
import { t } from "../../../i18n";
import { CLIPS } from "../../anim/clips";
import type { GameCtx } from "../../context";
import { doorway } from "../../doors";
import { buildPerson } from "../../family/person";
import { personById } from "../../family/specs";
import { QuestGiver } from "../../quests/giver";
import { subjectOn } from "../../snaps";
import type { BuiltWorld } from "../types";
import { Npc } from "../home/field/flow";
import { DOOR_AT, OMI_AT, ROOM, rooms } from "./rooms";

/**
 * Omi's flat in Vienna, behind the green door with the lions in the Innenhof. A placeholder until it
 * gets a proper design: a living room (sofa, table, tiled stove, a window onto snowy roofs, and the
 * wall where keepsake photos hang) and a small kitchen. `rooms.ts` builds them; this puts Omi in and
 * has her ask for cake (`quests/cake.ts`; the outing itself is `vienna/quests/cake.ts`).
 */
export function build(ctx: GameCtx): BuiltWorld {
  rooms(ctx, group(ctx.scene));

  const bounds = (p: THREE.Vector3) => {
    p.x = THREE.MathUtils.clamp(p.x, ROOM.x0 + 0.3, ROOM.x1 - 0.3);
    p.z = THREE.MathUtils.clamp(p.z, ROOM.z0 + 0.3, ROOM.z1 - 0.3);
  };
  doorway(ctx, new THREE.Vector3(DOOR_AT.x, 0, DOOR_AT.z - 0.45), "vienna", "omi", {
    icon: "🚪",
    label: t("door.out"),
    radius: 0.85,
  });
  omi(ctx, bounds);

  const front = new THREE.Vector3(DOOR_AT.x, 0, DOOR_AT.z - 1.2);
  return {
    spawn: front,
    spawnYaw: 0,
    // Just inside the front door, facing the room.
    entries: { front: { pos: front, yaw: 0 } },
    bounds,
    surfaceAt: () => "wood",
    // Like Momo's house: from higher up, through walls that fade away.
    camera: { distance: 5.6, pitch: 0.8, collide: false },
  };
}

/** Omi, at home: she asks for cake, and once she's asked she comes along. */
function omi(ctx: GameCtx, bounds: (p: THREE.Vector3) => void) {
  const { quests, story } = ctx;
  // Before the postcard led here (a dev link), nobody's home yet.
  const def = personById("omi")!;
  const body = new Npc(ctx, buildPerson(def.look, def.outfits[0]), OMI_AT.pos, OMI_AT.yaw, bounds);
  subjectOn(ctx, "omi", body.player.avatar.root, 0.5, new THREE.Vector3(0, 1, 0));
  const state = () => quests.state("cake");
  const out = () => state().asked && !state().done;

  let here = 0;
  const giver = new QuestGiver(ctx, "cake", body, {
    // A moment to look around first.
    near: () => here > 2.2 && Math.hypot(ctx.playerPos.x - body.pos.x, ctx.playerPos.z - body.pos.z) < 2.6,
    busy: () => body.following,
  });
  let wave = 6;
  ctx.updaters.push((dt) => {
    if (story.free) here += dt;
    const me = ctx.player?.();
    if (!me) return;
    if (out() && !giver.busy) {
      if (!body.following) body.followLeader(me, { slot: [-0.9, -0.5] });
      return;
    }
    // She turns to her, and waves when she comes in.
    const d = Math.hypot(me.pos.x - body.pos.x, me.pos.z - body.pos.z);
    const yaw = d < 4 ? Math.atan2(me.pos.x - body.pos.x, me.pos.z - body.pos.z) : OMI_AT.yaw;
    const turn = Math.atan2(Math.sin(yaw - body.player.yaw), Math.cos(yaw - body.player.yaw));
    body.player.yaw += turn * (1 - Math.exp(-4 * dt));
    wave += dt;
    if (wave > 6.6 && d < 4.5 && story.free && !giver.busy) {
      wave = -14;
      body.player.play(CLIPS.wave, { loops: 1 });
    }
  });

  // For the console and automated checks.
  (window as unknown as { __omi?: unknown }).__omi = { body, giver };
}
