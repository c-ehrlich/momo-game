import * as THREE from "three";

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

export function createRenderer(canvas: HTMLCanvasElement, opts: { resize?: boolean } = {}) {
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
  scene.add(sun, sun.target);

  const sky = createSky(horizon);
  scene.add(sky);

  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  if (opts.resize !== false) {
    window.addEventListener("resize", resize);
    resize();
  }

  const sunDir = new THREE.Vector3(0.55, 1, 0.4).normalize();
  const follow = (focus: THREE.Vector3, cam: THREE.Camera = camera) => {
    sun.target.position.copy(focus);
    sun.position.copy(focus).addScaledVector(sunDir, 60);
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
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 c = mix(horizon, mid, smoothstep(-0.02, 0.18, h));
        c = mix(c, top, smoothstep(0.18, 0.7, h));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  return sky;
}
