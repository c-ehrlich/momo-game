import * as THREE from "three";
import { INK_HASH } from "./noise";
import type { Style } from "./types";

/**
 * Full-screen pass: ink outlines from depth and depth-derived normals, then color grading,
 * tone mapping and sRGB output. Reads a linear HDR color buffer and its depth texture.
 */
export function createPostMaterial() {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tColor: { value: null },
      tDepth: { value: null },
      tInkGrid: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uPx: { value: 1 },
      uProjInv: { value: new THREE.Matrix4() },
      uOutline: { value: 0 },
      uWidth: { value: 1.5 },
      uInk: { value: new THREE.Color() },
      uTint: { value: 0.5 },
      uDepthT: { value: 0.04 },
      uCreaseT: { value: 0.35 },
      uPxAngle: { value: 0.001 },
      uWobble: { value: 0.6 },
      uFade: { value: new THREE.Vector2(25, 90) },
      uFoliage: { value: 0 },
      uSat: { value: 1 },
      uContrast: { value: 1 },
      uWarmth: { value: 0 },
      uVignette: { value: 0 },
      uGrain: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform highp sampler2D tInkGrid;
      uniform vec2 uTexel;
      uniform float uPx;
      uniform mat4 uProjInv;
      uniform float uOutline, uWidth, uTint, uDepthT, uCreaseT, uWobble, uPxAngle;
      uniform vec3 uInk;
      uniform vec2 uFade;
      uniform float uFoliage;
      uniform float uSat, uContrast, uWarmth, uVignette, uGrain, uTime;
      varying vec2 vUv;

      ${INK_HASH}
      float noise2(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        if (textureSize(tInkGrid, 0).x > 1) {
          vec4 h = texelFetch(tInkGrid, ivec2(i), 0);
          return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
        }
        return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
      }
      /** View distance (positive meters) at uv. */
      float viewZ(vec2 uv) {
        float d = texture2D(tDepth, uv).x;
        vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
        return -v.z / v.w;
      }
      /**
       * Edge strength along one screen axis from the center and two opposite neighbors, sampled
       * whole texels apart.
       * - Silhouettes: 1/z is linear across any plane in screen space, so its second difference is
       *   zero on flat surfaces at every viewing angle and large where a neighbor is a farther object.
       *   Only the nearer side draws, so lines hug the front object.
       * - Creases: slopes are depth change per meter sideways, so atan gives the surface angle on
       *   each side; their difference is the corner angle in radians, near or far, head-on or edge-on.
       */
      float axisEdge(float zc, float za, float zb, float k, float fa) {
        float lap = 2.0 - zc / za - zc / zb;
        float jump = max(abs(za - zc), abs(zb - zc)) / zc;
        float sil = smoothstep(uDepthT, uDepthT * 2.0, lap);
        float ang = atan((zb - zc) / zc * k) - atan((zc - za) / zc * k);
        float crease = jump < 0.15 ? smoothstep(uCreaseT, uCreaseT * 1.3, abs(ang)) : 0.0;
        return max(sil, crease) * fa;
      }

      void main() {
        vec4 src = texture2D(tColor, vUv);
        vec3 col = src.rgb;

        if (uOutline > 0.5 && (uFoliage > 0.5 || src.a > 0.5)) {
          vec2 frag = vUv / uTexel;
          // Uneven, hand-drawn feel: jitter the sample offset and the line width a little.
          vec2 jit = (vec2(noise2(frag * 0.05), noise2(frag * 0.05 + 17.0)) - 0.5) * 2.0 * uWobble * uPx;
          // Depth is sampled per texel, so snap the center and use whole-texel offsets; uneven
          // rounding of left vs right neighbors would break the plane test.
          float w = max(1.0, floor(uWidth * uPx * (0.75 + 0.5 * noise2(frag * 0.02 + 5.0)) + 0.5));
          vec2 ox = vec2(uTexel.x * w, 0.0);
          vec2 oy = vec2(0.0, uTexel.y * w);
          vec2 uv = (floor(frag + jit) + 0.5) * uTexel;
          float zc = viewZ(uv);
          float k = 1.0 / (w * uPxAngle);
          // Neighbors that are foliage don't create lines either (unless plants are outlined).
          float fx = 1.0, fy = 1.0;
          if (uFoliage < 0.5) {
            fx = step(0.5, min(texture2D(tColor, uv - ox).a, texture2D(tColor, uv + ox).a));
            fy = step(0.5, min(texture2D(tColor, uv - oy).a, texture2D(tColor, uv + oy).a));
          }
          float edge = max(
            axisEdge(zc, viewZ(uv - ox), viewZ(uv + ox), k, fx),
            axisEdge(zc, viewZ(uv - oy), viewZ(uv + oy), k, fy));
          float sky = step(0.9999, texture2D(tDepth, uv).x);
          edge *= (1.0 - sky) * (1.0 - smoothstep(uFade.x, uFade.y, zc));
          vec3 ink = mix(uInk, col * 0.3, uTint);
          col = mix(col, ink, edge);
        }

        // Grade in linear light.
        col *= vec3(1.0 + uWarmth, 1.0, 1.0 - uWarmth);
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, uSat);
        col = max(vec3(0.0), (col - 0.18) * uContrast + 0.18);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>

        vec2 q = vUv - 0.5;
        gl_FragColor.rgb *= 1.0 - uVignette * smoothstep(0.25, 0.75, dot(q, q) * 2.0);
        gl_FragColor.rgb += (hash12(vUv / uTexel + fract(uTime) * 100.0) - 0.5) * uGrain;
      }`,
  });
}

/** Maps the "crease angle" slider (0..1) to a corner angle in radians: 0.35 ≈ 50°. */
const CREASE_SCALE = 2.5;

export function updatePostUniforms(m: THREE.ShaderMaterial, s: Style) {
  const u = m.uniforms;
  const o = s.post.outline;
  const g = s.post.grade;
  u.uOutline.value = o.enabled ? 1 : 0;
  u.uWidth.value = o.width;
  u.uInk.value.set(o.color);
  u.uTint.value = o.tint;
  u.uDepthT.value = o.depthThreshold;
  u.uCreaseT.value = o.normalThreshold * CREASE_SCALE;
  u.uWobble.value = o.wobble;
  u.uFade.value.set(o.fadeStart, o.fadeEnd);
  u.uFoliage.value = o.foliage ? 1 : 0;
  u.uSat.value = g.saturation;
  u.uContrast.value = g.contrast;
  u.uWarmth.value = g.warmth;
  u.uVignette.value = g.vignette;
  u.uGrain.value = g.grain;
}
