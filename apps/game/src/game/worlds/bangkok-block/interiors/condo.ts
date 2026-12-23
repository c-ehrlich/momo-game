import * as THREE from "three";
import { bakeStatic, geo, glows, grime, group, mat, part } from "../../../../engine/kit";
import { RAPIER } from "../../../../engine/physics";
import type { CameraZone } from "../../../../engine/cameraZones";
import type { ZoneFrame } from "../../../../engine/camera";
import { C, M, condoLayout, type CondoOpts } from "../../../kits/bangkok";
import { blob, leafGeo, lowCyl, yx } from "../../../kits/bangkok/shapes";
import type { GameCtx } from "../../../context";
import { shopkeeper } from "../../../people";
import { canvasTexture, floorPlane, press } from "../../home/bits";
import type { DevSpot } from "../../types";
import { t, type MsgKey } from "../../../../i18n";
import { Walls, type WallLook } from "./walls";
import { sideboard } from "./shelf";
import { PhotoRoof } from "../../../photoRoof";
import { keepsakePicture } from "../../../quests/keepsake";

/** The glass lift, for someone who takes her up (`welcome.ts`). */
export interface LiftPort {
  /** The middle of the cabin (on the ground). */
  readonly x: number;
  readonly z: number;
  /** It's carrying her (until the doors have opened). */
  carrying(): boolean;
  /** It stands at stop `i` with its doors open: 0 the lobby, 1 the pool deck, 2 Papa's floor. */
  at(i: number): boolean;
  /** She's standing in it. */
  hasHer(): boolean;
  /** Take her to stop `i`. */
  take(i: number): void;
  /** Someone else presses the buttons: hers is off meanwhile. */
  guided: boolean;
}

/**
 * Inside Papa's condo, in the same world as the street: the lobby on the ground floor, the glass
 * lift up the tower's street face, and Papa's apartment on floor 7 with its balcony. The tower is
 * the kit's `condoTower` with `hollow: true`; this builds the walls, rooms and the lift, and the
 * camera zones that frame them.
 *
 * - Lobby: glass front with automatic doors, a doorman at his desk, mailboxes, a lounge with a
 *   sofa and a big plant, polished stone floor, and the lift's landing doors with a floor
 *   indicator. The camera comes down under the lobby's ceiling and the walls cut away.
 * - The lift: a scripted ride, not a moving physics platform. She steps into the glass cabin and
 *   presses ⬆️ (or ⬇️): the doors close, she is carried (`Player.ride`) while the street drops away
 *   and the floor numbers tick up, a soft ding, and the doors open. Empty, it comes to whichever
 *   floor she is on.
 * - Papa's floor: an entry, an open kitchen and living room with a sofa, a TV and floor-to-ceiling
 *   glass facing south over the viaduct (standing at it turns the view outward and down onto the
 *   trains), a bedroom with Papa's bed and a small one for Momo, a bathroom, and the balcony
 *   through a sliding door. While she is inside, the floors above her fade away so the high
 *   camera sees into the rooms, and the walls in front of it cut away.
 *
 * Everything inside only draws while she is in or near it (zone-driven). Coordinates here are the
 * block's (world) coordinates; `at` is where the kit piece's origin stands.
 */
export function condoInteriors(
  ctx: GameCtx,
  condo: THREE.Group,
  at: { x: number; y: number; z: number },
  opts: CondoOpts,
): { zones: CameraZone[]; spots: DevSpot[]; lift: LiftPort; floor: number } {
  const L = condoLayout({ ...opts, hollow: true });
  const X0 = at.x - L.podiumW / 2;
  const X1 = at.x + L.podiumW / 2;
  const lobby = {
    x0: X0 + 0.3,
    x1: X1 - 0.3,
    z0: at.z + L.lobbyBack,
    z1: at.z - L.arcade,
    y: at.y,
    top: at.y + L.lobbyH,
  };
  const lift = {
    x: at.x + L.lift.x,
    z: at.z + L.lift.z,
    x0: at.x + L.lift.x - L.lift.w / 2,
    x1: at.x + L.lift.x + L.lift.w / 2,
    z0: at.z + L.lift.z - L.lift.d / 2,
    z1: at.z + L.lift.z + L.lift.d / 2,
  };
  const F = at.y + L.papaY;
  /** The pool deck on the podium roof: the lift's middle stop (see `../pool.ts`). */
  const DY = at.y + L.deck.y;
  const tower = {
    x0: at.x + L.towerX0,
    x1: at.x + L.towerX1,
    z1: at.z + L.towerFront,
    z0: at.z + L.towerFront - L.towerD,
  };
  const bal = {
    x0: at.x + L.balcony.x - L.balcony.w / 2,
    x1: at.x + L.balcony.x + L.balcony.w / 2,
    z1: tower.z1 + L.balcony.d,
  };

  const lobbyIn = interiorGroup(ctx);
  const flatIn = interiorGroup(ctx);
  const ind = indicator();
  const lobbyWalls = buildLobby(ctx, lobbyIn, lobby, lift, ind.mat);
  const flatWalls = buildFlat(ctx, flatIn, F, tower, lift, ind.mat);
  const ride = buildLift(ctx, lobby, lift, DY, F, L, ind);
  for (const g of [lobbyIn, flatIn]) bakeInterior(g);

  // The doorman, at his desk facing the door.
  const doorman = shopkeeper(ctx, 36.6, lobby.y, lobby.z0 + 1.55, 0, {
    shirt: "#2c3a5a",
    hat: "cap",
    hatColor: "#2c3a5a",
    skin: "#d9a57e",
    hair: "#1f1a17",
  });
  lobbyIn.add(doorman.root);

  // --- Camera zones ---
  const upper = condo.userData.upper as THREE.Object3D;
  const facade = condo.userData.facade as THREE.Object3D;
  upper.userData.dynamic = true;
  facade.userData.dynamic = true;
  /** Indoors: higher, looking down into the rooms, through walls that cut away. */
  const flatFrame: ZoneFrame = { distance: 5.8, pitch: 0.85, collide: false };
  const flatY = { y0: F - 0.6, y1: F + 3 };
  // The floors above are hidden while she's up here, so in camera mode the flat gets a ceiling of
  // its own (over the balcony too: the balcony above it is gone as well).
  const ceiling = group(ctx.scene);
  const CY = F + FLAT_H + 0.03;
  part(
    ceiling,
    geo.box(tower.x1 - tower.x0, 0.05, tower.z1 - tower.z0),
    plaster(),
    (tower.x0 + tower.x1) / 2,
    CY,
    (tower.z0 + tower.z1) / 2,
  );
  part(
    ceiling,
    geo.box(bal.x1 - bal.x0, 0.05, bal.z1 - tower.z1),
    plaster(),
    (bal.x0 + bal.x1) / 2,
    CY,
    (tower.z1 + bal.z1) / 2,
  );
  const flatRoof = new PhotoRoof(ctx, ceiling, F + FLAT_H);
  const flatShared = { hide: [upper, facade], show: [flatIn], switches: [flatWalls.cut, flatRoof] };
  const zones: CameraZone[] = [
    // On the street in front of the condo: the lobby draws (its front is glass).
    { name: "condo lobby near", x0: 24, x1: 50, y0: -1, y1: 3.5, z0: lobby.z0, z1: 19, show: [lobbyIn] },
    {
      name: "condo lobby",
      x0: lobby.x0,
      x1: lobby.x1,
      z0: lobby.z0,
      z1: lobby.z1,
      y0: lobby.y - 1,
      y1: lobby.y + 4,
      priority: 2,
      // Under the ceiling (5 m): lower and closer than upstairs.
      frame: { distance: 5, pitch: 0.5, collide: false },
      switches: [lobbyWalls.cut],
    },
    {
      // In the cabin, all the way up: the camera stands off to the south-west so the street drops
      // away beside her and the tower rises behind.
      name: "condo lift",
      x0: lift.x0 - 0.05,
      x1: lift.x1 + 0.05,
      z0: lift.z0 - 0.02,
      z1: lift.z1 + 0.05,
      y0: lobby.y - 0.5,
      y1: F + 2.5,
      priority: 4,
      frame: {
        distance: 5,
        pitch: 0.3,
        collide: false,
        look: { yaw: -Math.PI / 4, pitch: 0.24, zoom: 1.35, height: 1.1, after: 0.25 },
      },
      show: [flatIn, lobbyIn],
      // Riding up she sees into Papa's flat through its real windows, and its door isn't blocked.
      hide: [facade],
    },
    {
      name: "papa's flat",
      x0: tower.x0,
      x1: tower.x1,
      z0: tower.z0,
      z1: tower.z1,
      ...flatY,
      priority: 2,
      frame: flatFrame,
      ...flatShared,
    },
    {
      name: "papa's balcony",
      x0: bal.x0,
      x1: bal.x1,
      z0: tower.z1,
      z1: bal.z1,
      ...flatY,
      priority: 2,
      frame: flatFrame,
      ...flatShared,
    },
    {
      // At the big window: turn round to look out and down over the viaduct, the canal and the
      // timber house.
      name: "papa's window",
      x0: 40.9,
      x1: 43.2,
      z0: tower.z1 - 1.1,
      z1: tower.z1,
      ...flatY,
      priority: 3,
      frame: { ...flatFrame, look: { yaw: Math.PI - 0.4, pitch: 0.95, zoom: 0.55, height: 1.6, after: 0.5 } },
    },
  ];

  // She can always get back down: anywhere in the tower or the lift's column where she shouldn't
  // be (she can't get there, but a dev teleport or a physics hiccup could), she's put back.
  const inTower = (p: THREE.Vector3) =>
    p.x > tower.x0 - 0.3 && p.x < tower.x1 + 0.3 && p.z > tower.z0 - 0.3 && p.z < Math.max(bal.z1, lift.z1) + 0.3;
  const spotFlat = new THREE.Vector3(44.2, F, tower.z1 - 1.4);
  const spotLobby = new THREE.Vector3(lift.x, lobby.y, lift.z0 - 1.2);
  ctx.updaters.push(() => {
    const p = ctx.playerPos;
    if (ride.carrying() || !inTower(p)) return;
    // In front of the tower at the pool deck's height is the deck's walkway (it has its own net).
    if (p.z > tower.z1 && p.y > DY - 1 && p.y < DY + 3.5) return;
    if (p.y > 6 && p.y < F - 0.8) ctx.movePlayer?.(spotLobby.x, spotLobby.y, spotLobby.z);
    else if (p.y > F + 3.6 && p.y < at.y + L.top) ctx.movePlayer?.(spotFlat.x, spotFlat.y, spotFlat.z);
  });

  const spots: DevSpot[] = [
    { name: "Lobby", x: 33.5, z: 2.6, y: lobby.y, yaw: Math.PI / 2 },
    { name: "Lift", x: lift.x, z: lift.z, y: lobby.y, yaw: Math.PI },
    { name: "Apartment", x: 40.6, z: -2.2, y: F, yaw: -Math.PI / 2 },
    { name: "Window", x: 42.1, z: tower.z1 - 0.55, y: F, yaw: 0 },
    { name: "Bedroom", x: 39.2, z: -5.6, y: F, yaw: Math.PI },
    { name: "Balcony", x: 38.1, z: tower.z1 + 1.3, y: F + 0.21, yaw: 0 },
  ];
  return { zones, spots, lift: ride, floor: F };
}

