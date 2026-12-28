// The press: turns lists of marks into textures, at any size.
//
// The live bath is drawn every time the water changes. As marks pile up, the
// ones that have stopped moving are baked, always from the original list and
// never from an older picture, so a bath with four hundred marks is as crisp as
// a bath with four.
import * as THREE from '../../vendor/three.js'
import { MARBLE } from './marble.glsl.js'
import { K } from '../layout.js'

const VERT = /* glsl */`in vec3 position; out vec2 uv; void main() { uv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`
const FRAG = MARBLE + /* glsl */`
in vec2 uv;
out vec4 colour;
uniform vec2 origin;
uniform vec2 span;
uniform vec2 pixel;
uniform int samples;
void main() {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < samples; i++) {
    vec2 j = samples == 1 ? vec2(0.0) : samples == 4
      ? vec2(float(i & 1) * 0.5 - 0.25 + float(i >> 1) * 0.25 - 0.125, float(i >> 1) * 0.5 - 0.25 - float(i & 1) * 0.25 + 0.125)
      : fract(vec2(float(i) * 0.7548777 + 0.5, float(i) * 0.5698403 + 0.5)) - 0.5;
    sum += marble(origin + (uv + j * pixel) * span);
  }
  sum /= float(samples);
  colour = vec4(sqrt(max(sum.rgb, 0.0)), sum.a);
}
`

export class Press {
  constructor(renderer, sim, { width = 1536, recent = 40 } = {}) {
    this.renderer = renderer
    this.sim = sim
    this.recent = recent
    this.markTexture = new THREE.DataTexture(new Float32Array(K.MARKS * 12), K.MARKS * 3, 1, THREE.RGBAFormat, THREE.FloatType)
    this.printTexture = new THREE.DataTexture(new Float32Array(K.MARKS * 12), K.MARKS * 3, 1, THREE.RGBAFormat, THREE.FloatType)
    const swatches = new Float32Array(32 * 4)
    for (let i = 0; i <= K.INKS; i++) {
      for (let c = 0; c < 3; c++) swatches[i * 4 + c] = sim.wasm.game_ink(i, c)
      swatches[i * 4 + 3] = sim.wasm.game_ink(i, 3) / 8
    }
    this.inks = new THREE.DataTexture(swatches, 32, 1, THREE.RGBAFormat, THREE.FloatType)
    this.inks.needsUpdate = true
    this.scene = new THREE.Scene()
    this.camera = new THREE.Camera()
    this.material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        marks: { value: this.markTexture }, inks: { value: this.inks }, baked: { value: null }, hasBaked: { value: false },
        row: { value: 0 }, first: { value: 0 }, count: { value: 0 }, paper: { value: new THREE.Color(0.86, 0.82, 0.74) },
        origin: { value: new THREE.Vector2() }, span: { value: new THREE.Vector2() }, pixel: { value: new THREE.Vector2() }, samples: { value: 1 }
      }
    })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material)
    quad.frustumCulled = false
    this.scene.add(quad)
    this.setQuality(width)
    this.bakedCount = 0
    this.bakedFor = -1
    this.job = null
    this.seen = -1
  }
  setQuality(width) {
    this.live?.dispose(); this.bakes?.forEach(b => b.dispose())
    const target = (w, h, mips) => new THREE.WebGLRenderTarget(w, h, {
      type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: mips,
      minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter
    })
    this.live = target(width, Math.round(width / 1.5), true)
    this.live.texture.anisotropy = 8
    const w = Math.round(width * 1.4)
    this.bakes = [target(w, Math.round(w * 1.6 / 2.1), false), target(w, Math.round(w * 1.6 / 2.1), false)]
    this.bakedCount = 0; this.job = null; this.seen = -1
  }
  get texture() { return this.live.texture }

  draw(target, { marks = this.markTexture, first = 0, count, baked = null, origin = [0, 0], span = [1.5, 1], samples = 1, layer = 0, scissor }) {
    const { renderer, material: { uniforms: u } } = this
    u.marks.value = marks; u.first.value = first; u.count.value = count
    u.baked.value = baked; u.hasBaked.value = !!baked
    u.origin.value.fromArray(origin); u.span.value.fromArray(span)
    u.pixel.value.set(1 / target.width, 1 / target.height); u.samples.value = samples
    const before = renderer.getRenderTarget(), auto = renderer.autoClear
    renderer.autoClear = false
    if (scissor) { target.scissorTest = true; target.scissor.set(...scissor) } else target.scissorTest = false
    renderer.setRenderTarget(target, layer)
    renderer.render(this.scene, this.camera)
    renderer.setRenderTarget(before)
    renderer.autoClear = auto
  }

  /** Redraw the live bath if the water moved. Call once a frame. */
  update() {
    const { s } = this.sim
    if (s.bath_id !== this.bakedFor) { this.bakedFor = s.bath_id; this.bakedCount = 0; this.job = null }
    if (s.touched === this.seen && !this.job) return false
    const changed = s.touched !== this.seen
    this.seen = s.touched
    const n = s.count
    if (changed) {
      this.markTexture.image.data.set(this.sim.marks().subarray(0, Math.max(1, n) * 12))
      this.markTexture.needsUpdate = true
    }
    let settled = this.sim.wasm.game_settled(this.sim.game)
    const data = this.markTexture.image.data
    for (let i = 0; i < settled; i++) if (data[i * 12] === K.MARK_DIP) settled = i
    if (this.bakedCount > settled) { this.bakedCount = 0; this.job = null }
    if (this.job && this.job.count > settled) this.job = null
    if (!this.job && settled - this.bakedCount > this.recent * 0.6) this.job = { count: settled, at: 0 }
    if (this.job) this.bakeSome()
    if (changed) this.draw(this.live, { first: this.bakedCount, count: n, baked: this.bakedCount ? this.bakes[0].texture : null })
    return changed
  }
  /** Pull a finished print from its recipe. Paper is laid face down, so a print is the bath's mirror image. */
  pull(target, layer, floats, count, samples = 8, scissor) {
    this.printTexture.image.data.set(floats.subarray(0, count * 12)); this.printTexture.needsUpdate = true
    this.draw(target, { marks: this.printTexture, count, layer, samples, scissor, origin: [1.5, 0], span: [-1.5, 1] })
  }
  bakeSome() {
    // A few strips a frame keeps the worst frame short.
    const target = this.bakes[1], strips = 8, h = Math.ceil(target.height / strips)
    this.draw(target, { count: this.job.count, origin: [-0.3, -0.3], span: [2.1, 1.6], samples: 4, scissor: [0, this.job.at * h, target.width, h] })
    if (++this.job.at === strips) {
      this.bakes.reverse()
      this.bakedCount = this.job.count
      this.job = null
    }
  }
}
