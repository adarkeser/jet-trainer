import * as THREE from 'three';
import { COCKPIT_LAYER, COCKPIT_VIEW_LAYER, Explosion } from './jet.js';
import { paintWith } from './stealth.js';
import { knownPaint, knownSkin } from './skins.js';
import { paintCraft } from './craft.js';
import { Targets } from './targets.js';

// Reuse the range's hit tests. Only the host awards points. Movement comes from track.js.
export class Players {
  list = [];
  hitTest = Targets.prototype.hitTest;

  constructor(scene, room, jet) {
    this.jet = jet;
    this.scene = scene;
    this.room = room;
  }

  damage(t, amount) {
    this.room.hit(this.room.id, t.slot, t.key, amount);
    return false;
  }

  // now: this frame's time in seconds
  update(dt, now) {
    const { pilots, tracks, id } = this.room;
    for (const t of this.list) {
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
      const type = p.pose[7] ? 1 : 0;
      if (!t.models[type]) {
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
      const paint = t.paints[type];
      const skin = type ? knownPaint(p.skin) : knownSkin(p.skin);
      if (paint && paint.userData.skin !== skin) {
        if (type) paintCraft(paint, 'rook', skin);
        else paintWith(paint, skin);
      }
      tracks[slot].draw(now, t.pos, t.mesh.quaternion);
      t.key = p.key;
      t.name = p.name;
      t.alive = t.mesh.visible = true;
    });
  }
}
