import * as THREE from "three";
import { seeded } from "../../engine/kit";
import { DEFAULT_AVATAR } from "../../game/avatar";
import type { Outfit } from "../../game/family/types";
import { studioShot } from "../snapshot";
import { stampArt, stampPlacement, type StampDef } from "./stamps";
import { t } from "../../i18n";
import { heroName } from "../../game/story";

/**
 * The passport's paper, drawn on canvas: the cover (with gold foil), the inside cover, her ID page
 * with a photo of her avatar, and the stamp pages, one stamp per page.
 */

export const PW = 600;
export const PH = 852;
const FONT = `"Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif`;
/** Where a page's stamp sits, as a fraction of the page (from the top-left), and its size. */
export const SLOT = { u: 0.5, v: 0.47, size: 0.78 };

type G = CanvasRenderingContext2D;

function canvas(w = PW, h = PH) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
}

// --- Cover ---

const COVER = "#b9334f";
const GOLD = "#f2c75c";

/**
 * Cover art plus the maps that make the foil shine: `metal` is white where it's gold, `rough` is
 * darker (smoother) there.
 */
export function drawCover() {
  const art = canvas();
  const metal = canvas();
  const rough = canvas();
  const a = art.g;
  a.fillStyle = COVER;
  a.fillRect(0, 0, PW, PH);
  // Pebbled leather.
  const rnd = seeded(7);
  for (let i = 0; i < 5000; i++) {
    a.fillStyle = rnd() < 0.5 ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.04)";
    a.fillRect(rnd() * PW, rnd() * PH, 2 + rnd() * 3, 2 + rnd() * 3);
  }
  metal.g.fillStyle = "#000";
  metal.g.fillRect(0, 0, PW, PH);
  rough.g.fillStyle = "#c8c8c8";
  rough.g.fillRect(0, 0, PW, PH);

  // Everything gold is drawn three times: in gold on the art, white on metal, dark on rough.
  const foil = (draw: (g: G) => void) => {
    for (const [g, col] of [
      [a, GOLD],
      [metal.g, "#fff"],
      [rough.g, "#3a3a3a"],
    ] as const) {
      g.save();
      g.fillStyle = g.strokeStyle = col;
      g.lineCap = g.lineJoin = "round";
      draw(g);
      g.restore();
    }
  };
  foil((g) => {
    g.lineWidth = 5;
    g.beginPath();
    g.roundRect(34, 34, PW - 68, PH - 68, 26);
    g.stroke();
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(48, 48, PW - 96, PH - 96, 18);
    g.stroke();
    g.font = `900 64px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(t("passport.title"), PW / 2, 160, PW - 140);
    // Emblem: a globe in a ring of petals, a little plane circling it.
    const cx = PW / 2;
    const cy = 420;
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.ellipse(cx + Math.cos(ang) * 118, cy + Math.sin(ang) * 118, 26, 14, ang, 0, Math.PI * 2);
      g.fill();
    }
    g.lineWidth = 7;
    g.beginPath();
    g.arc(cx, cy, 86, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(cx, cy, 40, 86, 0, 0, Math.PI * 2);
    g.moveTo(cx, cy - 86);
    g.lineTo(cx, cy + 86);
    g.moveTo(cx - 86, cy);
    g.lineTo(cx + 86, cy);
    g.moveTo(cx - 74, cy - 42);
    g.lineTo(cx + 74, cy - 42);
    g.moveTo(cx - 74, cy + 42);
    g.lineTo(cx + 74, cy + 42);
    g.stroke();
    heart(g, cx + 128, cy - 132, 20);
    star(g, cx - 140, cy - 120, 16);
    star(g, cx + 150, cy + 110, 12);
    g.font = `900 92px ${FONT}`;
    g.fillText(heroName(), PW / 2, 650, PW - 140);
    // Chip symbol, like a real e-passport.
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(cx - 34, 728, 68, 44, 6);
    g.stroke();
    g.beginPath();
    g.arc(cx, 750, 11, 0, Math.PI * 2);
    g.stroke();
  });
  return { art: art.c, metal: metal.c, rough: rough.c };
}

/** Inside cover: pastel doodles of trips. */
export function drawInsideCover() {
  const { c, g } = canvas();
  g.fillStyle = "#cfe9f7";
  g.fillRect(0, 0, PW, PH);
  const rnd = seeded(31);
  const cols = ["#ffffff", "#ffd3dc", "#fff1b8", "#d6f5d0"];
  for (let i = 0; i < 46; i++) {
    const x = rnd() * PW;
    const y = rnd() * PH;
    g.fillStyle = cols[i % cols.length];
    g.globalAlpha = 0.9;
    const k = i % 4;
    if (k === 0) star(g, x, y, 10 + rnd() * 10, rnd() * 6);
    else if (k === 1) heart(g, x, y, 8 + rnd() * 8);
    else if (k === 2) cloud(g, x, y, 14 + rnd() * 10);
    else {
      g.beginPath();
      g.arc(x, y, 4 + rnd() * 5, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;
  // A dotted flight path with a little plane.
  g.strokeStyle = "#ffffff";
  g.lineWidth = 6;
  g.setLineDash([2, 16]);
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(60, 760);
  g.bezierCurveTo(160, 420, 460, 640, 520, 160);
  g.stroke();
  g.setLineDash([]);
  g.save();
  g.translate(520, 150);
  g.rotate(-1.35);
  g.fillStyle = "#ff8fa3";
  plane(g, 0, 0, 1.1);
  g.restore();
  return c;
}

// --- Paper ---

/** Cream paper with fine wavy security lines and a faint globe. */
function paper(g: G, page: number) {
  g.fillStyle = "#fdf7ea";
  g.fillRect(0, 0, PW, PH);
  const rnd = seeded(100 + page);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(150,120,90,${0.02 + rnd() * 0.03})`;
    g.fillRect(rnd() * PW, rnd() * PH, 1.5, 1.5);
  }
  g.lineWidth = 1.6;
  for (let k = 0; k < 26; k++) {
    g.strokeStyle = k % 2 ? "rgba(120,196,186,0.22)" : "rgba(240,150,170,0.18)";
    g.beginPath();
    for (let x = 0; x <= PW; x += 8) {
      const y = 20 + k * 33 + Math.sin(x / 38 + k * 0.7 + page) * 9 + Math.sin(x / 13 + k) * 2.5;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  // Watermark globe.
  g.strokeStyle = "rgba(200,170,140,0.16)";
  g.lineWidth = 5;
  const cx = PW / 2;
  const cy = PH * 0.47;
  g.beginPath();
  g.arc(cx, cy, 190, 0, Math.PI * 2);
  g.ellipse(cx, cy, 90, 190, 0, 0, Math.PI * 2);
  g.moveTo(cx - 190, cy);
  g.lineTo(cx + 190, cy);
  g.stroke();
  // Border.
  g.strokeStyle = "rgba(205,150,165,0.45)";
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(26, 26, PW - 52, PH - 52, 20);
  g.stroke();
}

function pageNumber(g: G, page: number) {
  g.fillStyle = "rgba(160,120,120,0.7)";
  g.font = `900 26px ${FONT}`;
  g.textBaseline = "middle";
  // Left pages (odd) number in the bottom-left, right pages in the bottom-right.
  g.textAlign = page % 2 ? "left" : "right";
  g.fillText(String(page), page % 2 ? 50 : PW - 50, PH - 50);
}

// --- ID page ---

/** Her ID page: photo, name, signature, a hologram sticker and a machine-readable line. */
export function drawIdPage(photo: HTMLCanvasElement) {
  const { c, g } = canvas();
  paper(g, 0);
  g.fillStyle = "#e0697f";
  g.font = `900 40px ${FONT}`;
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.fillText(t("passport.title"), 56, 84, PW - 200);
  g.save();
  g.translate(PW - 84, 84);
  g.rotate(-0.4);
  g.fillStyle = "#e0697f";
  plane(g, 0, 0, 0.55);
  g.restore();

  // Photo with a white border, slightly tilted like it was glued in.
  const px = 56;
  const py = 132;
  const pw = 270;
  const ph = 330;
  g.save();
  g.translate(px + pw / 2, py + ph / 2);
  g.rotate(-0.025);
  g.fillStyle = "rgba(90,60,50,0.18)";
  g.beginPath();
  g.roundRect(-pw / 2 - 8, -ph / 2 - 2, pw + 16, ph + 16, 14);
  g.fill();
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.roundRect(-pw / 2 - 10, -ph / 2 - 10, pw + 20, ph + 20, 14);
  g.fill();
  g.save();
  g.beginPath();
  g.roundRect(-pw / 2, -ph / 2, pw, ph, 8);
  g.clip();
  g.drawImage(photo, -pw / 2, -ph / 2, pw, ph);
  g.restore();
  g.restore();

  // Name.
  const fx = 356;
  g.fillStyle = "rgba(150,110,110,0.8)";
  g.font = `900 26px ${FONT}`;
  g.fillText(t("passport.name"), fx, 168);
  g.fillStyle = "#4a3b36";
  g.font = `900 92px ${FONT}`;
  g.fillText(heroName(), fx, 240, PW - 50 - fx);
  g.strokeStyle = "rgba(200,150,160,0.5)";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(fx, 296);
  g.lineTo(PW - 50, 296);
  g.stroke();

  // Hologram sticker.
  const hx = fx + 92;
  const hy = 392;
  const grd = g.createConicGradient(0.3, hx, hy);
  ["#ffb3c7", "#ffe08a", "#b8f0c8", "#a8dcff", "#d7b8ff", "#ffb3c7"].forEach((col, i, arr) =>
    grd.addColorStop(i / (arr.length - 1), col),
  );
  g.fillStyle = grd;
  g.beginPath();
  g.arc(hx, hy, 66, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.85)";
  star(g, hx, hy, 34);
  g.strokeStyle = "rgba(255,255,255,0.9)";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(hx, hy, 58, 0, Math.PI * 2);
  g.stroke();

  // Signature: her name in marker, written by hand.
  g.fillStyle = "rgba(150,110,110,0.8)";
  g.font = `900 26px ${FONT}`;
  g.fillText(t("passport.signature"), 56, 530);
  signature(g);

  // Machine-readable zone.
  g.fillStyle = "rgba(255,255,255,0.6)";
  g.fillRect(30, 700, PW - 60, 112);
  g.fillStyle = "#5b4a45";
  g.font = `bold 33px "Courier New", ui-monospace, monospace`;
  g.textAlign = "left";
  g.fillText(`P<${mrzName(heroName())}`.padEnd(23, "<").slice(0, 23), 48, 736);
  g.fillText("<<<<<<<<<<<<<<<<<<<<<<<", 48, 780);
  g.fillStyle = "#ff6f91";
  heart(g, PW - 70, 778, 12);
  return c;
}

/** Her name on the machine-readable line: Latin letters only, like a real passport (else just <<<). */
function mrzName(name: string) {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z]+/g, "<");
}

