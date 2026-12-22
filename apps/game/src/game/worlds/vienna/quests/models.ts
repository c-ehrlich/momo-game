import * as THREE from "three";
import { geo, glows, group, mat, part } from "../../../../engine/kit";
import type { MsgKey } from "../../../../i18n";

/**
 * Small things Vienna's quests are about, at real size: what the Kaffeehaus serves (`CAKES`,
 * `melange`, `serviceTray`), and the landmarks on Omi's postcard. The café uses them on the tray and
 * the picture menu, Omi's door is `lionDoor` itself, and the notebook's stickers (`ui/questPictures.ts`,
 * in the main bundle) draw them too, so this only uses the engine's kit, not Vienna's.
 */

export type CakeId = "sacher" | "strudel" | "gugelhupf" | "krapfen";

export const CAKES = [
  { id: "sacher", name: "cafe.sacher" },
  { id: "strudel", name: "cafe.strudel" },
  { id: "gugelhupf", name: "cafe.gugelhupf" },
  { id: "krapfen", name: "cafe.krapfen" },
] as const satisfies readonly { id: CakeId; name: MsgKey }[];

const china = () => mat("#fdfaf4", { rough: 0.35 });
const cream = () => mat("#fff7e6", { rough: 0.8 });
const silver = () => mat("#c9cbcc", { rough: 0.25 });
const NS = { shadow: false };

/** A cake on its plate (18 cm across). */
export function cake(id: CakeId) {
  const g = new THREE.Group();
  part(g, geo.cyl(0.09, 0.065, 0.012, 20), china(), 0, 0.006, 0);
  part(g, geo.torus(0.086, 0.004), mat("#c94f5f", { rough: 0.4 }), 0, 0.013, 0, { rx: Math.PI / 2, ...NS });
  const top = 0.014;
  if (id === "sacher") {
    // A slice: dark glaze, a line of jam, a chocolate seal and a spoon of whipped cream.
    const wedge = (r: number, h: number) =>
      new THREE.CylinderGeometry(r, r, h, 6, 1, false, -0.42, 0.84).translate(0, 0, -r * 0.6);
    part(g, wedge(0.115, 0.05), mat("#5a3322", { rough: 0.75 }), -0.015, top + 0.025, 0);
    part(g, wedge(0.1165, 0.006), mat("#d8762e", { rough: 0.4 }), -0.015, top + 0.028, 0, NS);
    part(g, wedge(0.118, 0.01), mat("#2f1a12", { rough: 0.25 }), -0.015, top + 0.054, 0, NS);
    part(g, geo.cyl(0.015, 0.015, 0.006, 12), mat("#6b3b22", { rough: 0.3 }), -0.015, top + 0.061, 0.018, NS);
    for (const [y, r] of [
      [0.014, 0.024],
      [0.032, 0.017],
      [0.046, 0.009],
    ])
      part(g, geo.sphere(r, 10, 8), cream(), 0.052, top + y, 0.026, NS);
  } else if (id === "strudel") {
    const crust = mat("#e2ab5c", { rough: 0.7 });
    part(g, geo.rbox(0.125, 0.05, 0.062, 0.022), crust, 0, top + 0.027, 0);
    // The cut end shows the apples; sugar on top.
    part(g, geo.rbox(0.006, 0.036, 0.046, 0.002), mat("#f6dd9a", { rough: 0.6 }), 0.062, top + 0.027, 0, NS);
    for (const [z, y] of [
      [-0.011, 0.02],
      [0.01, 0.031],
      [0.012, 0.017],
    ])
      part(g, geo.sphere(0.006, 6, 5), mat("#6b3a24"), 0.065, top + y, z, NS);
    for (let i = 0; i < 4; i++)
      part(g, geo.box(0.01, 0.004, 0.05), mat("#c98a3f", { rough: 0.7 }), -0.045 + i * 0.027, top + 0.052, 0, {
        ry: 0.35,
        ...NS,
      });
    part(g, geo.rbox(0.09, 0.005, 0.034, 0.002), mat("#ffffff", { rough: 1 }), -0.01, top + 0.054, 0, NS);
  } else if (id === "gugelhupf") {
    // A little ring cake with flutes, dusted with sugar.
    const dough = mat("#d9964a", { rough: 0.75 });
    part(g, geo.cyl(0.036, 0.062, 0.062, 16), dough, 0, top + 0.031, 0);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      part(g, geo.capsule(0.015, 0.042, 3, 8), dough, Math.cos(a) * 0.046, top + 0.033, Math.sin(a) * 0.046, {
        rx: Math.sin(a) * -0.36,
        rz: Math.cos(a) * 0.36,
        ...NS,
      });
    }
    part(g, geo.torus(0.024, 0.014), mat("#fffdf8", { rough: 1 }), 0, top + 0.06, 0, { rx: Math.PI / 2, ...NS });
    part(g, geo.cyl(0.013, 0.013, 0.01, 10), mat("#8a5426"), 0, top + 0.066, 0, NS);
  } else {
    // A Krapfen: a round doughnut with a pale belt, sugar and a dot of apricot jam.
    part(g, geo.sphere(0.056, 18, 14), mat("#d48a3a", { rough: 0.7 }), 0, top + 0.038, 0, { sy: 0.74 });
    part(g, geo.cyl(0.0566, 0.0566, 0.012, 20), mat("#f4d49a", { rough: 0.8 }), 0, top + 0.037, 0, NS);
    part(g, geo.sphere(0.047, 16, 8), mat("#fffdf8", { rough: 1 }), 0, top + 0.052, 0, { sy: 0.66, ...NS });
    part(g, geo.sphere(0.011, 8, 6), mat("#f08a24", { rough: 0.3 }), 0.012, top + 0.083, 0.01, { sy: 0.6, ...NS });
  }
  return g;
}

