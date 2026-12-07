import * as THREE from "three";

/**
 * Draws the flight's shots. Each shot renders its scene into an offscreen target, then one
 * full-screen pass puts it on the canvas with a look (cel ink, halftone or chunky colour dither),
 * a sky gradient wherever the scene is empty, and its effects (white flash, black-and-white impact
 * frame, speed lines, a dithered dissolve). A shot can be clipped to an oval (her window).
 */

export const LOOKS = { ink: 1, halftone: 2, dither: 3 } as const;
export type Look = keyof typeof LOOKS;
type C = THREE.ColorRepresentation;

export interface Shot {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  look: Look;
  /** Ink, halftone dots, (unused), paper. */
  pal?: [C, C, C, C];
  /** Halftone or dither cell, in pixels at 720p. */
  cell?: number;
  /** Outline width in pixels at 720p. */
  ink?: number;
  /** Sky gradient where the scene is empty: top, middle, bottom. */
  sky: [C, C, C];
  flash?: number;
  impact?: number;
  speed?: number;
  /** Clip to an ellipse: centre and radii as fractions of the canvas width and height. */
  oval?: [number, number, number, number];
  /** Dithered dissolve: 0 = solid, 1 = gone. */
  fade?: number;
  /** Runs just before the scene renders (two shots of one scene can show different things). */
  before?: () => void;
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform vec2 res; uniform float px; uniform float time;
uniform int look; uniform vec3 pal[4]; uniform float cell; uniform float inkW;
uniform vec3 sky[3];
uniform vec4 oval; uniform float fade;
uniform float flash; uniform float impact; uniform float speed;
uniform float near; uniform float far;

vec3 toS(vec3 c){ return pow(max(c,0.0), vec3(1.0/2.2)); }
float lum(vec3 c){ return dot(c, vec3(0.299,0.587,0.114)); }
float linDepth(vec2 uv){ float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0*near*far/(far+near-z*(far-near)); }
float hash(float n){ return fract(sin(n)*43758.5453); }
float bayer2(vec2 a){ a=floor(a); return fract(dot(a, vec2(0.5, a.y*0.75))); }
float bayer4(vec2 a){ return bayer2(0.5*a)*0.25 + bayer2(a); }
float bayer8(vec2 a){ return bayer4(0.5*a)*0.25 + bayer2(a); }

void main(){
  vec2 fp = vUv*res;
  if (oval.z > 0.0 && length((vUv - oval.xy) / oval.zw) > 1.0) discard;
  if (fade > 0.0 && bayer8(fp/(2.0*px)) < fade) discard;
  vec4 src = texture2D(tColor, vUv);
  vec3 col = toS(src.rgb);
  float a = src.a;
  // Outlines: silhouette, depth jumps and colour jumps.
  vec2 o = vec2(inkW*px)/res;
  float d0 = linDepth(vUv);
  float al = 0.0, dd = 0.0, cc = 0.0;
  for (int k=0;k<4;k++){
    vec2 off = k==0?vec2(o.x,0.0):(k==1?vec2(-o.x,0.0):(k==2?vec2(0.0,o.y):vec2(0.0,-o.y)));
    vec4 s = texture2D(tColor, vUv+off);
    al = max(al, abs(s.a-a));
    dd = max(dd, abs(linDepth(vUv+off)-d0)/max(d0,0.1));
    cc = max(cc, length(toS(s.rgb)-col));
  }
  float e = max(al, max(step(0.06,dd), step(0.32,cc)*0.85));
  vec2 sp = fp/px; // in 720p pixels
  float l = lum(col);
  if (look==1){ // cel ink
    col = clamp(mix(vec3(l), col, 1.2), 0.0, 1.0);
  } else if (look==2){ // halftone: tinted dots on paper
    mat2 R = mat2(0.7071,-0.7071,0.7071,0.7071);
    vec2 f = fract(R*sp/cell)-0.5;
    float dotIn = step(length(f), sqrt(clamp(1.0-l,0.0,1.0))*0.72);
    col = mix(pal[3], mix(pal[1], col*0.75, 0.55), dotIn);
    if (l<0.18) col = mix(col, pal[0], 0.7);
  } else if (look==3){ // chunky colour dither
    col = floor(col*4.0 + (bayer8(sp/cell) - 0.5)*0.9 + 0.5)/4.0;
  }
  col = mix(col, pal[0], e);
  float h = clamp(vUv.y,0.0,1.0);
  vec3 bg = h<0.5 ? mix(sky[2],sky[1],h*2.0) : mix(sky[1],sky[0],h*2.0-1.0);
  col = mix(bg, col, smoothstep(0.0,0.5,a));
  vec2 d = sp - res/px*0.5;
  float ang = atan(d.y,d.x);
  if (impact>0.0){ // black-and-white impact frame with rays
    float rays = step(0.55, hash(floor(ang*60.0)+floor(time*30.0)));
    vec3 im = a>0.02 ? vec3(step(0.45,l)) : vec3(1.0-rays);
    col = mix(col, im, impact);
  }
  if (speed>0.0){
    float on = step(0.7, hash(floor(ang*70.0)+floor(time*20.0)*7.0));
    float r = length(d)/length(res/px*0.5);
    col = mix(col, vec3(1.0), on*smoothstep(0.55,1.0,r)*speed);
  }
  col = mix(col, vec3(1.0), flash);
  gl_FragColor = vec4(col, 1.0);
}`;

const tmpC = new THREE.Color();
const tmpRGB = { r: 0, g: 0, b: 0 };
function srgb(v: THREE.Vector3, c: C) {
  tmpC.set(c).getRGB(tmpRGB, THREE.SRGBColorSpace);
  v.set(tmpRGB.r, tmpRGB.g, tmpRGB.b);
}

/**
 * Shots are framed for 16:9. On narrower screens (iPad, phones) the camera widens so nothing that
 * matters falls off the sides. Call before projecting anything through the camera.
 */
export function fit(cam: THREE.PerspectiveCamera, fov: number, aspect: number) {
  cam.aspect = aspect;
  const wide = 16 / 9;
  cam.fov =
    aspect >= wide
      ? fov
      : Math.min(
          110,
          THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(THREE.MathUtils.degToRad(fov) / 2) * wide) / aspect)),
        );
  cam.updateProjectionMatrix();
}

export class Compositor {
  private mat: THREE.ShaderMaterial;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private target: THREE.WebGLRenderTarget | null = null;
  private geom = new THREE.PlaneGeometry(2, 2);

  constructor(private r: THREE.WebGLRenderer) {
    const v3 = () => new THREE.Vector3();
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        res: { value: new THREE.Vector2() },
        px: { value: 1 },
        time: { value: 0 },
        look: { value: 1 },
        pal: { value: [v3(), v3(), v3(), v3()] },
        cell: { value: 3 },
        inkW: { value: 1.6 },
        sky: { value: [v3(), v3(), v3()] },
        oval: { value: new THREE.Vector4() },
        fade: { value: 0 },
        flash: { value: 0 },
        impact: { value: 0 },
        speed: { value: 0 },
        near: { value: 0.1 },
        far: { value: 100 },
      },
    });
    this.quadScene.add(new THREE.Mesh(this.geom, this.mat));
  }

  private targetFor(w: number, h: number) {
    if (this.target && this.target.width === w && this.target.height === h) return this.target;
    this.target?.depthTexture?.dispose();
    this.target?.dispose();
    const t = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType });
    t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.target = t;
    return t;
  }

  /** Draws the shots over the whole canvas, in order. Cameras must already be `fit`. */
  draw(shots: Shot[], time: number) {
    const r = this.r;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    const w = size.x;
    const h = size.y;
    const rt = this.targetFor(w, h);
    const u = this.mat.uniforms;
    const autoClear = r.autoClear;
    r.autoClear = false;
    const css = r.getSize(new THREE.Vector2());
    for (const s of shots) {
      r.setRenderTarget(rt);
      r.setClearColor(0x000000, 0);
      r.clear();
      s.before?.();
      r.render(s.scene, s.camera);
      r.setRenderTarget(null);
      u.tColor.value = rt.texture;
      u.tDepth.value = rt.depthTexture;
      u.res.value.set(w, h);
      u.px.value = h / 720;
      u.time.value = time;
      u.look.value = LOOKS[s.look];
      (s.pal ?? ["#1b1530", "#5a4fd0", "#a9a2ff", "#ffffff"]).forEach((c, i) => srgb(u.pal.value[i], c));
      s.sky.forEach((c, i) => srgb(u.sky.value[i], c));
      u.cell.value = s.cell ?? 3;
      u.inkW.value = s.ink ?? 1.6;
      u.oval.value.set(...(s.oval ?? [0, 0, 0, 0]));
      u.fade.value = s.fade ?? 0;
      u.flash.value = s.flash ?? 0;
      u.impact.value = s.impact ?? 0;
      u.speed.value = s.speed ?? 0;
      u.near.value = s.camera.near;
      u.far.value = s.camera.far;
      r.setViewport(0, 0, css.x, css.y);
      r.setScissorTest(false);
      r.render(this.quadScene, this.quadCam);
    }
    r.autoClear = autoClear;
  }

  dispose() {
    this.target?.depthTexture?.dispose();
    this.target?.dispose();
    this.mat.dispose();
    this.geom.dispose();
  }
}
