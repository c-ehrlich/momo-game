import * as THREE from "three";
import { geo, mat, part, group } from "../../../engine/kit";
import { t } from "../../../i18n";
import { CLIPS } from "../../anim/clips";
import type { GameCtx } from "../../context";
import { buildPerson } from "../../family/person";
import { personById } from "../../family/specs";
import type { Player } from "../../player";
import { QuestGiver } from "../../quests/giver";
import { keepsakePicture } from "../../quests/keepsake";
import { subjectOn } from "../../snaps";
import { CAMERA } from "../../story";
import { PLAIN, play, steam } from "./bits";
import { Npc, type Flow } from "./field/flow";
import type { Jiji } from "./field/jiji";
import { KITCHEN_SPOTS, type KitchenTable } from "./kitchen";
import { ENGAWA, FLOOR, HOUSE, KITCHEN, inRect, type Shell } from "./shell";

const isIndoors = (x: number, z: number) => inRect(HOUSE, x, z) || inRect(ENGAWA, x, z);

/**
 * Baba's Dinner, the house's part of it (the quest is `game/quests/dinner.ts`, the lines
 * `game/talk/dinner.ts`, the talking and taking `QuestGiver`):
 *
 * 1. Baba simmers stew at the kitchen stove and wants bread from Konan's bakery and a red tomato from
 *    Jiji's field. The basket on the table fills and the stew turns red as they come in.
 * 2. Then she wants Jiji: walking up to him shows `🤝` ("Come!"), he puts down his hoe and follows
 *    her into the kitchen.
 * 3. Dinner is served: Baba, Jiji and she sit at the table. When she takes out her camera her chair
 *    scoots back, so the two of them and the food fit in one picture, and in again afterwards.
 * 4. A photo of them there (from her chair or anywhere else, eye view or selfie) is the keepsake on
 *    the kitchen wall. They look into the camera while it's up.
 *
 * Outside the dinner call, Jiji can still be invited with `🤝` as a walking companion.
 */