// --- Her signature ---

/** も as pen strokes in a 100×100 box (y down): the long hook, then the two crossbars. */
const MO: [number, number][][] = [
  [
    [46, 6],
    [43, 30],
    [40, 55],
    [41, 74],
    [48, 88],
    [62, 92],
    [76, 86],
    [83, 72],
  ],
  [
    [16, 30],
    [44, 29],
    [72, 26],
  ],
  [
    [12, 55],
    [40, 53],
    [68, 50],
  ],
];

/**
 * もも as a 7-year-old writes it with a marker: each stroke wobbles a little and thins as it goes,
 * the second も is bigger and sits higher, then a loopy underline and a heart. Seeded, so it's the
 * same signature every time.
 */
function signature(g: G) {
  const name = heroName();
  if (name !== "もも") return written(g, name);
  const rnd = seeded(12);
  const ink = "#e8466f";
  g.save();
  g.strokeStyle = g.fillStyle = ink;
  g.lineCap = g.lineJoin = "round";
  for (const gl of [
    { x: 132, y: 546, s: 1.15, rot: -0.12 },
    { x: 252, y: 540, s: 1.28, rot: 0.04 },
  ]) {
    const c = Math.cos(gl.rot);
    const sn = Math.sin(gl.rot);
    for (const stroke of MO) {
      const pts = stroke.map(([x, y]) => {
        const lx = (x + (rnd() - 0.5) * 6) * gl.s;
        const ly = (y + (rnd() - 0.5) * 6) * gl.s;
        return [gl.x + lx * c - ly * sn, gl.y + lx * sn + ly * c] as [number, number];
      });
      penStroke(g, pts, (t) => (8.5 - 1.5 * t) * gl.s);
    }
  }
  g.lineWidth = 4.5;
  g.beginPath();
  g.moveTo(128, 672);
  g.bezierCurveTo(236, 650, 346, 690, 416, 660);
  g.bezierCurveTo(456, 644, 456, 618, 434, 624);
  g.bezierCurveTo(414, 632, 428, 660, 466, 650);
  g.stroke();
  heart(g, 506, 610, 18);
  g.restore();
}

