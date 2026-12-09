import * as THREE from "three";
import { geo, glows, mat, part, group, m4, noDetailShadows } from "../engine/kit";
import { roofTiles, concreteBlocks, worldUVBox } from "../engine/textures";
import type { GameCtx, Rect } from "./context";

/** Building blocks for a rural Japanese neighborhood (modeled on lanes in Konan, Shiga). */

let roofMat: THREE.MeshStandardMaterial | null = null;
const tileMat = () => (roofMat ??= new THREE.MeshStandardMaterial({ map: roofTiles(), roughness: 0.55 }));
let wallMat: THREE.MeshStandardMaterial | null = null;
const blockMat = () => (wallMat ??= new THREE.MeshStandardMaterial({ map: concreteBlocks(), roughness: 0.95 }));

const WOOD = "#4a3a31";
const PLASTER = "#f1ece2";

/**
 * Hip roof (寄棟). Base w×d at y=0, ridge on top. UVs run along the eaves (u) and down the slope (v),
 * in meters, so the tile texture keeps the same scale on every roof.
 */
export function hipRoof(w: number, d: number, h: number) {
  const along = w >= d;
  const W = along ? w : d;
  const D = along ? d : w;
  const r = (W - D) / 2;
  const hw = W / 2;
  const hd = D / 2;
  const slope = Math.hypot(hd, h);
  const A = [-hw, 0, hd];
  const B = [hw, 0, hd];
  const C = [hw, 0, -hd];
  const Dd = [-hw, 0, -hd];
  const R1 = [-r, h, 0];
  const R2 = [r, h, 0];
  const pos: number[] = [];
  const uv: number[] = [];
  // uvOf picks which horizontal axis runs along the eave for each face.
  const tri = (a: number[], b: number[], c: number[], axis: 0 | 2, flip: number) => {
    for (const p of [a, b, c]) {
      pos.push(p[0], p[1], p[2]);
      uv.push(p[axis] * flip, (1 - p[1] / h) * slope);
    }
  };
  tri(A, B, R2, 0, 1);
  tri(A, R2, R1, 0, 1);
  tri(C, Dd, R1, 0, -1);
  tri(C, R1, R2, 0, -1);
  tri(B, C, R2, 2, -1);
  tri(Dd, A, R1, 2, 1);
  tri(A, Dd, C, 0, 1);
  tri(A, C, B, 0, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  if (!along) g.rotateY(Math.PI / 2);
  return { geom: g, ridge: r * 2, along };
}

export function roof(parent: THREE.Object3D, w: number, d: number, h: number, y: number, z = 0) {
  const { geom, ridge, along } = hipRoof(w, d, h);
  part(parent, geom, tileMat(), 0, y, z);
  // Fascia board gives the eaves some thickness.
  part(parent, geo.rbox(w, 0.14, d, 0.04), mat("#3d3833"), 0, y - 0.06, z);
  // Ridge cap and the decorative end tiles (onigawara).
  const len = Math.max(0.6, ridge + 0.5);
  part(
    parent,
    geo.rbox(along ? len : 0.3, 0.22, along ? 0.3 : len, 0.08),
    mat("#565d68", { rough: 0.5 }),
    0,
    y + h + 0.02,
    z,
  );
  for (const s of [1, -1]) {
    const ox = along ? (s * len) / 2 : 0;
    const oz = along ? 0 : (s * len) / 2;
    part(parent, geo.rbox(0.34, 0.42, 0.34, 0.08), mat("#565d68", { rough: 0.5 }), ox, y + h + 0.12, z + oz);
  }
}

/** Lattice panel (sliding door or window). */
export function lattice(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  cols: number,
  rows: number,
  fill = "#efe6cf",
  ry = 0,
) {
  const g = group(parent, x, y, z, ry);
  part(g, geo.rbox(w + 0.12, h + 0.12, 0.08, 0.02), mat(WOOD), 0, 0, 0);
  part(
    g,
    geo.rbox(w, h, 0.09, 0.02),
    glows(mat(fill, { emissive: "#ffefd2", emissiveIntensity: 0.15 }), 0.9),
    0,
    0,
    0.015,
    { shadow: false },
  );
  // The bars stop just short of the paper's edges so their ends don't z-fight with its sides.
  for (let i = 1; i < cols; i++)
    part(g, geo.box(0.03, h - 0.01, 0.12), mat(WOOD), -w / 2 + (i * w) / cols, 0, 0.02, { shadow: false });
  for (let j = 1; j < rows; j++)
    part(g, geo.box(w - 0.01, 0.03, 0.12), mat(WOOD), 0, -h / 2 + (j * h) / rows, 0.02, { shadow: false });
}

/** Wall box with a dark wooden lower half, posts and a beam: the look of an old Shiga farmhouse. */
function storey(parent: THREE.Object3D, w: number, h: number, d: number, y: number, z: number, wainscot: number) {
  part(parent, geo.rbox(w, h, d, 0.05), mat(PLASTER), 0, y + h / 2, z);
  if (wainscot > 0)
    part(parent, geo.rbox(w + 0.04, wainscot, d + 0.04, 0.03), mat(WOOD, { rough: 0.9 }), 0, y + wainscot / 2, z);
  // The beam stands a little above the plaster, and the posts stop a little below, so no tops share a plane.
  part(parent, geo.rbox(w + 0.06, 0.165, d + 0.06, 0.03), mat(WOOD), 0, y + h - 0.0775, z);
  const ph = h - 0.01;
  const posts = Math.max(2, Math.round(w / 1.8));
  for (let i = 0; i <= posts; i++) {
    const px = -w / 2 + (i * w) / posts;
    part(parent, geo.box(0.14, ph, 0.06), mat(WOOD), px, y + ph / 2, z + d / 2 + 0.02, { shadow: false });
    part(parent, geo.box(0.14, ph, 0.06), mat(WOOD), px, y + ph / 2, z - d / 2 - 0.02, { shadow: false });
  }
  for (const s of [1, -1])
    part(parent, geo.box(0.06, ph, 0.14), mat(WOOD), s * (w / 2 + 0.02), y + ph / 2, z, { shadow: false });
}

/** Traditional house (民家) with a tiled hip roof. Front faces +z before rotation. */
export function minka(
  ctx: GameCtx,
  x: number,
  z: number,
  o: { w: number; d: number; rot: number; twoStory: boolean; entrance?: boolean },
) {
  const { w, d, rot } = o;
  const g = group(ctx.scene, x, 0, z, rot);
  part(g, geo.rbox(w + 0.2, 0.25, d + 0.2, 0.04), mat("#b9b2a6"), 0, 0.12, 0);
  const H1 = 2.7;
  storey(g, w, H1, d, 0.2, 0, 1.0);
  const fz = d / 2 + 0.05;
  // Entrance with sliding lattice doors, a step and a little canopy.
  if (o.entrance !== false) {
    lattice(g, -w * 0.22 - 0.45, 1.15, fz, 0.85, 1.75, 3, 6);
    lattice(g, -w * 0.22 + 0.45, 1.15, fz, 0.85, 1.75, 3, 6);
  }
  part(g, geo.rbox(2.2, 0.15, 0.9, 0.04), mat("#cfc8bb"), -w * 0.22, 0.08, fz + 0.45);
  for (const s of [1, -1]) lattice(g, s * (w / 2 + 0.05), 1.75, 0, 1.4, 0.9, 4, 3, "#e7eef0", (s * Math.PI) / 2);
  lattice(g, w * 0.24, 1.75, fz, 1.8, 0.95, 6, 3, "#e7eef0");
  for (const s of [1, -1]) lattice(g, s * 1.2, 1.75, -fz, 1.4, 0.9, 4, 3, "#e7eef0", Math.PI);

  if (o.twoStory) {
    roof(g, w + 1.4, d + 1.4, 1.0, H1 + 0.2);
    const w2 = Math.round(w * 0.66 * 10) / 10;
    const d2 = Math.round(d * 0.66 * 10) / 10;
    const z2 = -d * 0.06;
    storey(g, w2, 2.3, d2, H1 + 0.45, z2, 0.45);
    lattice(g, -w2 * 0.2, H1 + 1.65, z2 + d2 / 2 + 0.05, 1.5, 0.9, 5, 3, "#e7eef0");
    lattice(g, w2 * 0.25, H1 + 1.65, z2 + d2 / 2 + 0.05, 1.0, 0.9, 3, 3, "#e7eef0");
    roof(g, w2 + 1.4, d2 + 1.4, 1.4, H1 + 2.75, z2);
  } else {
    roof(g, w + 1.5, d + 1.5, 1.7, H1 + 0.2);
  }
  // Window and door frames, the step and the canopy throw no shadow (see `noDetailShadows`).
  noDetailShadows(g);
  ctx.physics.box(x, (H1 + 0.2) / 2, z, w / 2, (H1 + 0.2) / 2, d / 2, rot);
  blockRect(ctx, x, z, w + 1.5, d + 1.5, rot);
}

function blockRect(ctx: GameCtx, x: number, z: number, w: number, d: number, rot: number) {
  const swap = Math.abs(Math.sin(rot)) > 0.5;
  const hw = (swap ? d : w) / 2;
  const hd = (swap ? w : d) / 2;
  ctx.blocked.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd });
}

