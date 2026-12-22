import * as THREE from "three";
import { geo, glows, group, mat, mergeChildren, part } from "../../../engine/kit";
import { t } from "../../../i18n";
import type { GameCtx } from "../../context";
import { PhotoRoof } from "../../photoRoof";
import { keepsakePicture } from "../../quests/keepsake";
import { Walls } from "../bangkok-block/interiors/walls";
import { canvasTexture, floorPlane, play, press } from "../home/bits";

/**
 * The rooms of Omi's flat (meters, +x east, +z south; the camera usually looks from the south):
 *
 *   z=-2.6 ┌─────────┬──stove──[window]──photos──┐
 *          │ kitchen │                    sofa   │
 *          │                table           books │
 *          │         │                           [window]
 *   z=2.6  └─────────┴──────────────── door ─────┘
 *        x=-4.4    -1.6                          4
 */
export const ROOM = { x0: -4.4, x1: 4, z0: -2.6, z1: 2.6 };
const MID = -1.6;
const H = 2.7;
export const DOOR_AT = { x: 2.5, z: ROOM.z1 };
/** Where Omi stands at home, by the table. */
export const OMI_AT = { pos: new THREE.Vector3(1.75, 0, -0.7), yaw: 0.25 };
const TABLE = { x: 0.35, z: 0.1 };
const SOFA = { x: 2.75, z: -2.02 };
const NS = { shadow: false };

const wood = () => mat("#9a6238", { rough: 0.7 });
const woodDark = () => mat("#6f4326", { rough: 0.7 });
const white = () => mat("#fbf6ea", { rough: 0.8 });
const brass = () => mat("#d9a93f", { rough: 0.35 });

export function rooms(ctx: GameCtx, root: THREE.Object3D) {
  floors(ctx, root);
  const walls = new Walls(
    ctx,
    root,
    0,
    {
      wall: mat("#f3dcc0", { rough: 0.95 }),
      outside: mat("#e9d3a8", { rough: 0.95 }),
      frame: white(),
      glass: new THREE.MeshStandardMaterial({
        color: "#dff0fa",
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        roughness: 0.2,
      }),
      skirting: white(),
    },
    0.24,
  );
  const north = walls.add("x", ROOM.z0, ROOM.x0, ROOM.x1, {
    h: H,
    out: -1,
    openings: [{ a: -0.15, b: 1.25, kind: "window", sill: 0.75, head: 2.3 }],
  });
  walls.add("x", ROOM.z1, ROOM.x0, ROOM.x1, {
    h: H,
    out: 1,
    openings: [{ a: DOOR_AT.x - 0.55, b: DOOR_AT.x + 0.55, kind: "door", head: 2.15 }],
  });
  walls.add("z", ROOM.x0, ROOM.z0, ROOM.z1, {
    h: H,
    out: -1,
    openings: [{ a: -0.3, b: 1.1, kind: "window", sill: 0.95, head: 2.2 }],
  });
  walls.add("z", ROOM.x1, ROOM.z0, ROOM.z1, {
    h: H,
    out: 1,
    openings: [{ a: 0.4, b: 1.7, kind: "window", sill: 0.75, head: 2.3 }],
  });
  walls.add("z", MID, ROOM.z0, ROOM.z1, {
    h: H,
    openings: [{ a: -0.6, b: 1.2, kind: "door", head: 2.25 }],
  });
  walls.finish();

  frontDoor(ctx, root);
  outside(ctx);
  curtains(root);
  livingRoom(ctx, root);
  kitchen(ctx, root);
  photoWall(ctx, north);
  walls.cut.touch(north);
  ceiling(ctx);
}

