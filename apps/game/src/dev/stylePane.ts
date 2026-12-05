import * as THREE from "three";
import { Pane } from "tweakpane";
import type { Look } from "../style/look";
import { CYCLE_ALGORITHMS } from "../style/cycle";

export type PaletteEntry = { hex: string; share: number };

/** The flat base colors used in the scene, most-used (by triangles) first. */
export function paletteFromScene(root: THREE.Object3D, max = 28): PaletteEntry[] {
  const weight = new Map<string, number>();
  let total = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const mat = (m.userData.baseMat ?? m.material) as THREE.MeshStandardMaterial;
    if (!mat.isMeshStandardMaterial || mat.vertexColors || mat.map) return;
    const inst = m as THREE.InstancedMesh;
    if (inst.isInstancedMesh && inst.instanceColor) return;
    const g = m.geometry;
    const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    const w = tris * (inst.isInstancedMesh ? inst.count : 1);
    const hex = `#${mat.color.getHexString()}`;
    weight.set(hex, (weight.get(hex) ?? 0) + w);
    total += w;
  });
  return [...weight.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([hex, w]) => ({ hex, share: w / total }));
}

type Actions = {
  isCode: boolean;
  onChange: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onReset: () => void;
  onRename: () => void;
};

/** Tweakpane UI bound directly to a look's style object. Returns a dispose function. */
export function buildPane(container: HTMLElement, look: Look, palette: PaletteEntry[], a: Actions) {
  const s = look.style;
  const pane = new Pane({ container, title: s.name });

  const meta = pane.addFolder({ title: "Preset" });
  meta.addBinding(s, "name").on("change", () => {
    pane.title = s.name;
    a.onRename();
  });
  meta.addButton({ title: "Copy JSON" }).on("click", a.onCopy);
  meta.addButton({ title: "Paste JSON as preset" }).on("click", a.onPaste);
  meta.addButton({ title: "Duplicate" }).on("click", a.onDuplicate);
  meta.addButton({ title: a.isCode ? "Reset to code version" : "Delete preset" }).on("click", a.onReset);

  const sh = pane.addFolder({ title: "Shading" });
  sh.addBinding(s.shading, "model", { options: { standard: "standard", toon: "toon" } });
  sh.addBinding(s.shading, "bands", { min: 2, max: 6, step: 1, label: "toon bands" });
  sh.addBinding(s.shading, "shadowFloor", { min: 0, max: 1, label: "toon floor" });
  sh.addBinding(s.shading, "bandSoftness", { min: 0, max: 1, label: "band softness" });
  sh.addBinding(s.shading, "roughness", { min: 0.2, max: 1.5, label: "roughness ×" });
  sh.addBinding(s.shading, "rim", { min: 0, max: 1 });
  sh.addBinding(s.shading, "rimColor", { label: "rim color" });

  const pal = pane.addFolder({ title: "Palette" });
  pal.addBinding(s.palette, "saturation", { min: 0, max: 2 });
  pal.addBinding(s.palette, "lightness", { min: -0.5, max: 0.5 });
  pal.addBinding(s.palette, "hue", { min: -180, max: 180 });
  const colors = pal.addFolder({ title: "Colors (most used first)", expanded: false });
  const swatches: Record<string, string> = {};
  for (const { hex, share } of palette) {
    swatches[hex] = s.palette.overrides[hex] ?? hex;
    colors
      .addBinding(swatches, hex, { label: `${hex} ${(share * 100).toFixed(share < 0.01 ? 1 : 0)}%` })
      .on("change", () => {
        const v = String(swatches[hex]).toLowerCase();
        if (v === hex) delete s.palette.overrides[hex];
        else s.palette.overrides[hex] = v;
      });
  }

  const de = pane.addFolder({ title: "Surface detail" });
  de.addBinding(s.detail, "grain", { min: 0, max: 0.4 });
  de.addBinding(s.detail, "grainScale", { min: 1, max: 30, label: "grain scale" });
  de.addBinding(s.detail, "splotch", { min: 0, max: 0.5 });
  de.addBinding(s.detail, "splotchScale", { min: 0.05, max: 3, label: "splotch scale" });

  const li = pane.addFolder({ title: "Light" });
  li.addBinding(s.light, "sunColor", { label: "sun color" });
  li.addBinding(s.light, "sunIntensity", { min: 0, max: 6, label: "sun" });
  li.addBinding(s.light, "sunElevation", { min: 5, max: 90, label: "sun height°" });
  li.addBinding(s.light, "sunAzimuth", { min: 0, max: 360, label: "sun angle°" });
  li.addBinding(s.light, "shadowIntensity", { min: 0, max: 1, label: "shadow" });
  li.addBinding(s.light, "skyColor", { label: "sky light" });
  li.addBinding(s.light, "groundColor", { label: "bounce light" });
  li.addBinding(s.light, "hemiIntensity", { min: 0, max: 4, label: "ambient" });
  li.addBinding(s.light, "lamps", { min: 0, max: 1, label: "lamps glow" });

  const sk = pane.addFolder({ title: "Sky & fog", expanded: false });
  sk.addBinding(s.sky, "top");
  sk.addBinding(s.sky, "mid");
  sk.addBinding(s.sky, "horizon");
  sk.addBinding(s.sky, "fogNear", { min: 0, max: 200, label: "fog near" });
  sk.addBinding(s.sky, "fogFar", { min: 20, max: 400, label: "fog far" });
  sk.addBinding(s.sky, "sunGlow", { min: 0, max: 1, label: "sun glow" });
  sk.addBinding(s.sky, "stars", { min: 0, max: 1 });
  sk.addBinding(s.sky, "cloudLight", { min: 0, max: 1, label: "cloud light" });

  const cy = pane.addFolder({ title: "Day & night" });
  const algos = Object.fromEntries(Object.entries(CYCLE_ALGORITHMS).map(([id, name]) => [name, id]));
  cy.addBinding(s.cycle, "algorithm", { options: algos });
  cy.addBinding(s.cycle, "hour", { min: 0, max: 24, step: 0.25, label: "preset's hour" });
  cy.addBinding(s.cycle, "stretch", { min: 0, max: 0.85, label: "long sunsets" });

  const po = pane.addFolder({ title: "Outline" });
  const o = s.post.outline;
  po.addBinding(o, "enabled");
  po.addBinding(o, "width", { min: 0.5, max: 4 });
  po.addBinding(o, "color");
  po.addBinding(o, "tint", { min: 0, max: 1, label: "tint by surface" });
  po.addBinding(o, "wobble", { min: 0, max: 3 });
  po.addBinding(o, "depthThreshold", { min: 0.005, max: 0.3, label: "depth edges" });
  po.addBinding(o, "normalThreshold", { min: 0.05, max: 1, label: "crease angle" });
  po.addBinding(o, "fadeStart", { min: 0, max: 150, label: "fade start m" });
  po.addBinding(o, "fadeEnd", { min: 5, max: 250, label: "fade end m" });
  po.addBinding(o, "foliage", { label: "outline plants" });

  const gr = pane.addFolder({ title: "Camera & grade" });
  gr.addBinding(s.post, "toneMapping", {
    options: { neutral: "neutral", aces: "aces", agx: "agx", none: "none" },
    label: "tone map",
  });
  gr.addBinding(s.post, "exposure", { min: 0.3, max: 2.5 });
  gr.addBinding(s.post.grade, "saturation", { min: 0, max: 2 });
  gr.addBinding(s.post.grade, "contrast", { min: 0.5, max: 1.6 });
  gr.addBinding(s.post.grade, "warmth", { min: -0.3, max: 0.3 });
  gr.addBinding(s.post.grade, "vignette", { min: 0, max: 1 });
  gr.addBinding(s.post.grade, "grain", { min: 0, max: 0.15, label: "film grain" });

  pane.on("change", a.onChange);
  return () => pane.dispose();
}
