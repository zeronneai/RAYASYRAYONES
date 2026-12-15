// Cocina realista: texturas y modelos gratis CC0 de Poly Haven (polyhaven.com), HDRI para reflejos
// y muebles armados con medidas reales. Escala: 20 unidades = 1 metro (un carrito mide ~15 cm).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const M = 20; // unidades por metro
const BASE = import.meta.env.BASE_URL || './';
const url = (p) => BASE + 'assets/' + p;

const texLoader = new THREE.TextureLoader();
export function pbr(name, rep, opts = {}) {
  const load = (m, srgb) => {
    const t = texLoader.load(url(`tex/${name}_${m}.webp`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const mat = new THREE.MeshStandardMaterial({
    map: load('diff', true), normalMap: load('nor'), roughnessMap: load('arm'),
    roughness: opts.roughness ?? 1, metalness: 0, color: opts.color ?? 0xffffff,
  });
  mat.normalScale.set(opts.normal ?? 1, opts.normal ?? 1);
  return mat;
}

// ---------- Muebles armados con medidas reales ----------
const paint = new THREE.MeshStandardMaterial({ color: 0xf1eee6, roughness: 0.42 });
const paintShade = new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.5 });
const kickMat = new THREE.MeshStandardMaterial({ color: 0x2b2724, roughness: 0.8 });
const steel = new THREE.MeshStandardMaterial({ color: 0xc9ccce, roughness: 0.28, metalness: 0.95 });
const darkSteel = new THREE.MeshStandardMaterial({ color: 0x8d9195, roughness: 0.35, metalness: 0.9 });

function box(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
// Puerta estilo shaker: marco + panel hundido + jaladera
function door(w, h, parent, x, y, z, handleSide = 1, drawer = false) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  const r = Math.min(w, h) * 0.14, t = 0.45;
  box(w - 0.15, h - 0.15, 0.25, paintShade, 0, 0, 0, g);                 // panel
  box(w - 0.15, r, t, paint, 0, h / 2 - r / 2 - 0.08, 0.1, g);            // riel arriba
  box(w - 0.15, r, t, paint, 0, -h / 2 + r / 2 + 0.08, 0.1, g);           // riel abajo
  box(r, h - 0.15, t, paint, -w / 2 + r / 2 + 0.08, 0, 0.1, g);           // larguero
  box(r, h - 0.15, t, paint, w / 2 - r / 2 - 0.08, 0, 0.1, g);
  const hl = drawer ? Math.min(4, w * 0.35) : Math.min(3.2, h * 0.3);
  const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, hl, 10), steel);
  if (drawer) { hd.rotation.z = Math.PI / 2; hd.position.set(0, h * 0.18, 0.75); }
  else hd.position.set(handleSide * (w / 2 - r - 0.7), drawer ? 0 : h * 0.2 * (y > 20 ? -1 : 1), 0.75);
  hd.castShadow = true; g.add(hd);
  for (const k of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.55, 8), steel); p.rotation.x = Math.PI / 2; if (drawer) p.position.set(k * hl * 0.42, h * 0.18, 0.5); else p.position.set(hd.position.x, hd.position.y + k * hl * 0.42, 0.5); g.add(p); }
  return g;
}
// Tramo de gabinetes bajos con cubierta de mármol. Frente mirando a +z local.
function baseRun(len, marble, opts = {}) {
  const g = new THREE.Group();
  const H = 17.2, D = 15, top = 0.8; // 86 cm + cubierta 4 cm, 75 cm de fondo
  box(len, H - 2, D - 1, paint, 0, 2 + (H - 2) / 2, -0.5, g);               // casco
  box(len, 2, D - 2.2, kickMat, 0, 1, -1.1, g);                               // zoclo
  const ct = box(len + 0.6, top, D + 0.9, marble, 0, H + top / 2, 0.2, g);   // cubierta
  ct.material = marble;
  const n = Math.max(1, Math.round(len / 12)), w = len / n;
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + w * (i + 0.5);
    if (opts.skip && opts.skip(x)) continue;
    door(w - 0.3, 3.4, g, x, H - 2.1, D / 2 - 0.3, 1, true);                 // cajón
    door(w - 0.3, H - 6.6, g, x, 2 + (H - 6.6) / 2 + 0.25, D / 2 - 0.3, i % 2 ? -1 : 1);
  }
  return g;
}
const LED = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc27a).multiplyScalar(3) });
function upperRun(len) {
  const g = new THREE.Group();
  const H = 15, D = 7;
  box(len, H, D, paint, 0, H / 2, 0, g);
  const n = Math.max(1, Math.round(len / 10)), w = len / n;
  for (let i = 0; i < n; i++) door(w - 0.3, H - 0.4, g, -len / 2 + w * (i + 0.5), H / 2, D / 2 + 0.1, i % 2 ? -1 : 1);
  box(len + 0.4, 0.6, D + 0.6, paint, 0, H + 0.3, 0.2, g);                    // moldura
  const led = new THREE.Mesh(new THREE.BoxGeometry(len - 2, 0.15, 0.8), LED); led.position.set(0, -0.1, D / 2 - 1.2); g.add(led); // tira de luz
  return g;
}
function fridge() {
  const g = new THREE.Group();
  const W = 18, H = 36, D = 14;
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 4, 0.8), steel);
  body.position.set(0, H / 2 + 0.6, 0); body.castShadow = body.receiveShadow = true; g.add(body);
  box(W - 0.6, 0.15, 0.2, darkSteel, 0, H * 0.62, D / 2 + 0.05, g);           // separación de puertas
  box(0.15, H * 0.38, 0.2, darkSteel, 0, H * 0.81 + 0.6, D / 2 + 0.05, g);
  for (const sx of [-1, 1]) {
    const h = new THREE.Mesh(new RoundedBoxGeometry(0.6, 9, 1, 2, 0.25), steel);
    h.position.set(sx * 1.2, H * 0.78, D / 2 + 1.1); h.castShadow = true; g.add(h);
  }
  const h2 = new THREE.Mesh(new RoundedBoxGeometry(10, 0.6, 1, 2, 0.25), steel); h2.position.set(0, H * 0.58, D / 2 + 1.1); g.add(h2);
  box(W - 2, 0.6, 0.4, kickMat, 0, 0.3, D / 2 - 0.6, g);
  // notitas pegadas con imán (como en la referencia)
  const notes = [0xfff2a8, 0xffffff, 0xbfe3ff];
  notes.forEach((c, i) => {
    const n = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.8), new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
    n.position.set(-5 + i * 3.2, H * 0.4 - (i % 2) * 2, D / 2 + 0.62); n.rotation.z = (i - 1) * 0.12; g.add(n);
    const mg = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.3, 12), new THREE.MeshStandardMaterial({ color: [0xd23a2a, 0x2a7ad2, 0x3aa84a][i], roughness: 0.4 }));
    mg.rotation.x = Math.PI / 2; mg.position.set(n.position.x, n.position.y + 1.1, D / 2 + 0.8); g.add(mg);
  });
  return g;
}
export function windowPane(w, h) {
  const g = new THREE.Group();
  const sky = document.createElement('canvas'); sky.width = 64; sky.height = 128;
  const c = sky.getContext('2d'); const gr = c.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#9cc4ea'); gr.addColorStop(0.55, '#e9f1f6'); gr.addColorStop(0.75, '#b8c9a0'); gr.addColorStop(1, '#7d9466');
  c.fillStyle = gr; c.fillRect(0, 0, 64, 128);
  const st = new THREE.CanvasTexture(sky); st.colorSpace = THREE.SRGBColorSpace;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: st, toneMapped: true, color: 0xffffff }));
  glass.material.color.setScalar(1.6); g.add(glass);
  const fm = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.5 });
  const t = 1.2;
  box(w + t * 2, t, 1.6, fm, 0, h / 2 + t / 2, 0.4, g); box(w + t * 2 + 2, t * 1.3, 3.2, fm, 0, -h / 2 - t / 2, 1.2, g);
  box(t, h, 1.6, fm, -w / 2 - t / 2, 0, 0.4, g); box(t, h, 1.6, fm, w / 2 + t / 2, 0, 0.4, g);
  box(0.6, h, 0.8, fm, 0, 0, 0.3, g); box(w, 0.6, 0.8, fm, 0, h * 0.1, 0.3, g);
  return g;
}

