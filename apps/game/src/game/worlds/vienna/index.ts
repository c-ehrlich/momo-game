import * as THREE from "three";
import { RAPIER } from "../../../engine/physics";
import { geo, grime, mat, mergeInstances, noDetailShadows, part } from "../../../engine/kit";
import type { Surface } from "../../../engine/audio";
import type { GameCtx, GiftInfo } from "../../context";
import { travelBoard } from "../../travel";
import { stampPodium } from "../../props";
import { bakery } from "../../bakery";
import { t } from "../../../i18n";
import type { BuiltWorld, DevSpot } from "../types";
import {
  BAY,
  C,
  DEPTH,
  M,
  addColliders,
  arcPath,
  baroqueHouse,
  cornerBuilding,
  cornerSize,
  gothicTracery,
  gruenderzeit,
  joinPaths,
  kaffeehausFront,
  railsAlong,
  riesenrad,
  sagCable,
  settsGround,
  stephansdom,
  straightPath,
  timberDoor,
  tramWires,
  updaterOf,
} from "../../kits/vienna";
import { frontProfile, lowCyl } from "../../kits/vienna/shapes";
import { zigzagMat } from "../../kits/vienna/textures";
import { snowfall } from "./snow";
import { facades } from "./facades";
import { fiaker, tram, type Traffic } from "./movers";
import { buildProp, treatSpot, type PropRefs } from "./props";
import {
  ARCH,
  ARM,
  BAKERY,
  BAROQUE,
  BOUNDS,
  BOXES,
  CAT,
  CATHEDRAL,
  CURB,
  CURVE,
  CYLS,
  EXTRAS,
  FOUNTAIN,
  GATE,
  KAFFEE,
  PIGEONS,
  POIS,
  PORCH,
  PROPS,
  PRATER_ST,
  RAMPS,
  R_IN,
  R_OUT,
  SLAB,
  SPAWN,
  SQUARE,
  STOP,
  TERRACE,
  TOWER,
  TRACK_IN,
  TRACK_OUT,
  VIEWS,
  WALK_E,
  WALK_S,
  WHEEL,
  type Box,
  type Cat,
  type Poi,
  type Ramp,
} from "./plan";
import { subject } from "../../snaps";

/**
 * Vienna: one closed, diorama-like city block built around a few walking loops (the layout is all
 * data in `plan.ts`). From the tram stop, steps lead up a lane past a bakery, a Trinkbrunnen and a
 * napping cat, round a bend onto a small square with the Kaffeehaus on its corner and the cathedral
 * roof filling the sky beyond; on up to the cathedral's porch and the Fiaker's stand, out past the
 * porch to the tram street, down to a crossing into the Prater street (the Riesenrad at its end),
 * through a gate into the Innenhof, and back out through the gateway to the stop. The trams round
 * the corner on both tracks and stop at both stops; the Fiaker drives out into the haze and back.
 *
 * Built from the Vienna kit: every building box of the plan gets façade rows on its open sides
 * (`facades.ts`), the corner café, arches, Baroque house and cathedral are kit pieces placed from the
 * plan's data, and the plan's boxes stay the colliders.
 *
 * URL switches: `?greybox` shows the plan's boxes instead of the kit's façades (for layout work),
 * `?labels=1` the numbered labels of the brief's items, `?zones=0` turns off the camera hints (views
 * that tilt the camera up when she stands still at a key spot).
 */

const GIFTS = {
  pretzel: { id: "vie-pretzel", name: "gift.pretzel", box: "#d9a066", ribbon: "#ffffff" },
  sausage: { id: "vie-sausage", name: "gift.sausage", box: "#e8735a", ribbon: "#ffd166" },
  cake: { id: "vie-cake", name: "gift.cake", box: "#ffb3c7", ribbon: "#6b3e2e" },
  cocoa: { id: "vie-cocoa", name: "gift.cocoa", box: "#9a6a50", ribbon: "#fff4e0" },
  maroni: { id: "vie-maroni", name: "gift.chestnuts", box: "#c47a3a", ribbon: "#3fa37a" },
  choco: { id: "vie-choco", name: "gift.chocolate", box: "#e94b4b", ribbon: "#ffd700" },
} satisfies Record<string, GiftInfo>;

