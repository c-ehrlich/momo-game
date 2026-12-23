import * as THREE from "three";
import { styleAt } from "./cycle";
import { SURFACE_HASH } from "./noise";
import { needsPost, type Style } from "./types";

/** Every material any Look has made, so we can tell our variants from the game's own materials. */
const allVariants = new WeakSet<THREE.Material>();

const DEG = Math.PI / 180;

const NOISE_GLSL = /* glsl */ `
  ${SURFACE_HASH}
  uniform highp sampler3D uSurfaceGrid;
  float styleNoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    // Cache the lattice, not the pattern. Trilinear filtering interpolates the same
    // eight hashes with the original smooth weights. Never wrap a missing cell.
    vec3 size = vec3(textureSize(uSurfaceGrid, 0)).xzy;
    vec3 cell = i - gridOrigin;
    if (all(greaterThanEqual(cell, vec3(0.0))) && all(lessThan(cell, size - 1.0))) {
      return textureLod(uSurfaceGrid, ((cell + f + 0.5) / size).xzy, 0.0).r;
    }
    return mix(mix(mix(styleHash(i + vec3(0, 0, 0)), styleHash(i + vec3(1, 0, 0)), f.x),
                   mix(styleHash(i + vec3(0, 1, 0)), styleHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(styleHash(i + vec3(0, 0, 1)), styleHash(i + vec3(1, 0, 1)), f.x),
                   mix(styleHash(i + vec3(0, 1, 1)), styleHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
`;

const FRAG_HEAD = /* glsl */ `
  varying vec3 vStyleWP;
  uniform float uStyleSat;
  uniform float uStyleLight;
  uniform float uStyleHue;
  uniform float uGrain;
  uniform float uGrainScale;
  uniform float uSplotch;
  uniform float uSplotchScale;
  uniform float uGrime;
  uniform float uRim;
  uniform vec3 uRimColor;
  ${NOISE_GLSL}
  vec3 styleAlbedo(vec3 c, vec3 wp) {
    // Procedural detail: fine grain plus big soft splotches, faded out where it would alias.
    vec3 gp = wp * uGrainScale;
    float gAA = clamp(1.5 - length(fwidth(gp)) * 1.5, 0.0, 1.0);
    float g = (styleNoise(gp) - 0.5) * 2.0 * gAA;
    vec3 sp = wp * uSplotchScale;
    float s = (styleNoise(sp) * 0.65 + styleNoise(sp * 2.7 + 11.0) * 0.35 - 0.5) * 2.0;
    c *= max(0.0, 1.0 + (uGrain * g + uSplotch * s) * uGrime);
    // Hue rotation around the gray axis.
    if (uStyleHue != 0.0) {
      const vec3 k = vec3(0.57735);
      float ca = cos(uStyleHue);
      c = c * ca + cross(k, c) * sin(uStyleHue) + k * dot(k, c) * (1.0 - ca);
    }
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(vec3(0.0), mix(vec3(l), c, uStyleSat));
    c = uStyleLight >= 0.0 ? mix(c, vec3(1.0), uStyleLight) : c * (1.0 + uStyleLight);
    return c;
  }
`;

/**
 * Toon direct light with the shadow folded in before the band lookup. Three's version multiplies
 * the shadow in afterwards, so surfaces turned away from the sun (which still get a lit-looking
 * band) show the shadow map's self-shadowing noise as stripes ("shadow acne"). Here anything facing
 * away from the sun, or in shadow, simply drops to the darkest band.
 */
