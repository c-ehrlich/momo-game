import * as THREE from "three";
import { geo, mat, part, group } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { FLOOR, type Shell } from "./shell";
import { packProp, Spring, bubbles, canvasTexture, later, press, steam } from "./bits";
import { t } from "../../../i18n";

/** The deep wooden tub (ofuro) in the bathroom's north-west corner. */
export const TUB = { x0: -1.94, x1: -0.4, z0: -4.94, z1: -3.6, rim: FLOOR + 0.55, water: FLOOR + 0.42 };

/**
 * The bathroom: a deep hinoki tub with a rubber duck (climb in, splash), a shower over a little
 * stool and bucket, a sink that makes soap bubbles, and a washing machine with laundry tumbling
 * behind its round window. Next door, the toilet's lid lifts by itself when she comes near.
 */
export function bath(ctx: GameCtx, shell: Shell) {
  tub(ctx);
  shower(ctx, shell, 0.3);
  sink(ctx, shell);
  washer(ctx, 1.22, -1.15);
  toilet(ctx, shell, 2.25);
  // Towels on a rail by the door, and a bath mat.
  const rail = new THREE.Group();
  rail.position.set(1.52, FLOOR + 1.1, -2.6);
  part(rail, geo.cyl(0.012, 0.012, 0.7, 6), mat("#dfe4e8", { rough: 0.2 }), 0, 0, 0, {
    rx: Math.PI / 2,
    shadow: false,
  });
  part(rail, geo.box(0.03, 0.5, 0.3), mat("#ffb3c6"), -0.02, -0.2, -0.15, { shadow: false });
  part(rail, geo.box(0.03, 0.42, 0.3), mat("#9fd3ff"), -0.02, -0.17, 0.17, { shadow: false });
  shell.mount(rail);
  part(ctx.scene, geo.rbox(0.8, 0.02, 0.5, 0.01), mat("#a8e0c8", { rough: 1 }), -0.2, FLOOR + 0.01, -3.1, {
    shadow: false,
  });
}

