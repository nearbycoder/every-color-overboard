// Everything drawn over the water: purse, dock, offers, workbench, sheets.
// It reads the game record and asks for things by name; it never does the sums.
import { K } from './layout.js'
import { upgrades, places, patterns, rules, commissions, groups, gifts, manners, palettes } from './words.js'
import { icon, QUALITY, DROPS, DRAGS, DRAWERS, INK_NAMES, GUILDS } from './icons.js'
import { el, money, rate, SEASONS, linear } from './text.js'

const $ = id => document.getElementById(id)
const say = (node, text) => { if (node.textContent !== text) node.textContent = text }
const coin = () => el('span', { class: 'coin' })

export class UI {
  constructor(sim, act) {
    this.sim = sim; this.act = act; this.s = sim.s; this.open = null; this.drawer = 0; this.shown = {}
    $('menu-button').innerHTML = icon.menu; $('sheet-close').innerHTML = icon.close
    $('menu-button').onclick = () => this.menu(); $('sheet-close').onclick = () => this.close(); $('purse').onclick = () => this.ledger()
    $('qualities').append(...QUALITY.map(([name, svg]) => el('li', { title: name, html: `${svg}<span class="bar" role="meter" aria-label="${name}" aria-valuemin="0" aria-valuemax="100"><i></i></span>` })))
    $('next').onclick = () => this.act.buy(this.nextId)
    this.buildDock()
    document.addEventListener('pointerdown', e => { if (this.pop && !e.target.closest('.pop,.opens')) this.closePop() })
  }

  // ---- The dock: one row, and everything else folded behind it
  buildDock() {
    const dock = $('dock'), tool = (name, svg, f, opens) => el('button', { class: 'tool' + (opens ? ' opens' : ''), 'aria-haspopup': opens ? 'true' : null, html: `${svg}<span>${name}</span>`, onclick: f })
    this.hands = tool('Tools', icon.dropper + icon.comb, () => this.tools(), true); this.hands.id = 'hands'
    this.inkButton = tool('Inks', '<i class="blot"></i>' + icon.inks, () => this.inkPop(), true); this.inkButton.id = 'ink-button'
    this.inks = Array.from({ length: 6 }, (_, i) => el('button', { class: 'ink', html: `<i></i><kbd>${i + 1}</kbd>`, onclick: () => this.act.pot(i) }))
    this.undo = tool('Undo', icon.undo, () => this.act.undo())
    this.lift = el('button', { id: 'lift', html: icon.lift + '<span>Lift paper</span>', onclick: () => this.act.lift() })
    this.bench = tool('Shop', icon.trade, () => this.shop()); this.bench.id = 'bench'; this.bench.append(el('b', { class: 'count', hidden: true }), el('span', { class: 'sr' }))
    dock.append(this.hands, el('div', { class: 'inks', role: 'group', 'aria-label': 'Inks' }, this.inks), this.inkButton, this.undo, this.lift, this.bench)
  }
  swatch(ink) { const c = [0, 1, 2].map(i => linear(this.sim.wasm.game_ink(ink, i))); return `rgb(${c})` }
  popover(kind, button, ...kids) {
    const node = el('div', { class: 'pop ' + kind, role: 'group', 'aria-label': kind === 'tools' ? 'Tools' : 'Inks' }, ...kids), box = button.getBoundingClientRect()
    $('hud').append(node); node.style.left = Math.max(8, Math.min(innerWidth - node.offsetWidth - 8, box.left)) + 'px'; node.style.bottom = innerHeight - $('dock').getBoundingClientRect().top + 9 + 'px'
    button.setAttribute('aria-expanded', 'true'); this.pop = { kind, node, button }
    if (document.body.classList.contains('keys')) (node.querySelector('[aria-pressed=true]') || node.querySelector('button'))?.focus()
  }
  tools() {
    if (this.closePop() === 'tools') return
    const column = (kind, title, list) => el('div', { class: 'column' }, el('h3', {}, title), list.map((d, i) => this.owns(kind, i) ? el('button', { 'aria-pressed': String(i === this.s[kind + '_tool']), html: `${d[1]}<span>${d[0]}<small>${d[2]}</small></span>`, onclick: () => { this.act.tool(kind, i); this.closePop() } }) : null))
    const flips = [[K.TWIN_NIB, K.SWITCH_TWIN, 'twin', 'Twin nib', 'Each drop lands twice, mirrored.'], [K.FOLD_BOARD, K.SWITCH_FOLD, 'fold', 'Fold board', 'Paper is laid folded in two.'], [K.D_TIDE, K.SWITCH_TIDE, 'tide', 'Tide gate', 'The bath turns as you work.']]
      .filter(f => this.sim.has(f[0])).map(([, sw, field, name, does]) => el('button', { 'aria-pressed': String(!!this.s[field]), html: `${icon.symmetry}<span>${name}: ${this.s[field] ? 'on' : 'off'}<small>${does}</small></span>`, onclick: () => { this.act.flip(sw, !this.s[field]); this.closePop() } }))
    const look = this.act.looking()
    this.popover('tools', this.hands, el('div', { class: 'columns' }, column('drop', 'Tap to', DROPS), column('drag', 'Drag to', DRAGS)), el('div', { class: 'more-tools' }, flips,
      el('button', { 'aria-pressed': String(look), html: `${icon.colour}<span>Watch the six qualities: ${look ? 'on' : 'off'}<small>Shown beside the bath while you work.</small></span>`, onclick: () => { this.act.look(); this.closePop() } }),
      el('button', { html: `${icon.skim}<span>Skim the bath<small>Clear the water and start again. Free.</small></span>`, onclick: () => { this.act.skim(); this.closePop() } })))
  }
  inkPop() {
    if (this.closePop() === 'inks') return
    const { s } = this, turn = el('button', { 'aria-pressed': String(!!s.rotate), html: `${icon.turns}<span>Take turns: ${s.rotate ? 'on' : 'off'}<small>The next drop uses the next pot.</small></span>`, onclick: () => { this.act.flip(K.SWITCH_ROTATE, !s.rotate); this.closePop() } })
    this.popover('inks', this.inkButton, el('div', { class: 'pots' }, this.inks.map((b, i) => { const c = b.cloneNode(true); c.onclick = () => { this.act.pot(i); this.closePop() }; return c })), turn, ...this.sets(() => this.closePop()))
  }
  /** Sets of inks that go together. One tap fills all six pots. */
  sets(done) {
    const { sim, s } = this, own = i => i === 1 || i === 2 || sim.has(i - 3)
    return palettes.map(([name, about], n) => {
      const list = []; for (let i = 0; i < 10 && list.length < 6; i++) { const ink = sim.wasm.game_palette_ink(n, i); if (own(ink)) list.push(ink) }
      return el('button', { class: 'set', 'aria-pressed': String(s.palette === n + 1), title: about, onclick: () => { this.act.palette(n + 1); done() } }, el('span', { class: 'chips' }, list.map(i => el('i', { style: '--c:' + this.swatch(i) }))), el('span', {}, name))
    })
  }
  closePop() { if (!this.pop) return false; const { node, kind, button } = this.pop, inside = node.contains(document.activeElement); node.remove(); button.setAttribute('aria-expanded', 'false'); this.pop = null; if (inside) $('view').focus(); return kind }
    owns(kind, i) { const a = kind === 'drop' ? [0, K.BRUSH, K.TULIP, K.GALL, K.RINGS] : [0, K.COMB, K.RAKE, K.FINE_COMB, K.EDDY_STICK, K.STYLUS]; return i === 0 || this.sim.has(a[i]) }

