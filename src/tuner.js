import { MIX } from './audio.js';
import { PHYSICS_CRAFTS, PHYSICS_TYPES } from './heli-physics.js';
import { SKILLS } from './skills.js';

// Look and sound tuner, only shown with ?tune in the address. Drag the sliders while flying (Esc first to
// free the mouse), then "Copy values" and paste them to make them the defaults in DEFAULT_LOOK
// (src/world.js), MIX (src/audio.js) and PHYSICS (src/heli-physics.js). Sound is off in the menu: set it, then fly to hear it.
const KEY = 'jet-trainer.tune';
const MIX_KEY = 'jet-trainer.mix';
const HELI_KEY = 'jet-trainer.heli-moved-v2'; // only the sliders that were moved, so new defaults reach the rest
const HIDDEN_KEY = 'jet-trainer.tune-hidden';

const SLIDERS = [
  ['exposure', 'Exposure', 0.3, 2.5, 0.01],
  ['sun', 'Sun', 0, 8, 0.05],
  ['ambient', 'Sky fill', 0, 2.5, 0.01],
  ['hazeDensity', 'Haze', 0, 0.0005, 0.000005],
  ['hazeFalloff', 'Haze height falloff', 0.0001, 0.004, 0.00005],
  ['cloudOpacity', 'Clouds', 0, 1, 0.01],
  ['bloom', 'Bloom (High)', 0, 2, 0.01],
];
const SOUNDS = [
  ['master', 'All sound'], ['engine', 'Engine'], ['rotor', 'Rotor'], ['wind', 'Wind'], ['strain', 'Shaking in turns'],
  ['near', 'Ground and walls'], ['gun', 'Gun'], ['hits', 'Hits and kills'], ['jets', 'Other jets'], ['blasts', 'Explosions'], ['alarms', 'Lock and missile tones'],
];
// The helicopter flight model, one set for each kind and one for Stilt.
const HELI = [
  ['gravity', 'Gravity', 8, 40, 0.5],
  ['power', 'Rotor power (W)', 1.5, 8, 0.1],
  ['sink', 'Push down (S)', 0, 4, 0.1],
  ['sinkMax', 'S push ends at', 10, 120, 1],
  ['climbMax', 'W climb ends at (0: no limit)', 0, 120, 1],
  ['spool', 'W and S snap', 1, 30, 0.1],
  ['swing', 'Sideways push', 1, 3, 0.05],
  ['washout', 'Rotor push ends at', 150, 500, 5],
  ['airNose', 'Air drag, nose', 0.0003, 0.003, 0.00005],
  ['airSide', 'Air drag, side', 0.001, 0.03, 0.0005],
  ['airBelly', 'Air drag, belly', 0.002, 0.04, 0.0005],
  ['tail', 'Wind on the tail', 0, 0.6, 0.01],
  ['pitchRate', 'Pitch speed', 20, 120, 1],
  ['rollRate', 'Roll speed', 30, 180, 1],
  ['yawRate', 'Yaw speed', 30, 150, 1],
  ['pitchWeight', 'Pitch snap', 1, 10, 0.1],
  ['rollWeight', 'Roll snap', 1, 10, 0.1],
  ['mouse', 'Mouse calmness', 500, 5000, 50],
  ['gunDrift', 'Bullet drift', 0, 1, 0.05],
];
const COLORS = [
  ['haze', 'Haze color'],
  ['zenith', 'Sky overhead'],
];

const DASH = [
  ['kick', 'Dash speed', 10, 200, 1],
  ['time', 'Dash length', 0.2, 2, 0.05],
  ['wait', 'Wait after it', 0, 20, 0.5],
];
// What the Which list can show. The dash is a set of its own.
const SETS = { ...PHYSICS_TYPES, ...PHYSICS_CRAFTS, dash: SKILLS.gannet };

