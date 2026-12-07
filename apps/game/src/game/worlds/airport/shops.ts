import * as THREE from "three";
import { geo, glows, mat, part, group, m4 } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { shopkeeper, pictureBubble } from "../../people";
import type { AirportTheme, FoodKind, Stall } from "./themes";
import { airliner, bakeLocal } from "./planes";
import { counter, seatSpot, signPlane, signText } from "./kit";

import { FLOOR } from "./layout";

const BOX_COLS = ["#ff8a5c", "#ffd166", "#7ec8ff", "#ff9fd2", "#a0e57c", "#c79bff", "#ffffff", "#ff6b6b"];

/** Little puffs of steam rising from a point now and then (ramen pots, woks, coffee). */
function steam(ctx: GameCtx, at: THREE.Vector3, every = 0.35) {
  let t = Math.random() * every;
  ctx.updaters.push((dt) => {
    t -= dt;
    if (t > 0) return;
    t = every;
    const p = ctx.playerPos;
    if (Math.hypot(p.x - at.x, p.z - at.z) > 18) return;
    ctx.fx.dust.spawn(
      at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.15, 0, (Math.random() - 0.5) * 0.15)),
      new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.5, 0),
      {
        life: 1.4,
        size: 0.07,
        drag: 0.5,
        color: "#ffffff",
      },
    );
  });
}

