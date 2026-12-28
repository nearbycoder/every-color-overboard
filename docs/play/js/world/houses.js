// Houses, palaces, bridges and domes. Every function builds in local space with
// the front facing +z and the bottom left corner of the facade at the origin.
import { MAT, arch } from './mason.js'

const STYLES = ['round', 'pointed', 'ogee', 'square']

function opening(m, o, kind, { depth = 0.22, frame = true, sill = true, glass = true, lit = 0, door = false, shutters = 0 }) {
  const [x, y, w, h] = o, { spot, spread } = m
  if (glass) {
    m.paint(door ? MAT.wood : MAT.glass)
    m.quad([x - 0.05, y - 0.02, -depth + 0.01], [x + w + 0.05, y - 0.02, -depth + 0.01], [x + w + 0.05, y + h + 0.1, -depth + 0.01], [x - 0.05, y + h + 0.1, -depth + 0.01])
    m.paint(MAT.wood)
    const t = 0.035, z = -depth + 0.05
    if (door) { m.box(x + w / 2 - 0.02, y, z - 0.03, x + w / 2 + 0.02, y + h, z); m.box(x, y + h * 0.62, z - 0.03, x + w, y + h * 0.62 + 0.05, z) }
    else {
      m.box(x + w / 2 - t / 2, y, z - 0.03, x + w / 2 + t / 2, y + h - 0.02, z, 'bu')
      m.box(x, y + h * 0.36, z - 0.03, x + w, y + h * 0.36 + t, z, 'b'); m.box(x, y + h * 0.7, z - 0.03, x + w, y + h * 0.7 + t, z, 'b')
    }
  }
  if (frame) {
    m.paint(MAT.stone)
    const g = 0.1, inner = arch(x, y, w, h, kind), outer = arch(x - g, y, w + g * 2, h + g, kind), z = 0.055
    for (let i = 0; i < inner.length - 1; i++) {
      const [ax, ay] = inner[i], [bx, by] = inner[i + 1], [cx, cy] = outer[i + 1], [dx, dy] = outer[i]
      m.quad([dx, dy, z], [ax, ay, z], [bx, by, z], [cx, cy, z], [[0, i * 0.2], [g, i * 0.2], [g, i * 0.2 + 0.2], [0, i * 0.2 + 0.2]])
      m.quad([cx, cy, 0], [dx, dy, 0], [dx, dy, z], [cx, cy, z])
      m.quad([ax, ay, 0], [bx, by, 0], [bx, by, z], [ax, ay, z])
    }
  }
  if (sill) { m.paint(MAT.stone); m.box(x - 0.16, y - 0.1, -0.05, x + w + 0.16, y, 0.15, 'b') }
  if (shutters) {
    m.paint(MAT.wood)
    const sw = w * 0.5
    for (const side of [-1, 1]) {
      const px = side < 0 ? x - 0.11 : x + w + 0.11
      m.at(px, y + 0.03, 0.05, side * (0.22 + 0.5 * m.seed * (shutters - 1)), () => {
        const a = side < 0 ? -sw : 0, b = side < 0 ? 0 : sw
        m.box(a, 0, 0, b, h - 0.18, 0.045)
        for (let k = 0; k < 7; k++) m.box(a + 0.05, 0.08 + k * (h - 0.34) / 7, 0.045, b - 0.05, 0.12 + k * (h - 0.34) / 7, 0.065, 'b')
      })
    }
  }
  m.paint(MAT.plaster, spot, spread)
}