export function createTuner({ world, graphics, sfx, time, heli }) {
  if (!new URLSearchParams(location.search).has('tune')) return;
  // What the reset buttons go back to. Copied before saved values are put on top.
  const usual = JSON.parse(JSON.stringify({ look: world.look, mix: MIX, heli: SETS }));
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved) apply(saved);
    Object.assign(MIX, JSON.parse(localStorage.getItem(MIX_KEY)));
    const moved = JSON.parse(localStorage.getItem(HELI_KEY));
    for (const type in SETS) Object.assign(SETS[type], moved?.[type]);
  } catch { /* no saved tuning */ }

  function saveHeli() {
    const moved = {};
    for (const type in SETS) {
      moved[type] = Object.fromEntries(Object.entries(SETS[type]).filter(([k, v]) => v !== usual.heli[type][k]));
    }
    try {
      localStorage.setItem(HELI_KEY, JSON.stringify(moved));
    } catch { /* storage blocked */ }
  }

  function apply(values) {
    world.setLook(values);
    graphics.setBloom(world.look.bloom);
    clearTimeout(apply.timer);
    apply.timer = setTimeout(() => world.bakeEnvironment(), 150);
    try {
      localStorage.setItem(KEY, JSON.stringify(world.look));
    } catch { /* storage blocked */ }
  }

  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:10;width:326px;padding:12px;background:rgba(236,238,232,.96);color:#1c1f1d;font:12px B612,system-ui;max-height:calc(100vh - 48px);overflow:auto;border-radius:4px;box-shadow:0 6px 20px rgba(0,0,0,.3)';
  const row = (label, input, reset = true) => `<label style="display:grid;grid-template-columns:1fr 130px 52px 20px;gap:6px;align-items:center;margin:4px 0">${label}${input}${reset ? `<button type="button" data-back title="Reset" aria-label="Reset ${label}" style="padding:0;height:20px;line-height:1">↺</button>` : ''}</label>`;
  const look = world.look;
  panel.innerHTML = `
    <button type="button" data-hide style="position:sticky;top:0;z-index:1;float:right">Hide</button>
    <b style="font-size:13px">Game</b>
    ${row('Game speed', '<input type="range" data-speed min="0.05" max="1" step="0.05" value="1"><span data-v="speed">1</span>')}
    <b style="display:block;font-size:13px;margin-top:10px">Look</b>
    ${row('Tone mapping', `<select data-k="toneMapping">${['neutral', 'agx', 'aces'].map((t) => `<option ${look.toneMapping === t ? 'selected' : ''}>${t}</option>`).join('')}</select><span></span>`)}
    ${SLIDERS.map(([k, label, min, max, step]) => row(label, `<input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${look[k]}"><span data-v="${k}">${look[k]}</span>`)).join('')}
    ${COLORS.map(([k, label]) => row(label, `<input type="color" data-k="${k}" value="${look[k]}"><span></span>`)).join('')}
    <b style="display:block;font-size:13px;margin-top:10px">Sound</b>
    ${SOUNDS.map(([k, label]) => row(label, `<input type="range" data-mix="${k}" min="0" max="2" step="0.05" value="${MIX[k]}"><span data-v="${k}">${MIX[k]}</span>`)).join('')}
    <b style="display:block;font-size:13px;margin-top:10px">Helicopter</b>
    ${row('Which', `<select data-heli-type><option value="scout">Scout</option><option value="stilt" ${heli === 'stilt' ? 'selected' : ''}>Stilt</option><option value="heli" ${heli === 'heli' ? 'selected' : ''}>Attack</option><option value="dash">Gannet's dash</option></select><span></span>`, false)}
    <div data-heli-rows></div>
    <div style="display:flex;gap:8px;margin-top:8px">
      <button data-copy>Copy values</button><button data-reset>Reset all</button>
    </div>`;
  document.body.appendChild(panel);
  // Hidden, only a small button is left in the corner beside the radar.
  const opener = document.createElement('button');
  opener.type = 'button';
  opener.textContent = 'Sliders';
  opener.style.cssText = 'position:fixed;right:6px;bottom:6px;z-index:10;font:11px B612,system-ui';
  document.body.appendChild(opener);
  const showPanel = (open) => {
    panel.style.display = open ? '' : 'none';
    opener.style.display = open ? 'none' : '';
    try {
      localStorage.setItem(HIDDEN_KEY, open ? '' : '1');
    } catch { /* storage blocked */ }
  };
  let hidden = false;
  try {
    hidden = !!localStorage.getItem(HIDDEN_KEY);
  } catch { /* storage blocked */ }
  showPanel(!hidden);
  opener.addEventListener('click', () => showPanel(true));
  panel.querySelector('[data-hide]').addEventListener('click', () => showPanel(false));
  const heliType = panel.querySelector('[data-heli-type]');
  const numbers = () => SETS[heliType.value]; // what the sliders show and change
  const showHeli = () => {
    const P = numbers();
    panel.querySelector('[data-heli-rows]').innerHTML = (heliType.value === 'dash' ? DASH : HELI).map(([k, label, min, max, step]) => row(label, `<input type="range" data-heli="${k}" min="${min}" max="${max}" step="${step}" value="${P[k]}"><span data-v="${k}">${P[k]}</span>`)).join('');
  };
  // The value a slider starts from, and a reset button that is only on when its slider has moved.
  const usualFor = ({ k, mix, heli: number, speed }) => (speed !== undefined ? 1 : number ? usual.heli[heliType.value][number] : mix ? usual.mix[mix] : usual.look[k]);
  const field = (button) => button.parentElement.querySelector('[data-k], [data-mix], [data-heli], [data-speed]');
  const showResets = () => {
    for (const b of panel.querySelectorAll('[data-back]')) {
      const { k, mix, heli: number, speed } = field(b).dataset;
      const now = speed !== undefined ? time.speed : number ? numbers()[number] : mix ? MIX[mix] : world.look[k];
      b.disabled = now === usualFor(field(b).dataset);
    }
  };
  const pickHeli = () => {
    showHeli();
    showResets();
  };
  pickHeli();
  heliType.addEventListener('change', pickHeli);
  panel.addEventListener('click', (e) => {
    if (!('back' in e.target.dataset)) return;
    const input = field(e.target);
    input.value = usualFor(input.dataset);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  panel.addEventListener('input', (e) => {
    const { k, mix, heli: number, speed } = e.target.dataset;
    if (speed !== undefined) { // not saved: a reload is back at normal speed
      time.speed = Number(e.target.value);
      panel.querySelector('[data-v="speed"]').textContent = time.speed;
      return;
    }
    if (number) {
      const P = numbers();
      P[number] = Number(e.target.value);
      panel.querySelector(`[data-v="${number}"]`).textContent = P[number];
      saveHeli();
      return;
    }
    if (mix) {
      MIX[mix] = Number(e.target.value);
      panel.querySelector(`[data-v="${mix}"]`).textContent = MIX[mix];
      sfx.setEnabled(sfx.enabled);
      try {
        localStorage.setItem(MIX_KEY, JSON.stringify(MIX));
      } catch { /* storage blocked */ }
      return;
    }
    if (!k) return;
    const value = e.target.type === 'range' ? Number(e.target.value) : e.target.value;
    const label = panel.querySelector(`[data-v="${k}"]`);
    if (label) label.textContent = value;
    apply({ [k]: value });
  });
  panel.addEventListener('input', showResets); // after the values above have changed
  panel.querySelector('[data-copy]').addEventListener('click', async (e) => {
    const text = JSON.stringify({ look: world.look, sound: MIX, helicopter: SETS }, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      e.target.textContent = 'Copied';
    } catch {
      prompt('Copy these values', text);
    }
  });
  panel.querySelector('[data-reset]').addEventListener('click', () => {
    try {
      localStorage.removeItem(KEY);
      localStorage.removeItem(MIX_KEY);
      localStorage.removeItem(HELI_KEY);
    } catch { /* storage blocked */ }
    location.reload();
  });
}
