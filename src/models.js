import * as THREE from 'three';
import { scratchedTex, woodTex, toTex } from './textures.js';

const matCache = new Map();
export function toyMat(hex, rough = 0.55, metal = 0.1) {
  const k = hex + rough + metal;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: 0xffffff, map: scratchedTex(hex), roughness: rough, metalness: metal }));
  return matCache.get(k);
}
export const plainMat = (hex, rough = 0.6, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, ...extra });

const rubber = plainMat(0x1b1b1b, 0.9);
const chrome = plainMat(0xd8d8d8, 0.25, 0.9);
const darkMetal = plainMat(0x3a3a3a, 0.5, 0.6);

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, mat, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function wheel(r, w, x, y, z) {
  const g = new THREE.Group();
  const t = cyl(r, r, w, rubber, 16); t.rotation.z = Math.PI / 2; g.add(t);
  const h = cyl(r * 0.55, r * 0.55, w + 0.02, chrome, 10); h.rotation.z = Math.PI / 2; g.add(h);
  // marca para que se note el giro
  const s = box(w + 0.03, r * 0.25, r * 0.9, darkMetal); g.add(s);
  g.position.set(x, y, z);
  return g;
}

// Soldadito de plástico (verde o arena) con base
export function buildSoldier(hex = '#4f6b33', pose = 'stand') {
  const g = new THREE.Group();
  const m = toyMat(hex, 0.45, 0.05);
  g.add(box(0.36, 0.05, 0.36, m, 0, 0.025, 0));
  const lL = box(0.1, 0.34, 0.12, m, -0.07, 0.22, 0); const lR = box(0.1, 0.34, 0.12, m, 0.07, 0.22, pose === 'run' ? 0.06 : 0);
  g.add(lL, lR);
  g.add(box(0.26, 0.3, 0.16, m, 0, 0.54, 0));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), m); head.position.set(0, 0.76, 0); head.castShadow = true; g.add(head);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), m);
  helmet.position.set(0, 0.78, 0); helmet.scale.y = 0.75; helmet.castShadow = true; g.add(helmet);
  // brazos y rifle
  g.add(box(0.07, 0.07, 0.3, m, -0.14, 0.58, 0.12), box(0.07, 0.07, 0.3, m, 0.14, 0.58, 0.12));
  const rifle = box(0.05, 0.06, 0.5, m, 0.05, 0.62, 0.3); g.add(rifle);
  g.userData.head = head;
  return g;
}

function addGunner(g, y, z) {
  const sol = buildSoldier('#4f6b33');
  sol.scale.setScalar(0.85); sol.position.set(0, y, z);
  g.add(sol);
  const mount = cyl(0.05, 0.05, 0.35, darkMetal); mount.position.set(0, y + 0.4, z + 0.25); g.add(mount);
  const gun = new THREE.Group();
  gun.position.set(0, y + 0.62, z + 0.3);
  const barrel = cyl(0.045, 0.045, 0.7, darkMetal, 8); barrel.rotation.x = Math.PI / 2; barrel.position.z = 0.25; gun.add(barrel);
  gun.add(box(0.14, 0.14, 0.25, darkMetal));
  const tip = new THREE.Object3D(); tip.position.z = 0.62; gun.add(tip);
  g.add(gun);
  return { gun, tip };
}

export function buildJeep() {
  const g = new THREE.Group();
  const body = toyMat('#5d6b3b');
  g.add(box(1.05, 0.34, 1.75, body, 0, 0.42, 0));
  g.add(box(1.0, 0.14, 0.6, body, 0, 0.62, 0.55)); // capó
  g.add(box(1.12, 0.06, 0.5, body, 0, 0.58, 0.68)); // salpicaderas
  g.add(box(1.12, 0.06, 0.5, body, 0, 0.58, -0.62));
  const frame = toyMat('#4a5530');
  g.add(box(0.95, 0.04, 0.04, frame, 0, 0.98, 0.25)); // parabrisas
  g.add(box(0.04, 0.38, 0.04, frame, -0.46, 0.8, 0.25), box(0.04, 0.38, 0.04, frame, 0.46, 0.8, 0.25));
  g.add(box(0.85, 0.08, 0.05, plainMat(0x111111), 0, 0.45, 0.89)); // parrilla
  const sw = wheel(0.26, 0.16, 0, 0.6, -0.95); sw.rotation.y = Math.PI / 2; sw.rotation.z = Math.PI / 2; g.add(sw);
  const wheels = [wheel(0.3, 0.22, -0.56, 0.3, 0.6), wheel(0.3, 0.22, 0.56, 0.3, 0.6), wheel(0.3, 0.22, -0.56, 0.3, -0.6), wheel(0.3, 0.22, 0.56, 0.3, -0.6)];
  wheels.forEach(w => g.add(w));
  const { gun, tip } = addGunner(g, 0.55, -0.35);
  return { group: g, wheels, gun, tip };
}

