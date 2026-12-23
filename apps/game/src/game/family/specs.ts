import type { Outfit, Person, PersonLook } from "./types";

/** Defaults every outfit starts from, so each one below only says what's special about it. */
export function outfit(
  id: string,
  name: string,
  o: Partial<Omit<Outfit, "id" | "name" | "top">> & { top: Partial<Outfit["top"]> },
): Outfit {
  return {
    id,
    name,
    top: { kind: "tee", color: "#9a9ca3", sleeves: "short", collar: "crew", print: "", hem: 0.5, flare: 0.2, ...o.top },
    layer: o.layer ?? { kind: "none", color: "#5d7fae", inner: "#ffffff", length: 0 },
    bottom: o.bottom ?? { kind: "none", color: "#2b2b30", length: 1 },
    legs: o.legs ?? "",
    shoes: o.shoes ?? { kind: "sneakers", color: "#f4f2ee", sole: "#ffffff" },
    extras: o.extras ?? [],
    accent: o.accent ?? "#c94f4f",
  };
}

const DENIM_LIGHT = "#8fb0d6";
const DENIM = "#5f7fae";
const DENIM_DARK = "#3a4d72";

const PAPA_LOOK: PersonLook = {
  height: 1.85,
  skin: "#f6d0bb",
  head: { size: 1, width: 0.97, length: 1.06, jaw: 0.75, ears: true, blush: 0.6, blushColor: "#f4a6a0" },
  eyes: {
    style: "sleepy",
    size: 0.85,
    spacing: 0.33,
    y: -0.06,
    tilt: -0.05,
    color: "#7d8a55",
    lashes: false,
    shine: true,
  },
  brows: { thick: 1.25, y: 0.21, tilt: -0.06, arch: 0.25, length: 1.1, color: "#3f2e24" },
  nose: { style: "long", size: 0.85, y: -0.2 },
  mouth: { style: "soft", width: 1.15, y: -0.44 },
  hair: {
    style: "messy",
    color: "#4a3629",
    volume: 1.05,
    length: 0,
    fringe: 0.45,
    part: 0.6,
    mess: 0.85,
    hairline: 0.42,
  },
  glasses: { style: "panto", color: "#ecc2ad", size: 1, thick: 1.1 },
  beard: { style: "stubble", color: "#4b3b33", amount: 0.7 },
  body: { shoulders: 0.235, hips: 0.165, waist: 0.95, legs: 0.6, build: 1.1 },
};

/**
 * Tobi, Papa's younger brother in Vienna: the same brown, messy hair, sleepy eyes and long nose, but
 * a little shorter and rounder, without glasses, and with a short beard, rosy cheeks and a grin.
 */
const TOBI_LOOK: PersonLook = {
  height: 1.79,
  skin: "#f7d2bb",
  head: { size: 1, width: 1.01, length: 1.03, jaw: 0.6, ears: true, blush: 0.95, blushColor: "#f39c92" },
  eyes: {
    style: "sleepy",
    size: 0.95,
    spacing: 0.34,
    y: -0.06,
    tilt: 0.02,
    color: "#5f86a8",
    lashes: false,
    shine: true,
  },
  brows: { thick: 1.3, y: 0.23, tilt: -0.12, arch: 0.4, length: 1.05, color: "#5d3d26" },
  nose: { style: "long", size: 0.8, y: -0.2 },
  mouth: { style: "grin", width: 1.15, y: -0.43 },
  hair: {
    style: "messy",
    color: "#7a4e30",
    volume: 1.2,
    length: 0,
    fringe: 0.6,
    part: -0.5,
    mess: 1,
    hairline: 0.4,
  },
  glasses: { style: "none", color: "#2b2b30", size: 1, thick: 1 },
  beard: { style: "short", color: "#80502f", amount: 0.8 },
  body: { shoulders: 0.235, hips: 0.175, waist: 1, legs: 0.6, build: 1.15 },
};

