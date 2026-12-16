// Garaje como taller: mesa de madera, tablero de herramientas, lámpara, plano y tornamesa de metal
// con los 4 carritos (como la hoja de gameplay). Texturas y modelos CC0 de Poly Haven.
// Escala del taller: 15.5 unidades = 1 metro (un carrito de juguete mide ~20 cm).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const U = 15.5;
const BASE = import.meta.env.BASE_URL || './';
const url = (p) => BASE + 'assets/' + p;
const texL = new THREE.TextureLoader();
export const WORKSHOP_POS = new THREE.Vector3(0, 0, 1000);

function pbr(name, rx, ry, opts = {}) {
  const ld = (m, srgb) => { const t = texL.load(url(`tex/${name}_${m}.webp`)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const m = new THREE.MeshStandardMaterial({ map: ld('diff', true), normalMap: ld('nor'), roughnessMap: ld('arm'), metalnessMap: opts.metal ? ld('arm') : null, roughness: opts.roughness ?? 1, metalness: opts.metal ? 1 : 0, color: opts.color ?? 0xffffff });
  return m;
}
function pegboardTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#9a7c5c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${60 + Math.random() * 60},${40 + Math.random() * 40},20,0.08)`; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 6, 1); }
  g.fillStyle = '#1b130c';
  for (let y = 8; y < 256; y += 16) for (let x = 8; x < 256; x += 16) { g.beginPath(); g.arc(x, y, 2.6, 0, 6.3); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function nightWindow(w, h) {
  const g = new THREE.Group();
  const c = document.createElement('canvas'); c.width = 128; c.height = 160; const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 160); gr.addColorStop(0, '#0c1830'); gr.addColorStop(0.7, '#2a3e62'); gr.addColorStop(1, '#4a4a58');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 160);
  x.fillStyle = '#0a0d14'; for (let i = 0; i < 9; i++) { const bw = 10 + Math.random() * 18, bh = 20 + Math.random() * 40; const bx = i * 15 - 5; x.fillRect(bx, 160 - bh, bw, bh); }
  x.fillStyle = '#ffcf7a'; for (let i = 0; i < 14; i++) x.fillRect(Math.random() * 128, 110 + Math.random() * 40, 2, 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t })); g.add(gl);
  const fm = new THREE.MeshStandardMaterial({ color: 0x3c2c20, roughness: 0.7 });
  const bar = (bw, bh, px, py) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.8), fm); m.position.set(px, py, 0.3); g.add(m); };
  bar(w + 1.6, 0.8, 0, h / 2 + 0.4); bar(w + 1.6, 0.8, 0, -h / 2 - 0.4); bar(0.8, h, -w / 2 - 0.4, 0); bar(0.8, h, w / 2 + 0.4, 0); bar(0.5, h, 0, 0); bar(w, 0.5, 0, 0);
  return g;
}

let loader;
const cache = {};
const getModel = (name) => cache[name] || (cache[name] = new Promise((res) => {
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  loader.load(url(`models/${name}.glb`), (g) => res(g.scene), undefined, () => res(null));
}));
function fit(src, meters, axis = 'y') {
  const root = src.clone(true);
  const b = new THREE.Box3().setFromObject(root), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const k = meters * U / (axis === 'y' ? s.y : Math.max(s.x, s.z));
  const h = new THREE.Group(), inner = new THREE.Group(); inner.add(root); root.position.set(-c.x, -b.min.y, -c.z); inner.scale.setScalar(k); h.add(inner);
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return h;
}

