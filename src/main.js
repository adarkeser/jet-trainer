import * as THREE from 'three';
import { createWorld, WORLD } from './world.js';
import { createGorgeWorld } from './gorge.js';
import { createCanyonWorld } from './canyon.js';
import { Trail } from './trail.js';
import { Impact } from './impact.js';
import { setPainter } from './paintshop.js';
import { ROSTER, SECTIONS, TYPES } from './roster.js';
import { Jet, COCKPIT_LAYER, COCKPIT_VIEW_LAYER, EYE, loadJet, plainJet } from './jet.js';
import { FlightModel, aimInputs, TUNING, applyJetType } from './flight.js';
import { HeliPhysicsModel, PHYSICS_CRAFTS } from './heli-physics.js';
import { Helicopter } from './helicopter.js';
import { Skill } from './skills.js';
import { Rockets, ROCKETS } from './rockets.js';
import { Missiles, MISSILE, CARRIERS, AIM } from './missiles.js';
import { MissileFx } from './missile-fx.js';
import { Explosion } from './explosion.js';
import { Bombs, bombGeometry, bombMaterial, BOMBS } from './bombs.js';
import { Controls, STORAGE_KEY, pictureGap } from './controls.js';
import { Hud } from './hud.js';
import { createMenu, isFullscreen, setFullscreen } from './menu.js';
import { createGraphics } from './graphics.js';
import { createTuner } from './tuner.js';
import { createFreeCamera } from './free-camera.js';
import { Room, GUNNER } from './room.js';
import { Gunner } from './gunner.js';
import { BotPilot } from './bot-pilot.js';
import { Players } from './players.js';
import { Targets } from './targets.js';
import { Bandits } from './bandits.js';
import { EnemyHelis } from './enemy-helis.js';
import { Lane } from './match-view.js';
import { DuelGame } from './duel-view.js';
import { GuardView } from './duel-guards.js';
import { Gun, GUN, GUN_OFFSET } from './weapons.js';
import { Sfx } from './audio.js';
import { Stats } from './stats.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const canvas = document.getElementById('scene');
const controls = new Controls();
const query = new URLSearchParams(location.search);
const mapAsked = query.get('map') === 'parkour' ? 'gorge' : query.get('map'); // old links to the first parkour
// ?gunner: a bot flies and we are its gunner, alone. It needs the city.
const mapId = query.has('gunner') ? 'island' : ['island', 'lane', 'gorge', 'canyon', 'duel'].includes(mapAsked) ? mapAsked : controls.config.map || 'island';
// Log depth keeps far surfaces apart. Without it the water flickers over the ground under it.
// But then the graphics card must work out every pixel, also those behind something nearer. The giant
// map has no sea and a lot in front of each other, so without it a frame costs half.
// ?depth=plain and ?depth=log pick one, to compare them on the stats overlay (P).
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: query.has('depth') ? query.get('depth') !== 'plain' : mapId !== 'canyon' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(Math.max(1, innerWidth), Math.max(1, innerHeight), false);
renderer.info.autoReset = false; // the stats overlay counts every pass of a frame
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
setPainter(renderer);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, Math.max(1, innerWidth) / Math.max(1, innerHeight), 0.5, 40000);
const world = await (mapId === 'gorge' ? createGorgeWorld : mapId === 'canyon' ? createCanyonWorld : createWorld)(scene, renderer, { duel: mapId === 'duel' });
// The duel is for scouts. Whatever else was picked waits in the hangar.
const onlyScouts = () => { if (mapId === 'duel' && controls.config.jetType !== 'scout') controls.setAircraft('scout'); };
onlyScouts();
const trail = world.tight ? new Trail(world) : null; // where a crash puts you back
// What the hangar picked: the aircraft's name in roster.js and its paint.
const flownCraft = () => controls.config.crafts[controls.config.jetType];
const flownSkin = () => controls.config[SECTIONS[controls.config.jetType].paint];
// The enemy jets are copies of the stealth jet, so it always loads. jets: the models we have so far.
const jets = {};
await Promise.all([...new Set(['stealth', flownCraft()])].filter((id) => ['fighter', 'attack'].includes(ROSTER[id].type))
  .map(async (id) => { jets[id] = await loadJet(id); }));
const jet = new Jet(scene, jets.stealth ??= plainJet('fighter'));
const explosion = new Explosion(scene);
const impacts = new Impact(world); // touching the ground, walls and other machines
const knocks = [0, 1, 2].map(() => new Explosion(scene)); // the small bursts where we touched
let nextKnock = 0;
const jetFm = new FlightModel();
const heliFm = new HeliPhysicsModel();
const skill = new Skill(); // what the aircraft we fly can do on X, if anything
const helis = {}; // the ones flown so far, by their name in roster.js
let fm = jetFm; // how we fly: the jet's model or the helicopter's
let craft = jet; // what is on screen
const gunner = new Gunner(); // takes the place of both while we sit in a friend's helicopter
const seated = () => fm === gunner;
const hud = new Hud(document.getElementById('hud'));
const range = new THREE.Group();
scene.add(range);
// The lane game brings its own vehicles and jets. Everywhere else they are for practice.
const lane = mapId === 'lane' ? new Lane(range, world, jet, controls.config.enemies) : null;
const duel = mapId === 'duel' ? new DuelGame(scene, world, controls.config.enemies) : null;
const targets = lane || new Targets(range, world, controls.config.units);
const bandits = lane ? null : new Bandits(range, world, targets, jet, controls.config.enemies);
const enemyHelis = !lane && !world.noTargets && world.skyline ? new EnemyHelis(range, world, targets) : null; // only where there is a city
const botPilot = query.has('gunner') && enemyHelis ? new BotPilot(scene, enemyHelis) : null;
const withBot = () => !!botPilot && !room.active;
if (world.noTargets) range.visible = false;
const gun = new Gun(scene, world);
const bombs = new Bombs(scene, world, targets);
const rockets = new Rockets(scene, world, targets);
const missiles = new Missiles(world, new MissileFx(scene)); // and everybody's flares
missiles.guards = world.guards ?? null;
const guardView = world.guards && new GuardView(scene, world.guards.sites);
jet.mountBombs(bombGeometry(), bombMaterial);
const impact = new THREE.Vector3();
// What our weapons can hit: the other pilots online, nothing in the gorge, else the range.
const NOTHING = { list: [], hitTest: () => null, damage: () => false };
const prey = () => (duel ? duel : room.active ? players : world.noTargets ? NOTHING : targets);
// Bombs and rockets can also break the lock in the gorge. Bullets only scratch it.
const blastPrey = () => (world.lock && !room.active ? world.lock : prey());
let weapon = 'gun'; // 'gun', 'bombs', 'rockets' or 'missiles', see loadout
const isAttack = () => controls.config.jetType === 'attack';
// The helicopter we fly (see helicopterSpec), or undefined in a jet.
const heliSpec = () => (fm.isHeli ? craft.spec : undefined);

