import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { geo, mat, part, group } from "../engine/kit";
import type { Outfit } from "./family/types";
import { creaseRows, type SkirtFit } from "./skirt";

/**
 * Momo's clothes: the pieces of an `Outfit`, drawn chunky for her small body. Her torso is a cone
 * from the neck down (a short one over shorts or trousers, a long flared one for dresses), with
 * coats as a bigger cone over it. `buildAvatar` puts them on her joints; `hangingClothes` hangs the
 * same pieces in her closet.
 */

/** Her hip joints above her feet: her legs are this long. */
export const HIP_Y = 0.3;
/** How far out to each side her legs are, and their radius. */
export const LEG_X = 0.075;
export const LEG_R = 0.052;
/** Top of the clothes, above the hips (her head sits right on it). */
const NECK = 0.28;
const WHITE = "#ffffff";
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const shade = (hex: string, k: number) => new THREE.Color(hex).multiplyScalar(k);
const isLong = (o: Outfit) => o.top.kind === "dress" || o.top.kind === "yukata";
const layered = (o: Outfit) => o.layer.kind !== "none";
const topMat = (o: Outfit) => mat(o.top.color, o.top.kind === "sweater" ? { rough: 1 } : {});

/** A cone around her body's axis: radius `rt` at height `top`, `rb` at `bottom`. */
interface Cone {
  top: number;
  bottom: number;
  rt: number;
  rb: number;
}
const radiusAt = (c: Cone, y: number) => c.rt + ((c.rb - c.rt) * (c.top - y)) / (c.top - c.bottom);

function cone(g: THREE.Object3D, c: Cone, m: THREE.Material, folds = false) {
  const h = r3(c.top - c.bottom);
  if (folds) {
    // One that hangs past her hips gets rows of vertices there, to fold when she sits (`skirt.ts`).
    const rows = creaseRows(c.top, c.bottom, LEG_R);
    const cyl = new THREE.CylinderGeometry(c.rt, c.rb, h, 20, rows.length - 1);
    const pos = cyl.attributes.position;
    // The side comes first, row by row from the top.
    for (let i = 0; i < rows.length * 21; i++) {
      const y = rows[Math.floor(i / 21)];
      const k = radiusAt(c, y) / Math.hypot(pos.getX(i), pos.getZ(i));
      pos.setXYZ(i, pos.getX(i) * k, y - c.bottom - h / 2, pos.getZ(i) * k);
    }
    part(g, cyl, m, 0, c.bottom + h / 2, 0);
    return;
  }
  part(g, geo.cyl(c.rt, c.rb, h, 20), m, 0, c.bottom + h / 2, 0);
}

/** A small part on a cone's surface at angle `a` (0 = her front) and height `y`, facing out. */
function onCone(
  g: THREE.Object3D,
  c: Cone,
  a: number,
  y: number,
  geom: THREE.BufferGeometry,
  m: THREE.Material,
  o: { out?: number; sx?: number; sy?: number; sz?: number; rz?: number } = {},
) {
  const r = radiusAt(c, y) + (o.out ?? 0);
  return part(g, geom, m, Math.sin(a) * r, y, Math.cos(a) * r, {
    ry: a,
    rz: o.rz,
    sx: o.sx,
    sy: o.sy,
    sz: o.sz,
    shadow: false,
  });
}

function torsoCone(o: Outfit): Cone {
  if (isLong(o)) return { top: NECK, bottom: r3(-HIP_Y * o.top.hem), rt: 0.115, rb: r3(0.165 + o.top.flare * 0.1) };
  return { top: NECK, bottom: -0.035, rt: 0.115, rb: 0.168 };
}

function coatCone(o: Outfit): Cone {
  return {
    top: NECK + 0.004,
    bottom: r3(-HIP_Y * o.layer.length),
    rt: 0.124,
    rb: r3(0.185 + o.layer.length * 0.05),
  };
}

/** How her dress or coat lies over her legs when she sits; nothing in shorts and trousers. */
export function skirtFit(o: Outfit): SkirtFit | undefined {
  const coat = o.layer.kind === "coat";
  if (!coat && !isLong(o)) return;
  const c = coat ? coatCone(o) : torsoCone(o);
  const r = radiusAt(c, 0);
  return { legX: LEG_X, legR: o.bottom.kind === "none" ? LEG_R : 0.067, rx: r, rz: r, hem: -c.bottom };
}

