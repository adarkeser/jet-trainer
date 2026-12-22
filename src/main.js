import * as THREE from 'three';
import { createWorld, WORLD } from './world.js';
import { createParkourWorld } from './parkour.js';
import { loadStealth } from './stealth.js';
import { loadCraft } from './craft.js';
import { Jet, Explosion, COCKPIT_LAYER, COCKPIT_VIEW_LAYER, EYE } from './jet.js';
import { FlightModel, aimInputs, TUNING, applyJetType } from './flight.js';
import { Bombs, bombGeometry, bombMaterial, BOMBS } from './bombs.js';
import { Controls } from './controls.js';
import { Hud } from './hud.js';
import { createMenu, isFullscreen, setFullscreen } from './menu.js';
import { createGraphics } from './graphics.js';
import { createTuner } from './tuner.js';
import { Room } from './room.js';
import { Players } from './players.js';
import { Targets } from './targets.js';
import { Bandits } from './bandits.js';
import { Lane } from './match-view.js';
import { Gun } from './weapons.js';
import { Sfx } from './audio.js';
import { Stats } from './stats.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const canvas = document.getElementById('scene');
// Log depth keeps far surfaces apart. Without it the water flickers over the ground under it.
// ?depth=plain turns it off, only to see on the stats overlay (P) what it costs.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: !/[?&]depth=plain\b/.test(location.search) });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(Math.max(1, innerWidth), Math.max(1, innerHeight), false);
renderer.info.autoReset = false; // the stats overlay counts every pass of a frame
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const controls = new Controls();
const query = new URLSearchParams(location.search);
const mapId = ['island', 'lane', 'parkour'].includes(query.get('map')) ? query.get('map') : controls.config.map || 'island';
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, Math.max(1, innerWidth) / Math.max(1, innerHeight), 0.5, 40000);
const world = mapId === 'parkour' ? createParkourWorld(scene, renderer) : createWorld(scene, renderer);
// ?jet=old shows the older jets built in code, to compare.
const jet = new Jet(scene, ...(query.get('jet') === 'old' ? [] : await Promise.all([loadStealth(), loadCraft('rook')])));
const explosion = new Explosion(scene);
const fm = new FlightModel();
const hud = new Hud(document.getElementById('hud'));
const range = new THREE.Group();
scene.add(range);
// The lane game brings its own vehicles and jets. Everywhere else they are for practice.
const lane = mapId === 'lane' ? new Lane(range, world, jet, controls.config.enemies) : null;
const targets = lane || new Targets(range, world, controls.config.units);
const bandits = lane ? null : new Bandits(range, world, targets, jet, controls.config.enemies);
if (world.noTargets) range.visible = false;
const gun = new Gun(scene, world);
const bombs = new Bombs(scene, world, targets);
jet.mountBombs(bombGeometry(), bombMaterial);
const impact = new THREE.Vector3();
let weapon = 'gun'; // 'gun' or 'bombs' (attack jet only)
const isAttack = () => controls.config.jetType === 'attack';

// Picking a jet changes its handling, look and weapons, and starts a fresh run.
function setJetType(type) {
  applyJetType(type);
  jet.setType(type);
  weapon = 'gun';
}
const sfx = new Sfx();
const stats = new Stats(renderer);
const soloScore = { shots: 0, hits: 0, kills: 0 };
let score = soloScore;
const fx = { hitAge: 9, killAge: 9, hurtAge: 9, killed: {} };
const KILL_NAMES = { jet: 'enemy jet', air: 'drone', tank: 'tank', aa: 'AA gun', cannon: 'field gun', soldier: 'soldier' };
// Count what was destroyed. Kills within the 1.6 s the message shows add up, so a bomb run reads
// as one line ("3 soldiers, 1 tank destroyed").
function noteKills(kinds) {
  if (!kinds.length) return;
  if (fx.killAge >= 1.6) fx.killed = {};
  for (const k of kinds) fx.killed[k] = (fx.killed[k] || 0) + 1;
  fx.killAge = 0;
}
function killText() {
  const parts = Object.entries(fx.killed).map(([k, n]) => `${n} ${KILL_NAMES[k] || k}${n > 1 ? 's' : ''}`);
  if (!parts.length) return '';
  if (parts.length === 1 && parts[0].startsWith('1 ')) {
    const name = parts[0].slice(2);
    return `${name[0].toUpperCase()}${name.slice(1)} destroyed`;
  }
  return `${parts.join(', ')} destroyed`;
}
const gunPoint = new THREE.Vector3();