type Rect = { x0: number; x1: number; z0: number; z1: number };

/** Papa's flat: floor to ceiling. */
const FLAT_H = 3.2;

/** A group for things that only draw while she's in or near a room (camera zones show it). */
function interiorGroup(ctx: GameCtx) {
  const g = new THREE.Group();
  ctx.scene.add(g);
  return g;
}

/** Merge the room's static parts per material (it stands at the origin), then keep it out of the level's batching. */
function bakeInterior(g: THREE.Group) {
  bakeStatic(g);
  g.userData.dynamic = true;
}

// --- Materials ---
const plaster = () => mat("#f4eee3", { rough: 0.9 });
const cladding = () => grime(mat("#e9dcc1", { rough: 0.6 }), 0.35);
const stone = () => grime(mat("#e2d3b6", { rough: 0.55 }), 0.3);
const white = () => grime(mat("#f6f1e5", { rough: 0.5 }), 0.25);
const brass = () => grime(mat("#c9a24a", { rough: 0.3 }), 0.1);
const bronze = () => grime(mat("#4a3b2c", { rough: 0.4 }), 0.2);
const ink = () => mat("#2a2c31", { rough: 0.45 });
const steel = () => grime(mat("#c4c8ca", { rough: 0.3 }), 0.2);
const cream = () => mat("#fbf6ec", { rough: 0.7 });
const lampShade = () => glows(mat("#fff4d6", { emissive: "#ffe2a8", emissiveIntensity: 0.55 }), 2.4);
let glassMat: THREE.MeshStandardMaterial | null = null;
/** Window glass: clear, a little tint, doesn't write depth (what's behind keeps its outlines). */
export function clearGlass() {
  glassMat ??= Object.assign(
    new THREE.MeshStandardMaterial({ color: "#cfe9e6", roughness: 0.05, transparent: true, opacity: 0.18 }),
    { depthWrite: false },
  );
  return glassMat;
}

/** Light stone tiles, 1.2 m, with faint veins: polished, so a little shiny. */
function polished() {
  return new THREE.MeshStandardMaterial({
    roughness: 0.18,
    map: canvasTexture(
      256,
      256,
      (g, w, h) => {
        g.fillStyle = "#efe6d6";
        g.fillRect(0, 0, w, h);
        g.strokeStyle = "rgba(170,150,120,0.25)";
        g.lineWidth = 1.5;
        for (let i = 0; i < 5; i++) {
          g.beginPath();
          g.moveTo(Math.random() * w, 0);
          g.bezierCurveTo(Math.random() * w, h * 0.3, Math.random() * w, h * 0.7, Math.random() * w, h);
          g.stroke();
        }
        g.fillStyle = "rgba(150,130,100,0.35)";
        g.fillRect(0, 0, w, 2);
        g.fillRect(0, 0, 2, h);
      },
      true,
    ),
  });
}

/** Light oak planks along x, one repeat = 1 m. */
function oak() {
  return new THREE.MeshStandardMaterial({
    roughness: 0.55,
    map: canvasTexture(
      256,
      256,
      (g, w, h) => {
        const tones = ["#d8b88e", "#cfae83", "#dcbf97", "#d3b286"];
        const rows = 6;
        for (let r = 0; r < rows; r++) {
          g.fillStyle = tones[r % tones.length];
          g.fillRect(0, (r * h) / rows, w, h / rows);
          g.fillStyle = "rgba(110,75,40,0.28)";
          g.fillRect(0, (r * h) / rows, w, 2);
          g.fillRect(((r * 0.41) % 1) * w, (r * h) / rows, 2, h / rows);
        }
      },
      true,
    ),
  });
}

/** Small white-grey tiles for the bathroom, one repeat = 0.6 m. */
function bathTile() {
  return new THREE.MeshStandardMaterial({
    roughness: 0.3,
    map: canvasTexture(
      128,
      128,
      (g, w, h) => {
        g.fillStyle = "#c9d3d6";
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 4; j++) {
            g.fillStyle = (i + j) % 2 ? "#e9eef0" : "#dfe6e8";
            g.fillRect((i * w) / 4 + 2, (j * h) / 4 + 2, w / 4 - 4, h / 4 - 4);
          }
      },
      true,
    ),
  });
}

function floor(parent: THREE.Object3D, r: Rect, y: number, m: THREE.Material, tw: number) {
  const mesh = new THREE.Mesh(floorPlane(r.x1 - r.x0, r.z1 - r.z0, tw), m);
  mesh.position.set((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** A box by its corners (x0..x1, y0..y1, z0..z1). */
function slab(
  p: THREE.Object3D,
  m: THREE.Material,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  shadow = true,
) {
  return part(p, geo.box(x1 - x0, y1 - y0, z1 - z0), m, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, { shadow });
}

/** A soft box (cushions, mattresses): a rounded box by its corners. */
function soft(
  p: THREE.Object3D,
  m: THREE.Material,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  r = 0.07,
) {
  return part(p, geo.rbox(x1 - x0, y1 - y0, z1 - z0, r), m, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}

/** A solid box for her to bump into, by its corners. */
function block(ctx: GameCtx, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  return ctx.physics.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2);
}

/** A potted plant with broad leaves, `s` = size. */
export function bigPlant(p: THREE.Object3D, x: number, y: number, z: number, s: number, pot: string = C.terracotta) {
  part(p, lowCyl(0.26 * s, 0.2 * s, 0.5 * s, 8), M.wall(pot), x, y + 0.25 * s, z);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const leaf = new THREE.Mesh(leafGeo(0.95 * s, 0.42 * s), M.leaf([C.leaf, C.leafDark, C.leafLight][i % 3]));
    leaf.matrixAutoUpdate = false;
    leaf.matrix.copy(yx(x, y + 0.45 * s, z, (i / n) * Math.PI * 2 + 0.4, -0.35 - (i % 3) * 0.3));
    leaf.castShadow = true;
    p.add(leaf);
  }
  part(p, blob(0.18 * s), M.leaf(C.leafDark), x, y + 0.75 * s, z);
}

// --- Floor indicator: one canvas for every indicator, redrawn when the floor changes ---
function indicator() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 64;
  const g = c.getContext("2d")!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = glows(
    new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: "#ffffff",
      emissiveIntensity: 0.7,
      roughness: 0.4,
    }),
    0.6,
  );
  let shown = "";
  const set = (floorNo: number, dir: -1 | 0 | 1) => {
    const key = `${floorNo}|${dir}`;
    if (key === shown) return;
    shown = key;
    g.fillStyle = "#15171b";
    g.fillRect(0, 0, 128, 64);
    g.fillStyle = "#ffb347";
    g.font = "900 44px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(floorNo), 82, 34);
    if (dir) {
      g.beginPath();
      const y = dir > 0 ? 14 : 50;
      g.moveTo(34, y);
      g.lineTo(18, 64 - y);
      g.lineTo(50, 64 - y);
      g.closePath();
      g.fill();
    }
    tex.needsUpdate = true;
  };
  set(1, 0);
  return { mat: m, set };
}

