import * as THREE from 'three';
import { toTex, floorTex, woodTex, cabinetTex, rugTex, labelTex, wallTex } from './textures.js';
import { plainMat, toyMat } from './models.js';

const V = THREE.Vector3;
import { nbTex } from './track.js';

// Caja de cereal: frente/atrás con la foto del empaque; abierta = acostada, solapas dobladas y cereal regado
const cardIn = new THREE.MeshStandardMaterial({ color: 0x9c8466, roughness: 0.95, side: THREE.BackSide });
const hidden = new THREE.MeshBasicMaterial({ visible: false });
const texCache = {};
function cerealBox(c, open) {
  const W = 9, H = 13.5, D = 3.4;
  const art = texCache[c.tex] || (texCache[c.tex] = new THREE.MeshStandardMaterial({ map: nbTex(c.tex), roughness: 0.55 }));
  const side = new THREE.MeshStandardMaterial({ color: c.side, roughness: 0.6, side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), [side, side, open ? hidden : side, side, art, art]);
  body.castShadow = true; body.receiveShadow = true;
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner); inner.add(body);
  if (!open) { body.position.y = H / 2; return g; }
  const ins = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, H - 0.05, D - 0.12), [cardIn, cardIn, hidden, cardIn, cardIn, cardIn]);
  inner.add(ins);
  // solapas de arriba, una abierta hacia afuera y otra medio doblada
  for (const [sg, ang] of [[1, 2.3], [-1, 1.25]]) {
    const hinge = new THREE.Group(); hinge.position.set(0, H / 2, sg * D / 2);
    const f = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.06, 2.3), side); f.position.z = -sg * 1.15; f.castShadow = true;
    hinge.add(f); hinge.rotation.x = ang * sg; inner.add(hinge);
  }
  // acostada: el frente mira al cielo y la boca hacia -z
  inner.rotation.x = -Math.PI / 2; inner.position.set(0, D / 2, 0); inner.rotation.z = 0.06;
  // cereal regado saliendo de la boca
  const n = 170, geo = c.flake ? new THREE.IcosahedronGeometry(0.32, 0) : new THREE.SphereGeometry(0.26, 8, 6);
  const mat = new THREE.MeshStandardMaterial({ color: c.bit, roughness: c.flake ? 0.75 : 0.55 });
  const im = new THREE.InstancedMesh(geo, mat, n); im.castShadow = true; im.receiveShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new V(), p = new V();
  for (let i = 0; i < n; i++) {
    const r = Math.pow(Math.random(), 0.7), ang = (Math.random() - 0.5) * (0.5 + r * 1.3);
    const dist = H / 2 + 0.2 + r * 11;
    const inside = i < 30;
    p.set(Math.sin(ang) * (inside ? Math.random() * 2.5 : dist * 0.55), inside ? 0.3 + Math.random() * 0.5 : 0.1 + Math.random() * (r < 0.3 ? 0.5 : 0.1), inside ? -(H / 2 - 1 - Math.random() * 3) : -dist);
    if (inside) p.x = (Math.random() - 0.5) * (W - 1);
    e.set(Math.random() * 3, Math.random() * 3, Math.random() * 3); q.setFromEuler(e);
    const s0 = 0.7 + Math.random() * 0.6; sc.set(s0, c.flake ? s0 * 0.35 : s0, s0);
    im.setMatrixAt(i, m4.compose(p, q, sc));
  }
  g.add(im);
  return g;
}

function mbox(w, h, d, mat, x, y, z, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
  return m;
}

