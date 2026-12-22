import * as THREE from "three";
import { geo, mat, part, group } from "../../../engine/kit";
import { t } from "../../../i18n";
import { CLIPS } from "../../anim/clips";
import type { GameCtx } from "../../context";
import { buildPerson } from "../../family/person";
import { personById } from "../../family/specs";
import { NONE } from "../../items";
import { photos } from "../../photoStore";
import type { Player } from "../../player";
import { subjectOn } from "../../snaps";
import { CAMERA, DINNER_ASKED, DINNER_BREAD, DINNER_PHOTO, DINNER_SEATED, DINNER_TOMATO } from "../../story";
import { PLAIN, later, play, steam } from "./bits";
import { Flow, Npc } from "./field/flow";
import type { Jiji } from "./field/jiji";
import { KITCHEN_SPOTS } from "./kitchen";
import { ENGAWA, FLOOR, HOUSE, KITCHEN, inRect, type Shell } from "./shell";

const isIndoors = (x: number, z: number) => inRect(HOUSE, x, z) || inRect(ENGAWA, x, z);

/**
 * Baba's Dinner: a cozy multi-step character mission in Konan's house and yard.
 *
 * 1. Baba is simmering stew at the kitchen stove and needs bread from Konan's bakery (`🥐`) and a
 *    ripe red tomato from Jiji's field (`🍅`). Saying hello to her puts it on Momo's list
 *    (`game/quests.ts`).
 * 2. Once both ingredients are in, Baba asks Momo to bring Jiji in for dinner (`👴🍲`). Walking up
 *    to Jiji shows a `🤝` "Come!" button so he puts down his hoe and follows her into the house.
 * 3. Bringing Jiji into the kitchen serves dinner on the table—Baba & Jiji sit together waving.
 * 4. Snapping a photo (eye-view or selfie) with Baba or Jiji frames the dinner keepsake on the
 *    kitchen wall for good.
 *
 * Outside the dinner call, Jiji can still be invited with `🤝` ("Come!") anytime as a walking
 * companion around the garden and house.
 */