/** What's on a food stall's counter (top at y), by kind. `x, z` is the counter's middle. */
function foodProps(ctx: GameCtx, kind: FoodKind, x: number, y: number, z: number, back: number) {
  const g = group(ctx.scene, x, y, z);
  const white = mat("#fffaf0", { rough: 0.5 });
  switch (kind) {
    case "ramen": {
      for (const dx of [-0.8, -0.2, 0.4]) {
        part(g, geo.cyl(0.17, 0.11, 0.13, 16), white, dx, 0.07, 0);
        part(g, geo.cyl(0.155, 0.155, 0.02, 16), mat("#e8b56a", { rough: 0.4 }), dx, 0.13, 0, { shadow: false });
        part(g, geo.torus(0.07, 0.02), mat("#fff1b8"), dx + 0.03, 0.145, 0, { rx: Math.PI / 2, shadow: false });
        part(g, geo.box(0.02, 0.02, 0.3), mat("#c98a55"), dx + 0.1, 0.18, 0.02, { ry: 0.3, shadow: false });
        steam(ctx, new THREE.Vector3(x + dx, y + 0.2, z), 0.6);
      }
      // A big soup pot at the back.
      part(ctx.scene, geo.cyl(0.32, 0.3, 0.5, 18), mat("#c3ccd5", { rough: 0.3 }), x + 0.6, y + 0.25, back);
      steam(ctx, new THREE.Vector3(x + 0.6, y + 0.55, back));
      break;
    }
    case "takoyaki": {
      part(g, geo.box(1.1, 0.08, 0.5), mat("#2b2d33", { rough: 0.6 }), -0.3, 0.04, 0);
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 2; j++)
          part(g, geo.sphere(0.07, 10, 8), mat("#c98a3a", { rough: 0.6 }), -0.72 + i * 0.28, 0.1, -0.12 + j * 0.24, {
            shadow: false,
          });
      for (const dx of [0.55, 0.85]) {
        part(g, geo.box(0.26, 0.04, 0.16), mat("#d9b98a"), dx, 0.02, 0.05);
        for (let k = 0; k < 3; k++)
          part(g, geo.sphere(0.05, 8, 6), mat("#b5702e"), dx - 0.08 + k * 0.08, 0.07, 0.05, { shadow: false });
      }
      steam(ctx, new THREE.Vector3(x - 0.3, y + 0.15, z), 0.5);
      break;
    }
    case "padThai": {
      // A wok on a burner, with flames licking up now and then.
      part(g, geo.cyl(0.18, 0.2, 0.12, 12), mat("#3a4048"), -0.4, 0.06, 0);
      part(g, geo.sphere(0.3, 16, 8), mat("#2b2d33", { rough: 0.4 }), -0.4, 0.3, 0, { sy: 0.45, rx: Math.PI });
      const flameM = glows(
        new THREE.MeshStandardMaterial({
          color: "#ff8a2a",
          emissive: "#ff6a00",
          emissiveIntensity: 1.2,
          transparent: true,
          opacity: 0.85,
        }),
        1,
      );
      const flames = [-0.15, 0, 0.15].map((dz) => {
        const f = part(g, geo.cone(0.07, 0.3, 8), flameM, -0.4 + dz, 0.22, dz * 0.5, { shadow: false });
        f.userData.dynamic = true;
        return f;
      });
      g.userData.dynamic = true;
      ctx.updaters.push((_dt, t) => {
        const burst = Math.max(0, Math.sin(t * 1.3)) ** 6;
        flames.forEach((f, i) => f.scale.set(1, 0.6 + burst * 2.5 + Math.sin(t * 17 + i) * 0.2, 1));
      });
      for (const dx of [0.3, 0.75]) {
        part(g, geo.cyl(0.18, 0.16, 0.03, 16), white, dx, 0.02, 0);
        part(g, geo.sphere(0.12, 10, 8), mat("#f2a65a"), dx, 0.06, 0, { sy: 0.4, shadow: false });
      }
      steam(ctx, new THREE.Vector3(x - 0.4, y + 0.45, z), 0.4);
      break;
    }
    case "coconut": {
      for (let i = 0; i < 5; i++)
        part(
          g,
          geo.sphere(0.16, 12, 10),
          mat(i % 2 ? "#7ab648" : "#8a5a3a", { rough: 0.8 }),
          -0.8 + (i % 3) * 0.32,
          0.16 + (i > 2 ? 0.26 : 0),
          (i > 2 ? 0 : 0.05) - 0.1,
        );
      for (const dx of [0.4, 0.8]) {
        part(g, geo.sphere(0.16, 12, 10), mat("#7ab648", { rough: 0.8 }), dx, 0.14, 0.05);
        part(g, geo.cyl(0.12, 0.12, 0.02, 12), white, dx, 0.29, 0.05, { shadow: false });
        part(g, geo.cyl(0.012, 0.012, 0.3, 6), mat("#ff6b9a"), dx + 0.04, 0.42, 0.05, { rz: 0.3, shadow: false });
      }
      break;
    }
    case "sausages": {
      part(g, geo.box(1.0, 0.06, 0.45), mat("#3a4048", { rough: 0.5 }), -0.35, 0.03, 0);
      for (let i = 0; i < 5; i++)
        part(g, geo.capsule(0.035, 0.32, 4, 8), mat("#c8553a", { rough: 0.5 }), -0.35, 0.09, -0.16 + i * 0.08, {
          rz: Math.PI / 2,
          shadow: false,
        });
      part(g, geo.cyl(0.05, 0.05, 0.22, 10), mat("#ffd23a"), 0.4, 0.11, -0.1);
      part(g, geo.cyl(0.05, 0.05, 0.22, 10), mat("#e0422a"), 0.55, 0.11, -0.1);
      for (const dx of [0.5, 0.85])
        part(g, geo.capsule(0.06, 0.18, 4, 8), mat("#e0b070"), dx, 0.07, 0.12, { rz: Math.PI / 2 });
      steam(ctx, new THREE.Vector3(x - 0.35, y + 0.12, z), 0.5);
      break;
    }
    case "wafers": {
      // Towers of pink wafer packs.
      for (let i = 0; i < 3; i++) {
        for (let k = 0; k <= i; k++)
          part(g, geo.rbox(0.34, 0.12, 0.2, 0.02), mat("#ff9fbd", { rough: 0.6 }), -0.7 + i * 0.42, 0.06 + k * 0.13, 0);
      }
      for (let k = 0; k < 4; k++)
        part(g, geo.box(0.3, 0.04, 0.3), mat(k % 2 ? "#f2d3a0" : "#8a5a3a"), 0.7, 0.03 + k * 0.045, 0.02, { ry: 0.2 });
      break;
    }
  }
}

/**
 * A food stall in the airside food court at (x, y, z), open toward +z: a back wall, an awning in
 * the stall's color with its sign, a vendor and the food on the counter. Buying from it hands over
 * its gift the first time (if it has one).
 */
