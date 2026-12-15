// Niveles en otros cuartos de la casa: Las Escaleras, El Baño y La Sala (El Gato).
// Misma escala que la cocina (20 unidades = 1 metro), modelos y texturas CC0 de Poly Haven.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Track } from './track.js';
import { addTerrain } from './world.js';
import { pbr, fitModel, footprint, getModel, loadHdr, windowPane } from './kitchen.js';

const V = THREE.Vector3;
const MM = 20;

function box(w, h, d, mat, x, y, z, parent, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
}
const paint = new THREE.MeshStandardMaterial({ color: 0xf1eee6, roughness: 0.42 });
const chrome = new THREE.MeshStandardMaterial({ color: 0xe8ecef, roughness: 0.12, metalness: 1 });
const porcelain = new THREE.MeshPhysicalMaterial({ color: 0xf7f6f2, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 });

// Cuarto: piso, 4 muros, zoclo, techo y lámparas. Devuelve colisiones de los muros.
function room(g, o) {
  const { x0, x1, z0, z1, H } = o;
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), o.floor);
  floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, cz); floor.receiveShadow = true; g.add(floor);
  for (const [x, z, ry, len] of [[cx, z1, Math.PI, w], [cx, z0, 0, w], [x1, cz, -Math.PI / 2, d], [x0, cz, Math.PI / 2, d]]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(len, H), o.wall);
    wall.position.set(x, H / 2, z); wall.rotation.y = ry; wall.receiveShadow = true; g.add(wall);
    if (o.wainscot) { // azulejo abajo (baño)
      const wa = new THREE.Mesh(new THREE.PlaneGeometry(len, o.wainscot.h), o.wainscot.mat);
      wa.position.set(x, o.wainscot.h / 2, z); wa.rotation.y = ry; wa.translateZ(0.08); wa.receiveShadow = true; g.add(wa);
    }
    if (o.base !== false) { const bb = new THREE.Mesh(new THREE.BoxGeometry(len, 2.2, 0.5), o.baseMat || paint); bb.position.set(x, 1.1, z); bb.rotation.y = ry; bb.translateZ(0.25); bb.receiveShadow = true; g.add(bb); }
  }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), o.ceil || paint);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, H, cz); g.add(ceil);
  const T = 10;
  return {
    floor,
    colliders: [
      { type: 'box', x: cx, z: z1 + T, hw: w / 2 + T, hd: T }, { type: 'box', x: cx, z: z0 - T, hw: w / 2 + T, hd: T },
      { type: 'box', x: x1 + T, z: cz, hw: T, hd: d / 2 + T }, { type: 'box', x: x0 - T, z: cz, hw: T, hd: d / 2 + T },
    ],
  };
}

// Barandal / orillas que siguen la pista (barrotes + pasamanos), en un lado o en ambos
function rails(g, track, u0, u1, sides, opts = {}) {
  const L = track.L, hw = track.halfW, mat = opts.mat || paint, rail = opts.railMat || mat;
  const step = opts.step || 2.6, hgt = opts.h ?? 5, s0 = u0 * L, s1 = (u1 < u0 ? u1 + 1 : u1) * L;
  for (const sg of sides) {
    let prev = null;
    for (let s = s0; s <= s1; s += step) {
      const p = track.pointAt(s, sg * (hw + (opts.off ?? 0.5))); const y = track.heightAt(s);
      if (opts.posts !== false) { const b = box(opts.post || 0.45, hgt, opts.post || 0.45, mat, p.x, y + hgt / 2, p.z, g); b.castShadow = !opts.noShadow; }
      const top = new V(p.x, y + hgt, p.z);
      if (prev) {
        const len = prev.distanceTo(top), m = new THREE.Mesh(new THREE.BoxGeometry(opts.rw || 0.8, opts.rh || 0.6, len + 0.3), rail);
        m.position.copy(prev).lerp(top, 0.5); m.lookAt(top); m.castShadow = true; g.add(m);
      }
      prev = top;
    }
  }
}

// Coloca modelos de Poly Haven: [archivo, x, z, rotY, tamaño(m), 'h'|'l', y, colisión, extra]
function props(g, list, world) {
  return Promise.all(list.map(async ([name, x, z, ry, size, mode, y = 0, col = false, ex = {}]) => {
    const src = await getModel(name); if (!src) return null;
    const m = fitModel(src, size, mode);
    m.position.set(x, y, z); m.rotation.y = ry;
    if (ex.rx) m.rotation.x = ex.rx; if (ex.rz) m.rotation.z = ex.rz;
    if (ex.tint) m.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiply(new THREE.Color(ex.tint)); } });
    g.add(m);
    if (col) for (const c of footprint(m, y + 1.6)) world.colliders.push(y > 0.5 ? { ...c, y0: y - 1, y1: y + 6 } : { ...c, y0: -9, y1: 6 });
    world.occluders.push(m);
    return m;
  }));
}

