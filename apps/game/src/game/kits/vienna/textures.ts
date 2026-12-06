import * as THREE from "three";
import { grime } from "../../../engine/kit";
import { C } from "./palette";
import { seeded } from "../../../engine/kit";

/**
 * Canvas textures for the few Vienna surfaces whose pattern is the whole point: the fan-laid
 * granite setts, the cathedral's zigzag tiles, concert bills on the poster column and enamel signs.
 * One gesture each, drawn once and shared; everything else in the kit is flat color.
 */

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
}

function tex(c: HTMLCanvasElement, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
function texMat(key: string, make: () => THREE.Texture, rough: number, grimeK: number) {
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: make(), roughness: rough, metalness: 0 });
    grime(m, grimeK);
    mats.set(key, m);
  }
  return m;
}

/** Meters of ground one repeat of the setts texture covers. */
export const SETTS_TILE = 2;

/**
 * Fan-laid granite setts (Bogenpflaster): rows of overlapping arcs of small stones, two meters per
 * repeat, so a street gets the pattern from one plane instead of thousands of stones.
 */
function settsTexture() {
  const S = 512;
  const { c, g } = canvas(S, S);
  const rnd = seeded(11);
  g.fillStyle = "#6e665f";
  g.fillRect(0, 0, S, S);
  const greys = [C.setts, C.settsLight, C.settsDark, "#a69d93", "#8c837b"];
  const W = S / 2; // 1 m fans
  const HS = S / 4; // 0.5 m between rows
  const R = W * 0.72;
  const band = W * 0.085;
  for (let j = -1; j <= 4 + 2; j++) {
    for (let i = -1; i <= 2; i++) {
      const cx = i * W + (j % 2 ? W / 2 : 0);
      const cy = j * HS;
      for (let r = R; r > band; r -= band) {
        const n = Math.max(2, Math.round((Math.PI * r) / (band * 1.15)));
        for (let k = 0; k < n; k++) {
          const a0 = Math.PI + (Math.PI * k) / n;
          const a1 = Math.PI + (Math.PI * (k + 1)) / n;
          const col = greys[Math.floor(rnd() * greys.length)];
          for (const ox of [-S, 0, S]) {
            g.beginPath();
            g.arc(cx + ox, cy, r, a0, a1);
            g.arc(cx + ox, cy, r - band, a1, a0, true);
            g.closePath();
            g.fillStyle = col;
            g.fill();
            g.strokeStyle = "#5f5852";
            g.lineWidth = 2.2;
            g.stroke();
          }
        }
      }
    }
  }
  return tex(c, true);
}

/** Granite setts material (texture repeats every `SETTS_TILE` meters of a plane's UVs × repeat). */
export function settsMat() {
  return texMat("setts", settsTexture, 0.95, 1.4);
}

/** A flat `w` × `d` patch of fan-laid setts, top at y = 0 (one plane, 2 triangles). */
export function settsGround(w: number, d: number) {
  const geom = new THREE.PlaneGeometry(w, d);
  geom.rotateX(-Math.PI / 2);
  const uv = geom.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / SETTS_TILE, (uv.getY(i) * d) / SETTS_TILE);
  const m = new THREE.Mesh(geom, settsMat());
  m.receiveShadow = true;
  return m;
}

/** Meters of roof one repeat of the zigzag tiles covers (both ways). */
export const TILE_REPEAT = 6;

