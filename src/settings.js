// Configuración del jugador (se guarda en el navegador)
const KEY = 'rayones-settings-v1';
export const DEFAULTS = { diff: 1, speed: 1, assist: 1, sens: 5, vol: 7, quality: 1, cam: 0, autofire: 1 };
export const settings = { ...DEFAULTS };
try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} }

export const OPTIONS = [
  { k: 'diff', label: 'Dificultad', vals: ['Fácil', 'Normal', 'Difícil'], help: 'Qué tan certeros y agresivos son los enemigos.' },
  { k: 'speed', label: 'Velocidad del juego', vals: ['Tranquila', 'Normal', 'Brutal'], help: 'Velocidad máxima de todos los carritos.' },
  { k: 'assist', label: 'Asistencia de manejo', vals: ['Alta', 'Media', 'Sin ayuda'], help: 'Alta: dirección suave y más agarre. Sin ayuda: derrapa todo.' },
  { k: 'autofire', label: 'Disparo automático (celular)', vals: ['No', 'Sí'], help: 'En el celular tu artillero dispara solo cuando tiene a alguien en la mira.' },
  { k: 'cam', label: 'Cámara', vals: ['Normal', 'Lejos', 'Cerca'], help: 'Distancia de la cámara detrás del carrito.' },
  { k: 'quality', label: 'Gráficos', vals: ['Rápido', 'Bonito'], help: 'Rápido quita sombras: úsalo si se traba en el celular.' },
  { k: 'sens', label: 'Sensibilidad de mira', range: [1, 10], help: 'Para la parte a pie.' },
  { k: 'vol', label: 'Volumen', range: [0, 10], help: '' },
];

// Multiplicadores por dificultad
export const DIFF = [
  { dmg: 0.6, aim: 1.15, bspd: 0.85, cd: 1.35, rubber: 0.92, time: 1.25 },
  { dmg: 1.0, aim: 0.8, bspd: 1.0, cd: 1.0, rubber: 1.0, time: 1.0 },
  { dmg: 1.4, aim: 0.6, bspd: 1.2, cd: 0.72, rubber: 1.07, time: 0.88 },
];
export const SPEED = [0.85, 1, 1.15];
export const ASSIST = [{ steer: 5, grip: 1.35 }, { steer: 8, grip: 1.15 }, { steer: 16, grip: 1.0 }];
export const CAM = [{ back: 6.4, up: 2.5 }, { back: 8.6, up: 3.3 }, { back: 4.9, up: 1.9 }];
export const diff = () => DIFF[settings.diff];
