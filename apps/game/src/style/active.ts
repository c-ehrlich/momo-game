import { CLASSIC, mergeStyle, presetById } from "./presets";
import type { Style } from "./types";

const KEY = "momo.style.active";

/**
 * The style the game uses in a world: `?style=<preset id>` wins everywhere. Otherwise each world has
 * its own preset (`worldStyle`); in Japan, the sandbox the style lab shows, a style sent from the lab
 * with "Play with this style" takes its place.
 */
export function loadActiveStyle(worldStyle = CLASSIC.id, allowLab = true): Style {
  const id = new URLSearchParams(location.search).get("style");
  if (id) return presetById(id);
  if (!allowLab) return presetById(worldStyle);
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return mergeStyle(CLASSIC, JSON.parse(raw) as Style);
  } catch {
    // Ignore: fall back to the default.
  }
  return presetById(worldStyle);
}

export function saveActiveStyle(s: Style) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Ignore.
  }
}
