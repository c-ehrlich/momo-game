import * as THREE from "three";
import { geo, mat, part, group, m4 } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { NONE } from "../../items";
import { doorway } from "../../doors";
import { lantern, niwaki, minka } from "../../japan";
import { rock, tree } from "../../props";
import { buildTerrain } from "../../scenery";
import { PLAIN, later, press } from "./bits";
import { DOOR_X } from "./shell";
import { SIDE_GATE } from "./field";
import { t } from "../../../i18n";

/** The koi pond: an oval hollow in the ground, water a little below the rim. */
export const POND = { x: 3.6, z: 8.3, rx: 1.9, rz: 1.3, depth: 0.45, water: -0.12 };
/** Inside the fence. */
export const GARDEN = { x0: -7.5, x1: 7.5, z0: 3.5, z1: 11.5 };
/** Gravel path from the front door to the gate. */
const PATH = { x0: DOOR_X - 0.75, x1: DOOR_X + 0.75 };
/** 0 at the pond's middle, 1 at its rim. */
export const pondD = (x: number, z: number) => ((x - POND.x) / POND.rx) ** 2 + ((z - POND.z) / POND.rz) ** 2;

/**
 * The garden behind the veranda: moss, a koi pond (call the koi, or feed them bread), a bamboo
 * water clacker (shishi-odoshi), a stone lantern, a pine and a maple, hydrangeas, a bamboo fence
 * with a gate out to the street and a gap out to Jiji's field, and the neighbors' roofs beyond. Returns the garden sandals that
 * wait on the stepping stone by the veranda (the genkan hides them while she wears them).
 */
export function garden(ctx: GameCtx, rnd: () => number) {
  ground(ctx);
  const sandals = steppingStones(ctx);
  koiPond(ctx);
  shishiOdoshi(ctx, POND.x + POND.rx + 0.45, POND.z - 0.5);
  fence(ctx, rnd);
  // A stone lantern and plants.
  lantern(ctx, POND.x - 2.2, 0, POND.z - 1.2, 0.85);
  niwaki(ctx, 6.3, 5.4, 1.15, rnd);
  maple(ctx, -2.6, 9.3, rnd);
  for (const [x, z, c] of [
    [-6.7, 6.0, "#8fb3ff"],
    [-6.8, 8.6, "#c79bff"],
    [6.8, 10.6, "#8fb3ff"],
    [0.0, 10.9, "#ff9fd2"],
    [2.2, 11.0, "#c79bff"],
  ] as const)
    hydrangea(ctx, x, z, c, rnd);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rnd() * 0.3;
    rock(
      ctx,
      POND.x + Math.cos(a) * (POND.rx + 0.15),
      POND.z + Math.sin(a) * (POND.rz + 0.15),
      0.22 + rnd() * 0.2,
      rnd,
      false,
    );
  }
  neighbors(ctx, rnd);
  return { sandals };
}