// The stealth jet drops its rockets from the bay under the body, left and right in turn.
const JET_ROCKETS = { pod: new THREE.Vector3(1.1, -1.1, -1.5), count: 2 };
// Which weapons an aircraft has: 1 picks the first, 2 the second, 3 the third. The gorge has a lock only a
// rocket opens, so the attack jet carries some there too.
function loadout() {
  if (seated()) return ['gun'];
  if (heliSpec()) return heliSpec().crewed ? ['rockets'] : CARRIERS.includes(flownCraft()) ? ['gun', 'rockets', 'missiles'] : ['gun', 'rockets'];
  if (CARRIERS.includes(flownCraft())) return world.run ? ['gun', 'rockets', 'missiles'] : ['gun', 'missiles'];
  if (!isAttack()) return ['gun', 'rockets'];
  return world.run ? ['gun', 'bombs', 'rockets'] : ['gun', 'bombs'];
}

// Flying another aircraft changes the handling, look and weapons. Its files are only fetched now.
function takeCraft() {
  const { jetType: type } = controls.config;
  const id = flownCraft();
  craft.hide();
  gun.unseen = 0;
  gun.aboard = false;
  botPilot?.hide();
  if (room.seat !== null || withBot()) {
    fm = craft = gunner;
    weapon = 'gun';
    gunner.sit();
    skill.set(null);
    if (withBot()) {
      botPilot.start(controls.config.crafts.heli, controls.config[SECTIONS.heli.paint]);
      gunner.follow(botPilot, gun);
    }
    return;
  }
  skill.set(id);
  const failed = () => {
    toast.text = `${ROSTER[id].name} could not be loaded. Check the connection and reload the page.`;
    toast.until = performance.now() + 8000;
  };
  if (type === 'heli' || type === 'scout') {
    fm = heliFm;
    craft = helis[id] ??= new Helicopter(scene, id);
    craft.setSkin(flownSkin());
    const { spec } = craft;
    weapon = spec.first;
    gun.setSpec(spec.gun, spec.muzzle);
    heliFm.setType(type, spec, id);
    rockets.setPods(spec.pod, spec.rockets, spec.rocket);
    missiles.offset.copy(spec.pod);
    craft.load().then((ok) => ok || failed()); // it can already fly while they arrive
    return;
  }
  fm = jetFm;
  craft = jet;
  weapon = 'gun';
  gun.setSpec(GUN, GUN_OFFSET);
  rockets.setPods(JET_ROCKETS.pod, JET_ROCKETS.count);
  missiles.offset.copy(JET_ROCKETS.pod);
  applyJetType(type, id);
  const show = (model) => {
    jet.setModel(type, model);
    jet.setSkin(flownSkin());
  };
  if (jets[id]) {
    show(jets[id]);
    return;
  }
  if (jet.type !== type) show(type === 'fighter' ? jet.stock : plainJet(type)); // until the files are here
  loadJet(id).then((model) => {
    if (!model) return failed();
    jets[id] = model;
    if (flownCraft() === id) show(model); // or another one was picked meanwhile
  });
}

const sfx = new Sfx();
const stats = new Stats(renderer);
const soloScore = { shots: 0, hits: 0, kills: 0 };
let score = soloScore;
const fx = { hitAge: 9, killAge: 9, hurtAge: 9, killed: {} };
const KILL_NAMES = { jet: 'enemy jet', heli: 'enemy helicopter', air: 'drone', tank: 'tank', aa: 'AA gun', cannon: 'field gun', soldier: 'soldier', lock: 'lock' };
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
const view = { eye: camera.position, up: new THREE.Vector3() }; // for the missiles' sight
const _before = new THREE.Vector3(); // where we were a frame ago

// Spawn about 1.6 km from the town, where the tanks and AA are, flying toward it.
// The gorge has its own start.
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
// Helicopters start low: 1.1 km from the town, or just behind our first guns in the lane game.
const HELI_SPAWN = new THREE.Vector3();
let heliHeading = spawnHeading;
if (lane) {
  const s = lane.spawn(true);
  HELI_SPAWN.copy(s.position);
  heliHeading = s.heading;
} else if (world.spawn) HELI_SPAWN.copy(SPAWN);
else {
  const town = world.town ? new THREE.Vector3(world.town.x, 0, world.town.y) : new THREE.Vector3();
  HELI_SPAWN.copy(SPAWN).sub(town).setY(0).setLength(1100).add(town);
  HELI_SPAWN.y = Math.max(world.groundHeight(HELI_SPAWN.x, HELI_SPAWN.z), 0) + 120;
}
const OUT_OF_BOUNDS_TIME = 10;

let gunnerSight = true; // through the gun's camera, or from behind the helicopter
let firedAt = -Infinity; // ms, when our gun last fired as a gunner
const state = { flyMode: null, paused: true, cameraMode: 'chase', crashed: false, oob: 0, agl: 0, warnings: [], health: 100, unhurt: 0, shot: false, shake: 0 };
const aim = { yaw: 0, pitch: 0, dir: new THREE.Vector3(0, 0, -1) };
const auto = { pitch: 0, roll: 0, yaw: 0 };
const cmd = { pitch: 0, roll: 0, yaw: 0, throttle: 0, collective: 0, boost: false };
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
// The outside camera leans back a little when a helicopter speeds up, climbs or drops, so the push
// shows on screen. In steady flight it sits still.
// It must start and stop softly: a quick lean looks like the helicopter jumping when W is pressed.
const HELI_LEAN = { max: 0.08, full: 60, rate: 4 }; // at most this share of the camera distance, near it from this push (m/s2), how fast (1/s)
const HELI_WIDE = { kmh: 420, chase: 14, cockpit: 10, dash: 10 }; // the view opens by this many degrees at this speed, and by the last one in a dash
const lean = { ready: false, by: new THREE.Vector3(), speed: new THREE.Vector3(), last: new THREE.Vector3() };
const HELI_TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.07);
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
  if (duel) {
    const from = duel.start();
    fm.reset(from.position, from.heading);
    fm.position.y -= fm.wheelHeight(groundUnder);
  } else if (room.active) {
    const angle = room.id * 2 * Math.PI / 3;
    const start = new THREE.Vector3(0, 900, 1300).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    const ground = Math.max(world.groundHeight(start.x, start.z), 0);
    start.y = fm.isHeli ? ground + 150 : Math.max(start.y, ground + 400);
    fm.reset(start, angle);
  } else if (world.run) {
    const from = world.run.spawn();
    fm.reset(from.position, from.heading);
    if (toast.until < performance.now()) runTip();
  } else if (trail && state.crashed) {
    const from = trail.back() || world.spawn;
    fm.reset(from.position, from.heading);
  } else if (fm.isHeli) fm.reset(HELI_SPAWN, heliHeading);
  else fm.reset(SPAWN, spawnHeading);
  skill.reset();
  craft.reset(fm);
  explosion.stop();
  gun.clear();
  bombs.reset();
  rockets.reset();
  missiles.reset();
  impacts.reset();
  scraped = 0;
  state.shake = 0;
  state.health = 100;
  state.crashed = false;
  state.oob = 0;
  cmd.pitch = cmd.roll = cmd.yaw = cmd.throttle = cmd.collective = 0;
  cmd.boost = false;
  lean.ready = false;
  look.yaw = look.pitch = 0;
  syncAimToJet();
  chaseShift.set(0, 0);
  chaseYaw = aim.yaw;
  chasePitch = aim.pitch;
  camQuat.copy(fm.quaternion);
  placeCamera(1);
}

