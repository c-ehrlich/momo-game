import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Occluders } from "./occlusion";

/** Small helpers for building chunky, soft-looking models out of primitives. */

const matCache = new Map<string, THREE.MeshStandardMaterial>();

export function mat(
  color: THREE.ColorRepresentation,
  o: { rough?: number; emissive?: THREE.ColorRepresentation; emissiveIntensity?: number } = {},
) {
  const key = `${new THREE.Color(color).getHexString()}|${o.rough ?? 0.85}|${o.emissive === undefined ? "" : new THREE.Color(o.emissive).getHexString()}|${o.emissiveIntensity ?? 0}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.85, metalness: 0 });
    if (o.emissive !== undefined) {
      m.emissive.set(o.emissive);
      m.emissiveIntensity = o.emissiveIntensity ?? 1;
    }
    matCache.set(key, m);
    sharedMats.add(m);
  }
  return m;
}

/** Mark a material as a light source: at night its glow goes up by `k` (see Style.light.lamps). */
export function glows<M extends THREE.Material>(m: M, k: number) {
  m.userData.lamp = k;
  return m;
}

/**
 * How weathered a material looks: multiplies the style's world-space grain and splotches on it
 * (1 = as the style says, 0 = clean paint, 2.5 = rusty tin or damp concrete). Weathering comes from
 * this and from color choice, never from extra geometry. Like `glows`, it marks the (shared) material.
 */
export function grime<M extends THREE.Material>(m: M, k: number) {
  m.userData.grime = k;
  return m;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function cached<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
    sharedGeoms.add(g);
  }
  return g as T;
}

export const geo = {
  rbox: (w: number, h: number, d: number, r = 0.08) =>
    cached(
      `rbox${w},${h},${d},${r}`,
      () => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999),
    ),
  /** Plain box (12 triangles) for thin trim and repeated small parts where rounding isn't visible. */
  box: (w: number, h: number, d: number) => cached(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)),
  sphere: (r: number, w = 20, h = 14) => cached(`sph${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h)),
  cyl: (rt: number, rb: number, h: number, seg = 16) =>
    cached(`cyl${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)),
  capsule: (r: number, len: number, cap = 4, seg = 12) =>
    cached(`cap${r},${len},${cap},${seg}`, () => new THREE.CapsuleGeometry(r, len, cap, seg)),
  cone: (r: number, h: number, seg = 12) => cached(`cone${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg)),
  torus: (r: number, tube: number, arc = Math.PI * 2) =>
    cached(`tor${r},${tube},${arc}`, () => new THREE.TorusGeometry(r, tube, 8, 20, arc)),
};

