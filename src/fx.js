import * as THREE from 'three';

// Partículas sencillas con InstancedMesh (chispas, humo, escombro)
export class Particles {
  constructor(scene, max = 600) {
    this.max = max;
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.p = [];
    for (let i = 0; i < max; i++) this.p.push({ life: 0, max: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), size: 0.1, g: 0, drag: 0, c: new THREE.Color() });
    this.i = 0;
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.sv = new THREE.Vector3();
    for (let i = 0; i < max; i++) { this.mesh.setColorAt(i, new THREE.Color(0)); this.mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); }
    scene.add(this.mesh);
  }
  spawn(pos, n, color, speed = 6, life = 0.6, size = 0.15, grav = -10, up = 0.5, drag = 1) {
    const col = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const p = this.p[this.i]; this.i = (this.i + 1) % this.max;
      p.pos.copy(pos);
      p.vel.set(Math.random() - 0.5, Math.random() * up + (up > 0 ? 0.2 : 0), Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      p.life = p.max = life * (0.6 + Math.random() * 0.6); p.size = size * (0.6 + Math.random() * 0.8); p.g = grav; p.drag = drag;
      p.c.copy(col).offsetHSL(0, 0, (Math.random() - 0.5) * 0.15);
    }
  }
  // Explosión completa
  boom(pos, scale = 1) {
    this.spawn(pos, 30 * scale, 0xffb030, 12 * scale, 0.5, 0.35 * scale, -4, 1);
    this.spawn(pos, 20 * scale, 0xff4a10, 8 * scale, 0.7, 0.45 * scale, -2, 1);
    this.spawn(pos, 18 * scale, 0x3a3530, 4 * scale, 1.4, 0.8 * scale, 2, 1, 2);
    this.spawn(pos, 14 * scale, 0x5d6b3b, 10 * scale, 1.2, 0.2 * scale, -20, 1.2);
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < this.max; i++) {
      const p = this.p[i];
      if (p.life <= 0) continue;
      any = true;
      p.life -= dt;
      p.vel.y += p.g * dt; p.vel.multiplyScalar(Math.exp(-p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.05) { p.pos.y = 0.05; p.vel.y *= -0.3; p.vel.x *= 0.7; p.vel.z *= 0.7; }
      const s = p.life > 0 ? p.size * (p.g > 0 ? 1 + (1 - p.life / p.max) * 2 : p.life / p.max) : 0;
      this.sv.set(s, s, s);
      this.m.compose(p.pos, this.q, this.sv);
      this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, p.c);
    }
    if (any || this._any) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
    this._any = any;
  }
}