// Construye la cocina y regresa colisionadores + zonas de terreno
export function buildKitchen(scene, track) {
  const W = 120; // interior
  const colliders = [];   // {type:'circle',x,z,r} | {type:'box',x,z,hw,hd,h}
  const rugs = [], bumps = [], puddles = [];
  const occluders = [];

  // Piso
  const ft = toTex(floorTex(), 14, 14);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.42, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  occluders.push(floor);

  // Muebles: solo colisionadores aquí; lo visual (gabinetes, refri, isla, mesa, modelos) está en kitchen.js
  colliders.push({ type: 'box', x: 7.5, z: 127.5, hw: 112.5, hd: 8.5 });   // gabinetes norte (-105..120)
  colliders.push({ type: 'box', x: 0, z: -127.5, hw: 120, hd: 8.5 });     // gabinetes sur
  colliders.push({ type: 'box', x: 127.5, z: 0, hw: 8.5, hd: 112 });      // gabinetes este
  colliders.push({ type: 'box', x: -118, z: 120.5, hw: 9.3, hd: 8.2 });    // refri (medida real: 18 x 14 + jaladeras)
  colliders.push({ type: 'box', x: 0, z: 0, hw: 29.5, hd: 15 });          // isla
  // Utilería: cajas de cereal, latas, cuchara de palo
  const clear = (x, z, r) => {
    const n = track.nearest(new V(x, 0, z));
    return Math.abs(n.lat) > track.halfW + r + 1.5;
  };
  // Cajas de cereal con empaque realista (Nano Banana 3); algunas tiradas y abiertas con cereal regado
  const CEREAL = [{ tex: 'nb_cereal1.webp', side: '#f0b818', bit: 0xd9a441, flake: true }, { tex: 'nb_cereal2.webp', side: '#5a3018', bit: 0x4a2412, flake: false }];
  const props = [[95, 20, 0, 1], [-95, -60, 1, 0], [62, 78, 1, 1], [-20, -95, 0, 0], [100, -40, 0, 0], [-100, 70, 1, 0]];
  for (const [x, z, k, open] of props) {
    if (!clear(x, z, open ? 7 : 4)) continue;
    const box = cerealBox(CEREAL[k], !!open);
    box.position.set(x, 0, z); box.rotation.y = (x * 7 + z) % 6.28; scene.add(box);
    // la caja exacta (antes eran círculos que se salían de la caja y del cereal regado: paredes invisibles)
    if (open) colliders.push(obox(x, z, 4.6, 6.8, box.rotation.y));   // acostada: 9 x 13.5
    else colliders.push(obox(x, z, 4.5, 1.7, box.rotation.y));               // parada: 9 x 3.4
  }
  addTerrain(scene, track, rugs, bumps, puddles, [0.2, 0.5, 0.8]);

  return { colliders, rugs, bumps, puddles, occluders, bounds: W, floor, clear };
}

export function addTerrain(scene, track, rugs, bumps, puddles, puddleUs = [], rugMat = null) {
  // ---- Terreno castigador fuera del carril: alfombras, topes y charcos ----
  const N = track.N;
  let lastPlaced = -100, alt = 0;
  for (let i = 0; i < N; i += 6) {
    const t0 = track.t[i], t1 = track.t[(i + 14) % N];
    const c = t0.x * t1.z - t0.z * t1.x;
    if (Math.abs(c) < 0.09 || i - lastPlaced < 70) continue;
    if (track.heightAt(track.s[i]) > 0 || track.heightAt(track.s[(i + 30) % N]) > 0) continue;
    lastPlaced = i;
    const out = c < 0 ? -1 : 1; // lado de afuera de la curva
    const p = track.p[(i + 10) % N], t = track.t[(i + 10) % N], n = track.n[(i + 10) % N];
    if (alt++ % 2 === 0) {
      const ctr = p.clone().addScaledVector(n, out * (track.halfW + 5.8));
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(8, 18), (rugMat || new THREE.MeshStandardMaterial({ map: toTex(rugTex()), roughness: 1 })));
      rug.rotation.x = -Math.PI / 2; rug.rotation.z = Math.atan2(t.x, t.z);
      rug.position.copy(ctr).setY(0.06); rug.receiveShadow = true; scene.add(rug);
      rugs.push({ c: ctr, t: t.clone(), n: n.clone(), hl: 9, hw: 4 });
    } else {
      for (let k = -2; k <= 2; k++) {
        const base = p.clone().addScaledVector(t, k * 2.6);
        const a = base.clone().addScaledVector(n, out * (track.halfW + 0.8));
        const b = base.clone().addScaledVector(n, out * (track.halfW + 8));
        const len = a.distanceTo(b);
        const bump = new THREE.Group();
        const segs = 6;
        for (let q = 0; q < segs; q++) {
          const m = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, len / segs, 10), plainMat(q % 2 ? 0x1a1a1a : 0xf2c21b, 0.6));
          m.position.y = -len / 2 + (q + 0.5) * len / segs; m.castShadow = true; m.receiveShadow = true; bump.add(m);
        }
        bump.position.copy(a).lerp(b, 0.5).setY(0.1);
        bump.quaternion.setFromUnitVectors(new V(0, 1, 0), b.clone().sub(a).normalize());
        scene.add(bump);
        bumps.push({ a: a.clone(), b: b.clone() });
      }
    }
  }
  // Charcos de agua (resbalosos)
  for (const u of puddleUs) {
    const s = u * track.L;
    const c = track.pointAt(s, (u === 0.5 ? -1 : 1) * 1.5);
    const m = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), new THREE.MeshStandardMaterial({ color: 0x9fc4d8, roughness: 0.02, metalness: 0.6, transparent: true, opacity: 0.55 }));
    m.rotation.x = -Math.PI / 2; m.position.copy(c).setY(0.05); m.scale.set(1, 0.7, 1); scene.add(m);
    puddles.push({ x: c.x, z: c.z, r: 3.2 });
  }

}

