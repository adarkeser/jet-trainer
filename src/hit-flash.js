// The red flash where the heavy rotary's rounds land, after a BF6 clip from Adar: a small uneven core, white
// hot, in a red glow. It flickers: for a moment the flashes burn red, for the next they are only pale sparks.
// All flashes of a gun are one draw, and the graphics card works out their look from their age.
import * as THREE from 'three';
import { Warmup } from './rocket-fx.js';

export const HIT_FLASH = {
  life: 0.15, // s
  size: 6, // m, from the middle to where the glow ends
  small: 0.018, // never smaller than this share of the distance, so far hits still show...
  large: 0.06, // ...and never bigger than this one, so near ones do not cover the view
  red: 0.6, // this share of the time they burn red
  flicker: 5, // red bursts a second, unevenly
  near: [3, 14], // m from the camera: gone, and full. So a hit on ourselves does not blind us
};
const MAX = 32;
const f = (n) => n.toFixed(4);

const vertexShader = /* glsl */ `
  uniform float now;
  attribute vec4 place; // where, and when it started
  attribute vec4 drift; // how what was hit moves, and a random number
  varying vec2 vUv;
  varying vec4 vLook; // age 0 to 1, random number, strength, and 1 when it burns red
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    float age = now - place.w;
    float u = age / ${f(HIT_FLASH.life)};
    if (u < 0.0 || u > 1.0) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }
    vec3 middle = place.xyz + drift.xyz * age;
    float away = distance(middle, cameraPosition);
    vec3 ray = (middle - cameraPosition) / max(away, 0.001);
    vec3 side = normalize(cross(ray, abs(ray.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    float r = ${f(HIT_FLASH.size)} * (0.7 + 0.6 * fract(drift.w * 7.31));
    r = clamp(r, away * ${f(HIT_FLASH.small)}, away * ${f(HIT_FLASH.large)});
    // A bit toward the camera, or the wall it is on cuts it in half.
    middle -= ray * min(r, away * 0.3);
    vUv = position.xy;
    float beat = place.w * ${f(HIT_FLASH.flicker)};
    float burns = step(fract(beat + 0.22 * sin(beat * 2.3)), ${f(HIT_FLASH.red)});
    vLook = vec4(u, drift.w, smoothstep(${f(HIT_FLASH.near[0])}, ${f(HIT_FLASH.near[1])}, away), burns);
    vec3 at = middle + (side * position.x + cross(side, ray) * position.y) * r;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
    #include <logdepthbuf_vertex>
  }`;

const fragmentShader = /* glsl */ `
  varying vec2 vUv;
  varying vec4 vLook;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    float far = dot(vUv, vUv);
    if (far > 1.0) discard;
    float luck = vLook.y;
    float left = 1.0 - vLook.x;
    float burns = vLook.w;
    // The core: three blobs beside each other, so it is never a round ball. Then sparks that fly out of it.
    float core = 0.0;
    float sparks = 0.0;
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      float turn = 6.2832 * fract(luck * (3.1 + k * 5.7) + k * 0.37);
      vec2 dir = vec2(cos(turn), sin(turn));
      vec2 off = vUv - dir * (0.05 + 0.09 * fract(luck * (17.0 + k)));
      core += exp(-dot(off, off) * (150.0 + 90.0 * k));
      float along = dot(vUv, dir);
      float beside = dot(vUv, vec2(-dir.y, dir.x));
      float out_ = 0.12 + (0.3 + 0.35 * fract(luck * (29.0 + k))) * sqrt(vLook.x);
      sparks += exp(-beside * beside * 4200.0) * (1.0 - smoothstep(0.0, 0.1, abs(along - out_)));
    }
    float edge = 1.0 - far;
    float glow = exp(-far * 6.0) * edge;
    float haze = exp(-far * 3.5) * edge;
    // The red covers what is behind it instead of adding up: many bright reds on top of each other turn salmon.
    float cover = min(glow * 1.3, 0.9) * left * burns;
    vec3 color = vec3(1.15, 0.015, 0.008) * cover
      + vec3(0.22, 0.003, 0.0015) * haze * left * burns
      + vec3(6.0, 4.6, 3.8) * core * left * (0.55 + 0.45 * burns)
      + vec3(3.4, 1.7, 1.2) * sparks * left;
    gl_FragColor = vec4(color, cover) * vLook.z;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class HitFlash {
  constructor(scene) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4).fill(-1e3), 4);
    this.drift = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    geometry.setAttribute('place', this.place);
    geometry.setAttribute('drift', this.drift);
    geometry.instanceCount = MAX;
    this.now = { value: 0 };
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader, fragmentShader,
      uniforms: { now: this.now },
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3; // over dust and smoke
    this.mesh.visible = false;
    this.next = 0;
    this.last = -1e3; // when the newest one started
    this.warm = new Warmup([this.mesh]);
    scene.add(this.mesh);
  }

  // vel: of what was hit, or nothing for a wall and the ground.
  start(p, vel) {
    const i = this.next++ % MAX;
    this.last = this.now.value;
    this.place.setXYZW(i, p.x, p.y, p.z, this.last);
    this.drift.setXYZW(i, vel?.x ?? 0, vel?.y ?? 0, vel?.z ?? 0, Math.random());
    this.place.needsUpdate = this.drift.needsUpdate = true;
  }

  update(dt) {
    this.now.value += dt;
    this.mesh.visible = this.warm.needed() || this.now.value - this.last < HIT_FLASH.life;
  }

  clear() {
    this.place.array.fill(-1e3);
    this.place.needsUpdate = true;
    this.last = -1e3;
  }
}
