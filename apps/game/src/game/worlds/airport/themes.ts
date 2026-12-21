import type { Locale, MsgKey } from "../../../i18n";
import type { AirportId, CityId } from "../types";
import type { Livery } from "./planes";

export type AirportThemeId = AirportId;

/** Food stalls in the airside food court. Each kind has its own little props on the counter. */
export type FoodKind = "ramen" | "takoyaki" | "padThai" | "coconut" | "sausages" | "wafers";
/** The café upstairs before security, with tables to sit at. */
export type CafeKind = "melonpan" | "thaiTea" | "strudel";

export interface Stall {
  kind: FoodKind;
  sign: MsgKey;
  /** The action button's icon when buying. */
  icon: string;
  color: string;
}

/**
 * Everything that makes one airport look like its city. The floor plan is the same everywhere
 * (`layout.ts`); a theme swaps the roof, colors, signs, the train, the food and the centerpiece in
 * the check-in hall.
 */
export interface AirportTheme {
  id: AirportThemeId;
  city: CityId;
  /** Passport stamp, from the registry. */
  stamp: string;
  /** Signs that physically stand in Japan stay Japanese; elsewhere they follow the setting (null). */
  signs: Locale | null;
  roof: "wing" | "truss" | "box";
  outside: "sea" | "tropical" | "fields";
  centerpiece: "plane" | "serpent" | "wheel";
  plants: "pine" | "palm" | "geranium";
  colors: {
    floor: string;
    /** The walkway stripe down the halls. */
    band: string;
    /** Back walls and stall walls. */
    wall: string;
    column: string;
    accent: string;
    accent2: string;
    seat: string;
    signBg: string;
    signFg: string;
    /** Frames: mullions, door frames, railings. */
    frame: string;
  };
  train: { body: string; stripe: string; nose: string };
  /** Check-in agents, officers and vendors. */
  staff: { skin: string[]; hair: string[]; uniform: string; cap: string };
  stalls: [Stall, Stall];
  cafe: { kind: CafeKind; sign: MsgKey; icon: string; color: string };
  shop: { color: string; box: string };
  liveries: Livery[];
}

export const THEMES: Record<AirportThemeId, AirportTheme> = {
  kix: {
    id: "kix",
    city: "japan",
    stamp: "kix-airport",
    signs: "ja",
    roof: "wing",
    outside: "sea",
    centerpiece: "plane",
    plants: "pine",
    colors: {
      floor: "#eef0ec",
      band: "#cfe3f0",
      wall: "#f4f1ea",
      column: "#e8edf2",
      accent: "#3f7fd6",
      accent2: "#ff8a5c",
      seat: "#3f7fd6",
      signBg: "#2f3a4a",
      signFg: "#ffd166",
      frame: "#8e9cab",
    },
    train: { body: "#2a3d8f", stripe: "#ffd166", nose: "#2a3d8f" },
    staff: { skin: ["#f2c6a6", "#eab994"], hair: ["#2b1d1b", "#3b2a24"], uniform: "#2f4f8f", cap: "#2f4f8f" },
    stalls: [
      { kind: "ramen", sign: "sign.ramen", icon: "🍜", color: "#e0526b" },
      { kind: "takoyaki", sign: "sign.takoyaki", icon: "🐙", color: "#ff8a5c" },
    ],
    cafe: {
      kind: "melonpan",
      sign: "sign.cafe",
      icon: "🥐",
      color: "#3d4a3f",
    },
    shop: { color: "#ff8a5c", box: "#ff8a5c" },
    liveries: [
      { fin: "#ff6f91", stripe: "#ff6f91", engine: "#ffffff" },
      { fin: "#2f7de1", stripe: "#2f7de1", engine: "#c3ccd5" },
      { fin: "#ffb020", stripe: "#ff7a3c", engine: "#ffffff" },
    ],
  },
  bkk: {
    id: "bkk",
    city: "bangkok",
    stamp: "bkk-airport",
    signs: null,
    roof: "truss",
    outside: "tropical",
    centerpiece: "serpent",
    plants: "palm",
    colors: {
      floor: "#f3ece0",
      band: "#ead9b8",
      wall: "#fbf3e4",
      column: "#d9dde2",
      accent: "#7a4fb5",
      accent2: "#e8b23a",
      seat: "#8a5cc4",
      signBg: "#3b2a55",
      signFg: "#ffd36b",
      frame: "#9aa0a8",
    },
    train: { body: "#f4f6f8", stripe: "#d8343f", nose: "#2b4f9e" },
    staff: {
      skin: ["#d9a77e", "#c99570", "#e2b48c"],
      hair: ["#1f1715", "#2b1d1b"],
      uniform: "#5a3d8a",
      cap: "#5a3d8a",
    },
    stalls: [
      {
        kind: "padThai",
        sign: "sign.padThai",
        icon: "🍜",
        color: "#e8622a",
      },
      {
        kind: "coconut",
        sign: "sign.coconut",
        icon: "🥥",
        color: "#3fa37a",
      },
    ],
    cafe: { kind: "thaiTea", sign: "sign.thaiTea", icon: "🧋", color: "#c8682a" },
    shop: { color: "#7a4fb5", box: "#2bb673" },
    liveries: [
      { fin: "#7a4fb5", stripe: "#e8b23a", engine: "#ffffff" },
      { fin: "#2bb673", stripe: "#2bb673", engine: "#c3ccd5" },
      { fin: "#e8622a", stripe: "#7a4fb5", engine: "#ffffff" },
    ],
  },
  vie: {
    id: "vie",
    city: "vienna",
    stamp: "vie-airport",
    signs: null,
    roof: "box",
    outside: "fields",
    centerpiece: "wheel",
    plants: "geranium",
    colors: {
      floor: "#ecebe8",
      band: "#d9d4cc",
      wall: "#f7f5f0",
      column: "#f2f2f2",
      accent: "#c8102e",
      accent2: "#3b4a5a",
      seat: "#c8102e",
      signBg: "#2e3440",
      signFg: "#ffffff",
      frame: "#7b8794",
    },
    train: { body: "#f2f4f2", stripe: "#3fa34d", nose: "#2f7d3a" },
    staff: {
      skin: ["#f4d2bc", "#ecc3a6", "#f7dccb"],
      hair: ["#6b4a2e", "#c9a26b", "#3b2a24"],
      uniform: "#2e3440",
      cap: "#c8102e",
    },
    stalls: [
      { kind: "sausages", sign: "sign.sausages", icon: "🌭", color: "#c8102e" },
      {
        kind: "wafers",
        sign: "sign.wafers",
        icon: "🧇",
        color: "#f08aa8",
      },
    ],
    cafe: {
      kind: "strudel",
      sign: "sign.cake",
      icon: "🍰",
      color: "#6b3e2e",
    },
    shop: {
      color: "#c8102e",
      box: "#bfe4ff",
    },
    liveries: [
      { fin: "#c8102e", stripe: "#c8102e", engine: "#ffffff" },
      { fin: "#2f7de1", stripe: "#ffb020", engine: "#c3ccd5" },
      { fin: "#3b4a5a", stripe: "#c8102e", engine: "#ffffff" },
    ],
  },
};
