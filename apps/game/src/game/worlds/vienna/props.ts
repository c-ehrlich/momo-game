import * as THREE from "three";
import { geo, glows, mat, part, group, m4, textTexture } from "../../../engine/kit";
import type { GameCtx, GiftInfo } from "../../context";
import type { HeldItem } from "../../items";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { hipRoof } from "../../japan";
import { t } from "../../../i18n";

/** Building blocks for the Vienna island: pastel facades, the cathedral, a baroque church, the Riesenrad. */

// --- Shared materials and textures ---------------------------------------------------------

let cobbleTex: THREE.Texture | null = null;
/** Cobblestones: staggered rounded stones. One repeat = 2 m. */
function cobbles() {
  if (cobbleTex) return cobbleTex;
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#a69c8e";
  g.fillRect(0, 0, S, S);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rows = 10;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 9;
    const cw = S / cols;
    const off = r % 2 ? cw / 2 : 0;
    for (let k = -1; k < cols; k++) {
      const x = k * cw + off + 1.5;
      const y = r * rh + 1.5;
      const l = 184 + Math.floor(rnd() * 26);
      g.fillStyle = `rgb(${l},${l - 6},${l - 15})`;
      g.beginPath();
      g.roundRect(x, y, cw - 3, rh - 3, 7);
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.12)";
      g.beginPath();
      g.roundRect(x + 3, y + 2, cw - 12, 4, 2);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return (cobbleTex = t);
}

const cobbleMats = new Map<string, THREE.MeshStandardMaterial>();
/** Cobble material tinted by `color` (white = the texture's own stone color). */
export function cobbleMat(color = "#ffffff") {
  let m = cobbleMats.get(color);
  if (!m) cobbleMats.set(color, (m = new THREE.MeshStandardMaterial({ map: cobbles(), color, roughness: 0.95 })));
  return m;
}

/**
 * Flat cobbled area: the part of a circle of radius `r` between z0 and z1 (or a rectangle when
 * `x0`/`x1` are given), laid just above the ground.
 */
export function cobbleArea(
  ctx: GameCtx,
  o: { z0: number; z1: number; r?: number; x0?: number; x1?: number; color?: string; y?: number },
) {
  const pts: THREE.Vector2[] = [];
  if (o.x0 !== undefined && o.x1 !== undefined) {
    pts.push(
      new THREE.Vector2(o.x0, -o.z0),
      new THREE.Vector2(o.x1, -o.z0),
      new THREE.Vector2(o.x1, -o.z1),
      new THREE.Vector2(o.x0, -o.z1),
    );
  } else {
    const r = o.r ?? 30;
    const n = 40;
    for (let i = 0; i <= n; i++) {
      const z = o.z0 + ((o.z1 - o.z0) * i) / n;
      pts.push(new THREE.Vector2(Math.sqrt(Math.max(0, r * r - z * z)), -z));
    }
    for (let i = n; i >= 0; i--) {
      const z = o.z0 + ((o.z1 - o.z0) * i) / n;
      pts.push(new THREE.Vector2(-Math.sqrt(Math.max(0, r * r - z * z)), -z));
    }
  }
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts));
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2);
  const mesh = new THREE.Mesh(g, cobbleMat(o.color));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = o.y ?? 0.015;
  mesh.receiveShadow = true;
  ctx.scene.add(mesh);
}

/** Two window materials: lit at night (glows) and dark. */
const winLit = () => glows(mat("#a9c3d6", { rough: 0.25, emissive: "#ffcf7a", emissiveIntensity: 0.02 }), 1.7);
const winDark = () => mat("#8fa9bd", { rough: 0.25 });
const IVORY = "#f6efe0";

/** Define the instanced window parts. Call once per build, before any facade. */
export function defineFacadeParts(ctx: GameCtx) {
  ctx.inst.define("vWinLit", geo.box(0.9, 1.6, 0.1), winLit(), false);
  ctx.inst.define("vWinDark", geo.box(0.9, 1.6, 0.1), winDark(), false);
  ctx.inst.define("vFrame", geo.box(1.15, 1.85, 0.08), mat(IVORY), false);
  ctx.inst.define("vPed", geo.box(1.4, 0.18, 0.28), mat(IVORY), false);
  ctx.inst.define("vSill", geo.box(1.25, 0.1, 0.3), mat(IVORY), false);
}

/** World transform helper for a group rotated by `rot` around y at (cx, cz). */
function toWorld(cx: number, cz: number, rot: number, lx: number, lz: number) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [cx + lx * c + lz * s, cz - lx * s + lz * c] as const;
}

export type ShopKind = "bakery" | "cafe" | "pastry" | "plain" | "door";

/**
 * A pastel Viennese apartment house. Front faces local +z, rotated by `rot`. Ground floor is a
 * shop (`shop`) or a plain front with a big arched door. Returns the world position in front of
 * the shop door.
 */
