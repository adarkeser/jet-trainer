// The two helicopters we can fly: their looks from models/craft, the view from the pilot's seat,
// and where their guns and rocket pods are. How they fly is in heli-flight.js.
// Nose is -Z, up is +Y, right is +X.
import * as THREE from 'three';
import { COCKPIT_LAYER, COCKPIT_VIEW_LAYER, pick } from './jet.js';
import { loadCraft, Rotorcraft } from './craft.js';
import { HELI_GUN, SCOUT_GUN } from './weapons.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);

// eye: the pilot's. pilot: the helmet, so we do not look at our own head from inside.
// screens: the small green ones. chase: how far up and back the outside camera is.
// shell: the outer body that would hide the view. A cabin built here takes its place inside.
// helmet: the HUD of the seat is the one in helmet-hud.js.
export const HELICOPTERS = {
  heli: {
    craft: 'hornbill', skinKey: 'heliSkin', first: 'rockets',
    gun: HELI_GUN, muzzle: v(0, -1.08, -6.6), gunName: '30 mm gun',
    pod: v(2.32, -0.5, -1.75), rockets: 4,
    eye: v(0, 1.42, -2.95), pilot: v(0, 1.24, -2.75), chase: v(0, 4.8, 13),
    screens: { size: 0.27, at: [v(-0.155, 0.76, -3.69), v(0.155, 0.76, -3.69)] },
    walls: (x, z, y) => z > -6 && z < -1.6 && y < 1.75, // the body around the seats
    // The painted step between the two canopies. It would hide everything just under the horizon.
    blind: (x, z, y) => z > -4.215 && z < -4.135 && y > 0.9 && (Math.abs(x) < 0.3 || (Math.abs(x) > 0.4 && Math.abs(x) < 0.55)),
  },
  scout: {
    craft: 'wren', skinKey: 'scoutSkin', first: 'gun',
    gun: SCOUT_GUN, muzzle: v(1.17, -0.645, -1.75), gunName: 'Miniguns',
    pod: v(1.58, -0.66, -1.3), rockets: 2,
    eye: v(-0.48, 0.48, -1.3), pilot: v(-0.36, 0.42, -0.78), chase: v(0, 3.5, 9.4),
    screens: { size: 0.22, at: [v(-0.125, -0.13, -1.785), v(0.125, -0.13, -1.785)] },
    shell: (x, z, y) => z < -1.1 && Math.abs(x) < 0.92 && y > -1.12,
    cabin: scoutCabin,
    helmet: true,
  },
};

// The files are only loaded once somebody flies one. Resolves to null when that fails.
const files = new Map();
export function helicopterParts(type) {
  const { craft } = HELICOPTERS[type];
  if (!files.has(type)) {
    files.set(type, loadCraft(craft).then((parts) => {
      if (!parts) files.delete(type); // try again next time
      return parts;
    }));
  }
  return files.get(type);
}

const FRAME = new THREE.MeshStandardMaterial({ color: '#22251f', roughness: 0.9, metalness: 0.1 });
const BLUR = new THREE.MeshBasicMaterial({ color: '#15181a', transparent: true, opacity: 0.16, depthWrite: false });
const HOOD = new THREE.MeshStandardMaterial({ color: '#4b4334', roughness: 0.95, metalness: 0 });

// The front of the scout from inside: a thin post and rim where the glass meets the body, and a low
// dash in the middle. From the left seat the way ahead and down to the left stays open.
// The points follow the body in models/craft/wren.py (EGG).
function scoutCabin() {
  const tube = (points, radius) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, radius, 8), FRAME);
  const post = tube([v(0, -0.25, -2.6), v(0, 0.02, -2.5), v(0, 0.28, -2.2), v(0, 0.62, -1.7), v(0, 0.87, -1.1)], 0.02);
  const side = [v(0.26, -0.3, -2.5), v(0.49, -0.34, -2.2), v(0.7, -0.35, -1.7), v(0.82, -0.34, -1.1)];
  const rim = tube([...side.map((p) => v(-p.x, p.y, p.z)).reverse(), v(0, -0.27, -2.6), ...side], 0.018);

  const outline = new THREE.Shape();
  outline.moveTo(-0.3, -0.27);
  outline.bezierCurveTo(-0.31, -0.1, -0.27, -0.01, -0.15, 0);
  outline.lineTo(0.15, 0);
  outline.bezierCurveTo(0.27, -0.01, 0.31, -0.1, 0.3, -0.27);
  const hood = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.3, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 10 }), HOOD);
  hood.position.set(0, 0.01, -2.11);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.6), FRAME);
  stand.position.set(0, -0.43, -1.8);
  return [post, rim, hood, stand];
}