export function buildTank() {
  const g = new THREE.Group();
  const body = toyMat('#4b5a37');
  g.add(box(1.0, 0.36, 1.9, body, 0, 0.42, 0));
  g.add(box(0.9, 0.12, 0.5, body, 0, 0.64, 0.6));
  const tread = toyMat('#2b2b26', 0.8);
  g.add(box(0.3, 0.42, 2.0, tread, -0.62, 0.28, 0), box(0.3, 0.42, 2.0, tread, 0.62, 0.28, 0));
  const wheels = [];
  for (let i = -2; i <= 2; i++) {
    const a = wheel(0.15, 0.32, -0.62, 0.2, i * 0.38), b = wheel(0.15, 0.32, 0.62, 0.2, i * 0.38);
    g.add(a, b); wheels.push(a, b);
  }
  const gun = new THREE.Group(); gun.position.set(0, 0.82, -0.05);
  const tur = cyl(0.42, 0.48, 0.3, body, 16); gun.add(tur);
  const hatch = cyl(0.14, 0.14, 0.08, body); hatch.position.set(0.12, 0.18, -0.1); gun.add(hatch);
  const barrel = cyl(0.07, 0.08, 1.2, toyMat('#3f4c2e'), 10); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.02, 0.85); gun.add(barrel);
  const tip = new THREE.Object3D(); tip.position.set(0, 0.02, 1.45); gun.add(tip);
  g.add(gun);
  return { group: g, wheels, gun, tip };
}

// Auto de cuerda (también la Pandilla de Cuerda, en otros colores)
export function buildWindup(hex = '#b9b9b9', withGun = true) {
  const g = new THREE.Group();
  const metal = toyMat(hex, 0.35, 0.65);
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 12), metal);
  b.scale.set(1.05, 0.55, 1.9); b.position.y = 0.48; b.castShadow = true; g.add(b);
  const cab = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 10), metal);
  cab.scale.set(1, 0.7, 1.2); cab.position.set(0, 0.72, -0.15); cab.castShadow = true; g.add(cab);
  g.add(box(0.5, 0.18, 0.3, plainMat(0x223344, 0.2, 0.3), 0, 0.78, 0.12)); // ventana
  g.add(box(0.12, 0.02, 1.7, toyMat('#b8302a'), 0, 0.76, 0));
  const key = new THREE.Group(); key.position.set(0, 0.6, -1.0);
  const shaft = cyl(0.04, 0.04, 0.3, chrome, 8); shaft.rotation.x = Math.PI / 2; key.add(shaft);
  const wingL = box(0.04, 0.3, 0.16, chrome, 0, 0.18, -0.15), wingR = box(0.04, 0.3, 0.16, chrome, 0, -0.18, -0.15);
  key.add(wingL, wingR);
  g.add(key);
  const wheels = [wheel(0.24, 0.16, -0.5, 0.24, 0.6), wheel(0.24, 0.16, 0.5, 0.24, 0.6), wheel(0.24, 0.16, -0.5, 0.24, -0.6), wheel(0.24, 0.16, 0.5, 0.24, -0.6)];
  wheels.forEach(w => g.add(w));
  let gun = null, tip = null;
  if (withGun) {
    gun = new THREE.Group(); gun.position.set(0, 0.8, 0.45);
    const bar = cyl(0.05, 0.06, 0.5, chrome, 8); bar.rotation.x = Math.PI / 2; bar.position.z = 0.2; gun.add(bar);
    tip = new THREE.Object3D(); tip.position.z = 0.48; gun.add(tip);
    g.add(gun);
  }
  return { group: g, wheels, gun, tip, key };
}

