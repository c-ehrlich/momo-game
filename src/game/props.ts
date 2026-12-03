import * as THREE from "three";
import { RAPIER } from "../engine/physics";
import { geo, mat, part, group, m4, textTexture } from "../engine/kit";
import type { GameCtx } from "./context";

/** Register a footprint (local w×d, rotated by multiples of 90°) so grass isn't planted there. */
function block(ctx: GameCtx, x: number, z: number, w: number, d: number, rot: number, pad = 0.4) {
  const swap = Math.abs(Math.sin(rot)) > 0.5;
  const hw = (swap ? d : w) / 2 + pad;
  const hd = (swap ? w : d) / 2 + pad;
  ctx.blocked.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd });
}

const roofCache = new Map<string, THREE.BufferGeometry>();
function gableRoof(w: number, d: number, h: number) {
  const key = `${w},${d},${h}`;
  let g = roofCache.get(key);
  if (!g) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(0, h);
    s.closePath();
    g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 });
    g.translate(0, 0, -d / 2);
    roofCache.set(key, g);
  }
  return g;
}

function windowAt(parent: THREE.Object3D, x: number, y: number, z: number, ry = 0, w = 0.8, h = 0.8) {
  const g = group(parent, x, y, z, ry);
  part(g, geo.rbox(w + 0.18, h + 0.18, 0.1, 0.05), mat("#ffffff"), 0, 0, 0);
  part(g, geo.rbox(w, h, 0.12, 0.04), mat("#a9d8ec", { rough: 0.25, emissive: "#bfe6ff", emissiveIntensity: 0.25 }), 0, 0, 0.01);
  part(g, geo.rbox(0.05, h, 0.14, 0.02), mat("#ffffff"), 0, 0, 0.01);
  part(g, geo.rbox(w + 0.3, 0.08, 0.22, 0.03), mat("#ffffff"), 0, -h / 2 - 0.12, 0.06);
}

export function house(
  ctx: GameCtx,
  x: number,
  z: number,
  o: { w: number; d: number; h: number; rot: number; wall: string; roof: string; door?: string },
) {
  const { w, d, h, rot } = o;
  const g = group(ctx.scene, x, 0, z, rot);
  part(g, geo.rbox(w, h, d, 0.14), mat(o.wall), 0, h / 2, 0);
  part(g, geo.rbox(w + 0.12, 0.35, d + 0.12, 0.06), mat("#c2b2a2"), 0, 0.17, 0);
  const roofH = Math.min(w, d) * 0.3 + 0.5;
  part(g, gableRoof(w + 0.7, d + 0.6, roofH), mat(o.roof, { rough: 0.6 }), 0, h - 0.05, 0);

  const fz = d / 2 + 0.02;
  const twoStory = h > 4.5;
  // Door with a little canopy and doorstep.
  part(g, geo.rbox(0.95, 1.85, 0.12, 0.05), mat(o.door ?? "#b98552"), w * 0.22, 1.1, fz);
  part(g, geo.sphere(0.05, 8, 6), mat("#f6d26b", { rough: 0.3 }), w * 0.22 + 0.3, 1.05, fz + 0.08);
  part(g, geo.rbox(1.4, 0.08, 0.6, 0.03), mat(o.roof), w * 0.22, 2.2, fz + 0.28);
  part(g, geo.rbox(1.3, 0.12, 0.55, 0.04), mat("#d8cfc2"), w * 0.22, 0.06, fz + 0.3);
  windowAt(g, -w * 0.24, 1.45, fz);
  if (twoStory) {
    windowAt(g, -w * 0.24, h - 1.2, fz);
    windowAt(g, w * 0.22, h - 1.2, fz);
    // Balcony.
    part(g, geo.rbox(w * 0.7, 0.1, 0.7, 0.04), mat("#ffffff"), 0, h - 2.0, fz + 0.35);
    part(g, geo.rbox(w * 0.7, 0.5, 0.06, 0.03), mat("#ffffff"), 0, h - 1.75, fz + 0.68);
  }
  for (const side of [1, -1]) windowAt(g, side * (w / 2 + 0.02), twoStory ? h - 1.2 : 1.5, 0, (side * Math.PI) / 2);

  ctx.physics.box(x, h / 2, z, w / 2, h / 2, d / 2, rot);
  block(ctx, x, z, w, d, rot);
  return g;
}