const TOON_DIRECT = /* glsl */ `
  varying vec3 vViewPosition;
  struct ToonMaterial { vec3 diffuseColor; };
  void RE_Direct_Toon(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal,
      const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material,
      inout ReflectedLight reflectedLight) {
    float dotNL = dot(geometryNormal, directLight.direction);
    vec3 base = directLight.color;
    float shadow = 1.0;
    #if NUM_DIR_LIGHTS > 0
      base = directionalLights[0].color;
      shadow = clamp(dot(directLight.color, vec3(1.0)) / max(dot(base, vec3(1.0)), 1e-5), 0.0, 1.0);
    #endif
    float lit = dotNL > 0.04 ? shadow : 0.0;
    vec2 coord = vec2((dotNL * 0.5 + 0.5) * lit, 0.0);
    #ifdef USE_GRADIENTMAP
      vec3 band = vec3(texture2D(gradientMap, coord).r);
    #else
      vec3 band = vec3(coord.x > 0.7 ? 1.0 : 0.7);
    #endif
    reflectedLight.directDiffuse += band * base * BRDF_Lambert(material.diffuseColor);
  }
  void RE_IndirectDiffuse_Toon(const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal,
      const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material,
      inout ReflectedLight reflectedLight) {
    reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert(material.diffuseColor);
  }
  #define RE_Direct RE_Direct_Toon
  #define RE_IndirectDiffuse RE_IndirectDiffuse_Toon
`;

type Std = THREE.MeshStandardMaterial;

interface Binding {
  node: THREE.Object3D;
  parent: THREE.Object3D | null;
  children: THREE.Object3D[];
  childCount: number;
  material: THREE.Material | THREE.Material[] | undefined;
}

/**
 * Toon light ramp: `n` flat bands from `floor` to full light. With softness > 0 the step into each
 * brighter band becomes a smooth blend over that fraction of the band.
 */