/** A Wiener Melange: cup and saucer, and a hill of milk foam. */
export function melange() {
  const g = new THREE.Group();
  part(g, geo.cyl(0.075, 0.055, 0.01, 20), china(), 0, 0.005, 0);
  part(g, geo.cyl(0.05, 0.032, 0.06, 18), china(), 0, 0.04, 0);
  part(g, geo.torus(0.05, 0.003), mat("#c94f5f", { rough: 0.4 }), 0, 0.07, 0, { rx: Math.PI / 2, ...NS });
  part(g, geo.torus(0.017, 0.006), china(), 0.052, 0.042, 0, NS);
  part(g, geo.cyl(0.046, 0.046, 0.006, 16), mat("#a8713f", { rough: 0.6 }), 0, 0.067, 0, NS);
  part(g, geo.sphere(0.038, 14, 8), cream(), 0, 0.069, 0, { sy: 0.45, ...NS });
  part(g, geo.sphere(0.012, 8, 6), mat("#8a5a34", { rough: 0.8 }), 0.006, 0.083, 0.006, { sy: 0.3, ...NS });
  part(g, geo.rbox(0.07, 0.004, 0.01, 0.002), silver(), -0.01, 0.014, 0.058, { ry: 0.2, ...NS });
  return g;
}

/** What they ordered on a silver tray (40 cm). `melange` and `cake` slide about on it while she carries it. */
export function serviceTray(id: CakeId) {
  const root = new THREE.Group();
  part(root, geo.cyl(0.2, 0.185, 0.012, 24), silver(), 0, 0.006, 0);
  part(root, geo.torus(0.198, 0.007), silver(), 0, 0.014, 0, { rx: Math.PI / 2, ...NS });
  const cup = melange();
  cup.position.set(-0.088, 0.013, 0.01);
  const plate = cake(id);
  plate.position.set(0.09, 0.013, 0.02);
  root.add(cup, plate);
  return { root, cup, plate };
}

/** A euro coin: 1 and 2 euros are gold and silver, the cents all gold. Lies flat, 12 cm across for a sticker. */
export function euroCoin(two: boolean) {
  const g = new THREE.Group();
  const gold = mat("#e9b93f", { rough: 0.3 });
  const steel = mat("#d5d8dc", { rough: 0.25 });
  part(g, geo.cyl(0.06, 0.06, 0.01, 28), two ? steel : gold, 0, 0, 0);
  part(g, geo.cyl(0.042, 0.042, 0.012, 24), two ? gold : steel, 0, 0, 0, NS);
  // A big 2 or 1, from strokes.
  const ink = mat("#8a6a2a", { rough: 0.5 });
  const bar = (x: number, z: number, w: number, d: number, ry = 0) =>
    part(g, geo.box(w, 0.004, d), ink, x, 0.007, z, { ry, ...NS });
  if (two) {
    bar(0, -0.02, 0.026, 0.007);
    bar(0.011, -0.011, 0.007, 0.02);
    bar(0, 0.005, 0.032, 0.007, 0.75);
    bar(0, 0.02, 0.03, 0.007);
  } else {
    bar(0, 0, 0.008, 0.046);
    bar(-0.006, -0.017, 0.014, 0.007, 0.7);
  }
  return g;
}

