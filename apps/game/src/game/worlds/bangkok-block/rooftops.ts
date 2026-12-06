import type * as THREE from "three";
import { addSolids } from "../../../engine/solids";
import {
  Repeats,
  crates,
  laundryLine,
  leanTo,
  pigeonCoop,
  plankBridge,
  roofAntenna,
  roofHangout,
  rooftopGarden,
  shipStairs,
  spiritHouse,
  waterTank,
} from "../../kits/bangkok";
import type { CatHome } from "../../critters";
import type { GameCtx } from "../../context";
import type { DevSpot } from "../types";
import { ROOF, ROOF_CAT, ROOF_PIECES, type RoofPiece } from "./plan";

/**
 * The rooftop route (#26): places the kit pieces of `ROOF_PIECES` (see the plan for the design),
 * each with its own colliders. Repeated parts of all of them share one set of instanced meshes.
 */
export function rooftops(ctx: GameCtx) {
  const rep = new Repeats();
  for (const p of ROOF_PIECES) {
    const g = piece(p, rep);
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = p.ry;
    ctx.scene.add(g);
    addSolids(ctx.physics, g);
  }
  rep.flush(ctx.scene);
}

function piece(p: RoofPiece, rep: Repeats): THREE.Group {
  // Instanced parts are built in the piece's own space, so this piece's transform goes into `rep`.
  rep.origin.makeRotationY(p.ry).setPosition(p.x, p.y, p.z);
  switch (p.kit) {
    case "stairs":
      return shipStairs({ rise: p.rise, run: p.run, w: p.w, rails: p.rails, landing: p.landing }, rep);
    case "plank":
      return plankBridge(p.len, p.rise);
    case "laundry":
      return laundryLine(p.len, rep);
    case "garden":
      return rooftopGarden(rep);
    case "tank":
      return waterTank();
    case "antenna":
      return roofAntenna();
    case "coop":
      return pigeonCoop(rep);
    case "spirit":
      return spiritHouse(rep);
    case "hangout":
      return roofHangout(rep);
    case "leanTo":
      // Heights in the plan are absolute; the piece stands on the soi.
      return leanTo({ w: p.w, d: p.d, hi: (p.hi ?? 3.4) - p.y, lo: (p.lo ?? 2) - p.y }, rep);
    case "crates":
      return crates(rep);
  }
}

/** The cat napping on the warm low roof. */
export const ROOF_CATS: CatHome[] = [ROOF_CAT];

/** Dev panel spots: the jump across from the up-stairs, the low roofs, the top, and the bridge view. */
export const ROOF_SPOTS: DevSpot[] = [
  { name: "Roof jump", x: 23, y: 8.4, z: 21.15, yaw: 0, cam: [24.5, 11, 17.5], target: [22.5, 6.5, 25] },
  { name: "Low roofs", x: 21, y: ROOF.low, z: 24, yaw: -Math.PI / 2, cam: [18, 9.5, 21], target: [27, 6, 26] },
  { name: "Roof top", x: 11, y: ROOF.top, z: 25.5, yaw: -Math.PI / 2, cam: [7.5, 12.5, 30], target: [20, 8, 22] },
  { name: "Hangout", x: 32.4, y: ROOF.hang, z: 25.6, yaw: Math.PI, cam: [30.5, 8.5, 28.5], target: [34, 6.4, 23.5] },
  { name: "Passage stairs", x: 17.6, y: -0.3, z: 31.2, yaw: 0, cam: [16.3, 1.6, 34.2], target: [18.5, 4.2, 25] },
];