  // ---- Ten times a second
  update() {
    const { s, sim } = this, set = (k, v, f) => { if (this.shown[k] !== v) { this.shown[k] = v; f(v) } }
    set('coins', money(s.coins), v => say($('coins'), v)); set('rate', s.income > 0.05 ? `+${rate(s.income)} a second` : '', v => say($('rate'), v))
    const open = sim.call('game_open'), done = sim.call('game_open_done')
    set('season', `${s.season}/${done}/${open}/${s.mode}/${s.city}/${s.woken}`, () => {
      say($('season-name'), s.mode === 1 ? 'The lagoon' : s.city ? `City ${s.city + 1}` : SEASONS[s.season]); say($('season-count'), s.mode === 1 ? `${s.woken}/12` : `${done}/${open}`)
      const bar = $('season-bar'); bar.setAttribute('aria-valuemax', open); bar.setAttribute('aria-valuenow', done); bar.firstChild.style.width = (s.mode === 1 ? s.woken / 12 : done / open) * 100 + '%'
    })
    const wants = new Set(); if (s.mode === 0) for (const id of s.asks) if (id < K.SPOTS) { wants.add(sim.call('game_wish', id, 0)); if (sim.has(K.SLATE)) wants.add(sim.call('game_wish', id, 1)) }
    const q = s.held ? s.held_q : s.now_q
    ;[...$('qualities').children].forEach((li, i) => {
      const v = s.count || s.held ? q[i] : 0
      set('q' + i, Math.round(v * 50), n => { li.querySelector('.bar i').style.transform = `scaleX(${n / 50})`; li.querySelector('.bar').setAttribute('aria-valuenow', n * 2) })
      set('w' + i, wants.has(i), w => li.classList.toggle('wanted', w))
    })
    this.dock(set); set('look', `${s.held && !s.boy_has}/${s.mode}/${this.act.looking()}`, () => { $('qualities').hidden = s.mode === 1 || s.mode === 2 || ((!s.held || s.boy_has) && !this.act.looking()) })
    const pat = s.mode === 0 && !s.held && s.count > 5 && sim.has(K.PATTERN_BOOK) ? sim.call('game_pattern') : 0
    set('pattern', pat, p => { $('pattern').hidden = !p; if (p) say($('pattern'), patterns[p - 1][0]) })
    this.market(set); this.ribbon(set); this.letter(set)
    if (this.live) this.live()
  }
  dock(set) {
    const { s } = this
    set('inks', Array.from(s.pots).join() + '/' + s.pot + '/' + s.rotate, () => this.inks.forEach((b, i) => {
      const ink = s.pots[i]; b.disabled = !ink; b.setAttribute('aria-pressed', String(i === s.pot)); b.setAttribute('aria-label', ink ? INK_NAMES[ink] : 'Empty pot'); b.title = ink ? INK_NAMES[ink] : ''
      if (ink) b.style.setProperty('--c', this.swatch(ink)); b.classList.toggle('metal', ink === 14 || ink === 15)
    }))
    const now = s.pots[s.pot]; set('ink-now', now, v => { this.inkButton.querySelector('.blot').style.setProperty('--c', this.swatch(v)); this.inkButton.setAttribute('aria-label', `Inks. Now ${INK_NAMES[v]}`) })
    set('tool', s.drop_tool * 10 + s.drag_tool, () => { this.hands.innerHTML = DROPS[s.drop_tool][1] + DRAGS[s.drag_tool][1] + '<span>Tools</span>'; this.hands.setAttribute('aria-label', `Tools. Tap: ${DROPS[s.drop_tool][0]}. Drag: ${DRAGS[s.drag_tool][0]}`) })
    set('can', [s.count > 0, s.past_count > 0, s.count >= 6 && s.still > 0.6, s.mode], () => 0)
    this.lift.disabled = !s.count; this.undo.disabled = !s.past_count
    set('ready', s.count >= 6 && s.mode === 0, v => this.lift.classList.toggle('ready', v))
    const held = !!s.held && !s.boy_has // The Paper Boy's own prints come and go without moving the furniture.
    set('dockmode', `${held}/${s.mode}`, () => {
      $('dock').hidden = held || s.mode === 1 || s.mode === 2; this.closePop(); this.bench.hidden = s.mode !== 0; if (held || s.mode) $('next').hidden = true; else this.shown.next = null; $('season').hidden = s.mode >= 2; $('purse').hidden = s.mode !== 0
      say(this.lift.lastChild, s.mode === 3 ? 'Send it' : 'Lift paper'); document.body.classList.toggle('held', held); document.body.classList.toggle('rowing', s.mode === 1); if (held) this.offers(); else $('asks').hidden = true
    })
  }

