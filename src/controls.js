// Input: key bindings, mouse handling and the control presets.
import { knownPaint, knownSkin } from './skins.js';
import { knownCrafts, ROSTER, SECTIONS } from './roster.js';
import { DualSenseHID } from './dualsense.js';

export const IS_MAC = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);

// v2: BF6 layout (Shift afterburner, C camera). Older saves are ignored so nobody keeps clashing keys.
export const STORAGE_KEY = 'jet-trainer.controls.v2';

// The shortest time between two pictures, in ms. ?fps=30 in the address wins over the menu's
// setting and is not saved: tests use it to keep the computer cool, ?fps=0 measures without a limit.
const askedFps = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('fps');
export function pictureGap(config) {
  const fps = askedFps === null ? config.fps : Number(askedFps);
  return fps > 0 ? 1000 / fps : 0;
}

export const ACTIONS = [
  ['fire', 'Fire'],
  ['weapon1', 'Machine gun'],
  ['weapon2', 'Rockets, missiles or bombs'],
  ['weapon3', 'Lock-on missiles (Wren)'],
  ['nextWeapon', 'Switch weapon'],
  ['afterburner', 'Afterburner'],
  ['skill', 'Skill (Gannet: dash)'],
  ['flares', 'Flares'],
  ['throttleUp', 'Throttle up'],
  ['throttleDown', 'Throttle down (air brake)'],
  ['pitchUp', 'Pitch up'],
  ['pitchDown', 'Pitch down'],
  ['rollLeft', 'Roll left'],
  ['rollRight', 'Roll right'],
  ['yawLeft', 'Yaw left'],
  ['yawRight', 'Yaw right'],
  ['zoom', 'Zoom (hold)'],
  ['freeLook', 'Free look (hold)'],
  ['camera', 'Switch camera'],
  ['respawn', 'Respawn'],
  ['stats', 'Show performance stats'],
];

// Same in every preset. Fire, zoom, free look and camera follow EA's BF6 defaults.
// Respawn is Enter because R is reload in BF6.
const SHARED_KEYS = {
  fire: ['Mouse0', null],
  weapon1: ['Digit1', null],
  weapon2: ['Digit2', null],
  weapon3: ['Digit3', null],
  nextWeapon: ['KeyF', null],
  skill: ['KeyX', null],
  flares: ['KeyR', null],
  afterburner: ['ShiftLeft', null],
  throttleUp: ['KeyW', null],
  throttleDown: ['KeyS', null],
  zoom: ['Mouse2', null],
  freeLook: ['KeyV', null],
  camera: ['KeyC', null],
  respawn: ['Enter', null],
  stats: ['KeyP', null],
};

const COMMUNITY_KEYS = {
  pitchUp: ['Space', null],
  pitchDown: ['ControlLeft', null],
  rollLeft: ['KeyA', null],
  rollRight: ['KeyD', null],
  yawLeft: ['KeyQ', null],
  yawRight: ['KeyE', null],
};

// Adar's own keys, the default since 2026-12-15. Mouse 5 and Mouse 4 are the side buttons.
const MOUSE_YAW_KEYS = {
  throttleUp: ['ControlLeft', null],
  throttleDown: ['Space', null],
  pitchUp: ['KeyS', null],
  pitchDown: ['KeyW', null],
  rollLeft: ['KeyA', null],
  rollRight: ['KeyD', null],
  yawLeft: ['KeyQ', 'Mouse4'],
  yawRight: ['KeyE', 'Mouse3'],
};

