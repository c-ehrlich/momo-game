import * as THREE from "three";
import type { CycleAlgorithm, Style } from "./types";

/**
 * Day and night: `styleAt(style, hour)` turns a preset into the same look at another time of day.
 * The preset as authored is what it looks like at `style.cycle.hour`; each algorithm decides how
 * the light, sky, glow and grade drift away from that over 24 hours. Only lighting, sky and grade
 * change (plus the rim light, which turns moonlit at night); shading, palette, detail and outlines
 * stay as authored.
 *
 * Algorithms (all share the sun path and the sun/moon handover in `rig`):
 * - sine: the simplest. Blend the authored colors toward fixed twilight and night palettes by sun height.
 * - relight: physically flavored. Sun color from color temperature, sky from a tiny scattering model,
 *   applied relative to the authored hour so that hour stays exactly as authored.
 * - keyframes: hand-picked looks at dawn, morning, noon, blue hour and night, plus the authored look
 *   at its hour, blended smoothly (colors mixed in Oklab).
 * - colorScript: a film-style color script. Each time of day holds its mood and changes quickly
 *   between moods; shade color is the complement of the light color.
 * - pages: a picture book with four illustrated pages (morning, noon, evening, night). Light and sun
 *   stay put within a page and turn over quickly at page boundaries.
 * - dayForNight: the film trick. The light rig barely changes; night comes from the grade
 *   (darker, bluer, less saturated), twilight from a warm push.
 */

export const CYCLE_ALGORITHMS: Record<CycleAlgorithm, string> = {
  sine: "Sine (simple)",
  relight: "Relight (sun physics)",
  keyframes: "Keyframes",
  colorScript: "Color script",
  pages: "Picture pages",
  dayForNight: "Day for night (grade)",
};

const DEG = Math.PI / 180;
const LAT = 35 * DEG; // Shiga
const DECL = 15 * DEG; // early summer / late summer
/** Where the moon hangs on the picture book's night page. */
const MOON_EL = 32;
const MOON_AZ = 150;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Shortest signed difference between two angles in degrees. */
const angDiff = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;
const wrapHour = (h: number) => ((h % 24) + 24) % 24;
/** Signed hours from a to b, in -12..12. */
const hourDiff = (a: number, b: number) => ((((b - a) % 24) + 36) % 24) - 12;

// --- Colors ---------------------------------------------------------------------------------