const MAMA_LOOK: PersonLook = {
  height: 1.7,
  skin: "#f5d6bd",
  head: { size: 0.98, width: 1.02, length: 1.0, jaw: 0.4, ears: false, blush: 1, blushColor: "#f7a3a6" },
  eyes: {
    style: "smile",
    size: 0.95,
    spacing: 0.34,
    y: -0.07,
    tilt: 0.08,
    color: "#3a2620",
    lashes: true,
    shine: true,
  },
  brows: { thick: 0.85, y: 0.22, tilt: -0.05, arch: 0.35, length: 1, color: "#2c1f1a" },
  nose: { style: "dot", size: 0.9, y: -0.2 },
  mouth: { style: "grin", width: 1.1, y: -0.42 },
  hair: {
    style: "bob",
    color: "#2b1e19",
    volume: 0.9,
    length: 0.35,
    fringe: 0.55,
    part: -0.5,
    mess: 0.25,
    hairline: 0.4,
  },
  glasses: { style: "none", color: "#2b2b30", size: 1, thick: 1 },
  beard: { style: "none", color: "#2b1e19", amount: 0 },
  body: { shoulders: 0.19, hips: 0.175, waist: 0.86, legs: 0.6, build: 0.95 },
};

const OMI_LOOK: PersonLook = {
  height: 1.7,
  skin: "#f7d4c2",
  head: { size: 1, width: 1.02, length: 1.0, jaw: 0.45, ears: false, blush: 0.9, blushColor: "#f2a39a" },
  eyes: { style: "iris", size: 0.9, spacing: 0.34, y: -0.07, tilt: -0.04, color: "#5b88b8", lashes: true, shine: true },
  brows: { thick: 0.8, y: 0.22, tilt: -0.1, arch: 0.45, length: 1, color: "#a98d6a" },
  nose: { style: "button", size: 0.9, y: -0.21 },
  mouth: { style: "smile", width: 1.15, y: -0.42 },
  hair: {
    style: "shoulder",
    color: "#efe1bf",
    volume: 1.1,
    length: 0.5,
    fringe: 0.6,
    part: -0.7,
    mess: 0.3,
    hairline: 0.42,
  },
  glasses: { style: "none", color: "#c9a26b", size: 1, thick: 1 },
  beard: { style: "none", color: "#efe1bf", amount: 0 },
  body: { shoulders: 0.19, hips: 0.18, waist: 0.9, legs: 0.6, build: 0.95 },
};

/** じいじ: Momo's grandfather in Konan. Shorter, with a full head of white, wavy hair and a kind, squinty smile. */
const JIJI_LOOK: PersonLook = {
  height: 1.66,
  skin: "#eec3a0",
  head: { size: 1.02, width: 1.0, length: 1.04, jaw: 0.55, ears: true, blush: 0.5, blushColor: "#e9a08c" },
  eyes: {
    style: "smile",
    size: 0.8,
    spacing: 0.33,
    y: -0.08,
    tilt: -0.04,
    color: "#3a2a22",
    lashes: false,
    shine: false,
  },
  brows: { thick: 1.1, y: 0.2, tilt: -0.12, arch: 0.3, length: 1.05, color: "#b9b4ab" },
  nose: { style: "button", size: 1.05, y: -0.2 },
  mouth: { style: "smile", width: 1.1, y: -0.44 },
  hair: {
    style: "messy",
    color: "#e9e6df",
    volume: 0.95,
    length: 0,
    fringe: 0.3,
    part: 0.3,
    mess: 0.7,
    hairline: 0.5,
  },
  glasses: { style: "none", color: "#2b2b30", size: 1, thick: 1 },
  beard: { style: "none", color: "#d9d6cf", amount: 0 },
  body: { shoulders: 0.215, hips: 0.17, waist: 0.97, legs: 0.58, build: 1.0 },
};

