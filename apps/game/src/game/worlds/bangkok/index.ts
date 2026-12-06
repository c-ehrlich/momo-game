import * as THREE from "three";
import { waterGunStand } from "./songkran";
import { RAPIER } from "../../../engine/physics";
import { bakeStatic, geo, glows, mat, part, group, m4, seeded } from "../../../engine/kit";
import { worldUVBox } from "../../../engine/textures";
import type { Surface } from "../../../engine/audio";
import type { GameCtx, GiftInfo, Rect } from "../../context";
import { buildTerrain, buildWater, buildClouds, circleBounds, plantGrass, startSway, isBlocked } from "../../scenery";
import { tree } from "../../props";
import { travelBoard } from "../../travel";
import type { BuiltWorld } from "../types";
import {
  CANAL_BED,
  CANAL_N,
  CANAL_S,
  CURB,
  GHAT,
  PIER,
  R,
  ROAD,
  SHOP_FRONT,
  SOI,
  STAIRS,
  STORE,
  TEMPLE,
  WALK,
  WATER_Y,
  type WallSpot,
} from "./layout";
import {
  defineInstances,
  palm,
  banana,
  pottedPlant,
  foodTable,
  stoolStack,
  motorbike,
  streetLamp,
  stringLights,
  tangledWires,
  flushWires,
  skyline,
  mangoCart,
  teaStall,
  noodleCart,
  stoolGeo,
} from "./props";
import { shophouse, temple, convenienceStore, skytrainLine } from "./buildings";
import { tukTuks, parkedTukTuk, skytrain, canalBoat } from "./vehicles";
import { soiCat, monitorLizard, geckos } from "./critters";
import { squirtTargets } from "./squirt";
import { t } from "../../../i18n";

export { squirtTargets } from "./squirt";

const GIFTS = {
  mango: { id: "bkk-mango", name: "gift.mangoRice", box: "#ffc23a", ribbon: "#3fa37a" },
  tea: { id: "bkk-tea", name: "gift.thaiTea", box: "#f08a2c", ribbon: "#ffffff" },
  snack: { id: "bkk-snack", name: "gift.snacks", box: "#2fbf8f", ribbon: "#ff7a1a" },
  elephant: { id: "bkk-elephant", name: "gift.elephant", box: "#a8c8f0", ribbon: "#f2c23a" },
  train: { id: "bkk-train", name: "gift.toyTrain", box: "#2bb673", ribbon: "#1f5fbf" },
  garland: { id: "bkk-garland", name: "gift.garland", box: "#ff8fb8", ribbon: "#ffffff" },
} satisfies Record<string, GiftInfo>;

const COATS = [
  { body: "#f2a65a", accent: "#ffffff" },
  { body: "#8c8580", accent: "#d9d2c8" },
  { body: "#3b3540", accent: "#ffffff" },
];

/**
 * Bangkok: a sukhumvit-ish street under the Skytrain viaduct, shophouses with a temple behind
 * them, a street-food plaza with a convenience store, and a canal with a boat and a monitor lizard.
 */
