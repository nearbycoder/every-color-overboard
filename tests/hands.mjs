// The whole story in a real browser, one way of playing at a time, using only
// what that way of playing has: a mouse, a finger, a keyboard or a gamepad.
//   node tests/hands.mjs mouse|touch|keys|pad [url] [--from save.json]
// The page's clock runs fast so that an evening takes a few minutes. Every
// input is a real browser event, except the gamepad, which is a stand-in for
// navigator.getGamepads, since a test browser has no hardware to plug in.
import { chromium } from 'playwright'
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'
const [how = 'mouse', url = 'http://127.0.0.1:48731/every-color-overboard/play/'] = process.argv.slice(2).filter(a => !a.startsWith('--') && !a.endsWith('.json'))
const from = process.argv[process.argv.indexOf('--from') + 1], out = process.env.OUT || '.work/hands'; mkdirSync(out, { recursive: true })
const SPEED = +(process.env.SPEED || 8), touch = how === 'touch'
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const c = await b.newContext(touch ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1100, height: 700 } })
const p = await c.newPage(), errors = [], log = []
p.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)) }); p.on('pageerror', e => errors.push(e.stack.slice(0, 500)))
await p.addInitScript(({ pad, save, TIER }) => {
  localStorage.setItem('every-color-overboard-settings', JSON.stringify({ tier: TIER, mute: true, music: 0, effects: 0, voice: 0 }))
  if (save && !sessionStorage.once) { sessionStorage.once = 1; localStorage.setItem('every-color-overboard', save) }
  if (pad) { window.pad = { connected: true, mapping: 'standard', id: 'stand-in', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.pad] }
}, { pad: how === 'pad', save: process.argv.includes('--from') ? readFileSync(from, 'utf8') : '', TIER: process.env.TIER || 'low' })
await p.goto(url); await p.waitForFunction(() => window.game?.acts?.ready && !document.getElementById('curtain'), null, { timeout: 40000 })
await p.evaluate(speed => {
  const g = window.game; g.manual = true; window.speed = speed; let n = 0
  const beat = () => { const small = (g.s.held && !g.s.boy_has) || g.ui.open || g.ui.pop || g.input.keys.size || g.s.mode === 1 || (window.pad && (window.pad.axes[0] || window.pad.axes[1])); for (let i = 0; i < (small ? Math.min(3, window.speed) : window.speed); i++) g.step(1 / 30); if (n++ % (window.speed > 2 ? 12 : 1) === 0) g.stage.render(); requestAnimationFrame(beat) }; beat()
  window.frames_ = k => new Promise(r => { const f = () => k-- > 0 ? requestAnimationFrame(f) : r(); f() })
}, SPEED)
const eye = f => p.evaluate(f), rest = k => p.evaluate(k => window.frames_(k), k), at = (x, y) => p.evaluate(async ([x, y]) => { const { Tray } = await import(new URL('js/world/tray.js', location.href).href); return window.game.screen(Tray.world(x, y, 0)) }, [x, y])
const cdp = touch ? await c.newCDPSession(p) : null, finger = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
let k = 9; const r = () => (k = k * 48271 % 2147483647) / 2147483647
const press = (i, frames = 1) => p.evaluate(async ([i, n]) => { const b = window.pad.buttons[i], fast = window.speed; window.speed = 2; b.pressed = true; b.value = 1; await window.frames_(n + 1); b.pressed = false; b.value = 0; await window.frames_(2); window.speed = fast }, [i, frames])
const stick = (x, y, frames) => p.evaluate(async ([x, y, n]) => { window.pad.axes[0] = x; window.pad.axes[1] = y; await window.frames_(n); window.pad.axes[0] = window.pad.axes[1] = 0; await window.frames_(1) }, [x, y, frames])
const spot = f => p.evaluate(sel => { const n = [...document.querySelectorAll(sel)].find(n => n.getClientRects().length); if (!n) return null; const a = n.getBoundingClientRect(), o = document.activeElement, q = o.getBoundingClientRect(); return { on: n === o, dx: (a.left + a.right - q.left - q.right) / 2, dy: (a.top + a.bottom - q.top - q.bottom) / 2, gx: Math.max(0, a.left - q.right, q.left - a.right), gy: Math.max(0, a.top - q.bottom, q.top - a.bottom), out: o === document.body || o.id === 'view' } }, f)