/** Create a shadow-casting mesh, position it, add it to a parent. */
export function part(
  parent: THREE.Object3D,
  g: THREE.BufferGeometry,
  m: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  o: { rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number; shadow?: boolean } = {},
) {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
  mesh.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  mesh.castShadow = o.shadow ?? true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function group(parent: THREE.Object3D, x = 0, y = 0, z = 0, ry = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  parent.add(g);
  return g;
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();

export function m4(x: number, y: number, z: number, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) {
  tmpQ.setFromEuler(tmpE.set(rx, ry, rz));
  return tmpM.clone().compose(tmpP.set(x, y, z), tmpQ, tmpS.set(sx, sy, sz));
}

type Batch = {
  geom: THREE.BufferGeometry;
  mat: THREE.Material;
  matrices: THREE.Matrix4[];
  colors: (THREE.Color | null)[];
  cast: boolean;
};

/**
 * Layer for stand-ins that only cast shadows: the sun's shadow camera sees it, the game's cameras
 * don't (trees cast their shadows from a lighter build than the one you see).
 */
export const SHADOW_ONLY = 1;

/**
 * Cheaper stand-in geometry → the full one. Something that swaps in a coarse build when it's far away
 * registers it here, so close-ups of it (wish pictures) can put the full one back.
 */
export const fullDetail = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** Collects many copies of the same mesh and turns each kind into one InstancedMesh (one draw call). */
export class Instancer {
  private batches = new Map<string, Batch>();
  private pending: ((scene: THREE.Object3D) => void)[] = [];

  /** Run `fn` at the next flush (for collections that draw themselves, like trees). */
  later(fn: (scene: THREE.Object3D) => void) {
    this.pending.push(fn);
  }

  define(key: string, geom: THREE.BufferGeometry, material: THREE.Material, cast = true) {
    this.batches.set(key, { geom, mat: material, matrices: [], colors: [], cast });
  }

  add(key: string, matrix: THREE.Matrix4, color?: THREE.ColorRepresentation) {
    const b = this.batches.get(key);
    if (!b) throw new Error(`Instancer: unknown key ${key}`);
    b.matrices.push(matrix);
    b.colors.push(color === undefined ? null : new THREE.Color(color));
  }

  flush(scene: THREE.Object3D) {
    for (const b of this.batches.values()) {
      if (b.matrices.length === 0) continue;
      const mesh = new THREE.InstancedMesh(b.geom, b.mat, b.matrices.length);
      mesh.castShadow = b.cast;
      mesh.receiveShadow = true;
      const anyColor = b.colors.some((c) => c);
      b.matrices.forEach((mtx, i) => {
        mesh.setMatrixAt(i, mtx);
        if (anyColor) mesh.setColorAt(i, b.colors[i] ?? new THREE.Color("#ffffff"));
      });
      mesh.computeBoundingSphere();
      scene.add(mesh);
    }
    this.batches.clear();
    const pending = this.pending;
    this.pending = [];
    for (const fn of pending) fn(scene);
  }
}

/** Draw text onto a canvas texture (used for shop signs). */
export function textTexture(text: string, o: { bg: string; fg: string; w?: number; h?: number; font?: string }) {
  const c = document.createElement("canvas");
  c.width = o.w ?? 512;
  c.height = o.h ?? 128;
  const g = c.getContext("2d")!;
  g.fillStyle = o.bg;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = o.fg;
  g.font = o.font ?? `900 ${Math.floor(c.height * 0.62)}px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, c.width / 2, c.height / 2 + c.height * 0.04, c.width * 0.9);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)];

/** Deterministic PRNG so the world looks the same on every load. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type PartGroup = { mat: THREE.Material; cast: boolean; meshes: THREE.Mesh[]; indexed: boolean; paint?: boolean };

// Only the kit's plain, immutable paint can move into RGB. In particular, keep
// textured, glowing, weathered and individually recolorable materials separate.
function canPack(mesh: THREE.Mesh, m: THREE.Material): m is THREE.MeshStandardMaterial {
  return (
    sharedMats.has(m) &&
    m instanceof THREE.MeshStandardMaterial &&
    !m.map &&
    !m.vertexColors &&
    !m.transparent &&
    !m.emissive.getHex() &&
    !m.metalness &&
    m.visible &&
    m.opacity === 1 &&
    m.side === THREE.FrontSide &&
    !m.alphaTest &&
    !Object.keys(m.userData).length &&
    !Object.hasOwn(m, "onBeforeCompile") &&
    mesh.visible &&
    mesh.receiveShadow &&
    mesh.layers.mask === 1 &&
    !mesh.renderOrder &&
    !mesh.customDepthMaterial &&
    !mesh.morphTargetInfluences &&
    !mesh.userData.dynamic &&
    !mesh.children.length &&
    !(mesh as THREE.SkinnedMesh).isSkinnedMesh &&
    mesh.geometry.drawRange.start === 0 &&
    mesh.geometry.drawRange.count === Infinity &&
    Object.keys(mesh.geometry.attributes).every((k) => k === "position" || k === "normal" || k === "uv") &&
    mesh.scale.x * mesh.scale.y * mesh.scale.z > 0 &&
    canCopyParts(mesh.geometry, ["position", "normal"])
  );
}

function collectPart(
  groups: Map<string, PartGroup>,
  mesh: THREE.Mesh,
  m: THREE.Material,
  pack: false | "props" | "scenery",
) {
  const indexed = !!pack && canPack(mesh, m);
  // Scenery still needs its usual per-material bake. An opted-in prop leaves
  // unsupported children exactly where the builder put them.
  if (pack === "props" && !indexed) return;
  const key = `${indexed ? "paint:" + m.roughness : m.uuid}|${mesh.castShadow}`;
  let group = groups.get(key);
  if (!group) groups.set(key, (group = { mat: m, cast: mesh.castShadow, meshes: [], indexed }));
  if (group.mat !== m) group.paint = true;
  group.meshes.push(mesh);
}

const paints = new Map<number, THREE.MeshStandardMaterial>();
function partMaterial(group: PartGroup) {
  if (!group.paint) return group.mat;
  const { roughness } = group.mat as THREE.MeshStandardMaterial;
  let paint = paints.get(roughness);
  if (!paint) {
    paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness });
    paints.set(roughness, paint);
    sharedMats.add(paint);
  }
  return paint;
}

function canCopyParts(g: THREE.BufferGeometry, keep: string[]) {
  if (g.morphTargetsRelative || (g.index && g.index.itemSize !== 1)) return false;
  for (const key of keep) {
    const attr = g.attributes[key];
    if (
      !(attr instanceof THREE.BufferAttribute) ||
      !(attr.array instanceof Float32Array) ||
      attr.normalized ||
      attr.gpuType !== THREE.FloatType ||
      attr.itemSize !== (key === "uv" ? 2 : 3) ||
      attr.count !== g.attributes.position.count
    )
      return false;
  }
  return true;
}

/**
 * Write parts straight into the final buffers in triangle order. Packed groups
 * keep source indices so adding RGB doesn't duplicate it at every triangle corner.
 */
function mergeParts({ meshes, mat, paint, indexed }: PartGroup, space: "matrix" | "matrixWorld") {
  const mapped = "map" in mat && !!mat.map;
  const keep = ["position", "normal", ...(mapped ? ["uv"] : []), ...(mat.vertexColors ? ["color"] : [])];
  let count = 0;
  let corners = 0;
  for (const { geometry } of meshes) {
    if (!canCopyParts(geometry, keep)) {
      // Let Three handle other layouts (e.g. packed colors or interleaved attributes).
      const geoms = meshes.map((mesh) => {
        const g = mesh.geometry.clone();
        for (const name of Object.keys(g.attributes)) if (!keep.includes(name)) g.deleteAttribute(name);
        g.morphAttributes = {};
        g.applyMatrix4(mesh[space]);
        return g.index ? g.toNonIndexed() : g;
      });
      return mergeGeometries(geoms);
    }
    const length = geometry.index?.count ?? geometry.attributes.position.count;
    corners += length;
    count += indexed ? geometry.attributes.position.count : length;
  }

  const indices =
    indexed && meshes.some((m) => m.geometry.index)
      ? count < 65535
        ? new Uint16Array(corners)
        : new Uint32Array(corners)
      : null;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uvs = mapped ? new Float32Array(count * 2) : null;
  // Linear RGB8 would visibly round dark colors. Normalized RGB16 halves the
  // extra storage compared with floats and keeps the dark details.
  const colors = paint ? new Uint16Array(count * 3) : mat.vertexColors ? new Float32Array(count * 3) : null;
  const v = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3();
  let out = 0;
  let corner = 0;
  for (const mesh of meshes) {
    const { attributes, index } = mesh.geometry;
    const { position, normal, uv, color } = attributes;
    const tint = paint ? (mesh.material as THREE.MeshStandardMaterial).color : null;
    const rgb = tint && [Math.round(tint.r * 65535), Math.round(tint.g * 65535), Math.round(tint.b * 65535)];
    const matrix = mesh[space];
    normalMatrix.getNormalMatrix(matrix);
    if (indices) {
      const n = index?.count ?? position.count;
      for (let i = 0; i < n; i++) indices[corner++] = out + (index ? index.array[i] : i);
    }
    const length = indexed ? position.count : (index?.count ?? position.count);
    for (let i = 0; i < length; i++, out++) {
      const src = index && !indexed ? index.array[i] : i;
      v.fromArray(position.array, src * 3)
        .applyMatrix4(matrix)
        .toArray(positions, out * 3);
      v.fromArray(normal.array, src * 3)
        .applyNormalMatrix(normalMatrix)
        .toArray(normals, out * 3);
      if (uvs) {
        uvs[out * 2] = uv.array[src * 2];
        uvs[out * 2 + 1] = uv.array[src * 2 + 1];
      }
      if (colors) {
        if (rgb) colors.set(rgb, out * 3);
        else v.fromArray(color.array, src * 3).toArray(colors, out * 3);
      }
    }
  }
  const merged = new THREE.BufferGeometry();
  if (indices) merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  if (uvs) merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  if (colors) merged.setAttribute("color", new THREE.BufferAttribute(colors, 3, !!paint));
  return merged;
}

/**
 * Merge the direct mesh children of `g` that share a material into one mesh each, in `g`'s own
 * space. For animated models (the avatar, critters): each joint group keeps moving, but costs one
 * draw call per material instead of one per part. `keep` = children to leave alone (blinking eyes).
 */
export function mergeChildren(g: THREE.Object3D, keep: Set<THREE.Object3D> = new Set(), pack = false) {
  const groups = new Map<string, PartGroup>();
  for (const c of g.children) {
    const m = c as THREE.Mesh;
    if (
      !m.isMesh ||
      (m as THREE.InstancedMesh).isInstancedMesh ||
      keep.has(m) ||
      Array.isArray(m.material) ||
      m.children.length
    )
      continue;
    collectPart(groups, m, m.material, pack && "props");
  }
  for (const e of groups.values()) {
    if (e.meshes.length < 2) continue;
    for (const m of e.meshes) m.updateMatrix();
    const merged = mergeParts(e, "matrix");
    if (!merged) continue;
    for (const m of e.meshes) m.removeFromParent();
    const mesh = new THREE.Mesh(merged, partMaterial(e));
    mesh.castShadow = e.cast;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}

/** True for geometries and materials from the shared caches above: they outlive any one world. */
export function isShared(o: THREE.BufferGeometry | THREE.Material) {
  return (o as THREE.Material).isMaterial
    ? sharedMats.has(o as THREE.Material)
    : sharedGeoms.has(o as THREE.BufferGeometry);
}
const sharedMats = new WeakSet<THREE.Material>();
const sharedGeoms = new WeakSet<THREE.BufferGeometry>();

/**
 * Free the GPU memory of everything under `root` (geometries, materials, textures, instance
 * buffers), except the shared cached geometries and materials, which later worlds reuse.
 * Disposing is safe even for something still referenced elsewhere: three re-uploads it on next use.
 */
export function disposeTree(root: THREE.Object3D) {
  const geoms = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.geometry) return;
    if (!isShared(m.geometry)) geoms.add(m.geometry);
    for (const mt of Array.isArray(m.material) ? m.material : [m.material]) {
      if (!mt) continue;
      // Looks swap materials at render time; the game's own material is kept here.
      const base = (o.userData.baseMat as THREE.Material | undefined) ?? mt;
      for (const x of [mt, base]) {
        for (const v of Object.values(x)) if ((v as THREE.Texture)?.isTexture) texs.add(v as THREE.Texture);
        if (!isShared(x)) mats.add(x);
      }
    }
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).skeleton.dispose();
  });
  for (const g of geoms) g.dispose();
  for (const m of mats) m.dispose();
  for (const t of texs) t.dispose();
  return { geometries: geoms.size, materials: mats.size, textures: texs.size };
}

/** Frame-rate independent ease toward `target`. Never returns NaN: a bad value snaps to the target. */
export function damp(current: number, target: number, rate: number, dt: number) {
  const v = current + (target - current) * (1 - Math.exp(-rate * Math.max(dt, 0)));
  return Number.isFinite(v) ? v : Number.isFinite(target) ? target : 0;
}

/**
 * Stop the small parts under `root` from casting shadows: anything whose largest world-space size
 * (over all instances, for an `InstancedMesh`) is under `maxSize` meters. Meant for building
 * façades, whose window frames, sills, hoods and railings are most of a street's triangles but only
 * throw a few centimeters of shadow onto their own wall. Walls, roofs, cornices and balconies stay
 * casters, so the building's shadow keeps its outline. Not for things standing on the ground (a
 * bollard's shadow is what grounds it).
 */
export function noDetailShadows(root: THREE.Object3D, maxSize = 3) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const m = new THREE.Matrix4();
  const size = new THREE.Vector3();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.castShadow) return;
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const im = mesh as THREE.InstancedMesh;
    if (im.isInstancedMesh) {
      // Instances spread over a whole row: judge each one alone.
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m);
        box.copy(g.boundingBox!).applyMatrix4(m.premultiply(mesh.matrixWorld)).getSize(size);
        if (Math.max(size.x, size.y, size.z) >= maxSize) return;
      }
      mesh.castShadow = false;
      return;
    }
    box.copy(g.boundingBox!).applyMatrix4(mesh.matrixWorld).getSize(size);
    if (Math.max(size.x, size.y, size.z) < maxSize) mesh.castShadow = false;
  });
}

/**
 * Join static `InstancedMesh`es under `root` that draw the same thing (same material, shadow flag and
 * geometry shape) into one per kind, added to `root`. Kit builders instance their repeated parts per
 * building (windows, sills, chimneys), so a street of them would otherwise cost a draw call per
 * building per part. Geometries count as the same when their vertex data match, even if each
 * builder made its own copy. Anything with `userData.dynamic` (or under it) is left alone.
 */
export function mergeInstances(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const shapes = new Map<string, string>();
  const shapeOf = (g: THREE.BufferGeometry) => {
    let id = shapes.get(g.uuid);
    if (id === undefined) {
      const p = g.attributes.position.array;
      let h = 0;
      for (let i = 0; i < p.length; i += 7) h = (h * 31 + Math.round(p[i] * 1000)) | 0;
      id = `${p.length}|${g.index?.count ?? 0}|${Object.keys(g.attributes).sort().join(",")}|${h}`;
      shapes.set(g.uuid, id);
    }
    return id;
  };
  const kinds = new Map<string, THREE.InstancedMesh[]>();
  const visit = (o: THREE.Object3D) => {
    if (o.userData.dynamic) return;
    const im = o as THREE.InstancedMesh;
    if (im.isInstancedMesh && !Array.isArray(im.material) && im.count > 0) {
      const key = `${im.material.uuid}|${im.castShadow}|${shapeOf(im.geometry)}`;
      let list = kinds.get(key);
      if (!list) kinds.set(key, (list = []));
      list.push(im);
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  let before = 0;
  let after = 0;
  const m = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const color = new THREE.Color();
  for (const list of kinds.values()) {
    before += list.length;
    after++;
    if (list.length < 2) continue;
    const total = list.reduce((n, im) => n + im.count, 0);
    const first = list[0];
    const out = new THREE.InstancedMesh(first.geometry, first.material, total);
    out.castShadow = first.castShadow;
    out.receiveShadow = true;
    const colored = list.some((im) => im.instanceColor);
    let k = 0;
    for (const im of list) {
      local.multiplyMatrices(toRoot, im.matrixWorld);
      for (let i = 0; i < im.count; i++, k++) {
        im.getMatrixAt(i, m);
        out.setMatrixAt(k, m.premultiply(local));
        if (colored) {
          if (im.instanceColor) im.getColorAt(i, color);
          else color.set(0xffffff);
          out.setColorAt(k, color);
        }
      }
      im.removeFromParent();
    }
    out.computeBoundingSphere();
    root.add(out);
  }
  return { before, after };
}

/**
 * Merge every static mesh under `root` that shares a material into a single mesh.
 * Turns hundreds of draw calls into a few dozen, which matters a lot on iPad.
 * Anything with `userData.dynamic = true` (or under such a parent) is left alone.
 */
export function bakeStatic(root: THREE.Object3D, depthPrepass = false, pack = false) {
  root.updateMatrixWorld(true);
  const occluders = depthPrepass ? new Occluders() : null;
  const groups = new Map<string, PartGroup>();
  const visit = (o: THREE.Object3D) => {
    if (o.userData.dynamic) return;
    if ((o as THREE.Mesh).isMesh && !(o as THREE.InstancedMesh).isInstancedMesh) {
      const mesh = o as THREE.Mesh;
      const m = mesh.material;
      if (!Array.isArray(m) && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial && !m.transparent) {
        collectPart(groups, mesh, m, pack && "scenery");
      }
    }
    for (const c of o.children) visit(c);
  };
  visit(root);

  let before = 0;
  let after = 0;
  for (const g of groups.values()) {
    before += g.meshes.length;
    if (g.meshes.length < 2) {
      after++;
      continue;
    }
    const merged = mergeParts(g, "matrixWorld");
    if (!merged) continue;
    occluders?.add(merged, g.mat);
    for (const m of g.meshes) m.removeFromParent();
    const mesh = new THREE.Mesh(merged, partMaterial(g));
    mesh.castShadow = g.cast;
    mesh.receiveShadow = true;
    root.add(mesh);
    after++;
  }
  occluders?.flush(root);
  return { before, after };
}
