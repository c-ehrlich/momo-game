import { THEME } from "../game/kits/vienna/theme";
import { styleLibrary } from "./library";
import type { Style } from "./types";

/**
 * The style the game uses in a world: `?style=<preset id>` wins everywhere, then the preset picked
 * for this world (or for every world) in the dev panel, then the world's own default. Presets come
 * from the library, so edits made in the dev panel show up.
 */
export function loadActiveStyle(world: string, worldStyle: string): Style {
  const id = new URLSearchParams(location.search).get("style");
  if (id) return styleLibrary.get(id);
  return styleLibrary.get(styleLibrary.chosen(world) ?? defaultStyle(worldStyle));
}

/** A world's own preset. Vienna's house themes (`game/kits/vienna/theme.ts`) come with a clearer light. */
export function defaultStyle(worldStyle: string) {
  return worldStyle === "vienna" && THEME ? "vienna-clear" : worldStyle;
}
