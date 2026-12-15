import * as THREE from 'three';
import { toTex, checkerTex, cardboardTex } from './textures.js';

const V = THREE.Vector3;
const BASE = import.meta.env.BASE_URL || './';
const texL = new THREE.TextureLoader();
export function nbTex(name, rep, linear) {
  const t = texL.load(BASE + 'assets/tex/' + name); if (!linear) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// Circuito de la cocina (alrededor de la isla). Coordenadas base, se escalan.
const PTS = [[0, -30], [30, -32], [48, -20], [52, 0], [45, 22], [25, 32], [5, 28], [-10, 38], [-30, 40], [-48, 28], [-52, 5], [-45, -18], [-28, -30]];

export class Track {
  // opts: { pts, scale, halfW, elev(track, uAt), walled: [[u0,u1]...], kinds: materiales por tipo }
  constructor(scale = 1.6, opts = {}) {
    this.halfW = opts.halfW ?? 5.4;
    const pts = (opts.pts || PTS).map(([x, z]) => new V(x * scale, 0, z * scale));
    this.ctrl = pts; this.kinds = opts.kinds || {};
    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    const N = this.N = 900;
    const raw = curve.getSpacedPoints(N);
    this.p = []; this.t = []; this.n = []; this.s = [];
    let acc = 0;
    for (let i = 0; i < N; i++) {
      const a = raw[i], b = raw[i + 1];
      const t = new V().subVectors(b, a); const len = t.length(); t.divideScalar(len);
      this.p.push(a.clone()); this.t.push(t); this.n.push(new V(t.z, 0, -t.x)); this.s.push(acc);
      acc += len;
    }
    // suavizar tangentes
    for (let i = 0; i < N; i++) {
      const t = this.t[(i - 1 + N) % N].clone().add(this.t[i]).add(this.t[(i + 1) % N]).normalize();
      this.t[i] = t; this.n[i] = new V(t.z, 0, -t.x);
    }
    this.L = acc; this.ds = acc / N;
    this.elev = []; this.walled = [];
    const L = this.L;
    if (opts.elev) {
      // fracción de la pista donde queda cada punto de control
      const uAt = (k) => { let b = 0, bd = Infinity; for (let i = 0; i < N; i++) { const d = this.p[i].distanceToSquared(pts[k]); if (d < bd) { bd = d; b = i; } } return this.s[b] / L; };
      opts.elev(this, uAt);
      this.L = L;
      return;
    }
    // Plataforma de libros: rampa de subida, recta arriba y ESCALERAS de bajada
    this.addElev(0.035, 0.115, (f) => {
      const H = 1.4;
      if (f < 0.3) return H * (f / 0.3);
      if (f < 0.65) return H;
      const k = Math.floor(((f - 0.65) / 0.35) * 4);
      return H * (1 - (k + 1) / 4);
    }, 'books');
    // Rampas de cartón para saltar
    this.addElev(0.30, 0.335, (f) => 1.7 * Math.pow(f, 1.25), 'ramp');
    this.addElev(0.655, 0.685, (f) => 1.3 * Math.pow(f, 1.2), 'ramp');
    this.L = L;
  }
  addElev(u0, u1, fn, kind) {
    if (u1 < u0) { const k = 1 / (1 - u0 + u1); this.elev.push({ s0: u0 * this.L, s1: this.L, fn: (f) => fn(f * (1 - u0) * k), kind }); this.elev.push({ s0: 0, s1: u1 * this.L, fn: (f) => fn(((1 - u0) + f * u1) * k), kind }); return; }
    this.elev.push({ s0: u0 * this.L, s1: u1 * this.L, fn, kind });
  }
  // tramos con barandal/pared a los lados: no te puedes salir (pasillo, escalera, rampa alta)
  addWall(u0, u1) { if (u1 < u0) { this.walled.push([u0 * this.L, this.L], [0, u1 * this.L]); } else this.walled.push([u0 * this.L, u1 * this.L]); }
  isWalled(s) { s = this.wrap(s); for (const [a, b] of this.walled) if (s >= a && s < b) return true; return false; }
  wrap(s) { const L = this.L; return ((s % L) + L) % L; }
  heightAt(s) {
    s = this.wrap(s);
    for (const e of this.elev) if (s >= e.s0 && s < e.s1) return e.fn((s - e.s0) / (e.s1 - e.s0));
    return 0;
  }
  elevKind(s) {
    s = this.wrap(s);
    for (const e of this.elev) if (s >= e.s0 && s < e.s1) return e.kind;
    return null;
  }
  index(s) { return Math.floor(this.wrap(s) / this.ds) % this.N; }
  pointAt(s, lat = 0, out = new V()) {
    const i = this.index(s);
    const d = this.wrap(s) - this.s[i];
    return out.copy(this.p[i]).addScaledVector(this.t[i], d).addScaledVector(this.n[i], lat);
  }
  tangentAt(s) { return this.t[this.index(s)]; }
  normalAt(s) { return this.n[this.index(s)]; }
  // Punto más cercano de la pista. hint = índice anterior (rápido)
  nearest(pos, hint = -1) {
    const N = this.N;
    let best = -1, bd = Infinity;
    const scan = (i) => {
      const p = this.p[i]; const dx = pos.x - p.x, dz = pos.z - p.z; const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = i; }
    };
    if (hint >= 0) {
      for (let k = -30; k <= 30; k++) scan((hint + k + N) % N);
      if (bd > 18 * 18) { for (let i = 0; i < N; i++) scan(i); }
    } else for (let i = 0; i < N; i++) scan(i);
    const p = this.p[best], t = this.t[best], n = this.n[best];
    const dx = pos.x - p.x, dz = pos.z - p.z;
    return { i: best, s: this.s[best] + dx * t.x + dz * t.z, lat: dx * n.x + dz * n.z, dist: Math.sqrt(bd) };
  }
  // Altura del suelo en una posición del mundo
  groundAt(pos, near) {
    if (Math.abs(near.lat) <= this.halfW) return this.heightAt(near.s);
    return this.groundFn ? this.groundFn(pos.x, pos.z) : 0; // piso de arriba fuera de la pista
  }

  buildMeshes(scene, opts = {}) {
    const N = this.N, hw = this.halfW;
    // Cinta masking (crema) con tramos de cinta azul de pintor, con textura real
    const pos = [], col = [], uv = [];
    const blue = new THREE.Color(0.42, 0.62, 1.15), cream = new THREE.Color(1, 1, 1);
    const TW = 1.1;
    const push = (v, c, u, w) => { pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); uv.push(u, w); };
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const s0 = this.s[i], s1 = j === 0 ? this.L : this.s[j];
      const h0 = this.heightAt(s0) + 0.03, h1 = this.heightAt(s1 - 0.001) + 0.03;
      for (const sg of [1, -1]) {
        const c = Math.floor((s0 + (sg > 0 ? 0 : 13)) / 22) % 4 === 0 ? blue : cream;
        const u0 = s0 / (TW * 8), u1 = s1 / (TW * 8);
        const a = this.p[i].clone().addScaledVector(this.n[i], sg * (hw - 0.2)).setY(h0);
        const b = this.p[i].clone().addScaledVector(this.n[i], sg * (hw - 0.2 + TW)).setY(h0);
        const c2 = this.p[j].clone().addScaledVector(this.n[j], sg * (hw - 0.2)).setY(h1);
        const d = this.p[j].clone().addScaledVector(this.n[j], sg * (hw - 0.2 + TW)).setY(h1);
        push(a, c, u0, 0); push(b, c, u0, 1); push(d, c, u1, 1); push(a, c, u0, 0); push(d, c, u1, 1); push(c2, c, u1, 0);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const tapeMap = nbTex('nb_tape.webp'); tapeMap.wrapS = THREE.RepeatWrapping;
    const tape = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: tapeMap, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    tape.receiveShadow = true;
    scene.add(tape);

    if (opts.noStart) return this.buildElev(scene);
    // Línea de meta (cuadros)
    const ct = toTex(checkerTex(), 1, 1);
    const start = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 1.6), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
    start.rotation.x = -Math.PI / 2;
    start.position.copy(this.p[0]).setY(this.heightAt(0) + 0.03);
    start.rotation.z = Math.atan2(this.t[0].x, this.t[0].z);
    start.receiveShadow = true;
    scene.add(start);
    // Arco de meta
    const archMat = new THREE.MeshStandardMaterial({ color: 0xc0261f, roughness: 0.5 });
    const arch = new THREE.Group();
    for (const sg of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6, 0.5), archMat); p.position.set(sg * (hw + 1), 3, 0); p.castShadow = true; arch.add(p); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 2.6, 1.2, 0.4), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.6 }));
    top.position.y = 6; top.castShadow = true; arch.add(top);
    arch.position.copy(this.p[0]).setY(this.heightAt(0)); arch.rotation.y = Math.atan2(this.t[0].x, this.t[0].z);
    scene.add(arch);
    this.buildElev(scene);
  }
  buildElev(scene) {
    const N = this.N, hw = this.halfW;

    // Superficies elevadas: rampas de cartón y libros (tela gastada arriba, lomos de libros a los lados)
    const bufs = { card: { p: [], c: [], u: [] }, btop: { p: [], c: [], u: [] }, bside: { p: [], c: [], u: [] } };
    for (const k in this.kinds) { bufs[k + 'T'] = { p: [], c: [], u: [] }; bufs[k + 'S'] = { p: [], c: [], u: [] }; }
    const bookTints = ['#ffffff', '#9fb4ff', '#b6e0a8', '#ffe2a0', '#d8b8ff', '#d0c8c0'].map(c => new THREE.Color(c));
    const white = new THREE.Color(1, 1, 1), cardSide = new THREE.Color(0.8, 0.78, 0.74);
    const quad = (B, a, b, c, d, color, uvf) => {
      for (const v of [a, b, c, a, c, d]) { B.p.push(v.x, v.y, v.z); B.c.push(color.r, color.g, color.b); B.u.push(...uvf(v)); }
    };
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const s0 = this.s[i], s1 = j === 0 ? this.L : this.s[j];
      const h0 = this.heightAt(s0), h1 = this.heightAt(s1 - 0.001);
      if (h0 < 0.001 && h1 < 0.001) continue;
      const kind = this.elevKind(s0) || this.elevKind(s1 - 0.001);
      const K = this.kinds[kind];
      const books = kind === 'books';
      const L0 = this.p[i].clone().addScaledVector(this.n[i], hw), R0 = this.p[i].clone().addScaledVector(this.n[i], -hw);
      const L1 = this.p[j].clone().addScaledVector(this.n[j], hw), R1 = this.p[j].clone().addScaledVector(this.n[j], -hw);
      const top = K ? bufs[kind + 'T'] : books ? bufs.btop : bufs.card, side = K ? bufs[kind + 'S'] : books ? bufs.bside : bufs.card;
      const tc = books ? bookTints[Math.floor(s0 / 9) % bookTints.length] : white;
      const sc = books || K ? white : cardSide;
      const a0 = L0.clone().setY(h0), b0 = R0.clone().setY(h0), c1 = R1.clone().setY(h1), d1 = L1.clone().setY(h1);
      const tr = K ? K.topRep : 0.07;
      // arriba: a lo largo de la pista (u) y a lo ancho (v) para que los tablones/alfombra sigan la pista
      const topUV = K ? (v) => [((v === a0 || v === b0) ? s0 : s1) * tr, (v === a0 || v === d1 ? 0 : 1) * hw * 2 * tr] : (v) => [v.x * 0.07, v.z * 0.07];
      quad(top, a0, b0, c1, d1, tc, topUV);
      const th = K && K.thick, y0b = th ? Math.max(0, h0 - th) : 0, y1b = th ? Math.max(0, h1 - th) : 0; // thick: solo el canto (tabla, pista de juguete), no un bloque hasta el piso
      const lA = L0.clone().setY(y0b), lD = L1.clone().setY(y1b), rB = R0.clone().setY(y0b), rC = R1.clone().setY(y1b);
      const sr = K ? K.sideRep : books ? 1 / 26 : 1 / 14, sv = K ? K.sideRep : books ? 1 / 6 : 1 / 14;
      const suv = (v) => [((v.equals(lA) || v.equals(a0) || v.equals(rB) || v.equals(b0)) ? s0 : s1) * sr, v.y * sv];
      quad(side, lA, a0, d1, lD, sc, suv);
      quad(side, b0, rB, rC, c1, sc, suv);
      if (th) quad(side, lA, lD, rC, rB, sc, (v) => [v.x * sr, v.z * sr]); // panza
      if (h1 < h0 - 0.2 && !th) quad(side, lD, rC, b0.clone().setY(h0), a0.clone().setY(h0), sc, (v) => [(v.x + v.z) * sr, v.y * sv]); // frente del escalón / salto
    }
    const mk = (B, map, rough, color, normalMap) => {
      if (!B.p.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap: normalMap || null, roughness: rough, side: THREE.DoubleSide, color: color ?? 0xffffff }));
      m.castShadow = true; m.receiveShadow = true; scene.add(m);
    };
    const mkPbr = (B, name, color, rough) => {
      if (!B.p.length) return;
      if (!name || name.startsWith('#')) { mk(B, null, rough, name || color); return; }
      mk(B, nbTex(name + '_diff.webp', true), rough, color, nbTex(name + '_nor.webp', true, true));
    };
    mk(bufs.card, nbTex('nb_card.webp', true), 0.85);
    mk(bufs.btop, nbTex('nb_bookcover.webp', true), 0.8);
    mk(bufs.bside, nbTex('nb_bookspines.webp', true), 0.75);
    for (const k in this.kinds) {
      const K = this.kinds[k];
      mkPbr(bufs[k + 'T'], K.top, K.topColor, K.rough ?? 0.8);
      mkPbr(bufs[k + 'S'], K.side, K.sideColor, 0.9);
    }
  }
}