  // ---- The offers
  offers() {
    const { s, sim } = this, box = $('asks'), row = el('div', { class: 'row' }); let first = null
    Array.from(s.asks).forEach((id, i) => {
      if (id >= K.SPOTS) return
      const two = sim.has(K.SLATE), wish = n => { const w = sim.call('game_wish', id, n), v = Math.round(s.held_q[w] * 100); return el('span', { class: 'want', html: `${QUALITY[w][1]}<span>${QUALITY[w][0]}</span><span class="bar"><i style="width:${v}%"></i></span>`, 'aria-label': `Likes ${QUALITY[w][0].toLowerCase()}. This print has ${v} of 100.` }) }
      if (sim.call('game_holds_out', id)) { const [name, how] = manners[sim.wasm.game_manner(id) - 1]; row.append(el('button', { class: 'ask waits', 'aria-disabled': 'true', onclick: () => this.toast(places[id][0], 'Will wait for this: ' + how) }, el('kbd', {}, String(i + 1)), el('b', {}, places[id][0]), el('span', { class: 'gift' }, el('strong', {}, `Holding out: ${name.toLowerCase()}`), ' ' + how))); return }
      const pay = sim.call('game_offer', id), hung = s.places[id].hung, gift = sim.wasm.game_gift(id)
      const real = (hung ? Math.max(pay * 0.3, pay - s.places[id].pay) : pay) * (gift === K.GIFT_NAIL ? 1.5 : 1)
      const b = el('button', { class: 'ask', onclick: () => this.act.hang(i) }, el('kbd', {}, String(i + 1)), el('b', {}, places[id][0]), wish(0), two && wish(1), el('span', { class: 'gift' }, el('strong', {}, gifts[gift][0]), ' ' + gifts[gift][1]), el('span', { class: 'pay' }, coin(), money(real), hung ? el('small', {}, 'a change') : null))
      first ??= b; row.append(b)
    })
    row.dataset.n = row.children.length
    const also = el('div', { class: 'also' })
    if (sim.has(K.SECOND_BATH) && !s.held_craft.dips) {
      also.append(el('button', { onclick: () => this.act.dip() }, 'Dip it again'))
      const st = [K.STENCIL_BAND, K.STENCIL_ROUND, K.STENCIL_LATTICE].map((id, i) => sim.has(id) ? i + 1 : 0).filter(Boolean)
      if (st.length) { const names = ['no stencil', 'bands', 'medallion', 'lattice'], all = [0, ...st]; also.append(el('button', { onclick: () => { this.act.stencil(all[(all.indexOf(s.stencil) + 1) % all.length]); this.offers() } }, 'Stencil: ' + names[s.stencil])) }
    }
    also.append(el('button', { onclick: () => this.act.putBack() }, 'Put it back'))
    box.replaceChildren(row, also); box.hidden = false
    if (document.body.classList.contains('keys')) first?.focus()
  }