export function facade(
  ctx: GameCtx,
  cx: number,
  cz: number,
  rot: number,
  o: {
    w: number;
    d: number;
    floors: number;
    color: string;
    roof?: string;
    shop?: ShopKind;
    sign?: string;
    awning?: [string, string];
    cupola?: boolean;
  },
) {
  const { w, d, floors } = o;
  const G = 4.2;
  const F = 3.3;
  const H = G + F * (floors - 1);
  const g = group(ctx.scene, cx, 0, cz, rot);
  const wall = mat(o.color);
  const trim = mat(IVORY);
  part(g, geo.rbox(w, H, d, 0.1), wall, 0, H / 2, 0);
  part(g, geo.box(w + 0.12, 0.55, d + 0.12), mat("#cfc4b0"), 0, 0.27, 0);
  // Rusticated ground floor band and a cornice above every floor.
  part(g, geo.box(w + 0.06, G - 0.55, d + 0.06), mat("#ece2cf"), 0, 0.55 + (G - 0.55) / 2, 0, { shadow: false });
  for (let f = 0; f < floors; f++) {
    const y = G + f * F;
    part(g, geo.box(w + 0.3, f === floors - 1 ? 0.45 : 0.2, d + 0.3), trim, 0, y - (f === floors - 1 ? 0.0 : 0.05), 0);
  }
  // Pilasters on the corners.
  for (const s of [-1, 1])
    part(g, geo.box(0.4, H - G, 0.12), trim, s * (w / 2 - 0.2), G + (H - G) / 2, d / 2 + 0.04, { shadow: false });
  // Roof.
  const { geom } = hipRoof(w + 0.5, d + 0.5, 2.6);
  part(g, geom, mat(o.roof ?? "#b8644e", { rough: 0.7 }), 0, H + 0.2, 0);
  for (const s of [-1, 1]) part(g, geo.box(0.5, 1.4, 0.5), mat("#c7b8a5"), s * w * 0.28, H + 2.0, -d * 0.18);
  if (o.cupola) {
    const cy = H + 2.4;
    part(g, geo.cyl(1.3, 1.4, 1.4, 12), trim, 0, cy + 0.7, d * 0.12);
    part(
      g,
      new THREE.SphereGeometry(1.45, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      mat("#79c2a6", { rough: 0.6 }),
      0,
      cy + 1.4,
      d * 0.12,
    );
    part(g, geo.cyl(0.25, 0.3, 0.9, 8), trim, 0, cy + 3.1, d * 0.12);
    part(g, geo.sphere(0.22, 10, 8), mat("#e8c050", { rough: 0.3 }), 0, cy + 3.75, d * 0.12);
  }

  // Upper-floor windows (instanced). Every few is dark so nights look lived-in.
  const n = Math.max(2, Math.floor(w / 2.3));
  const fz = d / 2 + 0.05;
  let k = 0;
  for (let f = 1; f < floors; f++) {
    const y = G + (f - 1) * F + 1.55;
    for (let i = 0; i < n; i++) {
      const lx = -w / 2 + ((i + 0.5) * w) / n;
      const [x, z] = toWorld(cx, cz, rot, lx, fz);
      const [xf, zf] = toWorld(cx, cz, rot, lx, fz - 0.03);
      const [xp, zp] = toWorld(cx, cz, rot, lx, fz + 0.08);
      ctx.inst.add((k++ * 7) % 5 < 3 ? "vWinLit" : "vWinDark", m4(x, y, z, rot));
      ctx.inst.add("vFrame", m4(xf, y, zf, rot));
      ctx.inst.add(f === 1 ? "vPed" : "vSill", m4(xp, f === 1 ? y + 1.05 : y - 0.95, zp, rot));
    }
  }
  // Windows on the sides too, so the corners don't look blank.
  const ns = Math.max(1, Math.floor(d / 2.6));
  for (const side of [-1, 1]) {
    for (let f = 1; f < floors; f++) {
      const y = G + (f - 1) * F + 1.55;
      for (let i = 0; i < ns; i++) {
        const lz = -d / 2 + ((i + 0.5) * d) / ns;
        const [x, z] = toWorld(cx, cz, rot, side * (w / 2 + 0.05), lz);
        ctx.inst.add((k++ * 5) % 4 < 2 ? "vWinLit" : "vWinDark", m4(x, y, z, rot + Math.PI / 2));
      }
    }
  }

  // Ground floor.
  const shopKind = o.shop ?? "door";
  if (shopKind === "door" || shopKind === "plain") {
    part(g, geo.rbox(1.6, 2.8, 0.14, 0.05), mat("#5a3c2c"), 0, 1.4 + 0.3, fz);
    part(
      g,
      new THREE.CylinderGeometry(0.8, 0.8, 0.14, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2),
      mat("#5a3c2c"),
      0,
      3.1,
      fz,
    );
    part(g, geo.box(2.2, 0.25, 0.25), trim, 0, 3.95, fz + 0.05);
    for (const s of [-1, 1]) {
      part(g, geo.box(1.2, 1.9, 0.1), winLit(), s * w * 0.3, 2.0, fz);
      part(g, geo.box(1.45, 2.15, 0.08), trim, s * w * 0.3, 2.0, fz - 0.03);
    }
  } else {
    const [aw1, aw2] = o.awning ?? ["#c8102e", "#ffffff"];
    // Big shop window lit from inside, door to one side, striped awning and a sign.
    const sw = w * 0.56;
    part(g, geo.box(sw + 0.3, 2.5, 0.12), mat("#3d2a22"), -w * 0.12, 1.85, fz);
    part(
      g,
      geo.box(sw, 2.2, 0.1),
      glows(mat("#ffe8bf", { emissive: "#ffd79a", emissiveIntensity: 0.25 }), 1.4),
      -w * 0.12,
      1.85,
      fz + 0.02,
      { shadow: false },
    );
    part(g, geo.box(sw + 0.1, 0.18, 0.5), mat("#3d2a22"), -w * 0.12, 0.7, fz + 0.25);
    part(g, geo.rbox(1.3, 2.6, 0.14, 0.04), mat("#3d2a22"), w * 0.33, 1.6, fz);
    part(
      g,
      geo.box(0.9, 1.4, 0.1),
      glows(mat("#ffe8bf", { emissive: "#ffd79a", emissiveIntensity: 0.25 }), 1.4),
      w * 0.33,
      1.95,
      fz + 0.03,
      { shadow: false },
    );
    const aw = group(g, -w * 0.12, 3.25, fz + 0.55);
    aw.rotation.x = 0.4;
    const stripes = 8;
    for (let i = 0; i < stripes; i++)
      part(
        aw,
        geo.box((sw + 0.4) / stripes, 0.06, 1.1),
        mat(i % 2 ? aw2 : aw1),
        -(sw + 0.4) / 2 + ((i + 0.5) * (sw + 0.4)) / stripes,
        0,
        0,
      );
    if (o.sign) {
      part(g, geo.rbox(sw * 0.8, 0.6, 0.1, 0.04), mat(aw1), -w * 0.12, 3.85, fz + 0.03);
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(sw * 0.74, 0.5),
        new THREE.MeshStandardMaterial({ map: textTexture(o.sign, { bg: aw1, fg: "#ffffff" }), roughness: 0.6 }),
      );
      plane.position.set(-w * 0.12, 3.85, fz + 0.09);
      g.add(plane);
    }
    displayGoods(g, shopKind, -w * 0.12, fz - 0.35, sw);
  }
  ctx.physics.box(
    cx,
    H / 2,
    cz,
    (Math.abs(Math.cos(rot)) * w + Math.abs(Math.sin(rot)) * d) / 2,
    H / 2,
    (Math.abs(Math.sin(rot)) * w + Math.abs(Math.cos(rot)) * d) / 2,
  );
  const [ax, az] = toWorld(cx, cz, rot, -w * 0.12, d / 2 + 1.0);
  return new THREE.Vector3(ax, 0, az);
}

/** Cakes, pretzels or coffee cups on shelves behind a shop window. */
function displayGoods(g: THREE.Object3D, kind: ShopKind, x: number, z: number, w: number) {
  const n = Math.floor(w / 0.6);
  for (let row = 0; row < 2; row++) {
    const y = 1.0 + row * 0.8;
    part(g, geo.box(w - 0.2, 0.06, 0.45), mat("#f6efe0"), x, y - 0.03, z, { shadow: false });
    for (let i = 0; i < n; i++) {
      const px = x - w / 2 + 0.35 + i * ((w - 0.7) / (n - 1));
      if (kind === "pastry") {
        const cols = ["#ffb3c7", "#6b3e2e", "#fff4e0", "#f4d06f", "#c94f6d"];
        const c = cols[(i + row * 2) % cols.length];
        part(g, geo.cyl(0.2, 0.2, 0.22, 14), mat(c), px, y + 0.11, z, { shadow: false });
        part(g, geo.sphere(0.05, 8, 6), mat("#e8344a", { rough: 0.3 }), px, y + 0.25, z, { shadow: false });
      } else if (kind === "bakery") {
        if ((i + row) % 2)
          part(g, geo.torus(0.13, 0.05), mat("#b8743a"), px, y + 0.08, z, { rx: Math.PI / 2, shadow: false });
        else part(g, geo.capsule(0.1, 0.22), mat("#d9a25e"), px, y + 0.1, z, { rz: Math.PI / 2, shadow: false });
      } else {
        part(g, geo.cyl(0.08, 0.06, 0.12, 10), mat("#ffffff"), px, y + 0.06, z, { shadow: false });
        part(g, geo.cyl(0.06, 0.06, 0.02, 10), mat("#6b3e2e"), px, y + 0.12, z, { shadow: false });
      }
    }
  }
}

/**
 * A place that hands out a treat: the first time a gift, after that just a happy yum. With `hold`,
 * it also puts something in her hand every time (the bakery hands her bread).
 */
export function treatSpot(
  ctx: GameCtx,
  at: THREE.Vector3,
  icon: string,
  label: string,
  gift: GiftInfo,
  radius = 1.4,
  hold?: HeldItem,
) {
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => at,
    radius,
    icon,
    label,
    enabled: () => true,
    act: () => {
      if (hold) ctx.hold(hold);
      if (!ctx.progress.giveGift(gift)) {
        ctx.sfx.yum();
        for (let i = 0; i < 5; i++) {
          ctx.fx.hearts.spawn(
            new THREE.Vector3(
              ctx.playerPos.x + (Math.random() - 0.5) * 0.3,
              ctx.playerPos.y + 1.2,
              ctx.playerPos.z + (Math.random() - 0.5) * 0.3,
            ),
            new THREE.Vector3((Math.random() - 0.5) * 0.4, 1.0, (Math.random() - 0.5) * 0.4),
            { life: 1.0, size: 0.1, color: "#ff8fa3" },
          );
        }
      }
    },
  });
}