export function build(ctx: GameCtx): BuiltWorld {
  const rnd = seeded(23);
  const { scene, inst } = ctx;
  squirtTargets.length = 0;
  defineInstances(ctx);
  inst.define("trunk", geo.cyl(0.13, 0.2, 1.5, 8), mat("#a87a55"));
  inst.define("canopy", new THREE.IcosahedronGeometry(1, 2), mat("#ffffff", { rough: 0.9 }));
  const wires: THREE.BufferGeometry[] = [];
  const wallSpots: WallSpot[] = [];
  const drops: THREE.Vector3[] = [];

  // --- Ground: island with a canal trench across the south ---
  const inCanal = (z: number) => z > CANAL_N + 0.03 && z < CANAL_S - 0.03;
  const grassA = new THREE.Color("#7cc35a");
  const grassB = new THREE.Color("#5fae47");
  buildTerrain(ctx, {
    half: 46,
    step: 1,
    extraZ: [CANAL_N + 0.05, CANAL_S - 0.05],
    height: (x, z) => {
      const r = Math.hypot(x, z);
      let h = 0;
      if (r > R) {
        const d = r - R;
        h = d < 2 ? -0.15 * d : d < 8 ? -0.3 - (d - 2) * 0.37 : -2.5;
      }
      if (inCanal(z)) h = Math.min(h, CANAL_BED);
      return h;
    },
    color: (x, z, y, out) => {
      const n = Math.sin(x * 0.23 + Math.sin(z * 0.17) * 2) * Math.cos(z * 0.19 + Math.sin(x * 0.11) * 2);
      out.copy(grassA).lerp(grassB, 0.5 + 0.5 * n);
      if (Math.hypot(x, z) > R - 0.3) out.set(y < -0.4 ? "#d4b98a" : "#f1ddb0");
      if (y < -0.6 && inCanal(z)) out.set("#6f6646");
    },
  });
  buildWater(ctx, { y: -0.42, color: "#55bfc4", foamR: R + 2.6 });
  const canalWater = new THREE.Mesh(
    new THREE.PlaneGeometry(60, CANAL_S - CANAL_N),
    new THREE.MeshStandardMaterial({ color: "#4fae9e", roughness: 0.15, transparent: true, opacity: 0.8 }),
  );
  canalWater.rotation.x = -Math.PI / 2;
  canalWater.position.set(0, WATER_Y, (CANAL_N + CANAL_S) / 2);
  scene.add(canalWater);
  canalDetails(ctx, rnd);
  buildClouds(ctx, rnd);
  skyline(ctx, rnd);
  startSway(ctx);

  // --- Road, median, sidewalks with painted curbs ---
  const L = 2 * R;
  part(scene, geo.box(L, 0.03, ROAD * 2), mat("#6a6e76", { rough: 0.95 }), 0, 0.015, 0, { shadow: false });
  const white = mat("#f6f2ea");
  const yellow = mat("#f2c94c");
  for (const s of [-1, 1])
    part(scene, geo.box(L - 2, 0.01, 0.12), white, 0, 0.035, s * (ROAD - 0.3), { shadow: false });
  for (const z of [0.05, 1.95]) part(scene, geo.box(L - 2, 0.01, 0.1), yellow, 0, 0.035, z, { shadow: false });
  const medianMat = mat("#c9c2b5");
  for (const [x0, x1] of [
    [-25, -5.4],
    [-2.6, 25],
  ]) {
    part(scene, geo.box(x1 - x0, CURB, 1.6), medianMat, (x0 + x1) / 2, CURB / 2, 1.0);
    ctx.physics.box((x0 + x1) / 2, CURB / 2, 1.0, (x1 - x0) / 2, CURB / 2, 0.8);
    for (let x = x0 + 1; x < x1 - 0.5; x += 1.6)
      if (Math.abs(x % 12) > 1.5)
        inst.add(
          "bkBush",
          m4(x, 0.3, 1.0, rnd() * 6, 0.32 + rnd() * 0.1, 0.25, 0.32),
          rnd() < 0.3 ? "#ff3d9a" : "#4f9e3f",
        );
  }
  // Zebra crossing from the soi to the food plaza.
  for (let z = -ROAD + 0.5; z < ROAD - 0.3; z += 0.9)
    if (z < 0 || z > 2) part(scene, geo.box(2.4, 0.01, 0.45), white, -4, 0.036, z, { shadow: false });
  const curbTex = (() => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 8;
    const g = c.getContext("2d")!;
    g.fillStyle = "#e8423c";
    g.fillRect(0, 0, 32, 8);
    g.fillStyle = "#f6f2ea";
    g.fillRect(32, 0, 32, 8);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  const curbMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.7 });
  const walkMat = mat("#d9cfc0", { rough: 0.9 });
  const WX = 34;
  for (const s of [-1, 1]) {
    const zc = s * (ROAD + WALK / 2);
    part(scene, geo.box(WX * 2, CURB, WALK), walkMat, 0, CURB / 2, zc, { shadow: false });
    part(scene, worldUVBox(WX * 2, CURB + 0.01, 0.14, 1.2), curbMat, 0, CURB / 2, s * (ROAD + 0.07), { shadow: false });
    ctx.physics.box(0, CURB / 2, zc, WX, CURB / 2, WALK / 2);
  }
  // Paving: food plaza, soi, temple lane.
  part(
    scene,
    geo.box(62, 0.02, CANAL_N - (ROAD + WALK)),
    mat("#d2c3ad", { rough: 0.9 }),
    0,
    0.01,
    (ROAD + WALK + CANAL_N) / 2,
    { shadow: false },
  );
  part(
    scene,
    geo.box(SOI.x1 - SOI.x0, 0.02, -SHOP_FRONT - ROAD + (-TEMPLE.z1 + SHOP_FRONT) + 0.2),
    mat("#d2c3ad", { rough: 0.9 }),
    (SOI.x0 + SOI.x1) / 2,
    0.01,
    (TEMPLE.z1 - ROAD - WALK) / 2,
    {
      shadow: false,
    },
  );
  const roads: Rect[] = [
    { x0: -R, x1: R, z0: -ROAD, z1: ROAD },
    { x0: -WX, x1: WX, z0: -ROAD - WALK, z1: -ROAD },
    { x0: -WX, x1: WX, z0: ROAD, z1: ROAD + WALK },
  ];
  const plaza: Rect = { x0: -31, x1: 31, z0: ROAD + WALK, z1: CANAL_N };
  const soi: Rect = { x0: SOI.x0, x1: SOI.x1, z0: TEMPLE.z1, z1: SHOP_FRONT };
  ctx.blocked.push(
    ...roads,
    plaza,
    soi,
    { x0: -R - 5, x1: R + 5, z0: CANAL_N - 0.3, z1: CANAL_S + 0.5 },
    { x0: TEMPLE.x0, x1: TEMPLE.x1, z0: TEMPLE.z0, z1: TEMPLE.z1 },
  );

  // --- Shophouses on the north side, with the soi between them ---
  const west = [4, 4, 3.5, 4.5, 4, 4];
  const east = [4, 4.5, 4, 3.5, 4, 4, 4, 4];
  const kinds = ["open", "half", "shutter", "open", "open", "half", "shutter", "open"] as const;
  let sign = 0;
  let x = -30;
  for (const [i, w] of west.entries()) {
    shophouse(ctx, x, w, i % 3 === 1 ? 2 : 3, sign++ % 12, kinds[i % kinds.length], rnd, wallSpots, drops);
    x += w;
  }
  x = SOI.x1;
  for (const [i, w] of east.entries()) {
    shophouse(ctx, x, w, i % 3 === 2 ? 2 : 3, sign++ % 12, kinds[(i + 3) % kinds.length], rnd, wallSpots, drops);
    x += w;
  }
  // Lights strung across the soi.
  for (const z of [-8.5, -11, -13.5])
    stringLights(
      ctx,
      new THREE.Vector3(SOI.x0 + 0.05, 4.2, z),
      new THREE.Vector3(SOI.x1 - 0.05, 4.2, z + 0.6),
      0.5,
      wires,
    );
  pottedPlant(ctx, SOI.x0 + 0.5, -8, rnd, 0, "bush");
  pottedPlant(ctx, SOI.x1 - 0.5, -12.5, rnd, 0, "palm");

  // --- Temple behind the shophouses ---
  const elephantGift = new THREE.Vector3();
  temple(ctx, rnd, wallSpots, elephantGift);
  for (const [tx, tz, k] of [
    [-12.5, -27.5, "sakura"],
    [-11.5, -19, "green"],
    [7, -19.3, "sakura"],
  ] as const)
    tree(ctx, tx, tz, 0.9, k, rnd);
  palm(ctx, 1, -29.6, 6.5, rnd);
  palm(ctx, -13.5, -24, 6, rnd);

  // --- Skytrain viaduct, station and train ---
  const platformGift = new THREE.Vector3();
  skytrainLine(
    ctx,
    R + 2,
    () => ctx.progress.stamp("bangkok-skytrain"),
    ctx.progress.hasStamp("bangkok-skytrain"),
    platformGift,
  );
  skytrain(ctx);
  // Route map at the foot of the stairs: the airport rail link.
  travelBoard(ctx, STAIRS.x1 + 1.9, 0, STAIRS.z1 + 2.2, -Math.PI / 2, "bkk", {
    title: t("board.skytrain"),
    frame: "#1f5fbf",
    accent: "#2bb673",
    row: "#eef6ff",
    fg: "#1d3557",
  });

  // --- Street-food plaza ---
  convenienceStore(ctx, GIFTS.snack, wallSpots);
  teaStall(ctx, -13.5, 7.9, Math.PI, GIFTS.tea);
  noodleCart(ctx, -9.2, 7.8, Math.PI);
  mangoCart(ctx, 4.6, 9.4, Math.PI, GIFTS.mango);
  foodTable(ctx, -12, 11.6, rnd, 0);
  foodTable(ctx, -8.4, 12.6, rnd, 2);
  foodTable(ctx, -5, 11, rnd, 1);
  foodTable(ctx, -10.2, 14.6, rnd, null);
  foodTable(ctx, -5.6, 14.6, rnd, 3);
  stoolStack(ctx, -14.8, 13.5, 6, "#e84a4a");
  stoolStack(ctx, -14.4, 14.2, 4, "#2f6fd6");
  parkedTukTuk(ctx, 12.8, 13.4, Math.PI / 2);
  spiritHouse(ctx, 19.5, 14.6);
  waterGunStand(ctx, 15.6, 11.2, Math.PI);
  fruitStall(ctx, 23.5, 12.2, -Math.PI / 2, rnd);
  for (const [bx, bz] of [
    [17.6, 14.9],
    [21.4, 14.9],
  ])
    pottedPlant(ctx, bx, bz, rnd, 0, "bush");
  looseStools(ctx, [
    [-7, 9.8, "#ffcc33"],
    [-3.2, 12.6, "#2f6fd6"],
    [-11, 9.6, "#e84a4a"],
  ]);
  plasticCups(ctx, [
    [-12.1, 11.6],
    [-5.1, 11.1],
  ]);
  flowerPots(ctx, [
    [3.4, 15.2],
    [5.6, 15.2],
    [-3.3, 15.3],
  ]);
  // Fairy lights over the tables.
  const posts: [number, number][] = [
    [-15.3, 9.6],
    [-15.3, 15.4],
    [-3.6, 15.4],
  ];
  for (const [px, pz] of posts) {
    part(scene, geo.cyl(0.05, 0.05, 3.3, 6), mat("#8e98a3"), px, 1.65, pz);
    ctx.physics.cylinder(px, 1.65, pz, 1.65, 0.07);
  }
  const P = (x: number, z: number, y = 3.25) => new THREE.Vector3(x, y, z);
  stringLights(ctx, P(-15.3, 9.6), P(-3, 8.0, 3.6), 0.5, wires);
  stringLights(ctx, P(-15.3, 15.4), P(-3.6, 15.4), 0.6, wires);
  stringLights(ctx, P(-15.3, 9.6), P(-3.6, 15.4), 0.7, wires);
  stringLights(ctx, P(-15.3, 15.4), P(-3, 8.0, 3.6), 0.7, wires);
  stringLights(ctx, P(-15.3, 9.6), P(-15.3, 15.4), 0.4, wires);
  // Potted palms along the plaza edge.
  for (const px of [-30, -16, 0.8, 9.6, 14.8, 30]) pottedPlant(ctx, px, ROAD + WALK + 0.55, rnd, 0, "palm");
  for (const px of [-29, -15.6, 13.5]) pottedPlant(ctx, px, CANAL_N - 0.6, rnd, 0, "bush");

  // --- Canal: walls, pier, steps down into the water ---
  const concrete = mat("#c9c2b5");
  const cap = mat("#c9c2b5");
  for (const [z, half, s] of [
    [CANAL_N, Math.sqrt(R * R - CANAL_N * CANAL_N) - 0.4, 1],
    [CANAL_S, Math.sqrt(R * R - CANAL_S * CANAL_S) - 0.4, -1],
  ] as const) {
    part(scene, geo.box(half * 2, 0.85, 0.22), concrete, 0, -0.38, z + s * 0.09, { shadow: false });
    part(scene, geo.box(half * 2, 0.08, 0.36), cap, 0, 0.03, z + s * 0.02, { shadow: false });
  }
  const wood = mat("#a87a50", { rough: 0.8 });
  const pz = (PIER.z0 + PIER.z1) / 2;
  part(scene, geo.box(PIER.x1 - PIER.x0, 0.14, PIER.z1 - PIER.z0), wood, 0, PIER.y - 0.07, pz);
  for (let k = 0; k < 7; k++)
    part(scene, geo.box(PIER.x1 - PIER.x0, 0.01, 0.04), mat("#7d5a3a"), 0, PIER.y + 0.005, PIER.z0 + 0.3 + k * 0.45, {
      shadow: false,
    });
  ctx.physics.box(0, PIER.y - 0.07, pz, (PIER.x1 - PIER.x0) / 2, 0.07, (PIER.z1 - PIER.z0) / 2);
  for (const px of [PIER.x0 + 0.1, PIER.x1 - 0.1]) {
    for (const zz of [PIER.z0 + 0.6, PIER.z1 - 0.1]) {
      part(scene, geo.cyl(0.08, 0.08, 1.6, 8), wood, px, -0.2, zz);
      ctx.physics.cylinder(px, 0.3, zz, 0.5, 0.09);
    }
  }
  // A little sala roof over the pier.
  for (const px of [PIER.x0 + 0.1, PIER.x1 - 0.1])
    for (const zz of [PIER.z0 + 0.6, PIER.z1 - 0.1])
      part(scene, geo.cyl(0.06, 0.06, 2.4, 6), mat("#b8322a"), px, PIER.y + 1.2, zz);
  part(
    scene,
    geo.rbox(PIER.x1 - PIER.x0 + 0.8, 0.12, PIER.z1 - PIER.z0 + 0.4, 0.04),
    mat("#e8742a"),
    0,
    PIER.y + 2.45,
    pz + 0.2,
    { rx: 0 },
  );
  part(scene, geo.cone(1.9, 0.9, 4), mat("#e8742a"), 0, PIER.y + 2.95, pz + 0.2, { ry: Math.PI / 4, sz: 1.0 });
  part(scene, geo.cone(0.08, 0.7, 6), mat("#f2c23a"), 0, PIER.y + 3.7, pz + 0.2);
  ctx.blocked.push({ x0: PIER.x0 - 0.5, x1: PIER.x1 + 0.5, z0: PIER.z0 - 0.5, z1: PIER.z1 });
  const ghatMat = mat("#c9c2b5");
  for (let k = 0; k < 2; k++) {
    const top = -0.25 - k * 0.25;
    const z0 = CANAL_N + 0.05 + k * 0.45;
    const zc = (z0 + CANAL_N + 0.05 + 0.9) / 2;
    const d = CANAL_N + 0.05 + 0.9 - z0;
    part(
      scene,
      geo.box(GHAT.x1 - GHAT.x0, top - CANAL_BED, d),
      ghatMat,
      (GHAT.x0 + GHAT.x1) / 2,
      (top + CANAL_BED) / 2,
      zc,
    );
    ctx.physics.box(
      (GHAT.x0 + GHAT.x1) / 2,
      (top + CANAL_BED) / 2,
      zc,
      (GHAT.x1 - GHAT.x0) / 2,
      (top - CANAL_BED) / 2,
      d / 2,
    );
  }
  // Wooden houses on stilts across the canal, banana plants and palms on the bank.
  stiltHouse(ctx, -14, 25.5, rnd);
  stiltHouse(ctx, 12, 25.8, rnd);
  for (const [bx, bz] of [
    [-22, 24.5],
    [-19, 27.5],
    [-6, 24.4],
    [-3, 27],
    [4.5, 24.5],
    [18, 24.6],
    [21, 27],
    [7, 29],
  ])
    banana(ctx, bx, bz, 0.9 + rnd() * 0.5, rnd);
  for (const [px2, pz2, h] of [
    [-9, 25, 6.5],
    [-25, 23.5, 5.5],
    [24, 23.6, 6],
    [0, 31, 7],
    [-12, 31, 6],
  ])
    palm(ctx, px2, pz2, h, rnd);

  // --- Scooters with napping cats, poles and tangled wires, street lamps ---
  const bikeColors = ["#e8423c", "#2f6fd6", "#ffffff", "#ff8fb8"];
  const bikes: [number, number][] = [
    [-27.4, 0],
    [-19.2, 0],
    [-18, 0],
    [-9.5, 0],
    [3, 0],
    [10.6, 0],
    [11.8, 0],
    [25.8, 0],
  ];
  const catBikes = new Set([1, 4, 7]);
  bikes.forEach(([bx], i) => {
    const bz = -ROAD - 1.05;
    const seatY = motorbike(ctx, bx, bz, 0.08 * (i % 2 ? 1 : -1), bikeColors[i % bikeColors.length]);
    if (catBikes.has(i)) {
      const coat = COATS[[...catBikes].indexOf(i) % COATS.length];
      soiCat(
        ctx,
        bx,
        seatY + CURB,
        bz - 0.15,
        Math.PI / 2 + (i % 2 ? 0.3 : -0.3),
        coat,
        new THREE.Vector3(bx, CURB, bz + 0.9),
      );
    }
  });
  const poles: [number, number][] = [];
  for (let px = -30; px <= 30.1; px += 7.5) poles.push([px, -ROAD - 0.35]);
  tangledWires(ctx, poles, drops, rnd, wires);
  for (const lx of [-26, -11, 4, 19]) streetLamp(ctx, lx, -ROAD - 0.35, 0);
  for (const lx of [-24, -12, 23]) streetLamp(ctx, lx, ROAD + 0.4, Math.PI);

  // --- Moving things and critters ---
  tukTuks(ctx, 3);
  const boat = canalBoat(ctx);
  monitorLizard(ctx, boat);
  geckos(ctx, wallSpots);

  // --- Trees around the coast, grass ---
  for (let i = 0; i < 70 && i >= 0; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 26 + rnd() * (R - 27.5);
    const tx = Math.cos(a) * r;
    const tz = Math.sin(a) * r;
    if (isBlocked(ctx, tx, tz, 1.5)) continue;
    if (rnd() < 0.6) palm(ctx, tx, tz, 5 + rnd() * 2.5, rnd);
    else banana(ctx, tx, tz, 0.9 + rnd() * 0.4, rnd);
  }
  inst.flush(scene);
  flushWires(ctx, wires);
  plantGrass(ctx, rnd, [], 650, { r: R - 0.8, flowers: 70, greens: ["#6fbf4f", "#7fcc5a", "#5fb048", "#8fd462"] });

  // Materials used only by small things (trim, cups, bulbs, eyes) cast no shadow: barely visible, and
  // every caster material is another draw call in the shadow pass. Decided per material, so that
  // baking doesn't split one material into a casting and a non-casting batch.
  scene.updateMatrixWorld(true);
  const sz = new THREE.Vector3();
  const big = new Set<THREE.Material>();
  const casters: THREE.Mesh[] = [];
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.castShadow || (m as THREE.InstancedMesh).isInstancedMesh) return;
    casters.push(m);
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    m.getWorldScale(sz);
    if (m.geometry.boundingSphere!.radius * Math.max(sz.x, sz.y, sz.z) >= 0.35) big.add(m.material as THREE.Material);
  });
  for (const m of casters) if (!big.has(m.material as THREE.Material)) m.castShadow = false;

  // Everything that reacts to water (and snowballs) joins the shared held-item targets.
  for (const t of squirtTargets)
    ctx.targets.push({ pos: () => t.pos, radius: t.r, onHit: { squirtGun: t.hit, snowball: t.hit } });

  // --- Ground types for footsteps ---
  const surfaceAt = (px: number, pz: number, y: number): Surface => {
    if (y < -0.3 && inCanal(pz)) return "paddy";
    if (px > PIER.x0 && px < PIER.x1 && pz > PIER.z0 && pz < PIER.z1 && y < 0.2) return "wood";
    if (y > 0.3) return "stone";
    if (pz > -ROAD && pz < ROAD) return "asphalt";
    if (pz > -ROAD - WALK && pz < CANAL_N) return "stone";
    if (px > SOI.x0 && px < SOI.x1 && pz > TEMPLE.z1 && pz < SHOP_FRONT) return "stone";
    if (px > TEMPLE.x0 && px < TEMPLE.x1 && pz > TEMPLE.z0 && pz < TEMPLE.z1) return "stone";
    if (px > STORE.x0 && px < STORE.x1 && pz > STORE.z0 && pz < STORE.z1) return "stone";
    return "grass";
  };

  return {
    spawn: new THREE.Vector3(6.5, 0, 12.2),
    spawnYaw: 0.35,
    arrival: { pos: new THREE.Vector3(STAIRS.x1 + 0.4, 0, STAIRS.z1 + 2.9), yaw: 2.4 },
    bounds: circleBounds(R + 2),
    surfaceAt,
    gifts: [
      GIFTS.mango,
      GIFTS.tea,
      GIFTS.snack,
      { ...GIFTS.elephant, pos: elephantGift },
      { ...GIFTS.train, pos: platformGift },
      { ...GIFTS.garland, pos: new THREE.Vector3(0, PIER.y, PIER.z1 - 0.5) },
    ],
    cats: [],
    birds: [{ area: { x: -9, z: -20.5, r: 2.5 }, count: 3 }],
    butterflies: [new THREE.Vector3(-9, 0, 25.5), new THREE.Vector3(-12, 0, -27), new THREE.Vector3(18, 0, 26)],
  };
}

