// Every aircraft you can pick, in the order the hangar shows them. Only names and numbers: the models are
// made in jet.js (jets) and helicopter.js (helicopters).
import { PAINTS, SHELVES } from './skins.js';

// The four kinds. They fly differently. Within one kind only the look differs, except for Swift
// (JET_CRAFTS in flight.js), Stilt (PHYSICS_CRAFTS in heli-physics.js), Gannet (skills.js), Avocet
// (missiles.js) and Wren (missiles.js, and light rockets from CRAFTS in helicopter.js).
// paint: where the settings keep the paint of the one that has several.
export const SECTIONS = {
  fighter: { name: 'Stealth jets', one: 'Stealth jet', paint: 'skin' },
  attack: { name: 'Attack jets', one: 'Attack jet', paint: 'attackSkin' },
  heli: { name: 'Attack helicopters', one: 'Attack helicopter', paint: 'heliSkin' },
  scout: { name: 'Scout helicopters', one: 'Scout helicopter', paint: 'scoutSkin' },
};
export const TYPES = Object.keys(SECTIONS); // their number is what a pose carries online, see room.js

// far: how far the hangar's camera starts. floor: how high its floor is. Jets have no wheels, so they float.
// paints: without it an aircraft has only the paint it came with. old: in the archive.
const jet = (type, name, sum, more) => ({ type, name, sum, far: 29, floor: -2.4, ...more });
const heli = (type, name, sum, far, floor, more) => ({ type, name, sum, far, floor, ...more });
export const ROSTER = {
  stealth: jet('fighter', 'Stealth jet', 'Fighter', { paints: SHELVES.flatMap(({ skins }) => skins) }),
  shrike: jet('fighter', 'Shrike', 'Diamond wings, black mask', { far: 33 }),
  nightjar: jet('fighter', 'Nightjar', 'Night bomber, one big wing'),
  condor: jet('fighter', 'Condor', 'Three engines, no tail'),
  raven: jet('fighter', 'Raven', 'All flat faces, blue and violet', { far: 32 }),
  swift: jet('fighter', 'Swift', 'Fastest in a line, heavy to pitch', { far: 36 }),
  avocet: jet('fighter', 'Avocet', 'Forward-swept, lock-on missiles'),
  heron: jet('fighter', 'Heron', 'Long neck, wings in front', { far: 33 }),
  petrel: jet('fighter', 'Petrel', 'Carrier jet, bent wings'),
  kite: jet('fighter', 'Kite', 'Copper mirror, forked tail'),
  kingfisher: jet('fighter', 'Kingfisher', 'One big engine, teal and orange', { far: 32 }),

  rook: jet('attack', 'Rook', 'Twin engines, six paints', { paints: PAINTS }),
  cassowary: jet('attack', 'Cassowary', 'Tank killer'),
  shoebill: jet('attack', 'Shoebill', 'Heavy striker, two pilots'),
  caracara: jet('attack', 'Caracara', 'Forward-swept wings'),
  fregata: jet('attack', 'Fregata', 'Sea raider, twin booms'),
  ossifrage: jet('attack', 'Ossifrage', 'Bomb carrier, two pilots'),

  hornbill: heli('heli', 'Hornbill', 'All-rounder, six paints', 25, -1.84, { paints: PAINTS }),
  bateleur: heli('heli', 'Bateleur', 'Heavy gunship', 25, -1.8),
  frogmouth: heli('heli', 'Frogmouth', 'Stealth, weapons inside', 25, -1.74),
  marabou: heli('heli', 'Marabou', 'Flying tank, carries soldiers', 29, -2.32),
  skua: heli('heli', 'Skua', 'Two rotors on one mast', 27, -1.98),
  gannet: heli('heli', 'Gannet', 'Pusher propeller, can dash', 27, -1.86),

  wren: heli('scout', 'Wren', 'Light rockets, lock-on missiles', 15, -1.57, { paints: PAINTS }),
  swallow: heli('scout', 'Swallow', 'Two stacked rotors and a propeller', 20, -1.62),
  potoo: heli('scout', 'Potoo', 'Stealth, fan in the tail', 20, -1.62),
  stilt: heli('scout', 'Stilt', 'Hollow and light, the quickest one', 18, -1.89),
  lapwing: heli('scout', 'Lapwing', 'Sight ball on top, doors off', 19, -1.63),
  hoopoe: heli('scout', 'Hoopoe', 'Two leaning rotors that mesh', 18, -1.62),

  fighter2: jet('fighter', 'Fighter', 'Before the stealth jet', { old: true }),
  fighter1: jet('fighter', 'First fighter', 'October 2026', { old: true }),
  attack2: jet('attack', 'Attack jet', 'Before Rook', { old: true }),
  attack1: jet('attack', 'First attack jet', 'October 2026', { old: true }),
  hornbill1: heli('heli', 'Old Hornbill', 'Before the rebuild', 25, -1.84, { old: true }),
  heli1: heli('heli', 'First attack helicopter', 'Before Hornbill', 25, -1.85, { old: true }),
  wren1: heli('scout', 'Old Wren', 'Before the rebuild', 15, -1.57, { old: true }),
};

const FIRST = Object.fromEntries(TYPES.map((type) => [type, Object.keys(ROSTER).find((id) => ROSTER[id].type === type)]));
// This aircraft if it exists and is of this kind, else the first one of the kind.
export const knownCraft = (type, id) => (Object.hasOwn(ROSTER, id ?? '') && ROSTER[id].type === type ? id : FIRST[type]);
export const knownCrafts = (picked) => Object.fromEntries(TYPES.map((type) => [type, knownCraft(type, picked?.[type])]));