// Jets and helicopters keep separate presets and keys, as BF6 does.
export const isHeliType = (type) => type === 'heli' || type === 'scout';
const kindOf = (type) => (isHeliType(type) ? 'heli' : 'jet');
const DEFAULT_PRESET = { jet: 'mouseYaw', heli: 'heliMouseYaw' };
export const PRESETS = {
  bf6: {
    kind: 'jet',
    name: 'BF6 default',
    summary: 'Mouse pitches and rolls. A and D yaw. W and S throttle, Shift afterburner. Arrow keys pitch and roll too.',
    mouse: 'stick',
    mouseX: 'roll',
    keys: {
      pitchUp: ['ArrowUp', null],
      pitchDown: ['ArrowDown', null],
      rollLeft: ['ArrowLeft', null],
      rollRight: ['ArrowRight', null],
      yawLeft: ['KeyA', null],
      yawRight: ['KeyD', null],
    },
  },
  mouseYaw: {
    kind: 'jet',
    name: 'Mouse yaw',
    summary: 'Mouse yaws and pitches for fine aim. A and D roll, S and W pitch, Q and E yaw. Left Ctrl throttle, Space air brake, Shift afterburner.',
    mouse: 'stick',
    mouseX: 'yaw',
    keys: MOUSE_YAW_KEYS,
  },
  lookTurn: {
    kind: 'jet',
    name: 'Look and turn',
    summary: "BF6's simplified jet controls: point the mouse where you want to go and the jet flies there. Keys override it.",
    mouse: 'aim',
    mouseX: 'yaw',
    keys: COMMUNITY_KEYS,
  },
  // EA's defaults for the attack helicopter with Helicopter Control Assist off.
  heliBf6: {
    kind: 'heli',
    name: 'BF6 default',
    summary: 'Mouse pitches and rolls, A and D yaw, W and S climb and sink. Arrow keys pitch and roll too.',
    mouse: 'stick',
    mouseX: 'roll',
    keys: {
      pitchUp: ['ArrowUp', null],
      pitchDown: ['ArrowDown', null],
      rollLeft: ['ArrowLeft', null],
      rollRight: ['ArrowRight', null],
      yawLeft: ['KeyA', null],
      yawRight: ['KeyD', null],
      afterburner: [null, null],
    },
  },
  // Adar's own setup.
  heliMouseYaw: {
    kind: 'heli',
    name: 'Mouse yaw',
    summary: 'Mouse yaws and pitches for fine aim. A and D roll. Left Shift yaws left, Space yaws right. W and S climb and sink.',
    mouse: 'stick',
    mouseX: 'yaw',
    keys: {
      rollLeft: ['KeyA', null],
      rollRight: ['KeyD', null],
      yawLeft: ['ShiftLeft', null],
      yawRight: ['Space', null],
      afterburner: [null, null],
    },
  },
};
// These belong to one kind of aircraft. The ones in use are at the top of the config, the other
// kind's wait in config.profiles.
const PROFILE = ['preset', 'custom', 'mouse', 'mouseX', 'keys', 'sensPitch', 'sensX', 'sensAim'];
const copyProfile = (c) => JSON.parse(JSON.stringify(Object.fromEntries(PROFILE.map((k) => [k, c[k]]))));

// What the shared actions do in a helicopter. It has no afterburner.
const HELI_ACTIONS = { weapon1: 'Gun', weapon2: 'Rockets', throttleUp: 'Climb', throttleDown: 'Sink' };
// The pilot of an attack helicopter only has rockets: the gun is the gunner's.
const NO_USE = { heli: ['afterburner', 'weapon1', 'weapon2', 'weapon3', 'nextWeapon'], scout: ['afterburner'] };
export const actionsFor = (type) => (isHeliType(type)
  ? ACTIONS.filter(([a]) => !NO_USE[type].includes(a)).map(([a, label]) => [a, HELI_ACTIONS[a] || label]) : ACTIONS.filter(([a]) => a !== 'skill' && a !== 'weapon3')); // no jet has a skill yet, and a third weapon only in the gorge

const KEY_NAMES = {
  Space: 'Space',
  ShiftLeft: 'Left Shift',
  ShiftRight: 'Right Shift',
  ControlLeft: 'Left Ctrl',
  ControlRight: 'Right Ctrl',
  AltLeft: 'Left Alt',
  AltRight: 'Right Alt',
  MetaLeft: IS_MAC ? 'Left Cmd' : 'Left Win',
  MetaRight: IS_MAC ? 'Right Cmd' : 'Right Win',
  ArrowUp: 'Up arrow',
  ArrowDown: 'Down arrow',
  ArrowLeft: 'Left arrow',
  ArrowRight: 'Right arrow',
  CapsLock: 'Caps Lock',
  Tab: 'Tab',
  Enter: 'Enter',
  Mouse0: 'Left mouse',
  Mouse1: 'Middle mouse',
  Mouse2: 'Right mouse',
  Mouse3: 'Mouse 4',
  Mouse4: 'Mouse 5',
};

// Gamepad: Chrome and Edge report the DualSense (and Xbox pads) in the W3C "standard" layout.
// Codes are 'Pad<n>' for buttons and 'Axis<n>+' / 'Axis<n>-' for a stick direction.
// Defaults follow EA's BF6 controller layout for jets.
export const PAD_DEFAULTS = {
  fire: 'Pad7', // R2
  nextWeapon: 'Pad3', // Triangle switches weapon
  weapon1: 'Pad14', // D-pad left: machine gun
  weapon2: 'Pad15', // D-pad right: bombs
  weapon3: 'Pad12', // D-pad up
  afterburner: 'Pad10', // L3
  skill: 'Pad5', // R1
  flares: 'Pad4', // L1
  throttleUp: 'Axis1-', // left stick up
  throttleDown: 'Axis1+', // left stick down
  pitchUp: 'Axis3+', // right stick down pulls the nose up, like BF6
  pitchDown: 'Axis3-',
  rollLeft: 'Axis2-',
  rollRight: 'Axis2+',
  yawLeft: 'Axis0-',
  yawRight: 'Axis0+',
  zoom: 'Pad6', // L2
  freeLook: 'Pad13', // D-pad down
  camera: 'Pad11', // R3
  respawn: 'Pad0', // Cross
  stats: 'Pad17', // touchpad click
};
// Options (Pad9) always opens and closes the menu, like Esc.
export const PAD_MENU = 'Pad9';

