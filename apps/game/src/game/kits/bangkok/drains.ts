import * as THREE from "three";
import { geo, glows, mat, part } from "../../../engine/kit";
import { solid } from "../../../engine/solids";
import { C, M } from "./palette";
import { lowCyl } from "./shapes";

/**
 * Decorated storm drain and manhole covers. Bangkok's covers are cast with pictures and often
 * painted; here each one has its own motif, drawn on a canvas like the shop signs: an elephant, a
 * lotus, a tuk-tuk, a khlong boat with fish. Generic Thai motifs, no real emblems. Each cover is a
 * plate set a few millimeters below its iron rim, about 100 triangles.
 */

export type DrainMotif = "elephant" | "lotus" | "tuktuk" | "boat";

const IRON = "#4d4a46";
const RAISED = "#8d877e";
const DARK = "#2c2a27";

/** Thick round strokes in the raised-iron color, filled with paint where `fill` is given. */
function shape(c: CanvasRenderingContext2D, path: () => void, fill?: string, lw = 7) {
  c.beginPath();
  path();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  c.lineWidth = lw;
  c.strokeStyle = RAISED;
  c.stroke();
}

/** Studs in a ring (the raised dots of a cast cover). */
function studs(c: CanvasRenderingContext2D, cx: number, cy: number, r: number, n: number, size = 4) {
  c.fillStyle = RAISED;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    c.beginPath();
    c.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, size, 0, Math.PI * 2);
    c.fill();
  }
}