// Spawn about 1.6 km from the town, where the tanks and AA are, flying toward it.
// Custom maps like Parkour provide their own spawn.
const SPAWN = new THREE.Vector3();
let spawnHeading = 0;
const start = lane ? lane.spawn() : world.spawn;
if (start) {
  SPAWN.copy(start.position);
  spawnHeading = start.heading;
} else {
  const town = world.town ? new THREE.Vector3(world.town.x, 0, world.town.y) : new THREE.Vector3();
  const inward = town.lengthSq() > 1 ? town.clone().negate().normalize() : new THREE.Vector3(0, 0, 1);
  SPAWN.copy(town).addScaledVector(inward, 1600);
  SPAWN.y = Math.max(600, world.groundHeight(SPAWN.x, SPAWN.z) + 400);
  const toTown = town.clone().sub(SPAWN).setY(0).normalize();
  spawnHeading = Math.atan2(-toTown.x, -toTown.z);
}
const OUT_OF_BOUNDS_TIME = 10;

const state = { flyMode: null, paused: true, cameraMode: 'chase', crashed: false, oob: 0, agl: 0, warnings: [] };
const aim = { yaw: 0, pitch: 0, dir: new THREE.Vector3(0, 0, -1) };
const auto = { pitch: 0, roll: 0, yaw: 0 };
const cmd = { pitch: 0, roll: 0, yaw: 0, throttle: 0, boost: false };
const look = { yaw: 0, pitch: 0, zoom: false };
const lookQuat = new THREE.Quaternion();
const lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');

const camQuat = new THREE.Quaternion();
const targetQuat = new THREE.Quaternion();
const euler = new THREE.Euler(0, 0, 0, 'YXZ');
const CHASE_HEIGHT = 6.1;
let chaseYaw = 0;
let chasePitch = 0;
const pitchLimit = Math.PI / 2 - 0.001;
const chaseDir = new THREE.Vector3();
const chaseShift = new THREE.Vector2();
const CHASE_DISTANCE = 23.5;
const COCKPIT_OFFSET = EYE;
const _v = new THREE.Vector3();

function updateAimDir() {
  const cp = Math.cos(aim.pitch);
  aim.dir.set(-Math.sin(aim.yaw) * cp, Math.sin(aim.pitch), -Math.cos(aim.yaw) * cp);
}

function syncAimToJet() {
  aim.yaw = Math.atan2(-fm.fwd.x, -fm.fwd.z);
  aim.pitch = Math.asin(clamp(fm.fwd.y, -1, 1));
  updateAimDir();
}

function respawn() {
  room.life++;
  if (room.active) {
    const angle = room.id * 2 * Math.PI / 3;
    const start = new THREE.Vector3(0, 900, 1300).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    start.y = Math.max(start.y, world.groundHeight(start.x, start.z) + 400);
    fm.reset(start, angle);
  } else fm.reset(SPAWN, spawnHeading);
  jet.reset(fm);
  explosion.stop();
  gun.clear();
  bombs.reset();
  state.crashed = false;
  state.oob = 0;
  cmd.pitch = cmd.roll = cmd.yaw = cmd.throttle = 0;
  cmd.boost = false;
  look.yaw = look.pitch = 0;
  syncAimToJet();
  chaseShift.set(0, 0);
  chaseYaw = aim.yaw;
  chasePitch = aim.pitch;
  camQuat.copy(fm.quaternion);
  placeCamera(1);
}

function crash(shot = false) {
  state.crashed = true;
  lane?.lost(shot);
  controls.buzz(1, 1, 700);
  explosion.start(fm.position);
  jet.hide();
  gun.firing = false;
  sfx.boom();
}


// What the lane game did this frame: sounds, and losing our own jet.
function laneEvents(events) {
  for (const e of events) {
    if (e.type === 'hurt') {
      if (fx.hurtAge > 0.1) sfx.hurt(); // several guns can hit at once
      fx.hurtAge = 0;
      controls.buzz(0.5, 0.7, 120);
    } else if (e.type === 'down' && e.unit === lane.match.player) {
      if (!state.crashed) crash(true);
    } else if (e.type === 'down' || e.type === 'blast' || e.type === 'arrive') {
      sfx.boom(0.7 * (1 - e.pos.distanceTo(fm.position) / 1800));
    }
  }
}

