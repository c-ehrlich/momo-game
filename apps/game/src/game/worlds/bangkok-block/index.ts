import * as THREE from "three";
import { RAPIER } from "../../../engine/physics";
import { damp, geo, mat, part } from "../../../engine/kit";
import { addSolids } from "../../../engine/solids";
import { condoTower } from "../../kits/bangkok";
import { treeWind } from "../../trees";
import type { Surface } from "../../../engine/audio";
import { t } from "../../../i18n";
import type { GameCtx } from "../../context";
import { rectBounds } from "../../scenery";
import { travelBoard } from "../../travel";
import { cityById } from "../index";
import type { BuiltWorld } from "../types";
import { streetActivities } from "./activities";
import { dayoff } from "./dayoff";
import { drains } from "./drains";
import { poolDeckLevel } from "./pool";
import { condoInteriors } from "./interiors/condo";
import { timberHouse } from "./interiors/house";
import { ROOF_CATS, ROOF_SPOTS, rooftops } from "./rooftops";
import { station } from "./station";
import { streetViews } from "./views";
import { papaWelcomes } from "./welcome";
import { escortStage } from "../../escort";
import {
  BOAT_LANE,
  BOUNDS,
  BOXES,
  CANAL,
  CONDO,
  CURB,
  DECK_Y,
  LANDING,
  LANES,
  PLATFORM,
  SCREEN,
  POIS,
  PORCH,
  RAMPS,
  SLAB,
  SPAWN,
  STATION_Y,
  LAND_Y,
  TRACKS,
  WATER_DECK,
  HOUSE,
  CONDO_X,
  WATER_Y,
  ZEBRA,
  type Box,
  type Cat,
  type Poi,
  type Ramp,
} from "./plan";
import { subjectOn } from "../../snaps";
import { Boarding } from "../../boarding";
import type { AirportId } from "../index";

/**
 * Bangkok: one dense 50 × 50 m block built
 * around a walk and three views: a Skytrain station landing over the road, the street with its food
 * carts, and a khlong behind the shophouses with a footbridge and a timber house on posts.
 * The layout is in `plan.ts`. Show the brief's numbered markers with `?labels=1`.
 */

/** Flat colors by category. */
const COLORS: Record<Cat, string> = {
  edge: "#6e5d4b",
  road: "#7d7f84",
  ground: "#d3cab8",
  raised: "#e8a23e",
  rail: "#f2c47e",
  building: "#a9b8c6",
  backdrop: "#8394a7",
  prop: "#b48fd2",
  water: "#3f8f86",
};
const VEHICLE = "#e2463f";
const MARKER = "#ff3fb4";

/** Rail colliders reach this high above the floor so she can't jump over them. */
const RAIL_H = 1.9;