/** A wooden house on stilts by the water, with a corrugated roof and potted plants. */
function stiltHouse(ctx: GameCtx, x: number, z: number, rnd: () => number) {
  const g = group(ctx.scene, x, 0, z);
  const wood = mat("#9a6a44", { rough: 0.85 });
  const W = 5;
  const D = 3.6;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) part(g, geo.cyl(0.1, 0.1, 1.4, 6), wood, (sx * (W - 0.4)) / 2, 0.7, (sz * (D - 0.4)) / 2);
  part(g, geo.box(W, 0.15, D), mat("#b98552"), 0, 1.4, 0);
  part(g, geo.box(W - 0.4, 2.2, D - 0.8), mat(rnd() < 0.5 ? "#c98a55" : "#7fb3a8"), 0, 2.55, 0.2);
  part(g, geo.box(W + 0.6, 0.08, D + 0.6), mat("#8e98a3"), 0, 3.8, 0, { rx: 0.12 });
  part(g, geo.box(1.0, 1.6, 0.06), mat("#5a3a2a"), -0.8, 2.25, -D / 2 + 0.38);
  part(
    g,
    geo.box(1.0, 0.8, 0.08),
    glows(mat("#9fb4c2", { rough: 0.25, emissive: "#ffd98f", emissiveIntensity: 0.05 }), 1.6),
    1.0,
    2.6,
    -D / 2 + 0.38,
  );
  part(g, geo.box(W, 0.6, 0.05), wood, 0, 1.75, -D / 2 + 0.02);
  for (let k = 0; k < 5; k++) {
    const top = 1.4 - k * 0.28;
    part(ctx.scene, geo.box(1.0, 0.06, 0.3), wood, x + 1.8, top, z - D / 2 - 0.2 - k * 0.3);
  }
  pottedPlant(ctx, x - 1.8, z - D / 2 + 0.3, rnd, 1.48, "bush");
  ctx.physics.box(x, 0.7 + 0.075, z, W / 2, 0.8, D / 2);
  ctx.physics.box(x, 2.5, z + 0.2, (W - 0.4) / 2, 1.2, (D - 0.8) / 2);
  ctx.blocked.push({ x0: x - W / 2 - 0.5, x1: x + W / 2 + 0.5, z0: z - D / 2 - 1.8, z1: z + D / 2 + 0.5 });
}