export function foodStall(ctx: GameCtx, th: AirportTheme, s: Stall, x: number, y: number, z: number, i: number) {
  const W = 3.6;
  const D = 2.4;
  const back = z - D / 2 + 0.15;
  const front = z + D / 2 - 0.35;
  part(ctx.scene, geo.box(W, 2.7, 0.2), mat(th.colors.wall), x, y + 1.35, back);
  for (const k of [-1, 1])
    part(ctx.scene, geo.box(0.16, 2.7, D - 0.3), mat(th.colors.wall), x + (k * W) / 2, y + 1.35, z - 0.1);
  part(ctx.scene, geo.rbox(W - 0.4, 1.0, 0.6, 0.06), mat(s.color, { rough: 0.5 }), x, y + 0.5, front);
  part(ctx.scene, geo.rbox(W - 0.3, 0.06, 0.7, 0.02), mat("#fffaf0"), x, y + 1.02, front);
  // A shelf at the back.
  part(ctx.scene, geo.box(W - 0.5, 0.9, 0.5), mat("#d8c3a5"), x, y + 0.45, back + 0.35);
  // Striped awning and the sign on its front edge.
  const n = 7;
  for (let k = 0; k < n; k++)
    part(
      ctx.scene,
      geo.box(W / n, 0.08, 1.0),
      mat(k % 2 ? "#ffffff" : s.color),
      x - W / 2 + (k + 0.5) * (W / n),
      y + 2.75,
      front - 0.1,
      { rx: 0.18 },
    );
  signPlane(ctx, signText(th, s.sign), x, y + 2.35, front + 0.36, 2.4, 0.5, s.color, "#ffffff");
  const skin = th.staff.skin[(i + 1) % th.staff.skin.length];
  const hair = th.staff.hair[(i + 1) % th.staff.hair.length];
  shopkeeper(ctx, x - 0.3, y, z, 0, {
    skin,
    hair,
    shirt: "#ffffff",
    apron: s.color,
    hat: s.kind === "ramen" || s.kind === "padThai" ? "chef" : "cap",
    hatColor: s.color,
  });
  foodProps(ctx, s.kind, x, y + 1.05, front, back + 0.35);
  ctx.physics.box(x, y + 1.35, z - 0.1, W / 2 + 0.1, 1.35, D / 2 - 0.05);
  counter(
    ctx,
    new THREE.Vector3(x, y + 0.06, front + 1.0),
    s.icon,
    s.gift,
    new THREE.Vector3(x, y + 1.3, front),
    s.color,
  );
}

/**
 * The café before security, with a counter and a glass case of treats along x = cx, and two
 * tables with chairs to sit at.
 */
export function cafe(ctx: GameCtx, th: AirportTheme, cx: number, y: number, cz: number) {
  const c = th.cafe;
  const wood = mat("#c98a55");
  part(ctx.scene, geo.rbox(0.8, 1.05, 3.4, 0.06), wood, cx, y + 0.52, cz);
  part(ctx.scene, geo.rbox(0.9, 0.06, 3.5, 0.02), mat("#fffaf0"), cx, y + 1.07, cz);
  ctx.physics.box(cx, y + 0.52, cz, 0.4, 0.52, 1.7);
  const caseM = glows(mat("#e8f6ff", { rough: 0.15, emissive: "#fff6e0", emissiveIntensity: 0.25 }), 1);
  part(ctx.scene, geo.box(0.7, 0.4, 1.4), caseM, cx, y + 1.3, cz - 0.8, { shadow: false });
  for (let i = 0; i < 4; i++) {
    const px = cx - 0.15 + (i % 2) * 0.3;
    const pz = cz - 1.2 + Math.floor(i / 2) * 0.5 + (i % 2) * 0.15;
    if (c.kind === "melonpan") part(ctx.scene, geo.sphere(0.12, 12, 8), mat("#c8e07a"), px, y + 1.2, pz, { sy: 0.6 });
    else if (c.kind === "thaiTea") {
      part(ctx.scene, geo.cyl(0.07, 0.055, 0.22, 12), mat("#e8873a", { rough: 0.3 }), px, y + 1.22, pz);
      part(ctx.scene, geo.cyl(0.075, 0.075, 0.03, 12), mat("#fffaf0"), px, y + 1.34, pz, { shadow: false });
    } else part(ctx.scene, geo.box(0.2, 0.1, 0.12), mat("#e8c27a"), px, y + 1.17, pz, { ry: i * 0.4 });
  }
  part(ctx.scene, geo.rbox(0.5, 0.55, 0.45, 0.06), mat("#c3ccd5", { rough: 0.25 }), cx - 0.05, y + 1.37, cz + 0.9);
  steam(ctx, new THREE.Vector3(cx - 0.05, y + 1.7, cz + 0.9), 0.7);
  // A standing menu board beside the counter.
  part(ctx.scene, geo.box(0.1, 1.2, 1.4), mat(c.color), cx - 0.9, y + 1.8, cz + 2.4);
  part(ctx.scene, geo.box(0.06, 1.5, 0.06), mat("#5d6470"), cx - 0.9, y + 0.75, cz + 2.4);
  signPlane(ctx, signText(th, c.sign), cx - 0.84, y + 1.95, cz + 2.4, 1.3, 0.5, c.color, "#fff3d6", Math.PI / 2);
  shopkeeper(ctx, cx - 0.8, y, cz + 0.1, Math.PI / 2, {
    skin: th.staff.skin[0],
    hair: th.staff.hair[1 % th.staff.hair.length],
    shirt: "#ffffff",
    apron: c.color,
    hat: "none",
  });
  for (const [tx, tz] of [
    [cx + 3.2, cz - 1.6],
    [cx + 3.2, cz + 1.8],
  ]) {
    part(ctx.scene, geo.cyl(0.45, 0.45, 0.05, 20), mat("#fffaf0"), tx, y + 0.74, tz);
    part(ctx.scene, geo.cyl(0.05, 0.08, 0.72, 8), mat("#5d6470"), tx, y + 0.37, tz);
    ctx.physics.cylinder(tx, y + 0.38, tz, 0.38, 0.45);
    part(ctx.scene, geo.cyl(0.07, 0.06, 0.1, 10), mat("#ffffff"), tx + 0.1, y + 0.82, tz);
    for (const s of [-1, 1]) {
      const chx = tx + s * 0.85;
      const rot = s > 0 ? -Math.PI / 2 : Math.PI / 2;
      part(ctx.scene, geo.rbox(0.42, 0.06, 0.42, 0.03), mat(th.colors.accent2), chx, y + 0.45, tz);
      part(ctx.scene, geo.rbox(0.06, 0.45, 0.42, 0.03), mat(th.colors.accent2), chx + s * 0.2, y + 0.7, tz);
      ctx.physics.box(chx, y + 0.24, tz, 0.21, 0.24, 0.21);
      seatSpot(ctx, new THREE.Vector3(chx, y + 0.47, tz), rot);
    }
  }
  counter(
    ctx,
    new THREE.Vector3(cx + 1.2, y + 0.06, cz),
    c.icon,
    c.gift,
    new THREE.Vector3(cx, y + 1.3, cz - 0.8),
    c.color,
  );
}

