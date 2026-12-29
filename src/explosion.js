// Every explosion in the game, from a soldier's (size 0.12) to a bomb's (3.3): a flash, a fireball
// that cools into dark smoke, dust along the ground and burning bits. One explosion is one draw.
// The graphics card works out where each piece is from its age, so nothing is sent while it burns.
import * as THREE from 'three';
import { SUN_DIR, v3 } from './world.js';
import { noiseTexture, Warmup } from './rocket-fx.js';

export const BLAST = {
  life: 4.4, // s the smoke of a size 1 explosion lasts. Small ones are quicker, see pace
  cool: 2.0, // how fast fire turns into smoke
  spread: 22, // m the fireball reaches
  puff: [5.5, 16], // m, radius of one puff right after the blast and at the end
  rise: 11, // m the smoke climbs in the first second
  thick: 3.4, // how solid the smoke looks
  pieces: { smoke: 12, dust: 7, sparks: 16 },
};

// The pieces are the same in every explosion. Each one is turned and shuffled by its own seed.
let pieces = null;
function pieceGeometry() {
  if (pieces) return pieces;
  let seed = 311;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const aim = []; // direction, and what it is: 0 smoke and fire, 1 dust, 2 spark, 3 flash
  const luck = [];
  const add = (x, y, z, kind) => {
    aim.push(x, y, z, kind);
    luck.push(r(), r(), r(), r());
  };
  const { smoke, dust, sparks } = BLAST.pieces;
  for (let i = 0; i < dust; i++) {
    const turn = ((i + r() * 0.7) / dust) * Math.PI * 2;
    add(Math.cos(turn), 0.06, Math.sin(turn), 1);
  }
  for (let i = 0; i < smoke; i++) {
    // Evenly round a ball, with more of them up than down.
    const y = 1 - (1.5 * (i + 0.5)) / smoke;
    const turn = i * 2.39996;
    const flat = Math.sqrt(Math.max(0, 1 - y * y));
    add(Math.cos(turn) * flat, y, Math.sin(turn) * flat, 0);
  }
  for (let i = 0; i < sparks; i++) {
    const turn = r() * Math.PI * 2;
    const y = r() * 1.1 - 0.1;
    const flat = Math.sqrt(Math.max(0, 1 - y * y));
    add(Math.cos(turn) * flat, y, Math.sin(turn) * flat, 2);
  }
  add(0, 0, 0, 3);
  pieces = new THREE.InstancedBufferGeometry();
  pieces.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  pieces.setIndex([0, 1, 2, 0, 2, 3]);
  pieces.setAttribute('aim', new THREE.InstancedBufferAttribute(new Float32Array(aim), 4));
  pieces.setAttribute('luck', new THREE.InstancedBufferAttribute(new Float32Array(luck), 4));
  pieces.instanceCount = aim.length / 4;
  // Skipped when it is not in view.
  pieces.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 15, 0), 65);
  return pieces;
}

const f = (n) => n.toFixed(4);