export function build(ctx: GameCtx): BuiltWorld {
  const { scene, physics } = ctx;
  const unit = geo.box(1, 1, 1);
  const mats = Object.fromEntries(
    Object.entries(COLORS).map(([k, c]) => [
      k,
      k === "water"
        ? new THREE.MeshStandardMaterial({ color: c, roughness: 0.2, transparent: true, opacity: 0.85 })
        : mat(c, { rough: 0.9 }),
    ]),
  ) as Record<Cat, THREE.MeshStandardMaterial>;
  const flat = new Set<Cat>(["road", "ground", "edge", "water"]);

  const addBox = (b: Box) => {
    if (b.kit) return;
    const w = b.x1 - b.x0;
    const h = b.y1 - b.y0;
    const d = b.z1 - b.z0;
    const cx = (b.x0 + b.x1) / 2;
    const cz = (b.z0 + b.z1) / 2;
    if (b.cat === "rail") seeThroughRail(b);
    else part(scene, unit, mats[b.cat], cx, (b.y0 + b.y1) / 2, cz, { sx: w, sy: h, sz: d, shadow: !flat.has(b.cat) });
    if (b.solid === false) return;
    // Rails stop her well above what's drawn: the camera must see through that, or it jumps in at every one.
    if (b.cat === "rail") physics.seeThrough(physics.box(cx, b.y0 + RAIL_H / 2, cz, w / 2, RAIL_H / 2, d / 2));
    else physics.box(cx, (b.y0 + b.y1) / 2, cz, w / 2, h / 2, d / 2);
  };
  /** Rails are drawn as a top bar on posts, so she can see down through them. */
  const seeThroughRail = (b: Box) => {
    const m = mats.rail;
    const alongX = b.x1 - b.x0 >= b.z1 - b.z0;
    const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
    const t = 0.07;
    const cx = (b.x0 + b.x1) / 2;
    const cz = (b.z0 + b.z1) / 2;
    part(scene, unit, m, cx, b.y1 - t / 2, cz, { sx: alongX ? len : t, sy: t, sz: alongX ? t : len });
    const n = Math.max(1, Math.round(len / 1.4));
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const x = alongX ? b.x0 + 0.03 + k * (len - 0.06) : cx;
      const z = alongX ? cz : b.z0 + 0.03 + k * (len - 0.06);
      part(scene, unit, m, x, (b.y0 + b.y1) / 2, z, { sx: 0.05, sy: b.y1 - b.y0, sz: 0.05 });
    }
  };
  for (const b of BOXES) addBox(b);
  for (const r of RAMPS) if (!r.kit) addRamp(ctx, r, unit, mats[r.cat]);
  station(ctx);
  drains(ctx);
  rooftops(ctx);

  // Papa's condo (#25): its lobby, lift and Papa's floor are enterable, as is the timber house (#22).
  const { x: condoX, z: condoZ, ...condoOpts } = CONDO;
  const condo = condoTower({ ...condoOpts, hollow: true, poolDeck: true });
  treeWind(ctx); // its trees sway
  condo.position.set(condoX, CURB, condoZ);
  scene.add(condo);
  addSolids(physics, condo);
  const papa = condoInteriors(ctx, condo, { x: condoX, y: CURB, z: condoZ }, condoOpts);
  const house = timberHouse(ctx, HOUSE, PORCH);
  // The pool deck on the condo's podium roof (#27): the lift's middle stop.
  const pool = poolDeckLevel(ctx, { x: condoX, y: CURB, z: condoZ }, condoOpts);

  // The route map shows where the Skytrain goes; she boards it up on the platform.
  const city = cityById("bangkok");
  const boardX = 26.6;
  const boardZ = LANDING.z0 + 0.45;
  travelBoard(ctx, boardX, LAND_Y, boardZ, 0, city.airport, {
    title: t("board.skytrain"),
    accent: "#1f5fbf",
  });

  const moverLabels =
    new URLSearchParams(location.search).get("labels") === "1" ? labels(ctx) : new Map<number, THREE.Sprite>();
  hazeCards(ctx);
  // Everyone the traffic stops for: her, and Papa when he walks along.
  const walkers = ctx.company;
  vehicles(ctx, moverLabels, walkers);
  const skytrain = train(ctx, city.airport, moverLabels.get(1));
  const canalBoat = boat(ctx, walkers, moverLabels.get(21));

  const street = rectBounds(BOUNDS.x0, BOUNDS.x1, BOUNDS.z0, BOUNDS.z1);
  // North of the sidewalk only inside the condo (its lobby, and Papa's floor above it).
  const bounds = (p: THREE.Vector3) =>
    void (p.z < BOUNDS.z0 && p.x > CONDO_X.x0 && p.x < CONDO_X.x1 ? (p.z = Math.max(p.z, -9.5)) : street(p));
  // Papa's Day Off: Papa outside his building, and what they do together.
  const first = escortStage(ctx.story, "bangkok") === "city" && !ctx.quests.state("dayoff").asked;
  const day = dayoff(ctx, { bounds, walkers, train: skytrain, boat: canalBoat, onDeck: pool.onDeck, away: first });
  // Her first time here: he brought her from the airport, and takes her up to his flat first.
  if (first) papaWelcomes(ctx, { papa: day.papa, lift: papa.lift, floor: papa.floor, arrived: day.home });
  streetActivities(ctx, { mangoBusy: day.mango });
  // Off the Skytrain, on the platform between two doors, facing the stairs up to the skywalk.
  const arrival = { pos: new THREE.Vector3(20, STATION_Y, 7.6), yaw: Math.PI / 2 };
  const surfaceAt = (x: number, z: number, y: number): Surface => {
    if (house.inside(x, z) && y > 0) return "wood";
    const deck = pool.surfaceAt(x, z, y);
    if (deck) return deck;
    if (z > CANAL.z0 && z < CANAL.z1 && y < WATER_Y + 0.1) return "paddy";
    if (x > PORCH.x0 - 1 && x < PORCH.x1 && z > WATER_DECK.z0 - 0.4 && z < PORCH.z1 && y > WATER_DECK.y - 0.1)
      return "wood";
    if (y > 1) return "metal";
    if (z > 8 && z < 18 && y < 0.1) return "asphalt";
    return "stone";
  };

  return {
    // On her way with Papa she goes on from the platform, where he's waiting.
    spawn: first ? arrival.pos.clone() : new THREE.Vector3(SPAWN.x, SPAWN.y, SPAWN.z),
    // Facing east, over the rail: the zebra crossing, the soi mouth and the road under the viaduct.
    spawnYaw: first ? arrival.yaw : -Math.PI / 2,
    arrival,
    // Outside Papa's lobby door.
    entries: { papa: { pos: new THREE.Vector3(CONDO.x + CONDO.lobbyX, CURB, CONDO.z + 1.3), yaw: 0 } },
    bounds,
    surfaceAt,
    cats: [...ROOF_CATS, ...house.cats],
    zones: [...papa.zones, ...pool.zones, ...house.zones, ...streetViews()],
    devSpots: [
      { group: "Rooftops", spots: ROOF_SPOTS },
      { group: "Inside", spots: [...house.spots, ...papa.spots] },
      { group: "Pool deck", spots: pool.spots },
    ],
  };
}