/**
 * Any other name, as she'd write it with a marker: big rounded letters, each a little tilted and
 * off the line, getting bigger as she goes, then the same loopy underline and heart.
 */
function written(g: G, name: string) {
  const rnd = seeded(12);
  const chars = [...name];
  const x0 = 120;
  const x1 = 480;
  const base = 640;
  g.save();
  g.fillStyle = g.strokeStyle = "#e8466f";
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  // Fit the name between the edges, but never bigger than a 7-year-old's letters.
  let size = 120;
  g.font = `600 ${size}px "Klee One", ${FONT}`;
  const w = g.measureText(name).width * 1.12;
  if (w > x1 - x0) size *= (x1 - x0) / w;
  let x = x0;
  chars.forEach((ch, i) => {
    const s = size * (1 + (i / Math.max(1, chars.length - 1)) * 0.12);
    g.font = `600 ${s}px "Klee One", ${FONT}`;
    g.save();
    g.translate(x, base - (rnd() - 0.3) * s * 0.12 - i * 2);
    g.rotate((rnd() - 0.5) * 0.22);
    g.fillText(ch, 0, 0);
    g.restore();
    x += g.measureText(ch).width * 1.04;
  });
  g.lineCap = "round";
  g.lineWidth = 4.5;
  const end = Math.min(x + 20, 470);
  g.beginPath();
  g.moveTo(x0 + 4, 672);
  g.bezierCurveTo(x0 + 110, 650, end - 70, 690, end, 660);
  g.stroke();
  heart(g, Math.min(end + 40, 520), 610, 18);
  g.restore();
}

