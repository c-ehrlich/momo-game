import * as THREE from "three";
import { bakeStatic, geo, glows, group, mat, part } from "../../../../engine/kit";
import type { CameraZone } from "../../../../engine/cameraZones";
import { C, M } from "../../../kits/bangkok";
import { blob, bowl, lowCyl, sideProfile } from "../../../kits/bangkok/shapes";
import type { CatHome } from "../../../critters";
import type { GameCtx } from "../../../context";
import { canvasTexture, floorPlane, press } from "../../home/bits";
import type { DevSpot } from "../../types";
import { t } from "../../../../i18n";
import { Walls, type WallLook, type Opening } from "./walls";
import { PhotoRoof } from "../../../photoRoof";

/**
 * The timber house on posts (#22) on the canal's south bank: a traditional teak house, one main
 * room behind the porch, which becomes a covered veranda under a lean-to roof. She walks in from
 * the porch. Inside: sleeping mats under a mosquito net, a low table with cushions, a standing fan
 * that turns its head, a small altar shelf, a kitchen corner with clay water jars and a charcoal
 * stove, and shutters open toward the canal. Whoever lives here is out; their cat sleeps on a mat
 * by the window.
 *
 * Like every interior: no ceiling while she's inside (the roofs fade away, except in camera mode),
 * a higher camera, walls that cut away. The room's things only draw while she's near.
 */
