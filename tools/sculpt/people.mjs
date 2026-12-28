// The people of Lacuna. `node tools/sculpt/people.mjs` rebuilds docs/play/models.
import { writeFileSync, mkdirSync } from 'node:fs'
import { Figure, add, sub, mul, lerp, norm, cross, clamp, mix, noise, ball, egg, limb, chain, box, ring, union, carve, both, bend, smin, smax } from './clay.mjs'

const M = { wood: 3, cloth: 4, iron: 7, rope: 11, gold: 12, skin: 15, hair: 16, linen: 17, wool: 18, eye: 19, leather: 20, straw: 21 }
const PRINT = 253 // wears the player's own newest print
let seed = 1
const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647 }

function skeleton(s) {
  const H = s.tall, w = s.wide, b = []
  const bone = (name, parent, head, tail) => b.push({ name, parent, head, tail })
  const y = k => k * H
  bone('hips', null, [0, y(0.9), 0], [0, y(0.99), 0]); bone('spine', 'hips', [0, y(0.99), 0], [0, y(1.11), -0.005]); bone('chest', 'spine', [0, y(1.11), -0.005], [0, y(1.25), -0.01])
  bone('neck', 'chest', [0, y(1.27), -0.01], [0, y(1.345), 0]); bone('head', 'neck', [0, y(1.345), 0], [0, y(1.55), 0])
  for (const [k, n] of [[-1, 'R'], [1, 'L']]) {
    const sh = [k * 0.158 * w, y(1.235), -0.01], el = [k * (0.158 * w + 0.115), y(1.015), -0.02], wr = [k * (0.158 * w + 0.185), y(0.815), 0.05], hand = [k * (0.158 * w + 0.205), y(0.735), 0.085], tip = [k * (0.158 * w + 0.212), y(0.675), 0.12]
    bone('arm' + n, 'chest', sh, el); bone('fore' + n, 'arm' + n, el, wr); bone('hand' + n, 'fore' + n, wr, hand); bone('grip' + n, 'hand' + n, hand, tip)
    const hip = [k * 0.085 * w, y(0.86), 0], kn = [k * 0.1 * w, y(0.47), 0.012], an = [k * 0.105 * w, y(0.09), -0.01]
    bone('leg' + n, 'hips', hip, kn); bone('shin' + n, 'leg' + n, kn, an); bone('foot' + n, 'shin' + n, an, [k * 0.112 * w, 0.03, 0.12])
  }
  return b
}
const at = (f, name, end = 'head') => f.bones[f.names.indexOf(name)][end]

function hand(f, side, s) {
  const k = side === 'R' ? -1 : 1, wr = at(f, 'hand' + side), pa = at(f, 'grip' + side), fore = at(f, 'fore' + side)
  const down = norm(sub(pa, wr)), out = [k, 0, 0], fwd = norm(cross(out, down)).map(x => x * k), across = norm(cross(down, out)).map(x => x * -k)
  void fwd
  const g = s.hand || 1, P = (d, a, o) => add(add(add(wr, mul(down, d * g)), mul(across, a * g)), mul(out, o * g))
  const parts = [limb(fore, wr, 0.04 * s.arm, 0.027 * s.arm), egg(P(0.05, 0, 0), [0.021 * g, 0.045 * g, 0.037 * g])]
  parts.push(limb(P(0.03, -0.022, 0), P(0.078, -0.026, 0), 0.016 * g, 0.012 * g), limb(P(0.03, 0.02, 0), P(0.078, 0.028, 0), 0.016 * g, 0.012 * g))
  const fingers = []
  for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.0185, L = [0.92, 1.05, 1, 0.8][i], c = 0.012 + i * 0.003
    fingers.push(chain([P(0.078, a, 0), P(0.078 + 0.036 * L, a * 1.08, -c * 0.6), P(0.078 + 0.058 * L, a * 1.06, -c * 1.9), P(0.078 + 0.068 * L, a, -c * 3.1)], [0.0102 * g, 0.0092 * g, 0.0084 * g, 0.007 * g], 0.004))
  }
  const thumb = chain([P(0.022, 0.026, -0.006), P(0.05, 0.05, -0.02), P(0.076, 0.054, -0.034)], [0.015 * g, 0.0115 * g, 0.0085 * g], 0.006)
  const whole = p => { let d = parts.reduce((a, q) => smin(a, q(p), 0.018), 1e9); d = smin(d, thumb(p), 0.012); let e = 1e9; for (const q of fingers) e = Math.min(e, q(p)); return smin(d, e, 0.007) }
  const lo = [0, 1, 2].map(i => Math.min(fore[i], wr[i], pa[i]) - 0.09), hi = [0, 1, 2].map(i => Math.max(fore[i], wr[i], pa[i]) + 0.09); lo[1] -= 0.04
  f.clay(whole, lo, hi, 0.0048 * (s.coarse || 1), { mat: M.skin, bones: ['fore' + side, 'hand' + side, 'grip' + side], sharp: 6, seed: s.skin })
}