/** Flat grey-box colors by category. */
const COLORS: Record<Cat, string> = {
  edge: "#6e5d4b",
  road: "#85817c",
  ground: "#d8cfbd",
  building: "#e3c98f",
  backdrop: "#a7b3c0",
  landmark: "#4f9a6a",
  prop: "#b48fd2",
  rail: "#4a4a50",
};
const MARKER = "#ff3fb4";
const EXTRA = "#2f7fe0";

/** `?name` (or `?name=1`) is on, `?name=0` off; `def` when absent. */
function flag(name: string, def: boolean) {
  const v = new URLSearchParams(location.search).get(name);
  return v === null ? def : v !== "0";
}

export function build(ctx: GameCtx): BuiltWorld {
  const greybox = flag("greybox", false);
  colliders(ctx);
  ground(ctx, greybox);
  if (greybox) greyboxBoxes(ctx);
  else {
    const first = ctx.scene.children.length;
    facades(ctx.scene);
    kaffeehaus(ctx);
    baroque(ctx);
    arches(ctx);
    cathedral(ctx);
    // Window frames, sills and railings throw no shadow: most of the shadow pass's triangles for a
    // few centimeters of shade on their own wall.
    for (const o of ctx.scene.children.slice(first)) noDetailShadows(o);
  }
  const wheel = riesenrad({ d: WHEEL.r * 2 });
  wheel.position.set(WHEEL.x, WHEEL.y - WHEEL.r - 4.5, WHEEL.z);
  wheel.rotation.y = -Math.PI / 2;
  ctx.scene.add(wheel);
  subject(ctx, "wheel", new THREE.Vector3(WHEEL.x, WHEEL.y, WHEEL.z), WHEEL.r);
  const spin = updaterOf(wheel);
  if (spin) ctx.updaters.push((_dt, time) => spin(time));
  tracks(ctx);
  hazeCards(ctx);

  // Street furniture and stands.
  const refs: PropRefs = {};
  for (const p of PROPS) buildProp(ctx, p, refs);

  // The tram stop's board shows where the tram goes (Vienna Airport); the passport stamp waits beside it.
  travelBoard(ctx, STOP.x1 - 1.9, CURB, WALK_S.z0 + 0.45, 0, "vie", {
    title: t("board.timetable"),
    frame: "#c8102e",
    accent: "#c8102e",
    row: "#fbeeee",
  });
  stampPodium(
    ctx,
    STOP.x1 + 0.9,
    CURB,
    WALK_S.z0 + 0.5,
    0,
    () => ctx.progress.stamp("vienna-tram"),
    ctx.progress.hasStamp("vienna-tram"),
    "📕",
  );

  // Treats: a gift the first time at each stand.
  bakery(ctx, BAKERY.x, BAKERY.z, {
    y: TERRACE,
    rot: BAKERY.rot,
    onGive: () => void ctx.progress.giveGift(GIFTS.pretzel),
  });
  if (refs.wurst) treatSpot(ctx, refs.wurst, "🌭", t("act.buy"), GIFTS.sausage);
  if (refs.cafe) treatSpot(ctx, refs.cafe, "🍰", t("act.buy"), GIFTS.cake);
  if (refs.kiosk) treatSpot(ctx, refs.kiosk, "☕", t("act.buy"), GIFTS.cocoa);
  if (refs.maroni) treatSpot(ctx, refs.maroni, "🌰", t("act.buy"), GIFTS.maroni);
  fountainWater(ctx);

  const moverLabels = flag("labels", false) ? labels(ctx) : new Map<number | string, THREE.Sprite>();
  const traffic: Traffic = { tram: [], tramSouth: false, fiaker: [] };
  tram(ctx, traffic, "vie", moverLabels.get(19));
  fiaker(ctx, traffic, moverLabels.get(23));
  snowfall(ctx, 450);
  if (flag("zones", true)) cameraZones(ctx);
  // One draw call per kind of window, sill, chimney… for the whole level instead of per building.
  mergeInstances(ctx.scene);

  const surfaceAt = (_x: number, _z: number, y: number): Surface => (y < 0.08 ? "asphalt" : "stone");
  const views: DevSpot[] = VIEWS.map((v) => ({ name: v.name, x: v.x, z: v.z, yaw: v.yaw }));
  const orbit: DevSpot[] = [
    { name: "Overview", x: SPAWN.x, z: SPAWN.z, yaw: Math.PI, cam: [-22, 56, 92], target: [26, 4, 10] },
    { name: "Oblique SE", x: SPAWN.x, z: SPAWN.z, yaw: Math.PI, cam: [84, 70, 80], target: [28, 2, 8] },
    { name: "Oblique NE", x: SPAWN.x, z: SPAWN.z, yaw: Math.PI, cam: [80, 60, -50], target: [26, 2, 6] },
    { name: "Top", x: SPAWN.x, z: SPAWN.z, yaw: Math.PI, cam: [32, 105, 8.1], target: [32, 0, 8] },
    { name: "Eye: stop", x: 9.5, z: 39.6, yaw: Math.PI, cam: [9.5, 1.1, 41], target: [11, 9, 20] },
    { name: "Eye: bend", x: 18.6, z: 17.4, yaw: Math.PI, cam: [17.9, 1.1, 19.2], target: [24, 10, -4] },
    { name: "Eye: gap", x: 31, z: 31.6, yaw: Math.PI / 2, cam: [30, 1.1, 31.6], target: [60, 6, 32] },
  ];

  return {
    spawn: new THREE.Vector3(SPAWN.x, SPAWN.y, SPAWN.z),
    // Camera south of her, so she faces north up the lane.
    spawnYaw: 0,
    // Off the tram, which still stands beside her: the camera looks west along the stop, not into it.
    arrival: { pos: new THREE.Vector3(SPAWN.x, SPAWN.y, SPAWN.z), yaw: Math.PI / 2 },
    bounds: unionBounds(BOUNDS),
    surfaceAt,
    gifts: [
      GIFTS.pretzel,
      GIFTS.sausage,
      GIFTS.cake,
      GIFTS.cocoa,
      GIFTS.maroni,
      // A reward for walking all the way down the Prater street.
      { ...GIFTS.choco, pos: new THREE.Vector3(PRATER_ST.x1 - 1.5, CURB + 1.1, (PRATER_ST.z0 + PRATER_ST.z1) / 2) },
    ],
    birds: [{ area: { x: PIGEONS.x, z: PIGEONS.z, r: PIGEONS.r }, count: PIGEONS.count }],
    cats: [
      { x: CAT.x, z: CAT.z, y: CAT.y, r: 1, perch: true, nap: true, yaw: -Math.PI / 2 },
      { x: 30, z: 31.5, r: 3 },
    ],
    devSpots: [
      { group: "Key views (follow camera)", spots: views },
      { group: "Orbit views", spots: orbit },
    ],
  };
}