/** Everything she wears on her body: top or dress, the seat of her shorts, coat, collar, scarf, sash. */
export function torso(g: THREE.Object3D, o: Outfit) {
  const t = o.top;
  const topM = topMat(o);
  const acc = mat(o.accent);
  const c = torsoCone(o);
  // A buttoned-up coat hides her top completely.
  if (o.layer.kind !== "coat") {
    cone(g, c, topM, isLong(o));
    part(g, geo.sphere(0.12, 16, 12), topM, 0, 0.27, 0, { sy: 0.7 });
  }
  if (t.kind === "dress")
    part(g, geo.torus(r3(c.rb - 0.003), 0.022), mat(WHITE), 0, c.bottom + 0.005, 0, { rx: Math.PI / 2 });
  // Shorts and trousers (or the top itself) round off under a short top.
  if (!isLong(o))
    part(g, geo.sphere(0.166, 16, 12), o.bottom.kind === "none" ? topM : mat(o.bottom.color), 0, -0.04, 0, {
      sy: 0.62,
    });

  if (t.print && !layered(o)) {
    // Dots (flowers on a yukata), in staggered rings.
    const pm = mat(t.print);
    const big = t.kind === "yukata";
    const dot = geo.sphere(big ? 0.024 : 0.018, 8, 5);
    const step = big ? 0.1 : 0.075;
    let row = 0;
    for (let y = c.bottom + 0.045; y < 0.2; y += step, row++) {
      const n = big ? 5 : 6;
      for (let i = 0; i < n; i++)
        onCone(g, c, ((i + (row % 2) * 0.5) / n) * Math.PI * 2 + 0.3, y, dot, pm, { sz: 0.3 });
    }
  }

  if (t.collar === "turtle") part(g, geo.torus(0.085, 0.032), topM, 0, 0.285, 0, { rx: Math.PI / 2 });
  else if (t.collar === "camp" && !layered(o)) {
    // Two round white leaves under her chin.
    for (const side of [1, -1])
      part(g, geo.sphere(0.052, 10, 8), mat(WHITE), side * 0.05, 0.258, 0.105, {
        sy: 0.5,
        sz: 0.4,
        rz: side * 0.35,
        shadow: false,
      });
  }

  if (t.kind === "yukata") {
    // The wrapped collar dips to a V in front; a wide sash with a bow at the back.
    part(g, geo.torus(0.1, 0.015), mat("#fff6ea"), 0, 0.24, 0.03, { rx: Math.PI / 2 + 0.6, shadow: false });
    const y = 0.085;
    const h = 0.085;
    part(g, geo.cyl(r3(radiusAt(c, y + h / 2) + 0.007), r3(radiusAt(c, y - h / 2) + 0.007), h, 20), acc, 0, y, 0);
    const back = radiusAt(c, y) + 0.03;
    for (const side of [1, -1])
      part(g, geo.sphere(0.07, 10, 8), acc, side * 0.07, y + 0.02, -back, {
        sx: 1.05,
        sy: 0.8,
        sz: 0.45,
        rz: side * 0.35,
      });
    part(g, geo.sphere(0.032, 8, 6), mat(shade(o.accent, 0.85)), 0, y + 0.02, -back - 0.02);
  }

  let outer = c;
  if (layered(o)) {
    const coat = o.layer.kind === "coat";
    const lm = mat(o.layer.color);
    const bottom = Math.max(c.bottom - 0.012, -0.05);
    const L: Cone = coat ? coatCone(o) : { top: NECK + 0.004, bottom, rt: 0.124, rb: r3(radiusAt(c, bottom) + 0.012) };
    cone(g, L, lm, coat);
    part(g, geo.sphere(0.128, 16, 12), lm, 0, 0.272, 0, { sy: 0.7 });
    part(g, geo.torus(0.098, 0.022), mat(shade(o.layer.color, 0.88)), 0, 0.284, 0, { rx: Math.PI / 2 });
    if (coat) {
      // Buttoned up: three big buttons down the front.
      const btn = mat("#fff8ea", { rough: 0.4 });
      for (let i = 0; i < 3; i++)
        onCone(g, L, 0, 0.19 - i * 0.085, geo.sphere(0.018, 8, 6), btn, { out: 0.003, sz: 0.5 });
    } else {
      // Open at the front: what's underneath shows in a wedge.
      const h = L.top - L.bottom;
      const wedge = new THREE.CylinderGeometry(L.rt + 0.003, L.rb + 0.003, h, 5, 1, true, -0.3, 0.6);
      part(g, wedge, mat(o.layer.inner), 0, L.bottom + h / 2, 0, { shadow: false });
    }
    outer = L;
  }

  if (o.extras.includes("scarf")) {
    part(g, geo.torus(0.105, 0.042), acc, 0, 0.28, 0, { rx: Math.PI / 2 });
    part(g, geo.rbox(0.075, 0.15, 0.035, 0.015), acc, 0.06, 0.2, radiusAt(outer, 0.2) + 0.01, { rz: -0.14, rx: -0.2 });
  }
}