function pullUpWarning() {
  for (let t = 1; t <= 4; t++) {
    _v.copy(fm.position).addScaledVector(fm.velDir, fm.speed * t);
    if (_v.y < Math.max(world.groundHeight(_v.x, _v.z), 0) + 15 || world.insideBuilding(_v, 12)) return true;
  }
  return false;
}

function step(dt) {
  const inp = controls.sample(dt);
  if (controls.tapped('stats')) {
    controls.config.showStats = !controls.config.showStats;
    controls.save();
  }
  if (controls.tapped('camera')) state.cameraMode = state.cameraMode === 'chase' ? 'cockpit' : 'chase';
  const inLane = lane && !room.active;
  if (controls.tapped('respawn') && !(inLane && state.crashed && lane.wait > 0 && !lane.over)) {
    if (inLane && lane.over) lane.restart();
    respawn();
    return;
  }
  explosion.update(dt);
  if (inLane) laneEvents(lane.update(dt, state.crashed ? null : fm));
  else if (!room.active && !world.noTargets) {
    targets.update(dt, fm.position);
    bandits.update(dt, state.crashed ? null : fm);
  }
  fx.hitAge += dt;
  fx.killAge += dt;
  fx.hurtAge += dt;
  // Weapons: 1 machine gun, 2 bombs, F switches. Only the attack jet has bombs.
  if (controls.tapped('weapon1')) weapon = 'gun';
  if (controls.tapped('weapon2') && isAttack()) weapon = 'bombs';
  if (controls.tapped('nextWeapon') && isAttack()) weapon = weapon === 'gun' ? 'bombs' : 'gun';
  const trigger = !state.crashed && controls.held('fire');
  const shot = gun.update(dt, fm, trigger && weapon === 'gun', room.active ? players : targets);
  const bombRun = bombs.update(dt, fm, trigger && weapon === 'bombs');
  jet.setBombCount(bombs.ammo);
  score.kills += bombRun.kills;
  noteKills(bombRun.killed);
  if (bombRun.kills) sfx.kills(bombRun.killed);
  if (bombRun.drops) sfx.drop();
  if (bombRun.booms) {
    sfx.boom();
    controls.buzz(0.6, 0.45, 260);
  }
  score.shots += shot.shots;
  score.hits += shot.hits;
  score.kills += shot.kills;
  if (shot.hits) fx.hitAge = 0;
  noteKills(shot.killed);
  sfx.gun(shot.shots);
  if (shot.hits) sfx.hit(shot.kills > 0);
  // Controller rumble: gun chatter, hits, kills and the afterburner.
  if (shot.shots) controls.buzz(0.08, 0.35, 70);
  if (shot.hits) controls.buzz(0.3, 0.5, 90);
  if (shot.kills) controls.buzz(0.75, 0.6, 250);
  if (fm.boost && !state.crashed) controls.buzz(0.12, 0, 80);
  sfx.engine(fm.throttle, fm.boost, fm.kmh, !state.crashed);

  // Free look (hold): the mouse orbits the camera, releasing it swings back behind the jet.
  look.zoom = inp.zoom;
  if (inp.freeLook) {
    look.yaw = clamp(look.yaw - inp.mouseDX * 0.003, -Math.PI, Math.PI);
    look.pitch = clamp(look.pitch - inp.mouseDY * 0.003, -1.2, 1.2);
    look.yaw = clamp(look.yaw - inp.padLookX * dt * 2.6, -Math.PI, Math.PI);
    look.pitch = clamp(look.pitch + inp.padLookY * dt * 1.8, -1.2, 1.2);
  } else {
    const k = Math.exp(-dt * 6);
    look.yaw *= k;
    look.pitch *= k;
  }
  if (state.crashed) return;

  const c = controls.config;
  if (c.mouse === 'aim') {
    if (!inp.freeLook) {
      const k = 0.0021 * c.sensAim;
      aim.yaw -= inp.mouseDX * k;
      aim.pitch = clamp(aim.pitch - inp.mouseDY * k * (c.invertY ? -1 : 1), -1.5, 1.5);
      // Right stick moves the aim point at a steady rate (BF6 simplified controls on a pad).
      aim.yaw -= inp.padRoll * 1.6 * dt;
      aim.pitch = clamp(aim.pitch + inp.padPitch * 1.2 * dt, -1.5, 1.5);
      updateAimDir();
    }
    aimInputs(fm, aim.dir, auto);
    cmd.pitch = Math.abs(inp.keyPitch) > 0.05 ? inp.keyPitch : auto.pitch;
    cmd.roll = Math.abs(inp.keyRoll) > 0.05 ? inp.keyRoll : auto.roll;
    cmd.yaw = Math.abs(inp.keyYaw) > 0.05 ? inp.keyYaw : auto.yaw;
  } else {
    cmd.pitch = inp.pitch;
    cmd.roll = inp.roll;
    cmd.yaw = inp.yaw;
  }
  cmd.throttle = inp.throttle;
  cmd.boost = inp.boost;

  fm.update(dt, cmd);
  jet.sync(fm, cmd);

  const ground = Math.max(world.groundHeight(fm.position.x, fm.position.z), 0);
  state.agl = fm.position.y - ground;
  if (state.agl < 1.3 || (!room.active && !world.noTargets && targets.collides(fm.position, 6)) || world.insideBuilding(fm.position, 3.5)) {
    crash();
    return;
  }

  const outside = Math.max(Math.abs(fm.position.x), Math.abs(fm.position.z)) > WORLD.bound;
  state.oob = outside ? state.oob + dt : 0;
  if (state.oob > OUT_OF_BOUNDS_TIME) {
    crash();
    return;
  }

  const w = state.warnings;
  w.length = 0;
  if (pullUpWarning()) w.push(['Pull up', 'danger']);
  if (fm.lift < 0.9) w.push(['Stall', 'danger']);
  if (fm.position.y > TUNING.ceiling) w.push(['Altitude ceiling', 'warn']);
  if (state.oob > 0) w.push([`Return to the combat area  ${Math.ceil(OUT_OF_BOUNDS_TIME - state.oob)}`, 'warn']);
}

