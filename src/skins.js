// The paints for the stealth jet: id and menu name. The pictures are in models/stealth.
export const SKINS = [['gray', 'Gray'], ['koi', 'Koi'], ['dazzle', 'Dazzle'], ['moth', 'Moth'], ['primer', 'Primer'],
  ['kintsugi', 'Kintsugi'], ['night', 'Night flight'], ['thermal', 'Thermal'], ['quilt', 'Quilt'], ['cutaway', 'Cutaway']];
export const knownSkin = (id) => (SKINS.some(([known]) => known === id) ? id : 'gray');
// The paints for the attack jet and both helicopters. The pictures are in models/craft.
export const PAINTS = [['standard', 'Standard'], ['kintsugi', 'Kintsugi'], ['night', 'Night flight'], ['thermal', 'Thermal'], ['quilt', 'Quilt'], ['cutaway', 'Cutaway']];
export const knownPaint = (id) => (PAINTS.some(([known]) => known === id) ? id : 'standard');
// Another pilot's paint can be from either list, depending on the jet.
export const anySkin = (id) => (PAINTS.some(([known]) => known === id) ? id : knownSkin(id));
