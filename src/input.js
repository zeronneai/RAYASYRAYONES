// Teclado, mouse y controles táctiles
export const input = {
  steer: 0, throttle: 0, fire: false, turbo: false, rocket: false, reset: false,
  moveX: 0, moveY: 0, lookDX: 0, lookDY: 0, reload: false, pause: false,
  touch: false, locked: false,
};
const keys = new Set();
const touchKeys = new Set();
const once = new Set();
let mouseDown = false;

export function setupInput(canvas) {
  addEventListener('keydown', (e) => {
    if (!keys.has(e.code)) once.add(e.code);
    keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); touchKeys.clear(); mouseDown = false; });
  canvas.addEventListener('mousedown', (e) => { if (e.button === 0) mouseDown = true; });
  addEventListener('mouseup', () => { mouseDown = false; });
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas || (mouseDown && input.fpsMode)) { input.lookDX += e.movementX; input.lookDY += e.movementY; }
  });
  document.addEventListener('pointerlockchange', () => { input.locked = document.pointerLockElement === canvas; });

  // Botones táctiles (carro)
  document.querySelectorAll('[data-k]').forEach((b) => {
    const k = b.dataset.k;
    const on = (e) => { e.preventDefault(); if (!touchKeys.has(k)) once.add('T' + k); touchKeys.add(k); b.classList.add('on'); input.touch = true; };
    const off = (e) => { e.preventDefault(); touchKeys.delete(k); b.classList.remove('on'); };
    b.addEventListener('touchstart', on, { passive: false });
    b.addEventListener('touchend', off, { passive: false });
    b.addEventListener('touchcancel', off, { passive: false });
    b.addEventListener('mousedown', on); b.addEventListener('mouseup', off); b.addEventListener('mouseleave', off);
  });

  // Joystick y vista para primera persona en celular
  const stick = document.getElementById('stick'), knob = document.getElementById('knob');
  let stickId = null, sx = 0, sy = 0;
  stick.addEventListener('touchstart', (e) => {
    e.preventDefault(); const t = e.changedTouches[0]; stickId = t.identifier;
    const r = stick.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2; input.touch = true;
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
        input.lookDX += (t.clientX - lx) * 2.2; input.lookDY += (t.clientY - ly) * 2.2; lx = t.clientX; ly = t.clientY;
      }
    }
  }, { passive: false });
  addEventListener('touchend', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) { stickId = null; input.moveX = input.moveY = 0; knob.style.transform = ''; }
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
  input.steer = (right ? 1 : 0) - (left ? 1 : 0);
  input.throttle = (up ? 1 : 0) - (down ? 1 : 0);
  input.fire = k('Space', 'KeyJ') || touchKeys.has('fire') || (mouseDown && (input.locked || input.fpsMode)) || !!input.forceFire;
  input.turbo = k('ShiftLeft', 'ShiftRight', 'KeyK') || touchKeys.has('turbo');
  input.rocket = once.has('KeyE') || once.has('KeyL') || once.has('Trocket');
  input.reset = once.has('KeyR') && !input.fpsMode || once.has('Treset');
  input.reload = once.has('KeyR') || once.has('Treload');
  input.pause = once.has('Escape') || once.has('KeyP') || once.has('Tpause');
  if (!input.touch || !(input.moveX || input.moveY)) {
    if (keys.size) {
      input.moveX = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
      input.moveY = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
    } else if (!input.touch) { input.moveX = input.moveY = 0; }
  }
  if (input.touch && touchKeys.has('fire')) input.fire = true;
  once.clear();
}
export function consumeLook() { const r = [input.lookDX, input.lookDY]; input.lookDX = input.lookDY = 0; return r; }
