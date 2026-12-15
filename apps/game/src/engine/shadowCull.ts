import * as THREE from "three";
import type { Env } from "./renderer";

/**
 * Restrict the directional shadow pass to casters that could reach this view.
 * Three r187 calls the shadow frustum's intersectsObject before preparing a depth
 * draw. Keep the original light test and leave the color pass and scene alone.
 */
export class ShadowCull {
  private view = new THREE.Frustum();
  private projection = new THREE.Matrix4();
  private center = new THREE.Vector3();
  private slopes = new Float64Array(6);
  private padding = 0;
  private floor = -Infinity;
  private camera: THREE.Camera | null = null;
  private readonly light: THREE.Frustum;
  private readonly original: THREE.Frustum["intersectsObject"];

  constructor(
    private renderer: THREE.WebGLRenderer,
    private env: Env,
    private readonly bounded: boolean,
  ) {
    this.light = env.sun.shadow.getFrustum();
    this.original = this.light.intersectsObject;
  }

  render(camera: THREE.Camera) {
    const renderer = this.renderer;
    const { scene, sun } = this.env;
    const shadow = sun.shadow;
    if (
      renderer.xr.isPresenting ||
      renderer.shadowMap.type !== THREE.PCFShadowMap ||
      !shadow.autoUpdate ||
      !renderer.shadowMap.autoUpdate
    ) {
      renderer.render(scene, camera);
      return;
    }

    this.camera = camera;
    this.light.intersectsObject = this.intersects;
    try {
      renderer.render(scene, camera);
    } finally {
      this.light.intersectsObject = this.original;
      this.camera = null;
    }
  }

  // Prepare lazily. Three has updated both cameras and all world matrices by
  // the first shadow test, including the lens shift during photo transitions.
  private prepare(camera: THREE.Camera) {
    this.view.setFromProjectionMatrix(
      this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      camera.coordinateSystem,
      camera.reversedDepth,
    );
    const { scene, sun, sunDir } = this.env;
    // The game renders each world view at the top level. In r187 the color
    // lists are complete before the shadow pass, including fading walls.
    this.floor = this.bounded ? receiverFloor(this.renderer.renderLists.get(scene, 0)) : -Infinity;
    for (let i = 0; i < 6; i++) this.slopes[i] = this.view.planes[i].normal.dot(sunDir);

    const { camera: sc, mapSize, radius, bias, normalBias } = sun.shadow;
    const texel = Math.max((sc.right - sc.left) / mapSize.x, (sc.top - sc.bottom) / mapSize.y) / sc.zoom;
    // Cover the PCF disk, bilinear footprint and both biases, with a margin
    // for precision. Keep at least 20 cm around the caster at current settings.
    this.padding = Math.max(
      0.2,
      (radius + 2) * texel + Math.abs(normalBias) + Math.abs(bias) * (sc.far - sc.near) + 0.01,
    );
  }

