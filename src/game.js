import * as THREE from 'three';
import { Track } from './track.js';
import { buildKitchen, collide, inCol } from './world.js';
import { Vehicle, VEHICLES, VS } from './vehicle.js';
import { applySkin, buildWindup, buildSoldier, buildBookTower, buildTurret, buildTrap, buildPickup, buildGate, buildVacuum, buildCan, plainMat, toyMat, ITEM_INFO, celofan, textSprite } from './models.js';
import { labelTex, toTex } from './textures.js';
import { Particles } from './fx.js';
import { input, pollInput } from './input.js';
import { sfx, setEngine, setVacuum, initAudio, playMusic, setEngineKind } from './audio.js';
import { FPS } from './fps.js';
import { MISSIONS } from './missions.js';
import { Post } from './post.js';
import { buildWorkshop, setWorkshopCars } from './workshop.js';
import { buildKitchenDecor, getModel, fitModel } from './kitchen.js';
import { hasSoldier, makeSoldier, setSoldierMode, tickSoldier } from './soldier3d.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { settings, saveSettings, diff, SPEED, ASSIST, CAM } from './settings.js';

const V = THREE.Vector3;
const tmpV = new V(), tmpV2 = new V();
const wrapA = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const RIVALS = [['Cuerdas', '#c0392b'], ['Resorte', '#2d6cdf'], ['Llavecita', '#e0b020'], ['Tuerca', '#e8e8e8'], ['Muelle', '#7b3fa0']];
const KMH = 3.2;

