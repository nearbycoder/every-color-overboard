// Clay: signed distance shapes, a surface-nets mesher, and automatic skinning.
// Characters are modelled as soft unions of simple volumes, the way a potter
// presses pellets of clay together, then meshed once at build time.

import { MeshoptSimplifier } from 'meshoptimizer'
await MeshoptSimplifier.ready

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const len = a => Math.hypot(a[0], a[1], a[2])
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const mix = (a, b, t) => a + (b - a) * t
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const lerp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
export const smax = (a, b, k) => -smin(-a, -b, k)

// Shapes. Each returns a function from a point to a distance.
export const ball = (c, r) => p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r
export const egg = (c, r) => p => {
  const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2]
  const a = Math.hypot(x / r[0], y / r[1], z / r[2]), b = Math.hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2)
  return b < 1e-9 ? -Math.min(...r) : a * (a - 1) / b
}
/** A limb: a capsule whose radius changes along its length, squashed by `flat` in z. */
export const limb = (a, b, ra, rb, flat = 1) => {
  const ba = sub(b, a), l2 = dot(ba, ba)
  return p => {
    const pa = sub(p, a), t = clamp(dot(pa, ba) / l2), q = sub(pa, mul(ba, t))
    return (Math.hypot(q[0], q[1], q[2] / flat) - mix(ra, rb, t * t * (3 - 2 * t))) * (flat < 1 ? flat : 1)
  }
}
export const chain = (pts, radii, k = 0.02) => { const s = pts.slice(1).map((p, i) => limb(pts[i], p, radii[i], radii[i + 1])); return p => s.reduce((d, f) => smin(d, f(p), k), 1e9) }
export const box = (c, h, r = 0.01) => p => { const q = [0, 1, 2].map(i => Math.abs(p[i] - c[i]) - h[i] + r); return Math.hypot(...q.map(x => Math.max(x, 0))) + Math.min(Math.max(...q), 0) - r }
export const ring = (c, R, r, axis = 1, flat = 1) => p => { const q = sub(p, c), o = [0, 1, 2].filter(i => i !== axis); return Math.hypot(Math.hypot(q[o[0]], q[o[1]]) - R, q[axis] / flat) - r }
export const union = (k, ...s) => p => s.reduce((d, f) => smin(d, f(p), k), 1e9)
export const carve = (a, b, k) => p => smax(a(p), -b(p), k)
export const both = (a, b, k = 0.004) => p => smax(a(p), b(p), k)
export const bend = (f, amount) => p => f(p) + amount(p)

const h3 = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177); n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296 }
export const noise = p => {
  const i = p.map(Math.floor), f = p.map((x, k) => { const t = x - i[k]; return t * t * (3 - 2 * t) })
  let s = 0
  for (let a = 0; a < 8; a++) s += h3(i[0] + (a & 1), i[1] + (a >> 1 & 1), i[2] + (a >> 2)) * (a & 1 ? f[0] : 1 - f[0]) * (a >> 1 & 1 ? f[1] : 1 - f[1]) * (a >> 2 ? f[2] : 1 - f[2])
  return s * 2 - 1
}