function head(f, s) {
  const y = s.tall * 1.345 + 0.118, H = (x, dy, z) => [x, y + dy, z], q = s.face
  const skull = union(0.03,
    egg(H(0, 0.012, -0.012), [0.106, 0.118, 0.12]), limb(H(0, -0.03, 0.03), H(0, -0.088 - q.chin * 0.01, 0.052 + q.chin * 0.006), 0.084 * q.jaw, 0.04 * q.jaw),
    egg(H(0.045, -0.034, 0.056), [0.038, 0.036, 0.034]), egg(H(-0.045, -0.034, 0.056), [0.038, 0.036, 0.034]))
  const brow = union(0.012, egg(H(0.036, 0.018, 0.088), [0.032, 0.012, 0.016]), egg(H(-0.036, 0.018, 0.088), [0.032, 0.012, 0.016]))
  const sockets = union(0.004, egg(H(0.041, -0.007, 0.112), [0.029, 0.02, 0.022]), egg(H(-0.041, -0.007, 0.112), [0.029, 0.02, 0.022]))
  const nose = union(0.012, limb(H(0, 0.004, 0.1), H(0, -0.034, 0.122 + q.nose * 0.008), 0.0095, 0.0145 * (1 + q.nose * 0.2)), ball(H(0.0115, -0.037, 0.111), 0.0088), ball(H(-0.0115, -0.037, 0.111), 0.0088))
  const lips = union(0.004, egg(H(0.0085, -0.0618, 0.0985), [0.0145, 0.0034, 0.0068]), egg(H(-0.0085, -0.0618, 0.0985), [0.0145, 0.0034, 0.0068]), egg(H(0, -0.0688, 0.0972), [0.0145, 0.0044, 0.0068]))
  const ears = p => { const m = [Math.abs(p[0]), p[1], p[2]]; return carve(egg(H(0.107, -0.018, -0.012), [0.013, 0.031, 0.021]), egg(H(0.117, -0.016, -0.004), [0.009, 0.019, 0.012]), 0.006)(m) }
  const neck = limb([0, y - 0.1, -0.012], [0, s.tall * 1.235, -0.02], 0.047 * s.neck, 0.057 * s.neck)
  const face = p => { let d = smin(skull(p), brow(p), 0.02); d = smax(d, -sockets(p), 0.014); d = smin(d, nose(p), 0.014); d = smin(d, lips(p), 0.011); d = Math.max(d, -(Math.hypot((p[1] - y + 0.0655) / 0.0014, (p[2] - 0.11) / 0.012, p[0] / 0.021) - 1) * 0.0016); d = smin(d, ears(p), 0.008); return smin(d, neck(p), 0.03) }
  const lipTone = p => { const d = lips(p); return d < 0.0012 && p[2] > 0.08 ? 0.86 : s.skin }
  f.clay(face, [-0.14, s.tall * 1.2, -0.15], [0.14, y + 0.15, 0.15], 0.0042 * (s.coarse || 1), { mat: M.skin, bones: ['head', 'neck', 'chest'], sharp: 5, tone: lipTone })
  for (const k of [1, -1]) {
    // Eyes are real balls set in the sockets. The shader paints iris and light from "tone".
    const c = H(k * 0.0405, -0.008, 0.0835), r = 0.0245, pos = [], nor = [], tri = [], uv = [], N = 20
    for (let j = 0; j <= N / 2; j++) for (let i = 0; i < N; i++) { const a = j / (N / 2) * Math.PI / 2, b = i / N * 6.2832, n = norm([Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)]); pos.push(add(c, mul(n, r))); nor.push(n); uv.push([n[0], n[1]]) }
    for (let j = 0; j < N / 2; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; tri.push(a, a + N, b + N, a, b + N, b) }
    f.push({ pos, nor, tri, uv }, { mat: M.eye, bones: ['head'], seed: s.iris })
    const lid = (dy, open) => Array.from({ length: 11 }, (_, i) => { const t = i / 10 * 2 - 1, x = t * 0.025; const yy = dy * (1 - t * t) + 0.003 * t * (k > 0 ? 1 : -1) * (open ? 1 : 0.4), z = Math.sqrt(Math.max(0, (r + 0.0016) ** 2 - x * x * 0.9 - yy * yy)); return add(c, [x, yy, z]) })
    const upper = lid(0.0115 - s.sleepy * 0.005, true), lower = lid(-0.0115, false)
    f.cord(upper.map(p => add(p, [0, 0.0042, -0.0014])), 0.0052, 6, { mat: M.skin, bones: ['head'], seed: s.skin }); f.cord(lower.map(p => add(p, [0, -0.0042, -0.0034])), 0.0044, 6, { mat: M.skin, bones: ['head'], seed: s.skin })
    f.cord(upper.map((p, i) => add(p, [k * (i / 10 - 0.5) * (k > 0 ? 0.004 : -0.004), 0.0002, 0.0034])), t => 0.0015 * (1 - Math.abs(t * 2 - 1) ** 3 * 0.6), 5, { mat: M.hair, bones: ['head'], seed: 0.02 })
    f.cord(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return H(k * (0.017 + t * 0.049), 0.0215 + Math.sin(t * 2.2 + 0.4) * 0.0095 * q.arch - t * 0.004, 0.107 - t * t * 0.03) }), t => s.browSize * (0.0042 - Math.abs(t - 0.35) * 0.0038), 6, { mat: M.hair, bones: ['head'], seed: s.hairTone })
  }
  return y
}

/** A ringlet: a cord wound around a falling line. */
function curl(f, from, dir, length, radius, thick, turns, tone, bones) {
  const n = Math.max(9, Math.round(turns * 11)), a = norm(cross(dir, [0.3, 0.2, 1])), b = cross(norm(dir), a), phase = rnd() * 6.28, fall = 0.35 + rnd() * 0.5
  f.cord(Array.from({ length: n + 1 }, (_, i) => { const t = i / n, w = phase + t * turns * 6.283, r = radius * Math.min(1, t * 4) * (1 - t * 0.25); return add(add(from, add(mul(norm(dir), t * length), [0, -fall * length * t * t, 0])), add(mul(a, Math.cos(w) * r), mul(b, Math.sin(w) * r))) }), t => thick * (1 - t * 0.55) * Math.min(1, 0.4 + t * 5), 4, { mat: M.hair, bones, seed: tone + (rnd() - 0.5) * 0.12, sharp: 4 })
}