/** A sloped slab (see `Ramp`), mesh and collider. Rails get a collider RAIL_H above the floor. */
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
  const mesh = part(ctx.scene, unit, m, center.x, center.y, center.z, {
    rx: euler.x,
    rz: euler.z,
    sx: size.x,
    sy: size.y,
    sz: size.z,
    shadow: r.cat !== "ground",
  });
  mesh.receiveShadow = true;
  if (r.solid === false) return;
  // Rails are solid parapets `thick` high; the collider reaches RAIL_H above the floor.
  const lift = r.cat === "rail" ? RAIL_H - r.thick : 0;
  const c = center.clone().addScaledVector(up, lift / 2);
  const half = size.clone().multiplyScalar(0.5);
  if (lift) half.y += lift / 2;
  const q = new THREE.Quaternion().setFromEuler(euler);
  const body = ctx.physics.world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(c.x, c.y, c.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
  );
  const collider = ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z), body);
  if (r.cat === "rail") ctx.physics.seeThrough(collider);
}

/** Canvas label "12 Storm drain" on a marker-colored tag. Dev only, so no translation. */
function labelSprite(p: Poi) {
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 72;
  const g = c.getContext("2d")!;
  g.fillStyle = MARKER;
  g.beginPath();
  g.roundRect(2, 2, 316, 68, 18);
  g.fill();
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(38, 36, 26, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = MARKER;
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
  // Constant size on screen (about 5% of its height), so near labels don't fill the view.
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, sizeAttenuation: false }));
  s.scale.set(0.2, 0.045, 1);
  s.renderOrder = 3;
  s.userData.dynamic = true;
  return s;
}