function lamp(g, x, y, z, color = 0xffe2b8, power = 300, dist = 160, shadow = false) {
  const l = new THREE.PointLight(color, power, dist, 1.4); l.position.set(x, y, z); g.add(l);
  if (shadow) { l.castShadow = true; l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.002; }
  return l;
}
function ceilingLight(g, x, y, z, mobile) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.4, 0.6, 24), new THREE.MeshBasicMaterial({ color: 0xfff1d6 }));
  m.material.color.multiplyScalar(2); m.position.set(x, y - 0.3, z); g.add(m);
  return lamp(g, x, y - 4, z, 0xffe6c4, mobile ? 380 : 260, 190);
}

function worldBase(track, rc) {
  return {
    colliders: rc.colliders.slice(), rugs: [], bumps: [], puddles: [], occluders: [rc.floor], floor: rc.floor,
    clear: (x, z, r) => Math.abs(track.nearest(new V(x, 0, z)).lat) > track.halfW + r + 1.5,
  };
}
// tapete con textura de tela, que frena (superficie 'rug')
function rug(g, world, cx, cz, w, d, ang, mat) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.rotation.z = ang;
  m.position.set(cx, 0.07, cz); m.receiveShadow = true; g.add(m);
  const t = new V(Math.sin(ang), 0, Math.cos(ang)), n = new V(t.z, 0, -t.x);
  world.rugs.push({ c: new V(cx, 0, cz), t, n, hl: d / 2, hw: w / 2 });
  return m;
}
function puddle(g, world, x, z, r) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshPhysicalMaterial({ color: 0xb8d4e0, roughness: 0.02, metalness: 0.1, transmission: 0, transparent: true, opacity: 0.42, clearcoat: 1 }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.06, z); m.scale.set(1, 0.55 + Math.random() * 0.4, 1); m.rotation.z = Math.random() * 3; g.add(m);
  world.puddles.push({ x, z, r: r * 0.8 });
}