// Suelta de la tarjeta de video lo que ya no se usa (antes cada partida se quedaba en memoria y el celular recargaba la página)
function freeGpu(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) { for (const k in m) { const v = m[k]; if (v && v.isTexture) v.dispose(); } m.dispose(); }
  });
}
export class Game {
  constructor(canvas, hud, ui) {
    this.hud = hud; this.ui = ui;
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.mobile = mobile;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
    r.outputColorSpace = THREE.SRGBColorSpace;
    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0x5e5448);
    scene.fog = new THREE.Fog(0x5e5448, 150, 400);
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.08, 700);
    scene.add(this.camera);
    // Luz: ventana cálida + ambiente de cocina
    scene.add(this.hemi = new THREE.HemisphereLight(0xaab8d6, 0x5a4636, 0.5));
    // reflejos suaves (ambiente de cuarto) para pintura, cromo y plástico
    const pm = new THREE.PMREMGenerator(r);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.35;
    const sun = this.sun = new THREE.DirectionalLight(0xffdcae, 1.9);
    sun.castShadow = true; sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
    const sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 400;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
    scene.add(sun, sun.target);
    // Cada cuarto (cocina, escaleras, baño, sala) es un grupo propio; solo se ve el activo
    const kg = this.kitchenGroup = new THREE.Group(); kg.name = 'env-kitchen'; scene.add(kg);
    const lamp = new THREE.PointLight(0xffc98c, 420, 170, 1.5); lamp.position.set(-40, 50, 60); kg.add(lamp);
    // luces cálidas bajo las alacenas (como la hoja: cocina de tarde-noche)
    const under = mobile ? [[-60, 118], [60, 118], [118, -40]] : [[-80, 118], [-20, 118], [60, 118], [110, 118], [118, 40], [118, -60], [-40, -118], [60, -118]];
    for (const [x, z] of under) { const l = new THREE.PointLight(0xffb870, 160, 75, 1.6); l.position.set(x, 26, z); kg.add(l); }

    this.track = new Track(1.6);
    this.track.buildMeshes(kg);
    this.world = buildKitchen(kg, this.track);
    this.world.box = [-131, 131, -131, 131]; // hasta los muros reales (antes ±118 dejaba una pared invisible del lado oeste)
    this.staticColliders = this.world.colliders.slice();
    this.defaultEnv = scene.environment;
    const K = { group: kg, track: this.track, world: this.world, staticColliders: this.staticColliders, look: { bg: 0x5e5448, fog: [150, 400], sun: [0xffdcae, 1.9], hemi: 0.5, exposure: 0.95 } };
    this.envs = { kitchen: K }; this.envId = 'kitchen';
    this.kitchenReady = buildKitchenDecor(kg, this.world, r).then((extra) => { this.staticColliders.push(...extra); if (this.envId === 'kitchen') this.useEnv('kitchen'); }).catch((e) => console.error('cocina', e));
    K.ready = this.kitchenReady;
    this.fx = new Particles(scene);
    this.fpsCtl = new FPS(this.camera);
    this.dyn = null;
    this.state = 'menu';
    this.t = 0; this.shake = 0; this.camHeading = 0; this.camPos = new V(0, 40, -90);
    this.showcase = null;
    this.post = new Post(r, scene, this.camera);
    this.resize();
    addEventListener('resize', () => this.resize());
    addEventListener('orientationchange', () => { for (const t of [100, 400, 900]) setTimeout(() => this.resize(), t); });
    if (window.visualViewport) visualViewport.addEventListener('resize', () => this.resize());
    if (window.ResizeObserver) new ResizeObserver(() => this.resize()).observe(r.domElement);
    this.bulletGeo = new THREE.BoxGeometry(0.09, 0.09, 1.1);
    this.bulletMat = new THREE.MeshBasicMaterial({ color: 0xffe07a, toneMapped: false });
    this.ebulletMat = new THREE.MeshBasicMaterial({ color: 0xff5a2a, toneMapped: false });
    this.bandGeo = new THREE.TorusGeometry(0.35, 0.07, 6, 14);
    this.bandMat = plainMat(0xe39a86, 0.7);
    this.rocketGeo = new THREE.CylinderGeometry(0.12, 0.16, 0.9, 8); this.rocketGeo.rotateX(Math.PI / 2);
    this.rocketMat = plainMat(0xd23a1a, 0.4);
    this.laserMat = new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.6, toneMapped: false, depthWrite: false });
    this.laserGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 6); this.laserGeo.translate(0, 0.5, 0);
  }

  // ---- Cuartos ----
  prepareEnv(id) {
    if (!id || id === 'kitchen') return this.kitchenReady;
    if (!this.envs[id]) {
      const E = this.envs[id] = { loading: true };
      E.ready = import('./levels.js').then((L) => L.buildLevel(id, this.renderer)).then((built) => {
        Object.assign(E, built); E.group.visible = false; this.scene.add(E.group); E.loading = false;
        return E.decorReady;
      }).catch((e) => console.error('nivel', id, e));
    }
    return this.envs[id].ready;
  }
  useEnv(id) {
    id = id || 'kitchen';
    const E = this.envs[id]; if (!E || !E.group) return;
    for (const k in this.envs) if (this.envs[k].group) { const was = this.envs[k].group.visible; this.envs[k].group.visible = k === id; if (this.mobile && was && k !== id) freeGpu(this.envs[k].group); }
    this.envId = id; this.track = E.track; this.world = E.world; this.staticColliders = E.staticColliders;
    const lk = E.look || {};
    this.scene.background = new THREE.Color(lk.bg ?? 0x5e5448);
    this.scene.fog = new THREE.Fog(lk.bg ?? 0x5e5448, ...(lk.fog || [150, 400]));
    this.scene.environment = E.world.envMap || this.defaultEnv;
    this.scene.environmentIntensity = E.world.envIntensity ?? 0.35;
    this.sun.color.setHex((lk.sun || [0xffdcae])[0]); this.sun.intensity = (lk.sun || [0, 1.9])[1];
    this.hemi.intensity = lk.hemi ?? 0.5;
    this.renderer.toneMappingExposure = lk.exposure ?? 0.95;
  }

  // Ver colisiones (rojo) para revisar que no haya paredes invisibles: window.__game.showColliders(true)
  showColliders(on = true) {
    if (this._colDbg) { this.scene.remove(this._colDbg); this._colDbg = null; }
    if (!on) return;
    const g = this._colDbg = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.38, depthWrite: false });
    for (const c of [...(this.colliders || this.staticColliders)]) {
      const y0 = c.y0 !== undefined ? Math.max(0, c.y0) : 0, h = Math.min(c.y1 !== undefined ? c.y1 - y0 : 8, 12);
      const m = c.type === 'circle' ? new THREE.Mesh(new THREE.CylinderGeometry(c.r, c.r, h, 20), mat) : new THREE.Mesh(new THREE.BoxGeometry(c.hw * 2, h, c.hd * 2), mat);
      m.position.set(c.x, y0 + h / 2, c.z); if (c.type === 'obox') m.rotation.y = Math.atan2(c.s, c.c);
      g.add(m);
    }
    this.scene.add(g);
  }

  applySettings() {
    const hi = settings.quality === 1;
    this.sun.castShadow = hi;
    this.post.enabled = hi;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, hi && !this.mobile ? 2 : 1.5));
    this._w = 0; this.resize();
    const v = this.player;
    if (v) this.tuneVehicle(v, true);
    for (const r of this.rivals || []) this.tuneVehicle(r, false);
  }
  tuneVehicle(v, isPlayer) {
    v.speedMul = SPEED[settings.speed];
    if (isPlayer) { const a = ASSIST[settings.assist]; v.steerRate = a.steer; v.gripMul = a.grip; }
    else { v.steerRate = 12; v.gripMul = 1.1; }
  }
  // Nivel de agresividad: dificultad elegida x número de misión
  // dificultad por número de misión: sube poco (antes el nivel 6 disparaba casi el doble de rápido); lo difícil viene de cuántos enemigos hay
  lvl() { return Math.min(1.3, 1 + ((this.mission ? this.mission.num : 1) - 1) * 0.07); }

  // resolución dinámica: si el celular no aguanta, baja la resolución poco a poco (y la sube si va sobrado)
  perf(raw) {
    if (!(raw > 0 && raw < 0.5)) return;
    this._ft = this._ft ? this._ft * 0.95 + raw * 0.05 : raw;
    this._pt = (this._pt || 0) + raw;
    if (this._pt < 1.5) return; this._pt = 0;
    const max = Math.min(devicePixelRatio, settings.quality === 1 && !this.mobile ? 2 : 1.5), min = this.mobile ? 1 : 1;
    let pr = this.renderer.getPixelRatio();
    if (this._ft > 1 / 45 && pr > min) pr = Math.max(min, pr - 0.25);
    else if (this._ft < 1 / 57 && pr < max) pr = Math.min(max, pr + 0.25);
    else return;
    this.renderer.setPixelRatio(pr); this._w = 0; this.resize();
  }

  resize() {
    // tamaño real del canvas (en iPhone innerWidth/innerHeight llegan viejos al girar y la imagen se estira)
    const c = this.renderer.domElement;
    const w = Math.max(1, Math.round(c.clientWidth || innerWidth)), h = Math.max(1, Math.round(c.clientHeight || innerHeight));
    if (w === this._w && h === this._h) return; this._w = w; this._h = h;
    this.renderer.setSize(w, h, false);
    if (this.post) this.post.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  // ---------- Garaje: taller con tornamesa ----------
  setShowcase(vehId, ids, owned) {
    if (!this.workshop) this.workshop = buildWorkshop(this.scene);
    const ws = this.workshop; ws.group.visible = true;
    ids = ids || [vehId]; owned = owned || ids;
    const builds = ids.map(id => VEHICLES[id].build(this.customFor && this.customFor(id)));
    const dark = this._dark || (this._dark = new THREE.MeshStandardMaterial({ color: 0x151310, roughness: 0.9 }));
    setWorkshopCars(ws, builds, ids.indexOf(vehId), ids.map(id => !owned.includes(id)), dark);
    this.showcase = ws.group; ws.group.userData.car = ws.cars[ids.indexOf(vehId)];
    // la cocina no se ve desde el taller: apagar sombras del sol lejos
  }
  dimShowcase() {}
  hideShowcase() { if (this.workshop) this.workshop.group.visible = false; this.showcase = null; }

  // ---------- Misiones ----------
  start(missionId, vehId) {
    try { sessionStorage.setItem('rayones-run', '1'); } catch {}
    this._aim = null;
    initAudio();
    this.clear();
    document.querySelectorAll('.screen').forEach(e => e.classList.add('hidden'));
    this.hideShowcase();
    const M = this.mission = typeof missionId === 'object' ? missionId : MISSIONS.find(m => m.id === missionId);
    this.online = !!M.online; this.netT = 0;
    this.vehId = vehId;
    const dyn = this.dyn = new THREE.Group(); this.scene.add(dyn);
    this.colliders = this.staticColliders.slice();
    this.rivals = []; this.enemies = []; this.bullets = []; this.pickups = []; this.gates = []; this.soldiers = []; this.lasers = [];
    this.score = 0; this.derribos = 0; this.item = { kind: 'rocket', n: 1 }; this.hazards = []; this.finishOrder = []; this.time = 0;
    this.vacuum = null; this.rollers = null; this.elimDone = 0; this.fpsOn = false; this.footStage = null; this.footDone = false; this.sprintPlace = 0; this.result = null; this.resetCd = 0; this.regenOn = false;

    const def = VEHICLES[vehId];
    const model = def.build(this.customFor && this.customFor(vehId));
    dyn.add(model.group);
    model.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const p = this.player = new Vehicle(def, model, this.track, this.world);
    p.isPlayer = true; this.tuneVehicle(p, true);
    p.shield = 0;
    this.combo = 0; this.lastDerribo = -9; this.lapStart = 0; this.bestLap = Infinity; this.wrongT = 0;
    const L = this.track.L;

    if (M.online && M.type !== 'fps') {
      // Carrera en línea: un lugar de salida por jugador
      const order = M.order, me = order.indexOf(this.net.id);
      const slot = (i) => [-(Math.floor(i / 2) * 7.6 + 8.5), (i % 2 ? -2.7 : 2.7)];
      p.place(L + slot(me)[0], slot(me)[1]); p.lap = -1;
      const cols = ['#ff5a3a', '#3a9dff', '#ffd23a', '#6bff8a'];
      order.forEach((id, i) => {
        if (id === this.net.id) return;
        const info = this.net.players.find(x => x.id === id) || { name: 'Jugador', car: 'jeep' };
        const rdef = VEHICLES[info.car] || VEHICLES.jeep;
        const rm = rdef.build(); dyn.add(rm.group);
        const r = new Vehicle(rdef, rm, this.track, this.world);
        r.remote = true; r.netId = id; r.name = info.name; r.color = cols[i % 4]; r.lastHit = -99;
        r.place(L + slot(i)[0], slot(i)[1]); r.lap = -1;
        r.tgt = { x: r.pos.x, z: r.pos.z, y: r.y, h: r.heading };
        const tag = textSprite(info.name.toUpperCase(), parseInt(r.color.slice(1), 16)); tag.position.y = 2.2; rm.group.add(tag);
        this.rivals.push(r);
      });
      this.spawnHazards(M);
    } else if (M.type === 'race' || M.type === 'vacuum') {
      const n = M.rivals;
      const slots = [];
      for (let i = 0; i <= n; i++) slots.push([-(Math.floor(i / 2) * 7.6 + 8.5), (i % 2 ? -2.7 : 2.7)]);
      const ps = M.type === 'vacuum' ? 0 : Math.min(n, 3);
      p.place(L + slots[ps][0], slots[ps][1]);
      let k = 0;
      for (let i = 0; i <= n; i++) {
        if (i === ps) continue;
        const [name, col] = RIVALS[k++ % RIVALS.length];
        const rd = { ...VEHICLES.windup, name, top: 27.5 + Math.random() * 1.5, accel: 23, grip: 7, handling: 2.7, hp: 60 };
        const rm = k % 3 === 0 ? applySkin('hotrod', buildWindup(col, false)) : applySkin('windup', buildWindup(col, false), col);
        dyn.add(rm.group);
        const r = new Vehicle(rd, rm, this.track, this.world);
        r.baseTop = rd.top; r.name = name; r.color = col; r.laneOff = (Math.random() - 0.5) * 3; r.laneT = 0; r.skill = 0.95 + Math.random() * 0.07; r.lastHit = -99;
        r.place(L + slots[i][0], slots[i][1]); this.tuneVehicle(r, false);
        r.lap = -1; this.rivals.push(r);
      }
      p.lap = -1;
      this.spawnHazards(M);
      if (M.type === 'vacuum') this.spawnVacuum();
      if (M.sprint) this.buildSprintGoal(M.sprint);
    } else if (M.type === 'fps' && M.online) {
      p.place(L - 4, 0); p.lap = -1; p.mesh.visible = false;
      const H = M.arena.H, spot = this.findArenaSpot(H, new V(0, 0, 0), true) || [0, 0];
      this.buildArena({ ...M.arena, C: spot });
      this.timeLeft = M.fpsTime;
      this.remotes = new Map(); this.kills = {}; for (const id of M.order) this.kills[id] = 0;
      const cols = [0xff5a3a, 0x3a9dff, 0xffd23a, 0x6bff8a];
      M.order.forEach((id, i) => {
        if (id === this.net.id) return;
        const info = this.net.players.find(x => x.id === id) || { name: 'Jugador' };
        const m = hasSoldier() ? makeSoldier(1.6, [0xe2a090, 0x9ab8e8, 0xe8d690, 0xa8e0a0][i % 4]) : buildSoldier('#b39b6b', 'stand');
        if (!hasSoldier()) m.scale.setScalar(1.45);
        const tag = textSprite(info.name.toUpperCase(), cols[i % 4]); tag.position.y = 2.3; tag.scale.multiplyScalar(0.7); m.add(tag);
        m.position.copy(this.footSpawn(i)); dyn.add(m);
        const rr = { id, name: info.name, mesh: m, tgt: { x: m.position.x, z: m.position.z, yaw: 0, cr: 0 }, dead: false, mode: null };
        m.traverse(o => { o.userData.remote = rr; });
        this.remotes.set(id, rr);
      });
    } else if (M.type === 'fps') {
      // Puro shooter: llegas a pie (la cámara baja volando a la zona de combate)
      p.place(L - 4, 0); p.lap = -1; p.mesh.visible = false;
      this.spawnHazards({ ...M, snipers: null, turrets: null, traps: null, pickups: null, shieldAt: null });
      this.buildArena();
      this.timeLeft = M.fpsTime * diff().time;
    } else if (M.type === 'assault') {
      p.place(L - 4, 0); p.lap = -1;
      this.spawnHazards(M);
      this.spawnGates();
      this.buildArena();
      this.timeLeft = M.startTime * diff().time;
    }
    this.camHeading = p.heading;
    this.camPos.copy(p.pos).add(new V(-Math.sin(p.heading) * 7, 3, -Math.cos(p.heading) * 7));
    this.hud.show(true);
    this.hud.mode(M.type === 'assault' || M.type === 'fps' ? 'assault' : 'race');
    this.hud.setPosVisible(M.type !== 'assault' && M.type !== 'fps');
    this.hud.setVacuum(null);
    { const vl = document.getElementById('vaclabel'); if (vl) vl.textContent = M.boss === 'cat' ? 'EL GATO' : 'ASPIRADORA'; }
    this.hud.setObjective(M.objective);
    this.state = 'intro'; this.introT = 0; this.lastCount = 4;
    setEngineKind(vehId === 'tank' ? 'tank' : 'engine');
    playMusic(this.musicFor(M));
    this.hud.show(false);
    const it = document.getElementById('intro-title');
    it.innerHTML = `<div class="t">${M.name}</div><div class="s">${M.objective}</div>`;
    it.classList.remove('hidden');
    this.updateHud();
  }

  musicFor(M) { return M.type === 'fps' ? 'shooter' : M.boss === 'cat' ? 'cat' : M.env === 'stairs' ? 'stairs' : M.env === 'bath' ? 'bath' : M.type === 'vacuum' ? 'cat' : 'kitchen'; }
  clear() {
    if (this.dyn) { this.scene.remove(this.dyn); freeGpu(this.dyn); this.dyn = null; }
    try { sessionStorage.removeItem('rayones-run'); } catch {}
    if (this.fpsOn) { this.fpsCtl.stop(); this.fpsOn = false; }
    input.fpsMode = false;
    document.getElementById('intro-title')?.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
    setEngine(0, false); setVacuum(0);
  }

  // Francotiradores, torretas, ratoneras y cajas
  spawnHazards(M) {
    const L = this.track.L, hw = this.track.halfW;
    const clearSpot = (pos, r) => {
      { const b = this.world.box || [-118, 118, -118, 118]; if (pos.x < b[0] + 6 || pos.x > b[1] - 6 || pos.z < b[2] + 6 || pos.z > b[3] - 6) return false; }
      for (const c of this.colliders) {
        if (inCol(c, pos.x, pos.z, r + 1)) return false;
      }
      const n = this.track.nearest(pos);
      return Math.abs(n.lat) > hw + r + 1;
    };
    const side = (u, sgn, off, r) => {
      for (const sg of [sgn, -sgn]) for (const o of [off, off + 3, off + 6]) {
        const pos = this.track.pointAt(u * L, sg * o);
        if (clearSpot(pos, r)) return pos;
      }
      return null;
    };
    if (M.snipers) for (const [u, s] of M.snipers) {
      const pos = side(u, s, hw + 6.5, 2.3); if (!pos) continue;
      const tower = buildBookTower(3.5 + Math.random() * 2, (u * 100) | 0);
      const gy = this.world.groundY ? this.world.groundY(pos.x, pos.z) : 0;
      tower.position.copy(pos).setY(gy); this.dyn.add(tower);
      let sol;
      if (hasSoldier()) { sol = makeSoldier(1.75, 0xe2c99a); setSoldierMode(sol, 'aim'); } else { sol = buildSoldier('#4f6b33'); sol.scale.setScalar(1.6); }
      sol.position.set(pos.x, gy + tower.userData.top, pos.z); this.dyn.add(sol);
      const col = { type: 'circle', x: pos.x, z: pos.z, r: 2.2, y0: gy - 2, y1: gy + 30 }; this.colliders.push(col);
      this.enemies.push({ kind: 'sniper', mesh: sol, tower, pos: new V(pos.x, gy + tower.userData.top + 1, pos.z), r: 1.1, hp: 25, alive: true, cd: 2 + Math.random() * 3, aim: 0, laser: null, pts: 150 });
    }
    if (M.turrets) for (const [u, s] of M.turrets) {
      const pos = side(u, s, hw + 4.5, 1.6); if (!pos) continue;
      const ty = this.world.groundY ? this.world.groundY(pos.x, pos.z) : 0;
      const t = buildTurret(); t.group.position.copy(pos).setY(ty); this.dyn.add(t.group);
      this.colliders.push({ type: 'circle', x: pos.x, z: pos.z, r: 1.3, y0: ty - 2, y1: ty + 4 });
      this.enemies.push({ kind: 'turret', mesh: t.group, head: t.head, pos: new V(pos.x, ty + 1.6, pos.z), r: 1.3, hp: 45, alive: true, cd: 1 + Math.random() * 2, pts: 200 });
    }
    if (M.turretXYZ) for (const [x, z, y] of M.turretXYZ) {
      const t = buildTurret(); t.group.position.set(x, y, z); this.dyn.add(t.group);
      this.enemies.push({ kind: 'turret', mesh: t.group, head: t.head, pos: new V(x, y + 1.6, z), r: 1.3, hp: 45, alive: true, cd: 1 + Math.random() * 2, pts: 200 });
    }
    // Pelotas que cruzan la pista de lado a lado (escaleras)
    this.rollers = [];
    if (M.rollers) M.rollers.forEach(([u, period], k) => {
      const g = new THREE.Group(); this.dyn.add(g);
      const R = k % 2 ? 2.4 : 1.6;
      const fb = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), plainMat(k % 2 ? 0xf2f2f2 : 0xe9e4d8, 0.6)); fb.castShadow = true; g.add(fb);
      getModel(k % 2 ? 'football' : 'baseball_01').then((src) => { if (!src || !g.parent) return; const m = fitModel(src, (R * 2) / 20, 'h'); m.position.y = -R; g.remove(fb); g.add(m); g.userData.ball = m; });
      this.rollers.push({ s: u * L, period, R, mesh: g, ph: k * 1.7, cd: 0 });
    });
    if (M.traps) for (const [u, lat] of M.traps) {
      if (this.track.heightAt(u * L) > 0) continue;
      const pos = this.track.pointAt(u * L, lat);
      const t = buildTrap(); t.group.position.copy(pos); t.group.rotation.y = Math.atan2(this.track.tangentAt(u * L).x, this.track.tangentAt(u * L).z) + Math.PI;
      this.dyn.add(t.group);
      this.enemies.push({ kind: 'trap', mesh: t.group, bar: t.bar, pos: new V(pos.x, 0.4, pos.z), r: 1.3, hp: 1, alive: true, armed: true, timer: 0, pts: 50 });
    }
    const kinds = ['rocket', 'marbles', 'repair', 'glue', 'turbo', 'trap'];
    if (M.pickups) M.pickups.forEach((u, j) => {
      [-2.4, 0, 2.4].forEach((lat, k) => {
        const s = u * L;
        const pos = this.track.pointAt(s, lat); pos.y = this.track.heightAt(s) + 1;
        const kind = kinds[(j * 3 + k) % kinds.length];
        const m = buildPickup(kind); m.position.copy(pos); this.dyn.add(m);
        this.pickups.push({ kind, mesh: m, pos, timer: 0 });
      });
    });
    // Premio raro: Celofán arriba de la plataforma de libros (premio por subir las escaleras)
    if (M.shieldAt !== null) {
      const s = (M.shieldAt ?? 0.075) * L;
      const pos = this.track.pointAt(s, 0); pos.y = this.track.heightAt(s) + 1.2;
      const m = buildPickup('shield'); m.position.copy(pos); this.dyn.add(m);
      this.pickups.push({ kind: 'shield', mesh: m, pos, timer: 0, respawn: 30 });
    }
  }

  spawnVacuum() {
    if (this.mission.boss === 'cat') return this.spawnCat();
    const v = buildVacuum();
    v.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.dyn.add(v.group);
    this.vacuum = { mesh: v.group, brush: v.brush, prog: -60, speed: 0, active: false, delay: 1.5 };
  }

  // El Gato: modelo 3D (Meshy) que te persigue, se agacha y salta
  spawnCat() {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); this.dyn.add(g);
    const tmp = new THREE.Mesh(new THREE.CapsuleGeometry(2.4, 6, 6, 12), plainMat(0xd98a3a, 0.8)); tmp.rotation.x = Math.PI / 2; tmp.position.y = 2.6; body.add(tmp);
    getModel('cat').then((src) => {
      if (!src || !g.parent) return;
      const m = fitModel(src, 0.62, 'l'); m.rotation.y = this._catRot ?? -Math.PI / 2; body.remove(tmp); body.add(m);
      m.traverse(o => { if (o.isMesh) o.castShadow = true; });
    });
    this.vacuum = { mesh: g, body, cat: true, prog: -70, speed: 0, active: false, delay: 2, stun: 0, immune: 0, pounce: null, cd: 3, lat: 0 };
  }
  catStun(msg, t = 0.9) {
    const v = this.vacuum; if (!v || v.immune > 0) return false;
    v.stun = t; v.immune = t + 2.2; v.pounce = null;
    this.hud.msg(msg, 'gate'); sfx('hit'); sfx('hiss'); this.addScore(150, 'GATO ASUSTADO +150');
    return true;
  }

  spawnGates() {
    const pts = this.mission.gates;
    let prev = this.player.pos.clone();
    pts.forEach(([x, z], i) => {
      const g = buildGate();
      const pos = new V(x, 0, z);
      g.position.copy(pos);
      const next = pts[i + 1] ? new V(pts[i + 1][0], 0, pts[i + 1][1]) : pos.clone().add(pos.clone().sub(prev));
      const dir = next.clone().sub(prev);
      g.rotation.y = Math.atan2(dir.x, dir.z);
      this.dyn.add(g);
      this.gates.push({ mesh: g, pos, done: false });
      prev = pos;
    });
    this.gateIdx = 0; this.refreshGates();
  }
  refreshGates() {
    this.gates.forEach((g, i) => {
      g.mesh.visible = !g.done && i <= this.gateIdx + 1;
      g.mesh.userData.beam.visible = i === this.gateIdx;
      g.mesh.userData.ribbon.material.emissiveIntensity = i === this.gateIdx ? 0.9 : 0.1;
    });
  }

  // Arena de la alacena para la fase a pie
  buildArena(cfg = this.mission.arena || {}) {
    const C = cfg.C ? new V(cfg.C[0], 0, cfg.C[1]) : new V(86, 0, -86), H = cfg.H || 15;
    this.arena = { C, x0: C.x - H, x1: C.x + H, z0: C.z - H, z1: C.z + H };
    const covers = [];
    const far = new V(1, 0, -1).normalize(), perp = new V(1, 0, 1).normalize();
    const add = (mesh, x, z, hw, hd) => {
      mesh.position.x += C.x + x; mesh.position.z += C.z + z;
      mesh.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.dyn.add(mesh); covers.push(mesh);
      const col = { type: 'box', x: C.x + x, z: C.z + z, hw, hd };
      this.colliders.push(col);
      return col;
    };
    const books = (x, z, h, seed) => { const t = buildBookTower(h, seed); add(t, x, z, 1.8, 1.3); return { x, z, r: 2.2 }; };
    const can = (x, z) => { const c = buildCan(Math.random() < 0.5 ? '#c0322b' : '#e0a020'); add(c, x, z, 1.4, 1.4); return { x, z, r: 1.9 }; };
    const cereal = (x, z, lying, k) => {
      const lt = toTex(labelTex(k ? '#f2d23a' : '#c0261f', k ? '#c0261f' : '#f2d23a', k ? 'CRUNCHO' : 'BOLITAS', 'familiar'));
      const mats = [0, 1, 2, 3].map(() => plainMat(k ? 0xf2d23a : 0xc0261f, 0.6)).concat([new THREE.MeshStandardMaterial({ map: lt }), new THREE.MeshStandardMaterial({ map: lt })]);
      const m = new THREE.Mesh(new THREE.BoxGeometry(7, 11, 2.5), mats);
      if (lying) { m.rotation.x = -Math.PI / 2; m.position.y = 1.25; } else m.position.y = 5.5;
      add(m, x, z, 3.5, lying ? 5.5 : 1.25);
      return { x, z, r: lying ? 4 : 3.6 };
    };
    const lay = cfg.layout || [['b', -6, -1, 2.6], ['c', 4, -5, 1], ['n', -1, 5], ['n', 8, 3], ['b', -3, 10, 3.2], ['c', 9, 10, 0], ['b', -10, -9, 2.2], ['n', 2, -12]];
    const spots = lay.map(([k, x, z, e], i) => k === 'b' ? books(x, z, e, 3 + i * 4) : k === 'c' ? cereal(x, z, !!e, i % 2) : can(x, z));
    // borde de fichas de dominó
    const dm = plainMat(0xf3eee2, 0.4);
    for (let i = -H; i <= H; i += 2.2) for (const [x, z] of [[i, -H - 1], [H + 1, i], [i, H + 1], [-H - 1, i]]) {
      if (x < -H + 6 && z > H - 6) continue; // entrada
      const d = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.4, 0.5), dm);
      d.position.set(C.x + x, 1.2, C.z + z); d.rotation.y = Math.abs(z) > H ? 0 : Math.PI / 2; d.castShadow = true; this.dyn.add(d);
    }
    this.arenaCovers = covers;
    this.arenaSpots = spots.map(s => ({ ...s, x: s.x + C.x, z: s.z + C.z, far, perp }));
  }

  startFps(cfg = this.mission) {
    const a = this.arena, M = cfg;
    this.waves = M.waves || [{ hide: 99, rush: M.rushers || 0 }]; this.wave = 0; this.waveBonus = M.waveBonus || 20;
    this.fpsOn = true; input.fpsMode = true; playMusic('shooter');
    this.hud.mode('fps');
    this.fpsCtl.start(new V(a.x0 + 2.5, 0, a.z1 - 2.5), Math.atan2(-1, 1) + Math.PI);
    const start = new V(a.x0 + 2.5, 0, a.z1 - 2.5);
    this.fpsCtl.yaw = Math.atan2(-(a.C.x - start.x), -(a.C.z - start.z));
    this.timeLeft = (M.fpsTime || M.time || 45) * diff().time;
    setEngine(0, false); setVacuum(0);
    this.soldiers = [];
    if (M.online) {
      const me = M.order.indexOf(this.net.id), sp = this.footSpawn(me);
      this.fpsCtl.pos.copy(sp); this.fpsCtl.yaw = Math.atan2(-(a.C.x - sp.x), -(a.C.z - sp.z));
      this.waves = []; this.rushers = 0; this.rushTimer = 1e9; this.netT = 0;
      this.hud.msg('¡TODOS CONTRA TODOS! GANA EL PRIMERO EN 10 BAJAS', 'big');
      this.hud.setObjective(this.killText());
      if (!input.touch && !this.mobile) try { this.renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); } catch {}
      return;
    }
    this.spawnWave(0);
    this.hud.msg(this.waves.length > 1 ? `¡A PIE! OLEADA 1 DE ${this.waves.length}` : (M.footMsg || '¡A PIE! LIMPIA LA ALACENA'), 'big');
    this.hud.setObjective('ELIMINA A TODOS LOS SOLDADOS'); this.hud.speedLines(0); this.hud.wrongWay(false);
    if (!input.touch && !this.mobile) try { this.renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); } catch {}
  }
  spawnWave(w) {
    const a = this.arena, W = this.waves[w];
    this.wave = w;
    const spots = this.arenaSpots.slice().sort(() => Math.random() - 0.5).slice(0, Math.min(W.hide, this.arenaSpots.length));
    spots.forEach((s, i) => {
      const far = s.far, perp = s.perp;
      const hide = new V(s.x + far.x * (s.r + 0.4), 0, s.z + far.z * (s.r + 0.4));
      const sg = i % 2 ? 1 : -1;
      const peek = hide.clone().addScaledVector(perp, sg * (s.r + 0.6)).addScaledVector(far, -s.r * 0.6);
      // nunca dentro de una caja, lata o libros: empujar hacia afuera y dentro de la alacena
      for (const q of [hide, peek]) for (let k = 0; k < 4; k++) { collide(this.colliders, q, 0.75); q.x = clamp(q.x, a.x0 + 1, a.x1 - 1); q.z = clamp(q.z, a.z0 + 1, a.z1 - 1); }
      const sol = this.addSoldier(hide, peek, false);
      sol.t = 1.5 + i * 0.4 + Math.random() * 2; // que no salgan todos al mismo tiempo
    });
    this.rushTimer = w === 0 ? 6 : 3; this.rushers = W.rush || 0;
  }
  addSoldier(hide, peek, rusher) {
    let m;
    if (hasSoldier()) { m = makeSoldier(1.6, 0xe2c99a); setSoldierMode(m, rusher ? 'run' : 'idle'); }
    else { m = buildSoldier('#b39b6b', rusher ? 'run' : 'stand'); m.scale.setScalar(1.45); }
    m.position.copy(hide); this.dyn.add(m);
    m.traverse(o => { o.userData.soldier = true; });
    const s = { mesh: m, hide, peek, rusher, hp: 40, alive: true, state: 'hide', t: 1 + Math.random() * 3, laser: null };
    m.userData.ref = s;
    this.soldiers.push(s);
    return s;
  }

  // ---------- Disparos ----------
  fireBullet(from, dir, speed, dmg, owner, kind = 'bullet', extra = {}) {
    if (!this.dyn) return;
    let mesh;
    if (kind === 'band') { mesh = new THREE.Mesh(this.bandGeo, this.bandMat); }
    else if (kind === 'rocket') { mesh = new THREE.Mesh(this.rocketGeo, this.rocketMat); }
    else { mesh = new THREE.Mesh(this.bulletGeo, owner === 'player' ? this.bulletMat : this.ebulletMat); if (kind === 'shell') mesh.scale.set(2.5, 2.5, 0.8); }
    mesh.position.copy(from);
    mesh.lookAt(tmpV.copy(from).add(dir));
    this.dyn.add(mesh);
    this.bullets.push({ mesh, pos: from.clone(), vel: dir.clone().multiplyScalar(speed), life: 2.2, dmg, owner, kind, ...extra });
  }

  pickTarget(origin, fwdX, fwdZ, maxD = 48, minCos = 0.8) {
    let best = null, bs = Infinity;
    const test = (pos, obj) => {
      const dx = pos.x - origin.x, dz = pos.z - origin.z, d = Math.hypot(dx, dz);
      if (d > maxD || d < 0.5) return;
      const c = (dx * fwdX + dz * fwdZ) / d;
      if (c < minCos) return;
      const sc = d * (2.2 - c);
      if (sc < bs) { bs = sc; best = obj; }
    };
    for (const r of this.rivals) if (r.alive !== false && r.wrecked <= 0) test(r.pos, { pos: r.pos, y: r.y + 0.6 * VS, vel: r.vel, ref: r });
    for (const e of this.enemies) if (e.alive && e.owner !== 'player' && !(e.kind === 'trap' && !e.armed)) test(e.pos, { pos: e.pos, y: e.pos.y, vel: null, ref: e });
    return best;
  }

  playerFire(dt) {
    const p = this.player, d = p.def;
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    const target = this.pickTarget(p.pos, fx, fz);
    this._aim = target;
    const muzzle = new V();
    p.model.tip.getWorldPosition(muzzle);
    let dir;
    if (target) {
      const tp = tmpV2.set(target.pos.x, target.y, target.pos.z);
      const tt = tp.distanceTo(muzzle) / d.bulletSpeed;
      if (target.vel) tp.addScaledVector(target.vel, tt);
      dir = tp.sub(muzzle).normalize();
    } else dir = new V(fx, 0.01, fz);
    // girar el arma hacia el objetivo
    const local = wrapA(Math.atan2(dir.x, dir.z) - p.heading);
    p.model.gun.rotation.y += (local - p.model.gun.rotation.y) * Math.min(1, dt * 20);
    const autoF = input.touch && settings.autofire === 1 && target && target.pos.distanceTo(p.pos) < 40;
    if ((input.fire || autoF) && p.fireCd <= 0 && p.wrecked <= 0) {
      p.fireCd = 1 / d.fireRate;
      const n = d.name === 'Coloso Hot Rod' ? 4 : 1;
      for (let i = 0; i < n; i++) {
        const sp = d.spread + (n > 1 ? 0.06 : 0);
        const dd = dir.clone().add(new V((Math.random() - 0.5) * sp, (Math.random() - 0.5) * sp * 0.5, (Math.random() - 0.5) * sp)).normalize();
        this.fireBullet(muzzle, dd, d.bulletSpeed + Math.max(0, p.speed), d.dmg, 'player', d.splash ? 'shell' : 'bullet', { splash: d.splash });
        if (this.online) this.net.send({ t: 'fire', x: muzzle.x, y: muzzle.y, z: muzzle.z, dx: dd.x, dy: dd.y, dz: dd.z, spd: d.bulletSpeed + Math.max(0, p.speed), dmg: d.dmg, kind: d.splash ? 'shell' : 'bullet', splash: d.splash || 0 });
      }
      this.fx.spawn(muzzle, 4, 0xffd27a, 4, 0.08, 0.12, 0, 0.3);
      sfx(d.splash ? 'cannon' : 'shot');
      if (d.splash) this.shake = Math.max(this.shake, 0.25);
    }
    if (input.rocket && this.item && this.item.n > 0 && p.wrecked <= 0) this.useItem(fx, fz);
  }

  // ---------- Objetos: cohete y trampas que sueltas ----------
  useItem(fx, fz) {
    const p = this.player, it = this.item;
    it.n--;
    const behind = new V(p.pos.x - fx * 2.4, 0, p.pos.z - fz * 2.4);
    if (it.kind === 'rocket') {
      const t2 = this.pickTarget(p.pos, fx, fz, 80, 0.5);
      const from = p.pos.clone().setY(p.y + 1.2 * VS);
      this.fireBullet(from, new V(fx, 0.05, fz), 50 + Math.max(0, p.speed), 80, 'player', 'rocket', { target: t2 && t2.ref, splash: 4.5, life: 3 });
      if (this.online) this.net.send({ t: 'fire', x: from.x, y: from.y, z: from.z, dx: fx, dy: 0.05, dz: fz, spd: 50 + Math.max(0, p.speed), dmg: 80, kind: 'rocket', splash: 4.5, target: t2 && t2.ref && t2.ref.netId });
      sfx('rocket');
    } else if (['marbles', 'glue', 'trap'].includes(it.kind)) {
      this.spawnDrop(it.kind, behind, p.heading, 'player');
      if (this.online) this.net.send({ t: 'drop', kind: it.kind, x: behind.x, z: behind.z, h: p.heading });
      this.hud.msg({ marbles: '¡CANICAS AL PISO!', glue: '¡CHARCO DE PEGAMENTO!', trap: '¡RATONERA PUESTA!' }[it.kind]);
    }
    else if (it.kind === 'shield') {
      p.shield = 7;
      if (!this.shieldMesh) { this.shieldMesh = celofan(1.6); this.shieldMesh.scale.set(1, 0.75, 1.35); }
      p.mesh.add(this.shieldMesh); this.shieldMesh.position.set(0, 0.6, 0);
      sfx('win'); this.hud.center('¡CELOFÁN!', 'go'); this.hud.msg('7 SEGUNDOS INVENCIBLE', 'gate');
    }
    if (it.n <= 0) this.item = null;
  }
  updateShield(dt) {
    const p = this.player;
    if (!(p.shield > 0)) return;
    p.shield -= dt;
    const m = this.shieldMesh;
    m.rotation.y += dt * 3; m.material.emissive.setHSL((this.t * 0.8) % 1, 1, 0.5);
    m.visible = p.shield > 1.5 || Math.floor(p.shield * 8) % 2 === 0; // parpadea al final
    if (Math.random() < 0.5) this.fx.spawn(new V(p.pos.x, p.y + 0.8, p.pos.z), 1, 0xffffff, 3, 0.3, 0.08, 0, 0.6);
    p.turbo = Math.min(1, p.turbo + dt * 0.05);
    if (p.shield <= 0) { p.mesh.remove(m); this.hud.msg('SE ACABÓ EL CELOFÁN'); }
  }

  spawnDrop(kind, pos, heading, owner) {
    const near = this.track.nearest(pos), gy = Math.abs(near.lat) <= this.track.halfW ? this.track.heightAt(near.s) : 0;
    if (kind === 'marbles') {
      const g = new THREE.Group();
      const cols = [0x4fb0ff, 0xff5a7a, 0x6bff8a, 0xffd23a];
      for (let i = 0; i < 12; i++) {
        const m = new THREE.Mesh(this.marbleGeo || (this.marbleGeo = new THREE.SphereGeometry(0.2, 10, 8)), plainMat(cols[i % 4], 0.05, 0.1, { transparent: true, opacity: 0.9 }));
        m.position.set((Math.random() - 0.5) * 3.4, 0.2, (Math.random() - 0.5) * 3.4); m.castShadow = true; g.add(m);
      }
      g.position.copy(pos).setY(gy); this.dyn.add(g);
      this.hazards.push({ kind: 'marbles', pos, r: 2.2, life: 18, arm: 0.6, mesh: g, owner });
      sfx('snap');
    } else if (kind === 'glue') {
      const m = new THREE.Mesh(new THREE.CircleGeometry(3, 24), new THREE.MeshStandardMaterial({ color: 0xf4eebc, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }));
      m.rotation.x = -Math.PI / 2; m.position.copy(pos).setY(gy + 0.05); m.scale.set(1, 0.8, 1); this.dyn.add(m);
      this.hazards.push({ kind: 'glue', pos, r: 3, life: 16, arm: 0.6, mesh: m, owner });
      sfx('land');
    } else if (kind === 'trap') {
      const t = buildTrap(); t.group.position.copy(pos).setY(gy); t.group.rotation.y = heading;
      this.dyn.add(t.group);
      this.enemies.push({ kind: 'trap', owner, mesh: t.group, bar: t.bar, pos: new V(pos.x, 0.4, pos.z), r: 1.3, hp: 1, alive: true, armed: true, timer: 0, pts: 0, arm: 0.6 });
      sfx('snap');
    }
  }

  updateHazards(dt) {
    if (this.rollers) for (const r of this.rollers) {
      const tr = this.track, A = tr.halfW + 6, w = (Math.PI * 2) / r.period;
      const lat = A * Math.sin(this.time * w + r.ph), vlat = A * w * Math.cos(this.time * w + r.ph);
      const pos = tr.pointAt(r.s, lat, tmpV); const n = tr.normalAt(r.s);
      r.mesh.position.set(pos.x, r.R, pos.z);
      const spin = r.mesh.userData.ball || r.mesh.children[0]; if (spin) { spin.rotation.x += 0; r.mesh.rotation.y = Math.atan2(n.x, n.z); r.mesh.rotateX(vlat * dt / r.R); }
      for (const v of [this.player, ...this.rivals]) {
        if (v.alive === false || v.wrecked > 0 || v.remote || v.y > 3) continue;
        const d = Math.hypot(v.pos.x - pos.x, v.pos.z - pos.z);
        if (d < r.R + 1.6 && (v.hazCd || 0) < this.time) {
          v.hazCd = this.time + 0.8;
          v.vel.x += n.x * vlat * 0.9; v.vel.z += n.z * vlat * 0.9; v.vel.multiplyScalar(0.7); v.spin = 0.35;
          this.damageVehicle(v, 10, false); sfx('hit');
          if (v.isPlayer) { this.hud.msg('¡PELOTAZO!', 'bad'); this.shake = Math.max(this.shake, 0.4); }
        }
      }
    }
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.life -= dt; h.arm -= dt;
      if (h.life < 1) h.mesh.scale.setScalar(Math.max(0.01, h.life));
      if (h.life <= 0) { this.dyn.remove(h.mesh); this.hazards.splice(i, 1); continue; }
      if (h.arm > 0) continue;
      const cat = this.vacuum && this.vacuum.cat;
      if (cat && this.vacuum.active && h.pos.distanceTo(this.vacuum.mesh.position) < h.r + 4 && this.catStun('¡SE RESBALÓ!')) { h.life = Math.min(h.life, 0.5); }
      for (const v of [this.player, ...this.rivals]) {
        if (v.alive === false || v.wrecked > 0 || v.air || v.remote) continue;
        if (Math.hypot(v.pos.x - h.pos.x, v.pos.z - h.pos.z) > h.r) continue;
        if (v.shield > 0) continue;
        if (h.kind === 'glue') { v.vel.multiplyScalar(Math.exp(-3.2 * dt)); if (!v.isPlayer) v.lastHit = this.time; }
        else if (h.kind === 'marbles' && (v.hazCd || 0) < this.time) {
          v.hazCd = this.time + 1.2; v.spin = 0.55; v.stun = 0.6; v.vel.multiplyScalar(0.65);
          if (v.isPlayer) this.hud.msg('¡CANICAS!', 'bad'); else { v.lastHit = this.time; this.addScore(100, `${v.name.toUpperCase()} DERRAPA +100`); }
        }
      }
    }
  }

  // ---------- Daño ----------
  damageVehicle(v, dmg, byPlayer) {
    if (v.wrecked > 0 || dmg <= 0) return;
    if (v.remote) return; // cada jugador calcula su propio daño
    if (v.shield > 0) { this.fx.spawn(new V(v.pos.x, v.y + 0.8, v.pos.z), 6, 0xff6ad5, 5, 0.3, 0.12, -6); return; }
    if (v.isPlayer && this.mission && this.mission.dmgMul) dmg *= this.mission.dmgMul;
    v.hp -= dmg; v.lastHurt = this.time;
    if (v.isPlayer) {
      this.hud.flash(); this.shake = Math.max(this.shake, 0.35); sfx('hurt');
    } else if (byPlayer) { v.lastHit = this.time; sfx('hit'); }
    if (v.hp <= 0) this.wreck(v, byPlayer);
  }
  wreck(v, byPlayer) {
    v.hp = 0; v.wrecked = 2.2; v.vel.multiplyScalar(0.3);
    this.fx.boom(new V(v.pos.x, v.y + 0.6 * VS, v.pos.z), 1);
    sfx('boom'); this.shake = Math.max(this.shake, v.isPlayer ? 0.8 : 0.4);
    if (v.isPlayer) { this.hud.center('¡DESTRUIDO!', 'bad'); }
    else if (byPlayer || this.time - v.lastHit < 3) {
      this.derribos++;
      this.combo = this.time - this.lastDerribo < 5 ? this.combo + 1 : 1; this.lastDerribo = this.time;
      const pts = 300 * this.combo;
      const name = ['', 'DERRIBO', 'DOBLE DERRIBO', 'TRIPLE DERRIBO', 'MASACRE'][Math.min(4, this.combo)];
      this.addScore(pts, `${name} +${pts}`, 'derribo'); sfx('derribo');
      if (this.combo > 1) this.hud.combo(this.combo);
      this.player.turbo = Math.min(1, this.player.turbo + 0.3);
    }
  }
  addScore(n, text, cls = '') { this.score += n; if (text) this.hud.msg(text, cls); }

  killEnemy(e) {
    e.alive = false;
    this.fx.boom(e.pos.clone(), e.kind === 'trap' ? 0.4 : 0.8);
    if (e.kind === 'trap') { this.snapTrap(e, null); this.addScore(e.pts, 'RATONERA DESARMADA +50'); return; }
    sfx('boom');
    if (e.laser) { e.laser.visible = false; }
    if (e.kind === 'sniper') { e.mesh.rotation.x = -1.4; e.mesh.position.y -= 0.3; this.addScore(e.pts, 'FRANCOTIRADOR ABATIDO +150', 'derribo'); }
    if (e.kind === 'turret') { e.head.rotation.x = 0.9; this.addScore(e.pts, 'TORRETA DESTRUIDA +200', 'derribo'); }
  }
  snapTrap(e, v) {
    e.armed = false; e.timer = 7; e.bar.rotation.x = 0; sfx('snap');
    e.bar.rotation.x = -Math.PI * 0.95;
    if (v && v.shield > 0) { this.hud.msg('¡EL CELOFÁN TE SALVÓ!', 'gate'); v = null; }
    if (v) {
      v.stun = 1.0; v.spin = 0.7; v.air = true; v.vy = 7; v.vel.multiplyScalar(0.35);
      const mine = e.owner === 'player';
      if (mine) v.lastHit = this.time;
      this.damageVehicle(v, mine ? 30 : 18, mine);
      if (v.isPlayer) this.hud.msg('¡RATONERA!', 'bad');
      else if (mine) this.addScore(150, `¡${v.name.toUpperCase()} CAYÓ EN TU RATONERA! +150`, 'derribo');
    }
    if (e.owner) { e.timer = Infinity; e.alive = false; setTimeout(() => this.dyn && this.dyn.remove(e.mesh), 1500); }
  }

  // ---------- Bucle ----------
  update(dt) {
    this.t += dt;
    pollInput();
    if (input.camSwitch && !this.fpsOn && (this.state === 'playing' || this.state === 'countdown')) {
      settings.cam = (settings.cam + 1) % CAM.length; saveSettings();
      this.hud.msg('CÁMARA: ' + ['NORMAL', 'LEJOS', 'CERCA', 'HOMBRO'][settings.cam]);
    }
    if (input.pause && (this.state === 'playing' || this.state === 'countdown' || this.state === 'paused')) {
      this.ui.togglePause();
    }
    if (this.state === 'menu' || this.state === 'garage' || this.state === 'missions') {
      this.updateMenuCamera(dt);
    } else if (this.state === 'intro') {
      // toma de presentación: barrido de cámara alrededor de tu carrito
      this.introT += dt;
      const p = this.player, k = Math.min(1, this.introT / 2.8), e = k * k * (3 - 2 * k);
      const a = p.heading + Math.PI * (1 - e) * 1.2 + Math.PI * 0.0;
      const dist = 14 - e * 7.6, hgt = 9 - e * 6.5;
      this.camera.position.set(p.pos.x - Math.sin(a) * dist, p.y + hgt, p.pos.z - Math.cos(a) * dist);
      this.camera.lookAt(p.pos.x, p.y + 0.8, p.pos.z);
      this.camera.fov = 60; this.camera.updateProjectionMatrix();
      this.syncAll(dt);
      if (this.introT > 2.9 || (input.fire && this.introT > 0.5)) {
        this.state = 'countdown'; this.countdown = 3.6;
        this.camPos.copy(this.camera.position);
        document.getElementById('intro-title').classList.add('hidden');
        this.hud.show(true);
      }
    } else if (this.state === 'countdown') {
      this.countdown -= dt;
      const c = Math.ceil(this.countdown - 0.6);
      if (c !== this.lastCount && c >= 0) {
        this.lastCount = c;
        if (c > 0) { this.hud.center(String(c), 'count'); sfx('count'); }
        else { this.hud.center('¡YA!', 'go'); sfx('go'); }
      }
      if (this.countdown <= 0.6) { this.state = 'playing'; if (this.mission.type === 'fps') { this.state = 'dismount'; this.dismount = 1.6; } }
      this.syncAll(dt);
      this.updateChaseCam(dt);
    } else if (this.state === 'playing') {
      this.time += dt;
      if (this.fpsOn) this.updateFps(dt); else this.updateDriving(dt);
    } else if (this.state === 'dismount') {
      this.dismount -= dt;
      const p = this.player;
      p.update(dt, { steer: 0, throttle: -1, turbo: false });
      const a = this.arena;
      const k = 1 - Math.max(0, this.dismount) / 1.6;
      const target = new V(a.x0 + 2.5, 1.15, a.z1 - 2.5);
      this.camera.position.lerp(target, Math.min(1, dt * 3 * (0.3 + k)));
      this.camera.lookAt(a.C.x, 1 + (1 - k) * 2, a.C.z);
      if (this.dismount <= 0) { this.state = 'playing'; this.startFps(this.footCfg || this.mission); }
    } else if (this.state === 'finished') {
      this.finishTimer -= dt;
      this.syncAll(dt, true);
      if (!this.fpsOn) this.updateChaseCam(dt);
      if (this.online) this.netSend(dt);
      if (this.finishTimer <= 0) { this.state = 'results'; this.ui.showResults(this.result); }
    }
    this.fx.update(dt);
    // luz/sombra sigue a la acción
    const focus = this.fpsOn ? this.fpsCtl.pos : (this.player && this.dyn ? this.player.pos : (this.showcase ? this.showcase.position : new V()));
    this.sun.position.set(focus.x + 90, 110, focus.z - 30);
    this.sun.target.position.set(focus.x, 0, focus.z);
    if (!this.noRender) { this.post.setTilt(this.fpsOn ? 0.35 : (this.state === 'garage' || this.state === 'menu' || this.state === 'missions') ? 0 : (this.mobile ? 0 : 1)); this.post.render(this.t); }
  }

  updateMenuCamera(dt) {
    if (this.state === 'garage' && this.workshop && this.showcase) {
      const ws = this.workshop, c = ws.group.position;
      ws.turn.rotation.y += (ws.target - ws.turn.rotation.y) * Math.min(1, dt * 4);
      const sw = Math.sin(this.t * 0.3) * 1.2, asp = this.camera.aspect;
      const back = asp < 1.2 ? 40 : 25; // en vertical alejarse para que quepan
      this.camera.position.set(c.x + sw, c.y + 11, c.z + back);
      this.camera.lookAt(c.x + sw * 0.3, c.y + 1.2, c.z + 1);
      this.camera.fov = 42; this.camera.updateProjectionMatrix();
      return;
    }
    const a = this.t * 0.05;
    this.camera.position.set(Math.sin(a) * 95, 34, Math.cos(a) * 95);
    this.camera.lookAt(0, 6, 0);
    this.camera.fov = 60; this.camera.updateProjectionMatrix();
  }

  syncAll(dt, coast = false) {
    const p = this.player;
    if (coast) {
      if (!this.fpsOn) p.update(dt, { steer: 0, throttle: this.result && this.result.win ? 0.4 : -1, turbo: false });
    } else p.syncMesh(dt);
    for (const r of this.rivals) if (r.alive !== false) {
      if (coast) { if (r.remote) this.updateRemote(r, dt); else this.aiDrive(r, dt); } else r.syncMesh(dt);
    }
    this.animateProps(dt);
  }

  animateProps(dt) {
    for (const pk of this.pickups) { pk.mesh.userData.item.rotation.y += dt * 2.5; pk.mesh.position.y = pk.pos.y + Math.sin(this.t * 3 + pk.pos.x) * 0.2; }
    if (this.vacuum && this.vacuum.brush) this.vacuum.brush.rotation.x += dt * 25;
    for (const g of this.gates) if (g.mesh.visible) g.mesh.userData.beam.rotation.y += dt;
  }

  // ---------- En línea ----------
  updateRemote(r, dt) {
    const t = r.tgt, k = Math.min(1, dt * 12);
    r.pos.x += (t.x - r.pos.x) * k; r.pos.z += (t.z - r.pos.z) * k; r.y += (t.y - r.y) * k;
    r.heading += wrapA(t.h - r.heading) * k;
    r.near = this.track.nearest(r.pos, r.hint); r.hint = r.near.i;
    r.fwdSpeed = Math.hypot(r.vel.x, r.vel.z);
    r.syncMesh(dt);
    if (r.wrecked <= 0) { r.mesh.rotation.z = r.roll; }
  }
  netSend(dt) {
    const p = this.player;
    this.netT -= dt;
    if (this.netT > 0) return;
    this.netT = 1 / 15;
    this.net.send({ t: 'st', x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2), y: +p.y.toFixed(2), h: +p.heading.toFixed(3), vx: +p.vel.x.toFixed(1), vz: +p.vel.z.toFixed(1), lap: p.lap, wr: p.wrecked > 0 ? 1 : 0, sh: p.shield > 0 ? 1 : 0, hp: Math.round(p.hp / p.maxHp * 100), fin: p.finished ? 1 : 0 });
  }
  netReceive(d) {
    if (!this.online || !this.dyn) return;
    if (this.mission.type === 'fps') { this.netReceiveFoot(d); return; }
    const r = this.rivals.find(x => x.netId === d.from);
    if (d.t === 'st' && r) {
      r.tgt.x = d.x; r.tgt.z = d.z; r.tgt.y = d.y; r.tgt.h = d.h; r.vel.set(d.vx, 0, d.vz); r.lap = d.lap;
      if (d.wr && r.wrecked <= 0) { r.wrecked = 99; this.fx.boom(new V(r.pos.x, r.y + 0.6 * VS, r.pos.z), 1); sfx('boom'); }
      if (!d.wr && r.wrecked > 0) { r.wrecked = 0; r.mesh.rotation.z = 0; }
      r.shield = d.sh ? 1 : 0;
    } else if (d.t === 'fire' && r) {
      const from = new V(d.x, d.y, d.z), dir = new V(d.dx, d.dy, d.dz);
      this.fireBullet(from, dir, d.spd, d.dmg, 'remote', d.kind, { splash: d.splash, target: d.target === this.net.id ? this.player : null, life: d.kind === 'rocket' ? 3 : 2.2 });
      if (r.pos.distanceTo(this.player.pos) < 30) sfx(d.kind === 'rocket' ? 'rocket' : 'shot');
    } else if (d.t === 'drop') {
      this.spawnDrop(d.kind, new V(d.x, 0, d.z), d.h, 'remote');
    } else if (d.t === 'knock' && d.target === this.net.id) {
      const p = this.player;
      if (p.shield > 0) return;
      p.air = true; p.vy = 9; p.spin = 0.8; p.stun = 1; p.vel.x += d.vx; p.vel.z += d.vz;
      this.damageVehicle(p, d.dmg, false); this.hud.msg('¡TE MANDARON A VOLAR!', 'bad');
    } else if (d.t === 'fin') {
      const who = r || null;
      if (who && !this.finishOrder.includes(who)) { who.finished = true; this.finishOrder.push(who); this.hud.msg(`${who.name.toUpperCase()} LLEGÓ ${this.finishOrder.length}º`); }
    } else if (d.t === 'left' && r) {
      r.alive = false; r.mesh.visible = false; this.hud.msg(`${r.name.toUpperCase()} SE SALIÓ`, 'bad');
    }
  }

  aiDrive(r, dt) {
    const p = this.player, tr = this.track;
    if (r.wrecked > 0) {
      r.wrecked -= dt; r.syncMesh(dt);
      if (r.wrecked <= 0) { const lap = r.lap, half = r.half; r.place(r.near.s - 3, 0); r.lap = lap; r.half = half; r.hp = r.maxHp; r.mesh.rotation.z = 0; }
      return;
    }
    r.laneT -= dt;
    if (r.laneT <= 0) { r.laneT = 1.5 + Math.random() * 2.5; r.laneOff = (Math.random() - 0.5) * 4.4; }
    let lane = r.laneOff;
    const dist = r.pos.distanceTo(p.pos);
    const dprog = p.progress() - r.progress();
    // La Pandilla de Cuerda: cierra el paso y embiste
    if (dist < 10 && p.wrecked <= 0 && !this.fpsOn) {
      if (dprog < 0 && dprog > -10) lane = clamp(p.near.lat, -3.6, 3.6); // bloquea al que viene detrás
      else if (Math.abs(dprog) < 3) lane = p.near.lat + (p.near.lat > r.near.lat ? 1.2 : -1.2) * 0; // embiste de lado
    }
    const look = r.near.s + 7 + Math.max(0, r.speed) * 0.35;
    const tp = tr.pointAt(look, lane, tmpV);
    if (dist < 4 && Math.abs(dprog) < 2.5 && p.wrecked <= 0 && !this.fpsOn) tp.copy(p.pos);
    const des = Math.atan2(tp.x - r.pos.x, tp.z - r.pos.z);
    const dh = wrapA(des - r.heading);
    const rubber = clamp(1 + dprog / 260, 0.86, 1.2) * diff().rubber;
    r.def.top = r.baseTop * r.skill * rubber;
    const ctl = { steer: clamp(-dh * 2.6, -1, 1), throttle: Math.abs(dh) > 0.8 ? 0.4 : 1, turbo: dprog > 40 && Math.random() < 0.02 };
    r.update(dt, ctl, (ev, v, x) => this.vehicleEvent(ev, v, x));
  }

  vehicleEvent(ev, v, x) {
    if (!v.isPlayer) {
      if (ev === 'lap' && this.mission && v.lap >= this.mission.laps && !v.finished) { v.finished = true; this.finishOrder.push(v); }
      return;
    }
    if (ev === 'bump') { sfx('bump'); this.shake = Math.max(this.shake, 0.3); }
    if (ev === 'land') { sfx('land'); this.shake = Math.max(this.shake, Math.min(0.6, x * 0.03)); this.fx.spawn(new V(v.pos.x, 0.2, v.pos.z), 10, 0xb8a890, 5, 0.5, 0.25, -5, 0.5); }
    if (ev === 'wall') { if (x > 8) { sfx('hit'); this.shake = Math.max(this.shake, 0.3); } }
    if (ev === 'lap') this.onPlayerLap();
  }

  // Baño: cuando el puntero completa una vuelta, el último se va por el drenaje
  updateElim() {
    const M = this.mission; if (!M.elim) return;
    const alive = [this.player, ...this.rivals].filter(v => v.alive !== false && !(v.finished));
    const lead = Math.max(...alive.map(v => v.lap));
    this.elimDone = this.elimDone || 0;
    if (lead >= 1 && lead > this.elimDone && alive.length > 1 && this.elimDone < this.rivals.length) {
      this.elimDone = lead;
      let last = null; for (const v of alive) if (!last || v.progress() < last.progress()) last = v;
      if (last === this.player) { this.player.mesh.visible = false; this.fx.spawn(new V(this.player.pos.x, 1, this.player.pos.z), 30, 0x9fc4d8, 6, 0.8, 0.3, 0, 1); this.endMission(false, '¡TE FUISTE POR EL DRENAJE!'); return; }
      last.alive = false; last.mesh.visible = false;
      this.fx.spawn(new V(last.pos.x, 1, last.pos.z), 30, 0x9fc4d8, 6, 0.8, 0.3, 0, 1);
      this.hud.center(`¡${last.name.toUpperCase()} SE FUE POR EL DRENAJE!`, 'go'); sfx('derribo');
    }
  }

  onPlayerLap() {
    const M = this.mission;
    if (!M.laps) return;
    const p = this.player;
    if (p.lap >= M.laps) { this.finishRace(); return; }
    if (p.lap > 0) {
      const lt = this.time - this.lapStart; this.lapStart = this.time;
      const best = lt < this.bestLap; if (best) this.bestLap = lt;
      this.hud.center(p.lap === M.laps - 1 ? '¡ÚLTIMA VUELTA!' : `VUELTA ${p.lap + 1}`, 'go');
      this.hud.msg(`VUELTA ${p.lap}: ${this.fmtTime(lt)}${best ? '  ¡MEJOR!' : ''}`, best ? 'gate' : '');
    } else this.lapStart = this.time;
  }

  updateDriving(dt) {
    const p = this.player, M = this.mission;
    this.resetCd -= dt;
    // Jugador
    if (p.wrecked > 0) {
      p.wrecked -= dt; p.syncMesh(dt);
      if (p.wrecked <= 0) { const lap = p.lap, half = p.half; p.place(p.near.s - 2, 0); p.lap = lap; p.half = half; p.hp = p.maxHp * 0.7; p.mesh.rotation.z = 0; this.hud.msg('¡DE VUELTA A LA PISTA!'); }
    } else {
      if (input.reset && this.resetCd <= 0) { const lap = p.lap, half = p.half; p.place(p.near.s, 0); p.lap = lap; p.half = half; this.resetCd = 2; this.hud.msg('REAPARECES EN LA PISTA'); }
      const wasTurbo = p.turboOn;
      const ctl = this.autopilot ? this.autoCtl() : { steer: input.steer, throttle: input.throttle, turbo: input.turbo };
      p.update(dt, ctl, (ev, v, x) => this.vehicleEvent(ev, v, x));
      if (p.turboOn && !wasTurbo) sfx('turbo');
      if (p.turboOn) this.fx.spawn(p.model.group.localToWorld(new V(0, 0.4, -1.1)), 2, 0x7ac8ff, 3, 0.25, 0.18, 0, 0.2);
      if (p.surface === 'rug' && Math.abs(p.speed) > 8) this.fx.spawn(new V(p.pos.x, 0.2, p.pos.z), 1, 0x8a3030, 2, 0.4, 0.15, -3, 0.5);
      if (p.surface === 'puddle' && Math.abs(p.speed) > 6) this.fx.spawn(new V(p.pos.x, 0.2, p.pos.z), 3, 0xbfe0f0, 5, 0.4, 0.12, -12, 1);
    }
    this.playerFire(dt);
    if (this.state !== 'playing') return;
    // Rivales
    for (const r of this.rivals) if (r.alive !== false) { if (r.remote) this.updateRemote(r, dt); else this.aiDrive(r, dt); }
    this.carCollisions();
    this.updateEnemies(dt);
    this.updateBullets(dt);
    this.updatePickups(dt);
    this.updateHazards(dt);
    this.updateShield(dt);
    this.animateProps(dt);
    // Choques con objetos de la cocina
    for (const v of [p, ...this.rivals]) {
      if (v.alive === false || v.wrecked > 0) continue;
      if (v.y > 3) continue;
      // barrido: a alta velocidad el carrito avanzaba más que el grueso de una pata o un poste y lo atravesaba
      let hit = null;
      if (v.prevX !== undefined) {
        const ddx = v.pos.x - v.prevX, ddz = v.pos.z - v.prevZ, dd = Math.hypot(ddx, ddz), n = Math.min(8, Math.ceil(dd / 0.45));
        if (n > 1) {
          const tx = v.pos.x, tz = v.pos.z;
          for (let k = 1; k <= n; k++) {
            v.pos.x = v.prevX + ddx * k / n; v.pos.z = v.prevZ + ddz * k / n;
            hit = collide(this.colliders, v.pos, v.radius, v.y);
            if (hit) break;
            if (k === n) { v.pos.x = tx; v.pos.z = tz; }
          }
        } else hit = collide(this.colliders, v.pos, v.radius, v.y);
      } else hit = collide(this.colliders, v.pos, v.radius, v.y);
      if (hit) {
        const vn = v.vel.x * hit.nx + v.vel.z * hit.nz;
        if (vn < 0) { v.vel.x -= hit.nx * vn * 1.4; v.vel.z -= hit.nz * vn * 1.4; v.vel.multiplyScalar(0.75); }
        if (vn < -14) { this.damageVehicle(v, (-vn - 14) * 1.2, false); if (v.isPlayer) { sfx('hit'); this.fx.spawn(new V(v.pos.x, v.y + 0.5, v.pos.z), 8, 0xffd27a, 6, 0.3, 0.1, -10); } }
      }
      { const b = this.world.box || [-118, 118, -118, 118]; v.pos.x = clamp(v.pos.x, b[0], b[1]); v.pos.z = clamp(v.pos.z, b[2], b[3]); }
    }
    if (this.online) this.netSend(dt);
    if (M.type === 'vacuum') this.updateVacuum(dt);
    if (M.elim && this.state === 'playing') this.updateElim();
    if (M.type === 'assault') this.updateAssault(dt);
    if (this.state === 'playing' && (M.foot || M.sprint) && p.wrecked <= 0) {
      const prog = p.progress() / this.track.L;
      if (M.sprint && prog >= M.sprint) { this.finishSprint(); return; }
      if (M.foot && M.foot.at && !this.footDone && prog >= M.foot.at) { this.startFoot('mid'); return; }
    }
    this.updateChaseCam(dt);
    setEngine(Math.min(1.3, Math.abs(p.speed) / p.def.top), p.wrecked <= 0);
    // blindaje que se recupera solo si llevas un rato sin recibir daño
    { const idle = this.time - (p.lastHurt ?? -99);
      this.regenOn = p.wrecked <= 0 && idle > 4 && p.hp < p.maxHp;
      if (this.regenOn) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.045 * dt); }
    this.updateHud();
  }

  // Piloto automático (solo para pruebas)
  autoCtl() {
    const p = this.player;
    let tp;
    const g = this.gates.length && this.gates[this.gateIdx];
    if (g) tp = g.pos; else tp = this.track.pointAt(p.near.s + 8 + Math.max(0, p.speed) * 0.3, 0, new V());
    const diff = wrapA(Math.atan2(tp.x - p.pos.x, tp.z - p.pos.z) - p.heading);
    return { steer: clamp(-diff * 2.6, -1, 1), throttle: Math.abs(diff) > 1 ? 0.3 : 1, turbo: p.turbo > 0.6 };
  }

  carCollisions() {
    const cars = [this.player, ...this.rivals].filter(c => c.alive !== false && c.wrecked <= 0);
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), rr = a.radius + b.radius;
      if (d >= rr || d < 1e-4 || Math.abs(a.y - b.y) > 1) continue;
      const nx = dx / d, nz = dz / d, pen = (rr - d) / 2;
      if (a.remote || b.remote) {
        // contra otro jugador: solo me muevo yo; él calcula lo suyo en su pantalla
        const me = a.remote ? b : a, o = a.remote ? a : b;
        if (!me.isPlayer || o.remote === me.remote) continue;
        const sx = me === a ? -nx : nx, sz = me === a ? -nz : nz; // de o hacia mí
        me.pos.x += sx * pen * 2; me.pos.z += sz * pen * 2;
        const rel = (me.vel.x - o.vel.x) * sx + (me.vel.z - o.vel.z) * sz;
        if (rel < 0) {
          me.vel.x -= sx * rel * 1.5; me.vel.z -= sz * rel * 1.5;
          if (me.shield > 0 && (o.knockCd || 0) < this.time) {
            o.knockCd = this.time + 1; this.net.send({ t: 'knock', target: o.netId, vx: -sx * 18, vz: -sz * 18, dmg: 35 });
            this.fx.spawn(new V(o.pos.x, o.y + 0.6 * VS, o.pos.z), 16, 0xff6ad5, 8, 0.4, 0.15, -8); sfx('boom');
          } else if (-rel > 6) { this.damageVehicle(me, (-rel - 6) * 0.8, false); sfx('hit'); this.fx.spawn(new V(me.pos.x - sx, me.y + 0.6 * VS, me.pos.z - sz), 12, 0xffd27a, 7, 0.3, 0.1, -10); }
        }
        continue;
      }
      a.pos.x -= nx * pen; a.pos.z -= nz * pen; b.pos.x += nx * pen; b.pos.z += nz * pen;
      const rv = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
      if (rv < 0) {
        const imp = -rv * 0.9;
        a.vel.x -= nx * imp; a.vel.z -= nz * imp; b.vel.x += nx * imp; b.vel.z += nz * imp;
        const sh = a.shield > 0 ? a : b.shield > 0 ? b : null;
        if (sh) {
          const o = sh === a ? b : a;
          o.air = true; o.vy = 9; o.spin = 0.8; o.stun = 1; o.vel.x += (o === b ? nx : -nx) * 18; o.vel.z += (o === b ? nz : -nz) * 18;
          o.lastHit = this.time; this.damageVehicle(o, 35, true); sfx('boom');
          this.fx.spawn(new V(o.pos.x, o.y + 0.6 * VS, o.pos.z), 16, 0xff6ad5, 8, 0.4, 0.15, -8);
          continue;
        }
        if (-rv > 6) {
          const dmg = (-rv - 6) * 1.1;
          const pl = a.isPlayer ? a : b.isPlayer ? b : null;
          this.damageVehicle(a, dmg * (b.isPlayer ? 0.6 : 1), b.isPlayer);
          this.damageVehicle(b, dmg * (a.isPlayer ? 0.6 : 1), a.isPlayer);
          if (pl) { sfx('hit'); this.fx.spawn(new V(a.pos.x + nx, a.y + 0.6 * VS, a.pos.z + nz), 12, 0xffd27a, 7, 0.3, 0.1, -10); }
        }
      }
    }
  }

  updateEnemies(dt) {
    const p = this.player;
    const tgt = this.fpsOn ? null : p;
    for (const e of this.enemies) {
      if (e.kind === 'trap') {
        if (!e.armed) { e.timer -= dt; if (e.timer <= 0) { e.armed = true; e.alive = true; e.bar.rotation.x = 0; } continue; }
        if (e.owner && (e.arm -= dt) > 0) continue;
        for (const v of [p, ...this.rivals]) {
          if (v.alive === false || v.wrecked > 0 || v.y > 0.6 + this.track.heightAt(v.near.s)) continue;
          if (e.owner === 'player' && v === p) continue;
          if (v.remote) continue;
          if (Math.hypot(v.pos.x - e.pos.x, v.pos.z - e.pos.z) < 1.4) { this.snapTrap(e, v); break; }
        }
        continue;
      }
      if (!e.alive || !tgt || p.wrecked > 0) { if (e.laser) e.laser.visible = false; continue; }
      const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = Math.hypot(dx, dz);
      if (e.kind === 'sniper') {
        e.mesh.rotation.y = Math.atan2(dx, dz);
        if (d > 55) { e.aim = 0; if (e.laser) e.laser.visible = false; continue; }
        e.cd -= dt;
        if (e.cd <= 0 && e.aim <= 0) { e.aim = 0.95 * diff().aim / Math.sqrt(this.lvl()); this.laserSfx(); }
        if (e.aim > 0) {
          e.aim -= dt;
          const bs = 75 * diff().bspd * Math.sqrt(this.lvl());
          const lead = d / bs;
          const tp = new V(p.pos.x + p.vel.x * lead, p.y + 0.6 * VS, p.pos.z + p.vel.z * lead);
          this.setLaser(e, e.pos, tp);
          if (e.aim <= 0) {
            e.laser.visible = false; e.cd = (2.2 + Math.random() * 2) * diff().cd / this.lvl();
            const dir = tp.clone().sub(e.pos).normalize();
            this.fireBullet(e.pos.clone(), dir, bs, 14 * diff().dmg, 'enemy');
            if (settings.diff === 2 || this.lvl() > 1.3) setTimeout(() => { if (e.alive && this.state === 'playing' && !this.fpsOn) this.fireBullet(e.pos.clone(), tp.clone().addScaledVector(p.vel, 0.12).sub(e.pos).normalize(), bs, 14 * diff().dmg, 'enemy'); }, 150);
            sfx('shot');
          }
        }
      } else if (e.kind === 'turret') {
        const a = Math.atan2(dx, dz);
        e.head.rotation.y += wrapA(a - e.head.rotation.y) * Math.min(1, dt * 4);
        if (d > 40) continue;
        e.cd -= dt;
        if (e.cd <= 0) {
          e.cd = 2.3 * diff().cd / this.lvl();
          const lead = d / 38;
          const base = Math.atan2(p.pos.x + p.vel.x * lead - e.pos.x, p.pos.z + p.vel.z * lead - e.pos.z);
          const offs = this.lvl() > 1.1 || settings.diff === 2 ? [-0.2, -0.1, 0, 0.1, 0.2] : [-0.12, 0, 0.12];
          for (const off of offs) this.fireBullet(e.pos.clone(), new V(Math.sin(base + off), 0, Math.cos(base + off)), 38 * diff().bspd, 10 * diff().dmg, 'enemy', 'band');
          sfx('band');
        }
      }
    }
  }
  laserSfx() { if (this.t - (this._lsfx || -9) > 0.6) { this._lsfx = this.t; sfx('laser'); } }
  setLaser(e, from, to) {
    if (!e.laser) { e.laser = new THREE.Mesh(this.laserGeo, this.laserMat); this.dyn.add(e.laser); }
    const l = e.laser; l.visible = true;
    const dir = tmpV.copy(to).sub(from); const len = dir.length();
    l.position.copy(from); l.scale.set(1, len, 1);
    l.quaternion.setFromUnitVectors(new V(0, 1, 0), dir.divideScalar(len));
  }

  updateBullets(dt) {
    const p = this.player;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      if (b.kind === 'rocket' && b.target) {
        const t = b.target; const tp = t.pos; const ty = t.y !== undefined ? t.y + 0.6 * VS : tp.y;
        const want = tmpV.set(tp.x, ty, tp.z).sub(b.pos).normalize().multiplyScalar(b.vel.length());
        b.vel.lerp(want, Math.min(1, dt * 3.5));
        if ((t.alive === false) || (t.wrecked > 0)) b.target = null;
        this.fx.spawn(b.pos, 2, 0xffaa40, 1.5, 0.35, 0.25, 1, 0.3);
      }
      if (b.kind === 'band') b.mesh.rotation.z += dt * 12;
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);
      if (b.kind !== 'band') b.mesh.lookAt(tmpV.copy(b.pos).add(b.vel));
      let dead = b.life <= 0 || b.pos.y < 0;
      if (!dead && b.owner === 'player') {
        for (const r of this.rivals) {
          if (r.alive === false || r.wrecked > 0) continue;
          if (Math.hypot(b.pos.x - r.pos.x, b.pos.z - r.pos.z) < 1.2 * VS && Math.abs(b.pos.y - (r.y + 0.6 * VS)) < 1.2 * VS) {
            this.damageVehicle(r, b.dmg, true); dead = true; this.hud.hitmark();
            this.fx.spawn(b.pos, 6, 0xfff0a0, 5, 0.2, 0.1, -10); break;
          }
        }
        if (!dead && this.vacuum && this.vacuum.cat && b.pos.distanceTo(this.vacuum.mesh.position) < 5.5) {
          dead = true; this.hud.hitmark(); this.fx.spawn(b.pos, 8, 0xf0a050, 5, 0.3, 0.12, -6); this.catStun(b.kind === 'rocket' ? '¡MIAU! (COHETAZO)' : '¡MIAU!', b.kind === 'rocket' ? 2.4 : 0.9);
        }
        if (!dead) for (const e of this.enemies) {
          if (!e.alive || e.owner === 'player' || (e.kind === 'trap' && !e.armed)) continue;
          if (b.pos.distanceTo(e.pos) < e.r + 0.4) {
            e.hp -= b.dmg; dead = true; sfx('hit'); this.hud.hitmark();
            this.fx.spawn(b.pos, 6, 0xfff0a0, 5, 0.2, 0.1, -10);
            if (e.hp <= 0) this.killEnemy(e);
            break;
          }
        }
      } else if (!dead && (b.owner === 'enemy' || b.owner === 'remote') && !this.fpsOn) {
        if (p.wrecked <= 0 && Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) < 1.2 * VS && Math.abs(b.pos.y - (p.y + 0.6 * VS)) < 1.4 * VS) {
          this.damageVehicle(p, b.dmg, false); dead = true;
          if (b.kind === 'band' && !(p.shield > 0)) { p.vel.multiplyScalar(0.7); p.spin = 0.15; }
          this.fx.spawn(b.pos, 8, 0xff8a50, 5, 0.25, 0.12, -10);
        }
      }
      // choque con objetos sólidos
      if (!dead && b.pos.y < 60) {
        for (const c of this.colliders) {
          if (c.y0 !== undefined && (b.pos.y < c.y0 || b.pos.y > c.y1 + 2)) continue;
          if (inCol(c, b.pos.x, b.pos.z)) {
            if (b.owner === 'enemy' && b.kind !== 'band' && this.enemies.some(e => e.kind === 'sniper' && Math.hypot(e.pos.x - c.x, e.pos.z - c.z) < 0.1)) continue;
            dead = true; this.fx.spawn(b.pos, 4, 0xd8c8a8, 3, 0.2, 0.1, -10); break;
          }
        }
      }
      if (dead) {
        if (b.splash && b.life > -1) this.explode(b.pos, b.splash, b.dmg * 0.7, b.owner === 'player');
        this.dyn.remove(b.mesh); this.bullets.splice(i, 1);
      }
    }
  }
  explode(pos, radius, dmg, byPlayer) {
    this.fx.boom(pos, radius / 4); sfx('boom'); this.shake = Math.max(this.shake, 0.3);
    if (!byPlayer) return;
    for (const r of this.rivals) if (r.alive !== false && r.wrecked <= 0 && Math.hypot(r.pos.x - pos.x, r.pos.z - pos.z) < radius) { this.damageVehicle(r, dmg, true); r.vy = 6; r.air = true; }
    for (const e of this.enemies) if (e.alive && e.pos.distanceTo(pos) < radius + e.r) { e.hp -= dmg; if (e.hp <= 0) this.killEnemy(e); }
  }

  updatePickups(dt) {
    const p = this.player;
    for (const pk of this.pickups) {
      if (pk.timer > 0) { pk.timer -= dt; if (pk.timer <= 0) pk.mesh.visible = true; continue; }
      if (p.wrecked <= 0 && Math.hypot(p.pos.x - pk.pos.x, p.pos.z - pk.pos.z) < 2 && Math.abs(p.y + 0.5 - pk.pos.y) < 2) {
        pk.timer = pk.respawn || 9; pk.mesh.visible = false; sfx('pickup');
        const info = ITEM_INFO[pk.kind];
        if (['rocket', 'marbles', 'glue', 'trap', 'shield'].includes(pk.kind)) {
          if (this.item && this.item.kind === pk.kind) this.item.n = Math.min(3, this.item.n + 1); else this.item = { kind: pk.kind, n: 1 };
          this.hud.msg(`${info.name}: ${info.hint}`, 'gate');
        }
        if (pk.kind === 'repair') { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.35); this.hud.msg('+ BLINDAJE'); }
        if (pk.kind === 'turbo') { p.turbo = Math.min(1, p.turbo + 0.45); this.hud.msg('+ TURBO (SHIFT)'); }
        this.fx.spawn(pk.pos, 14, info.color, 6, 0.4, 0.15, -6);
      }
    }
  }

  updateVacuum(dt) {
    const v = this.vacuum, p = this.player, tr = this.track;
    if (!v.active) { v.delay -= dt; if (v.delay <= 0) { v.active = true; this.hud.center('¡AHÍ VIENE LA ASPIRADORA!', 'bad'); } }
    const pp = p.progress();
    if (v.cat) return this.updateCat(dt, pp);
    if (v.active) {
      const gap = pp - v.prog;
      // la aspiradora se adapta a tu carrito: al principio da chance, luego iguala tu velocidad máxima
      const top = p.def.top, M = this.mission;
      let sp = top * p.speedMul * Math.min(M.vacMax, M.vacBase + this.time * M.vacRamp) * (0.97 + settings.diff * 0.03);
      if (gap > 30) sp = Math.max(sp, Math.abs(p.speed) + 6 + this.time * 0.12);
      if (gap < 12 && settings.diff === 0) sp *= 0.9;
      v.prog += sp * dt;
    }
    const s = v.prog;
    const pos = tr.pointAt(s, 0, tmpV);
    const t = tr.tangentAt(s);
    v.mesh.position.set(pos.x, tr.heightAt(s) * 0.5, pos.z);
    v.mesh.rotation.y = Math.atan2(t.x, t.z);
    v.mesh.position.y += Math.sin(this.time * 30) * 0.05;
    const gap = pp - v.prog;
    setVacuum(clamp(0.45 - gap / 160, 0.03, 0.45));
    this.hud.setVacuum(Math.max(0, gap - 4) * 4);
    if (gap < 40) {
      const f = v.mesh.position.clone().add(new V(0, 1, 0)).addScaledVector(t, 4);
      this.fx.spawn(f.add(new V((Math.random() - 0.5) * 10, 0, (Math.random() - 0.5) * 6)), 2, 0x9a8f80, 3, 0.4, 0.2, 0, 0.2);
      this.shake = Math.max(this.shake, (40 - gap) / 200);
    }
    for (const r of this.rivals) {
      if (r.alive === false) continue;
      if (r.progress() - v.prog < 3) {
        r.alive = false; r.mesh.visible = false;
        this.fx.spawn(new V(r.pos.x, 1, r.pos.z), 30, 0x9a8f80, 6, 0.8, 0.3, 0, 1);
        this.hud.msg(`¡LA ASPIRADORA SE TRAGÓ A ${r.name.toUpperCase()}!`, 'bad');
      }
    }
    if (gap < 4 && v.active && this.state === 'playing') {
      p.mesh.visible = false;
      this.fx.spawn(new V(p.pos.x, 1, p.pos.z), 40, 0x9a8f80, 6, 0.8, 0.3, 0, 1);
      this.endMission(false, '¡TE TRAGÓ LA ASPIRADORA!');
    }
  }

  updateCat(dt, pp) {
    const v = this.vacuum, p = this.player, tr = this.track, M = this.mission;
    if (!v.active) { v.delay -= dt; if (v.delay <= 0) { v.active = true; this.hud.center('¡AHÍ VIENE EL GATO!', 'bad'); sfx('hurt'); } }
    v.stun -= dt; v.immune -= dt; v.cd -= dt;
    let gap = pp - v.prog;
    let hop = 0, squash = 1;
    if (v.active) {
      if (v.pounce) {
        const P = v.pounce; P.t += dt;
        if (P.t < 0.85) { // se agacha y mueve la cola: aviso
          squash = 0.82 + Math.sin(P.t * 40) * 0.03; v.prog += Math.max(0, p.speed) * 0.55 * dt;
        } else {
          const k = Math.min(1, (P.t - 0.85) / 0.42);
          v.prog = P.from + (P.to - P.from) * k; hop = Math.sin(k * Math.PI) * 9; v.lat += (P.lat - v.lat) * Math.min(1, dt * 10);
          if (k >= 1) {
            const dodged = Math.abs(p.near.lat - P.lat) > 3.6 || p.y > tr.heightAt(p.near.s) + 1.5;
            v.pounce = null; v.cd = 2.6 + Math.random() * 1.5;
            if (!dodged && this.state === 'playing' && pp - v.prog < 3) {
              p.mesh.visible = false; this.fx.spawn(new V(p.pos.x, 1, p.pos.z), 40, 0xd98a3a, 6, 0.8, 0.3, 0, 1);
              this.endMission(false, '¡EL GATO TE ATRAPÓ!'); return;
            }
            this.hud.msg('¡FALLÓ EL ZARPAZO!', 'gate'); this.shake = Math.max(this.shake, 0.5); sfx('boom');
            v.prog = Math.min(v.prog, pp - 7); v.stun = 0.5;
          }
        }
      } else {
        const top = p.def.top;
        let sp = top * p.speedMul * Math.min(M.vacMax, M.vacBase + this.time * M.vacRamp) * (0.97 + settings.diff * 0.03);
        if (gap > 34) sp = Math.max(sp, Math.abs(p.speed) + 7 + this.time * 0.12);
        if (gap < 12 && settings.diff === 0) sp *= 0.9;
        if (v.stun > 0) sp *= 0.2;
        v.prog += sp * dt;
        v.lat += (p.near.lat * 0.6 - v.lat) * Math.min(1, dt * 2);
        gap = pp - v.prog;
        if (gap < 19 && gap > 6 && v.cd <= 0 && v.stun <= 0) {
          v.pounce = { t: 0, from: v.prog, to: pp + Math.max(0, p.speed) * 1.27, lat: p.near.lat };
          this.hud.center('¡EL GATO VA A SALTAR! ¡CAMBIA DE CARRIL!', 'bad'); sfx('meow'); setTimeout(() => sfx('pounce'), 700);
        }
        if (gap < 3 && this.state === 'playing') { p.mesh.visible = false; this.endMission(false, '¡EL GATO TE ATRAPÓ!'); return; }
      }
    }
    const s = v.prog, pos = tr.pointAt(s, v.lat, tmpV), t = tr.tangentAt(s);
    const gy = tr.heightAt(s);
    v.mesh.position.set(pos.x, gy + hop, pos.z);
    v.mesh.rotation.y = Math.atan2(t.x, t.z);
    v.body.scale.set(1, squash, 1 / squash);
    v.body.rotation.x = hop > 0 ? -0.25 * Math.cos(Math.min(1, (v.pounce ? (v.pounce.t - 0.85) / 0.42 : 1)) * Math.PI) : Math.sin(this.time * 9) * 0.03;
    v.body.position.y = v.stun > 0 ? Math.abs(Math.sin(this.time * 30)) * 0.6 : Math.abs(Math.sin(this.time * 7)) * 0.4;
    gap = pp - v.prog;
    setVacuum(0);
    this.hud.setVacuum(Math.max(0, gap - 3) * 4);
    if (gap < 30) this.shake = Math.max(this.shake, (30 - gap) / 260);
    for (const r of this.rivals) {
      if (r.alive === false) continue;
      if (r.progress() - v.prog < 2 && Math.abs(r.near.lat - v.lat) < 6) {
        r.alive = false; r.mesh.visible = false;
        this.fx.spawn(new V(r.pos.x, 1, r.pos.z), 30, 0xd98a3a, 6, 0.8, 0.3, 0, 1);
        this.hud.msg(`¡EL GATO SE LLEVÓ A ${r.name.toUpperCase()}!`, 'bad');
      }
    }
  }

  updateAssault(dt) {
    const p = this.player;
    this.timeLeft -= dt;
    const g = this.gates[this.gateIdx];
    if (g && Math.hypot(p.pos.x - g.pos.x, p.pos.z - g.pos.z) < 5.5) {
      g.done = true; this.gateIdx++; sfx('gate');
      const bonus = this.mission.gateBonus;
      this.timeLeft += bonus; this.addScore(100, `PORTERÍA ${this.gateIdx}/${this.gates.length}  +${bonus}s`, 'gate');
      this.fx.spawn(g.pos.clone().setY(5), 30, 0x2fd0ff, 10, 0.6, 0.2, -6);
      this.refreshGates();
      if (this.gateIdx >= this.gates.length) {
        this.addScore(Math.round(this.timeLeft) * 30, `TIEMPO RESTANTE +${Math.round(this.timeLeft) * 30}`);
        this.hud.center('¡BÁJATE!', 'go');
        this.state = 'dismount'; this.dismount = 1.6; setEngine(0, false);
        for (const e of this.enemies) if (e.laser) e.laser.visible = false;
        this.bullets.forEach(b => this.dyn.remove(b.mesh)); this.bullets = [];
        return;
      }
    }
    if (this.timeLeft <= 0) { this.timeLeft = 0; this.endMission(false, '¡SE ACABÓ EL TIEMPO!'); }
  }

  updateFps(dt) {
    const f = this.fpsCtl, a = this.arena;
    const fpsCols = this.colliders.filter(c => c.x > a.x0 - 6 && c.x < a.x1 + 6 && c.z > a.z0 - 6 && c.z < a.z1 + 6);
    const shot = f.update(dt, input, fpsCols, a);
    this.timeLeft -= dt;
    if (this.online) { if (shot && !f.dead) this.fpsShoot(); this.updateFpsOnline(dt, fpsCols); return; }
    if (shot) this.fpsShoot();
    // refuerzos que corren hacia ti
    this.rushTimer -= dt;
    if (this.rushers > 0 && this.rushTimer <= 0) {
      this.rushers--; this.rushTimer = 7;
      const sp = new V(a.x1 - 2, 0, a.z0 + 2 + Math.random() * 6);
      const s = this.addSoldier(sp, sp, true); s.state = 'run'; s.t = 1.2;
      this.hud.msg('¡REFUERZOS!', 'bad');
    }
    const eye = new V(f.pos.x, 1.0, f.pos.z);
    let left = 0;
    for (const s of this.soldiers) {
      if (!s.alive) { if (s.fall < 1) { s.fall = Math.min(1, (s.fall || 0) + dt * 3); s.mesh.rotation.x = -s.fall * 1.5; } continue; }
      left++;
      const m = s.mesh;
      if (m.userData.anim) { const want = s.rusher ? 'run' : s.state === 'aim' ? 'aim' : (s.state === 'out' || s.state === 'back') ? 'run' : 'idle'; if (s.mode !== want) { s.mode = want; setSoldierMode(m, want); } tickSoldier(m, dt); }
      m.rotation.y = Math.atan2(f.pos.x - m.position.x, f.pos.z - m.position.z);
      s.t -= dt;
      if (s.rusher) {
        const dx = f.pos.x - m.position.x, dz = f.pos.z - m.position.z, d = Math.hypot(dx, dz);
        if (d > 5) {
          const zig = Math.sin(this.time * 4 + m.position.x) * 0.6;
          m.position.x += (dx / d + (-dz / d) * zig) * 4.2 * dt; m.position.z += (dz / d + (dx / d) * zig) * 4.2 * dt;
          collide(fpsCols, m.position, 0.5);
        }
        if (s.t <= 0) { s.t = 1.3; this.fpsEnemyShot(m.position.clone().setY(1.0), eye, 0.08); }
        continue;
      }
      if (s.state === 'hide') { m.position.lerp(s.hide, Math.min(1, dt * 8)); if (s.t <= 0) { s.state = 'out'; s.t = 0.35; } }
      else if (s.state === 'out') { m.position.lerp(s.peek, Math.min(1, dt * 10)); if (s.t <= 0) { s.state = 'aim'; s.t = 0.75 * diff().aim / Math.sqrt(this.lvl()); this.laserSfx(); } }
      else if (s.state === 'aim') {
        const from = m.position.clone().setY(1.05);
        this.setLaser(s, from, eye);
        if (s.t <= 0) { s.laser.visible = false; this.fpsEnemyShot(from, eye, 0.03); s.state = 'back'; s.t = 0.4; }
      } else if (s.state === 'back') { if (s.t <= 0) { s.state = 'hide'; s.t = (1.2 + Math.random() * 2.2) * diff().cd; } }
    }
    left += this.rushers;
    // balas enemigas
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt; b.pos.addScaledVector(b.vel, dt); b.mesh.position.copy(b.pos);
      let dead = b.life <= 0 || b.pos.y < 0;
      if (!dead && Math.hypot(b.pos.x - f.pos.x, b.pos.z - f.pos.z) < 0.5 && b.pos.y < (f.height || 1.15) + 0.25 && b.pos.y > f.jy - 0.1) {
        dead = true; f.hp -= b.dmg; f.lastHurt = this.time; this.hud.flash(); sfx('hurt');
        this.hud.hitDir && this.hud.hitDir(Math.atan2(-b.vel.x, -b.vel.z) - f.yaw - Math.PI);
      }
      if (!dead) for (const c of fpsCols) {
        if (c.type !== 'circle' && inCol(c, b.pos.x, b.pos.z) && b.pos.y < 6) { dead = true; break; }
        if (c.type === 'circle' && inCol(c, b.pos.x, b.pos.z)) { dead = true; break; }
      }
      if (dead) { this.dyn.remove(b.mesh); this.bullets.splice(i, 1); }
    }
    this.hud.setFps(f.ammo, f.mag, left, f.reload > 0);
    this.hud.warn(this.soldiers.some(s => s.alive && s.state === 'aim') ? '¡TE APUNTAN!' : '');
    // a cubierto: si no te pegan en 2.5 s, el blindaje se recarga (más rápido agachado)
    { const idle = this.time - (f.lastHurt ?? -99);
      this.regenOn = f.hp > 0 && idle > 2.5 && f.hp < 100;
      if (this.regenOn) f.hp = Math.min(100, f.hp + (f.crouch > 0.5 ? 26 : 17) * dt); }
    this.hud.setHp(f.hp / 100); this.hud.setRegen(!!this.regenOn);
    this.hud.setTimer(this.fmtTime(this.timeLeft), this.timeLeft < 10);
    this.hud.setScore(this.score);
    this.hud.drawMinimap(this.track, { x: f.pos.x, z: f.pos.z, h: f.yaw + Math.PI }, this.soldiers.filter(s => s.alive).map(s => ({ x: s.mesh.position.x, z: s.mesh.position.z, color: '#ff3a2a', r: 4.5 })), { cx: this.arena.C.x, cz: this.arena.C.z, half: (this.arena.x1 - this.arena.x0) / 2 + 2, covers: this.arenaSpots });
    if (left === 0 && this.wave < this.waves.length - 1) {
      this.spawnWave(this.wave + 1); this.timeLeft += this.waveBonus;
      this.hud.center(`OLEADA ${this.wave + 1} DE ${this.waves.length}`, 'bad'); sfx('go');
      this.addScore(500, `OLEADA SUPERADA +500  +${this.waveBonus}s`, 'gate');
      return;
    }
    if (left === 0 && this.footStage === 'mid') { this.addScore(Math.round(this.timeLeft) * 30 + 400, `ZONA LIMPIA +${Math.round(this.timeLeft) * 30 + 400}`, 'gate'); this.endFoot(); return; }
    if (left === 0 && this.footStage === 'end') {
      this.addScore(Math.round(this.timeLeft) * 40, `TIEMPO +${Math.round(this.timeLeft) * 40}`);
      const pl = this.sprintPlace, stars = Math.min(3, 1 + (pl === 1 ? 1 : 0) + (f.hp > 50 ? 1 : 0));
      this.score += [1500, 1000, 600][pl - 1] || 0;
      this.endMission(true, this.mission.winText || '¡ZONA LIMPIA!', { place: pl, stars });
    } else if (left === 0) {
      this.addScore(Math.round(this.timeLeft) * 40, `TIEMPO +${Math.round(this.timeLeft) * 40}`);
      this.endMission(true, this.mission.winText || '¡ALACENA LIMPIA!');
    } else if (f.hp <= 0) this.endMission(false, '¡TE DERRIBARON!');
    else if (this.timeLeft <= 0) this.endMission(false, '¡SE ACABÓ EL TIEMPO!');
  }
  fpsEnemyShot(from, to, inacc) {
    // moverte y agacharte te hace más difícil de atinar
    const f = this.fpsCtl; inacc *= 1 + (Math.abs(input.moveX) + Math.abs(input.moveY) > 0.2 ? 0.9 : 0) + f.crouch * 0.5;
    const dir = to.clone().sub(from).normalize();
    dir.x += (Math.random() - 0.5) * inacc * 2; dir.y += (Math.random() - 0.5) * inacc; dir.z += (Math.random() - 0.5) * inacc * 2;
    if (!this.ebGeo) this.ebGeo = new THREE.SphereGeometry(0.09, 8, 6);
    const mesh = new THREE.Mesh(this.ebGeo, this.ebulletMat);
    mesh.position.copy(from); this.dyn.add(mesh);
    this.bullets.push({ mesh, pos: from.clone(), vel: dir.normalize().multiplyScalar(26 * diff().bspd), life: 3, dmg: 9 * diff().dmg, owner: 'enemy' });
    sfx('shot');
  }
  fpsShoot() {
    const f = this.fpsCtl, cam = this.camera;
    const dir = new V(0, 0, -1).applyQuaternion(cam.quaternion);
    dir.x += (Math.random() - 0.5) * 0.012; dir.y += (Math.random() - 0.5) * 0.012;
    const ray = f.ray; ray.set(cam.position, dir.normalize()); ray.far = 120; ray.camera = cam;
    const targets = this.soldiers.filter(s => s.alive).map(s => s.mesh);
    if (this.remotes) for (const r of this.remotes.values()) if (!r.dead) targets.push(r.mesh);
    const hits = ray.intersectObjects([...targets, ...this.arenaCovers, ...this.world.occluders], true);
    if (this.online) {
      const end = hits.length ? hits[0].point : cam.position.clone().addScaledVector(dir, 60);
      this.net.send({ t: 'fshot', x: +cam.position.x.toFixed(2), y: +cam.position.y.toFixed(2), z: +cam.position.z.toFixed(2), ex: +end.x.toFixed(2), ey: +end.y.toFixed(2), ez: +end.z.toFixed(2) });
      let rr = null; if (hits.length) { let o = hits[0].object; while (o && !o.userData.remote) o = o.parent; rr = o && o.userData.remote; }
      if (!rr && input.touch && this.remotes) { let best = 0.07; for (const r of this.remotes.values()) { if (r.dead) continue; const c = r.mesh.position.clone().setY(0.8).sub(cam.position); const ang = c.angleTo(dir); if (ang < best && (!hits.length || c.length() < hits[0].distance + 1)) { best = ang; rr = r; } } }
      if (hits.length) this.fx.spawn(hits[0].point, 6, rr ? 0xd8c090 : 0xe8dcc0, 3, 0.25, 0.06, -10);
      if (rr) {
        const head = hits.length && hits[0].point.y > rr.mesh.position.y + (rr.mesh.userData.anim ? 1.28 : 0.95);
        this.net.send({ t: 'fhit', target: rr.id, dmg: head ? 45 : 20, head: head ? 1 : 0, x: +cam.position.x.toFixed(2), z: +cam.position.z.toFixed(2) });
        sfx('hit'); this.hud.hitmark(head);
      }
      return;
    }
    let soldier = null, point = null, head = false;
    if (hits.length) {
      point = hits[0].point;
      let o = hits[0].object;
      while (o && !o.userData.ref) o = o.parent;
      if (o) { soldier = o.userData.ref; head = point.y > o.position.y + (o.userData.anim ? 1.28 : 0.95); }
    }
    // ayuda de puntería en celular
    if (!soldier && input.touch) {
      let best = 0.07;
      for (const s of this.soldiers) {
        if (!s.alive) continue;
        const c = s.mesh.position.clone().setY(0.8).sub(cam.position);
        const ang = c.angleTo(dir);
        if (ang < best && (!hits.length || c.length() < hits[0].distance + 1)) { best = ang; soldier = s; point = s.mesh.position.clone().setY(0.8); }
      }
    }
    if (point) this.fx.spawn(point, 6, soldier ? 0xd8c090 : 0xe8dcc0, 3, 0.25, 0.06, -10);
    if (soldier) {
      const dmg = head ? 45 : 20;
      soldier.hp -= dmg; sfx('hit'); this.hud.hitmark(head);
      if (soldier.hp <= 0) {
        soldier.alive = false; soldier.fall = 0; if (soldier.laser) soldier.laser.visible = false;
        this.addScore(head ? 250 : 150, head ? '¡TIRO A LA CABEZA! +250' : 'SOLDADO ABATIDO +150', 'derribo'); sfx('derribo');
      } else this.hud.msg(head ? '¡CABEZA!' : 'IMPACTO');
    }
  }

  updateChaseCam(dt) {
    const p = this.player, cam = this.camera;
    this.camHeading += wrapA(p.heading - this.camHeading) * Math.min(1, dt * 5);
    const cs = CAM[settings.cam];
    const back = cs.back + Math.max(0, p.speed) * (cs.k ?? 0.022), up = cs.up, sd = cs.side || 0;
    const want = tmpV.set(p.pos.x - Math.sin(this.camHeading) * back + Math.cos(this.camHeading) * sd, p.y + up, p.pos.z - Math.cos(this.camHeading) * back - Math.sin(this.camHeading) * sd);
    // que la cámara no se meta dentro de un escalón o una rampa: sube sobre el piso que tiene debajo
    { const nc = this.track.nearest(want, p.near.i); if (Math.abs(nc.lat) < this.track.halfW + 1.5) want.y = Math.max(want.y, this.track.heightAt(nc.s) + up * 0.9); }
    this.camPos.lerp(want, Math.min(1, dt * 9));
    cam.position.copy(this.camPos);
    if (this.shake > 0) {
      cam.position.x += (Math.random() - 0.5) * this.shake; cam.position.y += (Math.random() - 0.5) * this.shake; cam.position.z += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 1.6);
    }
 const la = cs.look || 9;
    cam.lookAt(p.pos.x + Math.sin(this.camHeading) * la + Math.cos(this.camHeading) * sd * 0.4, p.y + (cs.look ? 1.0 : 0.62) * VS, p.pos.z + Math.cos(this.camHeading) * la - Math.sin(this.camHeading) * sd * 0.4);
    const fov = (cs.fov || 58) + Math.max(0, p.speed) * 0.3 + (p.turboOn ? 8 : 0);
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix();
  }

  positions() {
    const all = [this.player, ...this.rivals.filter(r => r.alive !== false)];
    const fin = this.finishOrder;
    all.sort((a, b) => {
      const fa = fin.indexOf(a), fb = fin.indexOf(b);
      if (fa >= 0 || fb >= 0) return (fa < 0 ? 99 : fa) - (fb < 0 ? 99 : fb);
      return b.progress() - a.progress();
    });
    return all;
  }

  updateHud() {
    const p = this.player, M = this.mission, h = this.hud;
    if (M.laps) {
      const pos = this.positions();
      h.setPos(pos.indexOf(p) + 1, pos.length);
      h.setLap(M.sprint ? `SPRINT ${clamp(Math.round(p.progress() / this.track.L / M.sprint * 100), 0, 100)}%` : `VUELTA ${clamp(p.lap + 1, 1, M.laps)}/${M.laps}`);
      h.setTimer(this.fmtTime(this.time));
    } else {
      h.setTimer(this.fmtTime(this.timeLeft), this.timeLeft < 10);
      h.setLap(`PORTERÍA ${Math.min(this.gateIdx + 1, this.gates.length)}/${this.gates.length}`);
    }
    h.setHp(p.hp / p.maxHp); h.setRegen(!!this.regenOn); h.setItem(this.item, ITEM_INFO); h.setScore(this.score);
    h.speedLines(p.turboOn ? 1 : clamp((p.speed - p.def.top * p.speedMul * 0.8) / (p.def.top * 0.5), 0, 0.6));
    h.warn(this.enemies.some(e => e.alive && e.aim > 0) ? '¡TE APUNTAN!' : '');
    const tg = this.track.tangentAt(p.near.s);
    if (p.vel.x * tg.x + p.vel.z * tg.z < -4 && !this.gates.length) this.wrongT += 1 / 30; else this.wrongT = 0;
    h.wrongWay(this.wrongT > 1);
    h.drawSpeedo(Math.abs(p.speed) * KMH, p.def.top * KMH * 1.1, p.turbo, p.turboOn);
    const others = this.rivals.filter(r => r.alive !== false).map(r => ({ x: r.pos.x, z: r.pos.z, color: r.color }));
    for (const e of this.enemies) if (e.alive && e.kind !== 'trap') others.push({ x: e.pos.x, z: e.pos.z, color: '#ff8c1a', r: 2.2 });
    if (this.gates.length) { const g = this.gates[this.gateIdx]; if (g) others.push({ x: g.pos.x, z: g.pos.z, color: '#2fd0ff', r: 4, ring: true }); }
    if (this.vacuum) { const vp = this.vacuum.mesh.position; others.push({ x: vp.x, z: vp.z, color: '#b04cff', r: 6 }); }
    h.drawMinimap(this.track, { x: p.pos.x, z: p.pos.z, h: p.heading, s: p.near.s }, others);
    const at = this._aim;
    if (at && at.pos && p.wrecked <= 0) {
      const v = tmpV.set(at.pos.x, (at.y !== undefined ? at.y + 0.6 * VS : at.pos.y), at.pos.z).project(this.camera);
      h.reticle((v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight, v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1);
    } else h.reticle(0, 0, false);
  }


  // ---- Tramos a pie dentro de las carreras ----
  // Busca un cuadro de piso libre (sin pista, sin muebles, a ras de suelo) cerca de donde vas
  findArenaSpot(H, near, onTrack = false) {
    const b = this.world.box || [-131, 131, -131, 131], T = this.track, gy = this.world.groundY;
    const tp = []; for (let s = 0; s < T.L; s += 2) { const q = T.pointAt(s); tp.push(q.x, q.z, T.heightAt(s)); }
    const m = T.halfW + 3;
    let best = null, bd = Infinity;
    for (let x = b[0] + H + 3; x <= b[1] - H - 3; x += 3) for (let z = b[2] + H + 3; z <= b[3] - H - 3; z += 3) {
      const d = Math.hypot(x - near.x, z - near.z); if (d >= bd) continue;
      let ok = true;
      if (!onTrack) for (let i = 0; i < tp.length && ok; i += 3) if (Math.abs(tp[i] - x) < H + m && Math.abs(tp[i + 1] - z) < H + m && tp[i + 2] < 8) ok = false;
      if (!ok) continue;
      for (const c of this.colliders) {
        if (c.y0 !== undefined && c.y0 > 3) continue;
        const ex = c.type === 'circle' ? c.r : c.type === 'obox' ? Math.max(c.hw, c.hd) : c.hw, ez = c.type === 'circle' ? c.r : c.type === 'obox' ? Math.max(c.hw, c.hd) : c.hd;
        if (Math.abs(c.x - x) < H + 2 + (ex || 2) && Math.abs(c.z - z) < H + 2 + (ez || 2)) { ok = false; break; }
      }
      if (!ok) continue;
      if (gy) for (const [ox, oz] of [[0, 0], [-H, -H], [H, -H], [-H, H], [H, H]]) if (gy(x + ox, z + oz) > 0.5) { ok = false; break; }
      if (ok) { best = [x, z]; bd = d; }
    }
    return best;
  }
  startFoot(stage) {
    const M = this.mission, F = M.foot, p = this.player;
    this.footDone = true;
    let spot = null, H = F.H || 14;
    if (F.arena && F.arena.C) spot = F.arena.C;
    while (!spot && H >= 9) { spot = this.findArenaSpot(H, p.pos); if (!spot) H -= 2; }
    if (!spot) for (H = F.H || 14; !spot && H >= 8; H -= 2) { spot = this.findArenaSpot(H, p.pos, true); if (spot) break; }
    if (!spot) { if (stage === 'end') this.endMission(true, `¡${this.sprintPlace}º EN LLEGAR!`, { place: this.sprintPlace, stars: Math.max(1, 4 - this.sprintPlace) }); return; }
    const k = H / 15;
    const lay = (F.arena && F.arena.layout) || [['b', -6, -1, 2.6], ['c', 4, -5, 1], ['n', -1, 5], ['n', 8, 3], ['b', -3, 10, 3.2], ['c', 9, 10, 0], ['b', -10, -9, 2.2], ['n', 2, -12]].map(([t, x, z, e]) => [t, x * k, z * k, e]);
    this.footColN = this.colliders.length; this.footDynN = this.dyn.children.length;
    this.buildArena({ C: spot, H, layout: lay });
    this.footStage = stage;
    this.footCfg = { waves: F.waves, time: F.time || 45, waveBonus: F.waveBonus || 15, footMsg: F.msg };
    this.hud.center(F.title || '¡BÁJATE!', 'go');
    this.state = 'dismount'; this.dismount = 1.6; setEngine(0, false);
    for (const e of this.enemies) if (e.laser) e.laser.visible = false;
    this.bullets.forEach(b => this.dyn.remove(b.mesh)); this.bullets = [];
  }
  endFoot() {
    const M = this.mission, p = this.player;
    // quitar la zona de combate: muebles, fichas y soldados
    const extra = this.dyn.children.slice(this.footDynN);
    for (const o of extra) if (o !== p.mesh && !(this.rivals || []).some(r => r.mesh === o)) this.dyn.remove(o);
    this.colliders.length = this.footColN;
    for (const s of this.soldiers) { if (s.laser) this.dyn.remove(s.laser); this.dyn.remove(s.mesh); }
    this.soldiers = []; this.arenaCovers = []; this.arenaSpots = [];
    this.bullets.forEach(b => this.dyn.remove(b.mesh)); this.bullets = [];
    this.fpsCtl.stop(); this.fpsOn = false; input.fpsMode = false; this.footStage = null;
    if (document.pointerLockElement) document.exitPointerLock();
    this.hud.mode('race'); this.hud.setPosVisible(true); this.hud.setObjective(M.objective); this.hud.warn(''); playMusic(this.musicFor(M));
    p.hp = p.maxHp; this.item = { kind: 'rocket', n: 2 };
    this.hud.msg('¡DE VUELTA AL CARRITO! BLINDAJE AL 100% Y 2 COHETES', 'gate');
    this.state = 'countdown'; this.countdown = 2.6; this.lastCount = 4;
  }
  finishSprint() {
    const p = this.player, M = this.mission;
    const ahead = this.rivals.filter(r => r.alive !== false && r.progress() > p.progress()).length;
    const pl = this.sprintPlace = ahead + 1;
    if (M.sprintTop && pl > M.sprintTop) { this.endMission(false, `LLEGASTE ${pl}º: ¡MUY TARDE!`, { place: pl, stars: 0 }); return; }
    this.addScore([800, 500, 300][pl - 1] || 0, `¡LLEGASTE ${pl}º!`, 'gate');
    if (M.foot) this.startFoot('end');
    else this.endMission(true, `¡${pl}º LUGAR!`, { place: pl, stars: Math.max(0, 4 - pl) });
  }
  buildSprintGoal(at) {
    const T = this.track, s = T.wrap(at * T.L), q = T.pointAt(s), t = T.tangentAt(s), y = T.heightAt(s);
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f4f1e8'; g.fillRect(i * 16, j * 16, 16, 16); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const w = T.halfW * 2 + 3, grp = new THREE.Group();
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.7 }));
    ban.position.y = 6.5; grp.add(ban);
    const pm = new THREE.MeshStandardMaterial({ color: 0xd8c9a8, roughness: 0.6 });
    for (const sx of [-1, 1]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 8, 8), pm); pole.position.set(sx * w / 2, 4, 0); pole.castShadow = true; grp.add(pole); }
    const line = new THREE.Mesh(new THREE.PlaneGeometry(w - 3, 1.2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })); line.rotation.x = -Math.PI / 2; line.position.y = 0.06; grp.add(line);
    grp.position.set(q.x, y, q.z); grp.rotation.y = Math.atan2(t.x, t.z);
    this.dyn.add(grp);
  }

  // ---------- A pie en línea ----------
  footSpawn(i) {
    const a = this.arena, k = (a.x1 - a.x0) / 2 - 3;
    const S = [[-1, -1], [1, 1], [1, -1], [-1, 1]][((i % 4) + 4) % 4];
    return new V(a.C.x + S[0] * k, 0, a.C.z + S[1] * k);
  }
  killText() {
    const M = this.mission, me = this.net.id;
    return M.order.map(id => `${id === me ? 'TÚ' : ((this.remotes.get(id) || {}).name || '?').toUpperCase()} ${this.kills[id] || 0}`).join(' · ');
  }
  updateFpsOnline(dt, cols) {
    const f = this.fpsCtl, M = this.mission;
    this.timeLeft -= dt;
    // mandar mi posición
    this.netT -= dt;
    if (this.netT <= 0) { this.netT = 1 / 15; this.net.send({ t: 'fp', x: +f.pos.x.toFixed(2), z: +f.pos.z.toFixed(2), y: +f.jy.toFixed(2), yaw: +f.yaw.toFixed(3), cr: f.crouch > 0.5 ? 1 : 0, dead: f.dead ? 1 : 0 }); }
    // muerte y reaparición
    if (f.dead) {
      f.deadT -= dt; f.hp = 0;
      if (f.deadT <= 0) {
        f.dead = false; f.hp = 100; f.lastHurt = -99; f.ammo = f.mag; f.reload = 0;
        let best = null, bd = -1;
        for (let i = 0; i < 4; i++) { const s = this.footSpawn(i); let dmin = 1e9; for (const r of this.remotes.values()) dmin = Math.min(dmin, r.mesh.position.distanceTo(s)); if (dmin > bd) { bd = dmin; best = s; } }
        f.pos.copy(best); f.yaw = Math.atan2(-(this.arena.C.x - best.x), -(this.arena.C.z - best.z));
        this.hud.center('¡DE VUELTA!', 'go');
      }
    } else {
      const idle = this.time - (f.lastHurt ?? -99);
      this.regenOn = idle > 3 && f.hp < 100;
      if (this.regenOn) f.hp = Math.min(100, f.hp + (f.crouch > 0.5 ? 22 : 14) * dt);
    }
    // jugadores remotos
    for (const r of this.remotes.values()) {
      const m = r.mesh, t = r.tgt;
      const dx = t.x - m.position.x, dz = t.z - m.position.z, moving = Math.hypot(dx, dz) > 0.05;
      m.position.x += dx * Math.min(1, dt * 12); m.position.z += dz * Math.min(1, dt * 12);
      m.rotation.y += wrapA(t.yaw + Math.PI - m.rotation.y) * Math.min(1, dt * 12);
      m.rotation.x = r.dead ? -1.5 : 0;
      if (m.userData.anim) { const want = r.dead ? 'idle' : moving ? 'run' : 'aim'; if (r.mode !== want) { r.mode = want; setSoldierMode(m, want); } tickSoldier(m, dt); }
    }
    this.hud.setFps(f.ammo, f.mag, this.remotes.size, f.reload > 0);
    this.hud.setHp(f.hp / 100); this.hud.setRegen(!!this.regenOn);
    this.hud.setTimer(this.fmtTime(this.timeLeft), this.timeLeft < 10);
    this.hud.setScore(this.score);
    this.hud.drawMinimap(this.track, { x: f.pos.x, z: f.pos.z, h: f.yaw + Math.PI }, [], { cx: this.arena.C.x, cz: this.arena.C.z, half: (this.arena.x1 - this.arena.x0) / 2 + 2, covers: this.arenaSpots });
    const top = Math.max(...Object.values(this.kills));
    if (top >= (M.killGoal || 10) || this.timeLeft <= 0) this.finishFootOnline();
  }
  finishFootOnline() {
    const me = this.net.id, M = this.mission;
    const rank = M.order.slice().sort((a, b) => (this.kills[b] || 0) - (this.kills[a] || 0));
    const pl = rank.indexOf(me) + 1;
    this.footRank = rank;
    this.score += (this.kills[me] || 0) * 300 + ([1000, 500, 200][pl - 1] || 0);
    this.endMission(pl === 1, pl === 1 ? '¡GANASTE LA BALACERA!' : `¡QUEDASTE ${pl}º!`, { place: pl, stars: Math.max(0, 4 - pl) });
  }
  netReceiveFoot(d) {
    const f = this.fpsCtl, r = this.remotes && this.remotes.get(d.from);
    if (d.t === 'fp' && r) { r.tgt.x = d.x; r.tgt.z = d.z; r.tgt.yaw = d.yaw; r.dead = !!d.dead; r.mesh.position.y = d.y; }
    else if (d.t === 'fshot') {
      const a = new V(d.x, d.y - 0.15, d.z), b = new V(d.ex, d.ey, d.ez);
      const g = new THREE.BufferGeometry().setFromPoints([a, b]);
      const ln = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.8 }));
      this.dyn.add(ln); setTimeout(() => { if (this.dyn) this.dyn.remove(ln); g.dispose(); ln.material.dispose(); }, 70);
      this.fx.spawn(b, 4, 0xe8dcc0, 3, 0.2, 0.05, -10);
      if (a.distanceTo(f.pos) < 60) sfx('rifle');
    } else if (d.t === 'fhit' && d.target === this.net.id && !f.dead && this.state === 'playing') {
      f.hp -= d.dmg; f.lastHurt = this.time; this.hud.flash(); sfx('hurt');
      this.hud.hitDir && this.hud.hitDir(Math.atan2(d.x - f.pos.x, d.z - f.pos.z) - f.yaw - Math.PI);
      if (f.hp <= 0) {
        f.dead = true; f.deadT = 3; f.hp = 0;
        this.net.send({ t: 'fdie', by: d.from });
        this.kills[d.from] = (this.kills[d.from] || 0) + 1;
        const who = (this.remotes.get(d.from) || {}).name || 'ALGUIEN';
        this.hud.center(`TE ELIMINÓ ${who.toUpperCase()}`, 'bad'); sfx('derribo');
        this.hud.setObjective(this.killText());
      }
    } else if (d.t === 'fdie') {
      this.kills[d.by] = (this.kills[d.by] || 0) + 1;
      if (r) r.dead = true;
      if (d.by === this.net.id) { this.addScore(300, `¡ELIMINASTE A ${(r ? r.name : '').toUpperCase()}! +300`, 'derribo'); sfx('derribo'); }
      else this.hud.msg(`${((this.remotes.get(d.by) || {}).name || '').toUpperCase()} ELIMINÓ A ${(r ? r.name : '').toUpperCase()}`);
      this.hud.setObjective(this.killText());
    } else if (d.t === 'left' && r) { r.mesh.visible = false; this.remotes.delete(d.from); this.hud.msg(`${r.name.toUpperCase()} SE SALIÓ`, 'bad'); }
  }
  fmtTime(t) {
    t = Math.max(0, t);
    const m = Math.floor(t / 60), s = Math.floor(t % 60), c = Math.floor((t * 100) % 100);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
  }

  finishRace() {
    const M = this.mission, p = this.player;
    this.finishOrder.push(p);
    const place = this.finishOrder.indexOf(p) + 1;
    if (M.online) {
      p.finished = true; this.net.send({ t: 'fin', time: this.time });
      const pos = place;
      this.score += [1500, 1000, 600, 300][pos - 1] || 0;
      this.endMission(true, pos === 1 ? '¡GANASTE LA CARRERA!' : `¡LLEGASTE ${pos}º!`, { place: pos, stars: Math.max(0, 4 - pos) });
      return;
    }
    if (M.elim) {
      const alivePl = [this.player, ...this.rivals].filter(v => v.alive !== false);
      const ahead = alivePl.filter(v => v !== p && v.progress() > p.progress()).length + this.finishOrder.length - 1;
      const pl = ahead + 1; this.score += [1500, 1000, 600][pl - 1] || 300;
      this.endMission(true, pl === 1 ? '¡GANASTE LA GUERRA DEL BAÑO!' : `¡SOBREVIVISTE! (${pl}º)`, { place: pl, stars: Math.max(1, 4 - pl) });
      return;
    }
    if (M.type === 'race') {
      const bonus = [1500, 1000, 600, 300, 100, 0][place - 1] || 0;
      this.score += bonus;
      const win = place <= 3;
      const stars = win ? 4 - place : 0;
      this.endMission(win, win ? `¡${place}º LUGAR!` : `${place}º LUGAR`, { place, stars });
    } else {
      this.score += 1000 + Math.round(p.hp / p.maxHp * 500);
      const stars = 1 + (p.hp / p.maxHp > 0.5 ? 1 : 0) + (this.derribos >= 2 ? 1 : 0);
      this.endMission(true, M.boss === 'cat' ? '¡LE GANASTE AL GATO!' : '¡ESCAPASTE DE LA ASPIRADORA!', { place, stars });
    }
  }

  endMission(win, title, extra = {}) {
    if (this.state !== 'playing') return;
    const M = this.mission;
    let stars = extra.stars;
    if (stars === undefined) {
      if (M.type === 'assault') stars = win ? 1 + (this.timeLeft > 15 ? 1 : 0) + (this.fpsCtl.hp > 50 ? 1 : 0) : 0;
      else stars = 0;
    }
    this.result = { win, title, stars, score: this.score, derribos: this.derribos, time: this.time, mission: M, place: extra.place, veh: this.vehId };
    this.state = 'finished'; this.finishTimer = win ? 2.2 : 1.8;
    this.hud.center(title, win ? 'go' : 'bad');
    sfx(win ? 'win' : 'lose');
    setEngine(0, false); setVacuum(0); this.hud.warn(''); this.hud.wrongWay(false); this.hud.speedLines(0);
    if (this.fpsOn && document.pointerLockElement) document.exitPointerLock();
  }
}