const PAD_BUTTONS = {
  ps: ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'PS', 'Touchpad'],
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Xbox', 'Share'],
};
const PAD_AXES = ['L stick \u2190', 'L stick \u2192', 'L stick \u2191', 'L stick \u2193', 'R stick \u2190', 'R stick \u2192', 'R stick \u2191', 'R stick \u2193'];

export function padLabel(code, style = 'ps') {
  if (!code) return 'None';
  let m = /^Pad(\d+)$/.exec(code);
  if (m) return PAD_BUTTONS[style][Number(m[1])] || `Button ${m[1]}`;
  m = /^Axis(\d+)([+-])$/.exec(code);
  if (m) {
    const i = Number(m[1]);
    const label = PAD_AXES[i * 2 + (m[2] === '+' ? 1 : 0)];
    return label || `Axis ${i}${m[2]}`;
  }
  return code;
}

export function keyLabel(code) {
  if (!code) return 'None';
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Space fires too, as a second fire key, wherever no other action uses it
// (it is the air brake in Mouse yaw and pitch up in Look and turn).
function addSpaceFire(keys) {
  const used = Object.values(keys).some((k) => k.includes('Space'));
  if (!used && !keys.fire[1]) keys.fire[1] = 'Space';
}

// Settings saved before there were skills, flares or a third weapon: where the player already uses that key or button, it stays theirs.
function yieldNew(keys, saved) {
  if (!saved) return;
  for (const added of ['skill', 'flares', 'weapon3']) {
    if (added in saved) continue;
    const taken = Object.entries(keys).some(([action, k]) => action !== added && [k].flat().includes([keys[added]].flat()[0]));
    if (taken) keys[added] = Array.isArray(keys[added]) ? [null, null] : null;
  }
}

function padBindings(saved) {
  const pad = {};
  for (const [action] of ACTIONS) {
    const v = saved && typeof saved === 'object' ? saved[action] : undefined;
    pad[action] = v === undefined ? PAD_DEFAULTS[action] || null : (typeof v === 'string' ? v : null);
  }
  yieldNew(pad, saved);
  return pad;
}

function presetConfig(id, base = {}) {
  if (!PRESETS[id]) id = DEFAULT_PRESET[kindOf(base.jetType)];
  const p = PRESETS[id];
  const keys = {};
  for (const [action] of ACTIONS) {
    keys[action] = [...(p.keys[action] || SHARED_KEYS[action] || [null, null])];
  }
  addSpaceFire(keys);
  return {
    preset: id,
    custom: false,
    mouse: p.mouse,
    mouseX: p.mouseX,
    invertY: base.invertY ?? false,
    sensPitch: base.sensPitch ?? 1,
    sensX: base.sensX ?? 1,
    sensAim: base.sensAim ?? 1,
    sound: base.sound ?? true,
    volume: base.volume >= 0 && base.volume <= 1 ? base.volume : 1, // the slider at the top of the menu
    showStats: base.showStats ?? false,
    jetType: ['attack', 'heli', 'scout'].includes(base.jetType) ? base.jetType : 'fighter',
    profiles: base.profiles && typeof base.profiles === 'object' ? base.profiles : {},
    skin: knownSkin(base.skin), // paint of the stealth jet
    attackSkin: knownPaint(base.attackSkin), // paint of the attack jet
    heliSkin: knownPaint(base.heliSkin), // and of the two helicopters
    scoutSkin: knownPaint(base.scoutSkin),
    crafts: knownCrafts(base.crafts), // which aircraft of each kind, see roster.js
    map: base.map === 'parkour' ? 'gorge' : ['gorge', 'lane', 'canyon', 'duel'].includes(base.map) ? base.map : 'island', // the gorge replaced the old parkour
    spaceFire: true, // saved settings from before Space could fire get it once on load
    quality: base.quality === 'performance' || base.quality === 'high' ? base.quality : DEFAULT_QUALITY,
    qualityChosen: base.qualityChosen ?? false, // true once the player picks a mode themselves
    fps: [30, 60].includes(base.fps) ? base.fps : 0, // most pictures a second while flying, 0 is no limit
    units: base.units === 'few' ? 'few' : 'many', // how many tanks, guns and soldiers hold the places
    enemies: ['easy', 'medium', 'hard'].includes(base.enemies) ? base.enemies : 'medium', // how good the enemy jets are
    keys,
    pad: padBindings(base.pad),
    padSensPitch: base.padSensPitch ?? 1,
    padSensRoll: base.padSensRoll ?? 1,
    padSensYaw: base.padSensYaw ?? 1,
    padDeadzone: base.padDeadzone ?? 0.1,
    sensGunner: base.sensGunner ?? 1, // the mouse in the gunner's seat
    padInvertY: base.padInvertY ?? false,
    padToggle: base.padToggle ?? true,
    rumble: base.rumble ?? true,
    triggers: base.triggers ?? true,
    lightbar: base.lightbar ?? true,
  };
}

function loadConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && PRESETS[saved.preset] && saved.keys) {
      const cfg = presetConfig(saved.preset, saved);
      const usual = JSON.stringify(cfg.keys);
      if (saved.mouseX === 'roll' || saved.mouseX === 'yaw') cfg.mouseX = saved.mouseX;
      for (const [action] of ACTIONS) {
        if (Array.isArray(saved.keys[action])) cfg.keys[action] = [saved.keys[action][0] ?? null, saved.keys[action][1] ?? null];
      }
      yieldNew(cfg.keys, saved.keys);
      if (!saved.spaceFire) addSpaceFire(cfg.keys);
      // Saved keys win, also when the preset itself has changed since. Then they count as edited.
      cfg.custom = !!saved.custom || JSON.stringify(cfg.keys) !== usual;
      if (PRESETS[cfg.preset].kind !== kindOf(cfg.jetType)) Object.assign(cfg, copyProfile(presetConfig('', { jetType: cfg.jetType })));
      return cfg;
    }
  } catch { /* storage blocked or bad data: use defaults */ }
  return presetConfig('');
}

