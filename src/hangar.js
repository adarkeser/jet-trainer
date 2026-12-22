// The hangar page: look at the attack jet and the two helicopters in every paint.
// hangar.html#wren-quilt opens one directly.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Jet, COCKPIT_LAYER } from './jet.js';
import { loadCraft, Rotorcraft } from './craft.js';
import { PAINTS, knownPaint } from './skins.js';

const CRAFT = {
  rook: { name: 'Rook', sum: 'Attack jet', far: 29, floor: -2.2 },
  hornbill: { name: 'Hornbill', sum: 'Attack helicopter', far: 25, floor: -1.84 },
  wren: { name: 'Wren', sum: 'Scout helicopter', far: 15, floor: -1.57 },
};
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 12.8c2.1 1.5 3.7 3.3 5.1 5.5 2.7-5.3 6.5-10.2 11.9-14.6" /></svg>';
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('scene'), antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#a3aca9');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.7;
const sun = new THREE.DirectionalLight('#fff3e0', 2.6);
sun.position.set(-9, 18, -8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, far: 50 });
scene.add(sun);
// The floor fades into the background by itself. The game's haze replaces three's fog and needs its world.
const fade = document.createElement('canvas');
fade.width = fade.height = 256;
const pen = fade.getContext('2d');
const ring = pen.createRadialGradient(128, 128, 20, 128, 128, 128);
ring.addColorStop(0, '#fff');
ring.addColorStop(1, '#000');
pen.fillStyle = ring;
pen.fillRect(0, 0, 256, 256);
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6d7370', roughness: 0.95, envMapIntensity: 0.4, transparent: true, alphaMap: new THREE.CanvasTexture(fade) }));
floor.renderOrder = -1;
floor.receiveShadow = true;
scene.add(floor);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
camera.layers.enable(COCKPIT_LAYER);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.enablePan = false;
orbit.minDistance = 4;
orbit.maxDistance = 70;
orbit.maxPolarAngle = 1.75;
orbit.autoRotate = !still;
orbit.autoRotateSpeed = 0.7;
orbit.addEventListener('start', () => { orbit.autoRotate = false; });

const [wantCraft, wantPaint] = location.hash.slice(1).split('-');
let craft = CRAFT[wantCraft] ? wantCraft : 'rook';
let paint = knownPaint(wantPaint);
const loaded = {};
let failed = false;

async function load(id) {
  const data = await loadCraft(id);
  if (!data) return null;
  if (id !== 'rook') return new Rotorcraft(data);
  const jet = new Jet(new THREE.Scene(), null, data); // only its model is used here
  const { group } = jet.models.attack;
  group.removeFromParent();
  group.visible = true; // a new Jet starts as the fighter
  jet.models.attack.mist.group.visible = false;
  for (const { flame, glow } of jet.models.attack.engines) flame.visible = glow.visible = false;
  return { group, setSkin: (name) => jet.setAttackSkin(name) };
}

const menu = document.getElementById('menu');
function render() {
  const choice = (kind, id, on, name, sum = '') => `
    <button class="choice" role="radio" aria-checked="${on}" data-${kind}="${id}">
      <span class="box">${on ? TICK : ''}</span>
      <span class="choice-text"><span class="choice-name">${name}</span>${sum ? `<span class="choice-sum">${sum}</span>` : ''}</span>
    </button>`;
  menu.innerHTML = `<div class="board"><div class="clip"></div><div class="card">
    <h1>Hangar</h1>
    ${failed ? '<p role="alert">This aircraft did not load. Reload the page to try again.</p>' : ''}
    <h2>Aircraft</h2>
    <div class="choices" role="radiogroup" aria-label="Aircraft">${Object.entries(CRAFT).map(([id, c]) => choice('craft', id, id === craft, c.name, c.sum)).join('')}</div>
    <h2>Paint</h2>
    <div class="choices" role="radiogroup" aria-label="Paint">${PAINTS.map(([id, name]) => choice('paint', id, id === paint, name)).join('')}</div>
  </div></div>`;
}
menu.addEventListener('click', (e) => {
  const b = e.target.closest('[data-craft], [data-paint]');
  if (!b) return;
  if (b.dataset.craft) craft = b.dataset.craft;
  else paint = b.dataset.paint;
  show(!!b.dataset.craft);
  menu.querySelector(b.dataset.craft ? `[data-craft=${craft}]` : `[data-paint=${paint}]`).focus();
});

async function show(moved) {
  history.replaceState(null, '', `#${craft}-${paint}`);
  failed = false;
  render();
  const id = craft;
  const model = await (loaded[id] ??= load(id));
  if (!model) {
    loaded[id] = null;
    if (id === craft) {
      failed = true;
      render();
    }
    return;
  }
  if (id !== craft) return; // another one was picked while this loaded
  model.setSkin(paint);
  for (const other of scene.children.filter((o) => o.userData.craft)) scene.remove(other);
  model.group.userData.craft = id;
  scene.add(model.group);
  current = model;
  if (moved) {
    floor.position.y = CRAFT[id].floor;
    orbit.target.set(0, 0.3, 0);
    camera.position.set(-0.62, 0.36, -0.8).normalize().multiplyScalar(CRAFT[id].far * Math.max(1, 1.35 / camera.aspect)) // a narrow window needs more distance
      .add(orbit.target);
  }
}
let current = null;

function resize() {
  const wide = innerWidth > 640;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // Keep the aircraft in the free part of the window, next to the card.
  camera.setViewOffset(innerWidth, innerHeight, wide ? -160 : 0, wide ? 0 : innerHeight * 0.22, innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();
show(true);

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.1, clock.getDelta());
  if (!still) current?.spin?.(dt, 0.12);
  orbit.update();
  renderer.render(scene, camera);
});
