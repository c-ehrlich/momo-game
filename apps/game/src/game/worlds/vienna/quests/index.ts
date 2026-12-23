import type * as THREE from "three";
import type { GameCtx } from "../../../context";
import type { CatHome } from "../../../critters";
import { Flow } from "../../home/field/flow";
import type { Spot } from "../../types";
import { cake } from "./cake";
import { omiDoor } from "./door";
import { AT_STOP, postcard } from "./postcard";
import { IN_COURT, snow } from "./snow";
import { person, turnTo } from "./stage";

/**
 * Vienna's three quests: Omi's Postcard (`postcard.ts`, `door.ts`), Kaffeehaus with Omi (`cake.ts`,
 * and her flat in `worlds/omi/`) and Let's get Papa! (`snow.ts`). Papa and his brother Tobi wait at
 * the tram stop (the first time, Tobi gets off the tram with her) and follow her until the postcard has
 * led her to Omi's door; after that they're in the Innenhof.
 */
export function viennaQuests(ctx: GameCtx, bounds: (p: THREE.Vector3) => void) {
  const flow = new Flow(ctx);
  const met = ctx.quests.state("postcard").done;
  const at = met ? IN_COURT : AT_STOP;
  const papa = person(ctx, "papa", "winter", at.papa.pos, at.papa.yaw, bounds);
  const tobi = person(ctx, "tobi", "winter", at.tobi.pos, at.tobi.yaw, bounds);

  const outing = cake(ctx, flow, bounds);
  const game = snow(ctx, flow, papa, tobi, { here: met, quiet: outing.out });
  const card = postcard(ctx, flow, papa, tobi, () => game.busy() || ctx.held().kind === "snowball");
  const door = omiDoor(ctx, flow, card, bounds);
  // At the stop they turn to her while she's near (then they walk along with her).
  if (!met)
    ctx.updaters.push((dt) => {
      for (const [who, yaw] of [
        [papa, AT_STOP.papa.yaw],
        [tobi, AT_STOP.tobi.yaw],
      ] as const)
        if (!who.following && !who.player.directed) turnTo(ctx, who, dt, yaw);
    });

  // The courtyard's cat lives by the benches. Until the snowball game is over it sits there and watches:
  // coming along, it would always be nearer to her than the snow pile, and she'd pet it instead.
  const yardCat: CatHome = { x: 32.8, z: 33, r: 1.3, yaw: -Math.PI / 2 };
  const settle = () => (yardCat.stay = met && !ctx.quests.state("snow").done);
  settle();
  ctx.quests.onChange(settle);

  (window as unknown as { __vienna?: unknown }).__vienna = { papa, tobi, card, door, flow };
  return {
    yardCat,
    entries: { omi: door.entry } satisfies Record<string, Spot>,
    /** The café's counter is waiting for her order. */
    ordering: outing.atCounter,
  };
}
