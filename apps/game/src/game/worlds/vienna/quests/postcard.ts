import * as THREE from "three";
import { geo, mat, part } from "../../../../engine/kit";
import { t } from "../../../../i18n";
import { showPostcard } from "../../../../ui/cards/postcard";
import { CLIPS } from "../../../anim/clips";
import type { GameCtx } from "../../../context";
import { escortDone, escortStage } from "../../../escort";
import { QuestGiver } from "../../../quests/giver";
import { Hold, type Flow, type Npc } from "../../home/field/flow";
import { ARCH, CURB, FOUNTAIN, OMI_DOOR, SQUARE, TERRACE } from "../plan";
import { photoOf, sparkles, v3 } from "./stage";

/** Where Papa and Tobi wait at the tram stop, facing her as she gets off. */
export const AT_STOP = {
  papa: { pos: v3(7.35, CURB, 41.15), yaw: Math.PI / 2 },
  tobi: { pos: v3(6.75, CURB, 41.72), yaw: Math.PI / 2 },
};
/** Off the tram with her, on her other side (`game/escort.ts`). */
const OFF_TRAM = v3(8.6, CURB, 40.25);

/** What Omi's door (`door.ts`) needs of the trail. */
export type Trail = Pick<ReturnType<typeof postcard>, "giver" | "standBy">;
type Mark = { pos: THREE.Vector3; yaw: number };

const COLORS = ["#ffd166", "#ff9fb8", "#8fd3f0", "#ffffff"];

/** The landmarks on the postcard: where the marker points, when she's there, and how they were photographed. */
const TRAIL = [
  {
    id: "fountain",
    spot: v3(FOUNTAIN.x - 0.95, TERRACE, FOUNTAIN.z),
    here: (p: THREE.Vector3) => Math.hypot(p.x - FOUNTAIN.x, p.z - FOUNTAIN.z) < 2.7,
    from: v3(FOUNTAIN.x - 2.3, TERRACE + 1.25, FOUNTAIN.z + 1.5),
    at: v3(FOUNTAIN.x - 0.1, TERRACE + 0.72, FOUNTAIN.z),
    fov: 38,
  },
  {
    id: "arch",
    spot: v3((ARCH.x0 + ARCH.x1) / 2, CURB, SQUARE.z1 + 1),
    // From the square, or through it from the courtyard.
    here: (p: THREE.Vector3) => p.x > ARCH.x0 - 1 && p.x < ARCH.x1 + 1 && p.z > SQUARE.z1 - 2 && p.z < ARCH.z1,
    from: v3((ARCH.x0 + ARCH.x1) / 2 - 0.5, CURB + 1.5, SQUARE.z1 - 1),
    at: v3((ARCH.x0 + ARCH.x1) / 2 + 0.1, CURB + 2.5, ARCH.z0),
    fov: 52,
  },
  {
    id: "door",
    from: v3(OMI_DOOR.x - 1.1, CURB + 1.4, OMI_DOOR.z - 6),
    at: v3(OMI_DOOR.x, CURB + 1.72, OMI_DOOR.z - 1.3),
    fov: 46,
  },
] as const;

/**
 * Omi's Postcard, the block's part of it (the quest is `game/quests/postcard.ts`): Papa and Tobi greet
 * her at the stop and hand her the card; from then on they follow her, and walking up to the fountain and the arch ticks their pictures.
 * The third one, Omi's door, is `door.ts`.
 */