/** Herringbone oak in the living room, black and white tiles in the kitchen. */
function floors(ctx: GameCtx, root: THREE.Object3D) {
  const parquet = canvasTexture(
    256,
    256,
    (g, w, h) => {
      const tones = ["#c48a52", "#b97e47", "#cd9560", "#c08650"];
      g.fillStyle = "#a56f3c";
      g.fillRect(0, 0, w, h);
      // Two columns of slanted boards, repeating every 64 px down.
      for (let c = 0; c < 2; c++)
        for (let i = -3; i < 9; i++) {
          const x = c * 128;
          const y = i * 32;
          const up = c ? 1 : -1;
          g.fillStyle = tones[(((i + c * 3) % 4) + 4) % 4];
          g.beginPath();
          g.moveTo(x + 1, y + (up < 0 ? 96 : 0) + 1.5);
          g.lineTo(x + 127, y + (up < 0 ? 0 : 96) + 1.5);
          g.lineTo(x + 127, y + (up < 0 ? 0 : 96) + 30.5);
          g.lineTo(x + 1, y + (up < 0 ? 96 : 0) + 30.5);
          g.fill();
        }
    },
    true,
  );
  const tiles = canvasTexture(
    128,
    128,
    (g) => {
      g.fillStyle = "#f4ecdc";
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = "#7fa694";
      g.fillRect(0, 0, 64, 64);
      g.fillRect(64, 64, 64, 64);
    },
    true,
  );
  const lay = (x0: number, x1: number, tex: THREE.Texture, tile: number) => {
    const m = new THREE.Mesh(
      floorPlane(x1 - x0, ROOM.z1 - ROOM.z0, tile),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }),
    );
    m.position.set((x0 + x1) / 2, 0.002, (ROOM.z0 + ROOM.z1) / 2);
    m.receiveShadow = true;
    root.add(m);
  };
  lay(MID, ROOM.x1, parquet, 0.9);
  lay(ROOM.x0, MID, tiles, 0.6);
  const w = ROOM.x1 - ROOM.x0;
  const d = ROOM.z1 - ROOM.z0;
  part(root, geo.box(w + 0.3, 0.3, d + 0.3), woodDark(), (ROOM.x0 + ROOM.x1) / 2, -0.151, 0, NS);
  ctx.physics.box((ROOM.x0 + ROOM.x1) / 2, -0.25, 0, w / 2 + 0.5, 0.25, d / 2 + 0.5);
}

/** The inside of the green door, standing in its doorway. */
function frontDoor(ctx: GameCtx, root: THREE.Object3D) {
  const g = group(root, DOOR_AT.x, 0, DOOR_AT.z + 0.02);
  const green = mat("#2f8a5b", { rough: 0.45 });
  const dark = mat("#226a46", { rough: 0.5 });
  // Only as high as the walls' base, or it would stand in front of the camera when they fade.
  part(g, geo.box(1.1, 0.24, 0.08), green, 0, 0.12, 0);
  part(g, geo.box(0.02, 0.24, 0.09), dark, 0, 0.12, 0, NS);
  ctx.physics.box(DOOR_AT.x, 1, DOOR_AT.z + 0.05, 0.6, 1, 0.05);
  // A doormat.
  part(root, geo.rbox(0.9, 0.03, 0.5, 0.012), mat("#b4473c", { rough: 1 }), DOOR_AT.x, 0.016, DOOR_AT.z - 0.42, NS);
  part(root, geo.box(0.74, 0.004, 0.34), mat("#f0d9a8", { rough: 1 }), DOOR_AT.x, 0.032, DOOR_AT.z - 0.42, NS);
  // Coats and hats on hooks, beside it.
  const rack = group(root, 3.6, 0, 2.2);
  part(rack, geo.cyl(0.025, 0.03, 1.6, 8), woodDark(), 0, 0.8, 0);
  part(rack, geo.cyl(0.18, 0.2, 0.04, 14), woodDark(), 0, 0.02, 0);
  for (let i = 0; i < 4; i++)
    part(rack, geo.cyl(0.012, 0.012, 0.2, 6), woodDark(), Math.cos(i * 1.57) * 0.08, 1.52, Math.sin(i * 1.57) * 0.08, {
      rz: -Math.cos(i * 1.57) * 0.9,
      rx: Math.sin(i * 1.57) * 0.9,
      ...NS,
    });
  part(rack, geo.capsule(0.11, 0.62), mat("#c8a57a", { rough: 0.95 }), -0.12, 1.02, 0.02, { sz: 0.7 });
  part(rack, geo.torus(0.09, 0.03), mat("#b23a48", { rough: 0.95 }), 0.06, 1.4, 0.04, { ry: 0.6, ...NS });
  ctx.physics.cylinder(3.6, 0.8, 2.2, 0.8, 0.2);
}