/** Small corner shop with a flat, climbable roof. */
export function shop(ctx: GameCtx, x: number, z: number, o: { w: number; d: number; h: number; wall: string; stripe: [string, string]; sign: string }) {
  const { w, d, h } = o;
  const g = group(ctx.scene, x, 0, z);
  part(g, geo.rbox(w, h, d, 0.12), mat(o.wall), 0, h / 2, 0);
  part(g, geo.rbox(w + 0.15, 0.25, d + 0.15, 0.06), mat("#e8e2d8"), 0, h - 0.1, 0);
  // Parapet on the back and right only, so the left side can be climbed from the crates.
  part(g, geo.rbox(w, 0.35, 0.18, 0.05), mat("#e8e2d8"), 0, h + 0.17, -d / 2 + 0.09);
  part(g, geo.rbox(0.18, 0.35, d, 0.05), mat("#e8e2d8"), w / 2 - 0.09, h + 0.17, 0);
  ctx.physics.box(x, h + 0.17, z - d / 2 + 0.09, w / 2, 0.17, 0.09);
  ctx.physics.box(x + w / 2 - 0.09, h + 0.17, z, 0.09, 0.17, d / 2);
  // Rooftop AC unit.
  part(g, geo.rbox(1.0, 0.7, 0.7, 0.08), mat("#dfe4e8"), w / 2 - 1.0, h + 0.35, -d / 2 + 0.8);
  ctx.physics.box(x + w / 2 - 1.0, h + 0.35, z - d / 2 + 0.8, 0.5, 0.35, 0.35);

  const fz = d / 2 + 0.03;
  part(g, geo.rbox(w * 0.82, 1.9, 0.1, 0.05), mat("#cdeaf2", { rough: 0.2, emissive: "#e8f8ff", emissiveIntensity: 0.35 }), 0, 1.05, fz);
  part(g, geo.rbox(0.06, 1.9, 0.14, 0.02), mat("#9aa6ad"), 0, 1.05, fz);
  // Shelves visible through the glass.
  for (let i = 0; i < 3; i++) {
    const sx = -w * 0.28 + i * w * 0.28;
    part(g, geo.rbox(1.2, 0.9, 0.3, 0.04), mat(["#ffd166", "#8fd3c9", "#ff9fae"][i]), sx, 0.6, fz - 0.4, { shadow: false });
  }
  // Striped awning.
  const aw = group(g, 0, 2.35, fz + 0.45);
  aw.rotation.x = 0.35;
  const n = 9;
  for (let i = 0; i < n; i++) {
    part(aw, geo.rbox(w / n, 0.07, 1.0, 0.02), mat(o.stripe[i % 2]), -w / 2 + (i + 0.5) * (w / n), 0, 0);
  }
  // Sign.
  part(g, geo.rbox(w * 0.6, 0.62, 0.12, 0.06), mat("#ffffff"), 0, h - 0.5, fz);
  const signMat = new THREE.MeshStandardMaterial({ map: textTexture(o.sign, { bg: "#ffffff", fg: o.stripe[0] }), roughness: 0.6 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.56, 0.52), signMat);
  plane.position.set(0, h - 0.5, fz + 0.065);
  g.add(plane);

  ctx.physics.box(x, h / 2, z, w / 2, h / 2, d / 2);
  block(ctx, x, z, w, d, 0);
  return g;
}

export function crate(ctx: GameCtx, x: number, y: number, z: number, s = 0.7, rot = 0) {
  const g = group(ctx.scene, x, y, z, rot);
  part(g, geo.rbox(s, s, s, 0.05), mat("#dcae73"), 0, s / 2, 0);
  part(g, geo.rbox(s + 0.02, s * 0.14, s + 0.02, 0.03), mat("#b98552"), 0, s * 0.5, 0);
  part(g, geo.rbox(s + 0.02, s * 0.1, s + 0.02, 0.03), mat("#b98552"), 0, s * 0.92, 0);
  ctx.physics.box(x, y + s / 2, z, s / 2, s / 2, s / 2, rot);
}

export function bench(ctx: GameCtx, x: number, z: number, rot: number) {
  const g = group(ctx.scene, x, 0, z, rot);
  const wood = mat("#c98a55");
  part(g, geo.rbox(1.7, 0.08, 0.5, 0.03), wood, 0, 0.45, 0);
  part(g, geo.rbox(1.7, 0.3, 0.06, 0.03), wood, 0, 0.75, -0.22, { rx: -0.15 });
  for (const s of [-0.7, 0.7]) part(g, geo.rbox(0.08, 0.45, 0.45, 0.02), mat("#5d6470"), s, 0.22, 0);
  ctx.physics.box(x, 0.25, z, 0.85, 0.25, 0.25, rot);
}

