// People: loads the sculpted models and gives them bones, breath and cloth.
import * as THREE from '../../vendor/three.js'
import { cityMaterial } from './surface.js'
import { SPOTS } from './surface.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const WORN = SPOTS - 1 // the print layer that people wear

const cache = new Map()
export function loadModel(name) {
  if (!cache.has(name)) cache.set(name, fetch(new URL(`../../models/${name}.bin`, import.meta.url)).then(r => r.arrayBuffer()).then(b => decode(b)))
  return cache.get(name)
}
function decode(buffer) {
  const n = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n)))
  const g = new THREE.BufferGeometry(), N = head.vertices; let o = 4 + n
  const take = (Type, size, bytes) => { const a = new Type(buffer, o, N * size); o += N * bytes; return a }
  const p = take(Int16Array, 4, 8), pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = p[i * 4 + k] / 32767 * 2.5
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const nn = take(Int8Array, 4, 4), nor = new Int8Array(N * 3); for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) nor[i * 3 + k] = nn[i * 4 + k]
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true))
  const u = take(Int16Array, 2, 4), uv = new Float32Array(N * 2); for (let i = 0; i < N * 2; i++) uv[i] = u[i] / 32767 * 4
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  const f = take(Uint8Array, 4, 4), info = new Float32Array(N * 4)
  for (let i = 0; i < N; i++) { info[i * 4] = f[i * 4]; info[i * 4 + 1] = f[i * 4 + 1] === 253 ? WORN : -2; info[i * 4 + 2] = f[i * 4 + 2] / 255; info[i * 4 + 3] = f[i * 4 + 3] / 255 }
  g.setAttribute('info', new THREE.BufferAttribute(info, 4))
  g.setAttribute('skinIndex', new THREE.BufferAttribute(take(Uint8Array, 4, 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(take(Uint8Array, 4, 4), 4, true))
  g.setIndex(new THREE.BufferAttribute(new (head.wide ? Uint32Array : Uint16Array)(buffer, o, head.indices), 1))
  return { geometry: g, bones: head.bones }
}

/** A chain of bones that swings after its parent: scarf tails, ties, aprons. */
class Swing {
  constructor(bone, stiff, damp, gravity = 0.6) { this.bone = bone; this.stiff = stiff; this.damp = damp; this.g = gravity; this.v = V(); this.a = V(); this.last = null; this.rest = bone.quaternion.clone() }
  update(dt, wind) {
    const p = this.bone.getWorldPosition(V()); if (!this.last) this.last = p.clone()
    const push = p.clone().sub(this.last).divideScalar(Math.max(dt, 1e-3)); this.last.copy(p)
    const local = push.applyQuaternion(this.bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert())
    this.v.x += (-this.a.x * this.stiff - this.v.x * this.damp - local.z * this.g * 5 + wind.z) * dt; this.v.z += (-this.a.z * this.stiff - this.v.z * this.damp + local.x * this.g * 5 + wind.x) * dt
    this.a.addScaledVector(this.v, dt); this.a.clampLength(0, 0.9)
    this.bone.quaternion.copy(this.rest).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.a.x, 0, this.a.z)))
  }
}

// A smile, or a frown of concentration: the corners of the mouth, the cheeks and the brows.
const MOOD = /* glsl */`{ vec3 f=position; f.y-=MOUTH; float ax=abs(f.x);
  if(f.z>.05&&abs(f.y)<.16){
    float corner=exp(-sq((ax-.021)/.011)-sq(f.y/.012)), cheek=exp(-sq((ax-.05)/.026)-sq((f.y-.03)/.022)), brow=smoothstep(.066,.078,f.y)*(1.-smoothstep(.1,.12,f.y));
    float up=max(uMood,0.); transformed.y+=corner*uMood*.0085+cheek*up*.0045+brow*(uBrow*.006-max(-uMood,0.)*.008*(1.-smoothstep(.0,.05,ax))); transformed.x+=sign(f.x)*corner*up*.0045; transformed.z+=cheek*up*.003-corner*up*.002; } }`.replaceAll('MOUTH', '(uHead+.0525)')