// The cockpit camera hides the pilot, seat and canopy so they don't block the view.
// They still cast shadows, and the chase camera still shows them.
world.sun.shadow.camera.layers.enable(COCKPIT_LAYER);

function placeCamera(dt) {
  // Chase view shows the pilot and canopy; cockpit view shows the panel and HUD glass instead.
  camera.layers.set(0);
  camera.layers.enable(state.cameraMode === 'cockpit' ? COCKPIT_VIEW_LAYER : COCKPIT_LAYER);
  const aimMode = controls.config.mouse === 'aim';
  if (state.crashed) {
    camera.lookAt(explosion.group.position);
    return;
  }
  if (aimMode) targetQuat.setFromEuler(euler.set(aim.pitch, aim.yaw, 0));
  else targetQuat.copy(fm.quaternion);
  lookQuat.setFromEuler(lookEuler.set(look.pitch, look.yaw, 0));

  const cockpit = state.cameraMode === 'cockpit';
  camera.near = cockpit ? 0.25 : 1.5;
  const base = cockpit ? 78 : 63;
  const speedRange = TUNING.maxKmh - TUNING.cruiseKmh;
  let fov = base + clamp((fm.kmh - TUNING.cruiseKmh) / speedRange, -0.5, 1) * 7;
  if (look.zoom) fov /= 1.8;
  camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * (look.zoom ? 12 : 4)));

  if (cockpit) {
    chaseShift.set(0, 0);
    chaseYaw = aimMode ? aim.yaw : Math.atan2(-fm.fwd.x, -fm.fwd.z);
    chasePitch = aimMode ? aim.pitch : Math.asin(clamp(fm.fwd.y, -1, 1));
    camQuat.slerp(targetQuat, aimMode ? 1 - Math.exp(-dt * 12) : 1);
    camera.position.copy(COCKPIT_OFFSET).applyQuaternion(fm.quaternion).add(fm.position);
    camera.quaternion.copy(camQuat).multiply(lookQuat);
  } else {
    // Stay behind the flight path while the jet rotates across the view.
    // Blend back to the usual nose or aim view as grip returns.
    const slide = THREE.MathUtils.smoothstep(fm.drift, 0, 0.35);
    chaseDir.copy(aimMode ? aim.dir : fm.fwd).lerp(fm.velDir, slide).normalize();
    const horizontal = Math.hypot(chaseDir.x, chaseDir.z);
    const yaw = Math.atan2(-chaseDir.x, -chaseDir.z);
    const pitch = Math.atan2(chaseDir.y, horizontal);
    const follow = 1 - Math.exp(-dt * (aimMode ? 10.5 : 13));
    const delta = yaw - chaseYaw;
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    const weight = aimMode && !slide ? 1 : THREE.MathUtils.smoothstep(horizontal, 0.015, 0.12);
    chaseYaw += clamp(turn * follow, -10 * dt, 10 * dt) * weight;
    chasePitch += (pitch - chasePitch) * follow;
    camQuat.setFromEuler(euler.set(chasePitch, chaseYaw, 0));

    // Rolling never moves the camera: the jet turns in place on screen. Only yawing and
    // pulling up shift it a little.
    const side = clamp(5 * fm.angVel.y * (1 - slide), -7, 7);
    const lift = clamp(3.2 * fm.angVel.x * (1 - slide), 0, 5.5);
    const response = 1 - Math.exp(-dt * 8);
    chaseShift.x += (side - chaseShift.x) * response;
    chaseShift.y += (lift - chaseShift.y) * response;

    const elevation = clamp(chasePitch + look.pitch, -pitchLimit, pitchLimit);
    camera.quaternion.setFromEuler(euler.set(elevation, chaseYaw + look.yaw, 0));
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(CHASE_DISTANCE, 10 + CHASE_HEIGHT / (0.73 * halfHeight));
    const travel = Math.min(1, halfHeight / 0.58);
    camera.position.set(chaseShift.x * travel, CHASE_HEIGHT - chaseShift.y * travel, distance)
      .applyQuaternion(camera.quaternion).add(fm.position);
    // Converge the elevated view on the forward centerline in the middle distance.
    camera.rotateX(Math.max(-pitchLimit - elevation, -Math.atan2(CHASE_HEIGHT, 520 + distance)));
  }
  camera.updateProjectionMatrix();
}

