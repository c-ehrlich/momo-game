import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { geo, glows, mat, part, group, m4, textTexture } from "../../../engine/kit";
import type { GameCtx, GiftInfo } from "../../context";
import { stampPodium } from "../../props";
import { travelPoint } from "../../travel";
import { WORLDS } from "../index";
import { airliner, bakeLocal } from "./planes";
import { heldModel, type CarriedKind, type HeldItem, type ItemKind } from "../../items";
import { t, translate } from "../../../i18n";

/** The terminal hall: x ∈ [-HX, HX], z ∈ [HZ0, HZ1]. The airside (planes) is toward −z. */
export const HX = 30;
export const HZ0 = -5;
export const HZ1 = 9;
export const FLOOR = 0.06;

// --- The wing roof -----------------------------------------------------------------------------

const RX = 41; // roof tips
const TIP = 23; // taper starts
const ZA = -7.8; // airside eave
const ZL = 11.8; // landside eave
const MID = (ZA + ZL) / 2;
const HA = 6.0; // eave heights and the curve's control height
const HC = 12.6;
const HL = 8.2;
const THICK = 0.55;

const taper = (x: number) => {
  const a = Math.abs(x);
  // Parabolic, so the tips end in points rather than round ends.
  return a <= TIP ? 1 : Math.max(0, 1 - ((a - TIP) / (RX - TIP)) ** 2);
};
const bez = (s: number) => (1 - s) * (1 - s) * HA + 2 * (1 - s) * s * HC + s * s * HL;
const edges = (x: number) => {
  const k = taper(x);
  // The wing tips sweep slightly toward the airside, like a wing seen from above.
  const mid = MID - (1 - k) * 3.5;
  return { k, za: mid + (ZA - MID) * k, zl: mid + (ZL - MID) * k };
};

/** Height of the roof's underside above (x, z), or null outside the roof. */
export function roofUnder(x: number, z: number): number | null {
  const { k, za, zl } = edges(x);
  if (k <= 0 || z < za || z > zl) return null;
  const s = (z - za) / (zl - za);
  return bez(s) * (0.55 + 0.45 * k) - THICK * (0.5 + 0.5 * k);
}

/**
 * The long, sweeping, wing-shaped roof: an asymmetric arch across the hall (low on the airside,
 * highest just past the middle), tapering to points at both ends. Silver ribs on top, a pale
 * ribbed ceiling below.
 */