const WALL = new THREE.MeshStandardMaterial({ color: '#25292c', roughness: 0.9, metalness: 0.1, side: THREE.BackSide });

export class Helicopter {
  constructor(scene, type) {
    this.type = type;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.body = null; // arrives with load
    scene.add(this.group);
  }

  // Safe to call again. Resolves to false when the model could not be loaded.
  async load() {
    if (this.body) return true;
    const parts = await helicopterParts(this.type);
    if (parts && !this.body) this.build(parts);
    return !!parts;
  }

  build(parts) {
    const { pilot, walls, blind = () => false, shell, cabin, screens } = HELICOPTERS[this.type];
    this.body = new Rotorcraft(parts);
    this.body.setSkin(this.skin);
    this.group.add(this.body.group);

    // From the seat we see the real frames and floor, without the glass and our own body.
    const { hull, materials } = this.body;
    const own = (x, z, y) => Math.abs(x - pilot.x) < 0.33 && y > pilot.y - 0.75 && y < pilot.y + 0.22 && z > pilot.z - 0.36 && z < pilot.z + 0.31;
    // Moves the triangles that pass the test to a copy which only the outside view draws.
    const outside = (mesh, test) => {
      const copy = mesh.clone();
      copy.geometry = pick(mesh.geometry, test);
      copy.layers.set(COCKPIT_LAYER);
      mesh.geometry = pick(mesh.geometry, (...at) => !test(...at));
      hull.add(copy);
    };
    for (const mesh of [...hull.children]) {
      if (mesh.material === materials.glass) mesh.layers.set(COCKPIT_LAYER);
      else if (mesh.material === materials.plain) outside(mesh, shell ? (...at) => own(...at) || shell(...at) : own);
      else if (shell && mesh.material === materials.paint) outside(mesh, shell);
      else if (walls && mesh.material === materials.paint) {
        outside(mesh, blind);
        // The body has no inside, so without these we would look out through it.
        const inside = new THREE.Mesh(pick(mesh.geometry, walls), WALL);
        inside.layers.set(COCKPIT_VIEW_LAYER);
        hull.add(inside);
      }
    }

    if (cabin) {
      for (const mesh of cabin()) {
        mesh.receiveShadow = true;
        mesh.layers.set(COCKPIT_VIEW_LAYER);
        hull.add(mesh);
      }
      // Solid blades right above our head block the view, so from the seat they are a faint blur.
      for (const blade of [...this.body.rotor.children]) {
        blade.layers.set(COCKPIT_LAYER);
        const blur = new THREE.Mesh(blade.geometry, BLUR);
        blur.layers.set(COCKPIT_VIEW_LAYER);
        this.body.rotor.add(blur);
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 200;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.display = { canvas, texture };
    const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    for (const at of screens.at) {
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(screens.size, screens.size * 0.625), material);
      screen.position.copy(at);
      screen.layers.set(COCKPIT_VIEW_LAYER);
      hull.add(screen);
    }
  }

  setSkin(name) {
    this.skin = name;
    this.body?.setSkin(name);
  }

  // No HUD glass here: the symbols are in the pilot's helmet, so the HUD uses the whole screen.
  glassPoints() {
    return null;
  }

  setDisplay(lines) {
    if (!this.display) return;
    const { canvas, texture } = this.display;
    const g = canvas.getContext('2d');
    g.fillStyle = '#020702';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = '#7dff6a';
    g.font = 'bold 30px "B612 Mono", monospace';
    g.textBaseline = 'top';
    lines.slice(0, 5).forEach((l, i) => g.fillText(l, 14, 12 + i * 37));
    texture.needsUpdate = true;
  }

  sync(fm, cmd, dt = 0) {
    this.group.position.copy(fm.position);
    this.group.quaternion.copy(fm.quaternion);
    this.body?.spin(dt, fm.rotor);
    this.group.updateMatrixWorld();
  }

  reset(fm) {
    this.group.visible = true;
    this.sync(fm);
  }

  hide() {
    this.group.visible = false;
  }
}