function toonRamp(n: number, floor: number, softness: number) {
  const W = 128;
  const level = (i: number) => floor + ((1 - floor) * i) / (n - 1);
  const data = new Uint8Array(W);
  for (let x = 0; x < W; x++) {
    const u = ((x + 0.5) / W) * n;
    const i = Math.min(n - 1, Math.floor(u));
    const f = u - i;
    // Blend up from the band below over the start of each band, so the soft part sits on the lit
    // side of the step (the terminator itself starts at the bottom band, matching the shadow).
    const blend = softness > 0 && i > 0 ? THREE.MathUtils.smoothstep(f, 0, softness) : 1;
    data[x] = Math.round(255 * (i > 0 ? level(i - 1) + (level(i) - level(i - 1)) * blend : level(0)));
  }
  const t = new THREE.DataTexture(data, W, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  return t;
}

/**
 * A live instance of a Style: the uniforms, toon ramp and per-material variants it needs.
 * `apply(root)` swaps every MeshStandardMaterial under root for this look's version of it.
 * Editing `style` and calling `refresh()` updates uniforms in place; only changing the shading
 * model rebuilds materials.
 */
export class Look {
  readonly uniforms = {
    uSurfaceGrid: { value: null as THREE.Data3DTexture | null },
    uStyleSat: { value: 1 },
    uStyleLight: { value: 0 },
    uStyleHue: { value: 0 },
    uGrain: { value: 0 },
    uGrainScale: { value: 6 },
    uSplotch: { value: 0 },
    uSplotchScale: { value: 0.5 },
    uRim: { value: 0 },
    uRimColor: { value: new THREE.Color() },
    /** 1 when the post pass runs: foliage then marks itself with alpha 0 so outlines can skip it. */
    uFoliageMark: { value: 0 },
  };
  private variants = new Map<Std, THREE.Material>();
  private bindings: Binding[] = [];
  private active = new Map<Std, THREE.Material>();
  private model: Style["shading"]["model"];
  private ramp: THREE.DataTexture | null = null;
  private rampKey = "";
  private overrides = new Map<string, THREE.Color>();
  /** Time of day, or null to show the preset exactly as authored. */
  private shownHour: number | null = null;
  /** The style actually rendered: `style` at the current hour. */
  current: Style;

  /** `style` is the authored preset (the lab edits it in place; call `refresh()` after). */
  constructor(public style: Style) {
    this.current = style;
    this.model = style.shading.model;
    this.refresh();
  }

  /** Show this look at a time of day (0..24), or as authored (null). */
  /** The time of day shown, or null for the preset as authored. */
  get hour() {
    return this.shownHour;
  }

  setHour(hour: number | null) {
    if (hour === this.shownHour) return;
    this.shownHour = hour;
    this.refresh();
  }

  /**
   * Run `fn` with the look as authored, whatever the hour: stickers and portraits made while it's
   * night in the level would be dark on the page.
   */
  asAuthored<T>(fn: () => T): T {
    const h = this.shownHour;
    this.setHour(null);
    try {
      return fn();
    } finally {
      this.setHour(h);
    }
  }

  refresh() {
    this.current = this.shownHour === null ? this.style : styleAt(this.style, this.shownHour);
    const s = this.current;
    if (s.shading.model !== this.model) {
      this.bindings.length = 0;
      this.active.clear();
      for (const v of this.variants.values()) v.dispose();
      this.variants.clear();
      this.model = s.shading.model;
    }
    const u = this.uniforms;
    u.uStyleSat.value = s.palette.saturation;
    u.uStyleLight.value = s.palette.lightness;
    u.uStyleHue.value = s.palette.hue * DEG;
    u.uGrain.value = s.detail.grain;
    u.uGrainScale.value = s.detail.grainScale;
    u.uSplotch.value = s.detail.splotch;
    u.uSplotchScale.value = s.detail.splotchScale;
    u.uRim.value = s.shading.rim;
    u.uRimColor.value.set(s.shading.rimColor);
    // Without the post pass the alpha would reach the canvas and let the page show through.
    u.uFoliageMark.value = needsPost(s) ? 1 : 0;

    const soft = THREE.MathUtils.clamp(s.shading.bandSoftness ?? 0, 0, 1);
    const key = `${s.shading.bands}|${s.shading.shadowFloor}|${soft}`;
    if (key !== this.rampKey) {
      this.rampKey = key;
      this.ramp?.dispose();
      const t = toonRamp(Math.max(2, Math.round(s.shading.bands)), s.shading.shadowFloor, soft);
      t.generateMipmaps = false;
      t.needsUpdate = true;
      this.ramp = t;
      for (const v of this.variants.values())
        if ((v as THREE.MeshToonMaterial).isMeshToonMaterial) (v as THREE.MeshToonMaterial).gradientMap = t;
    }

    this.overrides.clear();
    for (const [from, to] of Object.entries(s.palette.overrides)) {
      this.overrides.set(from.replace("#", "").toLowerCase(), new THREE.Color(to));
    }
  }

  /** Reuse the main scene's bindings between frames. Snapshots and split views can switch looks. */
  apply(root: THREE.Object3D, reuse = false) {
    if (!reuse || this.bindings[0]?.node !== root || !this.stillBound()) this.bind(root, reuse);
    for (const [base, variant] of this.active) this.sync(base, variant);
  }

  private bind(root: THREE.Object3D, reuse: boolean) {
    this.bindings.length = 0;
    this.active.clear();
    root.traverse((node) => {
      const mesh = node as THREE.Mesh;
      const cur = mesh.material;
      if (mesh.isMesh && !Array.isArray(cur)) {
        const base = allVariants.has(cur) ? (mesh.userData.baseMat as Std | undefined) : (cur as Std);
        if (base?.isMeshStandardMaterial) {
          mesh.userData.baseMat = base;
          mesh.material = this.variant(base);
          this.active.set(base, mesh.material);
        }
      }
      if (reuse)
        this.bindings.push({
          node,
          parent: node.parent,
          children: node.children,
          childCount: node.children.length,
          material: mesh.isMesh ? mesh.material : undefined,
        });
    });
  }

  private stillBound() {
    // A new child changes the count. Even a one-for-one swap (clothes, held items)
    // detaches the previous child. Also catch direct material swaps without a graph edit.
    for (const { node, parent, children, childCount, material } of this.bindings) {
      if (
        children.length !== childCount ||
        node.parent !== parent ||
        (material && (node as THREE.Mesh).material !== material)
      )
        return false;
    }
    return true;
  }

  dispose() {
    this.bindings.length = 0;
    this.active.clear();
    for (const v of this.variants.values()) v.dispose();
    this.variants.clear();
    this.ramp?.dispose();
  }

  private variant(base: Std) {
    let v = this.variants.get(base);
    if (!v) {
      v = this.make(base);
      this.variants.set(base, v);
      allVariants.add(v);
    }
    return v;
  }

  /** Copy properties the game may animate on its own materials (blinking lights, fades). */
  private sync(base: Std, v: THREE.Material) {
    const m = v as Std;
    const over = this.overrides.size ? this.overrides.get(base.color.getHexString()) : undefined;
    m.color.copy(over ?? base.color);
    m.emissive.copy(base.emissive);
    // Lamps and lit windows glow brighter at night; clouds dim.
    const lamp = base.userData.lamp as number | undefined;
    m.emissiveIntensity = lamp
      ? base.emissiveIntensity + lamp * this.current.light.lamps
      : base.userData.cloud
        ? base.emissiveIntensity * this.current.sky.cloudLight
        : base.emissiveIntensity;
    if (base.userData.cloud) m.color.copy(base.color).multiplyScalar(0.35 + 0.65 * this.current.sky.cloudLight);
    m.opacity = base.opacity;
    // Things that fade stop writing depth, so their ink outlines go too.
    m.depthWrite = base.depthWrite;
    m.visible = base.visible;
    if (m.isMeshStandardMaterial)
      m.roughness = THREE.MathUtils.clamp(base.roughness * this.current.shading.roughness, 0.05, 1);
  }

  private make(base: Std): THREE.Material {
    let v: Std | THREE.MeshToonMaterial;
    if (this.model === "toon") {
      v = new THREE.MeshToonMaterial({
        color: base.color,
        map: base.map,
        vertexColors: base.vertexColors,
        transparent: base.transparent,
        opacity: base.opacity,
        side: base.side,
        depthWrite: base.depthWrite,
        depthTest: base.depthTest,
        fog: base.fog,
        emissive: base.emissive,
        emissiveIntensity: base.emissiveIntensity,
        emissiveMap: base.emissiveMap,
        alphaTest: base.alphaTest,
        gradientMap: this.ramp,
      });
      v.name = base.name;
    } else {
      v = base.clone();
    }
    const grimeK = (base.userData.grime as number | undefined) ?? 1;
    const baseCompile = base.onBeforeCompile.bind(base);
    const baseKey = base.customProgramCacheKey();
    v.onBeforeCompile = (shader, renderer) => {
      baseCompile(shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      // Per material (see `grime` in kit.ts); every variant has its own uniform object.
      shader.uniforms.uGrime = { value: grimeK };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vStyleWP;")
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
          {
            vec4 swp = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              swp = instanceMatrix * swp;
            #endif
            vStyleWP = (modelMatrix * swp).xyz;
          }`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <lights_toon_pars_fragment>", TOON_DIRECT)
        .replace("#include <common>", `#include <common>\n${FRAG_HEAD}`)
        .replace(
          "#include <color_fragment>",
          "#include <color_fragment>\ndiffuseColor.rgb = styleAlbedo(diffuseColor.rgb, vStyleWP);",
        )
        .replace(
          "#include <opaque_fragment>",
          "outgoingLight += uRimColor * uRim * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);\n#include <opaque_fragment>",
        );
    };
    const foliage = base.userData.foliage === true;
    if (foliage) {
      // Alpha marks foliage for the post pass (opaque materials write alpha straight through).
      const prev = v.onBeforeCompile;
      v.onBeforeCompile = (shader, renderer) => {
        prev.call(v, shader, renderer);
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nuniform float uFoliageMark;")
          .replace(
            "#include <dithering_fragment>",
            "#include <dithering_fragment>\nif (uFoliageMark > 0.5) gl_FragColor.a = 0.0;",
          );
      };
    }
    v.customProgramCacheKey = () => `look3|${foliage ? "f" : ""}|${baseKey}`;
    return v;
  }
}

/** Sun direction (pointing toward the sun) from a style's elevation and azimuth. */
export function sunDirection(s: Style, out = new THREE.Vector3()) {
  const el = s.light.sunElevation * DEG;
  const az = s.light.sunAzimuth * DEG;
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
}
