import * as THREE from "three";
import { clip } from "../../../../engine/anim/clip";
import { geo, group, mat, part } from "../../../../engine/kit";
import { CLIPS } from "../../../anim/clips";
import type { GameCtx } from "../../../context";
import { QuestGiver } from "../../../quests/giver";
import { subjectOn } from "../../../snaps";
import type { Flow, Npc } from "../../home/field/flow";
import { COURT, CURB, SNOW_PILE } from "../plan";
import { hearts, quietForPhoto, smileForPhoto, sparkles, turnTo, v3 } from "./stage";

/** Where the two of them are in the courtyard: Tobi by the snow pile, Papa across from it, by his snowman. */
export const IN_COURT = {
  papa: { pos: v3(24.7, CURB, 30.8), yaw: Math.PI / 2 },
  tobi: { pos: v3(32.2, CURB, 30.5), yaw: -Math.PI / 2 - 0.3 },
};
/** Papa hops between these while they throw. */
const DODGE = [v3(24.7, CURB, 30), v3(24.4, CURB, 30.9), v3(24.9, CURB, 31.6)];
/** The big soft heap behind him that he ends up in. */
const DRIFT = v3(23, CURB, 31.1);
const SEAT = v3(DRIFT.x + 0.1, CURB + 0.36, DRIFT.z);
const SNOWMAN = v3(24.6, CURB, 33.1);
/** Hits until Papa gives up. */
const HITS = 3;

/** Papa ducks, arms over his head. */
const duck = clip("duck", (b) => {
  b.additive("body.rx", "head.rx");
  b.keys("crouch", [0, 0], [0.16, 1, "out"], [0.62, 1], [0.9, 0, "outBack"]);
  b.keys("body.rx", [0, 0], [0.16, 0.35, "out"], [0.62, 0.35], [0.9, 0]);
  for (const [arm, s] of [
    ["armR", -1],
    ["armL", 1],
  ] as const)
    b.keys(`${arm}.rz`, [0, s * 0.18], [0.14, s * 2.7, "out"], [0.62, s * 2.6], [0.9, s * 0.18]);
  b.keys("smile", [0.1, 0], [0.25, 1], [1.1, 1], [1.3, 0]);
});
/** Got one! He shakes with laughter. */
const laugh = clip("laugh", (b) => {
  b.additive("body.rx", "head.rx", "body.rz");
  b.wave("body.rx", 0, 1.2, { amp: 0.12, cycles: 5, mid: -0.1, fade: true });
  b.wave("head.rx", 0, 1.2, { amp: 0.14, cycles: 5, mid: -0.2, fade: true });
  b.wave("body.rz", 0, 1.2, { amp: 0.08, cycles: 2, fade: true });
  b.keys("smile", [0, 0], [0.12, 1], [1.05, 1], [1.2, 0]);
  b.event(0.02, "bounce", -5);
});
/** A throw: wind up, and over the top. */
const toss = clip("toss", (b) => {
  b.additive("body.rx");
  b.keys("armR.rx", [0, 0], [0.28, 0.9, "out"], [0.42, -2.3, "out"], [0.75, 0]);
  b.keys("armR.rz", [0, -0.18], [0.28, -0.7, "out"], [0.42, -0.2], [0.75, -0.18]);
  b.keys("body.rx", [0, 0], [0.28, -0.18, "out"], [0.44, 0.22, "out"], [0.8, 0]);
  b.event(0.38, "throw");
});
/** Lying in the snow, laughing: arms and legs make an angel. */
const angel = clip("angel", (b) => {
  b.wave("armR.rz", 0, 2.4, { amp: 0.7, cycles: 3, mid: -1.3 });
  b.wave("armL.rz", 0, 2.4, { amp: -0.7, cycles: 3, mid: 1.3 });
  b.keys("smile", [0, 1], [2.4, 1]);
});

/**
 * Let's get Papa!, in the Innenhof (the quest is `game/quests/snow.ts`): Tobi whispers his plan, she
 * makes snowballs, and both of them throw. Papa hops about, ducks Tobi's, laughs when hers land, and
 * lobs a soft one back, until he falls into the snow heap. For the photo, wherever she holds up her
 * camera, the brothers come and squeeze in behind her.
 *
 * Her throws find Papa by themselves when she faces about his way (`Target.aim`).
 */