/** A few loose plastic stools near the stalls: they get knocked about (and knocked over by a squirt). */
function looseStools(ctx: GameCtx, spots: [number, number, string][]) {
  const g = stoolGeo();
  for (const [x, z, c] of spots) {
    const mesh = new THREE.Group();
    part(mesh, g, mat(c, { rough: 0.45 }), 0, -0.225, 0);
    ctx.scene.add(mesh);
    const body = ctx.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, 0.24, z).setLinearDamping(0.6).setAngularDamping(0.8),
    );
    ctx.physics.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.225, 0.17).setDensity(0.25).setFriction(0.7).setRestitution(0.3),
      body,
    );
    ctx.dynamics.push({ body, mesh });
    knockable(ctx, body, mesh, 0.5, 0.45);
  }
}

/** Plastic cups of iced drinks on tables. */
function plasticCups(ctx: GameCtx, spots: [number, number][]) {
  for (const [x, z] of spots) {
    const mesh = new THREE.Group();
    part(mesh, geo.cyl(0.045, 0.035, 0.13, 10), mat("#f08a2c"));
    part(mesh, geo.cyl(0.006, 0.006, 0.18, 4), mat("#ffffff"), 0.01, 0.1, 0, { rz: 0.2 });
    ctx.scene.add(mesh);
    const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, 0.82, z));
    ctx.physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.065, 0.045).setDensity(0.3).setFriction(0.8), body);
    ctx.dynamics.push({ body, mesh });
    knockable(ctx, body, mesh, 0.3, 0.12);
  }
}