// ======================= LAS ESCALERAS =======================
function buildStairs(renderer, mobile) {
  const g = new THREE.Group(); g.name = 'env-stairs';
  const H = 36; // 1.80 m de piso a piso (10 escalones de 18 cm)
  const PTS = [[-60, 62], [0, 64], [38, 62], [63, 42], [64, -18], [50, -55], [10, -74], [-40, -76], [-82, -64], [-108, -22], [-108, 28], [-80, 62]];
  const track = new Track(1, {
    pts: PTS, halfW: 5.4,
    kinds: {
      hall: { top: 'wood_floor_worn', topRep: 1 / 14, side: '#d9d2c3', sideRep: 1 / 20, rough: 0.6 },
      stairs: { top: 'dirty_carpet', topRep: 1 / 12, topColor: 0xb07a62, side: 'wood_table_worn', sideRep: 1 / 8, rough: 0.95 },
      toyramp: { top: '#ff7a1a', topRep: 1, side: '#e85f0c', sideRep: 1, rough: 0.35, thick: 1.2 },
    },
    elev: (t, uAt) => {
      const u3 = uAt(3), u4 = uAt(4), u8 = uAt(8), u11 = uAt(11);
      t.addElev(u11, u3, () => H, 'hall');
      t.addElev(u3, u4, (f) => H * (1 - Math.floor(f * 10.0) / 10), 'stairs');
      t.addElev(u8, u11, (f) => H * (f < 0.08 ? 0.04 * f / 0.08 : 0.04 + 0.96 * Math.pow((f - 0.08) / 0.92, 1.05)), 'toyramp');
      t.addWall(u3 + 0.01, u4); t.addWall(u8 + 0.02, u11); // escalera y pista naranja (orillas visibles); el pasillo es piso libre
      t.u = { u3, u4, u8, u11 };
    },
  });
  track.buildMeshes(g);
  const X0 = -135, X1 = 76, Z0 = -98, Z1 = 98, CEIL = 96;
  const wallMat = pbr('painted_plaster_wall', [6, 3], { color: 0xd9ccb0, normal: 0.6 });
  const floorMat = pbr('herringbone_parquet', [7, 7], { roughness: 0.9, normal: 0.8 });
  floorMat.envMapIntensity = 0.9;
  const rc = room(g, { x0: X0, x1: X1, z0: Z0, z1: Z1, H: CEIL, wall: wallMat, floor: floorMat });
  const world = worldBase(track, rc);
  world.box = [X0 + 4, X1 - 4, Z0 + 4, Z1 - 4];
  // Piso de arriba: losa con duela gastada (la pista corre encima)
  const SX0 = -74, SZ0 = 47;
  const slabTop = pbr('wood_floor_worn', [10, 5], { roughness: 0.8 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(X1 - SX0, H, Z1 - SZ0), [wallMat, wallMat, slabTop, wallMat, wallMat, wallMat]);
  slab.position.set((SX0 + X1) / 2, H / 2 - 0.05, (SZ0 + Z1) / 2); slab.receiveShadow = true; slab.castShadow = true; g.add(slab);
  world.occluders.push(slab);
  // canto de madera de la losa
  box(X1 - SX0, 1.6, 1.2, new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.5 }), (SX0 + X1) / 2, H - 0.8, SZ0 - 0.5, g);
  world.groundY = (x, z) => (x > SX0 && z > SZ0 ? H : 0);
  track.groundFn = world.groundY;
  // barandales sólidos (se ven): frente de la losa y lado oeste con hueco para la pista naranja
  world.colliders.push({ type: 'box', x: (SX0 + 50) / 2, z: SZ0 + 1, hw: (50 - SX0) / 2, hd: 0.8, y0: H - 3, y1: H + 12 });
  world.colliders.push({ type: 'box', x: SX0 + 1, z: (SZ0 + 54) / 2, hw: 0.8, hd: (54 - SZ0) / 2, y0: H - 3, y1: H + 12 });
  world.colliders.push({ type: 'box', x: SX0 + 1, z: (72 + Z1) / 2, hw: 0.8, hd: (Z1 - 72) / 2, y0: H - 3, y1: H + 12 });
  // la losa es pared para la planta baja
  world.colliders.push({ type: 'box', x: (SX0 + X1) / 2, z: (SZ0 + Z1) / 2, hw: (X1 - SX0) / 2, hd: (Z1 - SZ0) / 2, y0: -9, y1: H - 1 });
  // pared de la escalera (lado este, hasta el techo)
  // barandal del piso de arriba (madera oscura con barrotes blancos) y de la escalera
  const wood = pbr('wood_table_worn', [1, 1], { roughness: 0.5, color: 0x6a4026 });
  const { u3, u4, u8, u11 } = track.u;
  for (let x = SX0 + 1; x < 50; x += 3.2) box(0.5, 8, 0.5, paint, x, H + 4, SZ0 + 1, g);
  box(50 - SX0, 0.9, 1.1, wood, (SX0 + 50) / 2, H + 8.3, SZ0 + 1, g);
  for (let z = SZ0 + 1; z < Z1; z += 3.2) if (z < 54 || z > 72) box(0.5, 8, 0.5, paint, SX0 + 1, H + 4, z, g);
  box(1.1, 0.9, Z1 - 72, wood, SX0 + 1, H + 8.3, (72 + Z1) / 2, g);
  const westSg = [1, -1].find(sg => track.pointAt(((u3 + u4) / 2) * track.L, sg * 9).x < 63);
  rails(g, track, u3 + 0.01, u4 + 0.004, [westSg], { mat: paint, railMat: wood, h: 8, step: 3.2, post: 0.5, rw: 1.1, rh: 0.9 });
  // lado de la pared: zoclo alto de madera para que se vea el límite
  rails(g, track, u3 + 0.01, u4 + 0.004, [-westSg], { mat: wood, railMat: wood, h: 2.2, step: 1.4, post: 1.4, rw: 1.4, rh: 2.2, off: 0.6 });
  // pista de juguete naranja: orillas y soportes de bloques
  rails(g, track, u8, u11, [1, -1], { mat: new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.35 }), h: 1.1, step: 1.2, posts: false, off: 0.1, rw: 0.5, rh: 1.1 });
  const blockCols = [0xd23a2a, 0x2a6ad2, 0xf2c21b, 0x2aa04a];
  for (let k = 1; k < 9; k++) {
    const s = (u8 + (u11 - u8) * k / 9) * track.L, h = track.heightAt(s);
    const p = track.pointAt(s, 0);
    for (let y = 0; y + 3 <= h - 1.3; y += 3) { // la torre de bloques queda debajo de la pista, nunca encima
      const b = new THREE.Mesh(new RoundedBoxGeometry(3, 3, 3, 2, 0.35), new THREE.MeshStandardMaterial({ color: blockCols[(k + (y / 3) | 0) % 4], roughness: 0.4 }));
      b.position.set(p.x, y + 1.5, p.z); b.rotation.y = k; b.castShadow = true; b.receiveShadow = true; g.add(b);
    }
    world.colliders.push({ type: 'circle', x: p.x, z: p.z, r: 2.2, y0: -9, y1: h - 3 });
  }
  // puerta de la entrada y ventanas
  const door = new THREE.Group(); g.add(door);
  box(20, 42, 1.2, new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.55 }), 0, 21, 0, door);
  for (const [px, py] of [[-5, 30], [5, 30], [-5, 12], [5, 12]]) box(7, 13, 0.6, new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.5 }), px, py, 0.7, door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 10), chrome); knob.position.set(7.5, 20, 1.6); door.add(knob);
  door.position.set(-20, 0, Z0 + 0.7);
  const w1 = windowPane(30, 30); w1.position.set(X1 - 0.3, 58, -40); w1.rotation.y = -Math.PI / 2; g.add(w1);
  const w2 = windowPane(28, 26); w2.position.set(X0 + 0.3, 30, -40); w2.rotation.y = Math.PI / 2; g.add(w2);
  // tapete de la entrada
  const rugMat = pbr('fabric_pattern_07', [2, 2], { roughness: 1, color: 0xb08060 });
  rug(g, world, -20, -84, 26, 14, Math.PI / 2, rugMat);
  addTerrain(g, track, world.rugs, world.bumps, world.puddles, [], rugMat);
  // luz: candil colgante + lámparas
  const lights = [ceilingLight(g, -30, CEIL, -30, mobile), ceilingLight(g, 20, CEIL, 72, mobile), lamp(g, -100, 30, -60, 0xffc890, 220, 120), lamp(g, 40, 60, 10, 0xffd8a8, 300, 150), lamp(g, 50, 50, 14, 0xffe0b8, 260, 90), lamp(g, 52, 30, -10, 0xffd8a8, 200, 70)]; // luz sobre la escalera
  const decor = props(g, [
    ['vintage_grandfather_clock_01', -126, -10, Math.PI / 2, 2.0, 'h', 0, true],
    ['wooden_bookshelf_worn', -40, -94, 0, 1.9, 'h', 0, true],
    ['potted_plant_02', -126, -88, 0.5, 1.2, 'h', 0, true],
    ['rubber_boots', -2, -86, 0.4, 0.42, 'l', 0, true],
    ['side_table_tall_01', 38, -88, 0, 0.76, 'h', 0, true],
    ['alarm_clock_01', 38, -88, 0.4, 0.17, 'h', 15.2, false],
    ['baseball_bat', -6, -20, 1.2, 0.85, 'h', 0.6, true, { rz: Math.PI / 2 }],
    ['football', 18, -40, 0.6, 0.3, 'l', 0, true],
    ['baseball_01', -64, -20, 0, 0.075, 'h', 0, true],
    ['boombox', -96, -88, 0.3, 0.6, 'l', 0, true],
    ['wicker_basket_02', 30, 20, 0.3, 0.45, 'l', 0, true],
    ['potted_plant_04', -60, 90, 0, 0.6, 'h', H, false],
    ['Ottoman_01', 10, 86, 0, 0.88, 'l', H, true],
    ['modern_ceiling_lamp_01', -30, -30, 0, 1.0, 'h', CEIL - 20, false],
    ['wooden_bucket_01', -88, 6, 0, 0.5, 'h', 0, true],
    ['gamepad', -30, 30, 0.8, 0.18, 'l', 0, false],
  ], world);
  const env = loadHdr(renderer).then((e) => { world.envMap = e; world.envIntensity = 0.4; });
  const staticColliders = world.colliders;
  return { group: g, track, world, staticColliders, lights, decorReady: Promise.all([decor, env]).then(() => { /* los colliders de modelos se agregaron a world.colliders */ }),
    look: { bg: 0x4a4036, fog: [170, 420], sun: [0xffe0b8, 1.6], hemi: 0.55, exposure: 1.0 } };
}

