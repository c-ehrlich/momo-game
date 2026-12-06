import { glows, grime, mat } from "../../../engine/kit";

/**
 * The Bangkok kit's colors, sampled from the mood board (its swatch row and its main objects) and
 * nudged a little brighter where the board's painterly haze would turn mud-grey in toon shading.
 *
 * Board swatch row, left to right: sand #d4b894, warm concrete #9d8f7c, concrete #857b73,
 * charcoal #5b5653, brick red #9e5447, marigold #da8f38, mustard #daaa4d, teal #507d72,
 * deep teal #2e575b, pink #e17490, olive #4b5841.
 *
 * Every color is a plain `mat()`, so the style system (palette, toon bands, grain) still applies.
 * `grime` says how much of the style's world-space grain and splotches each surface gets: that
 * is where rust, damp and dirt come from, never from extra geometry.
 */
export const C = {
  // Concrete and plaster (swatches 1–4).
  sand: "#d4b894",
  plaster: "#dcc49c",
  concrete: "#a69a88",
  dampConcrete: "#857b73",
  charcoal: "#5b5653",
  asphalt: "#4a4744",
  cable: "#2b2826",
  // Shophouse facades: faded cream, mustard, mint, peach (the board's left half).
  wallCream: "#e3cfa6",
  wallMustard: "#dcb162",
  wallMint: "#a9c2a6",
  wallPeach: "#dda587",
  wallPink: "#d99a9c",
  trim: "#efe6d2",
  // Metal.
  rust: "#9e5a3c",
  rustDark: "#7a4430",
  tin: "#9a978e",
  tinBlue: "#7c8ea0",
  steel: "#b9bcbd",
  darkSteel: "#45464a",
  gateBlue: "#3f5677",
  // Wood.
  teak: "#8a5b3b",
  teakDark: "#5e3f2b",
  teakLight: "#a8774f",
  // Swatch 5 and the board's vehicles.
  brick: "#9e5447",
  btsBlue: "#2c4c9c",
  btsRed: "#c8352e",
  btsWhite: "#eef0ec",
  taxiGreen: "#2f8c4e",
  taxiYellow: "#ecc53b",
  tukBlue: "#2b56a8",
  tukRed: "#cf3a2e",
  tukYellow: "#f0b93a",
  tukSeat: "#d8457e",
  canopy: "#26324f",
  glassDark: "#2a3440",
  glassLit: "#f3d9a2",
  tire: "#262427",
  // Swatches 6–11.
  marigold: "#e8902c",
  mustard: "#daaa4d",
  gold: "#d9a640",
  teal: "#3f8578",
  deepTeal: "#2e575b",
  stoolPink: "#e3689a",
  signPink: "#f07aa8",
  olive: "#4b5841",
  khlong: "#5f6b45",
  // Awnings.
  awningOrange: "#e08a3a",
  awningCream: "#f2dfbd",
  awningTeal: "#3e8a7c",
  // Plants and pots.
  leaf: "#4f8a3c",
  leafDark: "#3b6e33",
  leafLight: "#79a548",
  terracotta: "#b5613d",
  potBlue: "#3a6fb0",
  vest: "#ee7a2a",
  white: "#f4f1ea",
} as const;

export type KitColor = keyof typeof C;

/** Named materials. Each call returns the shared cached material for that look. */
export const M = {
  concrete: () => grime(mat(C.concrete, { rough: 0.92 }), 1.8),
  dampConcrete: () => grime(mat(C.dampConcrete, { rough: 0.9 }), 2.4),
  plaster: () => grime(mat(C.plaster, { rough: 0.9 }), 1.6),
  sand: () => grime(mat(C.sand, { rough: 0.9 }), 1.4),
  charcoal: () => mat(C.charcoal, { rough: 0.9 }),
  asphalt: () => grime(mat(C.asphalt, { rough: 0.95 }), 1.5),
  cable: () => grime(mat(C.cable, { rough: 0.7 }), 0),
  trim: () => grime(mat(C.trim, { rough: 0.88 }), 1.3),
  wall: (c: string) => grime(mat(c, { rough: 0.91 }), 1.7),
  rust: () => grime(mat(C.rust, { rough: 0.8 }), 2.6),
  rustDark: () => grime(mat(C.rustDark, { rough: 0.8 }), 2.4),
  tin: () => grime(mat(C.tin, { rough: 0.6 }), 2.0),
  tinBlue: () => grime(mat(C.tinBlue, { rough: 0.6 }), 1.6),
  steel: () => grime(mat(C.steel, { rough: 0.35 }), 0.6),
  darkSteel: () => grime(mat(C.darkSteel, { rough: 0.55 }), 1.2),
  gateBlue: () => grime(mat(C.gateBlue, { rough: 0.6 }), 1.8),
  teak: () => grime(mat(C.teak, { rough: 0.9 }), 2.0),
  teakDark: () => grime(mat(C.teakDark, { rough: 0.9 }), 1.8),
  teakLight: () => grime(mat(C.teakLight, { rough: 0.9 }), 1.8),
  /** Car paint and plastic: clean. */
  paint: (c: string) => grime(mat(c, { rough: 0.4 }), 0.25),
  plastic: (c: string) => grime(mat(c, { rough: 0.5 }), 0.35),
  /** White styrofoam and sun-bleached plastic (garden boxes, a cooler, a satellite dish). */
  foam: () => grime(mat("#f1efe8", { rough: 0.95 }), 0.5),
  cloth: (c: string) => grime(mat(c, { rough: 0.95 }), 0.8),
  tire: () => grime(mat(C.tire, { rough: 0.8 }), 0.4),
  glass: () => grime(mat(C.glassDark, { rough: 0.2 }), 0),
  /** Windows that glow at night. */
  litGlass: () => glows(grime(mat("#4a5560", { rough: 0.25, emissive: C.glassLit, emissiveIntensity: 0.03 }), 0), 1.2),
  lamp: () => glows(grime(mat("#fff4d6", { emissive: "#ffe2a8", emissiveIntensity: 0.5 }), 0), 2.5),
  ember: () => glows(grime(mat("#ff7a2a", { emissive: "#ff5a10", emissiveIntensity: 0.6 }), 0), 1.5),
  leaf: (c: string = C.leaf) => {
    const m = grime(mat(c, { rough: 0.85 }), 0.6);
    m.userData.foliage = true;
    return m;
  },
};
