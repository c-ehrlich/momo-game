import * as THREE from "three";
import { geo, glows, mat, part, group, seeded, textTexture } from "../../../engine/kit";
import type { Surface } from "../../../engine/audio";
import type { GameCtx, GiftInfo } from "../../context";
import { bench, stampPodium } from "../../props";
import {
  buildTerrain,
  buildWater,
  buildClouds,
  buildMountains,
  plantGrass,
  startSway,
  circleBounds,
} from "../../scenery";
import { travelBoard } from "../../travel";
import type { BuiltWorld } from "../types";
import {
  cobbleArea,
  defineFacadeParts,
  facade,
  treatSpot,
  lampPost,
  chestnut,
  cafeTable,
  wurstelstand,
  barrel,
  maroniStand,
  fountain,
  cathedral,
  baroqueChurch,
  riesenrad,
  pretzelSign,
  pianoKeys,
  ringBell,
  snowPile,
} from "./props";
import { PigeonFlock } from "../../critters";
import { tramLine } from "./tram";
import { Dachshund, Swans, critterMat, flatten, snowfall } from "./critters";
import { t } from "../../../i18n";

// Layout (meters). +x = east, −z = north.
const R = 37; // grass edge
const STREET = { z0: 9, z1: 15 }; // the Ring, with the tram down the middle
const TRAM_Z = 12;
const WALK_Z1 = 17.5; // south sidewalk
const STOP_X = 5;
const POND = { x: 16, z: 25, rx: 5.5, rz: 3.5, y: -0.14 };
const FOUNTAIN = { x: 0, z: -1 };

const GIFTS = {
  pretzel: { id: "vie-pretzel", name: "gift.pretzel", box: "#d9a066", ribbon: "#ffffff" },
  sausage: { id: "vie-sausage", name: "gift.sausage", box: "#e8735a", ribbon: "#ffd166" },
  cake: { id: "vie-cake", name: "gift.cake", box: "#ffb3c7", ribbon: "#6b3e2e" },
  cocoa: { id: "vie-cocoa", name: "gift.cocoa", box: "#9a6a50", ribbon: "#fff4e0" },
  maroni: { id: "vie-maroni", name: "gift.chestnuts", box: "#c47a3a", ribbon: "#3fa37a" },
  choco: { id: "vie-choco", name: "gift.chocolate", box: "#e94b4b", ribbon: "#ffd700" },
} satisfies Record<string, GiftInfo>;

/**
 * Handles for other systems to hook into the current Vienna world (bread for the dachshunds,
 * snowball targets). Refilled on every build; empty arrays when Vienna isn't loaded.
 */
export const vienna = {
  dogs: [] as Dachshund[],
  lampPosts: [] as THREE.Vector3[],
  snowPiles: [] as THREE.Vector3[],
  pigeons: { area: { x: 0, z: 5.5, r: 3.4 }, scare: () => {} },
};

const pondE = (x: number, z: number) => ((x - POND.x) / POND.rx) ** 2 + ((z - POND.z) / POND.rz) ** 2;

/**
 * Vienna in winter: a cobbled old-town plaza with a fountain in front of a Gothic cathedral with a
 * diamond-patterned roof, pastel houses with a pastry shop, café and bakery, a Würstelstand, the
 * Ring with a red-and-white tram, a baroque church with a green dome, a park with a swan pond, and
 * the Riesenrad turning across the water. Snow drifts down.
 */
