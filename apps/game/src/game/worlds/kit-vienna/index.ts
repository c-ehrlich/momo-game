import * as THREE from "three";
import { geo, grime, mat, part } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { rectBounds } from "../../scenery";
import { buildAvatar, DEFAULT_AVATAR } from "../../avatar";
import type { BuiltWorld, DevSpot } from "../types";
import {
  C,
  M,
  addColliders,
  alongPath,
  arcPath,
  baroqueHouse,
  bollard,
  cafeTable,
  cafeTerrace,
  caryatid,
  colliderCount,
  cornerBuilding,
  cornerSize,
  CORNER_R,
  fiaker,
  gothicTracery,
  gruenderzeit,
  gruenderzeitRow,
  joinPaths,
  kaffeehausFront,
  kinematicBody,
  melangeTray,
  newspaperHolder,
  pastryCase,
  pathLength,
  posterColumn,
  railsAlong,
  riesenrad,
  rowWidth,
  settsGround,
  stephansdom,
  straightPath,
  streetLamp,
  streetSign,
  timberDoor,
  tram,
  tramWires,
  triCount,
  wirePole,
  wuerstelstand,
} from "../../kits/vienna";

/**
 * Vienna kit sheet (dev only): every piece of the low-poly Vienna kit on a plain floor, in rows like
 * the mood board's prop sheet, each with a small tag (name, triangles / budget, colliders). Momo
 * dolls stand among them for scale, and every piece's colliders are live, so she bumps into them.
 * On the right, a street composed from the kit: a Gründerzeit row, the corner house with the café,
 * setts, rails round the corner with a tram driving them under the wires, and the cathedral and
 * the Riesenrad beyond. The dev panel's Spots list the rows and a 10 m view of every piece.
 *
 * Tags: `?labels=0` hides them; L toggles them.
 */

type Placed = {
  name: string;
  g: THREE.Group;
  x: number;
  z: number;
  y?: number;
  ry?: number;
  budget: number;
  /** Direction (yaw) the 10 m view looks from, around the piece. Defaults to its front, a little to the side. */
  view?: number;
  /** Tag height above the piece's top. */
  labelUp?: number;
  /** Point the 10 m view looks at (local x, z offset from the piece origin), for pieces whose origin is a corner. */
  look?: [number, number];
  /** View distance instead of 10 m (the backdrops, which are meant to be seen from far off). */
  dist?: number;
};

/** The street composition: a row and the corner house along z = STREET.z, the tram path round the corner. */
const STREET = { x: 60, z: -10 };