// Moving parts of a map: the gate in the gorge.
function worldEvents(events) {
  for (const e of events || []) {
    sfx.boom(e.loud, e.at.distanceTo(fm.position));
    controls.buzz(e.loud * 0.6, e.loud * 0.5, 200);
  }
}

// The gorge run (src/run.js). A miss puts you back at once, a crash after a second.
const RUN_CRASH_WAIT = 1.1;
let crashAge = 0;
// What the next opening needs, shown when you get to it.
function runTip() {
  const tip = world.run.gate?.tip;
  if (!tip) return;
  toast.text = weapon === 'rockets' ? tip : `${tip} ${controls.actionLabel('nextWeapon')} picks rockets.`;
  toast.until = performance.now() + 4000;
}
function followRun() {
  const event = world.run.update(fm.position);
  if (event === 'missed') {
    toast.text = world.run.gate.miss;
    toast.until = performance.now() + 2200;
    respawn();
  } else if (event === 'through') {
    runTip();
  } else if (event === 'done') {
    toast.text = `That is all of it so far. ${controls.actionLabel('respawn')} to fly it again.`;
    toast.until = performance.now() + 8000;
  }
}

function crash(shot = false) {
  state.crashed = true;
  state.shot = shot;
  crashAge = 0;
  lane?.lost(shot);
  duel?.lost();
  controls.buzz(1, 1, 700);
  const ground = Math.max(world.groundHeight(fm.position.x, fm.position.z, fm.position.y), 0);
  explosion.start(fm.position, 1, fm.position.y - ground < 8 ? ground : null);
  craft.hide();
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
      sfx.boom(0.9, e.pos.distanceTo(fm.position));
    }
  }
}

// What happened in the duel this frame.
function duelEvents(events) {
  let gun = null;
  for (const e of events) {
    if (e.type === 'round') respawn();
    else if (e.type === 'dead') {
      if (!state.crashed) crash(true);
    } else if (e.type === 'hurt') {
      if (fx.hurtAge > 0.1) sfx.hurt();
      fx.hurtAge = 0;
      controls.buzz(0.5, 0.7, 120);
    } else if (e.type === 'flak') sfx.cannon(e.distance);
    else if (e.type === 'boom') sfx.boom(e.size ?? 0.9, e.distance);
    else if (e.type === 'launch') sfx.rocket(e.loud);
    else if (e.type === 'fire') gun = e.distance;
    else if (e.type === 'repaired') controls.buzz(0.3, 0.3, 200);
  }
  sfx.foeGun(gun);
}

// How close the ground or a wall is, 0 to 1, for the sound of rushing past it.
function closeness() {
  const ground = 1 - state.agl / 90;
  const wall = [12, 22, 36].findIndex((r) => world.insideBuilding(fm.position, r));
  return clamp(Math.max(ground, wall < 0 ? 0 : 1 - wall * 0.3), 0, 1);
}

// The ground below us. In a tunnel that is not the mountain above, so the height goes along.
const groundUnder = (x, z) => world.groundHeight(x, z, fm.position.y);

// We touched something and impact.js already threw us around. This is what it costs, and what you see,
// hear and feel of it. The argument is its report.
let knockAt = 0; // when the last burst was drawn
let scraped = 0; // health the lane game has not heard of yet
function knock({ damage, into }) {
  const strength = clamp(damage / 45 + into / 60, 0, 1);
  state.shake = Math.max(state.shake, strength);
  if (damage > 0) {
    state.unhurt = 0;
    if (damage > 1 || fx.hurtAge > 0.25) fx.hurtAge = 0;
  }
  const now = performance.now();
  if (now - knockAt > (strength > 0.12 ? 90 : 150 + Math.random() * 120) && (damage > 0 || into > 5)) {
    knockAt = now;
    const { at } = impacts;
    const ground = groundUnder(at.x, at.z);
    knocks[nextKnock++ % knocks.length].start(at, 0.06 + 0.2 * strength, Math.abs(at.y - ground) < 3 ? Math.max(ground, 0) : null);
    sfx.knock(strength);
    controls.buzz(0.25 + 0.75 * strength, 0.3 + 0.5 * strength, 90 + 200 * strength);
  }
  if (!damage) return;
  if (lane && !room.active) {
    // There the match keeps our health.
    const { match } = lane;
    const { player } = match;
    scraped += damage;
    if (player.health <= scraped) crash();
    else if (scraped >= 2) {
      match.damage(player, scraped * (player.armor || 1));
      scraped = 0;
    }
    return;
  }
  if (duel) {
    if (duel.knock(damage)) crash();
    return;
  }
  // Online this counts only our own knocks. The room keeps count of the shots.
  state.health -= damage;
  if (state.health <= 0) crash();
}

// Flying into a drone, a tank or another aircraft. Soldiers are too small to hurt us much.
function ramTargets() {
  const size = heliSpec() ? fm.size : 6;
  const t = targets.list.find((x) => x.alive && x.pos.distanceToSquared(fm.position) < (size + x.radius) ** 2);
  if (!t) return;
  const touch = impacts.bump(fm, t, size + t.radius, ['air', 'jet', 'heli'].includes(t.kind));
  if (t.kind === 'soldier') touch.damage = Math.min(touch.damage, 2);
  if (touch.into > 1 && targets.damage(t, touch.into * 8)) {
    score.kills++;
    noteKills([t.kind]);
    sfx.kills([t.kind]);
    sfx.boom(t.kind === 'soldier' ? 0.3 : 1);
  }
  knock(touch);
}