/** Concrete block wall (ブロック塀) between two points on one axis. 1 m high: she can jump up and walk along it. */
export function blockWall(ctx: GameCtx, x0: number, z0: number, x1: number, z1: number, h = 1.0) {
  const alongX = Math.abs(z1 - z0) < 1e-6;
  const L = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
  if (L < 0.2) return;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const t = 0.16;
  const g = group(ctx.scene, cx, 0, cz, alongX ? 0 : Math.PI / 2);
  part(g, worldUVBox(L, h, t, 0.8), blockMat(), 0, h / 2, 0);
  part(g, geo.rbox(L + 0.04, 0.07, t + 0.06, 0.02), mat("#d8d4cc"), 0, h + 0.03, 0);
  // Decorative breeze blocks.
  for (let s = -L / 2 + 1.2; s < L / 2 - 0.6; s += 2.4) {
    part(g, geo.rbox(0.2, 0.2, t + 0.02, 0.03), mat("#8a8780"), s, h * 0.62, 0, { rz: Math.PI / 4, shadow: false });
  }
  ctx.physics.box(cx, h / 2, cz, alongX ? L / 2 : t / 2, h / 2, alongX ? t / 2 : L / 2);
  ctx.blocked.push(
    alongX
      ? { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: cz - 0.25, z1: cz + 0.25 }
      : { x0: cx - 0.25, x1: cx + 0.25, z0: Math.min(z0, z1), z1: Math.max(z0, z1) },
  );
}

