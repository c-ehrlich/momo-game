import * as THREE from "three";
import { geo, group, mat, part } from "../../../../engine/kit";
import { t } from "../../../../i18n";
import { payWithCoins, pickFromMenu } from "../../../../ui/cards/cafe";
import { CLIPS } from "../../../anim/clips";
import type { AvatarRig } from "../../../anim/avatarRig";
import { buildAvatar, DEFAULT_AVATAR } from "../../../avatar";
import type { GameCtx } from "../../../context";
import { buildPerson } from "../../../family/person";
import { personById } from "../../../family/specs";
import { momoOutfit } from "../../../outfits";
import { shopkeeper } from "../../../people";
import { QuestGiver } from "../../../quests/giver";
import { subjectOn } from "../../../snaps";
import { press, Spring } from "../../home/bits";
import { Hold, type Flow } from "../../home/field/flow";
import { chair } from "../../omi/rooms";
import { CURB, OMI_DOOR } from "../plan";
import { CAKES, cake as cakeModel, melange, serviceTray, type CakeId } from "./models";
import { cutOut, hearts, person, quietForPhoto, smileForPhoto, sparkles, v3 } from "./stage";

/** In front of the pastry case, and the waiter behind it. */
const COUNTER = v3(29, CURB, 13.9);
const WAITER = v3(29.4, CURB, 15.66);
/** Omi waits beside her while she orders (following, she'd climb the furniture). */
const OMI_WAITS = v3(30.1, CURB, 12.5);
/** The tray waits on a little stand beside the case, low enough for her. */
const TRAY_AT = v3(28.3, CURB + 0.74, 14.75);
/**
 * Their table stands out on the square, a few careful steps from the counter. Both chairs are on its
 * north side, next to each other, so a selfie from the table has the two of them and the cathedral.
 */
const TABLE = v3(25.5, CURB, 8.8);
const TOP = CURB + 0.66;
const SEAT_Y = CURB + 0.47;
const HER = { seat: v3(25.08, SEAT_Y, 7.78), stand: v3(25.2, CURB, 8.14) };
const OMI = { seat: v3(25.9, SEAT_Y, 7.7), stand: v3(26.45, CURB, 8.05) };
const PRICE = 7;

/**
 * Kaffeehaus with Omi, the block's part of it (the quest is `game/quests/cake.ts`, she asks in her flat,
 * `worlds/omi/`): Omi walks along; at the counter there's a picture menu and then euro coins to pay
 * with (`ui/cards/cafe.ts`); the tray wobbles all the way to the table but nothing ever falls off.
 */