/** Things on the shop's feature table, by airport: lucky cats, little elephants, snow globes. */
function shopFeature(ctx: GameCtx, th: AirportTheme, x: number, y: number, z: number) {
  for (let i = 0; i < 3; i++) {
    const px = x - 0.5 + i * 0.5;
    if (th.id === "kix") {
      // Lucky cats, one paw up.
      part(ctx.scene, geo.sphere(0.13, 12, 10), mat("#ffffff"), px, y + 0.13, z, { sy: 1.1 });
      part(ctx.scene, geo.sphere(0.1, 12, 10), mat("#ffffff"), px, y + 0.32, z);
      part(ctx.scene, geo.capsule(0.03, 0.08, 3, 6), mat("#ffffff"), px + 0.1, y + 0.36, z, { rz: -0.4 });
      part(ctx.scene, geo.torus(0.06, 0.012), mat("#e0526b"), px, y + 0.24, z + 0.04, {
        rx: Math.PI / 2,
        shadow: false,
      });
    } else if (th.id === "bkk") {
      part(ctx.scene, geo.sphere(0.14, 12, 10), mat("#9fb8d8"), px, y + 0.16, z, { sx: 1.3 });
      part(ctx.scene, geo.sphere(0.09, 12, 10), mat("#9fb8d8"), px + 0.16, y + 0.24, z);
      part(ctx.scene, geo.capsule(0.025, 0.12, 3, 6), mat("#9fb8d8"), px + 0.24, y + 0.16, z, { rz: 0.3 });
      part(ctx.scene, geo.box(0.12, 0.02, 0.16), mat("#e8b23a"), px, y + 0.3, z, { shadow: false });
    } else {
      part(ctx.scene, geo.cyl(0.1, 0.12, 0.06, 12), mat("#6b3e2e"), px, y + 0.03, z);
      part(
        ctx.scene,
        geo.sphere(0.12, 14, 10),
        new THREE.MeshStandardMaterial({ color: "#d8f0ff", roughness: 0.1, transparent: true, opacity: 0.6 }),
        px,
        y + 0.17,
        z,
        { shadow: false },
      );
      part(ctx.scene, geo.torus(0.05, 0.008), mat(th.colors.accent), px, y + 0.15, z, { shadow: false });
    }
  }
}