/** Climb in (press) and sit in the water; press again to splash. The duck paddles around. */
function tub(ctx: GameCtx) {
  const s = ctx.scene;
  const { x0, x1, z0, z1, rim, water } = TUB;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const w = x1 - x0;
  const d = z1 - z0;
  const hinoki = mat("#ecc994", { rough: 0.6 });
  const wall = 0.08;
  const h = rim - FLOOR;
  for (const [px, pz, hx, hz] of [
    [cx, z0 + wall / 2, w / 2, wall / 2],
    [cx, z1 - wall / 2, w / 2, wall / 2],
    [x0 + wall / 2, cz, wall / 2, d / 2],
    [x1 - wall / 2, cz, wall / 2, d / 2],
  ]) {
    part(s, geo.box(hx * 2, h, hz * 2), hinoki, px, FLOOR + h / 2, pz);
    ctx.physics.box(px, FLOOR + h / 2, pz, hx, h / 2, hz);
  }
  part(s, geo.box(w + 0.04, 0.04, wall + 0.04), mat("#d9b27a", { rough: 0.5 }), cx, rim, z1 - wall / 2, {
    shadow: false,
  });
  // Bands around the tub.
  part(s, geo.box(w + 0.01, 0.03, 0.005), mat("#9a6a44"), cx, FLOOR + 0.12, z1 + 0.002, { shadow: false });
  part(s, geo.box(w + 0.01, 0.03, 0.005), mat("#9a6a44"), cx, FLOOR + 0.42, z1 + 0.002, { shadow: false });
  const waterMat = new THREE.MeshStandardMaterial({
    color: "#8fdcea",
    roughness: 0.08,
    transparent: true,
    opacity: 0.62,
  });
  const surf = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * wall, d - 2 * wall), waterMat);
  surf.rotation.x = -Math.PI / 2;
  surf.position.set(cx, water, cz);
  surf.userData.dynamic = true;
  s.add(surf);

  // The duck.
  const duck = group(s, cx, water, cz);
  duck.userData.dynamic = true;
  part(duck, geo.sphere(0.07, 12, 10), mat("#ffd23f", { rough: 0.4 }), 0, 0.03, 0, { sz: 1.2 });
  part(duck, geo.sphere(0.05, 12, 10), mat("#ffd23f", { rough: 0.4 }), 0, 0.1, 0.05);
  part(duck, geo.cone(0.02, 0.05, 8), mat("#ff8a3d"), 0, 0.09, 0.11, { rx: Math.PI / 2 });
  for (const sx of [-1, 1])
    part(duck, geo.sphere(0.009, 6, 4), mat("#1c1d22"), sx * 0.025, 0.12, 0.09, { shadow: false });
  packProp(duck);
  const hop = new Spring(ctx, 90, 4);

  const seat = new THREE.Vector3(cx, FLOOR + 0.2, cz + 0.05);
  let inTub = false;
  let ang = 0;
  ctx.updaters.push((dt, time) => {
    const p = ctx.playerPos;
    inTub = !!ctx.isSeated?.() && p.x > x0 - 0.8 && p.x < x1 + 0.8 && p.z > z0 - 0.3 && p.z < z1 + 0.9;
    surf.position.y = water + Math.sin(time * 1.7) * 0.004 + (inTub ? 0.03 : 0);
    // The duck paddles in a loop, closer around her when she's in.
    ang += dt * (inTub ? 0.9 : 0.35);
    const r = inTub ? 0.38 : 0.3;
    duck.position.set(
      cx + Math.cos(ang) * r * 1.2,
      surf.position.y + Math.max(0, hop.x) * 0.25 + Math.sin(time * 2.3) * 0.006,
      cz + Math.sin(ang) * r * 0.8,
    );
    duck.rotation.y = -ang;
    duck.rotation.z = Math.sin(time * 1.9) * 0.08 + hop.x * 0.4;
    if (Math.random() < dt * (inTub ? 3 : 1.2))
      steam(
        ctx,
        new THREE.Vector3(cx + (Math.random() - 0.5) * w * 0.7, water + 0.05, cz + (Math.random() - 0.5) * d * 0.6),
        1,
        0.1,
      );
    if (inTub && Math.random() < dt * 2) bubbles(ctx, new THREE.Vector3(cx, water + 0.02, cz + 0.1), 1);
  });
  const splash = (n: number) => {
    ctx.sfx.splash(1.4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      ctx.fx.dust.spawn(
        new THREE.Vector3(cx + Math.cos(a) * 0.2, water + 0.05, cz + Math.sin(a) * 0.15),
        new THREE.Vector3(Math.cos(a) * 1.2, 2 + Math.random() * 1.5, Math.sin(a) * 1.0),
        {
          life: 0.7,
          size: 0.025 + Math.random() * 0.025,
          grav: 9,
          color: "#d6f4ff",
        },
      );
    }
  };
  press(
    ctx,
    new THREE.Vector3(cx, FLOOR, z1 + 0.45),
    "🛁",
    t("home.bath"),
    () => {
      if (inTub) {
        splash(16);
        hop.kick(4);
        ctx.sfx.tone(1200, 0.08, { vol: 0.07, slideTo: 800, type: "square" });
        ctx.sfx.tone(1100, 0.08, { vol: 0.06, slideTo: 700, type: "square", delay: 0.12 });
        return;
      }
      ctx.sitPlayer?.(seat, 0);
      later(ctx, 0.15, () => splash(10));
      ctx.sfx.tone(523, 0.5, { vol: 0.04, type: "sine", delay: 0.4 });
      ctx.sfx.tone(659, 0.5, { vol: 0.04, type: "sine", delay: 0.55 });
      ctx.sfx.tone(784, 0.8, { vol: 0.04, type: "sine", delay: 0.7 });
    },
    { radius: 0.9 },
  );
}