export function gatePost(ctx: GameCtx, x: number, z: number, light: boolean) {
  const g = group(ctx.scene, x, 0, z);
  part(g, geo.rbox(0.38, 1.3, 0.38, 0.04), mat("#bdb6aa"), 0, 0.65, 0);
  part(g, geo.rbox(0.46, 0.08, 0.46, 0.03), mat("#a59e92"), 0, 1.34, 0);
  if (light)
    part(
      g,
      geo.sphere(0.13, 14, 10),
      glows(mat("#ffffff", { emissive: "#fff3d6", emissiveIntensity: 0.4 }), 2.5),
      0,
      1.5,
      0,
    );
  ctx.physics.box(x, 0.68, z, 0.2, 0.68, 0.2);
}

/** Stone lantern (灯籠). */
export function lantern(ctx: GameCtx, x: number, y: number, z: number, s = 1) {
  const l = group(ctx.scene, x, y, z);
  l.scale.setScalar(s);
  const grey = mat("#c9c2b7");
  part(l, geo.cyl(0.25, 0.3, 0.2, 8), grey, 0, 0.1, 0);
  part(l, geo.cyl(0.1, 0.12, 0.7, 8), grey, 0, 0.55, 0);
  part(
    l,
    geo.rbox(0.42, 0.34, 0.42, 0.04),
    glows(mat("#efe8da", { emissive: "#ffe6a8", emissiveIntensity: 0.3 }), 1.8),
    0,
    1.07,
    0,
  );
  part(l, geo.cone(0.42, 0.3, 4), grey, 0, 1.39, 0, { ry: Math.PI / 4 });
  part(l, geo.sphere(0.07, 8, 6), grey, 0, 1.58, 0);
  ctx.physics.cylinder(x, y + 0.7 * s, z, 0.7 * s, 0.28 * s);
}