// --- Street furniture ------------------------------------------------------------------------

const IRON = "#2f5a47";

/** Ornate dark-green cast-iron lamp post with two lanterns. */
export function lampPost(ctx: GameCtx, x: number, z: number, rot = 0) {
  const g = group(ctx.scene, x, 0, z, rot);
  const iron = mat(IRON, { rough: 0.5 });
  part(g, geo.cyl(0.22, 0.28, 0.5, 8), iron, 0, 0.25, 0);
  part(g, geo.cyl(0.14, 0.18, 0.4, 8), iron, 0, 0.7, 0);
  part(g, geo.cyl(0.07, 0.09, 3.4, 8), iron, 0, 2.5, 0);
  part(g, geo.torus(0.1, 0.03), iron, 0, 1.2, 0, { rx: Math.PI / 2, shadow: false });
  part(g, geo.torus(0.09, 0.03), iron, 0, 3.6, 0, { rx: Math.PI / 2, shadow: false });
  part(g, geo.box(1.3, 0.06, 0.06), iron, 0, 4.0, 0);
  const glass = glows(mat("#fff3d0", { emissive: "#ffd27a", emissiveIntensity: 0.3 }), 3.2);
  for (const s of [-0.6, 0.6]) {
    part(g, geo.cyl(0.04, 0.04, 0.25, 6), iron, s, 4.1, 0, { shadow: false });
    part(g, geo.cyl(0.17, 0.12, 0.42, 6), glass, s, 3.85, 0);
    part(g, geo.cone(0.24, 0.22, 6), iron, s, 4.19, 0);
    part(g, geo.sphere(0.04, 6, 4), iron, s, 4.33, 0, { shadow: false });
  }
  part(g, geo.cone(0.08, 0.35, 8), iron, 0, 4.3, 0);
  ctx.physics.cylinder(x, 2.2, z, 2.2, 0.15);
  ctx.blocked.push({ x0: x - 0.4, x1: x + 0.4, z0: z - 0.4, z1: z + 0.4 });
}

/** Chestnut tree: a round, dense crown in late-autumn gold and green. Uses the "trunk" and "canopy" instances. */
export function chestnut(ctx: GameCtx, x: number, z: number, s: number, rnd: () => number) {
  ctx.inst.add("trunk", m4(x, 0.9 * s, z, rnd() * 6, s * 1.2, s * 1.2, s * 1.2));
  const pal = ["#d9a43a", "#c98a2e", "#9fb04a", "#e0b84a", "#b97a2a", "#8ca848"];
  ctx.inst.add("canopy", m4(x, 2.9 * s, z, 0, 1.6 * s, 1.35 * s, 1.6 * s), pal[Math.floor(rnd() * pal.length)]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rnd();
    const bs = (0.75 + rnd() * 0.3) * s;
    ctx.inst.add(
      "canopy",
      m4(x + Math.cos(a) * 1.0 * s, (2.5 + rnd() * 0.9) * s, z + Math.sin(a) * 1.0 * s, 0, bs),
      pal[Math.floor(rnd() * pal.length)],
    );
  }
  ctx.physics.cylinder(x, 1.0 * s, z, 1.0 * s, 0.2 * s);
  ctx.blocked.push({ x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5 });
}

/** Round café table with two bistro chairs you can sit on. */
export function cafeTable(ctx: GameCtx, x: number, z: number, rot: number) {
  const g = group(ctx.scene, x, 0, z, rot);
  const metal = mat("#3a3a40", { rough: 0.5 });
  part(g, geo.cyl(0.42, 0.42, 0.05, 18), mat("#f4f1ea", { rough: 0.4 }), 0, 0.74, 0);
  part(g, geo.cyl(0.04, 0.04, 0.72, 8), metal, 0, 0.37, 0);
  part(g, geo.cyl(0.25, 0.28, 0.04, 12), metal, 0, 0.02, 0);
  part(g, geo.cyl(0.07, 0.05, 0.1, 10), mat("#ffffff"), 0.12, 0.82, 0.05, { shadow: false });
  part(g, geo.cyl(0.055, 0.055, 0.01, 10), mat("#6b3e2e"), 0.12, 0.87, 0.05, { shadow: false });
  ctx.physics.cylinder(x, 0.4, z, 0.4, 0.42);
  for (const side of [-1, 1]) {
    const yaw = rot + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
    const [cx, cz] = toWorld(x, z, rot, side * 0.85, 0);
    const c = group(ctx.scene, cx, 0, cz, yaw);
    const wood = mat("#a8683c");
    part(c, geo.cyl(0.22, 0.22, 0.05, 14), wood, 0, 0.46, 0);
    for (const [lx, lz] of [
      [0.14, 0.14],
      [-0.14, 0.14],
      [0.14, -0.14],
      [-0.14, -0.14],
    ])
      part(c, geo.cyl(0.018, 0.018, 0.46, 5), metal, lx, 0.23, lz, { shadow: false });
    part(c, geo.torus(0.2, 0.025, Math.PI), metal, 0, 0.78, -0.12, { rx: 0.15 });
    for (const s of [-0.18, 0.18]) part(c, geo.cyl(0.02, 0.02, 0.36, 5), metal, s, 0.64, -0.15, { shadow: false });
    ctx.physics.cylinder(cx, 0.24, cz, 0.24, 0.2);
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const at = new THREE.Vector3(cx, 0, cz).addScaledVector(fwd, 0.55);
    const seat = new THREE.Vector3(cx, 0.48, cz).addScaledVector(fwd, 0.02);
    ctx.interactables.push({
      onUse: { bread: null, squirtGun: null, snowball: null },
      pos: () => at,
      radius: 0.8,
      icon: "🪑",
      label: t("act.sit"),
      enabled: () => !ctx.isSeated?.(),
      act: () => ctx.sitPlayer?.(seat, yaw),
    });
  }
  ctx.blocked.push({ x0: x - 1.3, x1: x + 1.3, z0: z - 1.3, z1: z + 1.3 });
}

