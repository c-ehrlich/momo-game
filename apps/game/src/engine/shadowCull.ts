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
  private camera: THREE.Camera | null = null;
  private readonly light: THREE.Frustum;
  private readonly original: THREE.Frustum["intersectsObject"];

  constructor(
    private renderer: THREE.WebGLRenderer,
    private env: Env,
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
    const { sun, sunDir } = this.env;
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
