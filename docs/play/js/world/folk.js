// Everyone else in Lacuna: walkers on the quays, pigeons, gulls, and kites.
// Each wears whatever hangs nearest to home, so the crowds change with the walls.
import * as THREE from '../../vendor/three.js'
import { cityMaterial, depthMaterial } from './surface.js'
import { loadModel } from './figure.js'
import { Mason, MAT, random } from './mason.js'
import { PLACES, QUAY, bank, canal } from './city.js'

const O = new THREE.Object3D(), HOME = 'if(vInfo.y>-.5) vInfo.y=aSpot; '
const WALK = /* glsl */`${HOME}{ float a=aPace.x, on=aPace.y, leg=clamp((.78-position.y)/.78,0.,1.);
  transformed.z+=sin(a)*sign(position.x)*leg*.26*on; transformed.y+=abs(cos(a))*.028*on+max(sin(a)*sign(position.x),0.)*leg*.05*on;
  float top=smoothstep(.7,1.7,position.y); transformed.x+=sin(a)*.022*top*on+sin(time*.9+aPace.x)*.012*top; }`
const FLAP = /* glsl */`${HOME}{ float w=abs(position.x)-.035; if(w>0.){ float f=mix(-.35,sin(time*19.+aPace.x*7.)*1.05,aPace.y); transformed.y+=w*f; transformed.x*=mix(.42,1.-.12*abs(f),aPace.y); transformed.z-=w*.25*(1.-aPace.y); } }`
const KITE = /* glsl */`${HOME}transformed.xz+=vec2(sin(time*2.3+position.y*2.6+aPace.x),cos(time*1.9+position.y*2.1+aPace.x))*.11*max(-position.y,0.);`
const HEAD = 'attribute float aSpot; attribute vec2 aPace;'

function crowd(geometry, count, move) {
  const g = geometry.clone(), mesh = new THREE.InstancedMesh(g, cityMaterial({ move, head: HEAD, defines: { FOLK: 1 }, side: move === WALK ? THREE.FrontSide : THREE.DoubleSide }), count)
  mesh.spot = new THREE.InstancedBufferAttribute(new Float32Array(count), 1); mesh.pace = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2); mesh.pace.setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('aSpot', mesh.spot); g.setAttribute('aPace', mesh.pace)
  mesh.customDepthMaterial = depthMaterial({ move, head: HEAD }); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; return mesh
}
function bird() {
  const m = new Mason(); m.paint(MAT.cloth, 0, 1)
  m.tube([[0, 0.08, -0.16], [0, 0.085, -0.09], [0, 0.1, 0], [0, 0.125, 0.075], [0, 0.175, 0.105], [0, 0.178, 0.135]], t => [0.018, 0.045, 0.062, 0.05, 0.03, 0.012][Math.round(t * 5)] ?? 0.04, 7)
  for (const k of [1, -1]) m.sheet(3, 1, (u, v) => [k * (0.03 + u * 0.27), 0.12, 0.05 - v * (0.15 - u * 0.07) - u * 0.03], [0.5, 0.3], true)
  m.sheet(1, 1, (u, v) => [(u - 0.5) * (0.05 + v * 0.05), 0.085, -0.12 - v * 0.12], [0.15, 0.2], true)
  return m.geometry()
}
function kite() {
  const m = new Mason(); m.paint(MAT.cloth, 0, 1)
  m.tri([0, 1.1, 0], [-0.75, 0.35, 0.12], [0, 0.3, -0.06], [[0, 1.1], [-0.75, 0.35], [0, 0.3]]); m.tri([0, 1.1, 0], [0, 0.3, -0.06], [0.75, 0.35, 0.12], [[0, 1.1], [0, 0.3], [0.75, 0.35]])
  m.tri([-0.75, 0.35, 0.12], [0, -0.9, 0], [0, 0.3, -0.06], [[-0.75, 0.35], [0, -0.9], [0, 0.3]]); m.tri([0, 0.3, -0.06], [0, -0.9, 0], [0.75, 0.35, 0.12], [[0, 0.3], [0, -0.9], [0.75, 0.35]])
  m.tube(Array.from({ length: 12 }, (_, i) => [0, -0.9 - i * 0.26, 0]), 0.012, 4)
  for (let i = 0; i < 5; i++) for (const k of [1, -1]) { const y = -1.3 - i * 0.55; m.tri([0, y, 0], [k * 0.2, y + 0.1, 0], [k * 0.2, y - 0.1, 0], [[0, 0], [0.2, 0.1], [0.2, -0.1]]) }
  return m.geometry()
}