export function timberHouse(
  ctx: GameCtx,
  house: { x0: number; x1: number; z0: number; z1: number },
  porch: { x0: number; x1: number; z0: number; z1: number; y: number },
): { zones: CameraZone[]; spots: DevSpot[]; cats: CatHome[]; inside: (x: number, z: number) => boolean } {
  const FY = porch.y;
  const H = 2.4;
  const top = FY + H;
  const { x0, x1, z0, z1 } = house;
  const cx = (x0 + x1) / 2;
  const room = new THREE.Group();
  ctx.scene.add(room);

  // --- Floor: teak planks on the posts (the plan's posts hold it up) ---
  part(ctx.scene, geo.box(x1 - x0, 0.3, z1 - z0), M.teakDark(), cx, FY - 0.15, (z0 + z1) / 2);
  ctx.physics.box(cx, FY - 0.15, (z0 + z1) / 2, (x1 - x0) / 2, 0.15, (z1 - z0) / 2);
  const planks = new THREE.Mesh(floorPlane(x1 - x0 - 0.2, z1 - z0 - 0.2, 1.2), plankMat());
  planks.position.set(cx, FY + 0.003, (z0 + z1) / 2);
  planks.receiveShadow = true;
  room.add(planks);

  // --- Walls: weathered teak outside, warmer inside; open windows with shutters ---
  const look: WallLook = { wall: M.teakLight(), outside: M.teak(), frame: M.teakDark(), glass: M.teakDark() };
  const walls = new Walls(ctx, ctx.scene, FY, look, 0.22);
  const win = (a: number, b: number): Opening => ({ a, b, kind: "window", sill: 0.75, head: 1.85, open: true });
  const doorA = cx - 0.6;
  const doorB = cx + 0.6;
  const north = walls.add("x", z0, x0, x1, {
    h: H,
    t: 0.14,
    out: -1,
    openings: [win(28.3, 29.7), { a: doorA, b: doorB, kind: "door", head: 1.95 }, win(32.9, 34.3)],
  });
  const south = walls.add("x", z1, x0, x1, { h: H, t: 0.14, out: 1, openings: [win(28.4, 29.6), win(33.4, 34.6)] });
  const east = walls.add("z", x1, z0, z1, { h: H, t: 0.14, out: 1, openings: [win(46.3, 47.7)] });
  const west = walls.add("z", x0, z0, z1, { h: H, t: 0.14, out: -1, openings: [win(46.3, 47.7)] });
  walls.finish();
  // Shutters, swung open flat against the outside of each wall (they fade with their wall).
  const shutterM = M.paint(C.awningTeal);
  const shutters = (g: THREE.Object3D, a: number, b: number, out: number, wall0: number) => {
    const w = (b - a) / 2;
    for (const [s0, s1] of [
      [a - w, a],
      [b, b + w],
    ]) {
      const p = part(g, geo.box(s1 - s0 - 0.04, 1.06, 0.03), shutterM, (s0 + s1) / 2 - wall0, 1.3, out * 0.1, {
        shadow: false,
      });
      p.rotation.y = out * 0.12 * (s0 < a ? 1 : -1);
      for (const yy of [0.95, 1.3, 1.65])
        part(g, geo.box(s1 - s0 - 0.06, 0.05, 0.02), M.teakDark(), (s0 + s1) / 2 - wall0, yy, out * 0.12, {
          shadow: false,
        });
    }
    walls.cut.touch(g);
  };
  shutters(north, 28.3, 29.7, -1, x0);
  shutters(north, 32.9, 34.3, -1, x0);
  shutters(south, 28.4, 29.6, 1, x0);
  shutters(south, 33.4, 34.6, 1, x0);
  // Walls along z run along +x of their own frame from z0; their outside is local −z for +x walls.
  shutters(east, 46.3, 47.7, -1, z0);
  shutters(west, 46.3, 47.7, 1, z0);
  // Door: a teak plank door, swung open inside against the wall.
  const door = part(north, geo.box(1.1, 1.9, 0.05), M.teakDark(), doorA - x0 - 0.05, 0.96, 0.6, { shadow: false });
  door.rotation.y = Math.PI / 2;
  walls.cut.touch(north);
  // A threshold board.
  part(ctx.scene, geo.box(doorB - doorA, 0.04, 0.2), M.teakDark(), cx, FY + 0.02, z0);

  // --- Roofs: a rusty gable over the room, a lean-to over the porch (the veranda). They fade away
  // while she's inside or on the porch. ---
  const roofs = group(ctx.scene);
  roofs.userData.dynamic = true;
  const RH = 1.5;
  const D = z1 - z0;
  part(
    roofs,
    sideProfile(
      [
        [-D / 2, 0],
        [D / 2, 0],
        [0, RH],
      ],
      x1 - x0,
    ),
    M.teakDark(),
    cx,
    top,
    (z0 + z1) / 2,
  );
  const slope = Math.atan2(RH, D / 2);
  const run = Math.hypot(RH, D / 2) + 0.55;
  for (const s of [-1, 1])
    part(
      roofs,
      geo.box(x1 - x0 + 0.8, 0.06, run),
      M.rust(),
      cx,
      top + RH / 2 + 0.06 - 0.1,
      (z0 + z1) / 2 + s * (D / 4 + 0.22),
      { rx: s * slope },
    );
  part(roofs, geo.box(x1 - x0 + 0.85, 0.1, 0.18), M.rustDark(), cx, top + RH + 0.04, (z0 + z1) / 2);
  const ly0 = top - 0.15;
  const ly1 = FY + 2.05;
  const lz0 = z0;
  const lz1 = porch.z0 - 0.25;
  part(
    roofs,
    geo.box(porch.x1 - porch.x0 + 0.5, 0.05, Math.hypot(lz0 - lz1, ly0 - ly1)),
    M.rust(),
    (porch.x0 + porch.x1) / 2,
    (ly0 + ly1) / 2,
    (lz0 + lz1) / 2,
    {
      rx: -Math.atan2(ly0 - ly1, lz0 - lz1),
    },
  );
  // The zone below hides the roofs while she's inside; in camera mode a copy of them stays.
  const photoRoofs = roofs.clone();
  ctx.scene.add(photoRoofs);
  const roofsInside = new PhotoRoof(ctx, photoRoofs, top);
  // Veranda posts and a beam under the lean-to's low edge (these stay).
  for (const x of [27.2, 30, 33, 35.8]) {
    part(ctx.scene, geo.box(0.12, ly1 - FY, 0.12), M.teakDark(), x, (FY + ly1) / 2, porch.z0 + 0.12);
    ctx.physics.box(x, (FY + ly1) / 2, porch.z0 + 0.12, 0.07, (ly1 - FY) / 2, 0.07);
  }
  part(
    ctx.scene,
    geo.box(porch.x1 - porch.x0, 0.12, 0.12),
    M.teakDark(),
    (porch.x0 + porch.x1) / 2,
    ly1 - 0.02,
    porch.z0 + 0.12,
  );

  // --- Inside ---
  // A bulb hanging from the ridge.
  part(room, lowCyl(0.005, 0.005, 1.1, 3), mat("#2b2826"), cx, top - 0.1, 47.2, { shadow: false });
  part(
    room,
    blob(0.09, 1),
    glows(mat("#fff2c8", { emissive: "#ffd27a", emissiveIntensity: 0.6 }), 2.4),
    cx,
    top - 0.7,
    47.2,
    { shadow: false },
  );

  // Sleeping mats under a mosquito net, in the east part; pillows; a folded blanket.
  const matM = mat("#d8c08a", { rough: 1 });
  const stripe = mat("#b4553d", { rough: 1 });
  for (const mx of [33.85, 34.85]) {
    part(room, geo.box(0.9, 0.03, 1.9), matM, mx, FY + 0.015, 48.15);
    for (const dz of [-0.75, 0.75])
      part(room, geo.box(0.9, 0.032, 0.08), stripe, mx, FY + 0.016, 48.15 + dz, { shadow: false });
    part(room, geo.rbox(0.55, 0.12, 0.3, 0.05), mat("#f4efe2", { rough: 0.95 }), mx, FY + 0.09, 48.95);
  }
  part(room, geo.rbox(0.6, 0.14, 0.45, 0.05), M.cloth(C.stoolPink), 33.85, FY + 0.1, 47.55);
  // The net: see-through gauze on four sides and a top, hung from the walls by strings.
  const gauze = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 1,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const nx0 = 33.25;
  const nx1 = 35.4;
  const nz0 = 47.05;
  const nz1 = 49.3;
  const nh = FY + 1.65;
  const net = group(room);
  net.userData.dynamic = true;
  part(net, geo.box(nx1 - nx0, 0.01, nz1 - nz0), gauze, (nx0 + nx1) / 2, nh, (nz0 + nz1) / 2, { shadow: false });
  for (const x of [nx0, nx1])
    part(net, geo.box(0.01, nh - FY, nz1 - nz0), gauze, x, (nh + FY) / 2, (nz0 + nz1) / 2, { shadow: false });
  for (const z of [nz0, nz1])
    part(net, geo.box(nx1 - nx0, nh - FY, 0.01), gauze, (nx0 + nx1) / 2, (nh + FY) / 2, z, { shadow: false });
  for (const [x, z] of [
    [nx0, nz0],
    [nx1, nz0],
    [nx0, nz1],
    [nx1, nz1],
  ])
    part(room, lowCyl(0.004, 0.004, top - nh, 3), mat("#e9e2d2"), x, (top + nh) / 2 - 0.05, z, { shadow: false });
  press(ctx, new THREE.Vector3(34.3, FY, 46.7), "😴", t("home.sleep"), () =>
    ctx.sitPlayer?.(new THREE.Vector3(33.85, FY + 0.28, 48.55), Math.PI, "lie"),
  );

  // The cat's mat by the east window (the cat is a shared critter, from `cats`).
  part(room, geo.rbox(0.75, 0.05, 0.6, 0.02), M.cloth(C.awningOrange), 34.85, FY + 0.025, 45.3);

  // A low table with four cushions round it.
  const tx = 30.9;
  const tz = 46.9;
  part(room, geo.box(1.2, 0.05, 0.75), M.teakLight(), tx, FY + 0.33, tz);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      part(room, geo.box(0.06, 0.31, 0.06), M.teakDark(), tx + sx * 0.52, FY + 0.155, tz + sz * 0.3);
  ctx.physics.box(tx, FY + 0.18, tz, 0.6, 0.18, 0.38);
  part(room, bowl(0.12, 8), M.wall(C.potBlue), tx + 0.25, FY + 0.47, tz, { rx: Math.PI });
  part(room, lowCyl(0.05, 0.04, 0.1, 6), M.wall(C.terracotta), tx - 0.3, FY + 0.41, tz + 0.1);
  for (const [dx, dz, c] of [
    [0, -0.75, C.marigold],
    [0, 0.75, C.teal],
    [-0.95, 0, C.stoolPink],
    [0.95, 0, C.mustard],
  ] as const)
    part(room, geo.rbox(0.5, 0.09, 0.5, 0.04), M.cloth(c), tx + dx, FY + 0.045, tz + dz);
  press(ctx, new THREE.Vector3(tx, FY, tz - 1.15), "🧘", t("act.sit"), () =>
    ctx.sitPlayer?.(new THREE.Vector3(tx, FY + 0.33, tz - 0.75), 0),
  );

  // A standing fan by the mats that turns its head from side to side.
  const fx = 32.55;
  const fz = 48.9;
  part(room, lowCyl(0.2, 0.22, 0.05, 10), M.plastic(C.white), fx, FY + 0.025, fz);
  part(room, lowCyl(0.02, 0.02, 1.0, 6), M.steel(), fx, FY + 0.55, fz);
  ctx.physics.box(fx, FY + 0.6, fz, 0.18, 0.6, 0.18);
  const head = group(ctx.scene, fx, FY + 1.1, fz);
  head.userData.dynamic = true;
  part(head, lowCyl(0.07, 0.07, 0.16, 8), M.plastic(C.white), 0, 0, -0.06, { rx: Math.PI / 2 });
  part(head, ringGeo(), M.plastic(C.awningTeal), 0, 0, 0.1);
  const blades = group(head, 0, 0, 0.08);
  for (let i = 0; i < 3; i++) {
    const b = group(blades);
    b.rotation.z = (i * Math.PI * 2) / 3;
    part(b, geo.box(0.07, 0.22, 0.01), M.plastic(C.awningTeal), 0, 0.11, 0, { shadow: false });
  }
  room.add(head);
  ctx.updaters.push((dt, time) => {
    if (!room.visible) return;
    blades.rotation.z -= dt * 14;
    head.rotation.y = Math.PI + Math.sin(time * 0.5) * 0.8;
  });

  // The altar shelf on the south wall: a red cloth, a small gold stupa, candles, marigold garlands.
  const alt = (o: THREE.Object3D, wx: number, y: number, wz: number) => {
    o.position.set(wx - x0, y - FY, wz - z1);
    south.add(o);
  };
  const shelf = new THREE.Group();
  part(shelf, geo.box(1.1, 0.05, 0.32), M.teakDark(), 0, 0, 0);
  for (const s of [-1, 1]) part(shelf, geo.box(0.04, 0.22, 0.28), M.teakDark(), s * 0.45, -0.13, 0.02);
  part(shelf, geo.box(1.0, 0.012, 0.3), M.cloth(C.btsRed), 0, 0.03, 0);
  part(shelf, geo.box(0.98, 0.18, 0.012), M.cloth(C.btsRed), 0, -0.07, -0.155);
  const gold = M.paint(C.gold);
  part(shelf, lowCyl(0.09, 0.11, 0.06, 8), gold, 0, 0.07, 0.03);
  part(shelf, blob(0.075, 1), gold, 0, 0.16, 0.03);
  part(shelf, lowCyl(0.0, 0.05, 0.16, 8), gold, 0, 0.29, 0.03);
  for (const s of [-1, 1]) {
    part(shelf, lowCyl(0.02, 0.02, 0.12, 6), mat("#fff6e0"), s * 0.32, 0.1, 0.05);
    part(shelf, blob(0.018), M.ember(), s * 0.32, 0.18, 0.05, { shadow: false });
    part(shelf, lowCyl(0.04, 0.03, 0.12, 8), M.wall(C.potBlue), s * 0.18, 0.09, 0.05);
    for (let i = 0; i < 5; i++)
      part(
        shelf,
        blob(0.025),
        M.cloth(C.marigold),
        s * 0.18 + Math.cos(i * 1.3) * 0.03,
        0.17 + (i % 2) * 0.02,
        0.05 + Math.sin(i * 1.3) * 0.03,
        { shadow: false },
      );
  }
  alt(shelf, cx, FY + 1.45, z1 - 0.23);
  walls.cut.touch(south);
  press(ctx, new THREE.Vector3(cx, FY, z1 - 0.9), "🙏", t("act.pray"), () => {
    ctx.sfx.tone(988, 1.6, { type: "sine", vol: 0.07 });
    ctx.sfx.tone(1976, 1.0, { vol: 0.02 });
    for (let i = 0; i < 12; i++)
      ctx.fx.sparkle.spawn(
        new THREE.Vector3(cx + (Math.random() - 0.5) * 0.6, FY + 1.6, z1 - 0.3),
        new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.4 + Math.random() * 0.5, -0.2),
        {
          life: 1.2,
          size: 0.035,
          grav: -0.2,
          drag: 1.5,
          color: "#ffd56a",
        },
      );
  });

  // Kitchen corner (south-west): big clay water jars, a charcoal stove with a pot, a shelf of bowls.
  const clay = M.wall("#a65a3a");
  for (const [jx, jz, s] of [
    [27.95, 47.9, 1],
    [27.95, 48.65, 0.85],
    [28.65, 49.05, 0.7],
  ]) {
    part(room, lowCyl(0.2 * s, 0.17 * s, 0.12 * s, 10), clay, jx, FY + 0.06 * s, jz);
    part(room, blob(0.3 * s, 1), clay, jx, FY + 0.38 * s, jz, { sy: 1.15 });
    part(room, lowCyl(0.13 * s, 0.17 * s, 0.1 * s, 10), clay, jx, FY + 0.72 * s, jz);
    part(room, lowCyl(0.16 * s, 0.16 * s, 0.03, 10), M.teakDark(), jx, FY + 0.78 * s, jz);
    ctx.physics.box(jx, FY + 0.4 * s, jz, 0.28 * s, 0.4 * s, 0.28 * s);
  }
  press(ctx, new THREE.Vector3(28.6, FY, 47.9), "💧", t("home.tap"), () => {
    ctx.sfx.splash(0.4);
    ctx.sfx.noise(0.5, { vol: 0.04, freq: 1400, q: 0.7 });
  });
  const sx = 29.55;
  const sz = 49.0;
  part(room, lowCyl(0.2, 0.15, 0.32, 10), mat("#7d4a33", { rough: 1 }), sx, FY + 0.16, sz);
  part(room, lowCyl(0.17, 0.17, 0.02, 10), M.ember(), sx, FY + 0.33, sz, { shadow: false });
  part(room, bowl(0.18, 10), M.darkSteel(), sx, FY + 0.5, sz, { rx: Math.PI });
  part(room, lowCyl(0.015, 0.015, 0.18, 4), M.teakDark(), sx + 0.2, FY + 0.55, sz, { rz: 1.2 });
  ctx.physics.box(sx, FY + 0.3, sz, 0.22, 0.3, 0.22);
  let smoke = 0;
  ctx.updaters.push((dt) => {
    if (!room.visible) return;
    smoke -= dt;
    if (smoke > 0) return;
    smoke = 0.35;
    ctx.fx.dust.spawn(new THREE.Vector3(sx + (Math.random() - 0.5) * 0.1, FY + 0.6, sz), new THREE.Vector3(0, 0.3, 0), {
      life: 1.4,
      size: 0.05,
      drag: 0.8,
      color: "#d9d4cc",
    });
  });
  // Bowls on a shelf.
  part(room, geo.box(1.0, 0.04, 0.26), M.teakDark(), 30.9, FY + 1.2, z1 - 0.2);
  for (let i = 0; i < 4; i++)
    part(
      room,
      bowl(0.08, 8),
      M.wall([C.potBlue, C.white, C.potBlue, C.terracotta][i]),
      30.55 + i * 0.23,
      FY + 1.3,
      z1 - 0.2,
      { rx: Math.PI },
    );
  // A woven basket and a broom by the door.
  part(room, lowCyl(0.2, 0.16, 0.26, 8), M.wall(C.sand), 30.0, FY + 0.13, z0 + 0.35);
  part(room, lowCyl(0.012, 0.012, 1.0, 4), M.teakLight(), 32.25, FY + 0.5, z0 + 0.18, { rz: 0.15 });
  part(room, lowCyl(0.03, 0.09, 0.3, 6), M.wall(C.sand), 32.32, FY + 0.12, z0 + 0.18);

  bakeStatic(room);
  room.userData.dynamic = true;

  const inside = (x: number, z: number) => x > x0 && x < x1 && z > z0 && z < z1;
  const zones: CameraZone[] = [
    { name: "house near", x0: 18, x1: 42, y0: -2.5, y1: 4, z0: 33, z1: 51, show: [room] },
    {
      name: "timber house",
      x0: porch.x0 - 0.2,
      x1: porch.x1 + 0.2,
      y0: FY - 0.6,
      y1: FY + 3,
      z0: porch.z0 - 0.1,
      z1: z1 + 0.2,
      priority: 2,
      frame: { distance: 5.5, pitch: 0.8, collide: false },
      hide: [roofs],
      switches: [walls.cut, roofsInside],
    },
  ];
  return {
    zones,
    spots: [
      { name: "House inside", x: cx, z: 46.3, y: FY, yaw: 0 },
      { name: "House porch", x: 31.5, z: 43.5, y: FY, yaw: 0 },
    ],
    cats: [{ x: 34.85, z: 45.3, y: FY + 0.05, r: 0, nap: true, yaw: -Math.PI / 2 }],
    inside,
  };
}

function ringGeo() {
  return new THREE.TorusGeometry(0.17, 0.012, 4, 16);
}

let planksMat: THREE.MeshStandardMaterial | null = null;
/** Wide, worn teak floorboards along x. One repeat = 1.2 m. */
function plankMat() {
  planksMat ??= new THREE.MeshStandardMaterial({
    roughness: 0.85,
    map: canvasTexture(
      256,
      256,
      (g, w, h) => {
        const tones = ["#a8774f", "#9c6d47", "#b07f55", "#a37249"];
        const rows = 5;
        for (let r = 0; r < rows; r++) {
          g.fillStyle = tones[r % tones.length];
          g.fillRect(0, (r * h) / rows, w, h / rows);
          g.fillStyle = "rgba(60,35,20,0.45)";
          g.fillRect(0, (r * h) / rows, w, 3);
          g.fillRect(((r * 0.37) % 1) * w, (r * h) / rows, 3, h / rows);
          g.fillStyle = "rgba(255,220,180,0.08)";
          for (let k = 0; k < 4; k++) g.fillRect(0, (r * h) / rows + 8 + k * 9, w, 1);
        }
      },
      true,
    ),
  });
  return planksMat;
}