function ground(ctx: GameCtx) {
  const fine = (a: number, b: number) => Array.from({ length: Math.round((b - a) / 0.25) + 1 }, (_, i) => a + i * 0.25);
  const moss = new THREE.Color("#86b765");
  const moss2 = new THREE.Color("#79ad5c");
  const field = new THREE.Color("#a7cf7e");
  const mud = new THREE.Color("#5d7a66");
  buildTerrain(ctx, {
    half: 40,
    step: 2,
    extraX: fine(POND.x - POND.rx - 0.25, POND.x + POND.rx + 0.25),
    extraZ: fine(POND.z - POND.rz - 0.25, POND.z + POND.rz + 0.25),
    height: (x, z) => {
      const d = pondD(x, z);
      return d < 1 ? -POND.depth * Math.sqrt(1 - d) : 0;
    },
    color: (x, z, y, out) => {
      if (y < -0.05) out.copy(mud);
      else if (x > GARDEN.x0 && x < GARDEN.x1 && z > GARDEN.z0 - 9 && z < GARDEN.z1)
        out.copy(moss).lerp(moss2, 0.5 + 0.5 * Math.sin(x * 1.7) * Math.cos(z * 1.3));
      else out.copy(field);
    },
  });
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(1, 40),
    new THREE.MeshStandardMaterial({ color: "#5fb8c9", roughness: 0.05, transparent: true, opacity: 0.55 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.scale.set(POND.rx, POND.rz, 1);
  water.position.set(POND.x, POND.water, POND.z);
  water.userData.dynamic = true;
  ctx.scene.add(water);
  // Gravel path to the gate.
  part(
    ctx.scene,
    geo.box(PATH.x1 - PATH.x0, 0.02, GARDEN.z1 - 3.6),
    mat("#d9d4c8", { rough: 1 }),
    DOOR_X,
    0.01,
    (GARDEN.z1 + 3.6) / 2,
    { shadow: false },
  );
}

/**
 * The flat stone below the veranda (with her garden sandals on it), stepping stones to the pond,
 * and stones along the gravel path.
 */
function steppingStones(ctx: GameCtx) {
  const s = ctx.scene;
  const stone = mat("#a39d93");
  part(s, geo.rbox(0.85, 0.18, 0.48, 0.06), stone, 0.8, 0.09, 4.95);
  ctx.physics.box(0.8, 0.09, 4.95, 0.42, 0.09, 0.24);
  const sandals = group(s, 0.8, 0.18, 4.95);
  sandals.userData.dynamic = true;
  for (const sx of [-0.08, 0.08]) {
    part(sandals, geo.rbox(0.1, 0.035, 0.22, 0.015), mat("#c49a6c"), sx, 0.018, 0);
    part(sandals, geo.torus(0.035, 0.008, Math.PI), mat("#d6303f"), sx, 0.04, 0.03, { shadow: false });
  }
  for (const [x, z] of [
    [1.5, 5.7],
    [2.3, 6.25],
    [3.1, 6.65],
    [-0.4, 5.6],
    [-1.4, 6.1],
    [-2.4, 6.3],
  ])
    part(s, geo.cyl(0.24, 0.27, 0.06, 12), stone, x, 0.03, z, { sz: 0.8, shadow: false });
  for (let z = 5.0; z < 11; z += 0.9)
    part(s, geo.cyl(0.26, 0.28, 0.05, 12), stone, DOOR_X + (Math.round(z) % 2 ? 0.1 : -0.1), 0.03, z, {
      sz: 0.75,
      shadow: false,
    });
  return sandals;
}

// --- Koi -------------------------------------------------------------------------------------------

/**
 * Koi swim slow loops in the pond. Press by the rim and they come over and pop their mouths up;
 * with bread, she drops crumbs in and they crowd round, splashing (it costs a bite).
 */
function koiPond(ctx: GameCtx) {
  const coats: [string, string][] = [
    ["#ff7a2e", "#ffffff"],
    ["#ffffff", "#e8452c"],
    ["#ffb34a", "#ffb34a"],
    ["#2b2b2b", "#ff8a3d"],
    ["#fff4e0", "#f2c14e"],
  ];
  const fish = coats.map(([a, b], i) => {
    const g = group(ctx.scene, POND.x, -0.26, POND.z);
    g.userData.dynamic = true;
    part(g, geo.sphere(0.07, 12, 8), mat(a, { rough: 0.4 }), 0, 0, 0, { sx: 0.75, sy: 0.6, sz: 1.9 });
    part(g, geo.sphere(0.04, 10, 6), mat(b, { rough: 0.4 }), 0, 0.025, 0.02, { sx: 0.9, sy: 0.5, sz: 1.6 });
    const tail = group(g, 0, 0, -0.13);
    part(tail, geo.cone(0.05, 0.1, 6), mat(a, { rough: 0.4 }), 0, 0, -0.04, { rx: -Math.PI / 2, sx: 0.3 });
    const a0 = (i / coats.length) * Math.PI * 2;
    return {
      g,
      tail,
      x: POND.x + Math.cos(a0) * POND.rx * 0.4,
      z: POND.z + Math.sin(a0) * POND.rz * 0.4,
      yaw: a0,
      tx: POND.x,
      tz: POND.z,
      speed: 0.25,
      y: -0.26,
      phase: i * 1.3,
    };
  });
  const ripples = Array.from({ length: 5 }, () => {
    const m = new THREE.Mesh(
      geo.torus(1, 0.04),
      // No depth: the outline pass draws ink from depth, so a faded ring would still get outlined.
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }),
    );
    m.rotation.x = Math.PI / 2;
    m.visible = false;
    m.userData.dynamic = true;
    ctx.scene.add(m);
    return { m, age: 99 };
  });
  let nextRipple = 0;
  const ripple = (x: number, z: number) => {
    const r = ripples[nextRipple];
    nextRipple = (nextRipple + 1) % ripples.length;
    r.age = 0;
    r.m.visible = true;
    r.m.position.set(x, POND.water + 0.01, z);
  };
  // Where she stands by the pond (the nearest point on the rim), and where the koi gather.
  const at = new THREE.Vector3();
  const call = new THREE.Vector3();
  let excited = 0;
  const pick = (f: (typeof fish)[number]) => {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 0.65;
    f.tx = POND.x + Math.cos(a) * POND.rx * r;
    f.tz = POND.z + Math.sin(a) * POND.rz * r;
  };
  ctx.updaters.push((dt, t) => {
    const p = ctx.playerPos;
    const a = Math.atan2((p.z - POND.z) / POND.rz, (p.x - POND.x) / POND.rx);
    at.set(POND.x + Math.cos(a) * POND.rx, 0, POND.z + Math.sin(a) * POND.rz);
    excited = Math.max(0, excited - dt);
    for (const f of fish) {
      if (excited > 0) {
        f.tx = call.x + Math.sin(t * 2 + f.phase) * 0.18;
        f.tz = call.z + Math.cos(t * 2.3 + f.phase) * 0.14;
      } else if (Math.hypot(f.tx - f.x, f.tz - f.z) < 0.15) pick(f);
      const want = Math.atan2(f.tx - f.x, f.tz - f.z);
      let diff = want - f.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      f.yaw += diff * Math.min(1, dt * (excited > 0 ? 4 : 1.5));
      const sp = excited > 0 ? 0.7 : 0.22;
      f.speed += (sp - f.speed) * Math.min(1, dt * 2);
      f.x += Math.sin(f.yaw) * f.speed * dt;
      f.z += Math.cos(f.yaw) * f.speed * dt;
      // Keep them in the water.
      if (pondD(f.x, f.z) > 0.6) {
        const k = Math.sqrt(0.6 / pondD(f.x, f.z));
        f.x = POND.x + (f.x - POND.x) * k;
        f.z = POND.z + (f.z - POND.z) * k;
      }
      const near = excited > 0 && Math.hypot(f.x - call.x, f.z - call.z) < 0.4;
      f.y += ((near ? -0.15 : -0.26) - f.y) * Math.min(1, dt * 3);
      f.g.position.set(f.x, f.y + Math.sin(t * 1.5 + f.phase) * 0.01, f.z);
      f.g.rotation.y = f.yaw;
      f.g.rotation.x = near ? -0.35 : 0;
      f.tail.rotation.y = Math.sin(t * (4 + f.speed * 10) + f.phase) * 0.5;
      if (near && Math.random() < dt * 2.5) {
        ripple(f.x + Math.sin(f.yaw) * 0.12, f.z + Math.cos(f.yaw) * 0.12);
        ctx.sfx.tone(500 + Math.random() * 200, 0.05, { vol: 0.03, type: "sine", slideTo: 900 });
      }
    }
    for (const r of ripples) {
      if (!r.m.visible) continue;
      r.age += dt;
      const k = r.age / 1.2;
      if (k >= 1) {
        r.m.visible = false;
        continue;
      }
      (r.m.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k);
      r.m.scale.setScalar(0.05 + k * 0.35);
    }
  });
  const gather = (n: number) => {
    // A point in the water just in from where she stands.
    call.set(POND.x + (at.x - POND.x) * 0.6, 0, POND.z + (at.z - POND.z) * 0.6);
    excited = 5;
    for (let i = 0; i < n; i++)
      later(ctx, i * 0.25, () => ripple(call.x + (Math.random() - 0.5) * 0.4, call.z + (Math.random() - 0.5) * 0.3));
  };
  press(
    ctx,
    at,
    "🐟",
    t("home.koi"),
    () => {
      // Clap clap!
      ctx.sfx.noise(0.05, { vol: 0.14, freq: 1800, q: 0.8 });
      ctx.sfx.noise(0.05, { vol: 0.14, freq: 1900, q: 0.8, delay: 0.22 });
      gather(2);
    },
    {
      radius: 0.9,
      onUse: {
        ...PLAIN,
        bread: (item) => {
          // Crumbs into the water; it costs one bite.
          ctx.hold(item.bites > 1 ? { kind: "bread", bites: item.bites - 1 } : NONE);
          gather(6);
          ctx.sfx.splash(0.6);
          for (let i = 0; i < 10; i++) {
            ctx.fx.dust.spawn(
              new THREE.Vector3(at.x, 0.7, at.z),
              new THREE.Vector3(
                (call.x - at.x) * 1.4 + (Math.random() - 0.5) * 0.6,
                1 + Math.random(),
                (call.z - at.z) * 1.4 + (Math.random() - 0.5) * 0.6,
              ),
              { life: 0.7, size: 0.02, grav: 7, color: "#e3a04f" },
            );
          }
        },
      },
    },
  );
}

