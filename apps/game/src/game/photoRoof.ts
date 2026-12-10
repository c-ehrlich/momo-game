import type * as THREE from "three";
import type { GameCtx } from "./context";
import type { Switch } from "../engine/cameraZones";
import { mergeChildren } from "../engine/kit";

/**
 * A roof or ceiling that only shows in camera mode. Interiors have no ceilings so the follow camera
 * can look down into the rooms, but through her camera, at eye height, a house open to the sky
 * looks broken. This one shows while the camera is up (`ctx.firstPerson`) and the view is below
 * `below` (world y: the wall tops), so it appears as the camera flies down into her head and goes
 * again as it rises back out. It casts no shadow, so the rooms are lit the same either way.
 *
 * `enabled` is a camera zone `Switch`: put it in a zone's `switches` when the roof should only show
 * while she's in that zone (a copy of a roof that the zone otherwise hides). Leave it out of every
 * zone and it stays on.
 */
export class PhotoRoof implements Switch {
  enabled = true;

  constructor(
    ctx: GameCtx,
    readonly obj: THREE.Object3D,
    below: number,
  ) {
    obj.userData.dynamic = true;
    obj.traverse((o) => {
      o.castShadow = false;
    });
    mergeChildren(obj);
    obj.visible = false;
    ctx.updaters.push(() => {
      obj.visible = this.enabled && ctx.firstPerson && ctx.camPos.y < below;
    });
  }
}