function pullUpWarning() {
  for (let t = 1; t <= 4; t++) {
    _v.copy(fm.position).addScaledVector(fm.velDir, fm.speed * t);
    if (_v.y < Math.max(world.groundHeight(_v.x, _v.z), 0) + 15 || world.insideBuilding(_v, 12)) return true;
  }
  return false;
}

// An enemy jet's missile hit us, in solo play. Health comes back, but slowly: on medium and hard a second
// hit soon after the first shoots us down.
const MEND = { after: 8, rate: 3 }; // s without a hit, then health per second
function missileHit(amount) {
  if (duel) { // the duel keeps our health, and its sites fire online too
    fx.hurtAge = 0;
    sfx.hurt();
    controls.buzz(1, 0.8, 300);
    if (duel.knock(amount) && !state.crashed) crash(true);
    return;
  }
  state.health -= amount;
  state.unhurt = 0;
  fx.hurtAge = 0;
  sfx.hurt();
  controls.buzz(1, 0.8, 300);
  if (state.health <= 0 && !state.crashed) crash(true);
}

// Fires, and moves every round, bomb and rocket. Comes after the aircraft has moved: fired before that,
// a shot is drawn one frame behind the nose, which shows in every turn.
function useWeapons(dt, trigger) {
  const heli = heliSpec();
  const shot = gun.update(dt, fm, trigger && weapon === 'gun', prey());
  const bombRun = bombs.update(dt, fm, trigger && weapon === 'bombs');
  jet.setBombCount(bombs.ammo);
  score.kills += bombRun.kills;
  noteKills(bombRun.killed);
  if (bombRun.kills) sfx.kills(bombRun.killed);
  if (bombRun.drops) sfx.drop();
  if (bombRun.booms) {
    sfx.boom(1, bombRun.at.distanceTo(fm.position));
    controls.buzz(0.6, 0.45, 260);
  }
  const salvo = rockets.update(dt, fm, trigger && weapon === 'rockets');
  score.shots += salvo.shots;
  score.hits += salvo.hits;
  score.kills += salvo.kills;
  if (salvo.hits) fx.hitAge = 0;
  noteKills(salvo.killed);
  if (salvo.kills) sfx.kills(salvo.killed);
  if (duel) duel.fired += salvo.shots;
  if (salvo.shots) {
    sfx.rocket(rockets.kind.loud);
    controls.buzz(0.3, 0.45, 110);
  }
  if (salvo.booms) {
    sfx.boom(rockets.kind.boom, salvo.at.distanceTo(fm.position));
    controls.buzz(0.25, 0.2, 140);
  }
  view.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  const chase = missiles.update(dt, fm, {
    view,
    prey: prey(), alive: !state.crashed, selected: weapon === 'missiles', trigger: trigger && weapon === 'missiles', skill: controls.config.enemies,
    foes: bandits && !room.active && !world.noTargets && !heli ? bandits.flock.map((b) => b.target) : [], // they leave helicopters alone
  });
  score.shots += chase.shots;
  score.hits += chase.hits;
  score.kills += chase.kills;
  if (chase.hits) fx.hitAge = 0;
  noteKills(chase.killed);
  if (chase.kills) sfx.kills(chase.killed);
  if (chase.shots) {
    sfx.missile(heli ? 0 : MISSILE.drop);
    controls.buzz(0.4, 0.6, 180);
  }
  if (chase.booms) sfx.boom(0.8, chase.at.distanceTo(fm.position));
  if (chase.hurt) missileHit(chase.hurt);
  sfx.seeker({ lock: missiles.progress, locked: missiles.locked, watched: state.crashed ? 0 : missiles.watched, threat: state.crashed ? null : missiles.threat });
  score.shots += shot.shots;
  score.hits += shot.hits;
  score.kills += shot.kills;
  if (shot.hits) fx.hitAge = 0;
  noteKills(shot.killed);
  if (shot.hits) sfx.hit(shot.struck, shot.killed, shot.at?.distanceTo(fm.position));
  // Controller rumble: gun chatter, hits, kills and the afterburner.
  if (shot.shots) controls.buzz(0.08, 0.35, 70);
  if (shot.hits) controls.buzz(0.3, 0.5, 90);
  if (shot.kills) controls.buzz(0.75, 0.6, 250);
}

// The helicopter we sit in as a gunner, a friend's or the bot's.
const gunnerRide = () => (withBot() ? botPilot : players.ride(room.seat));

// One frame in the gunner's seat: the sight, the gun, and what the others have in the air.
function gunnerStep(dt, realDt) {
  const inp = controls.sample(dt, realDt);
  if (controls.tapped('stats')) {
    controls.config.showStats = !controls.config.showStats;
    controls.save();
  }
  if (controls.tapped('camera')) gunnerSight = !gunnerSight;
  look.zoom = inp.zoom;
  explosion.update(dt);
  fx.hitAge += dt;
  fx.killAge += dt;
  fx.hurtAge += dt;
  state.warnings.length = 0;
  for (const k of knocks) k.update(dt);
  if (withBot()) {
    targets.update(dt, gunner.position);
    bandits.update(dt, null);
    enemyHelis.update(dt, fm);
    botPilot.update(dt);
  }
  gunner.follow(gunnerRide(), gun);
  gunner.aim(dt, inp, controls.config);
  if (withBot()) botPilot.turnGun(gunner.mount.yaw, gunner.mount.pitch);
  state.agl = gunner.position.y - Math.max(groundUnder(gunner.position.x, gunner.position.z), 0);
  if (!gunner.spec) return; // our pilot has not flown yet
  gun.aboard = gunnerSight;
  gun.unseen = !gunnerSight ? 0 : inp.zoom ? 45 : 20;
  const shot = gun.update(dt, gunner.mount, gunner.riding && controls.held('fire'), prey());
  if (gun.firing) firedAt = performance.now();
  missiles.update(dt, fm, { prey: prey(), alive: false, selected: false, trigger: false, skill: controls.config.enemies });
  score.shots += shot.shots;
  score.hits += shot.hits;
  score.kills += shot.kills;
  noteKills(shot.killed);
  if (shot.shots) {
    sfx.cannon();
    controls.buzz(0.12, 0.4, 70);
  }
  if (shot.hits) {
    fx.hitAge = 0;
    sfx.hit(shot.struck, shot.killed, shot.at?.distanceTo(gunner.position));
    controls.buzz(0.3, 0.5, 90);
  }
  if (shot.kills) controls.buzz(0.75, 0.6, 250);
  sfx.fly(dt, { fm, gun, camera, alive: gunner.riding, heavy: false, heli: { small: false }, cockpit: gunnerSight, near: 0, jets: withBot() ? targets.list.filter((t) => t.kind === 'jet') : [] });
  sfx.seeker({ lock: 0, locked: false, watched: 0, threat: null });
}

