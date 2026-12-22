import * as THREE from 'three';
import { COCKPIT_LAYER, COCKPIT_VIEW_LAYER, Explosion } from './jet.js';
import { paintWith } from './stealth.js';
import { knownPaint, knownSkin } from './skins.js';
import { paintCraft, Rotorcraft } from './craft.js';
import { helicopterParts } from './helicopter.js';
import { Targets } from './targets.js';

const HELIS = [null, null, 'heli', 'scout']; // by the number in a pose
const RADIUS = [6, 6, 6, 4.5];

// Reuse the range's hit tests. Only the host awards points. Movement comes from track.js.
export class Players {
  list = [];
  hitTest = Targets.prototype.hitTest;

  constructor(scene, room, jet) {
    this.jet = jet;
    this.scene = scene;
    this.room = room;
  }

  // The gun lands many rounds in one frame. They go out as one message, on the next update.
  damage(t, amount) {
    t.hurt = (t.hurt || 0) + amount;
    return false;
  }

  // now: this frame's time in seconds
  update(dt, now) {
    const { pilots, tracks, id } = this.room;
    for (const t of this.list) {
      if (t.hurt) this.room.hit(id, t.slot, t.key, t.hurt);
      t.hurt = 0;
      t.fx.update(dt);
      const p = pilots[t.slot];
      if (!p?.pose?.[8] || !p.hp || t.slot === id) {
        if (t.alive && p?.hp === 0) t.fx.start(t.pos);
        t.alive = t.mesh.visible = false;
      }
    }
    pilots.forEach((p, slot) => {
      if (slot === id || !p?.pose?.[8] || !p.hp || !tracks[slot]) return;
      let t = this.list.find(x => x.slot === slot);
      if (!t) {
        const mesh = new THREE.Group();
        this.scene.add(mesh);
        t = { mesh, slot, pos: mesh.position, kind: 'air', radius: 6, models: [], paints: [],
          fx: new Explosion(this.scene) };
        this.list.push(t);
      }
      const type = HELIS[p.pose[7]] ? p.pose[7] : p.pose[7] ? 1 : 0;
      t.heli = HELIS[type];
      t.radius = RADIUS[type];
      if (t.heli && !t.models[type]) this.helicopter(t, type);
      else if (!t.models[type]) {
        // Share geometry and textures. The camera only switches layers on our own jet.
        const source = type ? this.jet.models.attack : this.jet.models.fighter;
        const model = source.group.clone();
        model.children[source.group.children.indexOf(source.mist.group)].visible = false;
        model.traverse(o => {
          if (o.layers.isEnabled(COCKPIT_VIEW_LAYER)) o.visible = false;
          if (o.layers.isEnabled(COCKPIT_LAYER)) o.layers.set(0);
          if (source.paint && o.material === source.paint) o.material = t.paints[type] ??= (source.gray || source.paint).clone();
        });
        t.models[type] = model;
        t.mesh.add(model);
      }
      t.models.forEach((model, i) => { model.visible = i === type; });
      t.rotors?.[type]?.spin(dt);
      const paint = t.paints[type];
      const skin = type ? knownPaint(p.skin) : knownSkin(p.skin);
      if (paint && paint.userData.skin !== skin) {
        if (type) paintCraft(paint, t.rotors?.[type]?.craft || 'rook', skin);
        else paintWith(paint, skin);
      }
      tracks[slot].draw(now, t.pos, t.mesh.quaternion);
      t.key = p.key;
      t.name = p.name;
      t.alive = t.mesh.visible = true;
    });
  }

  // The files of a helicopter are fetched once somebody flies one. Until then only its marker shows.
  helicopter(t, type) {
    const holder = t.models[type] = new THREE.Group();
    t.mesh.add(holder);
    helicopterParts(t.heli).then((parts) => {
      if (!parts) return;
      const craft = new Rotorcraft(parts);
      holder.add(craft.group);
      (t.rotors ??= [])[type] = craft;
      t.paints[type] = craft.materials.paint;
    });
  }
}
