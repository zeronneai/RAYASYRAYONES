import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { HorizontalTiltShiftShader } from 'three/examples/jsm/shaders/HorizontalTiltShiftShader.js';
import { VerticalTiltShiftShader } from 'three/examples/jsm/shaders/VerticalTiltShiftShader.js';

// Pase final: color cálido de cocina, viñeta y grano de película
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, grain: { value: 0.05 }, vig: { value: 0.55 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time, grain, vig; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time*7.0) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299,0.587,0.114));
      c = mix(vec3(l), c, 1.12);                       // un poco más de color
      c *= vec3(1.06, 1.0, 0.9);                       // cálido de tarde
      c = mix(c, c*c*(3.0-2.0*c), 0.38);                // contraste suave
      vec2 d = vUv - 0.5; c *= 1.0 - vig * dot(d, d) * 2.2;
      c += (h(vUv * 900.0) - 0.5) * grain;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer; this.enabled = true;
    const c = this.composer = new EffectComposer(renderer);
    c.addPass(new RenderPass(scene, camera));
    // sombras de contacto (oclusión ambiental) en compu; en celular cuesta mucho
    this.mobile = matchMedia('(pointer: coarse)').matches;
    if (!this.mobile) {
      this.ao = new GTAOPass(scene, camera, innerWidth, innerHeight);
      this.ao.updateGtaoMaterial({ radius: 3.2, distanceExponent: 1.6, thickness: 6, scale: 1.15, samples: 12 });
      this.ao.blendIntensity = 0.95;
      c.addPass(this.ao);
    }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.12, 0.3, 1.0); c.addPass(this.bloom);
    this.hts = new ShaderPass(HorizontalTiltShiftShader); this.vts = new ShaderPass(VerticalTiltShiftShader);
    c.addPass(this.hts); c.addPass(this.vts);
    c.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader); c.addPass(this.grade);
    this.tilt = 1; this.setTilt(1);
  }
  // fuerza del desenfoque de miniatura (0 = sin desenfoque)
  setTilt(k) {
    this.tilt = k;
    const w = this.w || innerWidth, h = this.h || innerHeight;
    this.hts.uniforms.h.value = 0.9 * k / w; this.vts.uniforms.v.value = 0.9 * k / h;
    this.hts.uniforms.r.value = this.vts.uniforms.r.value = 0.36;
    this.hts.enabled = this.vts.enabled = k > 0.01;
  }
  setSize(w, h) { this.w = w; this.h = h; this.composer.setSize(w, h); this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.setTilt(this.tilt); }
  render(t) {
    if (!this.enabled) { this.renderer.render(this.composer.passes[0].scene, this.composer.passes[0].camera); return; }
    this.grade.uniforms.time.value = t % 100;
    this.composer.render();
  }
}