  // ---- The workbench
  shelf(drawer) {
    const { sim } = this, list = []
    for (let id = 0; id < K.UPGRADES; id++) { const v = sim.call('game_shelf', id); if (v && sim.wasm.game_drawer(id) === drawer) list.push({ id, can: v === 2, own: v >= 3, away: v === 4, group: sim.wasm.game_group(id), price: sim.call('game_price', id) }) }
    return list.sort((a, b) => a.own - b.own || a.price - b.price)
  }
  market(set) {
    if (this.s.mode || this.s.held) return
    const counts = [0, 0, 0, 0, 0, 0]; let next = null, soon = null
    for (let id = 0; id < K.UPGRADES; id++) {
      const v = this.sim.call('game_shelf', id); if (v !== 1 && v !== 2) continue
      if (this.sim.call('game_makes_way', id) < K.UPGRADES) continue // a swap is a choice, not a next step
      const d = this.sim.wasm.game_drawer(id), price = this.sim.call('game_price', id)
      if (v === 2) { counts[d]++; if (d !== 5 && (!next || price < next.price)) next = { id, price } } else if (d !== 5 && (!soon || price < soon.price)) soon = { id, price }
    }
    this.counts = counts; set('bench', counts.reduce((a, b) => a + b), v => { const c = this.bench.querySelector('.count'); c.hidden = !v; say(c, String(v)); this.bench.querySelector('.sr').textContent = v ? 'you can afford' : '' })
    const pick = next || soon; this.nextId = pick?.id ?? -1
    const b = $('next')
    set('next', pick ? `${pick.id}/${!!next}/${this.sim.s.own[pick.id]}` : '', () => {
      b.hidden = !pick || (!this.s.prints && !next && this.s.season < 2); if (!pick) return
      const [name, does] = upgrades[pick.id]
      b.replaceChildren(el('b', {}, name), el('small', {}, does), el('span', { class: 'cost' }, coin(), money(pick.price)), ...(next ? [] : [el('span', { class: 'fill', html: '<i></i>' })]))
      b.classList.toggle('can', !!next); b.setAttribute('aria-disabled', String(!next))
    })
    if (pick && !next) { const f = b.querySelector('.fill i'); if (f) f.style.transform = `scaleX(${Math.min(1, this.s.coins / pick.price)})` }
  }
  shop(drawer = this.drawer) {
    this.drawer = drawer
    const body = el('div')
    this.sheet('Workbench', body, { key: 'shop' })
    const draw = () => {
      const { s } = this, keep = document.activeElement?.dataset?.id, d = this.drawer
      const list = this.shelf(d), next = list.filter(i => !i.own), own = list.filter(i => i.own)
      const tabs = el('div', { class: 'tabs', role: 'tablist' }, DRAWERS.map(([name], i) => (i === 4 || i === 5) && s.season < 2 ? null : el('button', { role: 'tab', 'aria-selected': String(i === d), onclick: () => { this.drawer = i; draw() } }, name, this.counts?.[i] ? el('small', { class: 'count', 'aria-label': `${this.counts[i]} you can afford` }, String(this.counts[i])) : null)))
      const kids = [tabs]
      if (d === 5) kids.push(el('p', {}, el('b', {}, `Pigment: ${Math.floor(s.pigment)}. `), 'What the paper remembers after Carnival. Spend it how you like, and change your mind whenever you like.'), el('div', { class: 'buttons' }, el('button', { class: 'button plain', disabled: !Array.from(s.own).slice(106, 124).some(Boolean) && !Array.from(s.known).slice(106, 124).some(Boolean), onclick: () => { this.act.regather(); draw() } }, 'Gather it all up again')))
      if (d === 4) kids.push(...this.guilds(draw))
      if (d === 3) kids.push(el('p', {}, 'Arrangements with the city. Carnival washes these away; the rest of your workbench stays.'))
      const item = i => {
        const [name, does] = upgrades[i.id], n = s.own[i.id], ranked = i.id >= 124
        return el('button', { class: 'item' + (i.can ? ' can' : '') + (i.own ? ' own' : ''), 'aria-disabled': String(!i.can), onclick: () => { if (this.act.buy(i.id)) draw() } }, el('b', {}, name, ranked && n ? el('span', { class: 'rank' }, `${n} of 12`) : null), el('span', { class: 'does' }, does), i.own ? null : el('span', { class: 'cost' }, d === 5 ? el('span', { class: 'pigment-dot', 'aria-label': 'pigment' }) : coin(), money(i.price)))
      }
      const cards = list => el('div', { class: 'items' }, list.map(i => { const b = i.group && i.own ? choice(i) : item(i); b.dataset.id = i.id; return b }))
      // Paid for once, then changed for nothing: tap to use it or put it away.
      const choice = i => { const [name, does] = upgrades[i.id], out = i.away ? this.sim.call('game_makes_way', i.id) : 130; return el('button', { class: 'item either' + (i.away ? '' : ' on'), 'aria-pressed': String(!i.away), onclick: () => { this.act.swap(i.id, i.away); draw() } }, el('b', {}, name), el('span', { class: 'does' }, does, out < 130 ? el('em', {}, ` Puts away ${upgrades[out][0]}.`) : null), el('span', { class: 'cost' }, i.away ? 'Use' : 'In use')) }
      const loose = next.filter(i => !i.group), sets = [...new Set(list.map(i => i.group).filter(Boolean))].sort((a, b) => a - b)
      if (loose.length) kids.push(cards(loose))
      for (const g of sets) { const all = list.filter(i => i.group === g).sort((a, b) => a.id - b.id), room = this.sim.wasm.game_group_room(g), used = all.filter(i => i.own && !i.away).length; kids.push(el('section', { class: 'group' }, el('h3', {}, groups[g - 1][0], el('small', {}, `${used} of ${room} in use`)), el('p', {}, groups[g - 1][1] + ' Changing them is free.'), cards(all))) }
      if (!next.length && !sets.length && (d !== 4 || s.guild)) kids.push(el('p', {}, own.length ? 'Nothing new on this shelf until next season.' : 'Nothing on this shelf yet.'))
      if (d === 0) kids.push(...this.shelfOfInks(draw))
      const mine = own.filter(i => !i.group); if (mine.length) kids.push(el('h3', {}, 'Yours'), cards(mine))
      const top = $('sheet-body').scrollTop; body.replaceChildren(...kids); $('sheet-body').scrollTop = top
      if (keep) (body.querySelector(`[data-id="${keep}"]`) || body.querySelector('.item'))?.focus()
    }
    draw()
    let was = ''
    this.live = () => { const now = this.shelf(this.drawer).map(i => i.id + ':' + i.can + i.away).join(); if (now !== was) { if (was) draw(); was = now } }
  }
  shelfOfInks(redraw) {
    const { s } = this, own = INK_NAMES.map((_, i) => i).filter(i => i === 1 || i === 2 || (i > 2 && this.sim.has(i - 3)))
    const sets = [el('h3', {}, 'Sets that go together'), el('div', { class: 'sets' }, this.sets(redraw))]
    if (own.length <= 6) return own.length > 3 ? sets : []
    this.potPick ??= 0
    const pots = el('div', { class: 'tabs' }, Array.from(s.pots).map((ink, i) => el('button', { class: 'ink', 'aria-pressed': String(i === this.potPick), 'aria-label': `Pot ${i + 1}: ${INK_NAMES[ink]}`, html: `<i style="--c:${this.swatch(ink)}"></i>`, onclick: () => { this.potPick = i; redraw() } })))
    const shelf = el('div', { class: 'tabs' }, own.map(ink => el('button', { class: 'ink' + (ink === 14 || ink === 15 ? ' metal' : ''), title: INK_NAMES[ink], 'aria-label': `Fill it with ${INK_NAMES[ink]}`, html: `<i style="--c:${this.swatch(ink)}"></i>`, onclick: () => { this.act.fill(this.potPick, ink); redraw() } })))
    return [...sets, el('h3', {}, 'Your six pots'), pots, el('p', {}, 'Choose a pot, then the ink to fill it with.'), shelf]
  }
  guilds(redraw) {
    const { s } = this
    if (s.guild && !this.changing) return [el('p', {}, el('b', {}, GUILDS[s.guild][0] + '. '), GUILDS[s.guild][2]), el('div', { class: 'buttons' }, el('button', { class: 'button plain', onclick: () => { this.changing = true; redraw() } }, 'Change guild'), this.sim.has(K.D_GUEST) && el('button', { class: 'button plain', onclick: () => { const o = [1, 2, 3, 4].filter(g => g !== s.guild); this.act.guest(o[(o.indexOf(s.guest) + 1) % 3]); redraw() } }, 'Guest guild: ' + (s.guest ? GUILDS[s.guest][0] : 'none')))]
    return [el('p', {}, 'You can belong to one at a time. Leaving is free, and everything you spent there comes back.'), ...[1, 2, 3, 4].map(g => el('button', { class: 'choice', 'aria-pressed': String(g === s.guild), onclick: () => { this.changing = false; this.act.guild(g); redraw() } }, el('b', {}, GUILDS[g][0]), el('span', {}, GUILDS[g][1]), el('small', {}, GUILDS[g][2])))]
  }

