import * as THREE from "three";
import type { GameCtx } from "../../context";
import { Escort, escortDone, escortStage } from "../../escort";
import type { Npc } from "./field/flow";
import type { Jiji } from "./field/jiji";
import { DOOR_X, FLOOR } from "./shell";

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Inside the garden gate, ahead of her. */
const GATE = at(DOOR_X + 0.9, 0, 6.4);
/** Up the path, in through the genkan and the living room to the kitchen, past where she'll stand. */
const IN = [
  at(DOOR_X, 0, 5.2),
  at(DOOR_X, 0, 2.6),
  at(DOOR_X, FLOOR, 0.9),
  at(-2.85, FLOOR, 0.6),
  at(-2.9, FLOOR, -1),
  at(-2.45, FLOOR, -2.4),
];
/** Baba and Jiji in the kitchen, turned to the door. */
const BABA = at(-3.15, FLOOR, -3.6);
const JIJI = at(-3.8, FLOOR, -3.55);

/**
 * The first time she flies home, the last part (`game/escort.ts`, after `japan/welcome.ts`): Mama
 * leads her in from the garden gate to the kitchen, where Baba and Jiji welcome her back. Returns
 * the scene for coming in at the gate (`BuiltWorld.arrive`).
 */
export function welcomeHome(ctx: GameCtx, o: { mama: Npc | null; baba: Npc; jiji: Jiji }) {
  const { baba, jiji, mama } = o;
  if (escortStage(ctx.story, "japan") !== "city") return () => {};
  if (!mama) {
    void ctx.story.add(escortDone("japan"));
    return () => {};
  }
  let placed = false;
  ctx.updaters.push(() => {
    if (placed || !ctx.player) return;
    placed = true;
    // She started the day in here instead (a saved game): she's home, and everyone has said hello.
    if (Math.abs(ctx.playerPos.x - DOOR_X) > 2 || ctx.playerPos.z < 5) {
      void ctx.story.add(escortDone("japan"));
      return;
    }
    mama.player.teleport(GATE.x, GATE.y, GATE.z);
    mama.player.yaw = 0;
    for (const [who, spot] of [
      [baba, BABA],
      [jiji, JIJI],
    ] as const) {
      if (who === jiji) jiji.borrow();
      who.player.stand();
      who.player.setFeet("socks");
      who.player.teleport(spot.x, spot.y, spot.z);
      who.player.yaw = 0.25;
    }
  });

  return () => {
    if (escortStage(ctx.story, "japan") !== "city") return;
    const escort = new Escort(ctx, "mama", mama);
    escort.guide();
    void (async () => {
      await escort.walk(IN);
      await escort.until(() => ctx.story.free && ctx.playerPos.distanceTo(IN[IN.length - 1]) < 1.9);
      const cast = { baba: baba.player, jiji: jiji.player };
      ctx.quests.guide(null);
      await escort.talk("escort.japan.home", {
        yaw: 0.02,
        cast,
        // To all of them, not just Mama.
        mark: { pos: at(-3.05, FLOOR, -2.1), yaw: Math.PI },
        at: at(-3, FLOOR, -2.95),
        zoom: 0.62,
      });
      void ctx.story.add(escortDone("japan"));
      jiji.say(["👋"], 2);
      // He's back in his field once she isn't looking.
      await escort.until(() => ctx.playerPos.distanceTo(jiji.pos) > 6.5 && ctx.playerPos.x > -7);
      jiji.player.setFeet("shoes");
      jiji.player.teleport(-8.4, 0, 4.8);
      jiji.giveBack();
    })();
  };
}