/** Plane facing +z (rotate for other ways) showing the indicator. */
function indicatorPanel(p: THREE.Object3D, m: THREE.Material, x: number, y: number, z: number, ry = 0) {
  part(p, geo.box(0.42, 0.24, 0.03), ink(), x - Math.sin(ry) * 0.02, y, z - Math.cos(ry) * 0.02, { ry, shadow: false });
  part(p, new THREE.PlaneGeometry(0.36, 0.18), m, x + Math.sin(ry) * 0.001, y, z + Math.cos(ry) * 0.001, {
    ry,
    shadow: false,
  });
}

// ------------------------------------------------------------------------------------------------
// Lobby
// ------------------------------------------------------------------------------------------------

function buildLobby(
  ctx: GameCtx,
  g: THREE.Group,
  r: Rect & { y: number; top: number },
  lift: Rect & { x: number; z: number },
  indMat: THREE.Material,
) {
  const y = r.y;
  const H = r.top - y;
  const glass = clearGlass();
  const look: WallLook = { wall: stone(), frame: bronze(), glass, skirting: bronze() };
  const walls = new Walls(ctx, ctx.scene, y, look, 0.3);
  const doorX = 32;
  // Glass front, floor to ceiling, with the entrance; the sides.
  const frontA = r.x0 - 0.3;
  const front = walls.add("x", r.z1 - 0.06, frontA, r.x1 + 0.3, {
    h: H,
    t: 0.12,
    out: 1,
    openings: [
      { a: r.x0, b: doorX - 1.05, kind: "glass", head: 4.6 },
      { a: doorX - 1.05, b: doorX + 1.05, kind: "door", head: 2.7 },
      { a: doorX + 1.05, b: r.x1, kind: "glass", head: 4.6 },
    ],
  });
  walls.add("z", r.x0 - 0.15, r.z0, r.z1, { h: H, t: 0.3, out: -1 });
  walls.add("z", r.x1 + 0.15, r.z0, r.z1, { h: H, t: 0.3, out: 1 });
  walls.finish();
  // The floor she walks on (the slab under the podium is lower).
  ctx.physics.box((r.x0 + r.x1) / 2, y - 0.3, (r.z0 + r.z1) / 2, (r.x1 - r.x0) / 2 + 0.3, 0.3, (r.z1 - r.z0) / 2);
  floor(g, r, y + 0.004, polished(), 1.2);

  // Automatic doors: two glass leaves that slide apart when she comes near. They hang in the glass
  // front's own group, so they cut away with it.
  const leaves = [-1, 1].map((s) => {
    const leaf = group(front, doorX - frontA + s * 0.5, 0, -0.06);
    part(leaf, geo.box(1.0, 2.6, 0.02), glass, 0, 1.32, 0, { shadow: false });
    part(leaf, geo.box(1.04, 0.06, 0.05), bronze(), 0, 2.62, 0, { shadow: false });
    part(leaf, geo.box(1.04, 0.06, 0.05), bronze(), 0, 0.05, 0, { shadow: false });
    part(leaf, geo.box(0.05, 2.6, 0.05), bronze(), s * -0.5, 1.32, 0, { shadow: false });
    part(leaf, geo.box(0.04, 0.5, 0.06), brass(), s * -0.42, 1.1, 0.03, { shadow: false });
    return leaf;
  });
  walls.cut.touch(front);
  let open = 0;
  let wasNear = false;
  ctx.updaters.push((dt) => {
    const near = ctx.company.some((p) => Math.hypot(p.x - doorX, p.z - r.z1) < 2.6 && p.y < y + 2);
    if (near !== wasNear) ctx.sfx.noise(0.5, { vol: 0.035, freq: 900, q: 0.6, filter: "lowpass" });
    wasNear = near;
    open = THREE.MathUtils.clamp(open + (near ? dt : -dt) * 2.2, 0, 1);
    const k = open * open * (3 - 2 * open);
    leaves.forEach((leaf, i) => (leaf.position.x = doorX - frontA + (i ? 1 : -1) * (0.5 + k * 0.95)));
  });
  // A mat outside the door.
  slab(g, mat("#3b3330", { rough: 1 }), doorX - 1, doorX + 1, y, y + 0.012, r.z1 + 0.15, r.z1 + 1.3, false);

  // Ceiling lights.
  for (const x of [30.5, 34.5, 38.5, 42.5])
    for (const z of [r.z0 + 2, r.z1 - 1.6])
      part(g, lowCyl(0.32, 0.32, 0.04, 12), lampShade(), x, r.top - 0.03, z, { shadow: false });

  // Back wall: teak slats behind the desk, a brass disc, warm lights washing down.
  const back = r.z0 + 0.02;
  for (let i = 0; i < 28; i++)
    slab(g, M.teak(), 34.2 + i * 0.16, 34.28 + i * 0.16, y + 0.2, y + 4.2, back, back + 0.07, false);
  part(g, lowCyl(0.45, 0.45, 0.04, 16), brass(), 36.4, y + 3.1, back + 0.12, { rx: Math.PI / 2, shadow: false });
  part(g, lowCyl(0.3, 0.3, 0.05, 16), bronze(), 36.4, y + 3.1, back + 0.13, { rx: Math.PI / 2, shadow: false });

  // Doorman's desk: stone front with a brass band, a dark top, a little lamp and a bell.
  const dz = r.z0 + 2.2;
  slab(g, stone(), 35.2, 38.0, y, y + 1.0, dz - 0.35, dz + 0.35);
  slab(g, brass(), 35.18, 38.02, y + 0.78, y + 0.86, dz + 0.33, dz + 0.37, false);
  slab(g, ink(), 35.1, 38.1, y + 1.0, y + 1.06, dz - 0.42, dz + 0.42);
  part(g, lowCyl(0.05, 0.08, 0.04, 8), brass(), 37.6, y + 1.08, dz + 0.15);
  part(g, blob(0.03), brass(), 37.6, y + 1.12, dz + 0.15);
  part(g, lowCyl(0.03, 0.03, 0.3, 6), bronze(), 35.5, y + 1.21, dz - 0.15);
  part(g, lowCyl(0.12, 0.16, 0.14, 10), lampShade(), 35.5, y + 1.4, dz - 0.15, { shadow: false });
  block(ctx, 35.1, 38.1, y, y + 1.06, dz - 0.42, dz + 0.42);
  press(ctx, new THREE.Vector3(37.4, y, dz + 0.9), "🛎️", t("act.ring"), () => {
    ctx.sfx.tone(1568, 0.9, { type: "sine", vol: 0.09 });
    ctx.sfx.tone(3136, 0.5, { vol: 0.02 });
  });

  // Mailboxes on the west wall: a bronze cabinet with rows of brass doors.
  const mx = r.x0;
  slab(g, bronze(), mx, mx + 0.32, y + 0.35, y + 2.0, r.z0 + 0.4, r.z0 + 2.4);
  for (let row = 0; row < 5; row++)
    for (let col = 0; col < 6; col++) {
      const zz = r.z0 + 0.58 + col * 0.31;
      const yy = y + 0.55 + row * 0.3;
      slab(g, brass(), mx + 0.32, mx + 0.335, yy - 0.12, yy + 0.12, zz - 0.13, zz + 0.13, false);
      slab(g, ink(), mx + 0.335, mx + 0.345, yy + 0.05, yy + 0.07, zz - 0.06, zz + 0.06, false);
    }
  block(ctx, mx, mx + 0.34, y, y + 2.0, r.z0 + 0.4, r.z0 + 2.4);

  // Lounge by the glass: a teal sofa against the west wall, an armchair, a low table on a rug, a big plant.
  const teal = M.cloth(C.teal);
  const sz0 = 1.5;
  const sz1 = 3.5;
  slab(g, mat("#d8c4a0", { rough: 1 }), r.x0 + 0.2, 31.2, y, y + 0.015, sz0 - 0.2, sz1 + 0.2, false);
  soft(g, teal, r.x0 + 0.05, r.x0 + 0.85, y + 0.12, y + 0.45, sz0, sz1);
  soft(g, teal, r.x0 + 0.05, r.x0 + 0.3, y + 0.4, y + 0.95, sz0, sz1);
  for (const z of [sz0, sz1]) soft(g, teal, r.x0 + 0.05, r.x0 + 0.85, y + 0.12, y + 0.65, z - 0.12, z + 0.12, 0.05);
  for (const [z, c] of [
    [sz0 + 0.5, C.marigold],
    [sz1 - 0.5, C.stoolPink],
  ] as const)
    soft(g, M.cloth(c), r.x0 + 0.3, r.x0 + 0.48, y + 0.45, y + 0.8, z - 0.22, z + 0.22, 0.06);
  block(ctx, r.x0, r.x0 + 0.85, y, y + 0.95, sz0 - 0.12, sz1 + 0.12);
  press(ctx, new THREE.Vector3(r.x0 + 1.05, y, (sz0 + sz1) / 2), "🛋️", t("act.sit"), () =>
    ctx.sitPlayer?.(new THREE.Vector3(r.x0 + 0.5, y + 0.45 + 0.43, (sz0 + sz1) / 2), Math.PI / 2),
  );
  // Low table and armchair.
  const tx = 29.95;
  const tz = (sz0 + sz1) / 2;
  slab(g, M.teakDark(), tx - 0.5, tx + 0.5, y + 0.36, y + 0.42, tz - 0.3, tz + 0.3);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      slab(
        g,
        bronze(),
        tx + sx * 0.44 - 0.02,
        tx + sx * 0.44 + 0.02,
        y,
        y + 0.36,
        tz + sz * 0.25 - 0.02,
        tz + sz * 0.25 + 0.02,
        false,
      );
  part(g, bowlish(), brass(), tx + 0.1, y + 0.47, tz);
  block(ctx, tx - 0.5, tx + 0.5, y, y + 0.42, tz - 0.3, tz + 0.3);
  const ax = 31.0;
  soft(g, M.cloth(C.marigold), ax - 0.4, ax + 0.4, y + 0.12, y + 0.45, tz - 0.4, tz + 0.4);
  soft(g, M.cloth(C.marigold), ax + 0.1, ax + 0.4, y + 0.4, y + 0.95, tz - 0.4, tz + 0.4);
  block(ctx, ax - 0.4, ax + 0.4, y, y + 0.95, tz - 0.4, tz + 0.4);
  bigPlant(g, r.x0 + 0.5, y, r.z1 - 0.55, 1.7, "#4a3b2c");
  block(ctx, r.x0 + 0.1, r.x0 + 0.9, y, y + 1.2, r.z1 - 0.95, r.z1 - 0.15);
  bigPlant(g, 42.7, y, r.z0 + 0.6, 1.5, "#4a3b2c");
  block(ctx, 42.3, 43.1, y, y + 1.2, r.z0 + 0.2, r.z0 + 1.0);
  bigPlant(g, 39.2, y, r.z1 - 0.6, 1.3, "#4a3b2c");
  block(ctx, 38.85, 39.55, y, y + 1.0, r.z1 - 0.95, r.z1 - 0.25);

  // The lift at the lobby: glass round the shaft, landing doors with a bronze frame and the floor
  // indicator above them.
  shaftAt(ctx, g, lift, y, Math.min(H, 4.9), indMat, true);
  return walls;
}

