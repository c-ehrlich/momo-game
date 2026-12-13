import * as THREE from "three";

/** Tile-based GPUs already reject hidden fragments. Only opt in on known desktop GPU families. */
export function useDepthPrepass(renderer: THREE.WebGLRenderer) {
  const gl = renderer.getContext();
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  if (!info) return false;
  const gpu = gl.getParameter(info.UNMASKED_RENDERER_WEBGL) as string;
  return (
    /Radeon|GeForce|Quadro|Intel/i.test(gpu) &&
    !/Apple|Tegra|Xclipse|Mali|PowerVR|Immortalis|Adreno|SwiftShader|llvmpipe/i.test(gpu)
  );
}

/**
 * Draw large triangles from the final, immovable scenery in a single depth-only draw.
 * The original meshes still draw in their usual order, including on equal-depth ties.
 */
export class Occluders {
  private positions: number[] = [];
  private a = new THREE.Vector3();
  private ab = new THREE.Vector3();
  private ac = new THREE.Vector3();

  add(geometry: THREE.BufferGeometry, material: THREE.Material) {
    const m = material as THREE.MeshStandardMaterial;
    if (
      !m.visible ||
      m.transparent ||
      m.side !== THREE.FrontSide ||
      m.alphaTest ||
      m.alphaHash ||
      m.alphaToCoverage ||
      !m.depthWrite ||
      !m.depthTest ||
      !m.colorWrite ||
      m.depthFunc !== THREE.LessEqualDepth ||
      m.polygonOffset ||
      m.wireframe ||
      m.displacementMap ||
      m.clippingPlanes ||
      m.userData.foliage ||
      Object.hasOwn(m, "onBeforeCompile")
    )
      return;
    const p = geometry.attributes.position;
    if (
      geometry.index ||
      !(p instanceof THREE.BufferAttribute) ||
      !(p.array instanceof Float32Array) ||
      p.itemSize !== 3
    )
      return;
    for (let i = 0; i < p.count; i += 3) {
      this.a.fromBufferAttribute(p, i);
      this.ab.fromBufferAttribute(p, i + 1).sub(this.a);
      this.ac.fromBufferAttribute(p, i + 2).sub(this.a);
      // The cross product has twice the triangle's area. Skip anything below 1 m².
      if (this.ab.cross(this.ac).lengthSq() < 4) continue;
      for (let j = i * 3; j < i * 3 + 9; j++) this.positions.push(p.array[j]);
    }
  }

  flush(root: THREE.Object3D) {
    if (!this.positions.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshDepthMaterial({
        colorWrite: false,
        // Bias only the early copy away from the camera to tolerate shader rounding.
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 2,
      }),
    );
    mesh.renderOrder = -1;
    root.add(mesh);
  }
}
