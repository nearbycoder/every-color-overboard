// Four ways to play, one set of intentions. Whatever moved last is in charge.
import * as THREE from '../vendor/three.js'
import { K } from './layout.js'
import { Tray, TRAY } from './world/tray.js'
import { LAGOON } from './world/acts.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export class Input {
  constructor(game) {
    this.game = game; this.canvas = game.canvas; this.kind = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse'; this.keys = new Set(); this.pointers = new Map()
    this.cur = { x: 0.75, y: 0.5, down: false, dragging: false, turn: 0, dx: 1, dy: 0, inside: true }
    this.ray = new THREE.Raycaster(); this.boat = null; this.pad = null; this.was = []; this.repeat = 0
    const c = this.canvas; c.addEventListener('pointerdown', e => this.down(e)); addEventListener('pointermove', e => this.move(e)); addEventListener('pointerup', e => this.up(e)); addEventListener('pointercancel', e => this.up(e, true))
    c.addEventListener('contextmenu', e => e.preventDefault()); c.addEventListener('wheel', e => { if (!this.game.ui.open) this.game.act.nextPot(e.deltaY > 0 ? 1 : 5) }, { passive: true })
    // A click on a tool should not take the keyboard away from the water.
    document.getElementById('hud').addEventListener('click', e => { if (e.detail) queueMicrotask(() => { if (!this.game.ui.open && !this.game.ui.pop) c.focus({ preventScroll: true }) }) })
    addEventListener('keydown', e => this.key(e)); addEventListener('keyup', e => this.keyup(e)); addEventListener('blur', () => this.letGo())
    addEventListener('gamepaddisconnected', () => { this.letGo(); if (this.kind === 'pad') this.game.padLost() })
  }
  use(kind) { if (this.kind === kind) return; this.kind = kind; document.body.classList.toggle('keys', kind === 'keys' || kind === 'pad'); document.body.dataset.input = kind; this.game.hintKey = '' }
  letGo() { this.keys.clear(); this.pointers.clear(); if (this.cur.down) this.release(); this.boat = null; this.combing = null }

  // ---- Pointer
  point(e) {
    const { stage, sim } = this.game, lagoon = sim.s.mode === 1
    stage.camera.updateMatrixWorld(); this.ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), stage.camera)
    const hit = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), lagoon ? 0 : -TRAY.y), new THREE.Vector3()); if (!hit) return null
    return lagoon ? LAGOON.bath(hit) : Tray.bath(hit)
  }
  down(e) {
    this.use(e.pointerType === 'mouse' ? 'mouse' : 'touch'); this.canvas.focus({ preventScroll: true }); this.game.gesture()
    if (this.game.interrupt()) return
    const p = this.point(e); if (!p) return; this.pointers.set(e.pointerId, p); try { this.canvas.setPointerCapture(e.pointerId) } catch { /* the pointer has already gone */ }
    if (this.game.sim.s.mode === 1) { this.boat = p; return }
    const [x, y] = p, out = x < -0.06 || x > 1.56 || y < -0.08 || y > 1.08
    if (e.button === 2 || this.pointers.size === 2) { if (this.cur.down) { this.game.sim.call('game_undo'); this.release(true) } this.combing = [...this.pointers.values()][0]; return }
    if (out || e.button > 0) return this.game.pick(e)
    if (this.cur.pouring) { this.cur.pouring = false; this.release(); return }
    this.cur.x = clamp(x, 0, 1.5); this.cur.y = clamp(y, 0, 1); this.start = performance.now(); this.moved = 0; this.cur.down = true; this.game.press(this.cur.x, this.cur.y)
  }
  move(e) {
    if (this.kind === 'pad' || this.kind === 'keys') { if (Math.abs(e.movementX) + Math.abs(e.movementY) < 3) return; this.use(e.pointerType === 'mouse' ? 'mouse' : 'touch') }
    if (e.pointerType === 'mouse') this.canvas.classList.toggle('loose', this.game.sim.s.held > 0 || this.game.sim.s.mode === 1 || !!this.game.ui.open)
    for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const p = this.point(q); if (!p) return; const c = this.cur, [x, y] = [clamp(p[0], -0.04, 1.54), clamp(p[1], -0.04, 1.04)], dx = x - c.x, dy = y - c.y, n = Math.hypot(dx, dy)
      if (this.boat && this.pointers.has(e.pointerId)) { this.boat = p; return }
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p)
      if (n > 0.004) { c.dx += (dx / n - c.dx) * 0.3; c.dy += (dy / n - c.dy) * 0.3; if (c.down || this.combing) c.turn = Math.atan2(c.dy, c.dx) }
      if (e.pointerType === 'mouse' || c.down) { c.x = x; c.y = y }
      if (c.down && !c.pouring) { this.moved += n; if (this.moved > 0.022) c.dragging = true; this.game.drag(x, y) }
    }
    c_inside(this.cur)
  }
  up(e, cancelled = false) {
    const p = this.pointers.get(e.pointerId); this.pointers.delete(e.pointerId); if (this.boat) { if (!this.pointers.size) this.boat = null; return }
    if (this.combing) { const q = this.point(e) || p || this.combing, dx = q[0] - this.combing[0], dy = q[1] - this.combing[1]; if (this.pointers.size === 0 || this.kind === 'mouse') { if (!cancelled && Math.hypot(dx, dy) > 0.04) this.game.sweep(clamp((q[0] + this.combing[0]) / 2, 0.02, 1.48), clamp((q[1] + this.combing[1]) / 2, 0.02, 0.98), dx, dy); this.combing = null } return }
    if (!this.cur.down) return
    if (this.game.settings.latch && !this.cur.dragging && performance.now() - this.start < 260) { this.cur.pouring = true; return }
    this.release()
  }
  release(quiet = false) { this.cur.down = this.cur.dragging = this.cur.pouring = false; if (!quiet) this.game.release() }

  // ---- Keyboard
  key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const { game } = this, { ui } = game, k = e.key, on = document.activeElement, typing = on?.matches?.('textarea, select, input:not([type=range]):not([type=checkbox])')
    if (typing && k !== 'Escape') return
    if (/^(Arrow|Enter|Escape| |Tab|[a-z0-9]$)/i.test(k)) this.use('keys')
    game.gesture()
    if (k === 'Escape') { e.preventDefault(); if (e.repeat) return; if (!game.back()) ui.menu(); return }
    const play = !ui.open && !game.sim.s.held && (on === this.canvas || on === document.body || !on)
    if (/^Arrow/.test(k) && !play) { if (on?.type === 'range' && /Left|Right/.test(k)) return; e.preventDefault(); this.focus({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k]); return }
    if (!play) { if (game.sim.s.held && !ui.open && /^[1-4]$/.test(k)) game.act.hang(+k - 1); if (game.sim.s.held && k.toLowerCase() === 'z') game.act.putBack(); return }
    if (/^(Arrow|w$|a$|s$|d$)/i.test(k)) { e.preventDefault(); if (!game.travelling) this.keys.add(k.length === 1 ? { w: 'ArrowUp', a: 'ArrowLeft', s: 'ArrowDown', d: 'ArrowRight' }[k.toLowerCase()] : k); else game.interrupt(); return }
    if (e.repeat) { if (k === ' ') e.preventDefault(); return }
    if (game.interrupt()) { e.preventDefault(); return }
    this.command({ ' ': 'drop', Enter: 'lift', x: 'comb', z: 'undo', e: 'dragtool', q: 'droptool', b: 'shop', r: 'ribbon', l: 'ledger', t: 'tools', i: 'inks' }[k.length === 1 ? k.toLowerCase() : k] || (/^[1-6]$/.test(k) ? 'pot' + (+k - 1) : k === 'Shift' ? 'hold' : ''), e)
  }
  keyup(e) {
    const k = e.key; this.keys.delete(k.length === 1 ? { w: 'ArrowUp', a: 'ArrowLeft', s: 'ArrowDown', d: 'ArrowRight' }[k.toLowerCase()] : k)
    if (k === ' ' && this.cur.down && !this.stroke) this.release(); if (k === 'Shift') this.endStroke()
  }
  command(what, e) {
    const { game } = this, c = this.cur; if (!what) return; e?.preventDefault?.()
    if (game.sim.s.mode === 1) { if (what === 'ribbon' || what === 'lift') document.getElementById('ribbon').click(); return }
    if (what === 'drop') { if (c.pouring) { this.release(); return } this.start = performance.now(); c.down = true; game.press(c.x, c.y); if (game.settings.latch) c.pouring = true } else if (what === 'comb') { const [dx, dy] = Math.abs(c.dx) > Math.abs(c.dy) * 2.2 ? [Math.sign(c.dx), 0] : Math.abs(c.dy) > Math.abs(c.dx) * 2.2 ? [0, Math.sign(c.dy)] : [c.dx, c.dy]; game.sweep(clamp(c.x, 0.02, 1.48), clamp(c.y, 0.02, 0.98), dx, dy) } else if (what === 'hold') { if (!this.stroke) { this.stroke = true; c.down = c.dragging = true; game.sim.live('game_begin', c.x, c.y); game.act.sound('touch') } } else if (what === 'tools') game.ui.tools(); else if (what === 'inks') game.ui.inkPop(); else if (what === 'lift') game.act.lift(); else if (what === 'undo') game.act.undo(); else if (what.startsWith('pot')) game.act.pot(+what[3]); else if (what === 'dragtool') game.act.cycle('drag', 1); else if (what === 'droptool') game.act.cycle('drop', 1); else if (what === 'shop') game.ui.shop(); else if (what === 'ledger') game.ui.ledger(); else if (what === 'turns') game.act.flip(K.SWITCH_ROTATE, !game.sim.s.rotate); else if (what === 'ribbon') { const r = document.getElementById('ribbon'); if (!r.hidden) r.click() }
  }
  endStroke() { if (this.stroke) { this.stroke = false; this.release() } }
  /** Move the focus to whatever lies that way. */
  focus([dx, dy]) {
    const { ui } = this.game, root = ui.open ? document.getElementById('sheet') : ui.pop ? ui.pop.node : document.getElementById('hud'), all = [...root.querySelectorAll('button:not(:disabled), a[href], input, select, textarea, [tabindex="0"]')].filter(n => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden'), on = document.activeElement
    if (!all.length) return; if (!all.includes(on)) { all[0].focus(); return }
    const a = on.getBoundingClientRect(), A = [(a.left + a.right) / 2, (a.top + a.bottom) / 2]; let best = null, least = 1e9
    for (const n of all) { if (n === on) continue; const b = n.getBoundingClientRect(), gapX = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : Math.max(0, b.left - a.right, a.left - b.right), gapY = dy ? (dy > 0 ? b.top - a.bottom : a.top - b.bottom) : Math.max(0, b.top - a.bottom, a.top - b.bottom); if ((dx ? gapX : gapY) < -6) continue; const v = dx ? Math.max(0, gapX) + gapY * 4 + Math.abs((b.top + b.bottom) / 2 - A[1]) * 0.3 : Math.max(0, gapY) + gapX * 4 + Math.abs((b.left + b.right) / 2 - A[0]) * 0.3; if (v < least) { least = v; best = n } }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }) }
  }

  // ---- Gamepad, and everything that is held
  update(dt) {
    const { game } = this, c = this.cur; let vx = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0), vy = (this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('ArrowDown') ? 1 : 0)
    const pads = navigator.getGamepads?.() || [], pad = [...pads].find(p => p?.connected && p.mapping === 'standard') || [...pads].find(p => p?.connected)
    if (pad) {
      const now = pad.buttons.map(b => b.pressed || b.value > 0.5), hit = i => now[i] && !this.was[i], let_ = i => !now[i] && this.was[i], ax = Math.abs(pad.axes[0]) > 0.18 ? pad.axes[0] : 0, ay = Math.abs(pad.axes[1]) > 0.18 ? pad.axes[1] : 0
      if (now.some(Boolean) || ax || ay) { this.use('pad'); game.gesture() }
      const play = !game.ui.open && !game.ui.pop && !game.sim.s.held
      if (this.kind === 'pad') {
        if (play && (now.some((b, i) => hit(i))) && game.interrupt()) { /* any button brings the camera home */ } else if (play) {
          vx = ax; vy = -ay; if (hit(0)) this.command('drop'); if (let_(0) && c.down && !this.stroke && !c.pouring) this.release(); if (hit(2)) this.command('comb'); if (hit(3)) this.command('lift'); if (hit(1)) this.command('undo'); if (hit(4)) game.act.nextPot(5); if (hit(5)) game.act.nextPot(1); if (hit(7)) this.command('hold'); if (let_(7)) this.endStroke(); if (hit(6)) this.command('tools')
          if (hit(12)) game.act.cycle('drag', -1); if (hit(13)) game.act.cycle('drag', 1); if (hit(14)) game.act.cycle('drop', -1); if (hit(15)) game.act.cycle('drop', 1); if (hit(8)) game.ui.shop(); if (hit(9)) game.ui.menu(); if (hit(10)) this.command('ribbon'); if (hit(11)) this.command('inks')
        } else {
          const dir = now[12] ? [0, -1] : now[13] ? [0, 1] : now[14] ? [-1, 0] : now[15] ? [1, 0] : Math.abs(ax) > 0.5 && Math.abs(ax) > Math.abs(ay) ? [Math.sign(ax), 0] : Math.abs(ay) > 0.5 ? [0, Math.sign(ay)] : null
          if (dir) { this.repeat -= dt; if (this.repeat <= 0) { const on = document.activeElement; if (on?.type === 'range' && dir[0]) { on.value = +on.value + dir[0] * (+on.step || 5); on.dispatchEvent(new Event('input', { bubbles: true })) } else if (on?.tagName === 'SELECT' && dir[0]) { on.selectedIndex = clamp(on.selectedIndex + dir[0], 0, on.options.length - 1); on.dispatchEvent(new Event('change', { bubbles: true })) } else this.focus(dir); this.repeat = this.first ? 0.13 : 0.34; this.first = true } } else { this.repeat = 0; this.first = false }
          if (hit(0)) { const on = document.activeElement; if (on && on !== document.body && on !== this.canvas) on.click(); else this.focus([0, 1]) } if (hit(1)) game.back(); if (hit(9)) { if (game.ui.open) game.ui.close(); else game.ui.menu() } if (game.ui.open === 'shop' && (hit(4) || hit(5))) { const t = [...document.querySelectorAll('#sheet [role=tab]')], i = t.findIndex(n => n.getAttribute('aria-selected') === 'true'); t[(i + (hit(5) ? 1 : t.length - 1)) % t.length].click() } if (hit(8) && game.ui.open === 'shop') game.ui.close()
        }
      }
      this.was = now
    } else this.was = []
    if (game.sim.s.mode === 1) { const b = game.sim.s; this.row = this.boat || (vx || vy ? [b.boat_x + vx * 0.4, b.boat_y + vy * 0.4] : null); return }
    const n = Math.hypot(vx, vy); if (!n || game.travelling) { this.speed = 0; return }
    this.speed = Math.min(1, (this.speed || 0.25) + dt * 3.2); const v = (this.stroke ? 0.8 : 0.95) * this.speed * dt / Math.max(1, n)
    c.x = clamp(c.x + vx * v, 0.01, 1.49); c.y = clamp(c.y + vy * v, 0.01, 0.99); c.dx = vx / n; c.dy = vy / n; c.turn = Math.atan2(c.dy, c.dx); if (c.down) { if (!this.stroke && !c.pouring && this.kind !== 'touch') c.dragging = true; game.drag(c.x, c.y) }
  }
}
const c_inside = c => { c.inside = c.x >= 0 && c.x <= 1.5 && c.y >= 0 && c.y <= 1 }