/**
 * ばあば: Momo's grandmother in Konan. Small and a little round, with a soft, wavy perm in warm
 * brown (fluffy on top, fanning out to the jaw), a kind squint, and high-necked knits.
 */
const BABA_LOOK: PersonLook = {
  height: 1.5,
  skin: "#efc8a6",
  head: { size: 0.98, width: 0.97, length: 1.06, jaw: 0.62, ears: false, blush: 0.35, blushColor: "#e9a08c" },
  eyes: {
    style: "smile",
    size: 0.72,
    spacing: 0.32,
    y: -0.09,
    tilt: -0.06,
    color: "#3a2a22",
    lashes: false,
    shine: false,
  },
  brows: { thick: 0.75, y: 0.19, tilt: -0.1, arch: 0.35, length: 0.95, color: "#4a3a30" },
  nose: { style: "button", size: 1.0, y: -0.21 },
  mouth: { style: "smile", width: 0.95, y: -0.45 },
  hair: {
    style: "wavy",
    color: "#5e4334",
    volume: 1.1,
    length: 0.1,
    fringe: 0.45,
    part: 0.7,
    mess: 0.7,
    hairline: 0.45,
  },
  glasses: { style: "none", color: "#2b2b30", size: 1, thick: 1 },
  beard: { style: "none", color: "#5e4334", amount: 0 },
  body: { shoulders: 0.185, hips: 0.19, waist: 1.0, legs: 0.56, build: 1.0 },
};

