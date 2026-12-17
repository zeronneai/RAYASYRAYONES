import { PAINTS, DECALS, WEAR, DEFAULT as CUSTOM_DEFAULT } from './custom.js';
import { Game } from './game.js';
import { HUD } from './hud.js';
import { setupInput, input, askTilt } from './input.js';
import { initAudio, setEngine, setVacuum } from './audio.js';
import { VEHICLES, statBars } from './vehicle.js';
import { MISSIONS, COMING, onlineMission, onlineFootMission } from './missions.js';
import { Net } from './net.js';
import { settings, saveSettings, OPTIONS, DEFAULTS } from './settings.js';
import { setMaster, setMusicVol, playMusic } from './audio.js';

const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'rayones-save-v1';
let stored = {}; try { stored = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch {}
const save = Object.assign({ unlocked: 1, stars: {}, best: {}, veh: 'jeep', cars: ['jeep'] }, stored);
// Carritos que se ganan: cada misión ganada desbloquea uno
const UNLOCK = { gp: 'windup', asalto: 'tank', aspi: 'hotrod' };
const UNLOCK_BY = { windup: 'Gran Premio de la Cocina', tank: 'Asalto a la Alacena', hotrod: '¡La Aspiradora!' };
for (const [m, c] of Object.entries(UNLOCK)) if (save.stars[m] && !save.cars.includes(c)) save.cars.push(c);
// MODO PRUEBA (ZERO pidió abrir todo): todas las misiones y todos los carritos. Poner en false para volver a desbloquear en orden.
const OPEN_ALL = true;
if (OPEN_ALL) { save.unlocked = MISSIONS.length; for (const c of Object.keys(VEHICLES)) if (!save.cars.includes(c)) save.cars.push(c); }
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {} };

const canvas = $('c');
setupInput(canvas);
const hud = new HUD();
const vehIds = Object.keys(VEHICLES);
let vehIdx = Math.max(0, vehIds.indexOf(save.cars.includes(save.veh) ? save.veh : 'jeep'));
let current = null;

const screens = ['menu', 'garage', 'missions', 'results', 'pause', 'brief', 'settings', 'online'];
function show(name) {
  screens.forEach(s => $(s).classList.toggle('hidden', s !== name));
  if (['menu', 'garage', 'missions'].includes(name)) { game.state = name; hud.show(false); hud.mode('menu'); if (game.envId !== 'kitchen') game.useEnv('kitchen'); playMusic('menu'); }
}

const ui = {
  togglePause() {
    if (game.state === 'paused') { game.state = game._prevState; $('pause').classList.add('hidden'); if (game.fpsOn && !input.touch) try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch {} }
    else { game._prevState = game.state; game.state = 'paused'; $('pause').classList.remove('hidden'); setEngine(0, false); setVacuum(0); if (document.pointerLockElement) document.exitPointerLock(); }
  },
  showResults(r) {
    if (r.mission.online) { showOnlineResults(r); return; }
    const prev = save.stars[r.mission.id] || 0;
    if (r.stars > prev) save.stars[r.mission.id] = r.stars;
    save.best[r.mission.id] = Math.max(save.best[r.mission.id] || 0, r.score);
    if (r.win && save.unlocked < r.mission.num + 1) save.unlocked = Math.min(MISSIONS.length, r.mission.num + 1);
    let newCar = null;
    const uc = UNLOCK[r.mission.id];
    if (r.win && uc && !save.cars.includes(uc)) { save.cars.push(uc); newCar = VEHICLES[uc].tag; }
    persist();
    hud.show(false);
    $('r-retry').textContent = 'REINTENTAR'; $('r-menu').textContent = 'MISIONES';
    $('r-title').textContent = r.title;
    $('r-stars').innerHTML = '★'.repeat(r.stars) + '<span>' + '★'.repeat(3 - r.stars) + '</span>';
    const lines = [];
    if (r.place) lines.push(`Lugar: <b>${r.place}º</b>`);
    lines.push(`Puntos: <b>${r.score.toLocaleString('es-MX')}</b>  (récord ${save.best[r.mission.id].toLocaleString('es-MX')})`);
    lines.push(`Derribos: <b>${r.derribos}</b>  ·  Tiempo: <b>${game.fmtTime(r.time)}</b>`);
    if (!r.win) lines.push(r.mission.type === 'race' ? 'Necesitas llegar en el top 3 para avanzar.' : '¡Inténtalo otra vez!');
    if (newCar) lines.push(`<span style="color:#ffb02a;font-size:22px">¡NUEVO CARRITO DESBLOQUEADO: ${newCar}!</span>`);
    $('r-stats').innerHTML = lines.join('<br>');
    const next = MISSIONS.find(m => m.num === r.mission.num + 1);
    $('r-next').style.display = r.win && next ? '' : 'none';
    show('results');
    game.state = 'results';
  },
};

