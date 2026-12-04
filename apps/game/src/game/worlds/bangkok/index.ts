import * as THREE from "three";
import { seeded } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { buildTerrain, buildWater, buildClouds, circleBounds } from "../../scenery";
import { travelBoard } from "../../travel";
import type { BuiltWorld } from "../types";

/** Placeholder island (replaced by the real world). */
export function build(ctx: GameCtx): BuiltWorld {
  const rnd = seeded(5);
  const R = 30;
  buildTerrain(ctx, {
    half: 40,
    step: 1,
    height: (x, z) => {
      const r = Math.hypot(x, z);
      return r < R ? 0 : -Math.min(2.5, (r - R) * 0.4);
    },
    color: (_x, _z, y, out) => out.set(y < -0.05 ? "#f4e3b5" : "#a6d97a"),
  });
  buildWater(ctx, { y: -0.4, foamR: null });
  buildClouds(ctx, rnd);
  travelBoard(ctx, 0, 0, -4, 0);
  return {
    spawn: new THREE.Vector3(0, 0, 0),
    spawnYaw: 0,
    bounds: circleBounds(R + 2),
    surfaceAt: () => "grass",
    gifts: [],
  };
}
