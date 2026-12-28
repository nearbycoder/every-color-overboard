// The acting: Neris and her tools, Osk in his boat, the apprentices, the paper,
// the machines, and where the camera would like to be.
import * as THREE from '../../vendor/three.js'
import { K } from '../layout.js'
import { Tray, TRAY, SITE, S } from './tray.js'
import { QUAY, canal, bank } from './city.js'
import { shared } from './surface.js'
import { loadPerson, WORN } from './figure.js'
import { Paper, Bits, combMesh, stickMesh, poleMesh, oarMesh, dishMesh, stretch, own } from './props.js'
import { Mason, MAT } from './mason.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const damp = (dt, k) => 1 - Math.exp(-dt * k)
/** Where the lagoon tray lies in the world. Its far edge is the city. */
export const LAGOON = { x: 12, z: -240, w: 48, h: 32, world: (x, y, lift = 0) => V(12 + 24 - x / 1.5 * 48, lift, -240 + y * 32), bath: p => [(36 - p.x) / 48 * 1.5, (p.z + 240) / 32] }

export class Acts {
  constructor(stage, sim) {
    this.stage = stage; this.sim = sim; this.s = sim.s
    const scene = stage.scene; this.group = new THREE.Group(); scene.add(this.group)
    this.paper = new Paper(stage.sheet.texture); scene.add(this.paper.mesh)
    this.bits = new Bits(scene)
    this.pole = poleMesh(); this.group.add(this.pole)
    this.heads = {}; this.head = null; this.at = Tray.world(0.75, 0.5, 0.2); this.face = 0; this.height = 0.09
    this.ghosts = []; this.combShape = ''
    this.dish = dishMesh(); this.dish.position.copy(S(0.99, TRAY.y - 0.15, 0.52)); this.group.add(this.dish)
    this.drops = Array.from({ length: 14 }, () => { const d = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), new THREE.MeshPhysicalMaterial({ roughness: 0.2, clearcoat: 1 })); d.visible = false; d.castShadow = true; this.group.add(d); return { mesh: d, t: 2 } }); this.dropN = 0
    this.reveals = []; this.people = {}; this.leakers = []
    this.gantry = null; this.blinkers = 0; this.hour = 'morning'; this.hourSpeed = 0.5; this.washing = 0; this.wet = 0; this.reduced = false
    this.wells = Array.from({ length: 12 }, (_, i) => this.glimmer(i))
    this.cast()
  }
  async cast() {
    const join = async (name, place) => { const p = await loadPerson(name); this.people[name] = p; place(p); return p }
    await join('neris', p => { this.stage.scene.add(p.group); this.stand() })
    const osk = await join('osk', p => { const g = this.stage.city.gondola; g.add(p.group); p.group.position.set(0.1, 0.42, 2.05); p.group.rotation.y = Math.PI })
    this.oar = oarMesh(); this.stage.city.gondola.add(this.oar); void osk
    this.stage.setSpot(WORN, { layer: this.s.sheets[K.SHEET_WORN].used ? WORN : -1, reach: 1e4, scale: 1.2 })
    this.ready = true
    for (const [name, x, z, turn] of [['pim', 1.72, -0.62, -0.75], ['sabela', 2.25, -0.2, -1.05], ['tov', -2.05, -0.55, 0.7]]) join(name, p => { p.spot = [x, z, turn]; p.group.visible = false; this.stage.scene.add(p.group); this.stand() })
  }
  /** Neris stands where the shape of the screen leaves her room. */
  stand() {
    const p = this.people.neris; if (!p) return
    for (const q of Object.values(this.people)) if (q.spot) { q.group.position.copy(S(q.spot[0], QUAY, q.spot[1])); q.group.rotation.y = SITE.turn + q.spot[2] }
    this.dish.position.copy(S(0.99, TRAY.y - 0.15, 0.52)); this.gripR = null; for (const g of this.leakers) g.userData.to = Tray.world(0.75, 0.6, 0.3)
    this.tall = this.stage.w / this.stage.h < 1
    if (this.tall) { p.group.position.copy(S(-0.36, QUAY, -0.86)); p.group.rotation.y = SITE.turn + 0.16 } else { p.group.position.copy(S(-1.1, QUAY, -0.04)); p.group.rotation.y = SITE.turn + Math.PI / 2 - 0.12 }
  }

  // ---- Tools
  headFor() {
    const { s } = this, dragging = this.cursor?.dragging
    if (s.mode === 1) return null
    if (dragging || this.sweeping || (this.wantComb && !this.cursor?.down)) {
      const t = s.drag_tool
      if (t === K.DRAG_BREATH) return null
      if (t === K.DRAG_EDDY || t === K.DRAG_STYLUS) return this.keep(t === K.DRAG_EDDY ? 'eddy' : 'stylus', () => stickMesh(t === K.DRAG_EDDY ? 'eddy' : 'stylus'))
      return this.keep(`comb${s.comb.tines}/${s.comb.spacing.toFixed(3)}`, () => combMesh(s.comb))
    }
    return this.keep('brush', () => stickMesh('brush'))
  }
  keep(name, make) { return this.heads[name] ??= (() => { const m = make(); m.visible = false; this.group.add(m); return m })() }
  drop(ink, x, y, r, high = 0.34) {
    const d = this.drops[this.dropN++ % this.drops.length], w = this.sim.wasm; d.t = 0; d.x = x; d.y = y; d.high = this.reduced ? 0.1 : high; d.r = 0.011 + r * 0.05
    d.mesh.material.color.setRGB(w.game_ink(ink, 0), w.game_ink(ink, 1), w.game_ink(ink, 2)); d.mesh.material.metalness = ink === 14 || ink === 15 ? 1 : 0
  }

  // ---- The paper
  layPaper(done) { this.paper.state = 'down'; this.paper.t = 0; this.paper.done = done; this.paper.mesh.visible = true; this.paper.wet.value = 1 }
  sendPaper(id) { this.paper.state = 'fly'; this.paper.t = 0; this.paper.goal = id }
  returnPaper() { this.paper.state = 'back'; this.paper.t = 0 }
  paperPose() {
    const c = this.stage, a = c.w / c.h, tall = a < 1, eye = V(...c.trayView().eye)
    const at = tall ? S(-0.04, TRAY.y + 0.5, -0.2) : S(-0.1, TRAY.y + 0.64, -0.2), m = new THREE.Matrix4().lookAt(eye, at, V(0, 1, 0))
    // The print is on the underside, so it faces the reader when the sheet hangs from its far edge.
    return { at, quat: new THREE.Quaternion().setFromRotationMatrix(m).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0))), scale: tall ? 0.86 : 0.78 }
  }
  movePaper(dt) {
    const p = this.paper; if (p.state === 'away') return
    const q = this.reduced ? 3 : 1, pose = this.pose = this.paperPose(), S = shared.time.value; p.t += dt * q
    if (p.state === 'down') {
      const a = Math.min(1, p.t / 0.34), b = Math.min(1, Math.max(0, (p.t - 0.5) / 0.62)), u = Math.min(1, Math.max(0, (p.t - 0.98) / 0.42))
      p.shape((1 - a) ** 2, b * b * (3 - 2 * b), u, pose, S)
      if (!p.touched && a >= 1) { p.touched = true; this.on?.('laid') } if (!p.peeled && b > 0) { p.peeled = true; this.on?.('peel') }
      if (u >= 1) { p.state = 'held'; p.touched = p.peeled = false; p.done?.() }
    } else if (p.state === 'held') { p.wet.value = Math.max(0, p.wet.value - dt * 0.06); p.shape(0, 1, 1, pose, S * 0.8); this.dripDry(dt, pose) } else if (p.state === 'back') {
      const u = 1 - Math.min(1, p.t / 0.4); p.shape(0, u, u, pose, S); if (u <= 0) { p.state = 'away'; p.mesh.visible = false }
    } else if (p.state === 'fly') {
      const t = Math.min(1, p.t / 0.62), k = t * t, goal = this.stage.city.places[p.goal]?.origin || V(0, 3, -20), to = pose.at.clone().lerp(goal, k * 0.55); to.y += Math.sin(t * Math.PI) * 0.9
      p.shape(0, 1, 1, { at: to, quat: pose.quat, scale: pose.scale * (1 - 0.72 * k) }, S * 3 + t * 4)
      if (t >= 1) { p.state = 'away'; p.mesh.visible = false }
    }
  }

  /** Water runs to the lowest edge and lets go. */
  dripDry(dt, pose) {
    if (this.reduced || this.paper.wet.value < 0.35 || (this.dripIn = (this.dripIn || 0) - dt) > 0) return
    this.dripIn = 0.1 + Math.random() * 0.22 + (1 - this.paper.wet.value) * 0.5
    const u = Math.random() - 0.5, at = V(u * TRAY.w * pose.scale, -0.5 * pose.scale, 0).applyQuaternion(pose.quat).add(pose.at), [x, y] = Tray.bath(at); if (x > 0.02 && x < 1.48 && y > 0.02 && y < 0.98) this.drop(0, x, y, 0.004, at.y - TRAY.y)
  }

  // ---- The city
  reach(id) { const p = this.stage.city.places[id]; return p.scale < 0.15 ? 60 : 34 }
  show(id, { instant = false, after = 0 } = {}) {
    const sheet = this.s.sheets[id], { stage } = this
    if (!sheet.used) { stage.setSpot(id, { layer: -1 }); return }
    const from = this.last ? K.SHEET_HELD : id; stage.press.pull(stage.prints, id, this.sim.sheet(from), this.s.sheets[from].count)
    this.reveals = this.reveals.filter(r => r.id !== id)
    if (instant) this.paint(id, 1); else { if (stage.folk.startle(id)) this.on?.('birds'); this.paint(id, 0); this.reveals.push({ id, t: -after, span: this.reduced ? 0.8 : 2.4 }) }
  }
  paint(id, k) {
    const e = 1 - (1 - k) ** 2.2, R = this.reach(id), sh = this.s.sheets[id].serial
    this.stage.setSpot(id, { layer: id, reach: R * e, spreadReach: R * 1.35 * e, district: 1, scale: this.stage.city.places[id].scale * (this.last ? 0.5 : 1), offset: [id * 0.37 + sh * 0.213, sh * 0.137] })
  }
  repaint() { const p = this.paper; p.state = 'away'; p.mesh.visible = false; if (this.s.held) { this.stage.hold(); this.layPaper() } // A sheet that was in hand when the page closed is still in hand.
    for (let i = 0; i < K.SPOTS; i++) if (this.s.sheets[i].used && this.s.places[i].hung) this.show(i, { instant: true }); else this.stage.setSpot(i, { layer: -1 }); this.wear() }
  wear() { const w = this.s.sheets[K.SHEET_WORN]; if (w.used) this.stage.press.pull(this.stage.prints, WORN, this.sim.sheet(K.SHEET_WORN), w.count); this.stage.setSpot(WORN, { layer: w.used ? WORN : -1, reach: 1e4, scale: 1.2 }) }
  /** Rain takes it all, from the top of the city down to the sea. */
  washAway(seconds, ids) { this.wash = { t: 0, seconds, ids } }

  // ---- The lagoon
  glimmer(i) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: shared.time, tint: { value: new THREE.Color() }, k: { value: 0 }, near: { value: 0 }, seed: { value: i * 1.7 } },
      vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 q;uniform float time,k,near,seed;uniform vec3 tint;void main(){float r=length(q);float a=r>0.?atan(q.y,q.x):0.;float w=.5+.5*sin(a*5.+time*.9+seed+sin(r*9.-time*1.6)*1.4);float g=exp(-r*r*4.5)*(.5+.5*w)*(.4+.35*k+.4*near);float ring=(1.-smoothstep(.0,.05,abs(r-.72-.03*sin(time*2.+seed))))*(.16+.6*near);float arc=step(r,.86)*step(.78,r)*step(a/6.2832+.5,k/3.);gl_FragColor=vec4(tint*(g*1.5+ring)+vec3(1.,.95,.8)*arc*.85,1.);}`
    })); m.visible = false; m.scale.setScalar(7.4); m.renderOrder = 3; this.group.add(m); return m
  }
  lagoonView() { const tall = this.stage.w / this.stage.h < 1; const p = LAGOON.world(this.s.boat_x, this.s.boat_y), x = 12 + Math.max(-13, Math.min(13, (p.x - 12) * 0.66)); return tall ? { eye: [x, 47, -264], look: [x, 0, -225], fov: 58, speed: 1.6 } : { eye: [12, 23, -262], look: [12, 0, -219], fov: 47, speed: 1.6 } }
  lagoon(dt) {
    const { s, sim, stage } = this, on = s.mode === 1, u = stage.water.uniforms
    const boat = s.mode === 0 && sim.has(K.D_BOAT)
    u.stain.value = stage.press.texture
    if (on || this.afterglow) { u.stainRect.value.set(36, -240, -1 / 48, 1 / 32); u.stainOn.value += (1 - u.stainOn.value) * damp(dt, 1.5) } else if (boat) { const c = S(-0.5, 0, -3.8 - (SITE.s ? 0.4 : 0)); u.stainRect.value.set(c.x - 3.7, c.z + 2.5, 1 / 7.4, -1 / 5); u.stainOn.value += (0.85 - u.stainOn.value) * damp(dt, 1.5) } else u.stainOn.value *= Math.exp(-dt * 3)
    for (let i = 0; i < 12; i++) {
      const m = this.wells[i], x = on ? sim.call('game_well', i, 0) : -1; m.visible = on && x >= 0 && s.wells[i] < 3; if (!m.visible) continue
      const y = sim.call('game_well', i, 1), ink = [3, 5, 1, 8, 7, 10, 9, 11, 4, 14, 6, 2][i], U = m.material.uniforms; m.position.copy(LAGOON.world(x, y, 0.06))
      U.tint.value.setRGB(sim.wasm.game_ink(ink, 0) + 0.12, sim.wasm.game_ink(ink, 1) + 0.12, sim.wasm.game_ink(ink, 2) + 0.12); U.k.value = s.wells[i]; U.near.value += ((Math.hypot(x - s.boat_x, y - s.boat_y) < 0.16 ? 1 : 0) - U.near.value) * damp(dt, 5)
    }
    const g = stage.city.gondola
    if (on) {
      if (stage.w < stage.h && stage.view?.eye[1] === 47) stage.view = this.lagoonView() // a phone held upright follows the boat
      const p = LAGOON.world(s.boat_x, s.boat_y), v = Math.hypot(s.boat_vx, s.boat_vy); g.position.set(p.x, Math.sin(stage.time * 1.1) * 0.04, p.z)
      if (v > 0.015) { const want = Math.atan2(s.boat_vx, -s.boat_vy); let d = want - this.boatTurn; d = Math.atan2(Math.sin(d), Math.cos(d)); this.boatTurn += d * damp(dt, 4) }
      g.rotation.set(0, this.boatTurn, -v * 0.1); g.scale.setScalar(1.55); this.rowing = 0.4 + v * 5
      if (v > 0.1 && (this.wakeT = (this.wakeT || 0) - dt) < 0) { this.wakeT = 0.45; stage.water.ring(p.x, p.z, 1.4) }
    } else if (!this.afterglow) {
      // Moored near the shop, drifting a little, always within earshot.
      const t = stage.time, a = SITE.s + (this.tall ? 6.4 : 7.8), c = canal(a + Math.sin(t * 0.07) * 0.8); g.scale.setScalar(1); this.rowing = 0.25
      g.position.set(c.x - (this.tall ? 0.2 : 0.7), Math.sin(t * 0.9) * 0.035, c.z); g.rotation.set(Math.sin(t * 0.6) * 0.01, Math.atan2(-c.tx, -c.tz) + 0.32 + Math.sin(t * 0.13) * 0.07, Math.sin(t * 0.7) * 0.02); this.boatTurn = 0
    }
  }

  // ---- Every frame
  update(dt, cursor) {
    const { s, sim, stage, people } = this; this.cursor = cursor
    // The tool goes where the player's hand is, and settles onto the water when it works.
    const sweep = this.findSweep(); this.sweeping = sweep.mine; const work = s.mode === 0 || s.mode === 3
    const target = sweep.mine ? sweep.at : Tray.world(cursor.x, cursor.y), low = cursor.down || sweep.mine; this.height += ((low ? 0.004 : 0.085) - this.height) * damp(dt, 22); target.y = TRAY.y + this.height
    this.at.lerp(target, damp(dt, sweep.mine || cursor.dragging ? 40 : 24))
    const want = sweep.mine ? sweep.turn : cursor.turn; let d = want - this.face; d = Math.atan2(Math.sin(d), Math.cos(d)); if (d > Math.PI / 2) d -= Math.PI; if (d < -Math.PI / 2) d += Math.PI; this.face += d * damp(dt, 13)
    const head = work && !s.held && this.paper.state === 'away' ? this.headFor() : null
    if (head !== this.head) { if (this.head) this.head.visible = false; this.head = head; if (head) head.visible = true }
    this.pole.visible = !!head
    if (head) { head.position.copy(this.at); head.rotation.set(0, SITE.turn + this.face, 0) }
    this.hands(dt, head)
    // Combs that nobody is holding.
    const c = s.comb; sweep.others.forEach((g, i) => { const m = this.ghosts[i] ??= (() => { const x = combMesh(c.tines > 1.5 ? c : { tines: 7, spacing: 0.085 }); this.group.add(x); return x })(); m.visible = true; m.position.copy(g.at).setY(TRAY.y + 0.003); m.rotation.y = SITE.turn + g.turn }); for (let i = sweep.others.length; i < this.ghosts.length; i++) this.ghosts[i].visible = false
    if (this.combShape !== c.tines + '/' + c.spacing) { this.combShape = c.tines + '/' + c.spacing; this.ghosts.forEach(g => this.group.remove(g)); this.ghosts = [] }
    for (const q of this.drops) { if (q.t > 1) { q.mesh.visible = false; continue } q.t += dt * 6.5; const k = Math.min(1, q.t); q.mesh.visible = k < 1; q.mesh.position.copy(Tray.world(q.x, q.y, q.high * (1 - k * k))); q.mesh.scale.set(q.r, q.r * (1.1 + k * 0.7), q.r); if (q.t >= 1) stage.tray.ring(q.x, q.y, 0.7 + q.r * 12) }
    this.movePaper(dt); this.pots(dt)
    for (const r of this.reveals) { r.t += dt; if (r.t > 0) this.paint(r.id, Math.min(1, r.t / r.span)) } this.reveals = this.reveals.filter(r => r.t < r.span)
    if (this.wash) { const w = this.wash; w.t += dt; const k = Math.min(1, w.t / w.seconds); for (const [i, id] of w.ids.entries()) { const q = Math.min(1, Math.max(0, k * 1.7 - i / w.ids.length * 0.7)); this.paint(id, Math.max(0, 1 - q) ** 1.5) } if (k >= 1) { for (const id of w.ids) stage.setSpot(id, { layer: -1 }); this.wash = null } }
    const given = shared.given; if (this.fresh !== false) { given.value = this.giving ? 420 : 0; this.fresh = false } else given.value = this.giving ? Math.min(420, given.value + dt * 34) : Math.max(0, given.value - dt * 110)
    this.lagoon(dt); this.row(dt)
    if (this.great) { const g = this.great; g.t += dt; g.u.k.value = Math.max(0, Math.min(1, (g.t - 1.6) / 5)); if (g.gone) { this.stage.scene.remove(g.m); g.m.geometry.dispose(); this.great = null } }
    for (const [name, id] of [['pim', K.PIM], ['sabela', K.SABELA], ['tov', K.TOV]]) if (people[name]) { const p = people[name]; p.group.visible = sim.has(id) && s.mode !== 1 && !this.tall; if (p.group.visible) { p.look = this.at; p.lean.set(0, 0, 0.15); p.update(dt) } }
    this.bits.update(dt, stage.eye, stage.look)
    shared.wet.value += (this.wet - shared.wet.value) * damp(dt, 0.9); this.bits.raining += (this.wet - this.bits.raining) * damp(dt, 1.2)
    if (stage.sky.goal !== this.hour) { stage.sky.goal = this.hour; this.hourLeft = 7 } if (this.hourLeft > 0) { this.hourLeft -= dt; stage.sky.toward(this.hour, damp(dt, this.hourSpeed * 2)); if ((this.bakeT = (this.bakeT || 0) - dt) < 0 || this.hourLeft <= 0) { this.bakeT = 0.5; stage.sky.bake() } }
  }
  /** Read the sim's list of moving things for combs in mid-stroke. */
  findSweep() {
    const { s, sim } = this, out = { mine: false, others: [] }; if (s.mode === 1 || !s.count) return out
    const marks = sim.marks(), list = []
    for (const m of s.motions) if (m.kind === K.GROW_SWEEP && m.t > 0 && m.pull > 0.05) { const o = m.mark * 12, len = marks[o + 6], x = marks[o + 2] + marks[o + 4] * len, y = marks[o + 3] + marks[o + 5] * len, inside = x > -0.12 && x < 1.62 && y > -0.12 && y < 1.12; if (inside && marks[o + 9] > 1.5) list.push({ mark: m.mark, at: Tray.world(x, y), turn: Math.atan2(marks[o + 5], marks[o + 4]) }) }
    const mine = list.find(l => l.mark === this.myMark); if (mine) { out.mine = true; out.at = mine.at; out.turn = mine.turn } out.others = list.filter(l => l !== mine).slice(0, 4); return out
  }
  hands(dt, head) {
    const p = this.people.neris; if (!p) return; const { s } = this
    const g = p.group, local = w => g.worldToLocal(w.clone()), shoulder = g.localToWorld(V(0, 1.42, 0.1)), tall = this.tall
    const rise = V(0, head && head.geometry.boundingBox ? 0.11 : 0.11, 0), tip = this.at.clone().add(rise)
    if (head) {
      // A long bamboo handle, so she can reach the far side without leaning on the bath.
      const d = shoulder.clone().sub(tip), len = d.length(); d.normalize(); const reach = Math.min(0.5, len * 0.6), grip = shoulder.clone().addScaledVector(d, -reach); grip.y = Math.max(grip.y - 0.12, TRAY.y + 0.2)
      const dir = grip.clone().sub(tip).normalize(); stretch(this.pole, tip, grip.clone().addScaledVector(dir, 0.3)); this.gripR = (this.gripR || grip.clone()).lerp(grip, damp(dt, 26)); p.aim.R = local(this.gripR)
      const second = grip.clone().addScaledVector(dir, -0.2); p.aim.L = tall ? local(S(-0.08, TRAY.y + 0.06, -0.53)) : local(S(-0.79, TRAY.y + 0.06, 0.3)); void second
    } else if (this.paper.state !== 'away' && this.paper.state !== 'fly' && this.pose) {
      // Both hands on the wet sheet, wherever it has got to.
      const c = this.pose, on = (x, y) => c.at.clone().add(V(x * c.scale, y * c.scale, 0.012).applyQuaternion(c.quat)), k = this.paper.state === 'held' ? 1 : this.paper.state === 'down' ? THREE.MathUtils.smoothstep(this.paper.t, 0.5, 1.4) : 1 - Math.min(1, this.paper.t / 0.4)
      const from = tall ? [S(-0.62, TRAY.y + 0.09, -0.5), S(-0.1, TRAY.y + 0.09, -0.5)] : [S(-0.74, TRAY.y + 0.09, 0.3), S(-0.74, TRAY.y + 0.09, -0.36)]
      const to = tall ? [on(0.64, 0.485), on(0.1, 0.485)] : [on(0.735, -0.02), on(0.62, 0.485)]
      p.aim.R = local(from[0].lerp(to[0], k)); p.aim.L = local(from[1].lerp(to[1], k)); p.mood = k
    } else { p.aim.R = local(tall ? S(-0.62, TRAY.y + 0.06, -0.53) : S(-0.79, TRAY.y + 0.06, -0.28)); p.aim.L = local(tall ? S(-0.1, TRAY.y + 0.06, -0.53) : S(-0.79, TRAY.y + 0.06, 0.3)) }
    const dx = this.at.x - g.position.x, dz = this.at.z - g.position.z, far = Math.hypot(dx, dz), side = local(this.at)
    const holding = !head && this.paper.state !== 'away'
    p.mood = holding ? p.mood ?? 0 : head && (this.cursor?.down || this.sweeping) ? -0.25 : 0; p.lean.lerp(holding ? V(0, 0, tall ? 0.1 : 0.42) : V(THREE.MathUtils.clamp(side.x * 0.35, -0.4, 0.4), THREE.MathUtils.clamp(side.x * 0.4, -0.5, 0.5), head ? THREE.MathUtils.clamp((far - 0.6) * 0.45, 0.05, 0.6) : 0.05), damp(dt, 5))
    p.look = this.glance > 0 ? this.stage.eye : s.held ? this.paper.pose?.at || this.pose?.at || this.at : this.at; this.glance = Math.max(0, (this.glance || 0) - dt); p.group.visible = s.mode !== 1 && this.stage.eye.distanceTo(g.position) < 60; if (p.group.visible) p.update(dt)
  }
  row(dt) {
    const p = this.people.osk; if (!p || !this.oar) return
    this.stroke = (this.stroke || 0) + dt * (0.5 + this.rowing * 2.2); const a = this.stroke, k = Math.min(1, this.rowing), sweep = Math.sin(a) * 0.42 * (0.35 + k), lift = Math.max(0, Math.cos(a)) * 0.22 * (0.4 + k)
    const pivot = V(0.62, 0.95, 2.05), blade = V(1.55, -0.35 + lift, 2.3 + sweep * 1.8), dir = pivot.clone().sub(blade).normalize(); this.oar.position.copy(blade); this.oar.quaternion.setFromUnitVectors(V(0, 1, 0), dir)
    const to = d => p.group.worldToLocal(this.stage.city.gondola.localToWorld(blade.clone().addScaledVector(dir, d))); const l = pivot.distanceTo(blade)
    p.aim.R = to(l + 0.86); p.aim.L = to(l + 0.5); p.lean.set(-0.15, sweep * 0.5, 0.1 + sweep * 0.35)
    p.look = this.s.mode === 1 ? this.stage.city.gondola.localToWorld(V(0, 0.4, -6)) : this.people.neris ? this.people.neris.group.position.clone().setY(1.95) : null; p.update(dt)
  }
  pots(dt) {
    const { s, stage, sim } = this, pots = stage.tray.pots; this.potKey ??= ''
    const key = Array.from(s.pots).join(); if (key !== this.potKey) { this.potKey = key; pots.forEach((g, i) => { const ink = s.pots[i]; g.visible = ink > 0; if (!ink) return; const c = [0, 1, 2].map(k => sim.wasm.game_ink(ink, k)); for (const m of [g.userData.ink, g.userData.drip]) { m.material.color.setRGB(...c); m.material.metalness = ink === 14 || ink === 15 ? 1 : 0 } }) }
    pots.forEach((g, i) => { const u = g.userData; u.base ??= g.position.y; u.lift += ((i === s.pot && !s.held ? 1 : 0) - u.lift) * damp(dt, 9); g.position.y = u.base + u.lift * 0.045 })
    // Pots that work by themselves hang over the bath on a cord.
    const n = sim.has(K.DRIPPER_TWO) ? 2 : sim.has(K.DRIPPER) ? 1 : 0
    while (this.leakers.length < n) { const g = new THREE.Group(), m = new Mason(); m.paint(MAT.ceramic, -2); m.lathe([[0, -0.012], [0.02, -0.01], [0.052, 0.018], [0.058, 0.055], [0.044, 0.082], [0.05, 0.092], [0.044, 0.096], [0.036, 0.08]], 22); m.paint(MAT.rope, -2); for (let k = 0; k < 3; k++) { const a = k * 2.094; m.tube([[Math.cos(a) * 0.048, 0.09, Math.sin(a) * 0.048], [0, 0.24, 0]], 0.0022, 4) } m.tube([[0, 0.24, 0], [0, 3.4, 0]], 0.003, 4); const mesh = own(m); g.add(mesh); g.userData = { to: Tray.world(0.4 + this.leakers.length * 0.7, 0.8, 0.3), tilt: 0 }; g.position.copy(g.userData.to); this.group.add(g); this.leakers.push(g) }
    for (const g of this.leakers) { const u = g.userData; g.visible = s.mode === 0 && !s.held; g.position.lerp(u.to, damp(dt, 5)); u.tilt *= Math.exp(-dt * 3); g.rotation.z = u.tilt * 0.5 + Math.sin(stage.time * 1.3 + g.id) * 0.03 }
  }
  /** The last sheet of all: as wide as the lagoon. */
  greatPaper(prints) {
    const g = new THREE.PlaneGeometry(LAGOON.w, LAGOON.h, 40, 30).rotateX(-Math.PI / 2), u = { prints: { value: prints }, k: { value: 0 }, time: shared.time }
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: 'uniform float k,time;varying vec2 q;varying float s;void main(){q=uv;vec3 p=position;float up=smoothstep(.0,1.,k*1.7-.7*uv.y);p.y+=.12+sin(uv.x*9.+time*1.3)*.25*up+sin(uv.y*7.-time)*.3*up+up*up*26.;p.z+=up*up*46.;s=.82+.18*cos(uv.x*9.+time*1.3);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: 'uniform sampler2D prints;uniform float k;varying vec2 q;varying float s;void main(){vec4 t=texture2D(prints,vec2(q.x,1.-q.y));float ink=smoothstep(.06,.4,t.a);vec3 cream=vec3(.86,.82,.73);vec3 under=mix(cream,t.rgb*t.rgb,ink*.97);vec3 back=mix(cream,t.rgb*t.rgb,ink*mix(.22,.97,smoothstep(.12,.5,k)));gl_FragColor=vec4((gl_FrontFacing?back:under)*s*1.5,1.);}' }))
    m.position.set(LAGOON.x, 0, LAGOON.z + LAGOON.h / 2); m.frustumCulled = false; this.stage.scene.add(m); this.great = { m, u, t: 0, gone: false }; return this.great
  }
  leak(which, x, y, ink) { const g = this.leakers[which]; if (g) { g.userData.to = Tray.world(x, y, 0.27); g.userData.tilt = 1 } this.drop(ink, x, y, 0.06, 0.26) }
}
void bank
