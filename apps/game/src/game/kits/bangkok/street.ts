import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { geo, glows, m4, mat, part, seeded } from "../../../engine/kit";
import { C, M } from "./palette";
import { Repeats, blob, bowl, leafGeo, lowCyl, ring, sagCable, sideProfile, withRepeats, yx } from "./shapes";
import { scooter } from "./vehicles";
import { solid } from "../../../engine/solids";

/** Street props of the Bangkok kit. Each faces +z and stands on y = 0. */

const white = () => mat("#ffffff", { rough: 0.5 });

/** A tin roof on four thin posts over a cart (`w` × `d`, top at `h`). */
function cartRoof(g: THREE.Group, w: number, d: number, h: number, z = 0) {
  for (const [x, zz] of [
    [w / 2 - 0.05, d / 2 - 0.05],
    [-w / 2 + 0.05, d / 2 - 0.05],
    [w / 2 - 0.05, -d / 2 + 0.05],
    [-w / 2 + 0.05, -d / 2 + 0.05],
  ])
    part(g, geo.box(0.04, h - 0.95, 0.04), M.steel(), x * 0.9, (h + 0.95) / 2, z + zz * 0.8);
  part(g, geo.box(w + 0.25, 0.05, d + 0.3), M.tin(), 0, h, z, { rx: 0.08 });
  part(g, lowCyl(0.06, 0.06, 0.1, 6), M.lamp(), 0, h - 0.1, z, { shadow: false });
}

/**
 * Stainless wok cart: a steel cabinet on two spoked wheels, a glass case, a wok on its burner, pots,
 * a row of condiment bottles, a blue bucket and a small tin roof. 1.7 m long, roof at 2.15 m.
 */
export function wokCart(rep?: Repeats) {
  const g = new THREE.Group();
  const steel = M.steel();
  part(g, geo.box(1.6, 0.72, 0.7), steel, 0, 0.56, 0);
  part(g, geo.box(1.72, 0.04, 0.8), steel, 0, 0.94, 0);
  part(g, geo.box(1.5, 0.05, 0.02), M.darkSteel(), 0, 0.72, 0.36, { shadow: false });
  // Glass case on the left, wok on the right.
  part(
    g,
    geo.box(0.7, 0.42, 0.5),
    glows(mat("#c8dde0", { rough: 0.15, emissive: "#fff2d0", emissiveIntensity: 0.05 }), 0.8),
    -0.42,
    1.17,
    -0.05,
  );
  part(g, geo.box(0.74, 0.03, 0.54), steel, -0.42, 1.39, -0.05);
  for (const [x, c] of [
    [-0.6, C.leafLight],
    [-0.42, C.marigold],
    [-0.24, C.signPink],
  ] as const)
    part(g, geo.box(0.14, 0.1, 0.3), mat(c), x, 1.02, -0.05, { shadow: false });
  part(g, lowCyl(0.14, 0.12, 0.12, 8), M.darkSteel(), 0.42, 1.02, 0.05);
  part(g, bowl(0.26, 8), M.darkSteel(), 0.42, 1.3, 0.05, { rx: 0 });
  part(g, lowCyl(0.12, 0.12, 0.22, 8), steel, 0.75, 1.07, -0.25);
  // Condiment bottles along the back edge (instanced, colored per bottle).
  withRepeats(g, rep, (r) => {
    const cols = [C.btsRed, C.teakDark, C.tukYellow, C.leaf, C.btsRed, C.marigold];
    cols.forEach((c, i) =>
      r.add("bottle", () => lowCyl(0.03, 0.035, 0.22, 6), white, m4(-0.1 + i * 0.09, 1.07, -0.3), c),
    );
  });
  // Wheels on one axle, legs at the other end.
  for (const s of [-1, 1]) {
    part(g, ring(0.3, 0.025, 12), M.darkSteel(), -0.55, 0.3, s * 0.42, { shadow: true });
    part(g, geo.box(0.02, 0.56, 0.02), M.darkSteel(), -0.55, 0.3, s * 0.42, { shadow: false });
    part(g, geo.box(0.04, 0.2, 0.04), steel, 0.7, 0.1, s * 0.28);
  }
  part(g, lowCyl(0.04, 0.04, 0.9, 5), steel, -0.55, 0.3, 0, { rx: Math.PI / 2 });
  part(g, lowCyl(0.16, 0.13, 0.3, 8), M.plastic(C.potBlue), 1.05, 0.15, 0.15);
  cartRoof(g, 1.7, 0.8, 2.15);
  // A plastic bag of greens hanging from the roof.
  part(g, blob(0.1), mat("#e6efe3", { rough: 0.6 }), -0.95, 1.7, 0.4, { sy: 1.4 });
  // Cabinet, wheels and bucket; the roof is overhead.
  solid(g, 0.17, 0.6, 0, 2.1, 1.2, 0.95);
  return g;
}