function knockable(ctx: GameCtx, body: RAPIER.RigidBody, mesh: THREE.Object3D, r: number, push: number) {
  squirtTargets.push({
    pos: mesh.position,
    r,
    hit: () => {
      const p = ctx.playerPos;
      const t = body.translation();
      const dx = t.x - p.x;
      const dz = t.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      const m = body.mass();
      body.applyImpulse({ x: (dx / d) * push * m * 4, y: push * m * 3, z: (dz / d) * push * m * 4 }, true);
      body.applyTorqueImpulse({ x: (dz / d) * m * 0.05, y: 0, z: (-dx / d) * m * 0.05 }, true);
      ctx.sfx.pop();
    },
  });
}

/** Flower pots with closed buds that burst into bloom when watered (squirted). */
function flowerPots(ctx: GameCtx, spots: [number, number][]) {
  const colors = ["#ff3d9a", "#ffd23f", "#ff8a3c"];
  spots.forEach(([x, z], i) => {
    ctx.inst.add("bkPot", m4(x, 0.275, z, 0));
    ctx.physics.cylinder(x, 0.3, z, 0.3, 0.32);
    // Stems and leaves, then the three flower heads in one bouquet that scales up as it blooms.
    // Both are merged per material while still detached, so a pot costs a handful of draw calls.
    const g = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + i;
      part(g, geo.cyl(0.015, 0.015, 0.45, 4), mat("#4f9e3f"), Math.cos(a) * 0.1, 0.22, Math.sin(a) * 0.1);
    }
    for (let k = 0; k < 4; k++)
      part(g, geo.sphere(0.12, 8, 6), mat("#5cad46"), Math.cos(k * 1.6) * 0.12, 0.1, Math.sin(k * 1.6) * 0.12);
    bakeStatic(g);
    const bouquet = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + i;
      const h = group(bouquet, Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1);
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        part(h, geo.sphere(0.06, 8, 6), mat(colors[(i + k) % 3]), Math.cos(pa) * 0.06, 0, Math.sin(pa) * 0.06, {
          sy: 0.4,
          shadow: false,
        });
      }
      part(h, geo.sphere(0.035, 8, 6), mat("#ffe680"), 0, 0.02, 0, { shadow: false });
    }
    bakeStatic(bouquet);
    bouquet.position.y = 0.48;
    bouquet.scale.setScalar(0.3);
    g.add(bouquet);
    g.position.set(x, 0.55, z);
    g.userData.dynamic = true;
    ctx.scene.add(g);
    let bloom = 0;
    let target = 0;
    const top = new THREE.Vector3(x, 1.0, z);
    squirtTargets.push({
      pos: top,
      r: 0.45,
      hit: () => {
        if (target === 1) return;
        target = 1;
        ctx.sfx.pickup();
        for (let k = 0; k < 12; k++)
          ctx.fx.sparkle.spawn(
            top.clone(),
            new THREE.Vector3((Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2),
            {
              life: 0.8,
              size: 0.07,
              drag: 2,
              color: colors[(i + k) % 3],
            },
          );
      },
    });
    ctx.updaters.push((dt, t) => {
      bloom += (target - bloom) * (1 - Math.exp(-dt * 3));
      bouquet.scale.setScalar(0.3 + bloom * 0.9 + Math.sin(t * 2 + i) * 0.02);
    });
  });
}