export function roof(m, w, d, y, rise, over = 0.38, near = true) {
  const { spot } = m
  m.paint(MAT.tile)
  const x0 = -over, x1 = w + over, z0 = -d - over, z1 = over, ridge = Math.min(w, d) * 0.5
  const long = w >= d, ax = long ? ridge : w / 2, bx = long ? w - ridge : w / 2, az = long ? -d / 2 : -ridge, bz = long ? -d / 2 : -d + ridge
  const top = y + rise, slope = Math.hypot(ridge + over, rise)
  const A = [x0, y, z1], B = [x1, y, z1], C = [x1, y, z0], D = [x0, y, z0], P = [ax, top, long ? az : -ridge], Q = [bx, top, long ? az : -d + ridge]
  if (long) {
    m.quad(A, B, Q, P, [[x0, 0], [x1, 0], [bx, slope], [ax, slope]]); m.quad(C, D, P, Q, [[x1, 0], [x0, 0], [ax, slope], [bx, slope]])
    m.tri(B, C, Q, [[0, 0], [z1 - z0, 0], [(z1 - z0) / 2, slope]]); m.tri(D, A, P, [[0, 0], [z1 - z0, 0], [(z1 - z0) / 2, slope]])
  } else {
    m.tri(A, B, P, [[0, 0], [x1 - x0, 0], [(x1 - x0) / 2, slope]]); m.tri(C, D, Q, [[0, 0], [x1 - x0, 0], [(x1 - x0) / 2, slope]])
    m.quad(B, C, Q, P, [[0, 0], [z1 - z0, 0], [z1 - z0 - ridge, slope], [ridge, slope]]); m.quad(D, A, P, Q, [[0, 0], [z1 - z0, 0], [z1 - z0 - ridge, slope], [ridge, slope]])
  }
  m.paint(MAT.wood)
  m.quad([x0, y - 0.02, z0], [x1, y - 0.02, z0], [x1, y - 0.02, z1], [x0, y - 0.02, z1])
  m.box(x0, y - 0.1, z1 - 0.05, x1, y + 0.02, z1 + 0.03, 'b')
  if (near) {
    for (let x = x0 + 0.2; x < x1 - 0.1; x += 0.5) m.box(x, y - 0.16, -0.05, x + 0.09, y - 0.03, over - 0.06, 'bt')
    // The front row of tiles, seen end on.
    m.paint(MAT.tile)
    for (let x = x0; x < x1 - 0.05; x += 0.24) m.box(x + 0.02, y, z1 - 0.12, x + 0.2, y + 0.07, z1 + 0.06, 'b')
    m.tube([A, P], 0.07, 5); m.tube([B, long ? Q : P], 0.07, 5)
    if (long) m.tube([P, Q], 0.08, 5)
  }
  m.spot = spot
}

export function awning(m, x, y, w, out, drop, spot, { scallop = true } = {}) {
  m.paint(MAT.cloth, spot, 0)
  const sag = (u, v) => [x + u * w, y - v * drop - Math.sin(v * Math.PI) * 0.06 - Math.sin(u * Math.PI * 4) ** 2 * 0.02 * v, 0.03 + v * out]
  m.sheet(12, 5, (u, v) => sag(u, 1 - v), [w, Math.hypot(out, drop)], true)
  if (scallop) m.sheet(48, 2, (u, v) => {
    const [px, py, pz] = sag(u, 1), l = 0.2 + 0.1 * Math.abs(Math.sin(u * Math.PI * Math.round(w / 0.42)))
    return [px, py - (1 - v) * l, pz + 0.01 + (1 - v) * 0.02]
  }, [w, 0.3], true)
  m.paint(MAT.iron)
  for (const px of [x + 0.05, x + w - 0.05]) m.tube([[px, y - 0.05, 0.02], [px, y - drop - 0.05, out - 0.02]], 0.018, 5)
}

