// Sound. Every ink has a note, so pouring plays a tune and hanging a print
// plays it back. The dulcimer is a plucked-string model, made here; music,
// voices and the quay are recordings.
import { K } from './layout.js'

const RATE = 44100
/** Two strings to a course, a hair apart, struck near one end. */
export function pluck(freq, seconds = 2.6) {
  const n = Math.floor(RATE * seconds), out = new Float32Array(n)
  for (const [cents, gain] of [[-2.2, 0.55], [2.6, 0.45]]) {
    const f = freq * 2 ** (cents / 1200), period = RATE / f, size = Math.floor(period), frac = period - size, line = new Float32Array(size + 2); let seed = 7 + freq | 0, lp = 0
    for (let i = 0; i < size; i++) { seed = seed * 48271 % 2147483647; const w = seed / 1073741823 - 1; lp += (w - lp) * 0.55; line[i] = lp }
    const hit = Math.max(1, Math.floor(size * 0.13)); const shaped = line.slice(); for (let i = 0; i < size; i++) line[i] = shaped[i] - shaped[(i + hit) % size] * 0.8
    let at = 0, last = 0; const loss = 0.9965 - 0.0009 * (freq / 220), damp = 0.33
    for (let i = 0; i < n; i++) { const a = line[at], b = line[(at + 1) % size], v = a * (1 - frac) + b * frac; const y = loss * (v * (1 - damp) + last * damp); last = v; line[at] = y; at = (at + 1) % size; out[i] += v * gain }
  }
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v)); for (let i = 0; i < n; i++) out[i] *= 0.8 / peak * Math.min(1, i / 40) * (i > n - 4000 ? (n - i) / 4000 : 1)
  return out
}