export function cake(ctx: GameCtx, flow: Flow, bounds: (p: THREE.Vector3) => void) {
  const { quests, story, sfx, fx } = ctx;
  const state = () => quests.state("cake");
  /** They're out together: Omi is in the block. */
  const outing = () => state().asked && !state().done;

  // The café's side of it is always there: the waiter, and a table on the square.
  const waiter = shopkeeper(ctx, WAITER.x, WAITER.y, WAITER.z, Math.PI, {
    shirt: "#fdfaf4",
    apron: "#33363a",
    hair: "#5a4030",
  });
  void waiter;
  buildTable(ctx);
  quests.spot("cafe", () => COUNTER, 1.9);
  quests.spot("table", () => TABLE, 1.6);
  if (!outing()) return { atCounter: () => false, out: () => false };

  /** Steam from Omi's cup: a small one, it's a small cup. */
  const puff = (at: THREE.Vector3, n = 1) => {
    for (let i = 0; i < n; i++)
      fx.dust.spawn(
        at.clone().add(v3((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.04)),
        v3((Math.random() - 0.5) * 0.06, 0.18 + Math.random() * 0.12, 0),
        { life: 0.8, size: 0.018 + Math.random() * 0.014, drag: 0.8, color: "#ffffff" },
      );
  };

  let busy = false;
  let chosen: CakeId = "sacher";
  const omi = person(ctx, "omi", "coat", v3(OMI_DOOR.x + 1.4, CURB, OMI_DOOR.z - 2.6), Math.PI, bounds);
  subjectOn(ctx, "omi", omi.player.avatar.root, 0.36, v3(0, 1.42, 0));
  const giver = new QuestGiver(ctx, "cake", omi, {
    near: () => false,
    // Walking along, she'd only be in the way of the button at the counter.
    busy: () => busy || omi.following,
  });
  smileForPhoto(ctx, omi, () => omi.player.seated && state().step === 3);

  quietForPhoto(ctx, giver, omi, () => ctx.firstPerson);

  // --- Omi comes along ---
  let started = false;
  const seatOmi = () => {
    omi.free();
    omi.player.teleport(OMI.stand.x, CURB, OMI.stand.z);
    omi.player.sit(OMI.seat, 0, "sit", true);
  };
  let waiting = false;
  const come = () => {
    const me = ctx.player?.();
    if (!me) return;
    // At the counter she stands aside, until the tray is on its way (or she has wandered off).
    const away = me.pos.distanceTo(COUNTER);
    const wait = state().step > 0 && !carrying && away < (waiting ? 5 : 4);
    if (wait && !waiting) void omi.walkTo(OMI_WAITS, -0.55).then(() => waiting && omi.free());
    else if (!wait && !omi.following) omi.followLeader(me, { slot: [-0.95, -0.7] });
    waiting = wait;
  };

  let carrying = false;

  // --- What's on the table and the tray ---
  let tray: ReturnType<typeof serviceTray> | null = null;
  const served = new THREE.Group();
  served.userData.dynamic = true;
  ctx.scene.add(served);
  const setTray = (id: CakeId) => {
    tray?.root.removeFromParent();
    tray = serviceTray(id);
    tray.root.userData.dynamic = true;
    tray.root.position.copy(TRAY_AT);
    ctx.scene.add(tray.root);
  };
  const serve = (id: CakeId) => {
    tray?.root.removeFromParent();
    tray = null;
    served.clear();
    const cup = melange();
    cup.position.set(TABLE.x + 0.17, TOP, TABLE.z - 0.17);
    const plate = cakeModel(id);
    plate.position.set(TABLE.x - 0.2, TOP, TABLE.z - 0.18);
    served.add(cup, plate);
  };

  // Loading in the middle of it: the tray waits on the counter, or they're at the table already.
  if (state().step === 2) setTray(chosen);
  if (state().step === 3) {
    serve(chosen);
    seatOmi();
  }

  // --- Ordering and paying ---
  const order = async () => {
    const me = ctx.player?.();
    if (busy || !me) return;
    busy = true;
    story.cutscene(true);
    const hold = new Hold(me, COUNTER, 0);
    ctx.stageCamera?.({ at: v3(29.2, CURB, 14.4), yaw: Math.PI + 0.55, pitch: 0.26, zoom: 0.72, height: 1.1 });
    sfx.dingDong();
    await flow.until(() => hold.there, 1.5);
    const pic = (m: THREE.Object3D) => cutOut(ctx, m, 0.62);
    const omiDef = personById("omi")!;
    const drink = { id: "melange", name: t("cafe.melange"), picture: pic(melange()) };
    const cakes = CAKES.map((c) => ({ id: c.id, name: t(c.name), picture: pic(cakeModel(c.id)) }));
    const faces = {
      guest: cutOut(ctx, buildPerson(omiDef.look, omiDef.outfits[0]).head, 0.05),
      hero: cutOut(ctx, buildAvatar(DEFAULT_AVATAR, momoOutfit(ctx.outfit())).head, 0.05),
    };
    chosen = (await pickFromMenu(ctx.hud.root, sfx, { drink, cakes, faces })) as CakeId;
    await flow.sleep(0.4);
    await payWithCoins(ctx.hud.root, sfx, {
      price: PRICE,
      items: [drink.picture, cakes.find((c) => c.id === chosen)!.picture],
    });
    setTray(chosen);
    sfx.clack();
    sparkles(ctx, TRAY_AT.clone().add(v3(0, 0.2, 0)), ["#ffd166", "#ffffff", "#ffb3c4"], 14, 0.8);
    puff(TRAY_AT.clone().add(v3(0, 0.12, 0)), 4);
    omi.player.play(CLIPS.cheer, { loops: 1 });
    await flow.sleep(0.6);
    await giver.complete("order");
    hold.release();
    ctx.stageCamera?.(null);
    story.cutscene(false);
    busy = false;
  };

  // --- The tray: both hands, small steps, and everything on it slides about ---
  const tiltX = new Spring(ctx, 46, 2.6);
  const tiltZ = new Spring(ctx, 46, 2.6);
  const slide = new Spring(ctx, 30, 3.4);
  const was = new THREE.Vector3();
  let wasYaw = 0;
  let clink = 0;
  const carry = (rig: AvatarRig) => {
    const me = ctx.player?.();
    if (!me || !tray) return;
    const p = me.visualPos;
    const f = v3(Math.sin(me.yaw), 0, Math.cos(me.yaw));
    const at = tray.root.position.set(p.x + f.x * 0.36, p.y + 0.56, p.z + f.z * 0.36);
    tray.root.rotation.set(clampTilt(tiltX.x), me.yaw, clampTilt(tiltZ.x), "YXZ");
    // Her right is (-cos, sin).
    for (const [side, s] of [
      ["R", -1],
      ["L", 1],
    ] as const) {
      rig.reach[side].target.set(at.x + f.z * s * 0.19, at.y - 0.01, at.z - f.x * s * 0.19);
      rig.set(`reach${side}`, 1);
    }
  };
  const pickUp = () => {
    const me = ctx.player?.();
    if (!me || !tray || carrying) return;
    carrying = true;
    ctx.hold({ kind: "none" });
    was.copy(me.vel);
    wasYaw = me.yaw;
    tiltX.kick(0.9);
    sfx.pop();
    quests.bringing("cake", "tray", true);
  };
  ctx.updaters.push((dt, time) => {
    const me = ctx.player?.();
    if (!me || !tray || !carrying || dt <= 0) return;
    // The camera has her hands while it's up; the tray comes back afterwards.
    tray.root.visible = !ctx.firstPerson;
    if (ctx.firstPerson) return;
    me.pose = carry;
    me.speedScale = 0.55;
    // Every start, stop and turn tips it, and walking rocks it a little all the time.
    const ax = me.vel.x - was.x;
    const az = me.vel.z - was.z;
    was.copy(me.vel);
    const turn = Math.atan2(Math.sin(me.yaw - wasYaw), Math.cos(me.yaw - wasYaw));
    wasYaw = me.yaw;
    const s = Math.sin(me.yaw);
    const c = Math.cos(me.yaw);
    const speed = Math.hypot(me.vel.x, me.vel.z);
    tiltX.kick(-(ax * s + az * c) * 0.55 + Math.sin(time * 7.3) * speed * dt * 2.4);
    tiltZ.kick((ax * c - az * s) * 0.55 - turn * 1.1 + Math.sin(time * 5.1 + 1) * speed * dt * 3.4);
    slide.kick(-tiltZ.x * dt * 9);
    const dx = Math.max(-0.045, Math.min(0.045, slide.x * 0.6));
    const dz = Math.max(-0.05, Math.min(0.05, tiltX.x * 0.2));
    tray.cup.position.set(-0.088 + dx, 0.013, 0.01 + dz);
    tray.plate.position.set(0.09 + dx, 0.013, 0.02 + dz);
    tray.cup.rotation.z = -clampTilt(tiltZ.x) * 0.7;
    clink -= dt;
    if (clink < 0 && Math.abs(tiltZ.x) + Math.abs(tiltX.x) > 0.24) {
      clink = 0.7;
      sfx.tone(2300 + Math.random() * 500, 0.12, { vol: 0.035, type: "triangle" });
      // A drop hops up and lands right back in the cup.
      fx.sparkle.spawn(
        tray.cup.getWorldPosition(new THREE.Vector3()).add(v3(0, 0.09, 0)),
        v3((Math.random() - 0.5) * 0.1, 0.95, 0),
        { life: 0.42, size: 0.022, grav: 5, color: "#fff7e6" },
      );
    }
  });

  // --- At the table ---
  const putDown = async () => {
    const me = ctx.player?.();
    if (busy || !me || !tray) return;
    busy = true;
    story.cutscene(true);
    carrying = false;
    me.pose = null;
    me.speedScale = 1;
    serve(chosen);
    sfx.clack();
    ctx.stageCamera?.({ at: v3(25.5, CURB, 8.3), yaw: 0.35, pitch: 0.24, zoom: 0.72, height: 1.05 });
    sparkles(ctx, v3(TABLE.x, TOP + 0.15, TABLE.z), ["#ffd166", "#ffffff", "#ffb3c4"], 18);
    const hold = new Hold(me, HER.stand, 0);
    await Promise.race([Promise.all([omi.walkTo(OMI.stand, 0), flow.until(() => hold.there, 2)]), flow.sleep(2.6)]);
    hold.release();
    seatOmi();
    // She stands up again right beside Omi, in front of her chair.
    me.teleport(HER.stand.x, CURB, HER.stand.z);
    me.sit(HER.seat, 0);
    await flow.sleep(0.7);
    sfx.yum();
    hearts(ctx, HER.seat.clone().setY(CURB + 1.35));
    puff(v3(TABLE.x + 0.17, TOP + 0.1, TABLE.z - 0.17), 3);
    await flow.sleep(0.5);
    await giver.complete("tray");
    ctx.stageCamera?.(null);
    story.cutscene(false);
    busy = false;
  };

  press(ctx, COUNTER, "🍰", t("act.order"), () => void order(), {
    radius: 1.7,
    enabled: () => !busy && !giver.busy && state().step === 1,
  });
  press(ctx, COUNTER, "☕", t("act.carry"), pickUp, {
    radius: 1.7,
    enabled: () => !busy && !giver.busy && !carrying && state().step === 2,
  });
  press(ctx, TABLE, "🍽️", t("act.putDown"), () => void putDown(), {
    radius: 1.6,
    enabled: () => !busy && carrying,
  });

  ctx.updaters.push((dt) => {
    const me = ctx.player?.();
    if (!me) return;
    const st = state();
    if (!started) {
      // She came out of the door (or loaded the level): Omi is with her.
      started = true;
      if (st.step < 3) {
        const p = me.pos;
        omi.player.teleport(p.x + 0.9, p.y, p.z + 0.2);
      }
    }
    if (st.step < 3 && (!busy || st.step === 1 || tray)) come();
    // At the café.
    if (st.step === 0 && !busy && !giver.busy && story.free && me.pos.distanceTo(COUNTER) < 4.2) {
      busy = true;
      void giver.complete("cafe").then(() => (busy = false));
    }
    // Not into her selfie.
    if (served.children.length && !ctx.firstPerson && Math.random() < dt * 0.8)
      puff(v3(TABLE.x + 0.17, TOP + 0.09, TABLE.z - 0.17));
  });

  // --- The two of them at the table: the keepsake on Omi's wall ---
  story.onPhoto(["omi"], (shot) => {
    if (state().step !== 3 || shot.view !== "selfie" || !shot.subjects.has("omi")) return;
    story.setKeepsake("cake", shot.id, shot.canvas);
    sfx.fanfare();
    omi.player.play(CLIPS.cheer, { loops: 1 });
    hearts(ctx, omi.player.visualPos.clone().setY(CURB + 1.5), 7);
    void giver.complete("photo");
  });

  (window as unknown as { __cake?: unknown }).__cake = {
    omi,
    giver,
    order,
    pickUp,
    putDown,
    tilt: () => [tiltX.x, tiltZ.x],
    carrying: () => carrying,
  };
  return {
    /** The counter is busy with their order (no buying cake just like that). */
    atCounter: () => outing(),
    out: outing,
  };
}

const clampTilt = (x: number) => Math.max(-0.2, Math.min(0.2, x));

/** A marble table with two bentwood chairs side by side, on the square. */
function buildTable(ctx: GameCtx) {
  const g = group(ctx.scene, TABLE.x, CURB, TABLE.z);
  const iron = mat("#3a3230", { rough: 0.6 });
  part(g, geo.cyl(0.42, 0.42, 0.04, 24), mat("#eeeae2", { rough: 0.3 }), 0, 0.64, 0);
  part(g, geo.torus(0.42, 0.014), mat("#d9a93f", { rough: 0.35 }), 0, 0.64, 0, { rx: Math.PI / 2, shadow: false });
  part(g, geo.cyl(0.035, 0.05, 0.6, 10), iron, 0, 0.32, 0);
  part(g, geo.cyl(0.24, 0.27, 0.04, 16), iron, 0, 0.02, 0);
  // A little vase in the middle.
  part(g, geo.cyl(0.028, 0.036, 0.09, 10), mat("#9fc4b4", { rough: 0.4 }), 0, 0.705, 0.12, { shadow: false });
  part(g, geo.sphere(0.04, 10, 8), mat("#e2473b", { rough: 0.8 }), 0, 0.79, 0.12, { shadow: false });
  ctx.physics.cylinder(TABLE.x, CURB + 0.33, TABLE.z, 0.33, 0.4);
  // The stand for the tray, by the pastry case.
  const stand = group(ctx.scene, TRAY_AT.x, CURB, TRAY_AT.z);
  part(stand, geo.rbox(0.56, 0.04, 0.5, 0.015), mat("#8a5a34", { rough: 0.6 }), 0, 0.715, 0);
  part(stand, geo.box(0.48, 0.7, 0.42), mat("#4a2a1e", { rough: 0.6 }), 0, 0.35, 0);
  ctx.physics.box(TRAY_AT.x, CURB + 0.37, TRAY_AT.z, 0.28, 0.37, 0.25);
  for (const s of [HER.seat, OMI.seat]) chair(ctx.scene, s.x, s.z, 0, "#b4473c").position.y = CURB;
}