const vertexShader = /* glsl */ `
  uniform float age, size, seed, dusty;
  attribute vec4 aim, luck;
  varying vec3 vOff, vWorld, vLump;
  varying vec2 vUv;
  varying vec4 vLook; // radius, thickness, heat, age 0 to 1
  varying float vKind;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  #include <fog_pars_vertex>
  void main() {
    vec3 home = modelMatrix[3].xyz;
    float pace = pow(size, 0.4);
    float t = age / pace;
    float turn = seed * 6.2832;
    vec3 dir = vec3(aim.x * cos(turn) - aim.z * sin(turn), aim.y, aim.x * sin(turn) + aim.z * cos(turn));
    vec4 any = fract(luck + seed * vec4(1.0, 3.7, 7.3, 5.1));
    vec3 middle = home;
    vec3 corner = vec3(0.0);
    float r = 1.0, shown = 0.0, heat = 0.0, u = 1.0;
    vKind = aim.w;
    vUv = position.xy;
    if (aim.w < 1.5) {
      bool dust = aim.w > 0.5;
      u = t / (${f(BLAST.life)} * (dust ? 0.75 : 1.0) * (0.62 + 0.38 * any.x));
      float burst = 1.0 - exp(-t * (dust ? 3.2 : 7.0));
      float far = ${f(BLAST.spread)} * (dust ? 1.3 : 0.72) * (0.35 + 0.65 * any.y);
      middle += dir * far * burst * size;
      middle.y += (dust ? 0.8 : ${f(BLAST.rise)} * (0.55 + 0.7 * any.z)) * pow(t, 0.75) * size;
      middle += vec3(1.3, 0.0, 0.7) * age;
      r = mix(${f(BLAST.puff[0])}, ${f(BLAST.puff[1])}, 0.42 * burst + 0.58 * pow(min(u, 1.0), 0.7)) * (0.72 + 0.5 * any.w);
      r *= size * (dust ? 0.7 : 1.0) * smoothstep(-0.03, 0.05, t);
      heat = dust ? 0.0 : exp(-t * ${f(BLAST.cool)} * (0.7 + 0.7 * any.z));
      shown = u < 1.0 ? pow(1.0 - u, 1.3) : 0.0;
      if (dust) shown *= dusty * smoothstep(0.0, 0.12, t);
      // Lumps keep their place inside the puff and slowly roll over.
      vLump = any.xyz * 9.0 + vec3(0.0, -0.09 * t, 0.0);
    } else if (aim.w < 2.5) {
      // Burning bits: thrown out, slowed by the air, falling.
      float life = 0.5 + 0.9 * any.x;
      u = t / life;
      float drag = 2.2;
      float speed = (50.0 + 75.0 * any.y) * size;
      float reach = (1.0 - exp(-drag * t)) / drag;
      middle += dir * speed * reach;
      middle.y -= 5.0 * age * age;
      vec3 going = dir * speed * exp(-drag * t) - vec3(0.0, 10.0 * age * pace, 0.0);
      vec3 ray = normalize(middle - cameraPosition);
      vec3 side = normalize(cross(ray, going) + vec3(1e-5));
      // A thin streak at any distance.
      float away = distance(middle, cameraPosition);
      float wide = clamp(0.38 * size, away * 0.0011, away * 0.0032);
      corner = side * position.y * wide + going * position.x * 0.04 * pace;
      shown = u < 1.0 ? 1.0 - u * u : 0.0;
    } else {
      u = t / 0.16;
      r = 42.0 * size * (0.6 + 0.4 * u);
      shown = u < 1.0 ? 1.0 - u : 0.0;
    }
    if (shown < 0.004) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }
    if (aim.w < 1.5 || aim.w > 2.5) {
      vec3 ray = normalize(middle - cameraPosition);
      vec3 side = normalize(cross(ray, abs(ray.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
      corner = (side * position.x + cross(side, ray) * position.y) * r * (aim.w < 1.5 ? 1.42 : 1.0);
      // Gone close to the camera, so flying through one does not blind you.
      shown *= smoothstep(0.8, 2.4, distance(middle, cameraPosition) / (r + 3.0));
    }
    vOff = corner;
    vWorld = middle + corner;
    vLook = vec4(r, shown, heat, clamp(u, 0.0, 1.0));
    vec4 view = viewMatrix * vec4(vWorld, 1.0);
    #ifdef USE_FOG
      vFogDepth = -view.z;
      vFogWorld = vWorld;
    #endif
    gl_Position = shown > 0.004 ? projectionMatrix * view : vec4(0.0, 0.0, 2.0, 1.0);
    #include <logdepthbuf_vertex>
  }`;

