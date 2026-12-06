import * as THREE from "three";
import { geo, grime, mat, part } from "../../../engine/kit";
import { addSolids } from "../../../engine/solids";
import type { GameCtx } from "../../context";
import { rectBounds } from "../../scenery";
import { buildAvatar, DEFAULT_AVATAR } from "../../avatar";
import type { BuiltWorld, DevSpot } from "../types";
import {
  C,
  RAIL_Y,
  btsCar,
  canalBoat,
  condoTower,
  crates,
  drainCover,
  duckFloat,
  juiceCounter,
  palmPlanter,
  poolDeck,
  sala,
  sunLounger,
  footbridge,
  grillCart,
  laundryLine,
  leanTo,
  lightboxSigns,
  motorbikeStand,
  pigeonCoop,
  plankBridge,
  pottedPlants,
  roofAntenna,
  roofHangout,
  rooftopGarden,
  shipStairs,
  shophouse,
  shophouseRow,
  spiritHouse,
  stationStairs,
  stiltHouse,
  stools,
  taxi,
  triCount,
  tukTuk,
  utilityPole,
  viaduct,
  waterTank,
  wokCart,
} from "../../kits/bangkok";

/**
 * Bangkok kit sheet (dev only): every piece of the low-poly Bangkok kit on a plain floor, in rows
 * like the mood board's prop sheet, each with its name and triangle count. Momo stands among them
 * for scale. The dev panel's Spots list the rows and a view of every piece from 10 m.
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
  /** Label height above the piece's top. */
  labelUp?: number;
};

const CANAL = { x0: -4, x1: 28, z0: -18, z1: -11 };

