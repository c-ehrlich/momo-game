import * as THREE from "three";
import { geo, glows, grime, m4, mat, part, seeded } from "../../../engine/kit";
import { solid } from "../../../engine/solids";
import { C, M } from "./palette";
import { Repeats, blob, leafGeo, lowCyl, withRepeats, yx } from "./shapes";

/**
 * Papa's luxury condo: a slim tower in pale champagne cladding with blue-green glass bands,
 * balconies with glass rails, a sky garden near the top and a rooftop pool under an open crown,
 * standing on a two-floor podium. At street level: a glass lobby under a cantilevered canopy, a
 * brass plaque on a stone planter with small trees, and a doorman booth. One balcony on the street
 * face (`papaFloor`) is Papa's: deeper, with a big potted plant, a little table and two chairs, and
 * warm light at night. A deliberate contrast to the old shophouses around it.
 *
 * Origin at the bottom middle of the podium's street face; the podium runs back along −z and the
 * street is +z. Repeated parts (window bands, balconies, mullions, trees) are instanced.
 */
export interface CondoOpts {
  /** Podium width (x), depth (back from the street face) and height. */
  podiumW?: number;
  podiumD?: number;
  podiumH?: number;
  /** Height of the lobby floor (the podium's ground floor). */
  lobbyH?: number;
  /** Lobby door center along x. */
  lobbyX?: number;
  /** Tower footprint, its center along x and its street face (z, set back from the podium face). */
  towerW?: number;
  towerD?: number;
  towerX?: number;
  towerFront?: number;
  /** Tower floors above the podium, and their height. */
  floors?: number;
  floorH?: number;
  /** Papa's floor, counting the lobby as floor 1. */
  papaFloor?: number;
}

const CROWN = 5.2;

/** The condo's numbers with defaults filled in, plus derived heights. */
export function condoLayout(o: CondoOpts = {}) {
  const p = {
    podiumW: 16,
    podiumD: 15,
    podiumH: 9,
    lobbyH: 5,
    lobbyX: -4,
    towerW: 8,
    towerD: 8,
    towerX: 4,
    towerFront: -5,
    floors: 12,
    floorH: 3.2,
    papaFloor: 7,
    ...o,
  };
  /** Bottom of floor `n` (1 = lobby, 2 = podium top floor, 3… = tower). */
  const floorY = (n: number) => (n <= 1 ? 0 : n === 2 ? p.lobbyH : p.podiumH + (n - 3) * p.floorH);
  const roof = p.podiumH + p.floors * p.floorH;
  return { ...p, floorY, roof, top: roof + CROWN, topFloor: p.floors + 2, skyFloor: p.floors + 1 };
}

// Materials: clean and pale, so the old town's grime stays on the old town.
const cladding = () => grime(mat("#e9dcc1", { rough: 0.6 }), 0.35);
const stone = () => grime(mat("#d6c6a6", { rough: 0.7 }), 0.5);
const white = () => grime(mat("#f6f1e5", { rough: 0.5 }), 0.25);
const brass = () => grime(mat("#c9a24a", { rough: 0.3 }), 0.1);
const bronze = () => grime(mat("#4a3b2c", { rough: 0.4 }), 0.2);
const railGlass = () => grime(mat("#bfe3dc", { rough: 0.1 }), 0);
/** Window bands: blue-green by day; lit ones glow warm at night. */
const litGlass = () =>
  glows(grime(mat("#5f9fa0", { rough: 0.15, emissive: "#f2dcb4", emissiveIntensity: 0.02 }), 0), 0.55);
const darkGlass = () => grime(mat("#4d878c", { rough: 0.15 }), 0);
const lobbyGlass = () =>
  glows(grime(mat("#9cc6bf", { rough: 0.12, emissive: "#ffe2b0", emissiveIntensity: 0.06 }), 0), 1.6);
/** Papa's window and lamp: warmer and brighter than the rest. */
const papaGlass = () =>
  glows(grime(mat("#e9c98f", { rough: 0.2, emissive: "#ffc878", emissiveIntensity: 0.12 }), 0), 2.2);
