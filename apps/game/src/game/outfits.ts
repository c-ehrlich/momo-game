import { outfit } from "./family/specs";
import type { Outfit } from "./family/types";
import { isMsgKey, t, type MsgKey } from "../i18n";

/** Momo's outfits are named by message key (the closet shows them to her); the family's by plain text. */
const momo = (id: string, name: MsgKey, o: Parameters<typeof outfit>[2]) => outfit(id, name, o);

/**
 * What hangs in Momo's closet. The same `Outfit` pieces her family wears (`family/types.ts`),
 * dressed onto her by `clothes.ts`. The first one is what she wears in a new game; the save
 * remembers the id of the one she picked, so ids must stay.
 */
export const MOMO_OUTFITS: Outfit[] = [
  momo("everyday", "outfit.everyday", {
    top: { kind: "dress", color: "#ff8fa3", hem: 0.2, flare: 0.5 },
    shoes: { kind: "sneakers", color: "#ffffff", sole: "#ffffff" },
    extras: ["randoseru"],
    accent: "#e0465c",
  }),
  momo("summer", "outfit.summer", {
    top: { kind: "dress", color: "#8fd0f2", sleeves: "none", print: "#ffffff", hem: 0.3, flare: 0.75 },
    shoes: { kind: "sandals", color: "#ff8a5c", sole: "#f3d9a4" },
    extras: ["sunHat"],
    accent: "#f6e2ae",
  }),
  momo("play", "outfit.play", {
    top: { kind: "tee", color: "#fff6dc", print: "#ff7b6b" },
    bottom: { kind: "shorts", color: "#5f7fae", length: 0.5 },
    shoes: { kind: "sneakers", color: "#ff6b5e", sole: "#ffffff" },
    extras: ["cap"],
    accent: "#ff6b5e",
  }),
  momo("school", "outfit.school", {
    top: { kind: "dress", color: "#3b4a86", collar: "camp", hem: 0.25, flare: 0.4 },
    legs: "#ffffff",
    shoes: { kind: "loafers", color: "#4a302a", sole: "#2e1f1b" },
    extras: ["schoolHat", "randoseru"],
    accent: "#e0465c",
  }),
  momo("rain", "outfit.rain", {
    top: { kind: "tee", color: "#ffb3c6" },
    layer: { kind: "coat", color: "#ffd23f", inner: "#ffb3c6", length: 0.42 },
    shoes: { kind: "boots", color: "#e8414f", sole: "#b52634" },
    extras: ["sunHat"],
    accent: "#ffd23f",
  }),
  momo("winter", "outfit.winter", {
    top: { kind: "sweater", color: "#f4ede0", sleeves: "long" },
    layer: { kind: "coat", color: "#d9495a", inner: "#f4ede0", length: 0.45 },
    legs: "#6b5a7a",
    shoes: { kind: "boots", color: "#8a5a3c", sole: "#5e3d2a" },
    extras: ["scarf", "beanie"],
    accent: "#fff3da",
  }),
  momo("yukata", "outfit.yukata", {
    top: { kind: "yukata", color: "#4d62b8", sleeves: "long", print: "#ffd1e0", hem: 0.55, flare: 0.15 },
    shoes: { kind: "sandals", color: "#e0465c", sole: "#b98552" },
    accent: "#ffcf4a",
  }),
  momo("pajamas", "outfit.pajamas", {
    top: { kind: "sweater", color: "#c7b8f5", sleeves: "long", collar: "camp", print: "#ffffff" },
    bottom: { kind: "trousers", color: "#c7b8f5", length: 1 },
    shoes: { kind: "flats", color: "#ffd1e0", sole: "#ffb3c6" },
  }),
];

export const DEFAULT_OUTFIT = MOMO_OUTFITS[0];

/** An outfit's name in the player's language (Momo's are message keys; family outfits keep theirs). */
export function outfitName(o: Outfit): string {
  return isMsgKey(o.name) ? t(o.name) : o.name;
}

/** The outfit with this id, or her everyday one (old saves have none; ids may go away). */
export function momoOutfit(id: string | undefined): Outfit {
  return MOMO_OUTFITS.find((o) => o.id === id) ?? DEFAULT_OUTFIT;
}
