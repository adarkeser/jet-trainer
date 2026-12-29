// The gunner's seat in a friend's attack helicopter. The friend flies, we only aim and fire the gun
// under the nose. While we sit there this stands in for our own aircraft: the game asks it the same things
// it asks a flight model and a model on screen.
import * as THREE from 'three';
import { ChinGun } from './chin-gun.js';
import { helicopterSpec } from './helicopter.js';

export const SIGHT = {
  mouse: 0.0016, // radians per mouse count, not zoomed
  pad: { yaw: 1.5, pitch: 1.1 }, // radians/s with the stick all the way
  fov: 60,
  zoom: 3, // times closer while Zoom is held
};

const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.07);
const STEEP = Math.PI / 2 - 0.02;
const ON_TOP = 0.35; // m from the gun's joint up to the camera
const HIGHEST = 10 * Math.PI / 180; // how far up we can look, from the horizon and not from the helicopter's nose

export class Gunner {
  // What the game reads from a flight model.
  isHeli = true;
  position = new THREE.Vector3();
  quaternion = new THREE.Quaternion();
  vel = new THREE.Vector3();
  velDir = new THREE.Vector3(0, 0, -1);
  fwd = new THREE.Vector3(0, 0, -1); // where we aim, not where the helicopter points
  up = new THREE.Vector3(0, 1, 0);
  right = new THREE.Vector3(1, 0, 0);
  angVel = new THREE.Vector3();
  speed = 0;
  drift = 0;
  throttle = 0;
  thrust = 1;
  lift = 1;
  g = 1;
  landed = false;

  mount = new ChinGun();
  yaw = 0; // where we look, in the world, so a turn of the helicopter does not throw the sight off
  pitch = 0;
  id = null; // the helicopter's name in roster.js
  riding = false; // is our pilot in the air?
  atEdge = false; // the gun cannot turn any farther

  get kmh() { return this.speed * 3.6; }

  // A new seat. gun: ours, it takes this helicopter's 30 mm.
  sit() {
    this.id = null;
    this.riding = this.ready = false;
  }

  // Once a frame, after players.js moved the others. ride: our pilot there, or undefined.
  follow(ride, gun) {
    this.riding = !!ride?.shown;
    if (!ride) return;
    if (ride.craft !== this.id) {
      this.id = ride.craft;
      this.spec = helicopterSpec(ride.craft);
      gun.setSpec(this.spec.gun, this.mount.setSpec(this.spec));
    }
    if (!this.riding) {
      this.ready = false;
      return;
    }
    this.position.copy(ride.pos);
    this.quaternion.copy(ride.mesh.quaternion);
    this.vel.copy(ride.vel);
    this.speed = this.vel.length();
    this.velDir.copy(this.vel).normalize();
    if (!this.ready) { // it just took off: look where it flies
      this.ready = true;
      this.velDir.set(0, 0, -1).applyQuaternion(this.quaternion);
      this.yaw = Math.atan2(-this.velDir.x, -this.velDir.z);
      this.pitch = 0;
    }
  }

  // The mouse and the stick move the sight. The gun follows as far as it can, and the sight stops there too.
  aim(dt, inp, { sensGunner, invertY }) {
    if (!this.spec) return;
    const k = SIGHT.mouse * sensGunner / (inp.zoom ? SIGHT.zoom : 1);
    const stick = dt / (inp.zoom ? SIGHT.zoom : 1);
    this.yaw -= inp.mouseDX * k + inp.padRoll * SIGHT.pad.yaw * stick;
    // In flight you pull the stick back to raise the nose. Here up is up, as with the mouse.
    this.pitch -= inp.padPitch * SIGHT.pad.pitch * stick + inp.mouseDY * k * (invertY ? -1 : 1);
    this.pitch = Math.max(-STEEP, Math.min(HIGHEST, this.pitch));
    this.look();
    this.atEdge = this.mount.aim(this.position, this.quaternion, this.vel, this.fwd);
    if (!this.atEdge) return;
    this.fwd.copy(this.mount.fwd);
    this.yaw = Math.atan2(-this.fwd.x, -this.fwd.z);
    this.pitch = Math.asin(Math.max(-1, Math.min(1, this.fwd.y)));
  }

  look() {
    _quat.setFromEuler(_euler.set(this.pitch, this.yaw, 0));
    this.fwd.set(0, 0, -1).applyQuaternion(_quat);
    return _quat;
  }

  // sight: from right on top of the gun, so the shells leave from the middle of the view, else from behind
  // the helicopter. The horizon stays level.
  placeCamera(camera, { sight, zoom, dt, ground }) {
    const inside = sight && this.riding;
    camera.near = inside ? 0.3 : 1.5;
    const fov = SIGHT.fov / (zoom ? SIGHT.zoom : 1);
    camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 12));
    camera.quaternion.copy(this.look());
    if (this.spec) {
      if (inside) camera.position.copy(this.mount.position).addScaledVector(this.mount.up, ON_TOP);
      else camera.position.copy(this.spec.chase).applyQuaternion(camera.quaternion).add(this.position);
    } else camera.position.copy(this.position);
    if (!inside) {
      camera.position.y = Math.max(camera.position.y, ground(camera.position.x, camera.position.z) + 2);
      camera.quaternion.multiply(TILT);
    }
    camera.updateProjectionMatrix();
  }

  // What the game asks of the aircraft on screen. The helicopter itself is drawn by players.js.
  reset() {}
  hide() {}
  sync() {}
  setSkin() {}
  setDisplay() {}
  glassPoints() { return null; }
}
