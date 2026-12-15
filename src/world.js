import * as THREE from 'three';
import { toTex, floorTex, woodTex, cabinetTex, rugTex, labelTex, wallTex } from './textures.js';
import { plainMat, toyMat, buildCan } from './models.js';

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

  // Muros
  const wm = new THREE.MeshStandardMaterial({ map: toTex(wallTex(), 6, 3), roughness: 0.9 });
  for (const [x, z, ry] of [[0, 135, Math.PI], [0, -135, 0], [135, 0, -Math.PI / 2], [-135, 0, Math.PI / 2]]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(270, 140), wm);
    w.position.set(x, 70, z); w.rotation.y = ry; w.receiveShadow = true; scene.add(w);
  }
  // Gabinetes bajos con cubierta y zoclo
  const cabMat = new THREE.MeshStandardMaterial({ map: toTex(cabinetTex(), 1, 1), roughness: 0.6 });
  const topMat = plainMat(0x3b3631, 0.35, 0.1);
  const kick = plainMat(0x2a241f, 0.8);
  const cabRun = (x0, x1, z, axis) => {
    for (let a = x0; a < x1; a += 15) {
      const len = Math.min(15, x1 - a);
      const c = axis === 'x' ? mbox(len - 0.3, 20, 15, cabMat, a + len / 2, 12, z) : mbox(15, 20, len - 0.3, cabMat, z, 12, a + len / 2);
      scene.add(c);
    }
    const len = x1 - x0, mid = (x0 + x1) / 2;
    if (axis === 'x') { scene.add(mbox(len, 1.6, 17, topMat, mid, 22.8, z + (z > 0 ? -1 : 1))); scene.add(mbox(len, 2, 13, kick, mid, 1, z + (z > 0 ? 1.5 : -1.5))); colliders.push({ type: 'box', x: mid, z, hw: len / 2, hd: 8.5 }); }
    else { scene.add(mbox(17, 1.6, len, topMat, z + (z > 0 ? -1 : 1), 22.8, mid)); scene.add(mbox(13, 2, len, kick, z + (z > 0 ? 1.5 : -1.5), 1, mid)); colliders.push({ type: 'box', x: z, z: mid, hw: 8.5, hd: len / 2 }); }
  };
  cabRun(-105, 120, 127.5, 'x');
  cabRun(-120, 120, -127.5, 'x');
  cabRun(-112, 112, 127.5, 'z');
  // gabinetes altos
  for (let a = -100; a < 110; a += 20) scene.add(mbox(19.5, 24, 10, cabMat, a + 10, 60, 130));
  // Refri
  const fridge = mbox(26, 62, 22, plainMat(0xc9cdd0, 0.3, 0.6), -118, 31, 118);
  scene.add(fridge); colliders.push({ type: 'box', x: -118, z: 118, hw: 14, hd: 12 });
  scene.add(mbox(1, 18, 1.5, plainMat(0x888888, 0.2, 0.9), -106, 40, 107));
  // Estufa en la cubierta norte
  scene.add(mbox(28, 1, 14, plainMat(0x111111, 0.2, 0.4), 30, 23.9, 127));
  for (const [dx, dz] of [[-7, -3], [7, -3], [-7, 3], [7, 3]]) {
    const b = new THREE.Mesh(new THREE.TorusGeometry(2, 0.3, 6, 20), plainMat(0x333333, 0.5, 0.7));
    b.rotation.x = Math.PI / 2; b.position.set(30 + dx, 24.5, 127 + dz); scene.add(b);
  }
  // Ventana con luz (muro este)
  const win = new THREE.Mesh(new THREE.PlaneGeometry(60, 34), new THREE.MeshBasicMaterial({ color: 0xfff1d0 }));
  win.position.set(134.5, 52, -20); win.rotation.y = -Math.PI / 2; scene.add(win);
  const frameM = plainMat(0xf0ece2, 0.6);
  scene.add(mbox(1, 2, 62, frameM, 134, 52, -20), mbox(1, 36, 2, frameM, 134, 52, -20));

  // Isla central
  const island = mbox(58, 21, 29, cabMat, 0, 11.5, 0); scene.add(island);
  scene.add(mbox(62, 1.8, 33, plainMat(0x6b5a48, 0.3, 0.1), 0, 22.9, 0));
  scene.add(mbox(54, 2, 25, kick, 0, 1, 0));
  colliders.push({ type: 'box', x: 0, z: 0, hw: 29.5, hd: 15 });
  // Frutero y cosas sobre la isla
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(5, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), plainMat(0xe9e2d0, 0.3));
  bowl.position.set(-10, 28.5, 0); bowl.rotation.x = Math.PI; scene.add(bowl);
  for (let i = 0; i < 5; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(1.6, 14, 10), plainMat([0xd23a2a, 0xf0b828, 0x7ab03a][i % 3], 0.5));
    f.position.set(-10 + Math.cos(i * 1.3) * 2.2, 25.8 + (i > 3 ? 1.6 : 0), Math.sin(i * 1.3) * 2.2); f.castShadow = true; scene.add(f);
  }

  // Mesa con sillas (se puede pasar por debajo)
  const tw = new THREE.MeshStandardMaterial({ map: toTex(woodTex('#7d4f2b'), 2, 1), roughness: 0.55 });
  const tx = -55, tz = 92;
  scene.add(mbox(40, 1.4, 25, tw, tx, 19, tz));
  for (const [dx, dz] of [[-18, -10.5], [18, -10.5], [-18, 10.5], [18, 10.5]]) {
    scene.add(mbox(1.8, 18.4, 1.8, tw, tx + dx, 9.2, tz + dz));
    colliders.push({ type: 'circle', x: tx + dx, z: tz + dz, r: 1.3 });
  }
  for (const [cx, cz, ry] of [[tx - 10, tz + 17, 0], [tx + 10, tz + 17, 0.2], [tx - 28, tz, Math.PI / 2]]) {
    const ch = new THREE.Group();
    ch.add(mbox(11, 1, 11, tw, 0, 11, 0));
    for (const [dx, dz] of [[-4.8, -4.8], [4.8, -4.8], [-4.8, 4.8], [4.8, 4.8]]) ch.add(mbox(1, 11, 1, tw, dx, 5.5, dz));
    ch.add(mbox(11, 12, 1, tw, 0, 17.5, 5.2));
    ch.position.set(cx, 0, cz); ch.rotation.y = ry; scene.add(ch);
    for (const [dx, dz] of [[-4.8, -4.8], [4.8, -4.8], [-4.8, 4.8], [4.8, 4.8]]) {
      const v = new V(dx, 0, dz).applyAxisAngle(new V(0, 1, 0), ry);
      colliders.push({ type: 'circle', x: cx + v.x, z: cz + v.z, r: 0.8 });
    }
  }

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
  for (const [x, z] of [[70, -10], [-70, -5], [20, 70], [-15, 62], [88, 60], [-88, -75]]) {
    if (!clear(x, z, 1.6)) continue;
    const c = buildCan(Math.random() < 0.5 ? '#c0322b' : '#2f6a3a'); c.position.set(x, 0, z); scene.add(c);
    colliders.push({ type: 'circle', x, z, r: 1.5 });
  }
  const spoon = new THREE.Group();
  spoon.add(mbox(0.8, 0.5, 18, toyMat('#b98550', 0.7), 0, 0.25, 0));
  const sh = new THREE.Mesh(new THREE.SphereGeometry(2, 14, 8), toyMat('#b98550', 0.7)); sh.scale.set(1, 0.25, 1.4); sh.position.set(0, 0.4, 10); spoon.add(sh);
  spoon.position.set(-30, 0, -70); spoon.rotation.y = 0.7; scene.add(spoon);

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

  return { colliders, rugs, bumps, puddles, occluders, bounds: W };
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
