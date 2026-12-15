// Teclado, mouse y controles táctiles
export const input = {
  steer: 0, throttle: 0, fire: false, turbo: false, rocket: false, reset: false,
  moveX: 0, moveY: 0, lookDX: 0, lookDY: 0, reload: false, pause: false,
  touch: false, locked: false,
};
const keys = new Set();
const touchKeys = new Set();
const once = new Set();
const touchAxis = { steer: 0, throttle: 0, turbo: false };
const tilt = { raw: 0, ok: false };
import { settings } from './settings.js';
// iOS pide permiso para leer la inclinación (se llama desde un clic)
export function askTilt() { try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) return DeviceOrientationEvent.requestPermission(); } catch {} return Promise.resolve('granted'); }
let mouseDown = false, rightDown = false;
const lookBtns = new Map();
let aimOn = false, crouchOn = false;

export function setupInput(canvas) {
  addEventListener('keydown', (e) => {
    if (!keys.has(e.code)) once.add(e.code);
    keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); touchKeys.clear(); mouseDown = false; });
  canvas.addEventListener('mousedown', (e) => { if (e.button === 0) mouseDown = true; if (e.button === 2) rightDown = true; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('mouseup', (e) => { if (e.button === 2) rightDown = false; else mouseDown = false; });
  addEventListener('mousemove', (e) => {
    // en celular el navegador inventa eventos de mouse al tocar: se ignoran (antes sumaban saltos de mira)
    if (COARSE || e.sourceCapabilities?.firesTouchEvents) return;
    if (document.pointerLockElement === canvas || (mouseDown && input.fpsMode)) { input.lookDX += clampD(e.movementX, 120); input.lookDY += clampD(e.movementY, 120); }
  });
  document.addEventListener('pointerlockchange', () => { input.locked = document.pointerLockElement === canvas; });

  // Botones táctiles (carro)
  document.querySelectorAll('[data-k]').forEach((b) => {
    const k = b.dataset.k;
    const on = (e) => { e.preventDefault(); b._t0 = e.changedTouches ? [e.changedTouches[0].clientX, e.changedTouches[0].clientY] : null; if (!touchKeys.has(k) && k !== 'aim') once.add('T' + k); touchKeys.add(k); b.classList.add('on'); input.touch = true;
      if (e.changedTouches && (b.hasAttribute('data-look') || (input.fpsMode && e.changedTouches[0].clientX > innerWidth * 0.4))) { const t = e.changedTouches[0]; lookBtns.set(t.identifier, { x: t.clientX, y: t.clientY }); } };
    const off = (e) => { e.preventDefault();
      // MIRA cambia solo con un toque limpio: si arrastras encima para apuntar, no se activa sola (eso cambiaba la sensibilidad)
      if (k === 'aim' && touchKeys.has(k)) { const t = e.changedTouches && e.changedTouches[0]; if (!b._t0 || !t || Math.hypot(t.clientX - b._t0[0], t.clientY - b._t0[1]) < 14) once.add('Taim'); }
      touchKeys.delete(k); b.classList.remove('on'); if (e.changedTouches) for (const t of e.changedTouches) lookBtns.delete(t.identifier); };
    b.addEventListener('touchstart', on, { passive: false });
    b.addEventListener('touchend', off, { passive: false });
    b.addEventListener('touchcancel', off, { passive: false });
    b.addEventListener('mousedown', on); b.addEventListener('mouseup', off); b.addEventListener('mouseleave', off);
  });

  // Dirección: joystick circular (aparece donde pones el dedo en la mitad izquierda)
  const zone = document.getElementById('steerzone');
  const zKnob = zone.querySelector('.sz-knob'), zBase = zone.querySelector('.sz-base');
  let zId = null, zx = 0, zy = 0;
  const zMove = (t) => {
    const R = zBase.offsetWidth / 2;
    let dx = t.clientX - zx, dy = t.clientY - zy;
    const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
    const f = dx / (R * 0.85);
    touchAxis.steer = Math.sign(f) * Math.min(1, Math.max(0, Math.abs(f) - 0.08) / 0.92);
    zKnob.style.transform = `translate(${dx}px,${dy}px)`;
  };
  zone.addEventListener('touchstart', (e) => {
    e.preventDefault(); input.touch = true;
    if (zId !== null) return;
    const t = e.changedTouches[0]; zId = t.identifier;
    const r = zone.getBoundingClientRect(), R = zBase.offsetWidth / 2;
    zx = Math.max(r.left + R + 6, t.clientX); zy = Math.min(r.bottom - R - 6, Math.max(r.top + R, t.clientY));
    zone.classList.add('on');
    zBase.style.left = (zx - r.left - R) + 'px'; zBase.style.top = (zy - r.top - R) + 'px'; zBase.style.bottom = 'auto';
    zMove(t);
  }, { passive: false });
  addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === zId) zMove(t); }, { passive: false });
  const zEnd = (e) => { for (const t of e.changedTouches) if (t.identifier === zId) { zId = null; touchAxis.steer = 0; zone.classList.remove('on'); zKnob.style.transform = ''; zBase.style.left = zBase.style.top = zBase.style.bottom = ''; } };
  addEventListener('touchend', zEnd); addEventListener('touchcancel', zEnd);

  // Dirección inclinando el celular (como volante)
  addEventListener('deviceorientation', (e) => {
    if (e.beta == null) return;
    const ang = (screen.orientation && screen.orientation.angle) ?? (window.orientation || 0);
    let v = ang === 90 ? e.beta : ang === 270 || ang === -90 ? -e.beta : e.gamma;
    tilt.raw = v; tilt.ok = true;
  });
  // Joystick y vista para primera persona en celular
  const stick = document.getElementById('stick'), knob = document.getElementById('knob'), mzone = document.getElementById('movezone');
  let stickId = null, sx = 0, sy = 0;
  mzone.addEventListener('touchstart', (e) => {
    e.preventDefault(); if (stickId !== null) return; const t = e.changedTouches[0]; stickId = t.identifier;
    sx = t.clientX; sy = t.clientY; input.touch = true;
    stick.style.left = (sx - 70) + 'px'; stick.style.top = (sy - 70) + 'px'; mzone.classList.add('on');
  }, { passive: false });
  const look = document.getElementById('lookzone');
  let lookId = null, lx = 0, ly = 0;
  look.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.changedTouches[0]; lookId = t.identifier; lx = t.clientX; ly = t.clientY; input.touch = true; }, { passive: false });
  addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) {
        let dx = (t.clientX - sx) / 50, dy = (t.clientY - sy) / 50;
        const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
        input.moveX = dx; input.moveY = -dy; knob.style.transform = `translate(${dx * 40}px,${dy * 40}px)`;
      } else if (t.identifier === lookId) {
        input.lookDX += clampD(t.clientX - lx, 45) * TOUCH_K; input.lookDY += clampD(t.clientY - ly, 45) * TOUCH_K; lx = t.clientX; ly = t.clientY;
      } else if (lookBtns.has(t.identifier)) {
        const o = lookBtns.get(t.identifier);
        input.lookDX += clampD(t.clientX - o.x, 45) * TOUCH_K; input.lookDY += clampD(t.clientY - o.y, 45) * TOUCH_K; o.x = t.clientX; o.y = t.clientY;
      }
    }
  }, { passive: false });
  addEventListener('touchend', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) { stickId = null; input.moveX = input.moveY = 0; knob.style.transform = ''; mzone.classList.remove('on'); stick.style.left = stick.style.top = ''; }
      lookBtns.delete(t.identifier);
      if (t.identifier === lookId) lookId = null;
    }
  });
}

