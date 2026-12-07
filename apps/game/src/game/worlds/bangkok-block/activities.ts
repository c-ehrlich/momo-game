import * as THREE from "three";
import { t } from "../../../i18n";
import type { GameCtx } from "../../context";
import { GIFTS } from "../bangkok/gifts";
import { waterGunStand } from "../bangkok/songkran";
import type { BuiltWorld } from "../types";
import { CURB, PATH_Y, PORCH, STATION_Y } from "./plan";

/** Keep the original city's omiyage and Songkran toys available on the new block. */
export function streetActivities(ctx: GameCtx): BuiltWorld["gifts"] {
  waterGunStand(ctx, 5.6, 22.25, Math.PI, CURB);
  // The two carts face north onto the open sidewalk under the station landing.
  for (const [x, icon, gift] of [
    [20.4, "🥭", GIFTS.mango],
    [24.2, "🧋", GIFTS.tea],
  ] as const) {
    const at = new THREE.Vector3(x, CURB, 20.75);
    ctx.interactables.push({
      onUse: { bread: null, squirtGun: null, snowball: null },
      pos: () => at,
      radius: 1.15,
      icon,
      label: t("act.buy"),
      enabled: () => true,
      act: () => {
        if (!ctx.progress.giveGift(gift)) ctx.sfx.yum();
      },
    });
  }

  return [
    GIFTS.mango,
    GIFTS.tea,
    { ...GIFTS.snack, pos: new THREE.Vector3(43, CURB, 21) },
    { ...GIFTS.elephant, pos: new THREE.Vector3(15.8, PATH_Y, 33.6) },
    { ...GIFTS.train, pos: new THREE.Vector3(24, STATION_Y, 7.55) },
    { ...GIFTS.garland, pos: new THREE.Vector3(29, PORCH.y, 43.6) },
  ];
}