/** Würstelstand: a little kiosk with a counter window and a giant sausage on the roof. Faces +z. */
export function wurstelstand(ctx: GameCtx, x: number, z: number, rot: number) {
  const g = group(ctx.scene, x, 0, z, rot);
  const W = 3.2;
  const D = 2.2;
  const H = 2.5;
  part(g, geo.rbox(W, H, D, 0.08), mat("#fbf3e4"), 0, H / 2, 0);
  part(g, geo.box(W + 0.05, 0.9, D + 0.05), mat("#c8102e"), 0, 0.45, 0);
  part(g, geo.box(W + 0.5, 0.14, D + 0.5), mat("#c8102e"), 0, H + 0.07, 0);
  part(
    g,
    geo.box(W * 0.7, 1.0, 0.1),
    glows(mat("#ffe2a8", { emissive: "#ffcf80", emissiveIntensity: 0.35 }), 1.6),
    0,
    1.6,
    D / 2 + 0.01,
    { shadow: false },
  );
  part(g, geo.box(W * 0.8, 0.08, 0.5), mat("#d9d2c6"), 0, 1.05, D / 2 + 0.25);
  const aw = group(g, 0, 2.25, D / 2 + 0.35);
  aw.rotation.x = 0.45;
  for (let i = 0; i < 6; i++)
    part(
      aw,
      geo.box((W + 0.2) / 6, 0.05, 0.8),
      mat(i % 2 ? "#ffffff" : "#c8102e"),
      -(W + 0.2) / 2 + ((i + 0.5) * (W + 0.2)) / 6,
      0,
      0,
    );
  // Mustard bottle and bread rolls on the counter, the big sausage sign on the roof.
  part(g, geo.cyl(0.06, 0.06, 0.25, 8), mat("#f2c230"), -0.8, 1.22, D / 2 + 0.25, { shadow: false });
  for (let i = 0; i < 3; i++)
    part(g, geo.capsule(0.07, 0.18), mat("#d9a25e"), 0.3 + i * 0.25, 1.15, D / 2 + 0.25, {
      rz: Math.PI / 2,
      shadow: false,
    });
  part(g, geo.capsule(0.28, 1.6), mat("#c4583a", { rough: 0.5 }), 0, H + 0.6, 0, { rz: Math.PI / 2 });
  // Mustard squiggle on top.
  for (let i = 0; i < 7; i++)
    part(g, geo.capsule(0.05, 0.2), mat("#f2c230"), -0.72 + i * 0.24, H + 0.87, 0, {
      rz: Math.PI / 2,
      ry: i % 2 ? 0.7 : -0.7,
      shadow: false,
    });
  for (const s of [-0.6, 0.6]) part(g, geo.cyl(0.05, 0.05, 0.4, 6), mat("#c8102e"), s, H + 0.25, 0);
  ctx.physics.box(
    x,
    H / 2,
    z,
    (Math.abs(Math.cos(rot)) * W + Math.abs(Math.sin(rot)) * D) / 2,
    H / 2,
    (Math.abs(Math.sin(rot)) * W + Math.abs(Math.cos(rot)) * D) / 2,
  );
  ctx.blocked.push({ x0: x - 2.4, x1: x + 2.4, z0: z - 2.4, z1: z + 2.4 });
  const [ax, az] = toWorld(x, z, rot, 0, D / 2 + 1.1);
  return { at: new THREE.Vector3(ax, 0, az), roofY: H + 0.14 };
}

/** Barrel to climb on. */
export function barrel(ctx: GameCtx, x: number, z: number) {
  const g = group(ctx.scene, x, 0, z);
  part(g, geo.cyl(0.38, 0.38, 0.95, 14), mat("#9a6a40"), 0, 0.475, 0);
  for (const y of [0.18, 0.77]) part(g, geo.cyl(0.4, 0.4, 0.07, 14), mat("#4a4a52"), 0, y, 0, { shadow: false });
  ctx.physics.cylinder(x, 0.475, z, 0.475, 0.38);
}

/** Hot chestnut (Maroni) stand: a cart with a black drum oven that puffs smoke. Faces +z. */
export function maroniStand(ctx: GameCtx, x: number, z: number, rot: number) {
  const g = group(ctx.scene, x, 0, z, rot);
  part(g, geo.rbox(1.6, 0.9, 0.9, 0.05), mat("#7a4a2e"), 0, 0.65, 0);
  for (const s of [-0.6, 0.6])
    part(g, geo.cyl(0.25, 0.25, 0.08, 14), mat("#3a3a40"), s, 0.25, 0.46, { rx: Math.PI / 2 });
  part(g, geo.cyl(0.38, 0.38, 0.6, 14), mat("#2b2b30", { rough: 0.5 }), -0.2, 1.4, 0, { rz: Math.PI / 2 });
  part(
    g,
    geo.cyl(0.25, 0.32, 0.12, 14),
    glows(mat("#ff8a3c", { emissive: "#ff6a20", emissiveIntensity: 0.6 }), 1.5),
    0.13,
    1.4,
    0,
    { rz: Math.PI / 2, shadow: false },
  );
  part(g, geo.cyl(0.07, 0.07, 1.0, 8), mat("#2b2b30"), -0.3, 2.1, 0);
  for (let i = 0; i < 6; i++)
    part(g, geo.sphere(0.06, 8, 6), mat("#7a3f1e"), 0.35 + (i % 3) * 0.13, 1.14, -0.15 + Math.floor(i / 3) * 0.15, {
      shadow: false,
    });
  // Little roof.
  for (const s of [-0.7, 0.7]) part(g, geo.cyl(0.03, 0.03, 1.5, 6), mat("#5a3a26"), s, 1.85, -0.35);
  part(g, geo.box(1.9, 0.08, 1.3), mat("#c8102e"), 0, 2.6, 0, { rx: -0.15 });
  ctx.physics.box(x, 0.6, z, 0.85, 0.6, 0.6, rot);
  ctx.blocked.push({ x0: x - 1.4, x1: x + 1.4, z0: z - 1.4, z1: z + 1.4 });
  const [sx, sz] = toWorld(x, z, rot, -0.3, 0);
  let t0 = 0;
  ctx.updaters.push((dt) => {
    t0 -= dt;
    if (t0 < 0) {
      t0 = 0.35;
      ctx.fx.dust.spawn(
        new THREE.Vector3(sx, 2.65, sz),
        new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.7, (Math.random() - 0.5) * 0.2),
        {
          life: 1.6,
          size: 0.12,
          drag: 0.6,
          color: "#d8d4d0",
        },
      );
    }
  });
  const [ax, az] = toWorld(x, z, rot, 0, 1.1);
  return new THREE.Vector3(ax, 0, az);
}

