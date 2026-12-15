import * as THREE from 'three';
import { COCKPIT_LAYER, COCKPIT_VIEW_LAYER, Explosion } from './jet.js';
import { Targets } from './targets.js';

// Reuse the range's hit tests. Only the host awards points.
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

  update(dt) {
    const { pilots, id } = this.room;
    for (const t of this.list) {
      t.fx.update(dt);
      const p = pilots[t.slot];
      if (!p?.pose?.[8] || !p.hp || t.slot === id) {
        if (t.alive && p?.hp === 0) t.fx.start(t.pos);
        t.alive = t.mesh.visible = false;
      }
    }
    pilots.forEach((p, slot) => {
      if (slot === id || !p?.pose?.[8] || !p.hp) return;
      let t = this.list.find(x => x.slot === slot);
      if (!t) {
        const mesh = new THREE.Group();
        this.scene.add(mesh);
        t = { mesh, slot, pos: mesh.position, kind: 'air', radius: 6, models: [],
          next: new THREE.Vector3(), rotation: new THREE.Quaternion(), fx: new Explosion(this.scene) };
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
        });
        t.models[type] = model;
        t.mesh.add(model);
      }
      t.models.forEach((model, i) => { model.visible = i === type; });
      const blend = t.alive && t.key === p.key ? 1 - Math.exp(-dt * 24) : 1;
      t.pos.lerp(t.next.fromArray(p.pose), blend);
      t.mesh.quaternion.slerp(t.rotation.fromArray(p.pose, 3).normalize(), blend);
      t.key = p.key;
      t.alive = t.mesh.visible = true;
    });
  }
}