/** What's outside the windows: snowy roofs under a pale sky, and soft ground far below. */
function outside(ctx: GameCtx) {
  const s = ctx.scene;
  const snow = mat("#f7faff", { rough: 1 });
  const walls = ["#ecc979", "#e9b5a0", "#cfd9b4", "#d9c3a0", "#e7d6b4"];
  const house = (x: number, z: number, i: number, ry: number) => {
    const g = group(s, x, -3.4 + (i % 3) * 0.5, z, ry);
    part(g, geo.box(3.2, 4.6, 2.4), mat(walls[i % walls.length], { rough: 1 }), 0, 2.3, 0, NS);
    part(g, geo.box(3.4, 0.16, 2.6), white(), 0, 4.62, 0, NS);
    const roof = new THREE.CylinderGeometry(0.05, 1.5, 1.3, 4, 1);
    roof.rotateY(Math.PI / 4);
    part(g, roof, snow, 0, 5.3, 0, { sx: 1.55, sz: 1.15, ...NS });
    part(g, geo.box(0.34, 0.8, 0.34), mat("#a8583f", { rough: 1 }), 0.9, 5.5, -0.2, NS);
    for (const wx of [-1, 0, 1])
      for (const wy of [2.2, 3.6]) part(g, geo.box(0.44, 0.72, 0.04), mat("#ffdf9e", { rough: 0.5 }), wx, wy, 1.21, NS);
  };
  for (let i = 0; i < 5; i++) house(-6 + i * 3.3, -8.6, i, 0);
  for (let i = 0; i < 3; i++) house(10, -3.4 + i * 3.4, i + 2, -Math.PI / 2);
  for (let i = 0; i < 3; i++) house(-10.4, -3.4 + i * 3.4, i + 4, Math.PI / 2);
}

function curtains(root: THREE.Object3D) {
  const cloth = mat("#d9594f", { rough: 0.95 });
  const pair = (x: number, z: number, ry: number, w: number) => {
    const g = group(root, x, 0, z, ry);
    g.userData.dynamic = true;
    part(g, geo.cyl(0.018, 0.018, w + 0.7, 8), brass(), 0, 2.42, 0, { rz: Math.PI / 2, ...NS });
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++)
        part(g, geo.cyl(0.05, 0.065, 1.75, 8), cloth, s * (w / 2 + 0.04 + i * 0.085), 1.54, 0.01, { sz: 0.7, ...NS });
    mergeChildren(g);
    return g;
  };
  pair(0.55, ROOM.z0 + 0.16, 0, 1.4);
  // The east window's sill has geraniums instead.
  const pots = group(root, ROOM.x1 - 0.14, 0.78, 1.05);
  for (let i = -1; i <= 1; i++) {
    part(pots, geo.cyl(0.07, 0.05, 0.11, 10), mat("#b5613d", { rough: 0.9 }), 0, 0.055, i * 0.36, NS);
    part(pots, geo.sphere(0.1, 10, 8), mat("#5d8f48", { rough: 0.9 }), 0, 0.17, i * 0.36, { sy: 0.8, ...NS });
    for (let k = 0; k < 4; k++)
      part(
        pots,
        geo.sphere(0.03, 8, 6),
        mat("#e2473b", { rough: 0.8 }),
        -0.03 + Math.cos(k * 1.7) * 0.06,
        0.24,
        i * 0.36 + Math.sin(k * 1.7) * 0.07,
        NS,
      );
  }
}

