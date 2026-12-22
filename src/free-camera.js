import * as THREE from 'three';

// A camera that flies anywhere and through everything, only with ?free in the address. For looking
// round a map and taking screenshots. The line at the bottom says where it is and where it looks,
// and ?free&at=<those five numbers> opens the same view again.
const SPEED = 90; // m/s, times 4 with Shift. The wheel changes it.
const HELP = 'Click to look around. WASD move, E up, Q down, Shift faster, wheel sets the speed. Esc frees the mouse. H hides this help.';

export function createFreeCamera({ camera, world, hide }) {
  const query = new URLSearchParams(location.search);
  if (!query.has('free')) return null;
  hide.forEach((el) => { el.style.display = 'none'; });

  // Its own layer over the game, so a click here never starts a flight.
  const layer = document.createElement('div');
  layer.style.cssText = 'position:fixed;inset:0;z-index:50;cursor:crosshair';
  const text = document.createElement('div');
  text.style.cssText = 'position:absolute;left:0;bottom:0;padding:8px 12px;background:rgba(0,0,0,.6);color:#fff;font:14px/1.5 B612,sans-serif;pointer-events:none';
  const where = document.createElement('div');
  const help = document.createElement('div');
  text.append(where, help);
  layer.append(text);
  document.body.append(layer);

  const down = new Set();
  const move = new THREE.Vector3();
  let speed = SPEED;
  let yaw = 0;
  let pitch = 0;

  // The start and every restart point, on the number keys.
  const spots = world.run ? [world.spawn, ...world.run.gates.filter((g) => g.from).map((g) => g.from)] : [];
  help.textContent = spots.length ? `${HELP} 1 to ${spots.length} jump along the run.` : HELP;
  const jump = ({ position, heading }) => {
    camera.position.copy(position);
    yaw = heading;
    pitch = 0;
  };
  const at = (query.get('at') || '').split(',').map(Number);
  if (at.length === 5 && at.every(Number.isFinite)) {
    camera.position.set(at[0], at[1], at[2]);
    yaw = THREE.MathUtils.degToRad(at[3]);
    pitch = THREE.MathUtils.degToRad(at[4]);
  } else if (world.spawn) jump(world.spawn);
  else camera.position.set(0, 500, 1600);

  const looking = () => document.pointerLockElement === layer;
  layer.addEventListener('click', () => { if (!looking()) layer.requestPointerLock(); });
  addEventListener('mousemove', (e) => {
    if (!looking()) return;
    yaw -= e.movementX * 0.002;
    pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.002, -1.55, 1.55);
  });
  layer.addEventListener('wheel', (e) => {
    e.preventDefault();
    speed = THREE.MathUtils.clamp(speed * Math.exp(-e.deltaY * 0.0015), 4, 600);
  }, { passive: false });
  // Before the game's own keys. With Cmd or Ctrl held it is a browser or screenshot shortcut.
  addEventListener('keydown', (e) => {
    e.stopImmediatePropagation();
    if (e.metaKey || e.ctrlKey || e.altKey) {
      down.clear();
      return;
    }
    down.add(e.code);
    if (e.repeat) return;
    if (e.code === 'KeyH') help.hidden = !help.hidden;
    const spot = spots[Number(/^Digit(\d)$/.exec(e.code)?.[1]) - 1];
    if (spot) jump(spot);
  }, true);
  addEventListener('keyup', (e) => {
    e.stopImmediatePropagation();
    down.delete(e.code);
  }, true);
  addEventListener('blur', () => down.clear());

  return {
    update(dt) {
      const axis = (plus, minus) => Number(down.has(plus)) - Number(down.has(minus));
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
      move.set(axis('KeyD', 'KeyA'), 0, axis('KeyS', 'KeyW')).applyQuaternion(camera.quaternion);
      move.y += axis('KeyE', 'KeyQ');
      if (move.lengthSq() > 1) move.normalize();
      const fast = down.has('ShiftLeft') || down.has('ShiftRight') ? 4 : 1;
      camera.position.addScaledVector(move, speed * fast * dt);
      camera.updateMatrixWorld();
      const degrees = (a) => Math.round(THREE.MathUtils.radToDeg(Math.atan2(Math.sin(a), Math.cos(a))));
      where.textContent = `at=${[...camera.position.toArray().map(Math.round), degrees(yaw), degrees(pitch)].join(',')}`;
    },
  };
}