export function buildWorkshop(scene) {
  const W = new THREE.Group(); W.name = 'taller'; W.position.copy(WORKSHOP_POS); W.visible = false; scene.add(W);
  // mesa de trabajo
  const bench = new THREE.Mesh(new THREE.BoxGeometry(90, 3, 34), pbr('wood_table_worn', 3, 1.2, { roughness: 1, color: 0xf0e4d4 }));
  bench.position.set(0, -1.5, -1); bench.receiveShadow = true; W.add(bench);
  // muro de ladrillo pintado y tablero perforado con herramientas
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(160, 90), pbr('painted_brick', 5, 3, { color: 0x6e665c }));
  wall.position.set(0, 25, -18); W.add(wall);
  const pt = pegboardTex(); pt.repeat.set(7, 3);
  const peg = new THREE.Mesh(new THREE.BoxGeometry(62, 26, 0.6), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.85 }));
  peg.position.set(8, 14, -17.4); peg.receiveShadow = true; W.add(peg);
  const frame = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.8 });
  for (const [w, h, x, y] of [[63, 1, 8, 27.3], [63, 1, 8, 0.7], [1, 26, -23.3, 14], [1, 26, 39.3, 14]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1), frame); m.position.set(x, y, -17); W.add(m); }
  // repisa de cajones atrás de la mesa
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(90, 1, 6), frame); shelf.position.set(0, 0.5, -14.5); W.add(shelf);
  const win = nightWindow(20, 26); win.position.set(-40, 20, -17.6); W.add(win);
  // plano azul (Nano Banana 3)
  const bp = texL.load(url('tex/nb_blueprint.webp')); bp.colorSpace = THREE.SRGBColorSpace;
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(20, 15), new THREE.MeshStandardMaterial({ map: bp, roughness: 0.9 }));
  poster.position.set(-6, 19, -17); poster.rotation.z = 0.015; W.add(poster);

  // tornamesa de metal
  const turn = new THREE.Group(); turn.position.set(0, 0, 2); W.add(turn);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(10, 10.3, 0.7, 64), pbr('metal_plate', 2, 2, { metal: true, roughness: 1 }));
  plate.position.y = 0.35; plate.receiveShadow = true; plate.castShadow = true; turn.add(plate);
  const ringM = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.8, roughness: 0.35 });
  for (const r of [3.2, 8.6]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.12, 6, 64), ringM); ring.rotation.x = Math.PI / 2; ring.position.y = 0.72; turn.add(ring); }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(10.8, 11, 0.3, 64), ringM); base.position.set(0, 0.15, 2); base.receiveShadow = true; W.add(base);

  // luz: lámpara de escritorio cálida + luz fría de la ventana
  const spot = new THREE.SpotLight(0xffe2bc, 1500, 90, 0.8, 0.6, 1.6);
  spot.position.set(-16, 24, 4); spot.target.position.set(2, 0, 2); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0004;
  W.add(spot, spot.target);
  const fill = new THREE.PointLight(0x7ea2ff, 260, 90, 1.5); fill.position.set(-38, 22, -6); W.add(fill);
  const front = new THREE.PointLight(0xf2f0ff, 260, 80, 1.5); front.position.set(14, 18, 30); W.add(front);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe2b0).multiplyScalar(3) }));
  bulb.position.set(-15.5, 23, 3.4); W.add(bulb);

  // herramientas y cosas (Poly Haven)
  const put = async (name, meters, x, y, z, ry = 0, axis = 'y', rx = 0, rz = 0) => {
    const s = await getModel(name); if (!s) return;
    const m = fit(s, meters, axis); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); W.add(m);
  };
  const jobs = [
    put('adjustable_wrench', 0.26, -16, 6, -16.6), put('pipe_wrench', 0.4, -10, 6, -16.6), put('cross_pein_hammer', 0.3, 4, 18, -16.6),
    put('screwdriver', 0.21, 10, 17, -16.6), put('screwdriver', 0.21, 12, 17, -16.6, 0, 'y', 0, 0.1), put('pliers', 0.18, 16, 18, -16.6),
    put('ratchet_wrench', 0.25, 21, 17, -16.6), put('rusted_hacksaw', 0.5, 28, 22, -16.6, 0, 'l'), put('adjustable_wrench', 0.22, 34, 15, -16.6),
    put('pipe_wrench', 0.33, 26, 6, -16.6, 0, 'y', 0, 0.06),
    put('metal_toolbox', 0.3, 30, 1, -12, -0.3), put('spray_paint_bottles', 0.23, 22, 1, -13, 0.4),
    put('small_oil_can_01', 0.22, 37, 0, 4, -0.9), put('desk_lamp_arm_01', 1.1, -21, 0, -4, 0.9),
    put('combination_wrench', 0.3, 16, 0.1, 14, 0.9, 'l'), put('tongue_groove_pliers', 0.25, -16, 0.1, 13, -0.5, 'l'),
    put('spray_paint_bottles', 0.2, -33, 0, -6, 2.2),
  ];
  const ws = { group: W, turn, cars: [], target: 0, ready: Promise.all(jobs) };
  return ws;
}

// pone los 4 carritos en la tornamesa; el elegido queda al frente
export function setWorkshopCars(ws, builds, selIdx, locked, dark) {
  for (const c of ws.cars) {
    ws.turn.remove(c);
    // soltar de la tarjeta de video los carritos viejos (antes se acumulaban cada vez que cambiabas de carrito)
    c.traverse((o) => { if (o.geometry) o.geometry.dispose(); const ms = o.material ? [].concat(o.material) : []; for (const m of ms) if (m !== dark) { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); } });
  }
  ws.cars = [];
  const n = builds.length, R = 6.3;
  builds.forEach((b, i) => {
    const a = (i / n) * Math.PI * 2;
    const g = b.group; g.scale.setScalar(2.7);
    g.position.set(Math.sin(a) * R, 0.7, Math.cos(a) * R); g.rotation.y = a + 1.1;
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; if (locked[i]) o.material = dark; } });
    ws.turn.add(g); ws.cars.push(g);
  });
  // girar la tornamesa por el camino corto
  const want = -(selIdx / n) * Math.PI * 2;
  let d = want - ws.target; d = Math.atan2(Math.sin(d), Math.cos(d));
  ws.target += d;
}
