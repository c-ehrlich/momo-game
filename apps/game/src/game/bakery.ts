import * as THREE from "three";
import { geo, mat, part, group } from "../engine/kit";
import type { GameCtx } from "./context";
import { shopkeeper, pictureBubble } from "./people";
import { t } from "../i18n";

/**
 * A bakery counter in front of a shop window: a baker behind it, bread on trays, and a picture
 * bubble showing what's on offer. Using it puts a croissant in her hand. (x, z) = the middle of the
 * shop front; the counter faces +z.
 */
export function bakery(ctx: GameCtx, x: number, z: number) {
  const g = group(ctx.scene, x, 0, z);
  const wood = mat("#c98a55");
  const cz = 0.85;
  part(g, geo.rbox(2.6, 0.95, 0.42, 0.04), wood, 0, 0.475, cz);
  part(g, geo.rbox(2.7, 0.06, 0.5, 0.02), mat("#fff3e0"), 0, 0.98, cz);
  ctx.physics.box(x, 0.5, z + cz, 1.3, 0.5, 0.21);
  ctx.blocked.push({ x0: x - 1.5, x1: x + 1.5, z0: z, z1: z + cz + 0.4 });
  // Bread on trays: croissants and round loaves.
  const crust = mat("#e3a04f", { rough: 0.7 });
  const dark = mat("#b8733a", { rough: 0.7 });
  for (const [i, tx] of [-0.85, 0, 0.85].entries()) {
    part(g, geo.box(0.7, 0.03, 0.34), mat("#9aa1a9", { rough: 0.4 }), tx, 1.02, cz);
    for (let k = 0; k < 3; k++) {
      const bx = tx - 0.22 + k * 0.22;
      if (i === 1)
        part(g, geo.torus(0.06, 0.035, Math.PI * 1.25), crust, bx, 1.07, cz, {
          rx: Math.PI / 2,
          rz: k * 0.4,
          shadow: false,
        });
      else part(g, geo.sphere(0.08, 12, 8), i === 0 ? crust : dark, bx, 1.07, cz, { sy: 0.7, sx: 1.2, shadow: false });
    }
  }
  // The baker stands on a step behind the counter, so their face shows above it.
  part(g, geo.box(1.0, 0.32, 0.5), mat("#9a6a44"), 0, 0.16, 0.33);
  const baker = shopkeeper(ctx, x, 0.32, z + 0.33, 0, {
    hat: "chef",
    shirt: "#ffffff",
    apron: "#f3d9b8",
    hair: "#4b3328",
  });
  // Beside the baker's head, under the awning.
  pictureBubble(ctx, x + 0.85, 1.6, z + 0.95, ["🥐"]);

  const at = new THREE.Vector3(x, 0, z + cz + 0.75);
  const give = () => {
    baker.wave();
    ctx.sfx.pop();
    ctx.sfx.yum();
    ctx.hold({ kind: "bread", bites: 3 });
  };
  ctx.interactables.push({
    pos: () => at,
    radius: 1.4,
    icon: "🥐",
    label: t("act.please"),
    enabled: () => true,
    act: give,
    onUse: { bread: give, squirtGun: null, snowball: null },
  });
}
