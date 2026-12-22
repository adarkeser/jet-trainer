// The fighter's exhaust faces +Z. All distances are in metres in nozzle space.
import * as THREE from 'three';

const plumeLength = 5.8;
const bounds = new THREE.BoxGeometry(2, 1.8, plumeLength).translate(0, 0, plumeLength / 2);

// Light the recessed walls themselves so the glow follows the folded edges of the outlet.
function throatMaterial() {
  return new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms: { heat: { value: 0 } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vLocal, vCold;
      void main() {
        vLocal = position;
        vCold = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vLocal, vCold;
      uniform float heat;
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = vLocal.xy / vec2(0.56, 0.26);
        // Leave the rim and the outer corners in shadow. Hot channels run
        // back along the inside wall, catching light from the burning gases.
        float inside = 1.0 - smoothstep(0.36, 0.97, abs(p.x));
        float depth = 1.0 - smoothstep(0.25, 0.87, vLocal.z);
        float channels = 0.5 + 0.5 * cos(37.0 * p.x);
        vec3 walls = vec3(0.84, 0.106, 0.009) * depth * (0.42 + 0.58 * channels);
        vec3 core = vec3(4.4, 1.32, 0.13) * exp(-3.1 * dot(p, p));
        gl_FragColor = vec4(vCold + (walls + core * heat) * inside * heat, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// Integrate light through a small volume. A side view shows the individual
// shock cells, while looking up the exhaust naturally blends them together.
function plumeMaterial(phase) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { power: { value: 0 }, time: { value: 0 }, phase: { value: phase }, stretch: { value: 1 } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float stretch;
      varying vec3 vLocal, vEye;
      void main() {
        vLocal = vec3(position.xy, position.z * stretch);
        // The fighter engine has unit scale, so the transpose undoes its rotation.
        vEye = -transpose(mat3(modelViewMatrix)) * modelViewMatrix[3].xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vLocal, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float power, time, phase, stretch;
      varying vec3 vLocal, vEye;
      const float reach = ${plumeLength.toFixed(1)};
      const int samples = 16;

      void main() {
        #include <logdepthbuf_fragment>
        vec3 ray = normalize(vLocal - vEye);
        vec3 farFace = mix(vec3(-1.0, -0.9, 0.0), vec3(1.0, 0.9, reach * stretch), step(vec3(0.0), ray));
        vec3 exitDist = abs(farFace - vLocal) / max(abs(ray), vec3(0.00001));
        float ds = min(min(exitDist.x, exitDist.y), exitDist.z) / float(samples);
        float pulse = sin(time * 17.0 + phase) + 0.5 * sin(time * 29.0 + phase);
        float envelope = 0.0, jet = 0.0, light = 0.0, fringe = 0.0;
        for (int i = 0; i < samples; i++) {
          vec3 p = vLocal + ray * ((float(i) + 0.5) * ds);
          float z = p.z / stretch;
          float u = z / reach;
          float flow = 6.0 * z - time * 23.0 + phase;
          vec2 eddy = vec2(sin(flow + p.y * 9.0), cos(flow * 1.31 + p.x * 7.0));
          vec2 q = p.xy + eddy * (0.004 + 0.029 * u);
          // The gas expands and contracts between successive bright shock cells.
          float wave = 4.8 * z + 0.20 * pulse;
          float cell = 0.5 + 0.5 * cos(wave);
          vec2 radius = mix(vec2(0.46, 0.215), vec2(0.385, 0.34), smoothstep(0.0, 1.7, z));
          q /= radius * (1.0 - 0.23 * u) * (1.0 - 0.15 * cell);
          float r2 = dot(q, q);
          float streak = sin(17.0 * q.x + flow * 0.48 + eddy.y) * sin(7.0 * q.y - flow);
          float fade = 1.0 - smoothstep(0.03, 1.0, u);
          float gas = exp(-1.9 * r2) * fade * (1.0 + 0.18 * streak);
          float halo = exp(-0.88 * r2) * fade;
          envelope += halo;
          fringe += (halo - gas) * (1.0 - smoothstep(0.3, 2.6, z));
          jet += gas;
          float shock = exp(-5.3 * r2 - 1.9 * (1.0 - cell));
          light += (shock * 2.1 + gas * (0.17 + 0.84 * exp(-1.65 * z))) * fade;
        }
        float path = ds * power * mix(0.53, 1.0, smoothstep(0.0, 0.91, length(ray.xy)));
        // Keep the core luminous even when composited directly over bright terrain.
        float alpha = 1.0 - exp(-path * (0.62 * envelope + 3.6 * jet + 3.1 * light));
        float hot = 1.0 - exp(-3.9 * light * path);
        // A faint violet fringe at the mouth gives way to amber downstream.
        vec3 ember = mix(vec3(1.0, 0.22, 0.024), vec3(0.58, 0.27, 0.76), clamp(fringe * path * 5.0, 0.0, 1.0));
        vec3 amber = mix(ember, vec3(1.62, 0.58, 0.068), 1.0 - exp(-3.0 * jet * path));
        vec3 color = mix(amber, vec3(4.2, 3.13, 1.10), hot * hot);
        gl_FragColor = vec4(color, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function fighterBurner(engine, liner) {
  const glow = new THREE.Mesh(liner, throatMaterial());
  const flame = new THREE.Mesh(bounds, plumeMaterial(engine.position.x < 0 ? 0 : 2.4));
  flame.position.z = 0.6;
  engine.add(glow, flame);
  return { engine, glow, flame };
}

export function updateBurner({ flame, glow }, throttle, power, now) {
  const u = flame.material.uniforms;
  // Shorten the volume itself while spooling so the shader only runs where there is flame.
  u.stretch.value = (0.32 + 0.66 * power) * (1 + 0.016 * Math.sin(17 * now + u.phase.value));
  u.time.value = now;
  u.power.value = power;
  flame.visible = power > 0.001;
  glow.material.uniforms.heat.value = THREE.MathUtils.smoothstep(throttle, 0.52, 1)
    * (1.0 + 0.04 * Math.sin(23 * now + u.phase.value));
}
