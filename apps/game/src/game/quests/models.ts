import * as THREE from "three";
import { geo, glows, group, mat, part } from "../../engine/kit";
import { questById } from ".";

/**
 * Models of the things quests have her fetch: the same one is in her hand while she carries it
 * (`HeldItem` kind `thing`), on the stickers of her notebook (`ui/questPictures.ts`) and, where a
 * level wants it, in the world (the scarecrow in Jiji's field). Real size, in meters; held things
 * have their grip at the origin and face +z.
 */

/** Baba's old straw hat: a wide brim and a red band. */
export function strawHat() {
  const g = new THREE.Group();
  const straw = mat("#e8c66a", { rough: 0.9 });
  part(g, geo.cyl(0.2, 0.2, 0.015, 18), straw, 0, 0, 0, { shadow: false });
  part(g, geo.sphere(0.1, 14, 8), straw, 0, 0.02, 0, { sy: 0.75, shadow: false });
  part(g, geo.cyl(0.102, 0.102, 0.03, 16), mat("#d6453d", { rough: 0.6 }), 0, 0.02, 0, { shadow: false });
  return g;
}

/** Jiji's old checked shirt, held up by its shoulders. */
export function oldShirt() {
  const g = new THREE.Group();
  const cloth = mat("#5b8fd6", { rough: 0.9 });
  const check = mat("#f4efe2", { rough: 0.9 });
  part(g, geo.rbox(0.3, 0.32, 0.04, 0.02), cloth, 0, -0.17, 0.04, { shadow: false });
  for (const s of [-1, 1])
    part(g, geo.rbox(0.12, 0.2, 0.035, 0.015), cloth, s * 0.19, -0.12, 0.04, { rz: s * 0.5, shadow: false });
  for (let i = 0; i < 3; i++) part(g, geo.box(0.3, 0.02, 0.045), check, 0, -0.07 - i * 0.1, 0.04, { shadow: false });
  part(g, geo.box(0.02, 0.32, 0.045), check, 0.07, -0.17, 0.04, { shadow: false });
  part(g, geo.box(0.02, 0.32, 0.045), check, -0.07, -0.17, 0.04, { shadow: false });
  // The collar.
  part(g, geo.torus(0.06, 0.016, Math.PI), mat("#f4efe2", { rough: 0.9 }), 0, -0.02, 0.05, {
    rz: Math.PI,
    shadow: false,
  });
  return g;
}

/** A bundle of rice straw, tied in the middle. */
export function strawBundle() {
  const g = new THREE.Group();
  const straw = mat("#e3c26a", { rough: 0.95 });
  part(g, geo.cyl(0.07, 0.09, 0.42, 10), straw, 0, 0.05, 0.06, { rx: 1.2, shadow: false });
  part(
    g,
    geo.cone(0.1, 0.12, 10),
    mat("#d9b65b", { rough: 0.95 }),
    0,
    0.05 - 0.27 * Math.cos(1.2),
    0.06 - 0.27 * Math.sin(1.2),
    {
      rx: 1.2 + Math.PI,
      shadow: false,
    },
  );
  part(g, geo.torus(0.078, 0.012), mat("#8a5a3c", { rough: 0.8 }), 0, 0.05, 0.06, {
    rx: 1.2 + Math.PI / 2,
    shadow: false,
  });
  return g;
}

/** An old tin bucket from the shed (the scarecrow's head). */
export function bucket() {
  const g = new THREE.Group();
  const tin = mat("#9aa7b2", { rough: 0.45 });
  part(g, geo.cyl(0.13, 0.1, 0.22, 14), tin, 0, -0.1, 0.06, { shadow: false });
  part(g, geo.torus(0.13, 0.012), mat("#7d8a95", { rough: 0.45 }), 0, 0.01, 0.06, { rx: Math.PI / 2, shadow: false });
  part(g, geo.torus(0.12, 0.008, Math.PI), mat("#5f6870", { rough: 0.4 }), 0, 0.01, 0.06, { shadow: false });
  return g;
}

export type ScarecrowFace = "smile" | "grin" | "wink" | "oh";
export const SCARECROW_FACES: readonly ScarecrowFace[] = ["smile", "grin", "wink", "oh"];

