const $ = (id) => document.getElementById(id);
const ICONS = {
  shield: '<svg viewBox="0 0 40 40"><path d="M20 4 L33 10 L31 26 L20 36 L9 26 L7 10 Z" fill="rgba(255,106,213,.45)" stroke="#fff" stroke-width="2"/><path d="M13 12 L18 9 M12 18 L15 15" stroke="#fff" stroke-width="2"/><circle cx="16" cy="5" r="3" fill="#ff3aa0"/><circle cx="24" cy="5" r="3" fill="#ff3aa0"/></svg>',
  rocket: '<svg viewBox="0 0 40 40"><path d="M8 32 L14 26 M26 6 C32 4 36 8 34 14 L20 28 L12 20 Z" stroke="#ffb02a" stroke-width="3" fill="#c0261f"/><circle cx="25" cy="15" r="3" fill="#fff"/><path d="M12 28 L6 34 M10 24 L4 26 M16 30 L14 36" stroke="#ff8a1a" stroke-width="2.5"/></svg>',
  marbles: '<svg viewBox="0 0 40 40"><circle cx="13" cy="25" r="7" fill="#4fb0ff"/><circle cx="27" cy="26" r="7" fill="#ff5a7a"/><circle cx="20" cy="13" r="7" fill="#6bff8a"/><circle cx="11" cy="22" r="2" fill="#fff"/><circle cx="25" cy="23" r="2" fill="#fff"/><circle cx="18" cy="10" r="2" fill="#fff"/></svg>',
  glue: '<svg viewBox="0 0 40 40"><rect x="12" y="14" width="16" height="22" rx="3" fill="#f6f2e6"/><rect x="12" y="20" width="16" height="8" fill="#f08a1a"/><path d="M16 14 L20 4 L24 14 Z" fill="#f08a1a"/></svg>',
  trap: '<svg viewBox="0 0 40 40"><rect x="6" y="14" width="28" height="18" rx="2" fill="#c89a5e"/><rect x="10" y="10" width="20" height="14" fill="none" stroke="#ddd" stroke-width="3"/><rect x="17" y="22" width="7" height="6" fill="#f2c230"/></svg>',
};

export class HUD {
  constructor() {
    this.el = $('hud');
    this.mini = $('minimap').getContext('2d');
    this.speedo = $('speedo').getContext('2d');
    this.msgBox = $('msgs');
  }
  show(on) { this.el.classList.toggle('hidden', !on); }
  mode(m) { this.el.dataset.mode = m; document.body.dataset.mode = m; }
  setPos(p, n) {
    if (p !== this._pos) {
      const e = $('hud-pos'); e.classList.remove('up', 'down'); void e.offsetWidth;
      if (this._pos) e.classList.add(p < this._pos ? 'up' : 'down');
      this._pos = p;
    }
    $('pos').textContent = p + 'º'; $('posn').textContent = '/' + n;
  }
  hitmark(big) { const e = $('hitmark'); e.className = big ? 'big' : ''; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; }
  combo(n) { const e = $('combo'); e.textContent = 'x' + n; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; }
  speedLines(f) { $('speedlines').style.opacity = f; }
  warn(t) { const e = $('warn'); if (e.textContent !== t) e.textContent = t; e.style.display = t ? '' : 'none'; }
  wrongWay(on) { $('wrongway').style.display = on ? '' : 'none'; }
  setPosVisible(on) { $('hud-pos').style.display = on ? '' : 'none'; }
  setLap(t) { $('lap').textContent = t; }
  setTimer(t, warn = false) { const e = $('timer'); e.textContent = t; e.classList.toggle('warn', warn); e.style.display = t ? '' : 'none'; }
  setObjective(t) { $('objective').textContent = t; }
  setRegen(on) { if (this._rg !== on) { this._rg = on; $('hud-hp').classList.toggle('regen', on); } }
  setHp(f) { $('hpbar').style.width = Math.max(0, f * 100) + '%'; $('hpbar').classList.toggle('low', f < 0.3); $('lowhp').style.opacity = f < 0.3 ? 0.5 + (0.3 - f) * 1.6 : 0; }
  setItem(it, info) {
    const key = it ? it.kind + it.n : '';
    if (key === this._item) return; this._item = key;
    const w = $('hud-weapon');
    w.classList.toggle('ready', !!it);
    $('rockets').textContent = it ? it.n : '';
    w.querySelector('.lbl').textContent = it ? info[it.kind].name : 'VACÍO';
    w.querySelector('.ico').innerHTML = it ? ICONS[it.kind] : '';
    w.style.setProperty('--c', it ? '#' + info[it.kind].color.toString(16).padStart(6, '0') : '#777');
  }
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
  // de dónde vino el disparo (arco rojo alrededor de la mira)
  hitDir(ang) {
    let e = document.getElementById('hitdir');
    if (!e) { e = document.createElement('div'); e.id = 'hitdir'; document.body.appendChild(e); }
    const d = document.createElement('i'); d.style.transform = `rotate(${-ang}rad)`; e.appendChild(d);
    setTimeout(() => d.remove(), 900);
  }
  flash(color = 'rgba(255,40,20,0.35)') {
    const f = $('flash'); f.style.background = color; f.style.opacity = 1;
    clearTimeout(this._ft); this._ft = setTimeout(() => (f.style.opacity = 0), 80);
  }