export const FAMILY: Person[] = [
  {
    id: "papa",
    name: "パパ",
    icon: "👓",
    look: PAPA_LOOK,
    outfits: [
      outfit("everyday", "いつも", {
        top: { kind: "tee", color: "#9b9da3" },
        bottom: { kind: "shorts", color: "#26262b", length: 0.45 },
        shoes: { kind: "sneakers", color: "#f2f0ec", sole: "#ffffff" },
      }),
      outfit("trousers", "ズボン", {
        top: { kind: "tee", color: "#8d8f96" },
        bottom: { kind: "trousers", color: "#232328", length: 1 },
        shoes: { kind: "sneakers", color: "#34343a", sole: "#f2f0ec" },
      }),
      outfit("bangkok", "バンコク", {
        top: { kind: "shirt", color: "#ead9bf", collar: "camp", print: "#7c9a6a" },
        bottom: { kind: "shorts", color: "#7b7466", length: 0.45 },
        shoes: { kind: "sandals", color: "#4a3a2e", sole: "#3a2e25" },
      }),
      outfit("winter", "ふゆ", {
        top: { kind: "sweater", color: "#7a7d84", sleeves: "long" },
        layer: { kind: "coat", color: "#33465e", inner: "#7a7d84", length: 0.55 },
        bottom: { kind: "trousers", color: "#232328", length: 1 },
        shoes: { kind: "boots", color: "#5a4030", sole: "#2e231c" },
        extras: ["scarf", "beanie"],
        accent: "#c4553f",
      }),
      outfit("yukata", "ゆかた", {
        top: { kind: "yukata", color: "#3d5a80", sleeves: "long", print: "#e8eef5", hem: 0.86, flare: 0.05 },
        shoes: { kind: "sandals", color: "#1f2f45", sole: "#b98552" },
        accent: "#1f2f45",
      }),
    ],
  },
  {
    id: "mama",
    name: "ママ",
    icon: "🧶",
    look: MAMA_LOOK,
    outfits: [
      outfit("knit", "セーター", {
        top: { kind: "sweater", color: "#f1e6d2", sleeves: "long" },
        bottom: { kind: "jeans", color: DENIM, length: 1 },
        shoes: { kind: "sneakers", color: "#f6f4ef", sole: "#ffffff" },
      }),
      outfit("denim", "ジャケット", {
        top: { kind: "sweater", color: "#e9dcc7", sleeves: "long", collar: "turtle" },
        layer: { kind: "denim", color: DENIM_LIGHT, inner: "#e9dcc7", length: 0 },
        bottom: { kind: "wide", color: "#2c2c31", length: 1 },
        shoes: { kind: "loafers", color: "#3b2c25", sole: "#2a201b" },
      }),
      outfit("lilac", "むらさき", {
        top: { kind: "sweater", color: "#c9b8de", sleeves: "long" },
        bottom: { kind: "jeans", color: DENIM_DARK, length: 1 },
        shoes: { kind: "sneakers", color: "#f6f4ef", sole: "#ffffff" },
        extras: ["tote"],
        accent: "#e8dcc4",
      }),
      outfit("summer", "なつ", {
        top: { kind: "tee", color: "#fbfaf6" },
        layer: { kind: "denim", color: DENIM, inner: "#fbfaf6", length: 0 },
        bottom: { kind: "jeans", color: DENIM_LIGHT, length: 1 },
        shoes: { kind: "sandals", color: "#c9a27a", sole: "#a07c58" },
      }),
      outfit("yukata", "ゆかた", {
        top: { kind: "yukata", color: "#f3b7c6", sleeves: "long", print: "#ffffff", hem: 0.86, flare: 0.05 },
        shoes: { kind: "sandals", color: "#b5405f", sole: "#b98552" },
        accent: "#b5405f",
      }),
    ],
  },
  {
    id: "omi",
    name: "オミ",
    icon: "📿",
    look: OMI_LOOK,
    outfits: [
      outfit("navy", "ドレス", {
        top: { kind: "dress", color: "#27324f", sleeves: "none", collar: "crew", hem: 0.45, flare: 0.12 },
        legs: "",
        shoes: { kind: "flats", color: "#d9b9a0", sole: "#b8977d" },
        extras: ["pearls"],
      }),
      outfit("black", "くろ", {
        top: { kind: "dress", color: "#26252a", sleeves: "short", collar: "boat", hem: 0.5, flare: 0.1 },
        shoes: { kind: "flats", color: "#26252a", sole: "#1a191d" },
        extras: ["pearls", "goldChain"],
      }),
      outfit("summer", "なつ", {
        top: { kind: "dress", color: "#a9c6e4", sleeves: "short", collar: "crew", hem: 0.5, flare: 0.18 },
        shoes: { kind: "sandals", color: "#e9dcc8", sole: "#c8b49a" },
        extras: ["pearls", "sunHat"],
        accent: "#f1e3c2",
      }),
      outfit("coat", "コート", {
        top: { kind: "dress", color: "#27324f", sleeves: "long", collar: "crew", hem: 0.45, flare: 0.12 },
        layer: { kind: "coat", color: "#c8a57a", inner: "#27324f", length: 0.5 },
        shoes: { kind: "boots", color: "#3a2a22", sole: "#241a15" },
        extras: ["pearls", "scarf"],
        accent: "#b23a48",
      }),
      outfit("yukata", "ゆかた", {
        top: { kind: "yukata", color: "#8fc1c4", sleeves: "long", print: "#ffffff", hem: 0.86, flare: 0.05 },
        shoes: { kind: "sandals", color: "#e8a13c", sole: "#b98552" },
        accent: "#e8a13c",
      }),
    ],
  },
  {
    id: "jiji",
    name: "じいじ",
    icon: "🍅",
    look: JIJI_LOOK,
    outfits: [
      // In the field: navy tee, olive work trousers, a white tenugui towel round his neck.
      outfit("field", "はたけ", {
        top: { kind: "tee", color: "#2c3a5c" },
        bottom: { kind: "trousers", color: "#6f7350", length: 1 },
        shoes: { kind: "sneakers", color: "#2f3f63", sole: "#f2efe8" },
        extras: ["scarf"],
        accent: "#f6f3ec",
      }),
      outfit("jacket", "おでかけ", {
        top: { kind: "shirt", color: "#e8ecef", collar: "camp", print: "" },
        layer: { kind: "coat", color: "#25272c", inner: "#e8ecef", length: 0.25 },
        bottom: { kind: "trousers", color: "#6f7350", length: 1 },
        shoes: { kind: "loafers", color: "#2f3f63", sole: "#f2efe8" },
      }),
      outfit("yukata", "ゆかた", {
        top: { kind: "yukata", color: "#6b7a6a", sleeves: "long", print: "", hem: 0.86, flare: 0.05 },
        shoes: { kind: "sandals", color: "#2f3a30", sole: "#b98552" },
        accent: "#2f3a30",
      }),
    ],
  },
  {
    id: "baba",
    name: "ばあば",
    icon: "🧣",
    look: BABA_LOOK,
    outfits: [
      // High-necked knits: burgundy, oatmeal (with her shoulder bag), grey; black to go out.
      outfit("burgundy", "えんじ", {
        top: { kind: "sweater", color: "#7b2f37", sleeves: "long", collar: "turtle" },
        bottom: { kind: "trousers", color: "#2c3550", length: 1 },
        shoes: { kind: "flats", color: "#3a3a3f", sole: "#2a2a2e" },
      }),
      outfit("oatmeal", "ベージュ", {
        top: { kind: "sweater", color: "#d8d0c2", sleeves: "long", collar: "turtle" },
        bottom: { kind: "trousers", color: "#3b3a40", length: 1 },
        shoes: { kind: "flats", color: "#3a3a3f", sole: "#2a2a2e" },
        extras: ["tote"],
        accent: "#3a3330",
      }),
      outfit("knit", "グレー", {
        top: { kind: "sweater", color: "#6f6c6a", sleeves: "long", collar: "turtle" },
        bottom: { kind: "trousers", color: "#2c3550", length: 1 },
        shoes: { kind: "flats", color: "#3a3a3f", sole: "#2a2a2e" },
      }),
      outfit("black", "おでかけ", {
        top: { kind: "sweater", color: "#232326", sleeves: "long" },
        bottom: { kind: "trousers", color: "#2a2a2e", length: 1 },
        shoes: { kind: "loafers", color: "#2e2622", sole: "#1f1a17" },
      }),
      outfit("yukata", "ゆかた", {
        top: { kind: "yukata", color: "#b79ae0", sleeves: "long", print: "#fff6ff", hem: 0.86, flare: 0.05 },
        shoes: { kind: "sandals", color: "#f0c45a", sole: "#b98552" },
        accent: "#f0c45a",
      }),
    ],
  },
  {
    id: "tobi",
    name: "トビ",
    icon: "🧣",
    look: TOBI_LOOK,
    outfits: [
      outfit("winter", "ふゆ", {
        top: { kind: "sweater", color: "#e8dcc4", sleeves: "long", collar: "turtle" },
        layer: { kind: "coat", color: "#4d7a5c", inner: "#e8dcc4", length: 0.4 },
        bottom: { kind: "jeans", color: DENIM_DARK, length: 1 },
        shoes: { kind: "boots", color: "#8a5a34", sole: "#3a2a1e" },
        extras: ["scarf"],
        accent: "#e9a83a",
      }),
      outfit("everyday", "いつも", {
        top: { kind: "sweater", color: "#d98a3d", sleeves: "long" },
        bottom: { kind: "jeans", color: DENIM, length: 1 },
        shoes: { kind: "sneakers", color: "#f2f0ec", sole: "#ffffff" },
      }),
      outfit("yukata", "ゆかた", {
        top: { kind: "yukata", color: "#c9673f", sleeves: "long", print: "#ffe3c2", hem: 0.86, flare: 0.05 },
        shoes: { kind: "sandals", color: "#4a2c1c", sole: "#b98552" },
        accent: "#4a2c1c",
      }),
    ],
  },
];

export function personById(id: string) {
  return FAMILY.find((p) => p.id === id);
}