/** One floating label with a short stalk per item of the brief (moving ones ride their mover). */
function labels(ctx: GameCtx) {
  const moverLabels = new Map<number, THREE.Sprite>();
  const stalk = mat(MARKER, { rough: 0.6 });
  for (const p of POIS) {
    const s = labelSprite(p);
    if (p.moving) {
      moverLabels.set(p.n, s);
      continue;
    }
    s.position.set(p.x, p.y, p.z);
    ctx.scene.add(s);
    part(ctx.scene, geo.box(0.06, 1.2, 0.06), stalk, p.x, p.y - 0.85, p.z, { shadow: false });
  }
  return moverLabels;
}

/**
 * Where the road, viaduct and canal leave the slab: a card in the fog color, opaque at the bottom
 * and fading out above, so vehicles drive into haze instead of off a cliff.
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
  const H = 30;
  const W = SLAB.z1 - SLAB.z0 + 2;
  for (const [x, ry] of [
    [SLAB.x0 + 0.5, Math.PI / 2],
    [SLAB.x1 - 0.5, -Math.PI / 2],
  ]) {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(W, H), m);
    card.position.set(x, -3.6 + H / 2, (SLAB.z0 + SLAB.z1) / 2);
    card.rotation.y = ry;
    card.renderOrder = 2;
    ctx.scene.add(card);
  }
  ctx.updaters.push(() => {
    const fog = (ctx.scene.parent as THREE.Scene | null)?.fog as THREE.Fog | null | undefined;
    if (fog) m.color.copy(fog.color);
  });
}

function moverGroup(
  ctx: GameCtx,
  parts: [number, number, number, number, number, number][],
  label?: THREE.Sprite,
  labelY = 2.6,
) {
  const group = new THREE.Group();
  group.userData.dynamic = true;
  const m = mat(VEHICLE, { rough: 0.7 });
  for (const [w, h, d, x, y, z] of parts) part(group, geo.box(w, h, d), m, x, y, z);
  if (label) {
    label.position.set(0, labelY, 0);
    group.add(label);
  }
  ctx.scene.add(group);
  return group;
}

/**
 * Road traffic: a bus, two taxis and a tuk-tuk looping along the road and out of the block at both
 * ends. Each has a kinematic collider and stops for her (and anyone else in `walkers`) when she's in
 * its lane ahead or on the zebra crossing, and keeps a gap. It's a cozy game: a vehicle must never push her (the character
 * controller doesn't get shoved by kinematic bodies, so a vehicle driving on would trap her inside
 * it). It brakes when she's within a few meters ahead and stops dead within a meter of its bumper.
 */
