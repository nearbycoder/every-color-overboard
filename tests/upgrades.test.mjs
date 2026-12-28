// Every upgrade can be bought, and every one of them changes something you can
// measure. Two shops with the same luck and the same hands play the same few
// minutes, one with the upgrade and one without, and must end up different.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { openSim } from './player.mjs'
import { K } from '../docs/play/js/layout.js'
import { upgrades } from '../docs/play/js/words.js'

const FLOATS = 12
const base = await openSim(5)
const guildOf = id => id >= 74 && id < 106 ? 1 + Math.floor((id - 74) / 8) : 0

/** A shop with money, a guild, and nothing on its shelves. */
function rich(sim, season, guild) {
  sim.call('game_new', 5)
  const { s } = sim
  s.season = season; s.coins = 1e40; s.pigment = 1e9; s.debt_paid = 0
  if (guild) sim.call('game_guild', guild)
  s.coins = 1e40; s.pigment = 1e9
  return sim
}

if (isMainThread) test('every upgrade is for sale to somebody', () => {
  const never = new Set(Array.from({ length: K.UPGRADES }, (_, i) => i))
  for (const guild of [0, 1, 2, 3, 4]) {
    const sim = rich(base, 4, guild)
    for (let round = 0; round < 12; round++) for (let id = 0; id < K.UPGRADES; id++) {
      sim.s.coins = 1e40; sim.s.pigment = 1e9
      if (sim.call('game_buy', id)) never.delete(id)
    }
  }
  assert.deepEqual([...never].map(i => `${i} ${upgrades[i][0]}`), [])
})

/** The same busy few minutes, whoever is asking. Returns everything it touched. */
function day(sim, id, mine) {
  const { s } = sim, trace = {}, note = (k, v) => (trace[k] ??= []).push(v)
  let k = 77; const r = () => (k = k * 48271 % 2147483647) / 2147483647
  const look = where => {
    note('coins', s.coins); note('income', s.income); note('marks', s.count); note('worth', s.bath_now); note('held', s.held_worth); note('best', sim.call('game_best_ask'))
    for (let i = 0; i < 4; i++) if (s.asks[i] < K.SPOTS) { note('ask', s.asks[i]); note('offer', sim.call('game_offer', s.asks[i])) } else note('ask', -1)
    note('q', [...s.now_q].join()); note('pigment', sim.call('game_pigment_due')); note('debt', sim.call('game_debt')); note('events', s.event_serial); note('hung', [...s.places].map(p => p.hung).join('')); note('words', `${s.lent},${s.crowd},${s.word}`)
    let sum = 0; const m = sim.marks(); for (let i = 0; i < s.count * FLOATS; i++) sum = (sum * 31 + m[i] * 1000) % 1e9; note('water', sum); void where
  }
  const wait = (t, dt = 0.2) => { for (let i = 0; i < t / dt; i++) sim.step(dt) }
  const drop = kind => { sim.call('game_drop_tool', kind); sim.live('game_press', 0.15 + 1.2 * r(), 0.15 + 0.7 * r()); wait(0.5); sim.live('game_release'); wait(0.2) }
  const stroke = tool => { sim.call('game_drag_tool', tool); const y = 0.2 + 0.6 * r(); sim.live('game_press', 0.05, y); for (let i = 1; i <= 8; i++) { sim.live('game_drag', 0.05 + i * 0.17, y); wait(0.2) } sim.live('game_release'); wait(0.5) }
  note('prices', Array.from({ length: K.UPGRADES }, (_, i) => i === id ? 0 : sim.call('game_price', i)).join())
  for (let print = 0; print < 3; print++) {
    // The switches that an upgrade brings are part of the upgrade.
    for (const [which, to] of [[K.SWITCH_FOLD, print % 2], [K.SWITCH_TWIN, 1], [K.SWITCH_TIDE, 1], [K.SWITCH_STENCIL, 1 + print % 3]]) sim.call('game_switch', which, to)
    if (id < 16) { sim.call('game_set_pot', 1, id + 3); sim.call('game_pot', 1) }
    for (let kind = 0; kind < 5; kind++) drop(kind)
    for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) { sim.call('game_drop_tool', 0); sim.live('game_press', 0.4 + i * 0.6, 0.3); sim.live('game_release'); wait(0.2) }
    look(); for (let tool = 0; tool < 6; tool++) stroke(tool)
    for (let i = 0; i < 4; i++) { sim.call('game_drag_tool', 1); sim.live('game_sweep', 0.3 + i * 0.2, 0.3 + i * 0.1, i % 2, 1 - i % 2); wait(1.6) }
    sim.call('game_undo'); wait(8); look()
    if (print % 2) for (let i = 0; i < 2; i++) sim.call('game_skim')
    sim.full('game_lift'); look()
    if (sim.live('game_dip')) { drop(0); drop(1); stroke(1); sim.full('game_lift') }
    sim.full('game_hang', sim.call('game_best_ask')); look(); wait(3)
    sim.full('game_hang', sim.call('game_best_ask')); wait(3); look()
  }
  // Then quickly, with metal in a pot, and once more with hands in pockets.
  sim.call('game_set_pot', 2, 14)
  for (let i = 0; i < 4; i++) {
    sim.call('game_switch', K.SWITCH_FOLD, 1); for (let k = 0; k < 6; k++) { sim.call('game_drop_tool', 0); sim.live('game_press', 0.2 + 0.2 * k, 0.3 + 0.07 * k); sim.live('game_release') }
    sim.call('game_drag_tool', 4); sim.live('game_sweep', 0.4, 0.4, 1, 0); wait(5)
    for (let sheet = 0; sheet < 3; sheet++) { if (!sim.full('game_lift')) break; note('sheet', [...s.held_q].join()); look(); sim.full('game_hang', sim.call('game_best_ask')); wait(0.4) }
  }
  for (let k = 0; k < 9; k++) { sim.call('game_drop_tool', 0); sim.live('game_press', 0.2 + 0.13 * k, 0.3 + 0.05 * k); sim.live('game_release') }
  wait(40); look(); note('away', sim.call('game_away', 40000))
  sim.call('game_guest', 1 + s.guild % 4); note('guild', Array.from({ length: 32 }, (_, i) => 74 + i === id ? 0 : sim.call('game_shelf', 74 + i)).join())
  s.coins = 1e40; sim.call('game_pay_debt')
  for (let i = 0; i < sim.call('game_open'); i++) if (!s.places[i].hung) { s.places[i].hung = 1; s.places[i].pay = 100; s.places[i].worn = 1; s.sheets[i].used = 1; s.sheets[i].count = 0 }
  if (mine) s.own[id] = Math.max(1, s.own[id])
  note('banner', [1, 2, 3, 4, 5, 6].map(i => sim.call('game_banner', i)).join())
  if (sim.call('game_carnival_ready')) { sim.store('game_carnival', 1, 2); note('after', `${s.coins},${s.pigment},${[...s.own].filter((n, i) => i !== id && n).length},${[...s.places].map(p => p.hung).join('')},${s.rule_two}`); s.pigment = 0; look() }
  return trace
}

