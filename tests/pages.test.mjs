// The page and the game in three browsers: they start, the picture agrees with
// the sim about what is on the water, the menus read well, and nothing complains.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { chromium, firefox, webkit } from 'playwright'
import { serve } from '../tools/serve.mjs'
const { server, addr } = await serve(), browsers = []; test.after(async () => { await Promise.all(browsers.map(b => b.close().catch(() => {}))); server.closeAllConnections(); server.close(); try { rmSync(home, { recursive: true, force: true, maxRetries: 9, retryDelay: 250 }) } catch { /* Firefox is still tidying up */ } })
const home = mkdtempSync(tmpdir() + '/overboard-firefox-'); mkdirSync(home + '/Library/Application Support', { recursive: true }) // Firefox insists on a home it can write to.
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8'), gpu = { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }
const open = async (type, view, extra = {}) => { const b = await type.launch(type === chromium ? gpu : type === firefox ? { env: { ...process.env, HOME: home, CFFIXED_USER_HOME: home } } : {}); browsers.push(b); const c = await b.newContext({ viewport: { width: view[0], height: view[1] }, ...(type === firefox ? {} : { hasTouch: !!view[2] }), ...extra }), p = await c.newPage(), errors = []; p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) }); p.on('pageerror', e => errors.push(e.stack)); return { b, p, errors } }
const ready = p => p.waitForFunction(() => window.game?.acts?.ready && !document.getElementById('curtain'), null, { timeout: 60000 })
const quality = (p, tier) => p.addInitScript(tier => localStorage.setItem('every-color-overboard-settings', JSON.stringify({ tier, mute: true })), tier)
const audit = async p => { await p.evaluate(axe); return p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target + ' ' + n.any.map(a => a.message).join()).join(' | ')}`)) }

// Automatic quality picks high for many graphics cards, so both ends are played.
for (const tier of ['low', 'high']) for (const [name, type] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) test(`${name}, ${tier}: the picture agrees with the sim`, { timeout: 120000 }, async () => {
  const { b, p, errors } = await open(type, [900, 640])
  await quality(p, tier); await p.goto(addr + 'play/'); await ready(p)
  const worst = await p.evaluate(async () => {
    const { layout, K } = await import(new URL('js/layout.js', location.href).href), g = window.game, { s, sim } = g; g.manual = true; void layout; let k = 11; const r = () => (k = k * 48271 % 2147483647) / 2147483647, out = []
    for (let i = 0; i < 40; i++) if (i < s.own.length) s.own[i] = 1; sim.live('game_resume')
    for (let bath = 0; bath < 6; bath++) {
      sim.call('game_skim'); s.pots.set([1, 2, 3, 5, 7, 8]); s.rotate = 1
      for (let i = 0; i < 26; i++) { sim.live('game_press', 0.08 + 1.34 * r(), 0.08 + 0.84 * r()); sim.step(0.05 + 0.2 * r()); sim.live('game_release'); if (i % 6 === 5) { sim.call('game_drag_tool', bath % 6); sim.live('game_sweep', 0.2 + 1.1 * r(), 0.2 + 0.6 * r(), i % 12 > 6 ? 1 : 0, i % 12 > 6 ? 0 : 1) } sim.step(0.3) }
      for (let i = 0; i < 40; i++) sim.step(0.05)
      const W = 150, H = 100, n = s.count, px = g.image.pixels(sim.marks().slice(), n, W, H).data, at = (x, y) => sim.wasm.game_ink_at(sim.marks().byteOffset, K.MARKS, n, 1.5 - (x + 0.5) / 100, 1 - (y + 0.5) / 100), seen = {}; let same = 0, all = 0
      const grid = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => at(x, y)))
      const mean = {}; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const q = grid[y][x]; if ([grid[y - 1][x], grid[y + 1][x], grid[y][x - 1], grid[y][x + 1]].some(v => v !== q)) continue; const i = (y * W + x) * 4; (mean[q] ??= []).push([px[i], px[i + 1], px[i + 2]]) }
      const mid = Object.fromEntries(Object.entries(mean).map(([q, v]) => [q, [0, 1, 2].map(c => v.map(a => a[c]).sort((a, b) => a - b)[v.length >> 1])]))
      for (const q in mean) for (const v of mean[q]) { all++; let best = 0, near = 1e9; for (const o in mid) { const d = Math.hypot(...mid[o].map((c, i) => c - v[i])); if (d < near) { near = d; best = o } } if (best === q) same++ } void seen
      out.push({ marks: n, inks: Object.keys(mid).length, share: same / all, all })
    }
    return out
  })
  for (const w of worst) { assert.ok(w.inks >= 4 && w.all > 3000, JSON.stringify(w)); assert.ok(w.share > 0.98, `${name}: ${JSON.stringify(w)}`) }
  assert.deepEqual(errors, []); await b.close()
})

for (const tier of ['low', 'high']) for (const [name, type, view] of [['chromium', chromium, [1440, 900]], ['firefox', firefox, [1280, 720]], ['webkit', webkit, [1280, 800]], ['webkit on a phone', webkit, [390, 844, 1]], ['webkit on its side', webkit, [844, 390, 1]]]) test(`${name}, ${tier}: first print, by hand`, { timeout: 120000 }, async () => {
  const { b, p, errors } = await open(type, view); await quality(p, tier); await p.goto(addr + 'play/'); await ready(p); assert.equal(await p.evaluate(() => window.game.stage.tierName), tier)
  const at = (x, y) => p.evaluate(async ([x, y]) => { const { Tray } = await import(new URL('js/world/tray.js', location.href).href); return window.game.screen(Tray.world(x, y, 0)) }, [x, y])
  // Whoever is talking, all of the water can be seen, and so can Neris.
  const longest = await p.evaluate(async () => { const { beats, barks } = await import(new URL('js/words.js', location.href).href), all = [...beats.map(b => b[1]), ...barks.map(b => b[2])].sort((a, b) => b.length - a.length)[0]; window.game.ui.say('Osk', all, 2); return all.length }); assert.ok(longest > 100)
  const say = await p.locator('#say').boundingBox(), rim = Math.min((await at(0.02, 0.98))[1], (await at(1.48, 0.98))[1], (await at(0.75, 0.02))[1]), face = await p.evaluate(() => { const n = window.game.acts.people.neris.group.position.clone(); n.y += 1.6; return window.game.screen(n)[1] })
  assert.ok(say.y + say.height < rim, `the caption ends at ${say.y + say.height}, and the water starts at ${rim}`); if (view[1] > view[0]) assert.ok(say.y > 56 && say.y + say.height < face, `the caption covers a face at ${face}`)
  for (const [x, y] of [[0.4, 0.4], [0.9, 0.6], [1.1, 0.3]]) { const q = await at(x, y); view[2] ? await p.touchscreen.tap(...q) : await p.mouse.click(...q); await p.waitForTimeout(250) }
  assert.ok(await p.evaluate(() => window.game.s.count) >= 3); await p.locator('#lift').click(); await p.waitForFunction(() => window.game.s.held && window.game.acts.paper.state === 'held', null, { timeout: 15000 })
  await p.waitForTimeout(500); await p.locator('#asks .row > button').first().click(); await p.waitForFunction(() => window.game.s.coins > 5 && window.game.s.dressed > 0, null, { timeout: 15000 })
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); assert.deepEqual(errors, []); await b.close()
})

test('menus and site pass axe', { timeout: 180000 }, async () => {
  const save = readFileSync('studio/saves/grand.json', 'utf8'), found = []
  for (const view of [[1280, 800], [390, 844, 1]]) {
    const { b, p, errors } = await open(chromium, view); await p.addInitScript(s => { if (!sessionStorage.once) { sessionStorage.once = 1; localStorage.setItem('every-color-overboard', s) } }, save); await p.goto(addr + 'play/'); await ready(p); await p.waitForTimeout(4500)
    const look = async where => { for (const v of await audit(p)) found.push(`${view[0]} ${where}: ${v}`); const small = await p.evaluate(() => [...document.querySelectorAll('button, a, input, select, summary')].filter(n => n.checkVisibility({ opacityProperty: true })).map(n => [n.labels?.[0] ?? n, n.textContent.trim().slice(0, 24) || n.id || n.type]).map(([n, t]) => [n.getBoundingClientRect(), t]).filter(([r]) => r.width && (r.width < 43.5 || r.height < 43.5)).map(([r, t]) => `${t} ${r.width | 0}x${r.height | 0}`)); for (const s of small) found.push(`${view[0]} ${where}: small target ${s}`); const tiny = await p.evaluate(() => [...document.querySelectorAll('body *')].filter(n => [...n.childNodes].some(c => c.nodeType === 3 && c.data.trim()) && n.checkVisibility() && parseFloat(getComputedStyle(n).fontSize) < 12).map(n => `${n.tagName} ${n.textContent.slice(0, 20)}`)); for (const s of tiny) found.push(`${view[0]} ${where}: text under 12px ${s}`) }
    await look('play'); await p.locator('#hands').click(); await look('tools'); await p.keyboard.press('Escape'); await p.locator('#bench').click(); await p.waitForTimeout(400)
    const tabs = await p.locator('#sheet [role=tab]').count(); for (let i = 0; i < tabs; i++) { await p.locator('#sheet [role=tab]').nth(i).click(); await p.waitForTimeout(150); await look('shop ' + i) } await p.locator('#sheet-close').click()
    await p.locator('#menu-button').click(); await p.waitForTimeout(300); await look('menu'); const items = await p.locator('#sheet button:not(#sheet-close)').allTextContents(); for (const t of items.filter(t => /setting|control|save|credit|gallery|help/i.test(t))) { await p.locator('#sheet button', { hasText: t }).first().click(); await p.waitForTimeout(250); await look(t.trim().slice(0, 20)); await p.keyboard.press('Escape'); await p.waitForTimeout(200); if (!(await p.locator('#sheet').isVisible())) await p.locator('#menu-button').click(); await p.waitForTimeout(250) }
    assert.deepEqual(errors, [])
    await p.goto(addr); await p.waitForTimeout(1500); for (const v of await audit(p)) found.push(`${view[0]} site: ${v}`); await b.close()
  }
  assert.deepEqual(found, [])
})