  reticle(x, y, on) {
    const e = $('reticle');
    if (!on) { if (this._ret) { e.style.opacity = 0; this._ret = false; } return; }
    this._ret = true; e.style.opacity = 1; e.style.transform = `translate(${x}px,${y}px)`;
  }

  drawMinimap(track, me, others, view) {
    const g = this.mini, W = g.canvas.width, H = g.canvas.height;
    g.clearRect(0, 0, W, H);
    if (view) return this.drawArenaMap(me, others, view);
    if (!this._trackPath || this._trackFor !== track) {
      // cache del contorno de la pista
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const p of track.p) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
      this._mm = { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, sc: Math.min((W - 34) / (x1 - x0), (H - 34) / (z1 - z0)) };
      this._trackFor = track; this._trackPath = true;
    }
    const { cx, cz, sc } = this._mm;
    const tx = (x) => W / 2 - (x - cx) * sc, tz = (z) => H / 2 - (z - cz) * sc;
    // rejilla tenue
    g.strokeStyle = 'rgba(120,190,255,0.10)'; g.lineWidth = 1;
    for (let x = 6; x < W; x += 16) { g.beginPath(); g.moveTo(x, 6); g.lineTo(x, H - 6); g.stroke(); }
    for (let y = 6; y < H; y += 16) { g.beginPath(); g.moveTo(6, y); g.lineTo(W - 6, y); g.stroke(); }
    g.lineJoin = 'round'; g.lineCap = 'round';
    const path = () => { g.beginPath(); for (let i = 0; i <= track.N; i += 5) { const p = track.p[i % track.N]; i ? g.lineTo(tx(p.x), tz(p.z)) : g.moveTo(tx(p.x), tz(p.z)); } g.closePath(); };
    path(); g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 15; g.stroke();
    path(); g.strokeStyle = '#e9edf2'; g.lineWidth = 10; g.stroke();
    path(); g.strokeStyle = '#5a6470'; g.lineWidth = 6; g.stroke();
    // recorrido del jugador en azul brillante
    if (me && me.s != null) {
      const i0 = 0, i1 = track.index(me.s);
      g.beginPath();
      for (let i = i0; i <= i1; i += 3) { const p = track.p[i]; i === i0 ? g.moveTo(tx(p.x), tz(p.z)) : g.lineTo(tx(p.x), tz(p.z)); }
      g.shadowColor = '#3ad0ff'; g.shadowBlur = 8; g.strokeStyle = '#4fd8ff'; g.lineWidth = 4; g.stroke(); g.shadowBlur = 0;
    }
    // meta a cuadros
    const p0 = track.p[0], n0 = track.n[0];
    g.save(); g.translate(tx(p0.x), tz(p0.z)); g.rotate(Math.atan2(-n0.z, -n0.x));
    for (let k = -2; k < 2; k++) for (let j = 0; j < 2; j++) { g.fillStyle = (k + j) % 2 ? '#111' : '#fff'; g.fillRect(k * 3, j * 3 - 3, 3, 3); }
    g.restore();
    for (const o of others) {
      g.fillStyle = o.color; g.strokeStyle = '#fff'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(tx(o.x), tz(o.z), o.r || 4.2, 0, 7); g.fill(); g.stroke();
      if (o.ring) { g.strokeStyle = o.color; g.lineWidth = 2; g.beginPath(); g.arc(tx(o.x), tz(o.z), 8, 0, 7); g.stroke(); }
    }
    if (me) {
      g.save(); g.translate(tx(me.x), tz(me.z)); g.rotate(-me.h + Math.PI);
      g.shadowColor = '#3dff7a'; g.shadowBlur = 10;
      g.fillStyle = '#3dff7a'; g.strokeStyle = '#063'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, 10); g.lineTo(7, -6); g.lineTo(0, -2); g.lineTo(-7, -6); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
  }

  // Minimapa de la parte a pie: la alacena completa con soldados en rojo
  drawArenaMap(me, others, v) {
    const g = this.mini, W = g.canvas.width, H = g.canvas.height;
    const sc = (Math.min(W, H) - 16) / (v.half * 2);
    const tx = (x) => W / 2 - (x - v.cx) * sc, tz = (z) => H / 2 - (z - v.cz) * sc;
    g.fillStyle = 'rgba(10,16,24,0.6)'; g.strokeStyle = 'rgba(160,210,255,0.7)'; g.lineWidth = 2;
    g.beginPath(); g.rect(W / 2 - v.half * sc, H / 2 - v.half * sc, v.half * 2 * sc, v.half * 2 * sc); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.22)';
    for (const c of v.covers || []) { g.beginPath(); g.arc(tx(c.x), tz(c.z), c.r * sc * 0.8, 0, 7); g.fill(); }
    const t = performance.now() / 1000;
    for (const o of others) {
      g.shadowColor = '#ff2a1a'; g.shadowBlur = 8;
      g.fillStyle = o.color; g.strokeStyle = '#fff'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(tx(o.x), tz(o.z), 4 + Math.sin(t * 6) * 0.8, 0, 7); g.fill(); g.stroke();
      g.shadowBlur = 0;
    }
    if (me) {
      g.save(); g.translate(tx(me.x), tz(me.z)); g.rotate(-me.h + Math.PI);
      g.fillStyle = '#3dff7a'; g.strokeStyle = '#063'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, 9); g.lineTo(6, -5); g.lineTo(0, -2); g.lineTo(-6, -5); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
  }

  drawSpeedo(kmh, maxKmh, turbo, turboOn) {
    const g = this.speedo, W = g.canvas.width, H = g.canvas.height, cx = W / 2, cy = H / 2, R = W * 0.36;
    g.clearRect(0, 0, W, H);
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.05;
    const top = Math.ceil(maxKmh / 10) * 10, steps = Math.min(8, Math.max(4, Math.round(top / 15)));
    // fondo de cristal oscuro
    const bg = g.createRadialGradient(cx, cy, R * 0.2, cx, cy, R + 14);
    bg.addColorStop(0, 'rgba(10,18,30,0.78)'); bg.addColorStop(1, 'rgba(10,18,30,0.35)');
    g.beginPath(); g.arc(cx, cy, R + 12, 0, 7); g.fillStyle = bg; g.fill();
    g.lineWidth = 2; g.strokeStyle = 'rgba(110,190,255,0.55)'; g.shadowColor = '#3aa8ff'; g.shadowBlur = 10; g.stroke(); g.shadowBlur = 0;
    // pista del arco
    g.lineCap = 'butt';
    g.beginPath(); g.arc(cx, cy, R - 4, a0, a1); g.lineWidth = 9; g.strokeStyle = 'rgba(255,255,255,0.10)'; g.stroke();
    const f = Math.min(1, kmh / top), af = a0 + (a1 - a0) * f;
    const gr = g.createLinearGradient(cx - R, cy + R, cx + R, cy - R);
    gr.addColorStop(0, '#1f7bff'); gr.addColorStop(0.7, '#43d6ff'); gr.addColorStop(1, '#ff4a3a');
    g.beginPath(); g.arc(cx, cy, R - 4, a0, af); g.strokeStyle = gr; g.shadowColor = '#3ac0ff'; g.shadowBlur = 12; g.stroke(); g.shadowBlur = 0;
    // marcas y números
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i <= steps * 2; i++) {
      const a = a0 + (a1 - a0) * (i / (steps * 2)), big = i % 2 === 0, red = i >= steps * 2 - 2;
      const r0 = R + 6, r1 = R + (big ? -2 : 2);
      g.strokeStyle = red ? '#ff4a3a' : 'rgba(225,238,255,0.9)'; g.lineWidth = big ? 3 : 1.5;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
      if (big) { g.fillStyle = red ? '#ff6a5a' : '#dce9ff'; g.font = `600 ${W * 0.058}px Oswald, sans-serif`; g.fillText(String(Math.round(top / steps * i / 2)), cx + Math.cos(a) * (R - 22), cy + Math.sin(a) * (R - 22)); }
    }
    // aguja
    g.strokeStyle = '#ff3b2a'; g.lineWidth = 3.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx + Math.cos(af) * R * 0.25, cy + Math.sin(af) * R * 0.25); g.lineTo(cx + Math.cos(af) * (R - 2), cy + Math.sin(af) * (R - 2)); g.stroke();
    // número grande
    g.fillStyle = '#fff'; g.font = `italic 700 ${W * 0.2}px Oswald, sans-serif`;
    g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 6; g.fillText(String(Math.round(kmh)), cx + 4, cy + R * 0.1); g.shadowBlur = 0;
    g.font = `500 ${W * 0.06}px Oswald, sans-serif`; g.fillStyle = '#9fc3ef'; g.fillText('km/h', cx, cy + R * 0.48);
    // barra de turbo curva abajo
    const t0 = Math.PI * 0.22, t1 = Math.PI * 0.72, rt = R + 22;
    g.lineWidth = 12; g.lineCap = 'round';
    g.beginPath(); g.arc(cx, cy, rt, t0, t1); g.strokeStyle = 'rgba(0,0,0,0.45)'; g.stroke();
    if (turbo > 0.01) {
      const tg = g.createLinearGradient(cx - rt, cy + rt, cx + rt, cy);
      tg.addColorStop(0, '#ff2a12'); tg.addColorStop(0.6, '#ff8a12'); tg.addColorStop(1, '#ffd23a');
      g.beginPath(); g.arc(cx, cy, rt, t1 - (t1 - t0) * turbo, t1); g.strokeStyle = turboOn ? '#fff2a0' : tg;
      g.shadowColor = '#ff7a1a'; g.shadowBlur = turboOn ? 18 : 8; g.stroke(); g.shadowBlur = 0;
    }
    g.save(); g.translate(cx - R * 0.05, cy + rt + 2); g.rotate(-0.08);
    g.font = `italic 700 ${W * 0.075}px Oswald, sans-serif`; g.fillStyle = turbo > 0.1 ? '#ffb02a' : '#8a8a8a';
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 3; g.strokeText('TURBO', 0, 0); g.fillText('TURBO', 0, 0); g.restore();
  }
}