function wingRoof(ctx: GameCtx) {
  const NX = 164;
  const NS = 22;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const silver = new THREE.Color("#c8d1da");
  const rib = new THREE.Color("#8c99a8");
  const ceil = new THREE.Color("#f3f6f8");
  const ceilRib = new THREE.Color("#bcc7d2");
  const c = new THREE.Color();
  const grid = (bottom: boolean) => {
    const base = pos.length / 3;
    for (let i = 0; i <= NX; i++) {
      const x = -RX + (i / NX) * RX * 2;
      const { k, za, zl } = edges(x);
      const ribby = Math.abs(((x + 300) % 3) - 1.5) < 0.25;
      for (let j = 0; j <= NS; j++) {
        const s = j / NS;
        const z = za + (zl - za) * s;
        let y = bez(s) * (0.55 + 0.45 * k);
        if (bottom) y -= THICK * (0.5 + 0.5 * k);
        pos.push(x, y, z);
        c.copy(bottom ? (ribby ? ceilRib : ceil) : silver);
        if (!bottom) c.lerp(new THREE.Color("#e4ebf2"), 0.35 * Math.sin(s * Math.PI));
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < NX; i++) {
      for (let j = 0; j < NS; j++) {
        const a = base + i * (NS + 1) + j;
        const b = a + NS + 1;
        if (bottom) idx.push(a, b, a + 1, b, b + 1, a + 1);
        else idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    return base;
  };
  const top = grid(false);
  const bot = grid(true);
  // Edge strips (eaves and tips), sharing the grids' vertices.
  const at = (base: number, i: number, j: number) => base + i * (NS + 1) + j;
  for (let i = 0; i < NX; i++) {
    for (const j of [0, NS])
      idx.push(at(top, i, j), at(bot, i, j), at(top, i + 1, j), at(top, i + 1, j), at(bot, i, j), at(bot, i + 1, j));
  }
  for (const i of [0, NX]) {
    for (let j = 0; j < NS; j++)
      idx.push(at(top, i, j), at(bot, i, j), at(top, i, j + 1), at(top, i, j + 1), at(bot, i, j), at(bot, i, j + 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, side: THREE.DoubleSide });
  const roof = new THREE.Mesh(g, m);
  // No shadow: the hall stays bright and airy, as if lit through skylights.
  roof.castShadow = false;
  roof.receiveShadow = true;
  ctx.scene.add(roof);
  roofRibs(ctx, rib);
  // Slim tree-like columns hold the roof up inside.
  for (const x of [-21, -7, 7, 21]) {
    for (const z of [-2.2, 6.2]) {
      const h = roofUnder(x, z) ?? 8;
      ctx.inst.add("column", m4(x, h / 2, z, 0, 1, h, 1));
      ctx.physics.cylinder(x, h / 2, z, h / 2, 0.22);
    }
  }
}

/** Crisp raised silver ribs across the roof, every 3 m, following its curve. */
function roofRibs(ctx: GameCtx, color: THREE.Color) {
  const NS = 22;
  const W = 0.11;
  const H = 0.12;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let x = -RX + 1.5; x < RX; x += 3) {
    const { k, za, zl } = edges(x);
    if (k < 0.08) continue;
    const base = pos.length / 3;
    for (let j = 0; j <= NS; j++) {
      const s = j / NS;
      const z = za + (zl - za) * s;
      const y = bez(s) * (0.55 + 0.45 * k);
      // Four corners of the rib's cross-section: bottom-left, top-left, top-right, bottom-right.
      pos.push(x - W, y - 0.02, z, x - W, y + H, z, x + W, y + H, z, x + W, y - 0.02, z);
    }
    for (let j = 0; j < NS; j++) {
      const a = base + j * 4;
      const b = a + 4;
      for (let f = 0; f < 3; f++) idx.push(a + f, b + f, a + f + 1, a + f + 1, b + f, b + f + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  part(ctx.scene, g, mat("#" + color.getHexString(), { rough: 0.3 }), 0, 0, 0, { shadow: false });
}

// --- Glass curtain walls ---------------------------------------------------------------------

let glassMat: THREE.MeshStandardMaterial | null = null;
/** Sky-blue glass. Transparent and without depth, so outlines of what's behind still draw. */
export function glass() {
  if (!glassMat) {
    glassMat = new THREE.MeshStandardMaterial({
      color: "#a9dcf5",
      roughness: 0.1,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      emissive: "#ffe2a8",
      emissiveIntensity: 0.03,
    });
    // At night the whole hall shines warm through its glass.
    glows(glassMat, 0.75);
  }
  return glassMat;
}

/** Glass panels along a straight line from (x0, z0) to (x1, z1), from `bottom` up to just under the roof. */
function glassStrip(
  out: THREE.BufferGeometry[],
  ctx: GameCtx,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  bottom = 0,
  bay = 2.4,
) {
  const L = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(L / bay));
  const pos: number[] = [];
  const top = (x: number, z: number) => (roofUnder(x, z) ?? 7) - 0.1;
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = (i + 1) / n;
    const ax = x0 + (x1 - x0) * a;
    const az = z0 + (z1 - z0) * a;
    const bx = x0 + (x1 - x0) * b;
    const bz = z0 + (z1 - z0) * b;
    const ta = top(ax, az);
    const tb = top(bx, bz);
    pos.push(ax, bottom, az, bx, bottom, bz, bx, tb, bz, ax, bottom, az, bx, tb, bz, ax, ta, az);
  }
  // Mullions at every bay and a transom band.
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const z = z0 + ((z1 - z0) * i) / n;
    const h = top(x, z) - bottom;
    ctx.inst.add("mullion", m4(x, bottom + h / 2, z, Math.atan2(x1 - x0, z1 - z0), 1, h, 1));
  }
  if (bottom === 0) {
    const ry = Math.atan2(z1 - z0, x1 - x0);
    part(ctx.scene, geo.box(L, 0.12, 0.14), mat("#9fb0c0", { rough: 0.4 }), (x0 + x1) / 2, 3.1, (z0 + z1) / 2, {
      ry: -ry,
      shadow: false,
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  out.push(g);
}

/** Wall collider between two points on one axis. */
function wall(ctx: GameCtx, x0: number, z0: number, x1: number, z1: number) {
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  ctx.physics.box(cx, 3, cz, Math.max(0.1, Math.abs(x1 - x0) / 2), 3, Math.max(0.1, Math.abs(z1 - z0) / 2));
}

/** Door opening with a frame and two sliding glass panels that open as she comes near. */
function door(ctx: GameCtx, x: number, z: number, w = 3) {
  const frame = mat("#8e9cab", { rough: 0.4 });
  for (const s of [-1, 1]) part(ctx.scene, geo.box(0.16, 2.7, 0.22), frame, x + (s * w) / 2, 1.35, z);
  part(ctx.scene, geo.box(w + 0.16, 0.24, 0.26), frame, x, 2.75, z);
  const panels = [-1, 1].map((s) => {
    const p = new THREE.Mesh(geo.box(w / 2, 2.55, 0.05), glass());
    p.position.set(x + (s * w) / 4, 1.3, z);
    p.userData.dynamic = true;
    ctx.scene.add(p);
    return { p, s };
  });
  let open = 0;
  ctx.updaters.push((dt) => {
    const pp = ctx.playerPos;
    const near = Math.hypot(pp.x - x, pp.z - z) < 3.2;
    open += ((near ? 1 : 0) - open) * (1 - Math.exp(-dt * 7));
    for (const { p, s } of panels) p.position.x = x + s * (w / 4 + open * (w / 2 - 0.1));
  });
}

// --- Moving walkways ---------------------------------------------------------------------------

export type Belt = { x0: number; x1: number; z: number; dir: 1 | -1 };
export const BELT_HALF = 0.6;
export const BELT_TOP = 0.16;
export const BELT_SPEED = 2.8;

function beltTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#a9b2bb";
  g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 6) {
    g.fillStyle = "#8d969f";
    g.fillRect(0, y, 64, 2);
  }
  g.fillStyle = "#5f6871";
  g.fillRect(0, 0, 6, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Long moving walkways: walk along one and you zoom (the world's conveyor carries her). */
function walkways(ctx: GameCtx, belts: Belt[]) {
  const tex = beltTexture();
  const surf = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 });
  const PLATE = 0.45;
  const steel = mat("#c3ccd5", { rough: 0.3 });
  const rail = mat("#2f3640", { rough: 0.5 });
  const comb = mat("#f2c230", { rough: 0.5 });
  for (const b of belts) {
    const L = b.x1 - b.x0;
    const cx = (b.x0 + b.x1) / 2;
    part(ctx.scene, geo.box(L + 0.8, BELT_TOP - 0.01, BELT_HALF * 2 + 0.5), steel, cx, (BELT_TOP - 0.01) / 2, b.z, {
      shadow: false,
    });
    const pg = new THREE.PlaneGeometry(L, BELT_HALF * 2);
    pg.rotateX(-Math.PI / 2);
    const uv = pg.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i);
      uv.setXY(i, ((b.dir > 0 ? u : 1 - u) * L) / PLATE, uv.getY(i));
    }
    const belt = new THREE.Mesh(pg, surf);
    belt.position.set(cx, BELT_TOP + 0.003, b.z);
    belt.receiveShadow = true;
    ctx.scene.add(belt);
    for (const end of [b.x0, b.x1])
      part(
        ctx.scene,
        geo.box(0.35, 0.02, BELT_HALF * 2),
        comb,
        end + (end === b.x0 ? 0.15 : -0.15),
        BELT_TOP + 0.01,
        b.z,
        { shadow: false },
      );
    ctx.physics.box(cx, BELT_TOP / 2, b.z, (L + 0.8) / 2, BELT_TOP / 2, BELT_HALF + 0.25);
    // Balustrades: a glass panel with a black handrail on both sides, open at both ends.
    for (const s of [-1, 1]) {
      const z = b.z + s * (BELT_HALF + 0.17);
      part(ctx.scene, geo.box(L - 0.6, 0.18, 0.16), steel, cx, BELT_TOP + 0.09, z);
      ctx.inst.add("balustrade", m4(cx, BELT_TOP + 0.55, z, 0, L - 0.8, 1, 1));
      part(ctx.scene, geo.rbox(L - 0.4, 0.09, 0.12, 0.04), rail, cx, BELT_TOP + 1.0, z);
      ctx.physics.box(cx, 0.6, z, (L - 0.4) / 2, 0.6, 0.07);
    }
    // Arrows on the floor before the entry.
    const entry = b.dir > 0 ? b.x0 - 0.9 : b.x1 + 0.9;
    part(ctx.scene, geo.cone(0.35, 0.6, 3), comb, entry, FLOOR + 0.02, b.z, {
      rz: -b.dir * (Math.PI / 2),
      sy: 1,
      sz: 0.06,
      shadow: false,
    });
  }
  ctx.updaters.push((dt) => {
    tex.offset.x -= (BELT_SPEED / PLATE) * dt;
  });
  beltFeedback(ctx, belts);
}

/** Which belt (if any) she's standing on, and how fast it runs along x. */
export function beltAt(belts: Belt[], x: number, y: number, z: number): Belt | null {
  if (y > BELT_TOP + 0.25 || y < BELT_TOP - 0.2) return null;
  for (const b of belts) if (x > b.x0 && x < b.x1 && Math.abs(z - b.z) < BELT_HALF) return b;
  return null;
}

/**
 * Feedback on the belts: a whoosh and sparkles when she steps on, speed streaks while she rides
 * with the belt, and a funny treadmill (sweat drops, whirring) when she walks against it.
 */
function beltFeedback(ctx: GameCtx, belts: Belt[]) {
  let on: Belt | null = null;
  let fxT = 0;
  let whirT = 0;
  ctx.updaters.push((dt) => {
    const p = ctx.playerPos;
    const v = ctx.playerVel;
    const b = beltAt(belts, p.x, p.y, p.z);
    if (b && b !== on) {
      ctx.sfx.noise(0.4, { vol: 0.07, freq: 500, slideTo: 1800, q: 1, attack: 0.05 });
      ctx.sfx.tone(880, 0.12, { type: "triangle", vol: 0.05, slideTo: 1320 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.fx.sparkle.spawn(
          new THREE.Vector3(p.x, p.y + 0.1, p.z),
          new THREE.Vector3(Math.cos(a) * 1.2, 0.8, Math.sin(a) * 1.2),
          {
            life: 0.5,
            size: 0.06,
            drag: 3,
            color: "#bfe8ff",
          },
        );
      }
    }
    on = b;
    if (!b) return;
    const along = v.x * b.dir; // her own walking speed along the belt's direction
    fxT -= dt;
    whirT -= dt;
    if (along > 1) {
      // Zooming: streaks flying past.
      if (fxT <= 0) {
        fxT = 0.06;
        ctx.fx.sparkle.spawn(
          new THREE.Vector3(p.x + b.dir * 0.6, p.y + 0.2 + Math.random() * 0.8, p.z + (Math.random() - 0.5) * 0.6),
          new THREE.Vector3(-b.dir * 6, 0, 0),
          { life: 0.25, size: 0.05, color: "#ffffff" },
        );
      }
    } else if (along < -1) {
      // Treadmill! Running in place: sweat drops and a whirring belt.
      if (fxT <= 0) {
        fxT = 0.18;
        ctx.fx.sparkle.spawn(
          new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.2, p.y + 1.15, p.z + (Math.random() - 0.5) * 0.2),
          new THREE.Vector3((Math.random() - 0.5) * 1.5, 1.6, (Math.random() - 0.5) * 1.5),
          { life: 0.6, size: 0.07, grav: 6, color: "#7fd4ff" },
        );
        ctx.fx.dust.spawn(new THREE.Vector3(p.x, p.y + 0.05, p.z), new THREE.Vector3(b.dir * 2, 0.5, 0), {
          life: 0.4,
          size: 0.05,
          drag: 3,
          color: "#e8edf2",
        });
      }
      if (whirT <= 0) {
        whirT = 0.5;
        ctx.sfx.tone(180, 0.45, { type: "sawtooth", vol: 0.015, slideTo: 240 });
      }
    }
  });
}

// --- Security: metal detector and X-ray monitor ----------------------------------------------

/**
 * A walk-through metal detector arch with an X-ray monitor beside it. When she walks through,
 * it goes beep-boop and the monitor shows her as a chunky cartoon skeleton that walks along with her.
 */
function security(ctx: GameCtx, x: number, z: number) {
  const archM = mat("#d9e1e8", { rough: 0.35 });
  const lightM = new THREE.MeshStandardMaterial({
    color: "#2a5a3a",
    emissive: "#5dff8a",
    emissiveIntensity: 0.2,
    roughness: 0.4,
  });
  glows(lightM, 0.6);
  for (const s of [-1, 1]) {
    part(ctx.scene, geo.rbox(0.26, 2.3, 0.6, 0.06), archM, x + s * 0.68, 1.15, z);
    ctx.physics.box(x + s * 0.68, 1.15, z, 0.13, 1.15, 0.3);
  }
  part(ctx.scene, geo.rbox(1.62, 0.3, 0.62, 0.08), archM, x, 2.4, z);
  part(ctx.scene, geo.sphere(0.1, 12, 8), lightM, x, 2.58, z + 0.1);
  part(ctx.scene, geo.box(1.2, 0.02, 0.02), mat("#8e9cab"), x, 2.24, z + 0.31, { shadow: false });

  // The monitor: a dark blue screen on a stand, facing the people coming through.
  const mx = x + 2.0;
  const SW = 1.5;
  const SH = 1.25;
  const sy = 1.75;
  part(ctx.scene, geo.cyl(0.06, 0.08, sy, 10), mat("#5d6470"), mx, sy / 2, z);
  part(ctx.scene, geo.rbox(SW + 0.2, SH + 0.2, 0.18, 0.06), mat("#3a4350"), mx, sy + 0.2, z);
  part(ctx.scene, geo.cyl(0.35, 0.4, 0.06, 16), mat("#5d6470"), mx, 0.03, z);
  ctx.physics.cylinder(mx, sy / 2, z, sy / 2, 0.15);
  const screenM = new THREE.MeshStandardMaterial({
    color: "#0b2350",
    emissive: "#103a7a",
    emissiveIntensity: 0.35,
    roughness: 0.6,
  });
  glows(screenM, 0.6);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), screenM);
  screen.position.set(mx, sy + 0.2, z + 0.095);
  screen.userData.dynamic = true;
  ctx.scene.add(screen);
  // Scan line sweeping the screen.
  const scan = new THREE.Mesh(
    new THREE.PlaneGeometry(SW, 0.03),
    new THREE.MeshBasicMaterial({ color: "#5fe6ff", transparent: true, opacity: 0.5 }),
  );
  scan.position.set(mx, sy + 0.2, z + 0.1);
  scan.userData.dynamic = true;
  ctx.scene.add(scan);

  // The skeleton: glowing bones, about 1 m tall on the screen.
  const bone = new THREE.MeshBasicMaterial({ color: "#d8fbff" });
  const hole = new THREE.MeshBasicMaterial({ color: "#0b2350" });
  const sk = new THREE.Group();
  sk.position.set(mx, sy + 0.2 - SH / 2 + 0.08, z + 0.12);
  sk.userData.dynamic = true;
  sk.visible = false;
  ctx.scene.add(sk);
  const S = 0.92; // skeleton scale (her height → screen)
  const body = group(sk, 0, 0.5 * S, 0);
  const B = (
    g: THREE.Object3D,
    gm: THREE.BufferGeometry,
    px: number,
    py: number,
    o: Parameters<typeof part>[6] = {},
    m: THREE.Material = bone,
  ) => {
    const mesh = part(g, gm, m, px * S, py * S, 0, { ...o, shadow: false });
    mesh.receiveShadow = false;
    return mesh;
  };
  // Spine, ribs, pelvis.
  for (let i = 0; i < 5; i++) B(body, geo.box(0.05, 0.035, 0.03), 0, 0.03 + i * 0.055);
  for (let i = 0; i < 4; i++)
    B(body, geo.torus(0.1 - i * 0.012, 0.012, Math.PI), 0, 0.11 + i * 0.045, { rz: 0, sy: 0.55, rx: 0 });
  B(body, geo.box(0.22, 0.02, 0.02), 0, 0.27);
  B(body, geo.sphere(0.075, 12, 8), 0, -0.02, { sx: 1.5, sy: 0.6, sz: 0.3 });
  // Skull with big eye holes, a nose hole and a toothy grin; two little pigtail buns.
  const head = group(body, 0, 0.42 * S, 0);
  B(head, geo.sphere(0.13, 16, 12), 0, 0, { sz: 0.25 });
  for (const s of [-1, 1]) {
    B(head, geo.sphere(0.035, 10, 8), s * 0.048, 0.015, { sz: 0.2 }, hole);
    B(head, geo.torus(0.035, 0.01), s * 0.135, 0.08, {});
  }
  B(head, geo.cone(0.016, 0.03, 3), 0, -0.035, { rz: Math.PI, sz: 0.2 }, hole);
  const jaw = group(head, 0, -0.085 * S, 0);
  B(jaw, geo.box(0.12, 0.05, 0.02), 0, 0);
  for (let i = 0; i < 4; i++) B(jaw, geo.box(0.012, 0.03, 0.022), -0.036 + i * 0.024, 0.008, {}, hole);
  // Limbs: bones with knobby ends, hung from pivots so they can swing.
  const limb = (px: number, py: number, len: number) => {
    const pivot = group(body, px * S, py * S, 0);
    B(pivot, geo.box(0.03, len, 0.02), 0, -len / 2);
    for (const e of [0, -len]) B(pivot, geo.sphere(0.022, 8, 6), 0, e, { sz: 0.4 });
    return pivot;
  };
  const armL = limb(-0.13, 0.27, 0.26);
  const armR = limb(0.13, 0.27, 0.26);
  const legL = limb(-0.05, -0.04, 0.3);
  const legR = limb(0.05, -0.04, 0.3);
  for (const leg of [legL, legR]) B(leg, geo.box(0.06, 0.02, 0.02), 0.012, -0.31);
  // Whatever she carries shows up in the skeleton's hand, drawn as a bright X-ray silhouette.
  const heldSlot = group(armR, 0, -0.3 * S, 0.03);
  const ghost = new THREE.MeshBasicMaterial({ color: "#ffe27a" });
  const ghosts = new Map<CarriedKind, THREE.Object3D>();
  let heldKind: ItemKind = "none";
  const showHeld = (item: HeldItem) => {
    heldKind = item.kind;
    for (const m of ghosts.values()) m.visible = false;
    if (item.kind === "none") return;
    let m = ghosts.get(item.kind);
    if (!m) {
      m = heldModel(item)!;
      m.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.material = ghost;
          o.castShadow = o.receiveShadow = false;
        }
      });
      ghosts.set(item.kind, m);
      heldSlot.add(m);
    }
    m.visible = true;
  };

  let inside = false;
  let show = 0;
  let phase = 0;
  let pop = 0;
  ctx.updaters.push((dt, t) => {
    const p = ctx.playerPos;
    const v = ctx.playerVel;
    const dx = p.x - x;
    const now = Math.abs(dx) < 0.7 && Math.abs(p.z - z) < 1.1 && p.y < 0.6;
    if (now && !inside) {
      // Beep-boop!
      ctx.sfx.tone(988, 0.12, { type: "square", vol: 0.06 });
      ctx.sfx.tone(659, 0.16, { type: "square", vol: 0.06, delay: 0.14 });
      ctx.sfx.tone(1318, 0.2, { type: "triangle", vol: 0.05, delay: 0.32 });
      // Carrying something: an extra "ooh, what's that?" double beep.
      if (ctx.held().kind !== "none") {
        ctx.sfx.tone(1568, 0.08, { type: "square", vol: 0.05, delay: 0.55 });
        ctx.sfx.tone(1568, 0.08, { type: "square", vol: 0.05, delay: 0.68 });
      }
      pop = 1;
      for (let i = 0; i < 12; i++) {
        ctx.fx.sparkle.spawn(
          new THREE.Vector3(mx, sy + 0.2, z + 0.2),
          new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, 1 + Math.random()),
          {
            life: 0.7,
            size: 0.06,
            drag: 2,
            color: "#5fe6ff",
          },
        );
      }
    }
    inside = now;
    show += ((now ? 1 : 0) - show) * (1 - Math.exp(-dt * 10));
    pop = Math.max(0, pop - dt * 3);
    sk.visible = show > 0.05;
    lightM.emissive.set(now ? "#ff6a5d" : "#5dff8a");
    lightM.emissiveIntensity = now ? 1.2 + Math.sin(t * 20) * 0.6 : 0.4;
    screenM.emissiveIntensity = 0.35 + show * 0.5 + pop * 0.6;
    scan.position.y = sy + 0.2 + Math.sin(t * 1.7) * (SH / 2 - 0.05);
    if (!sk.visible) return;
    if (ctx.held().kind !== heldKind) showHeld(ctx.held());
    const speed = Math.hypot(v.x, v.z);
    phase += speed * dt * 3.6;
    const sw = Math.sin(phase) * Math.min(1, speed / 1.5) * 0.6;
    sk.position.x = mx + THREE.MathUtils.clamp(dx, -0.6, 0.6) * (SW / 1.4);
    sk.scale.setScalar(show * (1 + pop * 0.15));
    legL.rotation.x = sw;
    legR.rotation.x = -sw;
    armL.rotation.z = -0.15 - Math.abs(sw) * 0.2;
    armR.rotation.z = 0.15 + Math.abs(sw) * 0.2;
    armL.rotation.x = -sw * 0.8;
    armR.rotation.x = sw * 0.8;
    body.position.y = 0.5 * S + Math.abs(Math.cos(phase)) * 0.02 * Math.min(1, speed);
    // Standing still in the arch: the skeleton does a happy wiggle and its teeth chatter.
    const still = speed < 0.3 ? 1 : 0;
    body.rotation.z = still * Math.sin(t * 6) * 0.12;
    head.rotation.z = still * Math.sin(t * 6 + 1) * 0.15;
    jaw.position.y = -0.085 * S - Math.abs(Math.sin(t * 14)) * 0.02 * (still + 0.3);
  });
}