/** Stephansdom's glazed tiles: bold zigzag bands in green, yellow, white and near-black. */
function zigzagTexture() {
  const S = 512;
  const { c, g } = canvas(S, S);
  const bands = [
    C.tileDark,
    C.tileGreen,
    C.tileWhite,
    C.tileYellow,
    C.tileGreen,
    C.tileDark,
    C.tileYellow,
    C.tileWhite,
  ];
  const bh = S / bands.length;
  const period = S / 4;
  const amp = bh * 0.9;
  g.fillStyle = C.tileYellow;
  g.fillRect(0, 0, S, S);
  for (let b = -1; b <= bands.length; b++) {
    const y = b * bh;
    g.beginPath();
    g.moveTo(-period, y);
    for (let x = -period; x <= S + period; x += period / 2)
      g.lineTo(x, y + (Math.round(x / (period / 2)) % 2 ? amp : 0));
    for (let x = S + period; x >= -period; x -= period / 2)
      g.lineTo(x, y + bh + (Math.round(x / (period / 2)) % 2 ? amp : 0));
    g.closePath();
    g.fillStyle = bands[(b + bands.length) % bands.length];
    g.fill();
  }
  // Rows of tile edges, faint, so it reads as tiles and not paint.
  g.strokeStyle = "rgba(30, 30, 25, 0.16)";
  g.lineWidth = 2;
  for (let y = 0; y < S; y += 16) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(S, y);
    g.stroke();
  }
  return tex(c, true);
}

export function zigzagMat() {
  return texMat("zigzag", zigzagTexture, 0.5, 0.6);
}

/**
 * Concert bills around a poster column: five posters with no words, just big shapes (a violin,
 * notes, a lady in profile, stars), and torn paper between them. Wraps seamlessly around.
 */