/** One skewer: a stick with three chunks of grilled pork (instanced along the grill). */
function skewerGeo() {
  const parts = [new THREE.BoxGeometry(0.012, 0.012, 0.42)];
  for (const z of [-0.08, 0, 0.08]) parts.push(new THREE.BoxGeometry(0.05, 0.04, 0.06).translate(0, 0.005, z));
  const m = mergeGeometries(parts.map((p) => (p.deleteAttribute("uv"), p)))!;
  return m;
}

/**
 * Charcoal grill cart: a dark steel trough on a trolley, glowing coals, a grate and a row of
 * skewers. 1.3 m long, grill at hip height for an adult.
 */
export function grillCart(rep?: Repeats) {
  const g = new THREE.Group();
  const dark = M.darkSteel();
  part(g, geo.box(1.3, 0.22, 0.48), dark, 0, 0.8, 0);
  part(g, geo.box(1.22, 0.04, 0.4), M.ember(), 0, 0.86, 0, { shadow: false });
  for (let i = 0; i < 6; i++)
    part(g, geo.box(0.015, 0.015, 0.46), M.steel(), -0.55 + i * 0.22, 0.93, 0, { shadow: false });
  withRepeats(g, rep, (r) => {
    for (let i = 0; i < 9; i++)
      r.add(
        "skewer",
        skewerGeo,
        white,
        m4(-0.52 + i * 0.13, 0.95, 0.04 * ((i % 2) * 2 - 1)),
        i % 3 ? "#a8582c" : "#8a4422",
      );
  });
  // Trolley: legs, a shelf with a pink basket, two small wheels.
  for (const [x, z] of [
    [0.6, 0.2],
    [-0.6, 0.2],
    [0.6, -0.2],
    [-0.6, -0.2],
  ])
    part(g, geo.box(0.04, 0.7, 0.04), M.steel(), x, 0.35, z);
  part(g, geo.box(1.22, 0.03, 0.44), M.steel(), 0, 0.3, 0);
  part(g, geo.box(0.42, 0.22, 0.3), M.plastic(C.stoolPink), -0.3, 0.42, 0);
  part(g, geo.box(0.36, 0.06, 0.26), M.plastic("#eaeae4"), 0.32, 0.36, 0);
  for (const s of [-1, 1]) part(g, lowCyl(0.09, 0.09, 0.05, 8), M.tire(), 0.6, 0.09, s * 0.25, { rx: Math.PI / 2 });
  solid(g, 0, 0.5, 0, 1.35, 1.0, 0.55);
  return g;
}

/** Low plastic stool (36 triangles), 0.45 m high. */
export function stoolGeo() {
  const top = new THREE.CylinderGeometry(0.17, 0.17, 0.04, 6).translate(0, 0.43, 0);
  const body = new THREE.CylinderGeometry(0.13, 0.18, 0.41, 6, 1, true).translate(0, 0.205, 0);
  const m = mergeGeometries([top, body])!;
  m.deleteAttribute("uv");
  return m;
}

/**
 * A street-food corner: low pink stools around a folding steel table, and a stack of stools.
 * Stools are instanced, so many corners cost one draw call.
 */
export function stools(rep?: Repeats, color: string = C.stoolPink) {
  const g = new THREE.Group();
  part(g, geo.box(0.9, 0.03, 0.62), M.steel(), 0, 0.62, 0);
  for (const [x, z] of [
    [0.4, 0.26],
    [-0.4, 0.26],
    [0.4, -0.26],
    [-0.4, -0.26],
  ])
    part(g, geo.box(0.025, 0.62, 0.025), M.steel(), x, 0.31, z, { shadow: false });
  withRepeats(g, rep, (r) => {
    const add = (x: number, y: number, z: number, ry = 0) =>
      r.add("stool", stoolGeo, () => M.plastic("#ffffff"), m4(x, y, z, ry), color);
    for (const [x, z] of [
      [0.75, 0.05],
      [-0.75, -0.05],
      [0.2, 0.6],
      [-0.25, -0.62],
      [0.3, -0.65],
    ])
      add(x, 0, z);
    for (let i = 0; i < 5; i++) add(1.45, i * 0.07, -0.6);
  });
  // The table, each stool (taller than a step) and the stack.
  solid(g, 0, 0.33, 0, 0.95, 0.66, 0.66);
  for (const [x, z] of [
    [0.75, 0.05],
    [-0.75, -0.05],
    [0.2, 0.6],
    [-0.25, -0.62],
    [0.3, -0.65],
  ])
    solid(g, x, 0.23, z, 0.34, 0.46, 0.34);
  solid(g, 1.45, 0.38, -0.6, 0.36, 0.76, 0.36);
  return g;
}

