import * as THREE from "three";
import { geo, mat, part, group } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { ITEMS } from "../../items";
import { pictureBubble } from "../../people";
import { t } from "../../../i18n";

/**
 * A Songkran toy stand: a tub of colourful water guns. Taking one puts a squirt gun in her hand;
 * nearby cats react when squirted through the world's shared held-item targets.
 * Faces +z before rotation; (x, z) is the middle of the table.
 */
export function waterGunStand(ctx: GameCtx, x: number, z: number, rot: number, y = 0) {
  const g = group(ctx.scene, x, y, z, rot);
  part(g, geo.box(1.6, 0.08, 0.8), mat("#ffd23f"), 0, 0.8, 0);
  part(g, geo.box(1.5, 0.76, 0.7), mat("#ff6fa8"), 0, 0.39, 0);
  // Striped canopy on four poles.
  for (const [px, pz] of [
    [-0.75, -0.35],
    [0.75, -0.35],
    [-0.75, 0.35],
    [0.75, 0.35],
  ])
    part(g, geo.cyl(0.03, 0.03, 2.1, 6), mat("#e8e2d8"), px, 1.05, pz);
  for (let i = 0; i < 6; i++)
    part(g, geo.box(0.29, 0.05, 1.0), mat(i % 2 ? "#ffffff" : "#2fb4ff"), -0.725 + i * 0.29, 2.12, 0);
  // A tub of water with guns sticking out, and a few lying on the table.
  part(g, geo.cyl(0.32, 0.28, 0.4, 16), mat("#2f6fd6", { rough: 0.4 }), -0.35, 1.04, 0);
  part(g, geo.cyl(0.29, 0.29, 0.02, 16), mat("#8fd8ff", { rough: 0.1 }), -0.35, 1.2, 0, { shadow: false });
  const colors = ["#2fb4ff", "#ff6fa8", "#3fcf6a", "#ffb02e"];
  for (let i = 0; i < 4; i++) {
    const gun = ITEMS.squirtGun.model();
    gun.position.set(-0.45 + (i % 2) * 0.2, 1.3, -0.08 + Math.floor(i / 2) * 0.16);
    gun.rotation.set(-1.2, i * 1.3, 0);
    gun.scale.setScalar(1.6);
    tint(gun, colors[i]);
    g.add(gun);
  }
  for (let i = 0; i < 3; i++) {
    const gun = ITEMS.squirtGun.model();
    gun.position.set(0.15 + i * 0.25, 0.9, 0.05);
    gun.rotation.set(0, 0.5 + i, Math.PI / 2);
    gun.scale.setScalar(1.6);
    tint(gun, colors[(i + 1) % 4]);
    g.add(gun);
  }
  ctx.physics.box(
    x,
    y + 0.5,
    z,
    Math.abs(Math.cos(rot)) * 0.8 + Math.abs(Math.sin(rot)) * 0.4,
    0.5,
    Math.abs(Math.sin(rot)) * 0.8 + Math.abs(Math.cos(rot)) * 0.4,
  );
  ctx.blocked.push({ x0: x - 1.1, x1: x + 1.1, z0: z - 1.1, z1: z + 1.1 });
  pictureBubble(ctx, x, y + 2.8, z, ["💦"]);

  const at = new THREE.Vector3(x + Math.sin(rot) * 1.0, y, z + Math.cos(rot) * 1.0);
  const take = () => {
    ctx.sfx.pop();
    ctx.sfx.splash(0.6);
    ctx.hold({ kind: "squirtGun" });
  };
  ctx.interactables.push({
    pos: () => at,
    radius: 1.3,
    icon: "💦",
    label: t("act.take"),
    enabled: () => ctx.held().kind !== "squirtGun",
    act: take,
    onUse: { bread: null, tomato: null, squirtGun: null, snowball: null, thing: null },
  });
}

/** Recolour a gun's body (its first part). */
function tint(gun: THREE.Object3D, color: string) {
  const body = gun.children[0] as THREE.Mesh;
  body.material = mat(color, { rough: 0.35 });
}
