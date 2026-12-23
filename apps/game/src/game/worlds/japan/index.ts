import * as THREE from "three";
import { heroName } from "../../hero";
import { geo, mat, part, seeded, textTexture } from "../../../engine/kit";
import type { Surface } from "../../../engine/audio";
import type { GameCtx, Rect } from "../../context";
import { shop, crate, bench, postBox, utilityPoles, vendingMachine, ball, tree, rock, shrine } from "../../props";
import { minka, blockWall, gatePost, lantern, niwaki, gutterX, gutterZ, paddies, scarecrow } from "../../japan";
import { railway } from "../../railway";
import { EGRET } from "../../critters";
import { travelBoard } from "../../travel";
import { bakery } from "../../bakery";
import { doorway } from "../../doors";
import { homePorch } from "./porch";
import { mamaWalksHome, walkingHome } from "./welcome";
import type { BuiltWorld } from "../types";
import {
  ISLAND_R,
  isBlocked,
  buildGround,
  buildWater,
  buildClouds,
  buildMountains,
  plantGrass,
  plantRice,
  startSway,
  circleBounds,
  BOUNDS_R,
  type FlowerSpot,
} from "../../scenery";
import { t } from "../../../i18n";
import { subject } from "../../snaps";
import { FESTIVAL_GROUND, festival } from "./festival";
import { trip } from "./trip";

// Layout (meters). +x = east, −z = north.
const LANE_HALF = 2.3; // narrow village lane along x, like the street in Konan
const CROSS_X = 4; // wider road along z
const CROSS_HALF = 3;
const WALL_Z = 3.05; // block walls line the lane on both sides
const RAIL_Z = -31.5;

const inside = (x: number, z: number, margin = 1.5) => Math.hypot(x, z) < ISLAND_R - margin;

/**
 * A rural neighborhood in the style of Konan, Shiga: a narrow lane lined with block walls and
 * old tiled-roof houses, a crossing road out to the rice fields, a little railway, a shrine and
 * a park. Generic for now; real places come later.
 */
