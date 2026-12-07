import * as THREE from "three";
import { seeded } from "../../engine/kit";
import type { PersonLook } from "./types";

/**
 * Every adjustable part of a `PersonLook`, described once. The dev panel builds its editing
 * panel from these and makes variations by nudging a few of them at random.
 */

export type KnobGroup = "face" | "hair" | "extras" | "body" | "colors";

type Section = Exclude<keyof PersonLook, "height" | "skin">;
type Num = { kind: "num"; min: number; max: number; step: number };
type Pick = { kind: "pick"; options: readonly string[] };
type Bool = { kind: "bool" };
type Color = { kind: "color" };
export type Knob = { section: Section | "root"; key: string; label: string; group: KnobGroup } & (
  | Num
  | Pick
  | Bool
  | Color
);

const num = (
  section: Knob["section"],
  key: string,
  label: string,
  group: KnobGroup,
  min: number,
  max: number,
  step = 0.01,
): Knob => ({ section, key, label, group, kind: "num", min, max, step });
const pick = (
  section: Knob["section"],
  key: string,
  label: string,
  group: KnobGroup,
  options: readonly string[],
): Knob => ({ section, key, label, group, kind: "pick", options });
const bool = (section: Knob["section"], key: string, label: string, group: KnobGroup): Knob => ({
  section,
  key,
  label,
  group,
  kind: "bool",
});
const color = (section: Knob["section"], key: string, label: string): Knob => ({
  section,
  key,
  label,
  group: "colors",
  kind: "color",
});

export const KNOBS: Knob[] = [
  num("root", "height", "height (m)", "body", 1.0, 2.1),
  color("root", "skin", "skin"),
  num("head", "size", "head size", "face", 0.8, 1.25),
  num("head", "width", "head width", "face", 0.85, 1.15),
  num("head", "length", "head length", "face", 0.9, 1.2),
  num("head", "jaw", "chin", "face", 0, 1.4),
  bool("head", "ears", "ears", "face"),
  num("head", "blush", "blush", "face", 0, 1.4),
  color("head", "blushColor", "blush"),
  pick("eyes", "style", "eyes", "face", ["dot", "iris", "smile", "sleepy"]),
  num("eyes", "size", "eye size", "face", 0.6, 1.5),
  num("eyes", "spacing", "eye spacing", "face", 0.24, 0.44),
  num("eyes", "y", "eye height", "face", -0.25, 0.05),
  num("eyes", "tilt", "eye tilt", "face", -0.35, 0.35),
  color("eyes", "color", "iris"),
  bool("eyes", "lashes", "lashes", "face"),
  bool("eyes", "shine", "eye shine", "face"),
  num("brows", "thick", "brow thickness", "face", 0.4, 2),
  num("brows", "y", "brow height", "face", 0.12, 0.38),
  num("brows", "tilt", "brow tilt", "face", -0.4, 0.4),
  num("brows", "arch", "brow arch", "face", 0, 1),
  num("brows", "length", "brow length", "face", 0.6, 1.5),
  color("brows", "color", "brows"),
  pick("nose", "style", "nose", "face", ["none", "dot", "button", "long"]),
  num("nose", "size", "nose size", "face", 0.5, 1.6),
  num("nose", "y", "nose height", "face", -0.35, -0.1),
  pick("mouth", "style", "mouth", "face", ["smile", "soft", "grin"]),
  num("mouth", "width", "mouth width", "face", 0.6, 1.6),
  num("mouth", "y", "mouth height", "face", -0.58, -0.3),
  pick("hair", "style", "haircut", "hair", ["messy", "short", "bob", "wavy", "bun", "halfUp", "shoulder", "long"]),
  color("hair", "color", "hair"),
  num("hair", "volume", "hair volume", "hair", 0, 1.5),
  num("hair", "length", "hair length", "hair", 0, 1),
  num("hair", "fringe", "fringe", "hair", 0, 1),
  num("hair", "part", "parting", "hair", -1, 1),
  num("hair", "mess", "messiness", "hair", 0, 1),
  num("hair", "hairline", "hairline", "hair", 0.25, 0.55),
  pick("glasses", "style", "glasses", "extras", ["none", "round", "panto", "square"]),
  color("glasses", "color", "glasses"),
  num("glasses", "size", "glasses size", "extras", 0.7, 1.3),
  num("glasses", "thick", "frame thickness", "extras", 0.5, 2),
  pick("beard", "style", "beard", "extras", ["none", "stubble", "short"]),
  color("beard", "color", "beard"),
  num("beard", "amount", "beard darkness", "extras", 0, 1),
  num("body", "shoulders", "shoulders", "body", 0.15, 0.28, 0.005),
  num("body", "hips", "hips", "body", 0.13, 0.22, 0.005),
  num("body", "waist", "waist", "body", 0.75, 1.05),
  num("body", "legs", "leg length", "body", 0.5, 0.7),
  num("body", "build", "limb thickness", "body", 0.8, 1.3),
];

