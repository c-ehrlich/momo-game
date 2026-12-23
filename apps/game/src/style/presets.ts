import type { Style } from "./types";

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

/** The look the game shipped with before the style lab: PBR, no outlines, no grading. */
export const CLASSIC: Style = {
  id: "classic",
  name: "Classic",
  shading: {
    model: "standard",
    bands: 3,
    shadowFloor: 0.45,
    bandSoftness: 0,
    roughness: 1,
    rim: 0,
    rimColor: "#ffffff",
  },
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
    lamps: 0,
  },
  sky: {
    top: "#6cbfef",
    mid: "#a9dcf5",
    horizon: "#fde9d2",
    fogNear: 50,
    fogFar: 170,
    sunGlow: 0,
    stars: 0,
    moon: 0,
    cloudLight: 1,
  },
  cycle: { algorithm: "sine", hour: 11, stretch: 0.55 },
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
    cycle: { algorithm: "dayForNight", hour: 15 },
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
    cycle: { algorithm: "colorScript", hour: 9.5 },
    shading: { model: "toon", bands: 2, shadowFloor: 0.62, rim: 0.1, rimColor: "#fff3d6" },
    palette: { saturation: 0.92, lightness: 0.03 },
    detail: { grain: 0.1, grainScale: 9, splotch: 0.16, splotchScale: 0.35 },
    light: { sunColor: "#ffe9c7", groundColor: "#b98f8a", shadowIntensity: 0.7, hemiIntensity: 1.8 },
    sky: { top: "#86c7e8", mid: "#c3e4f0", horizon: "#fbe6cf" },
    post: {
      exposure: 1.12,
      outline: { enabled: true, width: 1.3, color: "#6a4a42", tint: 0.65, wobble: 0.45, fadeStart: 20, fadeEnd: 70 },
      grade: { warmth: 0.05, vignette: 0.25, grain: 0.035 },
    },
  }),
  def({
    id: "summer-day",
    name: "Summer day",
    cycle: { algorithm: "relight", hour: 13 },
    // Crisp anime summer: high sun, saturated color, cool blue shadows, thin navy lines.
    shading: { model: "toon", bands: 3, shadowFloor: 0.45, rim: 0.12, rimColor: "#e8f6ff" },
    palette: { saturation: 1.25, lightness: 0.02 },
    detail: { grain: 0.04, splotch: 0.05 },
    light: {
      sunColor: "#fff6e0",
      sunIntensity: 2.6,
      sunElevation: 68,
      sunAzimuth: 40,
      shadowIntensity: 0.9,
      skyColor: "#9fc4ff",
      groundColor: "#9aa7c0",
      hemiIntensity: 1.4,
    },
    sky: { top: "#2f8fe0", mid: "#7cc4f2", horizon: "#e6f6ff", fogNear: 60, fogFar: 200 },
    post: {
      exposure: 1.05,
      outline: { enabled: true, width: 1.8, color: "#1f2a44", tint: 0.25, wobble: 0.3 },
      grade: { saturation: 1.05, contrast: 1.08, warmth: -0.02 },
    },
  }),
  def({
    id: "picture-book",
    name: "Picture book",
    cycle: { algorithm: "pages", hour: 12 },
    // Gouache: soft light, heavy paint texture, wobbly lines in a darker shade of each surface.
    shading: { model: "toon", bands: 2, shadowFloor: 0.68, bandSoftness: 0.6, rim: 0.08, rimColor: "#fff6e6" },
    palette: { saturation: 1.0, lightness: 0 },
    detail: { grain: 0.14, grainScale: 5, splotch: 0.24, splotchScale: 0.25 },
    light: {
      sunColor: "#fff0d4",
      sunIntensity: 2.4,
      shadowIntensity: 0.65,
      skyColor: "#c9d6ff",
      groundColor: "#c9a08e",
      hemiIntensity: 1.5,
    },
    sky: { top: "#8cc0e0", mid: "#c9e4ee", horizon: "#f5e6d0", fogNear: 60, fogFar: 190 },
    post: {
      exposure: 1.0,
      outline: { enabled: true, width: 1.5, color: "#4a3a3a", tint: 0.85, wobble: 0.5, fadeStart: 18, fadeEnd: 60 },
      grade: { saturation: 1.05, contrast: 1.0, warmth: 0.05, vignette: 0.25, grain: 0.04 },
    },
  }),
  def({
    id: "evening-walk",
    name: "Evening walk",
    cycle: { algorithm: "keyframes", hour: 17.5 },
    // Walking home at dusk: low orange sun, long shadows, violet shade, glowing rims.
    shading: { model: "toon", bands: 3, shadowFloor: 0.4, bandSoftness: 0.25, rim: 0.4, rimColor: "#ffb98a" },
    palette: { saturation: 1.1 },
    detail: { grain: 0.06, splotch: 0.1 },
    light: {
      sunColor: "#ffc48f",
      sunIntensity: 2.8,
      sunElevation: 24,
      sunAzimuth: 250,
      shadowIntensity: 0.8,
      skyColor: "#8f9ae8",
      groundColor: "#7d6f9a",
      hemiIntensity: 1.4,
    },
    sky: { top: "#5574c4", mid: "#d9a6b4", horizon: "#ffd2a6", fogNear: 70, fogFar: 200, sunGlow: 0.6 },
    post: {
      exposure: 1.15,
      outline: { enabled: true, width: 1.6, color: "#3a2340", tint: 0.55, wobble: 0.6 },
      grade: { contrast: 1.05, warmth: 0.02, vignette: 0.3 },
    },
  }),
  // --- One preset per island (the default look of each world; see worlds/index.ts) ---
  def({
    id: "bangkok",
    name: "Bangkok mango",
    // Warm golden-mango saturation, slightly softer ink than Ink toon, lush deep shadows.
    cycle: { algorithm: "keyframes", hour: 16, stretch: 0.6 },
    shading: { model: "toon", bands: 3, shadowFloor: 0.42, bandSoftness: 0.15, rim: 0.22, rimColor: "#ffd59a" },
    // Mood board: warm, humid, a little hazy; weathering comes from splotches (see `grime` in kit.ts).
    palette: { saturation: 1.15, lightness: 0.01, hue: -3 },
    detail: { grain: 0.06, splotch: 0.13 },
    light: {
      sunColor: "#ffd9a0",
      sunIntensity: 2.5,
      sunElevation: 42,
      sunAzimuth: 235,
      shadowIntensity: 0.9,
      skyColor: "#ffd8a8",
      groundColor: "#a86a5a",
      hemiIntensity: 1.25,
    },
    sky: { top: "#6fa8cc", mid: "#bcd6d8", horizon: "#f6dcb0", fogNear: 40, fogFar: 150, sunGlow: 0.45 },
    post: {
      exposure: 1.08,
      outline: { enabled: true, width: 1.4, color: "#4a2a26", tint: 0.55, wobble: 0.6 },
      grade: { saturation: 1.04, contrast: 1.05, warmth: 0.07, vignette: 0.18 },
    },
  }),
  def({
    id: "vienna",
    name: "Vienna storybook",
    // Storybook with crisper ink. Retuned for the Vienna kit's mood board (warm autumn cream,
    // ochre and copper under a soft pale-blue sky with haze): the cobalt winter sky became pale
    // blue fading to a warm cream horizon, the sun and the ground bounce warmer (cream façades
    // reflect warm light into the shadows), the ink went from violet to warm brown like the board's
    // line work, and the grade gained a little warmth and painterly splotch.
    cycle: { algorithm: "colorScript", hour: 11, stretch: 0.6 },
    shading: { model: "toon", bands: 2, shadowFloor: 0.62, rim: 0.12, rimColor: "#fff1dc" },
    palette: { saturation: 1.0, lightness: 0.0 },
    detail: { grain: 0.08, grainScale: 9, splotch: 0.14, splotchScale: 0.35 },
    light: {
      sunColor: "#ffe9c8",
      sunIntensity: 2.3,
      sunElevation: 32,
      sunAzimuth: 30,
      shadowIntensity: 0.68,
      skyColor: "#cbdcf2",
      groundColor: "#b8a184",
      hemiIntensity: 1.65,
    },
    sky: { top: "#7fa9d8", mid: "#b9d0e8", horizon: "#f1e5d2", fogNear: 60, fogFar: 200, sunGlow: 0.35 },
    post: {
      exposure: 1.04,
      outline: { enabled: true, width: 1.5, color: "#4a3428", tint: 0.45, wobble: 0.25, fadeStart: 22, fadeEnd: 80 },
      grade: { saturation: 1.0, contrast: 1.04, warmth: 0.05, vignette: 0.2, grain: 0.03 },
    },
  }),
  def({
    id: "vienna-clear",
    name: "Vienna, clear winter light",
    // The storybook look with the brown haze taken out, so pale stone and stucco stay pale: whiter sun,
    // lighter shadows, less splotch and vignette, a bluer sky.
    cycle: { algorithm: "colorScript", hour: 11, stretch: 0.6 },
    shading: { model: "toon", bands: 2, shadowFloor: 0.7, rim: 0.12, rimColor: "#fff1dc" },
    palette: { saturation: 1.0, lightness: 0.0 },
    detail: { grain: 0.04, grainScale: 9, splotch: 0.06, splotchScale: 0.35 },
    light: {
      sunColor: "#fff6e8",
      sunIntensity: 2.5,
      sunElevation: 32,
      sunAzimuth: 30,
      shadowIntensity: 0.68,
      skyColor: "#cbdcf2",
      groundColor: "#cfcac4",
      hemiIntensity: 2.0,
    },
    sky: { top: "#6ea6e0", mid: "#b4d4f0", horizon: "#f3efe6", fogNear: 60, fogFar: 200, sunGlow: 0.35 },
    post: {
      exposure: 1.1,
      outline: { enabled: true, width: 1.2, color: "#5a463a", tint: 0.55, wobble: 0.25, fadeStart: 13, fadeEnd: 48 },
      grade: { saturation: 1.0, contrast: 1.04, warmth: -0.005, vignette: 0.1, grain: 0.015 },
    },
  }),
  def({
    id: "kix",
    name: "Airport sky",
    // Airy and bright: sky-blue glass, silver roof, soft cool shadows, thin navy lines.
    cycle: { algorithm: "relight", hour: 12, stretch: 0.55 },
    shading: { model: "toon", bands: 3, shadowFloor: 0.55, bandSoftness: 0.2, rim: 0.18, rimColor: "#eaf6ff" },
    palette: { saturation: 1.08, lightness: 0.04 },
    detail: { grain: 0.03, splotch: 0.04 },
    light: {
      sunColor: "#fff8ec",
      sunIntensity: 2.4,
      sunElevation: 58,
      sunAzimuth: 30,
      shadowIntensity: 0.7,
      skyColor: "#b8dcff",
      groundColor: "#9ab0c8",
      hemiIntensity: 1.6,
    },
    sky: { top: "#3a9ae8", mid: "#8fcaf4", horizon: "#eef8ff", fogNear: 70, fogFar: 240 },
    post: {
      exposure: 1.08,
      outline: { enabled: true, width: 1.4, color: "#23365a", tint: 0.35, wobble: 0.3 },
      grade: { saturation: 1.02, contrast: 1.03, warmth: -0.02, vignette: 0.12 },
    },
  }),
  def({
    id: "airport-bkk",
    name: "Bangkok airport",
    // Warm and golden: hazy tropical sky, honey light through tall glass, soft warm shadows.
    cycle: { algorithm: "relight", hour: 16, stretch: 0.55 },
    shading: { model: "toon", bands: 3, shadowFloor: 0.58, bandSoftness: 0.25, rim: 0.2, rimColor: "#fff0cc" },
    palette: { saturation: 1.1, lightness: 0.03 },
    detail: { grain: 0.03, splotch: 0.05 },
    light: {
      sunColor: "#ffe7bf",
      sunIntensity: 2.3,
      sunElevation: 50,
      sunAzimuth: 40,
      shadowIntensity: 0.6,
      skyColor: "#ffe6c0",
      groundColor: "#c2a27a",
      hemiIntensity: 1.6,
    },
    sky: { top: "#4f9fd6", mid: "#a8d4e6", horizon: "#ffe2b0", fogNear: 60, fogFar: 220, sunGlow: 0.35 },
    post: {
      exposure: 1.05,
      outline: { enabled: true, width: 1.4, color: "#4a2f3a", tint: 0.4, wobble: 0.3 },
      grade: { saturation: 1.04, contrast: 1.03, warmth: 0.05, vignette: 0.14 },
    },
  }),
  def({
    id: "airport-vie",
    name: "Vienna airport",
    // Crisp and clean: deep blue sky, white light, cool shadows, warm wood inside.
    cycle: { algorithm: "relight", hour: 11, stretch: 0.55 },
    shading: { model: "toon", bands: 3, shadowFloor: 0.55, bandSoftness: 0.2, rim: 0.16, rimColor: "#eef4ff" },
    palette: { saturation: 1.04, lightness: 0.03 },
    detail: { grain: 0.03, splotch: 0.04 },
    light: {
      sunColor: "#fffaf0",
      sunIntensity: 2.4,
      sunElevation: 52,
      sunAzimuth: 25,
      shadowIntensity: 0.7,
      skyColor: "#c4d8ff",
      groundColor: "#a8a49a",
      hemiIntensity: 1.6,
    },
    sky: { top: "#2a66cc", mid: "#76a8e8", horizon: "#e2ecf8", fogNear: 70, fogFar: 240 },
    post: {
      exposure: 1.06,
      outline: { enabled: true, width: 1.4, color: "#2e2f45", tint: 0.35, wobble: 0.25 },
      grade: { saturation: 1.02, contrast: 1.04, warmth: 0.0, vignette: 0.12 },
    },
  }),
  def({
    id: "home",
    name: "Home",
    // Indoors, no ceilings: a high, warm sun so walls don't throw long shadows into the rooms, soft
    // shadows, a lot of bounce light, and a cozy warm grade.
    cycle: { algorithm: "relight", hour: 13, stretch: 0.55 },
    shading: { model: "toon", bands: 3, shadowFloor: 0.62, bandSoftness: 0.3, rim: 0.12, rimColor: "#fff3df" },
    palette: { saturation: 1.04, lightness: 0.03 },
    detail: { grain: 0.03, splotch: 0.05 },
    light: {
      sunColor: "#fff1dc",
      sunIntensity: 2.2,
      sunElevation: 72,
      sunAzimuth: 30,
      shadowIntensity: 0.5,
      skyColor: "#e3f0ff",
      groundColor: "#d9b48a",
      hemiIntensity: 1.9,
    },
    sky: { top: "#78c2ee", mid: "#b5e0f5", horizon: "#fdecd6", fogNear: 40, fogFar: 160 },
    post: {
      exposure: 1.04,
      outline: { enabled: true, width: 1.3, color: "#3a2a24", tint: 0.45, wobble: 0.4, fadeStart: 18, fadeEnd: 60 },
      grade: { saturation: 1.02, contrast: 1.02, warmth: 0.05, vignette: 0.14 },
    },
  }),
];

export function presetById(id: string | null | undefined): Style {
  return structuredClone(PRESETS.find((p) => p.id === id) ?? CLASSIC);
}
