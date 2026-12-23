import * as THREE from "three";
import { glows, grime, mat } from "../../../engine/kit";
import { THEME } from "./theme";

/**
 * The Vienna kit's colors, sampled from the mood board and lifted where its painterly autumn haze
 * would turn to mud in toon shading (the board's swatches are all ~20% darker and greyer than they
 * read on screen).
 *
 * Board swatch row, left to right: cream #dbcab8, warm beige #c7ae94, greige #8c7764,
 * sage/copper #6d715c, dark brown #4e2f20, oxblood #552522, brick red #89362b, ochre/gold #b48851,
 * near-black #40352c. Sampled objects: blue enamel #3a4367, tram red #8b4637, awning #aa5c52,
 * door timber #5d3629, brass #816749 (polished: brighter), setts #95877d.
 *
 * Every color is a plain `mat()`, so the style system (palette, toon bands, grain) still applies.
 * `grime` says how weathered each surface looks: stone and setts get the style's grain and
 * splotches, painted metal and enamel stay clean.
 */
export const C = {
  // Facades (swatches 1–2 plus the classic Viennese plaster colors).
  cream: "#ecdfc8",
  beige: "#dcc39f",
  greige: "#a8937c",
  ochre: "#dcae68",
  schoenbrunn: "#e8bf55",
  stoneGrey: "#d2cabd",
  rose: "#e2b9a0",
  sage: "#c2c6a6",
  trim: "#f4ecdc",
  stoneDark: "#a89a8a",
  // Roofs.
  copper: "#7fa391",
  copperDark: "#5f8474",
  slate: "#6b6870",
  roofTile: "#b5583f",
  chimney: "#c9a98a",
  // Swatches 5–9: timber, oxblood, brick, gold, near-black.
  timber: "#5d3629",
  timberDark: "#43271d",
  oxblood: "#7a2a26",
  brick: "#9a3c2e",
  gold: "#c9a24f",
  brass: "#e0b85a",
  iron: "#3e3a36",
  ironGreen: "#3d4a40",
  // Street.
  setts: "#9a8f86",
  settsDark: "#7c736c",
  settsLight: "#b6aca2",
  curb: "#b9b0a4",
  rail: "#5a5654",
  railTop: "#a7a4a0",
  wire: "#2c2a28",
  enamel: "#273a7a",
  // Tram.
  tramRed: "#b8322b",
  tramCream: "#efe2c2",
  tramGrey: "#7c7a78",
  // Würstelstand, poster column, lamp.
  kioskGreen: "#3f6b4c",
  kioskDark: "#2d4d37",
  columnGreen: "#46685a",
  // Kaffeehaus.
  marble: "#eeeae2",
  bentwood: "#4a2a1e",
  silver: "#c9cbcc",
  coffee: "#8a5a3a",
  foam: "#f2e6d0",
  sacher: "#3a2219",
  // Stephansdom tiles (the roof's zigzag).
  tileGreen: "#3f7a52",
  tileYellow: "#e3b645",
  tileDark: "#2f3a36",
  tileWhite: "#efe8d8",
  gothicStone: "#cbbda4",
  // Riesenrad.
  cabinRed: "#b8302a",
  wheelGrey: "#5b5e60",
  // Fiaker.
  horseWhite: "#efeae0",
  horseGrey: "#c7c0b4",
  carriage: "#2b2624",
  seatRed: "#8a2a2a",
  harness: "#3a2a20",
  // Plants (window boxes, courtyard pots) and pots.
  leaf: "#4f7d3c",
  leafDark: "#3b6233",
  geranium: "#d6403a",
  autumn: "#d89a3a",
  terracotta: "#b5613d",
  glassDark: "#33363a",
  glassLit: "#ffd9a0",
  white: "#f6f2ea",
} as const;

export type KitColor = keyof typeof C;