/** Every solid box, ramp and column of the plan is a collider (the kit's looks don't collide). */
function colliders(ctx: GameCtx) {
  for (const b of BOXES) {
    if (b.solid === false || b.cat === "rail") continue;
    ctx.physics.box(
      (b.x0 + b.x1) / 2,
      (b.y0 + b.y1) / 2,
      (b.z0 + b.z1) / 2,
      (b.x1 - b.x0) / 2,
      (b.y1 - b.y0) / 2,
      (b.z1 - b.z0) / 2,
      b.ry ?? 0,
    );
  }
  for (const c of CYLS)
    if (c.solid !== false) ctx.physics.cylinder(c.x, (c.y0 + c.y1) / 2, c.z, (c.y1 - c.y0) / 2, c.r);
}

/** One plan box as a mesh with material `m`. */
function boxMesh(ctx: GameCtx, b: Box, m: THREE.Material, shadow = true) {
  return part(ctx.scene, geo.box(1, 1, 1), m, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2, {
    ry: b.ry ?? 0,
    sx: b.x1 - b.x0,
    sy: b.y1 - b.y0,
    sz: b.z1 - b.z0,
    shadow,
  });
}

/**
 * The slab, the roadway, sidewalks and steps, with setts laid over the block's lanes and squares,
 * the terrace round the bend and the Prater street. The fan setts at the bend and the zebra crossing
 * are thin strips in the plan.
 */
