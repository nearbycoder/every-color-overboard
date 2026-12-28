// The bridge to Blood. This file knows about memory and nothing about the game.
import { layout, K } from './layout.js'

const FLOATS = 12

/** A live view of a C record: plain reads and writes at the offsets that
 * tools/bindings.mjs worked out from the Blood source. */
function recordView(memory, name, base) {
  const view = {}
  for (const [field, [type, offset, count]] of Object.entries(layout[name].fields)) {
    const at = base + offset
    if (layout[type]) {
      const size = layout[type].size
      view[field] = count ? Array.from({ length: count }, (_, i) => recordView(memory, type, at + i * size)) : recordView(memory, type, at)
      continue
    }
    const make = () => new ({ u32: Uint32Array, f32: Float32Array, f64: Float64Array }[type])(memory.buffer, at, count || 1)
    let cells = make()
    const live = () => cells.buffer === memory.buffer ? cells : (cells = make())
    Object.defineProperty(view, field, count
      ? { enumerable: true, get: live }
      : { enumerable: true, get: () => live()[0], set: v => { live()[0] = v } })
  }
  return view
}

export async function loadSim(url) {
  const bytes = await (await fetch(url)).arrayBuffer()
  return new Sim((await WebAssembly.instantiate(bytes, {})).instance.exports)
}

export class Sim {
  constructor(wasm) {
    this.wasm = wasm
    wasm.__wasm_call_ctors?.()
    this.size = wasm.game_size()
    this.game = wasm.blood_alloc(this.size, 16) >>> 0
    this.bath = wasm.blood_alloc(K.MARKS * FLOATS * 4, 16) >>> 0
    this.pool = wasm.blood_alloc(K.SHEETS * K.MARKS * FLOATS * 4, 16) >>> 0
    if (!this.game || !this.bath || !this.pool) throw new Error('The simulation could not allocate its memory')
    this.s = recordView(wasm.memory, 'Game', this.game)
  }
  /** Call an export that takes (game, bath, ...). Slices cross as pointer and length. */
  live(name, ...args) { return this.wasm[name](this.game, this.bath, K.MARKS, ...args) }
  /** Call an export that takes (game, ...). */
  call(name, ...args) { return this.wasm[name](this.game, ...args) }
  /** Call an export that takes (game, bath, pool, ...). */
  full(name, ...args) { return this.wasm[name](this.game, this.bath, K.MARKS, this.pool, K.SHEETS * K.MARKS, ...args) }
  /** Call an export that takes (game, pool, ...). */
  store(name, ...args) { return this.wasm[name](this.game, this.pool, K.SHEETS * K.MARKS, ...args) }
  /** One finished sheet as floats: what is hanging at a place, or in hand. */
  sheet(i) { return new Float32Array(this.wasm.memory.buffer, this.pool + i * K.MARKS * FLOATS * 4, K.MARKS * FLOATS) }
  has(id) { return this.s.own[id] > 0 }
  step(dt) { this.full('game_step', dt) }

  /** Everything worth keeping, by name, so that a save outlives a change of layout. */
  save() {
    const game = {}
    for (const [field, [type, , count]] of Object.entries(layout.Game.fields)) {
      if (TRANSIENT.has(field)) continue
      game[field] = plain(this.s[field], type, count)
    }
    const sheets = {}
    for (let i = 0; i < K.SCRATCH; i++) {
      const { used, count } = this.s.sheets[i]
      if (used) sheets[i] = pack(this.sheet(i).subarray(0, count * FLOATS))
    }
    return { game: 'every-color-overboard', version: 1, when: Date.now(), state: game, bath: pack(this.marks().subarray(0, this.s.count * FLOATS)), sheets }
  }
  /** Bring a save back. A bad one changes nothing and says so. */
  load(save) {
    if (save?.game !== 'every-color-overboard' || save.version !== 1 || !save.state || CORE.some(k => !(k in Object(save.state)))) return 'That is not a save from this game.'
    const bytes = (at, n) => new Uint8Array(this.wasm.memory.buffer, at, n)
    const regions = [[this.game, this.size], [this.bath, K.MARKS * FLOATS * 4], [this.pool, K.SHEETS * K.MARKS * FLOATS * 4]]
    const before = regions.map(([at, n]) => bytes(at, n).slice())
    const undo = () => regions.forEach(([at], i) => bytes(at, before[i].length).set(before[i]))
    try {
      this.call('game_new', 1)
      for (const [field, [type, , count]] of Object.entries(layout.Game.fields)) {
        if (TRANSIENT.has(field) || !(field in save.state)) continue
        put(this.s, field, type, count, save.state[field])
      }
      const lay = (target, text) => {
        const marks = unpack(text)
        if (marks.length > target.length || marks.length % FLOATS) throw new Error('marks')
        target.set(marks)
        return marks.length / FLOATS
      }
      if (lay(this.marks(), save.bath || '') !== this.s.count) throw new Error('bath')
      for (let i = 0; i < K.SCRATCH; i++) {
        const { used, count } = this.s.sheets[i]
        if (used && lay(this.sheet(i), save.sheets?.[i] || '') !== count) throw new Error('sheet')
      }
      const trouble = this.full('game_trouble')
      if (trouble) throw new Error('check ' + trouble)
      this.live('game_resume')
      return ''
    } catch {
      undo()
      return 'That save is damaged, so nothing was changed.'
    }
  }
  marks() { return new Float32Array(this.wasm.memory.buffer, this.bath, K.MARKS * FLOATS) }
}

// Without these there is no game to go back to.
const CORE = ['coins', 'season', 'own', 'places', 'sheets', 'pots', 'count']
// Worked out again, or meaningless a second later.
const TRANSIENT = new Set(['events', 'event_serial', 'motions', 'past', 'past_count', 'rig', 'comb', 'pouring', 'stroking', 'eddy', 'eddies', 'touched', 'looked', 'look', 'look_row', 'look_marks', 'asks'])

function plain(value, type, count) {
  if (layout[type]) {
    const one = v => Object.fromEntries(Object.entries(layout[type].fields).map(([f, [t, , n]]) => [f, plain(v[f], t, n)]))
    return count ? Array.from(value, one) : one(value)
  }
  return count ? Array.from(value) : value
}

function put(view, field, type, count, value) {
  const number = v => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('number'); return v }
  const record = (to, from) => {
    if (typeof from !== 'object' || !from) throw new Error('record')
    for (const [f, [t, , n]] of Object.entries(layout[type].fields)) if (f in from) put(to, f, t, n, from[f])
  }
  if (count) {
    if (!Array.isArray(value) || value.length > count) throw new Error('list')
    value.forEach((v, i) => layout[type] ? record(view[field][i], v) : view[field][i] = number(v))
  } else if (layout[type]) record(view[field], value)
  else view[field] = number(value)
}

export function pack(floats) {
  const bytes = new Uint8Array(floats.buffer, floats.byteOffset, floats.byteLength)
  let text = ''
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(text)
}
export function unpack(text) {
  const raw = atob(text)
  const bytes = Uint8Array.from(raw, c => c.charCodeAt(0))
  if (bytes.length % 4) throw new Error('length')
  return new Float32Array(bytes.buffer)
}
