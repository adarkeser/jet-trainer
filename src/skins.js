import { GROUPS } from './paints/list.js';

// The stealth jet's paints that come as pictures: id and menu name. The pictures are in models/stealth.
export const SKINS = [['gray', 'Gray'], ['koi', 'Koi'], ['dazzle', 'Dazzle'], ['moth', 'Moth'], ['primer', 'Primer'],
  ['kintsugi', 'Kintsugi'], ['night', 'Night flight'], ['thermal', 'Thermal'], ['quilt', 'Quilt'], ['cutaway', 'Cutaway']];
// All of its paints as the menu shows them. Every group after the first is drawn by src/paintshop.js.
export const SHELVES = [{ file: 'originals', name: 'Originals', skins: SKINS }, ...GROUPS];
const STEALTH = new Set(SHELVES.flatMap(({ skins }) => skins.map(([id]) => id)));
export const knownSkin = (id) => (STEALTH.has(id) ? id : 'gray');
// The paints for the attack jet and both helicopters. The pictures are in models/craft.
export const PAINTS = [['standard', 'Standard'], ['kintsugi', 'Kintsugi'], ['night', 'Night flight'], ['thermal', 'Thermal'], ['quilt', 'Quilt'], ['cutaway', 'Cutaway']];
export const knownPaint = (id) => (PAINTS.some(([known]) => known === id) ? id : 'standard');
// Another pilot's paint can be from either list, depending on the jet.
export const anySkin = (id) => (PAINTS.some(([known]) => known === id) ? id : knownSkin(id));