const k = (...c) => c.some((x) => keys.has(x));
export function pollInput() {
  const left = k('ArrowLeft', 'KeyA') || touchKeys.has('left');
  const right = k('ArrowRight', 'KeyD') || touchKeys.has('right');
  const up = k('ArrowUp', 'KeyW') || touchKeys.has('gas');
  const down = k('ArrowDown', 'KeyS') || touchKeys.has('brake');
  let tSteer = touchAxis.steer;
  if (input.touch && settings.steerMode === 1 && tilt.ok) {
    const v = tilt.raw / 24; tSteer = Math.sign(v) * Math.min(1, Math.max(0, Math.abs(v) - 0.08) / 0.92);
    const ind = document.querySelector('#tiltind i'); if (ind) ind.style.transform = `translateX(${tSteer * 60}px)`;
  }
  if (input.touch) {
    const brake = touchKeys.has('brake');
    touchAxis.throttle = brake ? -1 : settings.throttle === 0 ? 1 : (touchKeys.has('gas') ? 1 : 0);
  }
  input.steer = (right ? 1 : 0) - (left ? 1 : 0) || tSteer;
  input.throttle = (up ? 1 : 0) - (down ? 1 : 0) || touchAxis.throttle;
  input.fire = (input.fpsMode ? k('KeyJ') : k('Space', 'KeyJ')) || touchKeys.has('fire') || (mouseDown && (input.locked || input.fpsMode)) || !!input.forceFire;
  input.turbo = k('ShiftLeft', 'ShiftRight', 'KeyK') || touchKeys.has('turbo');
  input.rocket = once.has('KeyE') || once.has('KeyL') || once.has('Trocket');
  input.reset = once.has('KeyR') && !input.fpsMode || once.has('Treset');
  input.reload = once.has('KeyR') || once.has('Treload');
  if (once.has('Taim')) aimOn = !aimOn;
  if (once.has('Tcrouch') || once.has('KeyC')) crouchOn = !crouchOn;
  if (!input.fpsMode) { aimOn = false; crouchOn = false; }
  input.aim = aimOn || rightDown; input.crouch = crouchOn;
  input.jump = input.fpsMode && (once.has('Space') || once.has('Tjump'));
  document.body.classList.toggle('aiming', input.aim); document.body.classList.toggle('crouching', crouchOn);
  input.pause = once.has('Escape') || once.has('KeyP') || once.has('Tpause');
  input.camSwitch = once.has('KeyC') || once.has('Tcam');
  if (!input.touch || !(input.moveX || input.moveY)) {
    if (keys.size) {
      input.moveX = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
      input.moveY = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
    } else if (!input.touch) { input.moveX = input.moveY = 0; }
  }
  if (input.touch && touchKeys.has('fire')) input.fire = true;
  once.clear();
}
// Mira: todo en "unidades de mouse" con una ganancia fija (no cambia sola).
const COARSE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const TOUCH_K = 4.1; // dedo → unidades de mouse (antes dependía de input.touch y saltaba)
// un salto enorme en un solo evento es un dedo que se levantó y volvió a tocar: se recorta
function clampD(d, m) { return d > m ? m : d < -m ? -m : d; }
export function consumeLook() { const r = [input.lookDX, input.lookDY]; input.lookDX = input.lookDY = 0; return r; }