/**
 * Concrete utility pole with two cross-arms, junction boxes and a few sagging black cables that run
 * off toward the next poles (±`span` along x), plus one coil: the cable tangle in one gesture.
 * Use `sagCable` to string cables between poles in a level.
 */
export function utilityPole(span = 4.5) {
  const g = new THREE.Group();
  const H = 8.5;
  part(g, lowCyl(0.1, 0.17, H, 4), M.concrete(), 0, H / 2, 0, { ry: Math.PI / 4 });
  part(g, geo.box(1.5, 0.1, 0.1), M.concrete(), 0, H - 0.6, 0);
  part(g, geo.box(1.1, 0.1, 0.1), M.concrete(), 0, H - 1.4, 0);
  part(g, geo.box(0.36, 0.5, 0.2), mat("#b8b6ac", { rough: 0.6 }), 0, 3.4, 0.2);
  part(g, geo.box(0.3, 0.36, 0.18), mat("#a9aaa2", { rough: 0.6 }), -0.2, 4.4, 0.16);
  const cable = M.cable();
  const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
  const runs: [THREE.Vector3, THREE.Vector3, number][] = [
    [v(0.7, H - 0.55), v(span, H - 0.8), 0.5],
    [v(-0.7, H - 0.55), v(-span, H - 0.7), 0.6],
    [v(0.5, H - 1.35), v(span, H - 1.6, 0.3), 0.8],
    [v(-0.5, H - 1.35), v(-span, H - 1.5, -0.2), 0.9],
    [v(0.1, H - 1.45), v(-span, H - 2.1, 0.4), 1.2],
  ];
  for (const [a, b, d] of runs) part(g, sagCable(a, b, d, 0.035, 6), cable, 0, 0, 0, { shadow: false });
  // Drop to the junction box, and a loose coil.
  part(g, sagCable(v(0.1, H - 1.4, 0.12), v(0.05, 3.65, 0.25), 0.1, 0.03, 3), cable, 0, 0, 0, { shadow: false });
  part(g, ring(0.3, 0.035, 6), cable, 0.18, 5.6, 0.12, { ry: 0.4, shadow: false });
  solid(g, 0, H / 2, 0, 0.34, H, 0.34);
  return g;
}

/** Thai-looking glyphs drawn with thick round strokes: head loops, stems, arches. Not real words. */
function drawGlyphs(c: CanvasRenderingContext2D, x0: number, cy: number, h: number, n: number, rnd: () => number) {
  const w = h * 0.62;
  c.lineWidth = h * 0.2;
  c.lineCap = "round";
  c.lineJoin = "round";
  const top = cy - h / 2;
  const bot = cy + h / 2;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * w * 1.18;
    const r = h * 0.15;
    const kind = Math.floor(rnd() * 4);
    c.beginPath();
    if (kind === 0) {
      // ก-like: stem up, arch over, down the right side.
      c.moveTo(x, bot);
      c.lineTo(x, top + w / 2);
      c.arc(x + w / 2, top + w / 2, w / 2, Math.PI, 0);
      c.lineTo(x + w, bot);
    } else if (kind === 1) {
      // บ-like: head loop, down, along the bottom, up the right.
      c.arc(x + r, top + r, r, 0, Math.PI * 2);
      c.moveTo(x, top + r);
      c.lineTo(x, bot);
      c.lineTo(x + w, bot);
      c.lineTo(x + w, top - (rnd() < 0.3 ? h * 0.3 : 0));
    } else if (kind === 2) {
      // ร/ว-like: a loop at the bottom and a curl.
      c.arc(x + r, bot - r, r, 0, Math.PI * 2);
      c.moveTo(x + r * 2, bot - r);
      c.quadraticCurveTo(x + w, bot - h * 0.4, x + w * 0.5, top + h * 0.15);
      c.lineTo(x + w, top);
    } else {
      // อ-like: a round body with a head loop.
      c.arc(x + w / 2, cy, w / 2, Math.PI * 0.85, Math.PI * 2.75);
      c.moveTo(x + r * 2.2, cy - h * 0.05);
      c.arc(x + r * 1.2, cy - h * 0.05, r, 0, Math.PI * 2);
    }
    c.stroke();
    if (rnd() < 0.3) {
      // A tone mark above.
      c.beginPath();
      c.moveTo(x + w * 0.5, top - h * 0.28);
      c.lineTo(x + w * 0.7, top - h * 0.4);
      c.stroke();
    }
  }
}