function livingRoom(ctx: GameCtx, root: THREE.Object3D) {
  // A round rug under the table.
  for (const [r, c, y] of [
    [1.3, "#b4473c", 0.012],
    [1.12, "#f3dfb6", 0.016],
    [0.98, "#b4473c", 0.02],
  ] as const)
    part(root, geo.cyl(r, r, 0.008, 36), mat(c, { rough: 1 }), TABLE.x, y, TABLE.z, NS);

  // The table, with a cloth, a plate of Vanillekipferl and a candle.
  const tb = group(root, TABLE.x, 0, TABLE.z);
  part(tb, geo.cyl(0.05, 0.08, 0.6, 10), wood(), 0, 0.3, 0);
  part(tb, geo.cyl(0.26, 0.3, 0.05, 14), wood(), 0, 0.03, 0);
  part(tb, geo.cyl(0.58, 0.58, 0.04, 28), wood(), 0, 0.62, 0);
  part(tb, geo.cyl(0.595, 0.64, 0.2, 28), white(), 0, 0.555, 0, NS);
  part(tb, geo.cyl(0.4, 0.4, 0.004, 28), mat("#9fc4b4", { rough: 0.95 }), 0, 0.657, 0, NS);
  part(tb, geo.cyl(0.15, 0.1, 0.02, 20), white(), 0.12, 0.67, 0.1, NS);
  for (let i = 0; i < 6; i++)
    part(
      tb,
      geo.torus(0.03, 0.013, Math.PI * 1.1),
      mat("#f0d59a", { rough: 0.9 }),
      0.12 + Math.cos(i) * 0.07,
      0.69 + (i % 2) * 0.012,
      0.1 + Math.sin(i) * 0.07,
      { rx: Math.PI / 2, rz: i * 1.3, ...NS },
    );
  part(tb, geo.cyl(0.03, 0.03, 0.13, 10), mat("#d9594f", { rough: 0.7 }), -0.16, 0.72, -0.08, NS);
  part(
    tb,
    geo.sphere(0.018, 8, 6),
    glows(mat("#ffe9a8", { emissive: "#ffcf6a", emissiveIntensity: 1 }), 2),
    -0.16,
    0.815,
    -0.08,
    { sy: 1.8, ...NS },
  );
  ctx.physics.cylinder(TABLE.x, 0.33, TABLE.z, 0.33, 0.56);
  for (const [a, c] of [
    [2.5, "#7fa694"],
    [-2.3, "#7fa694"],
  ] as const) {
    const x = TABLE.x + Math.sin(a) * 0.92;
    const z = TABLE.z + Math.cos(a) * 0.92;
    chair(root, x, z, a + Math.PI, c);
    ctx.physics.cylinder(x, 0.25, z, 0.25, 0.22);
    const at = new THREE.Vector3(x, 0, z);
    press(ctx, at, "🪑", t("act.sit"), () => ctx.sitPlayer?.(new THREE.Vector3(x, 0.47, z), a + Math.PI), {
      radius: 0.8,
    });
  }
  press(
    ctx,
    new THREE.Vector3(TABLE.x + 0.12, 0, TABLE.z + 0.6),
    "🍪",
    t("item.eat"),
    () => {
      ctx.sfx.yum();
      for (let i = 0; i < 4; i++)
        ctx.fx.hearts.spawn(
          ctx.playerPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 1.2, (Math.random() - 0.5) * 0.4)),
          new THREE.Vector3((Math.random() - 0.5) * 0.4, 1, 0),
          { life: 1, size: 0.1, color: "#ff8fa3" },
        );
    },
    { radius: 0.75 },
  );

  // The sofa under the photos, with cushions and a crocheted blanket.
  const so = group(root, SOFA.x, 0, SOFA.z);
  const velvet = mat("#4f8f86", { rough: 0.9 });
  part(so, geo.rbox(2, 0.3, 0.8, 0.08), velvet, 0, 0.24, 0);
  part(so, geo.rbox(2, 0.62, 0.24, 0.11), velvet, 0, 0.6, -0.33);
  for (const s of [-1, 1]) {
    part(so, geo.rbox(0.24, 0.46, 0.82, 0.1), velvet, s * 0.98, 0.42, 0);
    part(so, geo.rbox(0.84, 0.16, 0.6, 0.07), mat("#5ca096", { rough: 0.9 }), s * 0.42, 0.42, 0.08, NS);
    for (const z of [-0.3, 0.3]) part(so, geo.cyl(0.03, 0.02, 0.1, 8), woodDark(), s * 0.9, 0.05, z, NS);
  }
  part(so, geo.rbox(0.36, 0.34, 0.12, 0.05), mat("#e9a83a", { rough: 0.95 }), -0.66, 0.64, -0.1, {
    rx: -0.3,
    rz: 0.12,
  });
  part(so, geo.rbox(0.34, 0.32, 0.12, 0.05), mat("#d9594f", { rough: 0.95 }), 0.64, 0.63, -0.1, { rx: -0.3, rz: -0.1 });
  ctx.physics.box(SOFA.x, 0.25, SOFA.z, 1.08, 0.25, 0.4);
  const seat = new THREE.Vector3(SOFA.x, 0.52, SOFA.z + 0.14);
  press(ctx, new THREE.Vector3(SOFA.x, 0, SOFA.z + 0.65), "🛋️", t("act.sit"), () => ctx.sitPlayer?.(seat, 0), {
    radius: 0.95,
  });

  stove(ctx, root);
  clock(ctx, root);

  // Books along the east wall, and a lamp beside the sofa.
  const sh = group(root, ROOM.x1 - 0.24, 0, -0.72, -Math.PI / 2);
  part(sh, geo.box(1.3, 0.05, 0.32), wood(), 0, 1.5, 0);
  part(sh, geo.box(1.3, 1.5, 0.03), woodDark(), 0, 0.75, -0.14, NS);
  for (const s of [-1, 1]) part(sh, geo.box(0.05, 1.5, 0.32), wood(), s * 0.64, 0.75, 0);
  const spines = ["#c94f4f", "#4f7dae", "#e2ae3c", "#5d8f48", "#8a5fae", "#f0e4cc", "#d98a3d"];
  for (let r = 0; r < 3; r++) {
    const y = 0.08 + r * 0.48;
    part(sh, geo.box(1.24, 0.04, 0.3), wood(), 0, y, 0, NS);
    let x = -0.58;
    for (let i = 0; x < (r === 1 ? 0.15 : 0.52); i++) {
      const bw = 0.045 + ((i * 7 + r * 3) % 4) * 0.012;
      const bh = 0.26 + ((i * 5 + r) % 4) * 0.03;
      part(
        sh,
        geo.box(bw, bh, 0.2),
        mat(spines[(i + r * 2) % spines.length], { rough: 0.9 }),
        x,
        y + 0.02 + bh / 2,
        0.01,
        NS,
      );
      x += bw + 0.008;
    }
  }
  part(sh, geo.sphere(0.1, 12, 10), mat("#7fb0d9", { rough: 0.5 }), 0.4, 0.72, 0.02, NS);
  ctx.physics.box(ROOM.x1 - 0.24, 0.75, -0.72, 0.17, 0.75, 0.66);
  const lamp = group(root, ROOM.x1 - 0.42, 0, 0.3);
  part(lamp, geo.cyl(0.14, 0.16, 0.03, 16), brass(), 0, 0.015, 0);
  part(lamp, geo.cyl(0.014, 0.014, 1.25, 8), brass(), 0, 0.64, 0);
  part(
    lamp,
    geo.cyl(0.12, 0.23, 0.26, 18),
    glows(mat("#ffe3b0", { emissive: "#ffc878", emissiveIntensity: 0.45 }), 1.6),
    0,
    1.32,
    0,
    NS,
  );
  ctx.physics.cylinder(ROOM.x1 - 0.42, 0.6, 0.3, 0.6, 0.12);
}