/** A smooth stroke through `pts` (Catmull-Rom) whose width follows `width(t)`, t from 0 to 1 along it. */
function penStroke(g: G, pts: [number, number][], width: (t: number) => number) {
  const n = pts.length;
  let px = pts[0][0];
  let py = pts[0][1];
  for (let i = 0; i < n - 1; i++) {
    const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(n - 1, i + 2)]];
    for (let k = 1; k <= 10; k++) {
      const t = k / 10;
      const t2 = t * t;
      const t3 = t2 * t;
      const cr = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      const x = cr(p0[0], p1[0], p2[0], p3[0]);
      const y = cr(p0[1], p1[1], p2[1], p3[1]);
      g.lineWidth = width((i + t) / (n - 1));
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(x, y);
      g.stroke();
      px = x;
      py = y;
    }
  }
}

// --- Stamp pages ---

/**
 * A stamp page. `stamp` = the stamp on it (null = none yet); `slot` = whether this page has a place
 * for a stamp at all (a dashed outline shows where the next one goes).
 */
export function drawStampPage(page: number, stamp: StampDef | null, slot: boolean) {
  const { c, g } = canvas();
  paper(g, page);
  pageNumber(g, page);
  if (stamp) drawStampOn(g, stamp);
  else if (slot) {
    const r = (SLOT.size * PW) / 2 - 6;
    g.strokeStyle = "rgba(190,150,150,0.55)";
    g.lineWidth = 6;
    g.setLineDash([4, 18]);
    g.lineCap = "round";
    g.beginPath();
    g.arc(SLOT.u * PW, SLOT.v * PH, r, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = "rgba(190,150,150,0.35)";
    star(g, SLOT.u * PW, SLOT.v * PH, 34);
  }
  return c;
}

/** Press a stamp into a page canvas (multiplied, so it soaks into the paper). */
export function drawStampOn(g: G, d: StampDef) {
  const p = stampPlacement(d.id);
  const size = SLOT.size * PW;
  g.save();
  g.translate((SLOT.u + p.dx) * PW, (SLOT.v + p.dy) * PH);
  g.rotate(p.rot);
  g.globalAlpha = 0.9;
  g.globalCompositeOperation = "multiply";
  g.drawImage(stampArt(d), -size / 2, -size / 2, size, size);
  g.restore();
}

// --- Photo ---

const portraits = new Map<string, HTMLCanvasElement>();

/**
 * A passport photo of her avatar in what she is wearing now, rendered with the game's renderer
 * (once per outfit) and read back into a canvas so it can be drawn onto the page.
 */
export function renderPortrait(renderer: THREE.WebGLRenderer, outfit: Outfit): HTMLCanvasElement {
  const done = portraits.get(outfit.id);
  if (done) return done;
  const W = 432;
  const H = 528;
  const cam = new THREE.PerspectiveCamera(26, W / H, 0.1, 10);
  cam.position.set(0.32, 0.86, 1.9);
  cam.lookAt(0, 0.78, 0);
  // A little head tilt: cheese!
  const raw = studioShot(renderer, DEFAULT_AVATAR, outfit, cam, W, H, (av) => av.head.rotation.set(0.04, 0.12, -0.08));
  // Soft blue backdrop, like a photo booth.
  const out = canvas(W, H);
  const bg = out.g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#d9f0fb");
  bg.addColorStop(1, "#a9d8f0");
  out.g.fillStyle = bg;
  out.g.fillRect(0, 0, W, H);
  out.g.fillStyle = "rgba(255,255,255,0.5)";
  out.g.beginPath();
  out.g.arc(W * 0.5, H * 0.42, W * 0.42, 0, Math.PI * 2);
  out.g.fill();
  out.g.drawImage(raw, 0, 0);
  portraits.set(outfit.id, out.c);
  return out.c;
}

// --- Little drawings ---

function star(g: G, x: number, y: number, r: number, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

function heart(g: G, x: number, y: number, r: number) {
  g.beginPath();
  g.moveTo(x, y + r);
  g.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.4, x, y - r * 0.5);
  g.bezierCurveTo(x + r * 0.7, y - r * 1.4, x + r * 1.6, y - r * 0.2, x, y + r);
  g.fill();
}

function cloud(g: G, x: number, y: number, r: number) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.arc(x + r, y + r * 0.2, r * 0.8, 0, Math.PI * 2);
  g.arc(x - r, y + r * 0.25, r * 0.7, 0, Math.PI * 2);
  g.fill();
}

/** A little plane pointing right (+x). */
function plane(g: G, x: number, y: number, s: number) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.beginPath();
  g.roundRect(-40, -8, 84, 16, 8);
  g.fill();
  g.beginPath();
  g.moveTo(12, 0);
  g.lineTo(-10, 36);
  g.lineTo(-22, 36);
  g.lineTo(-8, 0);
  g.lineTo(-22, -36);
  g.lineTo(-10, -36);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(-30, 0);
  g.lineTo(-42, 16);
  g.lineTo(-48, 16);
  g.lineTo(-42, 0);
  g.lineTo(-48, -16);
  g.lineTo(-42, -16);
  g.closePath();
  g.fill();
  g.restore();
}
