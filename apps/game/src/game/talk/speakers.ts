import type { Voice } from "../../engine/voice";
import { t } from "../../i18n";
import { heroName } from "../hero";
import type { SpeakerId } from "./types";

export interface Speaker {
  /** The bubble, the pattern on it, their name tag, and words between *stars* (dark enough to read). */
  colors: { paper: string; print: string; tag: string; strong: string };
  /** What the pattern is made of. */
  motif: "dots" | "hearts" | "stars" | "leaves" | "flowers";
  voice: Voice;
}

export const SPEAKERS: Record<SpeakerId, Speaker> = {
  hero: {
    colors: { paper: "#fff6d2", print: "#ffe79a", tag: "#ffd35c", strong: "#a86400" },
    motif: "stars",
    voice: { pitch: 390, tract: 1.22, lilt: 3.5 },
  },
  mama: {
    colors: { paper: "#ffeef2", print: "#ffd6e0", tag: "#ffa9bc", strong: "#cf2f5b" },
    motif: "hearts",
    voice: { pitch: 262, tract: 1.05, lilt: 3 },
  },
  papa: {
    colors: { paper: "#e9f4ff", print: "#cde5fb", tag: "#9ccbf5", strong: "#2566a8" },
    motif: "dots",
    voice: { pitch: 128, tract: 0.88, lilt: 2 },
  },
  omi: {
    colors: { paper: "#f4eeff", print: "#e1d4fa", tag: "#c9b2f2", strong: "#7147bd" },
    motif: "flowers",
    voice: { pitch: 226, tract: 1, lilt: 3 },
  },
  jiji: {
    colors: { paper: "#eff9e6", print: "#d5edc3", tag: "#acd98f", strong: "#437528" },
    motif: "leaves",
    voice: { pitch: 112, tract: 0.84, lilt: 2.5 },
  },
  baba: {
    colors: { paper: "#fff2e3", print: "#ffdfc0", tag: "#ffc087", strong: "#b4540c" },
    motif: "flowers",
    voice: { pitch: 214, tract: 0.97, lilt: 2.5 },
  },
  tobi: {
    colors: { paper: "#e4f8f4", print: "#c2ece3", tag: "#86d6c6", strong: "#0f7a68" },
    motif: "stars",
    voice: { pitch: 146, tract: 0.92, lilt: 4 },
  },
};

export function speakerName(id: SpeakerId) {
  return id === "hero" ? heroName() : t(`who.${id}`);
}
