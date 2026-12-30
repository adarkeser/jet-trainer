// The hangar: where you pick what you fly. Four sections, and the older versions in an archive with the
// same four. The game's menu opens it. hangar.html#wren-quilt opens one directly.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { COCKPIT_LAYER, loadJet, paintJet } from './jet.js';
import { loadHelicopter } from './helicopter.js';
import { Controls, pictureGap } from './controls.js';
import { createPadNav } from './pad-nav.js';
import { setPainter } from './paintshop.js';
import { openShelf, paintChart } from './paint-chart.js';
import { ROSTER, SECTIONS } from './roster.js';

const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 12.8c2.1 1.5 3.7 3.3 5.1 5.5 2.7-5.3 6.5-10.2 11.9-14.6" /></svg>';
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('scene'), antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
setPainter(renderer);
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

const controls = new Controls({ flying: false });
const [wantCraft, wantPaint] = location.hash.slice(1).split('-');
let craft = Object.hasOwn(ROSTER, wantCraft) ? wantCraft : controls.config.crafts[controls.config.jetType]; // the one we look at
// The paint each section shows. It starts with the saved one.
const paints = Object.fromEntries(Object.entries(SECTIONS).map(([type, { paint }]) => [type, controls.config[paint]]));
const paintOf = (id) => ROSTER[id].paints && paints[ROSTER[id].type];
if (ROSTER[craft].paints?.some(([id]) => id === wantPaint)) paints[ROSTER[craft].type] = wantPaint;
let failed = false;

// Resolves to { group, spin, setSkin }, or null when a file cannot be loaded.
async function load(id) {
  const { type } = ROSTER[id];
  if (type === 'heli' || type === 'scout') return (await loadHelicopter(id))?.() ?? null;
  const jet = await loadJet(id);
  if (!jet) return null;
  jet.mist.group.visible = jet.strobe.visible = false;
  for (const { flame, glow } of jet.engines) flame.visible = glow.visible = false;
  return { group: jet.group, setSkin: (name) => paintJet(jet, name) };
}

// The pictures of one aircraft take up to 270 MB on the graphics card, so only the last few stay.
const KEEP = 3;
const loaded = new Map(); // id: promise, the last one looked at is at the end
function fetchCraft(id) {
  const model = loaded.get(id) ?? load(id).catch((e) => {
    console.warn(`The hangar could not load ${id}.`, e);
    return null;
  });
  loaded.delete(id);
  loaded.set(id, model);
  for (const old of [...loaded.keys()].slice(0, -KEEP)) {
    loaded.get(old).then((gone) => gone?.group.traverse(({ geometry, material }) => {
      geometry?.dispose();
      for (const map of Object.values(material ?? {})) if (map?.isTexture) map.dispose();
    }));
    loaded.delete(old);
  }
  return model;
}

const menu = document.getElementById('menu');
const sectionOf = (id) => `${ROSTER[id].type}${ROSTER[id].old ? '-old' : ''}`;
const idsIn = (section) => Object.keys(ROSTER).filter((id) => sectionOf(id) === section);
const picked = (type) => controls.config.crafts[type];

function render() {
  const open = sectionOf(craft);
  const flying = picked(controls.config.jetType);
  const choice = (id) => `
    <button class="choice" role="radio" aria-checked="${id === craft}" data-craft="${id}">
      <span class="box">${id === craft ? TICK : ''}</span>
      <span class="choice-text"><span class="choice-name">${ROSTER[id].name}${id === flying ? '<span class="pencil">You fly this</span>' : ''}</span><span class="choice-sum">${ROSTER[id].sum}</span></span>
    </button>`;
  const paintPicker = () => {
    const { type, paints: all } = ROSTER[craft];
    if (!all) return '';
    return `<h3>Paint</h3>${type === 'fighter' ? paintChart(paintOf(craft), 'paint')
      : `<div class="paints">${all.map(([id, name]) => `<button class="pick" data-paint="${id}" aria-pressed="${id === paintOf(craft)}">${name}</button>`).join('')}</div>`}`;
  };
  const section = (type, old) => {
    const id = `${type}${old ? '-old' : ''}`;
    const ids = idsIn(id);
    const isOpen = id === open;
    const mine = ids.includes(picked(type)) ? ROSTER[picked(type)].name : '';
    return `<section>
      <h2><button class="drawer" data-section="${id}" aria-expanded="${isOpen}"><span>${SECTIONS[type].name}</span><span class="dots"></span><span class="mine">${mine || (old ? ids.length : '')}</span></button></h2>
      ${isOpen ? `<div class="choices" role="radiogroup" aria-label="${SECTIONS[type].name}">${ids.map(choice).join('')}</div>${paintPicker()}` : ''}
    </section>`;
  };
  const all = (old) => Object.keys(SECTIONS).map((type) => section(type, old)).join('');
  const scroll = menu.querySelector('.card')?.scrollTop || 0;
  menu.innerHTML = `<div class="board"><div class="clip" aria-hidden="true"></div><div class="card">
    <header><h1>Hangar</h1><a class="door" href="./">Back to game</a></header>
    ${failed ? '<p role="alert">This aircraft did not load. Reload the page to try again.</p>' : ''}
    <div class="drawers">${all(false)}</div>
    <h2 class="archive">Archive</h2>
    <div class="drawers">${all(true)}</div>
  </div>
  <button class="tag" data-fly><span class="grommet" aria-hidden="true"></span><span class="tag-main">Fly this one</span></button>
  </div>`;
  menu.querySelector('.card').scrollTop = scroll;
}