/** Plaza fountain: a round basin she can wade in, with a statue column in the middle. */
export function fountain(ctx: GameCtx, x: number, z: number, rnd: () => number) {
  const R = 3.0;
  const stone = mat("#d8cdb8");
  part(ctx.scene, geo.torus(R, 0.28), stone, x, 0.45, z, { rx: Math.PI / 2 });
  part(ctx.scene, geo.cyl(R + 0.25, R + 0.3, 0.45, 32), stone, x, 0.22, z);
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(R - 0.1, 32),
    new THREE.MeshStandardMaterial({ color: "#7cc6e0", roughness: 0.15, transparent: true, opacity: 0.85 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(x, 0.5, z);
  ctx.scene.add(water);
  // Rim as a ring of boxes; floor inside low so she wades.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.physics.box(x + Math.cos(a) * R, 0.35, z + Math.sin(a) * R, 0.3, 0.35, 0.65, -a);
  }
  ctx.physics.cylinder(x, 0.1, z, 0.1, R);
  part(ctx.scene, geo.cyl(0.7, 0.9, 0.9, 12), stone, x, 0.45, z);
  part(ctx.scene, geo.cyl(0.35, 0.45, 2.0, 12), stone, x, 1.9, z);
  part(ctx.scene, geo.cyl(0.6, 0.6, 0.15, 12), stone, x, 2.95, z);
  // A gilded figure on top.
  part(ctx.scene, geo.cone(0.35, 1.0, 10), mat("#e8c050", { rough: 0.3 }), x, 3.5, z);
  part(ctx.scene, geo.sphere(0.2, 12, 8), mat("#e8c050", { rough: 0.3 }), x, 4.15, z);
  for (const s of [-1, 1])
    part(ctx.scene, geo.sphere(0.25, 10, 6), mat("#f2dc8a", { rough: 0.3 }), x + s * 0.32, 3.75, z - 0.08, {
      sx: 0.5,
      sy: 1.4,
      sz: 0.25,
      rz: s * 0.4,
    });
  ctx.physics.cylinder(x, 1.5, z, 1.5, 0.5);
  ctx.blocked.push({ x0: x - R - 0.5, x1: x + R + 0.5, z0: z - R - 0.5, z1: z + R + 0.5 });
  // Dancing water jets around the column (one instanced mesh, heights pulse in turn).
  const JETS = 6;
  const jetGeo = new THREE.CylinderGeometry(0.06, 0.13, 1, 8, 1, true).translate(0, 0.5, 0);
  const jets = new THREE.InstancedMesh(
    jetGeo,
    new THREE.MeshStandardMaterial({ color: "#cfefff", roughness: 0.1, transparent: true, opacity: 0.7 }),
    JETS,
  );
  jets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  jets.userData.dynamic = true;
  jets.frustumCulled = false;
  ctx.scene.add(jets);
  let bounceCd = 0;
  ctx.updaters.push((dt, t) => {
    bounceCd -= dt;
    for (let i = 0; i < JETS; i++) {
      const a = (i / JETS) * Math.PI * 2;
      const h = 0.25 + 1.5 * Math.max(0, Math.sin(t * 1.6 - i * 1.05)) ** 2;
      const jx = x + Math.cos(a) * 1.7;
      const jz = z + Math.sin(a) * 1.7;
      jets.setMatrixAt(i, m4(jx, 0.45, jz, 0, 1, h, 1));
      // A rising jet under her feet bounces her up, splashing.
      const p = ctx.playerPos;
      if (h > 1.0 && bounceCd <= 0 && p.y < 0.6 && Math.hypot(p.x - jx, p.z - jz) < 0.45) {
        bounceCd = 0.9;
        ctx.launchPlayer?.({ vy: 10.5 });
        ctx.sfx.splash(1.2);
        for (let k = 0; k < 16; k++) {
          ctx.fx.sparkle.spawn(
            new THREE.Vector3(jx, 0.7, jz),
            new THREE.Vector3((Math.random() - 0.5) * 2.5, 2 + Math.random() * 3, (Math.random() - 0.5) * 2.5),
            {
              life: 0.7,
              size: 0.05,
              grav: 9,
              color: "#bfe8ff",
            },
          );
        }
      }
    }
    jets.instanceMatrix.needsUpdate = true;
  });
  // Toss a coin: it arcs into the water, plop, and the fountain burps a bubble.
  const coinAt = new THREE.Vector3(x, 0, z + R + 0.9);
  let busy = 0;
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => coinAt,
    radius: 1.3,
    icon: "🪙",
    label: t("act.toss"),
    enabled: () => busy <= 0,
    act: () => {
      busy = 1.4;
      ctx.sfx.tone(1800, 0.08, { type: "triangle", vol: 0.06 });
      ctx.sfx.tone(2400, 0.12, { type: "triangle", vol: 0.04, delay: 0.05 });
      const from = new THREE.Vector3(ctx.playerPos.x, ctx.playerPos.y + 1.0, ctx.playerPos.z);
      const vel = new THREE.Vector3((x + 0.9 - from.x) / 0.7, 3.2, (z + 0.9 - from.z) / 0.7);
      ctx.fx.sparkle.spawn(from, vel, { life: 0.7, size: 0.09, grav: 8, color: "#ffd84a" });
      setTimeout(() => {
        ctx.sfx.splash(0.7);
        for (let i = 0; i < 10; i++)
          ctx.fx.sparkle.spawn(
            new THREE.Vector3(x + 0.9, 0.55, z + 0.9),
            new THREE.Vector3((rnd() - 0.5) * 2, 1 + rnd() * 1.5, (rnd() - 0.5) * 2),
            {
              life: 0.7,
              size: 0.07,
              grav: 6,
              color: "#d8f2ff",
            },
          );
      }, 650);
      setTimeout(() => {
        // Burp!
        ctx.sfx.tone(150, 0.32, { type: "sawtooth", vol: 0.05, slideTo: 95 });
        ctx.sfx.tone(300, 0.25, { vol: 0.04, slideTo: 180 });
        for (let i = 0; i < 6; i++)
          ctx.fx.sparkle.spawn(
            new THREE.Vector3(x + (rnd() - 0.5), 0.55, z + (rnd() - 0.5)),
            new THREE.Vector3(0, 0.8 + rnd() * 0.6, 0),
            {
              life: 1.4,
              size: 0.14,
              color: i % 2 ? "#ffffff" : "#ffe680",
            },
          );
      }, 1100);
    },
  });
  ctx.updaters.push((dt) => (busy -= dt));
  // Water spouts.
  let t0 = 0;
  ctx.updaters.push((dt) => {
    t0 -= dt;
    while (t0 < 0) {
      t0 += 0.05;
      const a = rnd() * Math.PI * 2;
      ctx.fx.sparkle.spawn(
        new THREE.Vector3(x + Math.cos(a) * 0.5, 2.3, z + Math.sin(a) * 0.5),
        new THREE.Vector3(Math.cos(a) * 1.2, 1.6, Math.sin(a) * 1.2),
        {
          life: 0.8,
          size: 0.05,
          grav: 6,
          color: "#d8f2ff",
        },
      );
    }
  });
  return { r: R };
}

// --- Landmarks -------------------------------------------------------------------------------

let roofTexCache: THREE.Texture | null = null;
/** The cathedral's glazed roof tiles: bold zigzag bands of diamonds. One repeat = 4 m. */
function diamondTiles() {
  if (roofTexCache) return roofTexCache;
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const n = 8;
  const cell = S / n;
  const cols = ["#e8b830", "#2f8a5a", "#f4efe2", "#2a3a4a", "#2f8a5a", "#e8b830", "#c8502e", "#f4efe2"];
  for (let j = -1; j <= n * 2; j++) {
    for (let i = -1; i <= n; i++) {
      const cx = i * cell + (j % 2 ? cell / 2 : 0);
      const cy = (j * cell) / 2;
      const band =
        (((Math.floor(j / 2) + Math.abs((((i % 4) + 4) % 4) - 2)) % cols.length) + cols.length) % cols.length;
      g.fillStyle = cols[band];
      g.beginPath();
      g.moveTo(cx, cy - cell / 2);
      g.lineTo(cx + cell / 2, cy);
      g.lineTo(cx, cy + cell / 2);
      g.lineTo(cx - cell / 2, cy);
      g.closePath();
      g.fill();
      g.strokeStyle = "rgba(30,30,40,0.35)";
      g.lineWidth = 2;
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return (roofTexCache = t);
}

/** Gable roof along x with UVs in meters (4 m per repeat), so the diamond tiles keep their size. */
function gableRoofGeo(len: number, w: number, h: number) {
  const hw = w / 2;
  const hl = len / 2;
  const slope = Math.hypot(hw, h);
  const pos: number[] = [];
  const uv: number[] = [];
  const quad = (
    a: number[],
    b: number[],
    c: number[],
    d: number[],
    ua: number[],
    ub: number[],
    uc: number[],
    ud: number[],
  ) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
  };
  const U = 4;
  // South slope (+z) and north slope (−z).
  quad([-hl, 0, hw], [hl, 0, hw], [hl, h, 0], [-hl, h, 0], [0, 0], [len / U, 0], [len / U, slope / U], [0, slope / U]);
  quad(
    [hl, 0, -hw],
    [-hl, 0, -hw],
    [-hl, h, 0],
    [hl, h, 0],
    [0, 0],
    [len / U, 0],
    [len / U, slope / U],
    [0, slope / U],
  );
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function gableEnd(w: number, h: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: false });
}

/**
 * The cathedral: a Gothic nave along x with a steep diamond-patterned roof, stained-glass windows,
 * a very tall pointed spire tower on the south-east and a shorter tower with a green cupola.
 */