function elephant(c: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  const grey = "#8f9bb0";
  c.save();
  c.translate(cx, cy);
  c.scale(s, s);
  c.lineCap = "round";
  c.lineJoin = "round";
  // Legs, body, head, trunk curling up (a happy elephant), ear, tail.
  for (const x of [-38, -18, 14, 32]) shape(c, () => c.roundRect(x - 9, 0, 18, 40, 6), grey, 5);
  shape(c, () => c.ellipse(-4, -4, 52, 34, 0, 0, Math.PI * 2), grey, 6);
  shape(c, () => c.ellipse(46, -22, 26, 24, 0, 0, Math.PI * 2), grey, 6);
  c.beginPath();
  c.moveTo(66, -14);
  c.quadraticCurveTo(84, 6, 76, 26);
  c.quadraticCurveTo(70, 38, 84, 34);
  c.lineWidth = 16;
  c.strokeStyle = RAISED;
  c.stroke();
  c.lineWidth = 9;
  c.strokeStyle = grey;
  c.stroke();
  shape(c, () => c.ellipse(36, -16, 14, 20, -0.3, 0, Math.PI * 2), "#b4bccb", 5);
  c.beginPath();
  c.moveTo(-54, -10);
  c.quadraticCurveTo(-66, 4, -62, 18);
  c.lineWidth = 5;
  c.strokeStyle = RAISED;
  c.stroke();
  // Saddle cloth: a pink and gold diamond-edged blanket, and a little crown on the head.
  shape(
    c,
    () => {
      c.moveTo(-34, -34);
      c.lineTo(20, -34);
      c.lineTo(14, 4);
      c.lineTo(-2, 14);
      c.lineTo(-18, 4);
      c.lineTo(-30, 14);
      c.closePath();
    },
    C.signPink,
    5,
  );
  shape(c, () => c.rect(-30, -30, 46, 8), C.gold, 3);
  shape(
    c,
    () => {
      c.moveTo(36, -44);
      c.lineTo(44, -60);
      c.lineTo(50, -46);
      c.lineTo(58, -58);
      c.lineTo(60, -42);
      c.closePath();
    },
    C.gold,
    4,
  );
  c.fillStyle = DARK;
  c.beginPath();
  c.arc(54, -26, 4, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function lotus(c: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  c.save();
  c.translate(cx, cy);
  c.scale(s, s);
  // Lily pads behind, then two rings of petals and the seed head.
  for (const [x, y, r] of [
    [-62, 34, 26],
    [64, 38, 22],
    [-48, -50, 18],
  ])
    shape(
      c,
      () => {
        c.moveTo(x, y);
        c.arc(x, y, r, 0.4, Math.PI * 2 - 0.1);
        c.closePath();
      },
      "#5f9a54",
      5,
    );
  const petal = (a: number, len: number, w: number, fill: string) =>
    shape(
      c,
      () => {
        c.save();
        c.rotate(a);
        c.moveTo(0, 0);
        c.quadraticCurveTo(w, -len * 0.5, 0, -len);
        c.quadraticCurveTo(-w, -len * 0.5, 0, 0);
        c.restore();
      },
      fill,
      5,
    );
  for (let i = 0; i < 8; i++) petal((i / 8) * Math.PI * 2 + Math.PI / 8, 66, 30, "#e889ad");
  for (let i = 0; i < 8; i++) petal((i / 8) * Math.PI * 2, 46, 22, "#f6b6cc");
  shape(c, () => c.arc(0, 0, 18, 0, Math.PI * 2), C.tukYellow, 5);
  c.fillStyle = "#b9862d";
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    c.beginPath();
    c.arc(Math.cos(a) * 9, Math.sin(a) * 9, 3, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

function tuktuk(c: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  c.save();
  c.translate(cx, cy);
  c.scale(s, s);
  c.lineCap = "round";
  c.lineJoin = "round";
  // Canopy, body with the open back, the driver's nose, wheels.
  shape(
    c,
    () => {
      c.moveTo(-64, -34);
      c.quadraticCurveTo(-10, -58, 44, -36);
      c.lineTo(44, -26);
      c.lineTo(-64, -24);
      c.closePath();
    },
    C.tukBlue,
    5,
  );
  for (const x of [-58, -6, 40]) shape(c, () => c.rect(x - 3, -26, 6, 30), RAISED, 2);
  shape(
    c,
    () => {
      c.moveTo(-70, 4);
      c.lineTo(36, 4);
      c.lineTo(68, -4);
      c.lineTo(72, 16);
      c.lineTo(-70, 22);
      c.closePath();
    },
    C.tukRed,
    5,
  );
  shape(c, () => c.rect(-56, -10, 34, 14), C.tukSeat, 4);
  shape(c, () => c.rect(-40, 8, 70, 6), C.tukYellow, 2);
  for (const x of [-48, 56])
    shape(
      c,
      () => {
        c.arc(x, 26, 14, 0, Math.PI * 2);
      },
      DARK,
      6,
    );
  c.fillStyle = RAISED;
  for (const x of [-48, 56]) {
    c.beginPath();
    c.arc(x, 26, 4, 0, Math.PI * 2);
    c.fill();
  }
  // Speed swooshes behind it.
  c.lineWidth = 6;
  c.strokeStyle = RAISED;
  for (const y of [-6, 10]) {
    c.beginPath();
    c.moveTo(-96, y);
    c.lineTo(-80, y);
    c.stroke();
  }
  c.restore();
}

function boat(c: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  c.save();
  c.translate(cx, cy);
  c.scale(s, s);
  c.lineCap = "round";
  c.lineJoin = "round";
  // A long-tail boat on wavy water, two fish under it.
  shape(
    c,
    () => {
      c.moveTo(-80, -24);
      c.quadraticCurveTo(-60, -2, -20, 0);
      c.lineTo(50, 0);
      c.quadraticCurveTo(80, -2, 92, -34);
      c.lineTo(70, -18);
      c.lineTo(-60, -18);
      c.closePath();
    },
    C.teakLight,
    5,
  );
  shape(c, () => c.rect(-40, -40, 60, 8), C.marigold, 4);
  for (const x of [-36, 16]) shape(c, () => c.rect(x - 2, -34, 4, 16), RAISED, 2);
  c.beginPath();
  c.moveTo(-76, -22);
  c.lineTo(-104, 2);
  c.lineWidth = 5;
  c.strokeStyle = RAISED;
  c.stroke();
  c.lineWidth = 6;
  for (const y of [10, 24]) {
    c.beginPath();
    for (let x = -100; x <= 100; x += 4) c.lineTo(x, y + Math.sin(x * 0.09 + y) * 4);
    c.strokeStyle = "#5aa6a0";
    c.stroke();
  }
  const fish = (x: number, y: number, dir: number, fill: string) =>
    shape(
      c,
      () => {
        c.save();
        c.translate(x, y);
        c.scale(dir, 1);
        c.moveTo(-20, 0);
        c.quadraticCurveTo(0, -14, 20, 0);
        c.quadraticCurveTo(0, 14, -20, 0);
        c.moveTo(-20, 0);
        c.lineTo(-32, -10);
        c.lineTo(-32, 10);
        c.closePath();
        c.restore();
      },
      fill,
      4,
    );
  fish(-30, 52, 1, C.marigold);
  fish(36, 46, -1, "#e9e2cf");
  c.restore();
}

const MOTIFS: Record<DrainMotif, (c: CanvasRenderingContext2D, cx: number, cy: number, s: number) => void> = {
  elephant,
  lotus,
  tuktuk,
  boat,
};

const faceMats = new Map<string, THREE.MeshStandardMaterial>();
/**
 * The cover's face: dark cast iron with a raised border, studs or grate slots, and the motif painted
 * in the middle. `round` draws a round manhole face; otherwise a rectangular grate (2:1.25).
 */
function coverFace(motif: DrainMotif, round: boolean, wet: boolean) {
  const key = `${motif}|${round}|${wet}`;
  let m = faceMats.get(key);
  if (m) return m;
  const W = 256;
  const H = round ? 256 : 160;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d")!;
  c.fillStyle = IRON;
  c.fillRect(0, 0, W, H);
  if (round) {
    c.lineWidth = 8;
    c.strokeStyle = RAISED;
    c.beginPath();
    c.arc(128, 128, 118, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(128, 128, 96, 0, Math.PI * 2);
    c.stroke();
    studs(c, 128, 128, 107, 28);
    MOTIFS[motif](c, 128, 132, 0.9);
  } else {
    c.lineWidth = 7;
    c.strokeStyle = RAISED;
    c.strokeRect(6, 6, W - 12, H - 12);
    // Grate slots at both ends, a medallion in the middle.
    c.fillStyle = "#151413";
    for (const x0 of [18, W - 58])
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.roundRect(x0 + i * 10, 22, 6, H - 44, 3);
        c.fill();
      }
    c.fillStyle = "#3f3c39";
    c.beginPath();
    c.ellipse(W / 2, H / 2, 64, 60, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    MOTIFS[motif](c, W / 2, H / 2 + 2, 0.5);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  m = new THREE.MeshStandardMaterial({ map: t, roughness: wet ? 0.12 : 0.75, metalness: wet ? 0.3 : 0.15 });
  faceMats.set(key, m);
  return m;
}

let glowMat: THREE.MeshStandardMaterial | null = null;
/** A soft pink smear on wet ground: the reflection of a pink sign above. Brighter at night. */
function pinkGlow() {
  if (glowMat) return glowMat;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const c = cv.getContext("2d")!;
  const grd = c.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, "rgba(255,140,190,0.42)");
  grd.addColorStop(0.5, "rgba(240,122,168,0.16)");
  grd.addColorStop(1, "rgba(240,122,168,0)");
  c.fillStyle = grd;
  c.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  glowMat = new THREE.MeshStandardMaterial({
    map: t,
    transparent: true,
    depthWrite: false,
    emissive: "#ff8fbd",
    emissiveMap: t,
    emissiveIntensity: 0.15,
    roughness: 0.1,
  });
  glows(glowMat, 1.6);
  return glowMat;
}

export interface DrainOpts {
  /** A round manhole cover instead of a rectangular grate. */
  round?: boolean;
  /** A slot in the curb face behind the grate (z = +0.34), for a gutter drain against a curb. */
  inlet?: boolean;
  /** Wet: glossy, in a dark puddle that catches a pink sign's glow. */
  wet?: boolean;
}

/**
 * A decorated drain cover on the ground (y = 0): an iron rim a little proud of the ground and the
 * painted plate just inside it. Grates are 0.8 × 0.5 m; round covers 0.72 m across. Flat enough to
 * walk over without a step; no collider needed.
 */
export function drainCover(motif: DrainMotif, o: DrainOpts = {}) {
  const g = new THREE.Group();
  const face = coverFace(motif, !!o.round, !!o.wet);
  const rim = M.cable();
  const top = new THREE.PlaneGeometry(1, 1);
  if (o.wet) {
    // Dark wet patch around it, and the pink glow on top of the cover and the puddle.
    const puddle = part(g, new THREE.CircleGeometry(0.6, 10), mat("#4a4542", { rough: 0.1 }), 0, 0.003, 0.05, {
      rx: -Math.PI / 2,
      sx: 1.15,
      shadow: false,
    });
    puddle.receiveShadow = true;
  }
  if (o.round) {
    part(g, lowCyl(0.38, 0.4, 0.025, 16, true), rim, 0, 0.0125, 0, { shadow: false });
    part(g, new THREE.RingGeometry(0.34, 0.39, 16), rim, 0, 0.025, 0, { rx: -Math.PI / 2, shadow: false });
    part(g, new THREE.CircleGeometry(0.345, 20), face, 0, 0.018, 0, { rx: -Math.PI / 2, shadow: false });
  } else {
    const W = 0.8;
    const D = 0.5;
    for (const s of [-1, 1]) {
      part(g, geo.box(W + 0.08, 0.025, 0.04), rim, 0, 0.0125, s * (D / 2 + 0.02), { shadow: false });
      part(g, geo.box(0.04, 0.025, D), rim, s * (W / 2 + 0.02), 0.0125, 0, { shadow: false });
    }
    part(g, top, face, 0, 0.018, 0, { rx: -Math.PI / 2, sx: W, sy: D, shadow: false });
  }
  if (o.inlet) {
    // The curb's mouth: a dark slot with a concrete lip over it, set in the curb face behind.
    part(g, geo.box(0.76, 0.07, 0.03), M.cable(), 0, 0.07, 0.335, { shadow: false });
    part(g, geo.box(0.9, 0.04, 0.05), M.concrete(), 0, 0.125, 0.33, { shadow: false });
  }
  if (o.wet) part(g, top, pinkGlow(), 0.05, 0.03, 0.12, { rx: -Math.PI / 2, sx: 1.3, sy: 1.1, shadow: false });
  // A flat slab under the rim, so nothing small falls through the seam (she walks over it).
  solid(g, 0, 0.012, 0, o.round ? 0.8 : 0.88, 0.024, o.round ? 0.8 : 0.58);
  return g;
}

/** The four covers of the Bangkok block side by side, for the kit sheet. */
export function drainSet() {
  const g = new THREE.Group();
  const set: [DrainMotif, DrainOpts][] = [
    ["tuktuk", { inlet: true }],
    ["elephant", { round: true }],
    ["lotus", { wet: true }],
    ["boat", {}],
  ];
  set.forEach(([m, o], i) => {
    const d = drainCover(m, o);
    d.position.x = (i - 1.5) * 1.3;
    g.add(d);
  });
  return g;
}
