// A save survives the trip, a damaged one changes nothing, and time away pays
// what it should and no more.
import test from 'node:test'
import assert from 'node:assert/strict'
import { openSim, Player } from './player.mjs'
import { K, layout } from '../docs/play/js/layout.js'

const played = async minutes => { const sim = await openSim(21), p = new Player(sim, 'garden'); while (p.time < minutes * 60) { p.print(); p.shop(); if (sim.call('game_carnival_ready') && sim.s.season < 4) { sim.store('game_carnival', 1, 0); sim.call('game_guild', 3) } } return sim }
const sim = await played(26), save = sim.save(), text = JSON.stringify(save)
const bytes = s => Buffer.from(new Uint8Array(s.wasm.memory.buffer, s.game, s.size))

test('a save comes back whole', async () => {
  const other = await openSim(1); assert.equal(other.load(JSON.parse(text)), '')
  const again = other.save(); again.when = save.when
  for (const k of ['story_wait', 'still', 'boy_in', 'touched', 'looked']) { delete again.state[k]; delete save.state[k] }
  for (const key in save.state) assert.deepEqual(again.state[key], save.state[key], key)
  assert.deepEqual(again.sheets, save.sheets); assert.equal(again.bath, save.bath)
})
test('and plays on', async () => {
  const other = await openSim(1); other.load(JSON.parse(text)); const before = other.s.all_earned
  const p = new Player(other, 'garden'); for (let i = 0; i < 3; i++) p.print(); assert.ok(other.s.all_earned > before)
})
test('nothing damaged gets in, and nothing is disturbed', async () => {
  const other = await openSim(1); other.load(JSON.parse(text)); const before = bytes(other)
  const spoil = [
    s => null, s => 7, s => [], s => ({}), s => ({ ...s, game: 'another' }), s => ({ ...s, version: 2 }), s => ({ ...s, state: null }), s => ({ ...s, state: [1] }),
    s => { s.state.coins = null }, s => { s.state.coins = 'NaN' }, s => { s.state.coins = -5 }, s => { s.state.count = 1e9 }, s => { s.state.count += 1 }, s => { s.state.season = 9 }, s => { s.state.guild = 77 }, s => { s.state.pots = [99, 1, 1, 1, 1, 1] },
    s => { s.state.pots = Array(4000).fill(1) }, s => { s.state.own[3] = -4 }, s => { s.state.places = 'x' }, s => { s.state.places[2].pay = Infinity }, s => { s.state.sheets[0].count = 481 }, s => { s.state.sheets[0].q = [9, 9, 9, 9, 9, 9] },
    s => { s.bath = '%%%' }, s => { s.bath += 'A'.repeat(64) }, s => { s.sheets = {} }, s => { const k = Object.keys(s.sheets)[0]; s.sheets[k] = 'AAAA' }, s => { const k = Object.keys(s.sheets)[0]; s.sheets[k] = Buffer.from(new Float32Array(Buffer.from(s.sheets[k], 'base64').length / 4).fill(NaN).buffer).toString('base64') }
  ]
  spoil.forEach((change, i) => { const s = JSON.parse(text), out = change(s); const answer = other.load(out === undefined ? s : out); assert.notEqual(answer, '', `damage ${i} got in: ${change}`); assert.ok(bytes(other).equals(before), `damage ${i} left a mark`) })
})
test('random damage never breaks the game', async () => {
  const other = await openSim(1); let k = 5; const r = () => (k = k * 48271 % 2147483647) / 2147483647
  const fields = Object.entries(layout.Game.fields).filter(([f, [t]]) => /32|64/.test(t) && f in save.state), odd = [-1, 0, 1, 2, 7, 63, 64, 1e9, 4294967295, 1e300, 0.5]
  for (let n = 0; n < 160; n++) {
    const s = JSON.parse(text); for (let i = 0; i < 3; i++) { const [f, [, , count]] = fields[r() * fields.length | 0], v = odd[r() * odd.length | 0]; if (count) s.state[f][r() * s.state[f].length | 0] = v; else s.state[f] = v }
    if (other.load(s)) continue
    for (let i = 0; i < 30; i++) other.step(0.1)
    for (let i = 0; i < 4; i++) { other.live('game_press', r() * 1.5, r()); other.step(0.1); other.live('game_release') } other.live('game_sweep', 0.4, 0.5, 1, 0); other.step(1); other.full('game_lift'); other.full('game_hang', other.call('game_best_ask')); other.call('game_away', 5000)
    assert.ok(Number.isFinite(other.s.coins), 'coins stayed a number')
  }
})
test('time away pays, but only for so long', async () => {
  const earn = (seconds, lamp) => { const s = sim, keep = JSON.stringify(s.save()); s.s.own[53] = lamp; s.live('game_resume'); const sum = s.call('game_away', seconds); s.load(JSON.parse(keep)); return sum }
  const hour = earn(3600, 0); assert.ok(hour > 0); assert.ok(Math.abs(earn(7200, 0) / hour - 2) < 0.05); assert.equal(earn(7200, 0), earn(9e9, 0)); assert.ok(earn(9e9, 1) > earn(9e9, 0) * 3.5); assert.equal(earn(-50, 0), 0); assert.equal(earn(NaN, 0), 0)
})
void K