function balcony(m, x, y, w, stone) {
  const { spot, spread } = m
  m.paint(MAT.stone)
  m.box(x, y - 0.14, 0, x + w, y, 0.75, 'b')
  for (const px of [x + 0.15, x + w - 0.35]) { m.box(px, y - 0.4, 0, px + 0.2, y - 0.14, 0.3, 'b'); m.box(px, y - 0.28, 0.28, px + 0.2, y - 0.14, 0.58, 'b') }
  const post = (px, pz) => m.at(px, y, pz, 0, () => stone
    ? m.lathe([[0.05, 0], [0.05, 0.06], [0.03, 0.12], [0.065, 0.32], [0.03, 0.5], [0.05, 0.62], [0.05, 0.7]], 6)
    : m.box(-0.012, 0, -0.012, 0.012, 0.76, 0.012))
  if (!stone) m.paint(MAT.iron)
  const gap = stone ? 0.2 : 0.13
  for (let px = x + 0.08; px < x + w - 0.02; px += gap) post(px, 0.67)
  for (let pz = 0.1; pz < 0.6; pz += gap) { post(x + 0.08, pz); post(x + w - 0.08, pz) }
  const t = stone ? 0.1 : 0.03, h = stone ? 0.7 : 0.76
  m.box(x, y + h, 0.62, x + w, y + h + t, 0.62 + (stone ? 0.12 : 0.05)); m.box(x, y + h, 0, x + (stone ? 0.12 : 0.05), y + h + t, 0.66); m.box(x + w - (stone ? 0.12 : 0.05), y + h, 0, x + w, y + h + t, 0.66)
  m.paint(MAT.plaster, spot, spread)
}

