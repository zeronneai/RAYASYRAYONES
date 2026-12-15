// Soldadito de plástico 3D (Meshy, con esqueleto y animación de correr con rifle).
// Si todavía no carga, el juego usa el soldado de bloques.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getGltf } from './kitchen.js';

let base = null, clip = null, H = 1;
export const soldierReady = getGltf('models/soldier.glb').then((g) => {
  if (!g) return false;
  base = g.scene; clip = g.animations && g.animations[0];
  const b = new THREE.Box3().setFromObject(base); H = b.max.y - b.min.y || 1;
  base.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  return true;
});
export const hasSoldier = () => !!base;

// height: alto en unidades del juego. tint: color del plástico (enemigos color arena, aliados verdes)
export function makeSoldier(height, tint) {
  const root = new THREE.Group();
  const m = SkeletonUtils.clone(base);
  m.scale.setScalar(height / H);
  if (tint) m.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color = new THREE.Color(tint); } });
  root.add(m);
  let mixer = null, action = null;
  if (clip) { mixer = new THREE.AnimationMixer(m); action = mixer.clipAction(clip); action.play(); action.time = Math.random() * clip.duration; }
  root.userData.anim = { mixer, action, clip };
  return root;
}
// modo: 'run' (corre), 'aim' (pose congelada apuntando), 'idle'
export function setSoldierMode(root, mode) {
  const a = root.userData.anim; if (!a || !a.action) return;
  if (mode === 'run') a.action.timeScale = 1;
  else { a.action.timeScale = 0; a.action.time = a.clip.duration * (mode === 'aim' ? 0.18 : 0.5); }
}
export function tickSoldier(root, dt) { const a = root.userData.anim; if (a && a.mixer) a.mixer.update(dt); }
