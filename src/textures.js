import * as THREE from 'three';

// Texturas procedurales (canvas): nada de archivos externos.
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
const rnd = (a, b) => a + Math.random() * (b - a);

export function toTex(c, rx = 1, ry = rx) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  return t;
}

function grime(g, w, h, n, alpha) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '40,30,20' : '255,250,235'},${Math.random() * alpha})`;
    const s = rnd(1, 3);
    g.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}

// Piso de cocina: losetas cremas con junta y manchas
export function floorTex() {
  const [c, g] = canvas(512, 512);
  const cols = ['#d8ccb2', '#cbbd9f', '#d2c4a8', '#c4b597'];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = cols[(x + y * 3) % cols.length];
    g.fillRect(x * 128, y * 128, 128, 128);
    const gr = g.createLinearGradient(x * 128, y * 128, x * 128 + 128, y * 128 + 128);
    gr.addColorStop(0, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(0,0,0,0.06)');
    g.fillStyle = gr; g.fillRect(x * 128, y * 128, 128, 128);
  }
  grime(g, 512, 512, 5000, 0.08);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = `rgba(90,60,30,${rnd(0.02, 0.06)})`;
    g.beginPath(); g.arc(rnd(0, 512), rnd(0, 512), rnd(8, 40), 0, 7); g.fill();
  }
  g.strokeStyle = '#8c7f6a'; g.lineWidth = 4;
  for (let i = 0; i <= 4; i++) {
    g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke();
  }
  // rayones de llantas
  g.strokeStyle = 'rgba(40,35,30,0.10)'; g.lineWidth = 2;
  for (let i = 0; i < 30; i++) {
    g.beginPath(); const x = rnd(0, 512), y = rnd(0, 512);
    g.moveTo(x, y); g.quadraticCurveTo(x + rnd(-80, 80), y + rnd(-80, 80), x + rnd(-120, 120), y + rnd(-120, 120)); g.stroke();
  }
  return c;
}

// Pintura rayada y gastada para los juguetes
const scratchCache = new Map();
export function scratchedTex(hex) {
  if (scratchCache.has(hex)) return scratchCache.get(hex);
  const [c, g] = canvas(256, 256);
  g.fillStyle = hex; g.fillRect(0, 0, 256, 256);
  grime(g, 256, 256, 2500, 0.12);
  // pintura saltada (metal o plástico debajo)
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(190,185,170,${rnd(0.35, 0.75)})`;
    g.beginPath();
    const x = rnd(0, 256), y = rnd(0, 256);
    g.ellipse(x, y, rnd(1, 6), rnd(1, 3), rnd(0, 3), 0, 7); g.fill();
  }
  // rayones finos
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = `rgba(235,230,215,${rnd(0.15, 0.5)})`;
    g.lineWidth = rnd(0.5, 1.4);
    g.beginPath(); const x = rnd(0, 256), y = rnd(0, 256), a = rnd(0, 6.28), l = rnd(6, 40);
    g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  // mugre en bordes
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(30,20,10,0.35)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = toTex(c);
  scratchCache.set(hex, t);
  return t;
}

export function woodTex(base = '#8a5a32') {
  const [c, g] = canvas(256, 256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(${Math.random() < 0.5 ? '50,25,10' : '200,150,100'},${rnd(0.05, 0.2)})`;
    g.lineWidth = rnd(0.5, 3);
    g.beginPath(); const y = rnd(0, 256);
    g.moveTo(0, y);
    for (let x = 0; x <= 256; x += 32) g.lineTo(x, y + Math.sin(x * 0.03 + i) * rnd(1, 5));
    g.stroke();
  }
  grime(g, 256, 256, 800, 0.1);
  return c;
}

export function cabinetTex() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#e8e0cf'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#b9ad95'; g.lineWidth = 6; g.strokeRect(14, 14, 228, 228);
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2; g.strokeRect(28, 28, 200, 200);
  g.fillStyle = '#7a7266'; g.fillRect(118, 34, 20, 6);
  grime(g, 256, 256, 1200, 0.07);
  return c;
}

export function cardboardTex() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#b48b58'; g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 6) {
    g.fillStyle = 'rgba(80,50,20,0.10)'; g.fillRect(x, 0, 2, 256);
  }
  g.strokeStyle = 'rgba(60,40,20,0.5)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
  g.fillStyle = 'rgba(30,20,10,0.35)'; g.font = 'bold 26px sans-serif';
  g.fillText('FRÁGIL ▲▲', 40, 80);
  grime(g, 256, 256, 1500, 0.12);
  return c;
}

export function rugTex() {
  const [c, g] = canvas(256, 512);
  g.fillStyle = '#7a2b2b'; g.fillRect(0, 0, 256, 512);
  const cols = ['#c9a04a', '#2d4a6e', '#e4d5b0', '#5e1f1f'];
  for (let y = 20; y < 500; y += 40) {
    g.fillStyle = cols[(y / 40 | 0) % cols.length];
    g.fillRect(20, y, 216, 14);
    for (let x = 30; x < 230; x += 30) {
      g.fillStyle = cols[((y / 40 | 0) + 1) % cols.length];
      g.beginPath(); g.moveTo(x, y + 20); g.lineTo(x + 10, y + 30); g.lineTo(x, y + 40); g.lineTo(x - 10, y + 30); g.fill();
    }
  }
  g.strokeStyle = '#e4d5b0'; g.lineWidth = 8; g.strokeRect(8, 8, 240, 496);
  for (let i = 0; i < 6000; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.15})`;
    g.fillRect(Math.random() * 256, Math.random() * 512, 1, 2);
  }
  return c;
}

export function labelTex(bg, fg, text, sub) {
  const [c, g] = canvas(256, 384);
  g.fillStyle = bg; g.fillRect(0, 0, 256, 384);
  g.fillStyle = fg;
  g.beginPath(); g.arc(128, 220, 80, 0, 7); g.fill();
  g.fillStyle = bg === '#f2d23a' ? '#c0261f' : '#fff';
  g.font = 'bold italic 48px sans-serif'; g.textAlign = 'center';
  g.fillText(text, 128, 90);
  g.font = 'bold 22px sans-serif'; g.fillText(sub, 128, 130);
  grime(g, 256, 384, 1500, 0.1);
  return c;
}

export function checkerTex() {
  const [c, g] = canvas(128, 32);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) {
    g.fillStyle = (x + y) % 2 ? '#111' : '#eee';
    g.fillRect(x * 8, y * 8, 8, 8);
  }
  return c;
}

export function wallTex() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#d9cbb0'; g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x, 0, 16, 256);
  }
  grime(g, 256, 256, 1500, 0.06);
  return c;
}