const signMats = new Map<string, THREE.MeshStandardMaterial>();
/** A lit sign face: a colored panel with a border and a line of Thai-looking glyphs (canvas texture). */
export function signFace(bg: string, fg: string, seed: number, aspect: number, glyphs = 4) {
  const key = `${bg}|${fg}|${seed}|${aspect.toFixed(2)}|${glyphs}`;
  let m = signMats.get(key);
  if (m) return m;
  const H = 128;
  const W = Math.round(H * aspect);
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d")!;
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  c.strokeStyle = fg;
  c.lineWidth = 6;
  c.strokeRect(8, 8, W - 16, H - 16);
  const rnd = seeded(seed);
  const vertical = aspect < 1;
  const gh = vertical ? W * 0.5 : H * 0.5;
  if (vertical) {
    const step = (H - 30) / glyphs;
    for (let i = 0; i < glyphs; i++) drawGlyphs(c, W / 2 - gh * 0.31, 15 + step * (i + 0.5), gh, 1, rnd);
  } else {
    const n = Math.max(1, Math.min(glyphs, Math.floor((W - 40) / (gh * 0.62 * 1.18))));
    const span = n * gh * 0.62 * 1.18 - gh * 0.62 * 0.18;
    drawGlyphs(c, (W - span) / 2, H / 2 + gh * 0.08, gh, n, rnd);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  m = new THREE.MeshStandardMaterial({
    map: t,
    emissive: "#ffffff",
    emissiveMap: t,
    emissiveIntensity: 0.22,
    roughness: 0.4,
  });
  glows(m, 0.9);
  signMats.set(key, m);
  return m;
}

/** One lightbox: a dark frame with a lit face on both sides. `w` × `h`, centered on its middle. */
export function lightbox(w: number, h: number, bg: string, fg: string, seed: number, glyphs = 4) {
  const g = new THREE.Group();
  part(g, geo.box(w, h, 0.16), M.darkSteel(), 0, 0, 0);
  const face = signFace(bg, fg, seed, w / h, glyphs);
  const plane = new THREE.PlaneGeometry(w - 0.06, h - 0.06);
  part(g, plane, face, 0, 0, 0.081, { shadow: false });
  part(g, plane, face, 0, 0, -0.081, { ry: Math.PI, shadow: false });
  return g;
}

/**
 * Shop lightbox signs at three heights: two stacked white-and-yellow boxes on a post, and a pink
 * vertical sign hanging off a wall bracket (the bracket here on its own short post).
 */
export function lightboxSigns() {
  const g = new THREE.Group();
  part(g, lowCyl(0.05, 0.05, 2.6, 6), M.darkSteel(), -0.6, 1.3, 0);
  const a = lightbox(1.2, 0.6, "#fff6e2", C.btsRed, 3, 4);
  a.position.set(-0.6, 2.25, 0.12);
  g.add(a);
  const b = lightbox(1.0, 0.5, "#ffe9a6", C.btsBlue, 8, 3);
  b.position.set(-0.6, 1.55, 0.12);
  g.add(b);
  // Wall-bracket sign: arm out from a post, a tall pink box turned edge-on to the street.
  part(g, geo.box(0.22, 3.6, 0.22), M.concrete(), 0.9, 1.8, -0.2);
  part(g, geo.box(0.05, 0.05, 0.9), M.darkSteel(), 0.9, 3.25, 0.25);
  const c = lightbox(0.55, 1.6, C.signPink, "#ffffff", 5, 3);
  c.rotation.y = Math.PI / 2;
  c.position.set(0.9, 2.4, 0.45);
  g.add(c);
  solid(g, -0.6, 1.3, 0, 0.14, 2.6, 0.14);
  solid(g, -0.6, 1.92, 0.1, 1.2, 1.3, 0.24);
  solid(g, 0.9, 1.8, -0.2, 0.22, 3.6, 0.22);
  solid(g, 0.9, 2.4, 0.45, 0.16, 1.6, 0.55);
  return g;
}

/**
 * Spirit house (ศาลพระภูมิ) on a white post: a gold shrine with crossed gables, horns and a spire,
 * marigold garlands hanging from the tray, and a few offerings.
 */
const bead = new THREE.OctahedronGeometry(0.055, 0);

export function spiritHouse(rep?: Repeats) {
  const g = new THREE.Group();
  const gold = grimeless(mat(C.gold, { rough: 0.35 }));
  const red = mat("#b8322a", { rough: 0.6 });
  part(g, geo.box(0.7, 0.18, 0.7), M.trim(), 0, 0.09, 0);
  part(g, geo.box(0.26, 1.15, 0.26), mat("#f1ebdd", { rough: 0.8 }), 0, 0.75, 0);
  part(g, geo.box(0.95, 0.07, 0.95), gold, 0, 1.36, 0);
  // House body and a red doorway.
  part(g, geo.box(0.46, 0.4, 0.4), mat("#f4e4b8", { rough: 0.6 }), 0, 1.65, 0);
  part(g, geo.box(0.16, 0.26, 0.02), red, 0, 1.6, 0.21, { shadow: false });
  for (const x of [0.27, -0.27]) part(g, geo.box(0.04, 0.44, 0.04), gold, x, 1.67, 0.24);
  // Two crossed gables, then a smaller tier, a spire and horns at the gable tips.
  const gable = (w: number, d: number, h: number) =>
    sideProfile(
      [
        [-d / 2, 0],
        [d / 2, 0],
        [0, h],
      ],
      w,
    );
  part(g, gable(0.66, 0.62, 0.3), red, 0, 1.87, 0);
  part(g, gable(0.66, 0.62, 0.3), red, 0, 1.87, 0, { ry: Math.PI / 2 });
  part(g, gable(0.42, 0.4, 0.22), gold, 0, 2.07, 0);
  part(g, gable(0.42, 0.4, 0.22), gold, 0, 2.07, 0, { ry: Math.PI / 2 });
  part(g, lowCyl(0, 0.07, 0.45, 4), gold, 0, 2.48, 0);
  for (const [x, z, ry] of [
    [0, 0.33, 0],
    [0, -0.33, Math.PI],
    [0.33, 0, Math.PI / 2],
    [-0.33, 0, -Math.PI / 2],
  ])
    part(g, lowCyl(0, 0.025, 0.2, 3), gold, x, 2.15, z, { ry, rx: 0.5 }).rotation.order = "YXZ";
  // Garlands hanging from the tray, and a marigold loop around the post.
  withRepeats(g, rep, (r) => {
    const strand = () => lowCyl(0.04, 0.04, 0.36, 4);
    for (const [x, z] of [
      [0.42, 0.44],
      [-0.42, 0.44],
      [0.0, 0.47],
      [0.44, -0.2],
    ]) {
      r.add("garland", strand, () => M.plastic("#ffffff"), m4(x, 1.16, z, Math.PI / 4), C.marigold);
      r.add(
        "garlandTip",
        () => bead,
        () => M.plastic("#ffffff"),
        m4(x, 0.95, z),
        "#d8325a",
      );
    }
  });
  // A marigold loop round the post.
  part(g, ring(0.17, 0.045, 8), M.plastic(C.marigold), 0, 0.72, 0, { rx: Math.PI / 2 + 0.25 });
  solid(g, 0, 0.65, 0, 0.7, 1.3, 0.7);
  solid(g, 0, 1.9, 0, 0.95, 1.2, 0.95);
  return g;
}

function grimeless<T extends THREE.Material>(m: T) {
  m.userData.grime = 0.3;
  return m;
}

/**
 * Broad-leaf plants in mismatched pots: terracotta, a square concrete planter, a blue plastic
 * bucket and a grey tub, one with a red bromeliad. Leaves are instanced and marked as foliage.
 */
export function pottedPlants(rep?: Repeats) {
  const g = new THREE.Group();
  const rnd = seeded(41);
  const pots: { x: number; z: number; top: number; leaves: number; len: number; red?: boolean }[] = [
    { x: -0.9, z: 0, top: 0.5, leaves: 7, len: 0.75 },
    { x: 0, z: -0.15, top: 0.55, leaves: 6, len: 0.95 },
    { x: 0.85, z: 0.1, top: 0.4, leaves: 6, len: 0.55, red: true },
    { x: 0.3, z: 0.7, top: 0.32, leaves: 5, len: 0.5 },
  ];
  part(g, lowCyl(0.28, 0.2, 0.5, 6), M.wall(C.terracotta), -0.9, 0.25, 0);
  part(g, geo.box(0.55, 0.55, 0.55), M.concrete(), 0, 0.275, -0.15);
  part(g, lowCyl(0.24, 0.19, 0.4, 6), M.plastic(C.potBlue), 0.85, 0.2, 0.1);
  part(g, lowCyl(0.22, 0.22, 0.32, 6), M.dampConcrete(), 0.3, 0.16, 0.7);
  withRepeats(g, rep, (r) => {
    for (const p of pots) {
      for (let i = 0; i < p.leaves; i++) {
        const a = (i / p.leaves) * Math.PI * 2 + rnd();
        const tilt = -0.5 - rnd() * 0.6;
        const col = [C.leaf, C.leafDark, C.leafLight][i % 3];
        r.add(
          `leaf${p.len}`,
          () => leafGeo(p.len, p.len * 0.42),
          () => M.leaf("#ffffff"),
          yx(p.x, p.top, p.z, a, tilt),
          col,
        );
      }
      if (p.red)
        for (let i = 0; i < 3; i++)
          r.add(
            "bract",
            () => leafGeo(0.22, 0.08),
            () => M.leaf("#ffffff"),
            yx(p.x, p.top + 0.05, p.z, i * 2.1, -1.2),
            "#d8322e",
          );
    }
  });
  // Each pot with the base of its leaves.
  solid(g, -0.9, 0.45, 0, 0.6, 0.9, 0.6);
  solid(g, 0, 0.5, -0.15, 0.6, 1.0, 0.6);
  solid(g, 0.85, 0.4, 0.1, 0.5, 0.8, 0.5);
  solid(g, 0.3, 0.3, 0.7, 0.45, 0.6, 0.45);
  return g;
}

/**
 * Motorbike-taxi stand (วินมอเตอร์ไซค์): a tin shelter on posts with a bench, the riders' orange
 * vests hung on a rail, and three parked scooters. 4 m wide.
 */
export function motorbikeStand() {
  const g = new THREE.Group();
  const post = M.gateBlue();
  for (const x of [-1.9, 1.9]) part(g, geo.box(0.08, 2.4, 0.08), post, x, 1.2, -0.9);
  for (const x of [-1.9, 1.9]) part(g, geo.box(0.08, 2.6, 0.08), post, x, 1.3, 0.6);
  // Curved roof from three tilted sheets.
  for (const [z, y, rx] of [
    [-1.0, 2.4, -0.35],
    [-0.15, 2.58, 0],
    [0.7, 2.48, 0.3],
  ])
    part(g, geo.box(4.1, 0.05, 0.92), M.tinBlue(), 0, y, z, { rx });
  part(g, geo.box(3.4, 0.06, 0.4), M.teak(), 0, 0.45, -0.75);
  for (const x of [-1.5, 0, 1.5]) part(g, geo.box(0.06, 0.45, 0.3), M.darkSteel(), x, 0.22, -0.75);
  // Vests on a rail.
  part(g, geo.box(1.6, 0.03, 0.03), M.darkSteel(), -0.8, 1.9, -0.95);
  for (const x of [-1.4, -1.0, -0.6]) part(g, geo.box(0.32, 0.45, 0.06), M.cloth(C.vest), x, 1.65, -0.95);
  // Sign board with the stand's number.
  const sign = signFace(C.vest, "#ffffff", 11, 2.2, 3);
  part(g, geo.box(1.4, 0.6, 0.06), M.darkSteel(), 1.0, 2.0, -0.95);
  part(g, new THREE.PlaneGeometry(1.32, 0.54), sign, 1.0, 2.0, -0.915, { shadow: false });
  for (const [x, c] of [
    [-1.2, C.btsRed],
    [0, "#e9e6df"],
    [1.2, C.charcoal],
  ] as const) {
    const s = scooter(c);
    // Parked at an angle, so the row shows their step-through profiles.
    s.position.set(x, 0, 0.8);
    s.rotation.y = -2.2;
    g.add(s);
  }
  // Bench and vests at the back, the four posts; the scooters bring their own.
  solid(g, 0, 0.5, -0.8, 3.5, 1.0, 0.5);
  for (const x of [-1.9, 1.9]) {
    solid(g, x, 1.2, -0.9, 0.12, 2.4, 0.12);
    solid(g, x, 1.3, 0.6, 0.12, 2.6, 0.12);
  }
  return g;
}
