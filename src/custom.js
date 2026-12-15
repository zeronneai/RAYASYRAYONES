// Personalización de carritos: pintura, calcomanía en el cofre, número a los lados y desgaste.
// Las opciones se desbloquean con estrellas ganadas en las misiones.
import * as THREE from 'three';

export const PAINTS = [
  { name: 'Original', hex: null, stars: 0 },
  { name: 'Rojo bombero', hex: '#c8261c', stars: 0 },
  { name: 'Azul rey', hex: '#2456c8', stars: 0 },
  { name: 'Amarillo taxi', hex: '#f0bf1a', stars: 1 },
  { name: 'Verde lima', hex: '#5fbf2a', stars: 2 },
  { name: 'Naranja', hex: '#f07a1a', stars: 3 },
  { name: 'Morado', hex: '#7a3fb8', stars: 4 },
  { name: 'Negro mate', hex: '#2a2a2c', stars: 5 },
  { name: 'Dorado', hex: '#e0b04a', stars: 7, metal: true },
];
export const DECALS = [
  { name: 'Ninguna', stars: 0 },
  { name: 'Estrella', stars: 0, draw: 'star' },
  { name: 'Rayo', stars: 1, draw: 'bolt' },
  { name: 'Flamas', stars: 2, draw: 'flame' },
  { name: 'Diana', stars: 3, draw: 'target' },
  { name: 'Corona', stars: 5, draw: 'crown' },
];
export const WEAR = [
  { name: 'Nuevo', stars: 0 },
  { name: 'Usado', stars: 0 },
  { name: 'Muy rayado', stars: 2 },
];
export const DEFAULT = { paint: 0, decal: 0, num: 0, wear: 1 };

function decalCanvas(kind, num) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.translate(128, 128);
  if (kind === 'num') {
    g.fillStyle = '#f4efe2'; g.beginPath(); g.arc(0, 0, 112, 0, 7); g.fill();
    g.lineWidth = 12; g.strokeStyle = '#1a1a1a'; g.stroke();
    g.fillStyle = '#1a1a1a'; g.font = 'bold 150px Oswald, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(num), 0, 10);
  } else if (kind === 'star') {
    g.fillStyle = '#f4efe2'; g.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 48 : 118, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fill(); g.lineWidth = 6; g.strokeStyle = '#222'; g.stroke();
  } else if (kind === 'bolt') {
    g.fillStyle = '#ffd23a'; g.strokeStyle = '#1a1a1a'; g.lineWidth = 8; g.beginPath();
    [[30, -120], [-60, 10], [0, 10], [-30, 120], [70, -20], [10, -20], [50, -120]].forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.closePath(); g.fill(); g.stroke();
  } else if (kind === 'flame') {
    const gr = g.createLinearGradient(-120, 0, 120, 0); gr.addColorStop(0, '#ffe04a'); gr.addColorStop(0.5, '#ff8a1a'); gr.addColorStop(1, '#d8261a');
    g.fillStyle = gr; g.beginPath(); g.moveTo(-120, 60);
    for (let i = 0; i < 5; i++) { const x = -120 + i * 55; g.quadraticCurveTo(x + 20, -120 + i * 18, x + 45, 20); g.quadraticCurveTo(x + 50, 40, x + 55, 30); }
    g.lineTo(120, 70); g.closePath(); g.fill(); g.lineWidth = 5; g.strokeStyle = '#4a1608'; g.stroke();
  } else if (kind === 'target') {
    for (const [r, col] of [[118, '#f4efe2'], [92, '#c8261c'], [64, '#f4efe2'], [36, '#2456c8']]) { g.fillStyle = col; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
  } else if (kind === 'crown') {
    g.fillStyle = '#f0c33a'; g.strokeStyle = '#3a2a08'; g.lineWidth = 8; g.beginPath();
    [[-110, 70], [-110, -50], [-55, 10], [0, -100], [55, 10], [110, -50], [110, 70]].forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.closePath(); g.fill(); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const decalMat = (tex) => new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.05, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -4, depthWrite: false });

// pega una calcomanía donde el rayo pega en la carrocería
function stick(skin, group, from, dir, size, tex) {
  const rc = new THREE.Raycaster(from, dir, 0, 20);
  const hit = rc.intersectObject(skin, true)[0]; if (!hit || !hit.face) return;
  const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  if (n.dot(dir) > 0) n.negate();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), decalMat(tex));
  m.position.copy(hit.point).addScaledVector(n, 0.012);
  m.lookAt(m.position.clone().add(n));
  if (Math.abs(n.y) > 0.7) m.rotateZ(Math.PI); // en el cofre: derecho visto desde atrás
  group.add(m);
}

export function customize(model, c) {
  const skin = model.skin; if (!skin || !c) return model;
  const paint = PAINTS[c.paint] || PAINTS[0], wear = c.wear ?? 1;
  if (paint.hex || wear !== 1) {
    const col = paint.hex ? new THREE.Color(paint.hex) : null;
    skin.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material.clone();
      if (col) { m.color = new THREE.Color(1, 1, 1).lerp(col, 0.85).multiplyScalar(1.25); if (paint.metal) { m.metalness = 0.85; m.roughness = 0.3; } }
      if (wear === 0) { m.color.multiplyScalar(1.08); m.roughness = (m.roughness ?? 1) * 0.6; }
      if (wear === 2) { m.color.multiplyScalar(0.78); m.roughness = Math.min(1, (m.roughness ?? 1) * 1.35); }
      o.material = m;
    });
  }
  const dec = DECALS[c.decal];
  if ((dec && dec.draw) || c.num) {
    model.group.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(skin), size = b.getSize(new THREE.Vector3()), ctr = b.getCenter(new THREE.Vector3());
    if (dec && dec.draw) stick(skin, model.group, new THREE.Vector3(0, b.max.y + 2, b.min.z + size.z * 0.78), new THREE.Vector3(0, -1, 0), size.x * 0.42, decalCanvas(dec.draw));
    if (c.num) {
      const t = decalCanvas('num', c.num);
      for (const sg of [1, -1]) stick(skin, model.group, new THREE.Vector3(sg * (b.max.x + 2), b.min.y + size.y * 0.42, ctr.z), new THREE.Vector3(-sg, 0, 0), size.y * 0.36, t);
    }
  }
  return model;
}