const fragmentShader = /* glsl */ `
  uniform float ground, size;
  uniform sampler3D noise;
  varying vec3 vOff, vWorld, vLump;
  varying vec2 vUv;
  varying vec4 vLook;
  varying float vKind;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  #include <fog_pars_fragment>
  const vec3 SUN = ${v3(SUN_DIR)};

  // at: place in the puff, 1 at its radius. fine: small lumps. Give the ones already known to
  // save a look at the noise, because big puffs near the camera cover the whole screen.
  float smoke(vec3 at, float known, out float fine, out float lumps) {
    vec3 p = at * 0.13 + vLump;
    float broad = texture(noise, p).r;
    fine = known >= 0.0 ? known : texture(noise, p * 3.6 + broad * 0.1).g;
    lumps = clamp((mix(broad, fine, 0.5) - 0.5) * 1.7 + 0.5, 0.0, 1.0);
    float edge = 0.4 + 0.12 * vLook.w;
    return smoothstep(edge, edge + 0.13 + 0.4 * vLook.w, exp(-dot(at, at)) * 0.72 + lumps * 0.42);
  }

  void main() {
    #include <logdepthbuf_fragment>
    vec4 result;
    if (vKind < 1.5) {
      vec3 at = vOff / vLook.x;
      float far = dot(at, at);
      if (far > 2.0) discard;
      // The side of the puff that faces us.
      vec3 ray = normalize(vWorld - cameraPosition);
      vec3 front = at - ray * 0.6 * exp(-far);
      float bump, behind, fine, skip;
      float here = smoke(front, -1.0, fine, bump);
      float alpha = 1.0 - exp(-${f(BLAST.thick)} * vLook.y * here * (exp(-far) - 0.1353) * 3.0);
      // Thins out toward the ground instead of being cut off by it.
      alpha *= smoothstep(-0.05, 0.4, (vWorld.y - ground) / vLook.x);
      if (alpha < 0.004) discard;
      float shade = smoke(front + SUN * 0.6, 0.5 * fine + 0.25, skip, behind);
      float lit = clamp(exp(-1.6 * shade) * 0.8 + 0.8 * (bump - behind) + 0.3 * (bump - 0.5) + 0.1 * vLook.w, 0.0, 1.0);
      vec3 color = vKind > 0.5
        ? mix(vec3(0.17, 0.155, 0.135), vec3(0.74, 0.65, 0.52), lit)
        : mix(vec3(0.028, 0.029, 0.032), vec3(0.25, 0.225, 0.195), lit) * (1.0 + 1.1 * vLook.w);
      // Lumps cool first, so the last fire glows in the cracks between them.
      float heat = vLook.z * 2.1 - bump * (1.15 - 0.35 * vLook.z);
      vec3 fire = mix(vec3(0.55, 0.05, 0.008), vec3(1.7, 0.46, 0.04), smoothstep(0.05, 0.5, heat));
      fire = mix(fire, vec3(3.1, 1.75, 0.4), smoothstep(0.5, 1.45, heat));
      if (vKind < 0.5) color = mix(color, fire, smoothstep(-0.02, 0.2, heat));
      result = vec4(color, alpha);
    } else if (vKind < 2.5) {
      float a = max(0.0, 1.0 - vUv.y * vUv.y - pow(abs(vUv.x), 3.0)) * smoothstep(-1.0, 0.5, vUv.x) * 1.5;
      a = min(a, 1.0);
      result = vec4(mix(vec3(3.6, 2.2, 0.8), vec3(1.7, 0.42, 0.05), vLook.w), a * vLook.y);
    } else {
      float far = dot(vUv, vUv);
      if (far > 1.0) discard;
      float glow = exp(-5.0 * far) - 0.0067;
      result = vec4(mix(vec3(2.4, 1.05, 0.25), vec3(5.0, 4.2, 2.8), glow), min(1.0, glow * 1.4) * vLook.y);
    }
    if (result.a < 0.004) discard;
    gl_FragColor = result;
    #include <fog_fragment>
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Explosion {
  constructor(scene) {
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, vertexShader, fragmentShader,
      uniforms: {
        age: { value: 1e6 }, size: { value: 1 }, seed: { value: 0 }, dusty: { value: 0 }, ground: { value: -1e6 },
        noise: { value: noiseTexture() },
        fogColor: { value: new THREE.Color() }, fogNear: { value: 0 }, fogFar: { value: 0 },
      },
    });
    this.group = new THREE.Mesh(pieceGeometry(), material);
    this.group.renderOrder = 2; // over rocket smoke
    this.group.visible = false;
    this.going = false;
    this.t = 0;
    this.warm = new Warmup([this.group]);
    scene.add(this.group);
  }

  // ground: its height under the blast, which then throws up dust. Leave it out in the air.
  start(pos, size = 1, ground = null) {
    const u = this.group.material.uniforms;
    this.group.position.copy(pos);
    this.group.scale.setScalar(size); // only for the test whether it is in view
    u.size.value = size;
    u.seed.value = Math.random();
    u.dusty.value = ground > 0.3 ? 1 : 0; // no dust at sea
    u.ground.value = ground ?? -1e6;
    this.t = 0;
    this.going = true;
    this.update(0);
  }

  stop() {
    this.going = false;
    this.group.visible = false;
  }

  update(dt) {
    if (this.going) {
      this.t += dt;
      if (this.t > BLAST.life * this.group.material.uniforms.size.value ** 0.4) this.going = false;
    }
    const warming = this.warm.needed();
    this.group.frustumCulled = !warming;
    this.group.visible = this.going || warming;
    this.group.material.uniforms.age.value = this.going ? this.t : 1e6;
  }
}