/** A canal house. Returns the points where other things can be hung. */
export function house(m, rnd, { w = 6, h = 8, d = 6, floors = 3, spot = -1, spread = 0, style = STYLES[rnd() * 3 | 0], near = true, shop = false, awningSpot = -1, grand = false, roofed = true, base = 0.5, back = false }) {
  m.seed = rnd(); m.paint(MAT.plaster, spot, spread); m.uvShift = [Math.floor(rnd() * 7) * 1.5, 0]
  const holes = [], opens = [], ground = grand ? 3.9 : 2.9, storey = (h - ground - 0.35) / Math.max(1, floors - 1)
  const bays = Math.max(2, Math.round(w / (grand ? 1.75 : 2.05))), bw = w / bays
  const add = (x, y, ow, oh, kind, o) => { holes.push(arch(x, y, ow, oh, kind)); opens.push([[x, y, ow, oh], kind, o]) }
  if (near || grand) {
    if (shop) {
      add(w * 0.08, base, w * 0.24, 2.15, 'round', { door: true, sill: false })
      add(w * 0.4, base + 0.35, w * 0.52, 1.65, 'square', { sill: true })
    } else for (let i = 0; i < bays; i++) {
      const door = grand ? true : i === (bays / 2 | 0)
      if (door) add(i * bw + bw * 0.17, base, bw * 0.66, grand ? 2.9 : 2.1, grand ? style : 'round', { door: !grand, sill: false, depth: grand ? 0.9 : 0.25 })
      else if (rnd() > 0.35) add(i * bw + bw * 0.28, base + 0.95, bw * 0.44, 1.05, 'round', {})
    }
    for (let f = 1; f < floors; f++) {
      const y = ground + (f - 1) * storey, tall = Math.min(storey * (grand ? 0.74 : 0.62), grand ? 2.5 : 1.75), ww = bw * (grand ? 0.56 : 0.42)
      for (let i = 0; i < bays; i++) {
        if (!grand && rnd() > 0.9) continue
        add(i * bw + (bw - ww) / 2, y + 0.42, ww, tall, f === 1 ? style : style === 'ogee' ? 'pointed' : style, { shutters: !grand && rnd() > 0.45 ? 1 + rnd() : 0 })
      }
    }
  }
  m.wall(w, h, holes)
  for (const [o, kind, opts] of opens) opening(m, o, kind, opts)
  m.paint(MAT.plaster, spot, spread)
  // The other three sides, with a few plain windows.
  m.quad([w, 0, 0], [w, 0, -d], [w, h, -d], [w, h, 0], [[w, 0], [w + d, 0], [w + d, h], [w, h]])
  m.quad([0, 0, -d], [0, 0, 0], [0, h, 0], [0, h, -d], [[-d, 0], [0, 0], [0, h], [-d, h]])
  m.quad([w, 0, -d], [0, 0, -d], [0, h, -d], [w, h, -d], [[w + d, 0], [w * 2 + d, 0], [w * 2 + d, h], [w + d, h]])
  const simple = (face, x, y, ow, oh) => {
    const { spot: s0, spread: p0 } = m, put = (g, z) => face === 'r' ? [w + z, y, -x] : face === 'l' ? [-z, y, -x] : face === 'b' ? [x, y, -d - z] : [x, y, z]
    void put
    const P = (px, py, z) => face === 'r' ? [w + z, py, -px] : face === 'l' ? [-z, py, -d + px] : face === 'b' ? [w - px, py, -d - z] : [px, py, z]
    m.paint(MAT.glass); m.quad(P(x, y, 0.012), P(x + ow, y, 0.012), P(x + ow, y + oh, 0.012), P(x, y + oh, 0.012))
    if (near) {
      m.paint(MAT.stone)
      m.quad(P(x - 0.1, y - 0.1, 0.04), P(x + ow + 0.1, y - 0.1, 0.04), P(x + ow + 0.1, y, 0.04), P(x - 0.1, y, 0.04)); m.quad(P(x - 0.1, y + oh, 0.04), P(x + ow + 0.1, y + oh, 0.04), P(x + ow + 0.1, y + oh + 0.12, 0.04), P(x - 0.1, y + oh + 0.12, 0.04))
      m.quad(P(x - 0.1, y, 0.04), P(x, y, 0.04), P(x, y + oh, 0.04), P(x - 0.1, y + oh, 0.04)); m.quad(P(x + ow, y, 0.04), P(x + ow + 0.1, y, 0.04), P(x + ow + 0.1, y + oh, 0.04), P(x + ow, y + oh, 0.04))
    }
    m.paint(MAT.plaster, s0, p0)
  }
  const sideBays = Math.max(1, Math.round(d / 2.6))
  for (const face of back ? ['r', 'l', 'b'] : ['r', 'l']) for (let f = near ? 1 : 0; f < floors; f++) for (let i = 0; i < (face === 'b' ? bays : sideBays); i++)
    if (rnd() > 0.3) simple(face, ((face === 'b' ? w : d) / (face === 'b' ? bays : sideBays)) * (i + 0.5) - 0.4, (f ? ground + (f - 1) * storey : 0.9) + 0.45, 0.8, 1.25)
  if (!near && !grand) for (let f = 0; f < floors; f++) for (let i = 0; i < bays; i++) if (rnd() > 0.25) simple('f', bw * (i + 0.5) - 0.4, (f ? ground + (f - 1) * storey : 0.9) + 0.45, 0.8, 1.25)
  // Stone base, string courses, corner stones.
  m.paint(MAT.stone)
  if (near || grand) {
    m.box(-0.08, 0, -d - 0.05, w + 0.08, base, 0.09, 'u')
    for (let f = 1; f < (grand ? floors : 2); f++) m.box(-0.06, ground + (f - 1) * storey - 0.02, -d, w + 0.06, ground + (f - 1) * storey + (grand ? 0.22 : 0.12), 0.1, 'b')
    if (grand || rnd() > 0.5) for (let y = base; y < h - 0.5; y += 0.62) for (const x of [0, w]) { const l = (Math.round(y / 0.62) % 2) ? 0.42 : 0.28; m.box(x ? w - l : -0.035, y, -l, x ? w + 0.035 : l, y + 0.55, 0.035, 'bu') }
    m.box(-0.12, h - 0.3, -d - 0.1, w + 0.12, h - 0.16, 0.16, 'b'); m.box(-0.2, h - 0.16, -d - 0.16, w + 0.2, h, 0.26, 'b')
  }
  m.paint(MAT.plaster, spot, spread)
  if (near && !shop && rnd() > 0.45 && floors > 2) { const i = bays / 2 | 0; balcony(m, i * bw + bw * 0.02, ground + 0.36, bw * 0.96, rnd() > 0.5) }
  if (grand) balcony(m, bw * 0.9, ground + 0.36, w - bw * 1.8, true)
  if (roofed) roof(m, w, d, h, Math.min(w, d) * 0.24, 0.38, near)
  if (rnd() > 0.35) {
    m.paint(MAT.plaster, spot, spread); const cx = w * (0.2 + 0.6 * rnd()), cz = -d * (0.3 + 0.3 * rnd())
    m.box(cx, h, cz - 0.5, cx + 0.5, h + 2, cz, 'u'); m.paint(MAT.tile)
    m.at(cx + 0.25, h + 2, cz - 0.25, 0, () => m.lathe([[0.3, 0], [0.42, 0.35], [0.36, 0.42], [0, 0.42]], 8))
  }
  if (awningSpot >= 0) awning(m, w * 0.34, base + 2.55, w * 0.64, 1.35, 0.72, awningSpot)
  m.uvShift = [0, 0]
  return { ground, storey, bw }
}