const tmp = new THREE.Color();
type Lab = [number, number, number];
function toOklab(hex: string): Lab {
  tmp.set(hex); // linear sRGB
  const { r, g, b } = tmp;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function fromOklab([L, A, B]: Lab): string {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  tmp.setRGB(
    clamp01(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clamp01(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clamp01(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  );
  return `#${tmp.getHexString()}`;
}
/** Perceptual color mix. */
export function mix(a: string, b: string, t: number): string {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const x = toOklab(a);
  const y = toOklab(b);
  return fromOklab([lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)]);
}
/** Scale a color's lightness (Oklab L). */
function shade(hex: string, k: number) {
  const c = toOklab(hex);
  return fromOklab([c[0] * k, c[1] * k, c[2] * k]);
}
/** Complementary hue at a given lightness and chroma, for colored shadows. */
function complement(hex: string, L: number, chroma: number) {
  const [, a, b] = toOklab(hex);
  const len = Math.hypot(a, b) || 1;
  return fromOklab([L, (-a / len) * chroma, (-b / len) * chroma]);
}
/** Approximate color of a black body at `k` kelvin (sRGB hex). */
function kelvin(k: number) {
  const t = k / 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = (v: number) => clamp01(v / 255);
  return `#${new THREE.Color().setRGB(c(r), c(g), c(b), THREE.SRGBColorSpace).getHexString()}`;
}
/** Per-channel ratio a/b applied to c, in sRGB, clamped. Used to relight relative to an anchor. */
function relight(c: string, a: string, b: string) {
  const x = new THREE.Color(c).convertLinearToSRGB();
  const p = new THREE.Color(a).convertLinearToSRGB();
  const q = new THREE.Color(b).convertLinearToSRGB();
  const ch = (v: number, n: number, d: number) => clamp01(v * (n / Math.max(d, 0.08)));
  return `#${new THREE.Color().setRGB(ch(x.r, p.r, q.r), ch(x.g, p.g, q.g), ch(x.b, p.b, q.b), THREE.SRGBColorSpace).getHexString()}`;
}

// --- Sun path and light rig -----------------------------------------------------------------

/** Sun elevation and azimuth (degrees, azimuth from south toward east) at a solar hour. */
export function solar(hour: number, decl = DECL) {
  const H = (hour - 12) * 15 * DEG;
  const el = Math.asin(Math.sin(LAT) * Math.sin(decl) + Math.cos(LAT) * Math.cos(decl) * Math.cos(H));
  const azFromSouthWest = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(decl) * Math.cos(LAT));
  return { el: el / DEG, az: (((-azFromSouthWest / DEG) % 360) + 360) % 360 };
}

/**
 * A full moon: opposite the sun, so it rises at sunset, is due south at midnight and sets at
 * sunrise. In summer it rides low (opposite declination), topping out around 40°.
 */
export function moonPosition(hour: number) {
  return solar(hour + 12, -DECL);
}

type Rig = {
  /** Sun elevation in degrees (negative below the horizon). */
  el: number;
  /** 0 at night, 1 in daylight. */
  day: number;
  night: number;
  /** Peaks around sunrise and sunset. */
  tw: number;
  /** Fade for the directional light (0 at the sun/moon handover). */
  fade: number;
  isMoon: boolean;
};

/**
 * Point the directional light at the sun, or at the moon once the sun is well down, with a fade
 * through zero at the handover so shadows never jump. The path is offset so that at the preset's
 * own hour the sun is exactly where the preset put it; the offset fades out within 6 hours of that
 * hour and near the horizon, so sunrise and sunset stay at their real times.
 */
function rig(s: Style, base: Style, hour: number): Rig {
  const anchor = base.cycle.hour;
  const sun = solar(hour);
  const ref = solar(anchor);
  const dh = Math.min(1, Math.abs(hourDiff(anchor, hour)) / 6);
  const w = ((1 + Math.cos(dh * Math.PI)) / 2) * smooth(-2, 20, sun.el);
  const el = sun.el + (base.light.sunElevation - ref.el) * w;
  const az = sun.az + angDiff(ref.az, base.light.sunAzimuth) * w;
  const day = smooth(-8, 6, el);
  const tw = clamp01(1 - Math.abs(el - 3) / 14);
  let fade: number;
  let isMoon: boolean;
  if (el > -2) {
    isMoon = false;
    fade = smooth(-2, 7, el);
    // Keep shadows from getting absurdly long while the light fades out anyway.
    s.light.sunElevation = Math.max(el, 10);
    s.light.sunAzimuth = ((az % 360) + 360) % 360;
  } else {
    isMoon = true;
    const moon = moonPosition(hour);
    // Fade in as the sun sinks and the moon climbs; same minimum height as the sun.
    fade = smooth(-2, -12, el) * smooth(-2, 8, moon.el);
    s.light.sunElevation = Math.max(moon.el, 10);
    s.light.sunAzimuth = moon.az;
  }
  return { el, day, night: 1 - day, tw, fade, isMoon };
}

/** Settings every algorithm shares for night: moon disc, softer moon shadows, moonlit rim. */
function finish(s: Style, base: Style, r: Rig) {
  moonRim(s, base, r.night);
  s.sky.moon = r.isMoon ? r.fade : 0;
  if (r.isMoon) s.light.shadowIntensity = base.light.shadowIntensity * 0.6;
}

function moonRim(s: Style, base: Style, night: number) {
  s.shading.rimColor = mix(base.shading.rimColor, "#b4c4ff", night);
  s.shading.rim = base.shading.rim * lerp(1, 0.6, night);
}

const NIGHT = {
  moon: "#b4c4ff",
  hemiSky: "#7a8bcc",
  hemiGround: "#3a4062",
  top: "#0f1a40",
  mid: "#1e2c5c",
  horizon: "#3a4777",
};
const TWILIGHT = {
  sun: "#ff9a5c",
  top: "#5a6db8",
  mid: "#e2a0a8",
  horizon: "#ffb27e",
  hemiSky: "#a59ee0",
  hemiGround: "#8a6a7e",
};

// --- Algorithms -----------------------------------------------------------------------------

function sine(s: Style, b: Style, hour: number) {
  const r = rig(s, b, hour);
  const tw = r.tw * 0.75;
  const L = b.light;
  s.light.sunColor = r.isMoon ? NIGHT.moon : mix(L.sunColor, TWILIGHT.sun, tw);
  s.light.sunIntensity = (r.isMoon ? 1.1 : L.sunIntensity) * r.fade;
  s.light.skyColor = mix(mix(L.skyColor, TWILIGHT.hemiSky, tw), NIGHT.hemiSky, r.night);
  s.light.groundColor = mix(mix(L.groundColor, TWILIGHT.hemiGround, tw), NIGHT.hemiGround, r.night);
  s.light.hemiIntensity = L.hemiIntensity * lerp(1, 0.9, r.night);
  s.sky.top = mix(mix(b.sky.top, TWILIGHT.top, tw), NIGHT.top, r.night);
  s.sky.mid = mix(mix(b.sky.mid, TWILIGHT.mid, tw), NIGHT.mid, r.night);
  s.sky.horizon = mix(mix(b.sky.horizon, TWILIGHT.horizon, tw), NIGHT.horizon, r.night);
  s.sky.sunGlow = Math.max(b.sky.sunGlow, r.isMoon ? 0 : tw * 0.6);
  s.sky.stars = smooth(-4, -14, r.el);
  s.sky.cloudLight = lerp(1, 0.2, r.night);
  s.light.lamps = smooth(6, -4, r.el);
  s.post.exposure = b.post.exposure;
  finish(s, b, r);
}

/** A tiny sky model by sun elevation, used relative to the preset's own hour. */
function skyModel(el: number) {
  const hi = smooth(0, 40, el);
  const lo = smooth(-4, 20, el);
  return {
    sun: kelvin(1800 + 4300 * smooth(-1, 38, el)),
    sunK: smooth(-2, 7, el) * (0.6 + 0.4 * smooth(5, 50, el)),
    top: mix("#2b3b78", "#3f8fdc", hi),
    mid: mix("#e09a98", "#8cc6ee", lo),
    horizon: mix("#ff9a5e", "#eaf4ff", smooth(2, 26, el)),
    hemiSky: mix("#9b97dc", "#a9c8ff", hi),
    hemiGround: mix("#8a6474", "#9aa7c0", hi),
    hemiK: 0.7 + 0.3 * hi,
  };
}

function relightAlgo(s: Style, b: Style, hour: number) {
  const r = rig(s, b, hour);
  const m = skyModel(Math.max(r.el, -4));
  // The model at the preset's own sun height, so that hour comes out exactly as authored.
  const a = skyModel(b.light.sunElevation);
  const L = b.light;
  const n = r.night;
  s.light.sunColor = r.isMoon ? NIGHT.moon : relight(L.sunColor, m.sun, a.sun);
  s.light.sunIntensity = r.isMoon ? 1.1 * r.fade : (L.sunIntensity * m.sunK) / Math.max(a.sunK, 0.1);
  s.light.skyColor = mix(relight(L.skyColor, m.hemiSky, a.hemiSky), NIGHT.hemiSky, n);
  s.light.groundColor = mix(relight(L.groundColor, m.hemiGround, a.hemiGround), NIGHT.hemiGround, n);
  s.light.hemiIntensity = L.hemiIntensity * lerp(m.hemiK / a.hemiK, 0.9, n);
  s.sky.top = mix(relight(b.sky.top, m.top, a.top), NIGHT.top, n);
  s.sky.mid = mix(relight(b.sky.mid, m.mid, a.mid), NIGHT.mid, n);
  s.sky.horizon = mix(relight(b.sky.horizon, m.horizon, a.horizon), NIGHT.horizon, n);
  s.sky.sunGlow = r.isMoon ? 0 : Math.max(b.sky.sunGlow, r.tw * 0.7);
  s.sky.stars = smooth(-3, -13, r.el);
  s.sky.cloudLight = lerp(1, 0.2, n);
  s.light.lamps = smooth(5, -5, r.el);
  s.post.exposure = b.post.exposure;
  finish(s, b, r);
}

type Key = {
  h: number;
  sun: string;
  sunK: number;
  hemiSky: string;
  hemiGround: string;
  hemiK: number;
  top: string;
  mid: string;
  horizon: string;
  exposure: number;
  warmth: number;
  lamps: number;
  stars: number;
  glow: number;
};

/** Hand-picked looks around the day. Intensities are relative to the preset's own. */
const KEYS: Key[] = [
  {
    h: 2,
    sun: "#b4c4ff",
    sunK: 0.45,
    hemiSky: "#7a8bcc",
    hemiGround: "#3a4062",
    hemiK: 0.9,
    top: "#0e1838",
    mid: "#1c2a58",
    horizon: "#34427a",
    exposure: 1.0,
    warmth: -0.02,
    lamps: 1,
    stars: 1,
    glow: 0,
  },
  {
    h: 5.3,
    sun: "#ffb8a0",
    sunK: 0.6,
    hemiSky: "#a8a8e8",
    hemiGround: "#7d6a88",
    hemiK: 0.95,
    top: "#4c5ea8",
    mid: "#c9a2c0",
    horizon: "#ffc4a8",
    exposure: 1.05,
    warmth: 0.02,
    lamps: 0.5,
    stars: 0.15,
    glow: 0.6,
  },
  {
    h: 8,
    sun: "#ffe6c8",
    sunK: 0.9,
    hemiSky: "#c8dcff",
    hemiGround: "#a89a9a",
    hemiK: 1.05,
    top: "#6aa6e0",
    mid: "#b9dcf0",
    horizon: "#fdeedd",
    exposure: 1.05,
    warmth: 0,
    lamps: 0,
    stars: 0,
    glow: 0.2,
  },
  {
    h: 13,
    sun: "#fff4e4",
    sunK: 1.05,
    hemiSky: "#bcd2ff",
    hemiGround: "#9a8f9f",
    hemiK: 1.1,
    top: "#5f97dc",
    mid: "#a9d2f0",
    horizon: "#f2ecdf",
    exposure: 1.05,
    warmth: 0,
    lamps: 0,
    stars: 0,
    glow: 0.1,
  },
  {
    h: 19.3,
    sun: "#ff8a6a",
    sunK: 0.3,
    hemiSky: "#7d7ad8",
    hemiGround: "#4a3a62",
    hemiK: 0.95,
    top: "#2f3f8a",
    mid: "#8a6aa0",
    horizon: "#ff9e80",
    exposure: 1.0,
    warmth: 0.02,
    lamps: 0.85,
    stars: 0.35,
    glow: 0.8,
  },
  {
    h: 21.5,
    sun: "#b4c4ff",
    sunK: 0.45,
    hemiSky: "#7a8bcc",
    hemiGround: "#3a4062",
    hemiK: 0.9,
    top: "#0e1838",
    mid: "#1c2a58",
    horizon: "#34427a",
    exposure: 1.0,
    warmth: -0.02,
    lamps: 1,
    stars: 1,
    glow: 0,
  },
];

/** The preset itself as a key at its own hour. */
function authoredKey(b: Style): Key {
  return {
    h: wrapHour(b.cycle.hour),
    sun: b.light.sunColor,
    sunK: 1,
    hemiSky: b.light.skyColor,
    hemiGround: b.light.groundColor,
    hemiK: 1,
    top: b.sky.top,
    mid: b.sky.mid,
    horizon: b.sky.horizon,
    exposure: b.post.exposure,
    warmth: b.post.grade.warmth,
    lamps: b.light.lamps,
    stars: b.sky.stars,
    glow: b.sky.sunGlow,
  };
}

/** Insert the authored key (replacing keys within `gap` hours of it), sort, and find the pair around `hour`. */
function around<K extends { h: number }>(keys: K[], own: K, hour: number, gap: number) {
  const list = keys.filter((k) => Math.abs(hourDiff(k.h, own.h)) > gap).concat(own);
  list.sort((x, y) => x.h - y.h);
  const h = wrapHour(hour);
  let i = list.length - 1;
  for (let j = 0; j < list.length; j++) if (list[j].h <= h) i = j;
  const a = list[i];
  const b = list[(i + 1) % list.length];
  const span = wrapHour(b.h - a.h) || 24;
  return { a, b, t: wrapHour(h - a.h) / span };
}

function keyframes(s: Style, b: Style, hour: number) {
  const r = rig(s, b, hour);
  const { a, b: c, t: raw } = around(KEYS, authoredKey(b), hour, 1.5);
  const t = smooth(0, 1, raw);
  const n = (x: number, y: number) => lerp(x, y, t);
  s.light.sunColor = mix(a.sun, c.sun, t);
  s.light.sunIntensity = b.light.sunIntensity * n(a.sunK, c.sunK) * r.fade;
  s.light.skyColor = mix(a.hemiSky, c.hemiSky, t);
  s.light.groundColor = mix(a.hemiGround, c.hemiGround, t);
  s.light.hemiIntensity = b.light.hemiIntensity * n(a.hemiK, c.hemiK);
  s.sky.top = mix(a.top, c.top, t);
  s.sky.mid = mix(a.mid, c.mid, t);
  s.sky.horizon = mix(a.horizon, c.horizon, t);
  s.post.exposure = n(a.exposure, c.exposure);
  s.post.grade.warmth = n(a.warmth, c.warmth);
  s.light.lamps = n(a.lamps, c.lamps);
  s.sky.stars = n(a.stars, c.stars);
  s.sky.sunGlow = r.isMoon ? 0 : n(a.glow, c.glow);
  s.sky.cloudLight = lerp(1, 0.2, r.night);
  finish(s, b, r);
}

type Mood = { h: number; top: string; horizon: string; light: string; lamps: number; stars: number };

/** A color script: one mood per time of day (sky top, horizon, light color). */
const SCRIPT: Mood[] = [
  { h: 1, top: "#1d2550", horizon: "#3b4577", light: "#9fb0ff", lamps: 1, stars: 1 },
  { h: 5.4, top: "#5a6aa8", horizon: "#f6b9b0", light: "#ffc9a8", lamps: 0.4, stars: 0.1 },
  { h: 8, top: "#8ac6e6", horizon: "#fbe8d4", light: "#ffeccc", lamps: 0, stars: 0 },
  { h: 12.5, top: "#78bde6", horizon: "#f3ecd8", light: "#fff4dc", lamps: 0, stars: 0 },
  { h: 16, top: "#8fb5dc", horizon: "#ffe0b0", light: "#ffd9a0", lamps: 0, stars: 0 },
  { h: 18.4, top: "#6c6fb0", horizon: "#ff9e7a", light: "#ff9a66", lamps: 0.5, stars: 0 },
  { h: 20, top: "#2c346e", horizon: "#6a5a8c", light: "#a7b4ff", lamps: 1, stars: 0.6 },
];

function colorScript(s: Style, b: Style, hour: number) {
  const r = rig(s, b, hour);
  const own: Mood = {
    h: wrapHour(b.cycle.hour),
    top: b.sky.top,
    horizon: b.sky.horizon,
    light: b.light.sunColor,
    lamps: b.light.lamps,
    stars: b.sky.stars,
  };
  const { a, b: c, t: raw } = around(SCRIPT, own, hour, 1.5);
  // Hold each mood, then change quickly in the middle of the gap.
  const t = smooth(0.35, 0.65, raw);
  const light = mix(a.light, c.light, t);
  s.sky.top = mix(a.top, c.top, t);
  s.sky.horizon = mix(a.horizon, c.horizon, t);
  s.sky.mid = mix(s.sky.top, s.sky.horizon, 0.55);
  s.light.sunColor = light;
  s.light.sunIntensity = (r.isMoon ? 1.0 : b.light.sunIntensity * (0.75 + 0.25 * r.day)) * r.fade;
  // Shade takes the complement of the light: violet under orange, warm under moonlight.
  const L = toOklab(b.light.skyColor)[0];
  s.light.skyColor = mix(b.light.skyColor, complement(light, Math.min(0.9, L * lerp(1, 0.75, r.night)), 0.06), 0.55);
  s.light.groundColor = shade(mix(b.light.groundColor, light, 0.3), lerp(1, 0.55, r.night));
  s.light.hemiIntensity = b.light.hemiIntensity * lerp(1, 0.85, r.night);
  s.light.lamps = lerp(a.lamps, c.lamps, t);
  s.sky.stars = lerp(a.stars, c.stars, t);
  s.sky.sunGlow = r.isMoon ? 0 : Math.max(b.sky.sunGlow * r.day, r.tw * 0.5);
  s.sky.cloudLight = lerp(1, 0.25, r.night);
  finish(s, b, r);
}

type Page = {
  from: number;
  el: number;
  az: number;
  moon?: boolean;
  sun: string;
  sunK: number;
  top: string;
  mid: string;
  horizon: string;
  hemiSky: string;
  hemiGround: string;
  hemiK: number;
  exposure: number;
  warmth: number;
  vignette: number;
  lamps: number;
  stars: number;
  glow: number;
  clouds: number;
};

/** Four illustrated pages: あさ, ひる, ゆうがた, よる. The page holding the preset's hour is the preset. */
const PAGES: Page[] = [
  {
    from: 5,
    el: 22,
    az: 100,
    sun: "#ffe2c4",
    sunK: 0.85,
    top: "#9fd0e8",
    mid: "#d6eef0",
    horizon: "#fde3d0",
    hemiSky: "#d2e0ff",
    hemiGround: "#c7b0a0",
    hemiK: 1,
    exposure: 1,
    warmth: 0.02,
    vignette: 0.2,
    lamps: 0,
    stars: 0,
    glow: 0.3,
    clouds: 1,
  },
  {
    from: 10,
    el: 60,
    az: 30,
    sun: "#fff0d4",
    sunK: 1,
    top: "#8cc0e0",
    mid: "#c9e4ee",
    horizon: "#f5e6d0",
    hemiSky: "#c9d6ff",
    hemiGround: "#c9a08e",
    hemiK: 1,
    exposure: 1,
    warmth: 0.05,
    vignette: 0.25,
    lamps: 0,
    stars: 0,
    glow: 0,
    clouds: 1,
  },
  {
    from: 15.5,
    el: 16,
    az: 255,
    sun: "#ffb37a",
    sunK: 1.1,
    top: "#7a8fd0",
    mid: "#f0b3a0",
    horizon: "#ffd09a",
    hemiSky: "#a9a2e6",
    hemiGround: "#a47a86",
    hemiK: 0.95,
    exposure: 1.05,
    warmth: 0.06,
    vignette: 0.3,
    lamps: 0.35,
    stars: 0,
    glow: 0.7,
    clouds: 0.9,
  },
  {
    from: 19.5,
    el: MOON_EL,
    az: MOON_AZ,
    moon: true,
    sun: "#b4c4ff",
    sunK: 0.5,
    top: "#16224a",
    mid: "#2b3c70",
    horizon: "#4d5a8a",
    hemiSky: "#7a8bcc",
    hemiGround: "#3a4062",
    hemiK: 0.9,
    exposure: 1.0,
    warmth: -0.03,
    vignette: 0.45,
    lamps: 1,
    stars: 1,
    glow: 0,
    clouds: 0.25,
  },
];

function pageFromStyle(b: Style, p: Page): Page {
  return {
    ...p,
    el: b.light.sunElevation,
    az: b.light.sunAzimuth,
    sun: b.light.sunColor,
    sunK: 1,
    top: b.sky.top,
    mid: b.sky.mid,
    horizon: b.sky.horizon,
    hemiSky: b.light.skyColor,
    hemiGround: b.light.groundColor,
    hemiK: 1,
    exposure: b.post.exposure,
    warmth: b.post.grade.warmth,
    vignette: b.post.grade.vignette,
  };
}

function pageIndex(hour: number) {
  const h = wrapHour(hour);
  let i = PAGES.length - 1;
  for (let j = 0; j < PAGES.length; j++) if (PAGES[j].from <= h) i = j;
  return i;
}

/** Name of the picture-book page for an hour, for the lab's clock. */
export function pageName(hour: number) {
  return ["あさ", "ひる", "ゆうがた", "よる"][pageIndex(hour)];
}

function pages(s: Style, b: Style, hour: number) {
  const own = pageIndex(b.cycle.hour);
  const page = (i: number) => (i === own ? pageFromStyle(b, PAGES[i]) : PAGES[i]);
  const i = pageIndex(hour);
  const next = (i + 1) % PAGES.length;
  // Turn the page over the last 20 minutes before the next one starts.
  const t = smooth(-0.34, 0, hourDiff(PAGES[next].from, wrapHour(hour)));
  const a = page(i);
  const c = page(next);
  const n = (x: number, y: number) => lerp(x, y, t);
  // Light dips to zero mid-turn when switching between sun and moon so shadows don't swing.
  const swap = !!a.moon !== !!c.moon;
  const dir = swap ? (t < 0.5 ? a : c) : null;
  s.light.sunElevation = dir ? dir.el : n(a.el, c.el);
  s.light.sunAzimuth = dir ? dir.az : a.az + angDiff(a.az, c.az) * t;
  const fade = swap ? Math.abs(1 - 2 * t) : 1;
  s.light.sunColor = mix(a.sun, c.sun, t);
  s.light.sunIntensity = b.light.sunIntensity * n(a.sunK, c.sunK) * fade;
  s.light.skyColor = mix(a.hemiSky, c.hemiSky, t);
  s.light.groundColor = mix(a.hemiGround, c.hemiGround, t);
  s.light.hemiIntensity = b.light.hemiIntensity * n(a.hemiK, c.hemiK);
  s.sky.top = mix(a.top, c.top, t);
  s.sky.mid = mix(a.mid, c.mid, t);
  s.sky.horizon = mix(a.horizon, c.horizon, t);
  s.sky.sunGlow = n(a.glow, c.glow);
  s.sky.stars = n(a.stars, c.stars);
  s.sky.cloudLight = n(a.clouds, c.clouds);
  const moonAmt = (a.moon ? 1 - t : 0) + (c.moon ? t : 0);
  s.sky.moon = dir ? (dir.moon ? fade : 0) : moonAmt;
  s.light.lamps = n(a.lamps, c.lamps);
  s.light.shadowIntensity = b.light.shadowIntensity * lerp(1, 0.6, moonAmt);
  moonRim(s, b, moonAmt);
  s.post.exposure = n(a.exposure, c.exposure);
  s.post.grade.warmth = n(a.warmth, c.warmth);
  s.post.grade.vignette = n(a.vignette, c.vignette);
}

function dayForNight(s: Style, b: Style, hour: number) {
  const r = rig(s, b, hour);
  const n = r.night;
  const tw = r.tw;
  const g = b.post.grade;
  // The same light all day: warmer near the horizon, and at night the "moon" is just the sun, dimmer.
  s.light.sunColor = mix(b.light.sunColor, "#ffb27a", tw * 0.6);
  s.light.sunIntensity = b.light.sunIntensity * (r.isMoon ? 0.75 : 1) * r.fade;
  s.light.hemiIntensity = b.light.hemiIntensity * lerp(1, 0.75, n);
  // Sky and fog keep their hue but get darker; the grade turns them blue.
  s.sky.horizon = shade(mix(b.sky.horizon, "#ffb48a", tw * 0.5), lerp(1, 0.55, n));
  s.sky.mid = shade(mix(b.sky.mid, "#f0b8a8", tw * 0.35), lerp(1, 0.5, n));
  s.sky.top = shade(b.sky.top, lerp(1, 0.45, n));
  s.sky.sunGlow = r.isMoon ? 0 : Math.max(b.sky.sunGlow, tw * 0.5);
  s.sky.stars = smooth(-4, -14, r.el);
  s.sky.cloudLight = lerp(1, 0.55, n);
  s.light.lamps = smooth(4, -6, r.el);
  // Night lives in the grade.
  s.post.exposure = b.post.exposure * lerp(1, 0.6, n);
  s.post.grade.saturation = g.saturation * lerp(1, 0.5, n) + tw * 0.12;
  s.post.grade.warmth = g.warmth + tw * 0.12 - n * 0.28;
  s.post.grade.contrast = g.contrast + n * 0.08;
  s.post.grade.vignette = g.vignette + n * 0.25;
  finish(s, b, r);
}

const ALGOS: Record<CycleAlgorithm, (s: Style, base: Style, hour: number) => void> = {
  sine,
  relight: relightAlgo,
  keyframes,
  colorScript,
  pages,
  dayForNight,
};

/** The style at `hour` (0..24). Returns a new object; `base` is not modified. */
export function styleAt(base: Style, hour: number): Style {
  const s = structuredClone(base);
  const algo = base.cycle.algorithm;
  // Pages already hold each part of the day; everything else runs on stretched sun time.
  const k = algo === "pages" ? 0 : (base.cycle.stretch ?? 0);
  const b = k > 0 ? { ...base, cycle: { ...base.cycle, hour: sunTime(base.cycle.hour, k) } } : base;
  (ALGOS[algo] ?? sine)(s, b, sunTime(hour, k));
  return s;
}

/** Half the length of the day (hours from noon) at which the sun stands at `el` degrees. */
function halfArc(el: number) {
  const cosH = (Math.sin(el * DEG) - Math.sin(LAT) * Math.sin(DECL)) / (Math.cos(LAT) * Math.cos(DECL));
  return Math.acos(Math.min(1, Math.max(-1, cosH))) / DEG / 15;
}
/** Centered just after sunrise and just before sunset, so dawn, sunrise and golden hour all slow down. */
const SLOW_RISE = 12 - halfArc(3);
const SLOW_SET = 12 + halfArc(3);

/**
 * Clock time to sun time. Sunrise and sunset keep their clock times, midnight and noon too, but
 * the sun moves at (1 - k) speed at sunrise and sunset and (1 + k) at noon and midnight, easing
 * linearly in between. So with k = 0.6 the sun lingers 2.5× longer around the horizon.
 */
export function sunTime(hour: number, k: number) {
  const h = wrapHour(hour);
  if (k <= 0) return h;
  // Segments run from an anchor (midnight, noon) to an event (sunrise, sunset) or back.
  const toEvent = (a: number, e: number) => {
    const t = (h - a) / (e - a);
    return a + (e - a) * (t + k * t * (1 - t));
  };
  const fromEvent = (e: number, b: number) => {
    const t = (h - e) / (b - e);
    return e + (b - e) * (t - k * t * (1 - t));
  };
  if (h < SLOW_RISE) return toEvent(0, SLOW_RISE);
  if (h < 12) return fromEvent(SLOW_RISE, 12);
  if (h < SLOW_SET) return toEvent(12, SLOW_SET);
  return fromEvent(SLOW_SET, 24);
}

/** "17:30" */
export function formatHour(hour: number) {
  const m = Math.round(wrapHour(hour) * 60) % (24 * 60);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