function bowlish() {
  return lowCyl(0.16, 0.08, 0.1, 10);
}

/**
 * The shaft around the cabin at one landing: glass on three sides (solid to her), the frame round
 * the landing doors and an indicator over them. `full` = glass to the ceiling (the lobby).
 */
function shaftAt(
  ctx: GameCtx,
  g: THREE.Object3D,
  lift: Rect & { x: number; z: number },
  y: number,
  h: number,
  indMat: THREE.Material,
  full: boolean,
) {
  const glass = clearGlass();
  const gx0 = lift.x0 - 0.08;
  const gx1 = lift.x1 + 0.08;
  const gz1 = lift.z1 + 0.08;
  if (full) {
    for (const x of [gx0, gx1]) slab(g, glass, x - 0.01, x + 0.01, y, y + h, lift.z0, gz1, false);
    slab(g, glass, gx0, gx1, y, y + h, gz1 - 0.01, gz1 + 0.01, false);
    slab(g, glass, gx0, gx1, y + 2.45, y + h, lift.z0 - 0.07, lift.z0 - 0.05, false);
  }
  for (const x of [gx0, gx1]) block(ctx, x - 0.05, x + 0.05, y, y + 2.6, lift.z0 - 0.1, gz1);
  block(ctx, gx0, gx1, y, y + 2.6, gz1 - 0.05, gz1 + 0.05);
  // Landing door frame (the doors themselves move, see `buildLift`).
  const fz = lift.z0 - 0.06;
  slab(g, bronze(), gx0 - 0.04, lift.x0 + 0.38, y, y + 2.45, fz - 0.03, fz + 0.03, false);
  slab(g, bronze(), lift.x1 - 0.38, gx1 + 0.04, y, y + 2.45, fz - 0.03, fz + 0.03, false);
  slab(g, bronze(), gx0 - 0.04, gx1 + 0.04, y + 2.3, y + 2.45, fz - 0.035, fz + 0.035, false);
  indicatorPanel(g, indMat, lift.x, y + 2.68, fz - 0.06, Math.PI);
  slab(g, brass(), lift.x1 - 0.36, lift.x1 - 0.3, y + 1.0, y + 1.3, fz - 0.06, fz - 0.03, false);
}

// ------------------------------------------------------------------------------------------------
// The glass lift
// ------------------------------------------------------------------------------------------------