/** Glints drifting along the canal (so it reads as water) and clumps of water hyacinth. */
function canalDetails(ctx: GameCtx, rnd: () => number) {
  const N = 40;
  const glint = new THREE.InstancedMesh(
    geo.box(1, 0.01, 0.04),
    new THREE.MeshBasicMaterial({ color: "#e8fff8", transparent: true, opacity: 0.35 }),
    N,
  );
  glint.userData.dynamic = true;
  glint.frustumCulled = false;
  const g = Array.from({ length: N }, () => ({
    x: (rnd() - 0.5) * 2 * R,
    z: CANAL_N + 0.5 + rnd() * (CANAL_S - CANAL_N - 1),
    l: 0.3 + rnd() * 0.6,
    v: 0.25 + rnd() * 0.3,
    ph: rnd() * 6,
  }));
  const m = new THREE.Matrix4();
  ctx.scene.add(glint);
  ctx.updaters.push((dt, t) => {
    for (let i = 0; i < N; i++) {
      const p = g[i];
      p.x += p.v * dt;
      if (p.x > R) p.x -= 2 * R;
      const s = 0.6 + 0.4 * Math.sin(t * 1.3 + p.ph);
      glint.setMatrixAt(i, m.makeScale(p.l * s, 1, 1).setPosition(p.x, WATER_Y + 0.01, p.z));
    }
    glint.instanceMatrix.needsUpdate = true;
  });
  ctx.inst.define("bkHyacinth", geo.sphere(0.22, 8, 5), mat("#4f9e3f"), false);
  ctx.inst.define("bkHyacinthFlower", geo.sphere(0.07, 6, 4), mat("#c9a0ff", { rough: 0.6 }), false);
  for (let k = 0; k < 9; k++) {
    const cx = (rnd() - 0.5) * 60;
    if (Math.abs(cx) < 4) continue;
    const cz = rnd() < 0.5 ? CANAL_N + 0.5 + rnd() * 0.8 : CANAL_S - 0.5 - rnd() * 0.8;
    for (let j = 0; j < 5; j++) {
      const x = cx + (rnd() - 0.5) * 1.4;
      const z = cz + (rnd() - 0.5) * 0.6;
      ctx.inst.add("bkHyacinth", m4(x, WATER_Y + 0.02, z, rnd() * 6, 1, 0.35, 1));
      if (rnd() < 0.6) ctx.inst.add("bkHyacinthFlower", m4(x, WATER_Y + 0.12, z, 0, 1, 1.4, 1));
    }
  }
}