export function surfaceAt(world, pos) {
  for (const p of world.puddles) { const dx = pos.x - p.x, dz = pos.z - p.z; if (dx * dx + dz * dz < p.r * p.r) return 'puddle'; }
  for (const r of world.rugs) {
    const dx = pos.x - r.c.x, dz = pos.z - r.c.z;
    if (Math.abs(dx * r.t.x + dz * r.t.z) < r.hl && Math.abs(dx * r.n.x + dz * r.n.z) < r.hw) return 'rug';
  }
  return null;
}

export function bumpHit(world, pos) {
  for (const b of world.bumps) {
    const abx = b.b.x - b.a.x, abz = b.b.z - b.a.z;
    const t = Math.max(0, Math.min(1, ((pos.x - b.a.x) * abx + (pos.z - b.a.z) * abz) / (abx * abx + abz * abz)));
    const dx = pos.x - (b.a.x + abx * t), dz = pos.z - (b.a.z + abz * t);
    if (dx * dx + dz * dz < 0.6 * 0.6) return true;
  }
  return false;
}

// Empuja un círculo fuera de los colisionadores. Regresa la normal del choque o null
// ¿El punto (x,z) está dentro del colisionador (con margen pad)? circle | box (alineada) | obox (girada: c=cos, s=sin)
export function inCol(c, x, z, pad = 0) {
  const dx = x - c.x, dz = z - c.z;
  if (c.type === 'circle') return dx * dx + dz * dz < (c.r + pad) * (c.r + pad);
  if (c.type === 'obox') { const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; return Math.abs(lx) < c.hw + pad && Math.abs(lz) < c.hd + pad; }
  return Math.abs(dx) < c.hw + pad && Math.abs(dz) < c.hd + pad;
}
// caja girada: ang = rotation.y del objeto (hw a lo largo de su x local, hd de su z local)
export function obox(x, z, hw, hd, ang, extra = {}) { return { type: 'obox', x, z, hw, hd, c: Math.cos(ang), s: Math.sin(ang), ...extra }; }

// y opcional: los colisionadores con y0/y1 solo chocan a esa altura (piso de arriba vs. planta baja)
export function collide(colliders, pos, r, y) {
  let hit = null;
  for (const c of colliders) {
    if (c.dead) continue;
    if (y !== undefined && c.y0 !== undefined && (y < c.y0 || y > c.y1)) continue;
    if (c.type === 'circle') {
      const dx = pos.x - c.x, dz = pos.z - c.z, rr = r + c.r, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) {
        const d = Math.sqrt(d2); const nx = dx / d, nz = dz / d;
        pos.x = c.x + nx * rr; pos.z = c.z + nz * rr; hit = { nx, nz, c };
      }
    } else if (c.type === 'obox') {
      const dx = pos.x - c.x, dz = pos.z - c.z;
      const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; // a coordenadas de la caja
      const px = c.hw + r - Math.abs(lx), pz = c.hd + r - Math.abs(lz);
      if (px > 0 && pz > 0) {
        let nlx = 0, nlz = 0, ox = lx, oz = lz;
        if (px < pz) { nlx = Math.sign(lx) || 1; ox = nlx * (c.hw + r); } else { nlz = Math.sign(lz) || 1; oz = nlz * (c.hd + r); }
        // de regreso al mundo (inversa de la rotación)
        pos.x = c.x + ox * c.c + oz * c.s; pos.z = c.z - ox * c.s + oz * c.c;
        hit = { nx: nlx * c.c + nlz * c.s, nz: -nlx * c.s + nlz * c.c, c };
      }
    } else {
      const dx = pos.x - c.x, dz = pos.z - c.z;
      const px = c.hw + r - Math.abs(dx), pz = c.hd + r - Math.abs(dz);
      if (px > 0 && pz > 0) {
        if (px < pz) { const s = Math.sign(dx) || 1; pos.x = c.x + s * (c.hw + r); hit = { nx: s, nz: 0, c }; }
        else { const s = Math.sign(dz) || 1; pos.z = c.z + s * (c.hd + r); hit = { nx: 0, nz: s, c }; }
      }
    }
  }
  return hit;
}