function buildLift(
  ctx: GameCtx,
  lobby: Rect & { y: number },
  lift: Rect & { x: number; z: number },
  DY: number,
  F: number,
  L: ReturnType<typeof condoLayout>,
  ind: ReturnType<typeof indicator>,
): LiftPort {
  /**
   * The stops: the lobby, the pool deck and Papa's floor. The cabin's doors face the tower (north)
   * at the lobby and on Papa's floor; at the pool deck the tower is solid, so it opens on its west
   * side instead, onto the walkway in front of the tower.
   */
  const stops: { y: number; side: "n" | "w"; icon: string; name: MsgKey; color: string }[] = [
    { y: lobby.y, side: "n", icon: "🏠", name: "lift.lobby", color: "#c9a24a" },
    { y: DY, side: "w", icon: "🏊", name: "lift.pool", color: "#3fb6c4" },
    { y: F, side: "n", icon: "👨", name: "lift.papa", color: "#e8902c" },
  ];
  const glass = clearGlass();
  const w = lift.x1 - lift.x0;
  const d = lift.z1 - lift.z0;
  const cab = group(ctx.scene, lift.x, stops[0].y, lift.z);
  cab.userData.dynamic = true;
  // Floor, roof with a light panel, glass on the street side, bronze corner posts, a handrail.
  part(cab, geo.box(w, 0.14, d), stone(), 0, -0.07, 0);
  part(cab, geo.box(w, 0.04, d), polishedCabin(), 0, 0.005, 0, { shadow: false });
  // A glass roof in a white frame (the camera looks in from above), with a ring of light under it.
  part(cab, geo.box(w - 0.2, 0.02, d - 0.2), glass, 0, 2.55, 0, { shadow: false });
  for (const s of [-1, 1]) {
    part(cab, geo.box(w + 0.04, 0.12, 0.12), white(), 0, 2.53, (s * (d - 0.08)) / 2);
    part(cab, geo.box(0.12, 0.12, d + 0.04), white(), (s * (w - 0.08)) / 2, 2.53, 0);
    part(cab, geo.box(w - 0.3, 0.02, 0.06), lampShade(), 0, 2.46, (s * (d - 0.3)) / 2, { shadow: false });
  }
  part(cab, geo.box(0.02, 2.38, d - 0.08), glass, w / 2 - 0.03, 1.25, 0, { shadow: false });
  part(cab, geo.box(w - 0.08, 2.38, 0.02), glass, 0, 1.25, d / 2 - 0.03, { shadow: false });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      part(cab, geo.box(0.06, 2.5, 0.06), bronze(), (sx * (w - 0.06)) / 2, 1.25, (sz * (d - 0.06)) / 2);
  part(cab, geo.box(w - 0.1, 0.04, 0.04), brass(), 0, 0.92, d / 2 - 0.1, { shadow: false });
  part(cab, geo.box(0.04, 0.04, d - 0.2), brass(), (w - 0.2) / 2, 0.92, 0, { shadow: false });
  // The button panel on the east wall: the three picture buttons, as on the screen.
  part(cab, geo.box(0.03, 0.62, 0.26), ink(), w / 2 - 0.06, 1.25, -0.15, { shadow: false });
  part(cab, new THREE.PlaneGeometry(0.22, 0.58), buttonPanel(stops.map((s) => s.icon)), w / 2 - 0.078, 1.25, -0.15, {
    ry: -Math.PI / 2,
    shadow: false,
  });
  // Door sides: fixed jambs and a head on the north side (indicator facing in) and on the west side.
  const opening = 1.1;
  const jamb = (w - opening) / 2;
  for (const s of [-1, 1])
    part(cab, geo.box(jamb, 2.38, 0.04), bronze(), s * (opening / 2 + jamb / 2), 1.25, -d / 2 + 0.03, {
      shadow: false,
    });
  part(cab, geo.box(w, 0.14, 0.05), bronze(), 0, 2.4, -d / 2 + 0.03, { shadow: false });
  indicatorPanel(cab, ind.mat, 0, 2.18, -d / 2 + 0.07);
  const jambW = (d - opening) / 2;
  for (const s of [-1, 1])
    part(cab, geo.box(0.04, 2.38, jambW), bronze(), -w / 2 + 0.03, 1.25, s * (opening / 2 + jambW / 2), {
      shadow: false,
    });
  part(cab, geo.box(0.05, 0.14, d), bronze(), -w / 2 + 0.03, 2.4, 0, { shadow: false });
  // The doors: two leaves on each door side of the cabin, and a pair at each landing, all moving together.
  const leaf = (p: THREE.Object3D, x: number, z: number) => {
    const lf = group(p, x, 0, z);
    lf.userData.dynamic = true;
    part(lf, geo.box(opening / 2 + 0.02, 2.28, 0.02), glass, 0, 1.18, 0, { shadow: false });
    part(lf, geo.box(opening / 2 + 0.04, 0.05, 0.035), bronze(), 0, 2.3, 0, { shadow: false });
    part(lf, geo.box(opening / 2 + 0.04, 0.05, 0.035), bronze(), 0, 0.04, 0, { shadow: false });
    part(lf, geo.box(0.035, 2.28, 0.035), bronze(), 0, 1.18, 0, { shadow: false });
    return lf;
  };
  /** A pair of leaves in a group turned to face its side (leaves slide along the group's x). */
  const pair = (p: THREE.Object3D, x: number, y: number, z: number, side: "n" | "w") => {
    const pg = group(p, x, y, z, side === "w" ? Math.PI / 2 : 0);
    pg.userData.dynamic = true;
    return [leaf(pg, -opening / 4, 0), leaf(pg, opening / 4, 0)];
  };
  const cabLeaves = { n: pair(cab, 0, 0, -d / 2 + 0.06, "n"), w: pair(cab, -w / 2 + 0.06, 0, 0, "w") };
  const landing = stops.map((st) => {
    const lv =
      st.side === "n"
        ? pair(ctx.scene, lift.x, st.y, lift.z0 - 0.06, "n")
        : pair(ctx.scene, lift.x0 - 0.06, st.y, lift.z, "w");
    // Closed, they block the way into the shaft.
    const col =
      st.side === "n"
        ? ctx.physics.box(lift.x, st.y + 1.2, lift.z0 - 0.06, w / 2, 1.2, 0.05)
        : ctx.physics.box(lift.x0 - 0.06, st.y + 1.2, lift.z, 0.05, 1.2, d / 2);
    return { leaves: lv, col };
  });
  // The floor 7 landing: the shaft walls, a floor in the shaft and its frame.
  ctx.physics.box(lift.x, F - 0.15, (lift.z0 + lift.z1) / 2 - 0.1, w / 2 + 0.1, 0.15, d / 2 + 0.2);
  deckLanding(ctx, lift, DY, ind.mat);

  // --- The ride ---
  type State = "idle" | "closing" | "moving" | "opening";
  let state: State = "idle";
  let at = 0; // stop the cabin is at (or leaving)
  let to = 0;
  let y = stops[0].y;
  let door = 1;
  let time = 0;
  let T = 8.5;
  let rider = false;
  let picking = false;
  const offset = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const floorOf = (yy: number) => {
    const h = yy - lobby.y;
    if (h < L.lobbyH - 0.6) return 1;
    if (h < L.podiumH - 0.6) return 2;
    return 3 + Math.floor((h - L.podiumH + 0.6) / L.floorH);
  };
  let lastFloor = 1;
  const inCab = (p: THREE.Vector3) =>
    Math.abs(p.x - lift.x) < w / 2 - 0.15 && Math.abs(p.z - lift.z) < d / 2 - 0.12 && Math.abs(p.y - y) < 0.6;
  const go = (target: number, withHer: boolean) => {
    if (state !== "idle" || target === at) return;
    to = target;
    rider = withHer;
    state = "closing";
    time = 0;
    // Longer rides take longer, but never drag: about 5 s to the pool, 8.5 s to Papa's floor.
    T = 3 + Math.abs(stops[to].y - stops[at].y) * 0.25;
    if (withHer) {
      const p = ctx.playerPos;
      offset.set(THREE.MathUtils.clamp(p.x - lift.x, -0.5, 0.5), 0, THREE.MathUtils.clamp(p.z - lift.z, -0.4, 0.45));
      ctx.sfx.tone(784, 0.18, { type: "triangle", vol: 0.06 });
    }
    ctx.sfx.noise(0.8, { vol: 0.03, freq: 700, q: 0.7, filter: "lowpass" });
  };
  const carry = () => {
    if (!rider) return;
    pos.set(lift.x + offset.x, y, lift.z + offset.z);
    ctx.player?.().ride(pos);
  };

  const port: LiftPort = {
    x: lift.x,
    z: lift.z,
    guided: false,
    carrying: () => rider,
    at: (i) => state === "idle" && at === i && door > 0.98,
    hasHer: () => inCab(ctx.playerPos),
    take: (i) => go(i, true),
  };

  // In the cabin: one button that opens three big picture buttons, one per stop (this one marked).
  ctx.interactables.push({
    onUse: { bread: null, tomato: null, squirtGun: null, snowball: null, thing: null },
    pos: () => pos.set(lift.x, y, lift.z),
    radius: 0.95,
    icon: "🛗",
    get label() {
      return t("act.lift");
    },
    enabled: () => state === "idle" && !picking && !port.guided && door > 0.98 && inCab(ctx.playerPos),
    act: () => {
      picking = true;
      void ctx.hud
        .pickWorld(
          stops.map((s, i) => ({ id: String(i), name: t(s.name), icon: s.icon, color: s.color, here: i === at })),
        )
        .then((id) => {
          picking = false;
          if (id !== null && inCab(ctx.playerPos)) go(Number(id), true);
        });
    },
  });

  ctx.updaters.push((dt) => {
    const p = ctx.playerPos;
    // Empty and idle: come to the floor she's on.
    if (state === "idle" && !inCab(p)) {
      const onLobby = p.y < lobby.y + 3 && p.x > lobby.x0 && p.x < lobby.x1 && p.z > lobby.z0 && p.z < lobby.z1;
      const onDeck =
        Math.abs(p.y - DY) < 1.5 && p.x > lift.x - 18 && p.x < lift.x1 + 1 && p.z > lift.z0 - 12 && p.z < lift.z1 + 4;
      const upstairs = Math.abs(p.y - F) < 2 && p.z < lift.z1 + 2 && p.z > lift.z0 - 12 && p.x > lift.x0 - 12;
      const want = onLobby ? 0 : onDeck ? 1 : upstairs ? 2 : at;
      if (want !== at) go(want, false);
    }
    time += dt;
    if (state === "closing") {
      door = Math.max(0, door - dt / 0.9);
      if (door === 0) {
        state = "moving";
        time = 0;
        if (rider) ctx.sfx.noise(T, { vol: 0.018, freq: 160, q: 0.5, filter: "lowpass", attack: 0.8, loop: true });
      }
    } else if (state === "moving") {
      const k = Math.min(1, time / T);
      const e = 0.5 - 0.5 * Math.cos(Math.PI * k);
      y = stops[at].y + (stops[to].y - stops[at].y) * e;
      if (k >= 1) {
        at = to;
        state = "opening";
        // Ding!
        ctx.sfx.tone(1047, 1.1, { type: "triangle", vol: rider ? 0.1 : 0.04 });
        ctx.sfx.tone(2093, 0.6, { vol: rider ? 0.025 : 0.01 });
        ctx.sfx.noise(0.8, { vol: 0.03, freq: 700, q: 0.7, filter: "lowpass", delay: 0.3 });
      }
    } else if (state === "opening") {
      door = Math.min(1, door + dt / 0.9);
      if (door === 1) {
        state = "idle";
        if (rider) ctx.player?.().ride(null);
        rider = false;
      }
    }
    cab.position.y = y;
    carry();
    // Floor numbers tick as it passes each floor (a soft tick while she rides).
    const f = floorOf(y);
    if (f !== lastFloor) {
      lastFloor = f;
      if (rider) ctx.sfx.tone(1320, 0.06, { vol: 0.025 });
    }
    ind.set(f, state === "moving" ? (to > at ? 1 : -1) : 0);
    // Doors: the cabin's on this stop's side, and the landing's where the cabin is.
    const k = door * door * (3 - 2 * door);
    const shift = opening / 4 + k * (opening / 2 - 0.02);
    const side = stops[at].side;
    for (const sd of ["n", "w"] as const) {
      const s = sd === side && state !== "moving" ? shift : opening / 4;
      cabLeaves[sd][0].position.x = -s;
      cabLeaves[sd][1].position.x = s;
    }
    landing.forEach((l, i) => {
      const here = i === at && state !== "moving";
      const s = here ? shift : opening / 4;
      l.leaves[0].position.x = -s;
      l.leaves[1].position.x = s;
      l.col.setEnabled(!(here && door > 0.6));
    });
  });

  return port;
}

/**
 * The lift's stop at the pool deck: the cabin rides up through a hole in the podium roof here. Glass
 * round the shaft on the street side and the east (solid to her, and tall enough that she can't
 * jump over), a wall against the tower's face, and a bronze frame with the indicator round the
 * landing doors on the west side, facing the walkway.
 */
