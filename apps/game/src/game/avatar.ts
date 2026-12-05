import * as THREE from "three";
import { geo, mat, part, group, mergeChildren } from "../engine/kit";

export type HairStyle = "pigtails" | "bob" | "ponytail";

export interface AvatarConfig {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  dress: string;
  shoes: string;
  bag: string;
  hat: "none" | "schoolHat";
}

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: "#ffd8c0",
  hair: "#4b2f27",
  hairStyle: "pigtails",
  dress: "#ff8fa3",
  shoes: "#ffffff",
  bag: "#e0465c",
  hat: "none",
};

/** Joints the player controller animates. The model faces +Z. */
export interface Avatar {
  root: THREE.Group;
  /** Squash/stretch happens here so it pivots at the feet. */
  squash: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  /** Blink by scaling these in y (relative to their scale as built). */
  eyes: THREE.Object3D[];
  tails: THREE.Object3D[];
  /** Height of the hip joints (where body and legs pivot) above the feet. */
  hipY: number;
  /** Top of the head above the feet. The player's capsule and the camera scale with it. */
  height: number;
  /** Where held items go, along the right arm from the shoulder. */
  handY: number;
  /** Sits at the middle of the head (for cameras that frame the face). */
  headCenter: THREE.Object3D;
  /** Her shoe meshes and their material, so she can take them off indoors (`Player.setFeet`). */
  shoes?: { meshes: THREE.Mesh[]; mat: THREE.Material };
}

const HIP_Y = 0.3;

