// Cada misión cambia las reglas para que no se sienta rutina
export const MISSIONS = [
  {
    id: 'gp', num: 1, type: 'race', name: 'Gran Premio de la Cocina',
    desc: '3 vueltas contra la Pandilla de Cuerda. Te embisten y te cierran el paso. Dispara, derriba y llega en el top 3.',
    objective: 'LLEGA EN EL TOP 3', laps: 3, rivals: 5,
    snipers: [[0.13, 1], [0.27, -1], [0.46, 1], [0.6, -1], [0.79, 1], [0.92, -1]],
    turrets: [[0.19, -1], [0.53, 1], [0.86, 1]],
    traps: [[0.22, 1.6], [0.41, -1.8], [0.63, 0.6], [0.9, -1.2]],
    pickups: [0.16, 0.49, 0.76],
    tips: ['La Pandilla de Cuerda te cierra el paso y te embiste: derríbalos a balazos.', 'Los soldaditos en torres de libros te apuntan con láser rojo: cuando lo veas, cambia de carril.', 'Las ratoneras te voltean. Dispárales antes de pasar.', 'Sube a la plataforma de libros, baja las escaleras y vuela en las rampas de cartón.'],
  },
  {
    id: 'asalto', num: 2, type: 'assault', name: 'Asalto a la Alacena',
    desc: 'Contrarreloj en mundo abierto: cruza las 8 porterías por toda la cocina (debajo de la mesa también). Luego bájate y limpia la alacena a pie.',
    objective: 'CRUZA LAS PORTERÍAS', startTime: 15, gateBonus: 3.5, fpsTime: 60, rushers: 3,
    gates: [[40, -20], [60, 40], [0, 32], [-50, 88], [-95, 20], [-60, -30], [-20, -80], [64, -64]],
    snipers: [[0.3, -1], [0.55, 1], [0.8, -1]],
    turrets: [[0.15, 1], [0.45, -1], [0.7, 1]],
    traps: [[0.12, 0], [0.5, 1], [0.9, -1]],
    pickups: [0.4],
    tips: ['Aquí no hay carril: ve directo a la portería azul (la marca el rayo de luz y el minimapa).', 'Cada portería te da tiempo extra. Una pasa debajo de la mesa.', 'Al llegar a la alacena te bajas: a pie, en primera persona, tienes 60 segundos.', 'Los soldados se asoman detrás de las cajas y te marcan con láser antes de disparar. Llegan refuerzos corriendo.'],
  },
  {
    id: 'aspi', num: 3, type: 'vacuum', name: '¡La Aspiradora!',
    desc: '3 vueltas con la Aspiradora pisándote los talones. Cada vez va más rápido. Si te alcanza, te traga. Si se traga a los demás, mejor.',
    objective: 'QUE NO TE ALCANCE', laps: 3, rivals: 3, dmgMul: 0.6, vacBase: 0.72, vacRamp: 0.011, vacMax: 1.03,
    snipers: [[0.35, 1], [0.7, -1]],
    turrets: [],
    traps: [[0.18, -1], [0.45, 1.4], [0.6, -0.8], [0.85, 1.2]],
    pickups: [0.25, 0.6],
    tips: ['La Aspiradora se adapta a tu carrito: al principio te da ventaja y luego te iguala.', 'Cada choque, tope o alfombra te cuesta distancia. Maneja limpio.', 'Usa el turbo para sacar ventaja y los cohetes para quitar estorbos.', 'Si se traga a los rivales, mejor para ti.'],
  },
];
// Lo que viene (se muestra bloqueado en el menú)
export const COMING = [
  { name: 'Las Escaleras', desc: 'Bajada a toda velocidad por los escalones de la casa con francotiradores en cada escalón.' },
  { name: 'Guerra en el Baño', desc: 'Piso mojado, patito gigante y torretas en la tina.' },
  { name: 'El Gato', desc: 'Jefe final: te caza con zarpazos por toda la sala.' },
];

// Carrera en línea con amigos (mismas trampas que el Gran Premio)
export function onlineMission(order) {
  const gp = MISSIONS[0];
  return { ...gp, id: 'online', num: 1, online: true, order, rivals: 0, dmgMul: 0.45, name: 'Carrera en línea', objective: 'GANA LA CARRERA', laps: 3 };
}