export class Sound {
  constructor(sim) { this.sim = sim; this.on = false; this.level = { music: 0.6, effects: 0.8, voice: 0.9 }; this.muted = false; this.buffers = new Map(); this.strings = new Map(); this.track = null; this.wanted = ''; this.index = null; this.said = 0 }
  /** Browsers only let sound start from a touch, a click or a key. */
  async wake() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return
    const x = this.ctx = new C({ latencyHint: 'interactive' }); this.out = x.createDynamicsCompressor(); this.out.threshold.value = -11; this.out.ratio.value = 5; this.out.release.value = 0.2; this.master = x.createGain(); this.out.connect(this.master).connect(x.destination)
    this.bus = {}; for (const k of ['music', 'effects', 'voice']) { this.bus[k] = x.createGain(); this.bus[k].connect(this.out) }
    this.duck = x.createGain(); this.duck.connect(this.bus.music); this.hall = x.createConvolver(); this.hall.buffer = this.room(); const wet = x.createGain(); wet.gain.value = 0.32; this.hall.connect(wet).connect(this.bus.effects)
    this.apply(); this.on = true; x.resume().catch(() => {}); x.onstatechange = () => { if (x.state === 'interrupted') this.need = true }
    document.addEventListener('visibilitychange', () => document.hidden ? x.suspend() : x.resume())
    try { this.index = await (await fetch('audio/index.json')).json() } catch { this.index = { effects: {}, voice: {}, music: {}, ambience: {} } }
    if (this.wanted) { const w = this.wanted; this.wanted = ''; this.music(w) } if (this.place) { const p = this.place; this.place = ''; this.ambience(p) }
    for (const name of Object.keys(this.index.effects)) for (const f of this.index.effects[name]) this.load(f)
  }
  room() { const rate = this.ctx.sampleRate, n = rate * 1.5 | 0, b = this.ctx.createBuffer(2, n, rate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { l += ((Math.random() * 2 - 1) - l) * 0.5; d[i] = l * (1 - i / n) ** 3.4 } } return b }
  apply() { if (!this.ctx) return; const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.03); for (const k in this.bus) this.bus[k].gain.setTargetAtTime(this.level[k] ** 1.6, t, 0.03) }
  load(file) { if (!this.buffers.has(file)) this.buffers.set(file, fetch('audio/' + file).then(r => { if (!r.ok) throw new Error(file); return r.arrayBuffer() }).then(b => this.ctx.decodeAudioData(b)).catch(() => null)); return this.buffers.get(file) }

  note(semitone, { gain = 0.5, when = 0, pan = 0, send = 0.5 } = {}) {
    if (!this.on) return; const base = Math.round(semitone / 4) * 4, x = this.ctx
    if (!this.strings.has(base)) { const d = pluck(146.832 * 2 ** (base / 12), base > 12 ? 1.9 : 2.7), b = x.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); this.strings.set(base, b) }
    const s = x.createBufferSource(), g = x.createGain(), p = x.createStereoPanner(), t = x.currentTime + when; s.buffer = this.strings.get(base); s.playbackRate.value = 2 ** ((semitone - base) / 12); g.gain.value = gain; p.pan.value = pan; s.connect(g).connect(p); p.connect(this.bus.effects); const w = x.createGain(); w.gain.value = send; p.connect(w).connect(this.hall); s.start(t)
  }
  ink(ink, x, r) { if (ink > 0) this.note(this.sim.wasm.game_ink(ink, 4) + (r > 0.14 ? -12 : r < 0.045 ? 12 : 0), { gain: Math.min(0.5, 0.16 + r * 2), pan: (x / 1.5 - 0.5) * 0.9 }); else this.note(29, { gain: 0.1 }) }
  /** A print, played: its inks in the order they were dropped, at the speed of the music. */
  phrase(marks, count) {
    if (!this.on) return; const notes = []; for (let i = 0; i < count && notes.length < 15; i++) if (marks[i * 12] === K.MARK_DROP && marks[i * 12 + 1] > 0.5) { const n = this.sim.wasm.game_ink(marks[i * 12 + 1], 4); if (n !== notes.at(-1)?.n || notes.length < 6) notes.push({ n, x: marks[i * 12 + 2] }) }
    notes.forEach((v, i) => this.note(v.n + (i === notes.length - 1 ? 0 : 0), { gain: 0.3 - (i % 4 ? 0.09 : 0), when: 0.25 + i * 0.1667, pan: (v.x / 1.5 - 0.5) * 0.8, send: 0.9 })); if (notes.length > 3) { this.note(0, { gain: 0.24, when: 0.25 + notes.length * 0.1667 + 0.05, send: 1 }); this.note(7, { gain: 0.2, when: 0.29 + notes.length * 0.1667 + 0.05, send: 1 }) }
  }
  async effect(name, { gain = 1, pan = 0, rate = 1, when = 0 } = {}) {
    const list = this.on && this.index?.effects[name]; if (!list?.length) return; const now = performance.now(); this.last ??= {}; if (now - (this.last[name] || 0) < 70) return; this.last[name] = now
    this.turn ??= {}; const f = list[this.turn[name] = ((this.turn[name] ?? -1) + 1) % list.length], b = await this.load(f); if (!b) return
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate * (0.96 + Math.random() * 0.08); g.gain.value = gain; p.pan.value = pan; s.connect(g).connect(p).connect(this.bus.effects); s.start(this.ctx.currentTime + when)
  }
  loop(file, meta, gain, into) {
    return this.load(file).then(b => { if (!b) return null; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = meta.loop !== false; if (s.loop) { s.loopStart = 0.12; s.loopEnd = 0.12 + meta.seconds } g.gain.value = 0; s.connect(g).connect(into); s.start(0, s.loop ? 0.12 : 0); g.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.9); return { s, g } })
  }
  stop(t, slow = 0.9) { if (!t) return; t.g.gain.setTargetAtTime(0, this.ctx.currentTime, slow); t.s.stop(this.ctx.currentTime + slow * 6) }
  async music(name) {
    if (name === this.wanted) return; this.wanted = name; if (!this.on || !this.index) return; const old = this.track; this.track = null; this.stop(old); const m = this.index.music[name]; if (!m) return
    const t = await this.loop(m.file, m, 0.55, this.duck); if (this.wanted === name) this.track = t; else this.stop(t, 0.05)
    for (const f of [...this.buffers.keys()]) if (f.startsWith('music') && f !== m.file) this.buffers.delete(f)
  }
  async ambience(name) { if (name === this.place) return; this.place = name; if (!this.on || !this.index) return; this.stop(this.air); this.air = null; const m = this.index.ambience[name]; if (!m) return; const t = await this.loop(m.file, m, 0.34, this.bus.effects); if (this.place === name) this.air = t; else this.stop(t, 0.05) }
  /** Say a line, and lean the music out of its way. Resolves to its length. */
  async voice(id) {
    const v = this.on && this.index?.voice[id]; if (!v) return 0; const b = await this.load(v.file); if (!b) return 0; if (this.talk) { try { this.talk.stop() } catch { /* already finished */ } }
    const s = this.talk = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.bus.voice); s.start(); const t = this.ctx.currentTime; this.duck.gain.cancelScheduledValues(t); this.duck.gain.setTargetAtTime(0.38, t, 0.08); this.duck.gain.setTargetAtTime(1, t + b.duration, 0.35); return b.duration
  }
}