function posterTexture() {
  const W = 1024;
  const H = 512;
  const { c, g } = canvas(W, H);
  g.fillStyle = "#e9dfc6";
  g.fillRect(0, 0, W, H);
  const pw = W / 5;
  const posters = [
    { bg: "#efe2c2", fg: C.timberDark, motif: "violin" },
    { bg: C.oxblood, fg: "#f3e3b8", motif: "notes" },
    { bg: C.ochre, fg: "#3a2a20", motif: "lady" },
    { bg: C.enamel, fg: "#f6efd9", motif: "stars" },
    { bg: C.kioskGreen, fg: "#f2d68a", motif: "notes2" },
  ];
  posters.forEach((p, i) => {
    const x0 = i * pw + 12;
    const y0 = 40;
    const w = pw - 24;
    const h = H - 80;
    g.fillStyle = p.bg;
    g.fillRect(x0, y0, w, h);
    g.fillStyle = p.fg;
    g.strokeStyle = p.fg;
    const cx = x0 + w / 2;
    if (p.motif === "violin") {
      g.beginPath();
      g.ellipse(cx, y0 + h * 0.62, w * 0.24, h * 0.13, 0, 0, Math.PI * 2);
      g.ellipse(cx, y0 + h * 0.44, w * 0.18, h * 0.1, 0, 0, Math.PI * 2);
      g.fill();
      g.fillRect(cx - 5, y0 + h * 0.12, 10, h * 0.32);
      g.beginPath();
      g.arc(cx, y0 + h * 0.11, 12, 0, Math.PI * 2);
      g.fill();
    } else if (p.motif === "lady") {
      g.beginPath();
      g.arc(cx, y0 + h * 0.4, w * 0.22, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#f3e6cf";
      g.beginPath();
      g.ellipse(cx + 8, y0 + h * 0.43, w * 0.12, w * 0.16, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = p.fg;
      g.beginPath();
      g.ellipse(cx, y0 + h * 0.78, w * 0.3, h * 0.12, 0, Math.PI, Math.PI * 2);
      g.fill();
    } else if (p.motif === "stars") {
      for (let k = 0; k < 7; k++) {
        const sx = x0 + 30 + ((k * 53) % (w - 60));
        const sy = y0 + 50 + k * 50;
        g.beginPath();
        for (let q = 0; q < 10; q++) {
          const a = (q * Math.PI) / 5 - Math.PI / 2;
          const rr = q % 2 ? 9 : 22;
          g.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
        }
        g.fill();
      }
    } else {
      g.font = `900 ${p.motif === "notes" ? 150 : 120}px serif`;
      g.textAlign = "center";
      g.fillText(p.motif === "notes" ? "♪" : "♫", cx, y0 + h * 0.58);
    }
    // Lines that look like words without being any.
    g.fillStyle = p.fg;
    for (let k = 0; k < 3; k++) g.fillRect(x0 + 20, y0 + h - 70 + k * 18, w * (0.8 - k * 0.2), 8);
  });
  return tex(c);
}

export function posterMat() {
  return texMat("posters", posterTexture, 0.9, 0.9);
}

/** A dark-blue enamel street sign with a white rim and notched corners, district number first. */
export function signMat(text: string) {
  return texMat(
    `sign|${text}`,
    () => {
      const { c, g } = canvas(512, 176);
      g.fillStyle = C.enamel;
      g.fillRect(0, 0, 512, 176);
      g.strokeStyle = "#f4f1ea";
      g.lineWidth = 9;
      const m = 18;
      const n = 22;
      g.beginPath();
      g.moveTo(m + n, m);
      g.lineTo(512 - m - n, m);
      g.arc(512 - m, m, n, Math.PI, Math.PI / 2, true);
      g.lineTo(512 - m, 176 - m - n);
      g.arc(512 - m, 176 - m, n, -Math.PI / 2, Math.PI, true);
      g.lineTo(m + n, 176 - m);
      g.arc(m, 176 - m, n, 0, -Math.PI / 2, true);
      g.lineTo(m, m + n);
      g.arc(m, m, n, Math.PI / 2, 0, true);
      g.stroke();
      g.fillStyle = "#f4f1ea";
      g.textAlign = "center";
      g.textBaseline = "middle";
      let size = 84;
      g.font = `700 ${size}px "Helvetica Neue", Arial, sans-serif`;
      while (g.measureText(text).width > 430 && size > 30)
        g.font = `700 ${(size -= 4)}px "Helvetica Neue", Arial, sans-serif`;
      g.fillText(text, 256, 92);
      return tex(c);
    },
    0.3,
    0.2,
  );
}

/** The café's sign: a gold coffee cup with steam on dark timber, framed in gold. */
export function cafeSignMat() {
  return texMat(
    "cafeSign",
    () => {
      const { c, g } = canvas(256, 128);
      g.fillStyle = C.timberDark;
      g.fillRect(0, 0, 256, 128);
      g.strokeStyle = C.brass;
      g.fillStyle = C.brass;
      g.lineWidth = 5;
      g.strokeRect(8, 8, 240, 112);
      // Cup, saucer, handle, steam.
      g.beginPath();
      g.moveTo(92, 52);
      g.lineTo(164, 52);
      g.quadraticCurveTo(160, 96, 128, 96);
      g.quadraticCurveTo(96, 96, 92, 52);
      g.fill();
      g.beginPath();
      g.ellipse(128, 100, 48, 7, 0, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 6;
      g.beginPath();
      g.arc(168, 66, 10, -Math.PI / 2, Math.PI / 2);
      g.stroke();
      g.lineWidth = 4;
      for (const x of [112, 128, 144]) {
        g.beginPath();
        g.moveTo(x, 44);
        g.bezierCurveTo(x - 8, 36, x + 8, 28, x, 18);
        g.stroke();
      }
      return tex(c);
    },
    0.5,
    0.3,
  );
}

/** The Würstelstand's fascia: a sausage with a squiggle of mustard on cream, no words. */
export function wurstSignMat() {
  return texMat(
    "wurstSign",
    () => {
      const { c, g } = canvas(256, 64);
      g.fillStyle = "#f1e4c4";
      g.fillRect(0, 0, 256, 64);
      g.fillStyle = "#b0533a";
      g.beginPath();
      g.ellipse(128, 32, 70, 14, -0.06, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#e8b832";
      g.lineWidth = 5;
      g.beginPath();
      for (let x = 70; x <= 186; x += 4) g.lineTo(x, 30 + Math.sin(x / 6) * 5);
      g.stroke();
      return tex(c);
    },
    0.6,
    0.4,
  );
}

/** White line number on a black destination blind (the tram's "1"). */
export function routeMat(text: string) {
  return texMat(
    `route|${text}`,
    () => {
      const { c, g } = canvas(128, 128);
      g.fillStyle = "#1d1c1b";
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = "#f6f2ea";
      g.font = `800 96px "Helvetica Neue", Arial, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, 64, 70);
      return tex(c);
    },
    0.4,
    0,
  );
}
