import type { Style } from "./types";

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

/** The look the game shipped with before the style lab: PBR, no outlines, no grading. */
export const CLASSIC: Style = {
  id: "classic",
  name: "Classic",
  shading: { model: "standard", bands: 3, shadowFloor: 0.45, roughness: 1, rim: 0, rimColor: "#ffffff" },
  palette: { saturation: 1, lightness: 0, hue: 0, overrides: {} },
  detail: { grain: 0, grainScale: 6, splotch: 0, splotchScale: 0.5 },
  light: {
    sunColor: "#fff0d8",
    sunIntensity: 2.4,
    sunElevation: 56,
    sunAzimuth: 54,
    shadowIntensity: 1,
    skyColor: "#d6ecff",
    groundColor: "#c4a27e",
    hemiIntensity: 1.5,
  },
  sky: { top: "#6cbfef", mid: "#a9dcf5", horizon: "#fde9d2", fogNear: 50, fogFar: 170 },
  post: {
    toneMapping: "neutral",
    exposure: 1,
    outline: {
      enabled: false,
      width: 1.5,
      color: "#2b2230",
      tint: 0.5,
      depthThreshold: 0.04,
      normalThreshold: 0.35,
      wobble: 0.6,
      fadeStart: 25,
      fadeEnd: 90,
      foliage: false,
    },
    grade: { saturation: 1, contrast: 1, warmth: 0, vignette: 0, grain: 0 },
  },
};

export function mergeStyle(base: Style, patch: DeepPartial<Style>): Style {
  const out = structuredClone(base) as unknown as Record<string, unknown>;
  const apply = (dst: Record<string, unknown>, src: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(src)) {
      if (v && typeof v === "object" && !Array.isArray(v) && k !== "overrides") {
        apply((dst[k] ??= {}) as Record<string, unknown>, v as Record<string, unknown>);
      } else dst[k] = structuredClone(v);
    }
  };
  apply(out, patch as Record<string, unknown>);
  return out as unknown as Style;
}

const def = (patch: DeepPartial<Style> & { id: string; name: string }) => mergeStyle(CLASSIC, patch);

export const PRESETS: Style[] = [
  CLASSIC,
  def({
    id: "ink-toon",
    name: "Ink toon",
    shading: { model: "toon", bands: 3, shadowFloor: 0.5, rim: 0.15 },
    palette: { saturation: 1.1 },
    detail: { grain: 0.06, splotch: 0.08 },
    light: { sunIntensity: 2.2, hemiIntensity: 1.3, shadowIntensity: 0.85 },
    post: {
      outline: { enabled: true, width: 1.6, color: "#2a2030", tint: 0.35, wobble: 0.7 },
      grade: { contrast: 1.04 },
    },
  }),
  def({
    id: "storybook",
    name: "Storybook",
    shading: { model: "toon", bands: 2, shadowFloor: 0.62, rim: 0.1, rimColor: "#fff3d6" },
    palette: { saturation: 0.92, lightness: 0.03 },
    detail: { grain: 0.1, grainScale: 9, splotch: 0.16, splotchScale: 0.35 },
    light: { sunColor: "#ffe9c7", groundColor: "#b98f8a", shadowIntensity: 0.7, hemiIntensity: 1.8 },
    sky: { top: "#86c7e8", mid: "#c3e4f0", horizon: "#fbe6cf" },
    post: {
      exposure: 1.12,
      outline: { enabled: true, width: 1.6, color: "#5a3b35", tint: 0.5, wobble: 1.2, fadeStart: 20, fadeEnd: 70 },
      grade: { warmth: 0.05, vignette: 0.25, grain: 0.035 },
    },
  }),
  def({
    id: "soft-pastel",
    name: "Soft pastel",
    shading: { roughness: 1, rim: 0.2, rimColor: "#ffe8f2" },
    palette: { saturation: 0.85, lightness: 0.05 },
    detail: { splotch: 0.06, splotchScale: 0.4 },
    light: { sunIntensity: 1.9, hemiIntensity: 2.0, skyColor: "#e6f0ff", groundColor: "#e3c1b5", shadowIntensity: 0.55 },
    sky: { top: "#9fd3f2", mid: "#cfe9f7", horizon: "#fff0e6", fogNear: 40, fogFar: 150 },
    post: { exposure: 1.05, grade: { contrast: 0.94, warmth: 0.03 } },
  }),
  def({
    id: "golden-hour",
    name: "Golden hour",
    shading: { rim: 0.35, rimColor: "#ffc98a" },
    palette: { saturation: 1.3 },
    light: {
      sunColor: "#ffb36b",
      sunIntensity: 3.8,
      sunElevation: 18,
      sunAzimuth: 250,
      skyColor: "#b9c8ff",
      groundColor: "#a2708a",
      hemiIntensity: 1.4,
      shadowIntensity: 0.85,
    },
    sky: { top: "#5d8fd6", mid: "#f3b48a", horizon: "#ffcf9e", fogNear: 50, fogFar: 170 },
    post: {
      toneMapping: "agx",
      exposure: 1.4,
      outline: { enabled: true, width: 1.2, color: "#3a2440", tint: 0.7, wobble: 0.4 },
      grade: { warmth: 0.05, vignette: 0.3 },
    },
  }),
  def({
    id: "clay",
    name: "Clay",
    shading: { roughness: 1.2, rim: 0.25, rimColor: "#ffffff" },
    palette: { saturation: 1.15 },
    detail: { grain: 0.05, grainScale: 14, splotch: 0.1, splotchScale: 0.8 },
    light: { sunIntensity: 2.6, shadowIntensity: 0.8, hemiIntensity: 1.6 },
    post: { toneMapping: "agx", exposure: 1.2, grade: { contrast: 1.05, vignette: 0.2 } },
  }),
];

export function presetById(id: string | null | undefined): Style {
  return structuredClone(PRESETS.find((p) => p.id === id) ?? CLASSIC);
}