export function lamp(ctx: GameCtx, x: number, z: number) {
  const g = group(ctx.scene, x, 0, z);
  part(g, geo.cyl(0.05, 0.07, 3.2, 10), mat("#5d6470"), 0, 1.6, 0);
  part(g, geo.sphere(0.2, 14, 10), mat("#fff1c9", { emissive: "#ffe2a0", emissiveIntensity: 0.6 }), 0, 3.3, 0);
  ctx.physics.cylinder(x, 1.6, z, 1.6, 0.08);
}

export function postBox(ctx: GameCtx, x: number, z: number) {
  const g = group(ctx.scene, x, 0, z);
  const red = mat("#e2403a", { rough: 0.5 });
  part(g, geo.cyl(0.28, 0.28, 1.1, 18), red, 0, 0.65, 0);
  part(g, geo.sphere(0.28, 18, 10), red, 0, 1.2, 0, { sy: 0.5 });
  part(g, geo.rbox(0.3, 0.05, 0.08, 0.02), mat("#3a2a2a"), 0, 0.95, 0.27);
  part(g, geo.cyl(0.32, 0.32, 0.1, 18), mat("#3a2a2a"), 0, 0.05, 0);
  ctx.physics.cylinder(x, 0.65, z, 0.65, 0.3);
}

export function utilityPoles(ctx: GameCtx, xs: number[], z: number) {
  const concrete = mat("#c4bdb3");
  const tops: THREE.Vector3[][] = [];
  for (const x of xs) {
    const g = group(ctx.scene, x, 0, z);
    part(g, geo.cyl(0.12, 0.16, 7.5, 10), concrete, 0, 3.75, 0);
    part(g, geo.rbox(1.5, 0.1, 0.12, 0.03), concrete, 0, 6.8, 0);
    if (Math.abs(x) % 20 < 1) part(g, geo.cyl(0.22, 0.22, 0.6, 12), mat("#9aa3ad"), 0.35, 6.2, 0);
    ctx.physics.cylinder(x, 3.75, z, 3.75, 0.16);
    tops.push([new THREE.Vector3(x - 0.65, 6.86, z), new THREE.Vector3(x, 7.5, z), new THREE.Vector3(x + 0.65, 6.86, z)]);
  }
  // Sagging wires between poles: very "Japanese street".
  const tubes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < tops.length - 1; i++) {
    for (let k = 0; k < 3; k++) {
      const a = tops[i][k];
      const b = tops[i + 1][k];
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= 0.7;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      tubes.push(new THREE.TubeGeometry(curve, 16, 0.018, 4, false));
    }
  }
  if (tubes.length) {
    const merged = mergeTubes(tubes);
    const wires = new THREE.Mesh(merged, mat("#3d3d45"));
    wires.castShadow = true;
    ctx.scene.add(wires);
  }
}

function mergeTubes(list: THREE.BufferGeometry[]) {
  // Tubes share the same attribute layout, so a manual concat is enough.
  let vCount = 0;
  let iCount = 0;
  for (const g of list) {
    vCount += g.attributes.position.count;
    iCount += g.index!.count;
  }
  const pos = new Float32Array(vCount * 3);
  const nor = new Float32Array(vCount * 3);
  const idx = new Uint32Array(iCount);
  let vo = 0;
  let io = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array as Float32Array, vo * 3);
    nor.set(g.attributes.normal.array as Float32Array, vo * 3);
    const gi = g.index!.array;
    for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + vo;
    vo += g.attributes.position.count;
    io += gi.length;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

const DRINKS = ["#ff6b6b", "#ffd166", "#4ecdc4", "#a0e57c", "#7aa6ff", "#ff9fd2"];

