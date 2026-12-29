import * as THREE from 'three';
import { COCKPIT_LAYER, COCKPIT_VIEW_LAYER, loadJet, paintJet, plainJet } from './jet.js';
import { Explosion } from './explosion.js';
import { knownPaint, knownSkin } from './skins.js';
import { knownCraft, ROSTER, TYPES } from './roster.js';
import { Targets } from './targets.js';
import { Gun } from './weapons.js';
import { ChinGun } from './chin-gun.js';
import { helicopterSpec, loadHelicopter } from './helicopter.js';
import { GUNNER } from './room.js';

const RADIUS = { fighter: 6, attack: 6, heli: 6, scout: 4.5 };

const NOTHING = { list: [], hitTest: () => null, damage: () => false };
const _at = new THREE.Vector3();
const _way = new THREE.Vector3();
const _turn = new THREE.Quaternion();

const masters = {}; // id: the promise of its files, shared by all pilots

// In the air with an aircraft of their own.
const flies = (p) => !!p?.pose?.[8] && !!p.hp && p.seat === null && p.pose[7] !== GUNNER;

// Reuse the range's hit tests. Only the host awards points. Movement comes from track.js.
export class Players {
  list = [];
  hitTest = Targets.prototype.hitTest;

  guns = []; // by slot: what a gunner in the room fires, only to look at

  constructor(scene, room, world) {
    this.scene = scene;
    this.room = room;
    this.world = world;
  }

  // The pilot whose gunner we are, as drawn here.
  ride(slot) {
    return this.list.find((t) => t.slot === slot);
  }

  // The gun lands many rounds in one frame. They go out as one message, on the next update.
  damage(t, amount) {
    t.hurt = (t.hurt || 0) + amount;
    return false;
  }

  // now: this frame's time in seconds
  // alive: it can be hit. shown: it is in the air. Our own pilot's helicopter is only shown.
  update(dt, now) {
    const { pilots, tracks, id } = this.room;
    for (const t of this.list) {
      if (t.hurt) this.room.hit(id, t.slot, t.key, t.hurt);
      t.hurt = 0;
      t.fx.update(dt);
      const p = pilots[t.slot];
      if (!flies(p) || t.slot === id) {
        if (t.shown && p?.hp === 0) t.fx.start(t.pos);
        t.alive = t.shown = t.mesh.visible = false;
      }
    }
    pilots.forEach((p, slot) => {
      if (slot === id || !flies(p) || !tracks[slot]) return;
      let t = this.list.find(x => x.slot === slot);
      if (!t) {
        const mesh = new THREE.Group();
        this.scene.add(mesh);
        t = { mesh, slot, pos: mesh.position, vel: new THREE.Vector3(), kind: 'air', radius: 6, looks: {},
          fx: new Explosion(this.scene) };
        this.list.push(t);
      }
      const type = TYPES[p.pose[7]] ?? 'fighter';
      const craft = t.craft = knownCraft(type, p.craft);
      t.heli = type === 'heli' || type === 'scout' ? type : null;
      t.radius = RADIUS[type];
      const look = t.looks[craft] ??= this.dress(t.mesh, craft);
      for (const other of Object.values(t.looks)) other.holder.visible = other === look;
      t.look = look;
      look.spin?.(dt);
      const skin = type === 'fighter' ? knownSkin(p.skin) : knownPaint(p.skin);
      if (look.setSkin && look.skin !== skin) look.setSkin(look.skin = skin);
      tracks[slot].draw(now, t.pos, t.mesh.quaternion);
      t.vel.copy(tracks[slot].samples.at(-1).vel);
      t.key = p.key;
      t.name = p.name;
      t.alive = slot !== this.room.seat;
      t.shown = t.mesh.visible = true;
    });
  }

  // The gunners in the room: turns the gun of each attack helicopter and shows what comes out of it. Their
  // own computers decide what is hit. Comes after our own aircraft has moved.
  // own: the helicopter we fly ({ position, quaternion, vel, craft }), or null. mount: our gun when we are a
  // gunner. Returns the rounds fired this frame, as [how many, how far from the camera].
  crews(dt, now, { own, mount, eye }) {
    const { pilots, tracks, id, seat } = this.room;
    const heard = [];
    pilots.forEach((p, slot) => {
      const mine = slot === id;
      const t = mine ? null : this.ride(slot);
      if (mine ? !own : !t?.shown || t.heli !== 'heli') return;
      const turn = (yaw, pitch) => (mine ? own.craft.turnGun(yaw, pitch) : t.look.turnGun?.(yaw, pitch));
      if (slot === seat && mount) return void turn(mount.yaw, mount.pitch);
      const by = pilots.findIndex((g) => g?.seat === slot);
      const pose = pilots[by]?.pose;
      if (by === id || !pose?.[8] || pose[7] !== GUNNER || !tracks[by]) return void turn(0, 0);
      const craft = mine ? own.craft.id : t.craft;
      const g = this.guns[by] ??= { gun: new Gun(this.scene, this.world), mount: new ChinGun() };
      if (g.craft !== craft) {
        const spec = helicopterSpec(craft);
        g.craft = craft;
        g.gun.setSpec({ ...spec.gun, magazine: 0 }, g.mount.setSpec(spec)); // the gunner's own computer counts the shells
      }
      tracks[by].draw(now, _at, _turn);
      const at = mine ? own.position : t.pos;
      g.mount.aim(at, mine ? own.quaternion : t.mesh.quaternion, mine ? own.vel : t.vel, _way.set(0, 0, -1).applyQuaternion(_turn));
      turn(g.mount.yaw, g.mount.pitch);
      g.live = true;
      const { shots } = g.gun.update(dt, g.mount, !!pose[14], NOTHING);
      if (shots) heard.push([shots, mine ? 0 : at.distanceTo(eye)]);
    });
    // A gunner who left: what is in the air flies on.
    for (const g of this.guns) {
      if (g && !g.live && (g.gun.bullets.length || g.gun.firing)) g.gun.update(dt, g.mount, false, NOTHING);
      if (g) g.live = false;
    }
    return heard;
  }

  // The files of an aircraft are fetched once somebody flies one. Until then only its marker shows.
  dress(parent, id) {
    const look = { holder: new THREE.Group() };
    parent.add(look.holder);
    const { type } = ROSTER[id];
    if (type === 'heli' || type === 'scout') {
      (masters[id] ??= loadHelicopter(id)).then((make) => {
        if (!make) return void delete masters[id]; // the next one tries again
        const craft = make();
        look.holder.add(craft.group);
        look.spin = (dt) => craft.spin(dt);
        look.setSkin = (name) => craft.setSkin(name);
        look.turnGun = (yaw, pitch) => craft.turnGun?.(yaw, pitch);
      });
      return look;
    }
    (masters[id] ??= loadJet(id)).then((loaded) => {
      if (!loaded) delete masters[id];
      const source = loaded ?? plainJet(type);
      const { group, mist } = source;
      // Copies share shapes and pictures, but each has its own paint.
      const paint = source.paint && (source.gray || source.paint).clone();
      const model = group.clone();
      model.children[group.children.indexOf(mist.group)].visible = false;
      model.traverse((o) => {
        if (o.layers.isEnabled(COCKPIT_VIEW_LAYER)) o.visible = false;
        if (o.layers.isEnabled(COCKPIT_LAYER)) o.layers.set(0);
        if (paint && o.material === source.paint) o.material = paint;
      });
      look.holder.add(model);
      if (paint) look.setSkin = (name) => paintJet({ paint, craft: source.craft }, name);
    });
    return look;
  }
}
