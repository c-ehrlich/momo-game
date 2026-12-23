import { readDrawingSave, type DrawingSave } from "./drawing";
import { photos } from "./photoStore";

/**
 * Progress saved in the browser, in one of three save slots (picked on the title screen). Every
 * access is guarded: storage can be missing or blocked.
 *
 * Slot 1 keeps the keys from before there were slots (`momo.save.v1`, `momo.field.v1`), so old
 * progress shows up there; slots 2 and 3 add a suffix (`momo.save.v1.2`). `momo.slot.v1` remembers
 * the slot she played last, which the title screen loads behind itself.
 */

export const SLOTS = 3;
const SLOT_KEY = "momo.slot.v1";
const suffix = (slot: number) => (slot === 0 ? "" : `.${slot + 1}`);
const saveKey = (slot: number) => `momo.save.v1${suffix(slot)}`;

let slot = readSlot();

function readSlot() {
  try {
    const n = Number(localStorage.getItem(SLOT_KEY));
    return Number.isInteger(n) && n >= 0 && n < SLOTS ? n : 0;
  } catch {
    return 0;
  }
}

/** The slot being played (0-based). */
export function activeSlot() {
  return slot;
}

/** Play in another slot from now on (and remember it as the last one). */
export function useSlot(s: number) {
  slot = s;
  try {
    localStorage.setItem(SLOT_KEY, String(s));
  } catch {
    // Ignore.
  }
}

/** Where Jiji's field keeps its progress for a slot (the field owns it; a new game wipes it too). */
export const fieldKey = (s = slot) => `momo.field.v1${suffix(s)}`;

export interface SaveData {
  stamps: string[];
  /** Photo wishes she has a picture of (`snaps.ts`, `${world}.${id}`). */
  snaps: string[];
  /** The world she was in last. */
  world?: string;
  drawing?: DrawingSave;
  /** What she is wearing: an id from `MOMO_OUTFITS` (saves from before her closet have none). */
  outfit?: string;
  /** The name she gave her character (`hero.ts`); saves from before names have none and ask for one. */
  name?: string;
  /** Story beats that have happened (`story.ts`): "camera" (Mama gave it to her), `finale.<world>`. */
  story: string[];
  /**
   * Photos the story keeps, by name (`Story.keepsake`): PhotoStore ids. `intro` is her selfie with
   * Mama, a quest's id the photo it ended in. Saves from before had `mamaSelfie` and `dinnerPhoto`.
   */
  keepsakes: Record<string, string>;
  /**
   * What she chose in quests (`Quests.choose`), by `<quest>.<key>`: the scarecrow's face, what went
   * in her suitcase. Saves from before have none.
   */
  picks?: Record<string, string>;
  /** When this slot was last saved (ms since epoch). */
  played?: number;
}

/**
 * Airports used to have stamps of their own. Now each city has one, given when she lands there, so
 * Bangkok's and Vienna's airport stamps become the city's. Kansai's could be had just by leaving
 * home, so it doesn't count as Konan's.
 */
const OLD_STAMPS: Record<string, string | null> = {
  "kix-airport": null,
  "bkk-airport": "bangkok-skytrain",
  "vie-airport": "vienna-tram",
};

function readPicks(d: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (d && typeof d === "object")
    for (const [k, v] of Object.entries(d as Record<string, unknown>)) if (typeof v === "string") out[k] = v;
  return out;
}

function readStamps(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const now = ids.map((id) => (id in OLD_STAMPS ? OLD_STAMPS[id] : id)).filter((id) => typeof id === "string");
  return [...new Set(now)];
}

/** Keepsake photo ids by name, including the two that had fields of their own before. */
function readKeepsakes(d: Partial<SaveData> & { mamaSelfie?: unknown; dinnerPhoto?: unknown }) {
  const out: Record<string, string> = {};
  if (typeof d.mamaSelfie === "string" && d.mamaSelfie) out.intro = d.mamaSelfie;
  if (typeof d.dinnerPhoto === "string" && d.dinnerPhoto) out.dinner = d.dinnerPhoto;
  if (d.keepsakes && typeof d.keepsakes === "object")
    for (const [k, v] of Object.entries(d.keepsakes)) if (typeof v === "string" && v) out[k] = v;
  return out;
}

function read(s: number): SaveData | null {
  try {
    const raw = localStorage.getItem(saveKey(s));
    if (raw) {
      const d = JSON.parse(raw) as Partial<SaveData>;
      return {
        stamps: readStamps(d.stamps),
        snaps: Array.isArray(d.snaps) ? d.snaps : [],
        world: typeof d.world === "string" ? d.world : undefined,
        drawing: readDrawingSave(d.drawing),
        outfit: typeof d.outfit === "string" ? d.outfit : undefined,
        name: typeof d.name === "string" && d.name ? d.name : undefined,
        // Saves from before the story already had the camera: they skip the intro.
        story: Array.isArray(d.story) ? d.story.filter((b): b is string => typeof b === "string") : ["camera"],
        keepsakes: readKeepsakes(d),
        picks: readPicks(d.picks),
        played: typeof d.played === "number" ? d.played : undefined,
      };
    }
  } catch {
    // Ignore: start fresh.
  }
  return null;
}

export function loadSave(s = slot): SaveData {
  return read(s) ?? { stamps: [], snaps: [], story: [], keepsakes: {} };
}

/** Save to the active slot. */
export function writeSave(d: SaveData) {
  d.played = Date.now();
  try {
    localStorage.setItem(saveKey(slot), JSON.stringify(d));
  } catch {
    // Ignore: progress just won't persist.
  }
}

/** What the title screen shows on a slot's card (`null`: empty). */
export function peekSlots(): (SaveData | null)[] {
  return Array.from({ length: SLOTS }, (_, i) => read(i));
}

/** Forget what grows in Jiji's field in a slot (the next time it's built, it starts fresh). */
export function clearField(s = slot) {
  try {
    localStorage.removeItem(fieldKey(s));
  } catch {
    // Ignore.
  }
}

/**
 * Forget a slot's progress (the active one by default): stamps, her name and story, her outfit,
 * where she was, what grows in the field and her photos. Resolves once the photos are gone too
 * (before a reload).
 */
export function clearSave(s = slot): Promise<void> {
  try {
    localStorage.removeItem(saveKey(s));
  } catch {
    // Ignore.
  }
  clearField(s);
  return photos.clearSlot(s).catch(() => {});
}

/** `?reset` in the URL clears the active slot's progress. */
export function maybeReset() {
  if (new URLSearchParams(location.search).has("reset")) void clearSave();
}
