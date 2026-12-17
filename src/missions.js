// Cada misión cambia las reglas para que no se sienta rutina
export const MISSIONS = [
  {
    id: 'gp', num: 1, type: 'race', name: 'Gran Premio de la Cocina',
    desc: '3 vueltas contra la Pandilla de Cuerda. Te embisten y te cierran el paso. Dispara, derriba y llega en el top 3.',
    objective: 'LLEGA EN EL TOP 3', laps: 3, rivals: 5,
    foot: { at: 1.5, H: 14, time: 40, waves: [{ hide: 4, rush: 2 }], title: '¡EMBOSCADA! BÁJATE', msg: '¡A PIE! LIMPIA LA ZONA Y VUELVE AL CARRITO' },
    snipers: [[0.13, 1], [0.27, -1], [0.46, 1], [0.6, -1], [0.79, 1], [0.92, -1]],
    turrets: [[0.19, -1], [0.53, 1], [0.86, 1]],
    traps: [[0.22, 1.6], [0.41, -1.8], [0.63, 0.6], [0.9, -1.2]],
    pickups: [0.16, 0.49, 0.76],
    tips: ['A media carrera hay una EMBOSCADA: te bajas, limpias la zona a pie y vuelves al carrito con blindaje lleno.', 'La Pandilla de Cuerda te cierra el paso y te embiste: derríbalos a balazos.', 'Los soldaditos en torres de libros te apuntan con láser rojo: cuando lo veas, cambia de carril.', 'Las ratoneras te voltean. Dispárales antes de pasar.', 'Sube a la plataforma de libros, baja las escaleras y vuela en las rampas de cartón.'],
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
  {
    id: 'escaleras', num: 4, type: 'race', env: 'stairs', name: 'Las Escaleras',
    desc: 'Arrancas en el pasillo de arriba, bajas los 10 escalones a todo lo que da y subes otra vez por la pista naranja de juguete. Pelotas cruzando abajo y francotiradores en el barandal.',
    objective: 'LLEGA EN EL TOP 3', laps: 3, rivals: 5, dmgMul: 0.7, shieldAt: null,
    foot: { at: 1.45, H: 14, time: 45, waves: [{ hide: 5, rush: 2 }], title: '¡BARRICADA! BÁJATE', msg: '¡A PIE! LIMPIA LA ZONA Y VUELVE AL CARRITO' },
    snipers: [[0.04, 1], [0.08, -1], [0.12, -1], [0.4, 1], [0.48, -1], [0.62, 1], [0.7, -1], [0.8, -1], [0.92, 1]],
    turrets: [[0.42, 1], [0.55, -1]],
    traps: [[0.45, 1.4], [0.6, -1.2], [0.7, 0.8]],
    rollers: [[0.38, 9], [0.5, 11], [0.66, 8]],
    pickups: [0.18, 0.52, 0.84],
    tips: ['Los escalones te hacen saltar: entra derecho o te volteas.', 'Abajo cruzan pelotas de béisbol y americano: frena o pásales por detrás.', 'La pista naranja tiene orillas: no te caes, pero los rivales te empujan contra ellas.', 'Los soldados del barandal te disparan desde arriba mientras subes.'],
  },
  {
    id: 'bano', num: 5, type: 'race', env: 'bath', elim: true, name: 'Guerra en el Baño',
    desc: 'Piso mojado que resbala, barra de jabón y báscula para saltar, patito gigante en la tina y torretas de ligas en la orilla. Cada vuelta, el último se va por el drenaje.',
    objective: 'NO QUEDES ÚLTIMO', laps: 4, rivals: 4, dmgMul: 0.7, shieldAt: null,
    foot: { at: 2.5, H: 14, time: 45, waves: [{ hide: 5, rush: 3 }], title: '¡EMBOSCADA EN EL BAÑO!', msg: '¡A PIE! LIMPIA LA ZONA Y VUELVE AL CARRITO' },
    snipers: [[0.1, -1], [0.3, 1], [0.42, -1], [0.6, 1], [0.7, -1], [0.9, 1]],
    turrets: [], turretXYZ: [[-18, 50, 11], [6, 50, 11], [-6, 50, 11]],
    traps: [[0.2, 1.2], [0.55, -1.4], [0.85, 0.8]],
    pickups: [0.12, 0.47, 0.78],
    tips: ['Al terminar cada vuelta, el que va hasta atrás queda ELIMINADO. Si eres tú, pierdes.', 'Los charcos resbalan: suelta el acelerador en las curvas mojadas.', 'Las torretas de la tina disparan ligas: pégate al lado contrario.', 'Derribar rivales te ayuda a no quedar último.'],
  },
  {
    id: 'gato', num: 6, type: 'vacuum', env: 'living', boss: 'cat', name: 'El Gato',
    desc: 'Jefe final en la sala. El gato te caza: se agacha, mueve la cola y SALTA. Sube a la mesa de centro por la pista naranja, dispárale para asustarlo y suelta canicas o pegamento para frenarlo.',
    objective: 'QUE NO TE ATRAPE EL GATO', laps: 3, rivals: 3,
    foot: { at: 1.5, H: 14, time: 45, waves: [{ hide: 5, rush: 2 }], title: '¡EL GATO SE DISTRAJO! BÁJATE', msg: '¡A PIE! LIMPIA LA ZONA Y VUELVE AL CARRITO' }, dmgMul: 0.6, vacBase: 0.74, vacRamp: 0.011, vacMax: 1.04, shieldAt: null,
    snipers: [[0.3, -1], [0.5, 1], [0.6, -1], [0.8, -1], [0.9, 1]],
    turrets: [[0.65, 1], [0.35, 1]],
    traps: [[0.62, 1.2], [0.88, -1]],
    pickups: [0.08, 0.45, 0.72],
    tips: ['Cuando el gato se agacha y mueve la cola, va a saltar: cambia de carril.', 'Voltea a dispararle (o tira canicas y pegamento): si le atinas se asusta y se frena.', 'Arriba de la mesa de centro vas más rápido, pero al bajar caes de golpe.', 'Si se come a los rivales, mejor para ti.'],
  },
  {
    id: 'sala', num: 7, type: 'fps', env: 'living', name: 'Guerra en la Sala',
    desc: 'Puro shooter a pie, en primera persona. Tres oleadas de soldados atrincherados detrás de libros, latas y cajas de cereal en la sala. Llegan refuerzos corriendo.',
    objective: 'SOBREVIVE A LAS 3 OLEADAS', fpsTime: 75, waveBonus: 25, winText: '¡LA SALA ES TUYA!',
    waves: [{ hide: 6, rush: 0 }, { hide: 7, rush: 3 }, { hide: 9, rush: 5 }],
    arena: { C: [-40, -37], H: 18, layout: [['b', -7, -1, 2.8], ['c', 5, -6, 1], ['n', -1, 6], ['n', 10, 3], ['b', -3, 12, 3.4], ['c', 11, 12, 0], ['b', -12, -10, 2.4], ['n', 3, -14], ['c', -12, 8, 1], ['b', 13, -12, 3.0], ['n', -6, -15], ['b', 0, 0, 2.0]] },
    tips: ['Agáchate detrás de algo: el blindaje se recarga más rápido.', 'Muévete: si estás quieto te atinan más fácil.', 'El láser rojo avisa que te van a disparar. Escóndete o dispárales primero.', 'Cada oleada te da tiempo extra. Los que corren hacia ti son los refuerzos.'],
  },
  {
    id: 'bunker', num: 8, type: 'race', name: 'Sprint al Búnker', sprint: 0.92, sprintTop: 3,
    desc: 'Sin vueltas: una sola carrera de punto A a punto B por toda la cocina. Llega entre los 3 primeros a la bandera a cuadros, bájate y toma el búnker a balazos.',
    objective: 'LLEGA TOP 3 Y TOMA EL BÚNKER', laps: 1, rivals: 5, dmgMul: 0.8, winText: '¡BÚNKER TOMADO!',
    foot: { H: 15, time: 60, waveBonus: 20, waves: [{ hide: 6, rush: 2 }, { hide: 7, rush: 4 }], title: '¡LLEGASTE! BÁJATE', msg: '¡A PIE! TOMA EL BÚNKER' },
    snipers: [[0.1, 1], [0.22, -1], [0.35, 1], [0.5, -1], [0.62, 1], [0.75, -1], [0.85, 1]],
    turrets: [[0.3, -1], [0.68, 1]],
    traps: [[0.18, 1.4], [0.45, -1.2], [0.8, 0.8]],
    pickups: [0.15, 0.4, 0.65],
    tips: ['Es un sprint: no hay vueltas. La bandera a cuadros es la meta.', 'Si llegas 4º o peor, pierdes. Si llegas 1º, estrella extra.', 'En el búnker hay 2 oleadas. Agáchate detrás de algo para recargar el blindaje.'],
  },
  {
    id: 'bajada', num: 9, type: 'race', env: 'stairs', name: 'Bajada Relámpago', sprint: 0.55, sprintTop: 3,
    desc: 'Sprint desde el pasillo de arriba: bajas los 10 escalones a toda velocidad, cruzas entre pelotas y al llegar abajo te bajas a pelear.',
    objective: 'BAJA EN EL TOP 3 Y LIMPIA LA ZONA', laps: 1, rivals: 5, dmgMul: 0.75, shieldAt: null, winText: '¡PLANTA BAJA LIMPIA!',
    foot: { H: 14, time: 55, waveBonus: 20, waves: [{ hide: 5, rush: 2 }, { hide: 6, rush: 4 }], title: '¡ABAJO! BÁJATE', msg: '¡A PIE! LIMPIA LA PLANTA BAJA' },
    snipers: [[0.04, 1], [0.08, -1], [0.12, -1], [0.3, 1], [0.4, 1], [0.48, -1]],
    turrets: [[0.42, 1]],
    traps: [[0.45, 1.4]],
    rollers: [[0.38, 9], [0.5, 11]],
    pickups: [0.18, 0.4],
    tips: ['Los escalones te hacen saltar: entra derecho.', 'Las pelotas cruzan abajo: frena o pásales por detrás.', 'Llega entre los 3 primeros a la bandera a cuadros.'],
  },
  {
    id: 'tina', num: 10, type: 'race', env: 'bath', name: 'Escape de la Tina', sprint: 0.95, sprintTop: 2,
    desc: 'Una sola vuelta al baño mojado como sprint. Solo los 2 primeros pasan. Al llegar, comando a pie contra el escuadrón del lavabo.',
    objective: 'LLEGA TOP 2 Y GANA EL TIROTEO', laps: 1, rivals: 4, dmgMul: 0.75, shieldAt: null, winText: '¡ESCAPASTE DE LA TINA!',
    foot: { H: 13, time: 60, waveBonus: 20, waves: [{ hide: 5, rush: 3 }, { hide: 7, rush: 5 }], title: '¡META! BÁJATE', msg: '¡A PIE! ACABA CON EL ESCUADRÓN' },
    snipers: [[0.1, -1], [0.3, 1], [0.5, -1], [0.7, 1], [0.85, -1]],
    turrets: [], turretXYZ: [[-18, 50, 11], [6, 50, 11]],
    traps: [[0.2, 1.2], [0.55, -1.4]],
    pickups: [0.12, 0.5],
    tips: ['Solo los 2 primeros pasan: usa cohetes contra los de adelante.', 'Los charcos resbalan.', 'El tiroteo final tiene 2 oleadas y refuerzos corriendo.'],
  },
];
// Lo que viene (se muestra bloqueado en el menú)
export const COMING = [
  { name: 'En línea a pie', desc: 'Todos contra todos en primera persona por la casa.' },
];

// Carrera en línea con amigos (mismas trampas que el Gran Premio)
// A pie en línea: todos contra todos en primera persona por la cocina
export function onlineFootMission(order) {
  return { id: 'onlinefoot', num: 1, type: 'fps', online: true, order, name: 'Balacera en línea', objective: 'GANA 10 BAJAS', killGoal: 10, fpsTime: 180,
    arena: { H: 26, layout: [['b', -16, -14, 3.0], ['c', -4, -17, 1], ['n', 8, -15], ['b', 18, -6, 3.4], ['c', 17, 9, 0], ['n', 9, 4], ['b', 0, 0, 2.6], ['c', -9, 6, 1], ['n', -18, 2], ['b', -13, 16, 3.2], ['n', 2, 15], ['c', 11, 18, 1], ['b', -4, 9, 2.2], ['n', -7, -6], ['b', 6, -6, 2.4], ['c', 20, -18, 0]] } };
}
export function onlineMission(order) {
  const gp = MISSIONS[0];
  return { ...gp, id: 'online', num: 1, online: true, order, rivals: 0, dmgMul: 0.45, name: 'Carrera en línea', objective: 'GANA LA CARRERA', laps: 3 };
}
