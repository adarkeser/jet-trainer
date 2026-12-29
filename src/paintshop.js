// Paints the stealth jet on the graphics card. Each skin in src/paints is a small drawing in GLSL. When one is
// picked it is drawn once into a picture, and after that it costs the same as a picture from a file.
import * as THREE from 'three';
import { HEAD, KIT, MAIN, colours } from './paints/kit.js';
import { GROUPS } from './paints/list.js';

const W = 4096;
const H = 2048;
const STRIPS = 16; // drawn in pieces, one a frame, so the game does not stop when a friend joins

const groupOf = new Map(GROUPS.flatMap(({ file, skins }) => skins.map(([id]) => [id, file])));
export const isDrawn = (id) => groupOf.has(id);

let renderer = null;
let ready;
const waiting = new Promise((ok) => { ready = ok; });
export function setPainter(r) {
  renderer = r;
  ready();
}

let lines = null;
const loadLines = () => (lines ??= new THREE.TextureLoader().loadAsync(new URL('../models/stealth/lines.webp', import.meta.url).href).then((t) => {
  t.flipY = false;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}, (e) => {
  lines = null; // try again next time
  throw e;
}));

const scene = new THREE.Scene();
const camera = new THREE.Camera();
const sheet = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
sheet.frustumCulled = false;
scene.add(sheet);

function target(w, h, colorSpace) {
  return new THREE.WebGLRenderTarget(w, h, { colorSpace, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
}

// Drawing goes to a picture and never touches what is on the screen.
function draw(to, scissor) {
  const before = renderer.getRenderTarget();
  const { autoClear } = renderer;
  renderer.autoClear = false;
  to.scissorTest = true;
  to.scissor.copy(scissor);
  renderer.setRenderTarget(to);
  renderer.render(scene, camera);
  renderer.setRenderTarget(before);
  renderer.autoClear = autoClear;
}

// A hidden tab has no frames, so the timer goes on without them.
const nextFrame = () => new Promise((next) => {
  const timer = setTimeout(next, 50);
  requestAnimationFrame(() => {
    clearTimeout(timer);
    next();
  });
});

let busy = Promise.resolve();
// Resolves to { map, shine }. shine holds glow, roughness and metal, at half the size. One skin is drawn at a
// time. It resolves to null when it is no longer wanted at its turn.
export function drawSkin(id, wanted = () => true, load = (file) => import(`./paints/${file}.js`)) {
  const job = busy.then(async () => {
    if (!wanted()) return null;
    const [, map, { default: skins }] = await Promise.all([waiting, loadLines(), load(groupOf.get(id))]);
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: 'void main() { gl_Position = vec4(position, 1.0); }',
      fragmentShader: HEAD + KIT + colours(skins[id]) + MAIN,
      uniforms: { uLines: { value: map }, uScale: { value: 1 }, uPart: { value: 0 } },
      depthTest: false, depthWrite: false,
    });
    sheet.material = material;
    const out = { map: target(W, H, THREE.SRGBColorSpace), shine: target(W / 2, H / 2, THREE.NoColorSpace) };
    renderer.setRenderTarget(out.map); // the program depends on where it draws
    const compiled = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await compiled;
    for (const [part, to] of [out.map, out.shine].entries()) {
      material.uniforms.uPart.value = part;
      material.uniforms.uScale.value = part ? 0.5 : 1;
      const strips = part ? STRIPS / 4 : STRIPS;
      for (let i = 0; i < strips; i++) {
        to.texture.generateMipmaps = i === strips - 1;
        draw(to, new THREE.Vector4(0, to.height / strips * i, to.width, to.height / strips));
        if (renderer.properties.get(material).currentProgram?.diagnostics?.runnable === false) {
          throwAway(out);
          material.dispose();
          throw new Error(`${id} does not compile on this graphics card.`);
        }
        await nextFrame();
      }
    }
    material.dispose();
    return out;
  });
  busy = job.catch(() => {});
  return job;
}

export function throwAway({ map, shine }) {
  map.dispose();
  shine.dispose();
}

// The jet's material reads glow, roughness and metal from one picture, and glows in its own colour.
export function wear(material, { map, shine }) {
  const u = material.userData;
  u.plain ??= { roughness: material.roughness, metalness: material.metalness };
  if (!u.glows) {
    u.glows = true;
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#ifdef USE_ROUGHNESSMAP
        totalEmissiveRadiance = diffuseColor.rgb * texture2D(roughnessMap, vRoughnessMapUv).r * 1.6;
        #endif`);
    };
  }
  material.map = map.texture;
  if (!material.roughnessMap) material.needsUpdate = true;
  material.roughnessMap = material.metalnessMap = shine.texture;
  material.roughness = material.metalness = 1;
  if (u.drawn) throwAway(u.drawn);
  u.drawn = { map, shine };
}

// Back to a paint from a file.
export function undress(material) {
  const u = material.userData;
  if (!u.drawn) return;
  Object.assign(material, u.plain, { roughnessMap: null, metalnessMap: null, needsUpdate: true });
  throwAway(u.drawn);
  u.drawn = null;
}