export class Person {
  constructor(name, model) {
    this.name = name; this.group = new THREE.Group(); this.u = { uGaze: { value: new THREE.Vector2() }, uMood: { value: 0 }, uBrow: { value: 0 }, uHead: { value: model.bones.find(b => b.name === 'head').head[1] }, uFace: { value: name === 'neris' ? 1 : 0 }, uInky: { value: name === 'osk' ? 0 : 1 } }
    const bones = model.bones.map(b => { const x = new THREE.Bone(); x.name = b.name; return x })
    model.bones.forEach((b, i) => { const p = b.parent < 0 ? [0, 0, 0] : model.bones[b.parent].head; bones[i].position.set(b.head[0] - p[0], b.head[1] - p[1], b.head[2] - p[2]); if (b.parent >= 0) bones[b.parent].add(bones[i]) })
    this.mesh = new THREE.SkinnedMesh(model.geometry, cityMaterial({ defines: { FIGURE: 1 }, uniforms: this.u, head: 'uniform float uMood,uBrow,uHead; float sq(float v){return v*v;}', move: MOOD })); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false
    this.mesh.add(bones[0]); this.mesh.bind(new THREE.Skeleton(bones)); this.group.add(this.mesh)
    this.b = Object.fromEntries(bones.map(b => [b.name, b])); this.rest = Object.fromEntries(bones.map(b => [b.name, { q: b.quaternion.clone(), p: b.position.clone() }]))
    this.head = Object.fromEntries(model.bones.map(b => [b.name, V(...b.head)]))
    this.swings = ['tailL1', 'tailL2', 'tailL3', 'tailR1', 'tailR2', 'tailR3', 'tieL', 'tieR', 'sash', 'bow', 'apron', 'bun'].filter(n => this.b[n]).map(n => new Swing(this.b[n], n === 'bun' ? 240 : n === 'apron' ? 60 : n === 'bow' ? 120 : 26, n === 'bun' ? 9 : 5, n === 'bun' ? 0.7 : n === 'apron' ? 0.25 : 1))
    this.blink = 2; this.t = Math.random() * 9; this.gaze = new THREE.Vector2(); this.aim = { L: null, R: null }; this.reach = { L: 0, R: 0 }; this.lean = V(); this.look = null; this.lookNow = V(0, 1.4, 1); this.sway = 1
  }
  turn(name, x = 0, y = 0, z = 0) { this.b[name]?.quaternion.copy(this.rest[name].q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'))) }
  /** Two-bone reach. `target` is in the figure's own space; returns where the hand ended up. */
  arm(side, target, pole, weight = 1) {
    const up = this.b['arm' + side], lo = this.b['fore' + side], parent = up.parent
    this.group.updateWorldMatrix(true, true)
    const inv = this.group.matrixWorld.clone().invert(), S = up.getWorldPosition(V()).applyMatrix4(inv), l1 = this.head['fore' + side].distanceTo(this.head['arm' + side]), l2 = this.head['hand' + side].distanceTo(this.head['fore' + side])
    const d = target.clone().sub(S), D = Math.min(d.length(), (l1 + l2) * 0.985); d.normalize(); const T = S.clone().addScaledVector(d, D)
    const a = Math.acos(THREE.MathUtils.clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1)), side_ = pole.clone().addScaledVector(d, -pole.dot(d)).normalize()
    const E = S.clone().addScaledVector(d, Math.cos(a) * l1).addScaledVector(side_, Math.sin(a) * l1)
    const point = (bone, from, to, restFrom, restTo) => {
      const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(this.group.getWorldQuaternion(new THREE.Quaternion()).invert()), want = to.clone().sub(from).normalize().applyQuaternion(pq.clone().invert()), rest = restTo.clone().sub(restFrom).normalize()
      const q = new THREE.Quaternion().setFromUnitVectors(rest, want); bone.quaternion.slerp(q, weight); bone.updateWorldMatrix(false, true)
    }
    point(up, S, E, this.head['arm' + side], this.head['fore' + side]); void parent
    const E2 = lo.getWorldPosition(V()).applyMatrix4(inv); point(lo, E2, T, this.head['fore' + side], this.head['hand' + side])
    return T
  }
  update(dt) {
    this.t += dt; const t = this.t, s = this.sway, breath = Math.sin(t * 1.5)
    for (const n in this.b) this.b[n].quaternion.copy(this.rest[n].q)
    const L = this.lean
    this.b.hips.position.copy(this.rest.hips.p).add(V(Math.sin(t * 0.55) * 0.008 * s + L.x * 0.07, -Math.abs(L.z) * 0.012 - Math.abs(L.x) * 0.01, L.z * 0.05 - L.z * 0.09))
    this.turn('hips', L.z * 0.22, L.y * 0.25, -L.x * 0.1 + Math.sin(t * 0.55) * 0.012 * s); this.turn('spine', L.z * 0.34 + breath * 0.008, L.y * 0.3, -L.x * 0.14 - Math.sin(t * 0.55) * 0.012 * s); this.turn('chest', L.z * 0.3 + breath * 0.013, L.y * 0.35, -L.x * 0.14)
    // Legs stay planted while the hips move.
    for (const k of ['R', 'L']) { this.turn('leg' + k, -L.z * 0.22, 0, L.x * 0.1); this.turn('arm' + k, 0.05 + breath * 0.012, 0, (k === 'R' ? -1 : 1) * -0.06); this.turn('fore' + k, -0.18, 0, 0); this.turn('grip' + k, 0.25, 0, 0) }
    this.group.updateWorldMatrix(true, true)
    if (this.look) {
      this.lookNow.lerp(this.look, 1 - Math.exp(-dt * 7))
      const h = this.b.head.getWorldPosition(V()), pq = this.b.chest.getWorldQuaternion(new THREE.Quaternion()).invert(), d = this.lookNow.clone().sub(h).applyQuaternion(pq).normalize()
      const yaw = THREE.MathUtils.clamp(Math.atan2(d.x, d.z), -1.15, 1.15), pitch = THREE.MathUtils.clamp(-Math.asin(d.y), -0.5, 0.9)
      this.turn('neck', pitch * 0.4, yaw * 0.4, 0); this.turn('head', pitch * 0.52, yaw * 0.52, Math.sin(t * 0.7) * 0.02)
      this.gaze.lerp(new THREE.Vector2(THREE.MathUtils.clamp(yaw * 0.3, -0.3, 0.3), THREE.MathUtils.clamp(-pitch * 0.42, -0.3, 0.2)), 1 - Math.exp(-dt * 14))
    }
    this.feel = (this.feel || 0) + ((this.mood || 0) - (this.feel || 0)) * (1 - Math.exp(-dt * 5)); this.u.uMood.value = this.feel; this.u.uBrow.value = Math.max(0, this.feel)
    this.blink -= dt; this.u.uGaze.value.copy(this.gaze); if (this.blink < 0) { this.u.uGaze.value.y = -3; if (this.blink < -0.12) this.blink = 1.6 + Math.random() * 3.4 }
    for (const k of ['R', 'L']) if (this.aim[k]) this.hand = this.arm(k, this.aim[k], V(k === 'R' ? -0.75 : 0.75, -0.55, -0.45))
    const wind = V(Math.sin(t * 1.1) * 2.2 + Math.sin(t * 2.7), 0, Math.sin(t * 0.8 + 2) * 2.2 - 1.4)
    for (const w of this.swings) w.update(Math.min(dt, 0.033), wind)
  }
}
export const loadPerson = async name => new Person(name, await loadModel(name))
