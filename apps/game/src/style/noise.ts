import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

// Use the same GPU arithmetic for cached corners and for positions outside the table.
export const SURFACE_HASH = /* glsl */ `
  float styleHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  const vec3 gridOrigin = vec3(-96.0, -8.0, -96.0);
`;

export const INK_HASH = /* glsl */ `
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
`;

/** Both tables are shared by every level, time of day and split view of this renderer. */
export class NoiseTables {
  private volume: THREE.WebGL3DRenderTarget | null = null;
  private ink: THREE.WebGLRenderTarget | null = null;
  private supported: boolean;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.supported = renderer.extensions.has("EXT_color_buffer_float");
    renderer.domElement.addEventListener("webglcontextlost", () => {
      this.supported = false;
      this.volume?.dispose();
      this.ink?.dispose();
      this.volume = this.ink = null;
    });
    renderer.domElement.addEventListener("webglcontextrestored", () => {
      this.supported = renderer.extensions.has("EXT_color_buffer_float");
    });
  }

  surface() {
    if (!this.supported) return null;
    if (!this.volume) {
      // Store the two horizontal axes together. 48 layers of R16F take 3.375 MiB.
      const rt = new THREE.WebGL3DRenderTarget(192, 192, 48, {
        type: THREE.HalfFloatType,
        format: THREE.RedFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
      });
      this.volume = this.fill(
        rt,
        /* glsl */ `
        ${SURFACE_HASH}
        uniform float layer;
        void main() {
          vec3 p = floor(vec3(gl_FragCoord.x, layer, gl_FragCoord.y)) + gridOrigin;
          gl_FragColor = vec4(styleHash(p), 0.0, 0.0, 1.0);
        }`,
      );
    }
    return this.volume?.texture ?? null;
  }

  outline(width: number, height: number) {
    if (!this.supported) return null;
    // The largest ink coordinate is frag * 0.05 + 17. Allow for the cell's far corner.
    const w = Math.ceil(width * 0.05) + 19;
    const h = Math.ceil(height * 0.05) + 19;
    if (!this.ink || w > this.ink.width || h > this.ink.height) {
      const rt = new THREE.WebGLRenderTarget(Math.max(w, this.ink?.width ?? 0), Math.max(h, this.ink?.height ?? 0), {
        type: THREE.FloatType,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false,
      });
      this.ink?.dispose();
      this.ink = this.fill(
        rt,
        /* glsl */ `
        ${INK_HASH}
        void main() {
          vec2 i = floor(gl_FragCoord.xy);
          gl_FragColor = vec4(hash12(i), hash12(i + vec2(1, 0)), hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)));
        }`,
      );
    }
    return this.ink?.texture ?? null;
  }

  private fill<T extends THREE.WebGLRenderTarget>(target: T, fragmentShader: string): T | null {
    const r = this.renderer;
    const previous = r.getRenderTarget();
    const gl = r.getContext();
    const layer = { value: 0 };
    const material = new THREE.ShaderMaterial({
      uniforms: { layer },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader,
    });
    const quad = new FullScreenQuad(material);
    try {
      for (let i = 0; i < target.depth; i++) {
        r.setRenderTarget(target, i);
        if (i === 0 && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          this.supported = false;
          target.dispose();
          return null;
        }
        layer.value = i;
        material.uniformsNeedUpdate = true;
        quad.render(r);
      }
      return target;
    } finally {
      r.setRenderTarget(previous);
      material.dispose();
      quad.dispose();
    }
  }
}
