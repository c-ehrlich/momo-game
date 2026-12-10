import { readDrawingSave, type DrawingSave } from "./drawing";

/** Progress saved in the browser. Every access is guarded: storage can be missing or blocked. */

const KEY = "momo.save.v1";
/** Progress kept under its own key by the part of the game that owns it (Jiji's field). A new game wipes these too. */
export const FIELD_KEY = "momo.field.v1";

export interface SaveData {
  gifts: string[];
  stamps: string[];
  /** Photo wishes she has a picture of (`snaps.ts`, `${world}.${id}`). */
  snaps: string[];
  /** The world she was in last. */
  world?: string;
  drawing?: DrawingSave;
  /** What she is wearing: an id from `MOMO_OUTFITS` (saves from before her closet have none). */
  outfit?: string;
  /** Her name, as she (or a grown-up) typed it on the first start. None yet: she gets asked. */
  name?: string;
  /** Story beats that have happened (`story.ts`): "camera" (Mama gave it to her), `finale.<world>`. */
  story: string[];
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as Partial<SaveData>;
      return {
        gifts: Array.isArray(d.gifts) ? d.gifts : [],
        stamps: Array.isArray(d.stamps) ? d.stamps : [],
        snaps: Array.isArray(d.snaps) ? d.snaps : [],
        world: typeof d.world === "string" ? d.world : undefined,
        drawing: readDrawingSave(d.drawing),
        outfit: typeof d.outfit === "string" ? d.outfit : undefined,
        name: typeof d.name === "string" && d.name.trim() ? d.name.trim() : undefined,
        // Saves from before the story already had the camera: they skip the intro.
        story: Array.isArray(d.story) ? d.story : ["camera"],
      };
    }
  } catch {
    // Ignore: start fresh.
  }
  return { gifts: [], stamps: [], snaps: [], story: [] };
}

export function writeSave(d: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    // Ignore: progress just won't persist.
  }
}

/** Forget all progress: gifts, stamps, her name and story, her outfit, where she was, and what grows in the field. */
export function clearSave() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(FIELD_KEY);
  } catch {
    // Ignore.
  }
}

/** `?reset` in the URL clears progress. */
export function maybeReset() {
  if (new URLSearchParams(location.search).has("reset")) clearSave();
}