/** Surface nets: one vertex per cell the surface passes through, pulled onto the surface. */
export function mesh(f, lo, hi, cell) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), id = (x, y, z) => x + n[0] * (y + n[1] * z)
  const v = new Float32Array(n[0] * n[1] * n[2])
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) v[id(x, y, z)] = f([lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell])
  const cells = new Int32Array(v.length).fill(-1), pos = [], tri = []
  for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
    let c = 0, sx = 0, sy = 0, sz = 0
    const g = k => v[id(x + (k & 1), y + (k >> 1 & 1), z + (k >> 2))]
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) {
      const b = a | bit, p = g(a), q = g(b)
      if (p < 0 !== q < 0) { const t = p / (p - q); c++; sx += (a & 1) + (bit === 1 ? t : 0); sy += (a >> 1 & 1) + (bit === 2 ? t : 0); sz += (a >> 2) + (bit === 4 ? t : 0) }
    }
    if (c) { cells[id(x, y, z)] = pos.length; pos.push([lo[0] + (x + sx / c) * cell, lo[1] + (y + sy / c) * cell, lo[2] + (z + sz / c) * cell]) }
  }
  for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) {
    const s = v[id(x, y, z)] < 0
    const face = (o, a, b, c, d) => { if (s !== v[o] < 0) { const q = s ? [a, b, c, d] : [d, c, b, a]; tri.push(cells[q[0]], cells[q[1]], cells[q[2]], cells[q[0]], cells[q[2]], cells[q[3]]) } }
    face(id(x + 1, y, z), id(x, y - 1, z - 1), id(x, y, z - 1), id(x, y, z), id(x, y - 1, z))
    face(id(x, y + 1, z), id(x - 1, y, z - 1), id(x - 1, y, z), id(x, y, z), id(x, y, z - 1))
    face(id(x, y, z + 1), id(x - 1, y - 1, z), id(x, y - 1, z), id(x, y, z), id(x - 1, y, z))
  }
  const e = cell * 0.7
  const nor = pos.map(p => norm([0, 1, 2].map(i => { const a = [...p], b = [...p]; a[i] += e; b[i] -= e; return f(a) - f(b) })))
  // One Newton step puts every vertex exactly on the surface.
  pos.forEach((p, i) => { const d = clamp(f(p), -cell * 0.5, cell * 0.5); pos[i] = sub(p, mul(nor[i], d)) })
  return { pos, nor, tri }
}

/** Drop triangles where the surface is flat. Normals steer it, so creases survive. */
function thin({ pos, nor, tri }, keep) {
  const [index] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(tri), new Float32Array(pos.flat()), 3, new Float32Array(nor.flat()), 3, [0.5, 0.5, 0.5], null, Math.round(tri.length * keep / 3) * 3, 0.02)
  const map = new Map(), out = { pos: [], nor: [], tri: [] }
  for (const i of index) { if (!map.has(i)) { map.set(i, out.pos.length); out.pos.push(pos[i]); out.nor.push(nor[i]) } out.tri.push(map.get(i)) }
  return out
}