function clothes(f, s) {
  const y = k => k * s.tall, w = s.wide, g = s.girth, C = s.coarse || 1
  const fold = (amount, fx, fy) => p => amount * (noise([p[0] * fx, p[1] * fy, p[2] * fx]) + 0.5 * noise([p[0] * fx * 2.3 + 5, p[1] * fy * 2.1, p[2] * fx * 2.3]))
  // Shirt: torso and ballooning sleeves in one skin of cloth.
  const torso = union(0.05, limb([0, y(1.02), 0], [0, y(1.17), -0.004], 0.112 * g, 0.122 * g, 0.86), egg([0, y(1.2), -0.012], [0.165 * w, 0.075, 0.095 * g]), limb([0, y(0.93), 0], [0, y(1.0), 0], 0.13 * g, 0.115 * g, 0.9), limb([0, y(1.26), -0.014], [0, y(1.29), -0.012], 0.068, 0.058))
  const sleeves = ['R', 'L'].map(n => {
    const a = at(f, 'arm' + n), e = at(f, 'fore' + n), h = at(f, 'hand' + n), end = lerp(e, h, s.sleeve), m = lerp(a, e, 0.72)
    return union(0.03, limb(a, m, 0.062 * s.arm, 0.066 * s.arm * s.puff), limb(m, lerp(e, end, 0.55), 0.066 * s.arm * s.puff, 0.06 * s.arm * s.puff), limb(lerp(e, end, 0.6), end, 0.054 * s.arm, 0.042 * s.arm))
  })
  const shirt = bend(p => smin(torso(p), Math.min(sleeves[0](p), sleeves[1](p)), 0.035), fold(0.005 * s.creased, 16, 26))
  const collarCut = egg([0, y(1.315), 0.045], [0.05, 0.075, 0.07])
  f.clay(carve(shirt, collarCut, 0.008), [-0.42 * w - 0.05, y(0.8) - 0.03, -0.2 * g], [0.42 * w + 0.05, y(1.33), 0.2 * g], 0.0068 * C, { mat: M.linen, bones: ['hips', 'spine', 'chest', 'armR', 'armL', 'foreR', 'foreL', 'neck'], sharp: 5, seed: s.shirt, spot: s.shirtPrint ? PRINT : 254 })
  for (const n of ['R', 'L']) { // rolled cuffs
    const e = at(f, 'fore' + n), h = at(f, 'hand' + n), c = lerp(e, h, s.sleeve), d = norm(sub(h, e))
    for (const [o, r, t] of [[0, 0.044, 0.012], [0.018, 0.041, 0.0095]]) { const m = add(c, mul(d, o)), a = norm(cross(d, [0, 0, 1])), b = cross(d, a); f.cord(Array.from({ length: 17 }, (_, i) => { const q = i / 16 * 6.2832; return add(m, mul(add(mul(a, Math.cos(q)), mul(b, Math.sin(q))), r * s.arm)) }), t, 7, { mat: M.linen, bones: ['fore' + n], seed: s.shirt }) }
  }
  // Collar.
  f.cord(Array.from({ length: 15 }, (_, i) => { const a = (i / 14 * 1.64 + 0.18) * Math.PI - Math.PI * 0.5 + Math.PI; return [Math.sin(a) * 0.066, y(1.292) + Math.cos(a) * -0.012, Math.cos(a) * 0.066 - 0.008] }), 0.0105, 6, { mat: M.linen, bones: ['chest', 'neck'], seed: s.shirt })
  // Trousers.
  const legs = ['R', 'L'].map(n => { const a = at(f, 'leg' + n), k = at(f, 'shin' + n), t = at(f, 'foot' + n), end = lerp(k, t, s.hem); return union(0.05, limb([a[0] * 0.9, a[1] + 0.02, 0], lerp(a, k, 0.6), 0.092 * g, 0.082 * g * s.baggy), limb(lerp(a, k, 0.6), lerp(k, end, 0.6), 0.082 * g * s.baggy, 0.076 * g * s.baggy), limb(lerp(k, end, 0.6), end, 0.074 * g * s.baggy, 0.05 * g)) })
  const seat = limb([-0.03, y(0.9), -0.004], [0.03, y(0.9), -0.004], 0.128 * g, 0.128 * g, 0.92)
  f.clay(bend(p => smin(seat(p), Math.min(legs[0](p), legs[1](p)), 0.05), fold(0.006, 13, 17)), [-0.24 * g, 0.04, -0.2 * g], [0.24 * g, y(1.0), 0.2 * g], 0.0085 * C, { mat: M.wool, bones: ['hips', 'legR', 'legL', 'shinR', 'shinL'], sharp: 5, seed: s.trousers })
  for (const n of ['R', 'L']) {
    const t = at(f, 'foot' + n), k = n === 'R' ? -1 : 1, x = t[0]
    f.clay(limb(lerp(at(f, 'shin' + n), t, 0.66), [x, 0.06, 0], 0.037, 0.034), [x - 0.06, 0.02, -0.07], [x + 0.06, y(0.26), 0.07], 0.008 * C, { mat: s.socks ? M.wool : M.skin, bones: ['shin' + n, 'foot' + n], seed: s.socks || s.skin })
    const clog = union(0.03, egg([x + k * 0.004, 0.05, 0.075], [0.052, 0.045, 0.085]), egg([x, 0.052, -0.025], [0.043, 0.04, 0.062]), limb([x + k * 0.004, 0.056, 0.12], [x + k * 0.002, 0.07, 0.165], 0.026, 0.012))
    const hollow = egg([x, 0.115, -0.03], [0.036, 0.052, 0.062]), sole = p => 0.004 - p[1]
    f.clay(p => smax(carve(clog, hollow, 0.01)(p), sole(p), 0.008), [x - 0.08, -0.01, -0.12], [x + 0.08, 0.13, 0.2], 0.0058 * C, { mat: s.boots ? M.leather : M.wood, bones: ['foot' + n], seed: 0.55 })
  }
}