/** The souvenir shop: an open booth with glowing shelves of gift boxes, open toward +z. */
export function souvenirShop(ctx: GameCtx, th: AirportTheme, x: number, y: number, z: number) {
  const W = 8;
  const D = 3.6;
  const H = 3.0;
  const wallM = mat(th.colors.wall);
  const bz = z - D / 2;
  part(ctx.scene, geo.box(W, H, 0.2), wallM, x, y + H / 2, bz);
  for (const s of [-1, 1]) part(ctx.scene, geo.box(0.2, H, D), wallM, x + (s * W) / 2, y + H / 2, z);
  part(ctx.scene, geo.rbox(W + 0.4, 0.35, D + 0.4, 0.08), mat(th.shop.color), x, y + H + 0.15, z);
  signPlane(
    ctx,
    `🎁 ${signText(th, "sign.gifts")}`,
    x,
    y + H + 0.15,
    z + D / 2 + 0.21,
    3.2,
    0.34,
    th.shop.color,
    "#ffffff",
  );
  ctx.physics.box(x, y + H / 2, bz, W / 2, H / 2, 0.1);
  for (const s of [-1, 1]) ctx.physics.box(x + (s * W) / 2, y + H / 2, z, 0.1, H / 2, D / 2);
  const shelfM = glows(mat("#fffaf0", { emissive: "#fff3d6", emissiveIntensity: 0.25 }), 0.9);
  for (let k = 0; k < 4; k++) {
    const sy = 0.45 + k * 0.6;
    part(ctx.scene, geo.box(W - 0.6, 0.06, 0.55), shelfM, x, y + sy, bz + 0.4, { shadow: false });
    for (let i = 0; i < 12; i++) {
      const bx = x - W / 2 + 0.6 + i * ((W - 1.2) / 11);
      ctx.inst.add(
        "giftBox",
        m4(bx, y + sy + 0.2, bz + 0.4, (i * 0.37) % 0.4, 0.9 + ((i + k) % 3) * 0.15),
        BOX_COLS[(i + k * 3) % BOX_COLS.length],
      );
    }
  }
  // Counter with a register and a pile of the shop's gift.
  const cz = z + D / 2 - 0.7;
  part(ctx.scene, geo.rbox(2.6, 1.0, 0.7, 0.06), mat(th.colors.accent2), x - 1.6, y + 0.5, cz);
  part(ctx.scene, geo.rbox(2.7, 0.06, 0.8, 0.02), mat("#fffaf0"), x - 1.6, y + 1.02, cz);
  part(ctx.scene, geo.rbox(0.4, 0.3, 0.35, 0.05), mat("#4a5260"), x - 0.8, y + 1.2, cz);
  for (let i = 0; i < 3; i++)
    ctx.inst.add("giftBox", m4(x - 2.4 + i * 0.32, y + 1.17, cz, 0.2 * i, 1), th.shop.gift.box);
  ctx.physics.box(x - 1.6, y + 0.5, cz, 1.3, 0.5, 0.35);
  // A table of the airport's own treasures.
  part(ctx.scene, geo.rbox(1.8, 0.8, 0.8, 0.06), mat("#fffaf0"), x + 1.8, y + 0.4, z);
  ctx.physics.box(x + 1.8, y + 0.4, z, 0.9, 0.4, 0.4);
  shopFeature(ctx, th, x + 1.8, y + 0.8, z);
  shopkeeper(ctx, x - 1.6, y, cz - 0.7, 0, {
    skin: th.staff.skin[1 % th.staff.skin.length],
    hair: th.staff.hair[0],
    shirt: th.shop.color,
    hat: "none",
  });
  counter(
    ctx,
    new THREE.Vector3(x - 1.6, y + 0.06, cz + 1.0),
    "🛍️",
    th.shop.gift,
    new THREE.Vector3(x - 1.6, y + 1.3, cz),
    th.shop.color,
  );
}

/** A toy cart by the gate windows, selling little airplanes. */
export function toyStand(ctx: GameCtx, th: AirportTheme, x: number, y: number, z: number) {
  const g = group(ctx.scene, x, y, z, Math.PI);
  part(g, geo.rbox(1.8, 0.9, 0.8, 0.08), mat("#7ec8ff"), 0, 0.55, 0);
  for (const s of [-1, 1])
    part(g, geo.cyl(0.14, 0.14, 0.06, 12), mat("#3a4048"), s * 0.6, 0.14, 0.42, { rx: Math.PI / 2 });
  for (const s of [-0.8, 0.8]) part(g, geo.cyl(0.03, 0.03, 1.3, 6), mat("#c3ccd5"), s, 1.6, 0);
  const n = 8;
  for (let i = 0; i < n; i++)
    part(
      g,
      geo.box(2.0 / n, 0.06, 1.1),
      mat(i % 2 ? "#ffffff" : th.colors.accent2),
      -1 + (i + 0.5) * (2 / n),
      2.25,
      0,
      { rx: 0.1 },
    );
  th.liveries.forEach((l, i) => {
    const toy = airliner(g, l, false);
    toy.scale.setScalar(0.035);
    toy.position.set(-0.55 + i * 0.55, 1.0, 0);
    toy.rotation.y = 0.5 - i * 0.3;
  });
  ctx.physics.box(x, y + 0.55, z, 0.9, 0.55, 0.4);
  counter(ctx, new THREE.Vector3(x, y + 0.06, z + 1.1), "✈️", th.toy.gift, new THREE.Vector3(x, y + 1.2, z), "#7ec8ff");
}