/** Cloud-pruned garden pine (庭木の松). Uses instancing; call inst.flush later. */
export function niwaki(ctx: GameCtx, x: number, z: number, s: number, rnd: () => number) {
  let px = x;
  let py = 0;
  let pz = z;
  const segs = 3;
  const tips: THREE.Vector3[] = [];
  for (let i = 0; i < segs; i++) {
    const lean = (rnd() - 0.5) * 0.7;
    const turn = rnd() * Math.PI * 2;
    const len = (0.9 + rnd() * 0.3) * s;
    const dx = Math.sin(lean) * Math.cos(turn) * len;
    const dz = Math.sin(lean) * Math.sin(turn) * len;
    const dy = Math.cos(lean) * len;
    // Cylinder from (px,py,pz) toward (dx,dy,dz).
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const mtx = new THREE.Matrix4().compose(
      new THREE.Vector3(px + dx / 2, py + dy / 2, pz + dz / 2),
      q,
      new THREE.Vector3(s * (1 - i * 0.2), len, s * (1 - i * 0.2)),
    );
    ctx.inst.add("pineTrunk", mtx);
    px += dx;
    py += dy;
    pz += dz;
    if (i > 0) tips.push(new THREE.Vector3(px, py, pz));
    // A side branch with a cloud of needles on its end.
    const ba = rnd() * Math.PI * 2;
    const bl = (0.6 + rnd() * 0.4) * s;
    tips.push(new THREE.Vector3(px + Math.cos(ba) * bl, py - 0.1 * s, pz + Math.sin(ba) * bl));
  }
  const greens = ["#3f7d48", "#4a8a50", "#386f42", "#55955a"];
  for (const t of tips) {
    const r = (0.45 + rnd() * 0.25) * s;
    ctx.inst.add(
      "pineCloud",
      m4(t.x, t.y, t.z, rnd() * 6, r * 1.25, r * 0.55, r * 1.1),
      greens[Math.floor(rnd() * greens.length)],
    );
  }
  ctx.physics.cylinder(x, 0.6 * s, z, 0.6 * s, 0.14 * s);
  ctx.blocked.push({ x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5 });
}

/** Road-side concrete gutter (側溝) running along x, with some covered sections. */
export function gutterX(ctx: GameCtx, x0: number, x1: number, z: number, rnd: () => number) {
  const L = x1 - x0;
  part(ctx.scene, geo.rbox(L, 0.04, 0.46, 0.01), mat("#cbc6bb"), (x0 + x1) / 2, 0.02, z, { shadow: false });
  part(ctx.scene, geo.rbox(L - 0.02, 0.045, 0.22, 0.01), mat("#6f6d68"), (x0 + x1) / 2, 0.024, z, { shadow: false });
  let covered = rnd() < 0.5;
  for (let x = x0 + 0.5; x < x1; x += 1) {
    if (rnd() < 0.15) covered = !covered;
    if (covered) ctx.inst.add("gutterSlab", m4(x, 0.04, z, 0));
  }
}

export function gutterZ(ctx: GameCtx, z0: number, z1: number, x: number, rnd: () => number) {
  const L = z1 - z0;
  part(ctx.scene, geo.rbox(0.46, 0.04, L, 0.01), mat("#cbc6bb"), x, 0.02, (z0 + z1) / 2, { shadow: false });
  part(ctx.scene, geo.rbox(0.22, 0.045, L - 0.02, 0.01), mat("#6f6d68"), x, 0.024, (z0 + z1) / 2, { shadow: false });
  let covered = rnd() < 0.5;
  for (let z = z0 + 0.5; z < z1; z += 1) {
    if (rnd() < 0.15) covered = !covered;
    if (covered) ctx.inst.add("gutterSlab", m4(x, 0.04, z, Math.PI / 2));
  }
}

/**
 * Rice paddies (田んぼ) on a grid, clipped to the island. Each plot is ringed by a low grass ridge
 * (畦) you can walk along. Returns the plot rectangles and the rice plant positions.
 */