export class Folk {
  constructor(scene, tier = 'high') {
    this.group = new THREE.Group(); scene.add(this.group); this.people = []; this.flocks = []; this.t = 0
    const rnd = random(515), k = tier === 'low' ? 0.5 : 1, walkers = [[], [], [], []]
    const near = s => { let b = 0, d = 1e9; PLACES.forEach((p, i) => { const q = Math.abs(p.at[0] - s); if (p.at[1] > -20 && p.at[1] < 20 && p.kind !== 'boat' && q < d) { d = q; b = i } }); return b }
    const add = (s, side, spot, out, roam) => { const w = { s, home: s, side, out, roam, dir: rnd() > 0.5 ? 1 : -1, speed: 0.55 + rnd() * 0.5, wait: rnd() * 6, spot, phase: rnd() * 6.28, size: 0.92 + rnd() * 0.16, face: rnd() * 6 }; walkers[rnd() * 4 | 0].push(w) }
    for (const [id, n] of [[17, 13], [36, 14], [51, 0]]) { const [s, side] = PLACES[id].at; for (let i = 0; i < n * k; i++) add(s + (rnd() - 0.5) * 7, side, id, 0.7 + rnd() * 1.5, 3.5) }
    for (let s = 6; s < 164; s += 5.2 / k) { const side = rnd() > 0.5 ? 1 : -1; add(s, side, near(s), s < 28 ? 0.55 + rnd() * 0.3 : 0.7 + rnd() * 1.4, 5 + rnd() * 5) }
    Promise.all(walkers.map((_, i) => loadModel('folk' + i))).then(models => { models.forEach((m, i) => { const list = walkers[i]; if (!list.length) return; const mesh = crowd(m.geometry, list.length, WALK); list.forEach((w, j) => { w.mesh = mesh; w.i = j; mesh.spot.array[j] = w.spot; this.people.push(w) }); this.group.add(mesh); this.meshes ??= []; this.meshes.push(mesh) }) })
    // Birds: three flocks that belong to places, and they do as they please.
    const flocks = [[8, 15], [23, 17], [51, 20]].map(([id, n]) => [id, Math.ceil(n * k)]), total = flocks.reduce((a, f) => a + f[1], 0); this.birds = crowd(bird(), total, FLAP); this.group.add(this.birds); let j = 0
    for (const [id, n] of flocks) { const [s, side] = PLACES[id].at, c = side && id !== 51 ? bank(s, side, 0.9) : canal(s), f = { id, x: c.x, z: c.z, up: 0, goal: 0, t: 3 + rnd() * 9, list: [], sea: id === 51 }; for (let i = 0; i < n; i++, j++) { this.birds.spot.array[j] = id; f.list.push({ j, x: (rnd() - 0.5) * 3, z: (rnd() - 0.5) * 2.6, turn: rnd() * 6.28, a: rnd() * 6.28, r: 2 + rnd() * 2.6, h: 3.6 + rnd() * 3, v: 0.8 + rnd() * 0.5, lag: rnd() * 0.5, hop: rnd() * 5, on: 0 }) } this.flocks.push(f) }
    const kites = Math.ceil(7 * k); this.kites = crowd(kite(), kites, KITE); this.group.add(this.kites); this.kiteList = Array.from({ length: kites }, (_, i) => { const c = canal(163 + i * 2.1); this.kites.spot.array[i] = 53; this.kites.pace.array[i * 2] = rnd() * 6; return { x: c.x + (i % 2 ? 1 : -1) * (3 + rnd() * 8), y: 8 + rnd() * 9, z: c.z + rnd() * 6, p: rnd() * 6, size: 1.1 + rnd() * 0.9 } })
    const strings = new Float32Array(kites * 6); this.strings = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(strings, 3)), new THREE.LineBasicMaterial({ color: 0x6b675c, transparent: true, opacity: 0.5 })); this.strings.frustumCulled = false; this.group.add(this.strings)
  }
  /** Something went up near them. */
  startle(id) {
    const s = PLACES[id].at[0]; let took = false
    for (const f of this.flocks) if (f.id === id || (f.goal === 0 && Math.abs(PLACES[f.id].at[0] - s) < 9 && PLACES[id].at[1] > -20)) { f.goal = 1; f.t = 9; took = true }
    for (const w of this.people) if (Math.abs(w.s - s) < 8) { w.wait = 4 + w.phase * 0.5; w.gaze = true; w.lookS = s }
    return took
  }
  update(dt, eye, calm) {
    this.t += dt; const t = this.t
    for (const w of this.people) {
      if (w.wait > 0) { w.wait -= dt; if (w.wait <= 0) { w.gaze = false; if (Math.random() < 0.5) w.dir = -w.dir } } else { w.s += w.dir * w.speed * dt; if (Math.abs(w.s - w.home) > w.roam) { w.dir = w.s > w.home ? -1 : 1; w.wait = 1 + Math.random() * 5 } else if (Math.random() < dt * 0.05) w.wait = 2 + Math.random() * 6 }
      const p = bank(w.s, w.side, w.out), c = canal(w.s), going = w.wait <= 0, along = Math.atan2(c.tx * w.dir, c.tz * w.dir), want = going ? along : p.turn + (w.gaze ? Math.PI : Math.sin(w.phase * 3) * 0.9)
      let d = want - w.face; d = Math.atan2(Math.sin(d), Math.cos(d)); w.face += d * (1 - Math.exp(-dt * 4)); w.go = (w.go || 0) + ((going ? 1 : 0) - (w.go || 0)) * (1 - Math.exp(-dt * 6)); w.phase += dt * w.go * w.speed * 7.2
      O.position.set(p.x, QUAY, p.z); O.rotation.set(0, w.face, 0); O.scale.setScalar(w.size * ((p.x - eye.x) ** 2 + (p.z - eye.z) ** 2 < 5 ? 0 : 1)); O.updateMatrix(); w.mesh.setMatrixAt(w.i, O.matrix); w.mesh.pace.setXY(w.i, w.phase, w.go)
    }
    for (const m of this.meshes || []) { m.instanceMatrix.needsUpdate = true; m.pace.needsUpdate = true }
    for (const f of this.flocks) {
      f.t -= dt; if (f.t <= 0) { f.goal = f.goal || (calm ? 0 : Math.random() < 0.45 ? 1 : 0); if (f.up > 0.9) f.goal = 0; f.t = f.goal ? 7 + Math.random() * 4 : 12 + Math.random() * 18 }
      f.up += Math.sign(f.goal - f.up) * Math.min(Math.abs(f.goal - f.up), dt * 0.42)
      for (const b of f.list) {
        const u = Math.min(1, Math.max(0, f.up * 1.5 - b.lag)), e = u * u * (3 - 2 * u), a = b.a + t * b.v; b.hop -= dt; if (u === 0 && b.hop < 0) { b.hop = 1.5 + Math.random() * 5; b.tx = Math.max(-1.7, Math.min(1.7, b.x + (Math.random() - 0.5) * 0.7)); b.tz = Math.max(-1.4, Math.min(1.4, b.z + (Math.random() - 0.5) * 0.7)); b.turn = Math.atan2(b.tx - b.x, b.tz - b.z) } if (b.tx !== undefined && u === 0) { b.x += (b.tx - b.x) * dt * 2; b.z += (b.tz - b.z) * dt * 2 }
        const ground = f.sea ? 0.06 + Math.sin(t * 1.1 + b.a) * 0.03 : QUAY + (Math.sin(t * 2 + b.a * 5) > 0.7 ? 0.012 : 0), R = f.sea ? 1.9 : 1, cx = Math.cos(a) * b.r * R, cz = Math.sin(a) * b.r * R
        O.position.set(f.x + b.x * R * (1 - e) + cx * e, ground + (b.h + Math.sin(t * 1.7 + b.a * 3) * 0.5) * e, f.z + b.z * R * (1 - e) + cz * e); const fly = Math.atan2(-Math.sin(a), Math.cos(a)); O.rotation.set(u ? 0 : Math.max(0, Math.sin(t * 5 + b.a * 9)) * 0.5 * (Math.sin(t * 0.7 + b.a) > 0.2 ? 1 : 0), b.turn * (1 - e) + fly * e, u > 0 ? -0.3 * e : 0); O.scale.setScalar(f.sea ? 1.5 : 1.15); O.updateMatrix(); this.birds.setMatrixAt(b.j, O.matrix); this.birds.pace.setXY(b.j, b.a, u > 0.02 ? 1 : 0)
      }
    }
    this.birds.instanceMatrix.needsUpdate = true; this.birds.pace.needsUpdate = true
    const L = this.strings.geometry.attributes.position; this.kiteList.forEach((q, i) => { const x = q.x + Math.sin(t * 0.5 + q.p) * 1.5, y = q.y + Math.sin(t * 0.8 + q.p * 2) * 0.9, z = q.z + Math.cos(t * 0.4 + q.p) * 1.2; O.position.set(x, y, z); O.rotation.set(-0.5 + Math.sin(t + q.p) * 0.1, Math.PI + Math.sin(t * 0.6 + q.p) * 0.35, Math.sin(t * 0.9 + q.p) * 0.3); O.scale.setScalar(q.size); O.updateMatrix(); this.kites.setMatrixAt(i, O.matrix); L.setXYZ(i * 2, x, y, z); const b = bank(164 + i, q.x > canal(164 + i).x ? 1 : -1, 0.6); L.setXYZ(i * 2 + 1, b.x, QUAY + 1.1, b.z) }); this.kites.instanceMatrix.needsUpdate = true; L.needsUpdate = true
  }
}
