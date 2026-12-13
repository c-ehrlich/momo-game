import * as THREE from "three";
import { SHADOW_ONLY } from "./kit";

/** Lights, sky and fog that a style can change. */
export interface Env {
  scene: THREE.Scene;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  sky: THREE.Mesh;
  fog: THREE.Fog;
  /** Points toward the sun. Styles set it. */
  sunDir: THREE.Vector3;
  /** Keep the shadow frustum and sky centered on the focus point. */
  follow: (focus: THREE.Vector3, camera?: THREE.Camera) => void;
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Neutral keeps the pastel colors saturated, unlike ACES.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const horizon = new THREE.Color("#fde9d2");
  scene.background = horizon;
  const fog = new THREE.Fog(horizon, 50, 170);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 700);

  const hemi = new THREE.HemisphereLight("#d6ecff", "#c4a27e", 1.5);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight("#fff0d8", 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -22;
  sc.right = 22;
  sc.top = 22;
  sc.bottom = -22;
  sc.near = 1;
  sc.far = 120;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sc.layers.enable(SHADOW_ONLY);
  scene.add(sun, sun.target);

  const sky = createSky(horizon);
  scene.add(sky);

  // Follow the canvas, not the window: the dev panel narrows it.
  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const sunDir = new THREE.Vector3(0.55, 1, 0.4).normalize();
  // The shadow camera moves in whole shadow-map texels (across the light, not along it), so shadow
  // edges stay put while she walks instead of crawling and flickering. Its axes are the ones
  // `lookAt` gives it: x = up × dir, y = dir × x.
  const texel = (sc.right - sc.left) / sun.shadow.mapSize.x;
  const ax = new THREE.Vector3();
  const ay = new THREE.Vector3();
  const snapped = new THREE.Vector3();
  const follow = (focus: THREE.Vector3, cam: THREE.Camera = camera) => {
    ax.crossVectors(sc.up, sunDir);
    if (ax.lengthSq() < 1e-8) ax.set(1, 0, 0);
    ax.normalize();
    ay.crossVectors(sunDir, ax);
    const snap = (v: number) => Math.round(v / texel) * texel;
    const x = focus.dot(ax);
    const y = focus.dot(ay);
    snapped
      .copy(focus)
      .addScaledVector(ax, snap(x) - x)
      .addScaledVector(ay, snap(y) - y);
    sun.target.position.copy(snapped);
    sun.position.copy(snapped).addScaledVector(sunDir, 60);
    sky.position.copy(cam.position);
  };
  const env: Env = { scene, hemi, sun, sky, fog, sunDir, follow };

  return { renderer, scene, camera, sun, follow, env };
}

function createSky(horizon: THREE.Color) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color("#6cbfef") },
      mid: { value: new THREE.Color("#a9dcf5") },
      horizon: { value: horizon },
      lightDir: { value: new THREE.Vector3(0, 1, 0) },
      glowColor: { value: new THREE.Color("#ffffff") },
      glow: { value: 0 },
      stars: { value: 0 },
      moon: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon;
      uniform vec3 lightDir; uniform vec3 glowColor;
      uniform float glow, stars, moon;
      varying vec3 vDir;
      float skyHash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = mix(horizon, mid, smoothstep(-0.02, 0.18, h));
        c = mix(c, top, smoothstep(0.18, 0.7, h));
        float mu = dot(d, lightDir);
        // Halo around the sun (evening glow).
        if (glow > 0.0) {
          float m = max(mu, 0.0);
          c += glowColor * glow * (pow(m, 6.0) * 0.35 + pow(m, 80.0) * 0.8) * smoothstep(-0.15, 0.05, h);
        }
        // Stars: one maybe-star per cell on a sphere, fading toward the horizon.
        if (stars > 0.0) {
          vec3 p = d * 150.0;
          vec3 cell = floor(p);
          float r = skyHash(cell);
          vec3 off = vec3(skyHash(cell + 1.7), skyHash(cell + 3.1), skyHash(cell + 5.3)) - 0.5;
          float dist = length(fract(p) - 0.5 - off * 0.5);
          float st = step(0.975, r) * smoothstep(0.16, 0.04, dist) * (0.5 + 0.5 * skyHash(cell + 9.0));
          c += vec3(0.95, 0.97, 1.0) * st * stars * smoothstep(0.04, 0.3, h);
        }
        // Moon disc and a faint halo.
        if (moon > 0.0) {
          float ang = acos(clamp(mu, -1.0, 1.0));
          c += vec3(0.55, 0.65, 1.0) * moon * 0.12 * pow(max(mu, 0.0), 24.0);
          c = mix(c, vec3(1.0, 0.97, 0.86), moon * smoothstep(0.04, 0.034, ang));
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat);
  // Shade only the gaps after solid objects. Far depth keeps even the runway
  // beyond the sphere's radius in front of the sky.
  sky.renderOrder = 1000;
  sky.frustumCulled = false;
  return sky;
}
