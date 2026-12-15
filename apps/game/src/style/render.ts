import * as THREE from "three";
import type { Env } from "../engine/renderer";
import { ShadowCull } from "../engine/shadowCull";
import { Look, sunDirection } from "./look";
import { NoiseTables } from "./noise";
import { createPostMaterial, updatePostUniforms } from "./post";
import { needsPost, type Style } from "./types";

const TONE: Record<Style["post"]["toneMapping"], THREE.ToneMapping> = {
  neutral: THREE.NeutralToneMapping,
  aces: THREE.ACESFilmicToneMapping,
  agx: THREE.AgXToneMapping,
  none: THREE.NoToneMapping,
};

export type Rect = { x: number; y: number; w: number; h: number };

/**
 * Renders a scene with a Look: sets lights, sky and fog, swaps materials, and runs the post pass
 * (outlines, grading) when the style needs it. Supports several views in one canvas (the lab),
 * each with its own render target.
 */
export class StyleRenderer {
  private shadowCull: ShadowCull | null;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private size = new THREE.Vector2();
  private noise: NoiseTables;
  private views = new Map<number, { rt: THREE.WebGLRenderTarget; post: THREE.ShaderMaterial }>();
  private t0 = performance.now();
  /** MSAA samples for the offscreen buffer when post-processing is on. */
  samples = 4;

  constructor(
    readonly renderer: THREE.WebGLRenderer,
    readonly env: Env,
  ) {
    const mode = new URLSearchParams(location.search).get("shadowCull");
    this.shadowCull = mode === "1" || mode === "bounded" ? new ShadowCull(renderer, env, mode === "bounded") : null;
    this.noise = new NoiseTables(renderer);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  /** Lights, sky, fog and tone mapping for a style. */
  applyEnv(s: Style) {
    const { hemi, sun, sky, fog, scene } = this.env;
    sunDirection(s, this.env.sunDir);
    sun.color.set(s.light.sunColor);
    sun.intensity = s.light.sunIntensity;
    sun.shadow.intensity = s.light.shadowIntensity;
    hemi.color.set(s.light.skyColor);
    hemi.groundColor.set(s.light.groundColor);
    hemi.intensity = s.light.hemiIntensity;
    const su = (sky.material as THREE.ShaderMaterial).uniforms;
    su.top.value.set(s.sky.top);
    su.mid.value.set(s.sky.mid);
    su.horizon.value.set(s.sky.horizon);
    su.lightDir.value.copy(this.env.sunDir);
    su.glowColor.value.set(s.light.sunColor);
    su.glow.value = s.sky.sunGlow;
    su.stars.value = s.sky.stars;
    su.moon.value = s.sky.moon;
    (scene.background as THREE.Color).set(s.sky.horizon);
    fog.color.set(s.sky.horizon);
    fog.near = s.sky.fogNear;
    fog.far = s.sky.fogFar;
    this.renderer.toneMapping = TONE[s.post.toneMapping];
    this.renderer.toneMappingExposure = s.post.exposure;
  }

  /**
   * Render one view. `rect` is in CSS pixels from the top-left of the canvas; null = whole canvas.
   * `focus` centers the shadow camera.
   */
  render(look: Look, camera: THREE.PerspectiveCamera, focus: THREE.Vector3, rect: Rect | null = null, view = 0) {
    const r = this.renderer;
    const s = look.current;
    this.applyEnv(s);
    this.env.follow(focus, camera);
    look.uniforms.uSurfaceGrid.value = s.detail.grain || s.detail.splotch ? this.noise.surface() : null;
    look.apply(this.env.scene, rect === null);

    const size = r.getSize(this.size);
    const box = rect ?? { x: 0, y: 0, w: size.x, h: size.y };
    const vx = box.x;
    const vy = size.y - box.y - box.h;
    const pr = r.getPixelRatio();

    if (!needsPost(s)) {
      r.setRenderTarget(null);
      r.setViewport(vx, vy, box.w, box.h);
      r.setScissor(vx, vy, box.w, box.h);
      r.setScissorTest(rect !== null);
      this.drawWorld(camera);
      r.setScissorTest(false);
      return;
    }

    const w = Math.max(1, Math.round(box.w * pr));
    const h = Math.max(1, Math.round(box.h * pr));
    const v = this.target(view, w, h);
    v.post.uniforms.tInkGrid.value = s.post.outline.enabled ? this.noise.outline(w, h) : null;
    r.setRenderTarget(v.rt);
    this.drawWorld(camera);

    const u = v.post.uniforms;
    updatePostUniforms(v.post, s);
    u.tColor.value = v.rt.texture;
    u.tDepth.value = v.rt.depthTexture;
    u.uTexel.value.set(1 / w, 1 / h);
    u.uPx.value = pr;
    u.uProjInv.value.copy(camera.projectionMatrixInverse);
    // Angle covered by one pixel of this view, so outlines are measured in screen terms.
    u.uPxAngle.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / h;
    u.uTime.value = (performance.now() - this.t0) / 1000;
    this.quad.material = v.post;

    r.setRenderTarget(null);
    r.setViewport(vx, vy, box.w, box.h);
    r.setScissor(vx, vy, box.w, box.h);
    r.setScissorTest(true);
    r.render(this.quadScene, this.quadCam);
    r.setScissorTest(false);
  }

  private drawWorld(camera: THREE.Camera) {
    if (this.shadowCull) this.shadowCull.render(camera);
    else this.renderer.render(this.env.scene, camera);
  }

  private target(view: number, w: number, h: number) {
    let v = this.views.get(view);
    if (!v || v.rt.width !== w || v.rt.height !== h || v.rt.samples !== this.samples) {
      v?.rt.dispose();
      const rt = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        samples: this.samples,
        // Float depth: more precision for the outline pass than 24-bit integer depth.
        depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType),
      });
      v = { rt, post: v?.post ?? createPostMaterial() };
      this.views.set(view, v);
    }
    return v;
  }
}