export function dinner(
  ctx: GameCtx,
  shell: Shell,
  table: KitchenTable,
  jiji: Jiji,
  flow: Flow,
  bounds: (p: THREE.Vector3) => void,
) {
  const { fx, sfx, story, quests } = ctx;
  const state = () => quests.state("dinner");
  const has = (thing: "bread" | "tomato" | "seated" | "photo") => state().has(thing);
  /** Step 2: Baba is waiting for Jiji. */
  const callingJiji = () => state().step === 1;

  // --- Baba in the kitchen ---
  const babaDef = personById("baba")!;
  const baba = new Npc(ctx, buildPerson(babaDef.look, babaDef.outfits[0]), KITCHEN_SPOTS.babaCook, Math.PI, bounds);
  baba.player.setFeet("socks");
  subjectOn(ctx, "baba", baba.player.avatar.root, 0.55, new THREE.Vector3(0, 0.9, 0));

  // --- Kitchen props: simmering stew pot, bread basket, dinner bowls, and the photo on the wall ---
  const pot = buildStewPot(ctx);
  const breadBasket = buildBreadBasket(ctx);
  const tableSet = buildDinnerTableSet(ctx);
  dinnerPhotoFrame(ctx, shell);
  const syncTableVisuals = () => {
    pot.setTomato(has("tomato"));
    breadBasket.visible = has("bread");
    const served = has("seated");
    tableSet.visible = served;
    pot.setOnTable(served);
  };
  syncTableVisuals();

  // Reloading with dinner on the table: Baba sits at it, and Jiji too until the photo is taken
  // (after that he's back in his field).
  let jijiAtDinner = false;
  const seat = (who: Npc, spot: { pos: THREE.Vector3; yaw: number }) => {
    who.player.setFeet("socks");
    who.player.teleport(spot.pos.x, FLOOR, spot.pos.z);
    who.player.sit(spot.pos, spot.yaw, "sit", true);
  };
  if (has("seated")) {
    seat(baba, KITCHEN_SPOTS.babaSeat);
    if (!has("photo")) {
      jijiAtDinner = true;
      jiji.borrow();
      seat(jiji, KITCHEN_SPOTS.jijiSeat);
      table.serve();
    }
  }

  // At the table they turn to her camera while it's up.
  let facing = 0;
  ctx.updaters.push((dt) => {
    facing += ((jijiAtDinner && has("seated") && ctx.firstPerson ? 1 : 0) - facing) * (1 - Math.exp(-6 * dt));
  });
  for (const who of [baba, jiji])
    who.player.pose = (rig) => {
      if (facing < 0.01) return;
      rig.lookAt.copy(ctx.camPos);
      rig.set("look", facing);
    };

  let busy = false;
  const burst = (at: THREE.Vector3, colors: string[], n = 14) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      fx.sparkle.spawn(
        at.clone(),
        new THREE.Vector3(
          Math.cos(a) * (1.1 + Math.random() * 0.6),
          0.9 + Math.random() * 1.1,
          Math.sin(a) * (1.1 + Math.random() * 0.6),
        ),
        { life: 0.85, size: 0.055, grav: 3.5, drag: 1.8, color: colors[i % colors.length] },
      );
    }
  };

  // --- Baba gives the quest: she talks, takes what she's brought, and shows what's missing ---
  const inKitchen = () => inRect(KITCHEN, ctx.playerPos.x, ctx.playerPos.z);
  const giver = new QuestGiver(ctx, "dinner", baba, {
    cast: { jiji: jiji.player },
    near: () => inKitchen() && Math.hypot(ctx.playerPos.x - baba.pos.x, ctx.playerPos.z - baba.pos.z) < 3,
    busy: () => busy,
    onDone: (thing) => {
      syncTableVisuals();
      if (thing === "bread")
        burst(KITCHEN_SPOTS.tableTop.clone().add(new THREE.Vector3(-0.32, 0.15, 0.05)), [
          "#ffd166",
          "#f4b961",
          "#ffffff",
        ]);
      if (thing === "tomato") {
        burst(KITCHEN_SPOTS.stovePot.clone().add(new THREE.Vector3(0, 0.2, 0)), ["#e2473b", "#ffd166", "#8fd3a0"]);
        steam(ctx, KITCHEN_SPOTS.stovePot.clone().add(new THREE.Vector3(0, 0.24, 0)), 10, 0.16);
      }
    },
  });
  // Where the marker points: Jiji (step 2), and the table (the photo).
  quests.spot("jiji", () => jiji.pos, jiji.player.avatar.height + 0.75);
  quests.spot("table", () => KITCHEN_SPOTS.tableTop, 1.4);

  // --- Baba turns to her in the kitchen and waves now and then ---
  let babaGreetCd = 0;
  let jijiHintCd = 0;
  const syncJijiFeet = (p: Player) => {
    p.setFeet(p.pos.y > FLOOR - 0.12 && isIndoors(p.pos.x, p.pos.z) ? "socks" : "shoes");
  };
  ctx.updaters.push((dt) => {
    pot.update(dt);
    const p = ctx.playerPos;
    babaGreetCd = Math.max(0, babaGreetCd - dt);
    if (!busy && story.has(CAMERA) && !has("seated")) {
      if (inKitchen() && Math.hypot(p.x - baba.pos.x, p.z - baba.pos.z) < 3.2) {
        const yaw = Math.atan2(p.x - baba.pos.x, p.z - baba.pos.z);
        baba.player.yaw += wrapAngle(yaw - baba.player.yaw) * (1 - Math.exp(-5 * dt));
        if (babaGreetCd === 0 && state().asked && !giver.busy) {
          babaGreetCd = 16;
          baba.player.play(CLIPS.wave, { loops: 1 });
        }
      } else {
        // Back to the pot on the north counter.
        baba.player.yaw += wrapAngle(Math.PI - baba.player.yaw) * (1 - Math.exp(-3 * dt));
      }
    }

    // While Baba waits for him, Jiji shows what's up as she comes near.
    jijiHintCd = Math.max(0, jijiHintCd - dt);
    if (callingJiji() && !jiji.following && !jiji.busy && jijiHintCd === 0) {
      if (Math.hypot(p.x - jiji.pos.x, p.z - jiji.pos.z) < 4.5) {
        jijiHintCd = 8;
        jiji.say(["🍲", "🤝"], 2.4);
      }
    }

    // Jiji followed her into the kitchen: dinner is served.
    if (callingJiji() && jiji.following && !busy) {
      const jijiInKitchen = inRect(KITCHEN, jiji.pos.x, jiji.pos.z);
      const near = inKitchen() && Math.hypot(p.x - jiji.pos.x, p.z - jiji.pos.z) < 3.5;
      if (jijiInKitchen || near) void serveDinner();
    }
  });

  // --- "Come!": Jiji follows her (to dinner, or just for a walk) ---
  const startFollowing = async () => {
    const me = ctx.player?.();
    if (!me || jiji.busy || jiji.following || jijiAtDinner || busy) return;
    jiji.borrow();
    sfx.pop();
    play(
      sfx,
      [
        [0, 0, 1],
        [4, 0.7, 1.5],
      ],
      { beat: 0.12, type: "triangle", vol: 0.08, octave: 1 },
    );
    void jiji.faceTo(me.pos);
    if (callingJiji()) {
      busy = true;
      await ctx.talk("dinner.fetch", { cast: { jiji: jiji.player } });
      busy = false;
      quests.bringing("dinner", "seated", true);
    } else {
      jiji.player.play(CLIPS.wave, { loops: 1 });
      jiji.say(["🤝", "😊"], 2.0);
    }
    fx.hearts.spawn(jiji.pos.clone().add(new THREE.Vector3(0, 1.55, 0)), new THREE.Vector3(0, 0.7, 0), {
      life: 1.1,
      size: 0.12,
      color: "#ff7aa8",
    });
    jiji.followLeader(me, { slot: [-0.95, -0.55], onStep: syncJijiFeet });
  };

  const stopFollowing = () => {
    if (!jiji.following || callingJiji() || busy) return;
    jiji.followLeader(null);
    sfx.pop();
    jiji.player.play(CLIPS.wave, { loops: 1 });
    jiji.say(["👋"], 1.6);
    if (jiji.pos.x < -7.6) {
      jiji.player.setFeet("shoes");
      jiji.giveBack();
      return;
    }
    // Outside the field: back through the garden gate (or hop back from indoors), so he never gets stuck on a wall.
    void (async () => {
      await flow.sleep(1.1);
      if (jiji.following || jijiAtDinner) return;
      if (!isIndoors(jiji.pos.x, jiji.pos.z)) {
        await Promise.race([jiji.walkTo(new THREE.Vector3(-8.2, 0, 4.8), -Math.PI / 2), flow.sleep(4)]);
      }
      if (jiji.following || jijiAtDinner) return;
      jiji.player.setFeet("shoes");
      if (jiji.pos.x > -7.8) jiji.player.teleport(-8.4, 0, 4.8);
      jiji.giveBack();
    })();
  };

  const jijiPos = () => jiji.pos;
  const ready = () => story.has(CAMERA) && !busy && !giver.busy && !jijiAtDinner;
  ctx.interactables.push(
    {
      pos: jijiPos,
      radius: 1.85,
      icon: "🤝",
      label: t("act.come"),
      enabled: () => ready() && !jiji.busy && !jiji.following,
      act: () => void startFollowing(),
      onUse: PLAIN,
    },
    {
      pos: jijiPos,
      radius: 1.6,
      icon: "👋",
      label: t("act.bye"),
      enabled: () => ready() && jiji.following && !callingJiji(),
      act: stopFollowing,
      onUse: PLAIN,
    },
  );

  // --- Dinner is served ---
  const serveDinner = async () => {
    if (busy || has("seated")) return;
    busy = true;
    jijiAtDinner = true;
    jiji.followLeader(null);
    story.cutscene(true);

    // Over her shoulder, across the table toward Baba and Jiji.
    const mine = KITCHEN_SPOTS.momoSeat;
    ctx.stageCamera?.({ yaw: -0.5, pitch: 0.52, zoom: 0.72 });
    baba.player.play(CLIPS.cheer, { loops: 1 });
    jiji.player.play(CLIPS.wave, { loops: 1 });

    // Close to their seats first (a short timeout, so a chair never blocks them).
    const walkJiji = jiji.walkTo(new THREE.Vector3(-3.3, FLOOR, -2.25), -Math.PI / 2);
    const walkBaba = baba.walkTo(new THREE.Vector3(-4.5, FLOOR, -3.25), 0);
    const me = ctx.player?.();
    me?.direct({ pos: mine.stand, yaw: mine.yaw });
    await Promise.race([Promise.all([walkJiji, walkBaba]), flow.sleep(1.8)]);
    jiji.free();
    baba.free();
    me?.direct(null);
    me?.teleport(mine.stand.x, mine.stand.y, mine.stand.z);
    table.serve();
    table.sit();
    seat(jiji, KITCHEN_SPOTS.jijiSeat);
    seat(baba, KITCHEN_SPOTS.babaSeat);

    sfx.fanfare();
    const food = KITCHEN_SPOTS.tableTop.clone().add(new THREE.Vector3(0, 0.25, 0));
    burst(food, ["#ffd166", "#ff9fb8", "#8fd3a0", "#ffffff"], 22);
    steam(ctx, food, 12, 0.22);
    jiji.player.play(CLIPS.cheer, { loops: 1 });
    // Saved, the table is set, and they say so (then Baba asks for a photo).
    await giver.complete("seated");
    ctx.stageCamera?.(null);
    story.cutscene(false);
    busy = false;
  };

  // --- The photo at the table: the keepsake on the kitchen wall ---
  story.onPhoto(["baba", "jiji"], (shot) => {
    // Only while they're both at the table: a later photo of one of them mustn't replace it.
    if (!has("seated") || !jijiAtDinner) return;
    if (!shot.subjects.has("baba") && !shot.subjects.has("jiji")) return;
    const first = !has("photo");
    story.setKeepsake("dinner", shot.id, shot.canvas);
    if (!first) return;
    sfx.fanfare();
    ctx.hud.toast("🍲", t("dinner.done"));
    jiji.player.play(CLIPS.cheer, { loops: 1 });
    const top = KITCHEN_SPOTS.tableTop;
    burst(top.clone().add(new THREE.Vector3(0, 0.4, 0)), ["#ff9fb8", "#ffd166", "#ffffff"], 18);
    for (let i = 0; i < 6; i++)
      fx.hearts.spawn(
        top.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.7, (Math.random() - 0.5) * 0.5)),
        new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.8 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3),
        { life: 1.4, size: 0.13, color: "#ff7aa8" },
      );
    void giver.complete("photo");
  });

  // For the console and automated checks.
  const w = window as unknown as { __dinner?: Record<string, unknown> };
  w.__dinner = {
    baba,
    jiji,
    giver,
    state: () => ({
      bread: has("bread"),
      tomato: has("tomato"),
      seated: has("seated"),
      photo: has("photo"),
      following: jiji.following,
    }),
    startFollowing,
    stopFollowing,
  };
  return { baba };
}

