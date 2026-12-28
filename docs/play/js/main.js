// The game, from the page's side: a clock, a camera, and what happens when.
import { K } from './layout.js'
import { loadSim } from './sim.js'
import { beats, barks, patterns, places, rules, commissions, upgrades, gifts, palettes } from './words.js'
import { Stage, TIERS } from './world/stage.js'
import { Acts, LAGOON } from './world/acts.js'
import { Tray, TRAY, S, SITE } from './world/tray.js'
import { UI } from './ui.js'
import { Input } from './input.js'
import { Sound } from './audio.js'
import { INK_NAMES, DROPS, DRAGS, GUILDS } from './icons.js'
import { el, money, DISTRICTS, SEASONS, RULES, linear } from './text.js'
import { MarbleImage } from './print.js'

const SAVE = 'every-color-overboard', PREFS = SAVE + '-settings', $ = id => document.getElementById(id)
const wait = s => new Promise(r => setTimeout(r, s * 1000))
const DEFAULTS = { music: 60, effects: 80, voice: 90, mute: false, tier: 'auto', calm: matchMedia('(prefers-reduced-motion: reduce)').matches, bold: matchMedia('(prefers-contrast: more)').matches, size: 100, latch: false, follow: 'new', assist: true, captions: true, look: false }

class Game {
  constructor(sim, canvas) {
    this.sim = sim; this.s = sim.s; this.canvas = canvas; this.travelling = null; this.seen = 0; this.clock = 0
    this.settings = { ...DEFAULTS, ...read(PREFS) }
    this.stage = new Stage(canvas, sim, this.tier()); this.acts = new Acts(this.stage, sim); this.sound = new Sound(sim); this.image = new MarbleImage(this.stage.press)
    this.act = this.actions(); this.ui = new UI(sim, this.act); this.input = new Input(this)
    this.acts.on = what => what === 'birds' ? this.sound.effect('pigeons', { gain: 0.4, when: 0.5 }) : this.sound.effect(what === 'laid' ? 'lay' : 'peel', { gain: 0.8 })
    this.apply(); this.away = this.restore(); this.acts.repaint(); this.scene()
    addEventListener('resize', () => this.resize()); this.resize(); this.stage.jump(this.stage.trayView()); this.stage.sky.set(this.acts.hour)
    addEventListener('pagehide', () => this.save()); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.save(); this.input.letGo() } else this.last = 0 })
  }
  tier() { const t = this.settings.tier; if (TIERS[t]) return t; const gl = document.createElement('canvas').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info'), name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600; return this.autoTier = read(PREFS)?.found || (phone && /Apple/.test(name) ? 'medium' : phone || /SwiftShader|llvmpipe|Mali-[GT][1-6]|Adreno \(TM\) [3-5]/i.test(name) ? 'low' : /Apple M|RTX|Radeon (RX|Pro)|GTX/i.test(name) ? 'high' : 'medium') }
  resize() { this.stage.resize(); this.acts.stand(); this.place(); if (!this.travelling && !this.show) { this.home() } }
  /** Where the tray is on the screen, so that captions can stay off it. */
  place() { const st = this.stage, eye = st.eye.clone(), look = st.look.clone(), { fov, shift, view: v } = st, tops = ['dock'].map(i => $(i).getBoundingClientRect().top).filter(y => y > innerHeight * 0.4), dock = (tops.length ? Math.min(...tops) : innerHeight - 80) ; st.inset = 0; st.jump(st.trayView()); st.update(0); const over = this.screen(Tray.world(0.75, 0, 0))[1] - dock + (st.w < st.h ? 58 : 10); st.inset = st.w < st.h ? over : Math.max(0, over); st.jump(st.trayView()); st.update(0); const far = this.screen(Tray.world(0.75, 1.08, 0.08))[1], mid = this.screen(Tray.world(0.75, 0.62, 0))[1], css = document.documentElement.style; const n = this.acts.people.neris; css.setProperty('--say', (st.w < st.h && n ? Math.max(210, this.screen(n.group.position.clone().setY(n.group.position.y + 1.78))[1]) : far) + 'px'); css.setProperty('--tray', far + 'px'); css.setProperty('--tray-mid', mid + 'px'); st.eye.copy(eye); st.look.copy(look); st.fov = fov; st.shift = shift; if (v) st.view = v }
  view() { return this.s.mode === 1 ? this.acts.lagoonView() : this.stage.trayView() }
  home(speed = 4.2) { this.stage.view = { ...this.view(), speed } }

  // ---- Saving
  save() { if (this.show || this.resetting) return; try { localStorage.setItem(SAVE, JSON.stringify(this.sim.save())) } catch { if (!this.warned) { this.warned = true; this.ui.toast('This browser will not keep a save.', 'Export one from the menu.') } } }
  restore() {
    const raw = localStorage.getItem(SAVE); if (!raw) return 0; let save; try { save = JSON.parse(raw) } catch { /* handled below */ }
    const trouble = this.sim.load(save); if (trouble) { localStorage.setItem(SAVE + '-damaged', raw); this.damaged = true; return 0 }
    const gone = Math.max(0, (Date.now() - (save.when || Date.now())) / 1000); return gone > 60 ? { seconds: gone, sum: this.sim.call('game_away', gone) } : 0
  }
  prefs() { const p = { ...this.settings }; if (this.autoTier) p.found = this.autoTier; localStorage.setItem(PREFS, JSON.stringify(p)); this.apply() }
  apply() {
    const o = this.settings, b = document.body.classList; b.toggle('calm', o.calm); b.toggle('bold', o.bold); document.documentElement.style.setProperty('--size', o.size / 100); this.acts.reduced = this.stage.calm = o.calm
    this.sound.level = { music: o.music / 100, effects: o.effects / 100, voice: o.voice / 100 }; this.sound.muted = o.mute; this.sound.apply(); this.sim.call('game_switch', K.SWITCH_ASSIST, o.assist ? 1 : 0)
  }
  gesture() { this.sound.wake() }

  // ---- What hands do
  press(x, y) { this.sim.live('game_press', x, y); this.touched = true }
  drag(x, y) { this.sim.live('game_drag', x, y) }
  release() { this.sim.live('game_release') }
  sweep(x, y, dx, dy) { if (!this.s.count && this.s.mode === 0) return; const n = this.s.count; this.sim.live('game_sweep', x, y, dx, dy); if (this.s.count > n) this.acts.myMark = n; this.swept = true }
  pick(e) { // Pots on the table can be touched too.
    let best = -1, near = 46; this.stage.tray.pots.forEach((g, i) => { if (!g.visible) return; const p = this.screen(g.getWorldPosition(g.position.clone())), d = Math.hypot(p[0] - e.clientX, p[1] - e.clientY); if (d < near) { near = d; best = i } }); if (best >= 0) this.act.pot(best)
  }
  screen(v) { const p = v.clone().project(this.stage.camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight] }
  /** Anything the player does calls the camera home at once. */
  interrupt() { if (this.show) { this.skip = true; return true } if (!this.travelling) return false; this.travelling = null; $('hud').classList.remove('away'); this.home(6); return false }
  back() { if (this.ui.close()) return true; if (this.s.held && this.acts.paper.state === 'held') { this.act.putBack(); return true } if (document.activeElement !== this.canvas && document.activeElement !== document.body) { this.canvas.focus(); return true } return false }
  padLost() { this.ui.menu(); this.ui.toast('The gamepad went away.', 'Everything is waiting where you left it.') }

  actions() {
    const { sim, s } = this, g = this
    return {
      buy: id => { if (id < 0 || !sim.call('game_buy', id)) { g.sound.effect('drawer', { gain: 0.35 }); return false } return true },
      pot: i => { sim.call('game_pot', i); g.sound.effect('pot', { gain: 0.35 }); if (s.pots[i]) g.sound.ink(s.pots[i], 1.2, 0.06) },
      nextPot: by => { sim.call('game_step_pot', by); g.sound.ink(s.pots[s.pot], 1.2, 0.06) },
      fill: (pot, ink) => { sim.call('game_set_pot', pot, ink); g.sound.effect('pot', { gain: 0.5 }) },
      palette: n => { if (sim.call('game_palette', n)) { g.sound.effect('pot', { gain: 0.5 }); Array.from(s.pots).filter(Boolean).forEach((k, i) => g.sound.note(sim.wasm.game_ink(k, 4), { gain: 0.2, when: i * 0.07 })) } },
      swap: (id, on) => { sim.call(on ? 'game_swap' : 'game_put_away', id); g.sound.effect('drawer', { gain: 0.5 }); g.save() },
      looking: () => g.settings.look, look: () => { g.settings.look = !g.settings.look; g.prefs() },
      flip: (which, on) => { sim.call('game_switch', which, on ? 1 : 0); g.sound.effect('pot', { gain: 0.3 }) },
      stencil: v => sim.call('game_switch', K.SWITCH_STENCIL, v),
      tool: (kind, i) => { sim.call(`game_${kind}_tool`, i); if (kind === 'drag') { g.acts.wantComb = true; g.combShown = 2 } g.sound.effect('drawer', { gain: 0.4 }) },
      cycle: (kind, by) => { const n = kind === 'drop' ? 5 : 6; let i = s[kind + '_tool']; for (let k = 0; k < n; k++) { i = (i + by + n) % n; if (g.ui.owns(kind, i)) break } g.act.tool(kind, i); g.ui.hintTool?.(kind, i) },
      undo: () => { if (sim.call('game_undo')) g.sound.effect('swish', { gain: 0.3, rate: 1.4 }) },
      skim: () => { if (sim.call('game_skim')) g.sound.effect('swish', { gain: 0.6 }) },
      lift: () => g.lift(), hang: i => g.hang(i), peek: () => {},
      putBack: () => { if (sim.call('game_put_back')) { g.acts.returnPaper(); g.sound.effect('lay', { gain: 0.5 }); g.canvas.focus() } },
      dip: () => { if (sim.live('game_dip')) { g.acts.returnPaper(); g.sound.effect('lay', { gain: 0.8 }); g.canvas.focus() } },
      debt: () => { sim.call('game_pay_debt') },
      guild: n => { sim.call('game_guild', n) }, guest: n => { sim.call('game_guest', n) }, regather: () => { sim.call('game_regather'); g.sound.effect('pot') },
      carnival: () => g.chooseBanner(), setOut: () => g.setOut(), final: () => g.finale(), leave: () => { sim.call('game_leave_commission'); g.home() },
      commission: i => { if (sim.call('game_commission', i)) g.sound.effect('lay') },
      sound: n => g.sound.effect({ ribbon: 'cloth', open: 'drawer', shut: 'drawer', touch: 'swish' }[n] || n, { gain: n === 'ribbon' ? 0.5 : 0.35 }),
      opened: key => { g.paused = key === 'menu' || key === 'Settings' || key === 'Save and load' || key === 'Credits' || key === 'How to play'; g.input.letGo(); g.edge() }, closed: () => { g.paused = false },
      settings: () => g.settingsSheet(), saves: () => g.savesSheet(),
      thumb: (marks, n, w, h) => g.image.canvas(marks, n, w, h), picture: (i, where) => g.image.save(sim.sheet(i), s.sheets[i].count, where), cityPicture: () => g.cityPicture()
    }
  }
  /** The spine of every sheet of the interface is the last print you hung. */
  edge() { const w = this.s.sheets[K.SHEET_WORN]; if (w.used && w.serial !== this.edged) { this.edged = w.serial; document.documentElement.style.setProperty('--edge', `url(${this.image.canvas(this.sim.sheet(K.SHEET_WORN), w.count, 300, 200).toDataURL('image/webp', 0.8)})`) } }

  lift() {
    const { s, sim } = this; if (this.show || this.acts.paper.state !== 'away') return
    if (s.mode === 3) return this.deliver()
    if (!sim.full('game_lift')) return
    this.takePaper()
  }
  takePaper() { const { s, sim, stage } = this; this.travelling = null; this.home(6); this.input.letGo(); this.stage.hold(); this.acts.layPaper(); this.liftMarks = s.sheets[K.SHEET_HELD].count }
  hang(i) {
    const { s, sim } = this; if (!s.held || this.acts.paper.state === 'fly') return; const id = s.asks[i]; if (id >= K.SPOTS) return
    this.sound.phrase(sim.sheet(K.SHEET_HELD), s.sheets[K.SHEET_HELD].count); this.lastSpot = id; this.acts.sendPaper(id); if (!sim.full('game_hang', i)) return; this.canvas.focus(); this.save()
  }
  visit(id) {
    const f = this.settings.follow, first = this.s.places[id].worn <= 1; if (f === 'never' || (f === 'new' && !first) || this.show) return
    this.travelling = { t: 0, long: this.settings.calm ? 2.2 : 3.1 }; this.stage.view = { ...this.stage.placeView(id), speed: this.settings.calm ? 30 : 3 }; $('hud').classList.add('away')
  }
  async deliver() {
    const { s, sim } = this, id = s.commission, seals = sim.full('game_deliver')
    if (!seals) { this.ui.toast('Not quite what was asked', 'The letter shows what is missing.'); return }
    this.stage.hold(); this.acts.layPaper(); this.sound.phrase(sim.sheet(K.SHEET_HELD), s.sheets[K.SHEET_HELD].count); await wait(2.4); this.acts.sendPaper(1); this.ui.toast(`${seals} of 3 seals`, commissions[id][0]); if (seals === 3) { this.acts.bits.partyTime = 3; this.sound.effect('cheer', { gain: 0.5 }) } sim.call('game_leave_commission'); this.save()
  }

  // ---- What the sim says happened
  events() {
    const { s, sim } = this, end = s.event_serial; if (end < this.seen) this.seen = Math.max(0, end - 1)
    for (let n = Math.max(this.seen, end - K.EVENTS); n < end; n++) { const e = s.events[n % K.EVENTS]; this.event(e.kind, e.a, e.x, e.y, e.v) } this.seen = end; void sim
  }
  event(kind, a, x, y, v) {
    const { s, sim, sound, ui, acts, stage } = this, pan = (x / 1.5 - 0.5) * 0.8
    if (kind === K.EVENT_DROP) { if (!this.machine) acts.drop(a, x, y, v, 0.11); this.machine = false; sound.ink(a, x, v); sound.effect('drop', { gain: Math.min(0.8, 0.25 + v * 4), pan, rate: 1.25 - v * 2.4 }) } else if (kind === K.EVENT_POT) { acts.leak(a, x, y, v) } else if (kind === K.EVENT_STROKE) { sound.effect('swish', { gain: 0.5, pan }); if (s.motions.some(m => m.kind === K.GROW_SWEEP)) stage.tray.ring(x, y, 0.8) } else if (kind === K.EVENT_WHIRL) sound.effect('stir', { gain: 0.6, pan }); else if (kind === K.EVENT_FLOWER) { sound.note(24, { gain: 0.2, pan, when: 0.5 }); sound.note(27, { gain: 0.16, pan, when: 0.62 }); sound.note(31, { gain: 0.14, pan, when: 0.74 }); sound.effect('drop', { gain: 0.6, pan }) } else if (kind === K.EVENT_TOSS || kind === K.EVENT_BONUS) {
      const n = Math.min(6, 1 + Math.floor(Math.log2(1 + v / Math.max(1, s.income))) || 1); acts.bits.toss(this.crowdAt(), acts.dish.position, Math.max(1, Math.min(5, n)), () => { sound.effect('coin', { gain: 0.4, pan: 0.5 }) }); this.tips = (this.tips || 0) + v; if (this.clock - (this.tipAt ?? -9) > 0.28) { const p = this.screen(Tray.world(x, y, 0.1)); ui.float(p[0], p[1], '+' + money(this.tips)); this.tips = 0; this.tipAt = this.clock }
    } else if (kind === K.EVENT_HUNG || kind === K.EVENT_RIFF) {
      const id = kind === K.EVENT_HUNG ? a : x, boy = !this.lastSpot && this.lastSpot !== 0; acts.show(id, { after: kind === K.EVENT_HUNG && !boy ? 0.45 : 0 }); acts.wear()
      if (kind === K.EVENT_HUNG) { sound.effect('cloth', { gain: 0.6, when: 0.4 }); if (id === this.lastSpot) { this.visit(id); this.lastSpot = null; const w = this.sim.s.sheets[id]; const [gift, does] = gifts[sim.wasm.game_gift(id)]; ui.toast(places[id][0], el('span', {}, `+${money(v)} `, el('br'), el('b', { class: 'gift' }, gift + '. '), does)); this.bark(w.q) } else if (!x) ui.note(`Paper Boy: ${places[id][0]}`, `+${money(v)}`); if (id !== null) acts.bits.toss(this.crowdAt(), acts.dish.position, 5, () => sound.effect('coin', { gain: 0.5, pan: 0.5 })) } else { const who = ['', 'Pim', 'Sabela', 'Tov'][a]; ui.note(`${who}: ${places[id][0]}`, `+${money(v)}`); sound.effect('cloth', { gain: 0.25 }) }
    } else if (kind === K.EVENT_BOUGHT) { sound.effect('coin', { gain: 0.6 }); sound.note(12, { gain: 0.25 }); sound.note(19, { gain: 0.22, when: 0.09 }); ui.toast(upgrades[a][0]); if (a === K.PIM || a === K.SABELA || a === K.TOV) acts.glance = 2; if (a >= K.COMB && a <= K.STYLUS && a !== K.BRUSH) { acts.wantComb = true; this.combShown = 3 } this.save() } else if (kind === K.EVENT_STORY) this.tell(a); else if (kind === K.EVENT_PATTERN) { if (sim.has(K.PATTERN_BOOK)) ui.toast(patterns[a - 1][0], 'New in the pattern book'); sound.note(12, { gain: 0.24, when: 0.6 }); sound.note(15, { gain: 0.22, when: 0.72 }); sound.note(19, { gain: 0.22, when: 0.84 }) } else if (kind === K.EVENT_DEBT) { sound.effect('stamp', { gain: 0.9 }); ui.toast('Paid', 'Stamped twice, and filed.') } else if (kind === K.EVENT_GUILD) { sound.effect('stamp'); ui.toast(GUILDS[a][0], 'They have given you an apron. It is ' + ['', 'blue', 'grey', 'green', 'wet'][a] + '.') } else if (kind === K.EVENT_DISTRICT) { ui.toast(`${DISTRICTS[a]}, every wall of it`); sound.effect('cheer', { gain: 0.6 }); acts.bits.partyTime = this.settings.calm ? 0 : 5 } else if (kind === K.EVENT_GUST) sound.effect('cloth', { gain: 0.3, rate: 0.7 }); else if (kind === K.EVENT_FULL) { if (!this.fullAt || this.clock - this.fullAt > 6) { this.fullAt = this.clock; ui.toast('The bath is full', 'Lift the paper, or undo a little.') } } else if (kind === K.EVENT_PASS) { const p = LAGOON.world(x, y); stage.water.ring(p.x, p.z, 1.5 + v); sound.note([0, 7, 12, 19][v], { gain: 0.4, send: 1 }); sound.effect('drop', { gain: 0.6, rate: 0.6 }) } else if (kind === K.EVENT_WELL && a >= 0) { const p = LAGOON.world(x, y); for (let k = 0; k < 3; k++) stage.water.ring(p.x + k, p.z - k, 3); const n = sim.wasm.game_ink([3, 5, 1, 8, 7, 10, 9, 11, 4, 14, 6, 2][a], 4); [0, 3, 7, 12].forEach((d, i) => sound.note(n - 12 + d, { gain: 0.34, when: i * 0.12, send: 1 })); sound.effect('stir', { gain: 0.8, rate: 0.6 }); this.save() } else if (kind === K.EVENT_ARM) sound.effect('gantry', { gain: 0.4 })
  }
  crowdAt() { return S(2.7, 2.1, -2.6) }
  bark(q) { this.barkIn = (this.barkIn ?? 2) - 1; if (this.barkIn > 0 || this.quiet > 0) return; this.barkIn = 3 + Math.random() * 3 | 0; let best = 0; for (let i = 1; i < 6; i++) if (q[i] > q[best]) best = i; const of = barks.map((b, i) => [b, i]).filter(([b]) => +b[1] === best), [b, i] = of[Math.random() * of.length | 0]; setTimeout(() => { if (this.quiet <= 0) this.speak(b[0], b[2], 'k' + i) }, 1500) }
  tell(i) { const [who, text] = beats[i]; this.speak(who, text, 'b' + i); if (who === 'Neris') this.acts.glance = 1.4 }
  async speak(who, text, id) { const guess = 1.6 + text.length * 0.058; this.quiet = guess + 0.6; if (this.settings.captions || !this.sound.on || this.sound.muted) this.ui.say(who, text, guess); const real = await this.sound.voice(id); if (real > guess) { this.quiet = real + 0.6; if (this.settings.captions) this.ui.say(who, text, real + 0.5) } }

  // ---- Carnival
  chooseBanner() {
    const { s, sim } = this; if (!sim.call('game_carnival_ready')) return; const two = sim.has(K.D_BANNER), picked = [], body = el('div')
    const draw = () => body.replaceChildren(el('p', {}, `The rain will take every wall. Choose the ${two ? 'two prints' : 'one print'} to carry on a banner: it stays with you, and next year is lived by its rule.`), ...[1, 2, 3, 4, 5, 6].map(r => { const spot = sim.call('game_banner', r), sh = s.sheets[spot]; return el('button', { class: 'choice pic', 'aria-pressed': String(picked.includes(r)), onclick: () => { const i = picked.indexOf(r); if (i >= 0) picked.splice(i, 1); else { picked.push(r); if (picked.length > (two ? 2 : 1)) picked.shift() } draw(); body.querySelectorAll('.choice')[r - 1].focus() } }, this.bannerPics[r] ??= this.image.canvas(sim.sheet(spot), sh.count, 232, 155), el('b', {}, rules[r - 1][0]), el('span', {}, rules[r - 1][1]), el('small', {}, `Most ${['', 'colourful', 'contrasting', 'finely made', 'symmetrical', 'swirling', 'spacious'][r]}: ${places[spot]?.[0] || ''}`)) }), el('p', {}, el('b', {}, `${sim.call('game_pigment_due')} pigment `), 'will stay in the paper. Inks, tools and helpers stay too. Coins, trade and guild work wash away.'), el('div', { class: 'buttons keep' }, el('button', { class: 'button warn', disabled: !picked.length, onclick: () => { this.ui.close(); this.carnival(picked[0], picked[1] || 0) } }, 'Let it rain')))
    this.bannerPics = {}; draw(); this.ui.sheet('Carnival tonight', body)
  }
  /** Waits, unless the player would rather not. */
  async beat(seconds) { const end = this.clock + seconds; while (this.clock < end && !this.skip) await new Promise(requestAnimationFrame) }
  async carnival(first, second) {
    const { s, sim, stage, acts, sound } = this, ids = []; for (let i = 0; i < K.SPOTS; i++) if (s.places[i].hung) ids.push(i); const from = s.season, n = ids.length, keep = i => (i < 10 && sim.has(K.D_ALLEY)) || (i >= 10 && i < 24 && sim.has(K.D_MARKET))
    this.show = 'carnival'; this.skip = false; $('hud').classList.add('away'); this.input.letGo(); this.save()
    const before = Float32Array.from(sim.sheet(0)); void before; acts.hour = 'night'; acts.hourSpeed = 1.6; sound.music('carnival'); sound.effect('cheer', { gain: 0.6 }); this.aerial(n); acts.bits.partyTime = this.settings.calm ? 0 : 8; await this.beat(5.5)
    sound.effect('bell', { gain: 0.7 }); acts.wet = 1; sound.ambience('rain'); await this.beat(1.6); acts.giving = false; acts.washAway(this.skip ? 0.3 : 5, ids.filter(i => !keep(i))); await this.beat(6); await this.beat(0.8)
    if (acts.wash) { for (const i of acts.wash.ids) stage.setSpot(i, { layer: -1 }); acts.wash = null }
    if (!sim.store('game_carnival', first, second)) { this.show = null; return } acts.repaint(); acts.hour = 'dawn'; acts.wet = 0; await this.beat(1.6)
    this.scene(); this.home(1.5); this.show = null; $('hud').classList.remove('away'); this.ui.toast(s.won ? `City ${s.city + 1}` : SEASONS[s.season], rules[first - 1][0]); if (s.season === 2 && from === 1) setTimeout(() => this.ui.toast('Pigment', 'New drawers: guilds, and pigments that outlast the rain'), 4200); this.save()
  }
  aerial(n) { this.stage.view = n < 12 ? { eye: [-1.2, 7.5, 4], look: [-2, 1.5, -22], fov: 48, speed: 1.1 } : n < 30 ? { eye: [-3, 15, 2], look: [-8, 1, -48], fov: 48, speed: 1 } : n < 50 ? { eye: [-2, 26, -8], look: [-4, 3, -96], fov: 50, speed: 0.9 } : { eye: [6, 34, -20], look: [2, 3, -120], fov: 52, speed: 0.9 } }

  // ---- The end
  async setOut() {
    $('toasts').replaceChildren()
    const { sim } = this; if (!sim.call('game_set_out')) return; this.save(); this.show = 'out'; this.skip = false; $('hud').classList.add('away'); this.sound.music('lagoon'); this.acts.hour = 'gold'; this.acts.boatTurn = 0; this.stage.view = { ...this.acts.lagoonView(), speed: 0.8 }; await this.beat(4.2); this.show = null; $('hud').classList.remove('away'); this.home(1.6); this.ui.toast('The lagoon', 'Row over each glimmer three times to wake it.')
  }
  async finale() {
    const { sim, s, stage, acts, sound } = this; if (s.woken < 12 || this.show) return; acts.afterglow = true; if (!sim.full('game_lay_final')) return; this.show = 'end'; this.skip = false; $('hud').classList.add('away'); this.save(); sound.music('finale')
    this.stage.hold(); await this.beat(1.5)
    // The sheet that covers the lagoon.
    const big = acts.greatPaper(stage.sheet.texture); await this.beat(5.5); acts.hour = 'morning'; acts.hourSpeed = 0.7; stage.view = { eye: [14, 38, -190], look: [2, 4, -110], fov: 50, speed: 0.6 }; stage.sky.turn(2.75, 0.9); await this.beat(3)
    acts.last = acts.giving = true; for (let i = 0; i < K.SPOTS; i++) acts.show(K.SPOTS - 1 - i, { after: 0.6 + i * 0.09 }); acts.bits.partyTime = 14; sound.effect('cheer', { gain: 0.7 }); await this.beat(7); big.gone = true
    $('say').hidden = true; await this.credits(); acts.last = false; sim.call('game_carry_on'); stage.sky.berth(SITE.s); for (let i = 0; i < K.SPOTS; i++) if (s.places[i].hung) acts.show(i, { after: 0.4 + i * 0.02 }); acts.afterglow = false; this.show = null; $('hud').classList.remove('away'); this.scene(); this.home(1); this.ui.toast('The shop is still open', 'Letters are waiting in the menu. Any city you like, for as long as you like.'); this.save()
  }
  async credits() {
    const w = this.s.sheets[K.SHEET_HELD], n = this.s.serial, pic = this.image.canvas(this.sim.sheet(K.SHEET_HELD), w.count, 900, 600); pic.style.cssText = 'width:min(420px,70vw);box-shadow:0 6px 30px #0009'
    const roll = el('div', {}, el('h2', {}, 'Every Color Overboard'), el('p', {}, 'Paint the water. Dress the city.'), el('p', {}, pic), el('p', {}, el('b', {}, 'Your last print'), `made from ${n} others, and everything the city gave away.`), el('p', {}, el('b', {}, 'Marbler'), 'You'), el('p', {}, el('b', {}, 'A game by'), 'nearbycoder'), el('p', {}, el('b', {}, 'Code, writing, models and shaders'), 'Made with Claude Code (Claude Opus 5.6)'), el('p', {}, el('b', {}, 'Simulation'), 'Blood'), el('p', {}, el('b', {}, 'Rendering'), 'three.js'), el('p', {}, el('b', {}, 'Concept art'), 'OpenAI ImageGen'), el('p', {}, el('b', {}, 'Music, voices and sound'), 'OpenAI Sound. The voices are synthetic.'), el('p', {}, el('b', {}, 'With respect to'), 'Hatip Mehmed Efendi, Necmeddin Okyay, and the unnamed marblers of Istanbul and Echizen who worked out how to put water on paper'), el('p', {}, el('b', {}, 'Osk'), '“What colour’s the boat tomorrow?”')), box = el('div', { id: 'credits' }, roll)
    document.body.append(box); const path = [[[6, 9, -150], [2, 4, -110]], [[-1, 7, -96], [-8, 4, -70]], [[-9, 6, -62], [-8, 4, -40]], [[-5, 5, -36], [-3, 3, -16]]], home = this.stage.trayView().fov > 53 ? 58 : 48; let back = false; const start = this.clock, total = this.settings.calm ? 40 : 52, tall = roll.offsetHeight + innerHeight
    while (!this.skip && this.clock - start < total) { const k = (this.clock - start) / total, p = Math.min(path.length - 1, Math.floor(k / 0.74 * path.length)); if (k < 0.74) this.stage.view = { eye: path[p][0], look: path[p][1], fov: 48, speed: 0.35 }; else if (!back) { back = true; $('veil').style.opacity = 1; setTimeout(() => { if (!box.isConnected) return; this.stage.sky.berth(0); this.stage.jump({ eye: [-1.3, 2.9, 1.5], look: [-2.4, 3.1, -24], fov: home }); this.stage.view = { eye: [-1.1, 8.6, 3.5], look: [-3.4, 3.4, -40], fov: home, speed: 0.12 }; $('veil').style.opacity = 0 }, 700) } roll.style.transform = `translateY(${-k * tall}px)`; await new Promise(requestAnimationFrame) } box.remove(); $('veil').style.opacity = 0
  }
  /** Season, hour and music to match. */
  scene() {
    const { s, acts, sim } = this; const berth = [0, 0, 33.5, 72.5, 141][s.won ? 1 + s.city % 4 : s.season]; if (berth !== SITE.s) { this.stage.moor(berth); this.stage.sky.berth(berth); acts.stand(); acts.at.copy(Tray.world(0.75, 0.5, 0.2)) }
    acts.giving = !!s.won && !s.city && this.show !== 'carnival'
    const k = sim.call('game_open_done') / sim.call('game_open'); acts.hour = s.mode === 1 ? 'gold' : k < 0.45 ? 'morning' : k < 0.85 ? 'noon' : 'gold'; acts.hourSpeed = 0.35
    this.sound.music(s.mode === 1 ? 'lagoon' : s.won ? ['alley', 'market', 'grand', 'lagoon'][s.city % 4] : ['', 'alley', 'market', 'grand', 'lagoon'][s.season]); this.sound.ambience(s.season === 2 || (s.season === 3 && k > 0.3) ? 'market' : 'canal')
  }

  // ---- Sheets that belong to the page and not the sim
  settingsSheet() {
    const o = this.settings, set = (k, v) => { o[k] = v; this.prefs() }, field = (label, input, note) => { const id = 'f' + label.replace(/\W/g, ''); input.id = id; return el('div', { class: 'field' }, el('label', { for: id }, label, note ? el('small', {}, note) : null), input) }
    const range = k => el('input', { type: 'range', min: 0, max: 100, step: 5, value: o[k], oninput: e => { set(k, +e.target.value); if (k === 'effects') this.sound.ink(2, 0.7, 0.08); if (k === 'voice' && !(this.quiet > 0)) this.speak(...barks[4].filter((_, i) => i !== 1), 'k4') } }), check = k => el('input', { type: 'checkbox', checked: o[k], onchange: e => set(k, e.target.checked) }), pick = (k, opts, then) => el('select', { onchange: e => { set(k, e.target.value); then?.() } }, opts.map(([v, t]) => el('option', { value: v, selected: String(o[k]) === String(v) }, t)))
    this.ui.sheet('Settings', el('div', {}, el('h3', {}, 'Sound'), field('Music', range('music')), field('Effects', range('effects')), field('Voices', range('voice')), field('Mute everything', check('mute')), field('Captions', check('captions'), 'Always on when sound is off'), el('h3', {}, 'Comfort'), field('Reduce motion', check('calm'), 'Short camera moves, no confetti'), field('High contrast', check('bold')), field('Text size', pick('size', [[90, 'Small'], [100, 'Normal'], [115, 'Large'], [130, 'Larger']])), field('Press once to pour, again to stop', check('latch'), 'No holding needed'), field('Straighten strokes', check('assist'), 'Near an axis, a comb finds it'), field('Follow a print to its wall', pick('follow', [['new', 'The first time'], ['always', 'Every time'], ['never', 'Never']])), el('h3', {}, 'Picture'), field('Quality', pick('tier', [['auto', `Automatic (${this.autoTier || this.stage.tierName})`], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], () => { this.save(); location.reload() }), 'Reloads the game. Nothing is lost.')))
  }
  savesSheet() {
    const text = el('textarea', { 'aria-label': 'Save text', spellcheck: false }), msg = el('p', { role: 'status' }), file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async e => { const f = e.target.files[0]; if (f) load(await f.text()) } })
    const load = t => { let save; try { save = JSON.parse(t) } catch { msg.textContent = 'That is not a save from this game.'; return } const bad = this.sim.load(save); msg.textContent = bad || 'Loaded.'; if (!bad) { this.seen = 0; this.acts.repaint(); this.scene(); this.home(); this.save() } }
    let sure = false; const reset = el('button', { class: 'button plain', onclick: () => { if (!sure) { sure = true; reset.textContent = 'Really wash it all away?'; reset.classList.add('warn'); reset.classList.remove('plain'); return } this.resetting = true; localStorage.removeItem(SAVE); location.reload() } }, 'Start over')
    this.ui.sheet('Save and load', el('div', {}, el('p', {}, 'The game saves itself on this device. To move it to another, export a file and load it there.'), el('div', { class: 'buttons' }, el('button', { class: 'button', onclick: () => { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(this.sim.save())], { type: 'application/json' })), download: 'every-color-overboard.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); msg.textContent = 'Saved to a file.' } }, 'Export to a file'), el('button', { class: 'button plain', onclick: () => file.click() }, 'Load a file'), el('button', { class: 'button plain', onclick: () => { text.value = JSON.stringify(this.sim.save()); text.select(); msg.textContent = 'Copy the text below.' } }, 'Show as text')), text, el('div', { class: 'buttons' }, el('button', { class: 'button plain', onclick: () => load(text.value) }, 'Load this text')), msg, file, el('h3', {}, 'Start over'), el('p', {}, 'This erases everything, including the gallery.'), el('div', { class: 'buttons' }, reset)))
  }
  cityPicture() { const { stage } = this, v = { eye: [-8.2, 6.4, -30], look: [-12, 4, -60], fov: 50 }, w = stage.w, h = stage.h, hold = { eye: stage.eye.clone(), look: stage.look.clone(), fov: stage.fov, view: stage.view }; stage.resize(1920, 1080); stage.jump(v); stage.update(0); stage.still = true; stage.render(); this.canvas.toBlob(b => { this.image.download(b, 'my-lacuna.png') }, 'image/png'); stage.still = false; stage.resize(w, h); stage.eye.copy(hold.eye); stage.look.copy(hold.look); stage.fov = hold.fov; stage.view = hold.view }

  // ---- Teaching, by doing
  teach() {
    const { s, input } = this, k = input.kind; let t = ''
    if (!s.held && s.mode === 0 && s.season === 1 && s.prints < 2 && !this.ui.open && !this.travelling) {
      const drop = { mouse: 'Click the water', touch: 'Tap the water', keys: 'Press Space over the water', pad: 'Press A over the water' }[k], comb = { mouse: 'Now drag across it', touch: 'Now drag across it', keys: 'Now press X to comb across', pad: 'Now press X to comb across' }[k], lift = { mouse: 'Lift the paper', touch: 'Lift the paper', keys: 'Press Enter to lift the paper', pad: 'Press Y to lift the paper' }[k]
      if (!s.count && !s.prints) t = drop; else if (s.count >= 4 && !s.strokes && !s.prints) t = comb; else if (s.count >= 7 && s.strokes && !s.prints && s.still > 1.2) t = lift
    } else if (s.mode === 1 && !this.show && s.woken === 0 && s.lagoon_t < 14) t = { mouse: 'Hold to row', touch: 'Hold to row', keys: 'Row with the arrows', pad: 'Row with the stick' }[k]
    if (t !== this.hintKey) { this.hintKey = t; this.ui.hint(t) }
  }

  // ---- The clock
  step(dt) {
    const { s, sim } = this; this.clock += dt; this.quiet = Math.max(0, (this.quiet || 0) - dt)
    if (!this.paused) {
      if (!this.show) this.input.update(dt); const run = this.show === 'carnival' ? 0 : dt
      if (s.mode === 1 && !this.show) { const r = this.input.row; for (let t = dt; t > 0; t -= 0.034) sim.live('game_row', r?.[0] ?? 0, r?.[1] ?? 0, r ? 1 : 0, Math.min(t, 0.034)) }
      if (this.ui.open || this.ui.pop) sim.live('game_busy'); if (run) for (let t = run; t > 0; t -= 0.05) sim.step(Math.min(t, 0.05)); this.events()
      if (this.combShown > 0 && (this.combShown -= dt) <= 0) this.acts.wantComb = false
      if (this.travelling && (this.travelling.t += dt) > this.travelling.long) { this.travelling = null; $('hud').classList.remove('away'); this.home(3.4); this.scene() }
      this.uiT = (this.uiT || 0) - dt; if (this.uiT <= 0) { this.uiT = 0.1; this.ui.update(); this.teach() } this.saveT = (this.saveT || 12) - dt; if (this.saveT <= 0) { this.saveT = 12; this.save() }
    }
    this.guide(); this.acts.update(dt, this.input.cur); this.stage.update(dt)
  }
  /** Where a comb would run, drawn as light on the water. */
  /** On a narrow screen, point at whatever is glimmering out of sight. */
  point() {
    const { s, sim } = this, on = s.mode === 1 && !this.show; if (!on && !this.arrows) return
    this.arrows ??= Array.from({ length: 12 }, () => { const n = el('i', { class: 'way', hidden: true }); $('hud').append(n); return n })
    this.arrows.forEach((n, i) => {
      const x = on && s.wells[i] < 3 ? sim.call('game_well', i, 0) : -1; if (x < 0) { n.hidden = true; return }
      const [px, py] = this.screen(LAGOON.world(x, sim.call('game_well', i, 1))), off = px < 14 ? -1 : px > innerWidth - 14 ? 1 : 0; n.hidden = !off; if (off) n.style.transform = `translate(${off < 0 ? 8 : innerWidth - 38}px, ${Math.max(90, Math.min(innerHeight - 150, py))}px) scaleX(${off})`
    })
  }
  guide() {
    this.point()
    const c = this.input.cur, u = this.stage.tray.u, keys = this.input.kind === 'keys' || this.input.kind === 'pad', on = !this.s.held && (this.s.mode === 0 || this.s.mode === 3) && !this.travelling && !this.show, k = on ? keys ? 1 : this.input.combing ? 1 : c.inside && !c.dragging ? 0.55 : 0 : 0
    let a = Math.atan2(c.dy, c.dx); a = Math.round(a / (Math.PI / 4)) * Math.PI / 4; u.guide.value.set(c.x, c.y, k, 0.13 * Math.max(0.5, this.s.rig.drop)); u.guideDir.value.set(Math.cos(a), Math.sin(a), keys || this.input.combing ? 1 : 0, 0)
  }
  frame = now => {
    requestAnimationFrame(this.frame); if (this.manual) return; const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60; this.last = now; this.step(dt); this.stage.render(); this.measure(dt)
  }
  /** On automatic, a machine that struggles is given an easier picture. */
  measure(dt) { if (this.settings.tier !== 'auto' || document.hidden || this.clock < 4) return; this.slow = (this.slow ?? 0) * 0.985 + dt * 0.015; if (this.clock > 12 && this.slow > 0.03 && this.stage.tierName !== 'low' && !this.dropped) { this.dropped = true; this.autoTier = this.stage.tierName === 'high' ? 'medium' : 'low'; this.stage.tier = { ...this.stage.tier, ratio: Math.max(0.75, this.stage.tier.ratio * 0.66), max: this.stage.tier.max * 0.66 }; this.stage.resize(); this.prefs() } }
}
function read(key) { try { return JSON.parse(localStorage.getItem(key)) || {} } catch { return {} } }

const start = async () => {
  const canvas = $('view'); if (!document.createElement('canvas').getContext('webgl2')) throw new Error('This browser has no WebGL 2, and the water needs it.')
  const sim = await loadSim('game.wasm'); sim.call('game_new', (Date.now() % 2147483000) + 1); const game = window.game = new Game(sim, canvas)
  while (!game.acts.ready) await wait(0.03); game.place(); game.step(1 / 60); game.stage.render(); requestAnimationFrame(game.frame); $('curtain').classList.add('gone'); setTimeout(() => $('curtain').remove(), 900); canvas.focus({ preventScroll: true })
  if (game.damaged) game.ui.toast('Your last save was damaged', 'A copy was kept, and a new shop was opened.'); else if (game.away?.sum > 0) game.ui.toast('While you were out', `The city paid ${money(game.away.sum)}`)
}
start().catch(e => { console.error(e); $('loading').textContent = e.message || 'Something went wrong while filling the tray'; $('loading').id = 'failed' })
void INK_NAMES; void DROPS; void DRAGS; void RULES; void linear; void TRAY