/** The Trinkbrunnen at the bend: Vienna's green iron drinking fountain, with its water running. */
export function fountainModel() {
  const g = new THREE.Group();
  const green = mat("#2f6b4a", { rough: 0.45 });
  part(g, geo.cyl(0.2, 0.24, 0.12, 12), green, 0, 0.06, 0);
  part(g, geo.cyl(0.14, 0.17, 1.0, 12), green, 0, 0.6, 0);
  part(g, geo.cyl(0.19, 0.15, 0.12, 12), green, 0, 1.12, 0);
  part(g, geo.sphere(0.1, 12, 8), green, 0, 1.24, 0);
  part(g, geo.box(0.05, 0.05, 0.18), mat("#d9a93f", { rough: 0.3 }), 0, 1.0, 0.18);
  part(g, geo.cyl(0.27, 0.2, 0.34, 12), green, 0, 0.2, 0.44);
  part(g, geo.cyl(0.23, 0.23, 0.02, 14), mat("#7fd0f0", { rough: 0.1 }), 0, 0.37, 0.44);
  part(g, geo.cyl(0.022, 0.03, 0.58, 8), mat("#a8e4ff", { rough: 0.1 }), 0, 0.68, 0.3, { rx: -0.16 });
  return g;
}

/** The carriage arch: a golden wall with a round-topped opening right through it. */
export function archModel() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-1.5, 0).lineTo(-1.5, 3).lineTo(1.5, 3).lineTo(1.5, 0).lineTo(0.8, 0).lineTo(0.8, 1.35);
  shape.absarc(0, 1.35, 0.8, 0, Math.PI, false);
  shape.lineTo(-0.8, 0);
  const wall = new THREE.ExtrudeGeometry(shape, { depth: 0.7, bevelEnabled: false, curveSegments: 14 });
  part(g, wall, mat("#e6b04f", { rough: 0.9 }), 0, 0, -0.35);
  const trim = mat("#f6ecd6", { rough: 0.9 });
  part(g, geo.box(3.2, 0.24, 0.9), trim, 0, 3.05, 0);
  part(g, geo.torus(0.88, 0.09, Math.PI), trim, 0, 1.35, 0.36);
  for (const s of [-1, 1]) part(g, geo.box(0.18, 1.35, 0.12), trim, s * 0.88, 0.67, 0.36);
  part(g, geo.box(0.28, 0.42, 0.2), trim, 0, 2.3, 0.4);
  return g;
}

/** A brass lion's head with a ring in its mouth, facing +z (about 24 cm). */
export function lionKnocker() {
  const g = new THREE.Group();
  const brass = mat("#e2ae3c", { rough: 0.35 });
  const dark = mat("#a9741f", { rough: 0.45 });
  // The mane: tufts all around.
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + 0.28;
    part(g, geo.sphere(0.034, 8, 6), dark, Math.cos(a) * 0.082, Math.sin(a) * 0.082, 0.012, NS);
  }
  part(g, geo.sphere(0.08, 16, 12), brass, 0, 0, 0.02, { sz: 0.75, ...NS });
  for (const s of [-1, 1]) {
    part(g, geo.sphere(0.024, 8, 6), brass, s * 0.055, 0.07, 0.035, NS);
    part(g, geo.sphere(0.027, 10, 8), brass, s * 0.02, -0.026, 0.078, NS);
    part(g, geo.sphere(0.0105, 8, 6), mat("#2b1d1b", { rough: 0.3 }), s * 0.03, 0.02, 0.077, NS);
  }
  part(g, geo.sphere(0.014, 8, 6), mat("#5a3416", { rough: 0.4 }), 0, 0, 0.096, { sx: 1.3, sy: 0.8, ...NS });
  const ring = group(g, 0, -0.045, 0.09);
  part(ring, geo.torus(0.055, 0.0095), brass, 0, -0.05, 0, { rx: -0.12, ...NS });
  return { root: g, ring };
}

/** Opening of Omi's door: width, height, and how far the stone portal stands out from the wall. */
export const DOOR = { w: 1.36, h: 2.3, deep: 1.35 };

/**
 * Omi's front door: a rounded stone portal standing out from the wall, with a warm-lit hall inside, a
 * fanlight, and two green leaves with a brass lion on each. Origin on the ground at the wall, facing
 * +z. `open(k)` swings the leaves inward; `ring` lifts the knockers' rings.
 */