/**
 * A spirit house on its pillar: a tiny golden temple with garlands, little elephants and red
 * drinks with straws. She can pay her respects: a soft chime and falling petals.
 */
function spiritHouse(ctx: GameCtx, x: number, z: number) {
  const g = group(ctx.scene, x, 0, z, Math.PI);
  const white = mat("#f6f2ea");
  const gold = mat("#f2c23a");
  const red = mat("#b8322a");
  part(g, geo.box(1.2, 0.2, 1.2), white, 0, 0.1, 0);
  part(g, geo.cyl(0.18, 0.22, 1.2, 10), white, 0, 0.8, 0);
  part(g, geo.box(1.1, 0.08, 1.1), gold, 0, 1.44, 0);
  part(g, geo.box(0.7, 0.55, 0.6), white, 0, 1.76, 0);
  part(
    g,
    geo.box(0.26, 0.38, 0.02),
    glows(mat("#ffcf6a", { emissive: "#ffb84a", emissiveIntensity: 0.25 }), 2.5),
    0,
    1.72,
    0.31,
    { shadow: false },
  );
  for (const s of [-1, 1]) part(g, geo.box(0.06, 0.6, 0.06), red, s * 0.38, 1.78, 0.33);
  // Two little roof tiers and a gold spire.
  part(g, geo.cone(0.68, 0.4, 4), mat("#e8742a"), 0, 2.24, 0, { ry: Math.PI / 4, sx: 1.0, sz: 0.9 });
  part(g, geo.cone(0.45, 0.35, 4), mat("#2f9a5a", { rough: 0.5 }), 0, 2.5, 0, { ry: Math.PI / 4 });
  part(g, geo.cone(0.06, 0.45, 6), gold, 0, 2.85, 0);
  // Marigold garland, elephants and red drinks on the ledge.
  for (let i = 0; i < 9; i++)
    part(g, geo.sphere(0.05, 6, 4), mat("#ff9a1a"), -0.4 + i * 0.1, 1.5, 0.5 - Math.abs(i - 4) * 0.012, {
      shadow: false,
    });
  for (const s of [-1, 1]) {
    part(g, geo.sphere(0.07, 8, 6), mat("#a7a3a8"), s * 0.42, 1.55, 0.36, { sz: 1.3 });
    part(g, geo.cyl(0.03, 0.03, 0.14, 6), mat("#e8423c"), s * 0.3, 1.55, 0.44);
  }
  ctx.physics.cylinder(x, 0.9, z, 0.9, 0.3);
  ctx.blocked.push({ x0: x - 1, x1: x + 1, z0: z - 1, z1: z + 1 });
  const at = new THREE.Vector3(x, 0, z - 0.9);
  let cd = 0;
  ctx.updaters.push((dt) => (cd -= dt));
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => at,
    radius: 1.3,
    icon: "🙏",
    label: t("act.pray"),
    enabled: () => cd <= 0,
    act: () => {
      cd = 2;
      ctx.sfx.bell();
      for (let i = 0; i < 14; i++)
        ctx.fx.sparkle.spawn(
          new THREE.Vector3(
            x + (Math.random() - 0.5) * 1.2,
            2.6 + Math.random() * 0.4,
            z - 0.4 + (Math.random() - 0.5) * 0.8,
          ),
          new THREE.Vector3((Math.random() - 0.5) * 0.4, -0.3, (Math.random() - 0.5) * 0.4),
          {
            life: 1.8,
            size: 0.07,
            grav: 0.4,
            drag: 1.5,
            color: i % 3 ? "#ffb02e" : "#fff3b0",
          },
        );
    },
  });
}

