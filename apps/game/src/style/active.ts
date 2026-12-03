import { CLASSIC, mergeStyle, presetById } from "./presets";
import type { Style } from "./types";

const KEY = "momo.style.active";

/** The style the game uses: `?style=<preset id>` wins, then whatever the lab sent with "use in game". */
export function loadActiveStyle(): Style {
  const id = new URLSearchParams(location.search).get("style");
  if (id) return presetById(id);
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return mergeStyle(CLASSIC, JSON.parse(raw) as Style);
  } catch {
    // Ignore: fall back to the default.
  }
  return presetById(CLASSIC.id);
}

export function saveActiveStyle(s: Style) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Ignore.
  }
}