const poolWater = () =>
  glows(grime(mat("#58c4c9", { rough: 0.05, emissive: "#62e2ea", emissiveIntensity: 0.1 }), 0), 0.9);
const fairy = () => glows(grime(mat("#fff0c4", { emissive: "#ffd27a", emissiveIntensity: 0.4 }), 0), 2.5);
const unit = () => geo.box(1, 1, 1);
const red = () => glows(grime(mat("#d83a2a", { emissive: "#ff3020", emissiveIntensity: 0.5 }), 0), 2.5);
const leafDark = () => M.leaf(C.leafDark);
const lawn = () => M.leaf(C.leaf);

export function condoTower(o: CondoOpts = {}, rep?: Repeats) {
  const L = condoLayout(o);
  const { podiumW: W, podiumD: D, podiumH: PH, lobbyH: LH, lobbyX: LX, towerW: TW, towerD: TD, towerX: TX } = L;
  const TF = L.towerFront;
  const TB = TF - TD;
  const TZ = (TF + TB) / 2;
  const g = new THREE.Group();
  const rnd = seeded(25);
  const arcade = 1.6; // the ground floor sits back under the floor above
  const lobbyW = 6;
  const BX = LX + lobbyW / 2 + 1.6; // doorman booth
  const PX0 = BX + 1.0; // street planter
  const PX1 = W / 2 - 0.7;
  const PCX = (PX0 + PX1) / 2;
  const columns = [-W / 2 + 0.35, LX + lobbyW / 2 + 0.4, W / 2 - 0.35];
  const sky = L.skyFloor;
  const skyY = L.floorY(sky);
  const papa = L.papaFloor;
  const papaX = TX - TW / 4;

  // Nearly everything is a scaled unit box, instanced per material: a couple of dozen draw calls
  // for the whole building however many floors it has.
  withRepeats(g, rep, (r) => {
    const box = (
      m: () => THREE.Material,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      o: { rx?: number; cast?: boolean } = {},
    ) => {
      const mm = m(); // shared, cached materials: one instanced mesh per material
      r.add(`condo:${mm.uuid}`, unit, () => mm, m4(x, y, z, 0, w, h, d, o.rx ?? 0), undefined, o.cast ?? true);
    };

    // --- Podium ---
    box(cladding, 0, (LH + PH) / 2, -D / 2, W, PH - LH, D);
    box(white, 0, PH + 0.15, -D / 2, W + 0.3, 0.3, D + 0.3);
    box(stone, 0, LH / 2, -(D + arcade) / 2, W, LH, D - arcade);
    // The amenity floor's glass band, and a roof garden round the tower's foot.
    box(litGlass, 0, LH + 2, -D / 2, W + 0.08, 1.8, D + 0.08, { cast: false });
    box(leafDark, 0, PH + 0.42, -D / 2, W - 1.2, 0.25, D - 1.2);
    // Lobby: tall glass with mullions, a bronze door, under a cantilevered canopy with a brass edge
    // hung from two tie rods.
    box(lobbyGlass, LX, (LH - 0.3) / 2, -arcade + 0.06, lobbyW, LH - 0.3, 0.1);
    for (let i = 0; i <= lobbyW; i++)
      box(white, LX - lobbyW / 2 + i, (LH - 0.3) / 2, -arcade + 0.13, 0.08, LH - 0.3, 0.06, { cast: false });
    box(bronze, LX, 1.45, -arcade + 0.13, 2.3, 2.9, 0.1);
    box(darkGlass, LX, 1.4, -arcade + 0.19, 1.9, 2.7, 0.04, { cast: false });
    const CY = 3.6;
    const CD = 3.8;
    const CZ = -arcade + CD / 2;
    box(white, LX, CY, CZ, lobbyW + 0.6, 0.24, CD);
    box(brass, LX, CY, CZ + CD / 2, lobbyW + 0.7, 0.32, 0.08);
    box(lobbyGlass, LX, CY - 0.13, CZ, lobbyW - 0.4, 0.02, CD - 0.6, { cast: false });
    const rodZ = CZ + CD / 2;
    const rodY = LH + 1.2;
    for (const s of [-1, 1])
      box(bronze, LX + s * (lobbyW / 2 - 0.2), (CY + rodY) / 2, rodZ / 2, 0.05, 0.05, Math.hypot(rodZ, rodY - CY), {
        rx: Math.atan2(rodY - CY, rodZ),
        cast: false,
      });
    for (const x of columns) box(white, x, LH / 2, -0.35, 0.45, LH, 0.45);
    // Doorman booth beside the lobby: a little kiosk with a lit window.
    box(stone, BX, 0.5, -0.95, 1.2, 1.0, 1.0);
    box(lobbyGlass, BX, 1.55, -0.95, 1.1, 1.1, 0.9);
    box(white, BX, 2.17, -0.95, 1.4, 0.14, 1.2);
    // Stone planter with small trees, and the brass plaque on its street face.
    box(stone, PCX, 0.35, -0.4, PX1 - PX0, 0.7, 0.8);
    box(lawn, PCX, 0.74, -0.4, PX1 - PX0 - 0.15, 0.12, 0.65, { cast: false });
    box(brass, PX0 + 1.1, 0.38, 0.03, 1.2, 0.42, 0.04);

    // --- Tower ---
    // Core below and above the sky garden; the garden floor is open (a planted recess with trees).
    box(cladding, TX, (PH + skyY) / 2, TZ, TW, skyY - PH, TD);
    box(cladding, TX, (skyY + L.floorH + L.roof) / 2, TZ, TW, L.roof - skyY - L.floorH, TD);
    box(leafDark, TX, skyY + L.floorH / 2, TZ, TW - 1.4, L.floorH, TD - 1.4);
    box(white, TX, skyY + 0.1, TZ, TW + 0.3, 0.2, TD + 0.3);
    // Roof slab, rooftop pavilion, the pool, a mast with a red light.
    box(white, TX, L.roof + 0.15, TZ, TW + 0.6, 0.3, TD + 0.6);
    box(lobbyGlass, TX, L.roof + 1.55, TB + 1.7, TW - 2.4, 2.5, 2.6);
    box(white, TX, L.roof + 2.9, TB + 1.7, TW - 1.8, 0.2, 3.2);
    box(white, TX, L.roof + 0.55, TF - 2.2, TW - 1.0, 0.5, 3.6);
    box(poolWater, TX, L.roof + 0.81, TF - 2.2, TW - 1.6, 0.04, 3.0, { cast: false });
    box(bronze, TX + 1.6, L.roof + 4.6, TB + 1.7, 0.1, 3.2, 0.1, { cast: false });
    box(red, TX + 1.6, L.roof + 6.25, TB + 1.7, 0.16, 0.16, 0.16, { cast: false });

    // Window bands: one per face per floor, about two thirds lit at night.
    for (let n = 3; n <= L.topFloor; n++) {
      if (n === sky) continue;
      const y = L.floorY(n) + 1.55;
      const faces: [number, number, number, number][] = [
        [TX, TF + 0.04, TW - 0.5, 0.12],
        [TX, TB - 0.04, TW - 0.5, 0.12],
        [TX + TW / 2 + 0.04, TZ, 0.12, TD - 0.5],
        [TX - TW / 2 - 0.04, TZ, 0.12, TD - 0.5],
      ];
      faces.forEach(([x, z, w, d], f) => {
        // On Papa's floor the street face is split: his half is his own warm window (below).
        if (n === papa && f === 0) box(litGlass, TX + TW / 4, y, z, TW / 2 - 0.3, 2.0, d, { cast: false });
        else box(rnd() < 0.65 ? litGlass : darkGlass, x, y, z, w, 2.0, d, { cast: false });
      });
    }
    // Balconies: two on the street face per floor, one on each side face on alternate floors.
    const balcony = (x: number, y: number, z: number, w: number, d: number, alongX: boolean) => {
      if (alongX) {
        box(white, x, y + 0.08, z, w, 0.16, d);
        box(railGlass, x, y + 0.66, z + d / 2 - 0.03, w, 1.0, 0.05, { cast: false });
      } else {
        box(white, x, y + 0.08, z, d, 0.16, w);
        box(railGlass, x + Math.sign(x - TX) * (d / 2 - 0.03), y + 0.66, z, 0.05, 1.0, w, { cast: false });
      }
    };
    for (let n = 3; n <= L.topFloor; n++) {
      if (n === sky) continue;
      const y = L.floorY(n);
      for (const s of [-1, 1])
        if (n !== papa || s === 1) balcony(TX + (s * TW) / 4, y, TF + 0.65, TW / 2 - 0.5, 1.3, true);
      if (n % 2) balcony(TX + TW / 2 + 0.6, y, TZ - 0.5, 3.6, 1.2, false);
      else balcony(TX - TW / 2 - 0.6, y, TZ + 0.5, 3.6, 1.2, false);
    }
    // Corner fins running up into the crown, a spine down the street face, a brass crown ring and a
    // glass balustrade round the roof.
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        box(white, TX + sx * (TW / 2 - 0.05), (PH + L.top) / 2, TZ + sz * (TD / 2 - 0.05), 0.4, L.top - PH, 0.4);
    box(white, TX, (PH + L.roof) / 2, TF + 0.2, 0.5, L.roof - PH, 0.4);
    const ring = (y: number, out: number, t: number, h: number, m: () => THREE.Material, cast: boolean) => {
      box(m, TX, y, TF + out, TW + 2 * out, h, t, { cast });
      box(m, TX, y, TB - out, TW + 2 * out, h, t, { cast });
      box(m, TX + TW / 2 + out, y, TZ, t, h, TD, { cast });
      box(m, TX - TW / 2 - out, y, TZ, t, h, TD, { cast });
    };
    ring(L.top - 0.3, 0.15, 0.3, 0.6, brass, true);
    ring(L.roof + 0.85, 0.2, 0.05, 1.1, railGlass, false);

    // Trees: in the sky garden, on the podium roof and in the street planter.
    const tree = (x: number, y: number, z: number, s: number) =>
      r.add(
        "condoTree",
        () => blob(0.8),
        () => M.leaf("#ffffff"),
        m4(x, y, z, rnd() * 3, s, s * 0.85, s),
        [C.leaf, C.leafDark, C.leafLight][Math.floor(rnd() * 3)],
      );
    for (const [x, z] of [
      [TX - TW / 2 + 0.9, TF - 0.8],
      [TX + 0.3, TF - 0.6],
      [TX + TW / 2 - 0.9, TF - 0.8],
      [TX + TW / 2 - 0.8, TZ - 1.5],
      [TX - TW / 2 + 0.8, TB + 1],
    ])
      tree(x, skyY + 1.1, z, 0.95);
    for (const [x, z] of [
      [-W / 2 + 1.4, -1.4],
      [-W / 2 + 3.4, -1.6],
      [TX - TW / 2 - 1.6, TF + 1.2],
      [-W / 2 + 1.6, -D + 2],
    ])
      tree(x, PH + 1.2, z, 1.0);
    for (let x = PX0 + 0.7; x < PX1 - 0.3; x += 1.7) {
      r.add("condoTrunk", () => lowCyl(0.05, 0.07, 1.4, 4), M.teakDark, m4(x, 1.3, -0.4));
      tree(x, 2.15, -0.4, 0.55);
    }

    // --- Papa's balcony: deeper, a big plant, a table and two chairs, warm light ---
    const y = L.floorY(papa);
    const bw = TW / 2 + 0.2;
    const bd = 2.2;
    const zc = TF + bd / 2;
    box(white, papaX, y + 0.1, zc, bw, 0.22, bd);
    box(papaGlass, papaX, y + 1.55, TF + 0.04, TW / 2 - 0.3, 2.0, 0.12, { cast: false });
    box(railGlass, papaX, y + 0.7, TF + bd - 0.03, bw, 1.0, 0.05, { cast: false });
    for (const s of [-1, 1]) box(railGlass, papaX + s * (bw / 2 - 0.03), y + 0.7, zc, 0.05, 1.0, bd, { cast: false });
    box(white, papaX, y + 1.22, TF + bd - 0.03, bw + 0.04, 0.06, 0.09);
    // Fairy lights along the rail, and a warm wall lamp beside the window.
    for (let i = 0; i < 7; i++)
      box(fairy, papaX - bw / 2 + 0.35 + i * ((bw - 0.7) / 6), y + 1.2, TF + bd - 0.08, 0.07, 0.07, 0.07, {
        cast: false,
      });
    box(papaGlass, papaX + bw / 2 - 0.25, y + 2.2, TF + 0.12, 0.18, 0.3, 0.12, { cast: false });
    // A big potted plant at the end, big enough to spot from the street.
    const px = papaX - bw / 2 + 0.6;
    const pz = TF + bd - 0.65;
    part(g, lowCyl(0.42, 0.3, 0.7, 8), M.wall(C.terracotta), px, y + 0.56, pz);
    for (let i = 0; i < 11; i++)
      r.add(
        "condoLeaf",
        () => leafGeo(1.45, 0.6),
        () => M.leaf("#ffffff"),
        yx(px, y + 0.85, pz, (i / 11) * Math.PI * 2 + 0.3, -0.45 - (i % 3) * 0.32),
        [C.leaf, C.leafDark, C.leafLight][i % 3],
      );
    // Little round table and two teak chairs.
    const tx = papaX + 0.5;
    const tz = zc + 0.1;
    part(g, lowCyl(0.36, 0.36, 0.04, 8), white(), tx, y + 0.92, tz);
    box(bronze, tx, y + 0.56, tz, 0.07, 0.7, 0.07);
    for (const s of [-1, 1]) {
      box(M.teak, tx + s * 0.75, y + 0.66, tz, 0.42, 0.06, 0.42);
      box(M.teak, tx + s * 0.95, y + 0.94, tz, 0.05, 0.5, 0.42);
      box(bronze, tx + s * 0.75, y + 0.43, tz, 0.05, 0.42, 0.05);
    }
    // A marigold parasol over the table: the one spot of color on the tower.
    box(bronze, tx, y + 1.5, tz, 0.05, 1.9, 0.05, { cast: false });
    part(g, lowCyl(0.03, 1.15, 0.38, 8), M.cloth(C.marigold), tx, y + 2.45, tz);
  });
  part(g, new THREE.PlaneGeometry(1.1, 0.34), plaqueFace(), PX0 + 1.1, 0.38, 0.052, { shadow: false });

  // --- Colliders: the podium, its arcade columns, booth and planter; the tower above. ---
  solid(g, 0, LH / 2, -(D + arcade) / 2 + 0.07, W, LH, D - arcade + 0.14);
  solid(g, 0, (LH + PH) / 2, -D / 2, W, PH - LH, D);
  for (const x of columns) solid(g, x, LH / 2, -0.35, 0.45, LH, 0.45);
  solid(g, BX, 1.1, -0.95, 1.4, 2.2, 1.2);
  solid(g, PCX, 0.95, -0.4, PX1 - PX0, 1.9, 0.8);
  solid(g, TX, (PH + L.top) / 2, TZ, TW, L.top - PH, TD);
  return g;
}