// Flying runs with the mouse locked, or unlocked when only a controller is used
// (a gamepad button cannot request pointer lock, browsers want a click for that).
const graphics = createGraphics({ renderer, scene, camera, world });
graphics.setQuality(controls.config.quality);
createTuner({ world, graphics });

const room = new Room(() => {
  score = room.active ? { shots: 0, hits: 0, kills: 0 } : soloScore;
  fx.hitAge = fx.killAge = 9;
  range.visible = !room.active && !world.noTargets;
  bombs.targets = room.active ? players : targets;
  if (!room.active && !state.paused) stopFlying();
  respawn();
}, () => {
  if (!state.crashed) crash();
});
const flownSkin = () => (isAttack() ? controls.config.attackSkin : controls.config.skin);
room.setSkin(flownSkin());
const players = new Players(scene, room, jet);

// What the other pilots get about our jet. room.js lists the fields. A hidden tab stops
// flying, so others must not see the jet hang in the air.
function shareFlight(time) {
  _v.copy(fm.velDir).multiplyScalar(fm.speed);
  room.local = [...fm.position.toArray(), ...fm.quaternion.toArray(), Number(isAttack()),
    Number(!state.paused && !state.crashed && !document.hidden), room.life, time, ..._v.toArray()]
    .map((n) => +n.toFixed(4));
}
document.addEventListener('visibilitychange', () => {
  if (!room.active) return;
  shareFlight(performance.now() / 1000);
  room.report();
});

const menu = createMenu(document.getElementById('menu'), controls, {
  room,
  mapId,
  onFly: () => requestFly(false),
  onPadFly: () => requestFly(true),
  onQuality: (mode) => graphics.setQuality(mode),
  onUnits: (level) => { if (!lane) targets.setUnits(level); },
  onEnemies: (level) => (lane || bandits).setLevel(level),
  onMap: (nextMap) => {
    const u = new URL(location.href);
    u.searchParams.set('map', nextMap);
    location.href = u.toString();
  },
  onSkin: (skin) => {
    if (isAttack()) jet.setAttackSkin(skin);
    else jet.setSkin(skin);
    room.setSkin(skin);
  },
  onJetType: (type) => {
    setJetType(type);
    room.setSkin(flownSkin());
    respawn();
  },
});
const LOCK_FAILED = 'The browser did not lock the mouse. Click Fly again in a second.';

