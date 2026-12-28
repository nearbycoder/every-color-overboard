// Lacuna. One canal runs from the shop's quay, through the alley, the market
// and the grand canal, and opens into the lagoon. The camera at the tray looks
// straight down it, so colour is always seen travelling away into the distance.
import * as THREE from '../../vendor/three.js'
import { Mason, MAT, random } from './mason.js'
import { house, bridge, umbrella, boat, dome, awning, roof } from './houses.js'
import { cityMaterial, depthMaterial } from './surface.js'

const curve = new THREE.CatmullRomCurve3([
  [-0.5, 6], [-0.5, -4], [-0.9, -15], [-3.4, -28], [-8, -44], [-10.5, -62], [-8, -84], [-1, -108], [7, -132], [11, -158], [12, -190]
].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal')
const LENGTH = curve.getLength()
const widths = [[0, 3.7], [22, 3.7], [36, 5.2], [70, 6], [92, 8.4], [150, 11], [172, 16], [205, 40]]

/** Where the canal is `s` metres from the shop: position, direction, half width. */
export function canal(s) {
  const u = Math.min(0.9999, Math.max(0, (s + 7) / LENGTH)), p = curve.getPointAt(u), t = curve.getTangentAt(u)
  let half = widths[0][1]
  for (let i = 1; i < widths.length; i++) if (s > widths[i - 1][0]) {
    const [a, ha] = widths[i - 1], [b, hb] = widths[i], k = Math.min(1, (s - a) / (b - a))
    half = ha + (hb - ha) * k * k * (3 - 2 * k)
  }
  return { x: p.x, z: p.z, tx: t.x, tz: t.z, half }
}
/** A point beside the canal. side 1 is the right bank. `out` is metres inland. */
export function bank(s, side, out) {
  const c = canal(s), nx = -c.tz * side, nz = c.tx * side
  return { x: c.x + nx * (c.half + out), z: c.z + nz * (c.half + out), turn: Math.atan2(-nx, -nz), nx, nz }
}

export const QUAY = 0.62
/** Height of the land. Two hills stand behind the houses. */
export function land(x, z) {
  const hill = (cx, cz, r, h) => { const d = Math.hypot(x - cx, (z - cz)) / r; return d < 1 ? h * (0.5 + 0.5 * Math.cos(d * Math.PI)) : 0 }
  // The streets by the water stay level: a hill only starts behind the first row of houses.
  let near = 1e9; for (const c of (land.line ??= Array.from({ length: 95 }, (_, i) => canal(i * 2)))) near = Math.min(near, Math.hypot(x - c.x, z - c.z) - c.half)
  const k = Math.min(1, Math.max(0, (near - 9) / 24)), foot = k * k * (3 - 2 * k)
  return QUAY + foot * (hill(52, -104, 62, 31) + hill(-62, -96, 50, 17) + hill(74, -40, 40, 12))
}

// Every place that can wear a print, in the order of src/city.blood.
// `at` is [metres along the canal, side, metres inland].
export const PLACES = [
  { kind: 'awning', at: [8.6, 1, 1.7] }, { kind: 'boat', at: [9, 0, 0], osk: true }, { kind: 'house', at: [15.2, 1, 1.6] }, { kind: 'house', at: [9.4, -1, 1.5] }, { kind: 'umbrella', at: [3.6, 1, 1.15] },
  { kind: 'washing', at: [18.5, 0, 0] }, { kind: 'awning', at: [16.4, -1, 1.5] }, { kind: 'house', at: [22, 1, 1.5] }, { kind: 'birds', at: [13, 1, 0] }, { kind: 'bridge', at: [27.5, 0, 0] },
  { kind: 'stall', at: [33.5, 1, 1.4] }, { kind: 'boat', at: [41.5, 0, 2.4] }, { kind: 'house', at: [40.5, 1, 3.4], grand: true }, { kind: 'umbrellas', at: [36, -1, 1.4] }, { kind: 'boat', at: [46, 0, -2.6], canopy: true },
  { kind: 'house', at: [44, -1, 3.2] }, { kind: 'awning', at: [51.5, -1, 3.2] }, { kind: 'crowd', at: [48, 1, 1.6] }, { kind: 'house', at: [50.5, 1, 3.4] }, { kind: 'house', at: [59, -1, 3.2] }, { kind: 'bunting', at: [56, 0, 0] },
  { kind: 'house', at: [59.5, 1, 3.4], grand: true }, { kind: 'bridge', at: [68, 0, 0], big: true }, { kind: 'birds', at: [53, -1, 0] },
  { kind: 'house', at: [79, 1, 3], grand: true, tall: 14 }, { kind: 'house', at: [78, -1, 3], grand: true, tall: 13 }, { kind: 'boat', at: [80, 0, 4], canopy: true }, { kind: 'house', at: [90.5, 1, 3], grand: true, tall: 12 },
  { kind: 'house', at: [90, -1, 3], grand: true, tall: 14.5 }, { kind: 'curtain', at: [96, -1, 1.4] }, { kind: 'umbrellas', at: [85, -1, 1.2] }, { kind: 'house', at: [102, 1, 3], grand: true, tall: 15 }, { kind: 'house', at: [103, -1, 3], grand: true, tall: 12.5 },
  { kind: 'boats', at: [97, 0, -5] }, { kind: 'house', at: [113.5, 1, 3], grand: true, tall: 13 }, { kind: 'house', at: [115, -1, 3], grand: true, tall: 14 }, { kind: 'crowd', at: [108, 1, 1.4] }, { kind: 'tower', at: [126, 1, 7] },
  { kind: 'house', at: [127, -1, 3], grand: true, tall: 13.5 }, { kind: 'flags', at: [120, 0, 0] }, { kind: 'dome', at: [138, 1, 16] }, { kind: 'hilldome', at: [52, -104, 0] },
  { kind: 'boat', at: [168, 0, 6], sail: 7 }, { kind: 'boat', at: [180, 0, -10], sail: 9 }, { kind: 'umbrellas', at: [150, 1, 1.5] }, { kind: 'house', at: [150, -1, 3], grand: true, tall: 12 }, { kind: 'lighthouse', at: [-30, -188, 0] }, { kind: 'boat', at: [174, 0, 20], sail: 6 },
  { kind: 'house', at: [152, 1, 5], grand: true, tall: 11 }, { kind: 'chapel', at: [58, -205, 0] }, { kind: 'boats', at: [160, 0, -8] }, { kind: 'birds', at: [160, 1, 0] }, { kind: 'house', at: [163, -1, 4], grand: true, tall: 12 }, { kind: 'kites', at: [166, 0, 0] }, { kind: 'boat', at: [190, 0, 4], sail: 11 }, { kind: 'gate', at: [186, 0, 0] }
]

const SWAY = `float k=smoothstep(0.,1.,uv.y); transformed.xz+=vec2(sin(time*1.3+position.z*.8+position.x),cos(time*1.1+position.x*.7))*.03;`
const HANG = /* glsl */`float hang=clamp((vMetre.y<0.?-vMetre.y:0.),0.,2.); transformed+=vec3(sin(time*1.7+position.x*1.3)*.09,abs(sin(time*2.1+position.z))*.03,cos(time*1.4+position.x*.9)*.16)*hang;`

export class City {
  constructor() {
    this.group = new THREE.Group()
    this.places = PLACES.map(() => ({ origin: new THREE.Vector3(), scale: 0.22, view: null }))
    this.boats = []
    const near = new Mason(), far = new Mason(), cloth = new Mason(), rnd = random(20260)
    this.near = near; this.far = far; this.cloth = cloth; this.rnd = rnd
    this.quays(near)
    this.dressPlaces(near, cloth)
    this.poles(near)
    this.fillStreets(near)
    this.hills(far)
    this.greenery(near)
    const add = (m, options = {}) => {
      if (!m.index.length) return
      const mesh = new THREE.Mesh(m.geometry(), cityMaterial(options))
      if (options.move) mesh.customDepthMaterial = depthMaterial(options)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      this.group.add(mesh)
      return mesh
    }
    this.meshes = { near: add(near), far: add(far), cloth: add(cloth, { move: HANG }) }
    this.meshes.far.castShadow = true
    void SWAY
  }

  /** Where the walls stop is remembered so that filler houses fit around them. */
  dressPlaces(m, cloth) {
    this.taken = []
    PLACES.forEach((p, id) => {
      const [s, side, out] = p.at, place = this.places[id], rnd = random(id * 97 + 5)
      const b = p.kind === 'hilldome' || p.kind === 'lighthouse' || p.kind === 'chapel' ? null : bank(s, side || 1, out)
      const c = b && canal(s)
      place.scale = 0.2
      const reserve = w => this.taken.push([s - w / 2, s + w / 2, side])
      if (p.kind === 'house' || p.kind === 'awning') {
        const grand = p.grand, w = grand ? 9.6 + rnd() * 1.4 : p.kind === 'awning' ? 6.2 : 5.6 + rnd(), h = p.tall || (grand ? 11.5 : 7.6 + rnd() * 2.4), d = grand ? 9 : 6.5
        reserve(w + 0.3)
        m.at(b.x + Math.cos(b.turn) * -w / 2, 0, b.z + Math.sin(b.turn) * w / 2, b.turn, () => {
          if (p.kind === 'awning') {
            house(m, rnd, { w, h, d, floors: 3, spot: id, spread: 0.45, shop: true, awningSpot: id })
            this.shopfront(m, w)
          } else house(m, rnd, { w, h, d, floors: grand ? 3 : 3, spot: id, spread: 0, grand, style: grand ? ['ogee', 'pointed', 'round'][id % 3] : undefined })
        })
        place.origin.set(b.x, p.kind === 'awning' ? 3 : h * 0.42, b.z)
        place.scale = grand ? 0.135 : p.kind === 'awning' ? 0.36 : 0.2
        place.view = { s, side, dist: grand ? 15 : 9, high: grand ? 6 : 3.4 }
      } else if (p.kind === 'boat' || p.kind === 'boats') {
        const n = p.kind === 'boats' ? 4 : 1
        for (let i = 0; i < n; i++) {
          const bm = new Mason(); bm.seed = rnd()
          boat(bm, id, { length: p.sail ? 7 + p.sail * 0.3 : 6.2, beam: p.sail ? 2.2 : 1.35, high: p.sail ? 1.4 : 1, canopy: p.canopy || (n > 1 && i % 2 === 0), sail: p.sail || false, gondola: !p.sail })
          const mesh = new THREE.Mesh(bm.geometry(), cityMaterial()); mesh.castShadow = mesh.receiveShadow = true
          const t = canal(s + i * 5.5), off = p.at[2] + (n > 1 ? (i % 2 ? 2.2 : -1) : 0)
          mesh.position.set(t.x - t.tz * off, 0, t.z + t.tx * off); mesh.rotation.y = Math.atan2(-t.tx, -t.tz) + (i % 2) * 0.2
          mesh.userData = { phase: rnd() * 9, home: mesh.position.clone(), turn: mesh.rotation.y, osk: p.osk }
          this.boats.push(mesh); this.group.add(mesh)
          if (p.osk) this.gondola = mesh
        }
        const t = canal(s); place.origin.set(t.x - t.tz * p.at[2], 0.4, t.z + t.tx * p.at[2]); place.scale = p.sail ? 0.16 : 0.34; place.moving = true
        place.view = { s, side: 0, dist: p.sail ? 18 : 9, high: p.sail ? 5 : 3 }
      } else if (p.kind === 'umbrella' || p.kind === 'umbrellas') {
        const n = p.kind === 'umbrella' ? 1 : 4
        for (let i = 0; i < n; i++) { const q = bank(s + (i - (n - 1) / 2) * 3, side, out); m.at(0, QUAY, 0, 0, () => { umbrella(m, q.x, q.z, id, 1.35, 2.5, i); this.table(m, q.x + 0.1, q.z + 0.2, id) }) }
        place.origin.set(b.x, 2.7, b.z); place.scale = 0.42; place.view = { s, side, dist: 9, high: 3.6 }
      } else if (p.kind === 'stall') {
        reserve(0)
        for (let i = 0; i < 3; i++) { const q = bank(s + (i - 1) * 3.3, side, out); m.at(q.x, QUAY, q.z, q.turn, () => this.stall(m, id, rnd)) }
        place.origin.set(b.x, 2.6, b.z); place.scale = 0.4; place.view = { s, side, dist: 9, high: 3.4 }
      } else if (p.kind === 'washing' || p.kind === 'bunting' || p.kind === 'flags') {
        const lines = p.kind === 'washing' ? 2 : p.kind === 'bunting' ? 4 : 4
        for (let i = 0; i < lines; i++) {
          const l = bank(s + i * (p.kind === 'flags' ? 5 : 2.4), -1, 1.6), r = bank(s + i * (p.kind === 'flags' ? 5 : 2.4) + 1, 1, 1.6), y = p.kind === 'washing' ? 5.2 + i * 1.1 : p.kind === 'bunting' ? 5.4 + (i % 2) : 9 + i
          const P = u => [l.x + (r.x - l.x) * u, y - Math.sin(u * Math.PI) * 0.7, l.z + (r.z - l.z) * u]
          m.paint(MAT.rope); m.tube(Array.from({ length: 13 }, (_, k) => P(k / 12)), 0.014, 4)
          const n = p.kind === 'washing' ? 6 : p.kind === 'bunting' ? 14 : 5
          cloth.paint(MAT.cloth, id, 0)
          for (let k = 0; k < n; k++) {
            const u = (k + 0.7) / (n + 0.4), w = p.kind === 'washing' ? 0.7 + rnd() * 0.5 : p.kind === 'bunting' ? 0.42 : 1.7, h = p.kind === 'washing' ? 0.9 + rnd() * 0.8 : p.kind === 'bunting' ? 0.6 : 2.6
            const [x, py, z] = P(u), a = Math.atan2(r.z - l.z, r.x - l.x)
            cloth.uvShift = [k * 0.9, 0]
            cloth.sheet(4, 5, (i, j) => { const q = (i - 0.5) * w * (p.kind === 'bunting' ? j + 0.02 : 1); return [x + Math.cos(a) * q, py - (1 - j) * h, z + Math.sin(a) * q] }, [w, h], true)
            // Negative v means "this far below the line", which is how hard it flaps.
            const total = cloth.uv.length / 2, count = 2 * 5 * 6
            for (let q = total - count; q < total; q++) cloth.uv[q * 2 + 1] -= h
          }
        }
        cloth.uvShift = [0, 0]
        const t = canal(s); place.origin.set(t.x, p.kind === 'flags' ? 9 : 4.8, t.z); place.scale = p.kind === 'flags' ? 0.3 : 0.5; place.view = { s, side: 0, dist: 9, high: 4 }
      } else if (p.kind === 'bridge') {
        const w = c.half * 2 + 4.4, t = Math.atan2(-c.tz, c.tx) + Math.PI / 2
        m.at(c.x, QUAY - 0.1, c.z, t + Math.PI / 2 * 0, () => m.at(0, 0, 0, 0, () => bridge(m, w, p.big ? 4.2 : 2.6, p.big ? 4.2 : 2.7, id)))
        place.origin.set(c.x, 2, c.z); place.scale = 0.2; place.view = { s, side: 0, dist: p.big ? 15 : 11, high: 3.6 }
      } else if (p.kind === 'curtain') {
        reserve(0); const q = bank(s, side, 1.4)
        m.at(q.x, QUAY, q.z, q.turn, () => {
          m.paint(MAT.wood); for (const x of [-2.6, 2.6]) m.tube([[x, 0, 0], [x, 5.6, 0]], 0.09, 8); m.tube([[-2.9, 5.5, 0], [2.9, 5.5, 0]], 0.08, 8)
          m.box(-3, 0, -2.2, 3, 0.35, 0.6)
          m.paint(MAT.cloth, id, 0); m.sheet(40, 6, (u, v) => [(u - 0.5) * 5, 0.5 + v * 4.95, Math.sin(u * 40) * 0.08 * (1.2 - v)], [5, 5], true)
        })
        place.origin.set(b.x, 3, b.z); place.scale = 0.22; place.view = { s, side, dist: 11, high: 3.6 }
      } else if (p.kind === 'tower') {
        const w = 5; reserve(8)
        m.at(b.x, 0, b.z, b.turn, () => {
          m.seed = 0.3; m.paint(MAT.plaster, id, 0); m.box(-w / 2, 0, -w, w / 2, 25, 0)
          m.paint(MAT.stone); for (const y of [0, 8, 16, 24.6]) m.box(-w / 2 - 0.2, y, -w - 0.2, w / 2 + 0.2, y + (y ? 0.5 : 1.4), 0.2)
          for (const x of [-w / 2, w / 2 - 0.6]) for (const z of [-w, -0.6]) m.box(x, 25, z, x + 0.6, 29, z + 0.6)
          m.box(-w / 2, 25, -w, w / 2, 26, 0); m.box(-w / 2 - 0.3, 29, -w - 0.3, w / 2 + 0.3, 29.6, 0.3)
          m.paint(MAT.cloth, id, 0); const t = [0, 38, -w / 2], q = [[-w / 2 - 0.2, 29.6, 0.2], [w / 2 + 0.2, 29.6, 0.2], [w / 2 + 0.2, 29.6, -w - 0.2], [-w / 2 - 0.2, 29.6, -w - 0.2]]
          for (let i = 0; i < 4; i++) m.tri(q[i], q[(i + 1) % 4], t, [[0, 0], [5, 0], [2.5, 8]])
          m.paint(MAT.gold); m.at(0, 38, -w / 2, 0, () => m.lathe([[0.03, -0.3], [0.3, 0.1], [0.3, 0.3], [0.03, 0.5], [0.02, 1.6], [0, 1.6]], 8))
        })
        place.origin.set(b.x, 12, b.z); place.scale = 0.12; place.view = { s, side, dist: 26, high: 9 }
      } else if (p.kind === 'dome') {
        reserve(16); m.at(b.x, 0, b.z, b.turn, () => {
          m.seed = 0.5; m.at(-9, 0, 9, 0, () => house(m, rnd, { w: 18, h: 11, d: 18, floors: 2, spot: id, spread: 0.3, grand: true, style: 'round', roofed: false, base: 1 }))
          m.at(0, 11, 0, 0, () => dome(m, 7, id, 0))
        })
        place.origin.set(b.x, 15, b.z); place.scale = 0.13; place.view = { s, side, dist: 32, high: 12 }
      } else if (p.kind === 'hilldome') {
        const [x, z] = p.at, y = land(x, z)
        m.at(x, y - 1, z, 0.5, () => { m.seed = 0.7; m.at(-9, 0, 9, 0, () => house(m, rnd, { w: 18, h: 9, d: 18, floors: 2, spot: id, spread: 0.3, grand: true, style: 'round', roofed: false, base: 1 })); m.at(0, 9, 0, 0, () => dome(m, 7.5, id, 0)); for (const [px, pz] of [[-7.5, 7.5], [7.5, 7.5], [-7.5, -7.5], [7.5, -7.5]]) m.at(px, 9, pz, 0, () => dome(m, 2, id, 0.2, { drum: 1.2, sides: 20, windows: false })) })
        place.origin.set(x, y + 13, z); place.scale = 0.13; place.view = { at: [x - 34, y + 9, z + 34], look: [x, y + 9, z] }
      } else if (p.kind === 'lighthouse' || p.kind === 'chapel') {
        const [x, z] = p.at
        m.at(x, 0, z, 0.4, () => {
          m.seed = 0.4; m.paint(MAT.stone); m.lathe([[7, -0.5], [6.4, 0.6], [5.6, 1], [0, 1.1]], 14, { wob: 0.08 })
          if (p.kind === 'lighthouse') {
            m.at(0, 1, 0, 0, () => { m.paint(MAT.plaster, id, 0); m.lathe([[2.4, 0], [1.6, 13]], 24, { uvAround: 12 }); m.paint(MAT.stone); m.lathe([[1.6, 13], [2.2, 13.2], [2.2, 13.6], [1.3, 13.6]], 20); m.paint(MAT.glass); m.lathe([[1.2, 13.6], [1.2, 15.4]], 12); m.paint(MAT.cloth, id, 0); m.lathe([[1.6, 15.4], [1, 16.4], [0.05, 17.2]], 16) })
          } else { m.at(-3, 1, 3, 0, () => house(m, rnd, { w: 6, h: 6, d: 7, floors: 2, spot: id, spread: 0, near: true, back: true })); m.at(0, 7, 0, 0, () => dome(m, 2.4, id, 0, { drum: 1.4, sides: 22, windows: false })) }
        })
        place.origin.set(x, 7, z); place.scale = 0.16; place.view = { at: [x + (x < 0 ? 16 : -16), 7, z + 20], look: [x, 6, z] }
      } else if (p.kind === 'gate') {
        for (const s2 of [-1, 1]) { const t = canal(s); m.at(t.x + s2 * 15, 0, t.z, 0, () => { m.seed = 0.2; m.paint(MAT.stone); m.box(-2.4, -1, -2.4, 2.4, 2, 2.4); m.paint(MAT.plaster, id, 0); m.box(-1.8, 2, -1.8, 1.8, 13, 1.8); m.paint(MAT.stone); m.box(-2.1, 13, -2.1, 2.1, 13.7, 2.1); m.at(0, 13.7, 0, 0, () => dome(m, 1.8, id, 0, { drum: 0.8, sides: 18, windows: false })) }) }
        const t = canal(s); place.origin.set(t.x, 6, t.z); place.scale = 0.15; place.view = { at: [t.x - 12, 8, t.z + 36], look: [t.x, 6, t.z] }
      } else {
        // Crowds, birds and kites move on their own. See folk.js.
        const t = canal(s), y = p.kind === 'crowd' ? QUAY + 1 : 7
        const q = side ? bank(s, side, Math.max(1, out)) : t
        place.origin.set(q.x, y, q.z); place.scale = 0.6; place.moving = true; place.view = { s, side, dist: 9, high: p.kind === 'crowd' ? 3 : 5 }
      }
    })
  }

  table(m, x, z) {
    m.at(x, 0, z, 0.4, () => {
      m.paint(MAT.wood); m.lathe([[0.03, 0], [0.03, 0.68], [0.42, 0.7], [0.42, 0.74], [0, 0.74]], 14)
      for (const a of [0.4, 2.5, 4.4]) m.at(Math.cos(a) * 0.75, 0, Math.sin(a) * 0.75, -a, () => { m.box(-0.18, 0.4, -0.18, 0.18, 0.44, 0.18); for (const px of [-0.16, 0.13]) for (const pz of [-0.16, 0.13]) m.box(px, 0, pz, px + 0.03, 0.4, pz + 0.03); m.box(0.15, 0.44, -0.18, 0.18, 0.85, 0.18) })
    })
  }
  shopfront(m, w) {
    // Trays of things under the awning.
    m.paint(MAT.wood); m.box(w * 0.42, QUAY, 0.15, w * 0.9, QUAY + 0.75, 0.75)
    for (let i = 0; i < 3; i++) { m.paint(MAT.wood); m.box(w * (0.44 + i * 0.155), QUAY + 0.75, 0.2, w * (0.57 + i * 0.155), QUAY + 0.84, 0.7) ; m.paint(MAT.bloom, m.spot, 0.2); for (let k = 0; k < 9; k++) m.at(w * (0.46 + i * 0.155) + (k % 3) * 0.24, QUAY + 0.86, 0.3 + (k / 3 | 0) * 0.15, k, () => m.lathe([[0.05, 0], [0.09, 0.05], [0.06, 0.12], [0, 0.13]], 7)) }
  }
  stall(m, id, rnd) {
    m.paint(MAT.wood); for (const x of [-1.2, 1.2]) for (const z of [-0.8, 0.8]) m.tube([[x, 0, z], [x, z > 0 ? 2.1 : 2.6, z]], 0.035, 5)
    m.box(-1.25, 0.7, -0.6, 1.25, 0.8, 0.75); m.box(-1.25, 0, 0.6, 1.25, 0.7, 0.68)
    m.paint(MAT.cloth, id, 0); m.sheet(14, 5, (u, v) => [(u - 0.5) * 2.9, 2.1 + 0.55 * v - Math.sin(u * Math.PI * 3) ** 2 * 0.05, 1.05 - v * 2.1], [2.9, 2.2], true)
    m.sheet(40, 1, (u, v) => [(u - 0.5) * 2.9, 2.1 - (1 - v) * (0.16 + 0.1 * Math.abs(Math.sin(u * 22))) - Math.sin(u * Math.PI * 3) ** 2 * 0.05, 1.07], [2.9, 0.3], true)
    m.paint(MAT.bloom, id, 0.15)
    for (let i = 0; i < 26; i++) m.at(-1.1 + (i % 13) * 0.18, 0.8, -0.1 + (i / 13 | 0) * 0.35 + rnd() * 0.1, i, () => m.lathe([[0.06, 0], [0.1, 0.07], [0.06, 0.15], [0, 0.16]], 7))
  }

  quays(m) {
    // Two long stone banks, and the shop's own quay across the near end.
    for (const side of [1, -1]) {
      const from = side > 0 ? 1.2 : 1.6
      for (let s = from; s < 176; s += 2) {
        const a = bank(s, side, 0), b = bank(s + 2.02, side, 0), c = bank(s + 2.02, side, 26), d = bank(s, side, 26)
        const P = (q, y) => [q.x, y, q.z]
        m.paint(MAT.stone, this.nearest(s), 0.12); m.seed = 0.1
        const top = side > 0 ? [P(a, QUAY), P(d, QUAY), P(c, QUAY), P(b, QUAY)] : [P(a, QUAY), P(b, QUAY), P(c, QUAY), P(d, QUAY)]
        m.quad(...top, side > 0 ? [[s, 0], [s, 26], [s + 2, 26], [s + 2, 0]] : [[s, 0], [s + 2, 0], [s + 2, 26], [s, 26]])
        const face = side > 0 ? [P(b, -1.2), P(a, -1.2), P(a, QUAY), P(b, QUAY)] : [P(a, -1.2), P(b, -1.2), P(b, QUAY), P(a, QUAY)]
        m.quad(...face, [[s, 0], [s + 2, 0], [s + 2, 1.8], [s, 1.8]])
        const e = bank(s, side, -0.08), f = bank(s + 2.02, side, -0.08), g = bank(s, side, 0.42), h = bank(s + 2.02, side, 0.42), y0 = QUAY - 0.16, y1 = QUAY + 0.07
        m.paint(MAT.stone, this.nearest(s), 0.1)
        if (side > 0) { m.quad(P(f, y0), P(e, y0), P(e, y1), P(f, y1)); m.quad(P(e, y1), P(g, y1), P(h, y1), P(f, y1)) } else { m.quad(P(e, y0), P(f, y0), P(f, y1), P(e, y1)); m.quad(P(e, y1), P(f, y1), P(h, y1), P(g, y1)) }
      }
    }
    m.paint(MAT.stone, 0, 0.05); m.seed = 0.1
    m.box(-16, -1.2, -1.02, 14, QUAY, 16, 'u')
    m.box(-16, QUAY - 0.16, -1.12, 14, QUAY + 0.07, -0.62)
  }
  poles(m) {
    for (const side of [1, -1]) {
      for (let s = 5; s < 165; s += 7.3) {
        const q = bank(s, side, -0.9), r = random(s * 10 | 0)(); if (this.inTheWay(q)) continue
        m.paint(MAT.cloth, this.nearest(s), 0.25); m.seed = r
        m.at(q.x, -0.4, q.z, 0, () => { m.tube([[0, 0, 0], [0.08 * (r - 0.5), 2.7 + r, 0.05]], 0.075, 8); m.paint(MAT.gold, m.spot, 0.3); m.at(0.08 * (r - 0.5), 2.7 + r, 0.05, 0, () => m.lathe([[0.075, 0], [0.12, 0.08], [0.07, 0.16], [0, 0.2]], 8)) })
      }
    }
  }
  /** The first places are each seen from one spot. No pole stands between it and them. */
  inTheWay(q) {
    return this.places.slice(0, 10).some(({ view: v, origin: o }) => {
      if (!v?.side) return false
      return [1, 1.35].some(far => { const e = bank(Math.max(1.5, v.s - v.dist * 0.72 * far), v.side, -canal(v.s).half * 1.25), dx = o.x - e.x, dz = o.z - e.z, k = ((q.x - e.x) * dx + (q.z - e.z) * dz) / (dx * dx + dz * dz); return k > 0 && k < 1 && Math.hypot(e.x + dx * k - q.x, e.z + dz * k - q.z) < 0.8 })
    })
  }
  nearest(s) {
    let best = 0, d = 1e9
    PLACES.forEach((p, i) => { if (p.at[1] < -20 || p.kind === 'hilldome') return; const q = Math.abs(p.at[0] - s); if (q < d) { d = q; best = i } })
    return best
  }

  fillStreets(m) {
    // Ordinary houses between the named ones. They catch colour later.
    const rnd = this.rnd
    for (const side of [1, -1]) {
      for (let row = 0; row < 3; row++) {
        let s = side > 0 ? 2.5 : 3.4
        while (s < 168) {
          const near = row === 0 && s < 75, w = 4.6 + rnd() * 2.8 + (s > 72 ? 2.4 : 0), mid = s + w / 2
          const hit = row === 0 && this.taken.find(([a, b, k]) => k === side && a < s + w && b > s)
          if (hit) { const gap = hit[0] - s; if (gap > 3.2) this.plain(m, s, side, gap - 0.1, row, near, rnd); s = hit[1] + 0.1; continue }
          if (row || true) this.plain(m, s, side, w, row, near, rnd)
          s += w + (rnd() > 0.8 ? 1.3 : 0.08); void mid
        }
      }
    }
  }
  plain(m, s, side, w, row, near, rnd) {
    const inland = [s < 28 ? 1.6 : s < 72 ? 3.4 : 3, 11.5, 21][row], q = bank(s + w / 2, side, inland + rnd() * 0.4)
    const y = row ? Math.max(QUAY, land(q.x + q.nx * 3, q.z + q.nz * 3)) - 0.6 : 0
    const h = 6 + rnd() * 3.6 + (row ? 1.4 : 0) + (s > 72 ? 2 : 0)
    m.at(q.x - Math.cos(q.turn) * w / 2, y, q.z + Math.sin(q.turn) * w / 2, q.turn, () =>
      house(m, rnd, { w, h, d: 6 + rnd() * 1.6, floors: h > 8 ? 4 : 3, spot: this.nearest(s), spread: 0.3 + rnd() * 0.65, near: near && !row, back: row > 0 }))
  }

  hills(m) {
    const rnd = this.rnd, spots = [[52, -104, 62, 40], [-62, -96, 50, 24], [74, -40, 40, 27]]
    // Ground
    m.paint(MAT.stone, 40, 0.6); m.seed = 0.2
    const N = 44, S = 7
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -150 + i * S, z = -195 + j * S, near = Math.min(land(x, z), land(x + S, z), land(x, z + S), land(x + S, z + S))
      if (near < QUAY + 0.35) continue
      const P = (a, b) => [a, land(a, b) - 0.4, b]
      m.quad(P(x, z + S), P(x + S, z + S), P(x + S, z), P(x, z))
    }
    for (const [cx, cz, r, big] of spots) for (let ring = 1; ring <= 7; ring++) {
      const R = ring / 7.4 * r, n = Math.floor(R * 6.283 / 8.6)
      for (let i = 0; i < n; i++) {
        const a = (i + rnd() * 0.5) / n * Math.PI * 2, x = cx + Math.sin(a) * R, z = cz + Math.cos(a) * R
        if (cx === 52 && R < 17) continue
        // Keep the canal and its rows clear.
        let clear = true
        for (let s = 0; s < 178; s += 6) { const c = canal(s); if (Math.hypot(c.x - x, c.z - z) < c.half + 31) clear = false }
        if (!clear) continue
        const w = 5 + rnd() * 3.4, h = 5 + rnd() * 4, y = land(x, z), face = Math.atan2(-4 - x, -60 - z) + (rnd() - 0.5) * 0.5
        const spot = Math.min(55, cx === 52 ? [27, 31, 34, 36, 37, 40, 41][ring - 1] : cx < 0 ? [28, 32, 35, 38, 45, 52, 28][ring - 1] : [12, 18, 21, 24, 21, 18, 12][ring - 1]); void big
        m.at(x - Math.cos(face) * w / 2, y - 3.4, z + Math.sin(face) * w / 2, face, () => house(m, rnd, { w, h: h + 3.4, d: 5.5, floors: 3, spot, spread: 0.45 + rnd() * 0.54, near: false, back: false }))
        if (rnd() > 0.72) this.cypress(m, x + Math.cos(a) * 5, y - 0.5, z - Math.sin(a) * 5, 4 + rnd() * 4, spot, rnd)
      }
    }
  }
  cypress(m, x, y, z, h, spot, rnd) {
    m.at(x, y, z, rnd() * 6, () => {
      m.seed = rnd(); m.paint(MAT.leaf, spot, 0.2 + rnd() * 0.4)
      const p = []; for (let i = 0; i <= 9; i++) { const t = i / 9; p.push([h * 0.13 * Math.sin(Math.min(1, t * 3.4) * Math.PI / 2) * (1 - t) ** 0.62 * (i % 2 ? 1.12 : 0.92) + 0.001, h * t]) }
      m.lathe(p, 9, { wob: 0.16 })
    })
  }
  greenery(m) {
    // Climbing flowers, planters and cypresses along the quays.
    const rnd = random(77)
    const leaf = (x, y, z, r, mat, spot, spread) => { m.paint(mat, spot, spread); m.seed = rnd(); const a = rnd() * 6.28, b = rnd() * 6.28; const u = [Math.cos(a) * r, Math.sin(b) * r * 0.7, Math.sin(a) * r], w = [-Math.sin(a) * r * 0.5, r * 0.85, Math.cos(a) * r * 0.5]; m.quad([x - u[0], y - u[1], z - u[2]], [x + w[0], y - w[1] * 0.4, z + w[2]], [x + u[0], y + u[1], z + u[2]], [x - w[0], y + w[1], z - w[2]]); m.quad([x - w[0], y + w[1], z - w[2]], [x + u[0], y + u[1], z + u[2]], [x + w[0], y - w[1] * 0.4, z + w[2]], [x - u[0], y - u[1], z - u[2]]) }
    for (const [s, side, y0] of [[5.5, 1, 4], [12, -1, 5], [18.6, 1, 4.4], [24, -1, 4], [37, 1, 5], [55, -1, 5], [47, 1, 4.6], [64, 1, 6], [73, -1, 6]]) {
      const id = this.nearest(s)
      for (let strand = 0; strand < 7; strand++) {
        const len = 1 + rnd() * 2.8, q0 = s + (rnd() - 0.5) * 2.4
        for (let k = 0; k < 46; k++) { const t = rnd(), q = bank(q0 + Math.sin(t * 5 + strand) * 0.4 + (rnd() - 0.5) * 0.5 * (1 - t), side, (s < 28 ? 1.5 : 3.1) - 0.12 - rnd() * 0.28 * (1 - t * 0.6)); leaf(q.x, y0 - t * len, q.z, 0.07 + rnd() * 0.07, rnd() > 0.4 ? MAT.bloom : MAT.leaf, id, 0.1 + rnd() * 0.3) }
      }
    }
    for (let s = 4; s < 74; s += 5.7) for (const side of [1, -1]) {
      if (rnd() > 0.75) continue
      const q = bank(s, side, 0.75), id = this.nearest(s)
      m.at(q.x, QUAY, q.z, 0, () => { m.seed = rnd(); m.paint(MAT.tile, id, 0.15); m.lathe([[0.16, 0], [0.27, 0.34], [0.31, 0.36], [0.31, 0.43], [0.24, 0.43], [0.22, 0.36], [0, 0.36]], 12); for (let k = 0; k < 60; k++) { const a = rnd() * 6.3, r = rnd() ** 0.5 * 0.38; leaf(Math.cos(a) * r, 0.5 + rnd() * 0.62 - r * 0.4, Math.sin(a) * r, 0.09 + rnd() * 0.06, k % 5 ? MAT.leaf : MAT.bloom, id, 0.1 + rnd() * 0.2) } })
    }
    for (const [s, side, out, h] of [[30, 1, 1.6, 7], [31.5, 1, 2.2, 8.6], [29.6, -1, 2, 7.6], [70.5, -1, 2, 9], [71.6, 1, 2, 10], [73, 1, 2.6, 8], [145, 1, 4, 11], [144, -1, 3, 10], [147, 1, 5, 9]]) { const q = bank(s, side, out); this.cypress(m, q.x, QUAY - 0.1, q.z, h, this.nearest(s), rnd) }
  }

  update(t) {
    for (const b of this.boats) {
      const { phase, home, turn, osk } = b.userData
      if (osk) continue
      b.position.y = Math.sin(t * 0.9 + phase) * 0.035
      b.rotation.z = Math.sin(t * 0.7 + phase) * 0.018; b.rotation.x = Math.sin(t * 0.5 + phase * 2) * 0.01
      b.rotation.y = turn + Math.sin(t * 0.16 + phase) * 0.03; void home
    }
  }
}
void awning; void roof