export function buildHotrod() {
  const g = new THREE.Group();
  const red = toyMat('#a8261f', 0.4, 0.3);
  g.add(box(0.8, 0.3, 1.9, red, 0, 0.45, -0.05));
  g.add(box(0.75, 0.38, 0.7, red, 0, 0.72, -0.35)); // cabina
  g.add(box(0.6, 0.2, 0.55, plainMat(0x1a2a33, 0.2, 0.3), 0, 0.8, -0.03));
  // motor expuesto
  const eng = new THREE.Group(); eng.position.set(0, 0.68, 0.62);
  eng.add(box(0.5, 0.25, 0.5, chrome));
  for (let i = 0; i < 4; i++) {
    const p = cyl(0.06, 0.06, 0.3, chrome, 8); p.position.set(-0.18 + i * 0.12, 0.25, 0); eng.add(p);
  }
  const blower = box(0.3, 0.15, 0.3, darkMetal, 0, 0.42, 0); eng.add(blower);
  g.add(eng);
  // escapes
  for (const s of [-1, 1]) { const e = cyl(0.05, 0.05, 0.9, chrome, 8); e.rotation.x = Math.PI / 2; e.position.set(s * 0.45, 0.4, 0.3); g.add(e); }
  const wheels = [wheel(0.24, 0.16, -0.48, 0.24, 0.75), wheel(0.24, 0.16, 0.48, 0.24, 0.75), wheel(0.4, 0.3, -0.58, 0.4, -0.65), wheel(0.4, 0.3, 0.58, 0.4, -0.65)];
  wheels.forEach(w => g.add(w));
  const gun = new THREE.Group(); gun.position.set(0, 0.98, -0.3);
  const bar = cyl(0.05, 0.05, 0.6, darkMetal, 8); bar.rotation.x = Math.PI / 2; bar.position.z = 0.3; gun.add(bar);
  const tip = new THREE.Object3D(); tip.position.z = 0.62; gun.add(tip);
  g.add(gun);
  return { group: g, wheels, gun, tip };
}

// ---------- Enemigos y escenografía de juego ----------

export function buildBookTower(height, seed = 0) {
  const g = new THREE.Group();
  const cols = ['#7b2d26', '#26466b', '#2f5d3a', '#b88a2e', '#5b3a6e', '#8c8c80'];
  let y = 0, i = 0;
  while (y < height) {
    const h = 0.5 + ((seed + i * 7) % 5) * 0.12;
    const w = 3.2 + ((seed + i * 3) % 4) * 0.25, d = 2.2 + ((seed + i) % 3) * 0.2;
    const b = box(w, h, d, toyMat(cols[(seed + i) % cols.length], 0.8), 0, y + h / 2, 0);
    b.rotation.y = (((seed * 13 + i * 5) % 7) - 3) * 0.06;
    // páginas
    const p = box(w * 0.96, h * 0.8, 0.02, plainMat(0xeee6cf), 0, y + h / 2, d / 2 + 0.01);
    p.rotation.y = b.rotation.y;
    g.add(b, p);
    y += h; i++;
  }
  g.userData.top = y;
  return g;
}

export function buildTurret() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: toTex(woodTex('#9b6a3a')), roughness: 0.7 });
  g.add(box(1.8, 0.4, 1.8, wood, 0, 0.2, 0));
  g.add(box(0.3, 1.2, 0.3, wood, 0, 0.9, 0));
  const head = new THREE.Group(); head.position.y = 1.6;
  // resortera de lápices con liga
  const pencil = (x) => { const p = cyl(0.12, 0.12, 1.6, toyMat('#e0b22c'), 6); p.rotation.x = Math.PI / 2; p.position.set(x, 0, 0.3); return p; };
  head.add(pencil(-0.3), pencil(0.3));
  head.add(box(0.9, 0.3, 0.4, wood, 0, 0, -0.3));
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 6, 16), plainMat(0xd9a08a, 0.7));
  band.position.z = 1.0; band.scale.y = 0.4; head.add(band);
  g.add(head);
  return { group: g, head };
}