export function dome(m, r, spot, spread, { drum = 3, lantern = true, sides = 40, windows = true } = {}) {
  m.paint(MAT.plaster, spot, spread)
  m.lathe([[r * 1.02, 0], [r * 1.02, drum]], sides)
  m.paint(MAT.stone); m.lathe([[r * 1.02, drum - 0.3], [r * 1.1, drum - 0.2], [r * 1.12, drum], [r, drum + 0.05]], sides); m.lathe([[r * 1.1, 0], [r * 1.1, 0.4], [r * 1.02, 0.5]], sides)
  if (windows) for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; m.at(Math.sin(a) * r * 1.02, 0.7, Math.cos(a) * r * 1.02, a, () => { m.paint(MAT.stone); m.box(-0.5, -0.1, -0.1, 0.5, drum - 1, 0.08); m.paint(MAT.glass); m.wall(0.01, 0.01, []); const o = arch(-0.36, 0, 0.72, drum - 1.3, 'round'); for (let k = 1; k < o.length - 1; k++) m.tri([o[0][0], o[0][1], 0.1], [o[k + 1][0], o[k + 1][1], 0.1], [o[k][0], o[k][1], 0.1]) }) }
  m.paint(MAT.cloth, spot, spread)
  const p = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI / 2; p.push([r * Math.cos(a) + 0.001, drum + r * 1.12 * Math.sin(a)]) }
  m.lathe(p, sides)
  m.paint(MAT.stone)
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; m.tube(p.slice(0, 14).map(([q, y]) => [Math.cos(a) * (q + 0.03), y, Math.sin(a) * (q + 0.03)]), 0.09, 4) }
  if (lantern) m.at(0, drum + r * 1.1, 0, 0, () => {
    m.paint(MAT.stone); m.lathe([[r * 0.17, 0], [r * 0.17, r * 0.3], [r * 0.22, r * 0.32], [r * 0.22, r * 0.36]], 10); m.paint(MAT.cloth, spot, spread); m.lathe([[r * 0.2, r * 0.36], [r * 0.16, r * 0.48], [0.02, r * 0.58]], 10)
    m.paint(MAT.gold); m.lathe([[0.02, r * 0.56], [0.12, r * 0.62], [0.12, r * 0.65], [0.02, r * 0.7], [0.02, r * 0.86], [0, r * 0.88]], 8)
  })
}

