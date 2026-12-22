import * as THREE from "three";
import { geo, mat, part, group, mergeChildren } from "../../engine/kit";
import type { CatModel } from "./types";
import { spots } from "./spots";

const CAT_COATS = [
  { body: "#f2a65a", accent: "#ffffff" },
  { body: "#3b3540", accent: "#ffffff" },
  { body: "#b9b4ae", accent: "#7d7772" },
];

/** The game's cat: capsules, spheres and cones, one group per joint. */
export const classic: CatModel = {
  id: "classic",
  name: "Classic",
  about: "The current cat: a capsule with a ball for a head.",
  build(root, coatIdx) {
    const coat = CAT_COATS[coatIdx % CAT_COATS.length];
    const fur = mat(coat.body, { rough: 0.95 });
    const accent = mat(coat.accent, { rough: 0.95 });
    const dark = mat("#2b1d1b", { rough: 0.3 });
    const legs: THREE.Group[] = [];
    const ears: THREE.Group[] = [];
    const tail: THREE.Group[] = [];

    const body = group(root, 0, 0.2, 0);
    part(body, geo.capsule(0.1, 0.2), fur, 0, 0, 0, { rx: Math.PI / 2 });
    part(body, geo.sphere(0.085, 12, 8), accent, 0, -0.03, 0.1, { sx: 0.9, sz: 0.8 });
    for (const [x, z] of [
      [0.06, 0.12],
      [-0.06, 0.12],
      [0.06, -0.12],
      [-0.06, -0.12],
    ]) {
      const leg = group(body, x, -0.04, z);
      part(leg, geo.capsule(0.032, 0.1), fur, 0, -0.08, 0);
      part(leg, geo.sphere(0.036, 8, 6), accent, 0, -0.15, 0.01);
      legs.push(leg);
    }
    const head = group(body, 0, 0.1, 0.2);
    part(head, geo.sphere(0.11, 16, 12), fur, 0, 0, 0, { sx: 1.1, sy: 0.95 });
    part(head, geo.sphere(0.06, 10, 8), accent, 0, -0.035, 0.07, { sy: 0.7, sz: 0.6 });
    // Ears and eyes are their own parts, so they can fold back and close.
    const eyes = group(head, 0, 0.015, 0.098);
    const happyEyes = group(head, 0, 0.008, 0.101);
    for (const s of [1, -1]) {
      const ear = group(head, s * 0.065, 0.06, -0.01);
      part(ear, geo.cone(0.045, 0.09, 4), fur, 0, 0.04, 0, { rz: -s * 0.3, ry: Math.PI / 4 });
      ears.push(ear);
      part(eyes, geo.sphere(0.018, 8, 6), dark, s * 0.045, 0, 0, { sy: 1.3, shadow: false });
      part(happyEyes, geo.torus(0.02, 0.0065, Math.PI), dark, s * 0.045, 0, 0, { shadow: false });
    }
    part(head, geo.sphere(0.012, 6, 4), mat("#ff8fa3"), 0, -0.01, 0.115, { shadow: false });
    let parent: THREE.Object3D = group(body, 0, 0.04, -0.2);
    for (let i = 0; i < 5; i++) {
      const seg = group(parent, 0, 0, i === 0 ? 0 : -0.055);
      part(seg, geo.sphere(0.03 - i * 0.002, 8, 6), i === 4 ? accent : fur, 0, 0, -0.03, { sz: 1.5 });
      tail.push(seg);
      parent = seg;
    }

    for (const g of [eyes, happyEyes, head, body]) mergeChildren(g);

    return {
      body,
      head,
      legs,
      tail,
      ears,
      eyes,
      happyEyes,
      spots: spots(body, head, {
        headTop: [0, 0.1, 0.005],
        face: [0, 0, 0.06],
        chin: [0, -0.07, 0.075, 2.6],
        neck: [0, 0.1, 0.1],
        back: [0, 0.1, 0],
        rump: [0, 0.1, -0.15],
        belly: [0, -0.1, 0.02, Math.PI],
      }),
      pose: {
        y: 0.2,
        head: [0, 0.1, 0.2],
        swing: 0.6,
        sit: {
          drop: 0.03,
          back: 0,
          pitch: -0.45,
          front: 0.45,
          frontLen: 1,
          hind: -0.2,
          hindLen: 1,
          splay: 0,
          head: 0.45,
          headShift: [0, 0],
        },
        tail: { stand: -0.9, sit: -0.5, bend: 0.2, sitBend: 0.2, wrap: 0 },
        nap: {
          y: 0.105,
          scale: [1.14, 0.92, 0.92],
          front: [-Math.PI * 0.42, 0.28, 0.68],
          hind: [-Math.PI * 0.46, -0.18, 0.62],
          head: [0.01, 0.042, 0.175],
          headTurn: [0.24, -0.32, 0.16],
          tail: { turn: [0.78, 0.56, 0.56, 0.56, 0.56], pitch: [0.08, 0.02, 0.02, 0.02, 0.02] },
        },
        flop: { y: 0.115, leg: 0.55, head: -1.35, headUp: 0 },
      },
    };
  },
};
