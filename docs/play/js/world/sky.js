// The sky, and the light that comes from it.
import * as THREE from '../../vendor/three.js'
import { shared, NOISE } from './surface.js'

const SKY = /* glsl */`
varying vec3 vDir; uniform vec3 sun, zenith, horizon, sunGlow, haze, hazeSun; uniform float time, clouds, stars, flat_;
${NOISE}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
void main(){
  vec3 d=normalize(vDir); float y=max(d.y,0.);
  vec3 c=mix(horizon,zenith,pow(clamp(y*1.25,0.,1.),.55));
  float s=max(dot(d,sun),0.);
  c+=sunGlow*(pow(max(s,0.),8.)*.18+pow(max(s,0.),64.)*.5);
  if(flat_<.5) c+=sunGlow*smoothstep(.9994,.9997,s)*18.;
  vec2 p=d.xz/(y+.16)*1.1+time*.004; float n=fb(p*1.3+fb(p*2.1)*.7);
  float cl=smoothstep(.5,.78,n)*smoothstep(.015,.2,y)*clouds;
  float lit=clamp(fb(p*1.3+sun.xz*.25)-n+.55,0.,1.);
  c=mix(c,mix(horizon*.9,vec3(1.)*max(max(horizon.r,horizon.g),horizon.b)*1.1+sunGlow*.25*pow(max(s,0.),3.),lit),cl*.85);
  if(stars>0.){vec2 g=floor(d.xz/(y+.4)*90.);float h=hash21(g);c+=stars*step(.988,h)*smoothstep(.05,.4,y)*(.4+.6*sin(time*2.+h*900.))*vec3(.8,.85,1.);}
  c=mix(mix(haze,hazeSun,pow(max(s,0.),6.)*.8),c,smoothstep(-.02,.16,d.y));
  gl_FragColor=vec4(c,1.);
}`

export const HOURS = {
  morning: { sun: [0.25, 0.72, 0.7], sunColour: [8.8, 7.2, 5], zenith: [0.17, 0.38, 0.72], horizon: [0.7, 0.76, 0.8], sunGlow: [1, 0.84, 0.56], haze: [0.7, 0.73, 0.74], hazeSun: [1.1, 0.98, 0.76], density: 0.003, env: 0.72, clouds: 0.85, stars: 0, exposure: 0.92 },
  noon: { sun: [0.05, 0.85, 0.6], sunColour: [8.8, 7.6, 5.8], zenith: [0.11, 0.33, 0.72], horizon: [0.58, 0.72, 0.84], sunGlow: [1, 0.9, 0.7], haze: [0.58, 0.68, 0.76], hazeSun: [1.05, 0.96, 0.78], density: 0.0026, env: 0.7, clouds: 0.8, stars: 0, exposure: 0.88 },
  gold: { sun: [0.05, 0.42, 0.85], sunColour: [9, 5.2, 2.5], zenith: [0.13, 0.22, 0.5], horizon: [0.92, 0.66, 0.46], sunGlow: [1.4, 0.7, 0.28], haze: [0.8, 0.62, 0.52], hazeSun: [1.3, 0.72, 0.36], density: 0.0042, env: 0.62, clouds: 1, stars: 0, exposure: 0.88 },
  night: { sun: [-0.4, 0.62, 0.3], sunColour: [0.9, 1.15, 2.05], zenith: [0.012, 0.02, 0.055], horizon: [0.05, 0.075, 0.15], sunGlow: [0.14, 0.18, 0.3], haze: [0.035, 0.05, 0.1], hazeSun: [0.1, 0.13, 0.22], density: 0.006, env: 0.8, clouds: 1, stars: 1, exposure: 2 },
  dawn: { sun: [0.5, 0.2, -0.62], sunColour: [7.4, 3.8, 2.2], zenith: [0.16, 0.2, 0.44], horizon: [0.86, 0.5, 0.42], sunGlow: [1.5, 0.7, 0.38], haze: [0.62, 0.46, 0.48], hazeSun: [1.3, 0.74, 0.46], density: 0.0034, env: 0.75, clouds: 1, stars: 0, exposure: 0.92 }
}

