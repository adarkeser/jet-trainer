// The paint is drawn in the flat plan of each surface. Coordinates are in
// metres, so fasteners and edge strips stay the same size out to the tip.
import * as THREE from 'three';

export function surfaceMap(geometry, attack, tail) {
  const { span, rootLE, rootChord, tipLE, tipChord, cuts } = geometry.userData;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = tail ? 512 : 1024;
  const ctx = canvas.getContext('2d');
  const scale = canvas.width / 12;
  ctx.scale(scale, scale);
  ctx.translate(0, 3.5);
  ctx.fillStyle = 'white';
  ctx.fillRect(0, -3.5, 12, 12);
  const ink = '#30373e';
  const lead = x => rootLE + (tipLE - rootLE) * x / span;
  const aft = x => lead(x) + rootChord + (tipChord - rootChord) * x / span;
  function path(points, color, width = 0) {
    ctx.beginPath();
    for (const [x, z] of points) ctx.lineTo(x, z);
    if (width) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  function strip(edge, start, end, offset, width, color) {
    path([[start, edge(start) + offset], [end, edge(end) + offset]], color, width);
  }
  if (tail && attack) {
    ctx.fillStyle = '#162f27';
    ctx.fillRect(0, 0, span, 9);
    ctx.save();
    ctx.translate(1.49, 6.78);
    path([[0, -0.94], [0.59, 0], [0, 0.94], [-0.59, 0]], '#ffd73b');
    ctx.beginPath();
    ctx.arc(0, 0, 0.345, 0, 2 * Math.PI);
    ctx.fillStyle = '#152954';
    ctx.fill();
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(0.09, -0.38);
    ctx.quadraticCurveTo(0.12, 0, -0.14, 0.36);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.067;
    ctx.stroke();
    ctx.restore();
  } else if (tail) {
    path([[span - 0.83, 1], [span, 1], [span, 9], [span - 0.83, 9]], '#49545f');
    path([[span - 0.72, 1], [span - 0.72, 9]], '#c3a36a', 0.085);
    ctx.save();
    ctx.translate(span - 1.19, aft(span - 1.19) - 1.66);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#525b62';
    ctx.font = 'bold 0.5px monospace';
    ctx.fillText('101', 0, 0);
    ctx.restore();
  } else {
    // Original compass insignia.
    const x = span * 0.71;
    ctx.save();
    ctx.translate(x, lead(x) + 1.28);
    ctx.fillStyle = '#777f86';
    ctx.beginPath();
    ctx.arc(0, 0, 0.32, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      path([[0, -0.43], [0.09, 0], [-0.09, 0]], '#e1e5e6');
      ctx.rotate(Math.PI / 2);
    }
    ctx.restore();
    for (const x of [1.4, 2.55, 3.6, 5.25]) {
      const z = lead(x) + 0.67;
      ctx.strokeStyle = '#858b90';
      ctx.lineWidth = 0.015;
      ctx.beginPath();
      ctx.roundRect(x - 0.12, z, 0.24, 0.32, 0.045);
      ctx.stroke();
      ctx.fillStyle = '#666c70';
      ctx.fillRect(x - 0.065, z + 0.09, 0.13, 0.035);
    }
    strip(lead, 0, span, 0.37, 0.023, '#656a70');
    strip(lead, 0, span, 0.41, 0.01, '#74787a');
  }
  // Follow the real panel boundaries on the fighter. The delta and single fin have painted seams.
  const hinge = x => aft(x) - (tail ? 0.57 : 0.96 - x * 0.085);
  const seam = x => ({ x, front: lead(x), back: aft(x), z: hinge(x) });
  const joints = cuts ?? [seam(0), seam(span)];
  for (let i = 1; i < joints.length; i++) {
    const a = joints[i - 1], b = joints[i];
    const line = x => a.z + (b.z - a.z) * (x - a.x) / (b.x - a.x);
    if (cuts) path([[a.x, a.z], [b.x, b.z], [b.x, b.back], [a.x, a.back]], '#d7dadd');
    strip(line, a.x, b.x, 0, 0.042, ink);
    strip(line, a.x, b.x, 0.056, 0.025, '#93999e');
    for (let x = a.x; x < b.x; x += 0.085) {
      ctx.fillStyle = '#69717a';
      ctx.fillRect(x, line(x) - 0.062, 0.024, 0.024);
    }
  }
  const ribs = cuts ?? [span * 0.26, span * 0.58, span * 0.91].map(seam);
  for (const { x, front, back, z } of ribs) {
    path([[x, z], [x, back]], ink, 0.04);
    path([[x, front], [x, z]], '#b6bdc2', 0.012);
  }
  return paintMap(canvas);
}

// Dark edge strips wrap the clipped tips and follow the crank in the trailing edge.
export function stabilatorMap(sections) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.scale(102.4, 102.4);
  ctx.translate(0.25, 2.25);
  ctx.fillStyle = '#edf0f1';
  ctx.fillRect(-0.25, -2.25, 5, 5);
  ctx.beginPath();
  for (const [x, z] of sections) ctx.lineTo(x, z);
  for (let i = sections.length - 1; i >= 0; i--) ctx.lineTo(sections[i][0], sections[i][2]);
  ctx.closePath();
  ctx.lineJoin = 'bevel';
  for (const [width, color] of [[0.46, '#69737c'], [0.39, '#abb3b8'], [0.34, '#757e87']]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  return paintMap(canvas);
}

function paintMap(canvas) {
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Narrow dorsal panels, vents and inspection covers follow the curved upper skin.
export function dorsalMap(attack) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, 512, 2048);
  ctx.translate(256, 1024);
  ctx.scale(102.4, 102.4);
  function hatch(x, z, w, h, fill, radius = 0.05) {
    ctx.beginPath();
    ctx.roundRect(x - w / 2, z - h / 2, w, h, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 0.016;
    ctx.strokeStyle = '#808891';
    ctx.stroke();
  }
  hatch(0, -1.04, 0.58, 1.12, '#d6d8da');
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = '#484d53';
    ctx.fillRect(-0.18, -1.44 + 0.17 * i, 0.36, 0.085);
  }
  hatch(0, 1.45, 0.39, 1.75, '#f5f5f5');
  hatch(0, 0.68, 0.31, 0.17, '#686e75');
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    const x = attack ? 0.66 : 1.06;
    for (let i = 0; i < 6; i++) {
      const z = -2 + i * 1.48;
      hatch(x, z, 0.29, 0.45, i === 0 ? '#767d82' : '#e3e5e6');
      ctx.fillStyle = '#858d92';
      ctx.fillRect(x - 0.07, z - 0.08, 0.14, 0.044);
    }
    ctx.strokeStyle = '#a6aab0';
    ctx.lineWidth = 0.018;
    ctx.beginPath();
    ctx.moveTo(0.48, -2.9);
    ctx.lineTo(x - 0.21, -1.5);
    ctx.lineTo(x - 0.21, 4.8);
    ctx.lineTo(0.52, 6.4);
    ctx.stroke();
    if (!attack) {
      hatch(0.73, 6.6, 0.56, 1.25, '#c7c9c9');
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = '#767a7d';
        ctx.fillRect(0.56, 6.2 + 0.12 * i, 0.34, 0.047);
      }
    }
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