/** Named materials. Each call returns the shared cached material for that look. */
export const M = {
  /** Painted plaster: lightly weathered. */
  wall: (c: string) => grime(mat(c, { rough: 0.92 }), 1.3),
  trim: () => grime(mat(THEME?.trim ?? C.trim, { rough: 0.9 }), 1.0),
  /** Bare stone (plinths, the cathedral, the poster column's base): weathered. */
  stone: (c: string = C.stoneGrey) => grime(mat(c, { rough: 0.95 }), 2.0),
  gothic: () => grime(mat(C.gothicStone, { rough: 0.95 }), 2.4),
  copper: () => grime(mat(C.copper, { rough: 0.7 }), 1.8),
  copperDark: () => grime(mat(C.copperDark, { rough: 0.7 }), 1.6),
  slate: () => grime(mat(C.slate, { rough: 0.8 }), 1.4),
  roofTile: () => grime(mat(C.roofTile, { rough: 0.9 }), 1.8),
  chimney: () => grime(mat(C.chimney, { rough: 0.95 }), 2.0),
  timber: () => grime(mat(C.timber, { rough: 0.7 }), 1.2),
  timberDark: () => grime(mat(C.timberDark, { rough: 0.7 }), 1.0),
  /** Glossy paint and enamel: clean. */
  paint: (c: string) => grime(mat(c, { rough: 0.45 }), 0.25),
  cloth: (c: string) => grime(mat(c, { rough: 0.95 }), 0.6),
  brass: () => grime(mat(C.brass, { rough: 0.25 }), 0),
  gold: () => grime(mat(C.gold, { rough: 0.4 }), 0.2),
  iron: () => grime(mat(C.iron, { rough: 0.6 }), 0.8),
  ironGreen: () => grime(mat(C.ironGreen, { rough: 0.6 }), 0.9),
  wire: () => grime(mat(C.wire, { rough: 0.7 }), 0),
  setts: () => grime(mat(C.setts, { rough: 0.95 }), 2.2),
  curb: () => grime(mat(C.curb, { rough: 0.95 }), 2.0),
  rail: () => grime(mat(C.rail, { rough: 0.5 }), 1.0),
  railTop: () => grime(mat(C.railTop, { rough: 0.3 }), 0.3),
  marble: () => grime(mat(C.marble, { rough: 0.3 }), 0.4),
  silver: () => grime(mat(C.silver, { rough: 0.25 }), 0),
  glass: () => grime(mat(C.glassDark, { rough: 0.2 }), 0),
  /** Windows that glow warm at night. */
  litGlass: () =>
    glows(
      grime(mat(THEME?.glass ?? "#3e3935", { rough: 0.25, emissive: C.glassLit, emissiveIntensity: 0.05 }), 0),
      1.2,
    ),
  /** The same glass with nobody home: no glow at night, so not every window lights up. */
  darkGlass: () => grime(mat(THEME?.glass ?? "#3e3935", { rough: 0.25 }), 0),
  /** A lit room behind open windows and the café's glass. */
  litRoom: () => glows(grime(mat("#5e3c29", { rough: 0.9, emissive: "#ffb868", emissiveIntensity: 0.22 }), 0), 1.0),
  /** Stained glass in the cathedral's windows: deep blue with a faint glow. */
  stained: () => glows(grime(mat("#35436a", { rough: 0.3, emissive: "#ffcf8a", emissiveIntensity: 0.03 }), 0), 0.8),
  lamp: () => glows(grime(mat("#fff4d6", { emissive: "#ffe2a8", emissiveIntensity: 0.55 }), 0), 2.5),
  leaf: (c: string = C.leaf) => {
    const m = grime(mat(c, { rough: 0.85 }), 0.5);
    m.userData.foliage = true;
    return m;
  },
};

const glassMats = new Map<string, THREE.MeshStandardMaterial>();
/** See-through glass (the café's windows, the pastry case). Shared per opacity. */
export function seeThrough(opacity = 0.28, tint = "#dfeaf0") {
  const key = `${tint}|${opacity}`;
  let m = glassMats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.1, transparent: true, opacity, depthWrite: false });
    grime(m, 0);
    glassMats.set(key, m);
  }
  return m;
}
