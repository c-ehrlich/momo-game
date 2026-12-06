import { addSolids } from "../../../engine/solids";
import { C, drainCover, lightbox } from "../../kits/bangkok";
import type { GameCtx } from "../../context";
import { DRAINS, PINK_SIGN, ROW_S } from "./plan";

/**
 * The four decorated storm drains (#12) and the pink lightbox over the wet one, so its glow has
 * something to fall from. Covers are kit pieces (`kits/bangkok/drains.ts`); see `DRAINS` in the plan.
 */
export function drains(ctx: GameCtx) {
  for (const d of DRAINS) {
    const g = drainCover(d.motif, { round: d.round, inlet: d.inlet, wet: d.wet });
    g.position.set(d.x, d.y, d.z);
    ctx.scene.add(g);
    addSolids(ctx.physics, g);
  }
  // Edge-on to the street like the other projecting signs: its faces look along the sidewalk.
  const sign = lightbox(1, 0.9, C.signPink, "#ffffff", 12, 3);
  sign.position.set(PINK_SIGN.x, PINK_SIGN.y + 0.45, (22 + ROW_S.z0) / 2);
  sign.rotation.y = Math.PI / 2;
  ctx.scene.add(sign);
}