export function snow(ctx: GameCtx, flow: Flow, papa: Npc, tobi: Npc, o: { here: boolean; quiet: () => boolean }) {
  const { quests, story, sfx, fx } = ctx;
  const state = () => quests.state("snow");
  scenery(ctx);
  if (!o.here) return { busy: () => false };

  const pile = v3(SNOW_PILE.x, CURB, SNOW_PILE.z);
  quests.spot("snow", () => pile, 1.4);
  quests.spot("target", () => papa.pos, papa.player.avatar.height + 0.6);
  for (const [id, who, y] of [
    ["papa", papa, 1.55],
    ["tobi", tobi, 1.5],
  ] as const)
    subjectOn(ctx, id, who.player.avatar.root, 0.34, v3(0, y, 0));

  let busy = false;
  let hits = 0;
  /** The game is on: she's throwing at him. */
  const playing = () => state().asked && state().step === 1;
  const photoTime = () => state().step === 2;
  const giver = new QuestGiver(ctx, "snow", tobi, {
    cast: { papa: papa.player },
    // Not while she's out with Omi: one thing at a time (the button still works).
    near: () => !o.quiet() && Math.hypot(ctx.playerPos.x - tobi.pos.x, ctx.playerPos.z - tobi.pos.z) < 2.7,
    busy: () => busy || ctx.held().kind === "snowball",
  });
  const photoUp = () => photoTime() && ctx.firstPerson;
  quietForPhoto(ctx, giver, tobi, photoUp);
  smileForPhoto(ctx, papa, photoUp);
  smileForPhoto(ctx, tobi, photoUp);

  const haha = (low = false) => {
    for (let i = 0; i < 4; i++)
      sfx.tone((low ? 190 : 250) - i * 8, 0.11, {
        type: "triangle",
        vol: 0.1,
        delay: i * 0.13,
        slideTo: low ? 150 : 200,
      });
  };
  const poof = (at: THREE.Vector3, n = 16, power = 1) => {
    sfx.noise(0.16, { vol: 0.13, freq: 900, filter: "lowpass" });
    for (let i = 0; i < n; i++)
      fx.dust.spawn(
        at.clone(),
        v3((Math.random() - 0.5) * 3 * power, (0.8 + Math.random() * 1.8) * power, (Math.random() - 0.5) * 3 * power),
        { life: 0.7, size: 0.055 * Math.sqrt(power), grav: 7, color: "#ffffff" },
      );
  };
  /** Someone's snowball, in a soft arc. */
  const lob = (from: Npc, to: () => THREE.Vector3, seconds = 0.75) => {
    let gone = false;
    return new Promise<void>((done) => {
      from.player.play(toss, {
        loops: 1,
        onEvent: (e) => {
          if (e.name !== "throw" || gone) return;
          gone = true;
          sfx.tone(300, 0.15, { vol: 0.05, slideTo: 600, type: "triangle" });
          const ball = part(ctx.scene, geo.sphere(0.08, 10, 8), mat("#ffffff", { rough: 0.9 }));
          ball.userData.dynamic = true;
          const a = from.player.visualPos.clone();
          a.y += from.player.avatar.height * 0.95;
          const b = to().clone();
          let k = 0;
          const tick = (dt: number) => {
            k = Math.min(1, k + dt / seconds);
            ball.position.lerpVectors(a, b, k).y += Math.sin(k * Math.PI) * 0.8;
            if (k < 1) return;
            ctx.updaters.splice(ctx.updaters.indexOf(tick), 1);
            ball.removeFromParent();
            poof(b, 12);
            done();
          };
          ctx.updaters.push(tick);
        },
      });
    });
  };
  const chest = (who: Npc) => who.player.visualPos.clone().setY(who.player.visualPos.y + 1.15);

  // --- She hits Papa ---
  const target = new THREE.Vector3();
  const hit = async () => {
    haha(true);
    hearts(ctx, papa.pos.clone().setY(CURB + 2), 3);
    poof(chest(papa), 10);
    papa.player.play(laugh, { loops: 1 });
    if (!playing() || busy) return;
    hits++;
    sfx.twinkle(hits);
    if (hits >= HITS) return void flop();
    // A soft one back: the first at his brother, the next at her feet.
    await flow.sleep(1);
    if (!playing() || busy) return;
    if (hits === 1) {
      void papa.faceTo(tobi.pos);
      await lob(papa, () => chest(tobi));
      haha();
      tobi.player.play(laugh, { loops: 1 });
    } else {
      const me = ctx.player?.();
      if (!me) return;
      void papa.faceTo(me.pos);
      await lob(papa, () => me.pos.clone().add(v3(Math.sin(me.yaw) * 0.45, 0.1, Math.cos(me.yaw) * 0.45)), 0.95);
      me.bounce(4);
      sfx.boing();
    }
  };
  ctx.targets.push({
    pos: () => target.set(papa.pos.x, papa.player.visualPos.y + (papa.player.seated ? 0.95 : 1.1), papa.pos.z),
    radius: 0.55,
    onHit: { squirtGun: null, snowball: () => void hit() },
    aim: () => state().asked && !busy,
  });

  /** All right, all right! Papa falls back into the heap and makes a snow angel. */
  const flop = async () => {
    busy = true;
    story.cutscene(true);
    ctx.stageCamera?.({ at: v3(24.6, CURB, 31), yaw: Math.PI / 2 - 0.25, pitch: 0.42, zoom: 0.92, height: 1 });
    await flow.sleep(0.5);
    await Promise.race([papa.walkTo(v3(DRIFT.x + 1.15, CURB, DRIFT.z), Math.PI / 2), flow.sleep(1.6)]);
    papa.free();
    papa.player.play(CLIPS.cheer, { loops: 1 });
    await flow.sleep(0.45);
    papa.player.sit(SEAT, Math.PI / 2, "lie", true);
    sfx.whoosh();
    await flow.sleep(0.28);
    sfx.land(1);
    poof(SEAT.clone(), 46, 1.7);
    papa.player.play(angel, { loops: 1 });
    haha(true);
    tobi.player.play(CLIPS.cheer, { loops: 1 });
    ctx.player?.()?.play(CLIPS.cheer, { loops: 1 });
    await flow.sleep(0.9);
    haha(true);
    sfx.fanfare();
    sparkles(ctx, SEAT.clone().setY(CURB + 1), ["#ffffff", "#8fd3f0", "#ffd166"], 22);
    await flow.sleep(1.2);
    papa.player.sit(SEAT, Math.PI / 2, "sit", true);
    await flow.sleep(0.4);
    await giver.complete("hit");
    ctx.stageCamera?.(null);
    story.cutscene(false);
    busy = false;
  };
  // Loading with only the photo left: he's still sitting there.
  if (photoTime()) {
    papa.player.teleport(DRIFT.x + 1.15, CURB, DRIFT.z);
    papa.player.sit(SEAT, Math.PI / 2, "sit", true);
  }

  // --- While they play ---
  let hop = 1;
  let at = 1;
  let throwIn = 2.5;
  const play = (dt: number) => {
    const me = ctx.playerPos;
    hop -= dt;
    if (hop <= 0) {
      hop = 1.5 + Math.random();
      at = (at + 1 + Math.floor(Math.random() * 2)) % DODGE.length;
      const to = DODGE[at];
      void papa.walkTo(to, Math.atan2(me.x - to.x, me.z - to.z));
    }
    throwIn -= dt;
    if (throwIn <= 0) {
      throwIn = 4 + Math.random() * 2;
      // Tobi's always just miss: Papa ducks, and it goes over his head.
      void tobi.faceTo(papa.pos);
      const over = papa.pos.clone().add(v3(-0.9, 0.5, 0));
      void lob(tobi, () => over, 0.95);
      void flow.sleep(0.75).then(() => {
        if (!playing() || busy) return;
        papa.player.play(duck, { loops: 1 });
        haha(true);
      });
    }
  };

  // --- The photo: they squeeze in behind her ---
  const from = new THREE.Vector3();
  let fromYaw = 0;
  let gathered = false;
  const gather = () => {
    const me = ctx.player?.();
    if (!me) return;
    const moved = Math.hypot(me.pos.x - from.x, me.pos.z - from.z) > 0.7;
    const turned = Math.abs(Math.atan2(Math.sin(me.yaw - fromYaw), Math.cos(me.yaw - fromYaw))) > 1;
    if (gathered && !moved && !turned) return;
    gathered = true;
    from.copy(me.pos);
    fromYaw = me.yaw;
    const f = v3(Math.sin(me.yaw), 0, Math.cos(me.yaw));
    for (const [who, side] of [
      [papa, 1],
      [tobi, -1],
    ] as const) {
      // Her right is (-cos, sin).
      const x = THREE.MathUtils.clamp(me.pos.x - f.x * 0.55 - f.z * side * 0.56, COURT.x0 + 0.5, COURT.x1 - 0.5);
      const z = THREE.MathUtils.clamp(me.pos.z - f.z * 0.55 + f.x * side * 0.56, COURT.z0 + 0.4, COURT.z1 - 0.4);
      who.player.stand();
      // From across the courtyard: they're quick.
      const far = Math.hypot(who.pos.x - x, who.pos.z - z);
      if (far > 2.2) who.player.teleport(x - f.x * 1.2 - f.z * side * 0.9, CURB, z - f.z * 1.2 + f.x * side * 0.9);
      const yaw = me.yaw;
      const mark = from.clone();
      void Promise.race([who.walkTo(v3(x, CURB, z), yaw), flow.sleep(1.4)]).then(() => {
        if (!photoTime() || mark.distanceTo(from) > 0.01) return;
        // Down on her level, or their heads wouldn't be in the picture.
        who.free();
        who.player.sit(v3(x, CURB + 0.24, z), yaw, "sit", true);
        sfx.pop();
      });
    }
  };
  const goHome = () => {
    for (const [who, p] of [
      [papa, IN_COURT.papa],
      [tobi, IN_COURT.tobi],
    ] as const) {
      who.player.stand();
      void Promise.race([who.walkTo(p.pos, p.yaw), flow.sleep(7)]).then(() => who.free());
    }
  };

  let wasPlaying = false;
  ctx.updaters.push((dt) => {
    const st = state();
    if (busy) return;
    if (st.step === 0 && st.asked && !giver.busy && story.free && ctx.held().kind === "snowball") {
      busy = true;
      void giver.complete("ball").then(() => (busy = false));
      return;
    }
    if (playing() && !giver.busy && story.free) play(dt);
    else if (wasPlaying && !playing()) papa.free();
    wasPlaying = playing();
    if (photoUp()) gather();
    else if (photoTime()) gathered = false;
    // Otherwise they turn to her when she comes by.
    if (!playing() && !photoTime() && !st.done && !giver.busy) {
      turnTo(ctx, tobi, dt, IN_COURT.tobi.yaw, 5);
      turnTo(ctx, papa, dt, IN_COURT.papa.yaw, 4);
    }
  });

  story.onPhoto(["papa", "tobi"], (shot) => {
    if (!photoTime() || shot.view !== "selfie") return;
    if (!shot.subjects.has("papa") || !shot.subjects.has("tobi")) return;
    story.setKeepsake("snow", shot.id, shot.canvas);
    sfx.fanfare();
    void giver.complete("photo").then(goHome);
  });

  (window as unknown as { __snow?: unknown }).__snow = { papa, tobi, giver, hits: () => hits };
  return { busy: () => busy || playing() || photoTime() };
}