const game = new Game(canvas, hud, ui);
window.__game = game; window.__input = input;

// ---------- Menú ----------
$('btn-play').onclick = () => { initAudio(); playMusic('menu'); openGarage(); };
$('btn-help').onclick = () => $('help').classList.toggle('hidden');
$('help-x').onclick = () => $('help').classList.add('hidden');

function openGarage() {
  show('garage');
  renderGarage();
}
function renderGarage() {
  const id = vehIds[vehIdx], d = VEHICLES[id];
  game.setShowcase(id, vehIds, save.cars);
  const bars = statBars(d);
  $('g-stats').innerHTML = `<h3>${d.tag}</h3><div class="sub">${d.weapon}</div>` +
    Object.entries(bars).map(([k, v]) => `<div class="st"><span>${k}</span><span class="pips">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i < v ? 'on' : ''}"></i>`).join('')}</span></div>`).join('') +
    `<div class="desc">${d.desc}</div>`;
  const locked = !save.cars.includes(id);
  $('g-lock').classList.toggle('hidden', !locked);
  if (locked) $('g-lock').innerHTML = `<b>🔒 BLOQUEADO</b>Gana la misión "${UNLOCK_BY[id]}"`;
  $('g-go').disabled = locked;
  game.dimShowcase(locked);
  $('g-names').innerHTML = vehIds.map((v, i) => `<div data-i="${i}" class="${i === vehIdx ? 'sel' : ''} ${save.cars.includes(v) ? '' : 'lk'}">${save.cars.includes(v) ? '' : '🔒 '}${VEHICLES[v].tag}</div>`).join('');
  $('g-names').querySelectorAll('div').forEach(el => el.onclick = () => { vehIdx = +el.dataset.i; renderGarage(); });
  if (typeof renderPanel === 'function' && panelKind) renderPanel();
}
$('g-prev').onclick = () => { vehIdx = (vehIdx + vehIds.length - 1) % vehIds.length; renderGarage(); };
$('g-next').onclick = () => { vehIdx = (vehIdx + 1) % vehIds.length; renderGarage(); };
// deslizar el dedo sobre el garaje también cambia de carrito
{ let sx = null, sy = 0;
  $('garage').addEventListener('touchstart', (e) => { if (e.target.closest('button,#g-stats')) { sx = null; return; } sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  $('garage').addEventListener('touchend', (e) => { if (sx === null) return; const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) { vehIdx = (vehIdx + (dx < 0 ? 1 : vehIds.length - 1)) % vehIds.length; renderGarage(); } }, { passive: true }); }
$('g-back').onclick = () => { panelKind = null; renderPanel(); game.hideShowcase(); show('menu'); };
// ---------- Personalizar y pintura ----------
save.custom = save.custom || {};
game.customFor = (id) => save.custom[id] || null;
const starsTotal = () => Object.values(save.stars).reduce((a, b) => a + b, 0);
let panelKind = null;
function renderPanel() {
  const P = $('g-panel'), id = vehIds[vehIdx];
  if (!panelKind) { P.classList.add('hidden'); $('g-custom').classList.remove('on'); $('g-paint').classList.remove('on'); return; }
  $('g-custom').classList.toggle('on', panelKind === 'custom'); $('g-paint').classList.toggle('on', panelKind === 'paint');
  P.classList.remove('hidden');
  if (!save.cars.includes(id)) { P.innerHTML = '<h3>BLOQUEADO</h3><p>Primero gana este carrito.</p>'; return; }
  const c = Object.assign({}, CUSTOM_DEFAULT, save.custom[id] || {}), st = starsTotal();
  const chip = (key, i, o, inner) => { const lk = o.stars > st; return `<button class="cz ${c[key] === i ? 'sel' : ''} ${lk ? 'lk' : ''}" data-k="${key}" data-v="${i}" ${lk ? 'disabled' : ''} title="${o.name}">${inner}${lk ? `<i>🔒${o.stars}★</i>` : ''}</button>`; };
  let h = '';
  if (panelKind === 'paint') {
    h = `<h3>PINTURA</h3><div class="sw">` + PAINTS.map((o, i) => chip('paint', i, o, `<span style="background:${o.hex || 'linear-gradient(135deg,#999,#eee 50%,#777)'}"></span><b>${o.name}</b>`)).join('') + '</div>';
  } else {
    h = `<h3>PERSONALIZAR</h3><div class="lbl">CALCOMANÍA (COFRE)</div><div class="rw">` + DECALS.map((o, i) => chip('decal', i, o, `<b>${o.name}</b>`)).join('') + '</div>' +
      `<div class="lbl">NÚMERO (LADOS)</div><div class="num"><button class="cz" data-n="-1">−</button><b>${c.num ? c.num : 'SIN'}</b><button class="cz" data-n="1">+</button></div>` +
      `<div class="lbl">DESGASTE</div><div class="rw">` + WEAR.map((o, i) => chip('wear', i, o, `<b>${o.name}</b>`)).join('') + '</div>';
  }
  h += `<div class="foot">Tienes ${st}★ · gana estrellas para desbloquear más</div>`;
  P.innerHTML = h;
  const set = (k, v) => { save.custom[id] = Object.assign({}, c, { [k]: v }); persist(); renderGarage(); };
  P.querySelectorAll('[data-k]').forEach(b => b.onclick = () => set(b.dataset.k, +b.dataset.v));
  P.querySelectorAll('[data-n]').forEach(b => b.onclick = () => set('num', (c.num + +b.dataset.n + 100) % 100));
}
$('g-custom').onclick = () => { panelKind = panelKind === 'custom' ? null : 'custom'; renderPanel(); };
$('g-paint').onclick = () => { panelKind = panelKind === 'paint' ? null : 'paint'; renderPanel(); };
$('g-go').onclick = () => { if (!save.cars.includes(vehIds[vehIdx])) return; save.veh = vehIds[vehIdx]; persist(); openMissions(); };

function openMissions() {
  show('missions');
  const cards = MISSIONS.map(m => {
    const locked = m.num > save.unlocked;
    const st = save.stars[m.id] || 0;
    return `<div class="mcard ${locked ? 'locked' : ''}" data-id="${m.id}"><div class="n">MISIÓN ${m.num}${locked ? ' · BLOQUEADA' : ''}</div><h3>${m.name}</h3><p>${m.desc}</p><div class="stars">${'★'.repeat(st)}<span>${'★'.repeat(3 - st)}</span></div></div>`;
  }).concat(COMING.map(c => `<div class="mcard locked"><div class="n">PRÓXIMAMENTE</div><h3>${c.name}</h3><p>${c.desc}</p></div>`));
  $('m-list').innerHTML = cards.join('');
  $('m-list').querySelectorAll('.mcard[data-id]').forEach(el => {
    if (el.classList.contains('locked')) return;
    el.onclick = () => briefMission(el.dataset.id);
  });
}
$('m-back').onclick = openGarage;

function briefMission(id) {
  current = id;
  const m = MISSIONS.find(x => x.id === id);
  $('b-num').textContent = `MISIÓN ${m.num} · ${VEHICLES[vehIds[vehIdx]].tag}`;
  $('b-name').textContent = m.name;
  $('b-desc').textContent = m.desc;
  $('b-tips').innerHTML = m.tips.map(t => `<li>${t}</li>`).join('');
  $('b-ctrl').innerHTML = input.touch
    ? '<b>Celular:</b> acelera solo · desliza en la mitad izquierda para girar · FUEGO (mantén para ráfaga, la mira se pega al rival) · FRENO/REVERSA · TURBO · USAR suelta tu objeto' + (m.type === 'assault' ? '<br><b>A pie:</b> joystick izquierdo, arrastra a la derecha para apuntar, FUEGO, MIRA, RECARGAR, SALTAR y AGACHAR' : '')
    : '<b>Compu:</b> W A S D o flechas · ESPACIO dispara (apunta solo) · SHIFT turbo · E usa tu objeto (cohete, canicas, pegamento, ratonera) · R reaparecer · ESC pausa' + (m.type === 'assault' ? '<br><b>A pie:</b> W A S D moverte · mouse apuntar (clic para fijar el mouse) · clic disparar · R recargar · SHIFT correr' : '');
  show('brief');
}
$('b-back').onclick = openMissions;
$('b-go').onclick = () => startMission(current);

window.__kitchenReady = game.kitchenReady;
async function startMission(id) {
  current = id;
  const M = MISSIONS.find(m => m.id === id), env = (M && M.env) || 'kitchen';
  const E = game.envs[env];
  if (!E || E.loading || !game._ok?.[env]) {
    $('b-go').textContent = env === 'kitchen' ? 'CARGANDO COCINA…' : 'CARGANDO NIVEL…';
    await game.prepareEnv(env); (game._ok ||= {})[env] = true; $('b-go').textContent = '¡ARRANCAR!';
  }
  game.useEnv(env);
  screens.forEach(s => $(s).classList.add('hidden'));
  game.start(id, vehIds[vehIdx]);
}
$('r-retry').onclick = () => { if (net.code) { game.clear(); openOnline(); return; } startMission(current); };
$('r-next').onclick = () => { const m = MISSIONS.find(x => x.id === current); const n = MISSIONS.find(x => x.num === m.num + 1); if (n) briefMission(n.id); };
$('r-menu').onclick = () => { game.clear(); if (net.code) { net.leave(); show('menu'); return; } openMissions(); };
$('p-resume').onclick = () => ui.togglePause();
$('p-restart').onclick = () => { $('pause').classList.add('hidden'); startMission(current); };
$('p-quit').onclick = () => { $('pause').classList.add('hidden'); game.clear(); if (net.code) { openOnline(); return; } openMissions(); };

// ---------- En línea ----------
const net = new Net(); window.__net = net;
game.net = net;
function openOnline() {
  show('online');
  $('o-name').value = save.name || '';
  $('o-car').textContent = VEHICLES[save.veh].tag;
  $('o-msg').textContent = '';
  const inRoom = !!net.code;
  $('o-start').classList.toggle('hidden', inRoom);
  $('o-lobby').classList.toggle('hidden', !inRoom);
  if (inRoom) renderLobby(net.players);
}
function renderLobby(players) {
  $('o-codeshow').textContent = net.code || '';
  $('o-players').innerHTML = players.map((p, i) => `<div>${i === 0 ? '👑 ' : ''}${esc(p.name)}<span>${esc((VEHICLES[p.car] || VEHICLES.jeep).tag)}</span></div>`).join('');
  $('o-go').style.display = net.host ? '' : 'none'; $('o-gofoot').style.display = net.host ? '' : 'none';
  $('o-go').disabled = players.length < 2;
  $('o-wait').textContent = net.host ? (players.length < 2 ? 'Esperando a que alguien entre con el código…' : '') : 'Esperando a que el anfitrión arranque la partida…';
}
const esc = (t) => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const myName = () => { const n = ($('o-name').value || 'Jugador').trim().slice(0, 14).toUpperCase(); save.name = n; persist(); return n; };
$('btn-online').onclick = () => { initAudio(); openOnline(); };
$('o-create').onclick = async () => {
  $('o-msg').textContent = 'Creando sala…';
  try { await net.create(myName(), save.veh); openOnline(); }
  catch (e) { $('o-msg').textContent = onlineError(e); net.leave(); }
};
$('o-join').onclick = async () => {
  const code = $('o-code').value.trim();
  if (code.length < 4) { $('o-msg').textContent = 'Escribe el código de 4 letras.'; return; }
  $('o-msg').textContent = 'Conectando…';
  try { await net.join(code, myName(), save.veh); openOnline(); }
  catch (e) { $('o-msg').textContent = onlineError(e); net.leave(); }
};
function onlineError(e) {
  const m = String(e && (e.message || e.type) || e);
  if (/server|network|socket|websocket/i.test(m) || location.hostname.endsWith('claude.ai') || location.hostname.includes('claudeusercontent')) return 'No se pudo conectar. El modo en línea funciona en tu link de Vercel, no dentro de Claude.';
  return m;
}
$('o-go').onclick = () => {
  if (!net.host || net.players.length < 2) return;
  const order = net.players.map(p => p.id);
  net.send({ t: 'start', order });
  game.kitchenReady.then(() => { game.useEnv('kitchen'); game.start(onlineMission(order), save.veh); });
};
$('o-gofoot').onclick = () => {
  if (!net.host || net.players.length < 2) return;
  const order = net.players.map(p => p.id);
  net.send({ t: 'start', order, mode: 'foot' });
  game.kitchenReady.then(() => { game.useEnv('kitchen'); game.start(onlineFootMission(order), save.veh); });
};
$('o-back').onclick = () => { net.leave(); show('menu'); };
net.on('lobby', (players) => { if (!$('online').classList.contains('hidden')) renderLobby(players); });
net.on('start', (d) => { game.kitchenReady.then(() => { game.useEnv('kitchen'); game.start(d.mode === 'foot' ? onlineFootMission(d.order) : onlineMission(d.order), save.veh); }); });
net.on('full', () => { $('o-msg').textContent = 'Esa sala ya está llena (4 jugadores).'; net.leave(); openOnline(); });
net.on('closed', () => { game.clear(); net.leave(); show('online'); openOnline(); $('o-msg').textContent = 'Se cayó la conexión con el anfitrión.'; });
for (const t of ['st', 'fire', 'drop', 'knock', 'fin', 'left', 'fp', 'fshot', 'fhit', 'fdie']) net.on(t, (d) => game.netReceive({ ...d, t }));
function showOnlineResults(r) {
  hud.show(false);
  $('r-title').textContent = r.title;
  $('r-stars').innerHTML = '★'.repeat(r.stars) + '<span>' + '★'.repeat(3 - r.stars) + '</span>';
  if (r.mission.type === 'fps') {
    const rk = (game.footRank || []).map((id, i) => `${i + 1}º ${esc(id === net.id ? (save.name || 'TÚ') : ((game.remotes.get(id) || {}).name || '?'))} (${game.kills[id] || 0} bajas)`);
    $('r-stats').innerHTML = `${rk.join(' · ')}<br>Puntos: <b>${r.score.toLocaleString('es-MX')}</b>`;
  } else {
  const order = game.finishOrder.map((v, i) => `${i + 1}º ${esc(v.isPlayer ? (save.name || 'TÚ') : v.name)}`);
  $('r-stats').innerHTML = `Llegadas: ${order.join(' · ')}<br>Puntos: <b>${r.score.toLocaleString('es-MX')}</b> · Tiempo: <b>${game.fmtTime(r.time)}</b>`;
  }
  $('r-next').style.display = 'none';
  $('r-retry').textContent = 'VOLVER A LA SALA';
  $('r-menu').textContent = 'SALIR';
  show('results'); game.state = 'results';
}

// ---------- Configuración ----------
let setBack = 'menu';
function renderSettings() {
  $('s-list').innerHTML = OPTIONS.map(o => `<div class="srow"><div><div class="l">${o.label}</div><div class="h">${o.help}</div></div>` +
    (o.vals ? `<div class="seg">${o.vals.map((v, i) => `<button data-k="${o.k}" data-v="${i}" class="${settings[o.k] === i ? 'on' : ''}">${v}</button>`).join('')}</div>`
      : `<input type="range" min="${o.range[0]}" max="${o.range[1]}" value="${settings[o.k]}" data-k="${o.k}">`) + '</div>').join('');
  $('s-list').querySelectorAll('button').forEach(b => b.onclick = () => { settings[b.dataset.k] = +b.dataset.v; if (b.dataset.k === 'steerMode' && +b.dataset.v === 1) askTilt().catch(() => {}); applySettings(); renderSettings(); });
  $('s-list').querySelectorAll('input').forEach(i => i.oninput = () => { settings[i.dataset.k] = +i.value; applySettings(); });
}
function applySettings() { document.body.classList.toggle('manualgas', settings.throttle === 1); document.body.classList.toggle('tiltsteer', settings.steerMode === 1); saveSettings(); setMaster(settings.vol * 0.065); setMusicVol((settings.music ?? 6) * 0.1); game.applySettings(); }
function openSettings(from) { setBack = from; renderSettings(); if (from === 'pause') $('pause').classList.add('hidden'); $('settings').classList.remove('hidden'); if (from === 'menu') $('menu').classList.add('hidden'); }
$('btn-set').onclick = () => openSettings('menu');
$('p-set').onclick = () => openSettings('pause');
$('s-ok').onclick = () => { $('settings').classList.add('hidden'); $(setBack).classList.remove('hidden'); };
$('s-reset').onclick = () => { Object.assign(settings, DEFAULTS); applySettings(); renderSettings(); };
applySettings();

// Detectar táctil para mostrar botones
const markTouch = () => { input.touch = true; document.body.classList.add('touch'); };
addEventListener('touchstart', markTouch, { once: true, passive: true });
if (matchMedia('(pointer: coarse)').matches) markTouch();
// En compu: clic para apuntar en primera persona
canvas.addEventListener('click', () => { if (game.fpsOn && game.state === 'playing' && !input.touch) try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch {} });
addEventListener('blur', () => { if (game.state === 'playing' || game.state === 'countdown') ui.togglePause(); });

// Si la página se recargó a media partida (el celular se quedó sin memoria), bajar gráficos y avisar
try {
  if (sessionStorage.getItem('rayones-run')) {
    sessionStorage.removeItem('rayones-run');
    let txt = 'La partida se cerró por falta de memoria del celular.';
    if (settings.quality === 1) { settings.quality = 0; applySettings(); txt += ' Bajé los gráficos a "bajo" para que no vuelva a pasar (lo cambias en Configuración).'; }
    const n = document.createElement('div'); n.id = 'crashnote'; n.textContent = txt;
    n.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);max-width:80vw;z-index:99;background:rgba(20,20,24,.92);color:#fff;padding:10px 16px;border-radius:10px;font:600 14px sans-serif;text-align:center;border:2px solid #ffb02a';
    document.body.appendChild(n); n.onclick = () => n.remove(); setTimeout(() => n.remove(), 9000);
  }
} catch {}

// iPhone: que jalar hacia abajo (recargar) o deslizar desde la orilla (atrás) no te saquen de la partida
const inGame = () => ['playing', 'countdown', 'dismount', 'intro', 'paused', 'finished'].includes(game.state);
document.addEventListener('touchmove', (e) => { if (inGame() && !e.target.closest('.screen')) e.preventDefault(); }, { passive: false });
history.pushState({ rayones: 1 }, '');
addEventListener('popstate', () => { history.pushState({ rayones: 1 }, ''); if (game.state === 'playing' || game.state === 'countdown') ui.togglePause(); });

show('menu');
let last = performance.now();
function loop(now) {
  const raw = (now - last) / 1000;
  const dt = Math.min(0.05, raw); last = now;
  game.perf(raw);
  game.update(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ---------- Modelos 3D detallados ----------
import { loadSkins } from './models.js';
window.__skinsReady = loadSkins({
  jeep: { url: 'models/jeep.glb', len: 1.95, rotY: Math.PI / 2 },
  hotrod: { url: 'models/hotrod.glb', len: 2.15, rotY: Math.PI / 2 },
  tank: { url: 'models/tank.glb', len: 2.0, rotY: Math.PI / 2 },
  windup: { url: 'models/windup.glb', len: 1.95, rotY: 0 },
}).then(() => {
  if (!$('garage').classList.contains('hidden')) renderGarage();
});