export function buildAvatar(c: AvatarConfig): Avatar {
  const root = new THREE.Group();
  const squash = group(root);

  const skin = mat(c.skin, { rough: 0.7 });
  const hair = mat(c.hair, { rough: 0.6 });
  const dress = mat(c.dress);
  const shoe = mat(c.shoes, { rough: 0.5 });
  const dark = mat("#2b1d1b", { rough: 0.3 });
  const white = mat("#ffffff", { rough: 0.3 });

  // Legs pivot at the hips.
  const shoeMeshes: THREE.Mesh[] = [];
  const legs = [0.075, -0.075].map((x) => {
    const leg = group(squash, x, HIP_Y, 0);
    part(leg, geo.capsule(0.052, 0.16), skin, 0, -0.14, 0);
    shoeMeshes.push(part(leg, geo.sphere(0.075, 14, 10), shoe, 0, -0.27, 0.025, { sx: 0.85, sy: 0.6, sz: 1.15 }));
    return leg;
  });

  // Everything above the hips leans and bobs together.
  const body = group(squash, 0, HIP_Y, 0);
  part(body, geo.cyl(0.115, 0.215, 0.34, 20), dress, 0, 0.11, 0);
  part(body, geo.torus(0.212, 0.022), mat("#ffffff"), 0, -0.055, 0, { rx: Math.PI / 2 });
  part(body, geo.sphere(0.12, 16, 12), dress, 0, 0.27, 0, { sy: 0.7 });

  const bag = group(body, 0, 0.17, -0.17);
  part(bag, geo.rbox(0.24, 0.27, 0.13, 0.05), mat(c.bag, { rough: 0.45 }));
  part(bag, geo.rbox(0.25, 0.15, 0.03, 0.02), mat(new THREE.Color(c.bag).multiplyScalar(0.8), { rough: 0.45 }), 0, 0.06, -0.065);
  part(bag, geo.sphere(0.022, 8, 6), mat("#f6d26b", { rough: 0.3 }), 0, -0.01, -0.085);

  const arms = [1, -1].map((side) => {
    const arm = group(body, side * 0.135, 0.25, 0);
    part(arm, geo.capsule(0.042, 0.16), dress, 0, -0.05, 0, { sy: 0.6 });
    part(arm, geo.capsule(0.038, 0.14), skin, 0, -0.13, 0);
    part(arm, geo.sphere(0.048, 12, 10), skin, 0, -0.22, 0);
    arm.rotation.z = side * 0.18;
    return arm;
  });

  // Big head = cute. Head group sits at the neck.
  const head = group(body, 0, 0.31, 0);
  const H = 0.27;
  const hc = new THREE.Vector3(0, 0.25, 0);
  part(head, geo.sphere(H, 28, 20), skin, hc.x, hc.y, hc.z, { sz: 0.95 });

  const eyes = [1, -1].map((side) => {
    const eye = part(head, geo.sphere(0.036, 12, 10), dark, side * 0.09, hc.y - 0.015, 0.232, { sy: 1.35, sz: 0.55, shadow: false });
    part(eye, geo.sphere(0.012, 6, 6), white, 0.012, 0.014, 0.025, { shadow: false });
    return eye;
  });
  for (const side of [1, -1]) {
    part(head, geo.sphere(0.04, 10, 8), mat("#ff9fae", { rough: 0.9 }), side * 0.155, hc.y - 0.075, 0.2, { sz: 0.35, shadow: false, ry: side * 0.6 });
  }
  part(head, geo.torus(0.024, 0.008, Math.PI), dark, 0, hc.y - 0.095, 0.236, { rz: Math.PI, shadow: false });

  // Hair: a tilted cap leaves the face open, plus a soft fringe.
  const cap = new THREE.SphereGeometry(H + 0.02, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.58);
  part(head, cap, hair, hc.x, hc.y + 0.005, hc.z - 0.01, { rx: -0.55 });
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.27;
    const r = 0.258;
    part(head, geo.sphere(0.06, 12, 10), hair, Math.sin(a) * r, hc.y + 0.085 - Math.abs(i) * 0.012 - (i % 2 === 0 ? 0.012 : 0), Math.cos(a) * r * 0.95, {
      sx: 1.25,
      sy: 0.95,
      sz: 0.55,
      ry: a,
    });
  }
  const tails: THREE.Object3D[] = [];
  const tie = mat("#ffd166", { rough: 0.4 });
  if (c.hairStyle === "pigtails") {
    for (const side of [1, -1]) {
      const t = group(head, side * 0.25, hc.y + 0.06, -0.06);
      part(t, geo.sphere(0.03, 8, 6), tie, 0, 0, 0);
      part(t, geo.sphere(0.085, 14, 10), hair, side * 0.05, -0.07, 0, { sy: 1.3 });
      tails.push(t);
    }
  } else if (c.hairStyle === "ponytail") {
    const t = group(head, 0, hc.y + 0.12, -0.25);
    part(t, geo.sphere(0.035, 8, 6), tie, 0, 0, 0);
    part(t, geo.sphere(0.09, 14, 10), hair, 0, -0.1, -0.05, { sy: 1.5 });
    tails.push(t);
  } else {
    part(head, geo.sphere(H + 0.045, 24, 16), hair, hc.x, hc.y - 0.02, hc.z - 0.05, { sx: 1.05, sy: 0.92, sz: 0.9 });
  }

  if (c.hat === "schoolHat") {
    part(head, geo.sphere(H + 0.04, 24, 12), mat("#ffd23f"), hc.x, hc.y + 0.06, hc.z, { sy: 0.75 });
    part(head, geo.cyl(H + 0.1, H + 0.1, 0.02, 24), mat("#ffd23f"), hc.x, hc.y + 0.02, hc.z + 0.02, { rx: 0.15 });
  }

  // Fewer draw calls: each joint keeps moving, but its parts are merged per material.
  const keep = new Set<THREE.Object3D>(eyes);
  root.traverse((o) => {
    if (o.children.length > 1) mergeChildren(o, keep);
  });

  const headCenter = new THREE.Object3D();
  headCenter.position.copy(hc);
  head.add(headCenter);

  // Each leg's shoe is its only mesh in that material, so merging left it alone.
  const shoes = { meshes: shoeMeshes.filter((m) => m.parent), mat: shoe };
  return { root, squash, body, head, armL: arms[0], armR: arms[1], legL: legs[0], legR: legs[1], eyes, tails, hipY: HIP_Y, height: 1.1, handY: -0.24, headCenter, shoes };
}