/** A bentwood chair with a cushion, facing `ry` (its seat is at 0.47 m). */
export function chair(root: THREE.Object3D, x: number, z: number, ry: number, cushion: string) {
  const g = group(root, x, 0, z, ry);
  part(g, geo.cyl(0.21, 0.2, 0.04, 16), woodDark(), 0, 0.42, 0);
  part(g, geo.cyl(0.19, 0.2, 0.05, 16), mat(cushion, { rough: 0.95 }), 0, 0.455, 0, NS);
  for (const [lx, lz] of [
    [0.14, 0.14],
    [-0.14, 0.14],
    [0.14, -0.14],
    [-0.14, -0.14],
  ])
    part(g, geo.cyl(0.018, 0.022, 0.42, 6), woodDark(), lx, 0.21, lz);
  part(g, geo.torus(0.17, 0.018, Math.PI), woodDark(), 0, 0.72, -0.18);
  for (const s of [-1, 1]) part(g, geo.cyl(0.018, 0.018, 0.32, 6), woodDark(), s * 0.17, 0.57, -0.18, NS);
  return g;
}

/** The Kachelofen: a tall tiled stove in the corner with a fire behind its little door. */
function stove(ctx: GameCtx, root: THREE.Object3D) {
  const x = MID + 0.62;
  const z = ROOM.z0 + 0.52;
  const g = group(root, x, 0, z);
  const tile = mat("#3f8f6e", { rough: 0.3 });
  const pale = mat("#58ad88", { rough: 0.3 });
  part(g, geo.rbox(0.9, 0.7, 0.72, 0.04), tile, 0, 0.4, 0);
  part(g, geo.rbox(0.98, 0.08, 0.8, 0.03), pale, 0, 0.78, 0);
  part(g, geo.rbox(0.72, 1.05, 0.56, 0.04), tile, 0, 1.32, 0);
  part(g, geo.rbox(0.84, 0.1, 0.68, 0.04), pale, 0, 1.88, 0);
  part(g, geo.sphere(0.12, 12, 8), pale, 0, 2, 0, NS);
  for (const ty of [1.08, 1.4, 1.7])
    for (const tx of [-0.22, 0, 0.22]) part(g, geo.rbox(0.19, 0.27, 0.03, 0.01), pale, tx, ty - 0.02, 0.28, NS);
  part(g, geo.rbox(0.36, 0.34, 0.04, 0.01), mat("#3a3230", { rough: 0.6 }), 0, 0.42, 0.36, NS);
  const fire = mat("#ff9a3c", { emissive: "#ff7a1a", emissiveIntensity: 1 }).clone();
  const glow = part(g, geo.rbox(0.26, 0.22, 0.03, 0.01), glows(fire, 1.5), 0, 0.42, 0.375, NS);
  glow.userData.dynamic = true;
  ctx.updaters.push(
    (_dt, time) => (fire.emissiveIntensity = 0.9 + Math.sin(time * 9) * 0.12 + Math.sin(time * 23) * 0.08),
  );
  // A little bench round it to warm up on.
  ctx.physics.box(x, 1, z, 0.48, 1, 0.38);
  press(
    ctx,
    new THREE.Vector3(x, 0, z + 0.75),
    "🔥",
    t("omi.warm"),
    () => {
      ctx.sfx.noise(0.5, { vol: 0.05, freq: 500, q: 0.7 });
      for (let i = 0; i < 7; i++)
        ctx.fx.sparkle.spawn(
          new THREE.Vector3(x + (Math.random() - 0.5) * 0.3, 0.45, z + 0.42),
          new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.5 + Math.random() * 0.6, 0.3 + Math.random() * 0.3),
          { life: 0.9, size: 0.03, color: i % 2 ? "#ffb347" : "#ff7a3c" },
        );
      ctx.fx.hearts.spawn(ctx.playerPos.clone().setY(1.25), new THREE.Vector3(0, 0.7, 0), {
        life: 1.1,
        size: 0.12,
        color: "#ff8a5c",
      });
    },
    { radius: 0.7 },
  );
}