  // ---- The ribbon: the one thing that matters now
  /** The letter stays pinned beside the bath, and ticks off what the bath already does. */
  letter(set) {
    const { s, sim } = this, at = what => sim.live('game_letter', what)
    set('letter', s.mode === 3 ? s.commission + 1 : 0, n => { $('letter').hidden = !n; if (n) $('letter').replaceChildren(el('b', {}, commissions[n - 1][0]), el('p', {}, commissions[n - 1][1]), el('ul')) }); if (s.mode !== 3) return
    const some = s.count > 0, lines = [], limit = (used, most, one, many) => most && lines.push([some && used <= most, `${used} of ${most} ${most === 1 ? one : many}`])
    limit(at(0), at(1), 'mark', 'marks'); limit(at(2), at(3), 'colour', 'colours'); if (at(7)) lines.push([some && !at(6), 'No combs or rakes'])
    const pat = at(5); if (pat) lines.push([at(4) === pat, `${patterns[pat - 1][0]}. ${patterns[pat - 1][3]}`])
    for (const w of [8, 10]) if (at(w + 1) > 0) { const v = some ? s.now_q[at(w)] : 0, want = at(w + 1); lines.push([v >= want, QUALITY[at(w)][0], Math.round(Math.min(1, v) * 50) / 50, want]) }
    set('lines', JSON.stringify(lines), () => $('letter').lastChild.replaceChildren(...lines.map(([ok, text, v, want]) => el('li', { class: ok ? 'met' : '' }, el('span', { class: 'sr' }, ok ? 'Done: ' : 'Not yet: '), text, want ? el('span', { class: 'bar' }, el('i', { style: `width:${v * 100}%` }), el('u', { style: `left:${want * 100}%` })) : null))))
  }
  ribbon(set) {
    const { s, sim } = this, r = $('ribbon'); let want = ''
    if (s.mode === 0 && (!s.held || s.boy_has)) {
      if (sim.call('game_carnival_ready')) want = s.season === 4 && !s.won ? 'Out to the lagoon' : 'Carnival tonight'
      else if (!s.debt_paid && s.coins >= sim.call('game_debt') && !s.won) want = `Pay the instalment: ${money(sim.call('game_debt'))}`
      else if (!s.debt_paid && s.won && s.coins >= sim.call('game_debt')) want = `Pay for Carnival: ${money(sim.call('game_debt'))}`
      else if (s.season >= 2 && !s.guild) want = 'Choose a guild'
    } else if (s.mode === 1 && s.woken === 12) want = 'Paper down'
    else if (s.mode === 3) want = 'Leave this letter for later'
    if (this.open) want = ''
    if (!want && !s.held && !this.open) this.lastNews = ''
    set('ribbon', want, v => { r.hidden = !v; say(r, v); const news = v.split(':')[0]; r.style.animation = 'none'; if (v && news !== this.lastNews) { this.lastNews = news; r.style.animation = 'none'; void r.offsetWidth; r.style.animation = ''; this.act.sound('ribbon') } })
    r.onclick = () => want.startsWith('Pay') ? this.act.debt() : want === 'Choose a guild' ? this.shop(4) : want === 'Carnival tonight' ? this.act.carnival() : want === 'Paper down' ? this.act.final() : want.startsWith('Leave') ? this.act.leave() : this.act.setOut()
  }

