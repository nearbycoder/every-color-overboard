// Players made of a few habits and a sense of time. Every action costs what it
// would cost a person, so the clock at the end is an honest estimate of play.
// They use the same exports as the page, in the same order.
import { readFileSync } from 'node:fs'
import { Sim } from '../docs/play/js/sim.js'
import { K } from '../docs/play/js/layout.js'

export async function openSim(seed = 7) {
  const { instance } = await WebAssembly.instantiate(readFileSync(new URL('../docs/play/game.wasm', import.meta.url)), {})
  const sim = new Sim(instance.exports)
  sim.call('game_new', seed)
  return sim
}

const drawer = (sim, id) => sim.wasm.game_drawer(id)

/** What each kind of player likes to do. `pace` stretches every action. */
export const STRATEGIES = {
  peacock: { guild: 1, rules: [3, 2, 3], drops: 13, strokes: 6, pace: 1, tool: 'comb', care: 1, dip: true,
    likes: [[27], [41, 42], [30], [47], [50], [63, 64], [59, 57], [68, 72, 69], [121], [112, 114]] },
  stone: { guild: 2, rules: [6, 2, 6], drops: 10, strokes: 1, pace: 1.05, tool: 'rake', care: 1,
    likes: [[35], [37, 38], [31], [45], [50], [62, 61], [58, 59], [73, 70, 71], [118], [112, 120]] },
  garden: { guild: 3, rules: [4, 1, 4], drops: 9, strokes: 1, pace: 1, tool: 'comb', care: 1, flowers: 4,
    likes: [[34], [37, 38], [31], [45], [51], [64, 61], [57, 60], [69, 71, 70], [123], [113, 112]] },
  tempest: { guild: 4, rules: [5, 1, 5], drops: 10, strokes: 2, pace: 0.95, tool: 'eddy', care: 1,
    likes: [[27], [42, 37], [32], [49], [51], [65, 61], [58, 60], [73, 72, 68], [118], [120, 114]] },
  minimal: { guild: 2, rules: [6, 6, 6], drops: 5, strokes: 1, pace: 1, tool: 'comb', care: 1, few: true,
    likes: [[35], [37, 38], [30], [47], [50], [66, 62], [59, 58], [70, 73, 71], [122], [114, 120]] },
  clumsy: { guild: 1, rules: [1, 1, 1], drops: 6, strokes: 2, pace: 2.1, tool: 'any', care: 0 },
}

export class Player {
  constructor(sim, name, seed = 3) {
    Object.assign(this, STRATEGIES[name])
    this.sim = sim
    this.name = name
    this.seed = seed
    this.log = []
    this.time = 0
  }
  random() { return (this.seed = this.seed * 48271 % 2147483647) / 2147483647 }
  mark(what) { this.log.push([this.time, what]) }
  wait(seconds) {
    const n = Math.max(1, Math.round(seconds * this.pace / 0.1))
    for (let i = 0; i < n; i++) this.sim.step(0.1)
    this.time += n * 0.1
  }

  /** Buy whatever is worth it. A careful player saves up; a clumsy one grabs. */
  shop() {
    const { sim } = this, { s } = sim
    let bought = 0
    for (let round = 0; round < 12; round++) {
      let best = -1, least = Infinity
      for (let id = 0; id < K.UPGRADES; id++) {
        if (sim.call('game_shelf', id) !== 2) continue
        const pigment = drawer(sim, id) === K.DRAWER_PIGMENT
        let price = sim.call('game_price', id)
        if (!pigment) {
          // The last thing standing between here and Carnival is the debt.
          const done = sim.call('game_open_done') >= sim.call('game_open') * 0.8
          if (!s.debt_paid && done && price > s.coins - sim.call('game_debt') && price > sim.call('game_debt') * 0.04) continue
          if (!this.care && this.random() < 0.4) continue
        }
        if (this.few && id < 16 && id > 5) price *= 3
        // Of things that share a place, take the ones that suit; anything will
        // do to fill a gap, and nobody pays for what they would only put away.
        const group = sim.wasm.game_group(id), mine = this.likes?.[group - 1]
        if (mine && !mine.includes(id) && (this.used(group) >= sim.wasm.game_group_room(group) || pigment)) continue
        if (pigment && mine) price *= 0.7
        if (price < least) { least = price; best = id }
      }
      if (best < 0) break
      const pigment = drawer(sim, best) === K.DRAWER_PIGMENT
      if (!sim.call('game_buy', best)) break
      this.mark('buy ' + best + (pigment ? ' pigment' : ''))
      this.wait(2)
      bought++
    }
    for (const mine of this.likes ?? []) for (const id of mine)
      if (sim.call('game_shelf', id) === 4) { sim.call('game_swap', id); this.wait(1) }
    if (!s.debt_paid && s.coins >= sim.call('game_debt') && s.mode === 0) {
      sim.call('game_pay_debt')
      this.mark('debt')
    }
    return bought
  }