export function build(ctx: GameCtx): BuiltWorld {
  const rnd = seeded(1683);
  vienna.dogs = [];
  vienna.lampPosts = [];
  vienna.snowPiles = [];
  const { inst } = ctx;
  inst.define("trunk", geo.cyl(0.13, 0.2, 1.5, 8), mat("#7a5a44"));
  inst.define("canopy", new THREE.IcosahedronGeometry(1, 2), mat("#ffffff", { rough: 0.9 }));
  defineFacadeParts(ctx);

  // --- Ground: flat island, a shallow pond in the park, a gentle beach ---
  const grassA = new THREE.Color("#9fd07a");
  const grassB = new THREE.Color("#8cc56c");
  const sand = new THREE.Color("#f1e2b8");
  const wet = new THREE.Color("#d9c08f");
  buildTerrain(ctx, {
    half: 46,
    step: 1,
    height: (x, z) => {
      const r = Math.hypot(x, z);
      if (r > R) return -Math.min(2.5, (r - R) * 0.35);
      const e = pondE(x, z);
      if (e < 1) return -0.45 * Math.min(1, (1 - e) / 0.3);
      return 0;
    },
    color: (x, z, y, out) => {
      const r = Math.hypot(x, z);
      if (y < -0.05 && r < R) out.set("#7d9a72");
      else out.copy(grassA).lerp(grassB, 0.5 + 0.5 * Math.sin(x * 0.3) * Math.cos(z * 0.27));
      // Soft blend into sand, then wet sand, so the 1 m grid doesn't show as a zigzag.
      out.lerp(sand, THREE.MathUtils.smoothstep(r, R - 2, R - 0.2));
      out.lerp(wet, THREE.MathUtils.smoothstep(r, R + 1, R + 2.5));
    },
  });
  buildWater(ctx, { y: -0.4, foamR: R + 0.9 });
  const pond = new THREE.Mesh(
    new THREE.CircleGeometry(1, 40),
    new THREE.MeshStandardMaterial({ color: "#6fbcd6", roughness: 0.15, transparent: true, opacity: 0.85 }),
  );
  pond.rotation.x = -Math.PI / 2;
  pond.scale.set(POND.rx - 0.15, POND.rz - 0.15, 1);
  pond.position.set(POND.x, POND.y, POND.z);
  ctx.scene.add(pond);
  buildClouds(ctx, rnd);
  buildMountains(ctx, rnd);
  startSway(ctx);

  // Cobbles: old town, the Ring (darker), the south sidewalk and the church forecourt.
  cobbleArea(ctx, { z0: -36, z1: STREET.z0, r: R - 1.5 });
  cobbleArea(ctx, { z0: STREET.z0, z1: STREET.z1, r: R - 1.5, color: "#c9c4bd", y: 0.017 });
  cobbleArea(ctx, { z0: STREET.z1, z1: WALK_Z1, r: R - 1.5, color: "#fff4e6" });
  cobbleArea(ctx, { z0: WALK_Z1, z1: 20.5, x0: -23, x1: 1, color: "#fff4e6" });
  // Curbs along the Ring.
  for (const z of [STREET.z0, STREET.z1])
    part(ctx.scene, geo.box((R - 1.6) * 2, 0.08, 0.22), mat("#d8d0c2"), 0, 0.04, z, { shadow: false });
  ctx.blocked.push({ x0: -R, x1: R, z0: -R, z1: WALK_Z1 });

  // --- North: the cathedral; the plaza with its fountain ---
  cathedral(ctx, 0, -21);
  fountain(ctx, FOUNTAIN.x, FOUNTAIN.z, rnd);

  // --- West side of the plaza: pastry shop, café, bakery ---
  const pastryAt = facade(ctx, -21.5, -9, Math.PI / 2, {
    w: 8,
    d: 11,
    floors: 5,
    color: "#f4c2c2",
    shop: "pastry",
    sign: t("sign.cake"),
    awning: ["#d6577a", "#ffffff"],
  });
  const cafeAt = facade(ctx, -21.5, -1.5, Math.PI / 2, {
    w: 7,
    d: 11,
    floors: 4,
    color: "#bfe3cf",
    roof: "#6a8a8a",
    shop: "cafe",
    sign: t("sign.cafe"),
    awning: ["#2f6b52", "#f6efe0"],
  });
  const bakeryAt = facade(ctx, -21.5, 5.25, Math.PI / 2, {
    w: 6.5,
    d: 11,
    floors: 4,
    color: "#f2cf7a",
    shop: "bakery",
    sign: t("sign.bakery"),
    awning: ["#a8532c", "#f6efe0"],
  });
  treatSpot(ctx, pastryAt, "🍰", t("act.buy"), GIFTS.cake);
  treatSpot(ctx, cafeAt, "☕", t("act.drink"), GIFTS.cocoa);
  treatSpot(ctx, bakeryAt, "🥐", t("act.please"), GIFTS.pretzel, 1.4, { kind: "bread", bites: 3 });
  pretzelSign(ctx, -16, 4.3, 7.4, 1.2);
  cafeTable(ctx, -13.2, -3.6, Math.PI / 2);
  cafeTable(ctx, -13.2, -0.2, Math.PI / 2);
  cafeTable(ctx, -10.4, -1.9, Math.PI / 2);

  // --- East side: a little palace with a cupola, and two more houses ---
  facade(ctx, 21.5, -9, -Math.PI / 2, { w: 8, d: 11, floors: 5, color: "#f6ead2", roof: "#5f7f86", cupola: true });
  facade(ctx, 21.5, -1.5, -Math.PI / 2, { w: 7, d: 11, floors: 4, color: "#efc06a" });
  facade(ctx, 21.5, 5.25, -Math.PI / 2, { w: 6.5, d: 11, floors: 4, color: "#c9e6d6", roof: "#6a8a8a" });

  // --- Treats on the plaza: Würstelstand (with barrels to climb onto its roof), hot chestnuts ---
  const wurst = wurstelstand(ctx, 11.5, 4.5, -Math.PI / 2);
  treatSpot(ctx, wurst.at, "🌭", t("act.buy"), GIFTS.sausage);
  barrel(ctx, 11.9, 2.35);
  barrel(ctx, 12.9, 1.7);
  const maroniAt = maroniStand(ctx, -8.5, -9.5, Math.PI / 2);
  treatSpot(ctx, maroniAt, "🌰", t("act.buy"), GIFTS.maroni);

  // Musical cobblestones in front of the cathedral: a waltz scale to hop along.
  pianoKeys(ctx, -5.2, -7.5);

  // --- The Ring: tram line, tram stop (travel point and passport stamp) ---
  tramLine(ctx, { z: TRAM_Z, stopX: STOP_X, landHalf: Math.sqrt(R * R - TRAM_Z * TRAM_Z) });
  tramStop(ctx, STOP_X);
  travelBoard(ctx, STOP_X + 3.8, 0, 16.7, Math.PI, {
    title: t("board.timetable"),
    frame: "#c8102e",
    accent: "#c8102e",
    row: "#fbeeee",
  });
  stampPodium(
    ctx,
    STOP_X - 3.6,
    0,
    16.5,
    Math.PI,
    () => ctx.progress.stamp("vienna-tram"),
    ctx.progress.hasStamp("vienna-tram"),
    "📕",
  );
  ringBell(ctx, -0.8, 16.3, () => vienna.pigeons.scare());

  // --- South: baroque church, park with the swan pond ---
  baroqueChurch(ctx, -11, 25, Math.PI);
  bench(ctx, 9.8, 24.5, Math.PI / 2);
  bench(ctx, 16, 31.2, Math.PI);
  bench(ctx, 23, 19.3, Math.PI * 1.15);

  for (const [x, z] of [
    [-26, 8.3],
    [-14, 8.3],
    [-3.5, 8.3],
    [3.5, 8.3],
    [15, 8.3],
    [27, 8.3],
    [-8.5, -5.5],
    [8.5, -5.5],
    [-12.5, -14],
    [12.5, -14],
    [-26, 17.6],
    [11, 17.8],
    [21, 17.8],
    [30, 17.8],
    [12, 28.5],
  ] as const) {
    lampPost(ctx, x, z);
    vienna.lampPosts.push(new THREE.Vector3(x, 0, z));
    // A snowball against a lamp post: *tink*, and the snow on its lanterns comes down.
    const at = new THREE.Vector3(x, 1.7, z);
    ctx.targets.push({
      pos: () => at,
      radius: 0.45,
      onHit: {
        snowball: () => {
          ctx.sfx.tone(1568, 0.5, { type: "triangle", vol: 0.07, attack: 0.002 });
          ctx.sfx.tone(2093, 0.4, { type: "sine", vol: 0.04, attack: 0.002 });
          for (let i = 0; i < 18; i++) {
            const s = i % 2 ? 0.6 : -0.6;
            ctx.fx.dust.spawn(
              new THREE.Vector3(x + s, 4.35, z),
              new THREE.Vector3(rnd() - 0.5, rnd() * 0.6, rnd() - 0.5),
              {
                life: 1.0,
                size: 0.06,
                grav: 5,
                color: "#ffffff",
              },
            );
          }
        },
        squirtGun: null,
      },
    });
  }
  for (const [x, z, k] of [
    [-15, -11.5, 1.1],
    [13.4, 7.6, 0.9],
    [-27.5, 7.6, 1.0],
    [26.5, 18.8, 1.2],
    [6.5, 31, 1.0],
    [-6.8, 7.9, 0.8],
  ] as const) {
    snowPile(ctx, x, z, k, rnd);
    vienna.snowPiles.push(new THREE.Vector3(x, 0, z));
    // Pack a snowball from the pile.
    const pile = new THREE.Vector3(x, 0, z);
    const make = () => {
      ctx.hold({ kind: "snowball" });
      ctx.sfx.noise(0.25, { vol: 0.12, freq: 700, filter: "lowpass" });
      for (let i = 0; i < 10; i++) {
        ctx.fx.dust.spawn(
          new THREE.Vector3(x, 0.35 * k, z),
          new THREE.Vector3((rnd() - 0.5) * 2, 1 + rnd(), (rnd() - 0.5) * 2),
          {
            life: 0.5,
            size: 0.05,
            grav: 8,
            color: "#ffffff",
          },
        );
      }
    };
    ctx.interactables.push({
      pos: () => pile,
      radius: 1.0 + 0.4 * k,
      icon: "⛄",
      label: t("act.snowball"),
      enabled: () => ctx.held().kind !== "snowball",
      act: make,
      onUse: { bread: null, squirtGun: null, snowball: null },
    });
  }

  for (const [x, z, s] of [
    [8.8, 20.8, 1.0],
    [11, 30.5, 1.1],
    [22.5, 22, 0.95],
    [24.5, 28.5, 1.1],
    [17.5, 33, 0.9],
    [28, 21.5, 1.0],
    [-20, -24, 1.1],
    [20.5, -22, 1.0],
    [-24.5, -17, 0.9],
    [25, -16.5, 0.95],
    [-31.5, -3, 1.0],
    [-30.5, 7, 0.9],
    [31.5, 0, 1.0],
    [30.5, -9, 0.9],
    [-27, 22, 0.9],
    [3, 31, 0.9],
  ] as const)
    chestnut(ctx, x, z, s, rnd);

  // --- Across the water: the Riesenrad ---
  riesenrad(ctx, 72, -14);

  inst.flush(ctx.scene);
  plantGrass(ctx, rnd, [], 420, {
    r: R - 1,
    flowers: 40,
    inside: (x, z) => z > WALK_Z1 + 0.6 && (x > 2.5 || z > 31) && pondE(x, z) > 1.25,
    greens: ["#93c96e", "#a3d27a", "#86bd62", "#b0d888"],
  });
  plantGrass(ctx, rnd, [], 120, { r: R - 1, flowers: 0, inside: (x, z) => Math.hypot(x, z) > R - 6 && z < -16 });

  // --- Critters and weather ---
  const dogs = [
    new Dachshund(ctx, { x: -7.5, z: 3.5, r: 3.5 }, 0),
    new Dachshund(ctx, { x: 7, z: 1.5, r: 3 }, 1),
    new Dachshund(ctx, { x: 12, z: 20, r: 2.5 }, 2),
  ];
  vienna.dogs = dogs;
  const swans = new Swans(ctx, POND, 3);
  // Plaza pigeons: the tram bell, snowballs and water send them flapping.
  const before = new Set(ctx.scene.children);
  const pigeons = new PigeonFlock(ctx, vienna.pigeons.area, 7);
  // The flock's birds are made in build(), so keep them out of static batching, and merge each
  // bird's still parts (head and wings move on their own) to save draw calls.
  const pm = critterMat();
  for (const bird of ctx.scene.children) {
    if (before.has(bird)) continue;
    bird.userData.dynamic = true;
    const bodyG = bird.children[0]?.children[0];
    if (!bodyG) continue;
    const moving = bodyG.children.filter((c) => !(c as THREE.Mesh).isMesh);
    flatten(bird, pm, true, new Set(moving));
    for (const m of moving) flatten(m, pm, false);
  }
  vienna.pigeons.scare = () => pigeons.scare();
  ctx.targets.push(pigeons.target, ...swans.targets(), ...dogs.map((d) => d.hitTarget));
  // While she carries bread, nearby dachshunds trot after her (and give up when it's eaten).
  const begging = new Set<Dachshund>();
  ctx.updaters.push((dt, t) => {
    const bread = ctx.held().kind === "bread";
    for (const d of dogs) {
      const near = Math.hypot(d.pos.x - ctx.playerPos.x, d.pos.z - ctx.playerPos.z) < 9;
      if (bread && near && !begging.has(d)) {
        begging.add(d);
        d.chase(ctx.playerPos, 0.8);
        ctx.sfx.bark();
      } else if (!bread && begging.has(d)) {
        begging.delete(d);
        d.stopChase();
      }
    }
    for (const d of dogs) d.update(dt, t);
    swans.update(dt, t);
    pigeons.update(dt, t);
  });
  snowfall(ctx);

  // Flat things on the ground (cobbles, curbs, rails, piano keys) cast no shadow anyone could see,
  // but each would cost a draw call in the shadow pass.
  ctx.scene.updateMatrixWorld(true);
  const box = new THREE.Box3();
  ctx.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.castShadow) return;
    box.setFromObject(m);
    if (box.max.y - box.min.y < 0.3 && box.min.y < 0.4) m.castShadow = false;
  });

  const surfaceAt = (x: number, z: number, y: number): Surface => {
    if (y > 0.3) return Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < 3.5 || y > 1 ? "stone" : "wood";
    if (Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < 2.9) return "paddy";
    if (y < -0.05 && pondE(x, z) < 1) return "paddy";
    if (z < WALK_Z1 || (z < 20.5 && x > -23 && x < 1)) return Math.hypot(x, z) < R - 1.5 ? "stone" : "grass";
    return "grass";
  };

  return {
    spawn: new THREE.Vector3(0, 0, 6.5),
    spawnYaw: 0,
    arrival: { pos: new THREE.Vector3(STOP_X + 1.5, 0, 16.2), yaw: 1.7 },
    bounds: circleBounds(R + 2),
    surfaceAt,
    gifts: [
      GIFTS.pretzel,
      GIFTS.sausage,
      GIFTS.cake,
      GIFTS.cocoa,
      GIFTS.maroni,
      { ...GIFTS.choco, pos: new THREE.Vector3(12.3, wurst.roofY, 4.5) },
    ],
    butterflies: [],
  };
}