export function cathedral(ctx: GameCtx, cx: number, cz: number) {
  const L = 26;
  const W = 10;
  const H = 11;
  const stone = mat("#d6c9ad");
  const dark = mat("#bfae8e");
  const g = group(ctx.scene, cx, 0, cz);
  part(g, geo.box(L, H, W), stone, 0, H / 2, 0);
  part(g, geo.box(L + 0.4, 0.6, W + 0.4), dark, 0, 0.3, 0);
  part(g, geo.box(L + 0.3, 0.35, W + 0.3), dark, 0, H, 0);
  // Buttresses and tall pointed windows down both sides.
  ctx.inst.define(
    "vStained",
    geo.box(1.1, 4.2, 0.12),
    glows(mat("#3b5a9a", { rough: 0.3, emissive: "#ffb070", emissiveIntensity: 0.05 }), 1.4),
    false,
  );
  ctx.inst.define(
    "vStainedTop",
    geo.cone(0.55, 1.0, 4),
    glows(mat("#9a3b4a", { rough: 0.3, emissive: "#ffb070", emissiveIntensity: 0.05 }), 1.4),
    false,
  );
  for (let i = 0; i <= 8; i++) {
    const x = -L / 2 + (i * L) / 8;
    for (const s of [-1, 1]) {
      part(g, geo.box(0.7, H - 1.5, 1.0), dark, x, (H - 1.5) / 2, s * (W / 2 + 0.45));
      part(g, geo.cone(0.5, 1.6, 4), dark, x, H - 0.7, s * (W / 2 + 0.45), { ry: Math.PI / 4 });
      if (i < 8) {
        const wx = cx + x + L / 16;
        ctx.inst.add("vStained", m4(wx, 5.5, cz + s * (W / 2 + 0.03), 0));
        ctx.inst.add("vStainedTop", m4(wx, 8.1, cz + s * (W / 2 + 0.03), Math.PI / 4, 1, 1, 0.2));
      }
    }
  }
  // The roof.
  const RH = 12.5;
  const roofM = new THREE.MeshStandardMaterial({ map: diamondTiles(), roughness: 0.45 });
  part(g, gableRoofGeo(L + 0.8, W + 1.2, RH), roofM, 0, H + 0.15, 0);
  for (const s of [-1, 1])
    part(g, gableEnd(W + 0.6, RH - 0.3), stone, s * (L / 2 + 0.1) - (s > 0 ? 0.6 : 0), H + 0.15, 0, {
      ry: Math.PI / 2,
    });
  part(g, geo.box(L + 0.6, 0.25, 0.3), mat("#e8c050", { rough: 0.3 }), 0, H + 0.15 + RH, 0);
  // West portal with a big rose window.
  part(g, geo.box(1.0, 9, W * 0.6), dark, -L / 2 - 0.4, 4.5, 0);
  part(g, geo.rbox(0.3, 4, 2.6, 0.1), mat("#4a3528"), -L / 2 - 0.95, 2.0, 0);
  part(g, geo.cone(1.3, 1.6, 4), mat("#4a3528"), -L / 2 - 0.95, 4.75, 0, { ry: Math.PI / 4, sz: 0.2 });
  part(
    g,
    geo.cyl(1.4, 1.4, 0.2, 16),
    glows(mat("#9a3b4a", { rough: 0.3, emissive: "#ffb070", emissiveIntensity: 0.05 }), 1.4),
    -L / 2 - 0.95,
    7.4,
    0,
    { rz: Math.PI / 2 },
  );
  ctx.physics.box(cx, H / 2, cz, L / 2 + 1, H / 2, W / 2 + 1);

  // Tall south tower with a spire: square base, octagonal stage, then a needle spire with pinnacles.
  const tx = cx + 6;
  const tz = cz + W / 2 + 3.4;
  const t = group(ctx.scene, tx, 0, tz);
  part(t, geo.box(6, 20, 6), stone, 0, 10, 0);
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    part(t, geo.box(1.0, 21, 1.0), dark, sx * 3, 10.5, sz * 3);
    part(t, geo.cone(0.6, 2.2, 4), dark, sx * 3, 22, sz * 3, { ry: Math.PI / 4 });
  }
  for (const s of [-1, 1]) {
    part(t, geo.box(1.4, 6, 0.1), mat("#3a3a48"), 0, 14, s * 3.02);
    part(t, geo.box(0.1, 6, 1.4), mat("#3a3a48"), s * 3.02, 14, 0);
    part(
      t,
      geo.box(1.0, 3.5, 0.1),
      glows(mat("#3b5a9a", { rough: 0.3, emissive: "#ffb070", emissiveIntensity: 0.05 }), 1.4),
      0,
      6,
      s * 3.02,
    );
  }
  part(t, geo.cyl(2.4, 2.8, 9, 8), stone, 0, 24.5, 0, { ry: Math.PI / 8 });
  part(t, geo.cone(2.4, 20, 8), dark, 0, 39, 0, { ry: Math.PI / 8 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    part(t, geo.cone(0.35, 2.2, 4), dark, Math.cos(a) * 2.5, 30.2, Math.sin(a) * 2.5);
  }
  part(t, geo.sphere(0.35, 10, 8), mat("#e8c050", { rough: 0.3 }), 0, 49.2, 0);
  ctx.physics.box(tx, 10, tz, 3.4, 10, 3.4);

  // Shorter north-west tower with a green copper cupola.
  const nx = cx - 7;
  const nz = cz + W / 2 + 3.0;
  const n = group(ctx.scene, nx, 0, nz);
  part(n, geo.box(5.4, 17, 5.4), stone, 0, 8.5, 0);
  for (const s of [-1, 1]) part(n, geo.box(1.2, 4, 0.1), mat("#3a3a48"), 0, 12, s * 2.72);
  part(n, geo.cyl(2.0, 2.2, 2.5, 8), stone, 0, 18.2, 0);
  part(
    n,
    new THREE.SphereGeometry(2.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    mat("#6fb89c", { rough: 0.6 }),
    0,
    19.4,
    0,
    { sy: 1.2 },
  );
  part(n, geo.cyl(0.35, 0.4, 1.2, 8), stone, 0, 22.6, 0);
  part(n, geo.sphere(0.45, 10, 8), mat("#6fb89c", { rough: 0.6 }), 0, 23.4, 0);
  part(n, geo.cyl(0.04, 0.04, 1.2, 6), mat("#e8c050", { rough: 0.3 }), 0, 24.3, 0);
  ctx.physics.box(nx, 8.5, nz, 2.8, 8.5, 2.8);
  ctx.blocked.push({ x0: cx - L / 2 - 2, x1: cx + L / 2 + 1, z0: cz - W / 2 - 1.5, z1: cz + W / 2 + 6.6 });
}

/**
 * Baroque church: a cream temple front with columns, a big mint-green copper dome on a drum with a
 * lantern, and two tall columns flanking the entrance. Faces +z before rotation.
 */
export function baroqueChurch(ctx: GameCtx, cx: number, cz: number, rot: number) {
  const g = group(ctx.scene, cx, 0, cz, rot);
  const cream = mat("#f2e2b8");
  const white = mat(IVORY);
  const copper = mat("#74c2a5", { rough: 0.55 });
  const gold = mat("#e8c050", { rough: 0.3 });
  const W = 13;
  const D = 9;
  const H = 9;
  part(g, geo.rbox(W, H, D, 0.1), cream, 0, H / 2, 0);
  part(g, geo.box(W + 0.4, 0.5, D + 0.4), white, 0, H, 0);
  part(g, geo.box(W + 0.4, 0.6, D + 0.4), mat("#d8c8a0"), 0, 0.3, 0);
  // Side wings with small domes.
  for (const s of [-1, 1]) {
    part(g, geo.rbox(3.2, 7, 6, 0.1), cream, s * (W / 2 + 1.4), 3.5, -0.5);
    part(g, new THREE.SphereGeometry(1.4, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), copper, s * (W / 2 + 1.4), 7.0, -0.5);
    part(g, geo.sphere(0.2, 8, 6), gold, s * (W / 2 + 1.4), 8.6, -0.5);
  }
  // Portico: six columns and a triangular pediment.
  const fz = D / 2 + 1.6;
  part(g, geo.box(W * 0.62, 0.45, 3.4), white, 0, 0.22, D / 2 + 1.5);
  for (let i = 0; i < 6; i++) {
    const x = -W * 0.28 + (i * W * 0.56) / 5;
    part(g, geo.cyl(0.3, 0.34, 6.5, 12), white, x, 3.7, fz);
    part(g, geo.box(0.8, 0.3, 0.8), white, x, 7.05, fz);
  }
  part(g, geo.box(W * 0.64, 0.7, 3.4), white, 0, 7.5, D / 2 + 1.5);
  part(g, gableEnd(W * 0.66, 2.4), white, 0, 7.85, D / 2 - 0.1);
  part(g, geo.rbox(2.2, 3.6, 0.2, 0.05), mat("#5a3c2c"), 0, 2.2, D / 2 + 0.05);
  // Drum, dome and lantern.
  part(g, geo.cyl(3.7, 3.9, 3.6, 24), cream, 0, H + 2.2, -0.5);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    part(
      g,
      geo.box(0.9, 1.7, 0.1),
      glows(mat("#a9c3d6", { rough: 0.25, emissive: "#ffcf7a", emissiveIntensity: 0.02 }), 1.7),
      Math.cos(a) * 3.85,
      H + 2.3,
      -0.5 + Math.sin(a) * 3.85,
      { ry: -a + Math.PI / 2, shadow: false },
    );
  }
  part(g, geo.box(8.2, 0.3, 8.2), white, 0, H + 4.1, -0.5, { sx: 1, sz: 1 });
  part(g, new THREE.SphereGeometry(4.0, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), copper, 0, H + 4.2, -0.5, {
    sy: 1.35,
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    part(g, geo.torus(4.0, 0.08, Math.PI / 2), mat("#5fa88c"), 0, H + 4.2, -0.5, { ry: a, sy: 1.35, shadow: false });
  }
  part(g, geo.cyl(0.8, 0.9, 1.8, 10), white, 0, H + 10.5, -0.5);
  part(g, geo.sphere(0.85, 12, 8), copper, 0, H + 11.5, -0.5, { sy: 1.2 });
  part(g, geo.cyl(0.05, 0.05, 1.2, 6), gold, 0, H + 12.9, -0.5);
  part(g, geo.sphere(0.2, 10, 8), gold, 0, H + 13.5, -0.5);
  // Two triumphal columns.
  for (const s of [-1, 1]) {
    const x = s * (W / 2 + 1.6);
    part(g, geo.box(1.8, 1.0, 1.8), white, x, 0.5, D / 2 + 1.2);
    part(g, geo.cyl(0.75, 0.8, 13, 16), cream, x, 7.5, D / 2 + 1.2);
    for (let k = 0; k < 5; k++)
      part(g, geo.torus(0.8, 0.07), white, x, 2.5 + k * 2.4, D / 2 + 1.2, { rx: Math.PI / 2, shadow: false });
    part(g, geo.box(1.6, 0.4, 1.6), white, x, 14.2, D / 2 + 1.2);
    part(g, geo.cone(0.5, 1.6, 8), gold, x, 15.2, D / 2 + 1.2);
    const [wx, wz] = toWorld(cx, cz, rot, x, D / 2 + 1.2);
    ctx.physics.cylinder(wx, 7, wz, 7, 0.85);
  }
  // Tall windows on the back and sides (instanced), so it isn't a blank box from the park.
  const win = (lx: number, y: number, lz: number, r: number) => {
    const [wx, wz] = toWorld(cx, cz, rot, lx, lz);
    ctx.inst.add("vWinLit", m4(wx, y, wz, rot + r, 1, 1.4, 1));
    const [fx, fz] = toWorld(cx, cz, rot, lx * 0.999, lz * 0.999);
    ctx.inst.add("vFrame", m4(fx, y, fz, rot + r, 1, 1.4, 1));
  };
  for (let i = 0; i < 4; i++) {
    const lx = -W / 2 + 2 + (i * (W - 4)) / 3;
    win(lx, 4.2, -D / 2 - 0.05, Math.PI);
  }
  for (const s of [-1, 1]) {
    win(s * (W / 2 + 3.05), 3.6, -1.6, (s * Math.PI) / 2);
    win(s * (W / 2 + 3.05), 3.6, 0.8, (s * Math.PI) / 2);
    win(s * (W / 2 + 1.4), 3.6, -3.55, Math.PI);
  }
  ctx.physics.box(
    cx,
    H / 2,
    cz,
    (Math.abs(Math.cos(rot)) * (W + 6) + Math.abs(Math.sin(rot)) * D) / 2,
    H / 2,
    (Math.abs(Math.sin(rot)) * (W + 6) + Math.abs(Math.cos(rot)) * D) / 2,
  );
  const [px, pz] = toWorld(cx, cz, rot, 0, D / 2 + 1.5);
  ctx.physics.box(px, 0.22, pz, W * 0.31, 0.22, 1.7, rot);
  ctx.blocked.push({ x0: cx - W / 2 - 3.5, x1: cx + W / 2 + 3.5, z0: cz - D / 2 - 1, z1: cz + D / 2 + 3.5 });
}

/**
 * The Riesenrad: a big Ferris wheel on its own little island, turning slowly, red gondolas that
 * stay level, lights along the rim that glow at night. The wheel turns in the x-y plane... here
 * the axle runs along x, so it faces the town to the west.
 */
export function riesenrad(ctx: GameCtx, x: number, z: number) {
  const islet = group(ctx.scene, x, 0, z);
  part(islet, geo.cyl(10, 11, 1.2, 28), mat("#9ccf78"), 0, -0.3, 0);
  part(islet, geo.cyl(11.2, 12, 0.6, 28), mat("#e9d9b0"), 0, -0.6, 0, { shadow: false });
  const R = 15;
  const HUB = R + 3.5;
  const steel = mat("#d9d4cc", { rough: 0.5 });
  const red = mat("#d43a2c", { rough: 0.45 });
  // A-frame legs.
  for (const s of [-1, 1]) {
    for (const f of [-1, 1]) {
      const lean = Math.atan2(7, HUB);
      part(islet, geo.box(0.5, Math.hypot(HUB, 7), 0.5), steel, s * 2.4, HUB / 2, f * 3.5, { rx: f * lean });
    }
  }
  part(islet, geo.box(5.4, 0.5, 0.5), steel, 0, HUB, 0);
  const wheel = new THREE.Group();
  wheel.position.set(x, HUB, z);
  wheel.userData.dynamic = true;
  ctx.scene.add(wheel);
  const rimLit = glows(mat("#f4f0e6", { emissive: "#ffd88a", emissiveIntensity: 0.0 }), 1.4);
  for (const s of [-1.1, 1.1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.22, 6, 72), rimLit);
    rim.rotation.y = Math.PI / 2;
    rim.position.x = s;
    rim.castShadow = true;
    wheel.add(rim);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(R - 1.6, 0.12, 5, 60), steel);
    inner.rotation.y = Math.PI / 2;
    inner.position.x = s;
    wheel.add(inner);
  }
  part(wheel, geo.cyl(0.9, 0.9, 3.0, 14), steel, 0, 0, 0, { rz: Math.PI / 2 });
  // Spokes merged into one mesh.
  const spokeGeoms: THREE.BufferGeometry[] = [];
  const spokes = 30;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    for (const s of [-1.1, 1.1]) {
      const b = new THREE.BoxGeometry(0.08, R, 0.08);
      b.applyMatrix4(m4(s, Math.sin(a) * (R / 2), Math.cos(a) * (R / 2), 0, 1, 1, 1, Math.PI / 2 - a));
      spokeGeoms.push(b);
    }
  }
  const spokeMesh = new THREE.Mesh(mergeGeometries(spokeGeoms)!, steel);
  for (const b of spokeGeoms) b.dispose();
  wheel.add(spokeMesh);
  // Gondolas: one instanced mesh per part, moved every frame so they hang level.
  const N = 15;
  const glass = glows(mat("#fff2cc", { emissive: "#ffd27a", emissiveIntensity: 0.0 }), 1.5);
  const partsDef: [THREE.BufferGeometry, THREE.Material, number][] = [
    [geo.box(0.25, 0.6, 0.25), steel, -0.3],
    [geo.rbox(1.8, 1.7, 2.8, 0.2), red, -1.5],
    [geo.box(1.84, 0.6, 2.4), glass, -1.25],
    [geo.rbox(2.0, 0.25, 3.0, 0.1), mat("#f4f0e6"), -0.55],
  ];
  const cabinParts = partsDef.map(([g, m]) => {
    const im = new THREE.InstancedMesh(g, m, N);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    im.userData.dynamic = true;
    im.castShadow = true;
    ctx.scene.add(im);
    return im;
  });
  let angle = 0;
  const place = () => {
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + angle;
      const y = HUB + Math.sin(a) * R;
      const zz = z + Math.cos(a) * R;
      partsDef.forEach(([, , dy], k) => cabinParts[k].setMatrixAt(i, m4(x, y + dy, zz, 0)));
    }
    for (const im of cabinParts) im.instanceMatrix.needsUpdate = true;
  };
  place();
  ctx.updaters.push((dt) => {
    angle -= dt * 0.06;
    wheel.rotation.x = -angle;
    place();
  });
}