  // ---- Sheets
  sheet(title, body, { key = title, wide = false, onclose = null } = {}) {
    this.closePop(); if (!this.open) this.back = document.activeElement
    this.live = null; this.changing = false; this.open = key; this.onclose = onclose
    const sheet = $('sheet'), again = !sheet.hidden; sheet.classList.toggle('wide', wide); $('sheet-title').textContent = title; $('sheet-body').replaceChildren(body); $('sheet-body').scrollTop = 0; sheet.hidden = false
    if (!again) this.act.sound('open'); this.act.opened(key)
    const f = body.querySelector('button:not(:disabled), input, select, a'); (document.body.classList.contains('keys') && f ? f : $('sheet-close')).focus({ preventScroll: true })
  }
  close() {
    if (this.closePop()) return true
    if (!this.open) return false
    const done = this.onclose; this.open = null; this.live = null; this.onclose = null; $('sheet').hidden = true; this.act.sound('shut'); this.act.closed()
    const b = this.back; if (b && b.isConnected && b !== document.body && !b.closest('[hidden]')) b.focus({ preventScroll: true }); else $('view').focus({ preventScroll: true })
    done?.(); return true
  }
  ledger() {
    const { s, sim } = this, body = el('div'), lang = [10, 14, 18, 14]
    const draw = () => {
      const debt = sim.call('game_debt'), kids = []
      const hung = d => { const a = [0, 10, 24, 42, 56]; let n = 0; for (let i = a[d]; i < a[d + 1]; i++) n += s.places[i].hung; return n }
      kids.push(el('p', {}, s.won ? 'The debt is settled. Carnival still wants paying for, and now everyone knows what with.' : `The Harbour Office wants ${money(debt)} this season. Once it is paid and every open place is in colour, Carnival comes, the rain takes it all, and you begin again knowing more.`), !s.debt_paid && s.eased > 0 && el('p', {}, el('b', {}, 'The city is chipping in. '), 'Every wall is in colour, so each new print takes a little off what you owe.'))
      kids.push(el('div', { class: 'items' }, SEASONS.slice(1, (s.won ? 4 : s.season) + 1).map((n, d) => el('div', { class: 'item' }, el('b', {}, n), el('span', { class: 'does' }, `${hung(d)} of ${lang[d]} places in colour`))), el('div', { class: 'item' }, el('b', {}, s.debt_paid ? 'Instalment paid' : 'This season\'s instalment'), el('span', { class: 'does' }, s.debt_paid ? 'Stamped twice.' : `You have ${money(s.coins)} of ${money(debt)}`))))
      kids.push(el('div', { class: 'buttons' }, !s.debt_paid && el('button', { class: 'button', disabled: s.coins < debt, onclick: () => { this.act.debt(); draw() } }, `Pay ${money(debt)}`), !!sim.call('game_carnival_ready') && el('button', { class: 'button warn', onclick: () => { this.close(); s.season === 4 && !s.won ? this.act.setOut() : this.act.carnival() } }, s.season === 4 && !s.won ? 'Take the boat out' : 'Carnival tonight')))
      if (s.rule) kids.push(el('h3', {}, 'This year\'s banner'), el('p', {}, el('b', {}, rules[s.rule - 1][0] + '. '), rules[s.rule - 1][1]), s.rule_two && el('p', {}, el('b', {}, rules[s.rule_two - 1][0] + '. '), rules[s.rule_two - 1][1]))
      kids.push(el('h3', {}, 'What people like'), el('div', { class: 'items' }, QUALITY.map(([n, svg], i) => el('div', { class: 'item', style: 'grid-template-columns:34px 1fr' }, el('span', { class: 'ic', html: svg, style: 'grid-row:1/3' }), el('b', {}, n), el('span', { class: 'does', style: 'grid-column:2' }, ['Several inks, all with room to be seen.', 'Dark beside light.', 'Many edges. Combs make them.', 'One half answers the other.', 'The eddy stick, and water that turns.', 'Bare paper, with something beside it.'][i])))))
      body.replaceChildren(...kids.filter(Boolean))
    }
    draw(); this.sheet('The Harbour ledger', body)
  }
  menu() {
    const b = (t, f, c = '') => el('button', { class: 'button ' + c, onclick: f }, t), { s } = this
    this.sheet('Every Color Overboard', el('div', {}, el('div', { class: 'buttons', style: 'display:grid' }, b('Back to the water', () => this.close()), b('Pattern book', () => this.book(), 'plain'), b('Gallery', () => this.gallery(), 'plain'), s.won ? b('Letters', () => this.letters(), 'plain') : null, b('How to play', () => this.help(), 'plain'), b('Settings', () => this.act.settings(), 'plain'), b('Save and load', () => this.act.saves(), 'plain'), b('Credits', () => this.credits(), 'plain')),
      el('p', { class: 'links' }, el('a', { href: '../' }, 'About the game'), el('a', { href: 'https://buymeacoffee.com/nearbycoder', target: '_blank', rel: 'noopener' }, 'Buy me a coffee'), el('a', { href: 'https://github.com/nearbycoder/every-color-overboard', target: '_blank', rel: 'noopener' }, 'Source'))), { key: 'menu' })
  }
  book() {
    const { s } = this, n = patterns.filter((_, i) => s.book >> i & 1).length
    this.sheet('Pattern book', el('div', { class: 'book' }, el('p', {}, `${n} of 16 recognised. Fourteen of these are real, most of them ebru from Turkey. The last two only exist in Lacuna. They are all known by how they are made, so follow the hand and not the picture.`), patterns.map(([name, from, about, how], i) => { const got = s.book >> i & 1; return el('article', { class: got ? '' : 'unknown' }, el('b', {}, name), el('em', {}, from + (got ? ' · made' : '')), el('p', {}, about), el('p', { class: 'hint' }, how)) })))
  }
  gallery() {
    const { s, sim } = this, grid = el('div', { class: 'prints' }), list = []
    for (let i = K.GALLERY; i < K.GALLERY + 6; i++) if (s.sheets[i].used) list.push([i, 'Kept from Carnival'])
    for (let i = 0; i < K.SPOTS; i++) if (s.sheets[i].used) list.push([i, places[i][0]])
    for (const [i, where] of list) { const c = this.act.thumb(sim.sheet(i), s.sheets[i].count, 240, 160), sh = s.sheets[i]; grid.append(el('figure', {}, el('button', { title: 'Save as a picture', onclick: () => this.act.picture(i, where) }, c, el('figcaption', {}, el('b', {}, where), el('br'), `${['Neris', 'Pim', 'Sabela', 'Tov', 'Paper Boy'][sh.maker]}${sh.pattern ? ' · ' + patterns[sh.pattern - 1][0] : ''}`)))) }
    this.sheet('Gallery', el('div', {}, el('p', {}, list.length ? 'Every sheet here can be redrawn at any size. Choose one to save it as a large picture on your own device.' : 'Nothing hung yet. The first one is a tap away.'), s.won ? el('div', { class: 'buttons' }, el('button', { class: 'button', onclick: () => this.act.cityPicture() }, 'Save a postcard of the city')) : null, grid), { wide: true })
  }
  letters() {
    const { s } = this
    this.sheet('Letters', el('div', {}, el('p', {}, 'Each asks for one print with an awkward condition. Three seals for going well past what was asked.'), commissions.map(([name, text], i) => el('button', { class: 'choice', onclick: () => { this.close(); this.act.commission(i) } }, el('b', {}, name), el('span', {}, text), el('small', {}, s.medals[i] ? '●'.repeat(s.medals[i]) + '○'.repeat(3 - s.medals[i]) + ` ${s.medals[i]} of 3 seals` : 'Unanswered')))))
  }
  help() {
    const row = (...c) => el('tr', {}, c.map((t, i) => el(i ? 'td' : 'th', i ? {} : { scope: 'row' }, t)))
    this.sheet('How to play', el('div', {}, el('p', {}, 'Tap the water to drop ink. Drag through it to comb. Lift the paper, and hang the print where somebody wants it. Any print is worth something; people just want different things.'),
      ...(matchMedia('(pointer: coarse)').matches ? [[el('h3', {}, 'With a mouse or a finger'), el('p', {}, 'Tap to drop, hold to pour, drag to comb. Two fingers, or the right mouse button, comb straight from edge to edge.')], el('table', { class: 'keys-table' }, el('thead', {}, el('tr', {}, el('th', {}, ''), el('th', {}, 'Keyboard'), el('th', {}, 'Gamepad'))), el('tbody', {}, row('Move the tool', 'Arrows or WASD', 'Left stick'), row('Drop ink', 'Space (hold to pour)', 'A (hold to pour)'), row('Comb edge to edge', 'X, the way you last moved', 'X'), row('Comb by hand', 'Shift + arrows', 'Right trigger + stick'), row('Change ink', '1 to 6', 'LB and RB'), row('Change comb', 'E', 'D-pad up, down'), row('Change dropper', 'Q', 'D-pad left, right'), row('Tools and the fold board', 'T', 'Left trigger'), row('Inks and sets', 'I', 'Right stick press'), row('Undo', 'Z', 'B'), row('Lift the paper', 'Enter', 'Y'), row('Shop', 'B', 'View'), row('The red ribbon', 'R', 'Left stick press'), row('Menu, or back', 'Escape', 'Menu, or B')))] : [el('table', { class: 'keys-table' }, el('thead', {}, el('tr', {}, el('th', {}, ''), el('th', {}, 'Keyboard'), el('th', {}, 'Gamepad'))), el('tbody', {}, row('Move the tool', 'Arrows or WASD', 'Left stick'), row('Drop ink', 'Space (hold to pour)', 'A (hold to pour)'), row('Comb edge to edge', 'X, the way you last moved', 'X'), row('Comb by hand', 'Shift + arrows', 'Right trigger + stick'), row('Change ink', '1 to 6', 'LB and RB'), row('Change comb', 'E', 'D-pad up, down'), row('Change dropper', 'Q', 'D-pad left, right'), row('Tools and the fold board', 'T', 'Left trigger'), row('Inks and sets', 'I', 'Right stick press'), row('Undo', 'Z', 'B'), row('Lift the paper', 'Enter', 'Y'), row('Shop', 'B', 'View'), row('The red ribbon', 'R', 'Left stick press'), row('Menu, or back', 'Escape', 'Menu, or B'))), [el('h3', {}, 'With a mouse or a finger'), el('p', {}, 'Tap to drop, hold to pour, drag to comb. Two fingers, or the right mouse button, comb straight from edge to edge.')]]).flat()))
  }
  credits() {
    this.sheet('Credits', el('div', {}, el('p', {}, 'A game by nearbycoder. Free, with the source open to anyone.'), el('h3', {}, 'How it was made'), el('p', {}, 'The code, writing, 3D models and shaders were made with Claude Code (Claude Opus 5.6). The game runs on a simulation written in Blood and drawn with three.js. Concept art was made with OpenAI ImageGen. Music, voices and most sounds were made with OpenAI Sound. The voices are synthetic; no real person was imitated. The dulcimer notes are synthesised as you play.'), el('h3', {}, 'The real art'), el('p', {}, 'Ebru is the Turkish art of marbling on thickened water, listed by UNESCO as intangible heritage in 2014. Suminagashi, floating ink, has been practised in Japan since at least the twelfth century. Hatip Mehmed Efendi and Necmeddin Okyay were real masters whose work is still taught. If this made you curious, find a class near you. The real thing smells of ox gall and is better.'), el('h3', {}, 'With thanks to'), el('p', {}, 'three.js (MIT), meshoptimizer (MIT), Young Serif and Alegreya Sans (SIL Open Font Licence).'), el('p', {}, el('a', { href: 'https://buymeacoffee.com/nearbycoder', target: '_blank', rel: 'noopener' }, 'Buy me a coffee'), ' if you had a good time.')))
  }

