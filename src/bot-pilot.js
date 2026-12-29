// A bot that flies an attack helicopter so you can be its gunner alone: open the game with ?gunner. It
// flies calmly through the city's streets with the enemy scouts' pilot, and nothing can hit it. For
// gunner.js it looks like a friend's helicopter from players.js.
import { StreetPilot } from './enemy-helis.js';
import { Helicopter } from './helicopter.js';

export class BotPilot {
  shown = true;
  name = 'Bot';
  crashes = 0;

  // helis: the enemy scouts. The bot uses their map of the streets and keeps out of their way.
  constructor(scene, helis) {
    this.scene = scene;
    this.world = helis.world;
    this.helis = {}; // the ones flown so far, by their name in roster.js
    this.pilot = new StreetPilot(Object.assign(Object.create(helis), { flock: [], right: 0 }));
    this.pilot.home.flock.push(...helis.flock, this.pilot);
    this.pos = this.pilot.fm.position;
    this.vel = this.pilot.fm.vel;
  }

  get mesh() { return this.heli.group; }

  // Takes off in this attack helicopter.
  start(id, skin) {
    this.heli?.hide();
    this.craft = id;
    if (this.scene) {
      this.heli = this.helis[id] ??= new Helicopter(this.scene, id);
      this.heli.setSkin(skin);
      this.heli.load();
    }
    this.pilot.spawn(null);
    this.heli?.reset(this.pilot.fm);
  }

  update(dt) {
    const { pilot, world, pos } = this;
    pilot.update(dt, null);
    if (pos.y - Math.max(world.groundHeight(pos.x, pos.z), 0) < 2 || world.insideBuilding(pos, 3)) {
      this.crashes++;
      pilot.spawn(null);
    }
    this.heli?.sync(pilot.fm, null, dt);
  }

  turnGun(yaw, pitch) { this.heli?.turnGun(yaw, pitch); }

  hide() { this.heli?.hide(); }
}
