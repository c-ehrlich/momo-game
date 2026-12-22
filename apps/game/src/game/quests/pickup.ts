import * as THREE from "three";
import { t } from "../../i18n";
import type { GameCtx } from "../context";
import { PLAIN_USE } from "../items";
import { carried, holds, questById, type QuestId, type ThingOf } from ".";

/**
 * Where she gets a thing she carries (`ThingDef.carry`): while the quest wants it, a button puts
 * it in her hand. Registers the thing's spot (`ThingDef.at`) for the marker. `model`, if given, is
 * the thing lying there: it shows until she picks it up, and again if she puts it down for
 * something else (the thing is still there to get), and goes for good once it's done.
 */
export function questPickup<K extends QuestId>(
  ctx: GameCtx,
  id: K,
  thing: ThingOf<K>,
  o: {
    pos: THREE.Vector3;
    model?: THREE.Object3D;
    radius?: number;
    /** How high the marker floats over `pos`. */
    lift?: number;
    /** It can be taken right now (default: always). */
    when?: () => boolean;
    /** Before it's in her hand: someone hands it over and says something. */
    give?: () => Promise<void>;
    /** Wins over other buttons in reach (`Interactable.priority`). */
    priority?: number;
  },
) {
  const def = questById(id)!;
  const x = def.steps.flatMap((s) => s.things).find((s) => s.id === thing)!;
  const state = () => ctx.quests.state(id);
  const has = () => holds(ctx.held(), def, x);
  if (x.at?.spot) ctx.quests.spot(x.at.spot, () => o.pos, o.lift ?? 1.2);
  if (o.model) {
    o.model.userData.dynamic = true;
    ctx.updaters.push(() => {
      o.model!.visible = !state().has(thing) && !has();
    });
  }
  let busy = false;
  const take = async () => {
    if (busy) return;
    busy = true;
    await o.give?.();
    busy = false;
    if (!state().missing.includes(x)) return;
    ctx.hold(carried(def, x));
    ctx.sfx.pop();
    ctx.sfx.tone(660, 0.12, { type: "triangle", vol: 0.07 });
    ctx.sfx.tone(990, 0.16, { type: "triangle", vol: 0.07, delay: 0.1 });
    const at = ctx.playerPos.clone().add(new THREE.Vector3(0, 0.9, 0));
    for (let i = 0; i < 10; i++)
      ctx.fx.sparkle.spawn(
        at.clone(),
        new THREE.Vector3((Math.random() - 0.5) * 1.6, 1 + Math.random(), (Math.random() - 0.5) * 1.6),
        { life: 0.7, size: 0.045, grav: 3, color: i % 2 ? "#ffd166" : "#ffffff" },
      );
  };
  ctx.interactables.push({
    pos: () => o.pos,
    radius: o.radius ?? 1.3,
    icon: x.icon,
    label: t("act.take"),
    priority: o.priority,
    enabled: () => {
      const st = state();
      return st.open && st.asked && st.missing.includes(x) && !has() && !busy && (o.when?.() ?? true);
    },
    act: () => void take(),
    onUse: PLAIN_USE,
  });
}