export function lionDoor() {
  const g = new THREE.Group();
  const { w, h, deep } = DOOR;
  const stone = mat("#efe3cb", { rough: 0.9 });
  const trim = mat("#fbf3e2", { rough: 0.9 });
  const green = mat("#2f8a5b", { rough: 0.45 });
  const greenDark = mat("#226a46", { rough: 0.5 });
  const hall = glows(mat("#f0c58a", { rough: 0.9, emissive: "#ffb868", emissiveIntensity: 0.35 }), 1);
  const side = 0.34;
  const W = w + side * 2;
  const top = h + 0.62;
  // Sides, lintel, and the rounded gable over it.
  for (const s of [-1, 1]) {
    part(g, geo.box(side, top, deep), stone, (s * (w + side)) / 2, top / 2, deep / 2);
    part(g, geo.box(side + 0.08, 0.3, 0.12), trim, (s * (w + side)) / 2, 0.15, deep + 0.03, NS);
    part(g, geo.box(side - 0.1, top - 0.75, 0.06), trim, (s * (w + side)) / 2, top / 2, deep + 0.02, NS);
    part(g, geo.box(side + 0.08, 0.16, 0.12), trim, (s * (w + side)) / 2, top - 0.1, deep + 0.03, NS);
  }
  part(g, geo.box(W + 0.24, 0.16, deep + 0.14), trim, 0, top + 0.08, deep / 2 + 0.03);
  const gable = new THREE.CylinderGeometry(W / 2, W / 2, deep, 20, 1, false, -Math.PI / 2, Math.PI);
  gable.rotateX(Math.PI / 2);
  part(g, gable, stone, 0, top + 0.14, deep / 2, { sy: 0.42 });
  part(g, geo.torus(W / 2, 0.07, Math.PI), trim, 0, top + 0.14, deep, { sy: 0.42 });
  // A sunny oval in the gable.
  part(g, geo.cyl(0.19, 0.19, 0.06, 20), trim, 0, top + 0.3, deep + 0.01, { rx: Math.PI / 2, ...NS });
  part(g, geo.sphere(0.12, 14, 10), mat("#e2ae3c", { rough: 0.35 }), 0, top + 0.3, deep + 0.03, { sz: 0.5, ...NS });
  // Inside: the lit hall.
  part(g, geo.box(w, h + 0.62, 0.04), hall, 0, (h + 0.62) / 2, 0.42, NS);
  part(g, geo.box(w, 0.04, deep - 0.4), mat("#b5613d", { rough: 0.9 }), 0, 0.02, 0.4 + (deep - 0.4) / 2, NS);
  // The fanlight.
  const z = deep - 0.12;
  part(g, geo.box(w, 0.1, 0.12), greenDark, 0, h + 0.05, z, NS);
  part(
    g,
    geo.box(w, 0.42, 0.03),
    glows(mat("#ffe0a0", { rough: 0.3, emissive: "#ffd080", emissiveIntensity: 0.3 }), 1.4),
    0,
    h + 0.32,
    z,
    NS,
  );
  for (let i = -2; i <= 2; i++)
    part(g, geo.box(0.035, 0.52, 0.05), greenDark, i * 0.16, h + 0.3, z + 0.02, { rz: -i * 0.42, ...NS });

  // The two leaves, on hinges at the sides, in one moving group each.
  const leaves = [-1, 1].map((s) => {
    const leaf = group(g, (s * w) / 2, 0, z);
    leaf.userData.dynamic = true;
    const lw = w / 2 - 0.01;
    const cx = (-s * lw) / 2;
    part(leaf, geo.box(lw, h - 0.05, 0.07), green, cx, h / 2 + 0.02, 0);
    for (const [y, ph] of [
      [h * 0.24, h * 0.32],
      [h * 0.72, h * 0.42],
    ]) {
      part(leaf, geo.box(lw - 0.16, ph, 0.03), greenDark, cx, y, 0.035, NS);
      part(leaf, geo.box(lw - 0.24, ph - 0.09, 0.035), green, cx, y, 0.042, NS);
    }
    part(leaf, geo.box(lw - 0.06, 0.13, 0.02), mat("#e2ae3c", { rough: 0.35 }), cx, 0.14, 0.04, NS);
    const lion = lionKnocker();
    lion.root.scale.setScalar(1.5);
    // Where she can see them: her eyes are at about 0.9 m.
    lion.root.position.set(cx, 1.36, 0.075);
    leaf.add(lion.root);
    part(leaf, geo.sphere(0.035, 10, 8), mat("#e2ae3c", { rough: 0.35 }), -s * (lw - 0.07), 1.02, 0.07, NS);
    return { leaf, ring: lion.ring, s };
  });
  return {
    root: g,
    /** 0 = shut, 1 = wide open. */
    open(k: number) {
      for (const l of leaves) l.leaf.rotation.y = l.s * k * 1.42;
    },
    /** Knock: how far the rings swing out (radians). */
    ring(a: number) {
      for (const l of leaves) l.ring.rotation.x = -a;
    },
  };
}
