import * as THREE from "three";
import { t } from "../../../i18n";
import type { GameCtx } from "../../context";
import { CURB } from "./plan";
import { waterGunStand } from "./songkran";

/**
 * Street food carts and Songkran water guns on the Bangkok block. While `mangoBusy` holds, buying at
 * the mango cart is part of Papa's day off (`dayoff.ts`), which has its own button there.
 */
export function streetActivities(ctx: GameCtx, o: { mangoBusy: () => boolean }) {
  waterGunStand(ctx, 5.6, 22.25, Math.PI, CURB);
  // The two carts face north onto the open sidewalk under the station landing.
  for (const [x, icon] of [
    [20.4, "🥭"],
    [24.2, "🧋"],
  ] as const) {
    const at = new THREE.Vector3(x, CURB, 20.75);
    ctx.interactables.push({
      onUse: { bread: null, tomato: null, squirtGun: null, snowball: null, thing: null },
      pos: () => at,
      radius: 1.15,
      icon,
      label: t("act.buy"),
      enabled: () => icon !== "🥭" || !o.mangoBusy(),
      act: () => {
        ctx.sfx.yum();
        for (let i = 0; i < 5; i++)
          ctx.fx.hearts.spawn(
            new THREE.Vector3(
              ctx.playerPos.x + (Math.random() - 0.5) * 0.3,
              ctx.playerPos.y + 1.2,
              ctx.playerPos.z + (Math.random() - 0.5) * 0.3,
            ),
            new THREE.Vector3((Math.random() - 0.5) * 0.4, 1.0, (Math.random() - 0.5) * 0.4),
            { life: 1.0, size: 0.1, color: "#ff8fa3" },
          );
      },
    });
  }
}