// Back to the page we came from, so its map stays. A game with friends is still open in its own tab, see
// the Hangar button in menu.js. A tab keeps its name for good, so look if that game is really still there.
function leave() {
  if (window.name === 'hangar') {
    if (window.opener && !window.opener.closed) window.close();
    else location.href = './';
  } else if (!history.state?.linked && history.length > 1 && document.referrer.startsWith(location.origin)) history.back();
  else location.href = './';
}
function flyThis() {
  controls.reload(); // the game may have saved something meanwhile
  controls.pick(craft, paintOf(craft));
  leave();
}

// Another link to the hangar, opened while it is open. Then the page before this one is not the game.
addEventListener('hashchange', () => {
  history.replaceState({ linked: true }, '');
  location.reload();
});
// The browser brought this page back as it was left.
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  controls.reload();
  render();
});

menu.addEventListener('click', (e) => {
  const b = e.target.closest('button, a.door');
  if (!b) return;
  const { section, shelf, craft: id, paint } = b.dataset;
  if (b.matches('.door')) {
    e.preventDefault();
    leave();
  } else if (b.matches('.tag')) flyThis();
  else if (shelf) {
    openShelf(shelf);
    render();
    refocus(`[data-shelf=${shelf}]`);
  } else if (section) {
    // Opens on the one you picked there, else on the first.
    const [type] = section.split('-');
    const ids = idsIn(section);
    if (section !== sectionOf(craft)) craft = ids.includes(picked(type)) ? picked(type) : ids[0];
    show(true);
    refocus(`[data-section=${section}]`);
  } else if (id) {
    craft = id;
    show(true);
    refocus(`[data-craft=${id}]`);
  } else if (paint) {
    paints[ROSTER[craft].type] = paint;
    show(false);
    refocus(`[data-paint=${paint}]`);
  }
});
function refocus(selector) {
  const el = menu.querySelector(selector);
  el.focus({ preventScroll: true });
  // The list above may have closed and moved it out of view.
  const card = menu.querySelector('.card').getBoundingClientRect();
  const at = el.getBoundingClientRect();
  if (at.top < card.top || at.bottom > card.bottom) el.scrollIntoView({ block: 'start' });
}

// Says which aircraft is on its way. The one before it leaves, or it looks as if the click did nothing.
const loading = document.getElementById('loading');
let shown = null; // the id of the aircraft that stands on the floor
let waiting = 0;
function clearFloor() {
  for (const old of scene.children.filter((o) => o.userData.craft)) scene.remove(old);
  current = shown = null;
}
function wait(id) {
  clearTimeout(waiting);
  if (id === shown) {
    loading.hidden = true;
    return;
  }
  loading.lastElementChild.textContent = `Loading ${ROSTER[id].name}`;
  // One that is still in memory comes at once, without a flash of this.
  waiting = setTimeout(() => {
    clearFloor();
    loading.hidden = false;
  }, 120);
}

async function show(moved) {
  const id = craft;
  history.replaceState(history.state, '', paintOf(id) ? `#${id}-${paintOf(id)}` : `#${id}`);
  failed = false;
  render();
  wait(id);
  const model = await fetchCraft(id);
  if (!model) loaded.delete(id);
  if (id !== craft) return; // another one was picked while this loaded
  clearTimeout(waiting);
  if (!model) {
    clearFloor();
    loading.hidden = true;
    failed = true;
    render();
    return;
  }
  if (paintOf(id)) model.setSkin(paintOf(id));
  clearFloor();
  model.group.userData.craft = id;
  scene.add(model.group);
  current = model;
  shown = id;
  if (moved) {
    floor.position.y = ROSTER[id].floor;
    orbit.target.set(0, 0.3, 0);
    camera.position.set(-0.62, 0.36, -0.8).normalize().multiplyScalar(ROSTER[id].far * Math.max(1, 1.35 / camera.aspect)) // a narrow window needs more distance
      .add(orbit.target);
  }
}
let current = null;
let drawnAt = -Infinity;

function resize() {
  drawnAt = -Infinity; // a new size empties the canvas, so draw at once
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

const nav = createPadNav(menu, controls, { onTag: flyThis, onCircle: leave });
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.1, clock.getDelta());
  controls.poll();
  nav.update(performance.now(), dt);
  controls.endFrame();
  if (!still) current?.spin?.(dt, 0.12);
  orbit.update();
  const now = performance.now();
  if (now - drawnAt < pictureGap(controls.config) - 4) return; // the menu's frame limit counts here too
  drawnAt = now;
  renderer.render(scene, camera);
  if (shown) loading.hidden = true; // only now: the first picture of a new aircraft takes a moment
});