let plaqueMat: THREE.MeshStandardMaterial | null = null;
/** The brass plaque: an engraved emblem (a lotus over three bars), no name. */
function plaqueFace() {
  if (plaqueMat) return plaqueMat;
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 80;
  const c = cv.getContext("2d")!;
  const grad = c.createLinearGradient(0, 0, 256, 80);
  grad.addColorStop(0, "#e2c370");
  grad.addColorStop(0.5, "#c9a24a");
  grad.addColorStop(1, "#a8822f");
  c.fillStyle = grad;
  c.fillRect(0, 0, 256, 80);
  c.strokeStyle = "#7a5a1e";
  c.lineWidth = 4;
  c.strokeRect(6, 6, 244, 68);
  c.fillStyle = "#7a5a1e";
  // Lotus: three petals.
  for (const [dx, rot] of [
    [0, 0],
    [-12, -0.6],
    [12, 0.6],
  ]) {
    c.save();
    c.translate(128 + dx, 34);
    c.rotate(rot);
    c.beginPath();
    c.ellipse(0, 0, 7, 16, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  for (const [x0, x1] of [
    [40, 100],
    [156, 216],
  ])
    c.fillRect(x0, 38, x1 - x0, 4);
  c.fillRect(96, 56, 64, 4);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  plaqueMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.35 });
  return plaqueMat;
}
