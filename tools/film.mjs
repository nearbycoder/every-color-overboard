// Films the real game one frame at a time, so that a slow machine still makes a
// smooth film. A scene is a module: export default async ({ page, roll, ... }) => {}.
//   node tools/film.mjs scene.mjs out.mp4 [width] [height] [fps]
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { serve } from './serve.mjs'
const [,, scene, out, W = '1920', H = '1080', FPS = '30'] = process.argv, width = +W, height = +H, fps = +FPS
const { server, addr } = await serve(), browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width, height } }); page.on('pageerror', e => console.error('page:', e.message))
await page.addInitScript(() => { // Timers wait for the film's clock and not the wall's.
  const real = window.setTimeout.bind(window); let id = 1e6; const jobs = new Map(); window.film = { on: false, t: 0 }
  window.setTimeout = (f, ms = 0, ...a) => { if (!film.on) return real(f, ms, ...a); jobs.set(++id, { at: film.t + ms, f, a }); return id }
  const stop = window.clearTimeout.bind(window); window.clearTimeout = i => { if (!jobs.delete(i)) stop(i) }
  film.tick = ms => { film.t += ms; for (const [i, j] of [...jobs]) if (j.at <= film.t) { jobs.delete(i); j.f(...j.a) } for (const a of document.getAnimations()) { if (a.playState === 'running') a.pause(); a.currentTime = (a.currentTime || 0) + ms; if (a.currentTime >= (a.effect?.getComputedTiming().endTime ?? 1e9)) try { a.finish() } catch { /* endless */ } } }
})
await page.addInitScript(() => localStorage.setItem('every-color-overboard-settings', JSON.stringify({ tier: 'high', captions: false, calm: false })))
await page.goto(addr + 'play/'); await page.waitForFunction(() => window.game?.acts?.ready && Object.keys(window.game.acts.people).length > 4, null, { timeout: 60000 }); await page.waitForTimeout(1200)
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(fps), '-i', '-', '-c:v', 'libx264', '-crf', '14', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
const cdp = await page.context().newCDPSession(page); let frames = 0
await page.evaluate(() => { game.manual = true; film.on = true; document.head.append(Object.assign(document.createElement('style'), { textContent: '#curtain{display:none!important}' })) })
/** Advance and photograph `seconds`. `each(k, t)` runs in Node before every frame. */
await page.evaluate(() => { // Every sound the game asks for is written down, with the moment in the film.
  const snd = game.sound, cues = window.cues = [], last = {}; snd.on = true; film.now = -1
  snd.effect = async (name, o = {}) => { if (film.now < 0 || film.now - (last[name] ?? -1) < 0.07) return; last[name] = film.now; cues.push({ t: film.now + (o.when || 0), effect: name, gain: o.gain ?? 1, pan: o.pan || 0, rate: o.rate || 1 }) }
  snd.note = (n, o = {}) => { if (film.now >= 0) cues.push({ t: film.now + (o.when || 0), note: n, gain: o.gain ?? 0.5, pan: o.pan || 0, send: o.send ?? 0.5 }) }; snd.music = snd.ambience = snd.wake = () => {}
})
const roll = async (seconds, each) => { const n = Math.round(seconds * fps); for (let i = 0; i < n; i++) { if (each) await each((i + 1) / n, i / fps); await page.evaluate(([dt, now]) => { film.now = now; film.tick(dt * 1000); game.step(dt); film.now = -1; game.stage.still = true; game.stage.render() }, [1 / fps, frames / fps]); const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, optimizeForSpeed: true }); if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise(r => ff.stdin.once('drain', r)); frames++ } }
const at = (x, y) => page.evaluate(([x, y]) => game.screen(game.stage.tray.constructor.world(x, y, 0)), [x, y])
let hand = [0.75, 0.5]; const ease = k => k * k * (3 - 2 * k), mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
const move = async (to, seconds = 0.25) => { const from = hand; await roll(seconds, async k => page.mouse.move(...await at(...mix(from, to, ease(k))))); hand = to }
const drop = async (x, y, hold = 0.1, travel = 0.2) => { await move([x, y], travel); await page.mouse.down(); await roll(hold); await page.mouse.up(); await roll(0.06) }
const comb = async (a, b, seconds = 0.7) => { await move(a, 0.22); await page.mouse.down(); await move(b, seconds); await page.mouse.up(); await roll(0.3) }
const load = async (file) => { const { readFileSync } = await import('node:fs'); await page.evaluate(t => { const bad = game.sim.load(JSON.parse(t)); if (bad) throw new Error(bad); game.seen = game.s.event_serial; game.acts.repaint(); game.scene(); game.stage.jump(game.view()); game.stage.sky.set(game.acts.hour); game.ui.update() }, readFileSync(file, 'utf8')) }
await (await import(resolve(scene))).default({ page, roll, at, move, drop, comb, load, fps })
writeFileSync(out.replace(/\.\w+$/, '') + '.json', JSON.stringify(await page.evaluate(() => cues))); ff.stdin.end(); await new Promise(r => ff.on('close', r)); await browser.close(); server.close(); console.log(frames, 'frames', out)
