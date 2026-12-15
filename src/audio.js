// Sonido sintetizado con WebAudio (sin archivos)
let vol = 0.45, ctx = null, master, noiseBuf, eng, engGain, engFilter, vac, vacGain;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = ctx.createGain(); master.gain.value = vol; master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  eng = ctx.createOscillator(); eng.type = 'sawtooth';
  const eng2 = ctx.createOscillator(); eng2.type = 'square';
  engFilter = ctx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 700;
  engGain = ctx.createGain(); engGain.gain.value = 0;
  eng.connect(engFilter); eng2.connect(engFilter); engFilter.connect(engGain); engGain.connect(master);
  eng.start(); eng2.start(); eng2.detune.value = -1200; eng._b = eng2;
  vac = ctx.createBufferSource(); vac.buffer = noiseBuf; vac.loop = true;
  const vf = ctx.createBiquadFilter(); vf.type = 'bandpass'; vf.frequency.value = 900; vf.Q.value = 0.7;
  vacGain = ctx.createGain(); vacGain.gain.value = 0;
  vac.connect(vf); vf.connect(vacGain); vacGain.connect(master); vac.start();
}

export function setEngine(n, on) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const f = 50 + n * 150;
  eng.frequency.setTargetAtTime(f, t, 0.05); eng._b.frequency.setTargetAtTime(f, t, 0.05);
  engFilter.frequency.setTargetAtTime(400 + n * 1400, t, 0.05);
  engGain.gain.setTargetAtTime(on ? 0.05 + n * 0.05 : 0, t, 0.08);
}
export function setVacuum(level) {
  if (!ctx) return;
  vacGain.gain.setTargetAtTime(Math.max(0, Math.min(0.5, level)), ctx.currentTime, 0.1);
}
export function setMaster(v) { vol = v; if (master) master.gain.value = v; }

function noise(dur, freq, type = 'lowpass', vol = 0.4, q = 1) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); const t = ctx.currentTime;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function tone(f0, f1, dur, type = 'square', vol = 0.15, delay = 0) {
  const o = ctx.createOscillator(); o.type = type;
  const g = ctx.createGain(); const t = ctx.currentTime + delay;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}

let lastShot = 0;
export function sfx(type) {
  if (!ctx) return;
  const now = ctx.currentTime;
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