/** A wall clock with a pendulum, on the partition. Pressing it: a waltz, of course. */
function clock(ctx: GameCtx, root: THREE.Object3D) {
  const g = group(root, MID + 0.16, 0, 1.75, Math.PI / 2);
  part(g, geo.rbox(0.36, 1.75, 0.22, 0.04), wood(), 0, 0.875, 0);
  part(g, geo.rbox(0.42, 0.08, 0.26, 0.03), woodDark(), 0, 1.76, 0, NS);
  part(g, geo.cyl(0.13, 0.13, 0.02, 20), white(), 0, 1.48, 0.115, { rx: Math.PI / 2, ...NS });
  part(g, geo.torus(0.13, 0.014), brass(), 0, 1.48, 0.12, NS);
  part(g, geo.box(0.012, 0.09, 0.006), woodDark(), 0, 1.52, 0.13, NS);
  part(g, geo.box(0.07, 0.012, 0.006), woodDark(), 0.03, 1.48, 0.13, NS);
  part(g, geo.box(0.2, 0.76, 0.01), mat("#4a2f1e", { rough: 0.6 }), 0, 0.88, 0.112, NS);
  const swing = group(g, 0, 1.22, 0.125);
  swing.userData.dynamic = true;
  part(swing, geo.box(0.014, 0.56, 0.008), brass(), 0, -0.28, 0, NS);
  part(swing, geo.cyl(0.055, 0.055, 0.012, 16), brass(), 0, -0.56, 0, { rx: Math.PI / 2, ...NS });
  ctx.updaters.push((_dt, time) => (swing.rotation.z = Math.sin(time * 3.1) * 0.11));
  ctx.physics.box(MID + 0.16, 0.9, 1.75, 0.12, 0.9, 0.2);
  press(
    ctx,
    new THREE.Vector3(MID + 0.65, 0, 1.75),
    "🕰️",
    t("act.ring"),
    () =>
      play(
        ctx.sfx,
        [
          [-7, 0, 1],
          [-3, 1, 1],
          [0, 2, 1],
          [0, 3, 1],
          [12, 4, 1],
          [12, 5, 1],
          [9, 7, 1],
          [9, 8, 2],
        ],
        { beat: 0.26, type: "sine", vol: 0.08 },
      ),
    { radius: 0.7 },
  );
}