/** Work a button on the page, by whatever this pair of hands has. */
async function use(sel) {
  if (how === 'mouse') { await p.locator(sel).filter({ visible: true }).first().click({ timeout: 5000 }); return true }
  if (touch) { await p.locator(sel).filter({ visible: true }).first().tap({ timeout: 5000 }); return true }
  for (let i = 0; i < 150; i++) {
    const s = await spot(sel); if (!s) return false
    if (s.on) { how === 'keys' ? await p.keyboard.press('Enter') : await press(0); await rest(1); return true }
    if (how === 'keys') await p.keyboard.press('Tab')
    else if (s.out && !(await eye(() => !!(window.game.ui.open || window.game.ui.pop || window.game.s.held)))) throw new Error('A gamepad cannot reach ' + sel)
    else { const down = s.gy > 0 || s.gx === 0, wander = i % 11 > 8; await press((down !== wander) ? (s.dy > 0 ? 13 : 12) : (s.dx > 0 ? 15 : 14)) }
  }
  throw new Error(`${how} never reached ${sel}: on ${await eye(() => document.activeElement.outerHTML.slice(0, 140))}`)
}
const back = () => how === 'keys' ? p.keyboard.press('Escape') : how === 'pad' ? press(1) : use('#sheet-close')

async function drop() {
  if (how === 'mouse') { const [x, y] = await at(0.12 + 1.26 * r(), 0.12 + 0.76 * r()); await p.mouse.click(x, y) } else if (touch) { const [x, y] = await at(0.12 + 1.26 * r(), 0.12 + 0.76 * r()); await p.touchscreen.tap(x, y) } else if (how === 'keys') { const d = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'][r() * 4 | 0]; await p.keyboard.down(d); await rest(4 + r() * 4 | 0); await p.keyboard.up(d); await p.keyboard.press(' ') } else { const a = r() * 6.28; await stick(Math.cos(a), Math.sin(a), 4 + r() * 4 | 0); await press(0) }
  await rest(1)
}
async function stroke() {
  const across = (stroke.n = !stroke.n), q = 0.25 + 0.5 * r(), A = await at(...(across ? [0.08, q] : [q * 1.5, 0.1])), B = await at(...(across ? [1.42, q] : [q * 1.5, 0.9]))
  if (how === 'mouse') { await p.mouse.move(...A); await p.mouse.down(); await p.mouse.move(...B, { steps: 8 }); await p.mouse.up() } else if (touch) { await finger('touchStart', [A]); for (let i = 1; i <= 8; i++) await finger('touchMove', [[A[0] + (B[0] - A[0]) * i / 8, A[1] + (B[1] - A[1]) * i / 8]]); await finger('touchEnd', []) } else if (how === 'keys') { const d = across ? 'ArrowRight' : 'ArrowUp'; await p.keyboard.down(d); await rest(3); await p.keyboard.up(d); await p.keyboard.press('x') } else { await stick(across ? 1 : 0, across ? 0 : -1, 3); await press(2) }
  await rest(5)
}
/** Take up a tool by its place in the list. */
async function tool(kind, i) {
  const now = () => p.evaluate(k => window.game.s[k + '_tool'], kind)
  if (await now() === i) return
  if (how === 'keys' || how === 'pad') { for (let n = 0; n < 7 && await now() !== i; n++) { how === 'keys' ? await p.keyboard.press(kind === 'drop' ? 'q' : 'e') : await press(kind === 'drop' ? 15 : 13); await rest(1) } } else { await use('#hands'); const name = await p.evaluate(async ([k, i]) => { const m = await import(new URL('js/icons.js', location.href).href); return (k === 'drop' ? m.DROPS : m.DRAGS)[i][0] }, [kind, i]); await use(`.pop.tools .column:nth-child(${kind === 'drop' ? 1 : 2}) button:has-text("${name}")`) }
  if (await now() !== i) throw new Error(`could not take up ${kind} ${i}`)
}
async function fold(on) {
  if (await eye(() => window.game.s.fold) === on) return
  how === 'pad' ? await press(6) : how === 'keys' ? await p.keyboard.press('t') : await use('#hands'); await p.evaluate(() => [...document.querySelectorAll('.pop button')].find(b => /Fold board/.test(b.textContent))?.setAttribute('data-t', 'fold')); await use('.pop [data-t=fold]')
}
let guilds = 0
async function shop() {
  const has = await eye(() => { const g = window.game; return !g.ui.open && !g.s.held && g.s.mode === 0 && !g.show && !document.getElementById('bench').querySelector('.count').hidden || g.s.season >= 2 && !g.s.guild }); if (!has) return
  if (await eye(() => window.game.travelling)) return
  how === 'keys' ? await p.keyboard.press('b') : how === 'pad' ? await press(8) : await use('#bench'); await rest(1)
  const tabs = await eye(() => [...document.querySelectorAll('#sheet [role=tab]')].map((t, i) => [i, !!t.querySelector('.count')]))
  for (const [i, can] of tabs) {
    const guild = i === 4 && await eye(() => window.game.s.season >= 2 && !window.game.s.guild)
    if (!can && !guild) continue
    await use(`#sheet [role=tab]:nth-child(${i + 1})`); await rest(1)
    if (guild) { await use(`#sheet .choice:nth-of-type(${1 + guilds++ % 4})`); await rest(1) }
    for (let n = 0; n < 9; n++) { const id = await eye(() => { const g = window.game, n = [...document.querySelectorAll('#sheet .item.can')].filter(b => g.sim.call('game_makes_way', +b.dataset.id) >= 130 || g.s.known[+b.dataset.id] === 0 && b.dataset.id < 74)[0]; return n?.dataset.id }); if (id === undefined) break; const debt = await eye(() => { const g = window.game; return !g.s.debt_paid && g.sim.call('game_open_done') >= g.sim.call('game_open') * 0.85 && g.s.coins > g.sim.call('game_debt') * 0.3 }); if (debt && i !== 5) break; await use(`#sheet [data-id="${id}"]`); await rest(1) }
  }
  await back(); await rest(1)
  if (await eye(() => window.game.ui.open)) throw new Error('the shop would not close')
}
async function ribbon() {
  const text = await eye(() => { const n = document.getElementById('ribbon'); return n.hidden || window.game.travelling ? '' : n.textContent }); if (!text) return ''
  if (/guild/.test(text)) return ''
  how === 'keys' ? await p.keyboard.press('r') : how === 'pad' ? await press(10) : await use('#ribbon'); await rest(2); return text
}
async function print() {
  const plan = await eye(() => { const g = window.game, { s, sim } = g; let want = 0; for (const id of s.asks) if (id < 56 && sim.call('game_holds_out', id)) want = sim.wasm.game_manner(id); return { want, has: [0, 16, 23, 21, 26, 33, 29, 29, 22].map(i => i === 0 || !!s.own[i]), sten: [30, 31, 32].some(i => s.own[i]), comb: !!s.own[16] } })
  let want = plan.has[plan.want] && !(plan.want === 7 && !plan.sten) ? plan.want : 0
  await tool('drop', want === 2 ? 2 : want === 4 ? 4 : 0); await tool('drag', want === 3 ? 4 : want === 8 ? 5 : plan.comb ? 1 : 0); await fold(want === 5 ? 1 : 0)
  for (let i = 0; i < 9; i++) await drop(); for (let i = 0; i < 2; i++) await stroke(); if (want === 3 || want === 8) await stroke()
  for (let sheet = 0; sheet < 6; sheet++) {
    if (await eye(() => !window.game.s.count)) return
    await rest(3); how === 'keys' ? await p.keyboard.press('Enter') : how === 'pad' ? await press(3) : await use('#lift')
    await p.waitForFunction(() => window.game.s.held && window.game.acts.paper.state === 'held', null, { timeout: 9000 })
    if (want === 6 || want === 7) { await rest(2); if (want === 7) for (let i = 0; i < 4 && !(await eye(() => window.game.s.stencil)); i++) await use('.also button:has-text("Stencil")').catch(() => use('.also button:nth-child(2)')); await use('.also button:nth-child(1)'); want = 0; await rest(6); for (let i = 0; i < 4; i++) await drop(); await stroke(); continue }
    const i = await eye(() => { const g = window.game; return g.sim.call('game_best_ask') })
    if (how === 'keys') await p.keyboard.press(String(i + 1)); else { const n = await p.evaluate(i => [...window.game.s.asks].slice(0, i).filter(a => a < 56).length + 1, i); await use(`#asks .row > button:nth-child(${n})`) }
    await p.waitForFunction(() => !window.game.s.held, null, { timeout: 5000 }); await p.waitForFunction(() => window.game.acts.paper.state === 'away', null, { timeout: 9000 }); await rest(3)
  }
}
async function row() {
  const goal = await eye(() => { const { s, sim } = window.game; let best = null, near = 9; for (let i = 0; i < 12; i++) { if (s.wells[i] >= 3) continue; const x = sim.call('game_well', i, 0), y = sim.call('game_well', i, 1); if (x < 0) continue; const inside = s.well_in >> i & 1, d = Math.hypot(x - s.boat_x, y - s.boat_y) + (inside ? 0.6 : 0); if (d < near) { near = d; best = inside ? [x + 0.32 * (x > 0.75 ? -1 : 1), y + 0.22 * (y > 0.5 ? -1 : 1)] : [x, y] } } return best && [...best, s.boat_x, s.boat_y] })
  if (!goal) return rest(10); const [x, y, bx, by] = goal
  if (how === 'mouse' || touch) { const q = await p.evaluate(async ([x, y]) => { const { LAGOON } = await import(new URL('js/world/acts.js', location.href).href); return window.game.screen(LAGOON.world(x, y)) }, [x, y]); if (touch) { q[0] = Math.max(12, Math.min(378, q[0])); await finger('touchStart', [q]); await rest(9); await finger('touchEnd', []) } else { await p.mouse.move(...q); await p.mouse.down(); await rest(9); await p.mouse.up() } } else if (how === 'keys') { const d = [Math.abs(x - bx) > 0.05 && (x > bx ? 'ArrowRight' : 'ArrowLeft'), Math.abs(y - by) > 0.05 && (y > by ? 'ArrowUp' : 'ArrowDown')].filter(Boolean); for (const q of d) await p.keyboard.down(q); await rest(6); for (const q of d) await p.keyboard.up(q); await rest(2) } else { const n = Math.hypot(x - bx, y - by) || 1; await stick((x - bx) / n, -(y - by) / n, 7) }
}

if (process.env.SNAP) { let n = 0; setInterval(() => p.screenshot({ path: `${out}/${how}-snap${String(n++).padStart(3, '0')}.png` }).catch(() => {}), process.env.SNAP * 1000) } // Look at it as it goes.
const began = Date.now(); let season = 0, prints = 0, slips = 0, won = false
const mark = async what => { const t = await eye(() => window.game.clock / 60); log.push(`${t.toFixed(1)} min ${what}`); console.log(how, log.at(-1), `(${((Date.now() - began) / 1000).toFixed(0)} s)`) }
try {
  while (Date.now() - began < 20 * 60e3) {
    const now = await eye(() => { const g = window.game; return { season: g.s.season, mode: g.s.mode, show: g.show, won: g.s.won, travelling: !!g.travelling, open: g.ui.open } })
    if (now.season !== season) { season = now.season; await mark('season ' + season); await p.screenshot({ path: `${out}/${how}-s${season}.png` }) }
    if (now.won && !now.show) { won = true; break }
    if (now.show) { await rest(12); if (now.show === 'end' && !log.at(-1).includes('finale')) await mark('finale'); continue }
    if (now.travelling) { await rest(20); continue }
    if (now.open) { await back(); continue }
    let said = ''; try { said = await ribbon() } catch (e) { if (++slips > 12) throw e; await mark('slip: ' + e.message.split('\n')[0].slice(0, 120)) }
    if (/Carnival tonight/.test(said)) { await use('#sheet .choice:nth-of-type(1)'); await rest(1); await p.evaluate(() => [...document.querySelectorAll('#sheet button')].find(b => b.matches('.button.warn,.button') && !b.disabled && !b.classList.contains('plain'))?.setAttribute('data-t', 'go')); await use('#sheet [data-t=go]'); await mark('Carnival'); await rest(3); continue }
    if (/lagoon/.test(said)) { await mark('set out'); continue }
    if (/Paper down/.test(said)) { await mark('paper down'); continue }
    if (now.mode === 1) { await row(); continue }
    // A person who fumbles tries again. So does this, and says so.
    try { await shop(); await print() } catch (e) { if (++slips > 12) throw e; await mark('slip: ' + e.message.split('\n')[0].slice(0, 120)); await p.screenshot({ path: `${out}/${how}-slip${slips}.png` }); for (let i = 0; i < 3 && await eye(() => !!(window.game.ui.open || window.game.ui.pop)); i++) await back().catch(() => {}) }
    if (++prints % 40 === 0) await mark(await eye(() => { const g = window.game; return `${g.sim.call('game_open_done')}/${g.sim.call('game_open')} walls, ${g.s.coins.toExponential(1)} of ${g.sim.call('game_debt').toExponential(1)}` }))
  }
  await rest(30); await mark(won ? `the end, after ${prints} prints and ${slips} slips` : 'ran out of time'); await p.screenshot({ path: `${out}/${how}-end.png` }); if (won) writeFileSync(`${out}/${how}-end.json`, await eye(() => { window.game.save(); return localStorage.getItem('every-color-overboard') }))
} catch (e) { errors.push('STOPPED ' + e.message.slice(0, 500) + '\n' + e.stack.split('\n').filter(l => /hands\.mjs/.test(l)).slice(0, 4).join('\n')); await p.screenshot({ path: `${out}/${how}-stopped.png` }).catch(() => {}); await mark('stopped').catch(() => {}) }
console.log(how, won ? 'FINISHED' : 'DID NOT FINISH', [...new Set(errors)].slice(0, 6).join('\n') || 'no errors'); await b.close(); process.exit(won && !errors.length ? 0 : 1)