/** The object a knob's value lives on. */
export function knobHost(look: PersonLook, k: Knob): Record<string, unknown> {
  return (k.section === "root" ? look : look[k.section]) as unknown as Record<string, unknown>;
}

/** One knob set to one value. A variation is a few of these on top of the current look. */
export type Patch = { section: Knob["section"]; key: string; value: unknown };
export type Variation = { patch: Patch[]; changes: string[] };

export function applyPatch(look: PersonLook, patch: Patch[]): PersonLook {
  const out = structuredClone(look);
  for (const p of patch)
    ((p.section === "root" ? out : out[p.section]) as unknown as Record<string, unknown>)[p.key] = p.value;
  return out;
}

/**
 * A few knobs (from the enabled groups) nudged away from `look`. `strength` 0.5 = subtle,
 * 1 = normal, 2 = wild. Height is left alone: those are real.
 */
export function vary(look: PersonLook, groups: Set<KnobGroup>, strength: number, seed: number): Variation {
  const rnd = seeded(seed);
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;
  const pool = KNOBS.filter((k) => groups.has(k.group) && k.key !== "height" && applies(look, k));
  const n = Math.min(pool.length, Math.max(1, Math.round(1.5 + 2.5 * strength + rnd())));
  const patch: Patch[] = [];
  const changes: string[] = [];
  for (let i = 0; i < n && pool.length; i++) {
    const k = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
    const cur = knobHost(look, k)[k.key];
    let value: unknown;
    if (k.kind === "num") {
      const c = cur as number;
      const span = k.max - k.min;
      let v = c + gauss() * span * 0.22 * strength;
      // Make sure it visibly moves.
      if (Math.abs(v - c) < span * 0.06) v = c + Math.sign(v - c || 1) * span * 0.08;
      v = THREE.MathUtils.clamp(Math.round(v / k.step) * k.step, k.min, k.max);
      value = +v.toFixed(3);
      changes.push(`${k.label} ${v > c ? "↑" : "↓"}`);
    } else if (k.kind === "pick") {
      const others = k.options.filter((o) => o !== cur);
      value = others[Math.floor(rnd() * others.length)];
      changes.push(`${k.label}: ${value as string}`);
    } else if (k.kind === "bool") {
      value = !cur;
      changes.push(`${k.label} ${cur ? "off" : "on"}`);
    } else {
      const c = new THREE.Color(cur as string);
      const hsl = { h: 0, s: 0, l: 0 };
      c.getHSL(hsl);
      c.setHSL(
        (hsl.h + gauss() * 0.03 * strength + 1) % 1,
        THREE.MathUtils.clamp(hsl.s + gauss() * 0.12 * strength, 0, 1),
        THREE.MathUtils.clamp(hsl.l + gauss() * 0.08 * strength, 0.04, 0.96),
      );
      value = `#${c.getHexString()}`;
      changes.push(`${k.label} color`);
    }
    patch.push({ section: k.section, key: k.key, value });
  }
  return { patch, changes };
}

/** Skip knobs that can't show: glasses color without glasses, hair length on short cuts. */
function applies(look: PersonLook, k: Knob) {
  if (k.section === "glasses" && k.key !== "style") return look.glasses.style !== "none";
  if (k.section === "beard" && k.key !== "style") return look.beard.style !== "none";
  if (k.section === "hair" && k.key === "length")
    return ["bob", "wavy", "halfUp", "shoulder", "long"].includes(look.hair.style);
  if (k.section === "hair" && k.key === "mess") return ["messy", "short", "wavy"].includes(look.hair.style);
  if (k.section === "eyes" && k.key === "color") return look.eyes.style === "iris";
  return true;
}