function step(dt, realDt) {
  if (seated()) {
    gunnerStep(dt, realDt);
    return;
  }
  controls.mouseSwipe = fm.physics?.mouse || 0;
  const inp = controls.sample(dt, realDt);
  if (controls.tapped('stats')) {
    controls.config.showStats = !controls.config.showStats;
    controls.save();
  }
  if (controls.tapped('camera')) state.cameraMode = state.cameraMode === 'chase' ? 'cockpit' : 'chase';
  const inLane = lane && !room.active;
  if (controls.tapped('respawn') && !(inLane && state.crashed && lane.wait > 0 && !lane.over)) {
    if (inLane && lane.over) lane.restart();
    if (duel) {
      // A round ends for both together, so nobody starts it again alone.
      if (duel.over) duel.again();
      else if (duel.duel.phase === 'wait') respawn();
      return;
    }
    if (!state.crashed) world.run?.restart(); // from the very start
    if (!state.crashed) trail?.clear();
    respawn();
    return;
  }
  explosion.update(dt);
  for (const k of knocks) k.update(dt);
  if (inLane) laneEvents(lane.update(dt, state.crashed ? null : fm));
  else if (!room.active && !world.noTargets) {
    targets.update(dt, fm.position);
    bandits.update(dt, state.crashed || fm.isHeli ? null : fm); // they only dogfight with jets
    enemyHelis?.update(dt, state.crashed ? null : fm);
  }
  fx.hitAge += dt;
  fx.killAge += dt;
  fx.hurtAge += dt;
  // 1, 2 and 3 pick a weapon, F takes the next one, and the mouse wheel goes both ways.
  const heli = heliSpec();
  const weapons = loadout();
  if (controls.tapped('weapon1')) weapon = weapons[0];
  if (controls.tapped('weapon2')) weapon = weapons[1] || weapon;
  if (controls.tapped('weapon3')) weapon = weapons[2] || weapon;
  const turn = (controls.tapped('nextWeapon') ? 1 : 0) + controls.scroll;
  if (turn) weapon = weapons[(((weapons.indexOf(weapon) + turn) % weapons.length) + weapons.length) % weapons.length];
  const held = !!duel?.holding; // on the pad until the round starts
  const trigger = !state.crashed && !held && controls.held('fire');
  if (state.crashed) useWeapons(dt, false); // what is already in the air flies on
  if (fm.boost && !state.crashed) controls.buzz(0.12, 0, 80);
  sfx.fly(dt, {
    fm,
    gun,
    camera,
    alive: !state.crashed,
    heavy: isAttack(),
    heli: heli && { small: gun.spec.twin },
    cockpit: state.cameraMode === 'cockpit',
    near: closeness(),
    jets: duel ? duel.list.filter((t) => t.kind === 'heli') : room.active ? players.list : (lane ? lane.marks : world.noTargets ? [] : targets.list).filter((t) => t.kind === 'jet'),
  });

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
  if (state.crashed) {
    crashAge += dt;
    if ((world.run || trail) && !room.active && crashAge > RUN_CRASH_WAIT) respawn();
    return;
  }

  const c = controls.config;
  if (c.mouse === 'aim' && !heli) {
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
  cmd.collective = inp.collective;
  cmd.boost = inp.boost && !heli;
  if (held) cmd.pitch = cmd.roll = cmd.yaw = cmd.throttle = cmd.collective = 0;

  if (controls.tapped('skill') && skill.use(fm)) {
    sfx.dash();
    controls.buzz(0.7, 0.8, 260);
  }
  if (controls.tapped('flares') && missiles.drop()) {
    sfx.flares();
    controls.buzz(0.2, 0.5, 300);
  }
  fm.shove = skill.update(dt);
  craft.effort = skill.power;
  _before.copy(fm.position);
  fm.update(dt, cmd);
  if (fm.dry) controls.padLatch.afterburner = false; // tap again once some is back
  const touch = impacts.update(dt, fm, _before);
  if (heli) fm.touchGround(dt, groundUnder);
  craft.sync(fm, cmd, dt);
  useWeapons(dt, trigger);
  if (state.crashed) return; // shot down
  state.unhurt += dt;
  if (!duel && state.unhurt > MEND.after) state.health = Math.min(100, state.health + MEND.rate * dt);

  const ground = Math.max(groundUnder(fm.position.x, fm.position.z), 0);
  state.agl = heli ? fm.wheelHeight(groundUnder) : fm.position.y - ground;
  if (touch) knock(touch);
  if (!state.crashed && !room.active && !world.noTargets) ramTargets();
  if (state.crashed) return;
  if (world.run && !room.active) followRun();
  trail?.note(dt, fm);

  const edge = world.bounds;
  const outside = edge ? fm.position.x < edge.x0 || fm.position.x > edge.x1 || fm.position.z < edge.z0 || fm.position.z > edge.z1
    : Math.max(Math.abs(fm.position.x), Math.abs(fm.position.z)) > WORLD.bound;
  state.oob = outside ? state.oob + dt : 0;
  if (state.oob > OUT_OF_BOUNDS_TIME) {
    crash();
    return;
  }

  const w = state.warnings;
  w.length = 0;
  const { threat } = missiles;
  if (threat !== null) w.push([`Incoming  ${Math.round(threat / 10) * 10} m`, 'danger']);
  else if (missiles.watched) w.push(missiles.watched > 1 ? ['Locked', 'danger'] : ['Locking', 'warn']);
  if (!heli && !world.run && !world.tight && pullUpWarning()) w.push(['Pull up', 'danger']);
  if (fm.lift < 0.9) w.push(['Stall', 'danger']);
  if (fm.position.y > (heli ? fm.tuning : TUNING).ceiling) w.push(['Altitude ceiling', 'warn']);
  if (missiles.tooHigh) w.push(['Too high. Fly lower', 'warn']);
  if (state.oob > 0) w.push([`Return to the combat area  ${Math.ceil(OUT_OF_BOUNDS_TIME - state.oob)}`, 'warn']);
}

// The cockpit camera hides the pilot, seat and canopy so they don't block the view.
// They still cast shadows, and the chase camera still shows them.
world.sun.shadow.camera.layers.enable(COCKPIT_LAYER);

// The camera for a helicopter. Outside it follows heading and pitch but keeps the horizon level,
// so a roll shows as the helicopter turning over and swinging, not as the world spinning.
function placeHeliCamera(dt) {
  const { eye, chase } = heliSpec();
  const cockpit = state.cameraMode === 'cockpit';
  camera.near = cockpit ? 0.2 : 1.5;
  const wide = cockpit ? 78 : 70;
  const fov = (wide + clamp(fm.kmh / HELI_WIDE.kmh, 0, 1) * HELI_WIDE[state.cameraMode] + skill.power * HELI_WIDE.dash) / (look.zoom ? 1.8 : 1);
  camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * (look.zoom ? 12 : 4)));
  camera.updateProjectionMatrix();

  if (cockpit) {
    camQuat.copy(fm.quaternion);
    chaseYaw = Math.atan2(-fm.fwd.x, -fm.fwd.z);
    chasePitch = Math.asin(clamp(fm.fwd.y, -1, 1));
    camera.position.copy(eye).applyQuaternion(fm.quaternion).add(fm.position);
    camera.quaternion.copy(camQuat).multiply(lookQuat);
    return;
  }
  if (!lean.ready) {
    lean.ready = true;
    lean.by.set(0, 0, 0);
    lean.speed.set(0, 0, 0);
    lean.last.copy(fm.vel);
  }
  if (dt > 0) { // zero while paused
    _v.copy(lean.last).sub(fm.vel).divideScalar(dt);
    lean.last.copy(fm.vel);
    _v.setLength(HELI_LEAN.max * chase.z * Math.tanh(_v.length() / HELI_LEAN.full));
    // A soft spring toward it, so the camera has no sudden start either.
    _v.sub(lean.by).multiplyScalar(HELI_LEAN.rate ** 2).addScaledVector(lean.speed, -2 * HELI_LEAN.rate);
    lean.speed.addScaledVector(_v, dt);
    lean.by.addScaledVector(lean.speed, dt);
  }
  // Thrown round by a knock, the camera follows slowly, so you see the helicopter spin and not the world.
  swingChase(fm.fwd, 1 - Math.exp(-dt * 14 * (1 - 0.8 * fm.daze)), dt, false);
  camQuat.setFromEuler(euler.set(chasePitch, chaseYaw, 0));
  camera.quaternion.copy(camQuat).multiply(lookQuat);
  camera.position.copy(chase).applyQuaternion(camera.quaternion).add(fm.position).add(lean.by);
  world.keepInside?.(camera.position);
  camera.quaternion.multiply(HELI_TILT);
}

