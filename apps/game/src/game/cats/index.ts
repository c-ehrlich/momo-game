import { alley } from "./alley";
import { classic } from "./classic";
import { fluff } from "./fluff";
import { mochi } from "./mochi";
import type { CatModel, CatModelId } from "./types";

export type { CatModelId, CatParts, CatPose } from "./types";

/**
 * Spike: alternative cat models on the same animations. `?cat=mochi` (or `alley`, `fluff`,
 * `classic`) picks one for a visit; the dev panel's Anim tab switches live and remembers it.
 */
export const CAT_MODELS: Record<CatModelId, CatModel> = { classic, mochi, alley, fluff };
export const CAT_MODEL_IDS = Object.keys(CAT_MODELS) as CatModelId[];

const KEY = "momo.dev.cat.v1";
const known = (id: string | null): id is CatModelId => !!id && Object.hasOwn(CAT_MODELS, id);

let current: CatModelId = (() => {
  const url = new URLSearchParams(globalThis.location?.search).get("cat");
  if (known(url)) return url;
  try {
    const id = localStorage.getItem(KEY);
    if (known(id)) return id;
  } catch {
    // Ignore.
  }
  return "classic";
})();

/** The model the game's cats use. */
export const catModel = () => current;

export function setCatModel(id: CatModelId) {
  current = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Ignore.
  }
}
