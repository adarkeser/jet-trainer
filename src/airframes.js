// Hand-shaped fuselage sections. Each row runs from the centreline across
// the upper skin to the outer chine. The belly returns to the centreline.
import * as THREE from 'three';

// z, half width, heights at successive fractions of the width, belly depth
const fighter = [
  [-9.6, .015, -.13,-.13,-.13,-.13,-.13,-.13,-.14, .15],
  [-9.2, .36, .12,.11,.10,.07,.01,-.04,-.10, .30],
  [-8.4, .64, .37,.36,.33,.27,.15,.06,-.06, .47],
  [-7.2, .85, .57,.56,.52,.43,.28,.13,-.01, .62],
  [-6.1, 1.02, .70,.69,.65,.54,.34,.16,.03, .71],
  [-5.1, 1.24, .75,.74,.70,.59,.36,.18,.08, .78],
  [-4.15, 1.81, .81,.79,.72,.49,.30,.19,.11, .81],
  [-3.35, 2.31, .91,.87,.71,.47,.34,.24,.13, .85],
  [-2.1, 2.45, 1.01,.95,.78,.62,.41,.23,.08, .94],
  [-.4, 2.54, .92,.91,.87,.76,.48,.23,.07, 1.0],
  // Carry the spine back between the engines. Only a shallow dip separates
  // the two shoulders as they taper into the exhaust housings.
  [1.5, 2.55, .86,.86,.85,.78,.49,.22,.05, 1.02],
  [3.6, 2.37, .79,.79,.81,.78,.54,.24,.04, .98],
  [5.1, 2.13, .70,.71,.76,.75,.56,.29,.05, .92],
  [6.6, 1.94, .60,.62,.69,.69,.55,.31,.03, .86],
  [7.06, 1.77, .54,.56,.64,.64,.52,.32,.02, .76],
  [7.44, 1.61, .45,.47,.55,.55,.46,.29,0, .55],
];

const attack = [
  [-9.6,.012, -.16,-.16,-.16,-.16,-.16,-.16,-.17,.18],
  [-8.8,.26, .10,.10,.08,.05,0,-.05,-.13,.36],
  [-7.55,.58, .45,.44,.41,.35,.24,.12,-.06,.57],
  [-6.35,.76, .64,.63,.59,.52,.39,.23,-.02,.71],
  [-5,.86, .71,.70,.67,.60,.46,.30,0,.83],
  [-3.9,.94, .79,.77,.73,.64,.49,.33,.02,.87],
  [-3.1,1.05, 1.12,1.09,1.01,.78,.53,.32,.03,.90],
  [-2,1.51, 1.21,1.15,.86,.72,.63,.36,.02,.95],
  [-.6,1.94, 1.19,1.11,.74,.79,.46,.22,.01,1.03],
  [1.3,2.26, 1.14,1.05,.77,.78,.32,.17,0,1.06],
  [3.2,2.35, 1.09,1.01,.79,.68,.21,.09,0,1.05],
  [4.55,2.03, 1.04,.99,.80,.63,.19,.07,0,1.01],
  [5.64,1.41, 1.01,.98,.84,.70,.42,.22,0,.98],
  [6.52,1.2, .98,.95,.84,.69,.54,.33,0,.96],
  [7.44,1.04, .91,.89,.83,.71,.52,.30,0,.94],
  [8.43,.82, .80,.79,.75,.66,.51,.30,-.02,.84],
];

export function body(isAttack) {
  const rows = isAttack ? attack : fighter;
  const fractions = [0, .16, .34, .55, .77, .92, 1];
  const rings = rows.map(([z, width, ...heights]) => {
    const depth = heights.pop();
    const half = fractions.map((f, i) => new THREE.Vector3(width * f, heights[i], z));
    const edge = heights.at(-1);
    for (let i = 1; i <= 7; i++) {
      const a = i * Math.PI / 14;
      const x = width * Math.cos(a);
      // Keep the belly narrow where the upper skin flares into the wing.
      const flare = isAttack ? THREE.MathUtils.smoothstep(width, 1.4, 2.2) : 0;
      const y = edge - (depth + edge) * Math.sin(a) ** (1 + 2.6 * flare);
      half.push(new THREE.Vector3(i === 7 ? 0 : x, y, z));
    }
    return [...half, ...half.slice(1, -1).reverse().map(p => new THREE.Vector3(-p.x, p.y, z))];
  });
  // Interpolate lengthwise first, then around each closed cross section.
  const rails = rings[0].map((_, i) => new THREE.CatmullRomCurve3(rings.map(r => r[i])));
  const steps = (rows.length - 1) * 4;
  const count = rails.length * 3;
  const pos = [], idx = [];
  for (let j = 0; j <= steps; j++) {
    const loop = new THREE.CatmullRomCurve3(rails.map(r => r.getPoint(j / steps)), true);
    for (let i = 0; i < count; i++) {
      pos.push(...loop.getPoint(i / count).toArray());
      if (!j) continue;
      const a = (j - 1) * count + i;
      const b = (j - 1) * count + (i + 1) % count;
      idx.push(a, a + count, b, b, a + count, b + count);
    }
  }
  for (const base of [0, steps * count]) {
    for (let i = 1; i < count - 1; i++) {
      if (base) idx.push(base, base + i + 1, base + i);
      else idx.push(0, i, i + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