const UP = new THREE.Vector3(0, 1, 0)
export class Sky {
  constructor(renderer, scene, shadowSize) {
    this.scene = scene; this.renderer = renderer
    const v = a => ({ value: new THREE.Vector3(...a) })
    this.u = { sun: shared.sun, time: shared.time, haze: shared.haze, hazeSun: shared.hazeSun, zenith: v([0, 0, 0]), horizon: v([0, 0, 0]), sunGlow: v([0, 0, 0]), clouds: { value: 1 }, stars: { value: 0 }, flat_: { value: 0 } }
    const make = flat => new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fragmentShader: SKY, uniforms: { ...this.u, flat_: { value: flat } },
      vertexShader: 'varying vec3 vDir;void main(){vDir=(modelMatrix*vec4(position,0.)).xyz;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(vDir,1.);gl_Position=p.xyww;}'
    })
    this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), make(0)); this.dome.frustumCulled = false; this.dome.renderOrder = -10
    scene.add(this.dome)
    this.light = new THREE.DirectionalLight(0xffffff, 1); this.light.castShadow = true
    this.light.shadow.mapSize.set(shadowSize, shadowSize); this.light.shadow.radius = 2.4; this.light.shadow.normalBias = 0.05; this.light.shadow.bias = -0.0004
    scene.add(this.light, this.light.target)
    // The environment that everything reflects: the sky, plus a pale city and dark water below.
    this.envScene = new THREE.Scene(); this.envSky = new THREE.Mesh(new THREE.IcosahedronGeometry(50, 3), make(1)); this.envScene.add(this.envSky)
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(49, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5b6f70 })); this.floor.position.y = -3
    this.walls = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 9, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xc9c4b8, side: THREE.BackSide }))
    this.envScene.add(this.floor, this.walls)
    this.pmrem = new THREE.PMREMGenerator(renderer)
    this.now = structuredClone(HOURS.morning); this.apply(); this.bake()
  }
  /** Each mooring has open sky in a different quarter, and the sun is found there. */
  /** Send the sun round to another quarter, over a few seconds. */
  turn(swing, rise) { const a = this.swing || 0, b = this.rise || 1; let k = 0; const go = () => { if (this.going !== go) return; k = Math.min(1, k + 1 / 200); const e = k * k * (3 - 2 * k); this.swing = a + (swing - a) * e; this.rise = b + (rise - b) * e; this.apply(); if (k < 1) requestAnimationFrame(go); else this.bake() }; this.going = go; go() }
  berth(s) { this.going = null; [this.swing, this.rise] = { 33.5: [0.5, 1.15], 72.5: [-1.33, 2.1], 141: [-0.02, 1.35] }[s] ?? [0, 1]; this.apply() }
  /** Blend toward an hour of the day. */
  toward(name, k) {
    const goal = HOURS[name], n = this.now
    for (const key in goal) n[key] = Array.isArray(goal[key]) ? n[key].map((x, i) => x + (goal[key][i] - x) * k) : n[key] + (goal[key] - n[key]) * k
    this.apply()
  }
  set(name) { this.now = structuredClone(HOURS[name]); this.apply(); this.bake() }
  apply() {
    const n = this.now
    shared.sun.value.set(n.sun[0], n.sun[1] * (this.rise || 1), n.sun[2]).normalize().applyAxisAngle(UP, this.swing || 0); shared.haze.value.setRGB(...n.haze); shared.hazeSun.value.setRGB(...n.hazeSun); shared.hazeDensity.value = n.density
    this.u.zenith.value.set(...n.zenith); this.u.horizon.value.set(...n.horizon); this.u.sunGlow.value.set(...n.sunGlow); this.u.clouds.value = n.clouds; this.u.stars.value = shared.lamps.value = n.stars
    const m = Math.max(...n.sunColour); this.light.color.setRGB(...n.sunColour.map(x => x / m)); this.light.intensity = m
    shared.sunColour.value.setRGB(...n.sunColour)
    const g = n.horizon; this.floor.material.color.setRGB(g[0] * 0.3, g[1] * 0.42, g[2] * 0.42); this.walls.material.color.setRGB(g[0] * 0.6 + n.sunColour[0] * 0.062, g[1] * 0.55 + n.sunColour[1] * 0.056, g[2] * 0.46 + n.sunColour[2] * 0.044)
  }
  bake() {
    const old = this.env; this.env = this.pmrem.fromScene(this.envScene, 0.02)
    this.scene.environment = this.env.texture; this.scene.environmentIntensity = this.now.env; old?.dispose()
  }
  /** Keep the shadow map on what the camera is looking at. */
  follow(centre, radius) {
    const c = this.light.shadow.camera, s = shared.sun.value
    if (c.right !== radius) { c.left = c.bottom = -radius; c.right = c.top = radius; c.near = 1; c.far = radius * 5 + 60; c.updateProjectionMatrix() }
    const texel = radius * 2 / this.light.shadow.mapSize.x; this.light.shadow.normalBias = 0.032 + texel * 1.1; this.light.shadow.bias = -0.0003 - texel * 0.006
    const snap = x => Math.round(x / texel / 8) * texel * 8
    this.light.target.position.set(snap(centre.x), 0, snap(centre.z)); this.light.position.copy(this.light.target.position).addScaledVector(s, radius * 2 + 30)
  }
}