// --- Toys --------------------------------------------------------------------------------------

/** A giant golden pretzel hanging from a wrought-iron bracket that sticks out `out` meters along x from a wall. */
export function pretzelSign(ctx: GameCtx, x: number, y: number, z: number, out: number) {
  const iron = mat("#2b2b30", { rough: 0.5 });
  part(ctx.scene, geo.box(Math.abs(out) + 0.2, 0.06, 0.06), iron, x + out / 2, y + 0.75, z, { shadow: false });
  part(ctx.scene, geo.box(0.04, 0.4, 0.04), iron, x + out, y + 0.55, z, { shadow: false });
  const dough = mat("#c8803a", { rough: 0.55 });
  const g = group(ctx.scene, x + out, y, z);
  // A big loop on the bottom, two crossed arms making the two little holes.
  part(g, geo.torus(0.42, 0.11), dough, 0, -0.05, 0, { sy: 0.85 });
  for (const s of [-1, 1])
    part(g, geo.torus(0.2, 0.09, Math.PI * 1.4), dough, s * 0.18, 0.08, 0, { rz: s > 0 ? -0.3 : Math.PI + 0.3 });
  for (let i = 0; i < 8; i++)
    part(
      g,
      geo.sphere(0.025, 5, 4),
      mat("#ffffff", { rough: 0.6 }),
      Math.cos(i) * 0.38,
      Math.sin(i * 1.7) * 0.32 - 0.05,
      0.1,
      { shadow: false },
    );
}