/** Her school bag, on her back. */
export function randoseru(body: THREE.Object3D, o: Outfit) {
  if (!o.extras.includes("randoseru")) return;
  const bag = group(body, 0, 0.17, -0.17);
  part(bag, geo.rbox(0.24, 0.27, 0.13, 0.05), mat(o.accent, { rough: 0.45 }));
  part(bag, geo.rbox(0.25, 0.15, 0.03, 0.02), mat(shade(o.accent, 0.8), { rough: 0.45 }), 0, 0.06, -0.065);
  part(bag, geo.sphere(0.022, 8, 6), mat("#f6d26b", { rough: 0.3 }), 0, -0.01, -0.085);
}

/** A sleeve over an arm that hangs down from the shoulder (the group's origin). */
export function sleeve(arm: THREE.Object3D, o: Outfit, side: number) {
  const over = layered(o);
  const m = over ? mat(o.layer.color) : topMat(o);
  const kind = over ? "long" : o.top.sleeves;
  if (kind === "short") part(arm, geo.capsule(0.042, 0.16, 6, 20), m, 0, -0.05, 0, { sy: 0.6 });
  else if (kind === "long") part(arm, geo.capsule(over ? 0.049 : 0.045, 0.14, 6, 20), m, 0, -0.085, 0);
  // A yukata's sleeves hang down in a wide flap.
  if (o.top.kind === "yukata" && !over) part(arm, geo.rbox(0.07, 0.15, 0.13, 0.03), m, side * 0.012, -0.135, -0.03);
}

/** A leg of her shorts or trousers, from the hip joint (the group's origin) down. */
export function trouserLeg(leg: THREE.Object3D, o: Outfit) {
  const b = o.bottom;
  if (b.kind === "none" || isLong(o)) return;
  const len = r3(b.kind === "shorts" ? 0.22 * b.length : 0.21);
  const rb = b.kind === "wide" ? 0.085 : 0.067;
  part(leg, geo.cyl(0.064, rb, len, 14), mat(b.color), 0, -0.005 - len / 2, 0);
  // Rolled-up cuffs on jeans.
  if (b.kind === "jeans")
    part(leg, geo.cyl(rb + 0.005, rb + 0.005, 0.03, 14), mat(shade(b.color, 1.2)), 0, -0.005 - len + 0.015, 0);
}

/**
 * A shoe on a leg. `foot` is the part that turns into a sock or a garden sandal when she takes her
 * shoes off (`Player.setFeet`); `extras` (soles, straps, boot legs) go away with the shoes.
 */
export function shoe(leg: THREE.Object3D, o: Outfit, bare: THREE.Material) {
  const s = o.shoes;
  const sm = mat(s.color, { rough: 0.5 });
  const sole = mat(s.sole, { rough: 0.6 });
  const extras = group(leg);
  const low = s.kind === "flats" || s.kind === "loafers" || s.kind === "sandals";
  const sy = low ? 0.48 : 0.6;
  const footMat = s.kind === "sandals" ? bare : sm;
  const foot = part(leg, geo.sphere(0.075, 14, 10), footMat, 0, low ? -0.278 : -0.27, 0.025, {
    sx: 0.85,
    sy,
    sz: 1.15,
  });
  const blob = geo.sphere(0.075, 14, 10);
  if (s.kind === "sandals") {
    part(extras, blob, sole, 0, -0.305, 0.025, { sx: 0.95, sy: 0.18, sz: 1.25 });
    part(extras, geo.box(0.135, 0.022, 0.035), sm, 0, -0.262, 0.045);
  } else if (s.sole !== s.color) {
    part(extras, blob, sole, 0, -0.303, 0.025, { sx: 0.9, sy: 0.2, sz: 1.2 });
  }
  if (s.kind === "boots") part(extras, geo.cyl(0.063, 0.06, 0.1, 14), sm, 0, -0.2, 0);
  return { foot, mat: footMat, sy, extras };
}

/** Upper half of a sphere, for hat crowns. */
let domeG: THREE.SphereGeometry | null = null;
const dome = () => (domeG ??= new THREE.SphereGeometry(1, 24, 9, 0, Math.PI * 2, 0, Math.PI / 2));

/**
 * Hats, built around the middle of her head (`hc`, in the head group). They sit above her fringe
 * and her pigtails, tilted back a little.
 */