function setFlying(mode) {
  state.flyMode = mode;
  controls.locked = mode === 'lock';
  controls.lockKeys(controls.locked);
  controls.reset();
  state.paused = !mode;
  menu.show(!mode);
  sfx.setEnabled(controls.config.sound);
  if (mode) sfx.start();
  else sfx.pause();
  if (mode && controls.config.mouse === 'aim') syncAimToJet();
}

function requestFly(fromPad) {
  if (room.busy) return;
  if (room.joining && !room.active) {
    room.start(room.joining);
    return;
  }
  sfx.start();
  if (fromPad) {
    setFlying('pad');
    return;
  }
  const fail = () => {
    if (controls.gamepad) setFlying('pad');
    else menu.setMessage(LOCK_FAILED);
  };
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(fail);
  } catch {
    fail();
  }
  // Same click, after the mouse: full screen is what lets the game keep Ctrl+W for itself.
  if (controls.ctrlGuard && !isFullscreen()) setFullscreen(true);
}

function stopFlying() {
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  else setFlying(null);
}

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (locked) setFlying('lock');
  else if (state.flyMode === 'lock') setFlying(null);
});
document.addEventListener('pointerlockerror', () => {
  if (controls.gamepad) setFlying('pad');
  else menu.setMessage(LOCK_FAILED);
});
// Esc does not unlock anything in controller flight, so handle it here.
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && state.flyMode === 'pad' && !controls.capture) setFlying(null);
});
// DualSense direct link: the menu shows it, and the triggers and light follow the game.
controls.hid.onchange = () => menu.refresh();

function dualSenseLight() {
  const now = performance.now();
  if (state.crashed) return [255, 20, 10];
  if (state.paused) return [10, 40, 90];
  if (state.warnings.some(([, level]) => level === 'danger')) return Math.sin(now / 60) > 0 ? [255, 0, 0] : [40, 0, 0];
  if (weapon === 'gun' && gun.overheated) return [255, 50, 0];
  if (fm.boost) return [255, 110, 0];
  return [0, 80, 255];
}

function updateDualSense() {
  const hid = controls.hid;
  if (!hid.connected) return;
  const c = controls.config;
  const live = !state.paused && !state.crashed && c.triggers;
  let right = 'off';
  if (live) right = weapon === 'bombs' ? (bombs.ammo > 0 ? 'bombs' : 'off') : gun.overheated ? 'overheat' : gun.firing ? 'firing' : 'gun';
  hid.setTriggers(right, live ? 'zoom' : 'off');
  const [r, g, b] = c.lightbar ? dualSenseLight() : [0, 0, 0];
  hid.setLight(r, g, b);
}

addEventListener('gamepadconnected', () => {
  controls.poll();
  menu.refresh();
});
addEventListener('gamepaddisconnected', () => {
  controls.poll();
  menu.refresh();
  if (state.flyMode === 'pad') setFlying(null);
});

addEventListener('resize', () => graphics.resize());
// Where the browser cannot hand over Ctrl+W (see ctrlGuard), make it ask before closing the tab.
addEventListener('beforeunload', (e) => {
  if (!state.paused) e.preventDefault();
});

// Lower the render resolution a step when frames are slow. Raise it again only after a long
// fast stretch, and never straight after lowering it, so it does not bounce (that looked like flicker).
const perf = { time: 0, frames: 0, fastWindows: 0, holdUntil: 0, slowAtFloor: 0 };
const toast = { text: '', until: 0 };
function adaptResolution(rawDt) {
  perf.time += rawDt;
  perf.frames++;
  if (perf.time < 2) return;
  const ms = (perf.time / perf.frames) * 1000;
  perf.time = perf.frames = 0;
  const now = performance.now();
  const pixelRatio = renderer.getPixelRatio();
  let next = pixelRatio;
  // Still slow at the lowest resolution for 6 s: drop High to Performance, unless the player
  // picked High themselves. Remembered, so the next visit starts on Performance.
  perf.slowAtFloor = ms > 22 && pixelRatio <= 1 ? perf.slowAtFloor + 1 : 0;
  const c = controls.config;
  if (perf.slowAtFloor >= 3 && graphics.high && !c.qualityChosen) {
    perf.slowAtFloor = 0;
    c.quality = 'performance';
    controls.save();
    graphics.setQuality('performance');
    graphics.setPixelRatio(1);
    perf.holdUntil = now + 30000;
    toast.text = 'Switched to Performance graphics to keep it smooth. You can change it in the menu.';
    toast.until = now + 6000;
    return;
  }
  if (ms > 20) {
    next = Math.max(1, pixelRatio - 0.25);
    perf.fastWindows = 0;
    perf.holdUntil = now + 30000;
  } else if (ms < 10 && now > perf.holdUntil) {
    perf.fastWindows++;
    if (perf.fastWindows >= 3) {
      next = Math.min(graphics.maxPixelRatio, pixelRatio + 0.25);
      perf.fastWindows = 0;
    }
  } else {
    perf.fastWindows = 0;
  }
  if (next !== pixelRatio) {
    graphics.setPixelRatio(next);
  }
}