/** A row of gate seats from x0 to x1 at z, looking out at the planes (−z). Some can be sat on. */
export function seats(ctx: GameCtx, x0: number, x1: number, y: number, z: number) {
  const n = Math.floor((x1 - x0) / 0.62);
  for (let i = 0; i < n; i++) {
    const x = x0 + 0.31 + i * 0.62;
    ctx.inst.add("seat", m4(x, y + 0.45, z, 0));
    ctx.inst.add("seatBack", m4(x, y + 0.72, z + 0.24, 0, 1, 1, 1, -0.12));
    if (i % 3 === 1) seatSpot(ctx, new THREE.Vector3(x, y + 0.47, z), Math.PI);
  }
  part(ctx.scene, geo.box(x1 - x0, 0.08, 0.12), mat("#5d6470"), (x0 + x1) / 2, y + 0.3, z);
  for (let x = x0 + 0.4; x < x1; x += 2.4) part(ctx.scene, geo.box(0.08, 0.3, 0.4), mat("#5d6470"), x, y + 0.15, z);
  ctx.physics.box((x0 + x1) / 2, y + 0.24, z, (x1 - x0) / 2, 0.24, 0.3);
}

/**
 * The play plane: a chunky climbing frame shaped like an airplane, nose toward +z, on a soft mat.
 * Up the wing, onto the body, up to the cockpit, and down the slide out of its tail.
 */
export function playPlane(ctx: GameCtx, th: AirportTheme, x: number, y: number, z: number) {
  const L = 4.6;
  part(ctx.scene, geo.box(5.6, 0.04, 7.6), mat("#9fd8c8", { rough: 0.9 }), x, y + 0.02, z - 0.8, { shadow: false });
  const body = mat("#ffffff", { rough: 0.5 });
  const a1 = mat(th.colors.accent, { rough: 0.5 });
  const a2 = mat(th.colors.accent2, { rough: 0.5 });
  // Wings: low platforms she just steps onto.
  part(ctx.scene, geo.rbox(4.6, 0.35, 1.3, 0.12), a2, x, y + 0.175, z + 0.3);
  ctx.physics.box(x, y + 0.175, z + 0.3, 2.3, 0.175, 0.65);
  // The body: one step higher, and the cockpit bump another step up.
  part(ctx.scene, geo.rbox(1.2, 0.75, L, 0.3), body, x, y + 0.375, z);
  part(ctx.scene, geo.box(1.22, 0.12, L - 0.4), a1, x, y + 0.5, z, { shadow: false });
  ctx.physics.box(x, y + 0.375, z, 0.6, 0.375, L / 2);
  part(ctx.scene, geo.rbox(1.0, 0.4, 1.2, 0.2), a1, x, y + 0.95, z + 1.3);
  part(ctx.scene, geo.box(0.8, 0.22, 0.05), mat("#9fd2ee", { rough: 0.2 }), x, y + 1.0, z + 1.92, { shadow: false });
  ctx.physics.box(x, y + 0.95, z + 1.3, 0.5, 0.2, 0.6);
  part(ctx.scene, geo.sphere(0.6, 16, 10), body, x, y + 0.38, z + L / 2, { sy: 0.62, sz: 0.7 });
  // Tail fin and the slide out of the back.
  part(ctx.scene, geo.rbox(0.16, 1.2, 0.9, 0.06), a1, x, y + 1.2, z - L / 2 + 0.5);
  const SL = 2.2;
  const tilt = Math.atan2(0.75, SL);
  const sz = z - L / 2 - SL / 2 + 0.05;
  part(ctx.scene, geo.box(0.9, 0.06, Math.hypot(SL, 0.75)), mat("#ffd166", { rough: 0.3 }), x, y + 0.375, sz, {
    rx: -tilt,
  });
  for (const s of [-1, 1])
    part(ctx.scene, geo.box(0.06, 0.2, Math.hypot(SL, 0.75)), mat("#ff8a5c"), x + s * 0.45, y + 0.48, sz, {
      rx: -tilt,
    });
  ctx.physics.tiltedBox(x, y + 0.36, sz, 0.45, 0.04, Math.hypot(SL, 0.75) / 2, tilt);
  // A whee! when she comes down the slide.
  let was = false;
  ctx.updaters.push(() => {
    const p = ctx.playerPos;
    const on = Math.abs(p.x - x) < 0.45 && p.z < z - L / 2 && p.z > z - L / 2 - SL && p.y > y + 0.05;
    if (on && !was && ctx.playerVel.z < -0.5) {
      ctx.sfx.tone(660, 0.4, { type: "triangle", vol: 0.05, slideTo: 330 });
      for (let i = 0; i < 6; i++)
        ctx.fx.sparkle.spawn(
          p.clone().add(new THREE.Vector3(0, 0.3, 0)),
          new THREE.Vector3((Math.random() - 0.5) * 2, 1.2, 1),
          { life: 0.5, size: 0.06, drag: 2, color: "#ffd166" },
        );
    }
    was = on;
  });
}