function kitchen(ctx: GameCtx, root: THREE.Object3D) {
  const x0 = ROOM.x0 + 0.1;
  const x1 = MID - 0.12;
  const cx = (x0 + x1) / 2;
  const w = x1 - x0;
  const z = ROOM.z0 + 0.38;
  part(root, geo.box(w, 0.72, 0.56), mat("#f0e6cf", { rough: 0.8 }), cx, 0.36, z);
  part(root, geo.box(w + 0.02, 0.05, 0.62), wood(), cx, 0.75, z + 0.01);
  for (let i = 0; i < 4; i++) {
    const dx = x0 + (w * (i + 0.5)) / 4;
    part(root, geo.rbox(w / 4 - 0.06, 0.56, 0.03, 0.01), mat("#7fa694", { rough: 0.7 }), dx, 0.38, z + 0.285, NS);
    part(root, geo.sphere(0.02, 8, 6), brass(), dx + 0.16, 0.52, z + 0.31, NS);
  }
  ctx.physics.box(cx, 0.38, z, w / 2, 0.38, 0.32);
  // On top: a red kettle on the hob, jars, and a coffee mill.
  const top = 0.775;
  part(root, geo.rbox(0.56, 0.02, 0.42, 0.01), mat("#33363a", { rough: 0.4 }), x0 + 0.5, top + 0.01, z, NS);
  const k = group(root, x0 + 0.4, top + 0.02, z);
  part(k, geo.cyl(0.09, 0.12, 0.15, 16), mat("#d9594f", { rough: 0.35 }), 0, 0.075, 0);
  part(k, geo.torus(0.07, 0.012, Math.PI), woodDark(), 0, 0.17, 0, NS);
  part(k, geo.cyl(0.015, 0.026, 0.12, 8), mat("#d9594f", { rough: 0.35 }), 0.13, 0.1, 0, { rz: -0.9, ...NS });
  for (const [i, c] of ["#f0d59a", "#c98a4f", "#e9b5a0"].entries()) {
    part(root, geo.cyl(0.06, 0.06, 0.16, 12), mat(c, { rough: 0.6 }), x1 - 0.2 - i * 0.17, top + 0.08, z - 0.12, NS);
    part(root, geo.cyl(0.045, 0.045, 0.03, 12), wood(), x1 - 0.2 - i * 0.17, top + 0.175, z - 0.12, NS);
  }
  const mill = group(root, x1 - 0.35, top, z + 0.12);
  part(mill, geo.box(0.12, 0.13, 0.12), wood(), 0, 0.065, 0);
  part(mill, geo.sphere(0.055, 10, 8), brass(), 0, 0.14, 0, NS);
  part(mill, geo.box(0.12, 0.01, 0.014), mat("#33363a"), 0.04, 0.21, 0, NS);
}