export function buildTrap() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: toTex(woodTex('#c89a5e')), roughness: 0.7 });
  g.add(box(1.4, 0.12, 2.4, wood, 0, 0.06, 0));
  const bar = new THREE.Group(); bar.position.set(0, 0.14, 0);
  const u = box(1.2, 0.06, 0.06, chrome, 0, 0, 0.9); bar.add(u);
  bar.add(box(0.06, 0.06, 0.9, chrome, -0.57, 0, 0.45), box(0.06, 0.06, 0.9, chrome, 0.57, 0, 0.45));
  g.add(bar);
  const cheese = box(0.35, 0.22, 0.3, plainMat(0xf2c230, 0.6), 0, 0.23, 0.1); g.add(cheese);
  return { group: g, bar };
}

export function buildPickup(kind) {
  const g = new THREE.Group();
  const colors = { rocket: 0xff6a1a, repair: 0x38c75a, turbo: 0x2a9df4 };
  const c = colors[kind];
  const crate = box(1.1, 1.1, 1.1, plainMat(0xffffff, 0.4, 0, { color: c, emissive: c, emissiveIntensity: 0.35, transparent: true, opacity: 0.9 }));
  g.add(crate);
  const inner = box(0.5, 0.5, 0.5, plainMat(0xffffff, 0.3, 0, { emissive: 0xffffff, emissiveIntensity: 0.6 }));
  g.add(inner);
  return g;
}

export function buildGate() {
  const g = new THREE.Group();
  const pencil = (x) => {
    const p = new THREE.Group();
    const body = cyl(0.3, 0.3, 7, toyMat('#e7b52a'), 6); body.position.y = 3.5; p.add(body);
    const tipW = cyl(0.01, 0.3, 0.9, plainMat(0xe8c9a0), 6); tipW.position.y = 7.45; p.add(tipW);
    const eraser = cyl(0.3, 0.3, 0.5, plainMat(0xe58a9a), 6); eraser.position.y = 0.25; p.add(eraser);
    p.position.x = x; return p;
  };
  g.add(pencil(-4.5), pencil(4.5));
  const ribbon = box(9, 0.6, 0.08, plainMat(0xffffff, 0.5, 0, { color: 0x2fd0ff, emissive: 0x2fd0ff, emissiveIntensity: 0.6 }), 0, 6.4, 0);
  g.add(ribbon);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 40, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x2fd0ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 20; g.add(beam);
  g.userData.beam = beam; g.userData.ribbon = ribbon;
  return g;
}

export function buildVacuum() {
  const g = new THREE.Group();
  const grey = toyMat('#4a4d55', 0.45, 0.4), red = toyMat('#c22a24', 0.35, 0.2);
  g.add(box(12, 2.2, 5, grey, 0, 1.4, 0));
  g.add(box(12.4, 0.6, 5.2, red, 0, 2.6, 0));
  const brush = cyl(0.9, 0.9, 11.6, plainMat(0x2a2a2a, 0.9), 12); brush.rotation.z = Math.PI / 2; brush.position.set(0, 0.9, 2.2); g.add(brush);
  const bodyC = cyl(2.4, 2.8, 14, grey, 20); bodyC.position.set(0, 9, -2.5); bodyC.rotation.x = -0.25; g.add(bodyC);
  const bag = cyl(2.5, 2.5, 4, red, 20); bag.position.set(0, 12, -3.3); bag.rotation.x = -0.25; g.add(bag);
  const handle = cyl(0.4, 0.4, 16, darkMetal, 8); handle.position.set(0, 22, -5.6); handle.rotation.x = -0.25; g.add(handle);
  // "ojos" de luz de la aspiradora
  for (const x of [-3, 3]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3020 }));
    l.position.set(x, 2.2, 2.55); g.add(l);
  }
  return { group: g, brush };
}

export function buildCan(hex = '#c0322b', label = '#efe7d6') {
  const g = new THREE.Group();
  const side = cyl(1.4, 1.4, 3.6, toyMat(hex, 0.4, 0.3), 20); side.position.y = 1.8; g.add(side);
  const band = cyl(1.42, 1.42, 1.4, toyMat(label, 0.5), 20); band.position.y = 1.8; g.add(band);
  const top = cyl(1.38, 1.38, 0.1, chrome, 20); top.position.y = 3.62; g.add(top);
  return g;
}
