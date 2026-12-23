import * as THREE from "three";
import { noDetailShadows } from "../../../../engine/kit";
import type { GameCtx } from "../../../context";
import { buildPerson } from "../../../family/person";
import { personById } from "../../../family/specs";
import type { Person } from "../../../family/types";
import { Npc } from "../../home/field/flow";

/** Shared by Vienna's quests: people, tweens, bursts, and pictures of places and things. */

export const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function wrap(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

const hidden = new WeakSet<object>();

/** Someone of the family in one of their outfits. */
export function person(
  ctx: GameCtx,
  id: Person["id"],
  outfit: string,
  at: THREE.Vector3,
  yaw: number,
  bounds: (p: THREE.Vector3) => void,
) {
  const def = personById(id)!;
  const avatar = buildPerson(def.look, def.outfits.find((o) => o.id === outfit) ?? def.outfits[0]);
  // Buttons, eyes and ears don't show in a shadow on the ground, and there are up to three of them here.
  noDetailShadows(avatar.root, 0.2);
  const who = new Npc(ctx, avatar, at, yaw, bounds);
  // Too far off to make out (the block's walls hide them anyway): not drawn at all.
  ctx.updaters.push(() => {
    const p = avatar.root.position;
    const far = Math.hypot(ctx.camPos.x - p.x, ctx.camPos.z - p.z) > 26;
    if (far !== hidden.has(avatar)) {
      if (far) hidden.add(avatar);
      else hidden.delete(avatar);
      avatar.root.visible = !far;
    }
  });
  return who;
}

/** Turn someone toward her (every frame), or to `rest` when she's further than `within`. */
export function turnTo(ctx: GameCtx, who: Npc, dt: number, rest: number, within = 6) {
  const p = ctx.playerPos;
  const near = Math.hypot(p.x - who.pos.x, p.z - who.pos.z) < within;
  const yaw = near ? Math.atan2(p.x - who.pos.x, p.z - who.pos.z) : rest;
  who.player.yaw += wrap(yaw - who.player.yaw) * (1 - Math.exp(-4 * dt));
}

/** `f(k)` every frame with k from 0 to 1, for `seconds` of game time. */
export function tween(ctx: GameCtx, seconds: number, f: (k: number) => void) {
  let t = 0;
  return new Promise<void>((done) => {
    const tick = (dt: number) => {
      t = Math.min(seconds, t + dt);
      f(t / seconds);
      if (t < seconds) return;
      ctx.updaters.splice(ctx.updaters.indexOf(tick), 1);
      done();
    };
    ctx.updaters.push(tick);
  });
}

export function sparkles(ctx: GameCtx, at: THREE.Vector3, colors: readonly string[], n = 16, speed = 1.3) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = speed * (0.7 + Math.random() * 0.5);
    ctx.fx.sparkle.spawn(at.clone(), v3(Math.cos(a) * r, 0.9 + Math.random() * 1.2, Math.sin(a) * r), {
      life: 0.9,
      size: 0.05,
      grav: 3.2,
      drag: 1.6,
      color: colors[i % colors.length],
    });
  }
}

export function hearts(ctx: GameCtx, at: THREE.Vector3, n = 5) {
  for (let i = 0; i < n; i++)
    ctx.fx.hearts.spawn(
      at.clone().add(v3((Math.random() - 0.5) * 0.7, Math.random() * 0.25, (Math.random() - 0.5) * 0.5)),
      v3((Math.random() - 0.5) * 0.3, 0.7 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3),
      { life: 1.3, size: 0.13, color: "#ff7aa8" },
    );
}

/** A square photo of a place in the running level, with a sky behind it. */
export function photoOf(ctx: GameCtx, from: THREE.Vector3, at: THREE.Vector3, fov: number) {
  let scene: THREE.Object3D = ctx.scene;
  while (scene.parent) scene = scene.parent;
  const cam = new THREE.PerspectiveCamera(fov, 1, 0.1, 300);
  cam.position.copy(from);
  cam.lookAt(at);
  cam.updateMatrixWorld();
  const size = 360;
  const shot = ctx.snapshot(scene as THREE.Scene, cam, size, size);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const sky = g.createLinearGradient(0, 0, 0, size);
  sky.addColorStop(0, "#8fb9e4");
  sky.addColorStop(1, "#f1e5d2");
  g.fillStyle = sky;
  g.fillRect(0, 0, size, size);
  g.drawImage(shot, 0, 0);
  return c.toDataURL("image/jpeg", 0.9);
}

/** A cut-out picture of a model by itself, seen a little from above. */
export function cutOut(ctx: GameCtx, model: THREE.Object3D, up = 0.6) {
  const scene = new THREE.Scene();
  scene.add(model);
  scene.add(new THREE.HemisphereLight("#ffffff", "#f3d9c4", 1.9));
  const sun = new THREE.DirectionalLight("#fff4e6", 1.9);
  sun.position.set(-1, 2, 1.6);
  scene.add(sun);
  scene.updateMatrixWorld(true);
  const s = new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere());
  const cam = new THREE.PerspectiveCamera(24, 1, 0.01, 50);
  const dir = v3(0.25, up, 1).normalize();
  cam.position.copy(s.center).addScaledVector(dir, (s.radius / Math.sin(THREE.MathUtils.degToRad(12))) * 0.94);
  cam.lookAt(s.center);
  cam.updateMatrixWorld();
  const url = ctx.snapshot(scene, cam, 256, 256).toDataURL("image/png");
  model.removeFromParent();
  return url;
}

/** She's holding the camera out for a selfie (not looking through it): where its lens is. */
export function selfieLens(ctx: GameCtx): THREE.Vector3 | null {
  const me = ctx.player?.();
  if (!ctx.firstPerson || !me) return null;
  const p = me.visualPos;
  const dx = ctx.camPos.x - p.x;
  const dz = ctx.camPos.z - p.z;
  // In front of her at arm's length: while the camera flies into her eyes it's still behind her.
  const front = dx * Math.sin(me.yaw) + dz * Math.cos(me.yaw);
  return front > 0.4 && Math.hypot(dx, dz) < 2.5 ? ctx.camPos : null;
}

/** No picture bubble floating into the photo: put it away while `on()`, and bring it back after. */
export function quietForPhoto(ctx: GameCtx, giver: { refresh(force?: boolean): void }, who: Npc, on: () => boolean) {
  let was = false;
  ctx.updaters.push(() => {
    const up = on();
    if (up === was) return;
    was = up;
    if (up) who.quiet();
    else giver.refresh(true);
  });
}

/** Have someone smile into her selfie (and otherwise look at her) while `on()`. Runs until the level ends. */
export function smileForPhoto(ctx: GameCtx, who: Npc, on: () => boolean) {
  who.player.pose = (rig) => {
    if (!on()) return;
    const lens = selfieLens(ctx);
    if (lens) rig.lookAt.copy(lens);
    else rig.lookAt.copy(ctx.playerPos).y += 0.9;
    rig.set("look", 1);
    if (lens) rig.set("smile", 0.75);
  };
}