function apron(f, s) {
  const y = k => k * s.tall, g = s.girth
  const wave = (a, v) => 0.012 * Math.sin(a * 6 + 1) * v + 0.008 * Math.sin(a * 11) * v
  // Skirt of the apron, open at the back.
  f.cloth(34, 22, (u, v) => { const a = (u - 0.5) * 4.3, d = 1 - v, r = (0.127 + 0.092 * d ** 0.8) * g + wave(a, d); return [Math.sin(a) * r, mix(y(1.006), y(0.43), d) + 0.012 * Math.cos(a * 2) * d, Math.cos(a) * r * 0.94] }, 0.006, { mat: M.cloth, bones: ['hips', 'legR', 'legL', 'apron'], sharp: 2.4, spot: PRINT, size: [1.15, 0.98] })
  // Bib.
  f.cloth(16, 12, (u, v) => { const a = (u - 0.5) * (1.75 - 0.35 * v), r = (0.129 + 0.006 * v + 0.01 * Math.sin(v * 3.1)) * g; return [Math.sin(a) * r, mix(y(1.0), y(1.185), v), Math.cos(a) * r * 0.92 + 0.004] }, 0.006, { mat: M.cloth, bones: ['spine', 'chest'], sharp: 4, spot: PRINT, size: [0.3, 0.32] })
  for (const k of [1, -1]) { // straps and pocket brushes
    f.cord([[k * 0.088, y(1.175), 0.106], [k * 0.092, y(1.23), 0.09], [k * 0.092, y(1.275), 0.03], [k * 0.08, y(1.27), -0.05], [k * 0.05, y(1.2), -0.112], [k * 0.02, y(1.08), -0.118], [k * 0.015, y(1.01), -0.128]].map(p => [p[0] * g, p[1], p[2] * g]), 0.0095, 6, { mat: M.leather, bones: ['chest', 'spine'], sharp: 4, seed: 0.4 })
  }
  f.cord(Array.from({ length: 29 }, (_, i) => { const a = i / 28 * 6.2832; return [Math.sin(a) * 0.131 * g, y(1.003), Math.cos(a) * 0.122 * g] }), 0.0125, 7, { mat: M.cloth, bones: ['spine', 'hips'], seed: 0.5, spot: 254 })
  f.cloth(10, 8, (u, v) => { const a = 0.62 + (u - 0.5) * 0.72, d = 0.2 + (1 - v) * 0.24, r = (0.127 + 0.092 * d ** 0.8) * g + 0.012; return [Math.sin(a) * r, mix(y(1.0), y(0.43), d), Math.cos(a) * r * 0.94] }, 0.008, { mat: M.cloth, bones: ['hips', 'apron', 'legL'], sharp: 2.4, spot: 254, seed: 0.5, size: [0.2, 0.2] })
  for (let i = 0; i < 3; i++) { const a = 0.5 + i * 0.13, r = 0.172 * g, p = [Math.sin(a) * r, y(0.88), Math.cos(a) * r]; f.cord([p, add(p, [0.004 * i, 0.09, 0.002])], 0.0048, 6, { mat: M.wood, bones: ['hips'], seed: 0.3 + i * 0.2 }); f.cord([add(p, [0.004 * i, 0.09, 0.002]), add(p, [0.004 * i, 0.108, 0.002]), add(p, [0.004 * i, 0.124, 0.002])], t => 0.0066 * (1 - t * 0.75), 6, { mat: M.hair, bones: ['hips'], seed: 0.5 }) }
  // The bow, which bounces.
  for (const k of [1, -1]) {
    f.cloth(16, 4, (u, v) => { const a = u * 6.2832, l = 0.055 + 0.05 * Math.sin(u * Math.PI) ** 1; return [k * (0.012 + l * Math.sin(u * Math.PI) * 1.25), y(1.0) + Math.sin(a) * 0.036 + (v - 0.5) * 0.012, -0.134 * g - 0.012 - v * 0.062 * (0.4 + Math.sin(u * Math.PI)) + 0.012 * Math.cos(a)] }, 0.005, { mat: M.cloth, bones: ['bow'], spot: 254, seed: 0.5, size: [0.3, 0.06] })
    f.cloth(5, 14, (u, v) => { const d = 1 - v; return [k * (0.014 + d * 0.075) + (u - 0.5) * (0.035 + 0.045 * d), y(0.99) - d * 0.34, -0.137 * g - 0.01 - 0.035 * d - 0.012 * Math.sin(d * 7 + k) - Math.abs(u - 0.5) * 0.02] }, 0.005, { mat: M.cloth, bones: ['bow', k > 0 ? 'tieL' : 'tieR'], sharp: 3, spot: 254, seed: 0.5, size: [0.07, 0.35] })
  }
  f.clay(ball([0, y(1.0), -0.142 * g], 0.022), [-0.04, y(0.96), -0.2 * g - 0.03], [0.04, y(1.04), -0.1], 0.007, { mat: M.cloth, bones: ['bow'], spot: 254, seed: 0.5 })
}