// ---------- Modelos de Poly Haven ----------
// [archivo, x, z, rotY, tamaño (m), 'h' alto o 'l' largo, y, colisión]
const PROPS = [
  ['electric_stove', 30, 126, Math.PI, 0.9, 'h', 0, false],
  ['vintage_microwave', -72, 128, Math.PI, 0.3, 'h', 18, false],
  ['vintage_electric_kettle', 58, 126, Math.PI * 0.8, 0.28, 'h', 18, false],
  ['jug_01', 88, 127, 0.4, 0.22, 'h', 18, false],
  ['wooden_cutting_board', -4, 124, 0.15, 0.42, 'l', 18, false],
  ['potted_plant_01', -38, 128, 0, 0.4, 'h', 18, false],
  ['pot_enamel_01', 26, 125.5, 0, 0.24, 'h', 18.3, false],
  ['lemon', 4, 123, 0, 0.08, 'h', 18.85, false],
  ['croissant', 100, 125, 0.7, 0.14, 'l', 18, false],
  ['wall_clock', 134.2, 60, -Math.PI / 2, 0.32, 'h', 36, false, 'wall'],
  ['potted_plant_01', 6, 2, 1.2, 0.38, 'h', 18, false],
  ['wicker_basket_01', -14, -3, 0.3, 0.32, 'l', 18, false],
  ['lemon', -15, -2, 0, 0.08, 'h', 21, false], ['lemon', -12, -5, 0, 0.08, 'h', 21, false],
  ['multi_cleaner_bottle', 125, -50, 0.3, 0.3, 'h', 18, false],
  ['vintage_microwave', 125, 70, -Math.PI / 2, 0.3, 'h', 18, false],
  // en el piso (obstáculos)
  ['metal_trash_can', -92, 111, 0.2, 0.68, 'h', 0, true],
  ['plastic_bottle_gallon', -62, -112, 0.5, 0.3, 'h', 0, true],
  ['multi_cleaner_bottle', -52, -113, 2.1, 0.3, 'h', 0, true],
  ['wicker_basket_01', -112, -40, 0.4, 0.34, 'l', 0, true],
  ['long_life_food', 104, 30, 0.9, 0.24, 'h', 0, true],
  ['rubber_duck_toy', 40, -62, 2.4, 0.1, 'h', 0, true],
  ['yellow_onion', -70, 8, 0, 0.08, 'h', 0, true],
  ['lemon', 75, 52, 0, 0.08, 'h', 0, true],
  ['wooden_spoon', -30, -68, 0.7, 0.32, 'l', 0, false],
  ['croissant', 62, -46, 1.2, 0.14, 'l', 0, true],
  ['plastic_broom', 118.5, 96, 0, 1.3, 'h', 0, true, 'lean'],
  // muro oeste: alacena de madera pintada, repisas, planta y cuadros
  ['painted_wooden_cabinet', -126, 22, Math.PI / 2, 1.7, 'h', 0, true],
  ['painted_wooden_shelves', -128, -38, Math.PI / 2, 1.6, 'h', 0, true],
  ['potted_plant_02', -118, -92, 0.6, 1.1, 'h', 0, true],
  ['potted_plant_02', 112, -112, 2.2, 0.9, 'h', 0, true],
  ['plastic_crate_01', -122, 86, 0.3, 0.3, 'h', 0, true],
  ['wooden_bowl_01', -55, 92, 0, 0.09, 'h', 15.3, false],
];

