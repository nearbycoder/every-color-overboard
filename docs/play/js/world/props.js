// Things that hands hold: combs, brushes, paper, coins, an oar.
import * as THREE from '../../vendor/three.js'
import { Mason, MAT } from './mason.js'
import { cityMaterial, shared } from './surface.js'
import { TRAY } from './tray.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const own = m => { const mesh = new THREE.Mesh(m.geometry(), cityMaterial()); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; return mesh }

/** A comb exactly as wide, and with exactly as many teeth, as the sim says. It travels along +x. */
export function combMesh({ tines, spacing }) {
  const m = new Mason(), half = (tines - 1) * spacing / 2, W = Math.max(half + 0.03, 0.05), thick = tines > 15 ? 0.0028 : tines > 5 ? 0.0045 : 0.006
  m.paint(MAT.wood, -2); m.seed = 0.35
  m.box(-0.014, 0.07, -W, 0.014, 0.115, W); m.box(-0.02, 0.105, -W * 0.92, 0.02, 0.122, W * 0.92)
  m.paint(tines > 15 ? MAT.gold : MAT.wood, -2)
  for (let i = 0; i < tines; i++) { const z = i * spacing - half; m.tube([[0, 0.075, z], [0, 0.02, z], [0, -0.012, z]], t => thick * (1 - t * 0.55), 5) }
  return own(m)
}
export function stickMesh(kind) {
  const m = new Mason()
  if (kind === 'brush') {
    m.paint(MAT.rope, -2); m.at(0, 0, 0, 0, () => m.lathe([[0.002, 0.004], [0.017, 0.03], [0.024, 0.062], [0.019, 0.09], [0.012, 0.1]], 12))
    m.paint(MAT.leather, -2); m.lathe([[0.0125, 0.092], [0.0135, 0.1], [0.0135, 0.118], [0.012, 0.125]], 10)
  } else if (kind === 'eddy') { m.paint(MAT.wood, -2); m.lathe([[0, -0.01], [0.012, 0], [0.014, 0.05], [0.01, 0.12]], 10) } else { m.paint(MAT.iron, -2); m.lathe([[0.0008, -0.006], [0.003, 0.03], [0.004, 0.1], [0.007, 0.12]], 8) }
  return own(m)
}
/** One metre of bamboo along +y, to be stretched between two points. */
export function poleMesh(radius = 0.0095) {
  const m = new Mason(); m.paint(MAT.straw, -2); m.seed = 0.5
  const p = []; for (let i = 0; i <= 24; i++) p.push([radius * (i % 6 === 0 ? 1.3 : 1) * (1.05 - i / 24 * 0.2), i / 24])
  m.lathe(p, 8); return own(m)
}
export function stretch(mesh, a, b) { const d = b.clone().sub(a), n = d.length(); mesh.position.copy(a); mesh.scale.set(1, n, 1); mesh.quaternion.setFromUnitVectors(V(0, 1, 0), d.divideScalar(n || 1)) }

export function oarMesh() {
  const m = new Mason(); m.paint(MAT.wood, -2); m.seed = 0.4
  m.tube([[0, 0, 0], [0, 3.9, 0]], t => 0.026 - t * 0.006, 8); m.box(-0.085, -0.72, -0.011, 0.085, 0.05, 0.011)
  return own(m)
}
export function dishMesh() {
  const m = new Mason(); m.paint(MAT.gold, -2); m.seed = 0.2
  m.lathe([[0, 0.008], [0.07, 0.01], [0.105, 0.035], [0.115, 0.036], [0.112, 0.028], [0.075, 0], [0, 0]], 28); return own(m)
}

/** The paper: laid down, taken by the water, and peeled up toward the light. */
export class Paper {
  constructor(sheet) {
    this.rows = 26; this.cols = 8
    const g = this.g = new THREE.PlaneGeometry(1, 1, this.cols, this.rows)
    const mat = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, roughness: 0.7, clearcoat: 0.12, clearcoatRoughness: 0.4, envMapIntensity: 0.7, specularIntensity: 0.25 })
    this.wet = { value: 1 }
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, { sheet: { value: sheet }, wetness: this.wet, detail: shared.detail })
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=uv;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; uniform sampler2D sheet; uniform float wetness; uniform sampler2D detail;')
        .replace('#include <color_fragment>', /* glsl */`
          float tooth=texture2D(detail,vP*vec2(3.,2.)).a; vec3 cream=vec3(.86,.82,.73)*(.94+.1*tooth); diffuseColor.rgb=cream; float inkA=0.;
          if(!gl_FrontFacing){ vec4 t=texture2D(sheet,vec2(1.-vP.x,vP.y)); inkA=smoothstep(.06,.4,t.a); diffuseColor.rgb=mix(cream,t.rgb*t.rgb,inkA*.97); }
          else { vec4 t=texture2D(sheet,vP); diffuseColor.rgb=mix(cream,t.rgb*t.rgb*.8+.12,smoothstep(.06,.4,t.a)*.16*wetness); } diffuseColor.rgb*=.62;`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*.3;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.8,.5,wetness*(.4+.6*inkA));')
    }
    this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false
    this.state = 'away'; this.t = 0; this.fly = 0
  }
  /** Shape from two numbers: `drop` 1..0 above the bath, `peel` 0..1 off it, `up` 0..1 into the reader's hands. */
  shape(drop, peel, up, pose, sway = 0) {
    const p = this.g.attributes.position, n = this.g.attributes.normal, R = 0.2, H = TRAY.h, W = TRAY.w, pts = [], nor = []
    const at = peel * H * 1.02
    for (let j = 0; j <= this.rows; j++) {
      const s = j / this.rows * H; let y, z, ny, nz
      if (s >= at) { y = drop * 0.55 + Math.sin(s / H * Math.PI) * -0.05 * Math.min(1, drop * 4) + 0.004; z = 0.5 - s; ny = 1; nz = 0 } else {
        const a = Math.min((at - s) / R, 1.95), arc = a * R, rest = at - s - arc
        // Walk back along the lifted part: round the roll, then straight.
        z = 0.5 - at + R * Math.sin(a) + rest * Math.cos(a); y = 0.004 + R * (1 - Math.cos(a)) + rest * Math.sin(a); ny = Math.cos(a); nz = -Math.sin(a)
      }
      pts.push([y, z]); nor.push([ny, nz])
    }
    const e = up * up * (3 - 2 * up), q = pose.quat
    for (let j = 0; j <= this.rows; j++) for (let i = 0; i <= this.cols; i++) {
      const k = j * (this.cols + 1) + i, u = i / this.cols - 0.5, s = 1 - j / this.rows, row = this.rows - j
      const a = V(TRAY.x + u * W, TRAY.y + pts[row][0], TRAY.z + pts[row][1]), b = V(u * W * pose.scale, (0.5 - s) * -1 * H * pose.scale, Math.sin(u * 3.1 + sway) * 0.018 + Math.cos(s * 4 + sway * 0.7) * 0.014).applyQuaternion(q).add(pose.at)
      a.lerp(b, e); p.setXYZ(k, a.x, a.y, a.z); void nor; void n
    }
    p.needsUpdate = true; this.g.computeVertexNormals()
  }
}

