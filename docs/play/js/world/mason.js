// The mason: a small geometry kit that everything in Lacuna is built with.
//
// All of the city shares one material, so all of it can share a few draw calls.
// Each vertex carries `info`: what it is made of, which spot's print it wears,
// how soon colour spreads to it, and a random seed.
import * as THREE from '../../vendor/three.js'

export const MAT = { plaster: 0, stone: 1, tile: 2, wood: 3, cloth: 4, glass: 5, hull: 6, iron: 7, leaf: 8, brick: 9, bloom: 10, rope: 11, gold: 12, ceramic: 13, paper: 14, skin: 15, hair: 16, linen: 17, wool: 18, eye: 19, leather: 20, straw: 21 }

export const random = seed => () => {
  seed = seed + 0x6D2B79F5 | 0
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
  return ((t ^ t >>> 14) >>> 0) / 4294967296
}

const v = (x, y, z) => new THREE.Vector3(x, y, z)

export class Mason {
  constructor() {
    this.position = []; this.normal = []; this.uv = []; this.info = []; this.index = []
    this.stack = [new THREE.Matrix4()]
    this.mat = 0; this.spot = -1; this.spread = 0; this.seed = 0
    this.uvShift = [0, 0]
  }
  get matrix() { return this.stack[this.stack.length - 1] }
  /** Build inside a moved and turned frame. */
  at(x, y, z, turn, build, tilt = 0, roll = 0) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, turn, roll, 'YXZ')).setPosition(x, y, z)
    this.stack.push(this.matrix.clone().multiply(m))
    build(this)
    this.stack.pop()
    return this
  }
  paint(mat, spot = this.spot, spread = this.spread) { this.mat = mat; this.spot = spot; this.spread = spread; return this }
  vertex(p, n, u, w) {
    const q = v(...p).applyMatrix4(this.matrix), m = v(...n).transformDirection(this.matrix)
    this.position.push(q.x, q.y, q.z); this.normal.push(m.x, m.y, m.z)
    this.uv.push(u + this.uvShift[0], w + this.uvShift[1]); this.info.push(this.mat, this.spot, this.spread, this.seed)
    return this.position.length / 3 - 1
  }
  /** Corners anticlockwise from bottom left. UVs are metres unless given. */
  quad(a, b, c, d, uvs) {
    const e = v(...b).sub(v(...a)), f = v(...d).sub(v(...a)), n = e.clone().cross(f).normalize().toArray()
    const w = e.length(), h = f.length(), t = uvs || [[0, 0], [w, 0], [w, h], [0, h]]
    const i = this.vertex(a, n, ...t[0]); this.vertex(b, n, ...t[1]); this.vertex(c, n, ...t[2]); this.vertex(d, n, ...t[3])
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  tri(a, b, c, uvs) {
    const n = v(...b).sub(v(...a)).cross(v(...c).sub(v(...a))).normalize().toArray()
    const t = uvs || [[a[0], a[1]], [b[0], b[1]], [c[0], c[1]]]
    const i = this.vertex(a, n, ...t[0]); this.vertex(b, n, ...t[1]); this.vertex(c, n, ...t[2])
    this.index.push(i, i + 1, i + 2)
  }
  /** A box from corner to corner. `skip` drops faces nobody will see. */
  box(x0, y0, z0, x1, y1, z1, skip = '') {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0
    if (!skip.includes('f')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]])
    if (!skip.includes('b')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [[x0, y0], [x0 + w, y0], [x0 + w, y1], [x0, y1]])
    if (!skip.includes('r')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [[x1, y0], [x1 + d, y0], [x1 + d, y1], [x1, y1]])
    if (!skip.includes('l')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [[x0 - d, y0], [x0, y0], [x0, y1], [x0 - d, y1]])
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [[x0, 0], [x1, 0], [x1, d], [x0, d]])
    if (!skip.includes('u')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [[x0, 0], [x1, 0], [x1, d], [x0, d]])
    return h
  }
  /** Turned shapes: domes, pots, posts, finials. Profile is [radius, y] from the bottom. */
  lathe(profile, sides = 16, { arc = Math.PI * 2, start = 0, wob = 0, uvAround = null } = {}) {
    const base = this.position.length / 3, n = profile.length
    let run = 0
    for (let j = 0; j < n; j++) {
      const [r, y] = profile[j], [r0, y0] = profile[Math.max(0, j - 1)], [r1, y1] = profile[Math.min(n - 1, j + 1)]
      if (j) run += Math.hypot(r - r0, y - y0)
      const dy = y1 - y0, dr = r1 - r0, len = Math.hypot(dy, dr) || 1
      for (let i = 0; i <= sides; i++) {
        const a = start + arc * i / sides, c = Math.cos(a), s = Math.sin(a)
        const rr = r * (1 + wob * Math.sin(a * 3 + j))
        this.vertex([c * rr, y, s * rr], [c * dy / len, -dr / len, s * dy / len], (uvAround ?? a * Math.max(r, 0.2)) * (uvAround ? i / sides : 1), run)
      }
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < sides; i++) {
      const a = base + j * (sides + 1) + i, b = a + sides + 1
      this.index.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  /** A tube along points, for ropes, poles, railings and branches. */
  tube(points, radius, sides = 6) {
    const path = points.map(p => v(...p)), base = this.position.length / 3
    let run = 0
    path.forEach((p, j) => {
      const t = path[Math.min(j + 1, path.length - 1)].clone().sub(path[Math.max(j - 1, 0)]).normalize()
      const side = Math.abs(t.y) > 0.94 ? v(1, 0, 0) : v(0, 1, 0)
      const a = side.cross(t).normalize(), b = t.clone().cross(a)
      const r = typeof radius === 'function' ? radius(j / (path.length - 1)) : radius
      if (j) run += p.distanceTo(path[j - 1])
      for (let i = 0; i <= sides; i++) {
        const q = i / sides * Math.PI * 2, n = a.clone().multiplyScalar(Math.cos(q)).addScaledVector(b, Math.sin(q))
        this.vertex(p.clone().addScaledVector(n, r).toArray(), n.toArray(), i / sides * r * 6.28, run)
      }
    })
    for (let j = 0; j < path.length - 1; j++) for (let i = 0; i < sides; i++) {
      const a = base + j * (sides + 1) + i, b = a + sides + 1
      this.index.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }
  /** Lay a sheet of quads over a function of (u, v). */
  sheet(nu, nv, shape, uvScale = null, twoSided = false) {
    const base = this.position.length / 3, e = 0.001
    const facing = (a, b) => v(...shape(Math.min(1, a + e), b)).sub(v(...shape(Math.max(0, a - e), b))).cross(v(...shape(a, Math.min(1, b + e))).sub(v(...shape(a, Math.max(0, b - e)))))
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu, b = j / nv, p = v(...shape(a, b))
      // Where a sheet gathers to a point it has no slope of its own, so take the slope just inside.
      let n = facing(a, b); if (n.length() < 1e-10) n = facing(a + (0.5 - a) * 0.02, b + (0.5 - b) * 0.02)
      this.vertex(p.toArray(), n.normalize().toArray(), a * (uvScale?.[0] ?? 1), b * (uvScale?.[1] ?? 1))
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + nu + 1
      this.index.push(a, a + 1, b + 1, a, b + 1, b)
    }
    if (twoSided) {
      const from = base, to = this.position.length / 3, off = to - from
      for (let i = from; i < to; i++) {
        this.position.push(...this.position.slice(i * 3, i * 3 + 3))
        this.normal.push(...this.normal.slice(i * 3, i * 3 + 3).map(x => -x))
        this.uv.push(...this.uv.slice(i * 2, i * 2 + 2)); this.info.push(...this.info.slice(i * 4, i * 4 + 4))
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = base + off + j * (nu + 1) + i, b = a + nu + 1
        this.index.push(a, b + 1, a + 1, a, b, b + 1)
      }
    }
  }
  /** A flat wall with real holes in it, plus the reveals inside each hole. */
  wall(w, h, holes, depth = 0.22) {
    const shape = new THREE.Shape([[0, 0], [w, 0], [w, h], [0, h]].map(p => new THREE.Vector2(...p)))
    for (const o of holes) shape.holes.push(new THREE.Path(o.map(p => new THREE.Vector2(...p))))
    const g = new THREE.ShapeGeometry(shape), p = g.attributes.position, base = this.position.length / 3
    for (let i = 0; i < p.count; i++) this.vertex([p.getX(i), p.getY(i), 0], [0, 0, 1], p.getX(i), p.getY(i))
    for (const i of g.index.array) this.index.push(base + i)
    for (const o of holes) for (let i = 0; i < o.length; i++) {
      const [ax, ay] = o[i], [bx, by] = o[(i + 1) % o.length]
      this.quad([bx, by, 0], [ax, ay, 0], [ax, ay, -depth], [bx, by, -depth])
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('info', new THREE.Float32BufferAttribute(this.info, 4))
    g.setIndex(this.index.length > 0 && this.position.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.index, 1) : new THREE.Uint16BufferAttribute(this.index, 1))
    return g
  }
}

/** The outline of an arched opening, clockwise so that it cuts a hole. */
export function arch(x, y, w, h, kind = 'round', steps = 8) {
  const r = w / 2, cx = x + r, out = [[x, y]]
  if (kind === 'square') return [[x, y], [x, y + h], [x + w, y + h], [x + w, y]]
  const spring = y + h - (kind === 'ogee' ? r * 1.5 : kind === 'pointed' ? r * 1.35 : r)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, a = Math.PI * (1 - t)
    let px = cx + Math.cos(a) * r, py = spring + Math.sin(a) * r
    if (kind === 'pointed') py = spring + Math.sin(a) ** 0.8 * r * 1.0 + (1 - Math.abs(2 * t - 1)) ** 1.6 * r * 0.35
    if (kind === 'ogee') py = spring + Math.sin(a) ** 0.9 * r * 0.95 + (1 - Math.abs(2 * t - 1)) ** 4 * r * 0.55
    out.push([px, py])
  }
  out.push([x + w, y])
  return out
}