export function build(ctx: GameCtx): BuiltWorld {
  const rnd = seeded(11);
  const { scene, inst } = ctx;
  inst.define("rock", new THREE.IcosahedronGeometry(1, 1), mat("#ffffff", { rough: 0.95 }));
  inst.define("gutterSlab", geo.box(0.94, 0.06, 0.44), mat("#bdb8ae"), false);

  buildGround(ctx);
  buildWater(ctx);
  const clouds = buildClouds(ctx, rnd);
  buildMountains(ctx, rnd);
  startSway(ctx);

  // --- Roads ---
  const asphalt = mat("#6e737c", { rough: 0.95 });
  const white = mat("#f2efe6");
  const laneX0 = -41;
  const laneX1 = 41;
  part(scene, geo.rbox(laneX1 - laneX0, 0.03, LANE_HALF * 2, 0.01), asphalt, 0, 0.015, 0, { shadow: false });
  for (const s of [1, -1]) {
    for (const [x0, x1] of [
      [laneX0, CROSS_X - CROSS_HALF],
      [CROSS_X + CROSS_HALF, laneX1],
    ]) {
      part(scene, geo.rbox(x1 - x0, 0.01, 0.12, 0.005), white, (x0 + x1) / 2, 0.035, s * (LANE_HALF - 0.2), {
        shadow: false,
      });
    }
  }
  // Green safety strip for kids walking to school, on one side.
  part(
    scene,
    geo.rbox(CROSS_X - CROSS_HALF - laneX0, 0.01, 0.55, 0.005),
    mat("#7fbf8e"),
    (laneX0 + CROSS_X - CROSS_HALF) / 2,
    0.034,
    LANE_HALF - 0.6,
    {
      shadow: false,
    },
  );
  part(scene, geo.rbox(CROSS_HALF * 2, 0.03, 80, 0.01), asphalt, CROSS_X, 0.017, 0, { shadow: false });
  for (const s of [1, -1])
    part(scene, geo.rbox(0.12, 0.01, 76, 0.005), white, CROSS_X + s * (CROSS_HALF - 0.25), 0.037, 0, { shadow: false });
  // "とまれ" painted on the lane where it meets the bigger road.
  const tomare = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 2.2),
    new THREE.MeshStandardMaterial({
      map: textTexture("とまれ", { bg: "#6e737c", fg: "#f2efe6", w: 384, h: 128 }),
      roughness: 0.95,
    }),
  );
  tomare.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  tomare.position.set(CROSS_X - CROSS_HALF - 1.6, 0.036, -1.1);
  scene.add(tomare);
  part(scene, geo.rbox(0.3, 0.01, LANE_HALF, 0.005), white, CROSS_X - CROSS_HALF - 0.4, 0.035, -LANE_HALF / 2, {
    shadow: false,
  });

  const roads: Rect[] = [
    { x0: laneX0, x1: laneX1, z0: -LANE_HALF - 0.5, z1: LANE_HALF + 0.5 },
    { x0: CROSS_X - CROSS_HALF - 0.5, x1: CROSS_X + CROSS_HALF + 0.5, z0: -40, z1: 40 },
  ];
  ctx.blocked.push(...roads);

  // Gutters along every road edge.
  for (const s of [1, -1]) {
    gutterX(ctx, -39, CROSS_X - CROSS_HALF - 0.5, s * (LANE_HALF + 0.25), rnd);
    gutterX(ctx, CROSS_X + CROSS_HALF + 0.5, 39, s * (LANE_HALF + 0.25), rnd);
    gutterZ(ctx, -29.5, -LANE_HALF - 0.5, CROSS_X + s * (CROSS_HALF + 0.25), rnd);
    gutterZ(ctx, LANE_HALF + 0.5, 36, CROSS_X + s * (CROSS_HALF + 0.25), rnd);
  }

  // --- House lots west of the crossing road: walls, gates, gardens, old houses ---
  const lots = [
    [-36, -25],
    [-25, -13],
    [-13, 0.4],
  ];
  const sideWalls = new Set<string>();
  for (const side of [1, -1] as const) {
    for (const [i, [x0, x1]] of lots.entries()) {
      const w = Math.min(8.2, x1 - x0 - 3.2);
      const d = 6.2;
      const hx = (x0 + x1) / 2 + (side > 0 ? 0.6 : -0.4);
      const hz = side * (WALL_Z + 2.4 + d / 2);
      const two = (i + (side > 0 ? 0 : 1)) % 2 === 0;
      minka(ctx, hx, hz, { w, d, rot: side > 0 ? Math.PI : 0, twoStory: two });
      // Gate lined up with the entrance (the entrance sits at local −x, which flips for south houses).
      const gateX = hx + (side > 0 ? 1 : -1) * w * 0.22;
      const wz = side * WALL_Z;
      blockWall(ctx, x0, wz, gateX - 1.3, wz);
      blockWall(ctx, gateX + 1.3, wz, x1, wz);
      gatePost(ctx, gateX - 1.1, wz, i % 2 === 0);
      gatePost(ctx, gateX + 1.1, wz, i % 2 === 0);
      for (const bx of [x0, x1]) {
        const key = `${bx}|${side}`;
        if (sideWalls.has(key)) continue;
        sideWalls.add(key);
        blockWall(ctx, bx, wz, bx, side * (WALL_Z + 4.6));
      }
      // Front garden: a cloud-pruned pine, a lantern, a few stones.
      const gz = side * (WALL_Z + 1.2);
      const pineX = gateX < hx ? x1 - 1.4 : x0 + 1.4;
      niwaki(ctx, pineX, gz, 1.1 + rnd() * 0.25, rnd);
      if (i !== 1) lantern(ctx, (pineX + gateX) / 2, 0, gz + side * 0.3, 0.8);
      for (let k = 0; k < 3; k++)
        rock(ctx, pineX + (rnd() - 0.5) * 2.4, gz + side * (rnd() - 0.2) * 0.8, 0.25 + rnd() * 0.2, rnd, false);
    }
  }

  // --- North-east corner: little shop with a climbable roof, vending machines ---
  const shopX = 13.5;
  const shopZ = -7.6;
  shop(ctx, shopX, shopZ, { w: 6, d: 6, h: 3.0, wall: "#fffaf2", stripe: ["#d9822b", "#fff6e6"], sign: "パンや" });
  bakery(ctx, shopX - 0.6, shopZ + 3);
  const sx = shopX - 3;
  crate(ctx, sx - 2.0, 0, shopZ + 1.4);
  crate(ctx, sx - 1.25, 0, shopZ + 0.6);
  crate(ctx, sx - 1.25, 0.7, shopZ + 0.6);
  crate(ctx, sx - 0.4, 0, shopZ - 0.2);
  crate(ctx, sx - 0.4, 0.7, shopZ - 0.2);
  crate(ctx, sx - 0.4, 1.4, shopZ - 0.2);
  vendingMachine(ctx, 17.6, -4.0, 0, "#e94b4b");
  vendingMachine(ctx, 18.65, -4.0, 0, "#3f7fd6");
  subject(ctx, "vending", new THREE.Vector3(18.1, 0.95, -4.0), 1.1, 0.5);
  postBox(ctx, 20.2, -3.9);
  // Momo's house, on the bakery's street: its door leads in through her garden gate (worlds/home).
  const home = { x: 28.5, z: -9.4, w: 7, d: 6 };
  minka(ctx, home.x, home.z, { w: home.w, d: home.d, rot: 0, twoStory: true, entrance: false });
  const homeDoor = new THREE.Vector3(home.x - home.w * 0.22, 0, home.z + home.d / 2 + 0.05);
  nameplate(ctx, 26.0, -WALL_Z);
  const frontDoor = homePorch(ctx, homeDoor);
  doorway(ctx, frontDoor, "home", "gate", {
    icon: "🏠",
    label: t("door.home"),
    radius: 1.2,
  });
  blockWall(ctx, 22.5, -WALL_Z, 25.8, -WALL_Z);
  blockWall(ctx, 29.4, -WALL_Z, 35, -WALL_Z);
  gatePost(ctx, 26.0, -WALL_Z, true);
  gatePost(ctx, 29.2, -WALL_Z, true);
  niwaki(ctx, 33.5, -4.6, 1.2, rnd);

  // --- South-east: park with a hill, and the village shrine ---
  const hill = { x: 15.5, z: 12, r: 6, top: 1.4 };
  buildHill(ctx, hill.x, hill.z, hill.r, hill.top);
  bench(ctx, 11.0, 5.2, 0);
  bench(ctx, 20.5, 18.5, Math.PI);
  bench(ctx, 9.6, 15, Math.PI / 2);
  const flowers = flowerBed(ctx, 21.6, 7.2, 1.5, rnd);
  ball(ctx, 11.5, 9.5, 0.35, ["#ff6b6b", "#ffd166", "#4ecdc4", "#7aa6ff"]);
  ball(ctx, 20, 10.5, 0.3, ["#ff9fd2", "#ffffff"]);
  for (const [x, z, s, k] of [
    [10, 19, 1.1, "sakura"],
    [22.5, 3.9 + 1.4, 0.8, "sakura"],
    [21, 20.5, 1.2, "kaki"],
    [13.5, 20, 1.0, "sakura"],
    [9.6, 9.5, 0.9, "green"],
  ] as const)
    tree(ctx, x, z, s, k, rnd);
  shrine(ctx, 29.5, 11.5, rnd);
  subject(ctx, "shrine", new THREE.Vector3(29.5, 2.5, 11.5), 3.5, Math.PI * 0.85);
  for (const [x, z, s] of [
    [25.2, 17.5, 1.5],
    [34, 16.5, 1.4],
    [34.5, 8.5, 1.3],
  ] as const)
    tree(ctx, x, z, s, "green", rnd);

  // --- Rice paddies behind the houses ---
  const north = paddies(
    ctx,
    { x0: -36.4, x1: CROSS_X - CROSS_HALF - 0.7, z0: -27.2, z1: -15.6 },
    { w: 4.45, d: 5.8 },
    inside,
    rnd,
  );
  const northE = paddies(
    ctx,
    { x0: CROSS_X + CROSS_HALF + 0.7, x1: 36, z0: -27.2, z1: -15.6 },
    { w: 4.8, d: 5.8 },
    inside,
    rnd,
  );
  const south = paddies(
    ctx,
    { x0: -34, x1: CROSS_X - CROSS_HALF - 0.7, z0: 16.2, z1: 31 },
    { w: 4.75, d: 4.9 },
    inside,
    rnd,
  );
  const plots = [...north.plots, ...northE.plots, ...south.plots];
  scarecrow(ctx, -18.6, -21.3, 0.4);
  scarecrow(ctx, -14, 23.6, -0.3);
  subject(ctx, "scarecrow", new THREE.Vector3(-18.6, 1.1, -21.3), 0.7);
  subject(ctx, "scarecrow", new THREE.Vector3(-14, 1.1, 23.6), 0.7);

  // --- Railway with a level crossing and a small station ---
  // The trip with Mama (and the straw for Jiji's scarecrow); the train waits for it.
  const away = trip(ctx, circleBounds(BOUNDS_R));
  // Back from her first flight, Mama walks her home from the station.
  mamaWalksHome(ctx, frontDoor, circleBounds(BOUNDS_R));
  const fromTrip = walkingHome(ctx);
  const train = railway(ctx, {
    z: RAIL_Z,
    crossX: CROSS_X,
    landHalf: Math.sqrt(ISLAND_R * ISLAND_R - RAIL_Z * RAIL_Z) - 0.5,
    platform: { x0: 10.5, x1: 22.5 },
    airport: "kix",
    locked: () => away.locked() || walkingHome(ctx) || fair.locked(),
    onLocked: (door) => (away.locked() ? away.onLocked(door) : fair.locked() && fair.onLocked(door)),
  });
  // The Summer Festival at the shrine, and the lantern that brings it back.
  const fair = festival(ctx, { bounds: circleBounds(BOUNDS_R), train, clouds });
  // Timetable on the platform: the train to Kansai Airport.
  const PLATFORM_Z = RAIL_Z + 2.65;
  travelBoard(ctx, 14.7, 0.9, PLATFORM_Z + 0.95, Math.PI, "kix", { locale: "ja" });

  // --- Utility poles and wires everywhere, as in every Japanese town ---
  utilityPoles(ctx, [
    [-35, -2.85],
    [-24, -2.85],
    [-13, -2.85],
    [-2, -2.85],
    [CROSS_X + CROSS_HALF + 0.6, -2.85],
    [17, -2.85],
    [23.6, -2.85], // not in front of her gate
    [36, -2.85],
  ]);
  utilityPoles(ctx, [
    [CROSS_X + CROSS_HALF + 0.6, -2.85],
    [CROSS_X + CROSS_HALF + 0.6, -12],
    [CROSS_X + CROSS_HALF + 0.6, -21],
    [CROSS_X + CROSS_HALF + 0.6, -28.6],
  ]);

  // --- Trees and rocks around the coast ---
  for (let i = 0; i < 60; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 24 + rnd() * (ISLAND_R - 25);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (isBlocked(ctx, x, z, 1.4)) continue;
    const k = rnd();
    tree(ctx, x, z, 0.8 + rnd() * 0.6, k < 0.18 ? "sakura" : k < 0.3 ? "kaki" : k < 0.38 ? "momiji" : "green", rnd);
  }
  for (let i = 0; i < 30; i++) {
    const a = rnd() * Math.PI * 2;
    const r = ISLAND_R - 1 + rnd() * 3.5;
    rock(ctx, Math.cos(a) * r, Math.sin(a) * r, 0.3 + rnd() * 0.9, rnd);
  }

  inst.flush(scene);
  ctx.blocked.push(...FESTIVAL_GROUND);
  plantRice(ctx, [...north.rice, ...northE.rice, ...south.rice], rnd);
  plantGrass(ctx, rnd, flowers, 1100);

  const crates = { x0: sx - 2.5, x1: sx, z0: shopZ - 0.7, z1: shopZ + 1.9 };
  const surfaceAt = (x: number, z: number, y: number): Surface => {
    if (y > 0.3) {
      if (Math.hypot(x - hill.x, z - hill.z) < hill.r) return "grass";
      if (x > crates.x0 && x < crates.x1 && z > crates.z0 && z < crates.z1) return "wood";
      return "stone";
    }
    if (y < 0.1) for (const p of plots) if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return "paddy";
    for (const r of roads) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return "asphalt";
    return "grass";
  };

  return {
    spawn: fromTrip ? new THREE.Vector3(12.2, 0.9, PLATFORM_Z - 0.2) : new THREE.Vector3(-30, 0, 0.6),
    spawnYaw: fromTrip ? Math.PI / 2 : -Math.PI / 2,
    // Off the train on the platform; with Mama, turned to her and the steps.
    arrival: { pos: new THREE.Vector3(12.2, 0.9, PLATFORM_Z - 0.2), yaw: fromTrip ? Math.PI / 2 : -Math.PI / 2 },
    // Out of her front door, a couple of steps into the front garden (out of the door's reach),
    // with the camera on the street side looking back at her and the house (angled past the
    // utility pole right across the lane).
    entries: {
      home: { pos: new THREE.Vector3(homeDoor.x, 0, homeDoor.z + 2.0), yaw: 0.6 },
      // On the lane below the shrine, looking up its steps (within Konan only: festival nights).
      festival: { pos: new THREE.Vector3(28.6, 0, 0.6), yaw: Math.PI },
    },
    bounds: circleBounds(BOUNDS_R),
    surfaceAt,
    cats: [
      { x: -18, z: 0, r: 3 },
      { x: 15, z: 6.5, r: 3 },
      { x: 28, z: 10, r: 1.5, y: 1.6 },
      { x: -25, z: WALL_Z + 1.4, r: 0, y: 1.07, perch: true },
      { x: -13, z: -WALL_Z - 2.2, r: 0, y: 1.07, perch: true },
    ],
    birds: [
      { area: { x: 15, z: 7.5, r: 4 }, count: 9 },
      { area: { x: -20, z: -21, r: 9 }, count: 7, style: EGRET },
    ],
    butterflies: [
      new THREE.Vector3(21.6, 0, 7.2),
      new THREE.Vector3(-30, 0, 5),
      new THREE.Vector3(-8, 0, -22),
      new THREE.Vector3(14, 0, 18),
    ],
  };
}