function deckLanding(ctx: GameCtx, lift: Rect & { x: number; z: number }, y: number, indMat: THREE.Material) {
  const g = ctx.scene;
  const glass = clearGlass();
  const gx0 = lift.x0 - 0.08;
  const gx1 = lift.x1 + 0.08;
  const gz0 = lift.z0 - 0.08;
  const gz1 = lift.z1 + 0.08;
  const h = 3.2;
  slab(g, glass, gx1 - 0.01, gx1 + 0.01, y, y + h, gz0, gz1, false);
  slab(g, glass, gx0, gx1, y, y + h, gz1 - 0.01, gz1 + 0.01, false);
  for (const [x, z] of [
    [gx1, gz1],
    [gx0, gz1],
  ])
    slab(g, bronze(), x - 0.04, x + 0.04, y, y + h, z - 0.04, z + 0.04);
  // Out here the follow camera swings round her freely, so the shaft's walls are on a kinematic
  // body: they stop her, but the camera's ray (and her ledge probes) pass through.
  const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  const wall = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    ctx.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation(
        (x0 + x1) / 2,
        (y0 + y1) / 2,
        (z0 + z1) / 2,
      ),
      body,
    );
  wall(gx1 - 0.05, gx1 + 0.05, y, y + h, gz0 - 0.2, gz1);
  wall(gx0, gx1, y, y + h, gz1 - 0.05, gz1 + 0.05);
  wall(gx0 - 0.1, gx1, y, y + h, gz0 - 0.2, gz0);
  // Landing door frame on the west (the doors themselves move, see `buildLift`).
  const fx = lift.x0 - 0.06;
  slab(g, bronze(), fx - 0.03, fx + 0.03, y, y + 2.45, gz0, lift.z - 0.55);
  slab(g, bronze(), fx - 0.03, fx + 0.03, y, y + 2.45, lift.z + 0.55, gz1);
  slab(g, bronze(), fx - 0.035, fx + 0.035, y + 2.3, y + h, gz0, gz1);
  slab(g, glass, fx - 0.01, fx + 0.01, y + 2.45, y + h, gz0, gz1, false);
  wall(fx - 0.05, fx + 0.05, y + 2.4, y + h, gz0, gz1);
  indicatorPanel(g, indMat, fx - 0.06, y + 2.68, lift.z, -Math.PI / 2);
  slab(g, brass(), fx - 0.06, fx - 0.03, y + 1.0, y + 1.3, lift.z + 0.6, lift.z + 0.66, false);
}