function vehicles(ctx: GameCtx, labels: Map<number, THREE.Sprite>, walkers: readonly THREE.Vector3[]) {
  const X0 = SLAB.x0 - 3;
  const X1 = SLAB.x1 + 3;
  const LOOP = X1 - X0;
  type Car = {
    group: THREE.Group;
    body: RAPIER.RigidBody;
    dir: 1 | -1;
    lane: number;
    s: number;
    v: number;
    vmax: number;
    half: [number, number];
  };
  const make = (
    dir: 1 | -1,
    s: number,
    vmax: number,
    len: number,
    wid: number,
    hgt: number,
    label: number,
    cabin: boolean,
  ): Car => {
    const parts: [number, number, number, number, number, number][] = cabin
      ? [
          [wid, hgt * 0.5, len, 0, 0.25 + hgt * 0.25, 0],
          [wid * 0.9, hgt * 0.45, len * 0.5, 0, 0.25 + hgt * 0.72, -len * 0.05],
        ]
      : [[wid, hgt, len, 0, 0.25 + hgt / 2, 0]];
    const group = moverGroup(ctx, parts, labels.get(label), hgt + 1.1);
    group.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    const q = new THREE.Quaternion().setFromEuler(group.rotation);
    body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, false);
    ctx.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(wid / 2, (hgt + 0.25) / 2, len / 2).setTranslation(0, (hgt + 0.25) / 2, 0),
      body,
    );
    return { group, body, dir, lane: dir > 0 ? LANES.east : LANES.west, s, v: vmax, vmax, half: [len / 2, wid / 2] };
  };
  const cars: Car[] = [
    make(-1, 30, 5, 11, 2.5, 3.0, 10, false), // city bus (#10), on the side under the landing
    make(-1, 0, 7, 4.4, 1.8, 1.4, 8, true), // taxi (#8)
    make(1, 10, 5.5, 2.8, 1.4, 1.6, 9, false), // tuk-tuk (#9)
    make(1, 50, 7, 4.4, 1.8, 1.4, -1, true), // another taxi
  ];
  // Photo wishes: the bus and the tuk-tuk (models face +z, so their length is along z).
  subjectOn(ctx, "bus", cars[0].group, 3.2, new THREE.Vector3(0, 1.8, 0));
  subjectOn(ctx, "tuktuk", cars[2].group, 1.5, new THREE.Vector3(0, 1.0, 0));
  const xOf = (c: Car) => (c.dir > 0 ? X0 + c.s : X1 - c.s);
  ctx.updaters.push((dt) => {
    const onZebra = walkers.some(
      (p) => p.x > ZEBRA.x0 - 0.5 && p.x < ZEBRA.x1 + 0.5 && p.z > 7.5 && p.z < 18.5 && p.y < 1,
    );
    for (const c of cars) {
      const x = xOf(c);
      let want = c.vmax;
      for (const p of walkers) {
        const ahead = (p.x - x) * c.dir;
        const inLane = Math.abs(p.z - c.lane) < c.half[1] + 0.9 && p.y < 3;
        if (inLane && ahead > 0 && ahead < c.half[0] + 3.5) want = 0;
        if (inLane && ahead > 0 && ahead < c.half[0] + 1) c.v = 0;
      }
      // Stop before the crossing while she's on it.
      const toZebra = (c.dir > 0 ? ZEBRA.x0 - x : x - ZEBRA.x1) - c.half[0];
      if (onZebra && toZebra > 0 && toZebra < 6) want = 0;
      for (const o of cars) {
        if (o === c || o.dir !== c.dir) continue;
        const gap = (((o.s - c.s) % LOOP) + LOOP) % LOOP;
        if (gap < o.half[0] + c.half[0] + 3) want = 0;
      }
      c.v = damp(c.v, want, want < c.v ? 6 : 1.2, dt);
      c.s = (c.s + c.v * dt) % LOOP;
      const nx = xOf(c);
      c.group.position.set(nx, 0, c.lane);
      c.body.setNextKinematicTranslation({ x: nx, y: 0, z: c.lane });
    }
  });
}

/**
 * The Skytrain: three cars on the viaduct, one every 20 s. Eastbound trains (north track) stop at
 * the platform for a few seconds; westbound ones (south track, nearest the canal) glide through.
 * Getting on an eastbound one takes her to `airport`: it waits while she stands at a door, the next
 * one comes at once when she waits on the platform and no train is passing, and when she arrives by
 * train it's still standing there.
 */
