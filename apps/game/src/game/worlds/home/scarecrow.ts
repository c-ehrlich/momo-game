import * as THREE from "three";
import { geo, group, mat, part } from "../../../engine/kit";
import { t } from "../../../i18n";
import { CLIPS } from "../../anim/clips";
import type { GameCtx } from "../../context";
import { CROW, PigeonFlock } from "../../critters";
import { PLAIN_USE } from "../../items";
import { QuestGiver } from "../../quests/giver";
import { keepsakePicture } from "../../quests/keepsake";
import {
  SCARECROW_FACES,
  bucket,
  oldShirt,
  scarecrow,
  strawBundle,
  strawHat,
  type ScarecrowFace,
} from "../../quests/models";
import { questPickup } from "../../quests/pickup";
import { subjectOn } from "../../snaps";
import { CROW_AREA, SCARECROW_POST, SHED_BOARD, SHED_BUCKET, type FieldEnv } from "./field";
import type { Npc } from "./field/flow";

/** Jiji's washing line in the garden, between the veranda and the maple; his old shirt hangs on it. */
const LINE = { x0: -2.6, x1: -0.2, z: 5.75, y: 1.45 };
/** Where the parts she brings are laid out, next to the post. */
const PILE = SCARECROW_POST.clone().add(new THREE.Vector3(1.0, 0, -0.35));
/** Where Jiji stands for the photo: beside his scarecrow, facing the house. */
const POSE = { pos: SCARECROW_POST.clone().add(new THREE.Vector3(0.85, 0, 0.25)), yaw: 0.25 };
const FACES: Record<ScarecrowFace, "faceSmile" | "faceGrin" | "faceWink" | "faceOh"> = {
  smile: "faceSmile",
  grin: "faceGrin",
  wink: "faceWink",
  oh: "faceOh",
};

/**
 * Jiji's Scarecrow, at home (the quest is `game/quests/scarecrow.ts`, the lines
 * `game/talk/scarecrow.ts`; the straw is in Konan, `worlds/japan`):
 *
 * 1. Crows peck at his rows (they burst into the air when she runs at them, and come back). Jiji
 *    asks for four parts. Baba hands over her old straw hat in the kitchen, his old shirt hangs on
 *    the washing line in the garden, and his old bucket stands by the shed. Each goes on a pile by
 *    the post as she brings it, and he says something about it.
 * 2. She picks its face (pictures only); Jiji raises it on the post piece by piece, and the crows
 *    fly off for good.
 * 3. A photo of Jiji with it is the keepsake, pinned on his corkboard in the shed.
 *
 * The scarecrow stays in the field for good, with the face she picked.
 */
