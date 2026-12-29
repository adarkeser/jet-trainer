// The helicopters we can fly: what each kind shoots, the view from the pilot's seat, and loading their
// models. Which ones there are is in roster.js, where their parts are in heli-looks.js, and how they fly
// in heli-physics.js.
// Nose is -Z, up is +Y, right is +X.
import * as THREE from 'three';
import { COCKPIT_LAYER, COCKPIT_VIEW_LAYER, pick } from './jet.js';
import { loadCraft, Rotorcraft } from './craft.js';
import { GlbHeli, isGlbHeli, loadGlbHeli } from './glb-heli.js';
import { HELI_LOOKS, HORNBILL_TURRET } from './heli-looks.js';
import { turnGun } from './chin-gun.js';
import { ROSTER } from './roster.js';
import { HEAVY_ROTARY, HELI_GUN, SCOUT_GUN } from './weapons.js';
import { Trail } from './vapor.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);

// What every helicopter of a kind has. rockets, rocket: how many, and which of ROCKET_KINDS. crewed: the gunner fires the gun, not the pilot. helmet: the HUD from the seat, see HELMETS in hud.js.
const KINDS = {
  heli: { first: 'rockets', gun: HELI_GUN, crewed: true, rockets: 4, rocket: 'heavy', helmet: 'attack' },
  scout: { first: 'gun', gun: SCOUT_GUN, gunName: 'Miniguns', gunShort: 'MINIGUN', rockets: 2, rocket: 'heavy', helmet: 'scout' },
};
// Single helicopters with other weapons than the rest of their kind.
const CRAFTS = {
  wren: { gun: HEAVY_ROTARY, gunName: 'Heavy rotary', gunShort: 'ROTARY', rockets: 6, rocket: 'light' },
};

// The looks of Hornbill and Wren, also for their older versions. The fields every helicopter has are
// explained in heli-looks.js.
// screens: the small green ones. shell: the outer body that would hide the view. A cabin built here
// takes its place inside.
const OURS = {
  heli: {
    muzzle: v(0, -1.08, -6.6), pod: v(2.32, -0.5, -1.75), turret: HORNBILL_TURRET,
    eye: v(0, 1.42, -2.95), pilot: v(0, 1.24, -2.75), chase: v(0, 4.8, 13),
    screens: { size: 0.27, at: [v(-0.155, 0.76, -3.69), v(0.155, 0.76, -3.69)] },
    walls: (x, z, y) => z > -6 && z < -1.6 && y < 1.75, // the body around the seats
    // The painted step between the two canopies. It would hide everything just under the horizon.
    blind: (x, z, y) => z > -4.215 && z < -4.135 && y > 0.9 && (Math.abs(x) < 0.3 || (Math.abs(x) > 0.4 && Math.abs(x) < 0.55)),
  },
  scout: {
    muzzle: v(1.17, -0.645, -1.75), pod: v(1.58, -0.66, -1.3),
    eye: v(-0.48, 0.48, -1.3), pilot: v(-0.36, 0.42, -0.78), chase: v(0, 3.5, 9.4),
    screens: { size: 0.22, at: [v(-0.125, -0.13, -1.785), v(0.125, -0.13, -1.785)] },
    shell: (x, z, y) => z < -1.1 && Math.abs(x) < 0.92 && y > -1.12,
    cabin: scoutCabin,
  },
};

// Everything the game needs to know about one helicopter of the roster.
export function helicopterSpec(id) {
  const { type } = ROSTER[id];
  const { muzzle, pod, chase, turret, ...inside } = OURS[type];
  const look = HELI_LOOKS[id];
  return { type, ...KINDS[type], ...CRAFTS[id], muzzle, pod, chase, turret, ...(look ?? inside) };
}