function ground(ctx: GameCtx, greybox: boolean) {
  const asphalt = grime(mat("#6f6b67", { rough: 0.95 }), 1.2);
  const zebra = mat("#f2efe8", { rough: 0.8 });
  for (const b of BOXES) {
    if (b.cat === "road") boxMesh(ctx, b, greybox ? mat(COLORS.road) : asphalt, false);
    else if (b.cat === "edge") boxMesh(ctx, b, M.stone(C.stoneDark), false);
    else if (b.cat === "ground") boxMesh(ctx, b, b.y1 < 0.05 ? zebra : greybox ? mat(COLORS.ground) : M.curb(), false);
    else if (b.cat === "rail" && b.y0 >= CURB) boxMesh(ctx, b, M.stone(C.settsDark), false);
  }
  if (greybox) return;
  const setts = (x0: number, x1: number, z0: number, z1: number, y: number, ry = 0) => {
    const g = settsGround(x1 - x0, z1 - z0);
    g.position.set((x0 + x1) / 2, y + 0.004, (z0 + z1) / 2);
    g.rotation.y = ry;
    ctx.scene.add(g);
  };
  // The block's open ground, the Prater street, and the terrace's top.
  setts(SLAB.x0, WALK_E.x0, SLAB.z0, WALK_S.z0, CURB);
  setts(52, ARM.x1, PRATER_ST.z0, PRATER_ST.z1, CURB);
  for (const b of BOXES)
    if (b.cat === "ground" && b.y0 === CURB && Math.abs(b.y1 - TERRACE) < 1e-6)
      setts(b.x0, b.x1, b.z0, b.z1, b.y1, b.ry ?? 0);
}

/** The plan's buildings, landmarks and columns as flat-colored boxes (`?greybox`). */
function greyboxBoxes(ctx: GameCtx) {
  const unit = geo.box(1, 1, 1);
  const mats = Object.fromEntries(Object.entries(COLORS).map(([k, c]) => [k, mat(c, { rough: 0.9 })])) as Record<
    Cat,
    THREE.MeshStandardMaterial
  >;
  for (const b of BOXES)
    if (b.cat === "building" || b.cat === "backdrop" || b.cat === "landmark")
      part(ctx.scene, unit, mats[b.cat], (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2, {
        ry: b.ry ?? 0,
        sx: b.x1 - b.x0,
        sy: b.y1 - b.y0,
        sz: b.z1 - b.z0,
      });
  for (const r of RAMPS) addRamp(ctx, r, unit, mats[r.cat]);
  for (const c of CYLS)
    part(ctx.scene, geo.cyl(c.r, c.r, 1, c.segments ?? 10), mats[c.cat], c.x, (c.y0 + c.y1) / 2, c.z, {
      sy: c.y1 - c.y0,
    });
}

/** A sloped slab (see `Ramp`), mesh and (unless `solid: false`) collider. */
function addRamp(ctx: GameCtx, r: Ramp, unit: THREE.BufferGeometry, m: THREE.Material) {
  const alongZ = r.axis === "z";
  const run = alongZ ? r.z1 - r.z0 : r.x1 - r.x0;
  const dy = r.yB - r.yA;
  const len = Math.hypot(run, dy);
  const a = Math.atan2(dy, run);
  const euler = alongZ ? new THREE.Euler(-a, 0, 0) : new THREE.Euler(0, 0, a);
  const up = new THREE.Vector3(0, 1, 0).applyEuler(euler);
  const size = alongZ ? new THREE.Vector3(r.x1 - r.x0, r.thick, len) : new THREE.Vector3(len, r.thick, r.z1 - r.z0);
  const mid = new THREE.Vector3((r.x0 + r.x1) / 2, (r.yA + r.yB) / 2, (r.z0 + r.z1) / 2);
  const center = mid.clone().addScaledVector(up, -r.thick / 2);
  part(ctx.scene, unit, m, center.x, center.y, center.z, {
    rx: euler.x,
    rz: euler.z,
    sx: size.x,
    sy: size.y,
    sz: size.z,
  });
  if (r.solid === false) return;
  const half = size.clone().multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromEuler(euler);
  const body = ctx.physics.world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed()
      .setTranslation(center.x, center.y, center.z)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
  );
  ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z), body);
}

/** Add a kit piece at (x, y, z) turned `ry`, optionally stretched. */
function place(ctx: GameCtx, g: THREE.Object3D, x: number, y: number, z: number, ry: number, scale?: THREE.Vector3) {
  g.position.set(x, y, z);
  g.rotation.y = ry;
  if (scale) g.scale.copy(scale);
  ctx.scene.add(g);
  return g;
}

