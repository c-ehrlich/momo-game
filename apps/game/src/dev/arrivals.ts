import type { ArrivalLevel, ArrivalOf } from "../game/arrivals";
import { QUESTS, askedBeat, questBeats, type QuestId } from "../game/quests";
import { CAMERA, CAMERA_DRAGGED, NOTEBOOK_OPENED } from "../game/story";
import { cityById } from "../game/worlds";
import type { CityId } from "../game/worlds/types";

/** Progress to start over with: everything else (photos, wishes, keepsakes, the field) is forgotten. */
export interface Progress {
  stamps: string[];
  story: string[];
}

/** An arrival's button, and how far she is the first time the game lands her that way. */
interface DevArrival {
  name: string;
  first: Progress;
}

const quest = (id: QuestId) => QUESTS.find((q) => q.id === id)!;
const after = (story: string[], ...stamps: CityId[]): Progress => ({
  story,
  stamps: stamps.map((c) => cityById(c).stamp.id),
});

/** She has her camera and her notebook. */
const INTRO = [CAMERA];
/** Mama has packed, so the train takes her; Jiji asked for pictures from her trip as they left. */
const PACKED = [
  ...INTRO,
  NOTEBOOK_OPENED,
  CAMERA_DRAGGED,
  ...questBeats(quest("dinner")),
  ...questBeats(quest("scarecrow")),
  ...questBeats(quest("packing")),
  askedBeat(quest("travelWall")),
];
/** The postcard led her to Omi's door, which is how she gets into Omi's flat. */
const FOUND_OMI = [...PACKED, ...questBeats(quest("postcard"))];

/** An airport: leaving its city, or landing there (the stamp is still to come). */
const airport = (leaving: Progress) => ({
  station: { name: "Off the train", first: leaving },
  gate: { name: "Off the plane", first: after(PACKED) },
});

/** Every arrival in `ARRIVALS` for the panel, in the order she gets there. */
export const DEV_ARRIVALS: { [L in ArrivalLevel]: Record<ArrivalOf<L>, DevArrival> } = {
  home: {
    bed: { name: "Wakes up", first: after([]) },
    gate: { name: "Garden gate", first: after(INTRO) },
  },
  japan: {
    home: { name: "Outside her house", first: after(INTRO) },
    train: { name: "Off the train", first: after(PACKED, "japan") },
  },
  kix: airport(after(PACKED)),
  bkk: airport(after(PACKED, "bangkok")),
  bangkok: { train: { name: "Off the train", first: after(PACKED, "bangkok") } },
  vie: airport(after(PACKED, "vienna")),
  vienna: {
    train: { name: "Off the tram", first: after(PACKED, "vienna") },
    omi: { name: "Outside Omi's", first: after(FOUND_OMI, "vienna") },
  },
  omi: { front: { name: "Front door", first: after(FOUND_OMI, "vienna") } },
};
