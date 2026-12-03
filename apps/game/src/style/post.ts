import * as THREE from "three";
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
      uTexel: { value: new THREE.Vector2() },
      uPx: { value: 1 },
      uProjInv: { value: new THREE.Matrix4() },
      uOutline: { value: 0 },
      uWidth: { value: 1.5 },
      uInk: { value: new THREE.Color() },
      uTint: { value: 0.5 },
      uDepthT: { value: 0.04 },
      uNormalT: { value: 0.35 },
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
      uniform vec2 uTexel;
      uniform float uPx;
      uniform mat4 uProjInv;
      uniform float uOutline, uWidth, uTint, uDepthT, uNormalT, uWobble;
      uniform vec3 uInk;
      uniform vec2 uFade;
      uniform float uFoliage;
      uniform float uSat, uContrast, uWarmth, uVignette, uGrain, uTime;
      varying vec2 vUv;

      float hash12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float noise2(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
      }
      vec3 viewPos(vec2 uv) {
        float d = texture2D(tDepth, uv).x;
        vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
        return v.xyz / v.w;
      }
      vec3 viewNormal(vec2 uv, vec3 p) {
        vec3 px = viewPos(uv + vec2(uTexel.x, 0.0));
        vec3 py = viewPos(uv + vec2(0.0, uTexel.y));
        return normalize(cross(px - p, py - p));
      }

      void main() {
        vec4 src = texture2D(tColor, vUv);
        vec3 col = src.rgb;

        if (uOutline > 0.5 && (uFoliage > 0.5 || src.a > 0.5)) {
          vec2 frag = vUv / uTexel;
          // Uneven, hand-drawn feel: jitter the sample offset and the line width a little.
          vec2 jit = (vec2(noise2(frag * 0.05), noise2(frag * 0.05 + 17.0)) - 0.5) * 2.0 * uWobble * uPx;
          float w = uWidth * uPx * (0.75 + 0.5 * noise2(frag * 0.02 + 5.0));
          vec2 o = uTexel * w;
          vec2 uv = vUv + jit * uTexel;
          vec3 pc = viewPos(uv);
          float zc = -pc.z;
          vec3 nc = viewNormal(uv, pc);
          float edge = 0.0;
          vec2 offs[4] = vec2[4](vec2(o.x, 0.0), vec2(-o.x, 0.0), vec2(0.0, o.y), vec2(0.0, -o.y));
          for (int i = 0; i < 4; i++) {
            vec2 suv = uv + offs[i];
            // Neighbors that are foliage don't create lines either (unless plants are outlined).
            float fa = uFoliage > 0.5 ? 1.0 : step(0.5, texture2D(tColor, suv).a);
            vec3 ps = viewPos(suv);
            float zs = -ps.z;
            // Only the nearer side draws the line, so lines hug the object in front.
            float dz = (zs - zc) / zc;
            edge = max(edge, smoothstep(uDepthT, uDepthT * 2.0, dz) * fa);
            vec3 ns = viewNormal(suv, ps);
            edge = max(edge, smoothstep(uNormalT, uNormalT * 1.6, 1.0 - dot(nc, ns)) * step(abs(zs - zc) / zc, 0.2) * fa);
          }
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

export function updatePostUniforms(m: THREE.ShaderMaterial, s: Style) {
  const u = m.uniforms;
  const o = s.post.outline;
  const g = s.post.grade;
  u.uOutline.value = o.enabled ? 1 : 0;
  u.uWidth.value = o.width;
  u.uInk.value.set(o.color);
  u.uTint.value = o.tint;
  u.uDepthT.value = o.depthThreshold;
  u.uNormalT.value = o.normalThreshold;
  u.uWobble.value = o.wobble;
  u.uFade.value.set(o.fadeStart, o.fadeEnd);
  u.uFoliage.value = o.foliage ? 1 : 0;
  u.uSat.value = g.saturation;
  u.uContrast.value = g.contrast;
  u.uWarmth.value = g.warmth;
  u.uVignette.value = g.vignette;
  u.uGrain.value = g.grain;
}