/** Wall shower over a little stool and a wooden bucket. Press: a shower of drops for a few seconds. */
function shower(ctx: GameCtx, shell: Shell, x: number) {
  const s = ctx.scene;
  const wall = -4.93;
  const head = new THREE.Group();
  head.position.set(x, FLOOR + 1.45, wall + 0.02);
  const chrome = mat("#dfe4e8", { rough: 0.15 });
  part(head, geo.cyl(0.015, 0.015, 0.5, 6), chrome, 0, -0.25, 0.02, { shadow: false });
  part(head, geo.cyl(0.06, 0.04, 0.05, 12), chrome, 0, 0.04, 0.09, { rx: 1.1 });
  part(head, geo.rbox(0.14, 0.06, 0.04, 0.02), chrome, 0, -0.55, 0.03);
  // Shampoo bottles on a little shelf.
  part(head, geo.box(0.45, 0.02, 0.12), mat("#ffffff"), 0.45, -0.6, 0.06, { shadow: false });
  for (const [i, c] of ["#ff9fbd", "#9fd3ff", "#b8e07a"].entries())
    part(head, geo.rbox(0.07, 0.16, 0.06, 0.02), mat(c, { rough: 0.3 }), 0.32 + i * 0.12, -0.51, 0.06);
  shell.mount(head);
  part(s, geo.cyl(0.13, 0.12, 0.22, 14), mat("#ffffff", { rough: 0.3 }), x, FLOOR + 0.11, -4.1);
  ctx.physics.cylinder(x, FLOOR + 0.11, -4.1, 0.11, 0.13);
  const oke = group(s, x + 0.45, FLOOR, -4.25);
  part(oke, geo.cyl(0.13, 0.11, 0.12, 14), mat("#ecc994", { rough: 0.6 }), 0, 0.06, 0);
  part(oke, geo.cyl(0.115, 0.115, 0.01, 14), mat("#8fdcea", { rough: 0.1 }), 0, 0.1, 0, { shadow: false });
  part(oke, geo.torus(0.13, 0.008), mat("#9a6a44"), 0, 0.08, 0, { rx: Math.PI / 2, shadow: false });
  const from = new THREE.Vector3(x, FLOOR + 1.45, wall + 0.14);
  let run = 0;
  ctx.updaters.push((dt) => {
    run -= dt;
    if (run <= 0) return;
    for (let i = 0; i < 3; i++) {
      if (Math.random() > dt * 40) continue;
      ctx.fx.dust.spawn(
        new THREE.Vector3(from.x + (Math.random() - 0.5) * 0.08, from.y, from.z + Math.random() * 0.06),
        new THREE.Vector3((Math.random() - 0.5) * 0.4, -0.5, 0.55 + Math.random() * 0.3),
        { life: 0.8, size: 0.012 + Math.random() * 0.012, grav: 9, color: "#cdeeff" },
      );
    }
  });
  press(
    ctx,
    new THREE.Vector3(x, FLOOR, -3.75),
    "🚿",
    t("home.shower"),
    () => {
      if (run <= 0) ctx.sfx.noise(2.8, { vol: 0.07, freq: 2600, q: 0.5, loop: true, attack: 0.1 });
      run = 2.8;
    },
    { radius: 0.65 },
  );
}

/** Washbasin with a mirror. Press: soap bubbles float up, with a little gurgle. */
function sink(ctx: GameCtx, shell: Shell) {
  const s = ctx.scene;
  const x = -1.72;
  const z = -1.4;
  part(s, geo.rbox(0.45, 0.66, 0.7, 0.03), mat("#ffffff", { rough: 0.4 }), x, FLOOR + 0.33, z);
  part(s, geo.box(0.005, 0.5, 0.6), mat("#d8e4ee"), x + 0.226, FLOOR + 0.3, z, { shadow: false });
  part(s, geo.cyl(0.17, 0.12, 0.08, 18), mat("#f2f6f8", { rough: 0.2 }), x + 0.02, FLOOR + 0.68, z, { sx: 1, sz: 1.3 });
  part(s, geo.cyl(0.14, 0.14, 0.01, 18), mat("#b8c8d2", { rough: 0.2 }), x + 0.02, FLOOR + 0.718, z, {
    sz: 1.3,
    shadow: false,
  });
  part(s, geo.cyl(0.015, 0.015, 0.16, 8), mat("#dfe4e8", { rough: 0.15 }), x - 0.17, FLOOR + 0.78, z);
  part(s, geo.rbox(0.12, 0.025, 0.025, 0.01), mat("#dfe4e8", { rough: 0.15 }), x - 0.12, FLOOR + 0.85, z, {
    shadow: false,
  });
  part(s, geo.cyl(0.03, 0.025, 0.08, 10), mat("#ffd166"), x - 0.15, FLOOR + 0.72, z + 0.25);
  part(s, geo.box(0.01, 0.12, 0.012), mat("#ff6b8b"), x - 0.15, FLOOR + 0.8, z + 0.25, { rz: 0.2, shadow: false });
  ctx.physics.box(x, FLOOR + 0.36, z, 0.23, 0.36, 0.35);
  const mirror = new THREE.Group();
  mirror.position.set(-1.93, FLOOR + 1.3, z);
  mirror.rotation.y = Math.PI / 2;
  part(mirror, geo.rbox(0.62, 0.72, 0.03, 0.05), mat("#ffffff"), 0, 0, 0, { shadow: false });
  part(mirror, geo.rbox(0.54, 0.64, 0.035, 0.05), mat("#cfe6f2", { rough: 0.05 }), 0, 0, 0.002, { shadow: false });
  part(mirror, geo.box(0.06, 0.5, 0.04), mat("#ffffff", { rough: 0.05 }), -0.12, 0.02, 0.01, {
    rz: -0.5,
    shadow: false,
  });
  shell.mount(mirror);
  press(
    ctx,
    new THREE.Vector3(x + 0.62, FLOOR, z),
    "🫧",
    t("home.bubbles"),
    () => {
      bubbles(ctx, new THREE.Vector3(x + 0.02, FLOOR + 0.75, z), 14);
      for (let i = 0; i < 5; i++)
        ctx.sfx.tone(600 + Math.random() * 500, 0.06, { vol: 0.04, type: "sine", delay: i * 0.08, slideTo: 1400 });
    },
    { radius: 0.7 },
  );
}