/**
 * Shishi-odoshi: a bamboo tube slowly fills from a spout, tips over to pour into the pond, and
 * swings back onto a stone with a hollow "kokon!" Every few seconds, or right away when she taps it.
 */
function shishiOdoshi(ctx: GameCtx, x: number, z: number) {
  const g = group(ctx.scene, x, 0, z, Math.PI);
  const bamboo = mat("#a9b65a", { rough: 0.5 });
  const node = mat("#8a9a45", { rough: 0.5 });
  for (const sz of [-0.09, 0.09]) part(g, geo.cyl(0.03, 0.03, 0.55, 8), bamboo, 0, 0.275, sz);
  part(g, geo.cyl(0.012, 0.012, 0.22, 6), node, 0, 0.42, 0, { rx: Math.PI / 2 });
  const tube = group(g, 0, 0.42, 0);
  tube.userData.dynamic = true;
  part(tube, geo.cyl(0.045, 0.045, 0.8, 10), bamboo, 0.1, 0, 0, { rz: Math.PI / 2 });
  part(tube, geo.cyl(0.048, 0.048, 0.03, 10), node, -0.05, 0, 0, { rz: Math.PI / 2 });
  // The stone the back end knocks on, and the spout that fills it.
  part(g, geo.sphere(0.12, 10, 8), mat("#9c968c"), -0.28, 0.06, 0, { sy: 0.6 });
  part(g, geo.cyl(0.035, 0.035, 0.95, 8), bamboo, 0.9, 0.475, 0);
  part(g, geo.cyl(0.03, 0.03, 0.43, 8), bamboo, 0.7, 0.865, 0, { rz: 1.97 });
  const spout = new THREE.Vector3(x - 0.5, 0.76, z);
  ctx.physics.box(x, 0.4, z, 0.5, 0.4, 0.15);
  // Angles of the tube: at rest the back end sits on the stone and the mouth is up under the spout;
  // tipped, the mouth points down into the pond.
  const REST = 0.3;
  const TIP = -0.55;
  let fill = Math.random();
  let ang = REST;
  let vel = 0;
  let pouring = 0;
  const kokon = () => {
    const d = Math.hypot(ctx.playerPos.x - x, ctx.playerPos.z - z);
    const v = Math.max(0.15, 1 - d / 12);
    ctx.sfx.tone(820, 0.12, { vol: 0.1 * v, type: "triangle", attack: 0.001 });
    ctx.sfx.tone(410, 0.25, { vol: 0.06 * v, type: "sine", attack: 0.001 });
    ctx.sfx.noise(0.04, { vol: 0.05 * v, freq: 2000, q: 2 });
  };
  ctx.updaters.push((dt) => {
    if (pouring > 0) {
      pouring -= dt;
      ang += (TIP - ang) * Math.min(1, dt * 8);
      if (Math.random() < dt * 20) {
        const mx = x - Math.cos(ang) * 0.5;
        ctx.fx.dust.spawn(
          new THREE.Vector3(mx, 0.42 + Math.sin(ang) * 0.5, z),
          new THREE.Vector3(-0.4, -0.3, (Math.random() - 0.5) * 0.2),
          {
            life: 0.5,
            size: 0.02,
            grav: 6,
            color: "#cdeeff",
          },
        );
      }
      if (pouring <= 0) vel = 4;
    } else {
      fill += dt / 6;
      vel += (REST - ang) * 60 * dt - vel * 3 * dt;
      const before = ang;
      ang += vel * dt;
      if (ang > REST) {
        ang = REST;
        if (before < REST - 0.02 && vel > 1) kokon();
        vel = 0;
      }
      if (Math.random() < dt * 6)
        ctx.fx.dust.spawn(spout, new THREE.Vector3(0, -0.5, 0), { life: 0.25, size: 0.015, grav: 6, color: "#cdeeff" });
      // As it fills, the mouth sags a little, until it tips over.
      if (fill >= 1) {
        fill = 0;
        pouring = 0.8;
        ctx.sfx.noise(0.5, { vol: 0.04, freq: 900, q: 0.6 });
      }
    }
    tube.rotation.z = ang - (pouring > 0 ? 0 : fill * 0.15);
  });
  press(
    ctx,
    new THREE.Vector3(x + 0.1, 0, z + 0.7),
    "🎋",
    t("home.bamboo"),
    () => {
      if (pouring <= 0) fill = 1;
    },
    { radius: 0.7 },
  );
}

