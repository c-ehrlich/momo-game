/**
 * How the follow camera behaves while she walks around: the approaches the dev panel's Camera tab
 * compares. Each is one set of numbers for `FollowCamera`; everything else about the camera
 * (staged moments, zones, look hints, photo mode) works the same under all of them.
 */

/**
 * What turns the view on its own.
 * - `swing`: the original: always swings behind her, except when she walks toward the camera.
 * - `behind`: ends up behind her whichever way she walks, after a short wait, with a soft start and stop.
 * - `rope`: the camera stays where it is and she pulls it along, so it only turns as she walks around it.
 * - `still`: never turns on its own.
 * - `steps`: holds one of a few directions and pans to another once she has clearly walked off that way.
 * - `scout`: looks for the direction with the clearest view of her and of the way ahead.
 */
export type CameraTurn = "swing" | "behind" | "rope" | "still" | "steps" | "scout";

export interface CameraStyle {
  turn: CameraTurn;
  /** Fastest it turns by itself, degrees per second (`rope`: how much it is left behind, 0..100 %). */
  speed: number;
  /** Seconds she walks off to the side before it starts to turn. */
  wait: number;
  /** Degrees off that it leaves alone. */
  slack: number;
  /** `steps` and flicks: degrees between two directions. */
  step: number;
  /**
   * While the stick is held, she keeps her direction although the camera turns. Without it "right"
   * turns along with the view, and holding right walks her in a circle.
   */
  keepHeading: boolean;
  /** Meters it looks ahead of her while she runs. */
  lead: number;
  /** Distance, as a multiple of the level's (outdoors only). */
  distance: number;
  /** Lowest resting pitch, in radians: levels that look down less than this are raised to it. */
  tilt: number;
  /**
   * Tilt with the ground (0..1 of its slope): looking down along the stairs on the way down, up
   * along them on the way up, instead of into the steps or the roof over them.
   */
  slope: number;
  /** Extra distance on screens taller than wide (share added at 1:2). */
  tall: number;
  /**
   * When something is in the way. `pull`: the original, one ray, jumps in. `soft`: ignores thin
   * things (poles, trunks), tilts a little to see past the rest, else glides in. `climb`: the same,
   * but tilts as far as it takes, up to nearly straight down.
   */
  walls: "pull" | "soft" | "climb";
  /** Seconds a drag stays before the camera takes over again. */
  hold: number;
  /** Tilt back to the resting pitch after a drag, once she walks. */
  settle: boolean;
  /** A drag turns the view by one `step` (a flick) instead of freely. */
  flick: boolean;
  /** Where walls cut away (indoors), don't turn at all: like looking into a dollhouse. */
  stillIndoors: boolean;
}

export const CAMERA_STYLES = {
  classic: {
    turn: "swing",
    speed: 0,
    wait: 0,
    slack: 0,
    step: 45,
    keepHeading: false,
    lead: 0,
    distance: 1,
    tilt: 0,
    slope: 0,
    tall: 0,
    walls: "pull",
    hold: 1.5,
    settle: false,
    flick: false,
    stillIndoors: false,
  },
  behind: {
    turn: "behind",
    speed: 110,
    wait: 0.35,
    slack: 14,
    step: 45,
    keepHeading: true,
    lead: 1,
    distance: 1.1,
    tilt: 0.36,
    slope: 0.9,
    tall: 0.4,
    walls: "soft",
    hold: 2.5,
    settle: true,
    flick: false,
    stillIndoors: true,
  },
  rope: {
    turn: "rope",
    speed: 75,
    wait: 0,
    slack: 0,
    step: 45,
    keepHeading: false,
    lead: 1.3,
    distance: 1.25,
    tilt: 0.42,
    slope: 0.9,
    tall: 0.4,
    walls: "soft",
    hold: 1,
    settle: true,
    flick: false,
    stillIndoors: true,
  },
  still: {
    turn: "still",
    speed: 140,
    wait: 0,
    slack: 0,
    step: 45,
    keepHeading: true,
    lead: 1.5,
    distance: 1.6,
    tilt: 0.72,
    slope: 0.5,
    tall: 0.4,
    walls: "climb",
    hold: 0,
    settle: true,
    flick: true,
    stillIndoors: true,
  },
  steps: {
    turn: "steps",
    speed: 130,
    wait: 0.7,
    slack: 0,
    step: 90,
    keepHeading: true,
    lead: 1.3,
    distance: 1.3,
    tilt: 0.5,
    slope: 0.8,
    tall: 0.4,
    walls: "climb",
    hold: 4,
    settle: true,
    flick: true,
    stillIndoors: true,
  },
  scout: {
    turn: "scout",
    speed: 90,
    wait: 0.4,
    slack: 10,
    step: 45,
    keepHeading: true,
    lead: 1.2,
    distance: 1.2,
    tilt: 0.42,
    slope: 0.8,
    tall: 0.4,
    walls: "climb",
    hold: 2.5,
    settle: true,
    flick: false,
    stillIndoors: true,
  },
} satisfies Record<string, CameraStyle>;

export type CameraStyleId = keyof typeof CAMERA_STYLES;

/** What the game uses when nothing else is picked. */
export const DEFAULT_CAMERA: CameraStyleId = "classic";

/** This browser's pick and edits (the dev panel's Camera tab writes them). */
export const CAMERA_KEY = "momo.dev.camera.v1";

export const isCameraStyle = (id: unknown): id is CameraStyleId =>
  typeof id === "string" && Object.hasOwn(CAMERA_STYLES, id);

export interface CameraChoice {
  id: CameraStyleId;
  /** Changed numbers per style, over the ones above. */
  edits: Partial<Record<CameraStyleId, Partial<CameraStyle>>>;
}

/** The style the game starts with: `?camera=<id>` for one visit, else this browser's pick, else the default. */
export function loadCameraChoice(): CameraChoice {
  let saved: Partial<CameraChoice> = {};
  try {
    saved = (JSON.parse(localStorage.getItem(CAMERA_KEY) ?? "null") as Partial<CameraChoice> | null) ?? {};
  } catch {
    // Private window or broken JSON: the default.
  }
  const url = new URLSearchParams(location.search).get("camera");
  const id = [url, saved.id].find(isCameraStyle) ?? DEFAULT_CAMERA;
  return { id, edits: saved.edits ?? {} };
}

export function cameraStyle(c: CameraChoice, id: CameraStyleId = c.id): CameraStyle {
  return { ...CAMERA_STYLES[id], ...c.edits[id] };
}
