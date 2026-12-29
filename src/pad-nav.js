// Moves through a card with a controller, in the menu and in the hangar. Fixed buttons, whatever the
// flight bindings are: D-pad or left stick moves, Cross presses, left and right move a slider, the right
// stick scrolls the card. What the red tag and Circle do is up to the page.
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NAV_DIRS = {
  up: ['Pad12', 'Axis1-'],
  down: ['Pad13', 'Axis1+'],
  left: ['Pad14', 'Axis0-'],
  right: ['Pad15', 'Axis0+'],
};
const NAV_DELAY = 380; // ms before a held direction repeats
const NAV_REPEAT = 110;

const center = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
// The real checkboxes are hidden, their drawn box is the label next to them.
const rectOf = (el) => (el.classList.contains('sr') && el.nextElementSibling ? el.nextElementSibling : el).getBoundingClientRect();

export function createPadNav(root, controls, { onTag, onCircle }) {
  const nav = { dir: null, next: 0 };

  // Show the focus ring only while the controller drives the card.
  const padNavOff = () => root.classList.remove('pad-nav');
  root.addEventListener('mousemove', padNavOff);
  root.addEventListener('mousedown', padNavOff);
  addEventListener('keydown', padNavOff);

  function focusables() {
    return [...root.querySelectorAll('.card button:not([disabled]), .card a.door, .card input, .tag')]
      .filter((el) => rectOf(el).width > 0);
  }

  function focus(el) {
    root.classList.add('pad-nav');
    el.focus({ preventScroll: true });
    if (!el.classList.contains('tag')) (el.classList.contains('sr') ? el.nextElementSibling : el).scrollIntoView({ block: 'center', behavior: REDUCED_MOTION ? 'auto' : 'smooth' });
  }

  // Nearest control in a direction: distance along it, plus a penalty for drifting sideways.
  function move(dir) {
    const list = focusables();
    const cur = document.activeElement;
    if (!list.includes(cur)) {
      // First press: start at the first control in view.
      const card = root.querySelector('.card').getBoundingClientRect();
      const first = list.find((el) => rectOf(el).top >= card.top) || list[0];
      if (first) focus(first);
      return;
    }
    if (cur.type === 'range' && (dir === 'left' || dir === 'right')) {
      const step = Number(cur.step) || 0.05;
      const v = Number(cur.value) + (dir === 'right' ? step : -step);
      cur.value = Math.min(Number(cur.max), Math.max(Number(cur.min), v));
      cur.dispatchEvent(new Event('input', { bubbles: true }));
      root.classList.add('pad-nav');
      return;
    }
    const a = center(rectOf(cur));
    let best = null;
    let bestScore = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const b = center(rectOf(el));
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const along = { up: -dy, down: dy, left: -dx, right: dx }[dir];
      const across = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
      if (along <= 4) continue;
      // Left and right stay on the same line.
      if ((dir === 'left' || dir === 'right') && across > 12) continue;
      const score = along + across * (dir === 'up' || dir === 'down' ? 0.5 : 2);
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    if (best) focus(best);
  }

  // Called once per frame while the card is open.
  function update(now, dt) {
    if (!controls.gamepad || controls.padCapture) {
      nav.dir = null;
      return;
    }
    const dir = Object.keys(NAV_DIRS).find((d) => NAV_DIRS[d].some((code) => controls.padDown.has(code))) || null;
    if (dir !== nav.dir) {
      nav.dir = dir;
      if (dir) {
        move(dir);
        nav.next = now + NAV_DELAY;
      }
    } else if (dir && now >= nav.next) {
      move(dir);
      nav.next = now + NAV_REPEAT;
    }
    const pressed = controls.padPressed;
    if (pressed.has('Pad0')) {
      const el = document.activeElement;
      if (el && el.matches('.tag')) onTag();
      else if (root.contains(el) && el.type !== 'range') {
        root.classList.add('pad-nav');
        el.click();
      } else if (!root.contains(el)) move('down');
    }
    if (pressed.has('Pad1')) onCircle();
    // Right stick scrolls the card.
    const scroll = (controls.padVal.get('Axis3+') || 0) - (controls.padVal.get('Axis3-') || 0);
    if (scroll) root.querySelector('.card').scrollTop += scroll * 900 * dt;
  }

  return { update, stop: () => { nav.dir = null; } };
}