/** A face drawn on the bucket's side: black eyes, rosy cheeks and a mouth. */
export function scarecrowFace(face: ScarecrowFace) {
  const g = new THREE.Group();
  const ink = mat("#2b1d1b", { rough: 0.6 });
  const cheek = mat("#ff9fb0", { rough: 0.8 });
  for (const s of [-1, 1]) {
    if (face === "wink" && s > 0)
      part(g, geo.torus(0.025, 0.007, Math.PI), ink, s * 0.055, 0.035, 0, { shadow: false });
    else part(g, geo.sphere(face === "oh" ? 0.024 : 0.019, 8, 6), ink, s * 0.055, 0.03, 0, { sz: 0.4, shadow: false });
    part(g, geo.sphere(0.022, 8, 6), cheek, s * 0.085, -0.01, -0.003, { sz: 0.3, shadow: false });
  }
  if (face === "oh") part(g, geo.torus(0.02, 0.008), ink, 0, -0.035, 0, { shadow: false });
  else if (face === "grin") {
    part(g, geo.sphere(0.04, 12, 8), mat("#d6453d", { rough: 0.6 }), 0, -0.035, 0, {
      sy: 0.55,
      sz: 0.3,
      shadow: false,
    });
  } else part(g, geo.torus(0.035, 0.008, Math.PI), ink, 0, -0.015, 0, { rz: Math.PI, shadow: false });
  return g;
}

/**
 * The scarecrow: a post with a crossbar, the old shirt over it, straw sticking out of the sleeves,
 * the bucket upside down for a head with `face` on it, and Baba's straw hat on top. About 1.9 m.
 * Its parts are named (`post`, `shirt`, `straw`, `head`, `hat`) so a level can show them one by one.
 */
export function scarecrow(face: ScarecrowFace = "smile") {
  const g = new THREE.Group();
  const wood = mat("#8a6a48", { rough: 0.85 });
  const post = group(g);
  post.name = "post";
  part(post, geo.cyl(0.04, 0.05, 1.75, 8), wood, 0, 0.875, 0);
  part(post, geo.cyl(0.03, 0.03, 1.2, 8), wood, 0, 1.3, 0, { rz: Math.PI / 2 });
  const shirt = group(g, 0, 1.38, 0);
  shirt.name = "shirt";
  const cloth = mat("#5b8fd6", { rough: 0.9 });
  const check = mat("#f4efe2", { rough: 0.9 });
  part(shirt, geo.rbox(0.42, 0.5, 0.2, 0.06), cloth, 0, -0.22, 0);
  for (let i = 0; i < 3; i++) part(shirt, geo.box(0.43, 0.03, 0.21), check, 0, -0.1 - i * 0.14, 0, { shadow: false });
  for (const s of [-1, 1]) part(shirt, geo.rbox(0.36, 0.14, 0.15, 0.05), cloth, s * 0.36, -0.08, 0);
  const straw = group(g, 0, 1.3, 0);
  straw.name = "straw";
  const hay = mat("#e3c26a", { rough: 0.95 });
  for (const s of [-1, 1]) {
    part(straw, geo.cone(0.09, 0.22, 8), hay, s * 0.62, 0, 0, { rz: (s * Math.PI) / 2 });
    part(straw, geo.cone(0.06, 0.16, 6), hay, s * 0.06, -0.62, 0.02, { rx: Math.PI, rz: s * 0.4 });
  }
  part(straw, geo.cone(0.08, 0.12, 8), hay, 0, 0.12, 0, { shadow: false });
  const head = group(g, 0, 1.62, 0);
  head.name = "head";
  const tin = mat("#9aa7b2", { rough: 0.45 });
  part(head, geo.cyl(0.15, 0.18, 0.28, 16), tin, 0, 0, 0);
  part(head, geo.torus(0.18, 0.014), mat("#7d8a95", { rough: 0.45 }), 0, -0.14, 0, { rx: Math.PI / 2, shadow: false });
  const f = scarecrowFace(face);
  f.name = "face";
  f.position.set(0, 0, 0.166);
  f.rotation.x = -0.1;
  head.add(f);
  const hat = strawHat();
  hat.name = "hat";
  hat.scale.setScalar(1.45);
  hat.position.set(0, 1.79, 0);
  hat.rotation.z = 0.12;
  g.add(hat);
  return g;
}

