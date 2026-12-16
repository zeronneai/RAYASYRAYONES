// Sonido: archivos reales en assets/sfx y assets/music; si un archivo no está, usa el sonido sintetizado
let vol = 0.45, mvol = 0.5, ctx = null, master, sfxBus, musicBus, noiseBuf, eng, engGain, engFilter, vac, vacGain;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const out = ctx.createGain(); out.gain.value = vol; out.connect(ctx.destination); master = out;
  sfxBus = ctx.createGain(); sfxBus.connect(out); musicBus = ctx.createGain(); musicBus.gain.value = mvol; musicBus.connect(out);
  loadSamples();
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  eng = ctx.createOscillator(); eng.type = 'sawtooth';
  const eng2 = ctx.createOscillator(); eng2.type = 'square';
  engFilter = ctx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 700;
  engGain = ctx.createGain(); engGain.gain.value = 0;
  eng.connect(engFilter); eng2.connect(engFilter); engFilter.connect(engGain); engGain.connect(sfxBus);
  eng.start(); eng2.start(); eng2.detune.value = -1200; eng._b = eng2;
  vac = ctx.createBufferSource(); vac.buffer = noiseBuf; vac.loop = true;
  const vf = ctx.createBiquadFilter(); vf.type = 'bandpass'; vf.frequency.value = 900; vf.Q.value = 0.7;
  vacGain = ctx.createGain(); vacGain.gain.value = 0;
  vac.connect(vf); vf.connect(vacGain); vacGain.connect(sfxBus); vac.start();
}

export function setEngine(n, on) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const f = 50 + n * 150;
  eng.frequency.setTargetAtTime(f, t, 0.05); eng._b.frequency.setTargetAtTime(f, t, 0.05);
  engFilter.frequency.setTargetAtTime(400 + n * 1400, t, 0.05);
  const L = loopSrc[engKind];
  if (L) {
    engGain.gain.setTargetAtTime(0, t, 0.08);
    for (const k of ['engine', 'tank']) if (loopGain[k]) loopGain[k].gain.setTargetAtTime(k === engKind && on ? 0.25 + n * 0.35 : 0, t, 0.08);
    L.playbackRate.setTargetAtTime(0.7 + n * 0.9, t, 0.06);
    return;
  }
  engGain.gain.setTargetAtTime(on ? 0.05 + n * 0.05 : 0, t, 0.08);
}
export function setVacuum(level) {
  if (!ctx) return;
  const lv = Math.max(0, Math.min(0.5, level));
  if (loopGain.vacuum) { loopGain.vacuum.gain.setTargetAtTime(lv * 2.2, ctx.currentTime, 0.1); vacGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1); return; }
  vacGain.gain.setTargetAtTime(lv, ctx.currentTime, 0.1);
}
export function setMaster(v) { vol = v; if (master) master.gain.value = v; }
export function setMusicVol(v) { mvol = v; if (musicBus) musicBus.gain.setTargetAtTime(v, ctx.currentTime, 0.1); }

// ---------- Archivos de sonido ----------
const BASE = (import.meta.env.BASE_URL || './') + 'assets/';
// nombre del efecto -> archivo(s) en assets/sfx (varios = variaciones al azar)
const SFX_FILES = {
  shot: ['shot1'], cannon: ['cannon'], rocket: ['rocket'], boom: ['boom1'], hit: ['hit1', 'hit2'], hurt: ['hurt'], land: ['land'],
  snap: ['snap'], band: ['band'], pickup: ['pickup'], turbo: ['turbo'], reload: ['reload'], derribo: ['derribo'],
  rifle: ['rifle1'], casing: ['casing'], step: ['step1'], meow: ['meow'], hiss: ['hiss'], pounce: ['pounce'],
};
const VOL = { step: 0.3, casing: 0.35, shot: 0.5, hit: 0.55, rifle: 0.65, band: 0.6, land: 0.55, pickup: 0.6, reload: 0.6, hurt: 0.7, turbo: 0.6, derribo: 0.8 };
const LOOPS = { engine: 'engine', tank: 'tank', vacuum: 'vacuum' };
export const buf = {};
let loopSrc = {}, loopGain = {};
async function loadOne(key, url) {
  try { const r = await fetch(url); if (!r.ok) return; const a = await r.arrayBuffer(); buf[key] = await new Promise((ok, no) => ctx.decodeAudioData(a, ok, no)); } catch {}
}
function loadSamples() {
  const all = [];
  for (const k in SFX_FILES) for (const f of SFX_FILES[k]) all.push(loadOne(f, BASE + 'sfx/' + f + '.mp3'));
  for (const k in LOOPS) all.push(loadOne('loop_' + k, BASE + 'sfx/' + LOOPS[k] + '.mp3').then(() => startLoop(k)));
  return Promise.all(all);
}
function startLoop(k) {
  const b = buf['loop_' + k]; if (!b || loopSrc[k]) return;
  const s = ctx.createBufferSource(); s.buffer = b; s.loop = true;
  const g = ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(sfxBus); s.start();
  loopSrc[k] = s; loopGain[k] = g;
}
function play(name, volume = 1, rate = 1) {
  const list = SFX_FILES[name] || [name];
  const ok = list.filter(f => buf[f]); if (!ok.length) return false;
  const s = ctx.createBufferSource(); s.buffer = buf[ok[(Math.random() * ok.length) | 0]];
  s.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
  const g = ctx.createGain(); g.gain.value = volume; s.connect(g); g.connect(sfxBus); s.start();
  return true;
}
let engKind = 'engine';
export function setEngineKind(k) { engKind = LOOPS[k] ? k : 'engine'; }