export function scarecrowQuest(ctx: GameCtx, env: FieldEnv, baba: Npc) {
  const { jiji, flow } = env;
  const { quests, story, sfx } = ctx;
  const state = () => quests.state("scarecrow");
  const has = (x: "hat" | "shirt" | "straw" | "bucket" | "face" | "photo") => state().has(x);
  let raising = false;
  /** Jiji is standing by his scarecrow for the photo. */
  let posing = false;

  // --- Crows: only until the scarecrow is up ---
  const crows = has("face") ? null : new PigeonFlock(ctx, CROW_AREA, 4, CROW);
  if (crows) {
    ctx.targets.push(crows.target);
    for (const r of crows.roots) subjectOn(ctx, "crow", r, 0.25);
    ctx.updaters.push((dt, time) => crows.update(dt, time));
  }

  // --- The post, and the pile of parts she has brought ---
  const pile = group(ctx.scene, PILE.x, 0, PILE.z);
  pile.userData.dynamic = true;
  const lying = new THREE.Group();
  part(lying, geo.cyl(0.04, 0.05, 1.75, 8), mat("#8a6a48", { rough: 0.85 }), 0, 0.05, 0, { rz: Math.PI / 2 });
  part(lying, geo.cyl(0.03, 0.03, 1.2, 8), mat("#8a6a48", { rough: 0.85 }), 0.4, 0.04, 0, { rx: Math.PI / 2 });
  lying.position.set(-0.55, 0, 0.55);
  pile.add(lying);
  const laid: Record<"hat" | "shirt" | "straw" | "bucket", THREE.Object3D> = {
    hat: place(pile, strawHat(), -0.15, 0.04, -0.15, 0, 0, 0.2),
    shirt: place(pile, oldShirt(), 0.35, 0.03, 0.1, -Math.PI / 2, 0.4, 0),
    straw: place(pile, strawBundle(), -0.3, 0.07, 0.35, 0.3, 1.2, 0),
    bucket: place(pile, bucket(), 0.3, 0.12, -0.35, Math.PI / 2, 0, 0.3),
  };

  // The scarecrow, with the face she picked (rebuilt if she picks again from the dev panel).
  let built: THREE.Group | null = null;
  const build = (face: ScarecrowFace) => {
    built?.removeFromParent();
    built = scarecrow(face);
    built.position.copy(SCARECROW_POST);
    built.rotation.y = 0.2;
    built.userData.dynamic = true;
    ctx.scene.add(built);
    subjectOn(ctx, "scarecrow", built, 0.75, new THREE.Vector3(0, 1.3, 0));
    return built;
  };
  ctx.physics.cylinder(SCARECROW_POST.x, 0.85, SCARECROW_POST.z, 0.85, 0.08);
  const sync = () => {
    const up = has("face");
    for (const k of ["hat", "shirt", "straw", "bucket"] as const) laid[k].visible = has(k) && !up && !raising;
    lying.visible = !up && !raising;
  };
  const savedFace = () => (quests.remembered("scarecrow", "face") ?? "smile") as ScarecrowFace;
  if (has("face")) build(savedFace());
  sync();

  // --- Where she gets the parts ---
  // Baba's old hat: she hands it over in the kitchen (before her own button).
  questPickup(ctx, "scarecrow", "hat", {
    pos: baba.pos,
    radius: 1.7,
    priority: 2,
    when: () => ctx.held().kind === "none",
    give: async () => {
      await ctx.talk("scarecrow.babaHat", { cast: { baba: baba.player } });
      baba.player.play(CLIPS.wave, { loops: 1 });
    },
  });
  // Jiji's old shirt on the washing line.
  const shirt = washingLine(ctx);
  questPickup(ctx, "scarecrow", "shirt", {
    pos: new THREE.Vector3((LINE.x0 + LINE.x1) / 2, 0, LINE.z + 0.45),
    model: shirt,
    lift: 2.0,
  });
  // His old bucket by the shed.
  const pail = bucket();
  pail.rotation.x = Math.PI;
  pail.position.set(SHED_BUCKET.x, 0.11, SHED_BUCKET.z - 0.06);
  ctx.scene.add(pail);
  questPickup(ctx, "scarecrow", "bucket", { pos: SHED_BUCKET, model: pail });

  // --- Jiji gives the quest ---
  const jijiBusy = () => (jiji.busy && !posing) || jiji.following || raising;
  const giver = new QuestGiver(ctx, "scarecrow", jiji, {
    cast: { baba: baba.player },
    priority: 1,
    // Once it's all done he's back to being a walking buddy (`🤝`), and the photo wall has him.
    busy: () => jijiBusy() || state().done,
    near: () => Math.hypot(ctx.playerPos.x - jiji.pos.x, ctx.playerPos.z - jiji.pos.z) < 3 && ctx.playerPos.x < -7.6,
    onDone: (thing) => {
      sync();
      if (thing !== "face" && thing !== "photo") burst(ctx, PILE.clone().setY(0.3), ["#ffd166", "#e3c26a", "#ffffff"]);
      // All four parts: his face is next.
      if (state().step === 1) void flow.until(() => !giver.busy, 60).then(() => void pickFace());
    },
  });
  quests.spot("scarecrow", () => SCARECROW_POST, 2.4);

  /** In the face step, his button asks her to pick. */
  ctx.interactables.push({
    pos: () => jiji.pos,
    radius: 1.7,
    icon: "😊",
    label: t("act.hello"),
    priority: 3,
    enabled: () => state().open && state().step === 1 && !raising && !giver.busy && !jijiBusy(),
    act: () => void pickFace(),
    onUse: PLAIN_USE,
  });

  /** She picks a face, and up it goes. */
  const pickFace = async () => {
    if (raising || state().step !== 1) return;
    raising = true;
    const face = (await quests.pickPicture(SCARECROW_FACES.map((f) => ({ id: f, pic: FACES[f] })))) as ScarecrowFace;
    quests.remember("scarecrow", "face", face);
    await raise(face);
    await giver.complete("face");
    raising = false;
    sync();
  };

  /** Jiji stands it up on the post, piece by piece, and the crows fly off. */
  const raise = async (face: ScarecrowFace) => {
    story.cutscene(true);
    jiji.borrow();
    sync();
    ctx.stageCamera?.({ at: SCARECROW_POST.clone().setY(1.1), yaw: 0.35, pitch: 0.38, zoom: 0.85, height: 0 });
    const me = ctx.player?.();
    void jiji.walkTo(POSE.pos, -Math.PI / 2 + 0.3);
    if (me) me.direct({ pos: SCARECROW_POST.clone().add(new THREE.Vector3(-0.6, 0, 1.7)), yaw: Math.PI - 0.3 });
    await flow.sleep(1.0);
    const sc = build(face);
    const pieces = ["post", "shirt", "straw", "head", "hat"].map((n) => sc.getObjectByName(n)!);
    for (const p of pieces) p.scale.setScalar(0.001);
    for (const [i, p] of pieces.entries()) {
      pop(ctx, p, i === 0 ? 0.55 : 0.32);
      sfx.pop();
      sfx.tone(392 * 2 ** (i / 6), 0.16, { type: "triangle", vol: 0.07 });
      const at = p.getWorldPosition(new THREE.Vector3());
      if (i === 0) at.y += 1;
      burst(ctx, at, ["#ffd166", "#ffffff", "#8fd3a0"], 10);
      await flow.sleep(i === 0 ? 0.7 : 0.45);
    }
    jiji.player.play(CLIPS.cheer, { loops: 1 });
    // Off they go: a burst of black wings, away over the paddies.
    if (crows) {
      crows.leave(new THREE.Vector3(-1, 0, -0.6));
      sfx.flap();
      sfx.caw();
    }
    sfx.fanfare();
    await flow.sleep(1.6);
    await jiji.faceTo(ctx.playerPos);
    posing = true;
    if (me) me.direct(null);
    ctx.stageCamera?.(null);
    story.cutscene(false);
  };

  // Reloaded before the photo: Jiji waits by his scarecrow.
  if (has("face") && !has("photo")) {
    posing = true;
    jiji.borrow();
    jiji.player.teleport(POSE.pos.x, 0, POSE.pos.z);
    jiji.player.yaw = POSE.yaw;
  }

  // --- The photo: the keepsake, pinned in the shed ---
  story.onPhoto(["scarecrow", "jiji"], (shot) => {
    if (!has("face") || !shot.subjects.has("scarecrow") || has("photo")) return;
    story.setKeepsake("scarecrow", shot.id, shot.canvas);
    sfx.fanfare();
    ctx.hud.toast("🌾", t("quest.scarecrow"));
    jiji.player.play(CLIPS.cheer, { loops: 1 });
    void giver.complete("photo").then(() => {
      posing = false;
      jiji.giveBack();
    });
  });
  const frame = new THREE.Group();
  frame.position.copy(SHED_BOARD.pos).add(new THREE.Vector3(-0.48, 0.02, 0.012));
  frame.rotation.z = 0.05;
  part(frame, geo.box(0.36, 0.27, 0.01), mat("#ffffff", { rough: 0.8 }), 0, 0, 0, { shadow: false });
  part(frame, geo.sphere(0.02, 8, 6), mat("#d6453d"), 0, 0.12, 0.012, { shadow: false });
  ctx.scene.add(frame);
  keepsakePicture(ctx, "scarecrow", frame, { w: 0.32, h: 0.213, z: 0.007 });

  const w = window as unknown as { __scarecrow?: Record<string, unknown> };
  w.__scarecrow = { giver, crows, pickFace, state: () => state() };
}

