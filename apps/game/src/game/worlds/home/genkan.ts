import * as THREE from "three";
import { geo, mat, part, group } from "../../../engine/kit";
import type { Feet, GameCtx } from "../../context";
import { doorway } from "../../doors";
import { momoOutfit } from "../../outfits";
import { DOMA_Z, DOOR_X, FLOOR, inRect, type Shell } from "./shell";
import { packProp, Spring, later, press } from "./bits";
import { t } from "../../../i18n";

/** The whole house including the engawa: inside it, up on the floor, she walks in socks. */
const INDOORS = { x0: -7.05, x1: 7.05, z0: -5.05, z1: 4.62 };

/**
 * The entrance (玄関): the front door out to the street, the stone doma where everyone's shoes
 * stay, a shoe cabinet with a beckoning cat on it, and umbrellas. When she steps up onto the floor
 * she slips her shoes off (they appear lined up on the doma) and walks around in socks; out in the
 * garden she wears the wooden sandals from the stepping stone (`sandals` = where they wait).
 */
export function genkan(ctx: GameCtx, shell: Shell, sandals: THREE.Object3D) {
  const s = ctx.scene;
  // Doors: inside, back out to Konan; outside (from the garden), into the genkan.
  doorway(ctx, new THREE.Vector3(DOOR_X, 0, 3.2), "japan", "home", { icon: "🚪", label: t("door.out"), radius: 0.6 });
  doorway(ctx, new THREE.Vector3(DOOR_X, 0, 4.15), "home", "front", { icon: "🏠", label: t("door.home"), radius: 0.8 });

  // Shoe cabinet (下駄箱) along the west wall.
  const gx = -6.72;
  const gz = 2.7;
  part(s, geo.rbox(0.42, 0.9, 1.3, 0.03), mat("#a0673f", { rough: 0.5 }), gx, 0.45, gz);
  for (const dz of [-0.32, 0.32])
    part(s, geo.box(0.01, 0.75, 0.6), mat("#b98257"), gx + 0.215, 0.45, gz + dz, { shadow: false });
  ctx.physics.box(gx, 0.45, gz, 0.21, 0.45, 0.65);
  part(s, geo.cyl(0.05, 0.07, 0.18, 10), mat("#5f8fb4", { rough: 0.3 }), gx, 0.99, gz + 0.45);
  for (let i = 0; i < 3; i++)
    part(
      s,
      geo.sphere(0.035, 8, 6),
      mat(["#ffd166", "#ff8fab", "#ffffff"][i]),
      gx + (i - 1) * 0.04,
      1.12 + (i % 2) * 0.03,
      gz + 0.45,
    );
  manekiNeko(ctx, gx, 0.9, gz - 0.2);

  // Umbrella stand by the door.
  const ux = -3.88;
  const uz = 3.18;
  part(s, geo.cyl(0.11, 0.11, 0.45, 14), mat("#6f8a9a", { rough: 0.4 }), ux, 0.225, uz);
  for (const [i, c] of ["#ff6b8b", "#ffd23f", "#4fa8ff"].entries()) {
    const a = (i / 3) * Math.PI * 2;
    const g = group(s, ux + Math.cos(a) * 0.04, 0, uz + Math.sin(a) * 0.04);
    g.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
    part(g, geo.cone(0.05, 0.6, 8), mat(c), 0, 0.55, 0, { rx: Math.PI });
    part(g, geo.torus(0.035, 0.01, Math.PI), mat("#6b4a33"), 0, 0.92, 0.035, { ry: Math.PI / 2 });
  }
  ctx.physics.cylinder(ux, 0.3, uz, 0.3, 0.12);

  // Everyone's shoes, toes to the door: Papa's, Mama's, Omi's.
  const pair = (x: number, z: number, len: number, shoe: THREE.Material, trim: THREE.Material) => {
    const g = group(s, x, 0, z);
    for (const sx of [-1, 1]) {
      part(g, geo.rbox(len * 0.4, len * 0.3, len, len * 0.15), shoe, sx * len * 0.24, len * 0.15, 0);
      part(g, geo.box(len * 0.3, 0.012, len * 0.35), trim, sx * len * 0.24, len * 0.3, -len * 0.15, { shadow: false });
    }
    return g;
  };
  const leather = (c: string) => mat(c, { rough: 0.5 });
  pair(-6.05, DOMA_Z + 0.32, 0.29, leather("#2f2a2a"), mat("#5a5050"));
  pair(-5.62, DOMA_Z + 0.36, 0.25, leather("#d6303f"), mat("#f4c0c0"));
  pair(-4.2, DOMA_Z + 0.34, 0.25, leather("#7a8f6a"), mat("#e9e2d2"));
  // Her own shoes appear on the step stone while she's walking around in socks. They are the
  // shoes of the outfit she has on, so they get their own materials to recolor.
  const myShoe = new THREE.MeshStandardMaterial({ roughness: 0.5 });
  const myTrim = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const mine = pair(-5.1, DOMA_Z + 0.42, 0.17, myShoe, myTrim);
  mine.position.y = 0.16;
  mine.userData.dynamic = true;
  mine.visible = false;

  // A peg rail by the door, at her height on the wall beside the doma: her yellow school hat hangs
  // on a peg, brim against the wall, and a skipping rope on the next one.
  const hook = new THREE.Group();
  hook.position.set(-3.56 - 0.013, 1.12, 2.5);
  hook.rotation.y = -Math.PI / 2;
  const peg = mat("#a0673f", { rough: 0.5 });
  part(hook, geo.box(0.7, 0.08, 0.026), peg, 0, 0, 0, { shadow: false });
  for (const px of [-0.24, 0, 0.24]) {
    part(hook, geo.cyl(0.014, 0.014, 0.1, 8), peg, px, 0, 0.06, { rx: Math.PI / 2, shadow: false });
    part(hook, geo.sphere(0.022, 8, 6), peg, px, 0, 0.11, { shadow: false });
  }
  const yellow = mat("#ffd23f", { rough: 0.8 });
  const hat = group(hook, 0, -0.07, 0.03);
  part(hat, geo.cyl(0.17, 0.17, 0.014, 20), yellow, 0, 0, 0, { rx: Math.PI / 2 });
  part(hat, geo.sphere(0.105, 16, 10), yellow, 0, 0, 0.012, { sz: 0.75 });
  part(hat, geo.torus(0.104, 0.012), mat("#e58a1f"), 0, 0, 0.022, { shadow: false });
  // A skipping rope looped over the next peg.
  part(hook, geo.torus(0.09, 0.008, Math.PI * 1.7), mat("#ff6b8b"), 0.24, -0.1, 0.07, {
    rz: -Math.PI * 0.35,
    shadow: false,
  });
  for (const sx of [-1, 1])
    part(hook, geo.cyl(0.013, 0.013, 0.09, 6), mat("#4fa8ff"), 0.24 + sx * 0.03, -0.23, 0.07, {
      rz: sx * 0.15,
      shadow: false,
    });
  packProp(hat);
  shell.mount(hook);

  // Shoes off on the floor, sandals in the garden, shoes on the doma.
  let feet: Feet = "shoes";
  let wearing = "";
  ctx.updaters.push(() => {
    if (ctx.outfit() !== wearing) {
      wearing = ctx.outfit();
      const o = momoOutfit(wearing);
      myShoe.color.set(o.shoes.color);
      myTrim.color.set(o.shoes.sole === o.shoes.color ? "#ff9fbd" : o.shoes.sole);
      // Her school hat is on her head, not on its peg.
      hat.visible = !o.extras.includes("schoolHat");
    }
    const p = ctx.playerPos;
    const inside = inRect(INDOORS, p.x, p.z);
    const next: Feet = inside && p.y > FLOOR - 0.12 ? "socks" : inside ? "shoes" : "sandals";
    if (next !== feet) {
      feet = next;
      ctx.setFeet?.(feet);
      if (feet !== "shoes") ctx.sfx.tone(feet === "socks" ? 330 : 260, 0.06, { vol: 0.05, type: "triangle" });
    }
    mine.visible = feet !== "shoes";
    sandals.visible = feet !== "sandals";
  });
}