/** Washing machine: press and it rumbles and wobbles while colorful laundry tumbles in the window. */
function washer(ctx: GameCtx, x: number, z: number) {
  const g = group(ctx.scene, x, FLOOR, z, -Math.PI / 2);
  g.userData.dynamic = true;
  part(g, geo.rbox(0.6, 0.85, 0.58, 0.05), mat("#f4f6f8", { rough: 0.35 }), 0, 0.425, 0);
  part(g, geo.rbox(0.5, 0.08, 0.04, 0.02), mat("#cfd8df"), 0, 0.76, 0.29);
  part(g, geo.sphere(0.018, 8, 6), mat("#7fd38a"), 0.18, 0.76, 0.31, { shadow: false });
  part(g, geo.torus(0.17, 0.03), mat("#cfd8df", { rough: 0.3 }), 0, 0.4, 0.29);
  const laundry = new THREE.Mesh(
    new THREE.CircleGeometry(0.16, 24),
    new THREE.MeshStandardMaterial({ map: laundryTexture(), roughness: 0.6 }),
  );
  laundry.position.set(0, 0.4, 0.292);
  g.add(laundry);
  ctx.physics.box(x, FLOOR + 0.43, z, 0.29, 0.43, 0.3);
  let run = 0;
  ctx.updaters.push((dt, t) => {
    run -= dt;
    const on = run > 0;
    laundry.rotation.z += dt * (on ? 9 : 0);
    g.position.x = x + (on ? Math.sin(t * 37) * 0.006 : 0);
    g.rotation.z = on ? Math.sin(t * 23) * 0.012 : 0;
    if (on && Math.random() < dt * 4) ctx.sfx.noise(0.18, { vol: 0.05, freq: 180, filter: "lowpass" });
  });
  press(
    ctx,
    new THREE.Vector3(x - 0.62, FLOOR, z),
    "🌀",
    t("home.washer"),
    () => {
      if (run > 0) return;
      run = 4;
      ctx.sfx.tone(880, 0.1, { vol: 0.05, type: "square" });
      ctx.sfx.tone(1175, 0.15, { vol: 0.05, type: "square", delay: 0.12 });
      later(ctx, 4, () => {
        // Done-chime.
        ctx.sfx.tone(1046, 0.2, { vol: 0.05, type: "triangle" });
        ctx.sfx.tone(1318, 0.2, { vol: 0.05, type: "triangle", delay: 0.2 });
        ctx.sfx.tone(1568, 0.4, { vol: 0.05, type: "triangle", delay: 0.4 });
      });
    },
    { radius: 0.7 },
  );
}

/**
 * Japanese toilet: the lid lifts by itself when she walks in and closes when she leaves. Press to
 * flush (a swirl, a whoosh, and some birdsong from the little speaker). Slippers wait by the door.
 */
