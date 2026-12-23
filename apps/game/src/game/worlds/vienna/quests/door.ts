import * as THREE from "three";
import { group } from "../../../../engine/kit";
import { t } from "../../../../i18n";
import { CLIPS } from "../../../anim/clips";
import type { GameCtx } from "../../../context";
import { doorway } from "../../../doors";
import { press } from "../../home/bits";
import { Hold, type Flow } from "../../home/field/flow";
import { CURB, OMI_DOOR } from "../plan";
import { DOOR, lionDoor } from "./models";
import type { Trail } from "./postcard";
import { hearts, person, sparkles, tween, v3 } from "./stage";

/** In front of the door, where she rings and where she comes out. */
const FRONT = v3(OMI_DOOR.x, CURB, OMI_DOOR.z - DOOR.deep - 0.75);

/**
 * Omi's front door in the Innenhof: green, with two brass lions, in a stone portal that stands out from
 * the wall so there's a little lit hall behind it. The first time she rings, the door opens and Omi
 * comes out, delighted (the last step of `quests/postcard.ts`); from then on it's a door like any
 * other, into Omi's flat (`worlds/omi/`).
 *
 * If she gets here before she has seen the other pictures (through the gateway from the stop it's
 * close), she has simply found it early: the rest of the trail counts as done.
 */
export function omiDoor(ctx: GameCtx, flow: Flow, trail: Trail, bounds: (p: THREE.Vector3) => void) {
  const { quests, story, sfx, physics } = ctx;
  const { giver } = trail;
  const door = lionDoor();
  const g = group(ctx.scene, OMI_DOOR.x, CURB, OMI_DOOR.z, Math.PI);
  g.add(door.root);
  const mid = OMI_DOOR.z - DOOR.deep / 2;
  for (const s of [-1, 1]) physics.box(OMI_DOOR.x + s * (DOOR.w / 2 + 0.17), CURB + 1.6, mid, 0.17, 1.6, DOOR.deep / 2);
  physics.box(OMI_DOOR.x, CURB + 3.1, mid, DOOR.w / 2 + 0.34, 0.5, DOOR.deep / 2);
  const shut = physics.box(OMI_DOOR.x, CURB + 1.3, OMI_DOOR.z - DOOR.deep + 0.12, DOOR.w / 2, 1.3, 0.05);

  const state = () => quests.state("postcard");
  quests.spot("omiDoor", () => FRONT, 2.1);
  let busy = false;

  const knock = async () => {
    sfx.clunk();
    await tween(ctx, 0.3, (k) => door.ring(Math.sin(k * Math.PI) * 0.7));
    sfx.clunk();
    await tween(ctx, 0.3, (k) => door.ring(Math.sin(k * Math.PI) * 0.7));
    sfx.bell();
  };

  const ring = async () => {
    const me = ctx.player?.();
    if (busy || !me) return;
    busy = true;
    if (!state().open) {
      await knock();
      busy = false;
      return;
    }
    story.cutscene(true);
    const hold = new Hold(me, v3(OMI_DOOR.x + 0.1, CURB, FRONT.z - 0.55), 0);
    ctx.stageCamera?.({
      at: v3(OMI_DOOR.x, CURB, FRONT.z + 0.1),
      yaw: Math.PI - 0.6,
      pitch: 0.16,
      zoom: 0.8,
      height: 1.25,
    });
    // Papa and Tobi came along: they watch from beside her.
    trail.standBy([
      { pos: v3(OMI_DOOR.x - 1.35, CURB, FRONT.z - 0.75), yaw: 0.6 },
      { pos: v3(OMI_DOOR.x - 1.75, CURB, FRONT.z - 1.7), yaw: 0.5 },
    ]);
    await flow.until(() => hold.there, 1.5);
    await knock();
    await flow.sleep(0.7);

    const omi = person(ctx, "omi", "navy", v3(OMI_DOOR.x, CURB, OMI_DOOR.z - 0.68), Math.PI, bounds);
    omi.player.avatar.root.visible = false;
    physics.world.removeCollider(shut, false);
    sfx.noise(0.5, { vol: 0.05, freq: 420, q: 3 });
    await tween(ctx, 0.75, (k) => {
      door.open(1 - (1 - k) ** 3);
      if (k > 0.35) omi.player.avatar.root.visible = true;
    });
    sfx.fanfare();
    await Promise.race([omi.walkTo(v3(OMI_DOOR.x, CURB, FRONT.z + 0.35), Math.PI), flow.sleep(2)]);
    omi.player.play(CLIPS.cheer, { loops: 1 });
    me.play(CLIPS.cheer, { loops: 1 });
    hearts(ctx, omi.pos.clone().setY(CURB + 1.8), 7);
    sparkles(ctx, omi.pos.clone().setY(CURB + 1.5), ["#ffd166", "#c9b2f2", "#ffffff"], 18);
    await flow.sleep(0.8);

    giver.cast.omi = omi.player;
    if (!state().asked) quests.ask("postcard");
    for (const early of ["fountain", "arch"] as const) if (!state().has(early)) quests.done("postcard", early);
    await giver.complete("door");
    hold.release();
    ctx.goTo({ to: "omi", entry: "front", icon: "🦁", label: t("level.omi") });
  };

  press(ctx, FRONT, "🔔", t("act.ring"), () => void ring(), {
    radius: 1.35,
    enabled: () => !busy && !state().done,
  });
  doorway(ctx, FRONT, "omi", "front", {
    icon: "🦁",
    label: t("level.omi"),
    radius: 1.2,
    enabled: () => !busy && state().done,
  });
  return {
    /** Coming out of Omi's: facing along the courtyard, with the door beside her. */
    entry: { pos: FRONT.clone().add(v3(0, 0, -0.55)), yaw: Math.PI / 2 - 0.25 },
    ring,
  };
}