/** Beckoning cat (招き猫): its paw waves all day; tap it for a jingle and a shower of gold. */
function manekiNeko(ctx: GameCtx, x: number, y: number, z: number) {
  const g = group(ctx.scene, x, y, z, Math.PI / 2);
  g.userData.dynamic = true;
  const white = mat("#fffaf2", { rough: 0.35 });
  part(g, geo.sphere(0.1, 14, 10), white, 0, 0.1, 0, { sy: 1.05 });
  part(g, geo.sphere(0.085, 14, 10), white, 0, 0.24, 0.01);
  for (const sx of [-1, 1]) {
    part(g, geo.cone(0.03, 0.05, 6), white, sx * 0.05, 0.32, 0.0, { rz: -sx * 0.3 });
    part(g, geo.cone(0.018, 0.03, 6), mat("#ff9fae"), sx * 0.05, 0.315, 0.008, { rz: -sx * 0.3 });
    part(g, geo.sphere(0.01, 6, 4), mat("#2b1d1b"), sx * 0.03, 0.25, 0.08, { shadow: false });
  }
  part(g, geo.torus(0.07, 0.012), mat("#d6303f"), 0, 0.17, 0, { rx: Math.PI / 2, shadow: false });
  part(g, geo.sphere(0.018, 8, 6), mat("#f2c14e", { rough: 0.25 }), 0, 0.155, 0.075, { shadow: false });
  part(g, geo.rbox(0.07, 0.05, 0.01, 0.01), mat("#f2c14e", { rough: 0.25 }), 0.05, 0.08, 0.095, { shadow: false });
  // The beckoning paw.
  const arm = group(g, -0.07, 0.2, 0.04);
  part(arm, geo.capsule(0.022, 0.07), white, 0, 0.05, 0);
  part(arm, geo.sphere(0.012, 6, 4), mat("#ff9fae"), 0, 0.09, 0.02, { shadow: false });
  packProp(g);
  const jiggle = new Spring(ctx, 150, 6);
  let fast = 0;
  let phase = 0;
  ctx.updaters.push((dt) => {
    fast = Math.max(0, fast - dt);
    phase += dt * (fast > 0 ? 14 : 3);
    arm.rotation.x = -0.4 + Math.sin(phase) * 0.45;
    g.scale.setScalar(1 + jiggle.x * 0.2);
  });
  press(
    ctx,
    new THREE.Vector3(x + 0.62, 0, z),
    "🐱",
    t("home.luckyCat"),
    () => {
      fast = 2;
      jiggle.kick(3);
      for (let i = 0; i < 3; i++) {
        later(ctx, i * 0.15, () => {
          ctx.sfx.tone(3200, 0.25, { vol: 0.03, attack: 0.002 });
          ctx.sfx.tone(4100, 0.2, { vol: 0.02, attack: 0.002 });
        });
      }
      for (let i = 0; i < 10; i++) {
        ctx.fx.sparkle.spawn(
          new THREE.Vector3(x + 0.05, y + 0.3, z),
          new THREE.Vector3((Math.random() - 0.3) * 1.2, 1.2 + Math.random(), (Math.random() - 0.5) * 1.2),
          {
            life: 0.9,
            size: 0.035,
            grav: 5,
            color: i % 2 ? "#ffd23f" : "#fff2a8",
          },
        );
      }
    },
    { radius: 0.7 },
  );
}