/** The centerpiece of the check-in hall: a big model plane, a golden statue scene, or a turning wheel. */
export function centerpiece(ctx: GameCtx, th: AirportTheme, x: number, z: number, top: number) {
  if (th.centerpiece === "plane") {
    const model = bakeLocal(airliner(ctx.scene, th.liveries[0], false));
    model.scale.setScalar(0.24);
    const y = Math.min(8.4, top - 2);
    model.position.set(x, y, z);
    model.rotation.set(0, -0.9, 0, "YXZ");
    model.userData.dynamic = true;
    ctx.updaters.push((_dt, t) => {
      model.rotation.z = Math.sin(t * 0.5) * 0.06;
      model.position.y = y + Math.sin(t * 0.7) * 0.08;
    });
    return;
  }
  if (th.centerpiece === "serpent") {
    serpent(ctx, x, z);
    return;
  }
  wheel(ctx, th, x, z);
}

/**
 * A golden statue scene on a plinth: a long green serpent stretched in a tug-of-war between golden
 * figures with pointy crowns, its head raised at one end.
 */
function serpent(ctx: GameCtx, x: number, z: number) {
  const gold = mat("#e8b23a", { rough: 0.3 });
  part(ctx.scene, geo.rbox(8.4, 0.6, 2.4, 0.1), mat("#f4ead6"), x, 0.3, z);
  part(ctx.scene, geo.box(8.5, 0.1, 2.5), gold, x, 0.62, z, { shadow: false });
  ctx.physics.box(x, 0.3, z, 4.2, 0.3, 1.2);
  // The serpent: a tube along a gentle wave.
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    pts.push(
      new THREE.Vector3(
        x - 3.8 + u * 7.4,
        1.25 + Math.sin(u * Math.PI * 3) * 0.12,
        z + Math.sin(u * Math.PI * 2) * 0.25,
      ),
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  part(ctx.scene, new THREE.TubeGeometry(curve, 60, 0.16, 10), mat("#3fa37a", { rough: 0.4 }), 0, 0, 0);
  // Its head, raised and crested, at the +x end.
  const hx = x + 3.9;
  part(ctx.scene, geo.capsule(0.17, 0.6, 4, 10), mat("#3fa37a", { rough: 0.4 }), hx, 1.6, z, { rz: -0.4 });
  part(ctx.scene, geo.sphere(0.26, 14, 10), mat("#3fa37a", { rough: 0.4 }), hx + 0.15, 2.05, z, { sx: 1.3 });
  for (let k = 0; k < 5; k++)
    part(ctx.scene, geo.cone(0.08, 0.4, 6), gold, hx - 0.05 + (k - 2) * 0.09, 2.35, z + (k - 2) * 0.08, {
      rz: (k - 2) * 0.25,
    });
  for (const s of [-1, 1])
    part(
      ctx.scene,
      geo.sphere(0.04, 8, 6),
      mat("#ffd166", { emissive: "#ffb020", emissiveIntensity: 0.6 }),
      hx + 0.42,
      2.1,
      z + s * 0.12,
      { shadow: false },
    );
  // The figures pulling: golden bodies leaning back, crowns on.
  for (let i = 0; i < 4; i++) {
    const fx = x - 3 + i * 1.75;
    const side = i % 2 ? 1 : -1;
    const fz = z + side * 0.55;
    part(ctx.scene, geo.capsule(0.22, 0.6, 4, 10), gold, fx, 1.25, fz, { rz: 0.25 });
    part(ctx.scene, geo.sphere(0.2, 12, 10), gold, fx - 0.18, 1.85, fz);
    part(ctx.scene, geo.cone(0.12, 0.45, 8), gold, fx - 0.18, 2.25, fz);
    part(ctx.scene, geo.capsule(0.07, 0.4, 3, 8), gold, fx + 0.1, 1.35, z + side * 0.25, { rx: side * 1.1 });
  }
}

/** A model of a big wheel with red gondolas, turning slowly on its A-frame. */
function wheel(ctx: GameCtx, th: AirportTheme, x: number, z: number) {
  part(ctx.scene, geo.cyl(1.6, 1.8, 0.5, 24), mat("#f4f1ea"), x, 0.25, z);
  part(ctx.scene, geo.cyl(1.82, 1.82, 0.08, 24), mat(th.colors.accent), x, 0.52, z, { shadow: false });
  ctx.physics.cylinder(x, 0.25, z, 0.25, 1.8);
  const R = 2.2;
  const hub = 3.2;
  const frame = mat("#3b4a5a", { rough: 0.4 });
  for (const s of [-1, 1]) {
    for (const k of [-1, 1])
      part(ctx.scene, geo.box(0.1, hub + 0.2, 0.1), frame, x + k * 0.9, 0.5 + hub / 2, z + s * 0.35, { rz: -k * 0.28 });
  }
  const w = group(ctx.scene, x, 0.5 + hub, z);
  w.userData.dynamic = true;
  w.rotation.order = "ZXY";
  for (const s of [-1, 1]) part(w, geo.torus(R, 0.05), frame, 0, 0, s * 0.25, { shadow: false });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    part(w, geo.box(0.04, R, 0.04), frame, (Math.cos(a) * R) / 2, (Math.sin(a) * R) / 2, 0, {
      rz: a + Math.PI / 2,
      shadow: false,
    });
  }
  const gondolas = Array.from({ length: 12 }, (_, i) => {
    const gd = group(ctx.scene, 0, 0, 0);
    gd.userData.dynamic = true;
    part(gd, geo.rbox(0.36, 0.3, 0.36, 0.05), mat(i % 2 ? th.colors.accent : "#ffffff"), 0, -0.2, 0);
    part(gd, geo.box(0.38, 0.06, 0.38), mat("#3b4a5a"), 0, -0.02, 0, { shadow: false });
    return { gd, a: (i / 12) * Math.PI * 2 };
  });
  ctx.updaters.push((_dt, t) => {
    const r = t * 0.15;
    w.rotation.z = r;
    for (const g of gondolas) g.gd.position.set(x + Math.cos(g.a + r) * R, 0.5 + hub + Math.sin(g.a + r) * R, z);
  });
}