function scarf(f, y) {
  // A band of cloth folded around the head, higher in front, knotted at the nape.
  const skull = egg([0, y + 0.012, -0.012], [0.112, 0.125, 0.127])
  const tilt = p => (p[1] - y) * 0.9 - (p[2] + 0.01) * 0.44 - 0.062
  const band = p => { const h = tilt(p); return smax(Math.abs(skull(p) - 0.004 + 0.0045 * Math.sin(h * 170 + noise([p[0] * 14, p[1] * 14, p[2] * 14]) * 1.6)) - 0.0075, Math.abs(h) - 0.042, 0.012) }
  f.clay(band, [-0.15, y - 0.1, -0.17], [0.15, y + 0.17, 0.15], 0.0046, { mat: M.cloth, bones: ['head'], spot: PRINT, uv: p => [Math.atan2(p[0], p[2]) * 0.2 + 0.4, tilt(p) * 1.6 + 0.3] })
  const knot = [0, y - 0.052, -0.142]
  f.clay(union(0.012, egg(knot, [0.024, 0.02, 0.018]), egg(add(knot, [0.02, 0.008, 0.002]), [0.02, 0.012, 0.014]), egg(add(knot, [-0.02, 0.008, 0.002]), [0.02, 0.012, 0.014])), add(knot, [-0.06, -0.05, -0.05]), add(knot, [0.06, 0.05, 0.05]), 0.005, { mat: M.cloth, bones: ['head'], spot: PRINT, uv: p => [p[0] + 0.3, p[1]] })
  for (const k of [1, -1]) f.cloth(6, 16, (u, v) => { const d = 1 - v, w = 0.026 + 0.05 * Math.sin(Math.min(1, d * 1.25) * Math.PI * 0.62) * (d > 0.86 ? 1 - (d - 0.86) * 4 * Math.abs(u - (k > 0 ? 0 : 1)) : 1); return [knot[0] + k * (0.012 + 0.038 * d) + (u - 0.5) * w * 1.2, knot[1] - 0.004 - d * (0.245 + 0.04 * k), knot[2] - 0.01 - 0.05 * Math.sin(d * 2.2) - 0.012 * Math.sin(u * 6.28 + d * 5)] }, 0.004, { mat: M.cloth, bones: ['head', k > 0 ? 'tailL1' : 'tailR1', k > 0 ? 'tailL2' : 'tailR2', k > 0 ? 'tailL3' : 'tailR3'], sharp: 4, spot: PRINT, size: [0.12, 0.42] })
}

function addTails(b, y) {
  for (const k of [1, -1]) { const n = k > 0 ? 'tailL' : 'tailR', P = d => [k * (0.012 + 0.038 * d), y - 0.056 - d * (0.245 + 0.04 * k), -0.152 - 0.05 * Math.sin(d * 2.2)]; b.push({ name: n + '1', parent: 'head', head: P(0), tail: P(0.33) }, { name: n + '2', parent: n + '1', head: P(0.33), tail: P(0.66) }, { name: n + '3', parent: n + '2', head: P(0.66), tail: P(1) }) }
}

function neris() {
  seed = 77
  const s = { tall: 1, wide: 1, girth: 0.94, arm: 0.94, neck: 0.86, puff: 1.18, sleeve: 0.34, creased: 1.2, hem: 0.62, baggy: 1.12, skin: 0.42, iris: 0.35, sleepy: 0.45, browSize: 1.25, hairTone: 0.1, shirt: 0.92, trousers: 0.25, face: { chin: 0, jaw: 0.94, nose: 0, arch: 1 } }
  const b = skeleton(s), y = s.tall * 1.345 + 0.118
  b.push({ name: 'bun', parent: 'head', head: [0, y + 0.08, -0.08], tail: [0, y + 0.18, -0.15] }, { name: 'apron', parent: 'hips', head: [0, 0.72, 0.16], tail: [0, 0.44, 0.21] }, { name: 'bow', parent: 'spine', head: [0, 1.0, -0.13], tail: [0, 0.98, -0.2] }, { name: 'tieL', parent: 'bow', head: [0.02, 0.95, -0.165], tail: [0.09, 0.65, -0.2] }, { name: 'tieR', parent: 'bow', head: [-0.02, 0.95, -0.165], tail: [-0.09, 0.65, -0.2] })
  addTails(b, y)
  const f = new Figure(b)
  clothes(f, s); hand(f, 'R', s); hand(f, 'L', s); head(f, s); apron(f, s); scarf(f, y)
  // Hair: soft masses for the shadow, ringlets for the light.
  const lump = (c, r) => bend(egg(c, r), p => 0.011 * noise([p[0] * 30, p[1] * 30, p[2] * 30]) + 0.006 * noise([p[0] * 62, p[1] * 62, p[2] * 62]))
  const cap = both(egg([0, y + 0.02, -0.02], [0.114, 0.124, 0.128]), p => Math.max(p[2] * 0.75 - (p[1] - y) * 0.9 - 0.035, -(p[1] - y + 0.085)), 0.01)
  const bun = union(0.03, lump([0, y + 0.135, -0.115], [0.112, 0.098, 0.1]), lump([0.055, y + 0.09, -0.145], [0.066, 0.066, 0.06]), lump([-0.06, y + 0.1, -0.135], [0.066, 0.07, 0.062]), lump([0.012, y + 0.2, -0.1], [0.07, 0.05, 0.062]))
  f.clay(union(0.02, cap, bend(egg([0, y - 0.03, -0.07], [0.1, 0.07, 0.07]), p => 0.006 * noise([p[0] * 40, p[1] * 40, p[2] * 40]))), [-0.15, y - 0.13, -0.18], [0.15, y + 0.17, 0.14], 0.006, { mat: M.hair, bones: ['head'], seed: 0.08 })
  f.clay(bun, [-0.19, y - 0.01, -0.27], [0.19, y + 0.29, 0.02], 0.0062, { mat: M.hair, bones: ['head', 'bun'], sharp: 4, seed: 0.09 })
  for (let i = 0; i < 230; i++) { // the bun's curls
    const a = rnd() * 6.283, e = Math.acos(1 - rnd() * 1.75), d = [Math.sin(e) * Math.sin(a), Math.cos(e), Math.sin(e) * Math.cos(a)], c = [0, y + 0.13, -0.118]
    if (d[2] > 0.6 && d[1] < 0.2) continue
    curl(f, add(c, [d[0] * 0.094, d[1] * 0.088, d[2] * 0.086]), add(d, [0, 0.12, 0]), 0.034 + rnd() * 0.05, 0.0085 + rnd() * 0.0075, 0.0036 + rnd() * 0.002, 1.1 + rnd() * 1.2, 0.06 + rnd() * 0.16, ['bun', 'head'])
  }
  for (const k of [1, -1]) for (let i = 5; i < 13; i++) curl(f, [k * (0.082 + i * 0.0028), y + 0.045 - i * 0.012, 0.075 - i * 0.0135], [k * 0.45, -1, 0.3 - i * 0.05], 0.06 + rnd() * 0.05, 0.0095 + rnd() * 0.004, 0.0052, 1.8 + rnd() * 1.4, 0.12, ['head'])
  for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.026 + rnd() * 0.006; curl(f, [x, y + 0.092 - Math.abs(x) * 0.25, 0.1 - Math.abs(x) * 0.42], [x * 4 + (rnd() - 0.3) * 0.5, -0.25, 0.75], 0.026 + rnd() * 0.014, 0.0085, 0.005, 1.3 + rnd(), 0.12, ['head']) }
  for (let i = 0; i < 16; i++) { const a = (i / 15 - 0.5) * 2.3; curl(f, [Math.sin(a) * 0.088, y - 0.052, -Math.cos(a) * 0.098], [Math.sin(a) * 0.5, -1, -0.35], 0.05 + rnd() * 0.05, 0.009, 0.0046, 1.8 + rnd(), 0.12, ['head', 'neck']) }
  for (const k of [1, -1]) f.cord(Array.from({ length: 21 }, (_, i) => { const a = i / 20 * 6.2832; return [k * 0.116 + Math.cos(a) * 0.003, y - 0.074 + Math.cos(a) * 0.024, -0.004 + Math.sin(a) * 0.024] }), 0.0029, 6, { mat: M.gold, bones: ['head'] })
  return f
}

