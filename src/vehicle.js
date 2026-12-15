import * as THREE from 'three';
import { buildJeep, buildTank, buildWindup, buildHotrod, applySkin } from './models.js';
import { surfaceAt, bumpHit } from './world.js';
import { customize } from './custom.js';

// Tamaño de los carritos respecto a la cocina (como en la hoja de referencia)
export const VS = 1.9;

export const VEHICLES = {
  jeep: { name: 'Jeep de Asalto', tag: 'JEEP DE ASALTO', build: (c) => customize(applySkin('jeep', buildJeep()), c), top: 27, accel: 22, grip: 8.5, handling: 2.4, hp: 100, fireRate: 9, dmg: 6, bulletSpeed: 95, spread: 0.035, weapon: 'Ametralladora', desc: 'Balanceado. Soldadito artillero con ametralladora.' },
  tank: { name: 'Tanque Pesado', tag: 'TANQUE PESADO', build: (c) => customize(applySkin('tank', buildTank()), c), top: 22, accel: 16, grip: 11, handling: 2.0, hp: 190, fireRate: 1.3, dmg: 45, bulletSpeed: 70, spread: 0, splash: 3.5, weapon: 'Cañón', desc: 'Lento pero aguanta todo. Cañonazo con explosión.' },
  windup: { name: 'Auto de Cuerda', tag: 'AUTO DE CUERDA', build: (c) => customize(applySkin('windup', buildWindup('#b9b9b9')), c), top: 31, accel: 27, grip: 6.5, handling: 2.7, hp: 70, fireRate: 6, dmg: 5, bulletSpeed: 90, spread: 0.05, weapon: 'Pistola de corcho', desc: 'El más ágil. Frágil: cuidado con los golpes.' },
  hotrod: { name: 'Coloso Hot Rod', tag: 'COLOSO HOT ROD', build: (c) => customize(applySkin('hotrod', buildHotrod()), c), top: 35, accel: 20, grip: 5.4, handling: 2.1, hp: 115, fireRate: 4, dmg: 11, bulletSpeed: 100, spread: 0.02, weapon: 'Escopeta doble', desc: 'Velocidad máxima brutal. Se derrapa mucho.' },
};
// Barras de stats 0..5 para el garage
export function statBars(def) {
  return {
    VELOCIDAD: Math.round((def.top - 17) / 3.6),
    BLINDAJE: Math.round(def.hp / 38),
    MANEJO: Math.round((def.handling - 1.6) * 4),
    ARMA: Math.round(Math.min(5, (def.dmg * def.fireRate) / 12)),
  };
}

const tmp = new THREE.Vector3();
export class Vehicle {
  constructor(def, model, track, world) {
    this.def = def; this.model = model; this.mesh = model.group; this.track = track; this.world = world;
    this.mesh.rotation.order = 'YXZ'; this.mesh.scale.setScalar(VS);
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.heading = 0; this.y = 0; this.vy = 0; this.air = false; this.climb = 0;
    this.maxHp = def.hp; this.hp = def.hp;
    this.near = { i: 0, s: 0, lat: 0 }; this.hint = -1;
    this.stun = 0; this.spin = 0; this.wrecked = 0; this.fireCd = 0; this.turbo = 0.5; this.turboOn = false;
    this.radius = 0.95 * VS; this.bumpCd = 0; this.fwdSpeed = 0; this.surface = 'track';
    this.lap = 0; this.lastS = 0; this.half = true; this.finished = false;
    this.pitch = 0; this.roll = 0; this.landed = 0;
    this.steerS = 0; this.steerRate = 10; this.gripMul = 1; this.speedMul = 1;
  }
  place(s, lat) {
    const t = this.track.tangentAt(s);
    this.track.pointAt(s, lat, this.pos);
    this.heading = Math.atan2(t.x, t.z);
    this.vel.set(0, 0, 0); this.y = this.track.heightAt(s); this.vy = 0; this.air = false;
    this.hint = -1; this.near = this.track.nearest(this.pos); this.hint = this.near.i;
    this.lastS = this.near.s; this.stun = 0; this.spin = 0;
    this.syncMesh(0);
  }
  get speed() { return this.fwdSpeed; }
  progress() { return this.lap * this.track.L + this.track.wrap(this.near.s); }