// Turns the outside camera toward a direction. Near straight up or down the heading means nothing,
// so there it waits, unless always is set.
function swingChase(dir, follow, dt, always) {
  const horizontal = Math.hypot(dir.x, dir.z);
  const yaw = Math.atan2(-dir.x, -dir.z);
  const pitch = Math.atan2(dir.y, horizontal);
  const delta = yaw - chaseYaw;
  const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
  const weight = always ? 1 : THREE.MathUtils.smoothstep(horizontal, 0.015, 0.12);
  chaseYaw += clamp(turn * follow, -10 * dt, 10 * dt) * weight;
  chasePitch += (pitch - chasePitch) * follow;
}

// A knock shakes the camera, from outside and in the cockpit.
function shakeCamera(dt) {
  state.shake *= Math.exp(-dt * 5);
  if (state.shake < 0.01 || state.crashed) return;
  const t = performance.now() / 1000;
  const far = state.shake * (state.cameraMode === 'cockpit' ? 0.012 : 0.02);
  camera.rotateX(Math.sin(t * 71) * far);
  camera.rotateY(Math.sin(t * 57 + 2) * far);
  camera.rotateZ(Math.sin(t * 43 + 4) * far);
}

function placeCamera(dt) {
  // Chase view shows the pilot and canopy; cockpit view shows the panel and HUD glass instead.
  camera.layers.set(0);
  camera.layers.enable(state.cameraMode === 'cockpit' ? COCKPIT_VIEW_LAYER : COCKPIT_LAYER);
  const aimMode = controls.config.mouse === 'aim';
  if (seated()) {
    camera.layers.set(0);
    camera.layers.enable(COCKPIT_LAYER);
    const sight = gunnerSight && !state.paused;
    const ride = gunnerRide();
    if (ride && gunner.riding) ride.mesh.visible = !sight; // the camera is on its gun
    gunner.placeCamera(camera, { sight, zoom: look.zoom && !state.paused, dt, ground: groundUnder });
    return;
  }
  if (state.crashed) {
    camera.lookAt(explosion.group.position);
    return;
  }
  lookQuat.setFromEuler(lookEuler.set(look.pitch, look.yaw, 0));
  if (fm.isHeli) {
    placeHeliCamera(dt);
    return;
  }
  if (aimMode) targetQuat.setFromEuler(euler.set(aim.pitch, aim.yaw, 0));
  else targetQuat.copy(fm.quaternion);

  const cockpit = state.cameraMode === 'cockpit';
  camera.near = cockpit ? 0.25 : 1.5;
  const base = cockpit ? 78 : 63;
  const speedRange = TUNING.burnerKmh - TUNING.cruiseKmh;
  let fov = base + clamp((fm.kmh - TUNING.cruiseKmh) / speedRange, -0.5, 1.7) * 7;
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
    const slide = THREE.MathUtils.smoothstep(Math.max(fm.drift, fm.daze), 0, 0.35); // a slide, or a knock
    chaseDir.copy(aimMode ? aim.dir : fm.fwd).lerp(fm.velDir, slide).normalize();
    swingChase(chaseDir, 1 - Math.exp(-dt * (aimMode ? 10.5 : 13)), dt, aimMode && !slide);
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
    world.keepInside?.(camera.position);
    // Converge the elevated view on the forward centerline in the middle distance.
    camera.rotateX(Math.max(-pitchLimit - elevation, -Math.atan2(CHASE_HEIGHT, 520 + distance)));
  }
  camera.updateProjectionMatrix();
}

// Flying runs with the mouse locked, or unlocked when only a controller is used
// (a gamepad button cannot request pointer lock, browsers want a click for that).
const graphics = createGraphics({ renderer, scene, camera, world });
graphics.setQuality(controls.config.quality);

const room = new Room(() => {
  score = room.active ? { shots: 0, hits: 0, kills: 0 } : soloScore;
  fx.hitAge = fx.killAge = 9;
  range.visible = !room.active && !world.noTargets;
  bombs.targets = rockets.targets = blastPrey();
  missiles.clear();
  duel?.reset();
  if (!room.active && !state.paused) stopFlying();
  if (botPilot) takeCraft(); // the bot only flies while we are alone
  respawn();
}, () => {
  if (!state.crashed) crash();
}, (slot, event) => {
  if (state.paused) return; // nothing flies here now
  const heard = missiles.hear(slot, event, room.id, players.list);
  if (heard === 'flares') sfx.flares(players.list.find((t) => t.slot === slot)?.pos.distanceTo(fm.position));
  if (heard !== 'hit' || state.crashed) return;
  fx.hurtAge = 0;
  sfx.hurt();
  sfx.boom(0.8);
  controls.buzz(1, 0.8, 300);
}, () => {
  // We sat down as a gunner, or have our own aircraft again.
  const was = seated();
  takeCraft();
  respawn();
  menu.refresh();
  if (was && room.active && !state.paused) {
    toast.text = 'The gunner seat is gone. You fly your own aircraft again.';
    toast.until = performance.now() + 5000;
  }
});
const players = new Players(scene, room, world);
duel?.connect(room, players);
missiles.tell = (event) => room.tell(event);

