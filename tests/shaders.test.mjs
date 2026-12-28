// The shaders ask the graphics card only questions that have answers.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../tools/serve.mjs'
import { strict } from './strict.mjs'
const world = 'docs/play/js/world/', files = ['docs/site.js', ...readdirSync(world).filter(f => f.endsWith('.js')).map(f => world + f)]

/** Every call of a function in shader text, as lists of arguments. Calls on an object, such as Math.pow, are JavaScript. */
function calls(text, name) {
  const found = []; for (const m of text.matchAll(new RegExp(`(?<![\\w.$])${name}\\(`, 'g'))) { const args = ['']; let deep = 0; for (let i = m.index + m[0].length; i < text.length; i++) { const c = text[i]; if (c === ')' && !deep) break; if (c === '(') deep++; if (c === ')') deep--; if (c === ',' && !deep) args.push(''); else args[args.length - 1] += c } found.push(args.map(a => a.trim())) }
  return found
}
/** Is the whole of this expression a max or a clamp with a floor of zero or more, or an abs? */
const floored = e => { const m = /^(max|clamp|abs)\(/.exec(e); if (!m) return /^\d*\.?\d+\.?$/.test(e); let deep = 0; for (let i = m[0].length - 1; i < e.length; i++) { if (e[i] === '(') deep++; if (e[i] === ')' && !--deep && i < e.length - 1) return false } const a = calls(e, m[1])[0]; return m[1] === 'abs' || parseFloat(a[1]) >= 0 }
const loosePow = text => calls(text, 'pow').filter(a => !floored(a[0])).map(a => `pow(${a})`)
const backwards = text => calls(text, 'smoothstep').filter(a => a.slice(0, 2).every(x => /^-?\d*\.?\d*$/.test(x)) && +a[0] >= +a[1]).map(a => `smoothstep(${a})`)
/** Samplers used before the text says how finely to read them. sampler2D is coarse by default, and the others have no default at all. */
const coarse = text => [...text.matchAll(/uniform\s+(?:(lowp|mediump|highp)\s+)?([iu]?sampler\w+)/g)].filter(m => m[1] !== 'highp' && !new RegExp(`precision\\s+highp\\s+${m[2]}\\s*;`).test(text.slice(0, m.index))).map(m => m[2])

test('the rules catch what they are for', () => {
  assert.deepEqual(loosePow('exp(-pow((ax-.021)/.011,2.)) + pow(max(a,0.)-1.,2.) + pow(clamp(1.-dot(n,v),0.,1.),5.) + pow(max(c, 1e-4), g) + Math.pow(x, 2)'), ['pow((ax-.021)/.011,2.)', 'pow(max(a,0.)-1.,2.)'])
  assert.deepEqual(backwards('smoothstep(.12,.1,y)*smoothstep(.1,.12,y)*smoothstep(a,b,y)'), ['smoothstep(.12,.1,y)'])
  assert.deepEqual(coarse('precision highp float; uniform sampler2D depth;'), ['sampler2D']); assert.deepEqual(coarse('precision highp sampler2D; uniform sampler2D depth; uniform highp sampler2DArray a; uniform sampler2DShadow s;'), ['sampler2DShadow'])
})

test('no power of a number that may be negative, and no smoothstep back to front', () => {
  const found = []; let powers = 0
  for (const f of files) { const text = readFileSync(f, 'utf8'); powers += calls(text, 'pow').length; for (const x of [...loosePow(text), ...backwards(text)]) found.push(`${f}: ${x}`) }
  assert.ok(powers > 8, 'the scan found the shaders'); assert.deepEqual(found, [])
})

const open = async () => { const { server, addr } = await serve(), b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 900, height: 640 } })).newPage(), errors = []; p.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 900)) }); p.on('pageerror', e => errors.push(e.stack)); await p.addInitScript(strict); return { p, addr, errors, close: async () => { await b.close(); server.closeAllConnections(); server.close() } } }