// --- Baggage carousel ------------------------------------------------------------------------

export const CAROUSEL = { x: -15, z: 4.4, L: 8, ri: 1.35, ro: 2.65, top: 0.36, hood: 0.95, speed: 1.4 };

/** Point and heading on the carousel's loop at distance s (counter-clockwise from above). */
function loopPoint(s: number, rc: number, out: THREE.Vector3) {
  const { L } = CAROUSEL;
  const per = 2 * L + 2 * Math.PI * rc;
  s = ((s % per) + per) % per;
  if (s < L) return { x: L / 2 - s, z: rc, yaw: -Math.PI / 2, out };
  s -= L;
  if (s < Math.PI * rc) {
    const th = Math.PI / 2 + s / rc;
    return { x: -L / 2 + rc * Math.cos(th), z: rc * Math.sin(th), yaw: Math.atan2(-Math.sin(th), Math.cos(th)), out };
  }
  s -= Math.PI * rc;
  if (s < L) return { x: -L / 2 + s, z: -rc, yaw: Math.PI / 2, out };
  s -= L;
  const th = -Math.PI / 2 + s / rc;
  return { x: L / 2 + rc * Math.cos(th), z: rc * Math.sin(th), yaw: Math.atan2(-Math.sin(th), Math.cos(th)), out };
}