export function bridge(m, span, width, rise, spot) {
  // Centred on the origin and crossing along x.
  const n = 22, y = u => rise * Math.sin(Math.PI * u) ** 0.9, x = u => (u - 0.5) * span, z = width / 2
  const under = u => { const k = (u - 0.5) * 2 / 0.8; return Math.abs(k) >= 1 ? -1 : (rise - 0.35) * Math.sqrt(1 - k * k) }
  m.paint(MAT.plaster, spot, 0)
  for (const s of [1, -1]) for (let i = 0; i < n * 2; i++) {
    const a = i / n / 2, b = (i + 1) / n / 2, lo0 = under(a), lo1 = under(b)
    const P = [[x(a), lo0, z * s], [x(b), lo1, z * s], [x(b), y(b) + 0.12, z * s], [x(a), y(a) + 0.12, z * s]]
    const uv = P.map(p => [p[0], p[1]])
    if (s > 0) m.quad(...P, uv); else m.quad(P[1], P[0], P[3], P[2], [uv[1], uv[0], uv[3], uv[2]])
  }
  m.paint(MAT.stone)
  for (let i = 0; i < n * 2; i++) {
    const a = i / n / 2, b = (i + 1) / n / 2
    if (under(a) > -1 || under(b) > -1) m.quad([x(a), Math.max(under(a), -0.4), -z], [x(b), Math.max(under(b), -0.4), -z], [x(b), Math.max(under(b), -0.4), z], [x(a), Math.max(under(a), -0.4), z])
    for (const s of [1, -1]) { // arch stones and coping
      const lo0 = under(a), lo1 = under(b)
      if (lo0 > -0.9 && lo1 > -0.9) { const P = [[x(a), lo0 - 0.01, (z + 0.05) * s], [x(b), lo1 - 0.01, (z + 0.05) * s], [x(b), lo1 + 0.32, (z + 0.05) * s], [x(a), lo0 + 0.32, (z + 0.05) * s]]; s > 0 ? m.quad(...P) : m.quad(P[1], P[0], P[3], P[2]) }
    }
  }
  const steps = 26
  for (let i = 0; i < steps; i++) { const a = i / steps, b = (i + 1) / steps, h = Math.max(y(a), y(b)); m.box(x(a), h - 0.4, -z + 0.02, x(b) + 0.03, h + 0.1, z - 0.02, 'fbu') }
  for (const s of [1, -1]) {
    m.paint(MAT.plaster, spot, 0)
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, P = (u, h, dz) => [x(u), y(u) + h, (z - 0.08) * s + dz]
      m.quad(P(a, 0.1, 0.11), P(b, 0.1, 0.11), P(b, 0.8, 0.11), P(a, 0.8, 0.11), [[x(a), 0], [x(b), 0], [x(b), 0.7], [x(a), 0.7]]); m.quad(P(b, 0.1, -0.11), P(a, 0.1, -0.11), P(a, 0.8, -0.11), P(b, 0.8, -0.11), [[x(b), 0], [x(a), 0], [x(a), 0.7], [x(b), 0.7]])
    }
    m.paint(MAT.stone)
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, P = (u, h, dz) => [x(u), y(u) + h, (z - 0.08) * s + dz]; m.quad(P(a, 0.92, 0.17), P(b, 0.92, 0.17), P(b, 0.92, -0.17), P(a, 0.92, -0.17)); m.quad(P(a, 0.78, 0.17), P(b, 0.78, 0.17), P(b, 0.92, 0.17), P(a, 0.92, 0.17)); m.quad(P(b, 0.78, -0.17), P(a, 0.78, -0.17), P(a, 0.92, -0.17), P(b, 0.92, -0.17)) }
    for (const u of [0.02, 0.98]) m.at(x(u), y(u), (z - 0.08) * s, 0, () => { m.box(-0.2, -0.6, -0.2, 0.2, 1.1, 0.2); m.lathe([[0.24, 1.1], [0.24, 1.18], [0.06, 1.25], [0.17, 1.42], [0.12, 1.56], [0, 1.6]], 10) })
  }
}

export function umbrella(m, x, z, spot, size = 1.5, tall = 2.5, turn = 0) {
  m.at(x, 0, z, turn, () => {
    m.paint(MAT.wood); m.tube([[0, 0, 0], [0, tall + 0.1, 0]], 0.03, 6)
    m.paint(MAT.stone); m.lathe([[0.3, 0], [0.3, 0.1], [0.1, 0.16]], 10)
    m.paint(MAT.cloth, spot, 0)
    m.sheet(32, 5, (u, v) => { const a = u * Math.PI * 2, r = size * (1 - v), rib = Math.abs(Math.sin(a * 4)); return [Math.cos(-a) * r * (1 - 0.06 * rib * (1 - v)), tall - 0.55 * (1 - v) ** 1.6 - 0.05 * rib * (1 - v), Math.sin(-a) * r * (1 - 0.06 * rib * (1 - v))] }, [size * 4, size], true)
    m.sheet(48, 1, (u, v) => { const a = u * Math.PI * 2, rib = Math.abs(Math.sin(a * 4)), r = size * (1 - 0.06 * rib); return [Math.cos(-a) * r, tall - 0.55 - 0.05 * rib - (1 - v) * (0.13 + 0.06 * Math.abs(Math.sin(a * 12))), Math.sin(-a) * r] }, [size * 4, 0.2], true)
  })
}