/**
 * The Kaffeehaus (#4, #5, #13–18): the kit's corner building with its café front on the square's
 * south-east corner (turned so its streets face the square and the passage), and one narrow bay to
 * fill the rest of its square front. The rows on its street and courtyard sides come from the plan.
 */
function kaffeehaus(ctx: GameCtx) {
  const { x0, x1, z0 } = KAFFEE;
  place(ctx, cornerBuilding({ cafe: true, wings: 1, wall: C.cream }), x0, CURB, z0, Math.PI);
  const front = place(ctx, kaffeehausFront({ wings: 1 }), x0, CURB, z0, Math.PI);
  addColliders(ctx.physics, front);
  const S = cornerSize(1);
  const w = x1 - x0 - S;
  place(
    ctx,
    gruenderzeit({ floors: 4, wall: C.cream, ground: "windows", edgeR: true, roof: "copper" }),
    x0 + S + w / 2,
    CURB,
    z0 - 0.03,
    Math.PI,
    new THREE.Vector3(w / BAY, 1, 0.94),
  );
}

/** The narrow Baroque house (#3) in the square's west row, facing east. */
function baroque(ctx: GameCtx) {
  place(ctx, baroqueHouse(), SQUARE.x0 + 0.03, CURB, (BAROQUE.z0 + BAROQUE.z1) / 2, Math.PI / 2);
}

/**
 * The carriage arch (#8) over the passage into the Innenhof, and the gateway (#10) from the Innenhof
 * out to the tram street: the kit's arch module, as deep as the building it passes through (its
 * open gate leaves are the timber door).
 */
function arches(ctx: GameCtx) {
  const deep = (z0: number, z1: number) => new THREE.Vector3(1, 1, (z1 - z0) / DEPTH);
  place(
    ctx,
    gruenderzeit({
      ground: "arch",
      courtyard: false,
      floors: 4,
      roof: "tile",
      wall: C.ochre,
      edgeL: true,
      edgeR: true,
    }),
    (ARCH.x0 + ARCH.x1) / 2,
    CURB,
    ARCH.z0 - 0.03,
    Math.PI,
    deep(ARCH.z0, ARCH.z1),
  );
  place(
    ctx,
    gruenderzeit({ ground: "arch", courtyard: false, floors: 4, wall: C.beige, edgeL: true, edgeR: true }),
    (GATE.x0 + GATE.x1) / 2,
    CURB,
    GATE.z1 + 0.03,
    0,
    deep(GATE.z0, GATE.z1),
  );
}

/**
 * The cathedral (#1, #2): the kit's nave and zigzag roof stretched over the plan's footprint (taller
 * and narrower, so the roof is steeper), an apse at the east end, the porch with the kit's Gothic
 * tracery and a timber portal (for later: going inside), and the base of the south tower with its
 * spire far above.
 */
function cathedral(ctx: GameCtx) {
  const { x0, x1, z0, z1, eaves } = CATHEDRAL;
  place(
    ctx,
    stephansdom({ spire: false }),
    (x0 + x1) / 2,
    CURB,
    z1,
    0,
    new THREE.Vector3((x1 - x0) / 40, (eaves - CURB) / 12, (z1 - z0) / 24),
  );
  const stone = M.gothic();
  const mid = (z0 + z1) / 2;
  part(ctx.scene, lowCyl(5.8, 5.8, eaves - CURB, 10), stone, x1, (eaves + CURB) / 2, mid);
  // The apse's cone roof, its tiles about as big as on the nave's roof.
  const cone = new THREE.ConeGeometry(6.3, 10, 12, 1, true);
  const uv = cone.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.6, uv.getY(i) * 2);
  part(ctx.scene, cone, zigzagMat(), x1, eaves + 5, mid);
  // The porch: a deep stone block, the tracery on its face, a steep gable and the portal.
  const pw = PORCH.x1 - PORCH.x0;
  const px = (PORCH.x0 + PORCH.x1) / 2;
  part(
    ctx.scene,
    geo.box(pw, PORCH.h - CURB, PORCH.z1 - PORCH.z0),
    stone,
    px,
    (PORCH.h + CURB) / 2,
    (PORCH.z0 + PORCH.z1) / 2,
  );
  const gable = frontProfile(
    [
      [-pw / 2, 0],
      [pw / 2, 0],
      [0, 5],
    ],
    PORCH.z1 - PORCH.z0,
  );
  part(ctx.scene, gable, stone, px, PORCH.h, PORCH.z1);
  place(ctx, gothicTracery(), px, CURB, PORCH.z1 + 0.02, 0, new THREE.Vector3(1.1, 1.08, 1));
  place(ctx, timberDoor(2.2, 4.2), px, CURB, PORCH.z1 + 0.3, 0);
  // The south tower's base, stepping in as it rises, and its spire.
  const tw = TOWER.x1 - TOWER.x0;
  const td = TOWER.z1 - TOWER.z0;
  const tx = (TOWER.x0 + TOWER.x1) / 2;
  const tz = (TOWER.z0 + TOWER.z1) / 2;
  for (const [y0, y1, inset] of [
    [CURB, 30, 0],
    [30, 46, 1],
    [46, 60, 2],
  ] as const)
    part(ctx.scene, geo.box(tw - inset * 2, y1 - y0, td - inset * 2), stone, tx, (y0 + y1) / 2, tz);
  part(ctx.scene, lowCyl(0.2, 3.2, 22, 8), stone, tx, 71, tz);
  // Photo wish: the tower (the sphere covers its middle; the whole thing is 80 m tall).
  subject(ctx, "church", new THREE.Vector3(tx, 36, tz), 14);
}

