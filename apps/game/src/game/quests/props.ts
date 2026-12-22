import * as THREE from "three";
import { geo, group, mat, part } from "../../engine/kit";

/** Small things that show up both in a quest's level and as its stickers (`ui/questPictures.ts`). */

/**
 * Three picture cards held like a hand of cards, facing +z, the middle of their bottom edge at the
 * origin: what someone holds out when she gets to choose (`StepDef.choose`), and that step's sticker.
 */
export function planCards(): THREE.Group {
  const g = new THREE.Group();
  const cards = [
    { a: 0.42, paper: "#fff6e2", pic: "#ffb02e" },
    { a: 0, paper: "#ffffff", pic: "#3fb6c4" },
    { a: -0.42, paper: "#fff0f3", pic: "#ff6f91" },
  ];
  cards.forEach(({ a, paper, pic }, i) => {
    const c = group(g, 0, 0, i * 0.012);
    c.rotation.z = a;
    part(c, geo.rbox(0.17, 0.24, 0.01, 0.004), mat(paper, { rough: 0.8 }), 0, 0.17, 0, { shadow: false });
    part(c, geo.rbox(0.13, 0.15, 0.004, 0.002), mat(pic, { rough: 0.8 }), 0, 0.185, 0.006, { shadow: false });
    // A star, a wave and a heart would be too small to read: a white dot is enough.
    part(c, geo.sphere(0.035, 12, 8), mat("#ffffff", { rough: 0.8 }), 0, 0.185, 0.008, { sz: 0.1, shadow: false });
  });
  return g;
}

/** Mango sticky rice: a mound of rice and slices of mango on a leaf-green plate. */
export function mangoRice() {
  const g = new THREE.Group();
  part(g, geo.cyl(0.17, 0.13, 0.025, 20), mat("#5fae62", { rough: 0.6 }), 0, 0.013, 0);
  part(g, geo.sphere(0.08, 14, 10), mat("#fffdf6", { rough: 0.9 }), -0.065, 0.04, 0, { sy: 0.75 });
  const mango = mat("#ffae22", { rough: 0.45 });
  for (let i = 0; i < 4; i++)
    part(g, geo.sphere(0.06, 12, 8), mango, 0.02 + i * 0.033, 0.05, 0, { sx: 0.32, sy: 0.65, sz: 1.35, rz: -0.35 });
  return g;
}