  private intersects = (object: THREE.Object3D) => {
    if (!this.original.call(this.light, object)) return false;
    const mesh = object as THREE.Mesh;
    // Three gives instanced, batched and skinned meshes object-level bounds.
    // Leave these and other deforming/custom casters to its light test.
    if (
      !mesh.isMesh ||
      "boundingSphere" in mesh ||
      mesh.morphTargetInfluences ||
      mesh.customDepthMaterial ||
      mesh.geometry.attributes.sway ||
      Array.isArray(mesh.material) ||
      (mesh.material as THREE.MeshStandardMaterial).displacementMap ||
      (mesh.material as THREE.ShaderMaterial).isShaderMaterial
    )
      return true;
    const sphere = mesh.geometry.boundingSphere;
    if (!sphere) return true;

    if (this.camera) {
      this.prepare(this.camera);
      this.camera = null;
    }
    const matrix = mesh.matrixWorld;
    const e = matrix.elements;
    this.center.copy(sphere.center).applyMatrix4(matrix);

    // A possible receiver lies at center - t * sunDir, t >= 0, within
    // the inflated caster. Intersect the allowed distances for all six planes.
    let lo = 0;
    let hi = Infinity;
    const sy = this.env.sunDir.y;
    if (this.floor > -Infinity && sy > 0) {
      const top = this.center.y + sphere.radius * Math.sqrt(e[1] * e[1] + e[5] * e[5] + e[9] * e[9]);
      hi = (top + this.padding - this.floor) / sy;
    }
    for (let i = 0; i < 6; i++) {
      const plane = this.view.planes[i];
      const { x, y, z } = plane.normal;
      // Project the local sphere onto this world plane. The transpose of
      // the linear transform also handles sheared, animated joint hierarchies.
      const a = x * e[0] + y * e[1] + z * e[2];
      const b = x * e[4] + y * e[5] + z * e[6];
      const c = x * e[8] + y * e[9] + z * e[10];
      const reach = sphere.radius * Math.sqrt(a * a + b * b + c * c);
      const d = plane.distanceToPoint(this.center) + reach + this.padding;
      const slope = this.slopes[i];
      if (slope > 0) hi = Math.min(hi, d / slope);
      else if (slope < 0) lo = Math.max(lo, d / slope);
      else if (d < 0) return false;
      if (lo > hi) return false;
    }
    return true;
  };
}

// Optional tighter test. Once a ray is below every visible receiver it can
// never reach the picture. Fall back to an unlimited ray for unknown motion.
function receiverFloor(list: THREE.WebGLRenderList) {
  let floor = Infinity;
  for (const items of [list.opaque, list.transparent, list.transmissive]) {
    for (const { object, material } of items) {
      if (!object.receiveShadow) continue;
      if (
        !(object instanceof THREE.Mesh) ||
        object instanceof THREE.SkinnedMesh ||
        object instanceof THREE.BatchedMesh ||
        object.morphTargetInfluences ||
        (material as THREE.MeshStandardMaterial).displacementMap ||
        (material as THREE.ShaderMaterial).isShaderMaterial
      )
        return -Infinity;

      const g = object.geometry;
      const tree = !!g.attributes.sway;
      if (!tree && Object.hasOwn(object.userData.baseMat ?? material, "onBeforeCompile")) return -Infinity;
      if (!g.boundingBox) g.computeBoundingBox();
      // treeMaterial displaces by at most 0.082 m along any local axis.
      const unit = tree ? local.copy(g.boundingBox!).expandByScalar(0.1) : g.boundingBox!;
      const box = object instanceof THREE.InstancedMesh ? instanceBox(object, unit) : unit;
      const { min, max } = box;
      const e = object.matrixWorld.elements;
      // Transform just the lowest corner along the world Y axis.
      const y =
        e[13] +
        e[1] * (e[1] > 0 ? min.x : max.x) +
        e[5] * (e[5] > 0 ? min.y : max.y) +
        e[9] * (e[9] > 0 ? min.z : max.z);
      floor = Math.min(floor, y);
    }
  }
  return Number.isFinite(floor) ? floor : -Infinity;
}

const local = new THREE.Box3();
const tmp = new THREE.Box3();
const transform = new THREE.Matrix4();
const bounds = new WeakMap<THREE.InstancedMesh, { version: number; count: number; box: THREE.Box3 }>();

// Grove changes the membership of its near/far batches as the camera moves.
function instanceBox(mesh: THREE.InstancedMesh, unit: THREE.Box3) {
  let cached = bounds.get(mesh);
  if (!cached) {
    cached = { version: -1, count: 0, box: new THREE.Box3() };
    bounds.set(mesh, cached);
  }
  if (cached.version !== mesh.instanceMatrix.version || cached.count !== mesh.count) {
    cached.version = mesh.instanceMatrix.version;
    cached.count = mesh.count;
    cached.box.makeEmpty();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, transform);
      cached.box.union(tmp.copy(unit).applyMatrix4(transform));
    }
  }
  return cached.box;
}