export function dinner(ctx: GameCtx, shell: Shell, jiji: Jiji, flow: Flow, bounds: (p: THREE.Vector3) => void) {
  const { fx, sfx, story } = ctx;
  const hasBread = () => story.has(DINNER_BREAD);
  const hasTomato = () => story.has(DINNER_TOMATO);
  const isSeated = () => story.has(DINNER_SEATED);
  const isDone = () => story.has(DINNER_PHOTO);
  const callingJiji = () => hasBread() && hasTomato() && !isSeated();

  // --- Baba in the kitchen ---
  const babaDef = personById("baba")!;
  const baba = new Npc(ctx, buildPerson(babaDef.look, babaDef.outfits[0]), KITCHEN_SPOTS.babaCook, Math.PI, bounds);
  baba.player.setFeet("socks");
  subjectOn(ctx, "baba", baba.player.avatar.root, 0.55, new THREE.Vector3(0, 0.9, 0));

  // --- Kitchen props: simmering stew pot, bread basket, dinner bowls, and wall photo frame ---
  const pot = buildStewPot(ctx);
  const breadBasket = buildBreadBasket(ctx);
  const tableSet = buildDinnerTableSet(ctx);
  dinnerPhotoFrame(ctx, shell);

  const syncTableVisuals = () => {
    pot.setTomato(hasTomato());
    breadBasket.visible = hasBread();
    const served = isSeated();
    tableSet.visible = served;
    pot.setOnTable(served);
  };
  syncTableVisuals();

  // If reloading mid-dinner (waiting for the photo), seat both Baba and Jiji at the table right away.
  // After the photo is done, Baba sits warmly by the dinner table while Jiji is back out in his field.
  let jijiAtDinner = false;
  if (isSeated()) {
    baba.player.teleport(KITCHEN_SPOTS.babaSeat.pos.x, FLOOR, KITCHEN_SPOTS.babaSeat.pos.z);
    baba.player.sit(KITCHEN_SPOTS.babaSeat.pos, KITCHEN_SPOTS.babaSeat.yaw, "sit", true);
    if (!isDone()) {
      jijiAtDinner = true;
      jiji.borrow();
      jiji.player.setFeet("socks");
      jiji.player.teleport(KITCHEN_SPOTS.jijiSeat.pos.x, FLOOR, KITCHEN_SPOTS.jijiSeat.pos.z);
      jiji.player.sit(KITCHEN_SPOTS.jijiSeat.pos, KITCHEN_SPOTS.jijiSeat.yaw, "sit", true);
    }
  }

  // --- Persistent picture bubble above Baba ---
  let lastBubble = "";
  const refreshBubble = (force = false) => {
    // Stay quiet during the brand-new-game bedroom intro until Mama gives the camera.
    if (!story.has(CAMERA)) {
      if (lastBubble) {
        baba.quiet();
        lastBubble = "";
      }
      return;
    }
    let icons: string[] | null = null;
    if (!isSeated()) {
      const need: string[] = [];
      if (!hasBread()) need.push("🥐");
      if (!hasTomato()) need.push("🍅");
      icons = need.length ? need : ["👴", "🍲"];
    } else if (!isDone()) {
      icons = ["📷", "✨"];
    }
    const key = icons ? icons.join(",") : "";
    if (!force && key === lastBubble) return;
    lastBubble = key;
    if (icons) baba.say(icons, Infinity);
    else baba.quiet();
  };
  refreshBubble();

  // --- Cooking & greeting ambient behavior ---
  let busy = false;
  let babaGreetCd = 0;
  let jijiHintCd = 0;
  const syncJijiFeet = (p: Player) => {
    p.setFeet(p.pos.y > FLOOR - 0.12 && isIndoors(p.pos.x, p.pos.z) ? "socks" : "shoes");
  };

  ctx.updaters.push((dt, time) => {
    pot.update(dt, time);
    refreshBubble();

    const p = ctx.playerPos;
    babaGreetCd = Math.max(0, babaGreetCd - dt);
    if (!busy && story.has(CAMERA)) {
      const d = Math.hypot(p.x - baba.pos.x, p.z - baba.pos.z);
      if (d < 3.2 && inRect(KITCHEN, p.x, p.z)) {
        if (!isSeated()) {
          // Turn warmly toward Momo while she's in the kitchen.
          const yaw = Math.atan2(p.x - baba.pos.x, p.z - baba.pos.z);
          baba.player.yaw += wrapAngle(yaw - baba.player.yaw) * (1 - Math.exp(-5 * dt));
        }
        if (babaGreetCd === 0) {
          babaGreetCd = 16;
          baba.player.play(CLIPS.wave, { loops: 1 });
        }
      } else if (!isSeated()) {
        // Facing the simmering pot on the north counter.
        baba.player.yaw += wrapAngle(Math.PI - baba.player.yaw) * (1 - Math.exp(-3 * dt));
      }
    }

    // When Baba is waiting for Jiji, give a gentle hint bubble on Jiji as she approaches him.
    jijiHintCd = Math.max(0, jijiHintCd - dt);
    if (callingJiji() && !jiji.following && !jiji.busy && jijiHintCd === 0) {
      const dj = Math.hypot(p.x - jiji.pos.x, p.z - jiji.pos.z);
      if (dj < 4.5) {
        jijiHintCd = 8;
        jiji.say(["🍲", "🤝"], 2.4);
      }
    }

    // Arrival check: while Jiji is following Momo into the kitchen for dinner, serve the feast!
    if (callingJiji() && jiji.following && !busy) {
      const jijiInKitchen = inRect(KITCHEN, jiji.pos.x, jiji.pos.z);
      const nearInKitchen = inRect(KITCHEN, p.x, p.z) && Math.hypot(p.x - jiji.pos.x, p.z - jiji.pos.z) < 3.5;
      if (jijiInKitchen || nearInKitchen) void serveDinner();
    }
  });

  // --- Stage 1: Handing ingredients to Baba ---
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

  const giveBread = () => {
    if (busy || hasBread()) return;
    busy = true;
    ctx.hold(NONE);
    void story.add(DINNER_BREAD);
    sfx.pop();
    play(
      sfx,
      [
        [0, 0, 1],
        [4, 0.8, 1],
        [7, 1.6, 2],
      ],
      { beat: 0.14, type: "triangle", vol: 0.09, octave: 1 },
    );
    syncTableVisuals();
    burst(KITCHEN_SPOTS.tableTop.clone().add(new THREE.Vector3(-0.32, 0.15, 0.05)), ["#ffd166", "#f4b961", "#ffffff"]);
    baba.player.play(CLIPS.cheer, { loops: 1 });
    fx.hearts.spawn(baba.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), new THREE.Vector3(0, 0.7, 0), {
      life: 1.2,
      size: 0.13,
      color: "#ff7aa8",
    });
    later(ctx, 1.1, () => {
      busy = false;
      refreshBubble(true);
    });
  };

  const giveTomato = () => {
    if (busy || hasTomato()) return;
    busy = true;
    ctx.hold(NONE);
    void story.add(DINNER_TOMATO);
    sfx.pop();
    play(
      sfx,
      [
        [2, 0, 1],
        [5, 0.8, 1],
        [9, 1.6, 2],
      ],
      { beat: 0.14, type: "triangle", vol: 0.09, octave: 1 },
    );
    syncTableVisuals();
    burst(KITCHEN_SPOTS.stovePot.clone().add(new THREE.Vector3(0, 0.2, 0)), ["#e2473b", "#ffd166", "#8fd3a0"]);
    steam(ctx, KITCHEN_SPOTS.stovePot.clone().add(new THREE.Vector3(0, 0.24, 0)), 10, 0.16);
    baba.player.play(CLIPS.cheer, { loops: 1 });
    fx.hearts.spawn(baba.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), new THREE.Vector3(0, 0.7, 0), {
      life: 1.2,
      size: 0.13,
      color: "#ff7aa8",
    });
    later(ctx, 1.1, () => {
      busy = false;
      refreshBubble(true);
    });
  };

  const talkToBaba = () => {
    if (busy) return;
    sfx.pop();
    baba.player.play(CLIPS.wave, { loops: 1 });
    if (isDone()) {
      baba.say(["❤️", "😊"], 2.2);
      fx.hearts.spawn(baba.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), new THREE.Vector3(0, 0.7, 0), {
        life: 1.1,
        size: 0.12,
        color: "#ff7aa8",
      });
    } else {
      void story.add(DINNER_ASKED);
      refreshBubble(true);
    }
  };

  const babaPos = () => baba.pos;
  // Separate interactables so the HUD action button swaps cleanly between 🥐 Give, 🍅 Give, and chat.
  ctx.interactables.push(
    {
      pos: babaPos,
      radius: 1.6,
      icon: "🥐",
      label: t("act.give"),
      enabled: () => story.has(CAMERA) && !busy && !isSeated() && !hasBread() && ctx.held().kind === "bread",
      act: giveBread,
      onUse: { ...PLAIN, bread: giveBread },
    },
    {
      pos: babaPos,
      radius: 1.6,
      icon: "🍅",
      label: t("act.give"),
      enabled: () => story.has(CAMERA) && !busy && !isSeated() && !hasTomato() && ctx.held().kind === "tomato",
      act: giveTomato,
      onUse: { ...PLAIN, tomato: giveTomato },
    },
    {
      pos: babaPos,
      radius: 1.5,
      icon: "👵",
      label: t("act.hello"),
      enabled: () =>
        story.has(CAMERA) &&
        !busy &&
        !(
          (!isSeated() && !hasBread() && ctx.held().kind === "bread") ||
          (!isSeated() && !hasTomato() && ctx.held().kind === "tomato")
        ),
      act: talkToBaba,
      onUse: PLAIN,
    },
  );

  // --- "Follow Me" companion mechanic for Jiji ---
  const startFollowing = () => {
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
    jiji.player.play(CLIPS.wave, { loops: 1 });
    jiji.say(callingJiji() ? ["🤝", "🍲"] : ["🤝", "😊"], 2.0);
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
    // Outside the field: route back through the garden gate (or hop back if indoors) so he never gets stuck on a wall.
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
  ctx.interactables.push(
    {
      pos: jijiPos,
      radius: 1.85,
      icon: "🤝",
      label: t("act.come"),
      enabled: () => story.has(CAMERA) && !busy && !jiji.busy && !jiji.following && !jijiAtDinner,
      act: startFollowing,
      onUse: PLAIN,
    },
    {
      pos: jijiPos,
      radius: 1.6,
      icon: "👋",
      label: t("act.bye"),
      enabled: () => story.has(CAMERA) && !busy && jiji.following && !callingJiji() && !jijiAtDinner,
      act: stopFollowing,
      onUse: PLAIN,
    },
  );

  // --- Stage 2 -> Stage 3: Serve Dinner at the Table ---
  const serveDinner = async () => {
    if (busy || isSeated()) return;
    busy = true;
    jijiAtDinner = true;
    jiji.followLeader(null);
    story.cutscene(true);

    // Stage the camera looking warmly across the kitchen table toward Baba and Jiji.
    ctx.stageCamera?.({ yaw: 0.18, pitch: 0.52, zoom: 0.72 });
    baba.quiet();
    jiji.say(["🍲", "✨"], 1.8);
    baba.say(["😊", "🍲"], 1.8);
    baba.player.play(CLIPS.cheer, { loops: 1 });
    jiji.player.play(CLIPS.wave, { loops: 1 });

    // Walk both of them close to their seats (with a clean short timeout so a chair never blocks).
    const walkJiji = jiji.walkTo(new THREE.Vector3(-3.3, FLOOR, -2.25), -Math.PI / 2);
    const walkBaba = baba.walkTo(new THREE.Vector3(-4.5, FLOOR, -3.25), 0);
    await Promise.race([Promise.all([walkJiji, walkBaba]), flow.sleep(1.8)]);

    jiji.free();
    baba.free();
    jiji.player.setFeet("socks");
    baba.player.setFeet("socks");
    jiji.player.teleport(KITCHEN_SPOTS.jijiSeat.pos.x, FLOOR, KITCHEN_SPOTS.jijiSeat.pos.z);
    jiji.player.sit(KITCHEN_SPOTS.jijiSeat.pos, KITCHEN_SPOTS.jijiSeat.yaw, "sit", true);
    baba.player.teleport(KITCHEN_SPOTS.babaSeat.pos.x, FLOOR, KITCHEN_SPOTS.babaSeat.pos.z);
    baba.player.sit(KITCHEN_SPOTS.babaSeat.pos, KITCHEN_SPOTS.babaSeat.yaw, "sit", true);

    await story.add(DINNER_SEATED);
    syncTableVisuals();
    sfx.fanfare();
    burst(
      KITCHEN_SPOTS.tableTop.clone().add(new THREE.Vector3(0, 0.25, 0)),
      ["#ffd166", "#ff9fb8", "#8fd3a0", "#ffffff"],
      22,
    );
    steam(ctx, KITCHEN_SPOTS.tableTop.clone().add(new THREE.Vector3(0, 0.25, 0)), 12, 0.22);
    baba.player.play(CLIPS.cheer, { loops: 1 });
    jiji.player.play(CLIPS.cheer, { loops: 1 });

    await flow.sleep(1.2);
    ctx.stageCamera?.(null);
    story.cutscene(false);
    busy = false;
    refreshBubble(true);
  };

  // --- Stage 3: Family Dinner Photo ---
  story.onPhoto(["baba", "jiji"], (shot) => {
    // Only while they're both at the table: a later photo of one of them mustn't replace the keepsake.
    if (!isSeated() || !jijiAtDinner) return;
    if (!shot.subjects.has("baba") && !shot.subjects.has("jiji")) return;
    const firstTime = !isDone();
    story.setDinnerPhoto(shot.id, shot.canvas);
    if (firstTime) {
      void story.add(DINNER_PHOTO);
      sfx.fanfare();
      ctx.hud.toast("🍲", t("dinner.done"));
      baba.player.play(CLIPS.cheer, { loops: 1 });
      if (jijiAtDinner) jiji.player.play(CLIPS.cheer, { loops: 1 });
      burst(KITCHEN_SPOTS.tableTop.clone().add(new THREE.Vector3(0, 0.4, 0)), ["#ff9fb8", "#ffd166", "#ffffff"], 18);
      for (let i = 0; i < 6; i++)
        fx.hearts.spawn(
          KITCHEN_SPOTS.tableTop
            .clone()
            .add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.7, (Math.random() - 0.5) * 0.5)),
          new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.8 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3),
          { life: 1.4, size: 0.13, color: "#ff7aa8" },
        );
      lastBubble = "";
      baba.say(["❤️", "📷"], 2.8);
    }
  });

  // Console handle for quick playtesting/debugging.
  const w = window as unknown as { __dinner?: Record<string, unknown> };
  w.__dinner = {
    baba,
    jiji,
    state: () => ({
      bread: hasBread(),
      tomato: hasTomato(),
      seated: isSeated(),
      photo: isDone(),
      following: jiji.following,
    }),
    startFollowing,
    stopFollowing,
  };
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
    update(dt: number, time: number) {
      if (!onTable) flame.scale.setScalar(1 + Math.sin(time * 28) * 0.08);
      const rate = onTable ? 5 : rich ? 7 : 3.5;
      if (Math.random() < dt * rate) {
        steamPos.copy(g.position).add(new THREE.Vector3(0, 0.18, 0));
        steam(ctx, steamPos, 1, 0.12);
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
 * and Jiji, and stays on the wall for good.
 */
function dinnerPhotoFrame(ctx: GameCtx, shell: Shell) {
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 240;
  const cg = c.getContext("2d")!;
  cg.fillStyle = "#fffaf0";
  cg.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const g = new THREE.Group();
  g.position.copy(KITCHEN_SPOTS.photoFrame.pos);
  g.rotation.y = KITCHEN_SPOTS.photoFrame.yaw;
  g.userData.dynamic = true;
  part(g, geo.box(0.5, 0.39, 0.026), mat("#c98a55", { rough: 0.65 }), 0, 0, 0, { shadow: false });
  part(g, geo.box(0.43, 0.32, 0.028), mat("#fffaf0", { rough: 0.9 }), 0, 0, 0.002, { shadow: false });
  const pic = new THREE.Mesh(
    new THREE.PlaneGeometry(0.38, 0.285),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }),
  );
  pic.position.z = 0.018;
  g.add(pic);
  g.visible = false;
  shell.mount(g);

  const paint = (src: CanvasImageSource, sw: number, sh: number, sparkle = false) => {
    const ar = c.width / c.height;
    const sar = sw / Math.max(1, sh);
    let sx = 0;
    let sy = 0;
    let rw = sw;
    let rh = sh;
    if (sar > ar) {
      rw = sh * ar;
      sx = (sw - rw) / 2;
    } else {
      rh = sw / ar;
      sy = (sh - rh) / 2;
    }
    cg.drawImage(src, sx, sy, rw, rh, 0, 0, c.width, c.height);
    tex.needsUpdate = true;
    g.visible = true;
    if (sparkle) {
      const at = g.getWorldPosition(new THREE.Vector3());
      for (let i = 0; i < 14; i++)
        ctx.fx.sparkle.spawn(
          at.clone().add(new THREE.Vector3(-0.08, (Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.3)),
          new THREE.Vector3(-0.3 - Math.random() * 0.4, 0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 0.9),
          { life: 0.95, size: 0.04, grav: 1.5, color: ["#ffd166", "#ff9fb8", "#ffffff"][i % 3] },
        );
    }
  };

  const loadById = (id: string) => {
    void photos
      .thumb(id)
      .then((b) => b ?? photos.full(id))
      .then((blob) => {
        if (!blob || !g.parent) return;
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          if (g.parent) paint(img, img.naturalWidth, img.naturalHeight);
        };
        img.onerror = () => URL.revokeObjectURL(url);
        img.src = url;
      })
      .catch(() => {});
  };

  if (ctx.story.dinnerPhoto) loadById(ctx.story.dinnerPhoto);
  ctx.story.onDinnerPhoto((id, canvas) => {
    if (canvas) paint(canvas, canvas.width, canvas.height, true);
    else loadById(id);
  });
}

const wrapAngle = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