export function vendingMachine(ctx: GameCtx, x: number, z: number, rot: number, color: string) {
  const g = group(ctx.scene, x, 0, z, rot);
  part(g, geo.rbox(0.95, 1.85, 0.75, 0.08), mat(color, { rough: 0.45 }), 0, 0.93, 0);
  part(g, geo.rbox(0.8, 0.8, 0.06, 0.04), mat("#f4fbff", { emissive: "#eaf6ff", emissiveIntensity: 0.6 }), 0, 1.35, 0.37);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 5; c++) {
      part(g, geo.rbox(0.1, 0.18, 0.06, 0.03), mat(DRINKS[(r * 5 + c) % DRINKS.length], { rough: 0.4 }), -0.28 + c * 0.14, 1.1 + r * 0.24, 0.41, {
        shadow: false,
      });
    }
  }
  part(g, geo.rbox(0.62, 0.2, 0.06, 0.03), mat("#2c2c34"), 0, 0.35, 0.37);
  part(g, geo.rbox(0.16, 0.24, 0.06, 0.03), mat("#c7ccd3"), 0.3, 0.82, 0.38);
  ctx.physics.box(x, 0.93, z, 0.48, 0.93, 0.38, rot);

  const front = new THREE.Vector3(Math.sin(rot), 0, Math.cos(rot));
  const slot = new THREE.Vector3(x, 0.35, z).addScaledVector(front, 0.5);
  const at = new THREE.Vector3(x, 0, z).addScaledVector(front, 0.9);
  const cans: { body: RAPIER.RigidBody; mesh: THREE.Object3D }[] = [];
  ctx.interactables.push({
    pos: () => at,
    radius: 1.1,
    icon: "🥤",
    label: "かう",
    enabled: () => true,
    act: () => {
      ctx.sfx.clunk();
      if (cans.length >= 8) {
        const old = cans.shift()!;
        ctx.physics.world.removeRigidBody(old.body);
        old.mesh.removeFromParent();
        ctx.dynamics.splice(ctx.dynamics.findIndex((d) => d.body === old.body), 1);
      }
      const color = DRINKS[Math.floor(Math.random() * DRINKS.length)];
      const mesh = new THREE.Group();
      part(mesh, geo.cyl(0.05, 0.05, 0.14, 12), mat(color, { rough: 0.35 }));
      part(mesh, geo.cyl(0.045, 0.05, 0.02, 12), mat("#d8dde3", { rough: 0.3 }), 0, 0.08, 0);
      ctx.scene.add(mesh);
      const body = ctx.physics.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(slot.x, slot.y, slot.z)
          .setLinvel(front.x * 2.2, 1.6, front.z * 2.2)
          .setAngvel({ x: Math.random() * 4, y: 0, z: 6 }),
      );
      ctx.physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.07, 0.05).setDensity(0.5).setRestitution(0.4).setFriction(0.6), body);
      const entry = { body, mesh };
      cans.push(entry);
      ctx.dynamics.push(entry);
    },
  });
}

/** A bouncy ball the player can push around. */
export function ball(ctx: GameCtx, x: number, z: number, r: number, colors: string[]) {
  const geom = new THREE.SphereGeometry(r, 24, 16);
  const col = new Float32Array(geom.attributes.position.count * 3);
  const p = geom.attributes.position;
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const seg = Math.floor(((a + Math.PI) / (Math.PI * 2)) * colors.length) % colors.length;
    c.set(Math.abs(p.getY(i)) > r * 0.9 ? "#ffffff" : colors[seg]);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geom.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }));
  mesh.castShadow = true;
  mesh.userData.dynamic = true;
  ctx.scene.add(mesh);
  const body = ctx.physics.world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(x, r + 0.05, z).setLinearDamping(0.4).setAngularDamping(0.6),
  );
  ctx.physics.world.createCollider(RAPIER.ColliderDesc.ball(r).setDensity(0.15).setRestitution(0.75).setFriction(0.8), body);
  ctx.dynamics.push({ body, mesh });
}

export function tree(ctx: GameCtx, x: number, z: number, s: number, kind: "green" | "sakura", rnd: () => number, y = 0) {
  ctx.inst.add("trunk", m4(x, y + 0.75 * s, z, rnd() * 6, s, s, s));
  const greens = ["#7cc46a", "#8fd16f", "#6ab65f", "#9ad97a"];
  const pinks = ["#ffc4d6", "#ffb3c9", "#ffd3e0", "#ffbcd0"];
  const pal = kind === "green" ? greens : pinks;
  const blobs = 3 + Math.floor(rnd() * 2);
  ctx.inst.add("canopy", m4(x, y + 2.1 * s, z, 0, 1.15 * s, 1.0 * s, 1.15 * s), pal[Math.floor(rnd() * pal.length)]);
  for (let i = 0; i < blobs; i++) {
    const a = (i / blobs) * Math.PI * 2 + rnd();
    const bs = (0.55 + rnd() * 0.25) * s;
    ctx.inst.add(
      "canopy",
      m4(x + Math.cos(a) * 0.75 * s, y + (1.85 + rnd() * 0.6) * s, z + Math.sin(a) * 0.75 * s, 0, bs),
      pal[Math.floor(rnd() * pal.length)],
    );
  }
  ctx.physics.cylinder(x, y + 0.8 * s, z, 0.8 * s, 0.17 * s);
  ctx.blocked.push({ x0: x - 0.4, x1: x + 0.4, z0: z - 0.4, z1: z + 0.4 });
}

