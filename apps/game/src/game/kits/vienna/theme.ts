/**
 * Looks for Vienna's houses, to compare in the running level: picked in the dev panel (Look tab, saved
 * in this browser) or with `?vienna=<id>`, which wins when the page loads.
 *
 * - `now`: the kit as it was (pastel houses, painted timber shopfronts).
 * - `stone`: the same shapes in Vienna's stone colors.
 * - `ring`: stone colors plus Ringstraße stucco (columns, pediments, balusters, garlands, urns).
 * - `imperial`: Schönbrunn yellow and white, giant pilasters, curved Baroque window brows.
 * - `secession`: Otto Wagner's white and gold, green iron, and a house of painted flowers.
 * - `mix`: mostly stone, with a yellow, a gold and a flower house in between, like a real street.
 *
 * The colors follow the city's own study of historic façades (Werkstattbericht 85, "Farbgestaltung
 * historischer Fassaden in Wien", 2008): plaster imitates local building stone, so it's pale and low
 * in color, between yellow and a slightly reddish yellow, and the ornament has the wall's own color
 * or a lighter one. Schönbrunn yellow is the one stronger color.
 */
export type ThemeId = "now" | "stone" | "ring" | "imperial" | "secession" | "mix";

export type HouseKind = "ring" | "baroque" | "secession" | "flowers";

/** How one house is painted and dressed. */
export interface HouseLook {
  kind: HouseKind;
  wall: string;
  /** Stucco: the wall's own color, lighter. */
  trim: string;
  /** The banded ground floor. */
  base: string;
  roof: string;
  /** Window frames. */
  frame: string;
  /** Doors, shop frames. */
  timber: string;
  iron: string;
  awning: string;
}

export interface Theme {
  id: ThemeId;
  /** The new stucco pieces (`ornate.ts`) instead of the old plain windows. */
  ornate: boolean;
  houses: HouseLook[];
  /** The rounded corner house with the café. */
  corner: HouseLook;
  /** Plain walls between and behind the façades. */
  mass: string;
  trim: string;
  glass: string;
  /** Painted shopfronts (`stone` only: the others have arches in the wall). */
  shops: string[];
}

const ROOF = { brown: "#8a6f60", grey: "#8d9196", red: "#a5705a", copper: "#86b5a0" };
const BURGUNDY = "#8f2f3a";
const GREEN = "#4f7a5c";

const look = (kind: HouseKind, wall: string, trim: string, base: string, o: Partial<HouseLook> = {}): HouseLook => ({
  kind,
  wall,
  trim,
  base,
  roof: ROOF.brown,
  frame: "#f7f3ea",
  timber: "#4a3229",
  iron: "#3b3c3d",
  awning: "#b98a45",
  ...o,
});

// Stone: limestone, sandstone, pale grey, light and Schönbrunn yellow.
const LIME = look("ring", "#e2dacb", "#f6f1e7", "#d5ccbc", { awning: BURGUNDY });
const SAND = look("ring", "#dcc7a6", "#f3e7d1", "#cdb996", { roof: ROOF.red });
const GREY = look("ring", "#cfcdc8", "#eeece7", "#bfbdb8", { roof: ROOF.grey });
const PALE = look("ring", "#eed9a0", "#fbf3dc", "#dcc997", { roof: ROOF.brown, awning: GREEN });
const WHITE = look("ring", "#ece7dd", "#fffdf8", "#dad5ca", { roof: ROOF.grey, awning: BURGUNDY });

// Imperial: yellow walls with white stucco, white walls with yellow stucco.
const KAISER = look("baroque", "#f0c763", "#fdf6e4", "#f3ead5", { roof: ROOF.red, awning: BURGUNDY });
const KAISER_PALE = look("baroque", "#f6db94", "#fdf8ea", "#eadfc6", { roof: ROOF.brown, awning: GREEN });
const MICHAELER = look("baroque", "#f8f0dc", "#ecc573", "#ecdfc2", { roof: ROOF.brown, awning: BURGUNDY });

