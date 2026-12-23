import * as THREE from "three";
import { geo, mat, part } from "../../../engine/kit";
import { t } from "../../../i18n";
import { CLIPS } from "../../anim/clips";
import type { GameCtx } from "../../context";
import { QuestGiver } from "../../quests/giver";
import { keepsakePicture } from "../../quests/keepsake";
import { hearts, tween } from "../vienna/quests/stage";
import { PLAIN } from "./bits";
import type { Npc } from "./field/flow";
import type { Jiji } from "./field/jiji";
import { FLOOR, type Shell } from "./shell";

/** The hour it is when she leaves for the station: the sun is just going. */
const DUSK = 17.15;
/** Where someone waits while they're out: far below the house. */
const OUT = new THREE.Vector3(0, -60, 0);

/**
 * The Summer Festival, at home (the quest is `game/quests/festival.ts`, the lines
 * `game/talk/festival.ts`, the festival itself `worlds/japan/festival/`). Baba says it's tonight and
 * helps her into her yukata, and while she twirls the evening falls. Baba and Jiji go ahead to the
 * station, so if she comes back home that evening they're out. The photo of everyone hangs in the
 * living room.
 */
export function festivalAtHome(ctx: GameCtx, shell: Shell, baba: Npc, jiji: Jiji) {
  const { quests, story, sfx } = ctx;
  const state = () => quests.state("festival");
  frame(ctx, shell);

  const st = state();
  if (st.step > 0 && !st.done) {
    ctx.clock.set(DUSK);
    jiji.borrow();
    for (const who of [baba, jiji]) {
      who.player.stand();
      who.player.ride(OUT);
      who.player.avatar.root.visible = false;
    }
    return;
  }

  let busy = false;
  const giver = new QuestGiver(ctx, "festival", baba, {
    priority: 1,
    // Once it's over she's back to talking about dinner.
    busy: () => busy || state().done,
  });

  /** On with the yukata: a twirl to the camera, and outside the sun goes down. */
  const dress = async () => {
    const me = ctx.player?.();
    if (!me || busy) return;
    busy = true;
    story.cutscene(true);
    ctx.stageCamera?.({ yaw: me.yaw, pitch: 0.3, zoom: 0.36, height: 0.45 });
    await tween(ctx, 0.5, () => {});
    ctx.wear("yukata");
    baba.player.play(CLIPS.cheer, { loops: 1 });
    hearts(ctx, me.pos.clone().setY(me.pos.y + 1.2));
    const from = ctx.clock.hour;
    for (const [i, f] of [659, 587, 494, 440].entries())
      sfx.tone(f, 1.1, { type: "triangle", vol: 0.045, delay: 0.7 + i * 0.75, attack: 0.05 });
    await tween(ctx, 0.9, () => {});
    await tween(ctx, 3.2, (k) => ctx.clock.set(from + (DUSK - from) * k * k * (3 - 2 * k)));
    me.play(CLIPS.cheer, { loops: 1 });
    ctx.stageCamera?.(null);
    await giver.complete("yukata");
    story.cutscene(false);
    busy = false;
  };
  ctx.interactables.push({
    pos: () => baba.pos,
    radius: 1.9,
    icon: "👘",
    label: t("act.wear"),
    priority: 3,
    enabled: () => state().asked && state().step === 0 && !busy && !giver.busy,
    act: () => void dress(),
    onUse: PLAIN,
  });
}

/** A gold frame on the living room's back wall, between the doorways. */
function frame(ctx: GameCtx, shell: Shell) {
  const g = new THREE.Group();
  g.position.set(3.55, FLOOR + 1.52, -0.42);
  part(g, geo.box(0.86, 0.62, 0.03), mat("#d8a441", { rough: 0.45 }), 0, 0, 0, { shadow: false });
  part(g, geo.box(0.76, 0.52, 0.032), mat("#fffaf0", { rough: 0.9 }), 0, 0, 0.002, { shadow: false });
  keepsakePicture(ctx, "festival", g, { w: 0.69, h: 0.46, z: 0.021 });
  shell.mount(g);
}
