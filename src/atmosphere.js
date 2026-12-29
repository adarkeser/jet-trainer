// Sun, sky, haze and the reflections of the sky, for maps made after the gorge. The island and the
// gorge still have their own copies.
import * as THREE from 'three';
import { SUN_DIR, SUN_GLOW, v3, c3 } from './world.js';

const TONE = { neutral: THREE.NeutralToneMapping, agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping };

const COLD = new THREE.Color('#aebfd2'); // the air round the mountains
const MIST = { color: new THREE.Color('#93aa80'), density: 0.00062, falloff: 0.0024 };

export class Atmosphere {
  // ground: color of the light that comes back up from the land.
  constructor(scene, renderer, look, ground) {
    this.scene = scene;
    this.renderer = renderer;
    this.look = look;
    this.time = { value: 0 };
    this.light = 1; // how much sun and sky reach us, 1 in the open
    scene.fog = new THREE.Fog(look.haze, look.hazeDensity, look.hazeFalloff);
    this.haze = {
      hazeColor: { value: new THREE.Color(look.haze) },
      hazeDensity: { value: look.hazeDensity },
      hazeFalloff: { value: look.hazeFalloff },
    };
    this.hemi = new THREE.HemisphereLight('#c6d6e4', ground, look.ambient);
    this.sun = new THREE.DirectionalLight('#ffe9c9', look.sun);
    // Real shadows only near the jet. Everything big has its shade worked out at load.
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 700 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.hemi, this.sun, this.sun.target);

    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { zenith: { value: new THREE.Color(look.zenith) }, hazeColor: this.haze.hazeColor },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 zenith;
        uniform vec3 hazeColor;
        varying vec3 vDir;
        #include <logdepthbuf_pars_fragment>
        void main() {
          #include <logdepthbuf_fragment>
          vec3 d = normalize(vDir);
          float up = max(d.y, 0.0);
          vec3 col = mix(hazeColor, zenith, pow(up, 0.5));
          if (d.y < 0.0) col = hazeColor * mix(1.0, 0.85, min(-d.y * 4.0, 1.0));
          float sd = max(dot(d, ${v3(SUN_DIR)}), 0.0);
          col = mix(col, ${c3(SUN_GLOW)}, pow(sd, 8.0) * 0.55 * (1.0 - 0.6 * up));
          col += ${c3(SUN_GLOW)} * pow(sd, 90.0) * 0.5;
          col += vec3(1.0, 0.96, 0.88) * smoothstep(0.99965, 0.9998, sd) * 14.0;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(25000, 32, 16), this.skyMaterial);
    this.sky.renderOrder = -1;
    scene.add(this.sky);

    this.envScene = new THREE.Scene();
    const floor = new THREE.Mesh(new THREE.CircleGeometry(390, 48), new THREE.MeshBasicMaterial({ color: ground }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -36;
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), this.skyMaterial), floor);
    this.bake();
  }

  bake() {
    const { renderer, scene } = this;
    if (!renderer.isWebGLRenderer) return;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const next = pmrem.fromScene(this.envScene, 0, 0.1, 1000);
    pmrem.dispose();
    this.env?.dispose();
    this.env = next;
    scene.environment = next.texture;
  }

  setLook(next) {
    const { look, renderer, scene, haze } = this;
    const before = renderer.toneMapping;
    Object.assign(look, next);
    renderer.toneMapping = TONE[look.toneMapping] ?? THREE.NeutralToneMapping;
    scene.fog.color.set(look.haze);
    scene.fog.near = look.hazeDensity;
    scene.fog.far = look.hazeFalloff;
    haze.hazeColor.value.set(look.haze);
    haze.hazeDensity.value = look.hazeDensity;
    haze.hazeFalloff.value = look.hazeFalloff;
    this.skyMaterial.uniforms.zenith.value.set(look.zenith);
    if (renderer.toneMapping !== before) scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    this.shine(1, 1, 1);
  }

  // Under the leaves the air is thick and greenish. k: 0 outside, 1 deep in the forest. cold: 1 in the mountains.
  mist(k, cold = 0) {
    const { look, haze, scene } = this;
    haze.hazeColor.value.set(look.haze).lerp(COLD, cold * 0.75).lerp(MIST.color, k);
    haze.hazeDensity.value = look.hazeDensity + (MIST.density - look.hazeDensity) * k;
    haze.hazeFalloff.value = look.hazeFalloff + (MIST.falloff - look.hazeFalloff) * k;
    scene.fog.color.copy(haze.hazeColor.value);
    scene.fog.near = haze.hazeDensity.value;
    scene.fog.far = haze.hazeFalloff.value;
  }

  // Light on whatever flies: sun and sky are the shares that reach it. exposure: how used to the dark the eyes are.
  shine(sun, sky, exposure) {
    this.sun.intensity = this.look.sun * sun;
    this.hemi.intensity = this.look.ambient * sky;
    this.scene.environmentIntensity = sky;
    this.renderer.toneMappingExposure = this.look.exposure * exposure;
  }

  follow(camera, focus) {
    this.sky.position.copy(camera.position);
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(SUN_DIR, 300);
  }
}
