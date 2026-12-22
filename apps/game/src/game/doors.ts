import type * as THREE from "three";
import type { DoorTarget, GameCtx } from "./context";
import type { LevelId } from "./worlds/types";
import { t } from "../i18n";

/**
 * A door she can go through: walking up to it shows the action button with the door's icon and
 * label, and pressing it takes her to a named spot (`BuiltWorld.entries`) in another level, or in
 * this one. She keeps what she carries. The door itself is just scenery built by the world; this
 * only adds the doorway in front of it.
 */
export function doorway(
  ctx: GameCtx,
  at: THREE.Vector3,
  to: LevelId,
  entry: string,
  o: { icon?: string; label?: string; radius?: number; enabled?: () => boolean } = {},
) {
  // The quest marker points here when what she's after is on the other side.
  ctx.quests.exit(to, () => at);
  const door: DoorTarget = { to, entry, icon: o.icon ?? "🚪", label: o.label ?? t("door.enter") };
  ctx.interactables.push({
    onUse: { bread: null, tomato: null, squirtGun: null, snowball: null, thing: null },
    pos: () => at,
    radius: o.radius ?? 1.1,
    icon: door.icon,
    label: door.label,
    enabled: o.enabled ?? (() => true),
    act: () => ctx.goTo(door),
  });
}