// Secession: smooth white plaster, green iron, gold.
const WAGNER = look("secession", "#f6f2e8", "#fffdf6", "#e6e1d5", { roof: ROOF.grey, iron: "#4d8069", awning: GREEN });
const WAGNER_GREEN = look("secession", "#dfe6d6", "#f8f8ee", "#cdd6c6", { roof: ROOF.grey, iron: "#4d8069" });
const MAJOLIKA = look("flowers", "#f7ede3", "#fffaf2", "#dfe3d8", { roof: ROOF.grey, iron: "#4d8069", awning: GREEN });

const stone = { trim: "#f3ecdd", glass: "#50606c", mass: "#e8dec9", shops: ["#4a3a30", "#6b2c30", "#3c3f3d"] };

const THEMES: Record<Exclude<ThemeId, "now">, Theme> = {
  stone: { id: "stone", ornate: false, houses: [LIME, PALE, GREY, KAISER, WHITE, SAND], corner: WHITE, ...stone },
  ring: { id: "ring", ornate: true, houses: [LIME, PALE, GREY, KAISER_PALE, WHITE, SAND], corner: WHITE, ...stone },
  imperial: {
    id: "imperial",
    ornate: true,
    houses: [KAISER, MICHAELER, KAISER_PALE, KAISER, WHITE, MICHAELER],
    corner: KAISER,
    ...stone,
    mass: "#f3e3b8",
  },
  mix: {
    id: "mix",
    ornate: true,
    houses: [LIME, KAISER, GREY, PALE, MAJOLIKA, WHITE, MICHAELER, SAND, WAGNER],
    corner: WHITE,
    ...stone,
  },
  secession: {
    id: "secession",
    ornate: true,
    houses: [WAGNER, MAJOLIKA, WAGNER_GREEN, LIME, MAJOLIKA, WAGNER],
    corner: WAGNER,
    ...stone,
  },
};

/** The choices for the dev panel. */
export const THEME_NAMES: Record<ThemeId, { name: string; about: string }> = {
  now: { name: "Classic", about: "Pastel houses with painted timber shopfronts" },
  stone: { name: "Stone colors", about: "The classic shapes in Vienna's stone colors" },
  ring: { name: "Ringstraße", about: "Stone colors, columns, pediments, balusters and urns" },
  imperial: { name: "Imperial yellow", about: "Schönbrunn yellow and white, wavy Baroque window brows" },
  secession: { name: "Jugendstil", about: "White and gold, and houses covered in painted flowers" },
  mix: { name: "Mix", about: "Mostly stone, with a yellow, a gold and a flower house in between" },
};

const KEY = "momo.dev.vienna.v1";
const isTheme = (id: string | null | undefined): id is ThemeId => !!id && Object.hasOwn(THEME_NAMES, id);
const themeOf = (id: ThemeId) => (id === "now" ? null : THEMES[id]);

/** `?vienna=` from the URL, or null. */
export const urlTheme = (() => {
  const id = new URLSearchParams(globalThis.location?.search).get("vienna");
  return isTheme(id) ? id : null;
})();

function savedTheme(): ThemeId {
  try {
    const id = localStorage.getItem(KEY);
    return isTheme(id) ? id : "now";
  } catch {
    return "now";
  }
}

/** The theme houses are built with, or null for the kit as it was. Builders read it while they build. */
export let THEME: Theme | null = themeOf(urlTheme ?? savedTheme());

export const themeId = (): ThemeId => THEME?.id ?? "now";

/** Pick a theme and remember it in this browser. Levels already built keep theirs until they're built again. */
export function setTheme(id: ThemeId) {
  THEME = themeOf(id);
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Not saved: it lasts for the visit.
  }
}

/** The stronger accent on the Baroque gable house, toned down next to a theme's houses. */
export const BAROQUE_ACCENT = "#ecc573";

/** The house look for a wall color of the old palette (pieces the level places one by one). */
export function lookFor(wall: string): HouseLook {
  const t = THEME!;
  return t.houses.find((h) => h.wall === wall) ?? t.houses[wall.charCodeAt(2) % t.houses.length];
}