/** Velocity of the carousel's belt at a point, or false off the belt. */
export function carouselVel(x: number, y: number, z: number, out: THREE.Vector3) {
  const C = CAROUSEL;
  if (y < C.top - 0.2 || y > C.top + 0.4) return false;
  const dx = x - C.x;
  const dz = z - C.z;
  const cx = Math.max(-C.L / 2, Math.min(C.L / 2, dx));
  const rx = dx - cx;
  const r = Math.hypot(rx, dz);
  if (r < C.ri - 0.05 || r > C.ro + 0.05 || r < 1e-4) return false;
  out.set((-dz / r) * C.speed, 0, (rx / r) * C.speed);
  return true;
}

/** True if (x, z) is over the carousel (belt or hood). */
export function onCarousel(x: number, z: number) {
  const C = CAROUSEL;
  const dx = x - C.x;
  const cx = Math.max(-C.L / 2, Math.min(C.L / 2, dx));
  return Math.hypot(dx - cx, z - C.z) < C.ro;
}

/** A giant oval baggage carousel: slats and colorful suitcases going round. She can hop on and ride. */
function carousel(ctx: GameCtx) {
  const C = CAROUSEL;
  const g = group(ctx.scene, C.x, 0, C.z);
  const steel = mat("#b9c3cc", { rough: 0.3 });
  const dark = mat("#3a4048", { rough: 0.7 });
  // Base skirt (stadium shape: a box and two cylinders) and the hood in the middle.
  const stadium = (r: number, h: number, y: number, m: THREE.Material) => {
    part(g, geo.box(C.L, h, r * 2), m, 0, y, 0);
    for (const s of [-1, 1]) part(g, geo.cyl(r, r, h, 28), m, (s * C.L) / 2, y, 0);
  };
  stadium(C.ro + 0.08, C.top - 0.04, (C.top - 0.04) / 2, steel);
  stadium(C.ro - 0.02, 0.03, C.top - 0.03, dark);
  stadium(C.ri, C.hood, C.hood / 2, mat("#d9e1e8", { rough: 0.3 }));
  stadium(C.ri + 0.06, 0.06, C.hood, steel);
  ctx.physics.box(C.x, C.top / 2, C.z, C.L / 2, C.top / 2, C.ro);
  ctx.physics.box(C.x, C.hood / 2, C.z, C.L / 2, C.hood / 2, C.ri);
  for (const s of [-1, 1]) {
    ctx.physics.cylinder(C.x + (s * C.L) / 2, C.top / 2, C.z, C.top / 2, C.ro);
    ctx.physics.cylinder(C.x + (s * C.L) / 2, C.hood / 2, C.z, C.hood / 2, C.ri);
  }
  // Sign above: a big "1" with a suitcase.
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 0.8),
    glows(
      new THREE.MeshStandardMaterial({
        map: textTexture("🧳 1", { bg: "#2f3a4a", fg: "#ffd166", w: 384, h: 128 }),
        emissive: "#ffffff",
        emissiveIntensity: 0.15,
        roughness: 0.5,
      }),
      0.6,
    ),
  );
  sign.position.set(C.x, 4.2, C.z - 0.01);
  ctx.scene.add(sign);
  const back = sign.clone();
  back.rotation.y = Math.PI;
  back.position.z = C.z + 0.01;
  ctx.scene.add(back);
  part(ctx.scene, geo.box(2.5, 0.9, 0.04), mat("#2f3a4a"), C.x, 4.2, C.z);
  for (const s of [-1, 1]) part(ctx.scene, geo.cyl(0.03, 0.03, 4, 6), mat("#8e9cab"), C.x + s * 1.1, 6.6, C.z);

  // Moving parts: slats and suitcases, one instanced mesh each, updated every frame.
  const rc = (C.ri + C.ro) / 2;
  const per = 2 * C.L + 2 * Math.PI * rc;
  const nSlats = Math.round(per / 0.42);
  const slats = new THREE.InstancedMesh(
    geo.box(0.36, 0.05, C.ro - C.ri - 0.06),
    mat("#59616b", { rough: 0.4 }),
    nSlats,
  );
  const bagGeo = geo.rbox(0.62, 0.36, 0.44, 0.08);
  const bagCols = ["#ff6b6b", "#ffd166", "#4ecdc4", "#7aa6ff", "#ff9fd2", "#a0e57c", "#c79bff", "#ff9f5a"];
  const bags: { s: number; off: number; yaw: number; sc: number }[] = [];
  for (let i = 0; i < 14; i++)
    bags.push({
      s: (i / 14) * per + Math.random() * 0.8,
      off: (Math.random() - 0.5) * 0.4,
      yaw: (Math.random() - 0.5) * 0.6,
      sc: 0.8 + Math.random() * 0.5,
    });
  const bagMesh = new THREE.InstancedMesh(bagGeo, mat("#ffffff", { rough: 0.45 }), bags.length);
  bags.forEach((_, i) => bagMesh.setColorAt(i, new THREE.Color(bagCols[i % bagCols.length])));
  for (const m of [slats, bagMesh]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.userData.dynamic = true;
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.position.set(C.x, 0, C.z);
    ctx.scene.add(m);
  }
  const tmp = new THREE.Vector3();
  let shift = 0;
  ctx.updaters.push((dt) => {
    shift += C.speed * dt;
    for (let i = 0; i < nSlats; i++) {
      const p = loopPoint((i / nSlats) * per + shift, rc, tmp);
      slats.setMatrixAt(i, m4(p.x, C.top, p.z, p.yaw + Math.PI / 2));
    }
    slats.instanceMatrix.needsUpdate = true;
    bags.forEach((b, i) => {
      const p = loopPoint(b.s + shift, rc + b.off, tmp);
      bagMesh.setMatrixAt(i, m4(p.x, C.top + 0.18 * b.sc + 0.02, p.z, p.yaw + b.yaw, b.sc));
    });
    bagMesh.instanceMatrix.needsUpdate = true;
  });
}

