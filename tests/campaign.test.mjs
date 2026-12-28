// Six people play the whole story, at the speed of hands. They must all reach
// the end, none by skipping an act's new way of playing, and what they own, and
// what they made, must not come out alike. Runs in about a minute.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { openSim, Player, STRATEGIES } from './player.mjs'
import { K } from '../docs/play/js/layout.js'
import { beats } from '../docs/play/js/words.js'

if (!isMainThread) {
  const sim = await openSim(11), p = new Player(sim, workerData), { s } = sim, look = [0, 0, 0, 0, 0, 0], colour = {}
  let walls = 0
  p.watch = () => {
    if (s.season < 3) return
    walls++
    const q = s.sheets[K.SHEET_WORN].q; for (let i = 0; i < 6; i++) look[i] += q[i]
    for (const ink of s.pots) if (ink) colour[ink] = (colour[ink] || 0) + 1
  }
  const won = p.campaign(5 * 3600), at = what => p.log.find(l => l[1].startsWith(what))?.[0] ?? Infinity
  const own = [...s.own].flatMap((n, i) => n ? [i] : []), firsts = new Map()
  for (const [t, w] of p.log) if (w.startsWith('buy')) { const id = w.split(' ')[1]; if (!firsts.has(id)) firsts.set(id, t) }
  const times = [...firsts.values()].sort((a, b) => a - b); let gap = 0; times.forEach((t, i) => { if (i) gap = Math.max(gap, t - times[i - 1]) })
  parentPort.postMessage({ name: workerData, won, told: Array.from({ length: beats.length }, (_, i) => i).filter(i => !(s.told[i >> 5] >>> (i & 31) & 1)), kept: [...s.own].flatMap((n, i) => n || s.known[i] ? [i] : []), time: p.time, own, gap, look: look.map(v => v / walls), colour, first: at('buy'), carnival: at('carnival'), season3: at('season 3'), manners: [...new Set(p.log.filter(l => l[1].startsWith('manner')).map(l => +l[1].split(' ')[1]))] })
} else {
  const queue = Object.keys(STRATEGIES).reverse(), done = {}
  const hand = async () => { while (queue.length) { const r = await new Promise((yes, no) => new Worker(new URL(import.meta.url), { workerData: queue.shift() }).on('message', yes).on('error', no)); done[r.name] = r } }
  await Promise.all([hand(), hand(), hand(), hand()])
  const all = Object.values(done), clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
  if (process.env.SHOW) for (const r of all) console.log(r.name, clock(r.time), 'first buy', r.first.toFixed(0) + ' s', 'Carnival', clock(r.carnival), 'gap', clock(r.gap), 'manners', r.manners.join(), 'looks', r.look.map(v => v.toFixed(2)).join(' '), 'owns', r.own.length)

  test('everybody finishes, in an evening and not a week', () => {
    for (const r of all) { assert.ok(r.won, `${r.name} never saw the end`); assert.ok(r.time > 45 * 60 && r.time < 4 * 3600, `${r.name} took ${clock(r.time)}`) }
  })
  test('the first purchase, the first Carnival, and never a long wait for something new', () => {
    for (const r of all) {
      const slow = STRATEGIES[r.name].pace
      assert.ok(r.first < 60 * slow, `${r.name} first bought at ${r.first}`)
      assert.ok(r.carnival > 8 * 60 && r.carnival < 22 * 60 * slow, `${r.name} had Carnival at ${clock(r.carnival)}`)
      assert.ok(r.gap < 22 * 60 * slow, `${r.name} waited ${clock(r.gap)} for a new kind of thing`)
    }
  })
  test('every act teaches its own way of playing', () => {
    // The market's folded, ringed and flowered walls, and the grand canal's second bath.
    for (const r of all) { assert.ok(r.manners.some(m => m >= 1 && m <= 5), `${r.name} skipped the market's`); assert.ok(r.manners.some(m => m === 6 || m === 7), `${r.name} never dipped a print twice`) }
  })
  test('no way of playing misses the plot', () => {
    // Two remarks belong to machines nobody has to buy, one is about reaching Carnival in time, one needs
    // a slow last well, and the last few come after the ending.
    const spare = new Set([49, 50, 48, 61, 62, 67, 68, 69, 71])
    for (const r of all) assert.deepEqual(r.told.filter(i => !spare.has(i)).map(i => beats[i][1]), [], r.name)
  })
  const pairs = all.flatMap((a, i) => all.slice(i + 1).map(b => [a, b])).filter(([a, b]) => STRATEGIES[a.name].guild !== STRATEGIES[b.name].guild)
  test('different ways of playing end with different shops', () => {
    const alike = pairs.map(([a, b]) => { const both = a.own.filter(i => b.own.includes(i)).length; return [both / new Set([...a.own, ...b.own]).size, `${a.name} and ${b.name}`] }).sort((a, b) => b[0] - a[0])
    if (process.env.SHOW) console.log(alike.map(([v, n]) => `${n} ${v.toFixed(2)}`).join('\n'))
    assert.ok(alike[0][0] <= 0.76, `${alike[0][1]} own ${(alike[0][0] * 100).toFixed(0)}% the same things`)
    assert.ok(alike.reduce((n, a) => n + a[0], 0) / alike.length < 0.68)
  })
  test('and share few enough upgrades that the choices are real', () => {
    const guilds = all.filter(r => ['peacock', 'stone', 'garden', 'tempest'].includes(r.name)), common = k => guilds.map(r => r[k]).reduce((a, b) => a.filter(i => b.includes(i))).length
    if (process.env.SHOW) console.log(`of ${K.UPGRADES} upgrades, every guild ends up using ${common('own')} and owning ${common('kept')}`)
    assert.ok(common('own') <= 56, `every guild uses the same ${common('own')}`); assert.ok(common('kept') <= 66, `every guild owns the same ${common('kept')}`)
  })
  test('and with different prints on the walls', () => {
    // Distance between the average qualities of what hangs, and between the pots it came from.
    for (const [a, b] of pairs) {
      const far = Math.hypot(...a.look.map((v, i) => v - b.look[i])), total = r => Object.values(r.colour).reduce((x, y) => x + y, 0), inks = new Set([...Object.keys(a.colour), ...Object.keys(b.colour)])
      const shared = [...inks].reduce((n, k) => n + Math.min((a.colour[k] || 0) / total(a), (b.colour[k] || 0) / total(b)), 0)
      if (process.env.SHOW) console.log(`${a.name}/${b.name}: looks ${far.toFixed(2)} apart, ${(shared * 100).toFixed(0)}% the same ink`)
      assert.ok(far > 0.12 || shared < 0.6, `${a.name} and ${b.name} paint the same city`)
    }
  })
}