function osk() {
  seed = 901
  const s = { tall: 1.1, wide: 1.24, girth: 1.2, arm: 1.22, neck: 1.2, puff: 1, sleeve: 0.2, creased: 1, hem: 0.92, baggy: 0.98, hand: 1.18, skin: 0.62, iris: 0.75, sleepy: 0.7, browSize: 1.9, hairTone: 0.62, shirt: 0.12, trousers: 0.08, boots: true, socks: 0.1, face: { chin: 1.2, jaw: 1.1, nose: 1.4, arch: 0.7 } }
  const b = skeleton(s), y = s.tall * 1.345 + 0.118
  b.push({ name: 'sash', parent: 'hips', head: [-0.13, 1.0, 0.09], tail: [-0.17, 0.66, 0.1] })
  const f = new Figure(b)
  clothes(f, s); hand(f, 'R', s); hand(f, 'L', s); head(f, s)
  const rough = p => 0.007 * noise([p[0] * 44, p[1] * 30, p[2] * 44]) + 0.004 * noise([p[0] * 90, p[1] * 60, p[2] * 90])
  const beard = carve(union(0.03, egg([0, y - 0.092, 0.056], [0.078, 0.062, 0.05]), egg([0, y - 0.13, 0.06], [0.052, 0.058, 0.036]), limb([0.085, y - 0.03, 0.01], [0.05, y - 0.09, 0.05], 0.022, 0.032), limb([-0.085, y - 0.03, 0.01], [-0.05, y - 0.09, 0.05], 0.022, 0.032)), union(0.01, egg([0, y - 0.066, 0.118], [0.022, 0.0085, 0.024]), egg([0, y - 0.02, 0.12], [0.05, 0.03, 0.05])), 0.012)
  const tache = union(0.008, limb([0.006, y - 0.05, 0.121], [0.046, y - 0.066, 0.1], 0.0105, 0.006), limb([-0.006, y - 0.05, 0.121], [-0.046, y - 0.066, 0.1], 0.0105, 0.006))
  f.clay(bend(union(0.008, beard, tache), rough), [-0.13, y - 0.22, -0.03], [0.13, y + 0.02, 0.15], 0.0052, { mat: M.hair, bones: ['head'], seed: 0.62 })
  f.clay(bend(both(egg([0, y + 0.012, -0.018], [0.114, 0.12, 0.126]), p => Math.max(p[2] - 0.03 - (p[1] - y) * 0.4, -(p[1] - y + 0.09)), 0.012), rough), [-0.15, y - 0.12, -0.17], [0.15, y + 0.15, 0.12], 0.0062, { mat: M.hair, bones: ['head'], seed: 0.62 })
  // The gondolier's boater, worn a little forward.
  const T = p => { const dy = p[1] - (y + 0.085), dz = p[2] - 0; return [p[0], dy * 0.985 + dz * 0.17, dz * 0.985 - dy * 0.17] }
  const boater = p => { const q = T(p), r = Math.hypot(q[0], q[2] * 0.96); return smin(smax(Math.abs(q[1] - 0.006 - 0.012 * (r / 0.2) ** 2) - 0.005, r - 0.205, 0.005), smax(smax(r - 0.112 + q[1] * 0.06, -(q[1]), 0.005), q[1] - 0.088, 0.012), 0.008) }
  f.clay(boater, [-0.24, y - 0.01, -0.25], [0.24, y + 0.24, 0.25], 0.0062, { mat: M.straw, bones: ['head'], uv: p => [Math.atan2(p[0], p[2]) * 0.2, Math.hypot(p[0], p[2]) + p[1]] })
  f.clay(p => { const q = T(p), r = Math.hypot(q[0], q[2] * 0.96); return smax(Math.abs(r - 0.1125 + q[1] * 0.06) - 0.004, Math.abs(q[1] - 0.03) - 0.019, 0.003) }, [-0.14, y + 0.05, -0.15], [0.14, y + 0.18, 0.16], 0.0052, { mat: M.cloth, bones: ['head'], spot: PRINT, uv: p => [Math.atan2(p[0], p[2]) * 0.24, p[1]] })
  // Sash, in whatever Neris last made.
  f.clay(p => { const r = Math.hypot(p[0], p[2] * 1.1) - 0.15 * s.girth; return smax(Math.abs(r) - 0.011 + 0.003 * Math.sin(p[1] * 210 + p[0] * 14), Math.abs(p[1] - 1.105 * 0.985) - 0.042, 0.01) }, [-0.24, 1.02, -0.22], [0.24, 1.16, 0.22], 0.0066, { mat: M.cloth, bones: ['hips', 'spine'], spot: PRINT, uv: p => [Math.atan2(p[0], p[2]) * 0.3, p[1]] })
  for (const k of [0, 1]) f.cloth(5, 12, (u, v) => { const d = 1 - v; return [-0.135 - 0.035 * d + (u - 0.5) * 0.065 - k * 0.03, 1.07 - d * (0.36 - k * 0.07), 0.125 + 0.028 * Math.sin(d * 3) + k * 0.012 + 0.01 * Math.sin(u * 6)] }, 0.005, { mat: M.cloth, bones: ['hips', 'sash'], sharp: 3, spot: PRINT, size: [0.09, 0.4] })
  // A waistcoat over the striped shirt.
  return f
}