/** Tram stop shelter on the south sidewalk: glass back, red roof, a bench. */
function tramStop(ctx: GameCtx, x: number) {
  const z = 16.4;
  const g = group(ctx.scene, x, 0, z);
  const iron = mat("#2f5a47", { rough: 0.5 });
  for (const dx of [-2.4, 2.4]) {
    part(g, geo.cyl(0.06, 0.06, 2.6, 8), iron, dx, 1.3, 0.75);
    part(g, geo.cyl(0.06, 0.06, 2.6, 8), iron, dx, 1.3, -0.55);
  }
  part(g, geo.box(5.2, 0.14, 1.9), mat("#c8102e"), 0, 2.65, 0.1);
  part(g, geo.box(5.3, 0.06, 2.0), mat("#f6f2ea"), 0, 2.56, 0.1);
  part(
    g,
    geo.box(4.8, 1.9, 0.05),
    glows(mat("#bcd6e2", { rough: 0.2, emissive: "#ffe8c0", emissiveIntensity: 0.05 }), 0.35),
    0,
    1.25,
    0.75,
    { shadow: false },
  );
  // Round "H" stop sign on a pole.
  part(g, geo.cyl(0.05, 0.05, 2.9, 8), iron, -3.0, 1.45, -0.6);
  part(g, geo.cyl(0.34, 0.34, 0.06, 20), mat("#2f7a4a"), -3.0, 2.75, -0.6, { rx: Math.PI / 2 });
  const hTex = textTexture("H", { bg: "#ffde3a", fg: "#2f7a4a", w: 128, h: 128 });
  for (const [dz, ry] of [
    [-0.035, Math.PI],
    [0.035, 0],
  ] as const) {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 20),
      new THREE.MeshStandardMaterial({ map: hTex, roughness: 0.6 }),
    );
    disc.position.set(-3.0, 2.75, -0.6 + dz);
    disc.rotation.y = ry;
    g.add(disc);
  }
  ctx.physics.box(x, 1.25, z + 0.75, 2.4, 1.25, 0.05);
  ctx.physics.box(x, 2.6, z + 0.1, 2.6, 0.08, 0.95);
  ctx.physics.cylinder(x - 3.0, 1.45, z - 0.6, 1.45, 0.08);
  bench(ctx, x, z + 0.35, Math.PI);
}
