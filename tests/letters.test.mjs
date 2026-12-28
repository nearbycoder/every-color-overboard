// After the story, twelve letters. A player who tries things must be able to
// earn at least two seals on every one, by hand, with tools the shop sells.
import test from 'node:test'
import assert from 'node:assert/strict'
import { openSim } from './player.mjs'
import { K } from '../docs/play/js/layout.js'
import { commissions } from '../docs/play/js/words.js'

const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13]
// inks, drop tool, how many, how long to pour, then strokes: drag tool, how many, up or across, folded.
const WAYS = [
  { inks: [1], drop: K.DROP_DROPPER, drops: [6, 12], drag: K.DRAG_FINE, strokes: [4, 14] },
  { inks: [1, 2, 6], drop: K.DROP_DROPPER, drops: [3, 5], pour: 1.2, drag: K.DRAG_COMB, strokes: [0, 1] },
  { inks: ALL, drop: K.DROP_DROPPER, drops: [8, 16], pour: 0.5, drag: K.DRAG_COMB, strokes: [1, 4], fold: 1 },
  { inks: [1, 2, 4, 6], drop: K.DROP_DROPPER, drops: [6, 12], pour: 0.5, drag: K.DRAG_EDDY, strokes: [5, 14] },
  { inks: [4, 6], drop: K.DROP_DROPPER, drops: [6, 14], pour: 0.9, drag: K.DRAG_COMB, strokes: [1, 5] },
  { inks: [2, 5], drop: K.DROP_FLOWER, drops: [4, 8], drag: K.DRAG_COMB, strokes: [0, 0] },
  { inks: [1, 6], drop: K.DROP_RINGS, drops: [2, 4], drag: K.DRAG_COMB, strokes: [0, 0] },
  { inks: [1, 2, 6], drop: K.DROP_DROPPER, drops: [12, 24], pour: 0.6, drag: K.DRAG_FINE, strokes: [8, 22] },
  { inks: ALL, drop: K.DROP_DROPPER, drops: [18, 30], pour: 0.7, drag: K.DRAG_COMB, strokes: [1, 5] },
  { inks: [1, 6, 2], drop: K.DROP_DROPPER, drops: [8, 14], pour: 0.9, gall: 4, drag: K.DRAG_COMB, strokes: [0, 0] },
  { inks: [1, 2, 4, 6], drop: K.DROP_DROPPER, drops: [8, 14], pour: 0.6, drag: K.DRAG_EDDY, strokes: [5, 12] },
  { inks: [1, 6], drop: K.DROP_DROPPER, drops: [3, 8], drag: K.DRAG_FINE, strokes: [1, 6], fold: 1 }
]

test('every letter can be answered well', async () => {
  const sim = await openSim(5), { s } = sim; let seed = 9; const random = () => (seed = seed * 48271 % 2147483647) / 2147483647, between = ([a, b]) => a + Math.floor(random() * (b - a + 1))
  s.won = 1; s.season = 4; for (let i = 0; i < 32; i++) s.own[i] = 1; s.own[K.FOLD_BOARD] = 1; s.guild = 1
  const best = []
  for (const [id, way] of WAYS.entries()) {
    let top = 0, tries = 0, at = []
    for (; tries < 60 && top < 2; tries++) {
      assert.equal(sim.call('game_commission', id), 1); assert.equal(sim.call('game_drop_tool', way.drop), 1, 'drop tool'); sim.call('game_switch', 2, way.fold || 0)
      const drops = between(way.drops); for (let i = 0; i < drops; i++) { s.pots[0] = way.inks[i % way.inks.length]; s.pot = 0; s.rotate = 0; sim.live('game_press', 0.12 + random() * 1.26, 0.12 + random() * 0.76); for (let t = 0; t < (way.pour || 0.2) * (0.5 + random()); t += 0.1) sim.step(0.1); sim.live('game_release'); sim.step(0.1) }
      if (way.gall) { assert.equal(sim.call('game_drop_tool', K.DROP_GALL), 1); for (let i = 0; i < way.gall; i++) { sim.live('game_press', 0.2 + random() * 1.1, 0.2 + random() * 0.6); sim.step(0.1); sim.live('game_release') } }
      const strokes = between(way.strokes); if (strokes) assert.equal(sim.call('game_drag_tool', way.drag), 1, 'drag tool')
      for (let i = 0; i < strokes; i++) {
        if (way.drag === K.DRAG_EDDY) { const x = 0.25 + random(), y = 0.25 + random() * 0.5, r = 0.06 + random() * 0.1; sim.live('game_begin', x + r, y); for (let a = 0.4; a < 9; a += 0.4) { sim.live('game_drag', x + r * Math.cos(a), y + r * Math.sin(a)); sim.step(0.03) } sim.live('game_release') } else sim.live('game_sweep', 0.2 + random() * 1.1, 0.1 + random() * 0.8, i % 2 ? 1 : 0, i % 2 ? 0 : i % 4 ? 1 : -1)
        for (let t = 0; t < 1.6; t += 0.1) sim.step(0.1)
      }
      { const n = sim.full('game_deliver'); if (n >= top) { top = n; at = [...s.now_q] } }; sim.call('game_leave_commission')
    }
    best.push(`${commissions[id][0]}: ${top} of 3 in ${tries}`)
    if (process.env.SHOW) console.log(best.at(-1), at.map(v => v.toFixed(2)).join(' '))
  }
  assert.ok(best.every(b => /: [23] of/.test(b)), best.join('\n'))
})
