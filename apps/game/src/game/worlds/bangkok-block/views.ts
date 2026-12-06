import type { CameraZone } from "../../../engine/cameraZones";
import { BRIDGE, LAND_Y, LANDING, PATH_Y } from "./plan";

/**
 * Two outdoor camera zones for the block's views (see `engine/cameraZones.ts`). Both only suggest
 * a view while she stands still; walking or dragging the view lets go at once.
 *
 * - On the footbridge: turn to look north and tilt up, so the train passing above the shophouse
 *   roofs and Papa's tower behind it are in frame. The follow camera never looks up on its own, so
 *   this zone lets the camera go below her eyes (`minPitch`) and raises the point it looks at.
 * - On the station landing at the start: look down more, over the intersection, the food carts
 *   and the traffic.
 */
export function streetViews(): CameraZone[] {
  return [
    {
      name: "footbridge",
      x0: BRIDGE.x0,
      x1: BRIDGE.x1,
      y0: PATH_Y - 0.6,
      y1: BRIDGE.top + 2,
      z0: BRIDGE.z0,
      z1: BRIDGE.z1,
      priority: 1,
      frame: { minPitch: -0.3, look: { yaw: 0, pitch: -0.12, height: 2.7, zoom: 1.3, after: 0.7 } },
    },
    {
      name: "station landing",
      x0: LANDING.x0,
      x1: LANDING.x1,
      y0: LAND_Y - 1,
      y1: LAND_Y + 2,
      z0: LANDING.z0,
      z1: LANDING.z1,
      priority: 1,
      frame: { look: { pitch: 0.62, zoom: 1.35, height: 0.75, after: 0.8 } },
    },
  ];
}