export function postcard(ctx: GameCtx, flow: Flow, papa: Npc, tobi: Npc, busy: () => boolean) {
  const { quests, story, sfx } = ctx;
  const state = () => quests.state("postcard");
  /** A scripted moment of this quest is playing. */
  let staging = false;
  let here = 0;
  // Tobi picked her up at the airport: he gets off the tram with her.
  if (escortStage(story, "vienna") === "city" && !state().asked)
    tobi.player.teleport(OFF_TRAM.x, OFF_TRAM.y, OFF_TRAM.z);

  // --- They walk along with her, one on either side, until Omi opens her door ---
  // Wide and level with her: running they fall back a good metre, and any closer they'd fill the picture.
  const follow = () => {
    const me = ctx.player?.();
    if (!me) return;
    for (const [who, slot] of [
      [papa, [-1.35, 0.35]],
      [tobi, [1.35, 0.1]],
    ] as const) {
      who.followLeader(me, { slot: [slot[0], slot[1]] });
      if (!ctx.company.includes(who.pos)) ctx.company.push(who.pos);
    }
  };
  /** Someone else has them (the scene at the door). */
  let standing = false;
  const standBy = (at: readonly [Mark, Mark]) => {
    standing = true;
    for (const [i, who] of [papa, tobi].entries()) if (who.following) void who.walkTo(at[i].pos, at[i].yaw);
  };

  const giver = new QuestGiver(ctx, "postcard", papa, {
    cast: { tobi: tobi.player },
    along: () => papa.following,
    // The marker says where to go; Papa only comes along.
    mute: () => papa.following || standing,
    // The greeting below opens it.
    near: () => false,
    busy: () => busy() || (!staging && !state().asked),
  });
  for (const x of TRAIL) if ("spot" in x) quests.spot(x.id, () => x.spot, 1.7);

  // The card in Papa's hand, held out to her while they talk.
  const card = new THREE.Group();
  card.userData.dynamic = true;
  part(card, geo.box(0.26, 0.18, 0.008), mat("#fff8e8", { rough: 0.9 }));
  part(card, geo.box(0.1, 0.12, 0.012), mat("#e6b04f", { rough: 0.9 }), -0.05, 0, 0, { shadow: false });
  part(card, geo.box(0.05, 0.06, 0.012), mat("#d9594f", { rough: 0.9 }), 0.08, 0.04, 0, { shadow: false });
  card.visible = false;
  ctx.scene.add(card);

  let photos: string[] | null = null;
  const show = (fresh: number | undefined, seconds: number) => {
    // Taken the first time she sees the card: photos of this very block.
    photos ??= TRAIL.map((x) => photoOf(ctx, x.from, x.at, x.fov));
    const st = state();
    return showPostcard(ctx.hud.root, sfx, {
      from: t("who.omi"),
      trail: TRAIL.map((x, i) => ({ photo: photos![i], done: st.has(x.id) })),
      fresh,
      seconds,
    });
  };

  const greet = async () => {
    const me = ctx.player?.();
    if (!me || staging) return;
    staging = true;
    story.cutscene(true);
    for (const w of [papa, tobi]) w.player.play(CLIPS.wave, { loops: 2 });
    const mid = v3(7.6, CURB, 41.3);
    const hold = new Hold(me, v3(8.75, CURB, 41.2), -Math.PI / 2);
    const tall = window.innerHeight > window.innerWidth;
    // From just beside her: further round, the camera would be inside the tram she got off.
    ctx.stageCamera?.({ at: mid, yaw: Math.PI / 2 - 0.3, pitch: 0.2, zoom: 0.8, height: tall ? 1.15 : 0.8 });
    await flow.until(() => hold.there, 2.5);
    await flow.sleep(0.5);
    const posed = papa.player.pose;
    papa.player.pose = (rig) => {
      const p = papa.player;
      const at = card.position.set(
        p.visualPos.x + Math.sin(p.yaw) * 0.52,
        p.visualPos.y + 1.02,
        p.visualPos.z + Math.cos(p.yaw) * 0.52,
      );
      card.rotation.set(-0.5, p.yaw, 0, "YXZ");
      rig.reach.R.target.copy(at);
      rig.set("reachR", 1);
    };
    card.visible = true;
    // Tobi brought her from the airport, or both see her for the first time.
    const brought = escortStage(story, "vienna") === "city";
    if (brought) void story.add(escortDone("vienna"));
    await ctx.talk(brought ? "postcard.brought" : "postcard.hello", { cast: giver.cast });
    await giver.hello();
    sfx.pop();
    papa.player.pose = posed;
    card.visible = false;
    hold.release();
    await show(undefined, 9);
    ctx.stageCamera?.(null);
    story.cutscene(false);
    staging = false;
  };

  const found = async (i: 0 | 1) => {
    const x = TRAIL[i];
    staging = true;
    story.cutscene(true);
    sfx.chime();
    const me = ctx.player?.();
    me?.play(CLIPS.cheer, { loops: 1 });
    // The arch is the big thing at the end of the square: look at it, wherever she came from.
    if (me && x.id === "arch") {
      // She turns to it, so Papa and Tobi end up beside her instead of in front of the camera.
      me.direct({ pos: me.pos.clone(), yaw: 0 });
      ctx.stageCamera?.({ at: me.pos.clone(), yaw: Math.PI, pitch: 0.12, zoom: 0.95, height: 1.5 });
    }
    sparkles(ctx, x.spot.clone().setY(x.spot.y + 1.3), COLORS, 20);
    await flow.sleep(0.7);
    // She says what she found, and what the next picture is; then the card shows both.
    await giver.complete(x.id);
    await show(i, 5);
    ctx.stageCamera?.(null);
    me?.direct(null);
    story.cutscene(false);
    staging = false;
  };

  let begun = false;
  ctx.updaters.push((dt) => {
    const st = state();
    // Coming back in the middle of it: they're right behind her.
    if (!begun && ctx.player) {
      begun = true;
      if (st.asked && !st.done) for (const who of [papa, tobi]) who.hopBehind(ctx.player());
    }
    if (st.asked && !st.done && !standing && !staging && !papa.following) follow();
    if (staging || st.done || !st.open || !story.free) return;
    here += dt;
    const p = ctx.playerPos;
    if (!st.asked) {
      // Let her get off the tram first.
      if (here > 0.9 && Math.hypot(p.x - papa.pos.x, p.z - papa.pos.z) < 4.5) void greet();
    } else if (st.step < 2) {
      const i = st.step as 0 | 1;
      if (TRAIL[i].here(p)) void found(i);
    }
  });
  return { giver, greet, standBy };
}