  used(group) {
    let n = 0
    for (let id = 0; id < K.UPGRADES; id++) if (this.sim.has(id) && this.sim.wasm.game_group(id) === group) n++
    return n
  }

  /** The particular thing a waiting wall is holding out for, if it can be done. */
  request() {
    const { sim } = this
    for (const spot of sim.s.asks) {
      if (spot >= K.SPOTS || !sim.call('game_holds_out', spot)) continue
      const manner = sim.wasm.game_manner(spot)
      const able = [true, sim.has(K.COMB), sim.has(K.TULIP), sim.has(K.EDDY_STICK), sim.has(K.RINGS), sim.has(K.FOLD_BOARD), sim.has(K.SECOND_BATH),
        sim.has(K.SECOND_BATH) && (sim.has(30) || sim.has(31) || sim.has(32)), sim.has(K.STYLUS)][manner]
      if (able) return manner
    }
    return 0
  }

  tools() {
    const { sim } = this, own = id => sim.has(id)
    let tool = own(K.COMB) ? K.DRAG_COMB : K.DRAG_BREATH
    if (this.tool === 'comb' && own(K.FINE_COMB) && this.random() < 0.5) tool = K.DRAG_FINE
    if ((this.tool === 'rake' || this.random() < 0.25) && own(K.RAKE)) tool = K.DRAG_RAKE
    if (this.tool === 'eddy' && own(K.EDDY_STICK) && this.random() < 0.7) tool = K.DRAG_EDDY
    if (this.tool === 'any') tool = [0, 1, 2, 3, 4, 5].filter(t => t === 0 || own([, K.COMB, K.RAKE, K.FINE_COMB, K.EDDY_STICK, K.STYLUS][t])).at(Math.floor(this.random() * 6) % 6) ?? tool
    sim.call('game_drag_tool', tool)
  }

  drop(kind = 0, x = 0.12 + 1.26 * this.random(), y = 0.12 + 0.76 * this.random()) {
    this.sim.call('game_drop_tool', kind)
    this.sim.live('game_press', x, y)
    this.wait(0.12)
    this.sim.live('game_release')
    this.wait(0.75)
  }

  stroke() {
    const across = (this.turn = !this.turn)
    const at = 0.2 + 0.6 * this.random()
    const from = across ? [0.06, at] : [0.1 + 1.3 * this.random(), 0.06]
    const to = across ? [1.44, at + (this.care ? 0 : (this.random() - 0.5) * 0.4)] : [from[0], 0.94]
    this.sim.live('game_press', ...from)
    for (let i = 1; i <= 9; i++) {
      this.sim.live('game_drag', from[0] + (to[0] - from[0]) * i / 9, from[1] + (to[1] - from[1]) * i / 9)
      this.wait(0.1)
    }
    this.sim.live('game_release')
    this.wait(0.8)
  }