function toilet(ctx: GameCtx, shell: Shell, x: number) {
  const s = ctx.scene;
  const z = -2.42;
  const g = group(s, x, FLOOR, z);
  const white = mat("#ffffff", { rough: 0.25 });
  part(g, geo.rbox(0.36, 0.5, 0.18, 0.06), white, 0, 0.6, -0.24);
  part(g, geo.cyl(0.13, 0.16, 0.3, 16), white, 0, 0.15, 0.02, { sz: 1.25 });
  part(g, geo.sphere(0.2, 18, 10), white, 0, 0.3, 0.06, { sy: 0.32, sz: 1.2 });
  part(g, geo.torus(0.16, 0.035), mat("#f4ede4", { rough: 0.3 }), 0, 0.38, 0.07, { rx: Math.PI / 2, sy: 1.2 });
  part(g, geo.cyl(0.12, 0.12, 0.005, 16), mat("#8fdcea", { rough: 0.05 }), 0, 0.32, 0.07, { sz: 1.2, shadow: false });
  // Control panel with colored buttons on the side.
  part(g, geo.rbox(0.07, 0.04, 0.22, 0.01), mat("#e9eef2"), 0.26, 0.44, 0.02);
  for (const [i, c] of ["#4fa8ff", "#ff6b8b", "#7fd38a"].entries())
    part(g, geo.sphere(0.012, 6, 4), mat(c), 0.26, 0.465, -0.06 + i * 0.06, { shadow: false });
  ctx.physics.box(x, FLOOR + 0.3, z, 0.2, 0.3, 0.3);
  const lid = group(g, 0, 0.4, -0.1);
  lid.userData.dynamic = true;
  part(lid, geo.sphere(0.2, 18, 10), mat("#fbfbfb", { rough: 0.3 }), 0, 0, 0.17, { sy: 0.1, sz: 1.2 });
  // Toilet paper on the wall, and slippers by the door.
  const roll = new THREE.Group();
  roll.position.set(2.8, FLOOR + 0.6, -2.0);
  part(roll, geo.cyl(0.055, 0.055, 0.1, 12), mat("#ffffff", { rough: 0.9 }), 0, 0, 0, { rz: Math.PI / 2 });
  part(roll, geo.box(0.04, 0.03, 0.14), mat("#dfe4e8", { rough: 0.2 }), 0.032, 0.06, 0, { shadow: false });
  shell.mount(roll);
  for (const sx of [-0.07, 0.07]) {
    part(s, geo.rbox(0.09, 0.025, 0.22, 0.02), mat("#ffb3c6"), x + sx, FLOOR + 0.013, -1.0);
    part(s, geo.rbox(0.095, 0.05, 0.08, 0.03), mat("#ff8fab"), x + sx, FLOOR + 0.035, -0.94);
  }
  let open = 0;
  let wasNear = false;
  let swirl = 0;
  ctx.updaters.push((dt, t) => {
    const p = ctx.playerPos;
    const near = Math.hypot(p.x - x, p.z - z) < 1.15 && Math.abs(p.y - FLOOR) < 0.5;
    if (near !== wasNear) {
      wasNear = near;
      // Soft whirr of the motor.
      ctx.sfx.tone(near ? 220 : 260, 0.5, { vol: 0.02, type: "sawtooth", slideTo: near ? 260 : 220 });
    }
    open += ((near ? 1 : 0) - open) * (1 - Math.exp(-dt * 3));
    lid.rotation.x = -open * 1.6;
    swirl -= dt;
    if (swirl > 0 && Math.random() < dt * 30) {
      const a = t * 12 + Math.random();
      ctx.fx.sparkle.spawn(
        new THREE.Vector3(x + Math.cos(a) * 0.1, FLOOR + 0.34, z + 0.07 + Math.sin(a) * 0.12),
        new THREE.Vector3(-Math.sin(a) * 0.6, 0.15, Math.cos(a) * 0.6),
        {
          life: 0.4,
          size: 0.02,
          color: "#8fdcea",
        },
      );
    }
  });
  press(
    ctx,
    new THREE.Vector3(x, FLOOR, z + 0.65),
    "🚽",
    t("home.flush"),
    () => {
      if (swirl > 0) return;
      swirl = 1.8;
      ctx.sfx.noise(1.6, { vol: 0.1, freq: 900, q: 0.6, slideTo: 300, attack: 0.05 });
      // Birdsong from the speaker.
      for (let i = 0; i < 4; i++)
        ctx.sfx.tone(2200 + Math.random() * 800, 0.09, { vol: 0.03, slideTo: 3200, delay: 0.3 + i * 0.22 });
    },
    { radius: 0.7 },
  );
}

function laundryTexture() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = "#cfe9f5";
    g.fillRect(0, 0, w, h);
    const cols = ["#ff6b8b", "#ffd23f", "#4fa8ff", "#7fd38a", "#ffffff", "#c79bff"];
    for (let i = 0; i < 9; i++) {
      g.fillStyle = cols[i % cols.length];
      g.beginPath();
      g.ellipse(20 + ((i * 37) % 90), 20 + ((i * 53) % 90), 18, 10, i, 0, Math.PI * 2);
      g.fill();
    }
  });
}
