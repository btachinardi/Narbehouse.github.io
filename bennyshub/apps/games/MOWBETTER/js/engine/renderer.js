/** Renderer, lights, sky and post-processing: bloom, then a colour grade and vignette.
 *  Hub graphics quality: High and Standard run the full stack; Low drops post-processing,
 *  antialiasing and grass density, and caps the internal resolution (NarbeGraphics). */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1.12 },
    uContrast: { value: 1.04 },
    uWarm: { value: 0.03 },
    uVignette: { value: 0.28 },
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uSaturation, uContrast, uWarm, uVignette; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, uSaturation);
      c = (c - 0.5) * uContrast + 0.5;
      c += vec3(uWarm, uWarm * 0.4, -uWarm * 0.6);
      vec2 d = vUv - 0.5; c *= 1.0 - uVignette * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

function skyDome(top, horizon) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: new THREE.Color(top) }, uHorizon: { value: new THREE.Color(horizon) } },
    vertexShader: /* glsl */`varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`uniform vec3 uTop, uHorizon; varying vec3 vDir;
      void main() { float t = smoothstep(-0.05, 0.6, vDir.y); gl_FragColor = vec4(mix(uHorizon, uTop, t), 1.0);
      #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), mat);
  dome.renderOrder = -1;
  return dome;
}

/** Make the stage. `quality` is a NarbeGraphics game handle (or null outside the hub). */
export function createStage(host, quality, { sky = ['#6cc6ff', '#dff4ff'] } = {}) {
  const lowAtLaunch = !!quality?.isLightweight?.();
  const options = { antialias: true, alpha: false, powerPreference: 'high-performance' };
  const renderer = new THREE.WebGLRenderer(quality ? quality.rendererOptions(options) : options);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 900);
  const domeMesh = skyDome(sky[0], sky[1]);
  scene.add(domeMesh);
  scene.fog = new THREE.Fog(sky[1], 60, 220);

  const hemi = new THREE.HemisphereLight('#cfeeff', '#5f9a3a', 1.1);
  const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
  sun.position.set(-12, 22, 10);
  scene.add(hemi, sun, sun.target);

  let composer = null, bloom = null, size = new THREE.Vector2();
  function makeComposer() {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: Number(new URLSearchParams(location.search).get('samples') ?? 4) });
    composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    const debug = (new URLSearchParams(location.search).get('passes') || 'bloom,output,grade').split(',');
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.5, 0.88);
    if (debug.includes('bloom')) composer.addPass(bloom);
    if (debug.includes('output')) composer.addPass(new OutputPass());
    if (debug.includes('grade')) composer.addPass(new ShaderPass(GradeShader));
  }

  const usePost = () => !(quality?.isLightweight?.());
  function resize() {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    const preferred = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(quality ? quality.pixelRatio(preferred, w, h) : preferred);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (usePost()) {
      if (!composer) makeComposer();
      renderer.getDrawingBufferSize(size);
      composer.setPixelRatio(1);
      composer.setSize(size.x, size.y);
    }
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const stop = quality?.subscribe?.(resize);
  resize();

  return {
    renderer, scene, camera, sun, hemi, lowAtLaunch,
    get low() { return !usePost(); },
    setSky(top, horizon) {
      domeMesh.material.uniforms.uTop.value.set(top);
      domeMesh.material.uniforms.uHorizon.value.set(horizon);
      scene.fog.color.set(horizon);
    },
    render() {
      if (usePost() && composer) composer.render();
      else renderer.render(scene, camera);
    },
    resize,
    dispose() { ro.disconnect(); stop?.(); composer?.dispose(); renderer.dispose(); },
  };
}