  update(dt, ctl, onEvent) {
    const d = this.def;
    if (this.wrecked > 0) { this.syncMesh(dt); return; }
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    let fs = this.vel.x * fx + this.vel.z * fz;
    let lx = this.vel.x - fx * fs, lz = this.vel.z - fz * fs;

    this.near = this.track.nearest(this.pos, this.hint); this.hint = this.near.i;
    const onTrack = Math.abs(this.near.lat) <= this.track.halfW + 0.3;
    const surf = surfaceAt(this.world, this.pos) || (onTrack ? 'track' : 'floor');
    this.surface = surf;
    const sf = { track: 1, floor: 0.7, rug: 0.38, puddle: 1 }[surf];
    const gripF = surf === 'puddle' ? 0.12 : 1;
    this.turboOn = ctl.turbo && this.turbo > 0.02 && !this.air && this.stun <= 0;
    if (this.turboOn) this.turbo = Math.max(0, this.turbo - dt * 0.4);
    const max = d.top * this.speedMul * sf * (this.turboOn ? 1.55 : 1) * (this.stun > 0 ? 0.35 : 1);
    this.steerS += (ctl.steer - this.steerS) * Math.min(1, dt * this.steerRate);

    if (!this.air) {
      const thr = this.stun > 0 ? 0 : ctl.throttle;
      if (thr > 0) { if (fs < max) fs += d.accel * this.speedMul * thr * dt * (this.turboOn ? 2 : 1); }
      else if (thr < 0) { if (fs > 0) fs -= 45 * dt; else if (fs > -11) fs += d.accel * 0.6 * thr * dt; }
      else fs -= Math.sign(fs) * Math.min(Math.abs(fs), 7 * dt);
      if (fs > max) fs -= (fs - max) * (surf === 'rug' ? 4 : 2.2) * dt;
      const steerK = Math.max(-1, Math.min(1, fs / 7)) * (1 - 0.42 * Math.min(1, Math.abs(fs) / (d.top * this.speedMul)));
      this.heading -= (this.stun > 0 ? 0 : this.steerS) * d.handling * dt * steerK;
      const k = Math.exp(-d.grip * this.gripMul * gripF * dt);
      lx *= k; lz *= k;
    } else {
      this.heading -= ctl.steer * 0.6 * dt;
    }
    if (this.spin > 0) { this.heading += this.spin * dt * 9; this.spin = Math.max(0, this.spin - dt); }
    this.stun = Math.max(0, this.stun - dt);
    const nfx = Math.sin(this.heading), nfz = Math.cos(this.heading);
    this.vel.set(nfx * fs + lx, 0, nfz * fs + lz);
    this.fwdSpeed = fs;

    const ox = this.pos.x, oz = this.pos.z; this.prevX = ox; this.prevZ = oz;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    // Suelo y saltos
    const nn = this.track.nearest(this.pos, this.hint);
    if (this.track.walled.length && Math.abs(nn.lat) > this.track.halfW - 0.35 && this.track.isWalled(nn.s)) {
      // barandal: te regresa a la pista y pierdes la velocidad hacia afuera
      const sg = Math.sign(nn.lat), n = this.track.normalAt(nn.s);
      this.track.pointAt(nn.s, sg * (this.track.halfW - 0.4), this.pos); nn.lat = sg * (this.track.halfW - 0.4);
      const vn = this.vel.x * n.x + this.vel.z * n.z;
      if (vn * sg > 0) { this.vel.x -= n.x * vn * 1.2; this.vel.z -= n.z * vn * 1.2; this.wallHit = (this.wallHit || 0) + 1; }
    }
    const g = this.track.groundAt(this.pos, nn);
    if (this.air) {
      this.vy -= 32 * dt; this.y += this.vy * dt;
      if (this.y <= g) {
        if (g - (this.y - this.vy * dt) > 0.5) { /* chocó contra la pared de la plataforma */ }
        if (this.vy < -9) { onEvent && onEvent('land', this, -this.vy); fs *= 0.92; this.vel.multiplyScalar(0.92); this.landed = 0.25; }
        this.y = g; this.vy = 0; this.air = false;
      }
    } else {
      if (g - this.y > 0.45) { // pared (lado de plataforma / escalón hacia arriba)
        const hw = this.track.halfW;
        if (Math.abs(nn.lat) > hw - 0.6) { // costado de rampa/plataforma: resbala a lo largo
          const sg = Math.sign(nn.lat) || 1, n = this.track.normalAt(nn.s);
          this.track.pointAt(nn.s, sg * (hw + 0.15), this.pos);
          const vn = this.vel.x * n.x + this.vel.z * n.z;
          if (vn * sg < 0) { this.vel.x -= n.x * vn * 1.3; this.vel.z -= n.z * vn * 1.3; }
          this.vel.multiplyScalar(0.9);
        } else { this.pos.x = ox; this.pos.z = oz; this.vel.multiplyScalar(-0.3); }
        onEvent && onEvent('wall', this, Math.abs(fs));
      } else if (g < this.y - 0.06) {
        this.air = true; this.vy = Math.min(10, this.climb * 0.85);
      } else {
        this.climb = dt > 0 ? Math.max(0, Math.min(16, (g - this.y) / dt)) : 0;
        this.y = g;
      }
    }
    // Topes
    this.bumpCd -= dt;
    if (!this.air && this.bumpCd <= 0 && Math.abs(fs) > 4 && bumpHit(this.world, this.pos)) {
      this.bumpCd = 0.6; this.air = true; this.vy = 1.6 + Math.abs(fs) * 0.05; // un solo saltito por fila de topes (antes rebotaba en cada uno)
      this.vel.multiplyScalar(0.86); this.heading += (Math.random() - 0.5) * 0.12;
      onEvent && onEvent('bump', this);
    }
    if (this.y < -5) this.y = 0;

    // Vueltas
    const L = this.track.L, s = this.track.wrap(this.near.s);
    if (s > L * 0.4 && s < L * 0.6) this.half = true;
    if (this.lastS > L * 0.8 && s < L * 0.2) { if (this.half) { this.lap++; this.half = false; onEvent && onEvent('lap', this); } }
    else if (this.lastS < L * 0.2 && s > L * 0.8) { this.lap--; this.half = true; }
    this.lastS = s;

    // Turbo se recarga solo
    if (!this.turboOn) this.turbo = Math.min(1, this.turbo + dt * 0.03);
    this.fireCd -= dt;
    this.syncMesh(dt, this.steerS);
  }

  syncMesh(dt, steer = 0) {
    const m = this.mesh;
    m.position.set(this.pos.x, this.y, this.pos.z);
    m.rotation.y = this.heading;
    const tPitch = this.air ? Math.max(-0.5, Math.min(0.5, -this.vy * 0.04)) : -this.climb * 0.02;
    this.pitch += (tPitch - this.pitch) * Math.min(1, dt * 8);
    this.landed = Math.max(0, this.landed - dt);
    const latV = this.vel.x * Math.cos(this.heading) - this.vel.z * Math.sin(this.heading);
    this.roll += ((latV * 0.025) + steer * 0.04 * Math.min(1, Math.abs(this.fwdSpeed) / 10) - this.roll) * Math.min(1, dt * 6);
    if (this.wrecked > 0) { m.rotation.z += dt * 6; m.position.y = this.y + Math.sin(this.wrecked * 3) * 1.5 + 0.5; }
    else { m.rotation.x = this.pitch + this.landed * 0.3; m.rotation.z = this.roll; }
    for (const w of this.model.wheels) w.rotation.x += this.fwdSpeed * dt / 0.28;
    if (this.model.key) this.model.key.rotation.z += dt * (2 + Math.abs(this.fwdSpeed) * 0.3);
  }
}