export function paddies(
  ctx: GameCtx,
  area: Rect,
  cell: { w: number; d: number },
  insideIsland: (x: number, z: number) => boolean,
  rnd: () => number,
) {
  const plots: Rect[] = [];
  const rice: { x: number; z: number; s: number }[] = [];
  const ridges = new Set<string>();
  const cols = Math.floor((area.x1 - area.x0) / cell.w);
  const rows = Math.floor((area.z1 - area.z0) / cell.d);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const p = {
        x0: area.x0 + i * cell.w,
        x1: area.x0 + (i + 1) * cell.w,
        z0: area.z0 + j * cell.d,
        z1: area.z0 + (j + 1) * cell.d,
      };
      if (![p.x0, p.x1].every((x) => [p.z0, p.z1].every((z) => insideIsland(x, z)))) continue;
      plots.push(p);
      ridges.add(`x|${p.x0}|${p.z0}|${p.x1}`);
      ridges.add(`x|${p.x0}|${p.z1}|${p.x1}`);
      ridges.add(`z|${p.x0}|${p.z0}|${p.z1}`);
      ridges.add(`z|${p.x1}|${p.z0}|${p.z1}`);
    }
  }
  const water = mat("#8fa868", { rough: 0.3 });
  const water2 = mat("#9ab26c", { rough: 0.3 });
  for (const [k, p] of plots.entries()) {
    part(
      ctx.scene,
      geo.rbox(p.x1 - p.x0, 0.03, p.z1 - p.z0, 0.01),
      k % 3 === 0 ? water2 : water,
      (p.x0 + p.x1) / 2,
      0.015,
      (p.z0 + p.z1) / 2,
      {
        shadow: false,
      },
    );
    // Rows of rice, slightly irregular like hand planting.
    const tilt = (rnd() - 0.5) * 0.03;
    for (let x = p.x0 + 0.55; x < p.x1 - 0.4; x += 0.5) {
      for (let z = p.z0 + 0.5; z < p.z1 - 0.35; z += 0.38) {
        rice.push({
          x: x + (rnd() - 0.5) * 0.06 + (z - p.z0) * tilt,
          z: z + (rnd() - 0.5) * 0.06,
          s: 0.8 + rnd() * 0.4,
        });
      }
    }
    ctx.blocked.push(p);
  }
  const grass = mat("#8cc463", { rough: 1 });
  for (const key of ridges) {
    const [axis, a, b, c] = key.split("|");
    const [n1, n2, n3] = [Number(a), Number(b), Number(c)];
    if (axis === "x") {
      const L = n3 - n1 + 0.45;
      part(ctx.scene, geo.rbox(L, 0.2, 0.45, 0.08), grass, (n1 + n3) / 2, 0.1, n2, { shadow: false });
      ctx.physics.box((n1 + n3) / 2, 0.1, n2, L / 2, 0.1, 0.22);
    } else {
      const L = n3 - n2 + 0.45;
      part(ctx.scene, geo.rbox(0.45, 0.2, L, 0.08), grass, n1, 0.1, (n2 + n3) / 2, { shadow: false });
      ctx.physics.box(n1, 0.1, (n2 + n3) / 2, 0.22, 0.1, L / 2);
    }
  }
  return { plots, rice };
}

/** Scarecrow (かかし). */
export function scarecrow(ctx: GameCtx, x: number, z: number, rot: number) {
  const g = group(ctx.scene, x, 0, z, rot);
  const pole = mat("#8a6a48");
  part(g, geo.cyl(0.04, 0.05, 1.7, 8), pole, 0, 0.85, 0);
  part(g, geo.cyl(0.03, 0.03, 1.3, 8), pole, 0, 1.25, 0, { rz: Math.PI / 2 });
  part(g, geo.rbox(0.5, 0.55, 0.22, 0.06), mat("#5b8fd6"), 0, 1.12, 0);
  for (const s of [1, -1]) part(g, geo.rbox(0.4, 0.14, 0.16, 0.05), mat("#5b8fd6"), s * 0.42, 1.25, 0);
  part(g, geo.sphere(0.19, 14, 10), mat("#efdcae"), 0, 1.6, 0);
  for (const s of [1, -1]) part(g, geo.sphere(0.025, 6, 4), mat("#2b1d1b"), s * 0.07, 1.63, 0.17, { shadow: false });
  part(g, geo.torus(0.05, 0.012, Math.PI), mat("#2b1d1b"), 0, 1.55, 0.17, { rz: Math.PI, shadow: false });
  part(g, geo.cone(0.38, 0.22, 16), mat("#e8c66a"), 0, 1.84, 0);
  part(g, geo.cyl(0.4, 0.4, 0.02, 16), mat("#e8c66a"), 0, 1.74, 0);
  ctx.physics.cylinder(x, 0.85, z, 0.85, 0.08);
}