const WALTZ = [262, 294, 330, 349, 392, 440, 494, 523];
const KEY_COLORS = ["#ff8fa3", "#ffb36b", "#ffe066", "#9be38a", "#7fd3e8", "#8fa8ff", "#c79bff", "#ff9fd8"];

/**
 * Musical cobblestones: a row of big floor keys. Stepping or landing on one plays its note (a
 * C-major scale), presses it down and lights it up. One instanced mesh for all keys.
 */
export function pianoKeys(ctx: GameCtx, x0: number, z: number, keyW = 1.3, depth = 2.4) {
  const n = WALTZ.length;
  const keys = new THREE.InstancedMesh(geo.rbox(keyW - 0.12, 0.12, depth, 0.04), mat("#ffffff", { rough: 0.5 }), n);
  keys.userData.dynamic = true;
  keys.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  keys.receiveShadow = true;
  ctx.scene.add(keys);
  const press = new Array(n).fill(0);
  const base = KEY_COLORS.map((c) => new THREE.Color(c));
  const col = new THREE.Color();
  let current = -1;
  ctx.updaters.push((dt) => {
    const p = ctx.playerPos;
    let on = -1;
    if (p.y < 0.35 && Math.abs(p.z - z) < depth / 2) {
      const i = Math.floor((p.x - x0) / keyW);
      if (i >= 0 && i < n) on = i;
    }
    if (on !== current && on >= 0) {
      const f = WALTZ[on];
      ctx.sfx.tone(f, 0.45, { type: "triangle", vol: 0.12 });
      ctx.sfx.tone(f * 2, 0.25, { vol: 0.03 });
      press[on] = 1;
      ctx.fx.sparkle.spawn(new THREE.Vector3(x0 + (on + 0.5) * keyW, 0.3, z), new THREE.Vector3(0, 1.4, 0), {
        life: 0.6,
        size: 0.09,
        color: KEY_COLORS[on],
      });
    }
    current = on;
    for (let i = 0; i < n; i++) {
      press[i] = Math.max(i === current ? 0.6 : 0, press[i] - dt * 3);
      keys.setMatrixAt(i, m4(x0 + (i + 0.5) * keyW, 0.07 - press[i] * 0.05, z, 0));
      keys.setColorAt(i, col.copy(base[i]).lerp(new THREE.Color("#ffffff"), press[i] * 0.6));
    }
    keys.instanceMatrix.needsUpdate = true;
    if (keys.instanceColor) keys.instanceColor.needsUpdate = true;
  });
  ctx.blocked.push({ x0, x1: x0 + n * keyW, z0: z - depth / 2, z1: z + depth / 2 });
}

/** A brass bell on a post she can ring: *ding-ding!* `onRing` lets the world react (pigeons scatter). */
export function ringBell(ctx: GameCtx, x: number, z: number, onRing: () => void) {
  const iron = mat("#2f5a47", { rough: 0.5 });
  part(ctx.scene, geo.cyl(0.06, 0.08, 1.9, 8), iron, x, 0.95, z);
  part(ctx.scene, geo.box(0.5, 0.06, 0.06), iron, x + 0.22, 1.9, z, { shadow: false });
  const pivot = group(ctx.scene, x + 0.42, 1.88, z);
  pivot.userData.dynamic = true;
  part(pivot, geo.cone(0.2, 0.3, 14), mat("#e8c050", { rough: 0.25 }), 0, -0.18, 0);
  part(pivot, geo.sphere(0.05, 8, 6), mat("#b8902a", { rough: 0.3 }), 0, -0.34, 0);
  ctx.physics.cylinder(x, 0.95, z, 0.95, 0.1);
  let swing = 0;
  let swingV = 0;
  ctx.updaters.push((dt) => {
    swingV += (-swing * 40 - swingV * 2) * dt;
    swing += swingV * dt;
    pivot.rotation.z = swing;
  });
  const at = new THREE.Vector3(x + 0.3, 0, z - 0.7);
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => at,
    radius: 1.2,
    icon: "🔔",
    label: t("act.ring"),
    enabled: () => true,
    act: () => {
      swingV += 7;
      ctx.sfx.tramBell(1);
      for (let i = 0; i < 8; i++)
        ctx.fx.sparkle.spawn(
          new THREE.Vector3(x + 0.42, 1.7, z),
          new THREE.Vector3((Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2),
          {
            life: 0.8,
            size: 0.08,
            drag: 2,
            color: "#ffe680",
          },
        );
      onRing();
    },
  });
}

/** A lumpy pile of snow (where snowballs could come from). Soft: no collider. */
export function snowPile(ctx: GameCtx, x: number, z: number, s: number, rnd: () => number) {
  const snow = mat("#f6f9ff", { rough: 1 });
  for (let i = 0; i < 4; i++) {
    const a = rnd() * Math.PI * 2;
    const r = i === 0 ? 0 : 0.35 * s;
    part(ctx.scene, geo.sphere(0.5, 12, 8), snow, x + Math.cos(a) * r, 0, z + Math.sin(a) * r, {
      sx: s * (1 - i * 0.12),
      sy: s * 0.5,
      sz: s * (0.9 - i * 0.1),
      shadow: false,
    });
  }
}