export function rock(ctx: GameCtx, x: number, z: number, s: number, rnd: () => number, solid = true) {
  const tone = ["#cfc7bb", "#bdb5aa", "#d9d1c4"][Math.floor(rnd() * 3)];
  ctx.inst.add("rock", m4(x, s * 0.25, z, rnd() * 6, s, s * 0.6, s * (0.8 + rnd() * 0.4)), tone);
  if (solid && s > 0.5) ctx.physics.cylinder(x, s * 0.3, z, s * 0.3, s * 0.8);
}

/** Raised shrine platform with stairs, a torii gate and a bell the player can ring. */
export function shrine(ctx: GameCtx, cx: number, cz: number, rnd: () => number) {
  const H = 1.6;
  const S = 8;
  const stone = mat("#d8cfc0");
  const g = group(ctx.scene, cx, 0, cz);
  part(g, geo.rbox(S, H, S, 0.12), stone, 0, H / 2, 0);
  part(g, geo.rbox(S - 0.4, 0.04, S - 0.4, 0.02), mat("#ece5d8"), 0, H + 0.01, 0, { shadow: false });
  ctx.physics.box(cx, H / 2, cz, S / 2, H / 2, S / 2);
  block(ctx, cx, cz, S, S, 0, 0.2);

  // Stairs down toward the street (−z).
  const steps = 7;
  for (let k = 0; k < steps; k++) {
    const top = (k + 1) * (H / (steps + 1));
    const zc = cz - S / 2 - (steps - k - 0.5) * 0.32;
    part(ctx.scene, geo.rbox(2.6, top, 0.34, 0.04), stone, cx, top / 2, zc);
    ctx.physics.box(cx, top / 2, zc, 1.3, top / 2, 0.16);
  }
  block(ctx, cx, cz - S / 2 - 1.2, 2.8, 2.4, 0, 0.1);

  // Torii.
  const red = mat("#e5483b", { rough: 0.55 });
  const tz = -S / 2 + 0.8;
  for (const s of [-1.15, 1.15]) {
    part(g, geo.cyl(0.13, 0.15, 2.7, 14), red, s, H + 1.35, tz);
    part(g, geo.cyl(0.2, 0.2, 0.2, 14), mat("#3a2a2a"), s, H + 0.1, tz);
    ctx.physics.cylinder(cx + s, H + 1.35, cz + tz, 1.35, 0.15);
  }
  part(g, geo.rbox(3.5, 0.2, 0.32, 0.06), mat("#3a2a2a", { rough: 0.5 }), 0, H + 2.8, tz);
  part(g, geo.rbox(3.2, 0.16, 0.26, 0.05), red, 0, H + 2.62, tz);
  part(g, geo.rbox(2.7, 0.14, 0.18, 0.04), red, 0, H + 2.15, tz);

  // Stone lanterns.
  for (const s of [-2.6, 2.6]) {
    const l = group(g, s, H, -S / 2 + 1.4);
    const grey = mat("#c9c2b7");
    part(l, geo.cyl(0.25, 0.3, 0.2, 8), grey, 0, 0.1, 0);
    part(l, geo.cyl(0.1, 0.12, 0.7, 8), grey, 0, 0.55, 0);
    part(l, geo.rbox(0.42, 0.34, 0.42, 0.04), mat("#efe8da", { emissive: "#ffe6a8", emissiveIntensity: 0.3 }), 0, 1.07, 0);
    part(l, geo.cone(0.42, 0.3, 4), grey, 0, 1.39, 0, { ry: Math.PI / 4 });
    ctx.physics.cylinder(cx + s, H + 0.7, cz - S / 2 + 1.4, 0.7, 0.28);
  }

  // Small shrine house with a bell.
  const hz = S / 2 - 1.6;
  const wood = mat("#b07a4f");
  part(g, geo.rbox(2.0, 0.4, 1.7, 0.05), mat("#9a6a44"), 0, H + 0.2, hz);
  part(g, geo.rbox(1.5, 1.2, 1.2, 0.06), wood, 0, H + 1.0, hz);
  part(g, gableRoof(2.3, 1.9, 0.75), mat("#5a6b5a", { rough: 0.6 }), 0, H + 1.58, hz);
  part(g, geo.rbox(0.9, 0.9, 0.06, 0.03), mat("#e9d8b8"), 0, H + 1.0, hz - 0.62);
  ctx.physics.box(cx, H + 0.9, cz + hz, 1.0, 0.9, 0.85);

  const bellPivot = group(g, 0, H + 1.95, hz - 1.05);
  bellPivot.userData.dynamic = true;
  part(g, geo.rbox(1.4, 0.08, 0.08, 0.02), wood, 0, H + 1.98, hz - 1.05);
  part(bellPivot, geo.sphere(0.16, 14, 10), mat("#f2c84b", { rough: 0.25 }), 0, -0.22, 0);
  part(bellPivot, geo.cyl(0.025, 0.025, 1.0, 6), mat("#f3e9dc"), 0, -0.85, 0);
  part(bellPivot, geo.cyl(0.03, 0.03, 0.3, 6), red, 0, -1.1, 0.01);

  let swing = 0;
  let swingV = 0;
  ctx.updaters.push((dt) => {
    swingV += (-swing * 30 - swingV * 1.6) * dt;
    swing += swingV * dt;
    bellPivot.rotation.x = swing;
  });
  const bellAt = new THREE.Vector3(cx, H, cz + hz - 1.6);
  ctx.interactables.push({
    pos: () => bellAt,
    radius: 1.3,
    icon: "🔔",
    label: "ならす",
    enabled: () => true,
    act: () => {
      swingV += 4;
      ctx.sfx.bell();
      for (let i = 0; i < 10; i++) {
        ctx.fx.sparkle.spawn(
          new THREE.Vector3(cx, H + 1.8, cz + hz - 1.05),
          new THREE.Vector3((rnd() - 0.5) * 2, 1 + rnd() * 1.5, (rnd() - 0.5) * 2),
          { life: 0.9, size: 0.09, drag: 2, color: "#ffe680" },
        );
      }
    },
  });
}