/** Small bright things in the air: coins, confetti, petals, rain. */
export class Bits {
  constructor(scene) {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc34d, metalness: 1, roughness: 0.28 })
    this.coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.017, 0.017, 0.0042, 14), gold, 40); this.coins.castShadow = true
    const paper = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 })
    this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.055, 0.085), paper, 420)
    const rain = new THREE.MeshBasicMaterial({ color: 0xaebfe0, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide })
    this.rain = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.0075, 0.62), rain, 1400)
    for (const m of [this.coins, this.confetti, this.rain]) { m.frustumCulled = false; m.visible = false; scene.add(m) }
    const c = new THREE.Color(); for (let i = 0; i < 420; i++) this.confetti.setColorAt(i, c.setHSL([0.62, 0.02, 0.12, 0.42, 0.93][i % 5], 0.75, 0.45))
    this.live = []; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.one = V(1, 1, 1); this.partyTime = 0; this.raining = 0; this.seed = Array.from({ length: 1400 }, () => [Math.random(), Math.random(), Math.random(), Math.random()])
  }
  toss(from, to, n, landed) { for (let i = 0; i < n && this.live.length < 40; i++) this.live.push({ from: from.clone().add(V(Math.random() * 0.4, Math.random() * 0.2, Math.random() * 0.4)), to: to.clone().add(V((Math.random() - 0.5) * 0.1, 0.02, (Math.random() - 0.5) * 0.1)), t: -i * 0.07, spin: Math.random() * 20, high: 0.5 + Math.random() * 0.5, landed: i === 0 ? landed : null }) }
  update(dt, eye, look) {
    this.coins.visible = this.live.length > 0; let n = 0
    for (const c of this.live) {
      c.t += dt * 1.5; if (c.t < 0) continue
      const t = Math.min(1, c.t), p = c.from.clone().lerp(c.to, t); p.y += Math.sin(t * Math.PI) * c.high
      if (c.t >= 1 && c.landed) { c.landed(); c.landed = null }
      this.q.setFromEuler(new THREE.Euler(c.t < 1 ? c.spin + c.t * 17 : 0.1, c.spin, 0)); this.m.compose(p, this.q, this.one); this.coins.setMatrixAt(n++, this.m)
    }
    this.live = this.live.filter(c => c.t < 1.9); this.coins.count = n; this.coins.instanceMatrix.needsUpdate = true
    this.partyTime = Math.max(0, this.partyTime - dt); this.confetti.visible = this.partyTime > 0
    const ahead = look.clone().sub(eye).setY(0).normalize(), T = shared.time.value
    if (this.confetti.visible) {
      const c = eye.clone().addScaledVector(ahead, 5)
      for (let i = 0; i < 420; i++) { const [a, b, e, f] = this.seed[i], y = ((b * 9 - T * (0.55 + e * 0.5)) % 9 + 9) % 9; this.q.setFromEuler(new THREE.Euler(T * (2 + e * 4) + a * 9, T * (1 + f * 3), f * 6)); this.m.compose(V(c.x + (a - 0.5) * 14 + Math.sin(T + f * 9) * 0.4, c.y - 4.5 + y, c.z + (f - 0.5) * 12), this.q, this.one); this.confetti.setMatrixAt(i, this.m) }
      this.confetti.instanceMatrix.needsUpdate = true
    }
    this.rain.visible = this.raining > 0.01; this.rain.material.opacity = 0.34 * this.raining
    if (this.rain.visible) {
      const yaw = Math.atan2(ahead.x, ahead.z); this.q.setFromEuler(new THREE.Euler(0, yaw, 0.05, 'YXZ'))
      for (let i = 0; i < 1400; i++) { const [a, b, e, f] = this.seed[i], q = 2.4 + f * 14, wide = (a - 0.5) * (4 + q * 1.5), y = ((b * 11 - T * (13 + e * 5)) % 11 + 11) % 11; this.m.compose(V(eye.x - ahead.z * wide + ahead.x * q, eye.y - 5 + y, eye.z + ahead.x * wide + ahead.z * q), this.q, this.one); this.rain.setMatrixAt(i, this.m) }
      this.rain.instanceMatrix.needsUpdate = true
    }
  }
}