export function build(ctx: GameCtx): BuiltWorld {
  const { scene } = ctx;

  // Paper floor with a 2 m grid.
  const X0 = -60;
  const X1 = 120;
  const Z0 = -100;
  const Z1 = 30;
  const fw = X1 - X0;
  const fd = Z1 - Z0;
  const cx = (X0 + X1) / 2;
  const cz = (Z0 + Z1) / 2;
  part(scene, geo.box(fw, 0.2, fd), grime(mat("#e9e1d2", { rough: 0.95 }), 0.4), cx, -0.1, cz, { shadow: false });
  ctx.physics.box(cx, -0.1, cz, fw / 2, 0.1, fd / 2);
  const line = mat("#d8cebd", { rough: 0.95 });
  for (let x = X0; x <= X1; x += 2) part(scene, geo.box(0.03, 0.005, fd), line, x, 0.003, cz, { shadow: false });
  for (let z = Z0; z <= Z1; z += 2) part(scene, geo.box(fw, 0.005, 0.03), line, cx, 0.003, z, { shadow: false });

  // Stub walls for the pieces that hang on a wall, and a table for the melange.
  const stub = (x: number, z: number, w: number, h: number) =>
    part(scene, geo.box(w, h, 0.4), M.wall(C.beige), x, h / 2, z - 0.2);
  stub(-10, 6, 1.4, 3.4);
  ctx.physics.box(-10, 1.7, 5.8, 0.7, 1.7, 0.2);
  stub(-6.5, 6, 2.6, 3.6);
  ctx.physics.box(-6.5, 1.8, 5.8, 1.3, 1.8, 0.2);
  const tray = cafeTable();
  tray.position.set(8.5, 0, 6.6);
  scene.add(tray);
  addColliders(ctx.physics, tray);
  const sign = streetSign();
  const cafeBase = cornerBuilding({ cafe: true, floors: 1, sign: null });
  cafeBase.position.set(13, 0, -18);
  scene.add(cafeBase);
  addColliders(ctx.physics, cafeBase);

  const S = cornerSize(1);
  // The middle of the corner's curve, where the corner pieces' tags and views point.
  const ARC_MID: [number, number] = [-CORNER_R * (1 - Math.SQRT1_2), -CORNER_R * (1 - Math.SQRT1_2)];
  const pieces: Placed[] = [
    // Street props and the small café props, front row.
    { name: "Street lamp", g: streetLamp(), x: -22, z: 6, budget: 300 },
    { name: "Bollard", g: bollard(), x: -19.5, z: 6, budget: 300 },
    { name: "Wire pole", g: wirePole(), x: -17, z: 6, budget: 300 },
    { name: "Poster column", g: posterColumn(), x: -13.6, z: 6, budget: 300 },
    { name: "Street sign", g: sign, x: -10, z: 6, y: 2.6, budget: 300, labelUp: 0.6 },
    { name: "Timber door", g: timberDoor(), x: -6.5, z: 6, budget: 300 },
    { name: "Caryatid", g: caryatid(), x: -3, z: 6, ry: 0.3, budget: 300 },
    { name: "Table + 2 chairs", g: cafeTable(), x: 0.5, z: 6, ry: 0.4, budget: 600 },
    { name: "Newspaper holder", g: newspaperHolder(), x: 3.3, z: 6, ry: 0.3, budget: 300 },
    { name: "Pastry case", g: pastryCase(), x: 5.8, z: 6, ry: 0.3, budget: 300 },
    { name: "Melange tray", g: melangeTray(), x: 8.5, z: 6.6, y: 0.76, ry: 0.5, budget: 300, labelUp: 0.4 },
    { name: "Würstelstand", g: wuerstelstand(), x: 13, z: 6, ry: 0.3, budget: 1500 },
    // Vehicles and the terrace.
    { name: "Tram", g: tram(), x: -15, z: -6, ry: Math.PI / 2, budget: 2000, view: 0.6 },
    {
      name: "Rails 12 m + curve",
      g: railsAlong(joinPaths(straightPath(0, 6, 0, 0, 2), arcPath(-8, 0, 8, 0, -Math.PI / 4))),
      x: -26,
      z: -6,
      budget: 300,
    },
    { name: "Fiaker", g: fiaker(), x: -2, z: -6, ry: 0.9, budget: 1500 },
    { name: "Café terrace", g: cafeTerrace(3), x: 8, z: -7.5, budget: 2500 },
    // Buildings: fronts on z = -18.
    {
      name: "Gründerzeit module",
      g: gruenderzeit({ balcony: true, open: 2, flowers: [3], ground: "shop" }),
      x: -38,
      z: -18,
      budget: 2500,
    },
    {
      name: "Carriage arch + Innenhof",
      g: gruenderzeit({ ground: "arch", roof: "tile", wall: C.ochre, open: 5 }),
      x: -31,
      z: -18,
      budget: 2500,
    },
    { name: "Baroque gable", g: baroqueHouse(), x: -22.5, z: -18, budget: 2500 },
    { name: "Corner building", g: cornerBuilding(), x: -4, z: -18, budget: 5000, look: ARC_MID, view: Math.PI / 4 },
    {
      name: "Kaffeehaus front",
      g: kaffeehausFront(),
      x: 13,
      z: -18,
      budget: 2500,
      look: ARC_MID,
      view: Math.PI / 4,
      labelUp: 13,
    },
    // Landmarks, behind the street composition.
    { name: "Gothic tracery", g: gothicTracery(), x: 6, z: -40, budget: 1000, dist: 14 },
    { name: "Stephansdom roof", g: stephansdom(), x: 36, z: -56, budget: 4000, view: 0.2, dist: 70 },
    { name: "Riesenrad", g: riesenrad(), x: 100, z: -72, ry: -0.5, budget: 4000, view: -0.3, dist: 70 },
  ];

  // The street composition.
  const rowN = 5;
  const row = gruenderzeitRow(rowN, 4, (i) => (i === 1 ? { ground: "arch", roof: "tile" } : {}));
  const rowX = STREET.x - S - rowWidth(rowN) / 2;
  const corner = cornerBuilding({ cafe: true, wall: C.cream });
  const cafe = kaffeehausFront();
  const terrace = cafeTerrace(2);
  pieces.push({ name: `Gründerzeit row ×${rowN}`, g: row, x: rowX, z: STREET.z, budget: 2500 * rowN });
  const extras: [THREE.Object3D, number, number, number][] = [
    [corner, STREET.x, STREET.z, 0],
    [cafe, STREET.x, STREET.z, 0],
    [terrace, STREET.x, STREET.z - CORNER_R - 2.2, Math.PI / 2],
  ];
  const ground = settsGround(46, 36);
  ground.position.set(STREET.x - 12, 0.01, STREET.z - 2);
  scene.add(ground);
  const track = joinPaths(
    straightPath(STREET.x - 30, STREET.z + 6, STREET.x - 6, STREET.z + 6, 4),
    arcPath(STREET.x - 6, STREET.z - 6, 12, -Math.PI / 2, 0),
    straightPath(STREET.x + 6, STREET.z - 6, STREET.x + 6, STREET.z - 19, 3),
  );
  const rails = railsAlong(track);
  rails.position.y = 0.01;
  scene.add(rails);
  const wires = tramWires(track, { every: 8, half: 5.9, left: "wall", right: "pole" });
  extras.push([wires, 0, 0, 0]);
  for (const [x, z] of [
    [STREET.x - 22, STREET.z + 3.6],
    [STREET.x - 10, STREET.z + 3.6],
    [STREET.x + 3.4, STREET.z - 22],
  ])
    extras.push([streetLamp(), x, z, 0]);
  for (let i = 0; i < 4; i++) extras.push([bollard(), STREET.x - 28 + i * 1.6, STREET.z + 4.2, 0]);
  extras.push([posterColumn(), STREET.x - 16, STREET.z + 2.4, 0]);
  extras.push([fiaker(), STREET.x - 20, STREET.z + 10.4, Math.PI / 2]);
  for (const [o, x, z, ry] of extras) {
    o.position.set(x, 0, z);
    o.rotation.y = ry;
    scene.add(o);
    addColliders(ctx.physics, o);
  }

  // The tram drives the track back and forth, and waits while she stands in its way.
  const car = tram();
  car.userData.dynamic = true;
  scene.add(car);
  const L = pathLength(track);
  let s = 8;
  let dir = 1;
  let wait = 0;
  const place = () => {
    const { p, dir: d } = alongPath(track, s);
    car.position.set(p.x, 0.01, p.y);
    car.rotation.y = Math.atan2(d.x, d.y);
  };
  place();
  const body = kinematicBody(ctx.physics, car);
  ctx.updaters.push((dt) => {
    let blocked = false;
    for (let k = 5; k <= 8.5 && !blocked; k += 0.5) {
      const { p } = alongPath(track, Math.min(L, Math.max(0, s + dir * k)));
      blocked = Math.hypot(ctx.playerPos.x - p.x, ctx.playerPos.z - p.y) < 1.8;
    }
    if (wait > 0) wait -= dt;
    else if (!blocked) {
      s += dir * 4 * dt;
      if (s > L - 6) [s, dir, wait] = [L - 6, -1, 3];
      if (s < 6) [s, dir, wait] = [6, 1, 3];
    }
    place();
    body.sync();
  });

  // Place every piece, tag it, make its colliders, and a 10 m view of it.
  const labels = new THREE.Group();
  scene.add(labels);
  const tenMeter: DevSpot[] = [];
  const box = new THREE.Box3();
  for (const p of pieces) {
    const tris = triCount(p.g);
    const cols = colliderCount(p.g);
    p.g.position.set(p.x, p.y ?? 0, p.z);
    p.g.rotation.y = p.ry ?? 0;
    scene.add(p.g);
    p.g.updateMatrixWorld(true);
    addColliders(ctx.physics, p.g);
    box.setFromObject(p.g);
    const label = labelSprite(p.name, tris, p.budget, cols);
    const lx = p.look ? p.x + p.look[0] : p.x;
    const lz = p.look ? p.z + p.look[1] : p.z;
    label.position.set(lx, box.max.y + 0.6 + (p.labelUp ?? 0), lz);
    labels.add(label);
    console.info(`kit: ${p.name} ${tris} tris (budget ${p.budget}), ${cols} colliders`);
    const yaw = p.view ?? (p.ry ?? 0) * 0.5 + 0.35;
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    const d = p.dist ?? 10;
    // Small things are looked at from her eye line; buildings up to their second floor; far
    // backdrops at their middle.
    const mid = (box.min.y + box.max.y) / 2;
    const cy = p.dist && p.dist > 20 ? mid : Math.min(mid, Math.max(1.2, box.min.y + 1.2, Math.min(mid, 5.5)));
    tenMeter.push({
      name: p.dist ? `${p.name} (${p.dist} m)` : p.name,
      x: +(lx + dx * Math.min(5, d / 2) + dz * 2.5).toFixed(2),
      z: +(lz + dz * Math.min(5, d / 2) - dx * 2.5).toFixed(2),
      yaw: +(yaw + Math.PI).toFixed(3),
      cam: [+(lx + dx * d).toFixed(2), p.dist && p.dist > 20 ? 8 : 2.6, +(lz + dz * d).toFixed(2)],
      target: [lx, +cy.toFixed(2), lz],
    });
  }
  const wheel = pieces.find((p) => p.name === "Riesenrad")!.g;
  ctx.updaters.push((_dt, t) => (wheel.userData.update as (t: number) => void)(t));

  // Tags: small, `?labels=0` hides them, L toggles. The key listener removes itself once this
  // level is gone (its scene root is detached when the session is disposed).
  labels.visible = new URLSearchParams(location.search).get("labels") !== "0";
  const onKey = (e: KeyboardEvent) => {
    if (!scene.parent) return window.removeEventListener("keydown", onKey);
    if (e.key === "l" || e.key === "L") labels.visible = !labels.visible;
  };
  window.addEventListener("keydown", onKey);

  // Momo-sized dolls for scale.
  for (const [x, z, ry] of [
    [-20.8, 7.4, 0.4],
    [-12.2, -4.2, 0.2],
    [-33.5, -16.2, 0.3],
    [-24.2, -15.8, -0.2],
    [10.5, -4.6, 0.6],
    [STREET.x - 14, STREET.z + 1.5, 0.3],
    [STREET.x + 2.2, STREET.z - 14, 1.2],
  ]) {
    const doll = buildAvatar(DEFAULT_AVATAR).root;
    doll.position.set(x, 0, z);
    doll.rotation.y = ry;
    scene.add(doll);
  }

  const mx = STREET.x - CORNER_R + Math.SQRT1_2 * CORNER_R;
  const mz = STREET.z - CORNER_R + Math.SQRT1_2 * CORNER_R;
  const rows: DevSpot[] = [
    { name: "Overview", x: -4, z: 14, yaw: Math.PI, cam: [20, 60, 48], target: [16, 0, -24] },
    { name: "Props row", x: -4, z: 12, yaw: Math.PI, cam: [-4.5, 4.5, 15], target: [-4.5, 1, 5] },
    { name: "Vehicles + terrace", x: -6, z: 2, yaw: Math.PI, cam: [-6.5, 5.5, 6], target: [-6.5, 1, -6] },
    { name: "Buildings", x: -26, z: -9, yaw: Math.PI, cam: [-14, 12, 14], target: [-14, 8, -22] },
    {
      name: "Street from 10 m",
      x: STREET.x - 16,
      z: STREET.z + 4,
      yaw: Math.PI,
      cam: [STREET.x - 14, 2.6, STREET.z + 10],
      target: [STREET.x - 12, 5, STREET.z],
    },
    {
      name: "Corner + café from 10 m",
      x: mx + 4,
      z: mz + 5,
      yaw: Math.PI * 0.75,
      cam: [mx + 7.1, 2.6, mz + 7.1],
      target: [mx, 3.5, mz],
    },
    {
      name: "Street, wide",
      x: STREET.x - 16,
      z: STREET.z + 6,
      yaw: Math.PI,
      cam: [STREET.x - 4, 9, STREET.z + 26],
      target: [STREET.x - 10, 8, STREET.z - 6],
    },
    { name: "Landmarks", x: 40, z: -30, yaw: Math.PI, cam: [52, 8, 12], target: [64, 24, -60] },
    {
      name: "Innenhof through the arch",
      x: -31,
      z: -14,
      yaw: Math.PI,
      cam: [-31, 1.8, -10.5],
      target: [-31, 1.8, -32],
    },
  ];

  return {
    spawn: new THREE.Vector3(-4, 0, 12),
    spawnYaw: 0,
    bounds: rectBounds(X0 + 2, X1 - 2, Z0 + 2, Z1 - 2),
    surfaceAt: () => "stone",
    gifts: [],
    camera: { collide: false },
    devSpots: [
      { group: "Kit sheet", spots: rows },
      { group: "Each piece from 10 m", spots: tenMeter },
    ],
  };
}

/** Small floating tag: the piece's name, triangles / budget (red when over) and its collider count. */
function labelSprite(name: string, tris: number, budget: number, cols: number) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 150;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(255, 250, 240, 0.9)";
  g.beginPath();
  g.roundRect(6, 6, 500, 138, 26);
  g.fill();
  g.strokeStyle = "#5b5653";
  g.lineWidth = 4;
  g.stroke();
  g.textAlign = "center";
  g.fillStyle = "#3a302a";
  let size = 54;
  g.font = `800 ${size}px system-ui, sans-serif`;
  while (g.measureText(name).width > 470 && size > 28) g.font = `800 ${(size -= 2)}px system-ui, sans-serif`;
  g.fillText(name, 256, 66);
  g.font = `600 40px system-ui, sans-serif`;
  g.fillStyle = tris > budget ? "#c8352e" : "#3f7a52";
  g.fillText(`${tris.toLocaleString("en")} ▲ / ${budget.toLocaleString("en")} · ${cols} ▢`, 256, 120);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false, toneMapped: false, depthWrite: false }));
  s.scale.set(1.3, 0.38, 1);
  return s;
}