for (const tier of ['low', 'high']) test(`the game, ${tier}: no pixel stands on undefined ground`, { timeout: 120000 }, async () => {
  const { p, addr, errors, close } = await open(), save = readFileSync('studio/saves/grand.json', 'utf8')
  await p.addInitScript(({ tier, save }) => { localStorage.setItem('every-color-overboard-settings', JSON.stringify({ tier, mute: true })); localStorage.setItem('every-color-overboard', save) }, { tier, save })
  await p.goto(addr + 'play/'); await p.waitForFunction(() => window.game?.acts?.ready && !document.getElementById('curtain'), null, { timeout: 60000 })
  const seen = await p.evaluate(async () => {
    const { shared } = await import(new URL('js/world/surface.js', location.href).href), g = window.game, st = g.stage, r = st.renderer, gl = r.getContext(), out = {}; g.manual = true
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, main = st.post.main
    const draw = yes => { window.strict.on(yes); st.press.seen = -1; st.press.update(); st.render(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); const d = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); return d }
    const look = name => { draw(false); const a = draw(false), b = draw(true); window.strict.on(false); let differ = 0, light = 0; for (let i = 0; i < a.length; i++) { if (i % 4 < 3) { if (Math.abs(a[i] - b[i]) > 2) differ++; light += a[i] } } const half = new Uint16Array(main.width * main.height * 4); r.readRenderTargetPixels(main, 0, 0, main.width, main.height, half); out[name] = { differ, endless: half.filter(v => (v & 0x7c00) === 0x7c00).length, light: light / a.length } }
    const run = n => { for (let i = 0; i < n; i++) g.step(1 / 30) }, sim = g.sim, neris = g.acts.people.neris
    run(20); for (const [x, y] of [[0.4, 0.4], [0.9, 0.6]]) { sim.live('game_press', x, y); run(4); sim.live('game_release') } run(10); look('at the tray')
    st.water.ring(neris.group.position.x + 3, neris.group.position.z + 5); st.water.ring(neris.group.position.x - 3, neris.group.position.z + 6); run(25); look('rings on the canal')
    const c = st.camera, V = c.position.constructor, Q = c.quaternion.constructor, was = [c.fov, c.position.clone(), c.quaternion.clone()]
    for (const who of ['neris', 'osk']) { const n = g.acts.people[who]; if (!n?.b?.head) continue; n.group.updateWorldMatrix(true, true); const at = n.b.head.getWorldPosition(new V()), out_ = new V(0, 0, 1).applyQuaternion(n.b.head.getWorldQuaternion(new Q())); at.y += 0.07; c.clearViewOffset(); c.fov = 34; c.updateProjectionMatrix(); c.position.copy(at).addScaledVector(out_, 0.7); c.lookAt(at); c.updateMatrixWorld(true); for (const mood of [1, -1]) { n.u.uMood.value = mood; look(`${who}, mood ${mood}`) } }
    c.fov = was[0]; c.position.copy(was[1]); c.position.y += 5; c.quaternion.copy(was[2]); c.updateProjectionMatrix(); c.updateMatrixWorld(true); look('from above')
    for (const hour of ['gold', 'night', 'dawn']) { st.sky.set(hour); shared.wet.value = hour === 'night' ? 1 : 0; shared.given.value = hour === 'dawn' ? 200 : 0; look(hour) }
    // Bare water has no corners for shade to gather in. Occlusion, on or off, must be the same picture.
    let shade = null; if (st.post.useAo) {
      st.sky.set('morning'); shared.wet.value = shared.given.value = 0; const all = []; st.scene.traverse(o => { if (o.isMesh && o.visible && o !== st.water.mesh && o !== st.sky.dome) { all.push(o); o.visible = false } }); shade = []; c.clearViewOffset(); c.fov = 42; c.updateProjectionMatrix()
      for (const [y, tilt] of [[1.7, -0.15], [3, -0.35], [9, -1.2]]) { c.position.set(3, y, 5); c.rotation.set(tilt, 0.4, 0); c.updateMatrixWorld(true); const use = st.post.uOut.useAo; draw(false); const a = draw(false); use.value = 0; const b = draw(false); use.value = 1; shade.push(a.filter((v, i) => Math.abs(v - b[i]) > 3).length / a.length) } for (const o of all) o.visible = true
    }
    let flat = 0; st.scene.traverse(m => { const n = m.geometry?.attributes?.normal; if (n) for (let i = 0; i < n.count; i++) if (Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) < 1e-4) flat++ })
    return { out, flat, shade }
  })
  const text = await p.evaluate(() => window.strict.sources()), rough = text.flatMap(coarse); await close()
  for (const [name, v] of Object.entries(seen.out)) { assert.ok(v.light > 2, `${name} is a picture`); assert.deepEqual([v.differ, v.endless], [0, 0], `${name}: ${JSON.stringify(v)}`) }
  assert.equal(!!seen.shade, tier === 'high'); for (const v of seen.shade ?? []) assert.ok(v < 0.001, `occlusion darkens flat water: ${seen.shade}`)
  assert.ok('neris, mood 1' in seen.out); assert.equal(seen.flat, 0, 'normals with no length'); assert.ok(text.length > 20); assert.deepEqual(rough, [], 'samplers with no precision'); assert.deepEqual(errors, [])
})

test('the tray on the site: the same', { timeout: 60000 }, async () => {
  const { p, addr, errors, close } = await open()
  await p.addInitScript(() => { // Every tenth frame is drawn both ways and compared.
    const G = WebGL2RenderingContext.prototype, draw = G.drawArrays; let n = 0; window.tally = { frames: 0, differ: 0 }
    G.drawArrays = function (...a) { draw.apply(this, a); if (n++ % 10) return; const w = this.drawingBufferWidth, h = this.drawingBufferHeight, x = new Uint8Array(w * h * 4), y = new Uint8Array(w * h * 4), read = d => this.readPixels(0, 0, w, h, this.RGBA, this.UNSIGNED_BYTE, d); read(x); window.strict.on(true); draw.apply(this, a); read(y); window.strict.on(false); window.tally.frames++; for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - y[i]) > 2) window.tally.differ++ }
  })
  await p.goto(addr); const water = p.locator('#water'); await water.scrollIntoViewIfNeeded(); await p.waitForFunction(() => window.tally.frames > 0, null, { timeout: 20000 }); const box = await water.boundingBox()
  for (const [x, y] of [[0.3, 0.4], [0.6, 0.6], [0.5, 0.3]]) { await p.mouse.click(box.x + box.width * x, box.y + box.height * y); await p.waitForTimeout(200) }
  await p.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2, { steps: 12 }); await p.mouse.up(); const before = await p.evaluate(() => window.tally.frames); await p.waitForFunction(n => window.tally.frames > n + 3, before, { timeout: 20000 })
  const tally = await p.evaluate(() => window.tally), rough = (await p.evaluate(() => window.strict.sources())).flatMap(coarse); await close(); assert.equal(tally.differ, 0, JSON.stringify(tally)); assert.deepEqual(rough, []); assert.deepEqual(errors, [])
})