/** Her nameplate (表札) on the gate post at (px, pz). */
function nameplate(ctx: GameCtx, px: number, pz: number) {
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.15),
    new THREE.MeshStandardMaterial({
      map: textTexture(heroName(), { bg: "#e9d3ad", fg: "#4a3426", w: 256, h: 112 }),
      roughness: 0.8,
    }),
  );
  plate.position.set(px, 1.02, pz + 0.225);
  ctx.scene.add(plate);
  part(ctx.scene, geo.box(0.38, 0.19, 0.03), mat("#6b4a33"), px, 1.02, pz + 0.205, { shadow: false });
}

function buildHill(ctx: GameCtx, x: number, z: number, r: number, top: number) {
  const cy = top - r;
  const g = new THREE.SphereGeometry(r, 48, 24, 0, Math.PI * 2, 0, Math.acos(cy / -r) + 0.05);
  const p = g.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const a = new THREE.Color("#a6d97a");
  const b = new THREE.Color("#93cf6c");
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(p.getX(i) * 1.3) * Math.cos(p.getZ(i) * 1.1));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  mesh.position.set(x, cy, z);
  mesh.receiveShadow = true;
  ctx.scene.add(mesh);
  // A fixed ball collider, mostly underground: the exposed cap is the hill.
  ctx.physics.ball(x, cy, z, r);
}

function flowerBed(ctx: GameCtx, x: number, z: number, r: number, rnd: () => number): FlowerSpot[] {
  part(ctx.scene, geo.torus(r, 0.12), mat("#cfc7bb"), x, 0.05, z, { rx: Math.PI / 2 });
  part(ctx.scene, new THREE.CircleGeometry(r, 32), mat("#9a7458", { rough: 1 }), x, 0.03, z, {
    rx: -Math.PI / 2,
    shadow: false,
  });
  ctx.physics.cylinder(x, 0.08, z, 0.08, r + 0.1);
  ctx.blocked.push({ x0: x - r - 0.2, x1: x + r + 0.2, z0: z - r - 0.2, z1: z + r + 0.2 });
  const cols = ["#ff6b8b", "#ffd166", "#ffffff", "#c79bff", "#ff9f5a"];
  const out: FlowerSpot[] = [];
  for (let i = 0; i < 80; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * (r - 0.15);
    out.push({
      x: x + Math.cos(a) * rr,
      z: z + Math.sin(a) * rr,
      y: 0.12,
      color: cols[Math.floor(rnd() * cols.length)],
      s: 1.2,
    });
  }
  return out;
}
