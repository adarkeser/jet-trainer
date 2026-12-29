// How lock-on missiles and flares look. The fire and the smoke are the rockets' (rocket-fx.js), only
// the missile's body is its own. Explosions are the usual ones.
import * as THREE from 'three';
import { coloredMerge } from './world.js';
import { RocketFx } from './rocket-fx.js';
import { Explosion } from './explosion.js';

const LENGTH = 3.1; // m
const BLAST = 0.5; // explosion size

// A slim air to air missile, our own shape. Nose is -Z.
function missileGeometry() {
  const r = 0.085;
  const nose = -LENGTH / 2;
  const tail = LENGTH / 2;
  const tube = (r0, r1, from, to, color) => [
    new THREE.CylinderGeometry(r0, r1, to - from, 14).rotateX(-Math.PI / 2).translate(0, 0, (from + to) / 2), color,
  ];
  const parts = [
    // The glass eye that sees the heat, in a dark collar.
    [new THREE.SphereGeometry(0.052, 14, 8).translate(0, 0, nose + 0.05), '#17212b'],
    tube(0.052, 0.07, nose + 0.05, nose + 0.2, '#3a4046'),
    tube(0.07, r, nose + 0.2, nose + 0.42, '#c9ccc8'),
    tube(r, r, nose + 0.42, nose + 0.95, '#c9ccc8'),
    tube(r * 1.02, r * 1.02, nose + 0.95, nose + 1, '#c99a1e'), // the band of a live one
    tube(r, r, nose + 1, tail - 0.16, '#dcdeda'),
    tube(r * 1.02, r * 1.02, nose + 1.5, nose + 1.54, '#6b4526'),
    tube(r, r * 0.85, tail - 0.16, tail, '#4a4d4c'),
    [new THREE.CircleGeometry(0.06, 14).translate(0, 0, tail + 0.002), '#1c1917'],
  ];
  const fins = (points, color) => {
    for (let i = 0; i < 4; i++) {
      const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
      parts.push([new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false }).translate(0, 0, -0.006)
        .rotateX(Math.PI / 2).rotateZ((i * Math.PI) / 2 + Math.PI / 4), color]);
    }
  };
  fins([[0.06, nose + 0.5], [0.2, nose + 0.64], [0.2, nose + 0.7], [0.06, nose + 0.72]], '#8b908f');
  fins([[0.07, tail - 0.62], [0.3, tail - 0.26], [0.3, tail - 0.1], [0.07, tail - 0.06]], '#a5aaa7');
  return coloredMerge(parts);
}

export class MissileFx {
  constructor(scene) {
    this.fx = new RocketFx(scene, 16, { body: missileGeometry(), length: LENGTH, spin: 0, fire: 2.4, look: 'missile' });
    this.blasts = [0, 1, 2, 3].map(() => new Explosion(scene));
    this.next = 0;
  }

  reset() {
    this.fx.reset();
    for (const b of this.blasts) b.stop();
  }

  tick(dt) {
    this.fx.tick(dt);
    for (const b of this.blasts) b.update(dt);
  }

  // The motor lights.
  launch(m) {
    this.fx.launch(m, m.d, m.v);
  }

  flare(f) {
    this.fx.begin(f);
  }

  trail(r, dt) {
    this.fx.trail(r, dt);
  }

  explode(p, ground) {
    this.blasts[this.next++ % this.blasts.length].start(p, BLAST, ground);
  }

  draw(live, flares, dt) {
    this.fx.draw(live, dt, flares);
  }
}