export function build(ctx: GameCtx): BuiltWorld {
  const { scene } = ctx;

  // Paper-colored floor with a 2 m grid, and a khlong strip for the boat, bridge and stilt house.
  part(scene, geo.box(120, 0.2, 120), grime(mat("#e6dece", { rough: 0.95 }), 0.4), 0, -0.1, -10, { shadow: false });
  ctx.physics.box(0, -0.1, -10, 60, 0.1, 60);
  const line = mat("#d6ccb8", { rough: 0.95 });
  for (let i = -30; i <= 30; i++) {
    part(scene, geo.box(0.03, 0.005, 120), line, i * 2, 0.003, -10, { shadow: false });
    part(scene, geo.box(120, 0.005, 0.03), line, 0, 0.003, -10 + i * 2, { shadow: false });
  }
  const water = grime(mat(C.khlong, { rough: 0.15 }), 0.5);
  part(
    scene,
    geo.box(CANAL.x1 - CANAL.x0, 0.02, CANAL.z1 - CANAL.z0),
    water,
    (CANAL.x0 + CANAL.x1) / 2,
    0.02,
    (CANAL.z0 + CANAL.z1) / 2,
    {
      shadow: false,
    },
  );

  const pieces: Placed[] = [
    // Street props, front row.
    { name: "Stools ×10 + table", g: stools(), x: -16, z: 6, ry: 0.3, budget: 1500 },
    { name: "Potted plants", g: pottedPlants(), x: -12, z: 6, ry: 0.2, budget: 300 },
    { name: "Spirit house", g: spiritHouse(), x: -8.5, z: 6, ry: 0.3, budget: 300 },
    { name: "Lightbox signs", g: lightboxSigns(), x: -4.5, z: 6, ry: 0.25, budget: 300 },
    { name: "Utility pole", g: utilityPole(), x: 0.5, z: 5, budget: 300 },
    { name: "Grill cart", g: grillCart(), x: 5, z: 6, ry: 0.4, budget: 1500 },
    { name: "Wok cart", g: wokCart(), x: 9, z: 6, ry: 0.4, budget: 1500 },
    { name: "Motorbike stand", g: motorbikeStand(), x: 15, z: 5.5, ry: 0.2, budget: 1500 },
    // Vehicles.
    { name: "Tuk-tuk", g: tukTuk(), x: -14, z: -3, ry: 0.65, budget: 1500 },
    { name: "Taxi", g: taxi(), x: -7.5, z: -3, ry: 0.65, budget: 1500 },
    // Canal.
    { name: "Canal boat", g: canalBoat(), x: 4, z: -14.5, y: 0.03, ry: Math.PI / 2, budget: 1500, view: 0.35 },
    { name: "Footbridge", g: footbridge(), x: 14, z: -14.5, budget: 2500, view: 0.9 },
    { name: "Stilt house", g: stiltHouse(), x: 23, z: -23.5, budget: 2500 },
    // Buildings.
    {
      name: "Shophouse",
      g: shophouse({ front: "gate", awning: "orange", balcony: true, tank: true }),
      x: -27,
      z: -26,
      budget: 2500,
    },
    { name: "Shophouse row ×4", g: shophouseRow(4, 3), x: -12, z: -26, budget: 10000 },
    // Skytrain.
    { name: "Viaduct", g: viaduct(), x: -4, z: -40, ry: Math.PI / 2, budget: 2500, labelUp: -7.5, view: 0.5 },
    { name: "BTS car", g: btsCar(), x: -4, z: -40, y: RAIL_Y, ry: Math.PI / 2, budget: 2000, view: -0.5 },
    { name: "Station stairs", g: stationStairs(), x: 12, z: -38, ry: Math.PI / 2, budget: 2500, view: 0.6 },
    // Storm drains, in front of the street row: one per motif.
    { name: "Drain: tuk-tuk", g: drainCover("tuktuk", { inlet: true }), x: -6, z: 9, budget: 300, labelUp: 0.2 },
    { name: "Drain: elephant", g: drainCover("elephant", { round: true }), x: -3.5, z: 9, budget: 300, labelUp: 0.2 },
    {
      name: "Drain: lotus (wet)",
      g: drainCover("lotus", { round: true, wet: true }),
      x: 1.5,
      z: 9,
      budget: 300,
      labelUp: 0.2,
    },
    { name: "Drain: boat", g: drainCover("boat"), x: 4, z: 9, budget: 300, labelUp: 0.2 },
    // Rooftop pieces, in a row east of the street props.
    { name: "Water tank", g: waterTank(), x: 21, z: 2, budget: 300 },
    { name: "Laundry line", g: laundryLine(), x: 24.5, z: 2, budget: 300 },
    { name: "Rooftop garden", g: rooftopGarden(), x: 29, z: 2, budget: 300 },
    { name: "Dish + antenna", g: roofAntenna(), x: 33, z: 2, budget: 300 },
    { name: "Pigeon coop", g: pigeonCoop(), x: 36, z: 2, budget: 300 },
    { name: "Rooftop hangout", g: roofHangout(), x: 39.5, z: 2, budget: 300 },
    { name: "Lean-to", g: leanTo({ w: 2.4, d: 1.9, hi: 2.4, lo: 1.6 }), x: 21, z: -5, budget: 300 },
    { name: "Crates", g: crates(), x: 24.5, z: -5, budget: 300 },
    { name: "Plank bridge", g: plankBridge(3.6, 0.4), x: 28, z: -6.5, budget: 300 },
    { name: "Ship ladder", g: shipStairs({ rise: 3.2, run: 3.3 }), x: 32, z: -6.5, budget: 300 },
    { name: "Back stairs", g: shipStairs({ rise: 6, run: 6.1, landing: 0.9 }), x: 36.5, z: -8, budget: 600 },
    // Papa's pool deck (the podium roof of the condo, on its own) and its pieces.
    { name: "Pool deck", g: poolDeck(), x: -34, y: 0.52, z: 18, budget: 5000, labelUp: 0.5, view: 0.6 },
    { name: "Sun lounger", g: sunLounger(), x: 3, z: 13.5, budget: 300 },
    { name: "Sala", g: sala(), x: 7, z: 13.5, budget: 300 },
    { name: "Palm planter", g: palmPlanter(), x: 11, z: 13.5, budget: 300 },
    { name: "Duck float", g: duckFloat(), x: 14.5, z: 13.5, budget: 300 },
    { name: "Juice counter", g: juiceCounter(), x: 18.5, z: 13.5, budget: 500 },
    // Papa's condo, off to the side so its 50 m don't hide the rest.
    { name: "Condo tower", g: condoTower(), x: 37, z: -26, ry: -0.35, budget: 4000, labelUp: -44, view: 0.1 },
  ];

  const tenMeter: DevSpot[] = [];
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  for (const p of pieces) {
    const tris = triCount(p.g);
    p.g.position.set(p.x, p.y ?? 0, p.z);
    p.g.rotation.y = p.ry ?? 0;
    scene.add(p.g);
    p.g.updateMatrixWorld(true);
    addSolids(ctx.physics, p.g);
    box.setFromObject(p.g);
    box.getSize(size);
    const top = box.max.y;
    const label = labelSprite(p.name, tris, p.budget);
    label.position.set(p.x, top + 0.9 + (p.labelUp ?? 0), p.z);
    scene.add(label);
    console.info(`kit: ${p.name} ${tris} tris (budget ${p.budget})`);
    // A view from 10 m: the gameplay camera's distance, at about its height.
    const yaw = p.view ?? (p.ry ?? 0) * 0.5 + 0.35;
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    const cy = Math.min((box.min.y + box.max.y) / 2, Math.max(1.2, box.min.y + 1.2));
    const tgt: [number, number, number] = [p.x, +cy.toFixed(2), p.z];
    tenMeter.push({
      name: p.name,
      // She stands 5 m out and 2.5 m to the side, so she's in the shot for scale but not in the way.
      x: +(p.x + dx * 5 + dz * 2.5).toFixed(2),
      z: +(p.z + dz * 5 - dx * 2.5).toFixed(2),
      yaw: +(yaw + Math.PI).toFixed(3),
      cam: [+(p.x + dx * 10).toFixed(2), 2.6, +(p.z + dz * 10).toFixed(2)],
      target: tgt,
    });
  }

  // Momo-sized dolls for scale, beside a few pieces (she herself starts in front of the street row).
  for (const [x, z, ry] of [
    [-11.4, -1.6, 0.4],
    [-24.4, -22.5, 0.2],
    [12, -33.4, 0.5],
    [-3.3, 7.6, 0.2],
  ]) {
    const doll = buildAvatar(DEFAULT_AVATAR).root;
    doll.position.set(x, 0, z);
    doll.rotation.y = ry;
    scene.add(doll);
    ctx.physics.box(x, 0.55, z, 0.22, 0.55, 0.22);
  }

  const rows: DevSpot[] = [
    { name: "Overview", x: 0, z: 14, yaw: Math.PI, cam: [2, 34, 40], target: [-2, 0, -16] },
    { name: "Street row", x: 0, z: 12, yaw: Math.PI, cam: [-1, 4.2, 14.5], target: [-1, 1, 5] },
    { name: "Vehicles", x: -10, z: 3, yaw: Math.PI, cam: [-10.5, 3.5, 6], target: [-10.5, 0.8, -3] },
    { name: "Canal", x: 12, z: -6, yaw: Math.PI, cam: [12, 9, 2], target: [13, 0.5, -17] },
    { name: "Buildings", x: -16, z: -14, yaw: Math.PI, cam: [-17, 5, -8], target: [-17, 3.5, -26] },
    { name: "Skytrain", x: 2, z: -26, yaw: Math.PI, cam: [3, 6, -18], target: [3, 5, -40] },
    { name: "Drains", x: -1, z: 11.5, yaw: Math.PI, cam: [-1, 3.2, 12.5], target: [-1, 0, 8.6] },
    { name: "Rooftop", x: 30, z: 7, yaw: Math.PI, cam: [30, 7, 12], target: [30, 1, -2] },
    { name: "Condo", x: 32, z: -14, yaw: Math.PI, cam: [18, 9, 6], target: [36, 24, -32] },
    { name: "Condo lobby", x: 34, z: -21, yaw: Math.PI, cam: [30, 3, -12], target: [36, 4, -27] },
    { name: "Pool pieces", x: 10, z: 17, yaw: Math.PI, cam: [11, 4.2, 20], target: [11, 1, 13] },
    { name: "Pool deck", x: -30, z: 20, yaw: Math.PI, cam: [-22, 11, 26], target: [-36, 0, 11] },
  ];

  return {
    spawn: new THREE.Vector3(-1, 0, 11),
    spawnYaw: 0,
    bounds: rectBounds(-45, 45, -60, 30),
    surfaceAt: () => "stone",
    gifts: [],
    camera: { collide: false },
    devSpots: [
      { group: "Kit sheet", spots: rows },
      { group: "Each piece from 10 m", spots: tenMeter },
    ],
  };
}

/** Floating name tag: the piece's name and its triangle count (red when over its budget). */
function labelSprite(name: string, tris: number, budget: number) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 160;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(255, 250, 240, 0.92)";
  g.beginPath();
  g.roundRect(6, 6, 500, 148, 28);
  g.fill();
  g.strokeStyle = "#5b5653";
  g.lineWidth = 5;
  g.stroke();
  g.textAlign = "center";
  g.fillStyle = "#3a302a";
  g.font = `800 56px system-ui, sans-serif`;
  g.fillText(name, 256, 72);
  g.font = `600 44px system-ui, sans-serif`;
  g.fillStyle = tris > budget ? "#c8352e" : "#3f8578";
  g.fillText(`${tris.toLocaleString("en")} ▲  / ${budget.toLocaleString("en")}`, 256, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false, toneMapped: false, depthWrite: false }));
  s.scale.set(2.4, 0.75, 1);
  return s;
}