// Loads one helicopter. Resolves to a function that makes copies of it, which share shapes and pictures,
// or to null when a file cannot be loaded. A copy has group, spin, blades and setSkin, and turnGun if it has
// a gun that turns.
export async function loadHelicopter(id) {
  if (isGlbHeli(id)) {
    const scene = await loadGlbHeli(id);
    return scene && (() => new GlbHeli(scene));
  }
  if (id === 'heli1') {
    const { firstHelicopter } = await import('./old/first-helicopter.js');
    return () => {
      const { group, rotor, tail, ...gun } = firstHelicopter();
      return { group, blades: [], setSkin() {}, turnGun: (yaw, pitch) => turnGun(gun, yaw, pitch), spin(dt, speed = 1) {
        rotor.rotation.y += dt * Math.PI * 6.2 * speed;
        tail.rotation.y = rotor.rotation.y * 1.7;
      } };
    };
  }
  const parts = await loadCraft({ hornbill1: 'old/hornbill', wren1: 'old/wren' }[id] ?? id);
  return parts && (() => new Rotorcraft(parts));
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

const _tip = new THREE.Vector3();

export class Helicopter {
  // id: its name in roster.js
  constructor(scene, id) {
    this.id = id;
    this.spec = helicopterSpec(id);
    this.group = new THREE.Group();
    this.group.visible = false;
    this.body = null; // arrives with load
    this.effort = 0; // how hard its skill works right now, 0 to 1
    this.time = 0;
    this.trails = (this.spec.tips ?? []).map((tip) => ({ tip, trail: new Trail(scene) })); // from the wing tips in a dash
    scene.add(this.group);
  }

  // Safe to call again. Resolves to false when the model could not be loaded.
  async load() {
    if (this.body) return true;
    const make = await loadHelicopter(this.id);
    if (make && !this.body) this.build(make());
    return !!make;
  }

  build(body) {
    this.body = body;
    body.setSkin(this.skin);
    this.group.add(body.group);
    // From the seat we see the real frames and floor, without the glass and our own body.
    const { pilot } = this.spec;
    const own = (x, z, y) => Math.abs(x - pilot.x) < 0.33 && y > pilot.y - 0.75 && y < pilot.y + 0.22 && z > pilot.z - 0.36 && z < pilot.z + 0.31;
    if (body instanceof Rotorcraft) this.seatInside(body, own);
    else this.seatInGlb(body, own);
    // Solid blades right above our head block the view, so in a scout they are a faint blur from the seat.
    if (this.spec.type !== 'scout') return;
    for (const rotor of body.blades) {
      const blades = [];
      rotor.traverse((o) => { if (o.isMesh) blades.push(o); });
      for (const blade of blades) {
        blade.layers.set(COCKPIT_LAYER);
        const blur = blade.clone();
        blur.material = BLUR;
        blur.castShadow = false;
        blur.layers.set(COCKPIT_VIEW_LAYER);
        blade.parent.add(blur);
      }
    }
  }

  // The seat of a helicopter from glb-heli.js. Its cabin is modelled, so only the glass and the pilot go.
  seatInGlb({ group }, own) {
    group.updateMatrixWorld(true);
    const inverse = this.group.matrixWorld.clone().invert();
    const meshes = [];
    group.children.find((part) => part.name === 'hull')?.traverse((o) => { if (o.isMesh) meshes.push(o); });
    group.traverse((o) => { if (o.isMesh && o.material.name === 'glass') o.layers.set(COCKPIT_LAYER); });
    const at = new THREE.Vector3();
    for (const mesh of meshes) {
      if (mesh.material.name === 'glass') continue;
      // Sort the triangles into ours and the rest. Both keep the same points, only the lists differ.
      const { geometry } = mesh;
      const { position } = geometry.attributes;
      const toHull = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
      const inOwn = new Uint8Array(position.count);
      for (let i = 0; i < position.count; i++) {
        at.fromBufferAttribute(position, i).applyMatrix4(toHull);
        inOwn[i] = own(at.x, at.z, at.y);
      }
      const from = geometry.index.array;
      const lists = [[], []];
      for (let i = 0; i < from.length; i += 3) {
        const mine = inOwn[from[i]] && inOwn[from[i + 1]] && inOwn[from[i + 2]];
        lists[mine ? 1 : 0].push(from[i], from[i + 1], from[i + 2]);
      }
      if (!lists[1].length) continue;
      const part = (list) => {
        const geo = new THREE.BufferGeometry();
        for (const [name, attribute] of Object.entries(geometry.attributes)) geo.setAttribute(name, attribute);
        geo.setIndex(list);
        geo.boundingSphere = geometry.boundingSphere?.clone() ?? null;
        return geo;
      };
      const body = mesh.clone();
      body.geometry = part(lists[1]);
      body.layers.set(COCKPIT_LAYER);
      mesh.geometry = part(lists[0]);
      mesh.parent.add(body);
    }
  }

  // The seat of Hornbill and Wren.
  seatInside({ hull, materials }, own) {
    const { walls, blind = () => false, shell, cabin, screens } = this.spec;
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

  // Where the gunner points the gun, see chin-gun.js.
  turnGun(yaw, pitch) {
    this.body?.turnGun?.(yaw, pitch);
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
    this.body?.setEffort?.(this.effort);
    this.group.updateMatrixWorld();
    this.time += dt;
    for (const { tip, trail } of this.trails) trail.push(_tip.copy(tip).applyMatrix4(this.group.matrixWorld), this.effort * 1.6, this.time);
  }

  reset(fm) {
    this.group.visible = true;
    this.effort = 0;
    for (const { trail } of this.trails) trail.reset(fm.position);
    this.sync(fm);
  }

  hide() {
    this.group.visible = false;
    for (const { trail } of this.trails) trail.hide();
  }
}