  // ---- Passing remarks
  say(who, text, seconds) { const n = $('say'); n.firstChild.textContent = who; n.lastChild.textContent = text; n.hidden = false; n.style.animation = 'none'; void n.offsetWidth; n.style.animation = ''; clearTimeout(this.sayT); this.sayT = setTimeout(() => { n.hidden = true }, seconds * 1000) }
  /** Small news, for things that happen by themselves. */
  note(title, text) { const n = el('div', {}, title, el('b', {}, text)), box = $('notes'); box.append(n); while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => n.remove(), 3600) }
  toast(title, text = '') { const same = [...$('toasts').children].find(n => n.firstChild.textContent === title); if (same) same.remove(); const t = el('div', { class: 'toast' }, el('b', {}, title), text); $('toasts').append(t); if ($('toasts').children.length > 2) $('toasts').firstChild.remove(); setTimeout(() => t.remove(), 3800) }
  float(x, y, text) { if ($('floats').children.length > 14) return; const near = [...$('floats').children].filter(n => Math.hypot(n.x - x, n.y - y) < 44).length; if (near) { x += 34 * Math.cos(near * 2.4) * Math.min(2, near ** 0.5); y += 24 * Math.sin(near * 2.4) * Math.min(2, near ** 0.5) } const f = el('span', { style: `transform:translate(${x}px,${y}px);left:0` }, text); f.x = x; f.y = y; f.style.left = x + 'px'; f.style.top = y + 'px'; f.style.transform = ''; $('floats').append(f); setTimeout(() => f.remove(), 1300) }
  hint(text) { const h = $('hint'); h.hidden = !text; say(h, text || '') }
}