/** A fruit stall: watermelons, pineapples, mangoes and dragon fruit piled on a table under an umbrella. */
function fruitStall(ctx: GameCtx, x: number, z: number, rot: number, rnd: () => number) {
  const g = group(ctx.scene, x, 0, z, rot);
  part(g, geo.box(1.8, 0.08, 0.9), mat("#c98a55"), 0, 0.82, 0);
  part(g, geo.box(1.7, 0.75, 0.8), mat("#2f6fd6"), 0, 0.4, 0);
  ctx.inst.add("bkUmbrella1", m4(x, 0, z, rot + 0.4));
  ctx.inst.add("bkPole", m4(x, 0, z));
  const fruit = [
    { c: "#3f9a3f", r: 0.17, sy: 0.85 },
    { c: "#ffc23a", r: 0.08, sy: 1.3 },
    { c: "#ff4f9a", r: 0.09, sy: 1.1 },
    { c: "#e8a03c", r: 0.11, sy: 1.5 },
  ];
  const w = new THREE.Vector3();
  const e = new THREE.Euler(0, rot, 0);
  fruit.forEach((f, k) => {
    for (let i = 0; i < 6; i++) {
      const lx = -0.68 + k * 0.45 + (i % 2) * 0.18 - 0.09;
      const lz = -0.25 + Math.floor(i / 2) * 0.24;
      w.set(lx, 0.86 + f.r * f.sy, lz).applyEuler(e);
      part(ctx.scene, geo.sphere(f.r, 10, 8), mat(f.c, { rough: 0.5 }), x + w.x, w.y, z + w.z, {
        sy: f.sy,
        ry: rnd() * 6,
        shadow: false,
      });
    }
  });
  part(g, geo.cyl(0.02, 0.02, 0.35, 5), mat("#3f9a3f"), 0.0, 1.25, 0, { shadow: false });
  ctx.physics.box(x, 0.45, z, 0.5, 0.45, 0.95);
  ctx.blocked.push({ x0: x - 1.2, x1: x + 1.2, z0: z - 1.2, z1: z + 1.2 });
  const at = new THREE.Vector3(x + Math.sin(rot) * 1.0, 0, z + Math.cos(rot) * 1.0);
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => at,
    radius: 1.2,
    icon: "🍉",
    label: t("act.buy"),
    enabled: () => true,
    act: () => {
      ctx.sfx.yum();
      for (let i = 0; i < 5; i++)
        ctx.fx.hearts.spawn(
          new THREE.Vector3(at.x, 1.3, at.z),
          new THREE.Vector3((Math.random() - 0.5) * 0.8, 1 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8),
          { life: 1, size: 0.1, color: "#ff4f9a" },
        );
    },
  });
}