/**
 * Rails (#21) for both tracks round the corner, the contact wire over each (#20), and span wires
 * every 12 m from the block's façades to the far side's.
 */
function tracks(ctx: GameCtx) {
  for (const [track, r] of [
    [TRACK_IN, R_IN],
    [TRACK_OUT, R_OUT],
  ] as const) {
    const path = joinPaths(
      straightPath(track, SLAB.z0, track, CURVE.z, 10),
      arcPath(CURVE.x, CURVE.z, r, 0, -Math.PI / 2),
      straightPath(CURVE.x, track, SLAB.x0, track, 6),
    );
    place(ctx, railsAlong(path), 0, 0.01, 0, 0);
    place(ctx, tramWires(path, { every: 12, left: null, right: null }), 0, 0, 0, 0);
  }
  const wire = M.wire();
  const span = (a: THREE.Vector3, b: THREE.Vector3) => {
    ctx.scene.add(new THREE.Mesh(sagCable(a, b, 0.25, 0.014, 6), wire));
    for (const e of [a, b]) part(ctx.scene, geo.sphere(0.1, 6, 4), M.iron(), e.x, e.y, e.z, { shadow: false });
  };
  const y = 6.5;
  for (let x = -6; x < CURVE.x; x += 12) span(new THREE.Vector3(x, y, WALK_S.z0), new THREE.Vector3(x, y, 52));
  for (let z = -46; z < CURVE.z; z += 12) span(new THREE.Vector3(WALK_E.x0, y, z), new THREE.Vector3(52, y, z));
  span(new THREE.Vector3(39.5, y, 39.5), new THREE.Vector3(52, y, 52));
}

/**
 * The Trinkbrunnen at the bend: pressing it sends an arc of water from the spout into the basin for a
 * couple of seconds.
 */
function fountainWater(ctx: GameCtx) {
  // The prop faces -x: the spout points west, the basin is in front of it.
  const spout = new THREE.Vector3(FOUNTAIN.x - 0.18, TERRACE + 1.0, FOUNTAIN.z);
  const at = new THREE.Vector3(FOUNTAIN.x - 0.9, TERRACE, FOUNTAIN.z);
  let running = 0;
  const vel = new THREE.Vector3();
  ctx.updaters.push((dt) => {
    if (running <= 0) return;
    running -= dt;
    for (let i = 0; i < 3; i++) {
      vel.set(-0.45 - Math.random() * 0.15, 0.4 + Math.random() * 0.2, (Math.random() - 0.5) * 0.08);
      ctx.fx.sparkle.spawn(spout, vel, { life: 0.5, size: 0.03, grav: 9, drag: 0, color: i ? "#8fd8ff" : "#ffffff" });
    }
  });
  const drink = () => {
    if (running <= 0) ctx.sfx.noise(2.2, { vol: 0.05, freq: 1800, q: 0.6 });
    running = 2.2;
    ctx.sfx.splash(0.3);
  };
  ctx.interactables.push({
    pos: () => at,
    radius: 1.2,
    icon: "💧",
    label: t("act.drink"),
    enabled: () => true,
    act: drink,
    onUse: { bread: null, squirtGun: null, snowball: null },
  });
}