// High graphics unless the machine looks small (few cores or a phone).
const DEFAULT_QUALITY = typeof navigator !== 'undefined' && ((navigator.hardwareConcurrency || 8) <= 4 || /Mobi|Android/i.test(navigator.userAgent))
  ? 'performance'
  : 'high';

// Rescale past the deadzone so the stick still reaches 1.
function deadzone(v, dz) {
  const a = Math.abs(v);
  if (a <= dz) return 0;
  return Math.sign(v) * Math.min(1, (a - dz) / (1 - dz));
}

// Softer near the centre for fine aim, full rate at full deflection.
const curve = (v) => Math.sign(v) * Math.abs(v) ** 1.6;

// A real controller: the standard layout, or at least two sticks' worth of axes and a
// face of buttons. Headset receivers (a Corsair HS80, say) report as gamepads without these.
const isController = (p) => p.mapping === 'standard' || (p.axes.length >= 4 && p.buttons.length >= 10);

const BLOCK_DEFAULT = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'AltLeft', 'AltRight']);

export class Controls {
  // flying: false in the hangar, which must not take the DualSense away from a game in another tab.
  constructor({ flying = true } = {}) {
    this.config = loadConfig();
    this.down = new Set();
    this.pressed = new Set();
    this.scroll = 0; // steps of the mouse wheel this frame
    this.wheel = { at: -Infinity, stepped: -Infinity, size: 0 };
    this.locked = false;
    this.capture = null; // set by the menu while rebinding a key
    this.mdx = 0;
    this.mdy = 0;
    this.keyAxes = { pitch: 0, roll: 0, yaw: 0 };
    this.mouseAxes = { x: 0, y: 0 };
    this.mouseSwipe = 0; // counts a second, set by the newer helicopter model. 0: the usual mouse
    // Gamepad state, refreshed by poll() once per frame.
    this.gamepad = null;
    this.padStyle = 'ps';
    this.padVal = new Map();
    this.padDown = new Set();
    this.padPressed = new Set();
    this.padCapture = null; // set by the menu while rebinding a controller input
    this.padLatch = { afterburner: false, freeLook: false };
    this.menuButton = false;
    this.lastDevice = 'kbm';
    // Pending request (s, w, ms, expires) and the effect running on the pad (until, level).
    this.rumbleState = { s: 0, w: 0, ms: 0, expires: 0, sentAt: 0, until: 0, level: 0 };
    this.rumbleResult = ''; // last answer from the pad, shown next to the Test button

    addEventListener('keydown', (e) => this.onKey(e, true));
    addEventListener('keyup', (e) => this.onKey(e, false));
    addEventListener('blur', () => this.reset());
    // A hidden tab cannot rumble. Start clean when it comes back.
    document.addEventListener('visibilitychange', () => {
      this.stopRumble();
      if (document.hidden) this.hid.reset();
    });
    // Direct DualSense link (WebHID) for rumble, adaptive triggers and the light bar.
    this.hid = new DualSenseHID();
    if (flying) this.hid.reconnect();
    // Leave the triggers free when the page goes away.
    addEventListener('pagehide', () => this.hid.reset());
    const onButton = (e, isDown) => {
      let code = `Mouse${e.button}`;
      // macOS turns Ctrl+click into a right click. Ctrl is a flight key in some presets,
      // so keep it a left click while flying.
      if (IS_MAC && this.locked && e.button === 2 && (isDown ? e.ctrlKey : this.ctrlClick)) {
        code = 'Mouse0';
        this.ctrlClick = isDown;
      }
      if (this.capture) {
        if (isDown) {
          e.preventDefault();
          this.capture(code);
        }
        return;
      }
      if (!this.locked) return;
      if (e.button > 2) e.preventDefault(); // the side buttons go back and forward in a browser
      if (isDown) {
        if (!this.down.has(code)) this.pressed.add(code);
        this.down.add(code);
      } else {
        this.down.delete(code);
      }
    };
    // Capture phase, so a rebinding click is caught before the menu sees it.
    document.addEventListener('mousedown', (e) => onButton(e, true), true);
    document.addEventListener('mouseup', (e) => onButton(e, false), true);
    document.addEventListener('contextmenu', (e) => { if (this.locked) e.preventDefault(); });
    document.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.lastDevice = 'kbm';
      this.mdx += clamp(e.movementX, -300, 300);
      this.mdy += clamp(e.movementY, -300, 300);
    });
  }

  // One step for a click of the wheel, down is the next weapon. A trackpad and some mice send a long stream that
  // fades out: that is one step too, so only a pause or a new, stronger push starts another.
  onWheel(e) {
    if (!this.locked) return;
    e.preventDefault(); // Ctrl is a flight key, and with it the page would zoom
    const d = e.deltaY || e.deltaX; // with Shift held it comes sideways
    if (!d) return;
    const { at, stepped, size } = this.wheel;
    const now = e.timeStamp;
    const step = now - at > 80 || (Math.abs(d) > size * 1.5 && now - stepped > 150);
    this.wheel = { at: now, stepped: step ? now : stepped, size: Math.abs(d) };
    if (!step) return;
    this.lastDevice = 'kbm';
    this.scroll += Math.sign(d);
  }

  onKey(e, isDown) {
    if (this.capture && isDown) {
      e.preventDefault();
      this.capture(e.code);
      return;
    }
    // Ctrl is a flight key, so keep the browser from saving, bookmarking or searching.
    if (this.locked && (BLOCK_DEFAULT.has(e.code) || e.ctrlKey)) e.preventDefault();
    if (isDown) {
      this.lastDevice = 'kbm';
      if (!e.repeat && !this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
    } else {
      this.down.delete(e.code);
    }
  }

  reset() {
    this.down.clear();
    this.pressed.clear();
    this.scroll = 0;
    this.mdx = this.mdy = 0;
    this.keyAxes.pitch = this.keyAxes.roll = this.keyAxes.yaw = 0;
    this.mouseAxes.x = this.mouseAxes.y = 0;
    this.padPressed.clear();
    this.padLatch.afterburner = this.padLatch.freeLook = false;
    this.menuButton = false;
    this.stopRumble();
  }

  keyHeld(action) {
    const k = this.config.keys[action];
    return !!k && k.some((c) => c && this.down.has(c));
  }

  padHeld(action) {
    // Braking cancels a latched burner, but holding both slides the attack jet.
    if (action === 'afterburner' && this.held('throttleDown')) {
      return this.padDown.has(this.config.pad.afterburner);
    }
    if (this.config.padToggle && action in this.padLatch) return this.padLatch[action];
    const code = this.config.pad[action];
    return !!code && this.padDown.has(code);
  }

  held(action) {
    return this.keyHeld(action) || this.padHeld(action);
  }

  tapped(action) {
    const k = this.config.keys[action];
    const code = this.config.pad[action];
    return (!!k && k.some((c) => c && this.pressed.has(c))) || (!!code && this.padPressed.has(code));
  }

  endFrame() {
    this.pressed.clear();
    this.scroll = 0;
    this.padPressed.clear();
  }

  // Analog 0..1 for an action bound to a stick direction or trigger.
  padValue(action) {
    const code = this.config.pad[action];
    return code ? this.padVal.get(code) || 0 : 0;
  }

  // Read the gamepad. Call once per frame, flying or not (the menu uses it too).
  poll(now = performance.now()) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const p of pads) {
      if (!p || !p.connected || !isController(p)) continue;
      // Prefer a DualSense (Sony vendor id 054c) when several pads are connected.
      if (!gp || /dualsense|054c/i.test(p.id)) gp = p;
    }
    // A DualSense on the direct Bluetooth link is read from its own reports (the browser loses it).
    const direct = this.hid.gamepad(now);
    if (direct) gp = direct;
    this.gamepad = gp;
    this.pads = [...pads].filter((p) => p && p.connected);
    if (direct) this.pads.push(direct);
    // Headsets, wheels' pedals and the like also show up as gamepads. They are listed but never used.
    this.padVal.clear();
    const nowDown = new Set();
    if (gp) {
      this.padStyle = /xbox|xinput|045e/i.test(gp.id) ? 'xbox' : 'ps';
      const dz = this.config.padDeadzone;
      gp.buttons.forEach((b, i) => {
        const v = typeof b === 'object' ? b.value : b;
        const code = `Pad${i}`;
        this.padVal.set(code, v);
        if (v > 0.5 || (b.pressed && v === 0)) nowDown.add(code);
      });
      gp.axes.forEach((a, i) => {
        const v = deadzone(a, dz);
        this.padVal.set(`Axis${i}+`, Math.max(0, v));
        this.padVal.set(`Axis${i}-`, Math.max(0, -v));
        if (v > 0.5) nowDown.add(`Axis${i}+`);
        if (v < -0.5) nowDown.add(`Axis${i}-`);
        if (Math.abs(v) > 0.3 && i < 4) this.lastDevice = 'pad';
      });
    }
    for (const code of nowDown) {
      if (this.padDown.has(code)) continue;
      this.lastDevice = 'pad';
      if (this.padCapture) {
        // Sticks need a firm push to bind, so a resting stick does not grab the slot.
        if (code.startsWith('Axis') && (this.padVal.get(code) || 0) < 0.75) continue;
        this.padCapture(code);
        continue;
      }
      if (code === PAD_MENU) this.menuButton = true;
      else this.padPressed.add(code);
    }
    this.padDown = nowDown;

    // BF6 style: afterburner and free look latch on a tap. Pulling back on the throttle cancels the burner.
    const pad = this.config.pad;
    for (const action of Object.keys(this.padLatch)) {
      if (pad[action] && this.padPressed.has(pad[action])) this.padLatch[action] = !this.padLatch[action];
    }
    if (pad.throttleDown && this.padDown.has(pad.throttleDown)) this.padLatch.afterburner = false;

    this.hid.tick(now);
    this.flushRumble(now);
  }

  // Where a rumble can go. The pad we read input from first; if the browser gives it
  // no motors (Steam Input, for one, hides the DualSense behind a virtual Xbox pad),
  // any other connected pad that has them; Firefox's older hapticActuators last.
  rumbleTarget() {
    // The direct DualSense link first: it works where the browser gives no rumble.
    if (this.hid.connected) {
      return {
        play: (s, w, ms) => {
          this.hid.rumble(s, w, ms);
          return Promise.resolve(this.hid.error || 'complete');
        },
        reset: () => this.hid.rumble(0, 0, 0),
      };
    }
    const ordered = [this.gamepad, ...(this.pads || [])].filter(Boolean);
    for (const p of ordered) {
      const a = p.vibrationActuator;
      if (a && a.playEffect) {
        return {
          play: (s, w, ms) => a.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: s, weakMagnitude: w }),
          reset: () => (a.reset ? a.reset() : null),
        };
      }
    }
    for (const p of ordered) {
      const h = p.hapticActuators && p.hapticActuators[0];
      if (h && h.pulse) return { play: (s, w, ms) => h.pulse(Math.max(s, w), ms), reset: () => null };
    }
    return null;
  }

  // What the browser reports for each connected pad, for the menu.
  padReport() {
    return (this.pads || []).map((p) => ({
      name: p.id.replace(/\s*\(.*\)\s*$/, '') || 'Controller',
      mapping: p.direct ? 'Bluetooth direct link' : p.mapping === 'standard' ? 'standard layout' : 'non-standard layout',
      rumble: !!(p.direct || (p.vibrationActuator && p.vibrationActuator.playEffect) || (p.hapticActuators && p.hapticActuators.length)),
      used: p === this.gamepad,
      ignored: !isController(p),
    }));
  }

  // Ask for a rumble. Requests in the same frame merge (strongest wins) and wait
  // until the pad can take them, so a short event is never lost.
  buzz(strong, weak, ms) {
    if (!this.config.rumble) return;
    const r = this.rumbleState;
    r.s = Math.max(r.s, strong);
    r.w = Math.max(r.w, weak);
    r.ms = Math.max(r.ms, ms);
    r.expires = Math.max(r.expires, performance.now() + ms);
  }

  // Send the pending request when it is due. Each playEffect replaces the running
  // effect, so: stronger requests go at once, equal ones top the effect up shortly
  // before it ends, weaker ones wait for it to finish. Continuous rumble (gun,
  // afterburner) then costs a few commands a second instead of one per frame,
  // which some pads drop over Bluetooth.
  flushRumble(now) {
    const r = this.rumbleState;
    if (!r.s && !r.w) return;
    const clear = () => { r.s = r.w = r.ms = r.expires = 0; };
    const act = this.rumbleTarget();
    if (!act) {
      clear();
      return;
    }
    const level = Math.max(r.s, r.w);
    const left = r.until - now;
    const due = left <= 0 || level > r.level + 0.01 || (level >= r.level - 0.01 && left < 60);
    if (!due || now - r.sentAt < 30) {
      if (now > r.expires) clear();
      return;
    }
    const duration = Math.max(r.ms, 200);
    r.sentAt = now;
    r.until = now + duration;
    r.level = level;
    try {
      const p = act.play(Math.min(1, r.s), Math.min(1, r.w), duration);
      if (p && p.then) {
        p.then((res) => { this.rumbleResult = res; }, (err) => {
          // Rejected (tab in the background, pad busy): forget it so the next request is sent.
          this.rumbleResult = (err && err.name) || 'error';
          r.until = 0;
        });
      }
    } catch (err) {
      this.rumbleResult = (err && err.name) || 'error';
      r.until = 0;
    }
    clear();
  }

  stopRumble() {
    const act = this.rumbleTarget();
    const r = this.rumbleState;
    r.s = r.w = r.ms = r.expires = r.until = r.level = 0;
    try {
      if (act) {
        const p = act.reset();
        if (p && p.catch) p.catch(() => {});
      }
    } catch { /* ignore */ }
  }

  // Strong test pulse for the menu. Resolves to what the pad answered.
  testRumble() {
    const act = this.rumbleTarget();
    if (!act) return Promise.resolve('no vibration from this browser');
    this.stopRumble();
    try {
      return Promise.resolve(act.play(0.8, 0.8, 400))
        .then((res) => (this.rumbleResult = res === true ? 'complete' : res), (err) => (this.rumbleResult = (err && err.name) || 'error'));
    } catch (err) {
      return Promise.resolve((this.rumbleResult = (err && err.name) || 'error'));
    }
  }

  // Label for the first binding of an action, on whichever device was used last.
  actionLabel(action) {
    if (this.lastDevice === 'pad' && this.gamepad && this.config.pad[action]) return padLabel(this.config.pad[action], this.padStyle);
    return keyLabel(this.config.keys[action][0]);
  }

  menuLabel() {
    if (this.lastDevice === 'pad' && this.gamepad) return this.padStyle === 'xbox' ? 'Menu' : 'Options';
    return 'Esc';
  }

  // Returns stick commands in [-1, 1]. Mouse in "stick" mode works like BF:
  // mouse speed sets rotation speed, a still mouse means no rotation.
  // realDt: the time that really passed. In slow motion dt is shorter, but the hand is as fast as ever.
  sample(dt, realDt = dt) {
    const c = this.config;
    const axis = (pos, neg) => (this.held(pos) ? 1 : 0) - (this.held(neg) ? 1 : 0);
    const keyAxis = (pos, neg) => (this.keyHeld(pos) ? 1 : 0) - (this.keyHeld(neg) ? 1 : 0);
    const throttle = axis('throttleUp', 'throttleDown');
    const boost = this.held('afterburner');
    const kr = 1 - Math.exp(-dt * 9);
    const ka = this.keyAxes;
    ka.pitch += (keyAxis('pitchUp', 'pitchDown') - ka.pitch) * kr;
    ka.roll += (keyAxis('rollRight', 'rollLeft') - ka.roll) * kr;
    ka.yaw += (keyAxis('yawRight', 'yawLeft') - ka.yaw) * kr;

    const dx = this.mdx;
    const dy = this.mdy;
    this.mdx = this.mdy = 0;
    // While free look is held the mouse moves the camera, not the jet.
    const freeLook = this.held('freeLook');

    // Gamepad sticks: analog, already past the deadzone.
    const pv = (a) => this.padValue(a);
    let padPitch = curve(pv('pitchUp') - pv('pitchDown')) * c.padSensPitch * (c.padInvertY ? -1 : 1);
    let padRoll = curve(pv('rollRight') - pv('rollLeft')) * c.padSensRoll;
    const padYaw = curve(pv('yawRight') - pv('yawLeft')) * c.padSensYaw;
    // In free look the pitch and roll stick moves the camera instead of the jet.
    let padLookX = 0;
    let padLookY = 0;
    if (freeLook) {
      padLookX = padRoll;
      padLookY = padPitch;
      padPitch = padRoll = 0;
    }

    const out = {
      throttle,
      // The helicopter's climb and sink: keys give all of it, the stick anything between.
      collective: clamp(keyAxis('throttleUp', 'throttleDown') + pv('throttleUp') - pv('throttleDown'), -1, 1),
      boost,
      zoom: this.held('zoom'),
      freeLook,
      pitch: clamp(ka.pitch + padPitch, -1, 1),
      roll: clamp(ka.roll + padRoll, -1, 1),
      yaw: clamp(ka.yaw + padYaw, -1, 1),
      keyPitch: ka.pitch,
      keyRoll: ka.roll,
      keyYaw: Math.abs(ka.yaw) > 0.05 ? ka.yaw : clamp(padYaw, -1, 1),
      padPitch,
      padRoll,
      padYaw,
      padLookX,
      padLookY,
      mouseDX: dx,
      mouseDY: dy,
    };

    if (c.mouse === 'stick' && !freeLook) {
      const step = Math.max(realDt, 1 / 500);
      // The usual mouse reaches full at about 900 counts a second and stops there. With a swipe set,
      // it bends toward full slowly instead, so slow and fast movements stay different.
      const part = (counts, sens) => (this.mouseSwipe
        ? Math.tanh((counts / step / this.mouseSwipe) * sens) : clamp((counts / step) * 0.0011 * sens, -1.5, 1.5));
      const tx = part(dx, c.sensX);
      const ty = part(-dy, c.sensPitch * (c.invertY ? -1 : 1));
      const mr = 1 - Math.exp(-dt * 30);
      this.mouseAxes.x += (tx - this.mouseAxes.x) * mr;
      this.mouseAxes.y += (ty - this.mouseAxes.y) * mr;
      out.pitch = clamp(out.pitch + this.mouseAxes.y, -1, 1);
      if (c.mouseX === 'roll') out.roll = clamp(out.roll + this.mouseAxes.x, -1, 1);
      else out.yaw = clamp(out.yaw + this.mouseAxes.x, -1, 1);
    } else {
      this.mouseAxes.x = this.mouseAxes.y = 0;
    }
    return out;
  }

  applyPreset(id) {
    this.config = presetConfig(id, this.config);
    this.save();
  }

  // Fly something else. Between a jet and a helicopter this also swaps preset, keys and mouse.
  setAircraft(type) {
    const c = this.config;
    const from = kindOf(c.jetType);
    const to = kindOf(type);
    c.jetType = type;
    if (from !== to) {
      c.profiles[from] = copyProfile(c);
      const saved = c.profiles[to];
      const fits = saved?.keys && PRESETS[saved.preset]?.kind === to;
      const fresh = presetConfig(fits ? saved.preset : '', { ...(fits ? saved : {}), jetType: type });
      if (fits) Object.assign(fresh, { custom: !!saved.custom, mouseX: saved.mouseX, keys: { ...fresh.keys, ...saved.keys } });
      if (fits) yieldNew(fresh.keys, saved.keys);
      Object.assign(c, copyProfile(fresh));
      this.reset();
    }
    this.save();
  }

  // The hangar picks an aircraft, and its paint if it has several.
  pick(id, paint) {
    const { type, paints } = ROSTER[id];
    this.config.crafts[type] = id;
    if (paints) this.config[SECTIONS[type].paint] = paint;
    this.setAircraft(type);
  }

  // Take over what another tab saved.
  reload() {
    this.config = loadConfig();
  }

  bind(action, slot, code) {
    if (code) {
      // One key does one thing: remove it from every other slot first.
      for (const [a] of ACTIONS) {
        this.config.keys[a] = this.config.keys[a].map((c) => (c === code ? null : c));
      }
    }
    this.config.keys[action][slot] = code;
    this.config.custom = true;
    this.save();
  }

  bindPad(action, code) {
    if (code) {
      for (const [a] of ACTIONS) if (this.config.pad[a] === code) this.config.pad[a] = null;
    }
    this.config.pad[action] = code;
    this.save();
  }

  resetPad() {
    this.config.pad = padBindings();
    this.save();
  }

  // Ctrl+W closes the tab everywhere but on a Mac. Chrome and Edge let a page take that key
  // over, only in full screen. risk: Ctrl is a flight key here. guard: this browser can help.
  get ctrlRisk() {
    return !IS_MAC && Object.values(this.config.keys).some((k) => k.some((c) => c && c.startsWith('Control')));
  }

  get ctrlGuard() {
    return this.ctrlRisk && typeof navigator.keyboard?.lock === 'function';
  }

  // Take over every flight key while flying, so no Ctrl shortcut reaches the browser.
  lockKeys(on) {
    if (!on) {
      navigator.keyboard?.unlock?.();
      return;
    }
    if (!this.ctrlGuard) return;
    const keys = Object.values(this.config.keys).flat().filter((c) => c && !c.startsWith('Mouse') && c !== 'Escape');
    navigator.keyboard.lock([...new Set([...keys, 'KeyW'])]).catch(() => {});
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.config));
    } catch { /* storage blocked: settings last for this visit only */ }
  }

  presetName() {
    const p = PRESETS[this.config.preset];
    return p.name + (this.config.custom ? ' (edited)' : '');
  }
}