function apprentice(kind) {
  seed = { pim: 11, sabela: 23, tov: 35 }[kind]
  const looks = {
    pim: { tall: 0.8, wide: 0.86, girth: 0.88, puff: 1.25, sleeve: 0.45, baggy: 1.25, skin: 0.72, hairTone: 0.36, shirt: 0.7, trousers: 0.6, browSize: 1.2, face: { chin: -0.6, jaw: 0.98, nose: 0.3, arch: 1.3 }, iris: 0.2 },
    sabela: { tall: 1.02, wide: 0.92, girth: 0.82, puff: 0.95, sleeve: 0.12, baggy: 0.9, skin: 0.3, hairTone: 0.02, shirt: 0.2, trousers: 0.05, browSize: 1, face: { chin: 0.3, jaw: 0.88, nose: 0.6, arch: 0.8 }, iris: 0.6 },
    tov: { tall: 1.08, wide: 1.06, girth: 0.98, puff: 1.35, sleeve: 0.6, baggy: 1.2, skin: 0.9, hairTone: 0.05, shirt: 0.5, trousers: 0.4, browSize: 1.4, face: { chin: 0.8, jaw: 1.02, nose: 0.6, arch: 1 }, iris: 0.5 }
  }[kind]
  const s = { arm: 0.95, neck: 0.95, creased: 1, hem: 0.7, sleepy: kind === 'tov' ? 1 : 0.5, coarse: 1.5, ...looks }
  const b = skeleton(s), y = s.tall * 1.345 + 0.118
  b.push({ name: 'apron', parent: 'hips', head: [0, 0.72 * s.tall, 0.16], tail: [0, 0.44 * s.tall, 0.21] }, { name: 'bow', parent: 'spine', head: [0, s.tall, -0.13], tail: [0, 0.98 * s.tall, -0.2] }, { name: 'tieL', parent: 'bow', head: [0.02, 0.95 * s.tall, -0.165], tail: [0.09, 0.65 * s.tall, -0.2] }, { name: 'tieR', parent: 'bow', head: [-0.02, 0.95 * s.tall, -0.165], tail: [-0.09, 0.65 * s.tall, -0.2] })
  const f = new Figure(b)
  clothes(f, s); hand(f, 'R', s); hand(f, 'L', s); head(f, s); apron(f, s)
  const cap = (grow, low) => both(egg([0, y + 0.02, -0.02], [0.114 + grow, 0.124 + grow, 0.128 + grow]), p => Math.max(p[2] * 0.75 - (p[1] - y) * 0.9 - 0.02, -(p[1] - y + low)), 0.012)
  if (kind === 'pim') { // a bowl cut that has seen some ink, and a cloth cap
    f.clay(bend(cap(0.008, 0.05), p => 0.007 * Math.sin(Math.atan2(p[0], p[2]) * 26)), [-0.16, y - 0.09, -0.18], [0.16, y + 0.18, 0.15], 0.008, { mat: M.hair, bones: ['head'], seed: s.hairTone })
    f.clay(union(0.02, egg([0, y + 0.105, -0.02], [0.128, 0.055, 0.135]), limb([-0.05, y + 0.078, 0.11], [0.05, y + 0.078, 0.11], 0.022, 0.022, 1.7)), [-0.16, y + 0.03, -0.18], [0.16, y + 0.2, 0.19], 0.008, { mat: M.cloth, bones: ['head'], spot: PRINT })
  } else if (kind === 'sabela') { // a severe plait, pinned
    f.clay(cap(0.002, 0.08), [-0.15, y - 0.12, -0.18], [0.15, y + 0.17, 0.14], 0.0075, { mat: M.hair, bones: ['head'], seed: s.hairTone })
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, r = 0.082; f.clay(egg([Math.sin(a) * r, y + 0.115 + 0.012 * Math.cos(a), Math.cos(a) * r - 0.03], [0.021, 0.019, 0.021]), [Math.sin(a) * r - 0.03, y + 0.08, Math.cos(a) * r - 0.06], [Math.sin(a) * r + 0.03, y + 0.15, Math.cos(a) * r + 0.0], 0.0085, { mat: M.hair, bones: ['head'], seed: 0.04 + (i % 2) * 0.05, shade: false }) }
  } else { // Tov's hair goes wherever the wind last was
    f.clay(bend(union(0.03, cap(0.012, 0.07), egg([0.02, y + 0.14, -0.04], [0.11, 0.07, 0.11])), p => 0.012 * noise([p[0] * 26, p[1] * 26, p[2] * 26])), [-0.18, y - 0.11, -0.2], [0.18, y + 0.25, 0.15], 0.0085, { mat: M.hair, bones: ['head'], seed: s.hairTone })
    for (let i = 0; i < 60; i++) { const a = rnd() * 6.283, e = rnd() * 1.4, d = [Math.sin(e) * Math.sin(a), Math.cos(e), Math.sin(e) * Math.cos(a) - 0.2]; curl(f, add([0, y + 0.06, -0.03], mul(d, 0.12)), add(d, [0.5, 0.2, -0.2]), 0.05 + rnd() * 0.05, 0.006, 0.006, 1 + rnd(), 0.06 + rnd() * 0.06, ['head']) }
    f.cord(Array.from({ length: 25 }, (_, i) => { const a = i / 24 * 6.2832; return [Math.sin(a) * 0.085, 1.27 * s.tall + 0.01 * Math.cos(a * 2), Math.cos(a) * 0.082 - 0.005] }), 0.021, 8, { mat: M.cloth, bones: ['neck', 'chest'], spot: PRINT })
  }
  return f
}