/** Station building with a passport stamp podium in front. */
export function station(ctx: GameCtx, x: number, z: number, onStamp: () => boolean) {
  house(ctx, x, z, { w: 6, d: 4, h: 3.4, rot: 0, wall: "#ffffff", roof: "#3f8f8a", door: "#7a8a96" });
  const g = group(ctx.scene, x, 0, z);
  part(g, geo.rbox(3.2, 0.62, 0.12, 0.06), mat("#3f8f8a"), 0, 2.85, 2.08);
  const signMat = new THREE.MeshStandardMaterial({ map: textTexture("えき", { bg: "#3f8f8a", fg: "#ffffff" }), roughness: 0.6 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.55), signMat);
  plane.position.set(0, 2.85, 2.15);
  g.add(plane);

  const px = x - 2.2;
  const pz = z + 3.1;
  const pod = group(ctx.scene, px, 0, pz);
  part(pod, geo.rbox(0.7, 0.85, 0.55, 0.06), mat("#c98a55"), 0, 0.42, 0);
  part(pod, geo.rbox(0.8, 0.06, 0.62, 0.03), mat("#fff3e0"), 0, 0.87, 0);
  const stamp = group(pod, 0, 0.9, 0);
  stamp.userData.dynamic = true;
  part(stamp, geo.cyl(0.13, 0.13, 0.1, 16), mat("#e0526b"), 0, 0.05, 0);
  part(stamp, geo.cyl(0.04, 0.05, 0.22, 10), mat("#8a5a3a"), 0, 0.2, 0);
  part(stamp, geo.sphere(0.07, 10, 8), mat("#8a5a3a"), 0, 0.33, 0);
  ctx.physics.box(px, 0.45, pz, 0.35, 0.45, 0.28);
  let done = false;
  let bounce = 0;
  ctx.updaters.push((dt, t) => {
    bounce = Math.max(0, bounce - dt * 3);
    stamp.position.y = 0.9 + (done ? 0 : Math.abs(Math.sin(t * 3)) * 0.06) - Math.sin(bounce * Math.PI) * 0.1;
  });
  const at = new THREE.Vector3(px, 0, pz + 0.7);
  ctx.interactables.push({
    pos: () => at,
    radius: 1.2,
    icon: "📕",
    label: "スタンプ",
    enabled: () => !done,
    act: () => {
      bounce = 1;
      done = onStamp();
    },
  });
}