// The small green cockpit screen, redrawn four times a second.
let screenTimer = 0;
function updateCockpitScreen() {
  const now = performance.now();
  if (now < screenTimer) return;
  screenTimer = now + 250;
  const thr = fm.maneuver ? fm.maneuver.toUpperCase() : fm.boost ? 'AFTERBURNER' : fm.throttle > 0 ? 'THROTTLE UP' : fm.throttle < 0 ? 'AIR BRAKE' : 'CRUISE';
  const acc = score.shots ? Math.round((100 * score.hits) / score.shots) : 0;
  jet.setDisplay([
    thr,
    `SPD ${String(Math.round(fm.kmh)).padStart(4)} KMH`,
    `ALT ${String(Math.round(fm.position.y)).padStart(4)} M`,
    `KILLS ${room.active ? room.pilots[room.id].score : score.kills}  ACC ${acc}%`,
    weapon === 'bombs' ? `BOMBS ${bombs.ammo}/${BOMBS.capacity}` : gun.overheated ? 'GUN OVERHEAT' : `GUN HEAT ${Math.round(gun.heat * 100)}%`,
  ]);
}

const clock = new THREE.Clock();
function frame() {
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  stats.begin(controls.config.showStats);
  controls.poll();
  if (controls.menuButton) {
    controls.menuButton = false;
    if (state.paused) requestFly(true);
    else stopFlying();
  }
  if (state.paused) menu.padNav(performance.now(), dt);
  if (!state.paused && rawDt < 0.25) adaptResolution(rawDt);
  const now = clock.oldTime / 1000; // when this frame's dt was measured
  players.update(dt, now);
  if (!state.paused) step(dt);
  if (room.active) shareFlight(now);
  updateDualSense();
  placeCamera(dt);
  world.update(camera, fm.position);
  graphics.render();
  gun.muzzle(fm, gunPoint).addScaledVector(fm.fwd, 500);
  if (state.cameraMode === 'cockpit') updateCockpitScreen();
  hud.draw({
    glass: state.cameraMode === 'cockpit' ? jet.glassPoints() : null,
    dt,
    gunPoint,
    room,
    targetList: room.active ? players.list : lane ? lane.marks : world.noTargets ? [] : targets.list,
    lane: lane && !room.active ? lane.summary() : null,
    hurtAge: fx.hurtAge,
    sites: world.sites,
    gun,
    weapon,
    groundHeight: world.groundHeight,
    bombs: isAttack() ? {
      selected: weapon === 'bombs',
      ammo: bombs.ammo,
      capacity: BOMBS.capacity,
      impact: weapon === 'bombs' && bombs.ammo > 0 && !state.crashed ? bombs.predictImpact(fm, impact) : null,
    } : null,
    score,
    stats: controls.config.showStats ? stats.out : null,
    toast: performance.now() < toast.until ? toast.text : '',
    hitAge: fx.hitAge,
    killAge: fx.killAge,
    killText: killText(),
    fm,
    camera,
    cmd,
    crashed: state.crashed,
    agl: state.agl,
    warnings: state.warnings,
    cameraMode: state.cameraMode,
    aimDir: controls.config.mouse === 'aim' ? aim.dir : null,
    presetName: controls.presetName(),
    keyNames: { fire: controls.actionLabel('fire'), camera: controls.actionLabel('camera'), respawn: controls.actionLabel('respawn'), menu: controls.menuLabel() },
  });
  stats.end(rawDt);
  controls.endFrame();
  requestAnimationFrame(frame);
}

setJetType(controls.config.jetType);
jet.setSkin(controls.config.skin);
jet.setAttackSkin(controls.config.attackSkin);
respawn();
state.agl = fm.position.y - Math.max(world.groundHeight(fm.position.x, fm.position.z), 0);
menu.show(true);
frame();