/** Plants along the landside glass: little pines, palms, or planters of geraniums. */
export function plants(ctx: GameCtx, th: AirportTheme, spots: [number, number][]) {
  ctx.inst.define("planter", geo.rbox(1.0, 0.6, 1.0, 0.08), mat("#d8d2c6", { rough: 0.8 }));
  for (const [x, z] of spots) {
    ctx.inst.add("planter", m4(x, 0.3, z));
    ctx.physics.box(x, 0.3, z, 0.5, 0.3, 0.5);
    if (th.plants === "pine") {
      part(ctx.scene, geo.cyl(0.07, 0.1, 1.0, 8), mat("#8a5a3a"), x, 1.0, z);
      for (const [dy, r] of [
        [1.2, 0.5],
        [1.6, 0.38],
        [1.95, 0.26],
      ])
        part(ctx.scene, geo.sphere(r, 12, 8), mat("#4f8f5a"), x + (dy - 1.5) * 0.3, dy, z, { sy: 0.45 });
    } else if (th.plants === "palm") {
      part(ctx.scene, geo.cyl(0.09, 0.13, 2.6, 8), mat("#a87a55"), x, 1.9, z, { rz: 0.06 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        part(ctx.scene, geo.sphere(0.6, 10, 6), mat("#4fae5a"), x + Math.cos(a) * 0.5, 3.1, z + Math.sin(a) * 0.5, {
          sx: 1.4,
          sy: 0.12,
          sz: 0.4,
          ry: -a,
          rz: -0.3,
        });
      }
    } else {
      for (let i = 0; i < 5; i++)
        part(
          ctx.scene,
          geo.sphere(0.16, 10, 8),
          mat(i % 2 ? "#e8394a" : "#ff6b7a"),
          x - 0.32 + i * 0.16,
          0.72 + (i % 2) * 0.08,
          z + (i % 3) * 0.1 - 0.1,
        );
      part(ctx.scene, geo.sphere(0.4, 10, 8), mat("#5aa04a"), x, 0.62, z, { sy: 0.4, sx: 1.2 });
    }
  }
}

/** People waiting outside the arrivals doors, with picture signs. */
export function greeters(ctx: GameCtx, th: AirportTheme, spots: { x: number; z: number; ry: number; pic: string }[]) {
  spots.forEach((s, i) => {
    shopkeeper(ctx, s.x, FLOOR, s.z, s.ry, {
      skin: th.staff.skin[i % th.staff.skin.length],
      hair: th.staff.hair[(i + 1) % th.staff.hair.length],
      shirt: BOX_COLS[(i * 3 + 1) % BOX_COLS.length],
      hat: "none",
    });
    pictureBubble(ctx, s.x, FLOOR + 2.25, s.z, [s.pic]);
  });
}
