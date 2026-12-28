// The stage: owns the renderer, the light, the camera, and what is on it.
import * as THREE from '../../vendor/three.js'
import { shared, makeDetail, SPOTS } from './surface.js'
import { City, bank, canal } from './city.js'
import { Sky } from './sky.js'
import { Water } from './water.js'
import { Post } from './post.js'
import { Folk } from './folk.js'
import { Press } from './press.js'
import { K } from '../layout.js'
import { Tray, TRAY, SITE, S, moor } from './tray.js'

export const TIERS = {
  low: { ratio: 1.6, max: 1280, shadow: 1024, ao: false, samples: 0, mirror: 0.32, bath: 1024, print: 256, recent: 28 },
  medium: { ratio: 1.5, max: 1700, shadow: 2048, ao: false, samples: 4, mirror: 0.45, bath: 1536, print: 384, recent: 40 },
  high: { ratio: 2, max: 2600, shadow: 4096, ao: true, samples: 4, mirror: 0.6, bath: 2048, print: 512, recent: 48 }
}

export class Stage {
  constructor(canvas, sim, tierName = 'high') {
    this.sim = sim; this.tierName = tierName; const tier = this.tier = TIERS[tierName]
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(40, 1, 0.08, 700)
    makeDetail(r, tierName === 'low' ? 512 : 1024)
    this.press = new Press(r, sim, { width: tier.bath, recent: tier.recent })
    this.prints = new THREE.WebGLArrayRenderTarget(tier.print, tier.print, SPOTS, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, anisotropy: 4 })
    shared.prints.value = this.prints.texture
    // The sheet in her hands is looked at closely, so it has a picture of its own.
    const wide = Math.round(tier.bath * 0.75); this.sheet = new THREE.WebGLRenderTarget(wide, Math.round(wide / 1.5), { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false, anisotropy: 8 })
    this.sky = new Sky(r, this.scene, tier.shadow)
    this.city = new City(); this.scene.add(this.city.group); this.folk = new Folk(this.scene, tierName)
    this.water = new Water(r, tier.mirror); this.scene.add(this.water.mesh)
    this.tray = new Tray(this.press); this.scene.add(this.tray.group); this.moor(0)
    this.post = new Post(r, tier)
    this.time = 0; this.frame = 0
    this.shift = 0; this.eye = new THREE.Vector3(); this.look = new THREE.Vector3(); this.fov = 40
    this.view = null
    this.resize()
  }
  resize(w = innerWidth, h = innerHeight) {
    const ratio = Math.min(devicePixelRatio || 1, this.tier.ratio, this.tier.max / Math.max(w, h) * 1.0 || 1)
    this.w = w; this.h = h; this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false)
    const pw = Math.round(w * ratio), ph = Math.round(h * ratio); this.post.resize(pw, ph); this.water.resize(pw, ph)
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix()
  }
  /** Draw the sheet that was just lifted. It is still face down, so this can take a few frames. */
  hold() { this.pulling = 0; this.pull() }
  pull(strips = 8) {
    if (this.pulling === undefined || this.pulling >= strips) return; const { width: w, height: h } = this.sheet, n = this.sim.s.sheets[K.SHEET_HELD].count, tall = Math.ceil(h / strips)
    this.press.pull(this.sheet, 0, this.sim.sheet(K.SHEET_HELD), n, 10, [0, this.pulling++ * tall, w, tall])
  }
  /** Named camera places, adapted to the shape of the screen. */
  trayView() {
    const a = this.w / this.h
    if (a >= 1) {
      const wide = Math.min(1, (a - 1) / 0.78)
      return { eye: S(0.16, 2.6, 1.9).toArray(), look: S(0.12, 1.55, -1.42).toArray(), fov: 51 - 2.5 * wide, shift: this.inset || 0 }
    }
    const k = Math.min(1, (1 - a) / 0.54)
    return { eye: S(0.06, 3.0 + k * 0.62, 2.2 - k * 0.3).toArray(), look: S(0.04, 1.75 - k * 0.62, -0.9).toArray(), fov: 50 + k * 8, shift: (this.inset || 0) + (this.sim.s.held ? this.h * 0.2 : 0) }
  }
  /** Tow the shop to a place along the canal. */
  moor(s) { if (SITE.s === s && this.moored) return; this.moored = true; moor(s); this.tray.settle() }
  placeView(id) {
    const p = this.city.places[id], v = p.view, a = this.w / this.h, far = a < 1 ? 1.35 : 1
    if (v.at) return { eye: v.at, look: v.look, fov: 40 * far }
    if (v.side === 0) { const c = canal(Math.max(2, v.s - v.dist * far)); return { eye: [c.x + 0.6, v.high, c.z], look: [p.origin.x, Math.max(1.3, p.origin.y), p.origin.z], fov: 42 } }
    const q = bank(Math.max(1.5, v.s - v.dist * 0.72 * far), v.side, -canal(v.s).half * 1.25); return { eye: [q.x, v.high, q.z], look: [p.origin.x, p.origin.y, p.origin.z], fov: 44 }
  }
  jump(view) { this.eye.set(...view.eye); this.look.set(...view.look); this.fov = view.fov; this.shift = view.shift || 0; this.view = view; this.vel = 0 }
  update(dt) {
    this.time += dt; shared.time.value = this.time
    this.city.update(this.time); this.folk.update(dt, this.eye, this.calm)
    if (this.view) {
      const k = 1 - Math.exp(-dt * (this.view.speed || 4.2))
      this.eye.lerp(new THREE.Vector3(...this.view.eye), k); this.look.lerp(new THREE.Vector3(...this.view.look), k); this.fov += (this.view.fov - this.fov) * k; this.shift += ((this.view.shift || 0) - this.shift) * k
    }
    const c = this.camera; c.position.copy(this.eye); c.lookAt(this.look); if (c.fov !== this.fov || this.lens !== this.shift + this.w / this.h) { c.fov = this.fov; this.lens = this.shift + this.w / this.h; c.setViewOffset(this.w, this.h, 0, this.shift, this.w, this.h) } c.updateMatrixWorld()
  }
  render() {
    const r = this.renderer; r.info.reset()
    this.press.update(); this.pull()
    const d = this.eye.distanceTo(S(TRAY.x, TRAY.y, TRAY.z)), centre = new THREE.Vector3().subVectors(this.look, this.eye).setY(0).normalize()
    // Near the tray the shadow map covers the quay finely; further off it opens up.
    const radius = this.shadowRadius ?? (d < 5 ? 26 : 38)
    this.sky.follow(centre.multiplyScalar(radius * 0.72).add(this.eye), radius)
    if (this.frame++ % 2 === 0 || this.still) r.shadowMap.needsUpdate = true
    this.water.reflect(this.scene, this.camera, [this.tray.group])
    this.post.uOut.exposure.value = this.sky.now.exposure
    this.post.render(this.scene, this.camera, this.time)
  }
  setSpot(id, { layer = -1, reach = 0, district = 0, scale = 0.2, offset = [0, 0], spreadReach = 0 }) {
    const d = shared.spots.value.image.data, o = id * 12, p = this.city.places[id]?.origin || new THREE.Vector3()
    d.set([layer, reach, district, scale, p.x, p.y, p.z, 0, offset[0], offset[1], spreadReach, 0], o); shared.spots.value.needsUpdate = true
  }
}
