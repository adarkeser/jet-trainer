// The stealth jet's paints in the menu and in the hangar: the groups by name, then every paint of the open
// group as a small jet seen from above. The small jets are made by models/stealth/chips.html.
import { SHELVES } from './skins.js';

const sheet = (file) => new URL(`../models/stealth/chips/${file}.webp`, import.meta.url).href;
const shelfOf = (skin) => SHELVES.find(({ skins }) => skins.some(([id]) => id === skin)).file;

let open = null; // the group the player opened; until then it is the one the picked paint is in
export const openShelf = (file) => { open = file; };

// name: the data attribute a paint's button gets ('skin' in the menu, 'paint' in the hangar)
export function paintChart(skin, name) {
  const file = open ?? shelfOf(skin);
  const { skins } = SHELVES.find((s) => s.file === file);
  return `
    <div class="shelves" role="group" aria-label="Kind of paint">${SHELVES.map((s) => `<button class="shelf" data-shelf="${s.file}" aria-pressed="${s.file === file}">${s.name}</button>`).join('')}</div>
    <div class="chips" role="group" aria-label="Paint">${skins.map(([id, label], i) => `
      <button class="chip" data-${name}="${id}" aria-pressed="${id === skin}">
        <span class="chip-jet" style="background-image: url('${sheet(file)}'); background-size: ${skins.length * 100}% 100%; background-position: ${i / (skins.length - 1) * 100}% 0"></span>
        <span class="chip-name">${label}</span>
      </button>`).join('')}
    </div>`;
}