/** A scarecrow's head with `face`, for the face picker. */
export function scarecrowHead(face: ScarecrowFace) {
  const g = scarecrow(face);
  for (const n of ["post", "shirt", "straw"]) g.getObjectByName(n)!.visible = false;
  return g;
}

/** Her toothbrush. */
export function toothbrush() {
  const g = new THREE.Group();
  part(g, geo.rbox(0.025, 0.02, 0.17, 0.008), mat("#ff8fb8", { rough: 0.4 }), 0, 0, 0.07, { shadow: false });
  part(g, geo.rbox(0.022, 0.03, 0.04, 0.006), mat("#ffffff", { rough: 0.7 }), 0, 0.022, 0.14, { shadow: false });
  part(g, geo.rbox(0.02, 0.012, 0.035, 0.004), mat("#8fd8ff", { rough: 0.7 }), 0, 0.04, 0.14, { shadow: false });
  return g;
}

/** Her clothes for the trip, folded in a stack. */
export function foldedClothes() {
  const g = new THREE.Group();
  for (const [i, c] of ["#ffb0c4", "#ffe08a", "#9fd3ff"].entries())
    part(g, geo.rbox(0.22, 0.05, 0.17, 0.02), mat(c, { rough: 0.9 }), 0, -0.03 + i * 0.05, 0.08, { shadow: false });
  return g;
}

/** Her passport: a red book with a gold emblem. */
export function passportBook() {
  const g = new THREE.Group();
  part(g, geo.rbox(0.1, 0.14, 0.018, 0.006), mat("#b4302f", { rough: 0.6 }), 0, 0, 0.05, { rx: -0.3, shadow: false });
  part(g, geo.cyl(0.022, 0.022, 0.004, 14), mat("#e8c66a", { rough: 0.4 }), 0, 0.01, 0.062, {
    rx: Math.PI / 2 - 0.3,
    shadow: false,
  });
  return g;
}

/** A small orange train ticket. */
export function ticket() {
  const g = new THREE.Group();
  part(g, geo.box(0.12, 0.06, 0.004), mat("#ffb347", { rough: 0.8 }), 0, 0.02, 0.05, { shadow: false });
  part(g, geo.box(0.06, 0.012, 0.005), mat("#6b4a33", { rough: 0.8 }), -0.015, 0.03, 0.05, { shadow: false });
  part(g, geo.sphere(0.008, 6, 4), mat("#6b4a33"), 0.035, 0.012, 0.052, { sz: 0.3, shadow: false });
  return g;
}

/** Her suitcase, open, with a pink shell and a yellow band. */
export function suitcase(open = true) {
  const g = new THREE.Group();
  const shell = mat("#ff9fb8", { rough: 0.45 });
  const lining = mat("#fff2e0", { rough: 0.9 });
  part(g, geo.rbox(0.62, 0.16, 0.42, 0.04), shell, 0, 0.08, 0);
  part(g, geo.box(0.56, 0.01, 0.36), lining, 0, 0.16, 0, { shadow: false });
  const lid = group(g, 0, 0.16, -0.21);
  lid.name = "lid";
  part(lid, geo.rbox(0.62, 0.42, 0.1, 0.04), shell, 0, 0.21, -0.05);
  part(lid, geo.box(0.56, 0.36, 0.01), lining, 0, 0.21, 0.005, { shadow: false });
  part(lid, geo.box(0.06, 0.42, 0.11), mat("#ffd35c", { rough: 0.5 }), 0, 0.21, -0.05, { shadow: false });
  lid.rotation.x = open ? -0.25 : Math.PI / 2;
  part(g, geo.box(0.06, 0.162, 0.43), mat("#ffd35c", { rough: 0.5 }), 0, 0.081, 0, { shadow: false });
  return g;
}

/** Her suitcase shut and standing on its end, with the pull handle out: rolling along beside Mama. */
export function rollingSuitcase() {
  const g = new THREE.Group();
  const box = suitcase(false);
  box.rotation.z = Math.PI / 2;
  box.position.set(0.13, 0.31, 0);
  g.add(box);
  const metal = mat("#5e5e66", { rough: 0.4 });
  for (const z of [-0.12, 0.12]) {
    part(g, geo.cyl(0.01, 0.01, 0.34, 6), metal, 0, 0.78, z, { shadow: false });
    part(g, geo.sphere(0.03, 8, 6), mat("#3d3d44"), 0, 0.03, z, { shadow: false });
  }
  part(g, geo.rbox(0.04, 0.035, 0.3, 0.015), mat("#3d3d44"), 0, 0.95, 0, { shadow: false });
  return g;
}