/** Bamboo fence (竹垣) around the garden, with a little roofed gate out to the street. */
function fence(ctx: GameCtx, rnd: () => number) {
  const H = 1.6;
  ctx.inst.define("slat", geo.cyl(0.028, 0.028, H, 6), mat("#ffffff", { rough: 0.6 }));
  const tones = ["#c9b46a", "#bfae62", "#d3c077", "#b9a75c"];
  const rail = mat("#7a6a3a", { rough: 0.6 });
  const gate = { x0: DOOR_X - 0.65, x1: DOOR_X + 0.65 };
  const run = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / L;
    const uz = (bz - az) / L;
    for (let s = 0.03; s < L; s += 0.065)
      ctx.inst.add("slat", m4(ax + ux * s, H / 2, az + uz * s, 0), tones[Math.floor(rnd() * tones.length)]);
    const rot = Math.atan2(-uz, ux);
    for (const y of [0.35, 0.95, 1.45])
      part(ctx.scene, geo.box(L, 0.05, 0.05), rail, (ax + bx) / 2, y, (az + bz) / 2, { ry: rot, shadow: false });
    for (let s = 0; s <= L + 0.01; s += 1.8)
      part(ctx.scene, geo.box(0.09, H + 0.1, 0.09), mat("#6b4a33"), ax + ux * s, (H + 0.1) / 2, az + uz * s);
    ctx.physics.box((ax + bx) / 2, H / 2, (az + bz) / 2, L / 2 + 0.03, H / 2, 0.06, rot);
  };
  const { x0, x1, z1 } = GARDEN;
  // The west side has a gap by the front path, out to Jiji's field.
  run(x0, 3.5, x0, SIDE_GATE.z0);
  run(x0, SIDE_GATE.z1, x0, z1);
  for (const gz of [SIDE_GATE.z0, SIDE_GATE.z1]) part(ctx.scene, geo.box(0.12, 1.8, 0.12), mat("#6b4a33"), x0, 0.9, gz);
  run(x1, 3.5, x1, z1);
  run(x0, z1, gate.x0, z1);
  run(gate.x1, z1, x1, z1);
  run(-7.06, 3.5, x0, 3.5);
  run(7.06, 3.5, x1, 3.5);
  // Gate: two closed wooden doors under a little tiled roof.
  const g = group(ctx.scene, DOOR_X, 0, z1);
  for (const sx of [-1, 1]) {
    part(g, geo.box(0.12, 2.1, 0.12), mat("#6b4a33"), sx * 0.68, 1.05, 0);
    part(g, geo.box(0.6, 1.45, 0.05), mat("#9b6a45"), sx * 0.32, 0.85, 0);
    for (let k = 0; k < 4; k++)
      part(g, geo.box(0.04, 1.44, 0.06), mat("#7a4b2c"), sx * 0.32 - 0.2 + k * 0.13, 0.85, 0, { shadow: false });
  }
  part(g, geo.rbox(1.8, 0.12, 0.7, 0.04), mat("#565d68", { rough: 0.5 }), 0, 2.15, 0);
  part(g, geo.box(1.5, 0.08, 0.12), mat("#6b4a33"), 0, 2.02, 0);
  ctx.physics.box(DOOR_X, 1.0, z1, 0.68, 1.0, 0.08);
  doorway(ctx, new THREE.Vector3(DOOR_X, 0, z1 - 0.55), "japan", "home", {
    icon: "🚪",
    label: t("door.out"),
    radius: 0.75,
  });
}