/** Simmering clay stew pot: starts on the stove's open right burner, moves to the dinner table once served. */
function buildStewPot(ctx: GameCtx) {
  const g = group(ctx.scene, KITCHEN_SPOTS.stovePot.x, KITCHEN_SPOTS.stovePot.y, KITCHEN_SPOTS.stovePot.z);
  g.userData.dynamic = true;
  // Wooden trivet (shown only on the table).
  const trivet = part(g, geo.cyl(0.18, 0.19, 0.02, 16), mat("#b67c4b", { rough: 0.8 }), 0, 0.01, 0, { shadow: false });
  trivet.visible = false;
  // Cozy terracotta pot body and two side handles.
  const clay = mat("#c95a3d", { rough: 0.45 });
  part(g, geo.cyl(0.16, 0.13, 0.14, 18), clay, 0, 0.08, 0);
  part(g, geo.torus(0.16, 0.014), mat("#f2e3c8", { rough: 0.5 }), 0, 0.15, 0, { rx: Math.PI / 2, shadow: false });
  for (const s of [-1, 1]) part(g, geo.rbox(0.05, 0.025, 0.06, 0.01), clay, s * 0.175, 0.12, 0, { shadow: false });
  // Broth inside: creamy broth at first, rich red-orange tomato stew once the tomato goes in.
  const brothMat = mat("#f2d59a", { rough: 0.3 });
  const broth = part(g, geo.cyl(0.145, 0.145, 0.015, 16), brothMat, 0, 0.135, 0, { shadow: false });
  const chunks = group(g, 0, 0.145, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const r = 0.05 + (i % 2) * 0.045;
    part(
      chunks,
      geo.sphere(0.022, 8, 6),
      mat(i % 2 ? "#e2473b" : "#f5a642", { rough: 0.4 }),
      Math.cos(a) * r,
      0,
      Math.sin(a) * r,
      { sy: 0.7, shadow: false },
    );
  }
  chunks.visible = false;

  // Blue flame under the stove burner while cooking.
  const flame = new THREE.Mesh(
    geo.torus(0.07, 0.018),
    new THREE.MeshBasicMaterial({ color: "#5aa8ff", transparent: true, opacity: 0.8 }),
  );
  flame.rotation.x = Math.PI / 2;
  flame.position.set(KITCHEN_SPOTS.stovePot.x, KITCHEN_SPOTS.stovePot.y + 0.01, KITCHEN_SPOTS.stovePot.z);
  flame.userData.dynamic = true;
  ctx.scene.add(flame);

  let onTable = false;
  let rich = false;
  let clock = 0;
  const steamPos = new THREE.Vector3();

  return {
    setTomato(has: boolean) {
      rich = has;
      brothMat.color.set(has ? "#d9573b" : "#f2d59a");
      delete broth.userData.baseMat;
      chunks.visible = has;
    },
    setOnTable(served: boolean) {
      onTable = served;
      trivet.visible = served;
      flame.visible = !served;
      const at = served ? KITCHEN_SPOTS.tableTop : KITCHEN_SPOTS.stovePot;
      g.position.copy(at);
    },
    update(dt: number) {
      clock += dt;
      if (!onTable) flame.scale.setScalar(1 + Math.sin(clock * 28) * 0.08);
      const rate = onTable ? 5 : rich ? 7 : 3.5;
      if (Math.random() < dt * rate) {
        steamPos.copy(g.position).add(new THREE.Vector3(0, 0.18, 0));
        // On the table only little wisps, so their faces stay clear in the photo.
        steam(ctx, steamPos, 1, 0.12, onTable ? 0.4 : 1);
      }
    },
  };
}