/** A teddy to take along. */
export function teddy() {
  const g = new THREE.Group();
  const fur = mat("#c98a55", { rough: 0.95 });
  const pale = mat("#f0d2a8", { rough: 0.95 });
  part(g, geo.sphere(0.06, 12, 10), fur, 0, 0, 0.06, { sy: 1.1, shadow: false });
  part(g, geo.sphere(0.05, 12, 10), fur, 0, 0.09, 0.06, { shadow: false });
  part(g, geo.sphere(0.022, 8, 6), pale, 0, 0.08, 0.105, { shadow: false });
  for (const s of [-1, 1]) {
    part(g, geo.sphere(0.02, 8, 6), fur, s * 0.04, 0.135, 0.06, { shadow: false });
    part(g, geo.sphere(0.007, 6, 4), mat("#2b1d1b"), s * 0.018, 0.1, 0.105, { shadow: false });
    part(g, geo.sphere(0.022, 8, 6), fur, s * 0.06, 0.0, 0.075, { shadow: false });
  }
  return g;
}

/** An onigiri for the train. */
export function onigiri() {
  const g = new THREE.Group();
  part(g, geo.cone(0.07, 0.11, 3), mat("#ffffff", { rough: 0.9 }), 0, 0.02, 0.06, {
    rx: Math.PI / 2,
    rz: Math.PI,
    sy: 0.5,
    shadow: false,
  });
  part(g, geo.box(0.06, 0.04, 0.03), mat("#2f4a35", { rough: 0.8 }), 0, -0.015, 0.06, { shadow: false });
  return g;
}

/** A photo of the cat, in a little frame. */
export function catPhoto() {
  const g = new THREE.Group();
  part(g, geo.rbox(0.12, 0.1, 0.012, 0.004), mat("#ffffff", { rough: 0.8 }), 0, 0.03, 0.05, { shadow: false });
  part(g, geo.box(0.1, 0.075, 0.004), mat("#9fd3ff", { rough: 0.8 }), 0, 0.034, 0.057, { shadow: false });
  part(g, geo.sphere(0.022, 10, 8), mat("#f5a642", { rough: 0.8 }), 0, 0.026, 0.06, { sz: 0.3, shadow: false });
  for (const s of [-1, 1])
    part(g, geo.cone(0.009, 0.016, 4), mat("#f5a642", { rough: 0.8 }), s * 0.012, 0.048, 0.06, { shadow: false });
  return g;
}

/** A bouncy ball. */
export function toyBall() {
  const g = new THREE.Group();
  part(g, geo.sphere(0.07, 14, 10), mat("#ff6b6b", { rough: 0.4 }), 0, 0.02, 0.07, { shadow: false });
  part(g, geo.torus(0.07, 0.012), mat("#ffd166", { rough: 0.4 }), 0, 0.02, 0.07, { rx: 0.4, shadow: false });
  return g;
}

/** Vienna's giant Ferris wheel, small. */
export function riesenrad() {
  const g = new THREE.Group();
  const red = mat("#d6453d", { rough: 0.5 });
  const steel = mat("#7b8590", { rough: 0.5 });
  part(g, geo.torus(0.5, 0.03), steel, 0, 0.62, 0, { shadow: false });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    part(g, geo.box(0.02, 0.5, 0.02), steel, Math.cos(a) * 0.25, 0.62 + Math.sin(a) * 0.25, 0, { rz: a - Math.PI / 2 });
    part(g, geo.rbox(0.1, 0.08, 0.08, 0.02), red, Math.cos(a) * 0.52, 0.62 + Math.sin(a) * 0.52 - 0.05, 0);
  }
  for (const s of [-1, 1]) part(g, geo.box(0.04, 0.68, 0.04), steel, s * 0.17, 0.3, 0, { rz: s * 0.25 });
  return g;
}