export function fitModel(src, size, mode) {
  const root = src.clone(true);
  const box = new THREE.Box3().setFromObject(root), s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = (size * M) / (mode === 'h' ? s.y : Math.max(s.x, s.z));
  const holder = new THREE.Group(), inner = new THREE.Group();
  inner.add(root); root.position.set(-c.x, -box.min.y, -c.z); inner.scale.setScalar(k); holder.add(inner);
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) o.material.envMapIntensity = 1; } });
  return holder;
}

// Colisionadores automáticos con la huella del modelo cerca del piso (patas, latas, botes)
export function footprint(obj, maxY = 1.6, cell = 0.6) {
  obj.updateMatrixWorld(true);
  const cells = new Map(), v = new THREE.Vector3();
  obj.traverse(o => {
    if (!o.isMesh) return;
    const pa = o.geometry.attributes.position, step = Math.max(1, Math.floor(pa.count / 6000));
    for (let i = 0; i < pa.count; i += step) {
      v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld);
      if (v.y > maxY) continue;
      const key = Math.floor(v.x / cell) + ',' + Math.floor(v.z / cell);
      cells.set(key, true);
    }
  });
  const seen = new Set(), out = [];
  for (const key of cells.keys()) {
    if (seen.has(key)) continue;
    const st = [key]; seen.add(key);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    while (st.length) {
      const k = st.pop(); const [i, j] = k.split(',').map(Number);
      x0 = Math.min(x0, i); x1 = Math.max(x1, i + 1); z0 = Math.min(z0, j); z1 = Math.max(z1, j + 1);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const n = (i + di) + ',' + (j + dj);
        if (cells.has(n) && !seen.has(n)) { seen.add(n); st.push(n); }
      }
    }
    const cx = (x0 + x1) / 2 * cell, cz = (z0 + z1) / 2 * cell;
    // caja con la medida real de la huella (antes un círculo del lado más largo: dejaba paredes invisibles)
    out.push({ type: 'box', x: cx, z: cz, hw: Math.max(0.3, (x1 - x0) * cell / 2 - cell * 0.35), hd: Math.max(0.3, (z1 - z0) * cell / 2 - cell * 0.35) });
  }
  return out;
}