/** A Japanese maple with red and orange leaves. */
function maple(ctx: GameCtx, x: number, z: number, rnd: () => number) {
  const cols = ["#e8542e", "#f07a2c", "#d9402a", "#f29a3a"];
  ctx.inst.add("trunk", m4(x, 0.6, z, rnd() * 6, 0.7, 0.8, 0.7));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rnd();
    const r = i === 0 ? 0 : 0.6;
    ctx.inst.add(
      "canopy",
      m4(
        x + Math.cos(a) * r,
        1.55 + rnd() * 0.4 + (i === 0 ? 0.25 : 0),
        z + Math.sin(a) * r,
        0,
        0.5 + rnd() * 0.2,
        0.42,
        0.5 + rnd() * 0.2,
      ),
      cols[i % cols.length],
    );
  }
  ctx.physics.cylinder(x, 0.6, z, 0.6, 0.1);
}

/** A hydrangea bush: green leaves, balls of tiny flowers. */
function hydrangea(ctx: GameCtx, x: number, z: number, color: string, rnd: () => number) {
  ctx.inst.add("canopy", m4(x, 0.3, z, 0, 0.45, 0.35, 0.45), "#5f9e55");
  const c = new THREE.Color(color);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rnd();
    ctx.inst.add(
      "canopy",
      m4(x + Math.cos(a) * 0.25, 0.5 + rnd() * 0.15, z + Math.sin(a) * 0.25, 0, 0.14),
      c.clone().offsetHSL((rnd() - 0.5) * 0.06, 0, (rnd() - 0.5) * 0.1),
    );
  }
  ctx.physics.cylinder(x, 0.3, z, 0.3, 0.35);
}

/** Houses and trees around, beyond the fence, so the garden sits in the neighborhood. */
function neighbors(ctx: GameCtx, rnd: () => number) {
  minka(ctx, -13, 18, { w: 8, d: 6, rot: Math.PI, twoStory: true });
  minka(ctx, 1.5, 19.5, { w: 7, d: 6, rot: Math.PI, twoStory: false });
  minka(ctx, 15, 17.5, { w: 7.5, d: 6, rot: Math.PI, twoStory: true });
  minka(ctx, -22.5, 1, { w: 7, d: 6, rot: Math.PI / 2, twoStory: false });
  minka(ctx, 15.5, -1, { w: 7, d: 6, rot: -Math.PI / 2, twoStory: true });
  minka(ctx, 0, -12.5, { w: 9, d: 6, rot: 0, twoStory: true });
  for (const [x, z] of [
    [-19.5, 14],
    [9.5, 13],
    [-10, -6],
    [10.5, 7],
    [-19, 10],
    [20, 8],
  ])
    tree(ctx, x, z, 0.9 + rnd() * 0.4, rnd() < 0.3 ? "sakura" : "green", rnd);
}