function train(ctx: GameCtx, airport: AirportId, label?: THREE.Sprite): SkytrainPort {
  const CAR = 10;
  const parts: [number, number, number, number, number, number][] = [-1, 0, 1].map((i) => [
    CAR,
    3.3,
    2.9,
    i * (CAR + 0.6),
    DECK_Y + 0.3 + 1.65,
    0,
  ]);
  const group = moverGroup(ctx, parts, label, DECK_Y + 5.2);
  group.name = "bts-train";
  for (const i of [-1, 0, 1]) subjectOn(ctx, "skytrain", group, 3.6, new THREE.Vector3(i * (CAR + 0.6), DECK_Y + 2, 0));
  const stopX = (PLATFORM.x0 + PLATFORM.x1) / 2;
  // When she's on the platform and the follow camera has swung out over the tracks, the train is
  // between the camera and her: it turns see-through instead of filling the screen.
  // Transparent from the start: style variants copy opacity every frame, but `transparent` only
  // when they're made.
  // Its own copy: the cars and the boat share this color, and they shouldn't fade with it.
  const shared = (group.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
  const m = shared.clone();
  m.transparent = true;
  for (const o of group.children) if (o instanceof THREE.Mesh) o.material = m;
  let opacity = 1;
  // The schedule's clock: 0–7 coming in, 7–11 standing at the platform, 11–18 leaving east, 20–33 a
  // westbound train passing.
  let t = ctx.arriving ? 7 : 3;
  // Two doors per car, behind the screen at the platform edge.
  const spots = [-1, 0, 1]
    .flatMap((i) => [-2.5, 2.5].map((dx) => stopX + i * (CAR + 0.6) + dx))
    .filter((x) => x > PLATFORM.x0 + 1 && x < PLATFORM.x1 - 1)
    .map((x) => new THREE.Vector3(x, STATION_Y, SCREEN.z0 - 0.45));
  const ride = new Boarding(ctx, {
    trip: { to: airport, by: "train" },
    doors: () => spots,
    inward: 0,
    open: () => t >= 7 && t < 11,
    platform: { ...PLATFORM, minY: STATION_Y - 0.5 },
    onBoard: () => (t = Math.max(t, 10)),
    icon: "🚝",
    // Not back to the airport while Papa takes her home.
    locked: () => escortStage(ctx.story, "bangkok") === "city" && !ctx.quests.state("dayoff").asked,
  });
  let called = false;
  ctx.updaters.push((dt) => {
    const before = t;
    t = (t + dt) % 40;
    // Someone's waiting on the bridge to wave at it: a westbound one, once the track is clear.
    if (called && !group.visible) {
      called = false;
      t = 21.6;
    }
    // Hold the doors while she's at one.
    if (ride.holding() && before >= 7 && before < 11) t = Math.min(t, 10.9);
    // Waiting on the platform with no train in sight: the next one is coming.
    if (ride.waiting() && (t >= 33 || (t >= 18 && t < 20))) t = 0;
    const east = t < 20;
    const k = t % 20;
    let x: number | null = null;
    if (east) {
      if (k < 7) x = stopX - 60 * (1 - k / 7) ** 2;
      else if (k < 11) x = stopX;
      else if (k < 18) x = stopX + 70 * ((k - 11) / 7) ** 2;
    } else if (k < 13) x = SLAB.x1 + 20 - 11 * k;
    group.visible = x !== null;
    group.position.set(x ?? 0, 0, east ? TRACKS.east : TRACKS.west);
    const p = ctx.playerPos;
    const blocks = p.y > DECK_Y && p.z < PLATFORM.z1 + 0.5 && ctx.camPos.z > PLATFORM.z1;
    opacity = damp(opacity, blocks ? 0.22 : 1, 8, dt);
    m.opacity = opacity;
    // While it's see-through, the outlines are hers, not the train's.
    m.depthWrite = opacity > 0.95;
  });
  return {
    passing: () => group.visible && group.position.x > 4 && group.position.x < 44,
    call: () => (called = !group.visible || group.position.x < 4 || group.position.x > 44),
  };
}

/**
 * The commuter boat: putters east along the canal, stops at the timber house's water deck. Like the
 * road traffic it has a kinematic collider and stops for her when she wades in front of it. When
 * someone wants to ride it (`BoatPort.wanted`), it hurries over and waits at the deck; while they
 * do (`riding`), it goes straight on without stopping.
 */
function boat(ctx: GameCtx, walkers: readonly THREE.Vector3[], label?: THREE.Sprite): BoatPort {
  const W = WATER_Y;
  const group = moverGroup(
    ctx,
    [
      // Its bow is at +z, like the cars' (turned to face east below). The bow stays open to the sky,
      // with a bench across it.
      [2.2, 0.6, 9, 0, W + 0.1, 0],
      [2.0, 0.1, 6.2, 0, W + 1.45, -1.1],
      [0.1, 1.0, 0.1, 0.9, W + 0.9, -4.0],
      [0.1, 1.0, 0.1, -0.9, W + 0.9, -4.0],
      [0.1, 1.0, 0.1, 0.9, W + 0.9, 1.8],
      [0.1, 1.0, 0.1, -0.9, W + 0.9, 1.8],
      [1.7, 0.14, 0.42, 0, W + 0.47, BOAT_BENCH],
    ],
    label,
    W + 2.6,
  );
  group.rotation.y = Math.PI / 2;
  subjectOn(ctx, "boat", group, 3, new THREE.Vector3(0, W + 0.6, 0));
  const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  const q = new THREE.Quaternion().setFromEuler(group.rotation);
  body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, false);
  ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(1.1, 0.5, 4.5).setTranslation(0, W + 0.1, 0), body);
  const X0 = SLAB.x0 - 6;
  const X1 = SLAB.x1 + 6;
  const stopX = (WATER_DECK.x0 + WATER_DECK.x1) / 2 + 0.5;
  let x = 10;
  let v = 3;
  let wait = 0;
  let stopped = false;
  let riding = false;
  const port: BoatPort = {
    wanted: () => false,
    get riding() {
      return riding;
    },
    set riding(on) {
      riding = on;
      wait = 0;
    },
    docked: () => stopped && wait > 0 && v < 0.1,
    get x() {
      return x;
    },
    set x(to) {
      x = to;
      stopped = to > stopX;
    },
    seat: (side, out) => out.set(x + BOAT_BENCH, group.position.y + W + 0.54, BOAT_LANE + side * 0.42),
  };
  ctx.updaters.push((dt) => {
    const hurry = riding || port.wanted();
    let want = riding ? 4.6 : hurry ? 7 : 3;
    for (const p of walkers) {
      // Someone on the water deck beside the lane is out of its way.
      const inLane = Math.abs(p.z - BOAT_LANE) < 1.6 && p.y < W + 0.6 && !riding;
      if (inLane && p.x - x > 0 && p.x - x < 8) want = 0;
      if (inLane && p.x - x > 0 && p.x - x < 5.6) v = 0;
    }
    if (!stopped && x < stopX && stopX - x < 6) want = Math.min(want, 0.4 + (stopX - x) * 0.5);
    if (!stopped && x >= stopX) {
      stopped = true;
      wait = 4;
    }
    // It waits for whoever wants to ride.
    if (wait > 0 && hurry) wait = 4;
    if (wait > 0) {
      wait -= dt;
      want = 0;
    }
    v = damp(v, want, want < v ? 4 : 1, dt);
    x += v * dt;
    if (x > X1 && !riding) {
      x = X0;
      stopped = false;
    }
    group.position.set(x, Math.sin(x * 1.3) * 0.03, BOAT_LANE);
    body.setNextKinematicTranslation({ x, y: 0, z: BOAT_LANE });
  });
  return port;
}

/** The bench in the boat's bow, this far ahead of its middle. */
const BOAT_BENCH = 2.9;

/** What Papa's day off needs from the Skytrain: is one passing, and please send one. */
export interface SkytrainPort {
  passing(): boolean;
  call(): void;
}

/** What Papa's day off needs from the boat. */
export interface BoatPort {
  /** Someone wants to ride: it comes quickly and waits at the water deck. Set by whoever asks. */
  wanted: () => boolean;
  /** They're on it: true sends it off from the deck, and it doesn't start over at the canal's end. */
  riding: boolean;
  docked(): boolean;
  /** Where its middle is along the canal. Put somewhere before the deck, it stops there again. */
  x: number;
  /** A seat on the bow's bench: `side` -1 or 1. */
  seat(side: -1 | 1, out: THREE.Vector3): THREE.Vector3;
}