// ---------- Música por nivel ----------
let music = null, musicId = null;
const musicBuf = {};
export async function playMusic(id) {
  if (!ctx || id === musicId) return; musicId = id;
  const t = ctx.currentTime;
  if (music) { const m = music; m.g.gain.setTargetAtTime(0, t, 0.4); setTimeout(() => { try { m.s.stop(); } catch {} }, 2500); music = null; }
  if (!id) return;
  if (!musicBuf[id]) { await loadOne('m_' + id, BASE + 'music/' + id + '.mp3'); musicBuf[id] = buf['m_' + id] || null; }
  const b = musicBuf[id]; if (!b || musicId !== id) return;
  const s = ctx.createBufferSource(); s.buffer = b; s.loop = true;
  const g = ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(musicBus); s.start();
  g.gain.setTargetAtTime(1, ctx.currentTime, 0.6);
  music = { s, g };
}

function noise(dur, freq, type = 'lowpass', vol = 0.4, q = 1) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); const t = ctx.currentTime;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function tone(f0, f1, dur, type = 'square', vol = 0.15, delay = 0) {
  const o = ctx.createOscillator(); o.type = type;
  const g = ctx.createGain(); const t = ctx.currentTime + delay;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur + 0.05);
}

let lastShot = 0;
export function sfx(type) {
  if (!ctx) return;
  const now = ctx.currentTime;
  if (type === 'shot' && now - lastShot < 0.05) return;
  if (play(type, VOL[type] ?? 0.8)) { if (type === 'shot') lastShot = now; return; }
  switch (type) {
    case 'shot': if (now - lastShot < 0.05) return; lastShot = now; noise(0.06, 2500, 'bandpass', 0.35, 0.8); tone(400, 120, 0.05, 'square', 0.06); break;
    case 'cannon': noise(0.5, 500, 'lowpass', 0.8); tone(120, 40, 0.35, 'sine', 0.5); break;
    case 'rocket': noise(0.6, 1200, 'bandpass', 0.4, 0.5); tone(200, 800, 0.4, 'sawtooth', 0.08); break;
    case 'boom': noise(0.9, 380, 'lowpass', 0.9); tone(90, 30, 0.6, 'sine', 0.6); break;
    case 'hit': tone(260, 90, 0.12, 'square', 0.12); noise(0.08, 1800, 'bandpass', 0.2); break;
    case 'hurt': tone(140, 60, 0.25, 'sawtooth', 0.2); noise(0.15, 800, 'lowpass', 0.4); break;
    case 'bump': tone(90, 50, 0.12, 'sine', 0.35); break;
    case 'land': noise(0.2, 300, 'lowpass', 0.6); tone(70, 35, 0.2, 'sine', 0.4); break;
    case 'snap': noise(0.12, 3000, 'highpass', 0.6); tone(900, 200, 0.08, 'square', 0.2); break;
    case 'band': tone(500, 1400, 0.12, 'triangle', 0.12); break;
    case 'laser': tone(1500, 2200, 0.12, 'sine', 0.05); break;
    case 'pickup': [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.12, 'square', 0.08, i * 0.06)); break;
    case 'gate': [784, 1175].forEach((f, i) => tone(f, f, 0.16, 'triangle', 0.15, i * 0.08)); break;
    case 'count': tone(440, 440, 0.2, 'square', 0.15); break;
    case 'go': tone(880, 880, 0.5, 'square', 0.18); break;
    case 'turbo': noise(0.5, 1500, 'bandpass', 0.3, 0.6); break;
    case 'win': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f, 0.25, 'square', 0.1, i * 0.12)); break;
    case 'lose': [400, 300, 200, 120].forEach((f, i) => tone(f, f * 0.95, 0.3, 'sawtooth', 0.12, i * 0.18)); break;
    case 'jump': tone(220, 420, 0.12, 'triangle', 0.08); break;
    case 'reload': tone(300, 300, 0.05, 'square', 0.1); tone(500, 500, 0.05, 'square', 0.1, 0.15); break;
    case 'derribo': [660, 990].forEach((f, i) => tone(f, f, 0.12, 'square', 0.1, i * 0.07)); break;
  }
}
