/** Progress saved in the browser. Every access is guarded: storage can be missing or blocked. */

const KEY = "momo.save.v1";

export interface SaveData {
  gifts: string[];
  stamps: string[];
  /** The world she was in last. */
  world?: string;
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as Partial<SaveData>;
      return {
        gifts: Array.isArray(d.gifts) ? d.gifts : [],
        stamps: Array.isArray(d.stamps) ? d.stamps : [],
        world: typeof d.world === "string" ? d.world : undefined,
      };
    }
  } catch {
    // Ignore: start fresh.
  }
  return { gifts: [], stamps: [] };
}

export function writeSave(d: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    // Ignore: progress just won't persist.
  }
}

/** `?reset` in the URL clears progress. */
export function maybeReset() {
  if (new URLSearchParams(location.search).has("reset")) {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Ignore.
    }
  }
}