// What the other pilots get about our jet. room.js lists the fields. A hidden tab stops
// flying, so others must not see the jet hang in the air.
function shareFlight(time) {
  if (seated()) {
    // A short burst can fall between two messages, so it counts a little longer.
    room.local = [...gunner.position.toArray(), ...gunner.look().toArray(), GUNNER, Number(!state.paused && !document.hidden),
      room.life, time, 0, 0, 0, Number(performance.now() - firedAt < 60)].map((n) => +n.toFixed(4));
    return;
  }
  _v.copy(fm.velDir).multiplyScalar(fm.speed);
  room.local = [...fm.position.toArray(), ...fm.quaternion.toArray(), TYPES.indexOf(controls.config.jetType),
    Number(!state.paused && !state.crashed && !document.hidden), room.life, time, ..._v.toArray(), duel ? duel.sign(gun.firing) : 0]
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
  isGunner: seated,
  onFly: () => requestFly(false),
  onPadFly: () => requestFly(true),
  onQuality: (mode) => graphics.setQuality(mode),
  onUnits: (level) => { if (!lane) targets.setUnits(level); },
  onEnemies: (level) => {
    (lane || bandits).setLevel(level);
    duel?.bot.setLevel(level);
  },
  onMap: (nextMap) => {
    const u = new URL(location.href);
    u.searchParams.set('map', nextMap);
    u.searchParams.delete('gunner');
    location.href = u.toString();
  },
});

// This tab was the hangar of a game with friends and is a game now. With the old name its hangar would
// close the tab instead of coming back here.
if (window.name === 'hangar') window.name = '';
// The hangar saves its pick in the settings. We hear about it from another tab, or when the browser
// brings this page back as it was left.
function fromHangar() {
  const { jetType, crafts } = controls.config;
  const before = [jetType, crafts[jetType], flownSkin()].join();
  controls.reload();
  onlyScouts();
  if ([controls.config.jetType, flownCraft(), flownSkin()].join() !== before) {
    takeCraft();
    room.setLook(flownCraft(), flownSkin());
    respawn();
  }
  menu.refresh();
}
addEventListener('storage', (e) => { if (e.key === STORAGE_KEY) fromHangar(); });
addEventListener('pageshow', (e) => { if (e.persisted) fromHangar(); });
const LOCK_FAILED = 'The browser did not lock the mouse. Click Fly again in a second.';

function setFlying(mode) {
  state.flyMode = mode;
  controls.locked = mode === 'lock';
  controls.lockKeys(controls.locked);
  controls.reset();
  state.paused = !mode;
  menu.show(!mode);
  sfx.setEnabled(controls.config.sound);
  sfx.setVolume(controls.config.volume);
  if (mode) sfx.start();
  else sfx.pause();
  if (mode) syncAimToJet();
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
  if (live && weapon === 'rockets') right = rockets.reloading ? 'off' : 'gun';
  else if (live && weapon === 'missiles') right = missiles.ammo ? 'bombs' : 'off'; // the same heavy click
  else if (live) right = weapon === 'bombs' ? (bombs.ammo > 0 ? 'bombs' : 'off') : gun.reloading ? 'off' : gun.overheated ? 'overheat' : gun.firing ? 'firing' : 'gun';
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
  const thr = fm.isHeli ? (fm.landed ? 'LANDED' : `VS ${fm.vel.y < 0 ? '-' : '+'}${Math.abs(fm.vel.y).toFixed(1)} M/S`)
    : fm.maneuver ? fm.maneuver.toUpperCase() : fm.boost ? `AFTERBURNER ${Math.ceil(fm.fuel * TUNING.boostSeconds)}S` : fm.throttle > 0 ? 'THROTTLE UP' : fm.throttle < 0 ? 'AIR BRAKE' : 'CRUISE';
  const acc = score.shots ? Math.round((100 * score.hits) / score.shots) : 0;
  craft.setDisplay([
    thr,
    `SPD ${String(Math.round(fm.kmh)).padStart(4)} KMH`,
    `ALT ${String(Math.round(fm.position.y)).padStart(4)} M`,
    `KILLS ${duel ? duel.duel.wins[duel.me] : room.active ? room.pilots[room.id].score : score.kills}  ACC ${acc}%`,
    weapon === 'rockets' ? (rockets.reloading ? `${rockets.kind.short} RELOAD` : `${rockets.kind.short} RKT ${rockets.ammo}/${rockets.capacity}`)
      : weapon === 'missiles' ? `MSL ${missiles.ammo}/${MISSILE.count}${missiles.locked ? ' LOCK' : ''}`
      : weapon === 'bombs' ? `BOMBS ${bombs.ammo}/${BOMBS.capacity}` : gun.overheated ? 'GUN OVERHEAT' : `GUN HEAT ${Math.round(gun.heat * 100)}%`,
  ]);
}

// Behind the menu the picture hardly changes, and drawing it at full speed only heats the computer.
// So there it is drawn twice a second, and faster for a moment after a click, a key or a slider.
// Everything else (the controller, the room with friends) keeps running at full speed.
const MENU_DRAW = { idle: 500, busy: 33, busyFor: 1000 }; // ms
let drawnAt = -Infinity;
let busyUntil = performance.now() + 3000; // the aircraft and effects are still arriving
for (const type of ['input', 'change', 'click', 'keydown']) {
  addEventListener(type, () => { busyUntil = performance.now() + MENU_DRAW.busyFor; }, true);
}
// A new size or another graphics setting empties the canvas, so these draw at once.
// In flight a click is only a shot, and must not get past the limit.
for (const type of ['resize', 'change', 'click']) addEventListener(type, () => { if (type === 'resize' || state.paused) drawnAt = -Infinity; }, true);
function drawNow() {
  const now = performance.now();
  // The 4 ms keep a screen refresh that comes a little early from being skipped.
  // In flight the limit from the menu counts. Only drawing waits for it: the flying itself still
  // moves at the screen's own speed, so it feels and hits the same at any limit.
  const wait = state.paused && !freeCamera ? (now < busyUntil ? MENU_DRAW.busy : MENU_DRAW.idle) : pictureGap(controls.config);
  if (now - drawnAt < wait - 4) return false;
  drawnAt = now;
  return true;
}

