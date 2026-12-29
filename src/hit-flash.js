// Tiny pale sparks where the heavy rotary's rounds land. They must stay hard to notice: a first version with a
// red glow, after a BF6 clip, was far too much for Adar.
// All flashes of a gun are one draw, and the graphics card works out their look from their age.
import * as THREE from 'three';
import { Warmup } from './rocket-fx.js';

export const HIT_FLASH = {
  life: 0.1, // s
  size: 1.6, // m, from the middle to where the longest spark ends
  small: 0.004, // never smaller than this share of the distance, so far hits still show a little...
  large: 0.02, // ...and never bigger than this one
  bright: 0.55,
  near: [3, 14], // m from the camera: gone, and full. So a hit on ourselves does not blind us
};
const MAX = 32;
const f = (n) => n.toFixed(4);

const vertexShader = /* glsl */ `
  uniform float now;
  attribute vec4 place; // where, and when it started
  attribute vec4 drift; // how what was hit moves, and a random number
  varying vec2 vUv;
  varying vec3 vLook; // age 0 to 1, random number, strength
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
    vLook = vec3(u, drift.w, smoothstep(${f(HIT_FLASH.near[0])}, ${f(HIT_FLASH.near[1])}, away));
    vec3 at = middle + (side * position.x + cross(side, ray) * position.y) * r;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
    #include <logdepthbuf_vertex>
  }`;

const fragmentShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLook;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    float far = dot(vUv, vUv);
    if (far > 1.0) discard;
    float luck = vLook.y;
    float left = 1.0 - vLook.x;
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
    vec3 color = (vec3(1.0, 0.85, 0.7) * min(core, 1.0) + vec3(0.9, 0.68, 0.48) * sparks) * left * ${f(HIT_FLASH.bright)};
    gl_FragColor = vec4(color * vLook.z, 1.0);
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
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader, fragmentShader,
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