const LEANT_ON = [0, 1, 2, 3, 11, 16, 17, 18, 19, 20, 21, 23, 26, 28, 29, 33, 36, 39, 40, 43, 44, 45, 46, 48]
function survey(ids) {
  const seen = {}
  for (const id of ids) {
    const guild = guildOf(id)
    const play = mine => {
      const sim = rich(base, guild ? 4 : 3, guild), { s } = sim
      // A well-found shop: what the upgrade leans on is there in both.
      for (const other of [...LEANT_ON, ...{ 4: [98, 99, 101] }[guild] ?? []]) s.own[other] = 1
      for (let i = 0; i < 24; i++) { s.places[i].hung = 1; s.sheets[i].used = 1; s.sheets[i].count = 0; s.places[i].pay = 50 * (i + 1); s.places[i].worn = 1 }
      s.own[id] = 0; s.known[id] = 0
      if (mine) for (let k = 0; k < 9 && !sim.call('game_buy', id); k++) if (k === 8) { s.own[id] = 1 }
      sim.live('game_resume'); s.coins = 1000; s.pigment = 0; s.bought = 0
      return day(sim, id, mine)
    }
    const a = play(false), b = play(true)
    seen[id] = Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
  }
  return seen
}

if (!isMainThread) parentPort.postMessage(survey(workerData.ids))
else test('every upgrade changes what happens', async () => {
  const shards = [[], [], [], []]; for (let id = 0; id < K.UPGRADES; id++) shards[id % 4].push(id)
  const parts = await Promise.all(shards.map(ids => new Promise((yes, no) => new Worker(new URL(import.meta.url), { workerData: { ids } }).on('message', yes).on('error', no))))
  const seen = Object.assign({}, ...parts)
  if (process.env.SHOW) for (const id in seen) console.log(id, upgrades[id][0], '|', seen[id].join(' '))
  assert.equal(Object.keys(seen).length, K.UPGRADES)
  assert.deepEqual(Object.keys(seen).filter(id => !seen[id].length).map(id => `${id} ${upgrades[id].join(': ')}`), [])
})
