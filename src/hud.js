const $ = (id) => document.getElementById(id);

export class HUD {
  constructor() {
    this.el = $('hud');
    this.mini = $('minimap').getContext('2d');
    this.speedo = $('speedo').getContext('2d');
    this.msgBox = $('msgs');
  }
  show(on) { this.el.classList.toggle('hidden', !on); }
  mode(m) { this.el.dataset.mode = m; document.body.dataset.mode = m; }
  setPos(p, n) { $('pos').textContent = p + 'º'; $('posn').textContent = '/' + n; }
  setPosVisible(on) { $('hud-pos').style.display = on ? '' : 'none'; }
  setLap(t) { $('lap').textContent = t; }
  setTimer(t, warn = false) { const e = $('timer'); e.textContent = t; e.classList.toggle('warn', warn); e.style.display = t ? '' : 'none'; }
  setObjective(t) { $('objective').textContent = t; }
  setHp(f) { $('hpbar').style.width = Math.max(0, f * 100) + '%'; $('hpbar').classList.toggle('low', f < 0.3); }
  setRockets(n) { $('rockets').textContent = n; $('hud-weapon').classList.toggle('ready', n > 0); }
  setScore(s) { $('score').textContent = s.toLocaleString('es-MX'); }
  setFps(ammo, mag, left, reloading) {
    $('ammo').textContent = reloading ? 'RECARGANDO…' : `${ammo} / ${mag}`;
    $('enemies').textContent = left;
  }
  setVacuum(dist) {
    const e = $('vacuum');
    if (dist == null) { e.style.display = 'none'; return; }
    e.style.display = '';
    const d = Math.max(0, Math.round(dist));
    $('vacdist').textContent = d + ' cm';
    $('vacbar').style.width = Math.max(0, Math.min(100, 100 - d / 3)) + '%';
    e.classList.toggle('danger', d < 60);
  }
  center(text, cls = '') {
    const c = $('center');
    c.className = cls; c.textContent = text;
    c.style.animation = 'none'; void c.offsetWidth; c.style.animation = '';
  }
  msg(text, cls = '') {
    const d = document.createElement('div');
    d.className = 'msg ' + cls; d.textContent = text;
    this.msgBox.appendChild(d);
    setTimeout(() => d.remove(), 1600);
    while (this.msgBox.children.length > 4) this.msgBox.firstChild.remove();
  }
  flash(color = 'rgba(255,40,20,0.35)') {
    const f = $('flash'); f.style.background = color; f.style.opacity = 1;
    clearTimeout(this._ft); this._ft = setTimeout(() => (f.style.opacity = 0), 80);
  }

  drawMinimap(track, me, others) {
    const g = this.mini, W = g.canvas.width, H = g.canvas.height;
    g.clearRect(0, 0, W, H);
    const sc = (W * 0.46) / 125;
    const tx = (x) => W / 2 - x * sc, tz = (z) => H / 2 - z * sc; // vista desde arriba (x invertida para que coincida con la cámara)
    g.save();
    g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 2, 0, 7); g.fillStyle = 'rgba(20,24,28,0.55)'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2; g.stroke();
    g.clip();
    g.lineJoin = 'round';
    for (const [w, c] of [[9, 'rgba(0,0,0,0.5)'], [6, '#ddd'], [2, '#3b82f6']]) {
      g.beginPath();
      for (let i = 0; i <= track.N; i += 6) { const p = track.p[i % track.N]; i ? g.lineTo(tx(p.x), tz(p.z)) : g.moveTo(tx(p.x), tz(p.z)); }
      g.closePath(); g.strokeStyle = c; g.lineWidth = w; g.stroke();
    }
    // isla
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(tx(29), tz(15), 58 * sc, 30 * sc);
    for (const o of others) {
      g.fillStyle = o.color; g.beginPath(); g.arc(tx(o.x), tz(o.z), o.r || 3.5, 0, 7); g.fill();
      if (o.ring) { g.strokeStyle = o.color; g.lineWidth = 2; g.beginPath(); g.arc(tx(o.x), tz(o.z), 7, 0, 7); g.stroke(); }
    }
    if (me) {
      g.translate(tx(me.x), tz(me.z)); g.rotate(-me.h + Math.PI);
      g.fillStyle = '#ffd23a'; g.strokeStyle = '#000'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, 7); g.lineTo(5, -5); g.lineTo(-5, -5); g.closePath(); g.fill(); g.stroke();
    }
    g.restore();
  }

  drawSpeedo(kmh, maxKmh, turbo, turboOn) {
    const g = this.speedo, W = g.canvas.width, H = g.canvas.height, cx = W / 2, cy = H / 2, R = W * 0.4;
    g.clearRect(0, 0, W, H);
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    g.beginPath(); g.arc(cx, cy, R + 12, 0, 7); g.fillStyle = 'rgba(12,16,22,0.7)'; g.fill();
    g.lineWidth = 3; g.strokeStyle = 'rgba(120,170,255,0.35)'; g.stroke();
    // marcas
    const steps = Math.ceil(maxKmh / 20);
    g.font = `bold ${W * 0.07}px Oswald, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (a1 - a0) * (i / steps);
      g.strokeStyle = i >= steps - 1 ? '#ff4a3a' : '#cfe0ff'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.lineTo(cx + Math.cos(a) * (R - 10), cy + Math.sin(a) * (R - 10)); g.stroke();
      g.fillStyle = '#cfe0ff'; g.fillText(String(i), cx + Math.cos(a) * (R - 24), cy + Math.sin(a) * (R - 24));
    }
    // aguja
    const f = Math.min(1.15, kmh / maxKmh);
    const a = a0 + (a1 - a0) * Math.min(1, f);
    g.strokeStyle = '#ff3b2a'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (R - 6), cy + Math.sin(a) * (R - 6)); g.stroke();
    g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fillStyle = '#ddd'; g.fill();
    g.fillStyle = '#fff'; g.font = `bold ${W * 0.2}px Oswald, sans-serif`; g.fillText(String(Math.round(kmh)), cx, cy + R * 0.42);
    g.font = `${W * 0.065}px Oswald, sans-serif`; g.fillStyle = '#9fb3d1'; g.fillText('km/h', cx, cy + R * 0.72);
    // turbo
    g.lineWidth = 9; g.lineCap = 'butt';
    g.beginPath(); g.arc(cx, cy, R + 6, Math.PI * 0.2, Math.PI * 0.75); g.strokeStyle = 'rgba(255,255,255,0.12)'; g.stroke();
    g.beginPath(); g.arc(cx, cy, R + 6, Math.PI * 0.75 - Math.PI * 0.55 * turbo, Math.PI * 0.75);
    const gr = g.createLinearGradient(0, H, W, 0); gr.addColorStop(0, '#ffcf2a'); gr.addColorStop(1, '#ff4a12');
    g.strokeStyle = turboOn ? '#fff4b0' : gr; g.stroke();
    g.fillStyle = turbo > 0.1 ? '#ffb02a' : '#777'; g.font = `bold italic ${W * 0.07}px Oswald, sans-serif`;
    g.fillText('TURBO', cx + R * 0.5, cy + R + 4);
  }
}