export function boat(m, spot, { length = 6.4, beam = 1.35, high = 1, canopy = false, sail = false, gondola = true } = {}) {
  // Bow toward +z, waterline at y = 0.
  const L = length / 2
  const half = t => beam / 2 * Math.max(0, 1 - Math.abs(t) ** 2.6) ** 0.8, sheer = t => (0.42 + 0.5 * Math.abs(t) ** 3.2) * high, keel = t => -0.28 + 0.6 * Math.abs(t) ** 4
  m.paint(MAT.hull, spot, 0)
  for (const s of [1, -1]) m.sheet(28, 5, (u, v) => { const t = (s > 0 ? u : 1 - u) * 2 - 1, y = keel(t) + (sheer(t) - keel(t)) * v; return [s * half(t) * (0.35 + 0.65 * Math.sqrt(v)), y, -t * L * s * s] }, [length, 0.9])
  m.paint(MAT.wood)
  for (const s of [1, -1]) {
    m.sheet(28, 3, (u, v) => { const t = (s > 0 ? 1 - u : u) * 2 - 1, y = 0.02 + (sheer(t) - 0.02) * v; return [s * half(t) * (0.3 + 0.62 * Math.sqrt(v)), y, -t * L] }, [length, 0.5])
    m.tube(Array.from({ length: 25 }, (_, i) => { const t = i / 12 - 1; return [s * half(t), sheer(t) + 0.02, -t * L] }), 0.035, 5)
  }
  m.sheet(20, 2, (u, v) => { const t = u * 1.7 - 0.85; return [(v * 2 - 1) * half(t) * 0.8, 0.04, -t * L] }, [length, 1], true)
  for (const t of [-0.45, 0.05, 0.5]) m.box(-half(t) * 0.95, 0.26, -t * L - 0.12, half(t) * 0.95, 0.31, -t * L + 0.12)
  if (gondola) {
    m.paint(MAT.iron); m.tube([[0, 0.7, L * 0.96], [0, 1.05, L * 1.04], [0, 1.4, L * 1.05], [0, 1.62, L * 0.98], [0, 1.6, L * 0.9]], u => 0.055 - 0.02 * u, 6)
    for (let i = 0; i < 6; i++) m.box(-0.015, 0.86 + i * 0.1, L * 1.03, 0.015, 0.91 + i * 0.1, L * 1.03 + 0.2)
    m.tube([[0, 0.7, -L * 0.96], [0, 1.1, -L * 1.06], [0, 1.35, -L * 1.02]], 0.045, 6)
  }
  if (canopy) {
    m.paint(MAT.wood); for (const s of [1, -1]) for (const z of [-0.8, 0.8]) m.tube([[s * beam * 0.36, 0.3, z], [s * beam * 0.36, 1.65, z]], 0.025, 5)
    m.paint(MAT.cloth, spot, 0)
    m.sheet(16, 3, (u, v) => [(u - 0.5) * beam * 0.95, 1.62 + 0.3 * Math.sin(u * Math.PI), (0.5 - v) * 2], [2.2, 2], true)
  }
  if (sail) {
    m.paint(MAT.wood); m.tube([[0, 0, 0.6], [0, sail, 0.5]], 0.06, 6); m.tube([[0, 0.9, 0.55], [0.5, 1.1, -L * 0.95]], 0.04, 5)
    m.paint(MAT.cloth, spot, 0)
    m.sheet(12, 14, (u, v) => { const w = (1 - v) ** 0.85, z = 0.5 - u * L * 1.35 * w; return [Math.sin(u * Math.PI) * 0.55 * w + u * 0.5 * w, 1 + v * (sail - 1.2), z] }, [L * 1.4, sail], true)
  }
}
