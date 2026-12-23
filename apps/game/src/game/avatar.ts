import * as THREE from "three";
import { geo, mat, part, group, mergeChildren } from "../engine/kit";
import { openMouth } from "./mouth";
import type { Outfit } from "./family/types";
import { DEFAULT_OUTFIT } from "./outfits";
import { HIP_Y, LEG_R, LEG_X, hats, randoseru, shoe, skirtFit, sleeve, torso, trouserLeg } from "./clothes";
import { Skirt } from "./skirt";

export type HairStyle = "pigtails" | "bob" | "ponytail";

/** Who she is. What she wears is an `Outfit` (`outfits.ts`). */
export interface AvatarConfig {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
}

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: "#ffd8c0",
  hair: "#4b2f27",
  hairStyle: "pigtails",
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
  /** The mouth at rest, and the open one that takes its place while they talk (`setMouth`). */
  mouth: { rest: THREE.Object3D; open: THREE.Object3D };
  /**
   * For redrawing the face in another mood (`ui/talk/expressions.ts`): an eye's radius, the brows
   * (if any show), empties on the cheeks facing outward and how big a cheek is. Left (+x) first.
   */
  face: { eyeR: number; brows: THREE.Object3D[]; cheeks: THREE.Object3D[]; cheekR: number };
  tails: THREE.Object3D[];
  /** Lays a dress or coat over the legs when they come up to sit. None if nothing hangs past the hips. */
  skirt?: Skirt;
  /** Height of the hip joints (where body and legs pivot) above the feet. */
  hipY: number;
  /** Top of the head above the feet. The player's capsule and the camera scale with it. */
  height: number;
  /** Where held items go, along the right arm from the shoulder. */
  handY: number;
  /** Sits at the middle of the head (for cameras that frame the face). */
  headCenter: THREE.Object3D;
  /**
   * Her feet, so she can take her shoes off indoors (`Player.setFeet`): the meshes that turn into
   * socks, their material and height (y scale) with shoes on, and the parts that come off with the
   * shoes (soles, straps, boot legs).
   */
  shoes?: { meshes: THREE.Mesh[]; mat: THREE.Material; sy: number; extras: THREE.Object3D[] };
}

/** Momo, wearing `o` (her clothes are built by `clothes.ts`). */
export function buildAvatar(c: AvatarConfig, o: Outfit = DEFAULT_OUTFIT): Avatar {
  const root = new THREE.Group();
  const squash = group(root);

  const skin = mat(c.skin, { rough: 0.7 });
  const hair = mat(c.hair, { rough: 0.6 });
  const dark = mat("#2b1d1b", { rough: 0.3 });
  const white = mat("#ffffff", { rough: 0.3 });

  // Legs pivot at the hips. Bare, or in tights.
  const legSkin = o.legs ? mat(o.legs, { rough: 0.8 }) : skin;
  const feet = [LEG_X, -LEG_X].map((x) => {
    const leg = group(squash, x, HIP_Y, 0);
    part(leg, geo.capsule(LEG_R, 0.16), legSkin, 0, -0.14, 0);
    trouserLeg(leg, o);
    return { leg, ...shoe(leg, o, legSkin) };
  });
  const legs = feet.map((f) => f.leg);

  // Everything above the hips leans and bobs together.
  const body = group(squash, 0, HIP_Y, 0);
  torso(body, o);
  randoseru(body, o);

  const bare = o.top.sleeves === "none" && o.layer.kind === "none";
  // Arms are smoother than the rest: they stretch when she reaches, and a selfie sees them up close.
  const arms = [1, -1].map((side) => {
    const arm = group(body, side * 0.135, 0.25, 0);
    sleeve(arm, o, side);
    if (bare) part(arm, geo.capsule(0.038, 0.2, 8, 20), skin, 0, -0.1, 0);
    else part(arm, geo.capsule(0.038, 0.14, 8, 20), skin, 0, -0.13, 0);
    part(arm, geo.sphere(0.048, 20, 16), skin, 0, -0.22, 0);
    arm.rotation.z = side * 0.18;
    return arm;
  });

  // Big head = cute. Head group sits at the neck.
  const head = group(body, 0, 0.31, 0);
  const H = 0.27;
  const hc = new THREE.Vector3(0, 0.25, 0);
  part(head, geo.sphere(H, 28, 20), skin, hc.x, hc.y, hc.z, { sz: 0.95 });

  const eyes = [1, -1].map((side) => {
    const eye = part(head, geo.sphere(0.036, 12, 10), dark, side * 0.09, hc.y - 0.015, 0.232, {
      sy: 1.35,
      sz: 0.55,
      shadow: false,
    });
    part(eye, geo.sphere(0.012, 6, 6), white, 0.012, 0.014, 0.025, { shadow: false });
    return eye;
  });
  for (const side of [1, -1]) {
    part(head, geo.sphere(0.04, 10, 8), mat("#ff9fae", { rough: 0.9 }), side * 0.155, hc.y - 0.075, 0.2, {
      sz: 0.35,
      shadow: false,
      ry: side * 0.6,
    });
  }
  const mouth = {
    rest: part(head, geo.torus(0.024, 0.008, Math.PI), dark, 0, hc.y - 0.095, 0.236, { rz: Math.PI, shadow: false }),
    open: openMouth(head, 0.034),
  };
  mouth.open.position.set(0, hc.y - 0.096, 0.232);
  mouth.open.rotation.x = 0.35;

  // Hair: a tilted cap leaves the face open, plus a soft fringe.
  const cap = new THREE.SphereGeometry(H + 0.02, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.58);
  part(head, cap, hair, hc.x, hc.y + 0.005, hc.z - 0.01, { rx: -0.55 });
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.27;
    const r = 0.258;
    part(
      head,
      geo.sphere(0.06, 12, 10),
      hair,
      Math.sin(a) * r,
      hc.y + 0.085 - Math.abs(i) * 0.012 - (i % 2 === 0 ? 0.012 : 0),
      Math.cos(a) * r * 0.95,
      {
        sx: 1.25,
        sy: 0.95,
        sz: 0.55,
        ry: a,
      },
    );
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

  hats(head, hc, o);

  // Fewer draw calls: each joint keeps moving, but its parts are merged per material.
  // Her feet stay their own meshes: they change when she takes her shoes off.
  const keep = new Set<THREE.Object3D>([...eyes, mouth.rest, ...feet.map((f) => f.foot)]);
  root.traverse((o) => {
    if (o.children.length > 1) mergeChildren(o, keep);
  });

  const headCenter = new THREE.Object3D();
  headCenter.position.copy(hc);
  head.add(headCenter);
  const cheeks = [1, -1].map((side) => {
    const g = group(head, side * 0.155, hc.y - 0.075, 0.202);
    g.rotation.y = side * 0.6;
    return g;
  });

  const fit = skirtFit(o);
  const shoes = {
    meshes: feet.map((f) => f.foot),
    mat: feet[0].mat,
    sy: feet[0].sy,
    extras: feet.map((f) => f.extras),
  };
  return {
    root,
    squash,
    body,
    head,
    armL: arms[0],
    armR: arms[1],
    legL: legs[0],
    legR: legs[1],
    eyes,
    mouth,
    face: { eyeR: 0.036, brows: [], cheeks, cheekR: 0.04 },
    tails,
    skirt: fit && new Skirt(body, legs[0], legs[1], fit),
    hipY: HIP_Y,
    height: 1.1,
    handY: -0.24,
    headCenter,
    shoes,
  };
}