/** A woven basket of bakery bread on the kitchen table (appears once bread is brought). */
function buildBreadBasket(ctx: GameCtx) {
  const g = group(
    ctx.scene,
    KITCHEN_SPOTS.tableTop.x - 0.34,
    KITCHEN_SPOTS.tableTop.y,
    KITCHEN_SPOTS.tableTop.z + 0.04,
  );
  g.userData.dynamic = true;
  part(g, geo.cyl(0.14, 0.11, 0.07, 14), mat("#d29e62", { rough: 0.85 }), 0, 0.035, 0);
  part(g, geo.cyl(0.125, 0.125, 0.01, 14), mat("#fff2dc", { rough: 0.9 }), 0, 0.068, 0, { shadow: false });
  const crust = mat("#e3a04f", { rough: 0.65 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    part(g, geo.torus(0.045, 0.024, Math.PI * 1.25), crust, Math.cos(a) * 0.045, 0.09, Math.sin(a) * 0.045, {
      rx: Math.PI / 2,
      rz: a,
      shadow: false,
    });
  }
  g.visible = false;
  return g;
}

/** Steaming stew bowls & spoons laid out for Baba, Jiji, and Momo once dinner is served. */
function buildDinnerTableSet(ctx: GameCtx) {
  const g = group(ctx.scene, KITCHEN_SPOTS.tableTop.x, KITCHEN_SPOTS.tableTop.y, KITCHEN_SPOTS.tableTop.z);
  g.userData.dynamic = true;
  const bowlMat = mat("#fff9f0", { rough: 0.3 });
  const stewMat = mat("#d9573b", { rough: 0.35 });
  const spoonMat = mat("#c3ccd5", { rough: 0.25 });
  const spots: [number, number, number][] = [
    [0, -0.22, 0], // Baba (north)
    [0.36, 0, -Math.PI / 2], // Jiji (east)
    [0, 0.22, Math.PI], // Momo (south)
  ];
  for (const [bx, bz, ry] of spots) {
    const b = group(g, bx, 0, bz, ry);
    part(b, geo.cyl(0.085, 0.055, 0.055, 14), bowlMat, 0, 0.028, 0);
    part(b, geo.cyl(0.072, 0.072, 0.01, 14), stewMat, 0, 0.05, 0, { shadow: false });
    part(b, geo.box(0.014, 0.008, 0.12), spoonMat, 0.11, 0.008, 0, { shadow: false });
  }
  g.visible = false;
  return g;
}

/**
 * A warm wooden frame on the east kitchen wall: holds the family dinner photo she took with Baba
 * and Jiji (the quest's keepsake), and stays on the wall for good.
 */
function dinnerPhotoFrame(ctx: GameCtx, shell: Shell) {
  const g = new THREE.Group();
  g.position.copy(KITCHEN_SPOTS.photoFrame.pos);
  g.rotation.y = KITCHEN_SPOTS.photoFrame.yaw;
  part(g, geo.box(0.5, 0.39, 0.026), mat("#c98a55", { rough: 0.65 }), 0, 0, 0, { shadow: false });
  part(g, geo.box(0.43, 0.32, 0.028), mat("#fffaf0", { rough: 0.9 }), 0, 0, 0.002, { shadow: false });
  keepsakePicture(ctx, "dinner", g, { w: 0.38, h: 0.285, z: 0.018 });
  shell.mount(g);
}

const wrapAngle = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