export class Figure {
  constructor(bones) {
    this.bones = bones; this.names = bones.map(b => b.name)
    this.pos = []; this.nor = []; this.uv = []; this.info = []; this.joint = []; this.weight = []; this.tri = []
    this.occluders = []
  }
  /** Weights fall off with distance from each bone's own segment. */
  skin(p, allowed, sharp = 5) {
    const w = allowed.map(name => {
      const b = this.bones[this.names.indexOf(name)], ba = sub(b.tail, b.head), t = clamp(dot(sub(p, b.head), ba) / (dot(ba, ba) || 1))
      return [this.names.indexOf(name), 1 / (len(sub(p, add(b.head, mul(ba, t)))) + 0.012) ** sharp]
    }).sort((a, b) => b[1] - a[1]).slice(0, 4)
    const s = w.reduce((a, b) => a + b[1], 0)
    while (w.length < 4) w.push([0, 0])
    const q = w.map(x => Math.round(x[1] / s * 255)); q[0] += 255 - q.reduce((a, b) => a + b, 0)
    return [w.map(x => x[0]), q]
  }
  push(piece, { mat, bones, sharp, spot = 254, seed = 0.5, uv, tone }) {
    const base = this.pos.length
    piece.pos.forEach((p, i) => {
      const n = piece.nor[i], [j, w] = this.skin(p, bones, sharp)
      this.pos.push(p); this.nor.push(n); this.joint.push(j); this.weight.push(w)
      this.uv.push(piece.uv ? piece.uv[i] : uv ? uv(p, n) : [Math.atan2(p[0], p[2]) * 0.13, p[1]])
      this.info.push([mat, spot, 0, Math.round(clamp(tone ? tone(p, n) : seed) * 255)])
    })
    for (const t of piece.tri) this.tri.push(base + t)
  }
  clay(f, lo, hi, cell, options) { this.push(thin(mesh(f, lo, hi, cell), options.keep ?? 0.3), options); if (options.shade !== false) this.occluders.push(f) }
  /** A tube through points, for curls, straps, brows and lashes. */
  cord(points, radius, sides, options) {
    const pos = [], nor = [], tri = [], uv = []; let run = 0, a0 = null
    points.forEach((p, j) => {
      const t = norm(sub(points[Math.min(j + 1, points.length - 1)], points[Math.max(j - 1, 0)]))
      let a = a0 ? sub(a0, mul(t, dot(a0, t))) : cross(Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t); a = norm(a); a0 = a
      const b = cross(t, a), r = typeof radius === 'function' ? radius(j / (points.length - 1)) : radius; if (j) run += len(sub(p, points[j - 1]))
      for (let i = 0; i < sides; i++) { const q = i / sides * 6.28318, n = add(mul(a, Math.cos(q)), mul(b, Math.sin(q))); pos.push(add(p, mul(n, r))); nor.push(n); uv.push([i / sides * r * 6.28, run]) }
    })
    for (let j = 0; j < points.length - 1; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + (i + 1) % sides; tri.push(a, b, b + sides, a, b + sides, a + sides) }
    this.push({ pos, nor, tri, uv }, options)
  }
  /** A cloth sheet with thickness, so that both sides catch the light. */
  cloth(nu, nv, shape, thick, options) {
    const pos = [], nor = [], tri = [], uv = [], e = 1e-3, P = (u, v) => shape(clamp(u), clamp(v))
    for (const side of [1, -1]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, n = norm(cross(sub(P(u + e, v), P(u - e, v)), sub(P(u, v + e), P(u, v - e))))
      const rim = Math.min(u, 1 - u, v, 1 - v) < 1e-6 ? 0.2 : 1
      pos.push(add(P(u, v), mul(n, thick * 0.5 * side * rim))); nor.push(mul(n, side)); uv.push(options.size ? [u * options.size[0], v * options.size[1]] : [u, v])
    }
    const off = (nu + 1) * (nv + 1)
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; tri.push(a, a + 1, b + 1, a, b + 1, b, off + a, off + b + 1, off + a + 1, off + a, off + b, off + b + 1) }
    this.push({ pos, nor, tri, uv }, options)
  }
  /** Ambient occlusion from the clay itself, stored per vertex. */
  shade() {
    const scene = p => { let d = 1e9; for (const f of this.occluders) { const q = f(p); if (q < d) d = q } return d }
    this.pos.forEach((p, i) => {
      const n = this.nor[i]; let o = 0
      for (const [h, w] of [[0.012, 1.5], [0.03, 1], [0.07, 0.6]]) o += clamp((h - Math.max(0, scene(add(p, mul(n, h))))) / h) * w
      this.info[i][2] = Math.round(clamp(1 - o * 0.3) * 255)
    })
  }
  encode() {
    const nV = this.pos.length, nI = this.tri.length, wide = nV > 65535
    const head = Buffer.from(JSON.stringify({ vertices: nV, indices: nI, wide, bones: this.bones.map(b => ({ name: b.name, parent: b.parent ? this.names.indexOf(b.parent) : -1, head: b.head.map(x => +x.toFixed(4)) })) }))
    const pad = (4 - (head.length + 4) % 4) % 4, start = 4 + head.length + pad, b = Buffer.alloc(start + nV * 28 + nI * (wide ? 4 : 2))
    b.writeUInt32LE(head.length + pad, 0); head.copy(b, 4); b.fill(32, 4 + head.length, start)
    let o = start
    for (const p of this.pos) { for (const x of p) { b.writeInt16LE(Math.round(clamp(x / 2.5, -1, 1) * 32767), o); o += 2 } o += 2 }
    for (const n of this.nor) { for (const x of n) b.writeInt8(Math.round(clamp(x, -1, 1) * 127), o++); o++ }
    for (const t of this.uv) for (const x of t) { b.writeInt16LE(Math.round(clamp(x / 4, -1, 1) * 32767), o); o += 2 }
    for (const t of this.info) for (const x of t) b.writeUInt8(x, o++)
    for (const t of this.joint) for (const x of t) b.writeUInt8(x, o++)
    for (const t of this.weight) for (const x of t) b.writeUInt8(x, o++)
    for (const i of this.tri) { if (wide) { b.writeUInt32LE(i, o); o += 4 } else { b.writeUInt16LE(i, o); o += 2 } }
    return b
  }
}