// Azulejo hecho a mano (canvas): piezas con tono variado, junta gris y desgaste
function tileTex(opt) {
  const { n = 8, px = 512, colors, grout = '#9a9a92', gw = 3, rows = n, offset = 0, rep = [1, 1] } = opt;
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d');
  g.fillStyle = grout; g.fillRect(0, 0, px, px);
  const cw = px / n, ch = px / rows;
  for (let r = 0; r < rows; r++) for (let k = -1; k <= n; k++) {
    const x = k * cw + (r % 2 ? offset * cw : 0), y = r * ch;
    const col = colors[(r * 7 + k * 3 + ((r * k) % 5)) % colors.length];
    g.fillStyle = col; g.fillRect(x + gw / 2, y + gw / 2, cw - gw, ch - gw);
    const gr = g.createLinearGradient(x, y, x + cw, y + ch); gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0.06)');
    g.fillStyle = gr; g.fillRect(x + gw / 2, y + gw / 2, cw - gw, ch - gw);
  }
  // manchas suaves de uso
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(90,80,60,${Math.random() * 0.04})`; g.beginPath(); g.arc(Math.random() * px, Math.random() * px, 10 + Math.random() * 50, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ======================= EL BAÑO =======================
function tub() {
  const g = new THREE.Group();
  const L = 34, W = 15, Hh = 11;
  const outer = new THREE.Mesh(new RoundedBoxGeometry(L, Hh, W, 4, 1.6), porcelain); outer.position.y = Hh / 2; outer.castShadow = outer.receiveShadow = true; g.add(outer);
  const inner = new THREE.Mesh(new RoundedBoxGeometry(L - 3, Hh, W - 3, 4, 2.2), new THREE.MeshPhysicalMaterial({ color: 0xeef0ee, roughness: 0.15, clearcoat: 1, side: THREE.BackSide }));
  inner.position.y = Hh / 2 + 1.6; g.add(inner);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(L - 3.4, W - 3.4), new THREE.MeshPhysicalMaterial({ color: 0x9cc8d8, roughness: 0.03, transparent: true, opacity: 0.5, clearcoat: 1 }));
  water.rotation.x = -Math.PI / 2; water.position.y = Hh - 2.6; g.add(water);
  // espuma
  const foam = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  for (let i = 0; i < 40; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.6 + Math.random() * 1.1, 10, 8), foam); b.position.set((Math.random() - 0.5) * (L - 6), Hh - 2.4, (Math.random() - 0.5) * (W - 6)); b.scale.y = 0.5; g.add(b); }
  const fa = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.35, 8, 16, Math.PI), chrome); fa.position.set(-L / 2 + 2.4, Hh + 1.4, 0); fa.rotation.y = Math.PI / 2; g.add(fa);
  return g;
}
function toilet() {
  const g = new THREE.Group();
  const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(3.2 + Math.sin(t * Math.PI * 0.9) * 2.6 - t * 0.6, t * 8)); }
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), porcelain); bowl.scale.set(1, 1, 1.35); bowl.castShadow = true; g.add(bowl);
  const seat = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.7, 10, 28), porcelain); seat.rotation.x = Math.PI / 2; seat.scale.set(1, 1.3, 1); seat.position.y = 8.2; g.add(seat);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 4.9, 0.5, 28), porcelain); lid.scale.set(1, 1, 1.3); lid.position.set(0, 9, -6.4); lid.rotation.x = -1.35; g.add(lid);
  const tank = new THREE.Mesh(new RoundedBoxGeometry(10, 8, 4, 3, 0.8), porcelain); tank.position.set(0, 12, -7.5); tank.castShadow = true; g.add(tank);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.4, 12), chrome); btn.position.set(2.6, 16.1, -7.5); g.add(btn);
  return g;
}
function vanity(woodMat) {
  const g = new THREE.Group();
  box(24, 16, 11, woodMat, 0, 8, 0, g);
  for (const x of [-6, 6]) { box(11, 13, 0.5, woodMat, x, 8, 5.6, g); const h = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.2, 8), chrome); h.position.set(x + (x < 0 ? 4 : -4), 10, 6.2); g.add(h); }
  const top = new THREE.Mesh(new RoundedBoxGeometry(25, 1.2, 12, 2, 0.3), porcelain); top.position.y = 16.6; g.add(top);
  const basin = new THREE.Mesh(new THREE.SphereGeometry(4.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xf4f4f0, roughness: 0.15, clearcoat: 1, side: THREE.DoubleSide }));
  basin.rotation.x = Math.PI; basin.scale.set(1.2, 0.5, 0.9); basin.position.y = 17.2; g.add(basin);
  const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 3.4, 10), chrome); tap.position.set(0, 18.8, -4); g.add(tap);
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 3, 10), chrome); sp.rotation.x = Math.PI / 2; sp.position.set(0, 20.3, -2.6); g.add(sp);
  return g;
}
function towel(color, w = 9, h = 14) {
  const t = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.9, 2, 0.4), new THREE.MeshStandardMaterial({ color, roughness: 1 })); t.castShadow = true; return t;
}

function buildBath(renderer, mobile) {
  const g = new THREE.Group(); g.name = 'env-bath';
  const PTS = [[-44, -36], [-6, -38], [30, -36], [44, -18], [40, 4], [20, 12], [4, 4], [-14, 14], [-8, 30], [20, 34], [42, 30], [48, 42], [20, 46], [-30, 44], [-48, 26], [-50, -6]];
  const track = new Track(1, {
    pts: PTS, halfW: 5.4,
    kinds: { soap: { top: '#f3c6d8', topRep: 1, side: '#e8a8c0', sideRep: 1, rough: 0.25 }, scale: { top: '#e8eaec', topRep: 1, side: '#b8bcc2', sideRep: 1, rough: 0.25, thick: 1.2 } },
    elev: (t, uAt) => {
      const a = uAt(1), b = uAt(5), c = uAt(9);
      t.addElev(a - 0.012, a + 0.022, (f) => f < 0.7 ? 1.9 * f / 0.7 : 1.9 * (1 - (f - 0.7) / 0.3), 'soap'); // barra de jabón: chipote
      t.addElev(b - 0.02, b + 0.012, (f) => 2.4 * Math.pow(f, 1.3), 'scale'); // báscula: salto
      t.addElev(c - 0.01, c + 0.02, (f) => 1.6 * Math.pow(f, 1.4), 'scale');
      t.u = { a, b, c };
    },
  });
  track.buildMeshes(g);
  const X0 = -70, X1 = 70, Z0 = -56, Z1 = 64, CEIL = 54;
  // piso: cuadro de 10 cm blanco y azul pálido (8 piezas por textura = 0.8 m)
  const floorMat = new THREE.MeshPhysicalMaterial({ map: tileTex({ n: 8, colors: ['#eef0ee', '#e6eaea', '#f2f2ee', '#dfe8ec', '#e9eeee', '#c9dce6'], grout: '#a7aaa4', gw: 5, rep: [140 / 16, 120 / 16] }), roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  floorMat.envMapIntensity = 1.3;
  // muro: azulejo tipo metro (15x7.5 cm) verde agua claro
  const tile = new THREE.MeshPhysicalMaterial({ map: tileTex({ n: 4, rows: 8, offset: 0.5, colors: ['#d9ece6', '#d3e8e2', '#dff0ea', '#cfe4de'], grout: '#eef2ee', gw: 4, rep: [140 / 12, 26 / 12] }), roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1 });
  const plaster = pbr('painted_plaster_wall', [5, 2], { color: 0xd6e0dc, normal: 0.5 });
  const rc = room(g, { x0: X0, x1: X1, z0: Z0, z1: Z1, H: CEIL, wall: plaster, floor: floorMat, wainscot: { h: 26, mat: tile }, baseMat: new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.3 }) });
  const world = worldBase(track, rc);
  world.box = [X0 + 4, X1 - 4, Z0 + 4, Z1 - 4];
  // Tina en la pared norte (el patito gigante flota; torretas de ligas en la orilla)
  const T = tub(); T.position.set(-6, 0, Z1 - 8.5); g.add(T); world.occluders.push(T);
  world.colliders.push({ type: 'box', x: -6, z: Z1 - 8.5, hw: 17.2, hd: 7.7 });
  world.groundY = (x, z) => (Math.abs(x + 6) < 17 && z > Z1 - 16 ? 11 : 0);
  // Excusado (pared este) y lavabo (pared oeste) con espejo
  const wc = toilet(); wc.position.set(X1 - 10, 0, -8); wc.rotation.y = -Math.PI / 2; g.add(wc); world.occluders.push(wc);
  world.colliders.push({ type: 'box', x: X1 - 9, z: -8, hw: 9, hd: 6 });
  const woodMat = pbr('wood_table_worn', [1, 1], { roughness: 0.6, color: 0x8a6a4a });
  const vn = vanity(woodMat); vn.position.set(X0 + 6, 0, -14); vn.rotation.y = Math.PI / 2; g.add(vn); world.occluders.push(vn);
  world.colliders.push({ type: 'box', x: X0 + 6, z: -14, hw: 6.2, hd: 12.5 });
  // toallero con toallas
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 26, 10), chrome); bar.rotation.z = Math.PI / 2; bar.position.set(30, 34, Z1 - 0.8); g.add(bar);
  for (const [x, c] of [[24, 0x2f6f8f], [36, 0xe8e2d4]]) { const t = towel(c, 10, 18); t.position.set(x, 25.5, Z1 - 1.3); g.add(t); }
  // regadera: cancel de vidrio y jabonera
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.4, 40, 16), new THREE.MeshPhysicalMaterial({ color: 0xdfeef0, roughness: 0.05, transparent: true, opacity: 0.18, metalness: 0 }));
  glass.position.set(11.5, 31, Z1 - 8.5); g.add(glass);
  // tapetes de baño (frenan) y charcos (resbalan)
  const matT = pbr('fabric_pattern_07', [1.5, 1], { roughness: 1, color: 0x7fb0c8 });
  rug(g, world, -6, Z1 - 22, 22, 9, Math.PI / 2, matT);
  for (const [x, z, r] of [[-30, -36, 4.2], [20, -37, 3.6], [42, -8, 3.2], [-12, 12, 3.6], [32, 33, 3.4], [-40, 42, 4], [-49, 10, 3.6], [6, 2, 2.6]]) puddle(g, world, x, z, r);
  addTerrain(g, track, world.rugs, world.bumps, world.puddles, [], matT);
  const lights = [ceilingLight(g, -20, CEIL, 0, mobile), ceilingLight(g, 30, CEIL, 20, mobile), lamp(g, X0 + 4, 38, -14, 0xfff0d8, 160, 80)];
  const decor = props(g, [
    ['ornate_mirror_01', X0 + 0.5, -14, Math.PI / 2, 0.85, 'h', 22, false],
    ['rubber_duck_toy', -6, Z1 - 8.5, 0.6, 0.42, 'h', 8.2, false],          // patito gigante en la tina
    ['rubber_duck_toy', 10, -10, 2.4, 0.16, 'h', 0, true],
    ['rubber_duck_toy', -28, 22, 0.9, 0.13, 'h', 0, true],
    ['rubber_duck_toy', 52, 20, 4.0, 0.14, 'h', 0, true],
    ['plunger', X1 - 6, 10, 0.3, 0.42, 'h', 0, true],
    ['bleach_bottle', -60, -46, 0.5, 0.28, 'h', 0, true],
    ['drain_cleaner', -54, -48, 1.5, 0.24, 'h', 0, true],
    ['all_purpose_cleaner', 58, -46, 2.5, 0.27, 'h', 0, true],
    ['wicker_basket_02', 58, 48, 0.3, 0.5, 'l', 0, true],
    ['wooden_bucket_01', -2, -20, 0.6, 0.4, 'h', 0, true],
    ['potted_plant_04', X0 + 6, -4, 0, 0.3, 'h', 17.2, false],
    ['multi_cleaner_bottle', X0 + 4, -24, 0.4, 0.22, 'h', 17.2, false],
  ], world);
  const env = loadHdr(renderer).then((e) => { world.envMap = e; world.envIntensity = 0.55; });
  return { group: g, track, world, staticColliders: world.colliders, lights, decorReady: Promise.all([decor, env]),
    look: { bg: 0x4a5250, fog: [160, 420], sun: [0xf4f0ff, 1.0], hemi: 0.45, exposure: 0.86 } };
}

// ======================= LA SALA (EL GATO) =======================
function buildLiving(renderer, mobile) {
  const g = new THREE.Group(); g.name = 'env-living';
  const TH = 10.7; // mesa de centro: 53 cm
  const PTS = [[-100, -10], [-70, 0], [-42, 0], [-14, 0], [14, 0], [42, 0], [72, 16], [86, 52], [52, 72], [0, 70], [-50, 70], [-92, 52], [-112, 18]];
  const track = new Track(1, {
    pts: PTS, halfW: 5.4,
    kinds: { toyramp: { top: '#ff7a1a', topRep: 1, side: '#e85f0c', sideRep: 1, rough: 0.35, thick: 1.0 }, table: { top: 'wood_table_worn', topRep: 1 / 12, topColor: 0xd8b890, side: '#4a3020', sideRep: 1, rough: 0.45, thick: 0.9 } },
    elev: (t, uAt) => {
      const r0 = uAt(1), r1 = uAt(3) - 0.004, e = uAt(4) + 0.004;
      t.addElev(r0, r1, (f) => TH * f, 'toyramp');
      t.addElev(r1, e, () => TH, 'table');
      t.addWall(r0 + 0.01, r1);
      t.u = { r0, r1, e };
    },
  });
  track.buildMeshes(g);
  const X0 = -135, X1 = 115, Z0 = -60, Z1 = 100, CEIL = 54;
  const floorMat = pbr('herringbone_parquet', [8, 5], { roughness: 0.8, normal: 0.8 });
  const wallMat = pbr('painted_plaster_wall', [7, 2], { color: 0x9fb0a0, normal: 0.6 });
  const rc = room(g, { x0: X0, x1: X1, z0: Z0, z1: Z1, H: CEIL, wall: wallMat, floor: floorMat });
  const world = worldBase(track, rc);
  world.box = [X0 + 4, X1 - 4, Z0 + 4, Z1 - 4];
  const { r0, r1 } = track.u;
  rails(g, track, r0, r1, [1, -1], { mat: new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.35 }), h: 1.0, step: 1.2, posts: false, off: 0.1, rw: 0.5, rh: 1.0 });
  // tapete grande de la sala
  const rugMat = pbr('fabric_pattern_07', [3, 2], { roughness: 1, color: 0xc09070 });
  rug(g, world, -30, 38, 60, 30, Math.PI / 2, rugMat);
  addTerrain(g, track, world.rugs, world.bumps, world.puddles, [], rugMat);
  const w1 = windowPane(48, 26); w1.position.set(-20, 30, Z0 + 0.3); g.add(w1);
  const w2 = windowPane(40, 26); w2.position.set(X0 + 0.3, 30, 40); w2.rotation.y = Math.PI / 2; g.add(w2);
  const lights = [ceilingLight(g, -40, CEIL, 20, mobile), ceilingLight(g, 40, CEIL, 40, mobile), lamp(g, 100, 34, 90, 0xffc080, 240, 120)];
  const decor = props(g, [
    ['CoffeeTable_01', 0, 0, 0, 1.54, 'l', 0, true],
    ['Sofa_01', -30, 90, Math.PI, 2.3, 'l', 0, true],
    ['throw_pillows_01', -30, 88, Math.PI, 1.3, 'l', 9, false],
    ['ArmChair_01', 100, 70, -Math.PI * 0.7, 0.95, 'l', 0, true],
    ['Television_01', 30, -54, 0, 0.9, 'l', 15.2, false],
    ['side_table_01', 30, -52, 0, 0.76, 'h', 0, true],
    ['wooden_bookshelf_worn', -128, -30, Math.PI / 2, 2.0, 'h', 0, true],
    ['vintage_grandfather_clock_01', 108, -50, -Math.PI / 2, 2.1, 'h', 0, true],
    ['potted_plant_02', -126, 90, 0.4, 1.3, 'h', 0, true],
    ['Ottoman_01', 60, 36, 0.4, 0.9, 'l', 0, true],
    ['gamepad', 0, 30, 0.6, 0.18, 'l', 0, false],
    ['boombox', 80, -50, -0.3, 0.6, 'l', 0, true],
    ['chess_set', 6, 2, 0.3, 0.35, 'l', TH, false],
    ['ceramic_vase_01', -10, -3, 0, 0.3, 'h', TH, false],
    ['wicker_basket_02', -96, 86, 0.3, 0.5, 'l', 0, true],
    ['dartboard', X1 - 0.5, 20, -Math.PI / 2, 0.45, 'h', 30, false],
    ['portable_cassette_player', -60, -40, 0.3, 0.2, 'l', 0, false],
    ['football', -70, 30, 0.4, 0.3, 'l', 0, true],
  ], world);
  const env = loadHdr(renderer).then((e) => { world.envMap = e; world.envIntensity = 0.42; });
  // la mesa de centro: el tablero lo pone la pista; las patas sí chocan (las agrega props)
  return { group: g, track, world, staticColliders: world.colliders, lights, decorReady: Promise.all([decor, env]).then((r) => {
    // quitar la colisión de la mesa en su parte superior (encima se maneja)
    world.colliders.forEach(c => { if (c.type !== 'obox' && Math.abs(c.x) < 16 && Math.abs(c.z) < 11 && c.y0 === -9) c.y1 = TH - 2; });
    return r;
  }), look: { bg: 0x3e3630, fog: [160, 420], sun: [0xffc890, 1.5], hemi: 0.45, exposure: 0.98 } };
}

export function buildLevel(id, renderer) {
  const mobile = matchMedia('(pointer: coarse)').matches;
  if (id === 'stairs') return buildStairs(renderer, mobile);
  if (id === 'bath') return buildBath(renderer, mobile);
  if (id === 'living') return buildLiving(renderer, mobile);
  throw new Error('nivel ' + id);
}
