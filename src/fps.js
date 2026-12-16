import * as THREE from 'three';
import { consumeLook } from './input.js';
import { collide } from './world.js';
import { toyMat, plainMat } from './models.js';
import { sfx } from './audio.js';
import { settings } from './settings.js';
import { getModel, fitModel } from './kitchen.js';

const V = THREE.Vector3;
// Modo a pie en primera persona (soldadito)
export class FPS {
  constructor(camera) {
    this.camera = camera;
    this.pos = new V(); this.yaw = 0; this.pitch = 0;
    this.eye = 1.15; this.jy = 0; this.vy = 0; this.crouch = 0; this.zoom = 0; this.baseFov = 0; this.hp = 100; this.mag = 24; this.ammo = 24; this.reload = 0; this.cd = 0; this.bob = 0; this.kick = 0;
    // arma en primera persona
    const gun = new THREE.Group();
    const m = toyMat('#4f6b33', 0.45);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.5), m); gun.add(body);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 8), m); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.02, -0.4); gun.add(barrel);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.2), m); stock.position.set(0, -0.04, 0.3); gun.add(stock);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.06), m); mag.position.set(0, -0.1, -0.05); mag.rotation.x = 0.2; gun.add(mag);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.12), m); hand.position.set(-0.02, -0.07, 0.12); gun.add(hand);
    // fogonazo: estrella de dos planos cruzados + luz que ilumina el cuarto un instante
    const fc = document.createElement('canvas'); fc.width = fc.height = 64; { const g = fc.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.25, 'rgba(255,200,90,0.9)'); gr.addColorStop(1, 'rgba(255,120,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
    const fm = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(fc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
    this.flash = new THREE.Group();
    for (let k = 0; k < 3; k++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), fm); q.rotation.set(k === 0 ? 0 : Math.PI / 2, k === 2 ? Math.PI / 2 : 0, 0); this.flash.add(q); }
    this.flash.position.set(0, 0.02, -0.62); this.flash.visible = false; gun.add(this.flash);
    this.flashLight = new THREE.PointLight(0xffb050, 0, 6, 2); this.flashLight.position.set(0, 0.02, -0.7); gun.add(this.flashLight);
    this.boxGun = [body, barrel, stock, mag, hand];
    // rifle de juguete 3D (Meshy) cuando carga
    getModel('rifle').then((src) => {
      if (!src) return;
      const r = fitModel(src, 0.62 / 20, 'l'); // fitModel mide en metros (x20): 0.72 unidades de largo
      r.rotation.y = -Math.PI / 2; r.position.set(0.01, -0.06, -0.3);
      r.traverse(o => { if (o.isMesh) { o.renderOrder = 10; o.castShadow = false; o.material = o.material.clone(); o.material.envMapIntensity = 1.2; } });
      for (const b of this.boxGun) b.visible = false;
      hand.visible = false; glove.visible = false;
      gun.add(r); this.rifle = r;
    });
    // guante de soldadito sosteniendo el guardamanos
    var glove = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.08, 4, 8), toyMat('#55703a', 0.5)); glove.rotation.z = Math.PI / 2; glove.position.set(-0.03, -0.07, -0.28); gun.add(glove);
    this.casings = [];
    gun.position.set(0.2, -0.2, -0.45); gun.rotation.y = 0.07;
    gun.traverse(o => { o.renderOrder = 10; if (o.material) { o.material = o.material.clone(); o.material.depthTest = true; } });
    this.gun = gun;
    this.ray = new THREE.Raycaster();
  }
  start(pos, yaw) {
    this.pos.copy(pos); this.jy = 0; this.vy = 0; this.crouch = 0; this.zoom = 0; this.yaw = yaw; this.pitch = -0.05; this.pendX = this.pendY = 0; this.hp = 100; this.lastHurt = -99; this.ammo = this.mag; this.reload = 0; this.cd = 0;
    consumeLook();
    this.camera.add(this.gun);
  }
  stop() { this.camera.remove(this.gun); }

  // Regresa info de disparo si disparó
  update(dt, input, colliders, bounds) {
    // la mira se reparte suave en unos cuadros (gradual) pero el total girado es exacto: misma sensibilidad siempre
    const [lx0, ly0] = consumeLook();
    this.pendX = (this.pendX || 0) + lx0; this.pendY = (this.pendY || 0) + ly0;
    const k = Math.min(1, dt * 28), dx = this.pendX * k, dy = this.pendY * k;
    this.pendX -= dx; this.pendY -= dy;
    this.zoom += ((input.aim ? 1 : 0) - this.zoom) * Math.min(1, dt * 12);
    this.crouch += ((input.crouch ? 1 : 0) - this.crouch) * Math.min(1, dt * 10);
    const sens = 0.0024 * (0.4 + settings.sens * 0.12) * (1 - this.zoom * 0.5);
    this.yaw -= dx * sens; this.pitch -= dy * sens;
    this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch));
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const sp = (input.turbo && !input.aim ? 9 : 6.5) * (1 - this.crouch * 0.45) * (1 - this.zoom * 0.3);
    // saltar
    if (input.jump && this.jy <= 0.001) { this.vy = 6.2; sfx('jump'); }
    this.vy -= 18 * dt; this.jy = Math.max(0, this.jy + this.vy * dt); if (this.jy === 0) this.vy = 0;
    const mx = input.moveX, my = input.moveY;
    this.pos.x += (fx * my + rx * mx) * sp * dt;
    this.pos.z += (fz * my + rz * mx) * sp * dt;
    collide(colliders, this.pos, 0.45);
    this.pos.x = Math.max(bounds.x0, Math.min(bounds.x1, this.pos.x));
    this.pos.z = Math.max(bounds.z0, Math.min(bounds.z1, this.pos.z));
    const moving = Math.abs(mx) + Math.abs(my) > 0.1;
    this.bob += dt * (moving ? sp * 1.6 : 0);
    if (moving && this.jy <= 0.001) { this.stepT = (this.stepT || 0) + dt * sp; if (this.stepT > 1.6) { this.stepT = 0; sfx('step'); } }
    const cam = this.camera;
    cam.rotation.order = 'YXZ';
    this.height = this.eye - this.crouch * 0.42 + this.jy;
    cam.position.set(this.pos.x, this.height + Math.sin(this.bob) * 0.04 * (1 - this.zoom), this.pos.z);
    if (!this.baseFov) this.baseFov = cam.fov;
    cam.fov = 68 - this.zoom * 30; cam.updateProjectionMatrix();
    cam.rotation.set(this.pitch + this.kick, this.yaw, 0);
    this.kick *= Math.exp(-dt * 14);
    // recarga: baja, gira el arma y regresa (curva suave)
    const rk = this.reload > 0 ? Math.sin(Math.min(1, 1 - this.reload / 1.2) * Math.PI) : 0;
    const sway = this.pendX ? Math.max(-0.03, Math.min(0.03, -this.pendX * 0.0006)) : 0;
    this.gun.position.set(0.2 * (1 - this.zoom) + Math.cos(this.bob * 0.5) * 0.01 * (1 - this.zoom) + sway, -0.2 + this.zoom * 0.075 + Math.abs(Math.sin(this.bob * 0.5)) * 0.015 * (1 - this.zoom) - rk * 0.12, -0.45 + this.kick * 1.4);
    this.gun.rotation.set(this.kick * 4 + rk * 0.5, -0.05 + sway * 2, rk * 0.9);
    this.flashLight.intensity = this.flash.visible ? 14 : 0;
    if (this.flash.visible) this.flash.rotation.z = Math.random() * 3;
    // casquillos que salen volando a la derecha
    for (let i = this.casings.length - 1; i >= 0; i--) { const c = this.casings[i]; c.t += dt; c.v.y -= 6 * dt; c.m.position.addScaledVector(c.v, dt); c.m.rotation.x += dt * 20; if (c.t > 0.6) { this.camera.remove(c.m); this.casings.splice(i, 1); } }
    this.cd -= dt;
    this.flash.visible = false;
    if (this.reload > 0) { this.reload -= dt; if (this.reload <= 0) this.ammo = this.mag; }
    if (input.reload && this.reload <= 0 && this.ammo < this.mag) { this.reload = 1.2; sfx('reload'); }
    if (input.fire && this.cd <= 0 && this.reload <= 0) {
      if (this.ammo <= 0) { this.reload = 1.2; sfx('reload'); return null; }
      this.cd = 0.12; this.ammo--; this.kick = 0.035 * (1 - this.zoom * 0.5); this.flash.visible = true; sfx('rifle'); setTimeout(() => sfx('casing'), 260);
      if (!this.casingGeo) { this.casingGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.03, 6); this.casingMat = new THREE.MeshStandardMaterial({ color: 0xd4a63a, metalness: 0.9, roughness: 0.3 }); }
      if (this.casings.length < 12) { const cm = new THREE.Mesh(this.casingGeo, this.casingMat); cm.position.copy(this.gun.position).add(new V(0.03, 0.04, 0.05)); this.camera.add(cm); this.casings.push({ m: cm, v: new V(0.9 + Math.random() * 0.4, 0.8 + Math.random() * 0.4, 0.2), t: 0 }); }
      if (this.ammo === 0) { this.reload = 1.2; setTimeout(() => sfx('reload'), 200); }
      return true;
    }
    return null;
  }
}
