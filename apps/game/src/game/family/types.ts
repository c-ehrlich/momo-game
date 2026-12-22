/**
 * A grown-up (or any person) built from primitives: how they look (`PersonLook`) and what they
 * wear (`Outfit`). Lengths are meters unless noted; face positions are in head radii, measured
 * from the head's center (+x = their left, +y = up).
 */

export type EyeStyle = "dot" | "iris" | "smile" | "sleepy";
export type NoseStyle = "none" | "dot" | "button" | "long";
export type MouthStyle = "smile" | "soft" | "grin";
/** `wavy`: a soft perm, curly on top, fanning out to the jaw. */
export type HairCut = "messy" | "short" | "bob" | "wavy" | "bun" | "halfUp" | "shoulder" | "long";
export type GlassesStyle = "none" | "round" | "panto" | "square";
export type BeardStyle = "none" | "stubble" | "short";

export interface PersonLook {
  /** Top of the head (not the hair), in meters. */
  height: number;
  skin: string;
  head: {
    /** 1 = Momo's head size (0.27 m radius). */
    size: number;
    width: number;
    length: number;
    /** Longer, narrower chin. 0 = perfectly round. */
    jaw: number;
    ears: boolean;
    /** Cheek blush size. 0 = none. */
    blush: number;
    blushColor: string;
  };
  eyes: {
    style: EyeStyle;
    size: number;
    spacing: number;
    y: number;
    tilt: number;
    color: string;
    lashes: boolean;
    shine: boolean;
  };
  brows: { thick: number; y: number; tilt: number; arch: number; length: number; color: string };
  nose: { style: NoseStyle; size: number; y: number };
  mouth: { style: MouthStyle; width: number; y: number };
  hair: {
    style: HairCut;
    color: string;
    volume: number;
    /** Long styles: 0 = chin, 1 = well past the shoulders. */
    length: number;
    /** How far the fringe comes down over the forehead. */
    fringe: number;
    /** Where the parting is: -1 = their right, 0 = middle, 1 = their left. */
    part: number;
    mess: number;
    /** Height of the hairline on the forehead (head radii). */
    hairline: number;
  };
  glasses: { style: GlassesStyle; color: string; size: number; thick: number };
  beard: { style: BeardStyle; color: string; amount: number };
  body: {
    /** Half-widths in meters. */
    shoulders: number;
    hips: number;
    /** Waist as a fraction of the narrower of shoulders and hips. */
    waist: number;
    /** Hip height as a fraction of shoulder height. */
    legs: number;
    /** Arm and leg thickness multiplier. */
    build: number;
  };
}

/** A yukata is a long wrapped dress with a sash (the accent color). */
export type TopKind = "tee" | "sweater" | "shirt" | "dress" | "yukata";
export type LayerKind = "denim" | "coat" | "cardigan";
export type BottomKind = "none" | "shorts" | "trousers" | "jeans" | "wide";
export type ShoeKind = "sneakers" | "flats" | "sandals" | "boots" | "loafers";
/** `randoseru` and `schoolHat` are Momo's (her school bag and yellow hat); grown-ups don't wear them. */
export type Extra = "pearls" | "goldChain" | "scarf" | "sunHat" | "beanie" | "cap" | "tote" | "randoseru" | "schoolHat";

/**
 * A whole outfit. Pieces are separate so mix and match can come later. Grown-ups are dressed by
 * `buildPerson`, Momo by `game/clothes.ts` (the same pieces, drawn chunkier for her small body).
 */
export interface Outfit {
  id: string;
  name: string;
  top: {
    kind: TopKind;
    color: string;
    sleeves: "none" | "short" | "long";
    collar: "crew" | "turtle" | "camp" | "boat";
    /** Little leaves or dots scattered over it (Hawaiian shirt), or "" for plain. */
    print: string;
    /** Dress only: hem as a fraction of the leg (0 = hips, 1 = ankles), and how much it flares. */
    hem: number;
    flare: number;
  };
  layer: { kind: LayerKind | "none"; color: string; inner: string; length: number };
  bottom: { kind: BottomKind; color: string; length: number };
  /** Bare legs under a dress or shorts: skin. Or tights. */
  legs: string;
  shoes: { kind: ShoeKind; color: string; sole: string };
  extras: Extra[];
  /** Color for the scarf, hat or bag. */
  accent: string;
}

export interface Person {
  id: "papa" | "mama" | "omi" | "jiji" | "baba" | "tobi";
  name: string;
  icon: string;
  look: PersonLook;
  outfits: Outfit[];
}