export function hats(head: THREE.Object3D, hc: THREE.Vector3, o: Outfit) {
  const acc = mat(o.accent);
  const hat = (up: number, tilt: number) => {
    const g = group(head, hc.x, hc.y + up, hc.z - 0.01);
    g.rotation.x = tilt;
    return g;
  };
  if (o.extras.includes("schoolHat")) {
    // The yellow hat every first-grader wears.
    const yellow = mat("#ffd23f");
    const g = hat(0.11, -0.14);
    part(g, dome(), yellow, 0, 0, 0, { sx: 0.315, sy: 0.235, sz: 0.315 });
    part(g, geo.cyl(0.41, 0.41, 0.022, 24), yellow, 0, 0.004, 0);
  }
  if (o.extras.includes("sunHat")) {
    const g = hat(0.11, -0.16);
    part(g, dome(), acc, 0, 0, 0, { sx: 0.315, sy: 0.225, sz: 0.315 });
    part(g, geo.cyl(0.46, 0.46, 0.02, 28), acc, 0, 0.004, 0);
    part(g, geo.torus(0.305, 0.024), topMat(o), 0, 0.035, 0, { rx: Math.PI / 2 });
  }
  if (o.extras.includes("beanie")) {
    const g = hat(0.075, -0.2);
    part(g, dome(), acc, 0, 0, 0, { sx: 0.318, sy: 0.275, sz: 0.318 });
    part(g, geo.torus(0.314, 0.036), mat(shade(o.accent, 0.9)), 0, 0.02, 0, { rx: Math.PI / 2 });
    part(g, geo.sphere(0.07, 12, 8), mat(shade(o.accent, 0.9)), 0, 0.29, 0);
  }
  if (o.extras.includes("cap")) {
    const g = hat(0.1, -0.2);
    part(g, dome(), acc, 0, 0, 0, { sx: 0.315, sy: 0.245, sz: 0.315 });
    part(g, geo.cyl(0.22, 0.22, 0.022, 20), acc, 0, 0.006, 0.26, { sz: 0.9 });
    part(g, geo.sphere(0.026, 8, 6), mat(WHITE), 0, 0.245, 0);
  }
  if (o.top.kind === "yukata") {
    // A flower in her hair.
    const g = group(head, hc.x + 0.163, hc.y + 0.192, hc.z + 0.154);
    g.rotation.set(-0.7, 0.5, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      part(g, geo.sphere(0.03, 8, 6), mat(o.top.print || "#ffd1e0"), Math.cos(a) * 0.035, Math.sin(a) * 0.035, 0, {
        sz: 0.45,
        shadow: false,
      });
    }
    part(g, geo.sphere(0.02, 8, 6), acc, 0, 0, 0.012, { shadow: false });
  }
}

/** A bare clothes hanger. The origin is where the hook sits on the rail; it faces +Z. */
export function hanger(parent: THREE.Object3D) {
  const g = group(parent);
  part(g, geo.torus(0.022, 0.006, Math.PI), mat("#b9bcc4", { rough: 0.3 }), 0, -0.022, 0, { shadow: false });
  for (const side of [1, -1])
    part(g, geo.box(0.16, 0.016, 0.016), mat("#d9a868"), side * 0.072, -0.062, 0, { rz: -side * 0.2, shadow: false });
  return g;
}

/**
 * An outfit as it hangs on a `hanger`, for her closet: the top (or dress or coat) with its sleeves,
 * and shorts or trousers under it. One mesh, colored per vertex, so a whole rack of clothes costs
 * one draw call each; `material` must have `vertexColors` on.
 */
export function hangingClothes(o: Outfit, material: THREE.Material) {
  const g = new THREE.Group();
  const clothes = group(g, 0, -0.07 - NECK, 0);
  torso(clothes, o);
  for (const side of [1, -1]) {
    const arm = group(clothes, side * 0.135, 0.25, 0);
    arm.rotation.z = side * 0.3;
    sleeve(arm, o, side);
    trouserLeg(group(clothes, side * 0.075, 0, 0), o);
  }
  g.updateMatrixWorld(true);
  const geoms: THREE.BufferGeometry[] = [];
  g.traverse((ob) => {
    const m = ob as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (!m.isMesh) return;
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const name of Object.keys(src.attributes))
      if (name !== "position" && name !== "normal") src.deleteAttribute(name);
    src.applyMatrix4(m.matrixWorld);
    const n = src.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) m.material.color.toArray(col, i * 3);
    src.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geoms.push(src);
  });
  const mesh = new THREE.Mesh(mergeGeometries(geoms)!, material);
  for (const x of geoms) x.dispose();
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}