/** The heap Papa falls into, and the snowman he has been building. */
function scenery(ctx: GameCtx) {
  const s = ctx.scene;
  const white = mat("#f6f9ff", { rough: 1 });
  for (const [x, z, r, h] of [
    [0, 0, 1.15, 0.3],
    [-0.5, 0.65, 0.7, 0.24],
    [-0.45, -0.75, 0.75, 0.26],
    [0.55, 0.6, 0.55, 0.16],
  ])
    part(s, geo.sphere(1, 18, 10), white, DRIFT.x + x, CURB, DRIFT.z + z, { sx: r, sy: h, sz: r, shadow: false });
  const g = group(s, SNOWMAN.x, CURB, SNOWMAN.z, Math.PI / 2 + 0.5);
  part(g, geo.sphere(0.34, 16, 12), white, 0, 0.28, 0);
  part(g, geo.sphere(0.25, 16, 12), white, 0, 0.72, 0);
  part(g, geo.sphere(0.18, 16, 12), white, 0, 1.06, 0);
  const coal = mat("#33303a", { rough: 0.8 });
  for (const e of [-1, 1]) part(g, geo.sphere(0.022, 8, 6), coal, e * 0.065, 1.1, 0.165, { shadow: false });
  for (const y of [0.62, 0.76]) part(g, geo.sphere(0.024, 8, 6), coal, 0, y, 0.245, { shadow: false });
  part(g, geo.cone(0.03, 0.17, 8), mat("#f08a24", { rough: 0.8 }), 0, 1.05, 0.24, { rx: Math.PI / 2, shadow: false });
  part(g, geo.torus(0.17, 0.04), mat("#d9594f", { rough: 0.95 }), 0, 0.91, 0, { rx: Math.PI / 2, shadow: false });
  part(g, geo.cyl(0.13, 0.15, 0.16, 14), coal, 0, 1.28, 0);
  part(g, geo.cyl(0.22, 0.22, 0.02, 16), coal, 0, 1.2, 0, { shadow: false });
  ctx.physics.cylinder(SNOWMAN.x, CURB + 0.6, SNOWMAN.z, 0.6, 0.32);
}