// cargador compartido de modelos (cache)
const _loader = new GLTFLoader(); _loader.setMeshoptDecoder(MeshoptDecoder);
const _cache = {};
export const getModel = (name) => _cache[name] || (_cache[name] = new Promise((res) => _loader.load(url(`models/${name}.glb`), (g) => res(g.scene), undefined, () => res(null))));
const _gcache = {};
export const getGltf = (path) => _gcache[path] || (_gcache[path] = new Promise((res) => _loader.load(url(path), (g) => res(g), undefined, () => res(null))));
let _hdr = null;
export function loadHdr(renderer) {
  return _hdr || (_hdr = new Promise((res) => new RGBELoader().load(url('tex/room_1k.hdr'), (t) => {
    const pm = new THREE.PMREMGenerator(renderer);
    const env = pm.fromEquirectangular(t).texture; t.dispose(); pm.dispose(); res(env);
  }, undefined, () => res(null))));
}

export function buildKitchenDecor(scene, world, renderer) {
  const root = new THREE.Group(); root.name = 'cocina'; scene.add(root);
  const S = 135, CEIL = 56;

  // Piso: vinil de cocina vieja (crema con rombos azules, gastado) hecho con Nano Banana 3
  const ft = texLoader.load(url('tex/nb_floor.webp'));
  ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(10, 10); ft.anisotropy = 8; ft.colorSpace = THREE.SRGBColorSpace;
  const floorMat = new THREE.MeshStandardMaterial({ map: ft, roughness: 0.42, metalness: 0, color: 0xece6da });
  floorMat.envMapIntensity = 1.2;
  world.floor.material = floorMat;

  // Muros y techo con aplanado pintado ("painted_plaster_wall")
  const wallMat = pbr('painted_plaster_wall', [7, 1.6], { color: 0xc9c2ae, normal: 0.6 });
  for (const [x, z, ry] of [[0, S, Math.PI], [0, -S, 0], [S, 0, -Math.PI / 2], [-S, 0, Math.PI / 2]]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(2 * S, CEIL), wallMat);
    w.position.set(x, CEIL / 2, z); w.rotation.y = ry; w.receiveShadow = true; root.add(w);
    const bb = new THREE.Mesh(new THREE.BoxGeometry(2 * S, 2.2, 0.5), paint);           // zoclo blanco
    bb.position.set(x, 1.1, z); bb.rotation.y = ry; bb.translateZ(0.25); root.add(bb);
  }
  const ceilMat = pbr('painted_plaster_wall', [6, 6], { color: 0xfaf6ee, normal: 0.3 });
  ceilMat.emissive = new THREE.Color(0x2a2520); ceilMat.emissiveIntensity = 1;
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(2 * S, 2 * S), ceilMat);
  ceil.rotation.x = Math.PI / 2; ceil.position.y = CEIL; root.add(ceil);
  // lámparas empotradas en el techo
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1d6 }); lampMat.color.multiplyScalar(2.2);
  for (const x of [-80, -20, 40, 100]) for (const z of [-80, 0, 80]) {
    const l = new THREE.Mesh(new THREE.CircleGeometry(2.2, 20), lampMat);
    l.rotation.x = Math.PI / 2; l.position.set(x, CEIL - 0.05, z); root.add(l);
  }

  // Cubiertas de mármol ("marble_01")
  const marble = pbr('marble_01', [1.5, 0.5], { roughness: 0.55, normal: 0.4 });

  // Gabinetes norte (con hueco para la estufa) y superiores con ventana
  // hueco para la estufa entre x=23 y x=37
  const northA = baseRun(128, marble); northA.position.set(-41, 0, 127.5); northA.rotation.y = Math.PI; root.add(northA);
  const north = baseRun(83, marble); north.position.set(78.5, 0, 127.5); north.rotation.y = Math.PI; root.add(north);
  world.occluders.push(northA);
  const south = baseRun(240, marble); south.position.set(0, 0, -127.5); root.add(south);
  const east = baseRun(224, marble); east.position.set(127.5, 0, 0); east.rotation.y = -Math.PI / 2; root.add(east);
  // superiores: norte en dos tramos alrededor de la ventana
  for (const [x0, x1] of [[-104, -12], [44, 112]]) { const u = upperRun(x1 - x0); u.position.set((x0 + x1) / 2, 29, 131.5); u.rotation.y = Math.PI; root.add(u); }
  for (const [x0, x1] of [[-118, -10], [40, 118]]) { const u = upperRun(x1 - x0); u.position.set((x0 + x1) / 2, 29, -131.5); root.add(u); }
  // ventanas grandes (luz de día) sobre las cubiertas
  const w1 = windowPane(50, 24); w1.position.set(14, 33, 134.8); w1.rotation.y = Math.PI; root.add(w1);
  const w2 = windowPane(56, 24); w2.position.set(134.8, 33, -20); w2.rotation.y = -Math.PI / 2; root.add(w2);
  const w3 = windowPane(46, 24); w3.position.set(15, 33, -134.8); root.add(w3);
  // salpicadero de azulejo blanco detrás de las cubiertas
  const tile = document.createElement('canvas'); tile.width = tile.height = 128;
  { const c = tile.getContext('2d'); c.fillStyle = '#d9d4c8'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#f6f4ee';
    for (let r = 0; r < 4; r++) for (let k = -1; k < 3; k++) c.fillRect(k * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28); }
  const tt = new THREE.CanvasTexture(tile); tt.wrapS = tt.wrapT = THREE.RepeatWrapping; tt.colorSpace = THREE.SRGBColorSpace;
  const splash = (len, rep) => { const t = tt.clone(); t.needsUpdate = true; t.repeat.set(rep, 2.5); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.25 }); };
  for (const [x, z, ry, len] of [[7.5, 134.7, Math.PI, 225], [0, -134.7, 0, 240], [134.7, 0, -Math.PI / 2, 224]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 11), splash(len, len / 6)); m.position.set(x, 23.5, z); m.rotation.y = ry; m.receiveShadow = true; root.add(m);
  }

  // Refri de acero inoxidable
  const fr = fridge(); fr.position.set(-118, 0, 120); fr.rotation.y = Math.PI; root.add(fr);

  // Isla central con bancos
  const island = new THREE.Group(); root.add(island);
  // la isla mide 2.9 x 1.5 m: dos tramos espalda con espalda
  for (const sg of [-1, 1]) { const half = baseRun(58, marble); half.position.z = sg * 7.2; half.rotation.y = sg < 0 ? Math.PI : 0; island.add(half); }

  world.occluders.push(island, north, south, east, fr);

  // ---- Modelos (carga en segundo plano) ----
  const get = getModel;

  const extra = [];
  const place = async ([name, x, z, ry, size, mode, y, col, special]) => {
    const src = await get(name); if (!src) return;
    const m = fitModel(src, size, mode);
    m.position.set(x, y, z); m.rotation.y = ry;
    if (special === 'lean') { m.rotation.z = 0.22; m.position.x -= 2; }
    if (special === 'wall') { m.rotation.x = 0; }
    if (special === 'pic2') { m.position.z = 78; }
    if (special === 'pic1') { m.position.z = 52; }
    root.add(m);
    if (col) extra.push(...footprint(m));
    return m;
  };
  const jobs = PROPS.filter(p => p[7] === false || world.clear(p[1], p[2], 3)).map(place);

  // Mesa del comedor con sillas (se puede pasar por debajo; las patas chocan)
  jobs.push(get('dining_table').then(async () => {
    const t = await place(['dining_table', -55, 92, 0, 0.76, 'h', 0, true]);
    if (t) { const b = new THREE.Box3().setFromObject(t); world.tableTop = b.max.y; }
  }));
  for (const [cx, cz, ry] of [[-66, 76, 0.05], [-44, 77, -0.1], [-66, 108, Math.PI + 0.08], [-43, 107, Math.PI - 0.15], [-86, 93, Math.PI / 2]]) jobs.push(place(['painted_wooden_chair_01', cx, cz, ry, 0.9, 'h', 0, true]));
  // bancos de la isla
  for (const x of [-18, 0, 18]) jobs.push(place(['wooden_stool_02', x, 21, 0.3 * x, 0.66, 'h', 0, true]));

  // ---- HDRI para reflejos y luz ambiente ----
  const hdr = loadHdr(renderer).then((env) => { world.envMap = env; world.envIntensity = 0.42; });

  return Promise.all([...jobs, hdr]).then(() => {
    // solo colisiones que no tapen la pista
    for (const c of extra) world.colliders.push(c);
    return extra;
  });
}