const clock = new THREE.Clock();
const time = { speed: 1 }; // 1 is normal, less is slow motion. The Game speed slider in ?tune sets it
let undrawn = 0; // s since the last picture, for the stats
let drawDt = 0; // game time since the last picture, for what moves on screen only
function frame() {
  const rawDt = clock.getDelta();
  const realDt = Math.min(rawDt, 0.05);
  const dt = realDt * (room.active ? 1 : time.speed); // friends online all share one clock
  if (freeCamera) {
    freeCamera.update(realDt);
    if (drawNow()) {
      world.update(camera, camera.position);
      graphics.render();
    }
    requestAnimationFrame(frame);
    return;
  }
  const draw = drawNow();
  undrawn += rawDt;
  drawDt = state.paused ? dt : drawDt + dt;
  if (draw) stats.begin(controls.config.showStats);
  controls.poll();
  if (controls.menuButton) {
    controls.menuButton = false;
    if (state.paused) requestFly(true);
    else stopFlying();
  }
  if (state.paused) menu.padNav(performance.now(), realDt);
  if (!state.paused && rawDt < 0.25) adaptResolution(rawDt);
  const now = clock.oldTime / 1000; // when this frame's dt was measured
  players.update(dt, now);
  if (!state.paused) step(dt, realDt);
  if (duel && (room.active || !state.paused)) duelEvents(duel.update(dt, { fm, alive: !state.crashed, here: !state.paused && !document.hidden, firing: gun.firing }));
  if (room.active) {
    shareFlight(now);
    const own = fm === heliFm && heliSpec().crewed && !state.paused && !state.crashed ? { position: fm.position, quaternion: fm.quaternion, vel: fm.vel, craft } : null;
    const rounds = players.crews(dt, now, { own, mount: seated() ? gunner.mount : null, eye: camera.position });
    if (!state.paused) for (const [, distance] of rounds) sfx.cannon(distance);
  }
  updateDualSense();
  placeCamera(dt);
  shakeCamera(dt);
  if (!state.paused) worldEvents(world.step?.(dt));
  if (draw) {
    drawFrame(drawDt);
    stats.end(undrawn);
    undrawn = drawDt = 0;
  }
  controls.endFrame();
  requestAnimationFrame(frame);
}

function drawFrame(dt) {
  guardView?.update(dt, fm.position, missiles.guardLock, world.middle);
  world.update(camera, fm.position);
  graphics.render();
  const targetList = duel ? duel.marks : room.active ? players.list : lane ? lane.marks : world.noTargets ? [] : targets.list;
  if (weapon === 'rockets') rockets.predict(fm, gunPoint);
  else if (weapon === 'missiles') gunPoint.copy(fm.position).addScaledVector(fm.fwd, AIM);
  else if (seated()) gunner.spec && gun.predict(gunner.mount, gunPoint, targetList, dt);
  else if (gun.spec.twin || (fm.isHeli && state.cameraMode === 'cockpit')) gun.predict(fm, gunPoint, targetList, dt); // the real place, not just the nose
  else gun.muzzle(fm, gunPoint, 0).addScaledVector(fm.fwd, 500);
  if (state.cameraMode === 'cockpit' && !seated()) updateCockpitScreen();
  hud.draw({
    glass: state.cameraMode === 'cockpit' ? craft.glassPoints() : null,
    dt,
    gunPoint,
    room,
    targetList,
    lane: lane && !room.active ? lane.summary() : null,
    duel: duel?.summary() ?? null,
    radarRange: duel ? 1000 : undefined,
    hurtAge: fx.hurtAge,
    sites: duel ? null : world.sites,
    gun,
    weapon,
    groundHeight: world.groundHeight,
    mapArea: world.mapArea,
    bombs: isAttack() ? {
      selected: weapon === 'bombs',
      ammo: bombs.ammo,
      capacity: BOMBS.capacity,
      impact: weapon === 'bombs' && bombs.ammo > 0 && !state.crashed ? bombs.predictImpact(fm, impact) : null,
    } : null,
    heli: fm.isHeli ? { landed: fm.landed, climb: fm.vel.y, gunName: heliSpec()?.gunName, gunShort: heliSpec()?.gunShort, helmet: heliSpec()?.helmet, crewed: heliSpec()?.crewed, gunner: room.gunnerOf(room.id)?.name } : null,
    gunner: seated() ? { pilot: withBot() ? botPilot.name : room.pilots[room.seat]?.name ?? '', riding: gunner.riding, yaw: gunner.mount.yaw, limits: gunner.spec?.turret.yaw, atEdge: gunner.atEdge } : null,
    rockets: loadout().includes('rockets') ? {
      selected: weapon === 'rockets',
      name: rockets.kind.name,
      short: rockets.kind.short,
      ammo: rockets.ammo,
      capacity: rockets.capacity,
      reloading: rockets.reloading,
      reload: Math.min(1, rockets.reloadT / ROCKETS.reload),
    } : null,
    missiles: {
      carried: loadout().includes('missiles'),
      selected: weapon === 'missiles',
      ammo: missiles.ammo,
      capacity: MISSILE.count,
      target: missiles.target,
      lock: missiles.progress,
      locked: missiles.locked,
      inside: missiles.inside,
      incoming: missiles.live.filter((m) => m.t === missiles.self && !m.flare).map((m) => m.p),
    },
    flares: { left: missiles.flareLeft },
    skill: skill.spec && { name: skill.spec.name, active: skill.active, left: skill.left, ready: 1 - skill.left / (skill.spec.time + skill.spec.wait) },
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
    shot: state.shot,
    health: lane || duel || room.active ? null : state.health,
    restarts: !!(world.run || trail) && !room.active, // flies again by itself
    agl: state.agl,
    warnings: state.warnings,
    cameraMode: state.cameraMode,
    aimDir: controls.config.mouse === 'aim' && !fm.isHeli ? aim.dir : null,
    presetName: controls.presetName(),
    keyNames: { fire: controls.actionLabel('fire'), skill: controls.actionLabel('skill'), zoom: controls.actionLabel('zoom'), flares: controls.actionLabel('flares'), camera: controls.actionLabel('camera'), respawn: controls.actionLabel('respawn'), menu: controls.menuLabel() },
  });
}

bombs.targets = rockets.targets = blastPrey();
takeCraft();
room.setLook(flownCraft(), flownSkin());
respawn();
state.agl = fm.position.y - Math.max(world.groundHeight(fm.position.x, fm.position.z), 0);
createTuner({ world, graphics, sfx, time, heli: PHYSICS_CRAFTS[flownCraft()] ? flownCraft() : controls.config.jetType });
menu.show(true);
// ?free: only the map and a camera, no flying.
const freeCamera = createFreeCamera({ camera, world, hide: [document.getElementById('hud'), document.getElementById('menu')] });
if (freeCamera) craft.hide();
frame();
