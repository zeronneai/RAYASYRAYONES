import { Game } from './game.js';
import { HUD } from './hud.js';
import { setupInput, input } from './input.js';
import { initAudio, setEngine, setVacuum } from './audio.js';
import { VEHICLES, statBars } from './vehicle.js';
import { MISSIONS, COMING } from './missions.js';

const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'rayones-save-v1';
const save = Object.assign({ unlocked: 1, stars: {}, best: {}, veh: 'jeep' }, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'));
const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));

const canvas = $('c');
setupInput(canvas);
const hud = new HUD();
const vehIds = Object.keys(VEHICLES);
let vehIdx = Math.max(0, vehIds.indexOf(save.veh));
let current = null;

const screens = ['menu', 'garage', 'missions', 'results', 'pause', 'brief'];
function show(name) {
  screens.forEach(s => $(s).classList.toggle('hidden', s !== name));
  if (['menu', 'garage', 'missions'].includes(name)) { game.state = name; hud.show(false); hud.mode('menu'); }
}

const ui = {
  togglePause() {
    if (game.state === 'paused') { game.state = game._prevState; $('pause').classList.add('hidden'); if (game.fpsOn && !input.touch) try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch {} }
    else { game._prevState = game.state; game.state = 'paused'; $('pause').classList.remove('hidden'); setEngine(0, false); setVacuum(0); if (document.pointerLockElement) document.exitPointerLock(); }
  },
  showResults(r) {
    const prev = save.stars[r.mission.id] || 0;
    if (r.stars > prev) save.stars[r.mission.id] = r.stars;
    save.best[r.mission.id] = Math.max(save.best[r.mission.id] || 0, r.score);
    if (r.win && save.unlocked < r.mission.num + 1) save.unlocked = Math.min(MISSIONS.length, r.mission.num + 1);
    persist();
    hud.show(false);
    $('r-title').textContent = r.title;
    $('r-stars').innerHTML = '★'.repeat(r.stars) + '<span>' + '★'.repeat(3 - r.stars) + '</span>';
    const lines = [];
    if (r.place) lines.push(`Lugar: <b>${r.place}º</b>`);
    lines.push(`Puntos: <b>${r.score.toLocaleString('es-MX')}</b>  (récord ${save.best[r.mission.id].toLocaleString('es-MX')})`);
    lines.push(`Derribos: <b>${r.derribos}</b>  ·  Tiempo: <b>${game.fmtTime(r.time)}</b>`);
    if (!r.win) lines.push(r.mission.type === 'race' ? 'Necesitas llegar en el top 3 para avanzar.' : '¡Inténtalo otra vez!');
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
$('btn-play').onclick = () => { initAudio(); openGarage(); };
$('btn-help').onclick = () => $('help').classList.toggle('hidden');

function openGarage() {
  show('garage');
  renderGarage();
}
function renderGarage() {
  const id = vehIds[vehIdx], d = VEHICLES[id];
  game.setShowcase(id);
  const bars = statBars(d);
  $('g-stats').innerHTML = `<h3>${d.tag}</h3><div class="sub">${d.weapon}</div>` +
    Object.entries(bars).map(([k, v]) => `<div class="st"><span>${k}</span><span class="pips">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i < v ? 'on' : ''}"></i>`).join('')}</span></div>`).join('') +
    `<div class="desc">${d.desc}</div>`;
  $('g-names').innerHTML = vehIds.map((v, i) => `<div data-i="${i}" class="${i === vehIdx ? 'sel' : ''}">${VEHICLES[v].tag}</div>`).join('');
  $('g-names').querySelectorAll('div').forEach(el => el.onclick = () => { vehIdx = +el.dataset.i; renderGarage(); });
}
$('g-prev').onclick = () => { vehIdx = (vehIdx + vehIds.length - 1) % vehIds.length; renderGarage(); };
$('g-next').onclick = () => { vehIdx = (vehIdx + 1) % vehIds.length; renderGarage(); };
$('g-back').onclick = () => { game.hideShowcase(); show('menu'); };
$('g-go').onclick = () => { save.veh = vehIds[vehIdx]; persist(); openMissions(); };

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
    ? '<b>Celular:</b> ◀ ▶ para girar · ACEL / FRENO · FUEGO apunta solo · TURBO · 🚀 cohete' + (m.type === 'assault' ? '<br><b>A pie:</b> joystick izquierdo para moverte, arrastra a la derecha para apuntar, FUEGO y RECARGAR' : '')
    : '<b>Compu:</b> W A S D o flechas · ESPACIO dispara (apunta solo) · SHIFT turbo · E cohete · R reaparecer · ESC pausa' + (m.type === 'assault' ? '<br><b>A pie:</b> W A S D moverte · mouse apuntar (clic para fijar el mouse) · clic disparar · R recargar · SHIFT correr' : '');
  show('brief');
}
$('b-back').onclick = openMissions;
$('b-go').onclick = () => startMission(current);

function startMission(id) {
  current = id;
  screens.forEach(s => $(s).classList.add('hidden'));
  game.start(id, vehIds[vehIdx]);
}
$('r-retry').onclick = () => startMission(current);
$('r-next').onclick = () => { const m = MISSIONS.find(x => x.id === current); const n = MISSIONS.find(x => x.num === m.num + 1); if (n) briefMission(n.id); };
$('r-menu').onclick = () => { game.clear(); openMissions(); };
$('p-resume').onclick = () => ui.togglePause();
$('p-restart').onclick = () => { $('pause').classList.add('hidden'); startMission(current); };
$('p-quit').onclick = () => { $('pause').classList.add('hidden'); game.clear(); openMissions(); };

// Detectar táctil para mostrar botones
const markTouch = () => { input.touch = true; document.body.classList.add('touch'); };
addEventListener('touchstart', markTouch, { once: true, passive: true });
if (matchMedia('(pointer: coarse)').matches) markTouch();
// En compu: clic para apuntar en primera persona
canvas.addEventListener('click', () => { if (game.fpsOn && game.state === 'playing' && !input.touch) try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch {} });
addEventListener('blur', () => { if (game.state === 'playing' || game.state === 'countdown') ui.togglePause(); });

show('menu');
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  game.update(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