let panelMat: THREE.MeshStandardMaterial | null = null;
/** The cabin's button panel: three round lit buttons with a picture each, top to bottom. */
function buttonPanel(icons: string[]) {
  panelMat ??= glows(
    new THREE.MeshStandardMaterial({
      roughness: 0.4,
      emissive: "#ffffff",
      emissiveIntensity: 0.35,
      map: canvasTexture(96, 256, (g, w, h) => {
        g.fillStyle = "#2a2c31";
        g.fillRect(0, 0, w, h);
        [...icons].reverse().forEach((icon, i) => {
          const cy = h * (0.2 + i * 0.3);
          g.fillStyle = "#c9a24a";
          g.beginPath();
          g.arc(w / 2, cy, 36, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = "#fff8e6";
          g.beginPath();
          g.arc(w / 2, cy, 31, 0, Math.PI * 2);
          g.fill();
          g.font = `40px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(icon, w / 2, cy + 2);
        });
      }),
    }),
    0.4,
  );
  panelMat.emissiveMap = panelMat.map;
  return panelMat;
}

function polishedCabin() {
  return mat("#efe6d6", { rough: 0.2 });
}

// ------------------------------------------------------------------------------------------------
// Papa's floor
// ------------------------------------------------------------------------------------------------

function buildFlat(
  ctx: GameCtx,
  g: THREE.Group,
  F: number,
  tw: Rect,
  lift: Rect & { x: number; z: number },
  indMat: THREE.Material,
) {
  const glass = clearGlass();
  const look: WallLook = { wall: plaster(), outside: cladding(), frame: white(), glass, skirting: white() };
  const walls = new Walls(ctx, ctx.scene, F, look, 0.25);
  const H = FLAT_H;
  const T = 0.25;
  const zS = tw.z1 - T / 2;
  const zN = tw.z0 + T / 2;
  const xW = tw.x0 + T / 2;
  const xE = tw.x1 - T / 2;
  // Inside faces.
  const r = { x0: tw.x0 + T, x1: tw.x1 - T, z0: tw.z0 + T, z1: tw.z1 - T };
  const doorA = 37.6;
  const doorB = 39.2;
  // Street face: floor-to-ceiling glass over the viaduct, the sliding door to the balcony, the lift.
  walls.add("x", zS, tw.x0, tw.x1, {
    h: H,
    t: T,
    out: 1,
    openings: [
      { a: tw.x0 + 0.4, b: doorA, kind: "glass" },
      { a: doorA, b: doorB, kind: "door", head: 2.45 },
      { a: doorB, b: 43.2, kind: "glass" },
      { a: lift.x0, b: lift.x1, kind: "door", head: 2.45 },
    ],
  });
  walls.add("z", xE, tw.z0, tw.z1, {
    h: H,
    t: T,
    out: 1,
    openings: [
      { a: -4.3, b: -1.9, kind: "window", sill: 1.0, head: 2.3 },
      { a: -8.1, b: -6.7, kind: "window", sill: 1.4, head: 2.2 },
    ],
  });
  walls.add("x", zN, tw.x0, tw.x1, {
    h: H,
    t: T,
    out: -1,
    openings: [
      { a: 36.9, b: 40.8, kind: "window", sill: 0.6, head: 2.45 },
      { a: 42.8, b: 44.4, kind: "window", sill: 1.4, head: 2.2 },
    ],
  });
  walls.add("z", xW, tw.z0, tw.z1, {
    h: H,
    t: T,
    out: -1,
    openings: [{ a: -8.1, b: -5.6, kind: "window", sill: 0.6, head: 2.45 }],
  });
  // Inside: living | bedroom and bathroom, bedroom | bathroom.
  const zA = -4.6;
  const xB = 41.85;
  const partition = walls.add("x", zA, r.x0, r.x1, {
    h: 2.9,
    t: 0.12,
    openings: [
      { a: 39.4, b: 40.4, kind: "door", head: 2.1 },
      { a: 43.5, b: 44.4, kind: "door", head: 2.1 },
    ],
  });
  walls.add("z", xB, r.z0, zA, { h: 2.9, t: 0.12 });
  walls.finish();

  // The balcony's sliding door, slid open behind the glass beside it.
  const dg = walls.glass;
  slab(dg, glass, doorA - 0.85, doorA + 0.05, F + 0.02, F + 2.43, zS - 0.09, zS - 0.07, false);
  slab(dg, white(), doorA - 0.86, doorA + 0.06, F + 2.39, F + 2.45, zS - 0.1, zS - 0.06, false);
  slab(dg, white(), doorA + 0.02, doorA + 0.06, F, F + 2.45, zS - 0.1, zS - 0.06, false);
  slab(dg, white(), doorA - 0.86, doorA - 0.82, F, F + 2.45, zS - 0.1, zS - 0.06, false);
  // Sill out to the balcony (a little step up).
  slab(g, white(), doorA, doorB, F, F + 0.1, zS - 0.13, zS + 0.14);
  // The lift landing on this floor: its doors' frame and the indicator on the inside.
  const fz = lift.z0 - 0.06;
  shaftAt(ctx, g, lift, F, 2.6, indMat, false);
  indicatorPanel(g, indMat, lift.x, F + 2.62, r.z1 - 0.02, Math.PI);
  slab(g, white(), lift.x0 - 0.05, lift.x1 + 0.05, F, F + 0.03, r.z1, fz + 0.04, false);

  // --- Floors ---
  const wood = oak();
  floor(g, { x0: r.x0, x1: r.x1, z0: zA, z1: r.z1 }, F + 0.004, wood, 1.1);
  floor(g, { x0: r.x0, x1: xB, z0: r.z0, z1: zA }, F + 0.004, wood, 1.1);
  floor(g, { x0: xB, x1: r.x1, z0: r.z0, z1: zA }, F + 0.006, bathTile(), 0.6);

  // --- Entry: a mat, a shoe cabinet and hooks ---
  slab(g, mat("#8a7f72", { rough: 1 }), 43.7, 45.4, F, F + 0.015, r.z1 - 1.2, r.z1 - 0.1, false);
  slab(g, M.teakLight(), r.x1 - 0.38, r.x1, F, F + 0.95, r.z1 - 2.1, r.z1 - 0.6);
  slab(g, white(), r.x1 - 0.4, r.x1, F + 0.95, F + 0.99, r.z1 - 2.12, r.z1 - 0.58);
  for (const [z, c] of [
    [r.z1 - 1.0, C.stoolPink],
    [r.z1 - 1.3, C.tukBlue],
  ] as const)
    slab(g, M.plastic(c), r.x1 - 0.32, r.x1 - 0.12, F + 0.99, F + 1.07, z - 0.08, z + 0.08, false);
  block(ctx, r.x1 - 0.4, r.x1, F, F + 1.0, r.z1 - 2.12, r.z1 - 0.58);

  // --- Kitchen: a counter along the east wall with sink and hob, a fridge, an island with stools ---
  const kz0 = -1.9;
  const kz1 = -4.45;
  slab(g, white(), r.x1 - 0.62, r.x1, F, F + 0.88, kz1 + 0.7, kz0);
  slab(g, ink(), r.x1 - 0.66, r.x1, F + 0.88, F + 0.93, kz1 + 0.7, kz0);
  slab(g, steel(), r.x1 - 0.5, r.x1 - 0.12, F + 0.9, F + 0.935, -2.5, -2.0, false);
  part(g, lowCyl(0.02, 0.02, 0.3, 6), steel(), r.x1 - 0.1, F + 1.07, -2.25, { shadow: false });
  slab(g, mat("#16171a", { rough: 0.2 }), r.x1 - 0.55, r.x1 - 0.1, F + 0.93, F + 0.94, -3.4, -2.8, false);
  part(g, lowCyl(0.16, 0.14, 0.14, 10), steel(), r.x1 - 0.33, F + 1.01, -3.1);
  // Upper cabinets (between the window's sides) and a range hood.
  slab(g, white(), r.x1 - 0.36, r.x1, F + 2.3, F + 2.9, kz1 + 0.7, kz0);
  slab(g, steel(), r.x1 - 0.5, r.x1, F + 1.85, F + 2.3, -3.4, -2.8);
  slab(g, steel(), r.x1 - 0.7, r.x1, F, F + 1.85, kz1, kz1 + 0.68);
  slab(g, ink(), r.x1 - 0.71, r.x1 - 0.7, F + 1.1, F + 1.12, kz1 + 0.08, kz1 + 0.6, false);
  block(ctx, r.x1 - 0.7, r.x1, F, F + 1.9, kz1, kz0);
  press(ctx, new THREE.Vector3(r.x1 - 1.0, F, kz1 + 0.34), "🧊", t("home.fridge"), () => {
    ctx.sfx.noise(0.3, { vol: 0.05, freq: 300, filter: "lowpass" });
    ctx.sfx.tone(220, 0.08, { type: "triangle", vol: 0.05, delay: 0.25 });
  });
  // Island with two stools, pendant lamps above.
  const ix0 = 43.0;
  const ix1 = 43.85;
  const iz0 = -3.9;
  const iz1 = -2.1;
  slab(g, white(), ix0, ix1, F, F + 0.88, iz0, iz1);
  slab(g, ink(), ix0 - 0.12, ix1 + 0.04, F + 0.88, F + 0.93, iz0 - 0.04, iz1 + 0.04);
  part(g, bowlish(), M.wall(C.potBlue), (ix0 + ix1) / 2, F + 0.98, (iz0 + iz1) / 2);
  for (const [i, c] of [C.marigold, C.leafLight, C.btsRed].entries())
    part(g, blob(0.055), M.plastic(c), (ix0 + ix1) / 2 + (i - 1) * 0.06, F + 1.04, (iz0 + iz1) / 2 + (i % 2) * 0.05);
  block(ctx, ix0 - 0.12, ix1 + 0.04, F, F + 0.93, iz0 - 0.04, iz1 + 0.04);
  for (const z of [-3.4, -2.6]) {
    part(g, lowCyl(0.18, 0.18, 0.06, 10), M.teak(), ix0 - 0.38, F + 0.7, z);
    part(g, lowCyl(0.025, 0.025, 0.68, 5), bronze(), ix0 - 0.38, F + 0.34, z);
    part(g, lowCyl(0.16, 0.16, 0.02, 10), bronze(), ix0 - 0.38, F + 0.01, z);
    block(ctx, ix0 - 0.56, ix0 - 0.2, F, F + 0.73, z - 0.18, z + 0.18);
  }
  for (const z of [-3.4, -2.6]) {
    part(g, lowCyl(0.005, 0.005, 0.9, 3), ink(), (ix0 + ix1) / 2, F + 2.75, z, { shadow: false });
    part(g, lowCyl(0.07, 0.17, 0.2, 10), lampShade(), (ix0 + ix1) / 2, F + 2.22, z, { shadow: false });
  }

  // --- Living room: TV on the west wall, a sofa facing it, a low table on a rug, a dining table ---
  const tvz = -1.9;
  slab(g, M.teakDark(), r.x0, r.x0 + 0.45, F, F + 0.45, tvz - 1.1, tvz + 1.1);
  slab(g, ink(), r.x0 + 0.05, r.x0 + 0.1, F + 0.95, F + 1.75, tvz - 0.75, tvz + 0.75);
  const screen = glows(mat("#1d2733", { rough: 0.25, emissive: "#6fb6ff", emissiveIntensity: 0.02 }), 0);
  slab(g, screen, r.x0 + 0.1, r.x0 + 0.11, F + 0.99, F + 1.71, tvz - 0.71, tvz + 0.71, false);
  block(ctx, r.x0, r.x0 + 0.45, F, F + 0.45, tvz - 1.1, tvz + 1.1);
  let tvOn = false;
  press(ctx, new THREE.Vector3(r.x0 + 1.0, F, tvz), "📺", t("home.tv"), () => {
    tvOn = !tvOn;
    screen.emissiveIntensity = tvOn ? 0.9 : 0.02;
    ctx.sfx.tone(tvOn ? 660 : 440, 0.12, { type: "square", vol: 0.03 });
  });
  ctx.updaters.push((_, time) => {
    if (tvOn) screen.emissive.setHSL((time * 0.07) % 1, 0.55, 0.62);
  });
  slab(g, mat("#e2cfa8", { rough: 1 }), 37.0, 39.9, F, F + 0.015, -3.3, -0.5, false);
  // Sofa: back to the east, facing the TV, with cushions.
  const sx0 = 39.3;
  const sx1 = 40.15;
  const sz0 = -3.2;
  const sz1 = -0.6;
  const sofaM = M.cloth(C.tinBlue);
  soft(g, sofaM, sx0, sx1, F + 0.12, F + 0.45, sz0, sz1);
  soft(g, sofaM, sx1 - 0.25, sx1, F + 0.4, F + 0.95, sz0, sz1);
  for (const z of [sz0, sz1]) soft(g, sofaM, sx0, sx1, F + 0.12, F + 0.65, z - 0.12, z + 0.12, 0.05);
  for (const [z, c] of [
    [sz0 + 0.5, C.marigold],
    [-1.9, C.white],
    [sz1 - 0.5, C.stoolPink],
  ] as const)
    soft(g, M.cloth(c), sx1 - 0.42, sx1 - 0.24, F + 0.45, F + 0.82, z - 0.22, z + 0.22, 0.06);
  block(ctx, sx0, sx1, F, F + 0.95, sz0 - 0.12, sz1 + 0.12);
  press(ctx, new THREE.Vector3(sx0 - 0.25, F, -1.9), "🛋️", t("act.sit"), () =>
    ctx.sitPlayer?.(new THREE.Vector3(sx0 + 0.4, F + 0.45 + 0.43, -1.9), -Math.PI / 2),
  );
  slab(g, M.teakLight(), 37.9, 38.7, F + 0.34, F + 0.4, -2.6, -1.2);
  slab(g, M.teakDark(), 37.95, 38.65, F, F + 0.34, -2.55, -1.25);
  part(g, bowlish(), M.wall(C.marigold), 38.3, F + 0.45, -1.7);
  block(ctx, 37.9, 38.7, F, F + 0.4, -2.6, -1.2);
  // Floor lamp beside the sofa, a big plant in the window corner.
  const lx = 39.75;
  const lz = -3.85;
  part(g, lowCyl(0.16, 0.16, 0.03, 10), bronze(), lx, F + 0.015, lz);
  part(g, lowCyl(0.015, 0.015, 1.5, 5), bronze(), lx, F + 0.76, lz);
  part(g, lowCyl(0.17, 0.24, 0.3, 10), lampShade(), lx, F + 1.6, lz, { shadow: false });
  block(ctx, lx - 0.15, lx + 0.15, F, F + 1.7, lz - 0.15, lz + 0.15);
  bigPlant(g, r.x0 + 0.45, F, r.z1 - 0.45, 1.6, C.white);
  block(ctx, r.x0 + 0.05, r.x0 + 0.85, F, F + 1.2, r.z1 - 0.85, r.z1 - 0.05);
  // Dining table for two between the sofa and the kitchen.
  const dx = 41.35;
  const dz = -3.55;
  slab(g, M.teak(), dx - 0.45, dx + 0.45, F + 0.72, F + 0.77, dz - 0.4, dz + 0.4);
  for (const ox of [-0.38, 0.38])
    for (const oz of [-0.33, 0.33])
      slab(g, M.teakDark(), dx + ox - 0.025, dx + ox + 0.025, F, F + 0.72, dz + oz - 0.025, dz + oz + 0.025, false);
  block(ctx, dx - 0.45, dx + 0.45, F, F + 0.77, dz - 0.4, dz + 0.4);
  for (const s of [-1, 1]) {
    const cz = dz + s * 0.62;
    slab(g, M.teak(), dx - 0.2, dx + 0.2, F + 0.43, F + 0.47, cz - 0.2, cz + 0.2);
    slab(g, M.teak(), dx - 0.2, dx + 0.2, F + 0.47, F + 0.9, cz + s * 0.17, cz + s * 0.2);
    slab(g, M.teakDark(), dx - 0.17, dx + 0.17, F, F + 0.43, cz - 0.17, cz + 0.17);
    block(ctx, dx - 0.2, dx + 0.2, F, F + 0.9, cz - 0.2, cz + 0.2);
  }
  // Papa's sideboard against the bedroom wall: a photo of him and Momo, books above.
  sideboard(ctx, g, partition, walls.cut, F, 36.95, 38.55, zA + 0.07);
  // A framed picture over the TV: a drawing of a train (Momo's).
  slab(g, white(), r.x0 + 0.01, r.x0 + 0.04, F + 2.0, F + 2.55, tvz - 0.4, tvz + 0.4, false);
  part(g, new THREE.PlaneGeometry(0.7, 0.45), drawing(), r.x0 + 0.045, F + 2.275, tvz, {
    ry: Math.PI / 2,
    shadow: false,
  });
  // Beside the TV, once Papa's day off is over: her selfie with him (the quest's keepsake).
  const selfie = group(g, r.x0 + 0.03, F + 1.72, tvz - 1.55, Math.PI / 2);
  part(selfie, geo.box(0.98, 0.7, 0.03), M.teakLight(), 0, 0, 0, { shadow: false });
  part(selfie, geo.box(0.9, 0.62, 0.032), white(), 0, 0, 0.002, { shadow: false });
  keepsakePicture(ctx, "dayoff", selfie, { w: 0.81, h: 0.54, z: 0.021 });

  // --- Bedroom: Papa's bed, a small bed for Momo, nightstands with lamps, a wardrobe ---
  const headZ = r.z0;
  const bed = (x0: number, x1: number, len: number, blanket: string, h: number) => {
    slab(g, M.teak(), x0, x1, F, F + h, headZ + 0.08, headZ + len);
    slab(g, M.teak(), x0, x1, F, F + h + 0.6, headZ, headZ + 0.08);
    soft(g, cream(), x0 + 0.04, x1 - 0.04, F + h, F + h + 0.18, headZ + 0.1, headZ + len - 0.04, 0.06);
    soft(g, M.cloth(blanket), x0 + 0.02, x1 - 0.02, F + h + 0.1, F + h + 0.24, headZ + 0.62, headZ + len - 0.02, 0.06);
    block(ctx, x0, x1, F, F + h + 0.24, headZ, headZ + len);
  };
  bed(36.85, 38.55, 2.05, C.tinBlue, 0.32);
  for (const x of [37.3, 38.1])
    soft(g, cream(), x - 0.32, x + 0.32, F + 0.5, F + 0.64, headZ + 0.12, headZ + 0.5, 0.06);
  bed(39.6, 40.5, 1.65, C.signPink, 0.22);
  soft(g, cream(), 39.75, 40.35, F + 0.4, F + 0.52, headZ + 0.12, headZ + 0.45, 0.05);
  // A plush bunny on Momo's pillow.
  const bun = mat("#f6efe4", { rough: 0.95 });
  part(g, blob(0.11, 1), bun, 40.05, F + 0.6, headZ + 0.3);
  part(g, blob(0.08, 1), bun, 40.05, F + 0.75, headZ + 0.32);
  for (const s of [-1, 1])
    part(g, geo.box(0.035, 0.14, 0.02), bun, 40.05 + s * 0.035, F + 0.88, headZ + 0.32, { rz: s * 0.15 });
  press(ctx, new THREE.Vector3(40.05, F, headZ + 2.1), "😴", t("home.sleep"), () =>
    ctx.sitPlayer?.(new THREE.Vector3(40.05, F + 0.44, headZ + 0.75), 0, "lie"),
  );
  for (const x of [36.6, 39.05]) {
    slab(g, M.teakLight(), x - 0.22, x + 0.22, F, F + 0.5, headZ, headZ + 0.4);
    part(g, lowCyl(0.03, 0.06, 0.2, 6), bronze(), x, F + 0.6, headZ + 0.2);
    part(g, lowCyl(0.09, 0.14, 0.16, 10), lampShade(), x, F + 0.76, headZ + 0.2, { shadow: false });
    block(ctx, x - 0.22, x + 0.22, F, F + 0.5, headZ, headZ + 0.4);
  }
  slab(g, white(), r.x0, r.x0 + 0.6, F, F + 2.2, zA - 1.75, zA - 0.15);
  slab(g, M.teakLight(), r.x0 + 0.6, r.x0 + 0.62, F + 0.05, F + 2.15, zA - 1.72, zA - 0.97, false);
  slab(g, M.teakLight(), r.x0 + 0.6, r.x0 + 0.62, F + 0.05, F + 2.15, zA - 0.93, zA - 0.18, false);
  block(ctx, r.x0, r.x0 + 0.62, F, F + 2.2, zA - 1.75, zA - 0.15);
  slab(g, mat("#cdb8d9", { rough: 1 }), 37.1, 40.6, F, F + 0.015, headZ + 2.2, headZ + 3.4, false);

  // --- Bathroom: tub along the north wall, toilet, a vanity with a mirror, a bath mat ---
  const bz0 = r.z0;
  slab(g, white(), xB + 0.1, xB + 1.95, F, F + 0.55, bz0, bz0 + 0.8);
  slab(g, mat("#8fd0dc", { rough: 0.1 }), xB + 0.2, xB + 1.85, F + 0.55, F + 0.565, bz0 + 0.1, bz0 + 0.7, false);
  part(g, lowCyl(0.02, 0.02, 0.3, 5), steel(), xB + 1.75, F + 0.75, bz0 + 0.05, { rx: 0.3, shadow: false });
  block(ctx, xB + 0.1, xB + 1.95, F, F + 0.55, bz0, bz0 + 0.8);
  press(ctx, new THREE.Vector3(xB + 1.0, F, bz0 + 1.3), "🛁", t("home.bath"), () => {
    ctx.sfx.splash(0.6);
    for (let i = 0; i < 10; i++)
      ctx.fx.sparkle.spawn(
        new THREE.Vector3(xB + 0.4 + Math.random() * 1.2, F + 0.6, bz0 + 0.2 + Math.random() * 0.4),
        new THREE.Vector3(0, 1 + Math.random(), 0),
        {
          life: 0.9,
          size: 0.05,
          grav: -0.5,
          drag: 1,
          color: "#dff6ff",
        },
      );
  });
  // Toilet against the east wall.
  const toX = r.x1 - 0.35;
  const toZ = -7.4;
  soft(g, white(), toX - 0.3, toX + 0.3, F, F + 0.4, toZ - 0.2, toZ + 0.2, 0.12);
  soft(g, white(), r.x1 - 0.2, r.x1, F + 0.35, F + 0.8, toZ - 0.22, toZ + 0.22, 0.05);
  block(ctx, toX - 0.3, r.x1, F, F + 0.8, toZ - 0.22, toZ + 0.22);
  press(ctx, new THREE.Vector3(toX - 0.6, F, toZ), "🚽", t("home.flush"), () => {
    ctx.sfx.noise(1.3, { vol: 0.07, freq: 500, slideTo: 200, q: 0.5, filter: "lowpass" });
  });
  // Vanity and mirror on the east wall.
  const vz = -5.6;
  slab(g, M.teakLight(), r.x1 - 0.5, r.x1, F, F + 0.8, vz - 0.5, vz + 0.5);
  soft(g, white(), r.x1 - 0.45, r.x1 - 0.05, F + 0.8, F + 0.9, vz - 0.25, vz + 0.25, 0.04);
  part(g, lowCyl(0.015, 0.015, 0.22, 5), steel(), r.x1 - 0.08, F + 1.0, vz, { shadow: false });
  slab(g, white(), r.x1 - 0.03, r.x1, F + 1.15, F + 2.05, vz - 0.42, vz + 0.42, false);
  slab(
    g,
    glows(mat("#d5ecf2", { rough: 0.05, emissive: "#e6f6ff", emissiveIntensity: 0.25 }), 0.3),
    r.x1 - 0.04,
    r.x1 - 0.03,
    F + 1.2,
    F + 2.0,
    vz - 0.37,
    vz + 0.37,
    false,
  );
  block(ctx, r.x1 - 0.5, r.x1, F, F + 0.9, vz - 0.5, vz + 0.5);
  press(ctx, new THREE.Vector3(r.x1 - 0.85, F, vz), "🚰", t("home.tap"), () =>
    ctx.sfx.noise(0.8, { vol: 0.05, freq: 1800, q: 0.6 }),
  );
  slab(g, mat("#9fd3c7", { rough: 1 }), xB + 0.5, xB + 1.6, F, F + 0.015, bz0 + 1.0, bz0 + 1.6, false);
  // A towel on a rail by the door.
  slab(g, steel(), xB + 0.07, xB + 0.09, F + 1.2, F + 1.22, zA - 0.9, zA - 0.3, false);
  slab(g, M.cloth(C.awningTeal), xB + 0.09, xB + 0.12, F + 0.7, F + 1.22, zA - 0.85, zA - 0.35, false);

  return walls;
}

let drawingMat: THREE.MeshStandardMaterial | null = null;
/** Momo's crayon drawing of the Skytrain, framed in Papa's living room. */
function drawing() {
  drawingMat ??= new THREE.MeshStandardMaterial({
    roughness: 0.9,
    map: canvasTexture(256, 160, (g, w, h) => {
      g.fillStyle = "#fffaf0";
      g.fillRect(0, 0, w, h);
      g.lineWidth = 5;
      g.lineCap = "round";
      g.strokeStyle = "#7bbcf0";
      g.fillStyle = "#cfe8fb";
      g.fillRect(0, 0, w, 60);
      g.fillStyle = "#ffd23f";
      g.beginPath();
      g.arc(220, 30, 18, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#2c4c9c";
      g.fillRect(20, 70, 210, 40);
      g.fillStyle = "#ffffff";
      for (let i = 0; i < 5; i++) g.fillRect(32 + i * 40, 78, 24, 16);
      g.strokeStyle = "#c8352e";
      g.beginPath();
      g.moveTo(20, 104);
      g.lineTo(230, 104);
      g.stroke();
      g.strokeStyle = "#8d8d8d";
      g.beginPath();
      g.moveTo(0, 122);
      g.lineTo(w, 122);
      g.stroke();
      g.fillStyle = "#e17490";
      for (const x of [50, 120, 190]) {
        g.beginPath();
        g.arc(x, 145, 7, 0, Math.PI * 2);
        g.fill();
      }
    }),
  });
  return drawingMat;
}
