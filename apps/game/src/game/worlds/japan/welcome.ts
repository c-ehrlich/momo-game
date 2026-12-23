import * as THREE from "three";
import type { GameCtx } from "../../context";
import { ESCORTS, Escort, escortStage } from "../../escort";
import { person } from "../vienna/quests/stage";

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** On the platform with her, on the side the steps are. */
const OFF = at(10.8, 0.9, -28.5);
/** Down the platform steps, along the road through the paddies, round the bakery's corner and in at her gate. */
const HOME = [
  at(10.6, 0.9, -28.85),
  at(8.7, 0, -28.85),
  at(8.3, 0, -27.75),
  at(5.6, 0, -26.5),
  at(5.4, 0, -3),
  at(6.8, 0, -0.6),
  at(25.4, 0, -0.6),
  at(27.6, 0, -2.2),
  at(28.1, 0, -4.4),
];

/** Mama is walking her home from the station. */
export const walkingHome = (ctx: GameCtx) =>
  escortStage(ctx.story, "japan") === "city" && ctx.quests.state("packing").done;

/**
 * The first time she flies home (`game/escort.ts`): Mama got off the train with her and walks her
 * home, to `door` (her house's front door). Inside it goes on in `home/welcome.ts`.
 */
export function mamaWalksHome(ctx: GameCtx, door: THREE.Vector3, bounds: (p: THREE.Vector3) => void) {
  if (!walkingHome(ctx)) return;
  const { who, outfit } = ESCORTS.japan;
  const mama = person(ctx, who, outfit, OFF, Math.PI / 2, bounds);
  const escort = new Escort(ctx, who, mama);
  escort.guide();
  void (async () => {
    await escort.until(() => ctx.story.free);
    // Coming out of her own door again: Mama is waiting there.
    if (ctx.playerPos.distanceTo(door) < 4) mama.player.teleport(HOME.at(-1)!.x, 0, HOME.at(-1)!.z);
    else {
      await escort.flow.sleep(0.8);
      await escort.talk("escort.japan.city", { yaw: 0.35 });
      await escort.walk(HOME);
    }
    mama.say(["🏠"], Infinity);
    escort.guide(() => door);
  })();
}