  /** One print, from clear water to a wall. */
  print() {
    const { sim } = this, { s } = sim
    this.tools()
    const asked = this.request()
    let dipping = asked === 6 || asked === 7
    if (asked === 7) for (const id of [30, 31, 32]) if (sim.has(id)) sim.call('game_switch', K.SWITCH_STENCIL, id - 29)
    if (asked === 6) sim.call('game_switch', K.SWITCH_STENCIL, 0)
    const hand = { 1: K.DRAG_COMB, 3: K.DRAG_EDDY, 8: K.DRAG_STYLUS }[asked]
    if (hand) sim.call('game_drag_tool', hand)
    sim.call('game_switch', K.SWITCH_FOLD, this.guild === 1 || this.guild === 3 || asked === 5 ? 1 : 0)
    sim.call('game_switch', K.SWITCH_TWIN, this.guild === 3 ? 1 : 0)
    if (!this.few) sim.call('game_switch', K.SWITCH_TIDE, this.guild === 4 ? 1 : 0)
    // Hands do less when machines have already done some of it.
    const want = Math.max(2, this.drops - Math.floor(s.craft.drops * 0.5))
    for (let i = 0; i < want; i++) {
      let kind = K.DROP_DROPPER
      if (this.flowers && i >= want - this.flowers && sim.has(K.TULIP)) kind = K.DROP_FLOWER
      else if (!this.few && sim.has(K.BRUSH) && i === want - 1) kind = K.DROP_BRUSH
      else if (sim.has(K.RINGS) && i % 5 === 2 && this.guild === 2) kind = K.DROP_RINGS
      if (i === want - 1 && asked === 2) kind = K.DROP_FLOWER
      if (i === want - 1 && asked === 4) kind = K.DROP_RINGS
      this.drop(kind)
      if (this.random() < 0.3) this.shop()
    }
    for (let i = 0; i < this.strokes; i++) this.stroke()
    this.wait(2)
    while (true) {
      if (!sim.full('game_lift')) { this.wait(1); return }
      this.wait(3)
      if ((dipping || this.dip && sim.has(K.SECOND_BATH) && this.random() < 0.3) && sim.live('game_dip')) {
        dipping = false
        for (let i = 0; i < 5; i++) this.drop()
        this.stroke()
        continue
      }
      const met = asked ? s.asks.findIndex(i => i < K.SPOTS && !s.places[i].hung && sim.wasm.game_manner(i) === asked && !sim.call('game_holds_out', i)) : -1
      let which = met >= 0 ? met : this.care ? sim.call('game_best_ask') : Math.floor(this.random() * 4)
      if (!sim.full('game_hang', which)) sim.full('game_hang', sim.call('game_best_ask'))
      if (asked && met >= 0) this.mark('manner ' + asked)
      this.wait(2.8)
      if (s.count === 0 || s.sheet === 0) break
      this.wait(1.4)
    }
  }

  lagoon() {
    const { sim } = this, { s } = sim
    let n = 0
    while (s.woken < 12 && n++ < 9000) {
      let goal = [0.75, 0.5], near = 9
      for (let i = 0; i < 12; i++) {
        if (s.wells[i] >= 3) continue
        const x = sim.call('game_well', i, 0), y = sim.call('game_well', i, 1)
        if (x < 0) continue
        const inside = s.well_in >> i & 1
        const d = Math.hypot(x - s.boat_x, y - s.boat_y) + (inside ? 0.6 : 0)
        if (d < near) { near = d; goal = inside ? [x + (this.random() - 0.5) * 0.6, y + (this.random() - 0.5) * 0.5] : [x, y] }
      }
      for (let k = 0; k < 6; k++) { sim.live('game_row', ...goal, 1, 0.1); this.wait(0.1 / this.pace) }
    }
    this.wait(6)
    if (!sim.full('game_lay_final')) throw new Error('the lagoon would not give its print')
    this.mark('END')
  }

  /** Play from wherever the game is until the credits. */
  campaign(limit = 6 * 3600, patience = 80 * 60) {
    const { sim } = this, { s } = sim
    let season = 0, since = 0
    while (s.won === 0 && this.time < limit && this.time - since < patience) {
      if (s.season !== season) {
        season = s.season
        since = this.time
        this.mark('season ' + season)
        this.shop()
        if (season >= 2) sim.call('game_guild', this.guild)
      }
      this.print()
      this.shop()
      this.watch?.()
      if (sim.call('game_carnival_ready')) {
        this.wait(8)
        if (s.season === 4) {
          if (!sim.call('game_set_out')) throw new Error('could not set out')
          this.mark('lagoon')
          this.lagoon()
        } else {
          this.mark(`carnival, pigment ${sim.call('game_pigment_due')}, earned ${s.season_earned.toExponential(1)}`)
          if (!sim.store('game_carnival', this.rules[s.season - 1], 0)) throw new Error('no carnival')
        }
      }
    }
    return s.won === 1
  }
}