// --- Departure board ---------------------------------------------------------------------------

function boardTexture() {
  const W = 1024;
  const RH = 128;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = RH * (WORLDS.length + 1);
  const g = c.getContext("2d")!;
  const font = (px: number) => `900 ${px}px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", sans-serif`;
  const emoji = (px: number) => `${px}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  g.fillStyle = "#1d232c";
  g.fillRect(0, 0, W, c.height);
  g.fillStyle = "#ffd166";
  g.font = font(64);
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.fillText("✈ しゅっぱつ", 40, RH / 2 + 4);
  const times = ["9:05", "10:30", "11:45", "13:20", "14:50"];
  WORLDS.forEach((w, i) => {
    const y = RH * (i + 1);
    // Split-flap cells: dark tiles with a seam across the middle.
    g.fillStyle = "#2a313b";
    g.fillRect(16, y + 8, W - 32, RH - 16);
    g.fillStyle = "#11161c";
    g.fillRect(16, y + RH / 2 - 2, W - 32, 4);
    g.fillStyle = w.color;
    g.beginPath();
    g.arc(90, y + RH / 2, 44, 0, Math.PI * 2);
    g.fill();
    g.font = emoji(52);
    g.textAlign = "center";
    g.fillText(w.icon, 90, y + RH / 2 + 4);
    g.fillStyle = "#ffffff";
    g.font = font(62);
    g.textAlign = "left";
    g.fillText(translate("ja", w.name), 160, y + RH / 2 + 4);
    g.fillStyle = "#ffd166";
    g.font = font(58);
    g.textAlign = "right";
    g.fillText(times[i % times.length], W - 40, y + RH / 2 + 4);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Split-flap departure board, the travel point. Every few seconds the rows flip, one after
 * another, to the next destination (clack!).
 */
function departureBoard(ctx: GameCtx, x: number, z: number, facing: 1 | -1) {
  const W = 5.4;
  const N = WORLDS.length;
  const RH = 0.68;
  const H = RH * (N + 1);
  const yc = 3.2;
  const frame = mat("#3a4350", { rough: 0.5 });
  for (const s of [-1, 1]) {
    part(
      ctx.scene,
      geo.rbox(0.36, yc + H / 2, 0.36, 0.06),
      mat("#c3ccd5", { rough: 0.3 }),
      x + s * (W / 2 + 0.1),
      (yc + H / 2) / 2,
      z,
    );
    ctx.physics.box(x + s * (W / 2 + 0.1), (yc + H / 2) / 2, z, 0.2, (yc + H / 2) / 2, 0.2);
  }
  part(ctx.scene, geo.rbox(W + 0.3, H + 0.3, 0.4, 0.08), frame, x, yc, z);
  const tex = boardTexture();
  const rowMat = (idx: number) => {
    const t = tex.clone();
    t.needsUpdate = true;
    t.repeat.set(1, 1 / (N + 1));
    t.offset.y = 1 - (idx + 1) / (N + 1);
    return glows(
      new THREE.MeshStandardMaterial({
        map: t,
        emissive: "#ffffff",
        emissiveMap: t,
        emissiveIntensity: 0.35,
        roughness: 0.5,
      }),
      0.9,
    );
  };
  const face = group(ctx.scene, x, yc, z + facing * 0.205);
  face.rotation.y = facing > 0 ? 0 : Math.PI;
  face.userData.dynamic = true;
  const head = new THREE.Mesh(new THREE.PlaneGeometry(W, RH), rowMat(0));
  head.position.y = H / 2 - RH / 2;
  face.add(head);
  const rowGeo = new THREE.PlaneGeometry(W, RH * 0.96);
  const rows = Array.from({ length: N }, (_, r) => {
    const m = rowMat(r + 1);
    const mesh = new THREE.Mesh(rowGeo, m);
    mesh.position.y = H / 2 - RH * (r + 1.5);
    face.add(mesh);
    return { mesh, map: m.map!, show: r, flip: -1 };
  });
  const setRow = (row: (typeof rows)[number], world: number) => {
    row.show = world;
    row.map.offset.y = 1 - (world + 2) / (N + 1);
  };
  let timer = 3;
  let shift = 0;
  ctx.updaters.push((dt) => {
    timer -= dt;
    if (timer <= 0) {
      timer = 5;
      shift = (shift + 1) % N;
      rows.forEach((r, i) => (r.flip = -i * 0.12));
      const pp = ctx.playerPos;
      const vol = Math.max(0, 1 - Math.hypot(pp.x - x, pp.z - z) / 20);
      if (vol > 0) ctx.sfx.clack(vol);
    }
    rows.forEach((r, i) => {
      if (r.flip < -0.9) return;
      r.flip += dt;
      if (r.flip < 0) return;
      const p = Math.min(1, r.flip / 0.32);
      if (p >= 0.5 && r.show !== (i + shift) % N) setRow(r, (i + shift) % N);
      r.mesh.scale.y = Math.max(0.02, Math.abs(1 - 2 * p));
      if (p >= 1) {
        r.flip = -1;
        r.mesh.scale.y = 1;
      }
    });
  });
  travelPoint(ctx, new THREE.Vector3(x, FLOOR, z + facing * 1.4), 1.6);
}

// --- Shops and counters ------------------------------------------------------------------------

/** Buy something at a counter: the first time it's a gift, after that just a happy thank-you. */
function counter(ctx: GameCtx, at: THREE.Vector3, icon: string, gift: GiftInfo, fxAt: THREE.Vector3) {
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => at,
    radius: 1.3,
    icon,
    label: t("act.buy"),
    enabled: () => true,
    act: () => {
      if (!ctx.progress.giveGift(gift)) {
        ctx.sfx.yum();
        ctx.hud.toast(t("ui.thanks"));
      }
      for (let i = 0; i < 10; i++) {
        ctx.fx.sparkle.spawn(
          fxAt,
          new THREE.Vector3((Math.random() - 0.5) * 2, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 2),
          {
            life: 0.8,
            size: 0.08,
            drag: 2,
            color: gift.box,
          },
        );
      }
    },
  });
}

function signPlane(
  ctx: GameCtx,
  text: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  bg: string,
  fg: string,
  ry = 0,
) {
  const m = glows(
    new THREE.MeshStandardMaterial({
      map: textTexture(text, { bg, fg, w: 512, h: Math.round((512 * h) / w) }),
      emissive: "#ffffff",
      roughness: 0.5,
    }),
    0.7,
  );
  m.emissiveMap = m.map;
  m.emissiveIntensity = 0.25;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  p.position.set(x, y, z);
  p.rotation.y = ry;
  ctx.scene.add(p);
  return p;
}

const BOX_COLS = ["#ff8a5c", "#ffd166", "#7ec8ff", "#ff9fd2", "#a0e57c", "#c79bff", "#ffffff", "#ff6b6b"];

/** Souvenir shop: an open booth with glowing shelves of colorful gift boxes. */
function souvenirShop(ctx: GameCtx, x: number, z: number, gift: GiftInfo) {
  const W = 8;
  const D = 4;
  const H = 3.2;
  const wallM = mat("#fff6ea");
  const bz = z + D / 2;
  part(ctx.scene, geo.box(W, H, 0.2), wallM, x, H / 2, bz);
  for (const s of [-1, 1]) part(ctx.scene, geo.box(0.2, H, D), wallM, x + (s * W) / 2, H / 2, z);
  part(ctx.scene, geo.rbox(W + 0.4, 0.35, D + 0.4, 0.08), mat("#ff8a5c"), x, H + 0.15, z);
  signPlane(ctx, "おみやげ", x, H + 0.15, z - D / 2 - 0.21, 3.2, 0.34, "#ff8a5c", "#ffffff");
  ctx.physics.box(x, H / 2, bz, W / 2, H / 2, 0.1);
  for (const s of [-1, 1]) ctx.physics.box(x + (s * W) / 2, H / 2, z, 0.1, H / 2, D / 2);
  // Back shelves, lit.
  const shelfM = glows(mat("#fffaf0", { emissive: "#fff3d6", emissiveIntensity: 0.25 }), 0.9);
  for (let k = 0; k < 4; k++) {
    const y = 0.45 + k * 0.62;
    part(ctx.scene, geo.box(W - 0.6, 0.06, 0.6), shelfM, x, y, bz - 0.4, { shadow: false });
    for (let i = 0; i < 12; i++) {
      const bx = x - W / 2 + 0.6 + i * ((W - 1.2) / 11);
      ctx.inst.add(
        "giftBox",
        m4(bx, y + 0.2, bz - 0.4, (i * 0.37) % 0.4, 0.9 + ((i + k) % 3) * 0.15),
        BOX_COLS[(i + k * 3) % BOX_COLS.length],
      );
    }
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const y = 0.45 + k * 0.62;
      part(ctx.scene, geo.box(0.5, 0.06, D - 1.2), shelfM, x + s * (W / 2 - 0.4), y, z + 0.2, { shadow: false });
      for (let i = 0; i < 4; i++)
        ctx.inst.add(
          "giftBox",
          m4(x + s * (W / 2 - 0.4), y + 0.2, z - 0.9 + i * 0.75, 0, 1),
          BOX_COLS[(i + k + (s > 0 ? 2 : 5)) % BOX_COLS.length],
        );
    }
  }
  // Counter with a register and a pile of octopus-cracker boxes.
  const cz = z - D / 2 + 0.7;
  part(ctx.scene, geo.rbox(2.6, 1.0, 0.7, 0.06), mat("#ffd166"), x, 0.5, cz);
  part(ctx.scene, geo.rbox(2.7, 0.06, 0.8, 0.02), mat("#fffaf0"), x, 1.02, cz);
  part(ctx.scene, geo.rbox(0.4, 0.3, 0.35, 0.05), mat("#4a5260"), x + 0.8, 1.2, cz);
  for (let i = 0; i < 3; i++) ctx.inst.add("giftBox", m4(x - 0.6 + i * 0.32, 1.17, cz, 0.2 * i, 1), gift.box);
  ctx.physics.box(x, 0.5, cz, 1.3, 0.5, 0.35);
  counter(ctx, new THREE.Vector3(x, FLOOR, cz - 1.0), "🛍️", gift, new THREE.Vector3(x, 1.3, cz));
}

/** A little café with a counter, a pastry case of melon bread, and tables. */
function cafe(ctx: GameCtx, x: number, z: number, gift: GiftInfo) {
  const wood = mat("#c98a55");
  part(ctx.scene, geo.rbox(0.8, 1.05, 3.4, 0.06), wood, x, 0.52, z);
  part(ctx.scene, geo.rbox(0.9, 0.06, 3.5, 0.02), mat("#fffaf0"), x, 1.07, z);
  ctx.physics.box(x, 0.52, z, 0.4, 0.52, 1.7);
  // Pastry case with melon bread.
  const caseM = glows(mat("#e8f6ff", { rough: 0.15, emissive: "#fff6e0", emissiveIntensity: 0.25 }), 1);
  part(ctx.scene, geo.box(0.7, 0.4, 1.4), caseM, x, 1.3, z - 0.8, { shadow: false });
  for (let i = 0; i < 4; i++)
    part(
      ctx.scene,
      geo.sphere(0.12, 12, 8),
      mat("#c8e07a"),
      x - 0.15 + (i % 2) * 0.3,
      1.2,
      z - 1.2 + Math.floor(i / 2) * 0.5 + (i % 2) * 0.15,
      { sy: 0.6 },
    );
  // Coffee machine and menu board on the wall behind.
  part(ctx.scene, geo.rbox(0.5, 0.55, 0.45, 0.06), mat("#c3ccd5", { rough: 0.25 }), x - 0.05, 1.37, z + 0.9);
  const wallX = -HX + 0.3;
  part(ctx.scene, geo.box(0.1, 1.2, 2.6), mat("#3d4a3f"), wallX, 2.6, z);
  signPlane(ctx, "カフェ", wallX + 0.06, 2.6, z, 2.4, 0.9, "#3d4a3f", "#fff3d6", Math.PI / 2);
  // Tables with chairs (sit on the chairs).
  for (const [tx, tz] of [
    [x + 3.2, z - 1.6],
    [x + 3.2, z + 1.8],
  ]) {
    part(ctx.scene, geo.cyl(0.45, 0.45, 0.05, 20), mat("#fffaf0"), tx, 0.74, tz);
    part(ctx.scene, geo.cyl(0.05, 0.08, 0.72, 8), mat("#5d6470"), tx, 0.37, tz);
    ctx.physics.cylinder(tx, 0.38, tz, 0.38, 0.45);
    part(ctx.scene, geo.cyl(0.07, 0.06, 0.1, 10), mat("#ffffff"), tx + 0.1, 0.82, tz);
    for (const s of [-1, 1]) {
      const cx = tx + s * 0.85;
      const rot = s > 0 ? -Math.PI / 2 : Math.PI / 2;
      part(ctx.scene, geo.rbox(0.42, 0.06, 0.42, 0.03), mat("#ff8a5c"), cx, 0.45, tz);
      part(ctx.scene, geo.rbox(0.06, 0.45, 0.42, 0.03), mat("#ff8a5c"), cx + s * 0.2, 0.7, tz);
      for (const lx of [-0.15, 0.15])
        part(ctx.scene, geo.box(0.04, 0.44, 0.04), mat("#5d6470"), cx + lx, 0.22, tz + lx);
      ctx.physics.box(cx, 0.24, tz, 0.21, 0.24, 0.21);
      const seat = new THREE.Vector3(cx, 0.47, tz);
      ctx.interactables.push({
        onUse: { bread: null, squirtGun: null, snowball: null },
        pos: () => seat,
        radius: 0.9,
        icon: "🪑",
        label: t("act.sit"),
        enabled: () => !ctx.isSeated?.(),
        act: () => ctx.sitPlayer?.(seat, rot),
      });
    }
  }
  counter(ctx, new THREE.Vector3(x + 1.2, FLOOR, z), "🥐", gift, new THREE.Vector3(x, 1.3, z - 0.8));
}

/** A toy cart by the gate windows, selling little airplanes. */
function toyStand(ctx: GameCtx, x: number, z: number, gift: GiftInfo) {
  const g = group(ctx.scene, x, 0, z);
  part(g, geo.rbox(1.8, 0.9, 0.8, 0.08), mat("#7ec8ff"), 0, 0.55, 0);
  for (const s of [-1, 1])
    part(g, geo.cyl(0.14, 0.14, 0.06, 12), mat("#3a4048"), s * 0.6, 0.14, 0.42, { rx: Math.PI / 2 });
  for (const s of [-0.8, 0.8]) part(g, geo.cyl(0.03, 0.03, 1.3, 6), mat("#c3ccd5"), s, 1.6, 0);
  const n = 8;
  for (let i = 0; i < n; i++)
    part(g, geo.box(2.0 / n, 0.06, 1.1), mat(i % 2 ? "#ffffff" : "#ff8a5c"), -1 + (i + 0.5) * (2 / n), 2.25, 0, {
      rx: 0.1,
    });
  // Little toy planes on top.
  ["#ff6f91", "#2f7de1", "#ffb020"].forEach((c, i) => {
    const toy = airliner(g, { fin: c, stripe: c, engine: "#c3ccd5" }, false);
    toy.scale.setScalar(0.035);
    toy.position.set(-0.55 + i * 0.55, 1.0, 0);
    toy.rotation.y = 0.5 - i * 0.3;
  });
  ctx.physics.box(x, 0.55, z, 0.9, 0.55, 0.4);
  counter(ctx, new THREE.Vector3(x, FLOOR, z + 1.1), "✈️", gift, new THREE.Vector3(x, 1.2, z));
}

/** Passport control: booths with lit signs, and the stamp podium. */
function passportControl(ctx: GameCtx, z: number) {
  const body = mat("#5f7590", { rough: 0.5 });
  for (const x of [-6, -3, 3, 6]) {
    part(ctx.scene, geo.rbox(1.3, 1.15, 1.6, 0.08), body, x, 0.58, z);
    part(ctx.scene, geo.box(1.3, 0.7, 0.05), mat("#cdeaf2", { rough: 0.15 }), x, 1.5, z + 0.78, { shadow: false });
    part(ctx.scene, geo.rbox(1.45, 0.12, 1.75, 0.04), mat("#3a4350"), x, 1.9, z);
    part(
      ctx.scene,
      geo.rbox(0.9, 0.3, 0.08, 0.03),
      glows(mat("#9be3b4", { emissive: "#9be3b4", emissiveIntensity: 0.6 }), 1.5),
      x,
      2.2,
      z + 0.4,
    );
    ctx.physics.box(x, 0.95, z, 0.65, 0.95, 0.8);
  }
  stampPodium(
    ctx,
    -1.4,
    FLOOR,
    z + 1.4,
    0,
    () => ctx.progress.stamp("kix-airport"),
    ctx.progress.hasStamp("kix-airport"),
    "🛂",
  );
}

/** Rows of gate seats looking out at the planes. Sit on them. */
function seats(ctx: GameCtx, x0: number, x1: number, z: number) {
  const n = Math.floor((x1 - x0) / 0.62);
  for (let i = 0; i < n; i++) {
    const x = x0 + 0.31 + i * 0.62;
    ctx.inst.add("seat", m4(x, 0.45, z, 0));
    ctx.inst.add("seatBack", m4(x, 0.72, z + 0.24, 0, 1, 1, 1, -0.12));
    if (i % 4 === 1) {
      const seat = new THREE.Vector3(x, 0.47, z);
      ctx.interactables.push({
        onUse: { bread: null, squirtGun: null, snowball: null },
        pos: () => seat,
        radius: 0.9,
        icon: "🪑",
        label: t("act.sit"),
        enabled: () => !ctx.isSeated?.(),
        act: () => ctx.sitPlayer?.(seat, Math.PI),
      });
    }
  }
  part(ctx.scene, geo.box(x1 - x0, 0.08, 0.12), mat("#5d6470"), (x0 + x1) / 2, 0.3, z);
  for (let x = x0 + 0.4; x < x1; x += 2.4) part(ctx.scene, geo.box(0.08, 0.3, 0.4), mat("#5d6470"), x, 0.15, z);
  ctx.physics.box((x0 + x1) / 2, 0.24, z, (x1 - x0) / 2, 0.24, 0.3);
}

/** Wayfinding sign hanging from the ceiling. */
function hangingSign(ctx: GameCtx, text: string, x: number, z: number, y = 4.6) {
  part(ctx.scene, geo.box(3.0, 0.7, 0.08), mat("#2f3a4a"), x, y, z);
  signPlane(ctx, text, x, y, z - 0.05, 2.8, 0.6, "#2f3a4a", "#ffd166", Math.PI);
  signPlane(ctx, text, x, y, z + 0.05, 2.8, 0.6, "#2f3a4a", "#ffd166");
  const top = roofUnder(x, z) ?? y + 2;
  for (const s of [-1, 1])
    part(ctx.scene, geo.box(0.03, top - y, 0.03), mat("#8e9cab"), x + s * 1.2, (top + y) / 2, z, { shadow: false });
}

/** The departure board stands against the landside glass, facing into the hall. */
export const BOARD = { x: 0, z: 8.3 };

export interface TerminalGifts {
  shop: GiftInfo;
  cafe: GiftInfo;
  toy: GiftInfo;
}

/** The whole terminal building and everything inside it. Returns the moving walkways. */
export function terminal(ctx: GameCtx, gifts: TerminalGifts): Belt[] {
  // The floor and columns glow a little at night, as if lit from inside.
  const warm = { emissive: "#ffe4b5", emissiveIntensity: 0 };
  ctx.inst.define("column", geo.cyl(0.18, 0.24, 1, 12), glows(mat("#e8edf2", { rough: 0.3, ...warm }), 0.3));
  ctx.inst.define("mullion", geo.box(0.09, 1, 0.12), mat("#8e9cab", { rough: 0.35 }), false);
  ctx.inst.define("balustrade", geo.box(1, 0.7, 0.04), mat("#cfeaf6", { rough: 0.15 }), false);
  ctx.inst.define("giftBox", geo.rbox(0.28, 0.32, 0.26, 0.04), mat("#ffffff", { rough: 0.5 }), false);
  ctx.inst.define("seat", geo.rbox(0.52, 0.09, 0.5, 0.03), mat("#3f7fd6", { rough: 0.6 }));
  ctx.inst.define("seatBack", geo.rbox(0.52, 0.5, 0.08, 0.03), mat("#3f7fd6", { rough: 0.6 }));
  ctx.inst.define(
    "pendant",
    geo.sphere(0.32, 14, 10),
    glows(mat("#fffaf0", { emissive: "#fff2d0", emissiveIntensity: 0.5 }), 2.4),
    false,
  );
  ctx.inst.define("cord", geo.box(0.03, 1, 0.03), mat("#8e9cab"), false);

  wingRoof(ctx);

  // Floor: pale stone with a soft blue walkway down the middle.
  part(
    ctx.scene,
    geo.box(HX * 2, FLOOR, HZ1 - HZ0),
    glows(mat("#eef0ec", { rough: 0.6, ...warm }), 0.35),
    0,
    FLOOR / 2,
    (HZ0 + HZ1) / 2,
    { shadow: false },
  );
  part(ctx.scene, geo.box(HX * 2 - 2, 0.01, 1.8), mat("#cfe3f0", { rough: 0.6 }), 0, FLOOR + 0.005, 2.6, {
    shadow: false,
  });
  ctx.physics.box(0, FLOOR / 2, (HZ0 + HZ1) / 2, HX, FLOOR / 2, (HZ1 - HZ0) / 2);

  // Glass walls with doors: one to the apron, two to the curb.
  const panes: THREE.BufferGeometry[] = [];
  const walls: [number, number, number, number][] = [
    [-HX, HZ0, -1.5, HZ0],
    [1.5, HZ0, HX, HZ0],
    [-HX, HZ1, -11.5, HZ1],
    [-8.5, HZ1, 8.5, HZ1],
    [11.5, HZ1, HX, HZ1],
    [-HX, HZ0, -HX, HZ1],
    [HX, HZ0, HX, HZ1],
  ];
  for (const [x0, z0, x1, z1] of walls) {
    glassStrip(panes, ctx, x0, z0, x1, z1);
    wall(ctx, x0, z0, x1, z1);
  }
  for (const [dx, dz] of [
    [0, HZ0],
    [-10, HZ1],
    [10, HZ1],
  ]) {
    glassStrip(panes, ctx, dx - 1.5, dz, dx + 1.5, dz, 2.85, 3);
    door(ctx, dx, dz);
  }
  const glassMesh = new THREE.Mesh(mergeGeometries(panes)!, glass());
  glassMesh.userData.dynamic = true;
  glassMesh.renderOrder = 2;
  ctx.scene.add(glassMesh);

  // Pendant lights hanging from the roof.
  for (let x = -27; x <= 27; x += 6) {
    for (const z of [-1.2, 6.8]) {
      const top = roofUnder(x, z) ?? 9;
      const y = 5.6;
      ctx.inst.add("pendant", m4(x, y, z, 0, 1, 0.6, 1));
      ctx.inst.add("cord", m4(x, (top + y) / 2, z, 0, 1, top - y, 1));
    }
  }

  departureBoard(ctx, BOARD.x, BOARD.z, -1);
  const belts: Belt[] = [
    { x0: -27, x1: -9.5, z: -2.0, dir: 1 },
    { x0: -27, x1: -9.5, z: -0.3, dir: -1 },
    { x0: 9.5, x1: 27, z: -2.0, dir: 1 },
    { x0: 9.5, x1: 27, z: -0.3, dir: -1 },
  ];
  walkways(ctx, belts);
  carousel(ctx);
  souvenirShop(ctx, 17, 6.6, gifts.shop);
  cafe(ctx, -27.6, 5.6, gifts.cafe);
  toyStand(ctx, -5, -3.8, gifts.toy);
  passportControl(ctx, 0.6);
  security(ctx, 0, -1.9);
  seats(ctx, -27, -10, -4.15);
  seats(ctx, 10, 27, -4.15);
  hangingSign(ctx, "✈ ゲート", -18, -1.2);
  hangingSign(ctx, "✈ ゲート", 18, -1.2);
  hangingSign(ctx, "🧳 にもつ", -15, 7.8);

  // A big model plane hanging over the hall, swaying gently.
  const model = bakeLocal(airliner(ctx.scene, { fin: "#ff6f91", stripe: "#ff6f91", engine: "#c3ccd5" }, false));
  model.scale.setScalar(0.22);
  model.position.set(8, 7.4, 3.4);
  model.rotation.set(0, -0.9, 0, "YXZ");
  model.userData.dynamic = true;
  ctx.updaters.push((_dt, t) => {
    model.rotation.z = Math.sin(t * 0.5) * 0.06;
    model.position.y = 7.4 + Math.sin(t * 0.7) * 0.08;
  });

  // Now and then, the announcement chime.
  let pa = 12;
  ctx.updaters.push((dt) => {
    pa -= dt;
    if (pa > 0) return;
    pa = 45;
    const p = ctx.playerPos;
    if (p.x > -HX && p.x < HX && p.z > HZ0 && p.z < HZ1) ctx.sfx.paChime();
  });
  return belts;
}
