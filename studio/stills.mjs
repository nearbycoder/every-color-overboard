// The pictures on the site and in the README: the game as you play it.
//   node tools/film.mjs studio/stills.mjs .work/stills.mp4
import { mkdirSync, writeFileSync } from 'node:fs'
mkdirSync('.work', { recursive: true })
export default async ({ page, roll, load, comb, drop }) => {
  const go = (f, a) => page.evaluate(f, a)
  const keep = async name => { await go(() => { game.stage.still = true; game.stage.render() }); const png = await page.screenshot({ type: 'png' }); const webp = await go(async b => { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + b)).blob()), c = new OffscreenCanvas(i.width, i.height); c.getContext('2d').drawImage(i, 0, 0); const a = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 0.86 })).arrayBuffer()); let t = ''; for (const v of a) t += String.fromCharCode(v); return btoa(t) }, png.toString('base64')); writeFileSync(`docs/media/${name}.webp`, Buffer.from(webp, 'base64')); writeFileSync(`.work/${name}.png`, png) }
  await go(() => { game.settings.follow = 'never'; game.barkIn = 1e9; game.speak = async () => {} })
  const look = v => go(v => { game.stage.view = null; game.stage.jump(v); game.home = () => {} }, v), hide = on => go(on => { for (const id of ['hud', 'floats']) document.getElementById(id).style.opacity = on ? 0 : 1 }, on)
  // 1. The first morning.
  await go(() => { const { s } = game; game.sim.call('game_new', 77); s.story_wait = 1e9; game.sim.live('game_resume'); s.story_wait = 1e9; game.seen = 0; game.acts.repaint(); game.scene(); game.stage.jump(game.view()); game.stage.sky.set('morning') })
  await roll(0.5); await drop(0.55, 0.5, 0.7, 0.3); await drop(1.0, 0.62, 0.5, 0.3); await roll(0.8); await keep('shot-1')
  // 2. Three neighbours want it.
  await load('studio/saves/alley.json'); await go(() => { game.act.skim(); game.s.story_wait = 1e9; const { s } = game; [1, 2, 3, 7, 5, 8].forEach((i, k) => { if (i > 2) s.own[i - 3] = 1; s.pots[k] = i }); s.rotate = 1; s.pot = 0; s.drag_tool = 1; [[0.4, 0.62, 5], [0.98, 0.68, 6], [0.72, 0.3, 5], [1.22, 0.32, 4], [0.28, 0.26, 4], [0.72, 0.56, 2], [1.02, 0.44, 2], [0.55, 0.8, 3], [1.3, 0.75, 3], [0.15, 0.8, 3], [0.9, 0.15, 3]].forEach(([x, y, h]) => { game.press(x, y); for (let i = 0; i < h; i++) game.sim.step(0.05); game.release(); game.sim.step(0.3) }) })
  await comb([0.05, 0.5], [1.45, 0.5], 0.8); await comb([0.75, 0.95], [0.75, 0.05], 0.7); await roll(1.2); await go(() => game.lift()); await roll(3); await keep('shot-2')
  // 3. The market, dressed.
  await load('studio/saves/market.json'); await go(() => { for (let i = 0; i < 24; i++) game.acts.paint(i, 1) }); await hide(true); await look({ eye: [-8.8, 4.8, -36], look: [-11.5, 3, -62], fov: 50 }); await roll(0.4); await keep('shot-3')
  // 4. Evening on the grand canal.
  await load('studio/saves/grand.json'); await look({ eye: [-6, 4.4, -76], look: [1.5, 6.4, -99], fov: 50 }); await roll(0.4); await keep('shot-4')
  // 5. The workshop by then.
  await hide(false); await go(() => { game.act.skim(); for (let i = 0; i < 9; i++) { game.press(0.15 + i * 0.15, 0.3 + (i * 0.37 % 0.5)); game.sim.step(0.1); game.release() } game.sim.live('game_sweep', 0.7, 0.5, 1, 0); for (let i = 0; i < 40; i++) game.step(0.1); game.s.arm_in = 0.6; game.s.pot_in[0] = 0.3; const v = game.stage.trayView(); game.stage.jump({ ...v, eye: [...v.eye], look: [...v.look] }) }); await roll(1.6); await keep('shot-5')
  // 6. Carnival.
  await load('studio/saves/market.json'); await go(() => { game.show = 'carnival'; game.acts.hour = 'night'; game.stage.sky.set('night'); game.acts.bits.partyTime = 9; game.acts.wet = 1 }); await hide(true); await look({ eye: [-6.4, 3, -32], look: [-10.5, 3.3, -52], fov: 48 }); await roll(2.4); await keep('shot-6')
}