/** A Bangkok tuk-tuk, small. */
export function tukTuk() {
  const g = new THREE.Group();
  const body = mat("#2f9e8f", { rough: 0.5 });
  part(g, geo.rbox(0.5, 0.22, 0.34, 0.06), body, 0, 0.2, -0.05);
  part(g, geo.rbox(0.26, 0.2, 0.3, 0.06), mat("#ffd23f", { rough: 0.5 }), 0, 0.2, 0.3);
  part(g, geo.rbox(0.54, 0.05, 0.6, 0.03), mat("#d6453d", { rough: 0.5 }), 0, 0.58, 0.06);
  for (const [x, z] of [
    [-0.22, -0.12],
    [0.22, -0.12],
    [-0.13, 0.26],
    [0.13, 0.26],
  ])
    part(g, geo.box(0.025, 0.3, 0.025), mat("#5e5e66"), x, 0.42, z);
  for (const [x, z] of [
    [-0.25, -0.15],
    [0.25, -0.15],
    [0, 0.38],
  ])
    part(g, geo.cyl(0.07, 0.07, 0.05, 12), mat("#2b2b30"), x, 0.07, z, { rz: Math.PI / 2 });
  return g;
}

/** Konan's little train, from the front. */
export function trainFront() {
  const g = new THREE.Group();
  part(g, geo.rbox(0.5, 0.5, 0.9, 0.1), mat("#f4efe2", { rough: 0.5 }), 0, 0.35, 0);
  part(g, geo.box(0.52, 0.08, 0.92), mat("#3f8f8a", { rough: 0.5 }), 0, 0.2, 0);
  part(g, geo.box(0.4, 0.16, 0.02), mat("#8fd3ff", { rough: 0.2 }), 0, 0.46, 0.45);
  for (const s of [-1, 1]) part(g, geo.sphere(0.03, 8, 6), mat("#ffe7a0"), s * 0.15, 0.24, 0.46);
  return g;
}

/** A corkboard with pinned pictures (Jiji's travel wall). */
export function travelBoard() {
  const g = new THREE.Group();
  part(g, geo.rbox(0.8, 0.55, 0.03, 0.01), mat("#c9955f", { rough: 0.95 }), 0, 0.3, 0);
  for (const [x, c, r] of [
    [-0.2, "#9fd3ff", 0.08],
    [0.2, "#ffd166", -0.06],
  ] as const) {
    part(g, geo.box(0.3, 0.22, 0.01), mat("#ffffff", { rough: 0.8 }), x, 0.3, 0.02, { rz: r });
    part(g, geo.box(0.26, 0.17, 0.012), mat(c, { rough: 0.8 }), x, 0.31, 0.022, { rz: r });
    part(g, geo.sphere(0.018, 8, 6), mat("#d6453d"), x, 0.42, 0.03);
  }
  return g;
}

/** Models by `QuestPic` that aren't people (`ui/questPictures.ts` adds those). */
/** A goldfish: a round body, a fan of a tail and two dots for eyes. Swims toward +z, 12 cm long. */
export function goldfish(color = "#ff6a3d", belly = "#ffd9b0") {
  const g = new THREE.Group();
  const m = mat(color, { rough: 0.45 });
  part(g, geo.sphere(0.035, 12, 8), m, 0, 0, 0.01, { sx: 0.75, sz: 1.35, shadow: false });
  part(g, geo.sphere(0.026, 10, 6), mat(belly, { rough: 0.5 }), 0, -0.012, 0.018, { sx: 0.7, sz: 1.2, shadow: false });
  const tail = group(g, 0, 0, -0.035);
  tail.name = "tail";
  for (const s of [-1, 1])
    part(tail, geo.sphere(0.022, 8, 6), m, s * 0.01, 0.008, -0.022, { sx: 0.35, sz: 1.3, ry: s * 0.4, shadow: false });
  part(g, geo.sphere(0.016, 8, 6), m, 0, 0.032, -0.002, { sx: 0.25, sz: 1.2, shadow: false });
  for (const s of [-1, 1]) part(g, geo.sphere(0.007, 6, 4), mat("#2b1d1b"), s * 0.022, 0.008, 0.038, { shadow: false });
  return g;
}