/** Keeps her inside any of the rects: outside them all, she goes to the nearest point of the nearest. */
function unionBounds(rects: { x0: number; x1: number; z0: number; z1: number }[]) {
  return (p: THREE.Vector3) => {
    let bx = p.x;
    let bz = p.z;
    let best = Infinity;
    for (const r of rects) {
      const x = Math.min(r.x1, Math.max(r.x0, p.x));
      const z = Math.min(r.z1, Math.max(r.z0, p.z));
      const d = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d < best) {
        best = d;
        bx = x;
        bz = z;
      }
      if (d === 0) return;
    }
    p.x = bx;
    p.z = bz;
  };
}

/**
 * Canvas tag "12 Poster column" (pink for the brief's items, blue for lettered extras), small and
 * constant size on screen. Dev only (`?labels=1`), so no translation.
 */
function labelSprite(p: Poi) {
  const color = typeof p.n === "number" ? MARKER : EXTRA;
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 72;
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(2, 2, 316, 68, 18);
  g.fill();
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(38, 36, 26, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = color;
  g.font = "900 30px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(String(p.n), 38, 38);
  g.fillStyle = "#ffffff";
  g.font = "800 30px sans-serif";
  g.textAlign = "left";
  g.fillText(p.name, 74, 38, 236);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, sizeAttenuation: false }));
  s.scale.set(0.12, 0.027, 1);
  s.renderOrder = 3;
  s.userData.dynamic = true;
  return s;
}

/** One floating label per item (moving ones are returned, to ride their mover). */
function labels(ctx: GameCtx) {
  const movers = new Map<number | string, THREE.Sprite>();
  for (const p of [...POIS, ...EXTRAS]) {
    const s = labelSprite(p);
    if (p.moving) movers.set(p.n, s);
    else {
      s.position.set(p.x, p.y, p.z);
      ctx.scene.add(s);
    }
  }
  return movers;
}

/**
 * Where the tram streets and the Prater street leave the slab: a card in the fog color, opaque at the
 * bottom and fading out above, so the tram drives into haze instead of off a cliff.
 */
function hazeCards(ctx: GameCtx) {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.42, "rgba(255,255,255,1)");
  grad.addColorStop(0.85, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
  const cards: [number, number, number, number, number][] = [
    // x, z, ry, width, height
    [SLAB.x0 + 0.5, 50, Math.PI / 2, 26, 26],
    [ARM.x1 - 0.5, 32, -Math.PI / 2, 14, 14],
    [46, SLAB.z0 + 0.5, 0, 14, 26],
  ];
  for (const [x, z, ry, w, h] of cards) {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    card.position.set(x, -2.6 + h / 2, z);
    card.rotation.y = ry;
    card.renderOrder = 2;
    card.userData.dynamic = true;
    ctx.scene.add(card);
  }
  ctx.updaters.push(() => {
    const fog = (ctx.scene.parent as THREE.Scene | null)?.fog as THREE.Fog | null | undefined;
    if (fog) m.color.copy(fog.color);
  });
}

/**
 * Camera hints (the plan's VIEWS with a pitch): when she stands still for a moment at a key spot,
 * the camera swings round to the view and tilts up to the pitch it needs; any step lets it go.
 * Level-local, through `ctx.stageCamera`, so nothing changes for other levels.
 */
function cameraZones(ctx: GameCtx) {
  const zones = VIEWS.filter((v) => v.pitch !== undefined);
  const last = new THREE.Vector3().copy(ctx.playerPos);
  let still = 0;
  let active: (typeof zones)[number] | null = null;
  ctx.updaters.push((dt) => {
    const p = ctx.playerPos;
    const moved = Math.hypot(p.x - last.x, p.z - last.z);
    last.copy(p);
    still = moved / Math.max(dt, 1e-4) < 0.25 ? still + dt : 0;
    const here = zones.find((v) => (p.x - v.x) ** 2 + (p.z - v.z) ** 2 < v.r * v.r) ?? null;
    const want = still > 0.6 ? here : null;
    if (want === active) return;
    active = want;
    ctx.stageCamera?.(want ? { yaw: want.yaw + Math.PI, pitch: want.pitch, zoom: want.zoom } : null);
  });
}
