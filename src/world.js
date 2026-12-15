import * as THREE from 'three';
import { toTex, floorTex, woodTex, cabinetTex, rugTex, labelTex, wallTex } from './textures.js';
import { plainMat, toyMat } from './models.js';

const V = THREE.Vector3;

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
  colliders.push({ type: 'box', x: -118, z: 118, hw: 14, hd: 12 });       // refri
  colliders.push({ type: 'box', x: 0, z: 0, hw: 29.5, hd: 15 });          // isla
  // Utilería: cajas de cereal, latas, cuchara de palo
  const clear = (x, z, r) => {
    const n = track.nearest(new V(x, 0, z));
    return Math.abs(n.lat) > track.halfW + r + 1.5;
  };
  const cereal = [['#f2d23a', '#c0261f', 'CRUNCHO', 'hojuelas'], ['#c0261f', '#f2d23a', 'BOLITAS', 'de chocolate'], ['#2b62b8', '#f4f0e6', 'AVENITA', 'integral']];
  const props = [[95, 20, 0], [-95, -60, 1], [62, 78, 2], [-20, -95, 0], [100, -40, 1], [-100, 70, 2]];
  for (const [x, z, k] of props) {
    if (!clear(x, z, 4)) continue;
    const [bg, fg, t, s] = cereal[k];
    const lt = toTex(labelTex(bg, fg, t, s));
    const m = new THREE.Mesh(new THREE.BoxGeometry(7, 11, 2.5), [plainMat(bg, 0.6), plainMat(bg, 0.6), plainMat(bg, 0.6), plainMat(bg, 0.6), new THREE.MeshStandardMaterial({ map: lt, roughness: 0.6 }), new THREE.MeshStandardMaterial({ map: lt, roughness: 0.6 })]);
    m.position.set(x, 5.5, z); m.rotation.y = (x * 7 + z) % 3; m.castShadow = true; m.receiveShadow = true; scene.add(m);
    colliders.push({ type: 'circle', x, z, r: 4 });
  }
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
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(8, 18), new THREE.MeshStandardMaterial({ map: toTex(rugTex()), roughness: 1 }));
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
  for (const u of [0.2, 0.5, 0.8]) {
    const s = u * track.L;
    const c = track.pointAt(s, (u === 0.5 ? -1 : 1) * 1.5);
    const m = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), new THREE.MeshStandardMaterial({ color: 0x9fc4d8, roughness: 0.02, metalness: 0.6, transparent: true, opacity: 0.55 }));
    m.rotation.x = -Math.PI / 2; m.position.copy(c).setY(0.05); m.scale.set(1, 0.7, 1); scene.add(m);
    puddles.push({ x: c.x, z: c.z, r: 3.2 });
  }

  return { colliders, rugs, bumps, puddles, occluders, bounds: W, floor, clear };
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
export function collide(colliders, pos, r) {
  let hit = null;
  for (const c of colliders) {
    if (c.dead) continue;
    if (c.type === 'circle') {
      const dx = pos.x - c.x, dz = pos.z - c.z, rr = r + c.r, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) {
        const d = Math.sqrt(d2); const nx = dx / d, nz = dz / d;
        pos.x = c.x + nx * rr; pos.z = c.z + nz * rr; hit = { nx, nz, c };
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