/**
 * The wall over the sofa: a painting of the Riesenrad, and a frame for each keepsake photo from
 * Vienna's quests (hidden until there is one).
 */
function photoWall(ctx: GameCtx, north: THREE.Object3D) {
  // The wall's own frame starts at its west end, on the wall's middle line.
  const hang = (x: number, y: number, rz = 0) => {
    const g = group(north, x - ROOM.x0, y, 0.095);
    g.rotation.z = rz;
    return g;
  };
  const frame = (g: THREE.Object3D, w: number, h: number, c: string) => {
    part(g, geo.box(w + 0.12, h + 0.12, 0.03), mat(c, { rough: 0.6 }), 0, 0, 0, NS);
    part(g, geo.box(w + 0.05, h + 0.05, 0.032), mat("#fffaf0", { rough: 0.9 }), 0, 0, 0.002, NS);
  };
  const cake = hang(2.27, 1.52, 0.015);
  frame(cake, 0.6, 0.45, "#c98a3d");
  keepsakePicture(ctx, "cake", cake, { w: 0.58, h: 0.43, z: 0.02 });
  const snow = hang(3.24, 1.55, -0.02);
  frame(snow, 0.6, 0.45, "#4f7dae");
  keepsakePicture(ctx, "snow", snow, { w: 0.58, h: 0.43, z: 0.02 });

  const wheel = hang(-2.9, 1.55);
  frame(wheel, 0.5, 0.62, "#8a5f3a");
  const art = canvasTexture(160, 200, (g, w, h) => {
    g.fillStyle = "#a9d3ea";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#7fae6a";
    g.fillRect(0, h * 0.78, w, h);
    g.strokeStyle = "#8a4a3a";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(w / 2, h * 0.45, 58, 0, Math.PI * 2);
    g.moveTo(w / 2, h * 0.45);
    g.lineTo(w * 0.3, h * 0.84);
    g.moveTo(w / 2, h * 0.45);
    g.lineTo(w * 0.7, h * 0.84);
    g.stroke();
    g.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const x = w / 2 + Math.cos(a) * 58;
      const y = h * 0.45 + Math.sin(a) * 58;
      g.beginPath();
      g.moveTo(w / 2, h * 0.45);
      g.lineTo(x, y);
      g.stroke();
      g.fillStyle = "#c93a32";
      g.fillRect(x - 8, y - 6, 16, 13);
    }
  });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.48, 0.6),
    new THREE.MeshStandardMaterial({ map: art, roughness: 0.9 }),
  );
  m.position.z = 0.02;
  wheel.add(m);
}

/** Only in camera mode: a white ceiling with a crown moulding and a lamp. */
function ceiling(ctx: GameCtx) {
  const g = group(ctx.scene);
  const w = ROOM.x1 - ROOM.x0;
  const d = ROOM.z1 - ROOM.z0;
  const cx = (ROOM.x0 + ROOM.x1) / 2;
  part(g, geo.box(w + 0.15, 0.05, d + 0.15), white(), cx, H + 0.03, 0);
  for (const s of [-1, 1]) {
    part(g, geo.box(w, 0.1, 0.1), white(), cx, H - 0.04, s * (d / 2 - 0.12));
    part(g, geo.box(0.1, 0.1, d), white(), cx + s * (w / 2 - 0.12), H - 0.04, 0);
  }
  part(g, geo.cyl(0.36, 0.36, 0.04, 24), white(), TABLE.x, H - 0.01, TABLE.z);
  part(g, geo.cyl(0.012, 0.012, 0.6, 6), brass(), TABLE.x, H - 0.32, TABLE.z);
  part(
    g,
    geo.sphere(0.17, 16, 12),
    glows(mat("#fff0cc", { emissive: "#ffdc9a", emissiveIntensity: 0.6 }), 1.8),
    TABLE.x,
    H - 0.7,
    TABLE.z,
  );
  new PhotoRoof(ctx, g, H);
}
