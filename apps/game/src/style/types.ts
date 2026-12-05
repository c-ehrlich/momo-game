/**
 * A style preset: everything about the look that isn't geometry. The game renders with one preset;
 * the dev panel can render several side by side. Presets are plain JSON so they can be tweaked in
 * the dev panel, copied, and pasted back into `presets.ts`.
 */
export interface Style {
  id: string;
  name: string;
  shading: {
    /** "standard" = PBR (MeshStandardMaterial), "toon" = banded light (MeshToonMaterial). */
    model: "standard" | "toon";
    /** Toon only: number of light bands. */
    bands: number;
    /** Toon only: brightness of the darkest band (0..1). */
    shadowFloor: number;
    /** Toon only: 0 = hard band edges, 1 = soft gradient between bands. */
    bandSoftness: number;
    /** Standard only: multiplies every material's roughness. */
    roughness: number;
    /** Fresnel rim light strength and color. */
    rim: number;
    rimColor: string;
  };
  /** Applied to every surface's albedo (after textures and vertex colors), before lighting. */
  palette: {
    saturation: number;
    lightness: number;
    /** Hue rotation in degrees. */
    hue: number;
    /** Replace specific base colors (lowercase "#rrggbb" as used in the code) with new ones. */
    overrides: Record<string, string>;
  };
  /** Procedural surface detail in world space, so it needs no UVs or textures. */
  detail: {
    grain: number;
    grainScale: number;
    splotch: number;
    splotchScale: number;
  };
  light: {
    sunColor: string;
    sunIntensity: number;
    /** Degrees above the horizon. */
    sunElevation: number;
    /** Degrees, measured from +z (south) toward +x (east). */
    sunAzimuth: number;
    /** 0 = no shadow, 1 = full shadow. */
    shadowIntensity: number;
    skyColor: string;
    groundColor: string;
    hemiIntensity: number;
    /** Extra glow for lamps, lanterns and lit windows (0 = daytime, 1 = full night). */
    lamps: number;
  };
  sky: {
    top: string;
    mid: string;
    horizon: string;
    fogNear: number;
    fogFar: number;
    /** Halo around the sun in the sky (0..1). */
    sunGlow: number;
    /** Stars (0..1). */
    stars: number;
    /** Moon disc where the light comes from (0..1). Only meaningful when the light is moonlight. */
    moon: number;
    /** Clouds' own brightness (1 = day, lower at night). */
    cloudLight: number;
  };
  /** How this look changes over a day. See `cycle.ts`. */
  cycle: {
    algorithm: CycleAlgorithm;
    /** The hour (0..24) this preset, as authored, depicts. */
    hour: number;
    /**
     * How much longer sunrise and sunset last (0 = real time, 0.85 = very drawn out). The clock
     * runs evenly; the sun runs slower around sunrise and sunset and faster at midday and midnight.
     */
    stretch: number;
  };
  post: {
    toneMapping: "neutral" | "aces" | "agx" | "none";
    exposure: number;
    outline: {
      enabled: boolean;
      /** Line width in CSS pixels. */
      width: number;
      color: string;
      /** 0 = pure ink color, 1 = darkened surface color. */
      tint: number;
      /** Relative depth jump that counts as an edge. */
      depthThreshold: number;
      /** How sharp a corner must be to get a line (0..1, 0.35 ≈ 50°). */
      normalThreshold: number;
      /** Hand-drawn wobble, in pixels. */
      wobble: number;
      /** Lines fade out between these distances (meters) so far detail doesn't turn into noise. */
      fadeStart: number;
      fadeEnd: number;
      /** Also outline grass and rice (thin plants turn into noise at a distance). */
      foliage: boolean;
    };
    grade: {
      saturation: number;
      contrast: number;
      /** Negative = cooler, positive = warmer. */
      warmth: number;
      vignette: number;
      /** Film grain on screen. */
      grain: number;
    };
  };
}

export type CycleAlgorithm = "sine" | "relight" | "keyframes" | "colorScript" | "pages" | "dayForNight";

export function needsPost(s: Style) {
  const g = s.post.grade;
  return (
    s.post.outline.enabled || g.saturation !== 1 || g.contrast !== 1 || g.warmth !== 0 || g.vignette > 0 || g.grain > 0
  );
}