/** Goldfish going home: two of them in a bag of water, on a red string. */
export function goldfishBag() {
  const g = new THREE.Group();
  const water = new THREE.MeshStandardMaterial({
    color: "#bfe9f5",
    transparent: true,
    opacity: 0.42,
    roughness: 0.15,
    depthWrite: false,
  });
  part(g, geo.sphere(0.1, 16, 12), water, 0, -0.18, 0.05, { sy: 1.1, shadow: false });
  part(g, geo.cone(0.05, 0.08, 10), mat("#e6f6fb", { rough: 0.3 }), 0, -0.05, 0.05, { shadow: false });
  part(g, geo.cyl(0.004, 0.004, 0.12, 5), mat("#e0465c"), 0, -0.01, 0.05, { shadow: false });
  part(g, geo.torus(0.022, 0.006), mat("#e0465c"), 0, -0.07, 0.05, { rx: Math.PI / 2, shadow: false });
  for (const [x, y, z, r, c] of [
    [-0.025, -0.15, 0.06, 1.2, "#ff6a3d"],
    [0.03, -0.21, 0.05, -1.4, "#ffffff"],
  ] as const) {
    const f = goldfish(c, c === "#ffffff" ? "#ff8a5c" : undefined);
    f.position.set(x, y, z);
    f.rotation.y = r;
    f.scale.setScalar(0.95);
    g.add(f);
  }
  return g;
}

/** A white fox mask with red marks (the big prize at the rings). */
export function foxMask() {
  const g = new THREE.Group();
  const white = mat("#fffaf0", { rough: 0.55 });
  const red = mat("#e0465c", { rough: 0.6 });
  const ink = mat("#2b1d1b", { rough: 0.6 });
  const f = group(g, 0, 0.06, 0.06);
  part(f, geo.sphere(0.1, 18, 12), white, 0, 0, 0, { sy: 0.95, sz: 0.55, shadow: false });
  part(f, geo.sphere(0.045, 12, 8), white, 0, -0.035, 0.05, { sy: 0.7, sz: 1.1, shadow: false });
  part(f, geo.sphere(0.012, 8, 6), ink, 0, -0.022, 0.098, { shadow: false });
  for (const s of [-1, 1]) {
    part(f, geo.cone(0.038, 0.09, 8), white, s * 0.062, 0.105, 0, { rz: -s * 0.25, sz: 0.5, shadow: false });
    part(f, geo.cone(0.022, 0.06, 8), red, s * 0.062, 0.102, 0.014, { rz: -s * 0.25, sz: 0.5, shadow: false });
    // Closed, smiling eyes with a red flick.
    part(f, geo.torus(0.02, 0.005, Math.PI), ink, s * 0.042, 0.012, 0.052, { ry: s * 0.4, shadow: false });
    part(f, geo.sphere(0.012, 8, 6), red, s * 0.074, 0.03, 0.036, { sx: 1.3, sy: 0.5, rz: s * 0.6, shadow: false });
    for (const k of [0, 1])
      part(f, geo.box(0.032, 0.005, 0.004), red, s * 0.066, -0.028 - k * 0.018, 0.047 - k * 0.004, {
        ry: s * 0.7,
        rz: s * (0.15 + k * 0.2),
        shadow: false,
      });
  }
  part(f, geo.sphere(0.013, 8, 6), red, 0, 0.055, 0.05, { sy: 1.5, sz: 0.5, shadow: false });
  return g;
}

export type Candy = "candyApple" | "candyBerry" | "candyMikan";
export const CANDIES: readonly Candy[] = ["candyApple", "candyBerry", "candyMikan"];