function townsfolk(i) {
  // Walkers for the crowds: one coat, one hat, one bone for each half.
  seed = 300 + i * 17
  const tall = [1, 1.07, 0.93, 1.02][i], y = 1.345 * tall + 0.11, b = [{ name: 'hips', parent: null, head: [0, 0.9, 0], tail: [0, 1.2, 0] }, { name: 'head', parent: 'hips', head: [0, y - 0.1, 0], tail: [0, y + 0.1, 0] }]
  const f = new Figure(b), skirt = i % 2 === 0, g = [1, 1.12, 0.95, 1.05][i]
  const coat = union(0.05, limb([0, 1.24 * tall, -0.01], [0, 1.0 * tall, 0], 0.105 * g, 0.115 * g, 0.85), egg([0, 1.21 * tall, -0.01], [0.165 * g, 0.07, 0.09]), limb([0, 1.0 * tall, 0], [0, skirt ? 0.2 : 0.55 * tall, 0], 0.115 * g, (skirt ? 0.25 : 0.19) * g, 0.9), limb([0.17 * g, 1.2 * tall, 0], [0.2 * g, 0.98 * tall, 0.02], 0.055, 0.05), limb([0.2 * g, 0.98 * tall, 0.02], [0.13 * g, 0.92 * tall, 0.14], 0.05, 0.036), limb([-0.17 * g, 1.2 * tall, 0], [-0.21 * g, 0.97 * tall, -0.01], 0.055, 0.05), limb([-0.21 * g, 0.97 * tall, -0.01], [-0.23 * g, 0.78 * tall, 0.03], 0.05, 0.036))
  f.clay(p => smax(bend(coat, q => 0.006 * Math.sin(Math.atan2(q[0], q[2]) * 9) * clamp((1.0 - q[1]) * 2))(p), 0.12 - p[1], 0.01), [-0.34, 0.1, -0.3], [0.34, 1.36 * tall, 0.3], 0.021, { mat: M.cloth, bones: ['hips'], spot: PRINT, uv: p => [Math.atan2(p[0], p[2]) * 0.22, p[1]] })
  if (!skirt) f.clay(union(0.02, limb([0.07, 0.6, 0], [0.075, 0.06, 0], 0.065, 0.05), limb([-0.07, 0.6, 0], [-0.075, 0.06, 0], 0.065, 0.05)), [-0.16, 0, -0.1], [0.16, 0.7, 0.12], 0.022, { mat: M.wool, bones: ['hips'], seed: 0.1 })
  f.clay(union(0.03, limb([0.075, 0.035, 0], [0.08, 0.035, 0.1], 0.036, 0.034), limb([-0.075, 0.035, 0], [-0.08, 0.035, 0.1], 0.036, 0.034)), [-0.14, -0.02, -0.06], [0.14, 0.1, 0.16], 0.02, { mat: M.leather, bones: ['hips'], seed: 0.3 })
  f.clay(union(0.03, egg([0, y, 0], [0.098, 0.118, 0.108]), limb([0, y - 0.1, 0], [0, 1.24 * tall, -0.01], 0.045, 0.05), egg([0, y - 0.03, 0.11], [0.014, 0.02, 0.02])), [-0.12, 1.2 * tall, -0.13], [0.12, y + 0.13, 0.15], 0.015, { mat: M.skin, bones: ['hips', 'head'], seed: [0.3, 0.75, 0.55, 0.95][i] })
  f.clay(both(egg([0, y + 0.02, -0.015], [0.11, 0.122, 0.12]), p => p[2] * 0.75 - (p[1] - y) * 0.9 - 0.02, 0.012), [-0.13, y - 0.13, -0.15], [0.13, y + 0.16, 0.13], 0.016, { mat: M.hair, bones: ['head'], seed: [0.1, 0.6, 0.35, 0.05][i] })
  if (i !== 2) f.clay(p => { const r = Math.hypot(p[0], p[2] + 0.01), q = p[1] - y - 0.085; return smin(smax(Math.abs(q - r * r * 0.3) - 0.008, r - (i ? 0.17 : 0.215), 0.006), smax(r - 0.1, Math.abs(q - 0.035) - 0.04, 0.02), 0.015) }, [-0.24, y + 0.04, -0.25], [0.24, y + 0.2, 0.24], 0.016, { mat: i ? M.wool : M.straw, bones: ['head'], seed: 0.1 })
  return f
}

mkdirSync('docs/play/models', { recursive: true })
const only = process.argv[2]
const cast = { neris, osk, pim: () => apprentice('pim'), sabela: () => apprentice('sabela'), tov: () => apprentice('tov'), folk0: () => townsfolk(0), folk1: () => townsfolk(1), folk2: () => townsfolk(2), folk3: () => townsfolk(3) }
for (const [name, make] of Object.entries(cast)) {
  if (only && only !== name) continue
  const t = Date.now(), f = make(); f.shade()
  const bytes = f.encode(); writeFileSync(`docs/play/models/${name}.bin`, bytes)
  console.log(name, f.pos.length, 'vertices', f.tri.length / 3, 'triangles', (bytes.length / 1e6).toFixed(2), 'MB', Date.now() - t, 'ms')
}
void box; void ring; void both
