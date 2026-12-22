// The hangar page: look at every aircraft in every paint, and at the older versions.
// The game's menu opens it. hangar.html#wren-quilt opens one directly.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Jet, COCKPIT_LAYER } from './jet.js';
import { loadCraft, Rotorcraft } from './craft.js';
import { loadStealth } from './stealth.js';
import { PAINTS, SKINS } from './skins.js';

// far: how far the camera starts. floor: how high the floor is. Jets have no wheels, so they float.
const CRAFT = {
  stealth: { name: 'Stealth jet', sum: 'Fighter', far: 29, floor: -2.2, paints: SKINS },
  rook: { name: 'Rook', sum: 'Attack jet', far: 29, floor: -2.2, paints: PAINTS },
  hornbill: { name: 'Hornbill', sum: 'Attack helicopter', far: 25, floor: -1.84, paints: PAINTS },
  wren: { name: 'Wren', sum: 'Scout helicopter', far: 15, floor: -1.57, paints: PAINTS },
  // Older versions, newest first. They only have the paint they came with.
  fighter2: { name: 'Fighter', sum: 'Before the stealth jet', far: 29, floor: -2.2, old: true },
  attack2: { name: 'Attack jet', sum: 'Before Rook', far: 29, floor: -2.2, old: true },
  heli1: { name: 'Attack helicopter', sum: 'The first one, before Hornbill', far: 25, floor: -1.85, old: true },
  fighter1: { name: 'Fighter', sum: 'The first one, October 2026', far: 29, floor: -2.2, old: true },
  attack1: { name: 'Attack jet', sum: 'The first one, October 2026', far: 29, floor: -2.2, old: true },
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
let craft = CRAFT[wantCraft] ? wantCraft : 'stealth';
let paint = wantPaint;
// The picked paint, or this aircraft's plain one if it does not have that paint.
const paintOf = ({ paints }) => (paints.some(([id]) => id === paint) ? paint : paints[0][0]);
const loaded = {};
let failed = false;

// One jet out of a Jet, without its flames and vapor. Without parts it is an older version.
function jetModel(type, stealth, rook) {
  const jet = new Jet(new THREE.Scene(), stealth, rook); // only its model is used here
  const { group, mist, engines } = jet.models[type];
  group.removeFromParent();
  group.visible = true; // a new Jet starts as the fighter
  mist.group.visible = false;
  for (const { flame, glow } of engines) flame.visible = glow.visible = false;
  return { group, setSkin: (name) => (type === 'attack' ? jet.setAttackSkin(name) : jet.setSkin(name)) };
}

// Resolves to null when a file cannot be loaded.
async function load(id) {
  if (id === 'stealth') {
    const parts = await loadStealth();
    return parts && jetModel('fighter', parts);
  }
  if (id === 'fighter2') return jetModel('fighter');
  if (id === 'attack2') return jetModel('attack');
  if (id === 'fighter1' || id === 'attack1') {
    const { firstJet } = await import('./old/first-jets.js');
    return { group: firstJet(id === 'attack1') };
  }
  if (id === 'heli1') {
    const { group, rotor, tail } = (await import('./old/first-helicopter.js')).firstHelicopter();
    return { group, spin: (dt, speed) => {
      rotor.rotation.y += dt * Math.PI * 6.2 * speed;
      tail.rotation.y = rotor.rotation.y * 1.7;
    } };
  }
  const data = await loadCraft(id);
  if (!data) return null;
  return id === 'rook' ? jetModel('attack', null, data) : new Rotorcraft(data);
}

const menu = document.getElementById('menu');
function render() {
  const choice = ([id, { name, sum }]) => `
    <button class="choice" role="radio" aria-checked="${id === craft}" data-craft="${id}">
      <span class="box">${id === craft ? TICK : ''}</span>
      <span class="choice-text"><span class="choice-name">${name}</span><span class="choice-sum">${sum}</span></span>
    </button>`;
  const group = (label, old) => `
    <h2>${label}</h2>
    <div class="choices" role="radiogroup" aria-label="${label}">${Object.entries(CRAFT).filter(([, c]) => !!c.old === old).map(choice).join('')}</div>`;
  const { paints } = CRAFT[craft];
  const scroll = menu.querySelector('.card')?.scrollTop || 0;
  menu.innerHTML = `<div class="board"><div class="clip" aria-hidden="true"></div><div class="card">
    <header><h1>Hangar</h1><a class="door" href="./">Back to game</a></header>
    ${failed ? '<p role="alert">This aircraft did not load. Reload the page to try again.</p>' : ''}
    ${group('Aircraft', false)}
    ${group('Older versions', true)}
    ${paints ? `<h2>Paint</h2>
    <div class="paints">${paints.map(([id, name]) => `<button class="pick" data-paint="${id}" aria-pressed="${id === paintOf(CRAFT[craft])}">${name}</button>`).join('')}</div>` : ''}
  </div></div>`;
  menu.querySelector('.card').scrollTop = scroll;
}
menu.addEventListener('click', (e) => {
  if (e.target.closest('.door')) {
    // Back to the page we came from, so its map stays. A game with friends is still open in its own tab.
    if (window.name === 'hangar') { // see the Hangar button in menu.js
      e.preventDefault();
      window.close();
    } else if (history.length > 1 && document.referrer.startsWith(location.origin)) {
      e.preventDefault();
      history.back();
    }
    return;
  }
  const b = e.target.closest('[data-craft], [data-paint]');
  if (!b) return;
  if (b.dataset.craft) craft = b.dataset.craft;
  else paint = b.dataset.paint;
  show(!!b.dataset.craft);
  menu.querySelector(b.dataset.craft ? `[data-craft=${craft}]` : `[data-paint=${paint}]`).focus({ preventScroll: true });
});

async function show(moved) {
  const { paints } = CRAFT[craft];
  history.replaceState(null, '', paints ? `#${craft}-${paintOf(CRAFT[craft])}` : `#${craft}`);
  failed = false;
  render();
  const id = craft;
  const model = await (loaded[id] ??= load(id).catch((e) => {
    console.warn(`The hangar could not load ${id}.`, e);
    return null;
  }));
  if (!model) {
    loaded[id] = null;
    if (id === craft) {
      failed = true;
      render();
    }
    return;
  }
  if (id !== craft) return; // another one was picked while this loaded
  if (paints) model.setSkin(paintOf(CRAFT[id]));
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