/** Fruit in shiny candy, on a stick. */
export function candy(kind: Candy) {
  const g = new THREE.Group();
  part(g, geo.cyl(0.007, 0.007, 0.2, 6), mat("#e8cfa0", { rough: 0.8 }), 0, 0.03, 0.04, { shadow: false });
  const shine = mat("#ffffff", { rough: 0.2, emissive: "#ffffff", emissiveIntensity: 0.25 });
  const y = 0.17;
  if (kind === "candyApple") {
    part(g, geo.sphere(0.065, 16, 12), mat("#d9202e", { rough: 0.12 }), 0, y, 0.04, { sy: 0.92, shadow: false });
    part(g, geo.cyl(0.04, 0.03, 0.02, 12), mat("#a81522", { rough: 0.15 }), 0, y - 0.055, 0.04, { shadow: false });
    part(g, geo.sphere(0.013, 8, 6), shine, -0.026, y + 0.026, 0.09, { shadow: false });
  } else if (kind === "candyBerry") {
    for (const [i, s] of [1, 0.88, 0.74].entries()) {
      const by = y - 0.045 + i * 0.066;
      part(g, geo.sphere(0.036, 12, 10), mat("#f0344c", { rough: 0.15 }), 0, by, 0.04, { sx: s, sz: s, shadow: false });
      part(g, geo.sphere(0.008, 6, 4), shine, -0.014 * s, by + 0.013, 0.04 + 0.031 * s, { shadow: false });
    }
  } else {
    part(g, geo.sphere(0.06, 16, 12), mat("#ff9a2e", { rough: 0.15 }), 0, y, 0.04, { sy: 0.85, shadow: false });
    part(g, geo.sphere(0.018, 8, 6), mat("#4f9a58", { rough: 0.6 }), 0, y + 0.052, 0.04, { sy: 0.4, shadow: false });
    part(g, geo.sphere(0.012, 8, 6), shine, -0.024, y + 0.02, 0.085, { shadow: false });
  }
  return g;
}

/** A paper lantern (chouchin), lit: red with black rims, `h` tall. Origin in its middle. */
export function paperLantern(h = 0.5, color = "#ff5a45") {
  const g = new THREE.Group();
  const paper = glows(mat(color, { rough: 0.8, emissive: color, emissiveIntensity: 0.35 }), 1.6);
  const rim = mat("#2b2226", { rough: 0.6 });
  part(g, geo.sphere(0.5, 18, 12), paper, 0, 0, 0, { sx: h * 0.8, sy: h, sz: h * 0.8, shadow: false });
  for (const s of [-1, 1])
    part(g, geo.cyl(0.19, 0.19, 0.1, 14), rim, 0, s * h * 0.47, 0, { sx: h, sy: h, sz: h, shadow: false });
  return g;
}

/** A firework, for the sticker: petals of light round a bright middle. */
export function firework() {
  const g = new THREE.Group();
  const cols = ["#ff5f7e", "#ffd34d", "#5fc8ff"];
  part(g, geo.sphere(0.05, 10, 8), mat("#fff6d0", { emissive: "#ffe9a0", emissiveIntensity: 0.5 }), 0, 0, 0);
  for (let ring = 0; ring < 3; ring++)
    for (let i = 0; i < 12; i++) {
      const a = ((i + ring * 0.5) / 12) * Math.PI * 2;
      const r = 0.16 + ring * 0.13;
      part(
        g,
        geo.capsule(0.018, 0.06, 4, 8),
        mat(cols[ring], { emissive: cols[ring], emissiveIntensity: 0.35 }),
        Math.cos(a) * r,
        Math.sin(a) * r,
        0,
        { rz: a - Math.PI / 2 },
      );
    }
  return g;
}

export const THING_MODELS = {
  strawHat,
  shirt: oldShirt,
  straw: strawBundle,
  bucket,
  scarecrow: () => scarecrow(),
  faceSmile: () => scarecrowHead("smile"),
  faceGrin: () => scarecrowHead("grin"),
  faceWink: () => scarecrowHead("wink"),
  faceOh: () => scarecrowHead("oh"),
  suitcase: () => suitcase(),
  toothbrush,
  clothes: foldedClothes,
  passport: passportBook,
  ticket,
  train: trainFront,
  teddy,
  onigiri,
  catPhoto,
  ball: toyBall,
  vienna: riesenrad,
  bangkok: tukTuk,
  travelWall: travelBoard,
  lantern: () => paperLantern(),
  goldfish: goldfishBag,
  foxMask,
  candyApple: () => candy("candyApple"),
  candyBerry: () => candy("candyBerry"),
  candyMikan: () => candy("candyMikan"),
  firework,
} as const;

/**
 * What she holds while she carries a quest's thing (`ThingDef.carry`). A `thing` that isn't in the
 * quest is a model by name (which candy she picked).
 */
export function thingModel(quest: string, thing: string): THREE.Object3D {
  const pic = questById(quest)
    ?.steps.flatMap((s) => s.things)
    .find((x) => x.id === thing)?.pic;
  const make = (THING_MODELS as Record<string, () => THREE.Object3D>)[pic ?? thing];
  return make ? make() : new THREE.Group();
}