/** Put a model in `parent` at a spot, tipped over. */
function place(
  parent: THREE.Object3D,
  o: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
) {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  parent.add(o);
  return o;
}

/** Grow an object from nothing with a little overshoot. */
function pop(ctx: GameCtx, o: THREE.Object3D, seconds: number) {
  let k = 0;
  const tick = (dt: number) => {
    k = Math.min(1, k + dt / seconds);
    const x = k - 1;
    o.scale.setScalar(Math.max(0.001, 1 + 2.7 * x ** 3 + 1.7 * x ** 2));
    if (k >= 1) {
      o.scale.setScalar(1);
      const i = ctx.updaters.indexOf(tick);
      if (i >= 0) ctx.updaters.splice(i, 1);
    }
  };
  ctx.updaters.push(tick);
}

function burst(ctx: GameCtx, at: THREE.Vector3, colors: string[], n = 14) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ctx.fx.sparkle.spawn(at.clone(), new THREE.Vector3(Math.cos(a) * 1.2, 1 + Math.random(), Math.sin(a) * 1.2), {
      life: 0.8,
      size: 0.05,
      grav: 3.5,
      drag: 1.8,
      color: colors[i % colors.length],
    });
  }
}

/** Two bamboo poles on stands with a towel and a sock, and Jiji's old shirt (returned: it's a pickup). */
function washingLine(ctx: GameCtx) {
  const bamboo = mat("#b9c27a", { rough: 0.6 });
  const stand = mat("#8a8f96", { rough: 0.5 });
  for (const x of [LINE.x0, LINE.x1]) {
    part(ctx.scene, geo.cyl(0.03, 0.035, LINE.y + 0.1, 8), stand, x, (LINE.y + 0.1) / 2, LINE.z);
    part(ctx.scene, geo.cyl(0.18, 0.2, 0.06, 12), stand, x, 0.03, LINE.z);
    ctx.physics.cylinder(x, 0.8, LINE.z, 0.8, 0.06);
  }
  part(ctx.scene, geo.cyl(0.025, 0.025, LINE.x1 - LINE.x0 + 0.3, 8), bamboo, (LINE.x0 + LINE.x1) / 2, LINE.y, LINE.z, {
    rz: Math.PI / 2,
  });
  // A towel and a sock.
  part(ctx.scene, geo.box(0.36, 0.5, 0.02), mat("#ffb0c4", { rough: 0.9 }), LINE.x0 + 0.45, LINE.y - 0.26, LINE.z);
  part(ctx.scene, geo.box(0.08, 0.2, 0.02), mat("#9fd3ff", { rough: 0.9 }), LINE.x1 - 0.35, LINE.y - 0.11, LINE.z);
  const shirt = oldShirt();
  shirt.position.set((LINE.x0 + LINE.x1) / 2 + 0.15, LINE.y + 0.04, LINE.z - 0.04);
  shirt.scale.setScalar(1.25);
  ctx.scene.add(shirt);
  return shirt;
}
